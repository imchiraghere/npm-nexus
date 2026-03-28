import * as vscode from 'vscode';
import { getNonce } from '../utils/nonce';

const EXTENSION_VERSION = '1.0.0';

export class NpmNexusSidebarProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'npm-nexus.sidebar';

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    webviewView.webview.options = { enableScripts: true };
    webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async message => {
      switch (message.type) {
        case 'OPEN_PANEL':
          await vscode.commands.executeCommand('npm-nexus.openManager');
          break;
        case 'OPEN_GITHUB':
          await vscode.env.openExternal(vscode.Uri.parse('https://github.com'));
          break;
      }
    });
  }

  private _getHtmlForWebview(_webview: vscode.Webview): string {
    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <title>NPM Nexus</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');

    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: 'Inter', var(--vscode-font-family), sans-serif;
      font-size: 13px;
      color: var(--vscode-foreground);
      background: var(--vscode-sideBar-background);
      padding: 16px 12px;
      line-height: 1.5;
    }

    .container {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    /* Hero */
    .hero {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 16px 12px;
      background: linear-gradient(135deg, rgba(124,58,237,0.15) 0%, rgba(6,182,212,0.1) 100%);
      border: 1px solid rgba(124,58,237,0.3);
      border-radius: 12px;
      text-align: center;
    }

    .logo {
      width: 52px;
      height: 52px;
      background: linear-gradient(135deg, #7c3aed 0%, #06b6d4 100%);
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 26px;
      box-shadow: 0 4px 16px rgba(124,58,237,0.4);
    }

    .name {
      font-size: 15px;
      font-weight: 700;
      background: linear-gradient(135deg, #a78bfa, #67e8f9);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }

    .badge {
      font-size: 10px;
      font-weight: 600;
      color: #a78bfa;
      background: rgba(124,58,237,0.2);
      border: 1px solid rgba(124,58,237,0.4);
      padding: 2px 8px;
      border-radius: 20px;
      letter-spacing: 0.5px;
    }

    .tagline {
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
      line-height: 1.5;
    }

    /* Open button */
    .open-btn {
      width: 100%;
      padding: 10px 16px;
      background: linear-gradient(135deg, #7c3aed, #06b6d4);
      color: #fff;
      border: none;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      transition: all 0.2s ease;
      box-shadow: 0 4px 12px rgba(124,58,237,0.3);
      letter-spacing: 0.3px;
    }

    .open-btn:hover {
      transform: translateY(-1px);
      box-shadow: 0 6px 20px rgba(124,58,237,0.45);
    }

    .open-btn:active {
      transform: translateY(0);
    }

    /* Feature pills */
    .features {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .features-title {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      color: var(--vscode-descriptionForeground);
      letter-spacing: 0.8px;
    }

    .feature-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      background: rgba(255,255,255,0.03);
      border: 1px solid rgba(255,255,255,0.06);
      border-radius: 6px;
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
    }

    .feature-icon {
      font-size: 13px;
      flex-shrink: 0;
    }

    /* Divider */
    .divider {
      height: 1px;
      background: rgba(255,255,255,0.06);
    }

    /* Tips */
    .tip {
      padding: 10px;
      background: rgba(6,182,212,0.08);
      border-left: 3px solid #06b6d4;
      border-radius: 0 6px 6px 0;
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
    }

    .tip strong {
      color: #67e8f9;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="hero">
      <div class="logo">⚡</div>
      <div class="name">NPM Nexus</div>
      <div class="badge">v${EXTENSION_VERSION}</div>
      <div class="tagline">Next-gen dependency manager with glassmorphism UI & advanced analytics</div>
    </div>

    <button class="open-btn" id="openBtn">
      ⚡ Open NPM Nexus
    </button>

    <div class="features">
      <div class="features-title">✨ Features</div>
      <div class="feature-item"><span class="feature-icon">📊</span>Live stats dashboard</div>
      <div class="feature-item"><span class="feature-icon">🛡️</span>Security vulnerability audit</div>
      <div class="feature-item"><span class="feature-icon">🔄</span>Bulk package updates</div>
      <div class="feature-item"><span class="feature-icon">🔍</span>Search & install from NPM</div>
      <div class="feature-item"><span class="feature-icon">↩️</span>One-click rollback</div>
      <div class="feature-item"><span class="feature-icon">⭐</span>Favorite packages</div>
    </div>

    <div class="divider"></div>

    <div class="tip">
      <strong>Pro Tip:</strong> Right-click any <code>package.json</code> in the Explorer to open NPM Nexus directly for that project.
    </div>
  </div>

  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    document.getElementById('openBtn').addEventListener('click', () => {
      vscode.postMessage({ type: 'OPEN_PANEL' });
    });
  </script>
</body>
</html>`;
  }
}
