// End-to-end: the overlay inside a simulated VS Code webview, in headless Chromium.
// Skips unless Playwright is available (PLAYWRIGHT_MODULE=<folder with node_modules/playwright-core>, or installed here/globally).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const Module = require('module');
const { start } = require('../extension/server');

function loadPlaywright() {
  const bases = [process.env.PLAYWRIGHT_MODULE, process.cwd(), path.join(__dirname, '..')].filter(Boolean);
  for (const b of bases) {
    const req = Module.createRequire(path.join(b, 'node_modules', 'x.js'));
    for (const name of ['playwright-core', 'playwright']) { try { return req(name); } catch (_) { /* next */ } }
  }
  return null;
}
async function launch(chromium) {
  for (const o of [process.env.PWCHROME ? { executablePath: process.env.PWCHROME } : null, {}, { channel: 'chrome' }].filter(Boolean)) {
    try { return await chromium.launch({ headless: true, ...o }); } catch (_) { /* next */ }
  }
  return null;
}
// extension.js needs the 'vscode' module only inside VS Code; stub it to reach pageHtml()
function loadPageHtml() {
  const orig = Module._load;
  Module._load = function (r, ...a) { return r === 'vscode' ? {} : orig.call(this, r, ...a); };
  try { return require('../extension/extension').pageHtml; } finally { Module._load = orig; }
}

const pw = loadPlaywright();

test('overlay ↔ VS Code webview relay', { skip: !pw && 'Playwright not installed', timeout: 90000 }, async (t) => {
  const browser = await launch(pw.chromium);
  if (!browser) return t.skip('no Chromium for Playwright');
  const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'html-review-e2e ')));
  const FILE = path.join(TMP, 'page.html');
  fs.writeFileSync(FILE, '<!DOCTYPE html><html><body style="font:16px sans-serif;padding:40px"><h1>Quarterly update</h1><p id="rev">Revenue grew 12% year over year.</p></body></html>');
  const srv = await start({ root: TMP });
  const BASE = 'http://127.0.0.1:' + srv.port;
  const pageUrl = srv.urlFor(FILE) + '?vscode=1';
  const errors = [];
  const watch = (p) => p.on('pageerror', (e) => errors.push(e.message));
  let host;
  try {
    // ---- A: overlay send path. Same-origin host page, so window.postMessage can be spied on.
    const ctxA = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const pa = await ctxA.newPage(); watch(pa);
    await pa.route(BASE + '/__host.html', (r) => r.fulfill({ contentType: 'text/html', body:
      `<!DOCTYPE html><body style="margin:0"><script>window.__sent=[];window.postMessage=(d,o)=>window.__sent.push({d,o});</script>
       <iframe id="page" src="${new URL(pageUrl).pathname}?vscode=1" style="width:100%;height:780px;border:0"></iframe></body>` }));
    await pa.goto(BASE + '/__host.html');
    const fa = await (await pa.$('#page')).contentFrame();
    await fa.waitForFunction(() => !!document.querySelector('html-review-overlay'));
    assert.strictEqual(await fa.locator('[data-act="send-all"]').count(), 1, 'send-all button in VS Code mode');
    // The overlay only talks to a parent that identified itself from a vscode-webview:// origin
    await fa.evaluate(() => window.dispatchEvent(new MessageEvent('message', { data: { type: 'review:host' }, origin: 'vscode-webview://abc', source: window.parent })));
    await fa.locator('h1').click();
    await pa.keyboard.press('t');
    await fa.evaluate(() => {
      const t = document.getElementById('rev').firstChild; const r = document.createRange();
      r.setStart(t, 0); r.setEnd(t, 16);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    await pa.waitForTimeout(300);
    await fa.locator('textarea.comment').fill('make this the headline');
    await fa.locator('[data-c="save-send"]').click();
    await pa.waitForTimeout(600);
    let sent = await pa.evaluate(() => window.__sent);
    assert.strictEqual(sent.length, 1);
    assert.strictEqual(sent[0].o, 'vscode-webview://abc');
    assert.strictEqual(sent[0].d.type, 'review:send');
    assert.strictEqual(sent[0].d.text, `[review: "${FILE}" · note #1 · text "Revenue grew 12%"] make this the headline `);
    const fb = JSON.parse(fs.readFileSync(path.join(TMP, '.review', 'page', 'feedback.json'), 'utf8'));
    assert.strictEqual(fb.notes[0].comment, 'make this the headline', 'note saved through the server');
    await fa.locator('[data-act="send-all"]').click();
    await pa.waitForTimeout(400);
    sent = await pa.evaluate(() => window.__sent);
    assert.strictEqual(sent[1].d.text, `pick up my notes on "${FILE}"`);
    await ctxA.close();

    // ---- B: the real webview HTML from extension.js, served from a local origin with VS Code's sandbox flags
    const html = loadPageHtml()(pageUrl);
    host = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': 'sandbox allow-same-origin allow-scripts allow-forms allow-downloads allow-pointer-lock' });
      res.end(html);
    });
    await new Promise((r) => host.listen(0, '127.0.0.1', r));
    const hostPort = host.address().port;
    const ctxB = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctxB.addInitScript((hp) => {
      if (location.port === String(hp)) { window.__relayed = []; window.acquireVsCodeApi = () => ({ postMessage: (x) => window.__relayed.push(x) }); }
      else { window.__got = []; window.addEventListener('message', (e) => window.__got.push({ origin: e.origin, data: e.data })); }
    }, hostPort);
    const pb = await ctxB.newPage(); watch(pb);
    await pb.goto('http://localhost:' + hostPort + '/');
    let fbr = await (await pb.$('#page')).contentFrame();
    await fbr.waitForFunction(() => !!document.querySelector('html-review-overlay'));
    await pb.waitForTimeout(300);
    let got = await fbr.evaluate(() => window.__got);
    assert.ok(got.some((g) => g.data && g.data.type === 'review:host' && g.origin === 'http://localhost:' + hostPort), 'handshake on load');
    await fbr.evaluate(() => parent.postMessage({ type: 'review:send', text: 'hello claude' }, '*'));
    await pb.evaluate(() => window.postMessage({ type: 'review:send', text: 'spoofed by host page' }, '*'));
    await pb.waitForTimeout(300);
    assert.deepStrictEqual(await pb.evaluate(() => window.__relayed), [{ type: 'send', text: 'hello claude' }], 'relay forwards only the page');

    // The file changes → the page reloads in place → handshake again
    const before = await fbr.evaluate(() => performance.timeOrigin);
    fs.appendFileSync(FILE, '\n<!-- edit -->\n');
    let reloaded = false;
    for (let i = 0; i < 30 && !reloaded; i++) {
      await pb.waitForTimeout(300);
      fbr = await (await pb.$('#page')).contentFrame();
      try { reloaded = (await fbr.evaluate(() => performance.timeOrigin)) !== before; } catch (_) { /* navigating */ }
    }
    assert.ok(reloaded, 'page reloads after the file changes');
    await fbr.waitForFunction(() => !!document.querySelector('html-review-overlay'));
    await pb.waitForTimeout(300);
    got = await fbr.evaluate(() => window.__got);
    assert.ok(got.some((g) => g.data && g.data.type === 'review:host'), 'handshake repeated after reload');
    assert.deepStrictEqual(errors, [], 'no page errors');
  } finally {
    await browser.close();
    if (host) host.close();
    await srv.close();
    fs.rmSync(TMP, { recursive: true, force: true });
  }
});
