import * as vscode from 'vscode';
import { getNonce } from '../utils/nonce';

export function getHtmlForWebview(webview: vscode.Webview, extensionUri: vscode.Uri): string {
  const scriptPath = vscode.Uri.joinPath(extensionUri, 'out', 'webview', 'assets', 'index.js');
  const cssPath = vscode.Uri.joinPath(extensionUri, 'out', 'webview', 'assets', 'index.css');

  const scriptUri = webview.asWebviewUri(scriptPath);
  const cssUri = webview.asWebviewUri(cssPath);
  const cacheBuster = Date.now();
  const nonce = getNonce();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${webview.cspSource} 'unsafe-inline'; font-src ${webview.cspSource} https://fonts.gstatic.com; connect-src https:;">
  <title>NPM Nexus</title>
  <link rel="stylesheet" href="${cssUri}?v=${cacheBuster}">
</head>
<body>
  <div id="root"></div>
  <script nonce="${nonce}" src="${scriptUri}?v=${cacheBuster}"></script>
</body>
</html>`;
}
