interface FilterTabsProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export const TABS = [
  { id: 'all', label: 'All Packages', icon: '📦' },
  { id: 'updates', label: 'Updates', icon: '🔄' },
  { id: 'vulnerable', label: 'Vulnerable', icon: '🛡️' },
  { id: 'dev', label: 'Dev', icon: '🛠️' },
  { id: 'peer', label: 'Peer', icon: '🤝' },
  { id: 'favorites', label: 'Favorites', icon: '⭐' }
];

export function FilterTabs({ activeTab, onTabChange }: FilterTabsProps) {
  return (
    <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--glass-border)', paddingBottom: '12px', marginBottom: '16px', paddingTop: "10px", overflowX: 'auto' }}>
      {TABS.map(tab => (
        <button
          key={tab.id}
          onClick={() => onTabChange(tab.id)}
          className={`glass-button ${activeTab === tab.id ? 'primary' : ''}`}
          style={{
            whiteSpace: 'nowrap',
            borderBottom: activeTab === tab.id ? 'none' : '',
            padding: '6px 12px',
          }}
        >
          <span style={{ fontSize: '14px' }}>{tab.icon}</span> {tab.label}
        </button>
      ))}
    </div>
  );
}
