/**
 * Service for running security audits
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import { detectPackageManager, getAuditCommand, parseAuditOutput, PackageManager } from './packageManagerService';

const execAsync = promisify(exec);
const DEFAULT_AUDIT_CACHE_TTL_MS = 5 * 60 * 1000;

export interface Vulnerability {
  id: string;
  title: string;
  severity: 'info' | 'low' | 'moderate' | 'high' | 'critical';
  packageName: string;
  vulnerableVersions: string;
  patchedVersions: string;
  overview: string;
}

export interface AuditResult {
  vulnerabilities: Vulnerability[];
  metadata: {
    vulnerabilities: {
      info: number;
      low: number;
      moderate: number;
      high: number;
      critical: number;
    };
    totalDependencies: number;
  };
}

interface AuditCacheEntry {
  result: AuditResult;
  timestamp: number;
}

const auditCache = new Map<string, AuditCacheEntry>();

const EMPTY_AUDIT_RESULT: AuditResult = {
  vulnerabilities: [],
  metadata: {
    vulnerabilities: { info: 0, low: 0, moderate: 0, high: 0, critical: 0 },
    totalDependencies: 0,
  },
};

export async function runAudit(
  projectPath: string,
  options: { forceRefresh?: boolean; ttlMs?: number } = {}
): Promise<AuditResult> {
  const ttlMs = options.ttlMs ?? DEFAULT_AUDIT_CACHE_TTL_MS;
  const cached = auditCache.get(projectPath);

  if (!options.forceRefresh && cached && Date.now() - cached.timestamp < ttlMs) {
    return cached.result;
  }

  const packageManager = await detectPackageManager(projectPath);
  const auditCommand = getAuditCommand(packageManager);

  try {
    const { stdout } = await execAsync(auditCommand, {
      cwd: projectPath,
      timeout: 60000,
      maxBuffer: 10 * 1024 * 1024,
    });

    const parsed = parseAuditOutput(packageManager, stdout);
    const result: AuditResult = {
      vulnerabilities: parsed.vulnerabilities.map(v => ({ ...v, overview: v.title })),
      metadata: { vulnerabilities: parsed.metadata.vulnerabilities, totalDependencies: 0 },
    };

    auditCache.set(projectPath, { result, timestamp: Date.now() });
    return result;
  } catch (error) {
    if (error instanceof Error && 'stdout' in error) {
      const stdout = (error as { stdout: string }).stdout;
      if (stdout) {
        const parsed = parseAuditOutput(packageManager, stdout);
        const result: AuditResult = {
          vulnerabilities: parsed.vulnerabilities.map(v => ({ ...v, overview: v.title })),
          metadata: { vulnerabilities: parsed.metadata.vulnerabilities, totalDependencies: 0 },
        };
        auditCache.set(projectPath, { result, timestamp: Date.now() });
        return result;
      }
    }
    const emptyResult = { ...EMPTY_AUDIT_RESULT };
    auditCache.set(projectPath, { result: emptyResult, timestamp: Date.now() });
    return emptyResult;
  }
}

export function clearAuditCache(projectPath?: string): void {
  if (projectPath) {
    auditCache.delete(projectPath);
    return;
  }
  auditCache.clear();
}

export function hasVulnerabilities(auditResult: AuditResult, packageName: string): boolean {
  return auditResult.vulnerabilities.some(v => v.packageName === packageName);
}

export function getPackageVulnerabilityCount(auditResult: AuditResult, packageName: string): number {
  return auditResult.vulnerabilities.filter(v => v.packageName === packageName).length;
}

export { detectPackageManager, PackageManager };
