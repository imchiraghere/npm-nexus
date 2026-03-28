import { useState, useCallback, useEffect, useRef } from 'react';
import type { Dependency, HostToWebviewMessage, WebviewToHostMessage } from '@shared/index';

declare global {
  interface Window {
    acquireVsCodeApi: () => {
      postMessage: (message: WebviewToHostMessage) => void;
      getState: () => any;
      setState: (state: any) => void;
    };
    initialLanguage?: string;
  }
}

/**
 * A utility wrapper around the acquireVsCodeApi() function, which enables
 * message passing and state management between the webview and extension
 * contexts.
 *
 * This utility also enables webview code to be run in a web browser-based
 * dev server by using native web browser features that mock the functionality
 * enabled by acquireVsCodeApi.
 */
class VSCodeAPIWrapper {
  private readonly vsCodeApi: any;

  constructor() {
    if (typeof window.acquireVsCodeApi === 'function') {
      this.vsCodeApi = window.acquireVsCodeApi();
    }
  }

  public postMessage(message: WebviewToHostMessage) {
    if (this.vsCodeApi) {
      this.vsCodeApi.postMessage(message);
    } else {
      console.log('Message to host:', message);
    }
  }

  public getState() {
    if (this.vsCodeApi) {
      return this.vsCodeApi.getState();
    } else {
      const state = localStorage.getItem('vscodeState');
      return state ? JSON.parse(state) : undefined;
    }
  }

  public setState(newState: any) {
    if (this.vsCodeApi) {
      return this.vsCodeApi.setState(newState);
    } else {
      localStorage.setItem('vscodeState', JSON.stringify(newState));
      return newState;
    }
  }
}

let vscodeApi: VSCodeAPIWrapper | null = null;
export function getVsCodeApi(): VSCodeAPIWrapper {
  if (!vscodeApi) {
    vscodeApi = new VSCodeAPIWrapper();
  }
  return vscodeApi;
}

export function useVsCodeMessages(onMessage: (message: HostToWebviewMessage) => void) {
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const message = event.data as HostToWebviewMessage;
      onMessage(message);
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onMessage]);
}

export function useVsCodeApi() {
  const [isReady, setIsReady] = useState(false);
  const apiRef = useRef<VSCodeAPIWrapper | null>(null);

  useEffect(() => {
    apiRef.current = getVsCodeApi();
    setIsReady(true);
  }, []);

  const requestDependencies = useCallback(() => {
    apiRef.current?.postMessage({ type: 'GET_DEPENDENCIES' });
  }, []);

  const selectProject = useCallback((path: string) => {
    apiRef.current?.postMessage({ type: 'SELECT_PROJECT', path });
  }, []);

  const updatePackage = useCallback((packageName: string, version: string, currentVersion?: string) => {
    apiRef.current?.postMessage({ type: 'UPDATE_PACKAGE', packageName, version, currentVersion });
  }, []);

  const updateAllPackages = useCallback((packages: { name: string; version: string; currentVersion?: string }[]) => {
    apiRef.current?.postMessage({ type: 'UPDATE_ALL_PACKAGES', packages });
  }, []);

  const rollbackLast = useCallback(() => {
    apiRef.current?.postMessage({ type: 'ROLLBACK_LAST' });
  }, []);

  const checkUpdates = useCallback((dependencies: Dependency[], forceRefresh: boolean = false) => {
    apiRef.current?.postMessage({ type: 'CHECK_UPDATES', dependencies, forceRefresh });
  }, []);

  const refreshCache = useCallback(() => {
    apiRef.current?.postMessage({ type: 'REFRESH_CACHE' });
  }, []);

  const toggleIgnorePackage = useCallback((packageName: string, currentVersion?: string) => {
    apiRef.current?.postMessage({ type: 'TOGGLE_IGNORE_PACKAGE', packageName, currentVersion });
  }, []);

  const toggleFavoritePackage = useCallback((packageName: string) => {
    apiRef.current?.postMessage({ type: 'TOGGLE_FAVORITE_PACKAGE', packageName });
  }, []);

  const searchPackages = useCallback((query: string) => {
    apiRef.current?.postMessage({ type: 'SEARCH_PACKAGES', query });
  }, []);

  const installNewPackage = useCallback((packageName: string, version: string, isDev: boolean) => {
    apiRef.current?.postMessage({ type: 'INSTALL_NEW_PACKAGE', packageName, version, isDev });
  }, []);

  const openExternal = useCallback((url: string) => {
    apiRef.current?.postMessage({ type: 'OPEN_EXTERNAL', url });
  }, []);

  const uninstallPackage = useCallback((packageName: string) => {
    apiRef.current?.postMessage({ type: 'UNINSTALL_PACKAGE', packageName });
  }, []);

  return {
    isReady,
    api: apiRef.current,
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
  };
}
