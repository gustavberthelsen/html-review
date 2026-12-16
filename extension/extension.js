// Sticky for VS Code: opens an HTML page or PDF in an editor tab with a sticky-note overlay,
// and relays "→ Claude" notes from the page into the Claude Code chat panel.
'use strict';
const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const reviewServer = require('./server');
const { resolveOpenTarget } = require('./uri');

const MAC = process.platform === 'darwin';
const PASTE_KEY = MAC ? '⌘V' : 'Ctrl+V';
const panels = new Map();   // file path -> WebviewPanel
const servers = new Map();  // root folder -> Promise<server>

function activate(context) {
  context.subscriptions.push(vscode.commands.registerCommand('sticky.open', (uri) => open(uri, context)));
  // vscode://gustavberthelsen.sticky/open?b64=<base64url path>: lets a tool (e.g. a Claude skill) open a page here
  context.subscriptions.push(vscode.window.registerUriHandler({
    handleUri(link) {
      if (!vscode.workspace.isTrusted) { vscode.window.showWarningMessage('Sticky works in trusted folders only.'); return; }
      const folders = (vscode.workspace.workspaceFolders || []).filter((f) => f.uri.scheme === 'file').map((f) => f.uri.fsPath);
      const r = resolveOpenTarget(link.path, link.query, folders);
      if (r.error) { vscode.window.showWarningMessage(r.error); return; }
      return open(vscode.Uri.file(r.file), context);
    },
  }));
}

async function deactivate() {
  const all = [...servers.values()];
  servers.clear();
  await Promise.all(all.map((p) => p.then((s) => s.close(), () => undefined)));
}

// The server root decides which neighbouring files (CSS, images) the page can load:
// the workspace folder that contains the file, else the file's own folder.
function rootFor(uri) {
  const ws = vscode.workspace.getWorkspaceFolder(uri);
  return ws && ws.uri.scheme === 'file' ? ws.uri.fsPath : path.dirname(uri.fsPath);
}

function serverFor(root) {
  const key = fs.realpathSync(root);
  if (!servers.has(key)) {
    const p = reviewServer.start({ root: key });
    p.catch(() => servers.delete(key));
    servers.set(key, p);
  }
  return servers.get(key);
}

async function open(uri, context) {
  if (!(uri instanceof vscode.Uri)) {
    const ed = vscode.window.activeTextEditor;
    uri = ed && ed.document.uri;
  }
  if (!uri || uri.scheme !== 'file' || !/\.(html?|pdf)$/i.test(uri.fsPath)) {
    const picked = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { 'HTML or PDF': ['html', 'htm', 'pdf'] } });
    if (!picked || !picked.length) return;
    uri = picked[0];
  }
  const file = uri.fsPath;
  const existing = panels.get(file);
  if (existing) { existing.reveal(); return; }

  let url;
  try {
    const server = await serverFor(rootFor(uri));
    const u = new URL(server.urlFor(file));
    u.searchParams.set('vscode', '1');
    url = u.toString();
  } catch (e) {
    vscode.window.showErrorMessage('Sticky could not start: ' + e.message);
    return;
  }

  const panel = vscode.window.createWebviewPanel('sticky', 'Sticky · ' + path.basename(file), vscode.ViewColumn.Beside,
    { enableScripts: true, retainContextWhenHidden: true });
  panel.iconPath = new vscode.ThemeIcon('comment-discussion');
  panel.webview.html = pageHtml(url);
  panels.set(file, panel);
  panel.onDidDispose(() => panels.delete(file), null, context.subscriptions);
  panel.webview.onDidReceiveMessage((m) => {
    if (m && m.type === 'send' && typeof m.text === 'string') deliver(m.text.slice(0, 4000));
  }, null, context.subscriptions);
}

function pageHtml(url) {
  const nonce = require('crypto').randomBytes(16).toString('base64');
  const origin = new URL(url).origin;
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src http://127.0.0.1:* http://localhost:*; script-src 'nonce-${nonce}'; style-src 'unsafe-inline';">
<style>html,body{margin:0;padding:0;height:100%;overflow:hidden;background:#fff}iframe{border:0;width:100%;height:100%;display:block}</style>
</head><body>
<iframe id="page" src="${esc(url)}" allow="local-network-access; clipboard-read; clipboard-write"></iframe>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const page = document.getElementById('page');
  const ORIGIN = ${JSON.stringify(origin)};
  // Tell the overlay who we are (on every load: the page reloads itself when the file changes)
  page.addEventListener('load', () => page.contentWindow.postMessage({ type: 'review:host' }, ORIGIN));
  window.addEventListener('message', (e) => {
    if (e.origin !== ORIGIN || e.source !== page.contentWindow || !e.data || e.data.type !== 'review:send') return;
    vscode.postMessage({ type: 'send', text: String(e.data.text) });
  });
</script>
</body></html>`;
}

// Put the note into Claude Code's chat input: copy, focus the chat, paste. The user presses Enter.
async function deliver(text) {
  await vscode.env.clipboard.writeText(text);
  const commands = await vscode.commands.getCommands(true);
  if (!commands.includes('claude-vscode.focus')) {
    vscode.window.showInformationMessage(`Note copied. Paste it into your Claude chat (${PASTE_KEY}). Tip: install the Claude Code extension to have notes pasted for you.`);
    return;
  }
  await vscode.commands.executeCommand('claude-vscode.focus');
  if (vscode.workspace.getConfiguration('sticky').get('autoPaste', true)) {
    await new Promise((r) => setTimeout(r, 400));
    try { await vscode.commands.executeCommand('editor.action.clipboardPasteAction'); } catch (_) { /* manual paste fallback */ }
    vscode.window.setStatusBarMessage(`$(comment-discussion) Note added to Claude's prompt. If it isn't there, press ${PASTE_KEY}`, 8000);
  } else {
    vscode.window.setStatusBarMessage(`$(comment-discussion) Note copied. Press ${PASTE_KEY} in Claude`, 8000);
  }
}

module.exports = { activate, deactivate, pageHtml };
