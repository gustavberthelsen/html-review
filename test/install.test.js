// Tests for the personal-skill install path: scripts/install_personal.py and skills/sticky/scripts/sticky_paths.mjs
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const REPO = path.resolve(__dirname, '..');
const INSTALLER = path.join(REPO, 'scripts', 'install_personal.py');
const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sticky inst æ ')));
const PY = ['python3', 'python'].find((c) => spawnSync(c, ['--version']).status === 0);

function install(claude, ...args) {
  return spawnSync(PY, [INSTALLER, '--claude-dir', claude, ...args], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
}

test('installer: install, update, uninstall', { skip: !PY && 'no python' }, () => {
  const claude = path.join(TMP, 'a', '.claude');
  let r = install(claude);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  for (const f of ['SKILL.md', 'scripts/notes.py', 'scripts/crop.mjs', 'scripts/sticky_paths.mjs', '.installed-by-sticky']) {
    assert.ok(fs.existsSync(path.join(claude, 'skills', 'sticky', f)), f);
  }
  fs.writeFileSync(path.join(claude, 'skills', 'sticky', 'stale.txt'), 'x');
  r = install(claude);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.ok(!fs.existsSync(path.join(claude, 'skills', 'sticky', 'stale.txt')), 'update drops stale files');
  r = install(claude, '--uninstall');
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.ok(!fs.existsSync(path.join(claude, 'skills', 'sticky')));
});

test('installer: dry run changes nothing; foreign folder is protected until --force', { skip: !PY && 'no python' }, () => {
  const claude = path.join(TMP, 'b', '.claude');
  assert.strictEqual(install(claude, '--dry-run').status, 0);
  assert.ok(!fs.existsSync(claude));
  fs.mkdirSync(path.join(claude, 'skills', 'sticky'), { recursive: true });
  fs.writeFileSync(path.join(claude, 'skills', 'sticky', 'SKILL.md'), 'someone else');
  let r = install(claude);
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stderr, /already exists/);
  assert.strictEqual(fs.readFileSync(path.join(claude, 'skills', 'sticky', 'SKILL.md'), 'utf8'), 'someone else');
  assert.notStrictEqual(install(claude, '--uninstall').status, 0, 'uninstall keeps a folder it did not create');
  assert.ok(fs.existsSync(path.join(claude, 'skills', 'sticky', 'SKILL.md')));
  r = install(claude, '--force');
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(fs.readFileSync(path.join(claude, 'skills', 'sticky', 'SKILL.md'), 'utf8'), /name: sticky/);
});

test('installed skill: notes.py runs from where it was installed', { skip: !PY && 'no python' }, () => {
  const claude = path.join(TMP, 'c', '.claude');
  assert.strictEqual(install(claude).status, 0);
  const dir = path.join(TMP, 'c', 'docs');
  fs.mkdirSync(path.join(dir, '.review', 'page'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'page.html'), '<html><body>x</body></html>');
  fs.writeFileSync(path.join(dir, '.review', 'page', 'feedback.json'),
    '{"notes":[{"id":"a","n":1,"status":"open","type":"text","comment":"hi","anchor":{"textQuote":{"exact":"x"}}}]}');
  const r = spawnSync(PY, [path.join(claude, 'skills', 'sticky', 'scripts', 'notes.py'), 'list', '--file', path.join(dir, 'page.html')], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /#1 \[open\] hi/);
});

// --- finding the server and overlay without the repo (personal-skill install) ---
function fakeExt(home, host, name, layout = true) {
  const d = path.join(home, host, 'extensions', name);
  fs.mkdirSync(path.join(d, 'media'), { recursive: true });
  fs.writeFileSync(path.join(d, 'server.js'), '//');
  fs.writeFileSync(path.join(d, 'media', 'overlay.js'), '//');
  return d;
}

test('findSticky: env override, repo, then newest non-obsolete installed extension', async () => {
  const { findSticky, REPO: R } = await import(pathToFileURL(path.join(REPO, 'skills', 'sticky', 'scripts', 'sticky_paths.mjs')).href);
  const home = path.join(TMP, 'home'), nowhere = path.join(TMP, 'no-repo');
  fs.mkdirSync(nowhere, { recursive: true });
  assert.strictEqual(findSticky({ env: {}, home, repo: nowhere }), null, 'nothing installed');

  const v2 = fakeExt(home, '.vscode', 'gustavberthelsen.sticky-0.2.0');
  const v10 = fakeExt(home, '.vscode', 'gustavberthelsen.sticky-0.10.0');
  const v3 = fakeExt(home, '.vscode', 'gustavberthelsen.sticky-0.3.0');
  fakeExt(home, '.vscode', 'gustavberthelsen.html-review-0.1.0');
  assert.strictEqual(findSticky({ env: {}, home, repo: nowhere }).source, v10, '0.10.0 is newer than 0.3.0');

  fs.writeFileSync(path.join(home, '.vscode', 'extensions', '.obsolete'), JSON.stringify({ 'gustavberthelsen.sticky-0.10.0': true }));
  const hit = findSticky({ env: {}, home, repo: nowhere });
  assert.strictEqual(hit.source, v3, 'obsolete versions are skipped');
  assert.strictEqual(hit.server, path.join(v3, 'server.js'));
  assert.strictEqual(hit.overlay, path.join(v3, 'media', 'overlay.js'));

  const cursor = fakeExt(home, '.cursor', 'gustavberthelsen.sticky-0.3.0');
  fs.rmSync(path.join(home, '.vscode'), { recursive: true });
  assert.strictEqual(findSticky({ env: {}, home, repo: nowhere }).source, cursor, 'Cursor works too');

  const mine = path.join(TMP, 'checkout');
  fs.mkdirSync(path.join(mine, 'extension', 'media'), { recursive: true });
  fs.writeFileSync(path.join(mine, 'extension', 'server.js'), '//');
  fs.writeFileSync(path.join(mine, 'extension', 'media', 'overlay.js'), '//');
  assert.strictEqual(findSticky({ env: { STICKY_DIR: mine }, home, repo: nowhere }).server, path.join(mine, 'extension', 'server.js'), 'STICKY_DIR wins');
  assert.strictEqual(findSticky({ env: {}, home: path.join(TMP, 'empty'), repo: R }).server, path.join(REPO, 'extension', 'server.js'), 'repo layout');
});

test('crop.mjs exits 3 with a hint when no Sticky server can be found', () => {
  // plain ASCII folder names here: this test is about finding the server, not about unusual paths
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sticky-crop-')));
  const stage = path.join(base, 'stage');
  fs.mkdirSync(path.join(stage, 'skills'), { recursive: true });
  fs.cpSync(path.join(REPO, 'skills', 'sticky'), path.join(stage, 'skills', 'sticky'), { recursive: true });
  const cropPath = path.join(stage, 'skills', 'sticky', 'scripts', 'crop.mjs');
  assert.ok(fs.existsSync(cropPath), 'staged copy exists: ' + cropPath);
  const page = path.join(base, 'p', 'a.html');
  fs.mkdirSync(path.dirname(page), { recursive: true });
  fs.writeFileSync(page, '<html></html>');
  const home = path.join(base, 'nohome');
  fs.mkdirSync(home, { recursive: true });
  const r = spawnSync(process.execPath, [cropPath, '--file', page],
    { encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home, STICKY_DIR: '' } });
  assert.strictEqual(r.status, 3, r.stdout + r.stderr);
  assert.match(r.stderr, /VS Code extension/);
  fs.rmSync(base, { recursive: true, force: true });
});

test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
