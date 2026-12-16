// Open link for other tools (e.g. a Claude skill that has just built a page):
//   vscode://gustavberthelsen.sticky/open?b64=<base64url of the absolute file path, UTF-8>
// The path is base64url-encoded because VS Code decodes the query once, so a raw path with
// "&", "+" or "%" in it would arrive changed. Pure functions, no vscode import, so tests can load it.
'use strict';
const path = require('path');
const fs = require('fs');

const REVIEWABLE = /\.(html?|pdf)$/i;
const WIN = process.platform === 'win32';

function encodeOpenPath(file) {
  return Buffer.from(String(file), 'utf8').toString('base64url');
}

function insideAny(full, folders) {
  const norm = (p) => (WIN ? p.toLowerCase() : p);
  return folders.some((f) => {
    let root;
    try { root = fs.realpathSync(f); } catch (_) { return false; }
    const r = root.endsWith(path.sep) ? root : root + path.sep;
    return norm(full) === norm(root) || norm(full).startsWith(norm(r));
  });
}

/**
 * Turn an open link into a file to review.
 * uriPath: the link's path ("/open"); query: its (decoded) query string; folders: open workspace folder paths.
 * Returns { file } or { error } (a message for the user).
 */
function resolveOpenTarget(uriPath, query, folders) {
  if (uriPath !== '/open') return { error: 'Unknown Sticky link: ' + uriPath };
  const m = /(?:^|&)b64=([A-Za-z0-9_-]+)/.exec(query || '');
  if (!m) return { error: 'The Sticky link has no file (expected ?b64=…).' };
  const raw = Buffer.from(m[1], 'base64url').toString('utf8');
  if (!raw || raw.includes('\0') || !path.isAbsolute(raw)) return { error: 'The Sticky link must name an absolute file path.' };
  if (!REVIEWABLE.test(raw)) return { error: 'Sticky opens .html, .htm and .pdf files only: ' + raw };
  let full;
  try { full = fs.realpathSync(raw); } catch (_) { return { error: 'File not found: ' + raw }; }
  if (!fs.statSync(full).isFile()) return { error: 'Not a file: ' + raw };
  if (!insideAny(full, folders || [])) {
    return { error: 'Sticky only opens links to files inside a folder open in this window: ' + raw };
  }
  return { file: full };
}

module.exports = { resolveOpenTarget, encodeOpenPath };
