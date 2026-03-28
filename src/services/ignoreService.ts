/**
 * Service to manage ignored/pinned packages
 * Persisted in workspace settings
 */

import * as vscode from 'vscode';

export interface IgnoredPackage {
  name: string;
  reason?: string;
  pinnedVersion?: string;
}

const SECTION = 'npm-nexus';
const SETTING_KEY = 'ignoredPackages';

export class IgnoreService {
  private _getConfig(): vscode.WorkspaceConfiguration {
    return vscode.workspace.getConfiguration(SECTION);
  }

  getIgnoredPackages(): IgnoredPackage[] {
    return this._getConfig().get<IgnoredPackage[]>(SETTING_KEY, []);
  }

  isIgnored(packageName: string): boolean {
    const ignored = this.getIgnoredPackages();
    return ignored.some(p => p.name === packageName);
  }

  getIgnoreReason(packageName: string): string | undefined {
    const ignored = this.getIgnoredPackages();
    const pkg = ignored.find(p => p.name === packageName);
    return pkg?.reason;
  }

  async ignorePackage(packageName: string, reason?: string, pinnedVersion?: string): Promise<void> {
    const ignored = this.getIgnoredPackages();
    const filtered = ignored.filter(p => p.name !== packageName);
    filtered.push({ name: packageName, reason, pinnedVersion });
    await this._getConfig().update(SETTING_KEY, filtered, vscode.ConfigurationTarget.Workspace);
  }

  async unignorePackage(packageName: string): Promise<void> {
    const ignored = this.getIgnoredPackages();
    const filtered = ignored.filter(p => p.name !== packageName);
    await this._getConfig().update(SETTING_KEY, filtered, vscode.ConfigurationTarget.Workspace);
  }

  async toggleIgnore(packageName: string, currentVersion?: string): Promise<boolean> {
    if (this.isIgnored(packageName)) {
      await this.unignorePackage(packageName);
      return false;
    } else {
      await this.ignorePackage(packageName, undefined, currentVersion);
      return true;
    }
  }
}

let ignoreServiceInstance: IgnoreService | null = null;

export function getIgnoreService(): IgnoreService {
  if (!ignoreServiceInstance) {
    ignoreServiceInstance = new IgnoreService();
  }
  return ignoreServiceInstance;
}
