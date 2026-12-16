#!/usr/bin/env node
/**
 * crop.mjs: screenshot each review note's area, so Claude can see what a note points at.
 *
 *   node crop.mjs --file <page.html|doc.pdf> [--all] [--out DIR]
 *
 * Reads the note file (<dir>/.review/<stem>/feedback.json for HTML, <dir>/.review/<name.pdf>/feedback.json
 * for PDF) and renders the page headlessly at each note's recorded viewport. It finds the anchor with the
 * overlay's own anchoring code (headless mode) and writes shots/n<N>.png with the anchor outlined in orange.
 * Prints a JSON summary to stdout. Only open notes unless --all.
 *
 * Needs Playwright (playwright-core or playwright) and a Chromium-based browser. If either is missing it
 * exits with code 3 and prints how to install them; cropping is optional for the skill.
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { spawn, execSync } from 'node:child_process';
import { REPO, findSticky, NOT_FOUND_HINT } from './sticky_paths.mjs';

const INSTALL_HINT = 'Install once with:  npm install -g playwright-core  &&  npx playwright install chromium-headless-shell\n' +
  '(or set PLAYWRIGHT_MODULE to a folder that contains node_modules/playwright-core). Google Chrome or Edge also works as the browser.';

const args = { all: false };
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i];
  if (k === '--file') args.file = process.argv[++i];
  else if (k === '--out') args.out = process.argv[++i];
  else if (k === '--all') args.all = true;
  else if (k === '--help' || k === '-h') args.help = true;
  else { console.error('Unknown arg: ' + k); process.exit(2); }
}
if (args.help || !args.file) {
  console.log('Usage: node crop.mjs --file <page.html|doc.pdf> [--all] [--out DIR]');
  process.exit(args.file ? 0 : 1);
}

function fail(msg, code = 1) {
  console.log(JSON.stringify({ error: msg }));
  console.error(msg);
  process.exit(code);
}

// The review server and overlay: from the repo (plugin install) or the installed VS Code extension (personal skill)
const STICKY = findSticky();
if (!STICKY) fail(NOT_FOUND_HINT, 3);
const SERVER = STICKY.server;
const OVERLAY = STICKY.overlay;

// playwright-core or playwright, from: $PLAYWRIGHT_MODULE, the current folder, this plugin, or the global npm root
function loadPlaywright() {
  const bases = [process.env.PLAYWRIGHT_MODULE, process.cwd(), REPO].filter(Boolean);
  try { bases.push(execSync('npm root -g', { stdio: ['ignore', 'pipe', 'ignore'], timeout: 8000 }).toString().trim()); } catch (_) { /* no npm */ }
  for (const base of bases) {
    const req = createRequire(path.join(base, base.endsWith('node_modules') ? '' : 'node_modules', 'x.js'));
    for (const name of ['playwright-core', 'playwright']) {
      try { return req(name); } catch (_) { /* next */ }
    }
  }
  return null;
}

async function launch(chromium) {
  const tries = [
    process.env.PWCHROME ? { executablePath: process.env.PWCHROME } : null,
    {},                       // Playwright's own downloaded browser
    { channel: 'chrome' },    // installed Google Chrome
    { channel: 'msedge' },    // installed Microsoft Edge
  ].filter(Boolean);
  let last;
  for (const t of tries) {
    try { return await chromium.launch({ headless: true, ...t }); } catch (e) { last = e; }
  }
  throw last;
}

const file = path.resolve(args.file);
if (!fs.existsSync(file)) fail('No such file: ' + file);
const IS_PDF = /\.pdf$/i.test(file);
const base = path.basename(file);
const sidecar = path.join(path.dirname(file), '.review', /\.html?$/i.test(base) ? base.replace(/\.[^.]+$/, '') : base);
const fbPath = path.join(sidecar, 'feedback.json');
if (!fs.existsSync(fbPath)) fail('No notes yet: ' + fbPath);
const outDir = path.resolve(args.out || path.join(sidecar, 'shots'));

const pw = loadPlaywright();
if (!pw) fail('Playwright not found. ' + INSTALL_HINT, 3);

