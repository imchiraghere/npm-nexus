import type { Dependency, ColumnConfig, UpdateHistory } from '@shared/index';

interface DependencyTableProps {
  dependencies: Array<Dependency>;
  columnConfig: ColumnConfig;
  lastUpdate: UpdateHistory | null;
  onUpdate: (pkg: string, version: string, current: string) => void;
  onToggleIgnore: (pkg: string, current: string) => void;
  onToggleFavorite: (pkg: string) => void;
  onUninstall: (pkg: string) => void;
  onOpenRepo: (url: string) => void;
  isUpdating: Record<string, boolean>;
}

export function DependencyTable({
  dependencies,
  columnConfig,
  lastUpdate,
  onUpdate,
  onToggleIgnore,
  onToggleFavorite,
  onUninstall,
  onOpenRepo,
  isUpdating,
}: DependencyTableProps) {
  if (dependencies.length === 0) {
    return (
      <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
        No packages found matching the current filter.
      </div>
    );
  }

  const rolledBackPackages = lastUpdate?.packages.map(p => p.name) || [];

  return (
    <div className="glass-panel" style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--glass-border)' }}>
            <th style={{ padding: '16px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Package</th>
            <th style={{ padding: '16px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Current</th>
            <th style={{ padding: '16px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Latest</th>
            {columnConfig.semverUpdate && (
              <th style={{ padding: '16px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Semver</th>
            )}
            {columnConfig.size && (
              <th style={{ padding: '16px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Size</th>
            )}
            {columnConfig.type && (
              <th style={{ padding: '16px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Type</th>
            )}
            {columnConfig.lastUpdate && (
              <th style={{ padding: '16px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Published</th>
            )}
            {columnConfig.security && (
              <th style={{ padding: '16px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>Security</th>
            )}
            <th style={{ padding: '16px', fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600, textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {dependencies.map((dep, idx) => {
            const isRolledBack = rolledBackPackages.includes(dep.name);
            const isCurrentlyUpdating = isUpdating[dep.name];
            const hasUpdate = !dep.isIgnored && dep.updateAvailable && dep.semverUpdateType && dep.semverUpdateType !== 'none';
            const showWarningRow = dep.hasVulnerabilities || dep.isDeprecated;

            return (
              <tr
                key={dep.name}
                style={{
                  borderBottom: idx < dependencies.length - 1 ? '1px solid var(--glass-border)' : 'none',
                  background: showWarningRow ? 'rgba(239, 68, 68, 0.05)' : isRolledBack ? 'rgba(245, 158, 11, 0.05)' : 'transparent',
                  opacity: dep.isIgnored ? 0.5 : 1,
                  transition: 'background 0.2s',
                }}
              >
                <td style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 600, color: 'var(--accent)' }}>{dep.name}</span>
                    {dep.isFavorite && <span title="Favorite">⭐</span>}
                    {dep.isDeprecated && <span className="badge danger">Deprecated</span>}
                  </div>
                  {dep.repositoryUrl && (
                    <span
                      style={{ fontSize: '11px', color: 'var(--text-muted)', cursor: 'pointer', textDecoration: 'underline' }}
                      onClick={() => onOpenRepo(dep.repositoryUrl!)}
                      title="Open Repository"
                    >
                      View Source
                    </span>
                  )}
                </td>

                <td style={{ padding: '12px 16px', fontFamily: 'monospace', fontSize: '12px' }}>
                  {dep.installedVersion || dep.declaredVersion}
                </td>

                <td style={{ padding: '12px 16px', fontFamily: 'monospace', fontSize: '12px', color: hasUpdate ? 'var(--accent)' : 'inherit' }}>
                  {dep.latestVersion || 'checking...'}
                </td>

                {columnConfig.semverUpdate && (
                  <td style={{ padding: '12px 16px' }}>
                    {dep.semverUpdateType && dep.semverUpdateType !== 'none' && !dep.isIgnored && (
                      <span className={`badge ${dep.semverUpdateType}`}>
                        {dep.semverUpdateType.toUpperCase()}
                      </span>
                    )}
                  </td>
                )}

                {columnConfig.size && (
                  <td style={{ padding: '12px 16px', fontSize: '12px' }}>
                    {dep.size || '-'}
                  </td>
                )}

                {columnConfig.type && (
                  <td style={{ padding: '12px 16px', fontSize: '12px' }}>
                    <span style={{
                      padding: '2px 6px',
                      borderRadius: '4px',
                      background: 'rgba(255,255,255,0.05)',
                      color: 'var(--text-muted)'
                    }}>
                      {dep.type === 'devDependencies' ? 'dev' : dep.type === 'peerDependencies' ? 'peer' : 'prod'}
                    </span>
                  </td>
                )}

                {columnConfig.lastUpdate && (
                  <td style={{ padding: '12px 16px', fontSize: '12px', color: 'var(--text-muted)' }}>
                    {dep.lastPublishDate ? new Date(dep.lastPublishDate).toLocaleDateString() : '-'}
                  </td>
                )}

                {columnConfig.security && (
                  <td style={{ padding: '12px 16px' }}>
                    {dep.hasVulnerabilities ? (
                      <span className="badge danger" title={`${dep.vulnerabilityCount} vulnerabilities`}>
                        🛡️ {dep.vulnerabilityCount}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--success)', opacity: 0.5 }}>✓</span>
                    )}
                  </td>
                )}

                <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center' }}>
                    {hasUpdate && !isCurrentlyUpdating && (
                      <button
                        className="glass-button primary"
                        style={{ padding: '4px 8px', fontSize: '11px' }}
                        onClick={() => onUpdate(dep.name, dep.latestVersion!, dep.declaredVersion)}
                      >
                        Update
                      </button>
                    )}

                    {isCurrentlyUpdating && (
                      <div className="loader" style={{ width: '16px', height: '16px', borderWidth: '2px', marginRight: '8px' }}></div>
                    )}

                    <button
                      className="glass-button"
                      style={{ padding: '4px', fontSize: '13px', background: 'transparent', border: 'none', color: dep.isFavorite ? '#fbbf24' : 'var(--text-muted)' }}
                      onClick={() => onToggleFavorite(dep.name)}
                      title={dep.isFavorite ? "Remove from favorites" : "Add to favorites"}
                    >
                      {dep.isFavorite ? '⭐' : '☆'}
                    </button>

                    <button
                      className="glass-button"
                      style={{ padding: '4px', fontSize: '13px', background: 'transparent', border: 'none', color: dep.isIgnored ? 'var(--warning)' : 'var(--text-muted)' }}
                      onClick={() => onToggleIgnore(dep.name, dep.declaredVersion)}
                      title={dep.isIgnored ? "Unignore package" : "Ignore updates"}
                    >
                      {dep.isIgnored ? '🫣' : '😳'}
                      {/* {dep.isIgnored ? '🔕' : '🔔'} */}
                    </button>

                    <button
                      className="glass-button danger"
                      style={{ padding: '4px 8px', fontSize: '11px', background: 'transparent', border: 'none' }}
                      onClick={() => onUninstall(dep.name)}
                      title="Uninstall"
                    >
                      🗑️
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
