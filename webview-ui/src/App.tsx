import { useState, useCallback, useMemo } from 'react';
import type { Dependency, ProjectInfo, VersionInfo, ColumnConfig, UpdateHistory, SearchResult } from '@shared/index';
import { useVsCodeApi, useVsCodeMessages } from './hooks/useVsCodeApi';
import { StatsBar } from './components/StatsBar';
import { FilterTabs } from './components/FilterTabs';
import { DependencyTable } from './components/DependencyTable';
import { SearchPanel } from './components/SearchPanel';
import { ToastNotification } from './components/ToastNotification';
import { ConfirmationModal } from './components/ConfirmationModal';
import './index.css';

function App() {
  const {
    isReady,
    requestDependencies,
    selectProject,
    updatePackage,
    updateAllPackages,
    rollbackLast,
    checkUpdates,
    refreshCache,
    toggleIgnorePackage,
    toggleFavoritePackage,
    searchPackages,
    installNewPackage,
    openExternal,
    uninstallPackage,
  } = useVsCodeApi();

  const [dependencies, setDependencies] = useState<Dependency[]>([]);
  const [packageName, setPackageName] = useState('Loading...');
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [currentProjectPath, setCurrentProjectPath] = useState<string>('');
  const [versions, setVersions] = useState<VersionInfo | null>(null);
  const [lastUpdate, setLastUpdate] = useState<UpdateHistory | null>(null);
  
  const [columnConfig, setColumnConfig] = useState<ColumnConfig>({
    size: true, type: true, lastUpdate: true, security: true, semverUpdate: true
  });

  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isUpdating, setIsUpdating] = useState<Record<string, boolean>>({});
  const [isUpdatingAll, setIsUpdatingAll] = useState(false);
  
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    title: string;
    message: React.ReactNode;
    confirmText?: string;
    isDanger?: boolean;
    onConfirm: () => void;
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {} });
  
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  useVsCodeMessages(useCallback((message) => {
    switch (message.type) {
      case 'DEPENDENCIES_DATA':
        setDependencies(message.dependencies);
        setPackageName(message.packageName);
        setColumnConfig(message.columnConfig);
        setIsLoading(false);
        setIsUpdating({});
        setIsUpdatingAll(false);
        if (message.projects) setProjects(message.projects);
        if (message.currentProjectPath) setCurrentProjectPath(message.currentProjectPath);
        if (message.versions) setVersions(message.versions);
        if (message.lastUpdate !== undefined) setLastUpdate(message.lastUpdate);
        break;
      
      case 'VERSION_CHECK_RESULT':
        setDependencies(prev => prev.map(dep => 
          dep.name === message.dependency.name ? {
            ...dep,
            latestVersion: message.latestVersion,
            semverUpdateType: message.semverUpdateType,
            lastPublishDate: message.lastPublishDate,
            hasVulnerabilities: message.dependency.hasVulnerabilities,
            vulnerabilityCount: message.dependency.vulnerabilityCount,
            updateAvailable: message.semverUpdateType && message.semverUpdateType !== 'none',
            isDeprecated: message.isDeprecated,
            deprecationMessage: message.deprecationMessage,
            repositoryUrl: message.repositoryUrl,
          } : dep
        ));
        break;

      case 'IGNORE_TOGGLED':
        setDependencies(prev => prev.map(dep => 
          dep.name === message.packageName ? { ...dep, isIgnored: message.isIgnored } : dep
        ));
        break;

      case 'FAVORITE_TOGGLED':
        setDependencies(prev => prev.map(dep => 
          dep.name === message.packageName ? { ...dep, isFavorite: message.isFavorite } : dep
        ));
        break;

      case 'SEARCH_RESULTS':
        setSearchResults(message.results);
        setIsSearching(false);
        break;

      case 'PROGRESS':
        if (message.message) {
          setIsSearching(true);
        } else {
          setIsSearching(false);
        }
        break;
      
      case 'UPDATE_RESULT':
      case 'INSTALL_RESULT':
      case 'UNINSTALL_RESULT':
      case 'ROLLBACK_RESULT':
        setIsUpdating({});
        setIsUpdatingAll(false);
        setToast({
          message: message.message,
          type: message.success ? 'success' : 'error'
        });
        break;

      case 'ERROR':
        setIsLoading(false);
        setToast({ message: message.message, type: 'error' });
        break;
    }
  }, []));

  const filteredDependencies = useMemo(() => {
    return dependencies.filter(dep => {
      switch (activeTab) {
        case 'updates': return !dep.isIgnored && dep.updateAvailable && dep.semverUpdateType !== 'none';
        case 'vulnerable': return dep.hasVulnerabilities || dep.isDeprecated;
        case 'dev': return dep.type === 'devDependencies';
        case 'peer': return dep.type === 'peerDependencies';
        case 'favorites': return dep.isFavorite; // Assuming we add this flag to types later
        default: return true;
      }
    });
  }, [dependencies, activeTab]);

  const handleUpdateAll = () => {
    const upgradable = filteredDependencies.filter(d => 
      !d.isIgnored && d.updateAvailable && d.latestVersion
    );
    if (upgradable.length === 0) return;

    setModalState({
      isOpen: true,
      title: 'Bulk Update Packages',
      message: `Are you sure you want to update ${upgradable.length} visible package(s) to their latest versions?`,
      confirmText: 'Update All',
      onConfirm: () => {
        setIsUpdatingAll(true);
        const updates = upgradable.map(d => ({
          name: d.name,
          version: d.latestVersion!,
          currentVersion: d.declaredVersion
        }));
        updateAllPackages(updates);
      }
    });
  };

  const handleUpdateSingle = (pkg: string, version: string, current: string) => {
    setModalState({
      isOpen: true,
      title: 'Update Package',
      message: (
        <div>
          Are you sure you want to update <strong>{pkg}</strong>?<br/>
          Current Version: <strong style={{ color: 'var(--text-muted)' }}>{current}</strong><br/>
          Latest Version: <strong style={{ color: 'var(--accent)' }}>{version}</strong>
        </div>
      ),
      confirmText: 'Update',
      onConfirm: () => {
        setIsUpdating(prev => ({ ...prev, [pkg]: true }));
        updatePackage(pkg, version, current);
      }
    });
  };

  const handleUninstall = (pkg: string) => {
    setModalState({
      isOpen: true,
      title: 'Uninstall Package',
      message: <span>Are you sure you want to completely uninstall <strong>{pkg}</strong> from this project?</span>,
      confirmText: 'Uninstall',
      isDanger: true,
      onConfirm: () => {
        uninstallPackage(pkg);
      }
    });
  };

  const handleSearch = (query: string) => {
    searchPackages(query);
  };

  const handleInstall = (pkg: string, version: string, isDev: boolean) => {
    setToast({ message: `Installing ${pkg}...`, type: 'info' });
    installNewPackage(pkg, version, isDev);
  };

  if (!isReady) return null;

  return (
    <div className="app-container">
      <ConfirmationModal
        isOpen={modalState.isOpen}
        title={modalState.title}
        message={modalState.message}
        confirmText={modalState.confirmText}
        isDanger={modalState.isDanger}
        onConfirm={modalState.onConfirm}
        onCancel={() => setModalState(prev => ({ ...prev, isOpen: false }))}
      />

      {toast && (
        <ToastNotification 
          message={toast.message} 
          type={toast.type} 
          onClose={() => setToast(null)} 
        />
      )}

      {isLoading && (
        <div className="loading-overlay">
          <div className="loader"></div>
          <div style={{ fontWeight: 500, letterSpacing: '1px' }}>Analyzing Workspace...</div>
        </div>
      )}

      <header className="app-header glass-panel">
        <div className="flex-col gap-2">
          <div className="header-title">
            <span className="header-icon">⚡</span>
            <h1 style={{ fontSize: '20px', fontWeight: 600, background: 'linear-gradient(135deg, var(--primary), var(--accent))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              NPM Nexus
            </h1>
          </div>
          {versions && (
            <div className="text-sm text-muted">
              Node <span className="font-semibold" style={{ color: '#10b981' }}>v{versions.nodeVersion}</span> | 
              Manager <span className="font-semibold" style={{ color: '#06b6d4' }}>v{versions.packageManagerVersion}</span>
            </div>
          )}
        </div>

        <div className="header-controls">
          {projects.length > 1 && (
            <select 
              className="project-select" 
              value={currentProjectPath} 
              onChange={e => {
                setIsLoading(true);
                selectProject(e.target.value);
              }}
            >
              {projects.map(p => (
                <option key={p.path} value={p.path} style={{ background: '#0f0f1a' }}>
                  {p.name} {p.relativePath !== '.' ? `(${p.relativePath})` : ''}
                </option>
              ))}
            </select>
          )}

          <button className="glass-button" onClick={() => {
            setIsLoading(true);
            refreshCache();
          }} title="Refresh packages & clear cache">
            🔄 Refresh
          </button>
        </div>
      </header>

      <StatsBar dependencies={dependencies} />

      <SearchPanel 
        onSearch={handleSearch} 
        onInstall={handleInstall} 
        results={searchResults} 
        isSearching={isSearching} 
      />

      <div className="glass-panel" style={{ padding: '24px' }}>
        <div className="flex justify-between items-center" style={{ marginBottom: '24px' }}>
          <FilterTabs activeTab={activeTab} onTabChange={setActiveTab} />
          
          <div className="flex gap-2">
            {lastUpdate && activeTab !== 'search' && (
              <button className="glass-button danger" onClick={rollbackLast} title={`Rollback ${lastUpdate.packages.length} package(s)`}>
                ↩️ Rollback Last Update
              </button>
            )}

            <button 
              className="glass-button primary" 
              onClick={handleUpdateAll}
              disabled={isUpdatingAll || filteredDependencies.filter(d => d.updateAvailable && !d.isIgnored).length === 0}
            >
              {isUpdatingAll ? '⏳ Updating...' : `⚡ Update Visible (${filteredDependencies.filter(d => d.updateAvailable && !d.isIgnored).length})`}
            </button>
          </div>
        </div>

        <DependencyTable 
          dependencies={filteredDependencies} 
          columnConfig={columnConfig} 
          lastUpdate={lastUpdate}
          onUpdate={handleUpdateSingle}
          onToggleIgnore={toggleIgnorePackage}
          onToggleFavorite={toggleFavoritePackage}
          onUninstall={handleUninstall}
          onOpenRepo={openExternal}
          isUpdating={isUpdating}
        />
      </div>
    </div>
  );
}

export default App;
