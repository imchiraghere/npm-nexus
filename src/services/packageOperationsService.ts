import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import type { HostToWebviewMessage, UpdateHistory } from '../../types';
import { runCommand } from '../utils/commandRunner';
import { clearAuditCache } from './auditService';
import { getInstallCommand, getPackageManagerInfo, getUninstallCommand, PackageManager } from './packageManagerService';
import { getInstalledVersion, getInstalledVersions } from './installedVersionService';

export class PackageOperationsService {
  constructor(
    private readonly sendMessage: (message: HostToWebviewMessage) => void,
    private readonly reloadDependencies: () => Promise<void>,
    private readonly setUpdateHistory: (history: UpdateHistory | null) => void
  ) {}

  public async updatePackage(
    packageName: string,
    version: string,
    currentVersion: string | undefined,
    currentProjectPath: string,
    currentPackageManager: PackageManager
  ): Promise<UpdateHistory | null> {
    let newHistory: UpdateHistory | null = null;
    const exactVersion = await getInstalledVersion(currentProjectPath, packageName);

    if (currentVersion) {
      newHistory = {
        timestamp: Date.now(),
        packages: [{
          name: packageName,
          previousDeclaredVersion: currentVersion,
          previousInstalledVersion: exactVersion || currentVersion,
          newVersion: version,
        }],
      };
    }

    try {
      const installCmd = getInstallCommand(currentPackageManager, packageName, version);
      const result = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: `Updating ${packageName}...`, cancellable: false },
        async () => runCommand(installCmd, { cwd: currentProjectPath, label: `Update ${packageName}@${version}` })
      );

      clearAuditCache(currentProjectPath);
      if (result.exitCode === 0) { this.setUpdateHistory(newHistory); }

      await new Promise(resolve => setTimeout(resolve, 300));
      await this.reloadDependencies();

      if (result.exitCode !== 0) {
        vscode.window.showErrorMessage(`Update failed for ${packageName} with exit code ${result.exitCode}.`);
      }

      this.sendMessage({
        type: 'UPDATE_RESULT',
        success: result.exitCode === 0,
        packageName,
        message: result.exitCode === 0 ? `Successfully updated ${packageName}` : `Update finished with exit code ${result.exitCode}`,
      });

