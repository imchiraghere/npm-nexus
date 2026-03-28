import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import type { Dependency, WebviewToHostMessage, HostToWebviewMessage, ColumnConfig, UpdateHistory } from '../../types';
import { findPackageJson, readPackageJson, extractDependencies } from '../services/packageService';
import { getPackageDetails, getSemverUpdateType, setGlobalCache } from '../services/npmService';
import { getCache, VersionCache } from '../services/cacheService';
import { getIgnoreService } from '../services/ignoreService';
import { getFavoriteService } from '../services/favoriteService';
import { findAllProjects, Project } from '../services/workspaceService';
import {
  runAudit,
  hasVulnerabilities,
  getPackageVulnerabilityCount,
  detectPackageManager,
  clearAuditCache,
} from '../services/auditService';
import { getVersions } from '../services/nodeVersionService';
import { searchPackages } from '../services/searchService';
import { clearPackageSizeCache } from '../services/sizeService';
import { PackageManager } from '../services/packageManagerService';
import { getHtmlForWebview } from './htmlProvider';
import { PackageOperationsService } from '../services/packageOperationsService';

export class NpmNexusPanel {
  public static currentPanel: NpmNexusPanel | undefined;
  private readonly _panel: vscode.WebviewPanel;
  private readonly _extensionUri: vscode.Uri;
  private _disposables: vscode.Disposable[] = [];
  private _projects: Project[] = [];
  private _currentProjectPath: string;
  private _currentPackageManager: PackageManager = 'npm';
  private _updateHistory: UpdateHistory | null = null;
  private _cache: VersionCache | null = null;
  private _packageOperationsService: PackageOperationsService;
  private _searchAbortController: AbortController | null = null;
  private _fileWatcher: vscode.FileSystemWatcher | undefined;
  private _fileWatcherDebounce: NodeJS.Timeout | undefined;

