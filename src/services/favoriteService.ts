/**
 * Service to manage favorite packages
 * Persisted in workspace settings
 */

import * as vscode from 'vscode';

const SECTION = 'npm-nexus';
const SETTING_KEY = 'favoritePackages';

export class FavoriteService {
  private _getConfig(): vscode.WorkspaceConfiguration {
    return vscode.workspace.getConfiguration(SECTION);
  }

  getFavoritePackages(): string[] {
    return this._getConfig().get<string[]>(SETTING_KEY, []);
  }

  isFavorite(packageName: string): boolean {
    const favorites = this.getFavoritePackages();
    return favorites.includes(packageName);
  }

  async addFavorite(packageName: string): Promise<void> {
    const favorites = this.getFavoritePackages();
    if (!favorites.includes(packageName)) {
      favorites.push(packageName);
      await this._getConfig().update(SETTING_KEY, favorites, vscode.ConfigurationTarget.Workspace);
    }
  }

  async removeFavorite(packageName: string): Promise<void> {
    const favorites = this.getFavoritePackages();
    const filtered = favorites.filter(p => p !== packageName);
    await this._getConfig().update(SETTING_KEY, filtered, vscode.ConfigurationTarget.Workspace);
  }

  async toggleFavorite(packageName: string): Promise<boolean> {
    if (this.isFavorite(packageName)) {
      await this.removeFavorite(packageName);
      return false;
    } else {
      await this.addFavorite(packageName);
      return true;
    }
  }
}

let favoriteServiceInstance: FavoriteService | null = null;

export function getFavoriteService(): FavoriteService {
  if (!favoriteServiceInstance) {
    favoriteServiceInstance = new FavoriteService();
  }
  return favoriteServiceInstance;
}
