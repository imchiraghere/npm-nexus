import { useState, useEffect } from 'react';
import type { SearchResult } from '@shared/index';

interface SearchPanelProps {
  onSearch: (query: string) => void;
  onInstall: (packageName: string, version: string, isDev: boolean) => void;
  results: SearchResult[];
  isSearching: boolean;
}

export function SearchPanel({ onSearch, onInstall, results, isSearching }: SearchPanelProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
    }, 800);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (debouncedQuery.trim().length >= 2) {
      onSearch(debouncedQuery);
    } else if (debouncedQuery.length === 0) {
      onSearch('');
    }
  }, [debouncedQuery, onSearch]);

  const handleInstall = (pkg: SearchResult, isDev: boolean) => {
    onInstall(pkg.name, pkg.version, isDev);
  };

  const isTyping = query !== debouncedQuery;
  const showLoader = isSearching || isTyping;

  return (
    <div className="glass-panel" style={{ padding: '20px', marginBottom: '24px' }}>
      <div style={{ display: 'flex', gap: '12px', marginBottom: '16px' }}>
        <input
          type="text"
          className="glass-input"
          style={{ flexGrow: 1, padding: '10px 16px', fontSize: '14px' }}
          placeholder="🔍 Search packages on npm registry..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {showLoader && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '40px' }}>
            <div className="loader" style={{ width: '20px', height: '20px', borderWidth: '2px' }}></div>
          </div>
        )}
      </div>

      {results.length > 0 && (
        <div style={{ 
          maxHeight: '300px', 
          overflowY: 'auto', 
          border: '1px solid var(--glass-border)', 
          borderRadius: '8px',
          background: 'rgba(0,0,0,0.1)'
        }}>
          {results.map((pkg, idx) => (
            <div key={pkg.name} style={{ 
              padding: '12px', 
              borderBottom: idx < results.length - 1 ? '1px solid var(--glass-border)' : 'none',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '4px', color: 'var(--accent)' }}>
                  {pkg.name} <span style={{ color: 'var(--text-muted)', fontSize: '12px', fontWeight: 'normal' }}>v{pkg.version}</span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '8px', maxWidth: '500px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {pkg.description}
                </div>
                {pkg.keywords && pkg.keywords.length > 0 && (
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                    {pkg.keywords.slice(0, 3).map(kw => (
                      <span key={kw} style={{ 
                        fontSize: '10px', 
                        background: 'rgba(255,255,255,0.05)', 
                        padding: '2px 6px', 
                        borderRadius: '4px',
                        color: 'var(--text-muted)'
                      }}>{kw}</span>
                    ))}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button 
                  className="glass-button primary" 
                  style={{ padding: '6px 12px', fontSize: '12px' }}
                  onClick={() => handleInstall(pkg, false)}
                >
                  Prod
                </button>
                <button 
                  className="glass-button" 
                  style={{ padding: '6px 12px', fontSize: '12px', background: 'rgba(255,255,255,0.05)' }}
                  onClick={() => handleInstall(pkg, true)}
                >
                  Dev
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      
      {debouncedQuery && !isSearching && results.length === 0 && (
        <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
          No packages found matching "{debouncedQuery}"
        </div>
      )}
    </div>
  );
}
