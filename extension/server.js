#!/usr/bin/env node
/*
 * Sticky server: serves a folder on http://127.0.0.1 and injects the sticky-note overlay
 * into every HTML page it serves (files on disk are never modified). PDFs open in a bundled
 * PDF.js viewer with the same overlay. Notes are saved next to the file:
 *   HTML: <dir>/.review/<stem>/feedback.json      PDF: <dir>/.review/<name.pdf>/feedback.json
 *
 * Used in-process by the VS Code extension (require('./server').start(...)), and from the
 * command line by the Claude skill's crop script:
 *   node server.js <file.html|file.pdf> [--root DIR] [--port N]     → prints "Open: <url>"
 *
 * Node.js 18+, no dependencies.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MEDIA = path.join(__dirname, 'media');
const VENDOR = path.join(MEDIA, 'vendor');
const PROTOCOL = 1;
const REVIEWABLE = /\.(html?|pdf)$/i;
const MAX_BODY = 2 * 1024 * 1024;
const SIDECAR_KIND = /^[a-z][a-z0-9-]{0,30}$/;   // POST /__review/sidecar → .review/<stem>/<kind>.json
const WIN = process.platform === 'win32';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8',
  '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.bmp': 'image/bmp',
  '.pdf': 'application/pdf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.wasm': 'application/wasm',
  '.bcmap': 'application/octet-stream', '.pfb': 'application/octet-stream', '.icc': 'application/octet-stream',
};

// ---------------------------------------------------------------- helpers (shared with tests)
function sidecarDir(file) {
  // HTML keeps the plain stem; other types keep their extension, so report.html and report.pdf get separate notes
  const base = path.basename(file);
  const name = /\.html?$/i.test(base) ? base.replace(/\.[^.]+$/, '') : base;
  return path.join(path.dirname(file), '.review', name);
}
const notesFile = (file) => path.join(sidecarDir(file), 'feedback.json');

function mtime(p) {
  try { return fs.statSync(p).mtimeMs / 1000; } catch (_) { return 0; }
}

function atomicWriteJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = path.join(path.dirname(file), '.tmp-' + crypto.randomBytes(6).toString('hex') + '.json');
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  for (let i = 0; ; i++) {
    try { fs.renameSync(tmp, file); return; } catch (e) {
      // Windows: the target can be briefly locked by a reader (antivirus, the skill's script)
      if (i >= 5 || !WIN) { try { fs.unlinkSync(tmp); } catch (_) { /* gone */ } throw e; }
      const until = Date.now() + 40 * (i + 1); while (Date.now() < until) { /* short spin */ }
    }
  }
}

/* The overlay owns comment/anchor/deletion; Claude owns status/reply. Claude stamps every write with
 * `claudeAt` (ISO-8601 UTC). Its status/reply win unless the user reopened the note later (`reopenedAt`).
 * This stops a stale overlay autosave from overwriting a fresh Claude reply. */
function mergeNotes(incoming, onDisk) {
  const byId = new Map((onDisk || []).map((n) => [n && n.id, n]));
  return (incoming || []).map((note) => {
    const d = byId.get(note && note.id);
    if (d && (d.claudeAt || '') > (note.reopenedAt || '') && (d.claudeAt || '') > (note.claudeAt || '')) {
      for (const k of ['status', 'reply', 'claudeAt']) if (k in d) note[k] = d[k];
    }
    return note;
  });
}

const htmlAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const quotePath = (rel) => rel.split('/').map(encodeURIComponent).join('/');
const sameFile = (a, b) => (WIN ? a.toLowerCase() === b.toLowerCase() : a === b);

