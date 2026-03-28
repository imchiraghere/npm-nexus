import { Dependency } from '@shared/index';

interface StatsBarProps {
  dependencies: Dependency[];
}

export function StatsBar({ dependencies }: StatsBarProps) {
  const total = dependencies.length;
  const dev = dependencies.filter(d => d.type === 'devDependencies').length;
  
  const updates = dependencies.filter(d => 
    !d.isIgnored && 
    d.updateAvailable && 
    d.semverUpdateType && 
    d.semverUpdateType !== 'none'
  ).length;

  const vulnerabilities = dependencies.filter(d => d.hasVulnerabilities).length;

  return (
    <div className="glass-panel" style={{ display: 'flex', gap: '24px', padding: '16px 24px', marginBottom: '24px' }}>
      <div className="stat-card">
        <div style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
          Total Packages
        </div>
        <div style={{ fontSize: '24px', fontWeight: 'bold', display: 'flex', alignItems: 'baseline', gap: '8px' }}>
          {total}
          <span style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 'normal' }}>
            ({total - dev} prod / {dev} dev)
          </span>
        </div>
      </div>

      <div style={{ width: '1px', background: 'var(--glass-border)' }}></div>

      <div className="stat-card">
        <div style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
          Updates Available
        </div>
        <div style={{ fontSize: '24px', fontWeight: 'bold', color: updates > 0 ? 'var(--accent)' : 'var(--text-main)' }}>
          {updates}
        </div>
      </div>

      <div style={{ width: '1px', background: 'var(--glass-border)' }}></div>

      <div className="stat-card">
        <div style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
          Vulnerabilities
        </div>
        <div style={{ fontSize: '24px', fontWeight: 'bold', color: vulnerabilities > 0 ? 'var(--danger)' : 'var(--success)' }}>
          {vulnerabilities}
        </div>
      </div>
    </div>
  );
}