const fb = JSON.parse(fs.readFileSync(fbPath, 'utf8'));
const notes = (fb.notes || []).filter((n) => args.all || n.status === 'open');
fs.mkdirSync(outDir, { recursive: true });

// group notes by recorded viewport
const groups = new Map();
for (const n of notes) {
  const v = (n.anchor && n.anchor.viewport) || { w: 1440, h: 900 };
  const key = v.w + 'x' + v.h;
  if (!groups.has(key)) groups.set(key, { v, notes: [] });
  groups.get(key).notes.push(n);
}

// PDFs are rendered by the review server's PDF.js viewer, so start a private one for this run
let server = null, viewerUrl = null;
if (IS_PDF && notes.length) {
  server = spawn(process.execPath, [SERVER, file, '--root', path.dirname(file)], { stdio: ['ignore', 'pipe', 'pipe'] });
  viewerUrl = await new Promise((resolve, reject) => {
    let out = '';
    const t = setTimeout(() => reject(new Error('review server did not start: ' + out)), 8000);
    const on = (d) => { out += d; const m = out.match(/Open:\s+(\S+)/); if (m) { clearTimeout(t); resolve(m[1]); } };
    server.stdout.on('data', on); server.stderr.on('data', on);
    server.on('exit', () => { if (!/Open:/.test(out)) { clearTimeout(t); reject(new Error(out)); } });
  }).catch((e) => fail(e.message));
}

let browser;
try { browser = await launch(pw.chromium); } catch (e) {
  if (server) server.kill();
  fail('No browser for Playwright (' + String(e.message).split('\n')[0] + '). ' + INSTALL_HINT, 3);
}
const results = [];
const PAD = 40, MAX_H = 1600, MIN_W = 560, MIN_H = 280;
try {
  for (const { v, notes: group } of groups.values()) {
    const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.addInitScript(() => { window.__STICKY_HEADLESS = true; });
    if (IS_PDF) {
      await page.goto(viewerUrl + '?headless=1', { waitUntil: 'load' });
      await page.waitForFunction(() => window.__pdfViewer);
      await page.evaluate(() => window.__pdfViewer.textReady);
    } else {
      await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
    }
    await page.addScriptTag({ path: OVERLAY });
    await page.waitForTimeout(800);
    for (const n of group) {
      if (IS_PDF && n.anchor && n.anchor.page) await page.evaluate((pg) => window.__pdfViewer.renderPage(pg), n.anchor.page);
      const rect = await page.evaluate((note) => window.__sticky.locate(note), n);
      const res = { n: n.n, type: n.type, page: (n.anchor || {}).page, comment: n.comment, found: !!rect, rect, shot: null };
      if (rect) {
        const size = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }));
        // at least MIN_W x MIN_H around the anchor's centre, so there's context
        const cw = Math.max(MIN_W, rect.w + PAD * 2), ch = Math.min(MAX_H, Math.max(MIN_H, rect.h + PAD * 2));
        const x = Math.max(0, Math.floor(rect.x + rect.w / 2 - cw / 2)), y = Math.max(0, Math.floor(rect.y + rect.h / 2 - ch / 2));
        const w = Math.min(size.w - x, Math.ceil(cw)), h = Math.min(size.h - y, Math.ceil(ch));
        await page.evaluate((r) => {
          const d = document.createElement('div');
          d.id = '__review_mark';
          d.style.cssText = `position:absolute;left:${r.x - 4}px;top:${r.y - 4}px;width:${r.w + 8}px;height:${r.h + 8}px;border:3px solid #FF9F0A;border-radius:6px;z-index:2147483647;pointer-events:none;box-sizing:border-box;`;
          document.body.appendChild(d);
        }, rect);
        const shot = path.join(outDir, `n${n.n}.png`);
        if (w > 0 && h > 0) {
          await page.screenshot({ path: shot, clip: { x, y, width: w, height: h }, fullPage: true });
          res.shot = shot;
        }
        await page.evaluate(() => { const d = document.getElementById('__review_mark'); if (d) d.remove(); });
      }
      results.push(res);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  if (server) server.kill();
}
console.log(JSON.stringify({ file, feedback: fbPath, shots: outDir, notes: results }, null, 2));
