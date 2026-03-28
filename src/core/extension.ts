import * as vscode from 'vscode';
import * as path from 'path';
import { NpmNexusPanel } from './webviewPanel';
import { setGlobalStorageUri } from '../services/cacheService';
import { NpmNexusSidebarProvider } from './sidebarProvider';

export function activate(context: vscode.ExtensionContext): void {
  console.log('[npm-nexus] Extension is now active');

  setGlobalStorageUri(context.globalStorageUri);

  const openManagerCommand = vscode.commands.registerCommand(
    'npm-nexus.openManager',
    async (resource?: vscode.Uri) => {
      const workspaceFolders = vscode.workspace.workspaceFolders;
      if (!workspaceFolders || workspaceFolders.length === 0) {
        vscode.window.showErrorMessage(
          'NPM Nexus: No workspace folder is open. Please open a folder containing a package.json file.'
        );
        return;
      }

      let workspaceRoot = workspaceFolders[0]!.uri.fsPath;
      let preferredProjectPath: string | undefined;

      const activeUri = resource || vscode.window.activeTextEditor?.document.uri;
      if (activeUri && activeUri.scheme === 'file') {
        const folder = vscode.workspace.getWorkspaceFolder(activeUri);
        if (folder) { workspaceRoot = folder.uri.fsPath; }
        const isPackageJson = path.basename(activeUri.fsPath).toLowerCase() === 'package.json';
        preferredProjectPath = isPackageJson ? path.dirname(activeUri.fsPath) : activeUri.fsPath;
      }

      try {
        await NpmNexusPanel.createOrShow(
          context.extensionUri,
          context.globalStorageUri,
          workspaceRoot,
          preferredProjectPath
        );
      } catch (error) {
        vscode.window.showErrorMessage(
          `NPM Nexus: Failed to open manager - ${error instanceof Error ? error.message : String(error)}`
        );
      }
    }
  );

  const refreshCommand = vscode.commands.registerCommand('npm-nexus.refresh', async () => {
    vscode.window.showInformationMessage('NPM Nexus: Refreshing dependencies...');
    vscode.commands.executeCommand('npm-nexus.openManager');
  });

  const sidebarProvider = new NpmNexusSidebarProvider();
  const sidebarDisposable = vscode.window.registerWebviewViewProvider('npm-nexus.sidebar', sidebarProvider, {
    webviewOptions: { retainContextWhenHidden: true },
  });

  context.subscriptions.push(openManagerCommand);
  context.subscriptions.push(refreshCommand);
  context.subscriptions.push(sidebarDisposable);
}

export function deactivate(): void {
  console.log('[npm-nexus] Extension is now deactivated');
}
