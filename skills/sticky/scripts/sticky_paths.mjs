/**
 * sticky_paths.mjs: find the Sticky review server and overlay that crop.mjs needs.
 *
 * They live in the repo (extension/server.js, extension/media/overlay.js) and in the installed VS Code
 * extension (server.js, media/overlay.js). A plugin install has the repo around; a personal-skill install
 * (~/.claude/skills/sticky) does not, so fall back to the extension folder VS Code installed.
 *
 * Order: $STICKY_DIR, the repo this skill sits in, then installed extensions (newest first, skipping ones
 * VS Code marked obsolete) in VS Code, Insiders, VSCodium and Cursor.
 */
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../../..');            // plugin root = repo root, when there is one
const EXT_ID = 'gustavberthelsen.sticky';
const EXT_HOSTS = ['.vscode', '.vscode-insiders', '.vscode-oss', '.cursor'];

// A folder is usable if it has the server and overlay, in repo layout or extension layout
function layoutAt(dir) {
  for (const sub of ['extension', '']) {
    const server = path.join(dir, sub, 'server.js');
    const overlay = path.join(dir, sub, 'media', 'overlay.js');
    if (fs.existsSync(server) && fs.existsSync(overlay)) return { server, overlay };
  }
  return null;
}

const versionParts = (name) => (name.slice(EXT_ID.length + 1).match(/^\d+(\.\d+)*/) || ['0'])[0].split('.').map(Number);
function newerFirst(a, b) {
  const x = versionParts(a), y = versionParts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0);
  return 0;
}

function installedExtensions(home) {
  const found = [];
  for (const host of EXT_HOSTS) {
    const dir = path.join(home, host, 'extensions');
    let names;
    try { names = fs.readdirSync(dir).filter((n) => n.toLowerCase().startsWith(EXT_ID + '-')); } catch (_) { continue; }
    let obsolete = {};
    try { obsolete = JSON.parse(fs.readFileSync(path.join(dir, '.obsolete'), 'utf8')); } catch (_) { /* none */ }
    for (const n of names.filter((n) => !obsolete[n]).sort(newerFirst)) found.push(path.join(dir, n));
  }
  return found;
}

/** @returns {{server: string, overlay: string, source: string} | null} */
export function findSticky({ env = process.env, home = os.homedir(), repo = REPO } = {}) {
  const candidates = [];
  if (env.STICKY_DIR) candidates.push(env.STICKY_DIR);
  candidates.push(repo, ...installedExtensions(home));
  for (const dir of candidates) {
    const hit = layoutAt(dir);
    if (hit) return { ...hit, source: dir };
  }
  return null;
}

export const NOT_FOUND_HINT = 'Sticky\'s review server was not found. Install the Sticky VS Code extension (sticky-<version>.vsix from ' +
  'https://github.com/gustavberthelsen/sticky/releases/latest), or set STICKY_DIR to a Sticky checkout. Screenshot crops are optional: continue without them.';
