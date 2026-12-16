// Review server tests: node --test test/
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { start, sidecarDir, mergeNotes } = require('../extension/server');
const { resolveOpenTarget, encodeOpenPath } = require('../extension/uri');

// A folder with spaces and non-ASCII characters, like real document folders
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'sticky æøå '));
const ROOT = fs.realpathSync(TMP);
const SUB = path.join(ROOT, 'Sub folder');
fs.mkdirSync(SUB);
const PAGE = path.join(SUB, 'Rapport æ.html');
fs.writeFileSync(PAGE, '<!DOCTYPE html><html><body><h1>Hello</h1><p id="p">Revenue grew 12%</p></body></html>');
const PDF = path.join(SUB, 'deck.pdf');
fs.writeFileSync(PDF, '%PDF-1.4\n% test bytes\n');
fs.writeFileSync(path.join(SUB, 'style.css'), 'h1{color:red}');
fs.writeFileSync(path.join(path.dirname(ROOT), 'outside-secret.txt'), 'secret');
fs.mkdirSync(path.join(ROOT, 'site'));
fs.writeFileSync(path.join(ROOT, 'site', 'index.html'), '<html><body>index</body></html>');

let srv;
test.before(async () => { srv = await start({ root: ROOT }); });
test.after(async () => {
  await srv.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.rmSync(path.join(path.dirname(ROOT), 'outside-secret.txt'), { force: true });
});

function request(method, urlPath, { headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: srv.port, method, path: urlPath,
      headers: Object.assign({ Host: '127.0.0.1:' + srv.port }, headers) }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    if (body !== undefined) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}
const pathOf = (url) => new URL(url).pathname;
const relOf = (file) => decodeURIComponent(pathOf(srv.urlFor(file)));
const postNotes = (payload, headers = {}) => request('POST', '/__review/notes', {
  headers: Object.assign({ 'Content-Type': 'application/json', 'X-Review-Token': srv.token }, headers), body: payload });

test('urlFor encodes spaces and non-ASCII characters', () => {
  const url = srv.urlFor(PAGE);
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/Sub%20folder\/Rapport%20%C3%A6\.html$/);
});

test('HTML pages get the overlay with path, token and absolute file', async () => {
  const r = await request('GET', pathOf(srv.urlFor(PAGE)));
  assert.strictEqual(r.status, 200);
  assert.match(r.headers['content-type'], /text\/html/);
  assert.ok(r.body.includes('<script src="/__review/overlay.js"'));
  assert.ok(r.body.includes('data-review-token="' + srv.token + '"'));
  assert.ok(r.body.includes('data-review-file="' + PAGE.replace(/&/g, '&amp;') + '"'));
  assert.ok(r.body.includes('data-review-path="/Sub folder/Rapport æ.html"'));
  assert.ok(r.body.indexOf('overlay.js') < r.body.lastIndexOf('</body>'), 'injected before </body>');
});

test('headless pages are served without the overlay', async () => {
  const r = await request('GET', pathOf(srv.urlFor(PAGE)) + '?headless=1');
  assert.strictEqual(r.status, 200);
  assert.ok(!r.body.includes('overlay.js'));
});

test('PDFs open in the viewer; ?raw=1 returns the file', async () => {
  const viewer = await request('GET', pathOf(srv.urlFor(PDF)));
  assert.strictEqual(viewer.status, 200);
  assert.ok(viewer.body.includes('/__review/vendor/pdfjs/pdf.min.mjs'));
  assert.match(viewer.body, /data-pdf="\/Sub%20folder\/deck\.pdf\?raw=1&amp;v=\d+"/);
  assert.ok(viewer.body.includes('overlay.js'));
  const raw = await request('GET', pathOf(srv.urlFor(PDF)) + '?raw=1');
  assert.strictEqual(raw.status, 200);
  assert.strictEqual(raw.headers['content-type'], 'application/pdf');
  assert.ok(raw.body.startsWith('%PDF'));
});

test('static files, overlay assets and vendor files are served', async () => {
  assert.strictEqual((await request('GET', '/Sub%20folder/style.css')).headers['content-type'], 'text/css; charset=utf-8');
  assert.strictEqual((await request('GET', '/__review/overlay.js')).status, 200);
  assert.strictEqual((await request('GET', '/__review/overlay.css')).status, 200);
  const worker = await request('HEAD', '/__review/vendor/pdfjs/pdf.worker.min.mjs');
  assert.strictEqual(worker.status, 200);
  assert.match(worker.headers['content-type'], /javascript/);
  assert.strictEqual((await request('GET', '/__review/vendor/pdfjs/nope.js')).status, 404);
});

test('directories redirect to a trailing slash and serve index.html', async () => {
  const r = await request('GET', '/site');
  assert.strictEqual(r.status, 301);
  assert.strictEqual(r.headers.location, '/site/');
  const r2 = await request('GET', '/site/');
  assert.strictEqual(r2.status, 200);
  assert.ok(r2.body.includes('index'));
});

