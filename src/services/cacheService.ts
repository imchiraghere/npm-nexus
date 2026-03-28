/**
 * Cache service for NPM version data
 */

import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';

interface CacheEntry {
  latestVersion: string;
  lastPublishDate?: string;
  etag?: string;
  timestamp: number;
  isDeprecated?: boolean;
  deprecationMessage?: string;
  repositoryUrl?: string;
}

interface CacheData {
  version: string;
  entries: Record<string, CacheEntry>;
}

const CACHE_VERSION = '1.2';
const DEFAULT_TTL_HOURS = 24;
const MAX_ENTRIES = 500;

export class VersionCache {
  private cachePath: string;
  private cache: CacheData;
  private ttlMs: number;

  constructor(projectPath: string, storageUri: vscode.Uri | null, ttlHours: number = DEFAULT_TTL_HOURS) {
    if (storageUri) {
      const projectHash = this._getProjectHash(projectPath);
      this.cachePath = path.join(storageUri.fsPath, `cache-${projectHash}.json`);
    } else {
      this.cachePath = path.join(projectPath, '.vscode', '.npm-nexus-cache.json');
    }
    this.ttlMs = ttlHours * 60 * 60 * 1000;
    this.cache = { version: CACHE_VERSION, entries: {} };
  }

  private _getProjectHash(projectPath: string): string {
    return Buffer.from(projectPath).toString('base64').replace(/[+/=]/g, '_');
  }

  async load(): Promise<void> {
    try {
      if (fs.existsSync(this.cachePath)) {
        const content = await fs.promises.readFile(this.cachePath, 'utf-8');
        const data = JSON.parse(content) as CacheData;
        if (data.version === CACHE_VERSION) {
          this.cache = data;
        } else {
          this.cache = { version: CACHE_VERSION, entries: {} };
        }
      }
    } catch (error) {
      console.warn('[npm-nexus] Failed to load cache:', error);
      this.cache = { version: CACHE_VERSION, entries: {} };
    }
  }

  async save(): Promise<void> {
    try {
      const dir = path.dirname(this.cachePath);
      if (!fs.existsSync(dir)) {
        await fs.promises.mkdir(dir, { recursive: true });
      }
      await fs.promises.writeFile(this.cachePath, JSON.stringify(this.cache, null, 2));
    } catch (error) {
      console.warn('[npm-nexus] Failed to save cache:', error);
    }
  }

  get(packageName: string): CacheEntry | null {
    const entry = this.cache.entries[packageName];
    if (!entry) {
      return null;
    }
    const age = Date.now() - entry.timestamp;
    if (age > this.ttlMs) {
      return null;
    }
    return entry;
  }

  getStale(packageName: string): CacheEntry | null {
    return this.cache.entries[packageName] || null;
  }

  isStale(packageName: string): boolean {
    const entry = this.cache.entries[packageName];
    if (!entry) {
      return false;
    }
    const age = Date.now() - entry.timestamp;
    return age > this.ttlMs;
  }

  set(packageName: string, data: Omit<CacheEntry, 'timestamp'>): void {
    this.cache.entries[packageName] = {
      ...data,
      timestamp: Date.now(),
    };
    const entries = Object.entries(this.cache.entries);
    if (entries.length > MAX_ENTRIES) {
      entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
      const toRemove = entries.length - MAX_ENTRIES;
      for (let i = 0; i < toRemove; i++) {
        delete this.cache.entries[entries[i]![0]];
      }
    }
  }

  getAgeHours(packageName: string): number | null {
    const entry = this.cache.entries[packageName];
    if (!entry) {
      return null;
    }
    const age = Date.now() - entry.timestamp;
    return Math.round((age / (60 * 60 * 1000)) * 10) / 10;
  }

  clear(): void {
    this.cache.entries = {};
  }

  getStats(): { total: number; valid: number; stale: number } {
    const entries = Object.keys(this.cache.entries);
    const now = Date.now();
    let valid = 0;
    let stale = 0;
    for (const key of entries) {
      const entry = this.cache.entries[key]!;
      const age = now - entry.timestamp;
      if (age > this.ttlMs) {
        stale++;
      } else {
        valid++;
      }
    }
    return { total: entries.length, valid, stale };
  }

  cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of Object.entries(this.cache.entries)) {
      if (now - entry.timestamp > this.ttlMs) {
        delete this.cache.entries[key];
      }
    }
  }
}

const cacheInstances = new Map<string, VersionCache>();
let globalStorageUri: vscode.Uri | null = null;

export function setGlobalStorageUri(uri: vscode.Uri): void {
  globalStorageUri = uri;
}

export function getCache(projectPath: string): VersionCache {
  if (!cacheInstances.has(projectPath)) {
    cacheInstances.set(projectPath, new VersionCache(projectPath, globalStorageUri));
  }
  return cacheInstances.get(projectPath)!;
}

export function clearCache(projectPath: string): void {
  cacheInstances.delete(projectPath);
}