      return result.exitCode === 0 ? newHistory : null;
    } catch (error) {
      this.sendMessage({
        type: 'UPDATE_RESULT',
        success: false,
        packageName,
        message: `Failed to update ${packageName}: ${error instanceof Error ? error.message : String(error)}`,
      });
      return null;
    }
  }

  public async updateAllPackages(
    packages: { name: string; version: string; currentVersion?: string }[],
    currentProjectPath: string,
    currentPackageManager: PackageManager
  ): Promise<UpdateHistory | null> {
    if (packages.length === 0) {
      vscode.window.showInformationMessage('No packages to update');
      return null;
    }

    const packageList = packages.map(p => `${p.name}@${p.version}`).join(' ');
    const packageNames = packages.map(p => p.name);
    const installedVersions = await getInstalledVersions(currentProjectPath, packageNames);

    const newHistory: UpdateHistory = {
      timestamp: Date.now(),
      packages: packages
        .filter(p => p.currentVersion)
        .map(p => ({
          name: p.name,
          previousDeclaredVersion: p.currentVersion!,
          previousInstalledVersion: installedVersions.get(p.name) || p.currentVersion!,
          newVersion: p.version,
        })),
    };

    try {
      const info = getPackageManagerInfo(currentPackageManager);
      const command = `${info.addCommand} ${packageList}`;
      const result = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: `Updating ${packages.length} package(s)...`, cancellable: false },
        async () => runCommand(command, { cwd: currentProjectPath, label: `Update ${packages.length} package(s)` })
      );

      clearAuditCache(currentProjectPath);
      if (result.exitCode === 0) { this.setUpdateHistory(newHistory); }

      await new Promise(resolve => setTimeout(resolve, 300));
      await this.reloadDependencies();

      if (result.exitCode !== 0) {
        vscode.window.showErrorMessage(`Update failed for ${packages.length} package(s) with exit code ${result.exitCode}.`);
      }

      this.sendMessage({
        type: 'UPDATE_RESULT',
        success: result.exitCode === 0,
        packageName: packages.map(p => p.name).join(', '),
        message: result.exitCode === 0 ? `Successfully updated ${packages.length} package(s)` : `Update finished with exit code ${result.exitCode}`,
      });

      return result.exitCode === 0 ? newHistory : null;
    } catch (error) {
      this.sendMessage({
        type: 'UPDATE_RESULT',
        success: false,
        packageName: packages.map(p => p.name).join(', '),
        message: `Failed to update packages: ${error instanceof Error ? error.message : String(error)}`,
      });
      vscode.window.showErrorMessage(`Failed to update packages: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }

  public async uninstallPackage(
    packageName: string,
    currentProjectPath: string,
    currentPackageManager: PackageManager
  ): Promise<void> {
    try {
      const exactVersion = await getInstalledVersion(currentProjectPath, packageName);
      const newHistory: UpdateHistory | null = exactVersion
        ? {
            timestamp: Date.now(),
            packages: [{ name: packageName, previousDeclaredVersion: exactVersion, previousInstalledVersion: exactVersion, newVersion: 'uninstalled' }],
          }
        : null;

      const uninstallCmd = getUninstallCommand(currentPackageManager, packageName);
      const result = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: `Uninstalling ${packageName}...`, cancellable: false },
        async () => runCommand(uninstallCmd, { cwd: currentProjectPath, label: `Uninstall ${packageName}` })
      );

      if (result.exitCode === 0 && newHistory) { this.setUpdateHistory(newHistory); }

      await new Promise(resolve => setTimeout(resolve, 300));
      await this.reloadDependencies();

      if (result.exitCode !== 0) {
        vscode.window.showErrorMessage(`Uninstall failed for ${packageName} with exit code ${result.exitCode}.`);
      }

      this.sendMessage({
        type: 'UNINSTALL_RESULT',
        packageName,
        success: result.exitCode === 0,
        message: result.exitCode === 0 ? `Successfully uninstalled ${packageName}` : `Uninstall finished with exit code ${result.exitCode}`,
      });
    } catch (error) {
      this.sendMessage({
        type: 'UNINSTALL_RESULT',
        packageName,
        success: false,
        message: `Failed to uninstall ${packageName}: ${error instanceof Error ? error.message : String(error)}`,
      });
      vscode.window.showErrorMessage(`Failed to uninstall package: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  public async installNewPackage(
    packageName: string,
    version: string,
    isDev: boolean,
    currentProjectPath: string,
    currentPackageManager: PackageManager
  ): Promise<void> {
    try {
      const info = getPackageManagerInfo(currentPackageManager);
      const devFlag = isDev ? info.devFlag || '--save-dev' : '';
      const versionSuffix = version ? `@${version}` : '';
      const command = `${info.addCommand} ${packageName}${versionSuffix} ${devFlag}`.trim();

      const result = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: `Installing ${packageName}...`, cancellable: false },
        async () => runCommand(command, { cwd: currentProjectPath, label: `Install ${packageName}${versionSuffix}` })
      );

      await new Promise(resolve => setTimeout(resolve, 300));
      await this.reloadDependencies();

      if (result.exitCode !== 0) {
        vscode.window.showErrorMessage(`Install failed for ${packageName} with exit code ${result.exitCode}.`);
      }

      this.sendMessage({
        type: 'INSTALL_RESULT',
        success: result.exitCode === 0,
        packageName,
        message: result.exitCode === 0 ? `Successfully installed ${packageName}` : `Install finished with exit code ${result.exitCode}`,
      });
    } catch (error) {
      this.sendMessage({
        type: 'INSTALL_RESULT',
        success: false,
        packageName,
        message: `Failed to install ${packageName}: ${error instanceof Error ? error.message : String(error)}`,
      });
      vscode.window.showErrorMessage(`Failed to install package: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  public async rollbackLastUpdate(
    updateHistory: UpdateHistory | null,
    currentProjectPath: string,
    currentPackageManager: PackageManager
  ): Promise<void> {
    if (!updateHistory || updateHistory.packages.length === 0) {
      this.sendMessage({ type: 'ROLLBACK_RESULT', success: false, message: 'No previous update to rollback' });
      return;
    }

    const packagesToRollback = updateHistory.packages;
    try {
      const info = getPackageManagerInfo(currentPackageManager);
      const installArgs = packagesToRollback.map(p => `${p.name}@${p.previousInstalledVersion}`).join(' ');
      const command = `${info.addCommand} ${installArgs}`;

      const result = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: `Rolling back ${packagesToRollback.length} package(s)...`, cancellable: false },
        async () => runCommand(command, { cwd: currentProjectPath, label: `Rollback ${packagesToRollback.length} package(s)` })
      );

      if (result.exitCode !== 0) {
        throw new Error(`Rollback finished with exit code ${result.exitCode}.`);
      }

      clearAuditCache(currentProjectPath);
      await this._restorePackageJsonVersions(packagesToRollback, currentProjectPath);
      this.setUpdateHistory(null);
      await this.reloadDependencies();

      this.sendMessage({
        type: 'ROLLBACK_RESULT',
        success: true,
        message: `Successfully rolled back ${packagesToRollback.length} package(s)`,
        rolledBackPackages: packagesToRollback.map(p => p.name),
      });
    } catch (error) {
      this.sendMessage({ type: 'ROLLBACK_RESULT', success: false, message: `Failed to rollback: ${error instanceof Error ? error.message : String(error)}` });
      vscode.window.showErrorMessage(`Failed to rollback: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async _restorePackageJsonVersions(
    packages: Array<{ name: string; previousDeclaredVersion: string; previousInstalledVersion: string; newVersion: string }>,
    currentProjectPath: string
  ): Promise<void> {
    try {
      const packageJsonPath = path.join(currentProjectPath, 'package.json');
      const content = await fs.promises.readFile(packageJsonPath, 'utf-8');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pkg: any = JSON.parse(content);
      for (const { name, previousDeclaredVersion } of packages) {
        if (pkg.dependencies && name in pkg.dependencies) {
          pkg.dependencies[name] = previousDeclaredVersion;
        } else if (pkg.devDependencies && name in pkg.devDependencies) {
          pkg.devDependencies[name] = previousDeclaredVersion;
        } else if (pkg.peerDependencies && name in pkg.peerDependencies) {
          pkg.peerDependencies[name] = previousDeclaredVersion;
        }
      }
      await fs.promises.writeFile(packageJsonPath, JSON.stringify(pkg, null, 2) + '\n');
    } catch (error) {
      console.error('[npm-nexus] Failed to restore package.json versions:', error);
    }
  }
}