test('path traversal outside the root is refused', async () => {
  for (const p of ['/../outside-secret.txt', '/%2e%2e/outside-secret.txt', '/Sub%20folder/..%2f..%2foutside-secret.txt',
    '/..%5coutside-secret.txt', '/__review/vendor/..%2f..%2fserver.js']) {
    const r = await request('GET', p);
    assert.ok([403, 404].includes(r.status), p + ' → ' + r.status);
    assert.ok(!r.body.includes('secret') && !r.body.includes('require('), p + ' leaked');
  }
});

test('requests with a foreign Host header are refused (DNS rebinding)', async () => {
  const r = await request('GET', pathOf(srv.urlFor(PAGE)), { headers: { Host: 'evil.example:' + srv.port } });
  assert.strictEqual(r.status, 403);
  const ok = await request('GET', pathOf(srv.urlFor(PAGE)), { headers: { Host: 'localhost:' + srv.port } });
  assert.strictEqual(ok.status, 200);
});

test('saving notes needs the token and a local Origin', async () => {
  const payload = { path: relOf(PAGE), notes: [{ id: 'a', n: 1, status: 'open', comment: 'hi' }] };
  assert.strictEqual((await postNotes(payload, { 'X-Review-Token': 'wrong' })).status, 403);
  assert.strictEqual((await postNotes(payload, { 'X-Review-Token': '' })).status, 403);
  assert.strictEqual((await postNotes(payload, { Origin: 'https://evil.example' })).status, 403);
  assert.strictEqual((await postNotes(payload, { Host: 'evil.example:' + srv.port })).status, 403);
  assert.strictEqual(fs.existsSync(path.join(sidecarDir(PAGE), 'feedback.json')), false);
});

test('notes round-trip: POST writes feedback.json, GET and mtime read it back', async () => {
  const empty = await request('GET', '/__review/notes?path=' + encodeURIComponent(relOf(PAGE)));
  assert.deepStrictEqual(JSON.parse(empty.body).notes, []);
  const r = await postNotes({ path: relOf(PAGE), url: 'x', title: 'T', notes: [{ id: 'a', n: 1, status: 'open', comment: 'make it bold' }] },
    { Origin: 'http://127.0.0.1:' + srv.port });
  assert.strictEqual(r.status, 200, r.body);
  const nf = path.join(SUB, '.review', 'Rapport æ', 'feedback.json');
  const disk = JSON.parse(fs.readFileSync(nf, 'utf8'));
  assert.strictEqual(disk.file, PAGE);
  assert.strictEqual(disk.notes[0].comment, 'make it bold');
  const got = JSON.parse((await request('GET', '/__review/notes?path=' + encodeURIComponent(relOf(PAGE)))).body);
  assert.strictEqual(got.notes.length, 1);
  assert.ok(got.mtime > 0);
  const m = JSON.parse((await request('GET', '/__review/mtime?path=' + encodeURIComponent(relOf(PAGE)))).body);
  assert.ok(m.html > 0 && m.notes > 0);
  assert.strictEqual(fs.readdirSync(path.dirname(nf)).filter((f) => f.startsWith('.tmp-')).length, 0, 'no temp files left');
});

test("a newer Claude reply on disk survives a stale overlay autosave", async () => {
  const nf = path.join(SUB, '.review', 'Rapport æ', 'feedback.json');
  const disk = JSON.parse(fs.readFileSync(nf, 'utf8'));
  disk.notes[0] = Object.assign(disk.notes[0], { status: 'resolved', reply: 'Done', claudeAt: '2030-01-01T00:00:00.000Z' });
  fs.writeFileSync(nf, JSON.stringify(disk));
  const r = await postNotes({ path: relOf(PAGE), notes: [{ id: 'a', n: 1, status: 'open', comment: 'make it bold, please' }] });
  const saved = JSON.parse(r.body).notes[0];
  assert.strictEqual(saved.status, 'resolved');
  assert.strictEqual(saved.reply, 'Done');
  assert.strictEqual(saved.comment, 'make it bold, please', 'the overlay still owns the comment');
});

test('mergeNotes: a later reopen beats an older Claude reply', () => {
  const out = mergeNotes([{ id: 'a', status: 'open', reopenedAt: '2030-02-01T00:00:00Z' }],
    [{ id: 'a', status: 'resolved', reply: 'x', claudeAt: '2030-01-01T00:00:00Z' }]);
  assert.strictEqual(out[0].status, 'open');
});

test('bad requests: unknown file, non-reviewable path, bad JSON, wrong method', async () => {
  assert.strictEqual((await postNotes({ path: '/Sub folder/missing.html', notes: [] })).status, 400);
  assert.strictEqual((await postNotes({ path: '/Sub folder/style.css', notes: [] })).status, 400);
  assert.strictEqual((await postNotes('{not json')).status, 400);
  assert.strictEqual((await request('GET', '/__review/notes?path=/Sub%20folder/style.css')).status, 400);
  assert.strictEqual((await request('DELETE', '/Sub%20folder/style.css')).status, 405);
  assert.strictEqual((await request('GET', '/nope.html')).status, 404);
});