  public static async createOrShow(
    extensionUri: vscode.Uri,
    globalStorageUri: vscode.Uri,
    workspaceRoot: string,
    preferredProjectPath?: string
  ): Promise<void> {
    const column = vscode.window.activeTextEditor ? vscode.window.activeTextEditor.viewColumn : undefined;

    const discoveredProjects = await findAllProjects(workspaceRoot);
    const projects = await NpmNexusPanel._withPreferredProject(discoveredProjects, workspaceRoot, preferredProjectPath);
    if (projects.length === 0) {
      vscode.window.showErrorMessage('NPM Nexus: No package.json found in workspace');
      return;
    }

    if (NpmNexusPanel.currentPanel) {
      NpmNexusPanel.currentPanel._panel.reveal(column);
      NpmNexusPanel.currentPanel._projects = projects;
      NpmNexusPanel.currentPanel._update();
      const currentPath = NpmNexusPanel.currentPanel._currentProjectPath;
      const keepCurrent = projects.some(
        project => NpmNexusPanel._normalizePath(project.path) === NpmNexusPanel._normalizePath(currentPath)
      );
      const resolvedProjectPath = preferredProjectPath
        ? NpmNexusPanel._resolveProjectPath(projects, preferredProjectPath)
        : keepCurrent
          ? currentPath
          : projects[0]!.path;
      if (NpmNexusPanel.currentPanel._currentProjectPath !== resolvedProjectPath) {
        await NpmNexusPanel.currentPanel._selectProject(resolvedProjectPath);
      } else {
        await NpmNexusPanel.currentPanel._loadDependencies();
      }
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      'npmNexus',
      'NPM Nexus',
      column || vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'out', 'webview')],
      }
    );

    NpmNexusPanel.currentPanel = new NpmNexusPanel(
      panel,
      extensionUri,
      globalStorageUri,
      workspaceRoot,
      projects,
      preferredProjectPath
    );
    await NpmNexusPanel.currentPanel._loadDependencies();
  }

  private static _normalizePath(inputPath: string): string {
    return path.resolve(inputPath).replace(/[\\\/]+$/, '').toLowerCase();
  }

  private static async _withPreferredProject(
    projects: Project[],
    workspaceRoot: string,
    preferredProjectPath?: string
  ): Promise<Project[]> {
    if (!preferredProjectPath) { return projects; }
    let candidatePath = preferredProjectPath;
    try {
      const stat = await fs.promises.stat(preferredProjectPath);
      if (stat.isFile()) { candidatePath = path.dirname(preferredProjectPath); }
    } catch {
      return projects;
    }
    const normalizedCandidate = this._normalizePath(candidatePath);
    const alreadyIncluded = projects.some(project => this._normalizePath(project.path) === normalizedCandidate);
    if (alreadyIncluded) { return projects; }
    const packageJsonPath = path.join(candidatePath, 'package.json');
    try {
      await fs.promises.access(packageJsonPath, fs.constants.F_OK);
    } catch {
      return projects;
    }
    let name = path.basename(candidatePath);
    try {
      const packageJson = await readPackageJson(packageJsonPath);
      if (packageJson.name) { name = packageJson.name; }
    } catch {
      // Keep folder name fallback
    }
    const relativePath = path.relative(workspaceRoot, candidatePath) || '.';
    return [...projects, { name, path: candidatePath, relativePath }];
  }

  private static _resolveProjectPath(projects: Project[], preferredProjectPath?: string): string {
    if (!preferredProjectPath) { return projects[0]!.path; }
    const normalizedPreferred = this._normalizePath(preferredProjectPath);
    const exactMatch = projects.find(project => this._normalizePath(project.path) === normalizedPreferred);
    if (exactMatch) { return exactMatch.path; }
    const containerMatch = projects
      .filter(project => {
        const normalizedProject = this._normalizePath(project.path);
        return (
          normalizedPreferred === normalizedProject ||
          normalizedPreferred.startsWith(`${normalizedProject}${path.sep}`) ||
          normalizedPreferred.startsWith(`${normalizedProject}/`) ||
          normalizedPreferred.startsWith(`${normalizedProject}\\`)
        );
      })
      .sort((a, b) => b.path.length - a.path.length)[0];
    if (containerMatch) { return containerMatch.path; }
    return projects[0]!.path;
  }

  private constructor(
    panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    _globalStorageUri: vscode.Uri,
    _workspaceRoot: string,
    projects: Project[],
    preferredProjectPath?: string
  ) {
    this._panel = panel;
    this._extensionUri = extensionUri;
    this._projects = projects;
    this._currentProjectPath = NpmNexusPanel._resolveProjectPath(projects, preferredProjectPath);

    this._packageOperationsService = new PackageOperationsService(
      msg => this._sendMessage(msg),
      () => this._loadDependencies(),
      history => { this._updateHistory = history; }
    );

    this._initializeCache();

    this._panel.webview.onDidReceiveMessage(
      async (message: WebviewToHostMessage) => { await this._handleMessage(message); },
      null,
      this._disposables
    );

    this._update();
    this._panel.onDidDispose(() => this.dispose(), null, this._disposables);
    this._initFileWatcher();
  }

  private _initFileWatcher(): void {
    this._fileWatcher = vscode.workspace.createFileSystemWatcher('**/package.json');
    this._fileWatcher.onDidChange(uri => this._onFileChanged(uri), null, this._disposables);
    this._fileWatcher.onDidCreate(uri => this._onFileChanged(uri), null, this._disposables);
    this._fileWatcher.onDidDelete(uri => this._onFileChanged(uri), null, this._disposables);
    this._disposables.push(this._fileWatcher);
  }

  private _onFileChanged(uri: vscode.Uri): void {
    const changedPath = path.dirname(uri.fsPath);
    const normalizedChanged = NpmNexusPanel._normalizePath(changedPath);
    const normalizedCurrent = NpmNexusPanel._normalizePath(this._currentProjectPath);
    if (normalizedChanged === normalizedCurrent) {
      if (this._fileWatcherDebounce) { clearTimeout(this._fileWatcherDebounce); }
      this._fileWatcherDebounce = setTimeout(() => {
        console.log('[npm-nexus] package.json changed, auto-refreshing...');
        this._loadDependencies();
      }, 500);
    }
  }

  private async _handleMessage(message: WebviewToHostMessage): Promise<void> {
    switch (message.type) {
      case 'GET_DEPENDENCIES':
        await this._loadDependencies();
        break;
      case 'SELECT_PROJECT':
        await this._selectProject(message.path);
        break;
      case 'CHECK_UPDATES':
        await this._checkUpdates(message.dependencies, message.forceRefresh);
        break;
      case 'REFRESH_CACHE':
        await this._refreshCache();
        break;
      case 'TOGGLE_IGNORE_PACKAGE':
        await this._toggleIgnorePackage(message.packageName, message.currentVersion);
        break;
      case 'TOGGLE_FAVORITE_PACKAGE':
        await this._toggleFavoritePackage(message.packageName);
        break;
      case 'UPDATE_PACKAGE':
        await this._packageOperationsService.updatePackage(
          message.packageName, message.version, message.currentVersion,
          this._currentProjectPath, this._currentPackageManager
        );
        break;
      case 'UPDATE_ALL_PACKAGES':
        await this._packageOperationsService.updateAllPackages(
          message.packages, this._currentProjectPath, this._currentPackageManager
        );
        break;
      case 'ROLLBACK_LAST':
        await this._packageOperationsService.rollbackLastUpdate(
          this._updateHistory, this._currentProjectPath, this._currentPackageManager
        );
        break;
      case 'SEARCH_PACKAGES':
        await this._searchPackages(message.query);
        break;
      case 'INSTALL_NEW_PACKAGE':
        await this._packageOperationsService.installNewPackage(
          message.packageName, message.version, message.isDev,
          this._currentProjectPath, this._currentPackageManager
        );
        break;
      case 'OPEN_EXTERNAL':
        await vscode.env.openExternal(vscode.Uri.parse(message.url));
        break;
      case 'UNINSTALL_PACKAGE':
        await this._packageOperationsService.uninstallPackage(
          message.packageName, this._currentProjectPath, this._currentPackageManager
        );
        break;
    }
  }

  private async _initializeCache(): Promise<void> {
    this._cache = getCache(this._currentProjectPath);
    await this._cache.load();
    setGlobalCache(this._cache);
  }

  private async _selectProject(projectPath: string): Promise<void> {
    this._currentProjectPath = projectPath;
    await this._initializeCache();
    await this._loadDependencies();
  }

  private async _refreshCache(): Promise<void> {
    if (this._cache) {
      this._cache.clear();
      await this._cache.save();
    }
    clearAuditCache(this._currentProjectPath);
    clearPackageSizeCache(this._currentProjectPath);
    await this._loadDependencies();
    this._sendMessage({ type: 'CACHE_CLEARED', message: 'Cache refreshed successfully' });
  }

  private async _toggleIgnorePackage(packageName: string, currentVersion?: string): Promise<void> {
    const ignoreService = getIgnoreService();
    const isIgnored = await ignoreService.toggleIgnore(packageName, currentVersion);
    this._sendMessage({ type: 'IGNORE_TOGGLED', packageName, isIgnored });
    // Removed _loadDependencies() to prevent race conditions resetting UI state instantly
  }

  private async _toggleFavoritePackage(packageName: string): Promise<void> {
    const favoriteService = getFavoriteService();
    const isFavorite = await favoriteService.toggleFavorite(packageName);
    this._sendMessage({ type: 'FAVORITE_TOGGLED', packageName, isFavorite });
    // Removed _loadDependencies() to prevent race conditions resetting UI state instantly
  }

  private async _loadDependencies(): Promise<void> {
    try {
      const packageJsonPath = await findPackageJson(this._currentProjectPath);
      if (!packageJsonPath) {
        this._sendMessage({ type: 'ERROR', message: 'No package.json found in the selected project' });
        return;
      }

      const packageJson = await readPackageJson(packageJsonPath);
      const columnConfig = this._getColumnConfig();
      let dependencies = await extractDependencies(packageJson, this._currentProjectPath, {
        includeSize: columnConfig.size,
        concurrency: 10,
      });

      this._currentPackageManager = await detectPackageManager(this._currentProjectPath);

      try {
        const auditResult = await runAudit(this._currentProjectPath);
        dependencies = dependencies.map(dep => ({
          ...dep,
          hasVulnerabilities: hasVulnerabilities(auditResult, dep.name),
          vulnerabilityCount: getPackageVulnerabilityCount(auditResult, dep.name),
        }));
      } catch (auditError) {
        console.warn('[npm-nexus] npm audit failed:', auditError);
      }

      try {
        dependencies = await this._loadWorkspaceStatus(dependencies);
      } catch (statusError) {
        console.warn('[npm-nexus] Failed to load workspace status:', statusError);
      }

      const currentProject = this._projects.find(p => p.path === this._currentProjectPath);
      const displayName = currentProject ? currentProject.name : packageJson.name || 'Unnamed Package';
      const versions = await getVersions(this._currentPackageManager);

      this._sendMessage({
        type: 'DEPENDENCIES_DATA',
        dependencies,
        packageName: displayName,
        columnConfig,
        projects: this._projects.map(p => ({ name: p.name, path: p.path, relativePath: p.relativePath })),
        currentProjectPath: this._currentProjectPath,
        packageManager: this._currentPackageManager,
        versions,
        lastUpdate: this._updateHistory,
      });

      const projectName = currentProject?.name || packageJson.name || 'NPM Nexus';
      this._panel.title = `⚡ ${projectName}`;

      await this._checkUpdates(dependencies);
    } catch (error) {
      this._sendMessage({
        type: 'ERROR',
        message: `Failed to load dependencies: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }

  private async _loadWorkspaceStatus(dependencies: Dependency[]): Promise<Dependency[]> {
    const ignoreService = getIgnoreService();
    const favoriteService = getFavoriteService();
    return dependencies.map(dep => ({
      ...dep,
      isIgnored: ignoreService.isIgnored(dep.name),
      ignoreReason: ignoreService.getIgnoreReason(dep.name),
      isFavorite: favoriteService.isFavorite(dep.name),
    }));
  }

  private _getColumnConfig(): ColumnConfig {
    const config = vscode.workspace.getConfiguration('npm-nexus.columns');
    return {
      size: config.get('size', true),
      type: config.get('type', true),
      lastUpdate: config.get('lastUpdate', true),
      security: config.get('security', true),
      semverUpdate: config.get('semverUpdate', true),
    };
  }

  private async _checkUpdates(dependencies: Dependency[], forceRefresh: boolean = false): Promise<void> {
    const batchSize = 5;
    const dependenciesToCheck = Array.from(
      new Map(dependencies.filter(dep => !dep.isIgnored).map(dep => [dep.name, dep] as const)).values()
    );

    for (let i = 0; i < dependenciesToCheck.length; i += batchSize) {
      const batch = dependenciesToCheck.slice(i, i + batchSize);
      const promises = batch.map(async dep => {
        try {
          const details = await getPackageDetails(dep.name, forceRefresh);
          const semverUpdateType = getSemverUpdateType(dep.declaredVersion, details.latestVersion);
          this._sendMessage({
            type: 'VERSION_CHECK_RESULT',
            dependency: dep,
            latestVersion: details.latestVersion,
            semverUpdateType,
            lastPublishDate: details.lastPublishDate,
            fromCache: details.fromCache,
            cacheAge: details.cacheAge,
            isDeprecated: details.isDeprecated,
            deprecationMessage: details.deprecationMessage,
            repositoryUrl: details.repositoryUrl,
          });
        } catch (error) {
          console.warn(`[npm-nexus] Failed to check version for ${dep.name}:`, error);
        }
      });
      await Promise.all(promises);
    }

    if (this._cache) { await this._cache.save(); }
  }

  private async _searchPackages(query: string): Promise<void> {
    if (this._searchAbortController) { this._searchAbortController.abort(); }
    if (!query.trim()) {
      this._sendMessage({ type: 'SEARCH_RESULTS', results: [] });
      return;
    }

    this._searchAbortController = new AbortController();
    const signal = this._searchAbortController.signal;

    try {
      this._sendMessage({ type: 'PROGRESS', message: `Searching for "${query}"...` });
      const results = await searchPackages(query, 20, signal);
      if (signal.aborted) { return; }
      this._sendMessage({ type: 'SEARCH_RESULTS', results });
      this._sendMessage({ type: 'PROGRESS', message: null as unknown as string });
    } catch (error: unknown) {
      if (signal.aborted) { return; }
      console.error('[npm-nexus] Search failed:', error);
      this._sendMessage({ type: 'SEARCH_RESULTS', results: [] });
      const errMsg = error instanceof Error ? error.message : String(error);
      if (!errMsg.includes('429')) {
        vscode.window.showErrorMessage(`Search failed: ${errMsg}`);
      }
    } finally {
      if (this._searchAbortController?.signal === signal) { this._searchAbortController = null; }
    }
  }

  private _sendMessage(message: HostToWebviewMessage): void {
    this._panel.webview.postMessage(message);
  }

  private _update(): void {
    this._panel.webview.html = getHtmlForWebview(this._panel.webview, this._extensionUri);
  }

  public dispose(): void {
    NpmNexusPanel.currentPanel = undefined;
    if (this._fileWatcherDebounce) { clearTimeout(this._fileWatcherDebounce); }
    this._panel.dispose();
    while (this._disposables.length) {
      const disposable = this._disposables.pop();
      if (disposable) { disposable.dispose(); }
    }
  }
}