function inside(root, full) {
  if (sameFile(root, full)) return true;
  const r = root.endsWith(path.sep) ? root : root + path.sep;
  return WIN ? full.toLowerCase().startsWith(r.toLowerCase()) : full.startsWith(r);
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// ---------------------------------------------------------------- server
/**
 * Start a review server for `root`. Resolves to { port, root, token, urlFor(file), close() }.
 * urlFor(file) gives the page URL for a file inside root.
 */
function start({ root, port = 0, host = '127.0.0.1' } = {}) {
  root = fs.realpathSync(path.resolve(root));
  const token = crypto.randomBytes(18).toString('base64url');
  let actualPort = port;

  const relUrl = (full) => '/' + path.relative(root, full).split(path.sep).join('/');
  const okHosts = () => ['127.0.0.1:' + actualPort, 'localhost:' + actualPort];

  // URL path → absolute file inside root, or null (traversal guard; symlinks resolved)
  function resolve(urlPath) {
    let p;
    try { p = decodeURIComponent(String(urlPath || '').split('?')[0].split('#')[0]); } catch (_) { return null; }
    if (p.includes('\0')) return null;
    p = path.posix.normalize('/' + p.replace(/\\/g, '/').replace(/^\/+/, ''));
    let full = path.resolve(root, '.' + p);
    try { full = fs.realpathSync(full); } catch (_) { /* may not exist yet: checked by the caller */ }
    return inside(root, full) ? full : null;
  }

  function send(res, req, code, body, type, extra) {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
    res.writeHead(code, Object.assign({ 'Content-Type': type, 'Content-Length': buf.length, 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff' }, extra || {}));
    res.end(req.method === 'HEAD' ? undefined : buf);
  }
  const json = (res, req, code, obj) => send(res, req, code, JSON.stringify(obj), 'application/json; charset=utf-8');

  function reviewableFromQuery(q) {
    const p = q.get('path');
    if (!p) return null;
    const f = resolve(p);
    return f && REVIEWABLE.test(f) ? f : null;
  }

  function guard(req) {
    const origin = req.headers.origin;
    return okHosts().includes(req.headers.host || '')
      && (origin === undefined || okHosts().map((h) => 'http://' + h).includes(origin))
      && safeEqual(req.headers['x-review-token'] || '', token);
  }

  function serveHtml(req, res, full, body, headless) {
    if (!headless) {
      const tag = Buffer.from('\n<script src="/__review/overlay.js" data-review-path="' + htmlAttr(relUrl(full)) +
        '" data-review-mtime="' + mtime(full) + '" data-review-token="' + token + '" data-review-file="' +
        htmlAttr(full) + '" defer></script>\n', 'utf8');
      const idx = body.toString('latin1').toLowerCase().lastIndexOf('</body>');   // latin1 keeps byte offsets
      body = idx === -1 ? Buffer.concat([body, tag]) : Buffer.concat([body.subarray(0, idx), tag, body.subarray(idx)]);
    }
    send(res, req, 200, body, 'text/html; charset=utf-8');
  }

  function servePdfViewer(req, res, full, headless) {
    const raw = quotePath(relUrl(full)) + '?raw=1&v=' + Math.round(mtime(full) * 1000);
    const page = fs.readFileSync(path.join(MEDIA, 'pdf-viewer.html'), 'utf8')
      .replace(/\{\{TITLE\}\}/g, htmlAttr(path.basename(full)))
      .replace(/\{\{PDF_URL\}\}/g, htmlAttr(raw));
    serveHtml(req, res, full, Buffer.from(page, 'utf8'), headless);
  }

  function readNotes(file) {
    const nf = notesFile(file);
    if (!fs.existsSync(nf)) return { notes: [] };
    return JSON.parse(fs.readFileSync(nf, 'utf8'));
  }

  function handleGet(req, res, url) {
    const route = url.pathname;
    const q = url.searchParams;
    if (route === '/__review/overlay.js') return send(res, req, 200, fs.readFileSync(path.join(MEDIA, 'overlay.js')), TYPES['.js']);
    if (route === '/__review/overlay.css') return send(res, req, 200, fs.readFileSync(path.join(MEDIA, 'overlay.css')), TYPES['.css']);
    if (route.startsWith('/__review/vendor/')) {
      let rel; try { rel = decodeURIComponent(route.slice('/__review/vendor/'.length)); } catch (_) { rel = ''; }
      const f = path.resolve(VENDOR, '.' + path.posix.normalize('/' + rel));
      if (!inside(VENDOR, f) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(res, req, 404, 'Not found', 'text/plain');
      return send(res, req, 200, fs.readFileSync(f), TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream');
    }
    if (route === '/__review/ping') return json(res, req, 200, { ok: true, app: 'sticky', root, v: PROTOCOL });
    if (route === '/__review/notes') {
      const f = reviewableFromQuery(q);
      if (!f) return json(res, req, 400, { error: 'bad path' });
      let data;
      try { data = readNotes(f); } catch (_) { return json(res, req, 500, { error: 'feedback.json unreadable' }); }
      data.mtime = mtime(notesFile(f));
      return json(res, req, 200, data);
    }
    if (route === '/__review/mtime') {
      const f = reviewableFromQuery(q);
      if (!f) return json(res, req, 400, { error: 'bad path' });
      return json(res, req, 200, { html: mtime(f), notes: mtime(notesFile(f)) });
    }

    let full = resolve(route);
    if (route === '/favicon.ico' && (!full || !fs.existsSync(full))) return send(res, req, 204, '', 'image/x-icon');
    if (!full) return send(res, req, 403, 'Forbidden', 'text/plain');
    let st;
    try { st = fs.statSync(full); } catch (_) { return send(res, req, 404, 'Not found', 'text/plain'); }
    if (st.isDirectory()) {
      const index = path.join(full, 'index.html');
      if (!fs.existsSync(index)) return send(res, req, 404, 'Not found', 'text/plain');
      if (!route.endsWith('/')) return send(res, req, 301, '', 'text/plain', { Location: quotePath(route) + '/' });
      full = index;
    }
    const ext = path.extname(full).toLowerCase();
    const headless = q.has('headless');
    if (ext === '.html' || ext === '.htm') return serveHtml(req, res, full, fs.readFileSync(full), headless);
    if (ext === '.pdf' && !q.has('raw')) return servePdfViewer(req, res, full, headless);
    return send(res, req, 200, fs.readFileSync(full), TYPES[ext] || 'application/octet-stream');
  }

  function handlePost(req, res, url) {
    if (url.pathname !== '/__review/notes' && url.pathname !== '/__review/sidecar') return json(res, req, 404, { error: 'not found' });
    if (!guard(req)) { req.resume(); return json(res, req, 403, { error: 'forbidden' }); }
    const chunks = []; let size = 0; let aborted = false;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { aborted = true; json(res, req, 413, { error: 'too large' }); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => {
      if (aborted) return;
      let payload;
      try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) { payload = null; }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return json(res, req, 400, { error: 'bad json' });
      const f = resolve(payload.path || '');
      if (!f || !REVIEWABLE.test(f) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return json(res, req, 400, { error: 'bad path' });
      if (url.pathname === '/__review/sidecar') return saveSidecar(req, res, f, payload);
      let onDisk = [];
      try { onDisk = readNotes(f).notes || []; } catch (_) { onDisk = []; }
      const notes = mergeNotes(Array.isArray(payload.notes) ? payload.notes : [], onDisk);
      const data = { version: 1, file: f, url: payload.url, title: payload.title, updated: new Date().toISOString(), notes };
      try { atomicWriteJson(notesFile(f), data); } catch (e) { return json(res, req, 500, { error: 'could not save: ' + e.code }); }
      json(res, req, 200, { ok: true, mtime: mtime(notesFile(f)), notes });
    });
  }

  // A page's own result (e.g. a Hunch reference card's brief or a compare page's choice), saved next to its notes.
  // feedback.json stays the overlay's: that kind is refused here.
  function saveSidecar(req, res, f, payload) {
    const kind = String(payload.kind || '');
    if (!SIDECAR_KIND.test(kind) || kind === 'feedback') return json(res, req, 400, { error: 'bad kind' });
    const data = payload.data;
    if (!data || typeof data !== 'object') return json(res, req, 400, { error: 'data must be an object or a list' });
    const out = path.join(sidecarDir(f), kind + '.json');
    try { atomicWriteJson(out, { version: 1, file: f, kind, saved: new Date().toISOString(), data }); } catch (e) {
      return json(res, req, 500, { error: 'could not save: ' + e.code });
    }
    json(res, req, 200, { ok: true, saved: out });
  }

  const server = http.createServer((req, res) => {
    try {
      if (!okHosts().includes(req.headers.host || '')) return send(res, req, 403, 'Forbidden host', 'text/plain');  // DNS rebinding
      const url = new URL(req.url, 'http://127.0.0.1');
      if (req.method === 'GET' || req.method === 'HEAD') return handleGet(req, res, url);
      if (req.method === 'POST') return handlePost(req, res, url);
      return send(res, req, 405, 'Method not allowed', 'text/plain');
    } catch (e) {
      if (!res.headersSent) send(res, req, 500, 'Server error', 'text/plain');
    }
  });

  return new Promise((resolveStart, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      actualPort = server.address().port;
      resolveStart({
        port: actualPort, root, token, server,
        urlFor: (file) => 'http://127.0.0.1:' + actualPort + quotePath(relUrl(fs.realpathSync(file))),
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

module.exports = { start, sidecarDir, notesFile, mergeNotes, PROTOCOL };

// ---------------------------------------------------------------- CLI
if (require.main === module) {
  const argv = process.argv.slice(2);
  const opt = { port: 0 };
  let file = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--root') opt.root = argv[++i];
    else if (argv[i] === '--port') opt.port = parseInt(argv[++i], 10) || 0;
    else if (argv[i] === '-h' || argv[i] === '--help') file = null, i = argv.length;
    else file = argv[i];
  }
  if (!file) { console.log('Usage: node server.js <file.html|file.pdf> [--root DIR] [--port N]'); process.exit(1); }
  file = path.resolve(file);
  if (!fs.existsSync(file)) { console.error('No such file: ' + file); process.exit(1); }
  const root = path.resolve(opt.root || path.dirname(file));
  start({ root, port: opt.port }).then((s) => {
    if (!inside(s.root, fs.realpathSync(file))) { console.error('File is not inside root ' + s.root); process.exit(1); }
    console.log('Reviewing: ' + file);
    console.log('Notes:     ' + notesFile(file));
    console.log('Open:      ' + s.urlFor(file));
    const stop = () => s.close().then(() => process.exit(0));
    process.on('SIGINT', stop); process.on('SIGTERM', stop);
  }).catch((e) => { console.error(e.message); process.exit(1); });
}