const postSidecar = (payload, headers = {}) => request('POST', '/__review/sidecar', {
  headers: Object.assign({ 'Content-Type': 'application/json', 'X-Review-Token': srv.token }, headers), body: payload });

test('sidecar: a page can save its own result as <kind>.json next to its notes', async () => {
  const r = await postSidecar({ path: relOf(PAGE), kind: 'choice', data: { picked: 'B', fine_tuned: { '--radius': 14 } } });
  assert.strictEqual(r.status, 200, r.body);
  const out = path.join(sidecarDir(PAGE), 'choice.json');
  assert.strictEqual(JSON.parse(r.body).saved, out);
  const saved = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.strictEqual(saved.kind, 'choice');
  assert.strictEqual(saved.file, PAGE);
  assert.deepStrictEqual(saved.data, { picked: 'B', fine_tuned: { '--radius': 14 } });
  assert.match(saved.saved, /^\d{4}-\d\d-\d\dT/);
});

test('sidecar: refuses a missing token, bad kinds, feedback, bad data, traversal and big bodies', async () => {
  const ok = { path: relOf(PAGE), kind: 'brief', data: { keep: [] } };
  assert.strictEqual((await postSidecar(ok, { 'X-Review-Token': 'nope' })).status, 403);
  assert.strictEqual((await postSidecar(ok, { Origin: 'http://evil.example' })).status, 403);
  for (const kind of ['', 'Brief', '../x', 'a/b', 'feedback', 'x'.repeat(40), 7]) {
    assert.strictEqual((await postSidecar(Object.assign({}, ok, { kind }))).status, 400, 'kind ' + kind);
  }
  assert.strictEqual((await postSidecar(Object.assign({}, ok, { data: 'text' }))).status, 400);
  assert.strictEqual((await postSidecar(Object.assign({}, ok, { data: null }))).status, 400);
  assert.strictEqual((await postSidecar(Object.assign({}, ok, { path: '/../outside-secret.txt' }))).status, 400);
  assert.strictEqual((await postSidecar(Object.assign({}, ok, { path: '/Sub folder/style.css' }))).status, 400);
  const big = await postSidecar(Object.assign({}, ok, { data: { blob: 'x'.repeat(2 * 1024 * 1024 + 10) } })).catch(() => ({ status: 413 }));
  assert.strictEqual(big.status, 413);
  assert.ok(!fs.existsSync(path.join(sidecarDir(PAGE), 'brief.json')), 'nothing written by refused requests');
});

test('open link: resolves a reviewable file inside an open folder, refuses everything else', () => {
  const q = (f) => 'b64=' + encodeOpenPath(f);
  assert.deepStrictEqual(resolveOpenTarget('/open', q(PAGE), [ROOT]), { file: PAGE });
  assert.deepStrictEqual(resolveOpenTarget('/open', 'x=1&' + q(PDF), [SUB]), { file: PDF });
  assert.match(resolveOpenTarget('/open', q(PAGE), [path.join(ROOT, 'site')]).error, /inside a folder open/);
  assert.match(resolveOpenTarget('/open', q(PAGE), []).error, /inside a folder open/);
  assert.match(resolveOpenTarget('/open', q(path.join(SUB, 'style.css')), [ROOT]).error, /\.html, \.htm and \.pdf/);
  assert.match(resolveOpenTarget('/open', q(path.join(SUB, 'missing.html')), [ROOT]).error, /not found/);
  assert.match(resolveOpenTarget('/open', q('relative/page.html'), [ROOT]).error, /absolute/);
  assert.match(resolveOpenTarget('/open', 'file=' + PAGE, [ROOT]).error, /no file/);
  assert.match(resolveOpenTarget('/other', q(PAGE), [ROOT]).error, /Unknown/);
});

test('sidecar names: HTML keeps the stem, PDF keeps the extension', () => {
  assert.strictEqual(path.basename(sidecarDir(path.join(ROOT, 'report.html'))), 'report');
  assert.strictEqual(path.basename(sidecarDir(path.join(ROOT, 'report.pdf'))), 'report.pdf');
});

test('CLI prints an Open: URL that serves the page', async () => {
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'extension', 'server.js'), PAGE, '--root', ROOT]);
  try {
    const url = await new Promise((resolve, reject) => {
      let out = '';
      const t = setTimeout(() => reject(new Error('no Open: line: ' + out)), 8000);
      child.stdout.on('data', (d) => { out += d; const m = out.match(/Open:\s+(\S+)/); if (m) { clearTimeout(t); resolve(m[1]); } });
      child.stderr.on('data', (d) => { out += d; });
    });
    const body = await new Promise((resolve, reject) => http.get(url, (res) => {
      let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => resolve(b));
    }).on('error', reject));
    assert.ok(body.includes('overlay.js'));
  } finally { child.kill(); }
});
