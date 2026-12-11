/* HTML Review overlay: sticky notes on text, elements, or dragged boxes.
 * Injected by the HTML Review server (server.js). All UI lives in one Shadow DOM host, so the page is untouched.
 * Headless mode (window.__HTML_REVIEW_HEADLESS = true): no UI, no network. It only
 * exposes window.__htmlReview.locate(note), which crop.mjs uses for screenshots. */
(() => {
  'use strict';
  if (window.__htmlReview) return;

  const HEADLESS = !!window.__HTML_REVIEW_HEADLESS;
  const PDF_MODE = !!window.__REVIEW_PDF_MODE; // set by the PDF viewer (pdf-viewer.html)
  const SCRIPT = document.currentScript;
  const PATH = (SCRIPT && SCRIPT.dataset.reviewPath) || decodeURIComponent(location.pathname);
  const HTML_MTIME_AT_LOAD = SCRIPT && SCRIPT.dataset.reviewMtime ? parseFloat(SCRIPT.dataset.reviewMtime) : null;
  const API = '/__review';
  const TOKEN = (SCRIPT && SCRIPT.dataset.reviewToken) || '';
  const SCROLL_KEY = '__htmlReview_scroll:' + PATH;
  // Inside a same-origin workspace page that provides window.__reviewWorkspace (page + Claude terminal side by side)?
  const WS = (() => { try { return window.parent !== window && window.parent.__reviewWorkspace || null; } catch (_) { return null; } })();
  // Inside the VS Code extension's tab (iframe opened with ?vscode=1)? Notes then go to the Claude chat panel.
  // Messages are only posted to the parent once it has identified itself as a VS Code webview.
  const VSCODE = !WS && window.parent !== window && new URLSearchParams(location.search).has('vscode');
  const CAN_SEND = !!(WS || VSCODE);
  const FILE = (SCRIPT && SCRIPT.dataset.reviewFile) || (WS && WS.filePath) || PATH;
  let vscodeOrigin = null;
  let clearAskedAt = 0;
  if (VSCODE) window.addEventListener('message', (e) => {
    if (e.source === window.parent && /^vscode-webview:\/\//.test(e.origin) && e.data && e.data.type === 'review:host') vscodeOrigin = e.origin;
  });
  async function sendToClaude(text) {
    if (WS) return WS.send(text);
    for (let i = 0; i < 20 && !vscodeOrigin; i++) await new Promise((r) => setTimeout(r, 100));
    if (!vscodeOrigin) { showToast('Not connected to VS Code. Reopen with "Review with Claude"'); return false; }
    window.parent.postMessage({ type: 'review:send', text }, vscodeOrigin);
    showToast("Added to Claude's prompt in VS Code. Press Enter there to send");
    return true;
  }

  // Shortcut labels: Mac symbols on Macs, words elsewhere (the handlers accept ⌘ and Ctrl alike)
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const K = MAC ? { save: '⌘↵', send: '⌘⇧↵', alt: '⌥' } : { save: 'Ctrl+Enter', send: 'Ctrl+Shift+Enter', alt: 'Alt+' };

  let host = null;

  // ------------------------------------------------------------ utils
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const now = () => new Date().toISOString();
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const inHost = (e) => host && e.composedPath && e.composedPath().includes(host);
  const textOf = (el) => norm(el && el.textContent).slice(0, 200);

  function describe(el) {
    if (!el || el.nodeType !== 1) return '';
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    const cls = [...el.classList].slice(0, 2);
    if (cls.length) s += '.' + cls.join('.');
    return s;
  }

  const VOLATILE = /^(is-|has-|js-)|^(active|open|show|shown|hover|focus|visible|hidden|selected|current|in|fade|animate)/;
  function isUnique(sel) { try { return document.querySelectorAll(sel).length === 1; } catch (_) { return false; } }
  // Attributes that usually come from the page's own data, so they survive reordering
  // and are easy to find in the source (e.g. data-id="C2" ↔ { id: 'C2' }).
  const STABLE_ATTRS = ['data-id', 'data-testid', 'data-key', 'data-name', 'data-section', 'name'];
  function stableSel(el) {
    if (el.id && isUnique('#' + CSS.escape(el.id))) return '#' + CSS.escape(el.id);
    for (const a of STABLE_ATTRS) {
      const v = el.getAttribute(a);
      if (v && v.length < 80) {
        const sel = el.tagName.toLowerCase() + '[' + a + '="' + CSS.escape(v) + '"]';
        if (isUnique(sel)) return sel;
      }
    }
    return null;
  }
  function cssPath(el) {
    if (!el || el.nodeType !== 1) return '';
    const own = stableSel(el);
    if (own) return own;
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.documentElement) {
      const st = cur !== el && stableSel(cur);
      if (st) { parts.unshift(st); break; }
      let part = cur.tagName.toLowerCase();
      const cls = [...cur.classList].filter((c) => !VOLATILE.test(c)).slice(0, 2);
      if (cls.length) part += '.' + cls.map((c) => CSS.escape(c)).join('.');
      const parent = cur.parentElement;
      if (parent) {
        const sibs = [...parent.children].filter((s) => s.tagName === cur.tagName);
        if (sibs.length > 1) part += ':nth-of-type(' + (sibs.indexOf(cur) + 1) + ')';
      }
      parts.unshift(part);
      if (isUnique(parts.join(' > '))) return parts.join(' > ');
      cur = parent;
    }
    return parts.join(' > ');
  }

  // ------------------------------------------------------------ text index
  // Whitespace-normalised text of the page, with a map back to (node, offset).
  let IDX = null;
  function index() {
    if (IDX) return IDX;
    const chars = [], mapNode = [], mapOff = [], segs = new Map(), segList = [];
    let prevSpace = true;
    const rootEl = document.body || document.documentElement;
    const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA']);
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(n) {
        if (n.nodeType === 1) {
          if (SKIP.has(n.tagName.toUpperCase())) return NodeFilter.FILTER_REJECT;
          return n.tagName === 'BR' ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let n, lastText = null;
    while ((n = walker.nextNode())) {
      if (n.nodeType === 1) { // <br> separates words (PDF text layers use it for line ends)
        if (!prevSpace && lastText) { chars.push(' '); mapNode.push(lastText); mapOff.push(lastText.data.length); prevSpace = true; }
        continue;
      }
      lastText = n;
      const s = n.data, start = chars.length;
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r' || ch === '\f' || ch === ' ') {
          if (prevSpace) continue;
          chars.push(' '); prevSpace = true;
        } else { chars.push(ch); prevSpace = false; }
        mapNode.push(n); mapOff.push(i);
      }
      const seg = { node: n, start, end: chars.length };
      segs.set(n, seg); segList.push(seg);
    }
    IDX = { text: chars.join(''), mapNode, mapOff, segs, segList };
    return IDX;
  }

  function posOf(container, offset) {
    const idx = index();
    if (container.nodeType === 3) {
      const seg = idx.segs.get(container);
      if (seg) {
        for (let i = seg.start; i < seg.end; i++) if (idx.mapOff[i] >= offset) return i;
        return seg.end;
      }
    }
    const r = document.createRange();
    try { r.setStart(container, offset); } catch (_) { return idx.text.length; }
    r.collapse(true);
    for (const s of idx.segList) if (r.comparePoint(s.node, 0) >= 0) return s.start;
    return idx.text.length;
  }

  function quoteFromRange(range) {
    const idx = index();
    let a = posOf(range.startContainer, range.startOffset);
    let b = posOf(range.endContainer, range.endOffset);
    while (a < b && idx.text[a] === ' ') a++;
    while (b > a && idx.text[b - 1] === ' ') b--;
    if (b <= a) return null;
    return { exact: idx.text.slice(a, b).slice(0, 2000), prefix: idx.text.slice(Math.max(0, a - 40), a), suffix: idx.text.slice(b, b + 40), a, b };
  }

  // text inside a box (viewport coordinates) helps Claude find the spot in the source
  function textInBox(x, y, w, h) {
    const idx = index(), parts = [], rr = document.createRange();
    let len = 0;
    for (const s of idx.segList) {
      rr.selectNodeContents(s.node);
      const q = rr.getBoundingClientRect();
      if (!q.width) continue;
      const cx = q.left + q.width / 2, cy = q.top + q.height / 2;
      if (cx >= x && cx <= x + w && cy >= y && cy <= y + h) { const t = idx.text.slice(s.start, s.end); parts.push(t); len += t.length; }
      if (len > 400) break;
    }
    return norm(parts.join(' ')).slice(0, 400);
  }

  function rangeFromPositions(a, b) {
    const idx = index();
    if (a >= b || b > idx.mapNode.length) return null;
    const r = document.createRange();
    r.setStart(idx.mapNode[a], idx.mapOff[a]);
    r.setEnd(idx.mapNode[b - 1], idx.mapOff[b - 1] + 1);
    return r;
  }

  function rangeFromQuote(q, page) {
    if (!q || !q.exact) return null;
    const idx = index(), needle = norm(q.exact);
    if (!needle) return null;
    let best = -1, bestScore = -1, from = 0, pos;
    const pre = q.prefix || '', suf = q.suffix || '';
    while ((pos = idx.text.indexOf(needle, from)) !== -1) {
      let s = 0;
      const before = idx.text.slice(Math.max(0, pos - pre.length), pos);
      for (let i = 1; i <= Math.min(before.length, pre.length) && before[before.length - i] === pre[pre.length - i]; i++) s++;
      const after = idx.text.slice(pos + needle.length, pos + needle.length + suf.length);
      for (let i = 0; i < Math.min(after.length, suf.length) && after[i] === suf[i]; i++) s++;
      if (PDF_MODE && page) { const pe = pageOf(idx.mapNode[pos]); if (pe && +pe.dataset.page === page) s += 1000; }
      if (s > bestScore) { bestScore = s; best = pos; }
      from = pos + 1;
    }
    return best === -1 ? null : rangeFromPositions(best, best + needle.length);
  }

  // ------------------------------------------------------------ anchoring
  /** Share of the meaningful words in `a` that also appear in `b` (0..1). */
  function similar(a, b) {
    const wa = new Set(norm(a).toLowerCase().split(' ').filter((w) => w.length > 2));
    if (!wa.size) return 1;
    const wb = new Set(norm(b).toLowerCase().split(' '));
    let hit = 0;
    wa.forEach((w) => { if (wb.has(w)) hit++; });
    return hit / wa.size;
  }

  function findElement(sel, wantText, tag) {
    let el = null;
    try { el = sel ? document.querySelector(sel) : null; } catch (_) { el = null; }
    const want = (wantText || '').slice(0, 60);
    if (el && (!want || textOf(el).slice(0, 60) === want)) return el;
    if (want) {
      const t = ((tag || '').match(/^[a-z0-9-]+/i) || ['*'])[0];
      const cands = [...document.querySelectorAll(t)].filter((e) => textOf(e).slice(0, 60) === want && !(host && host.contains(e)));
      if (el && cands.includes(el)) return el;
      if (cands.length) return cands[cands.length - 1]; // deepest match tends to be last
    }
    // Same selector, different content: accept small edits (e.g. Claude's fix), but not a
    // different element reusing the selector (tabs / views that re-render with the same ids).
    return el && (!wantText || similar(wantText, textOf(el)) >= 0.5) ? el : null;
  }

  // ------------------------------------------------------------ PDF pages
  // In the PDF viewer, positions are stored as fractions of the page (zoom-proof).
  const pageEl = (n) => document.querySelector(`.pdf-page[data-page="${n}"]`);
  function pageOf(node) {
    const e = node && (node.nodeType === 1 ? node : node.parentElement);
    return e && e.closest ? e.closest('.pdf-page') : null;
  }
  const r5 = (v) => Math.round(v * 1e5) / 1e5;
  function toPage(r, pe) {
    const p = pe.getBoundingClientRect();
    return { x: r5((r.left - p.left) / p.width), y: r5((r.top - p.top) / p.height), w: r5(r.width / p.width), h: r5(r.height / p.height) };
  }
  function fromPage(pr, pe) {
    const p = pe.getBoundingClientRect();
    return { x: p.left + pr.x * p.width, y: p.top + pr.y * p.height, w: pr.w * p.width, h: pr.h * p.height };
  }
  function nearestPage(x, y) {
    let best = null, d = Infinity;
    document.querySelectorAll('.pdf-page').forEach((pe) => {
      const r = pe.getBoundingClientRect();
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      if (dy < d) { d = dy; best = pe; }
    });
    return best;
  }
  const hasPage = (a) => PDF_MODE && a && a.page && a.pageRect;

  const RT = new Map(); // note id -> { range, el, orphan, retry }

  function anchor(note) {
    const a = note.anchor || {};
    const rt = { range: null, el: null, orphan: false, retry: false };
    if (note.type === 'text') {
      rt.range = rangeFromQuote(a.textQuote, a.page);
      rt.retry = !rt.range;                     // try again when the page changes
      rt.orphan = !rt.range && !hasPage(a);     // PDF notes fall back to their page position
    } else if (note.type === 'element') {
      rt.el = findElement(a.selector, a.elementText, a.tag);
      rt.orphan = !rt.el;
    } else if (note.type === 'region') {
      rt.el = hasPage(a) ? pageEl(a.page) : a.selector ? findElement(a.selector, a.elementText, a.tag) : null;
      rt.orphan = false; // falls back to page coordinates
      if (!PDF_MODE && a.textInside) {
        // the content under the box must still be (roughly) the same, e.g. not another view of the page
        RT.set(note.id, rt);
        const r = clientRect(note);
        if (r && similar(a.textInside, textInBox(r.x, r.y, r.w, r.h)) < 0.4) { rt.el = null; rt.orphan = true; }
      }
    }
    RT.set(note.id, rt);
    return rt;
  }

  /** Anchor is gone from the DOM and must be found again. */
  function isStale(rt) {
    if (!rt) return true;
    if (rt.range) return !rt.range.startContainer.isConnected || rt.range.collapsed;
    if (rt.el) return !rt.el.isConnected;
    return false;
  }
  const needsRetry = (rt) => isStale(rt) || rt.orphan || rt.retry;

  /** Viewport rect of a note's anchor, or null. */
  function clientRect(note) {
    let rt = RT.get(note.id);
    if (isStale(rt)) rt = anchor(note);
    const a = note.anchor || {};
    if (hasPage(a) && !(note.type === 'text' && rt.range)) {
      const pe = pageEl(a.page);
      return pe ? fromPage(a.pageRect, pe) : null;
    }
    if (note.type === 'text' && rt.range) {
      const r = rt.range.getBoundingClientRect();
      return r.width || r.height ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
    }
    if (note.type === 'element' && rt.el) {
      const r = rt.el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    }
    if (note.type === 'region') {
      if (rt.el && a.offset) {
        const r = rt.el.getBoundingClientRect(), k = scaleOf(rt.el, r);
        return { x: r.left + a.offset.x * k, y: r.top + a.offset.y * k, w: a.offset.w * k, h: a.offset.h * k };
      }
      if (a.rect && !rt.orphan) return { x: a.rect.x - scrollX, y: a.rect.y - scrollY, w: a.rect.w, h: a.rect.h };
    }
    return null;
  }

  /** On-screen size ÷ layout size: ≠ 1 inside CSS transform: scale(…) (e.g. fit-to-width diagrams). */
  function scaleOf(el, r) {
    const w = el.offsetWidth;
    if (!w || !r.width) return 1;
    const k = r.width / w;
    return Math.abs(k - 1) < 0.002 ? 1 : k;
  }

  // Public API (also used headless by crop.mjs)
  window.__htmlReview = {
    version: 1,
    locate(note) {
      IDX = null; RT.delete(note.id);
      const r = clientRect(note);
      return r ? { x: r.x + scrollX, y: r.y + scrollY, w: r.w, h: r.h } : null;
    },
  };
  if (HEADLESS) return;

  // ------------------------------------------------------------ icons (Lucide)
  const svg = (p) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';
  const I = {
    text: svg('<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/>'),
    element: svg('<path d="M12.034 12.681a.498.498 0 0 1 .647-.647l9 3.5a.5.5 0 0 1-.033.943l-3.444 1.068a1 1 0 0 0-.66.66l-1.067 3.443a.5.5 0 0 1-.943.033z"/><path d="M21 11V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6"/>'),
    box: svg('<path d="M5 3a2 2 0 0 0-2 2"/><path d="M19 3a2 2 0 0 1 2 2"/><path d="M21 19a2 2 0 0 1-2 2"/><path d="M5 21a2 2 0 0 1-2-2"/><path d="M9 3h1"/><path d="M9 21h1"/><path d="M14 3h1"/><path d="M14 21h1"/><path d="M3 9v1"/><path d="M21 9v1"/><path d="M3 14v1"/><path d="M21 14v1"/>'),
    list: svg('<line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/>'),
    copy: svg('<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/><path d="M16 4h2a2 2 0 0 1 2 2v4"/><path d="M21 14H11"/><path d="m15 10-4 4 4 4"/>'),
    eye: svg('<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>'),
    eyeOff: svg('<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>'),
    minus: svg('<path d="M5 12h14"/>'),
    x: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
    trash: svg('<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>'),
    check: svg('<path d="M20 6 9 17l-5-5"/>'),
    reopen: svg('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>'),
    bot: svg('<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>'),
    logo: svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M13 8H7"/><path d="M17 12H7"/>'),
    terminal: svg('<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>'),
    send: svg('<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>'),
  };
  const TYPE_LABEL = { text: 'Text', element: 'Element', region: 'Box' };

  // ------------------------------------------------------------ state
  let notes = [];
  let mode = null;            // 'text' | 'element' | 'box' | null
  let activeId = null;        // note whose card is open
  let marksHidden = false;
  let panelOpen = false;
  let lastNotesMtime = null;
  let htmlMtime = HTML_MTIME_AT_LOAD;
  let saveTimer = null, saving = false;
  let hoverEl = null, hoverStack = [];

  // ------------------------------------------------------------ DOM
  host = document.createElement('html-review-overlay');
  host.style.cssText = 'all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;';
  const shadow = host.attachShadow({ mode: 'open' });
  // .root stays display:none until overlay.css (which sets display:block) has loaded, so nothing
  // flashes or animates in from an unstyled state on each (re)load.
  shadow.innerHTML = `
    <style>.root{display:none}</style>
    <link rel="stylesheet" href="${API}/overlay.css">
    <div class="root">
      <div class="marks"></div>
      <div class="hover-box"><div class="hover-label"></div></div>
      <div class="box-capture"></div>
      <div class="box-draft"></div>
      <div class="hint glass"></div>
      <div class="toolbar glass" role="toolbar" aria-label="Review tools">
        <button class="btn" data-mode="text" title="Comment on selected text (T)">${I.text}<span>Text</span><span class="kbd">T</span></button>
        <button class="btn" data-mode="element" title="Comment on an element (E)">${I.element}<span>Element</span><span class="kbd">E</span></button>
        <button class="btn" data-mode="box" title="Draw a box (B)">${I.box}<span>Box</span><span class="kbd">B</span></button>
        <div class="divider"></div>
        <button class="btn icon" data-act="panel" title="All notes">${I.list}<span class="badge"></span></button>
        <button class="btn icon" data-act="copy" title="Copy open notes as a prompt">${I.copy}</button>
        ${CAN_SEND ? `<button class="btn icon" data-act="send-all" title="Send open notes to Claude">${I.terminal}</button>` : ''}
        <button class="btn icon" data-act="eye" title="Hide / show notes">${I.eye}</button>
        <button class="btn icon" data-act="collapse" title="Collapse toolbar (${K.alt}R)">${I.minus}</button>
        <span class="status-dot" title="Saved"></span>
      </div>
      <button class="fab glass" title="Open review toolbar (${K.alt}R)">${I.logo}</button>
      <aside class="panel glass" aria-label="Review notes">
        <div class="panel-head">
          <div class="col"><span class="title">Review notes</span><span class="file"></span></div>
          <button class="btn icon" data-act="panel" title="Close">${I.x}</button>
        </div>
        <div class="panel-list"></div>
        <div class="panel-foot">
          <button class="pbtn" data-act="copy">Copy as prompt</button>
          <button class="pbtn ghost" data-act="clear-resolved">Clear resolved</button>
        </div>
      </aside>
      <div class="cards"></div>
      <div class="toast glass"></div>
    </div>`;
  document.documentElement.appendChild(host);
  if (PDF_MODE) shadow.querySelector('[data-mode="element"]').remove(); // no real elements in a PDF

  const $ = (s) => shadow.querySelector(s);
  const root = $('.root'), marks = $('.marks'), hoverBox = $('.hover-box'), hoverLabel = $('.hover-label');
  const boxCapture = $('.box-capture'), boxDraft = $('.box-draft'), hint = $('.hint');
  const toolbar = $('.toolbar'), fab = $('.fab'), panel = $('.panel'), list = $('.panel-list');
  const cards = $('.cards'), toast = $('.toast'), dot = $('.status-dot');
  $('.panel-head .file').textContent = PATH.split('/').slice(-2).join('/');

  // Keep page handlers (deck navigation, shortcuts...) from reacting to our UI.
  ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'keydown', 'keyup', 'keypress', 'wheel', 'touchstart', 'dblclick', 'contextmenu', 'input']
    .forEach((t) => host.addEventListener(t, (e) => e.stopPropagation()));

  // ------------------------------------------------------------ theme
  function parseRGBA(s) {
    const m = /rgba?\(([^)]+)\)/.exec(s || '');
    if (!m) return null;
    const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function detectTheme() {
    let c = null;
    for (const el of [document.body, document.documentElement]) {
      if (!el) continue;
      const v = parseRGBA(getComputedStyle(el).backgroundColor);
      if (v && v.a > 0.5) { c = v; break; }
    }
    const lum = c ? (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255 : 1;
    root.classList.toggle('light', lum > 0.55);
  }

  // ------------------------------------------------------------ toast / status
  let toastT = null;
  function showToast(msg) {
    toast.textContent = msg; toast.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('show'), 2200);
  }
  function setStatus(s) {
    dot.classList.toggle('saving', s === 'saving');
    dot.classList.toggle('error', s === 'error');
    dot.title = s === 'saving' ? 'Saving…' : s === 'error' ? 'Not saved: is the review server still running? Reopen the file with "Review with Claude"' : 'Saved';
  }

  // ------------------------------------------------------------ persistence
  const FIELDS = ['id', 'n', 'type', 'comment', 'status', 'reply', 'claudeAt', 'reopenedAt', 'created', 'updated', 'anchor'];
  const serialize = (n) => { const o = {}; FIELDS.forEach((k) => { if (n[k] !== undefined) o[k] = n[k]; }); return o; };

  async function load(silent) {
    try {
      const r = await fetch(`${API}/notes?path=${encodeURIComponent(PATH)}`, { cache: 'no-store' });
      const d = await r.json();
      const drafts = notes.filter((n) => n.status === 'draft');
      notes = (d.notes || []).concat(drafts);
      lastNotesMtime = d.mtime || 0;
      RT.clear(); IDX = null;
      render();
      if (!silent) setStatus('ok');
    } catch (e) { setStatus('error'); }
  }

  function scheduleSave() {
    setStatus('saving');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 400);
  }

  async function save() {
    saveTimer = null; saving = true;
    try {
      const r = await fetch(`${API}/notes`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Review-Token': TOKEN },
        body: JSON.stringify({ path: PATH, url: location.href, title: document.title, notes: notes.filter((n) => n.status !== 'draft').map(serialize) }),
      });
      if (!r.ok) throw new Error(r.status);
      const d = await r.json();
      lastNotesMtime = d.mtime;
      const byId = new Map((d.notes || []).map((n) => [n.id, n]));
      notes.forEach((n) => { const s = byId.get(n.id); if (s) { n.status = s.status; n.reply = s.reply; n.claudeAt = s.claudeAt; } });
      setStatus('ok');
      render({ keepCard: true });
    } catch (e) { setStatus('error'); }
    saving = false;
  }

  // ------------------------------------------------------------ notes
  const visibleNotes = () => notes.filter((n) => n.status !== 'draft' || n.id === activeId);
  const nextN = () => notes.reduce((m, n) => Math.max(m, n.n || 0), 0) + 1;
  const pinClass = (n) => (n.status === 'resolved' ? 'resolved' : n.reply ? 'replied' : '');

  function createNote(type, anchorData, rt) {
    const prev = notes.find((x) => x.id === activeId);
    if (prev && prev.status === 'draft') commitDraft(prev);
    const note = { id: uid(), n: nextN(), type, comment: '', status: 'draft', reply: null, created: now(), updated: now(), anchor: anchorData };
    notes.push(note);
    RT.set(note.id, Object.assign({ range: null, el: null, orphan: false }, rt));
    activeId = note.id;
    render();
    return note;
  }

  function viewport() { return { w: innerWidth, h: innerHeight }; }
  function docRect(r) { return { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; }

  function commitDraft(note) {
    if (!note) return;
    if (!norm(note.comment)) { removeNote(note.id, true); return; }
    note.status = 'open'; note.updated = now();
    activeId = null; render(); scheduleSave();
  }

  function removeNote(id, silent) {
    notes = notes.filter((n) => n.id !== id);
    RT.delete(id);
    if (activeId === id) activeId = null;
    render();
    if (!silent) scheduleSave();
  }

  function closeCard() {
    const n = notes.find((x) => x.id === activeId);
    if (n && n.status === 'draft') return commitDraft(n);
    activeId = null; render();
  }

  // ------------------------------------------------------------ render
  function render(opts) {
    const keepCard = opts && opts.keepCard && cards.firstElementChild;
    // marks
    marks.innerHTML = '';
    marks.classList.toggle('hidden', marksHidden);
    for (const n of visibleNotes()) {
      const g = document.createElement('div');
      g.dataset.id = n.id;
      const cls = pinClass(n);
      if (n.type === 'text') g.innerHTML = '<div class="hls"></div>';
      else g.innerHTML = `<div class="outline ${n.type === 'region' ? 'region' : 'element'} ${cls}"></div>`;
      const pin = document.createElement('div');
      pin.className = 'pin ' + cls + (n.id === activeId ? ' active' : '');
      pin.textContent = n.n;
      pin.title = n.comment || 'New note';
      pin.addEventListener('click', (e) => { e.stopPropagation(); activeId = activeId === n.id ? null : n.id; render(); });
      pin.addEventListener('mouseenter', () => { const o = g.querySelector('.outline'); if (o) o.classList.add('show'); });
      pin.addEventListener('mouseleave', () => { const o = g.querySelector('.outline'); if (o && n.id !== activeId) o.classList.remove('show'); });
      g.appendChild(pin);
      marks.appendChild(g);
    }
    // badge
    const open = notes.filter((n) => n.status === 'open').length;
    $('.badge').textContent = open || '';
    // card (left alone during autosave so typing isn't interrupted)
    if (!keepCard) renderCard();
    // panel
    renderPanel();
    position();
  }

  function renderCard() {
    cards.innerHTML = '';
    const n = notes.find((x) => x.id === activeId);
    if (!n) return;
    const a = n.anchor || {};
    let quote = '';
    const pg = a.page ? `<span style="color:var(--text-3)">p. ${a.page} · </span>` : '';
    if (n.type === 'text') quote = `<div class="quote">${pg}“${esc((a.textQuote || {}).exact)}”</div>`;
    else if (n.type === 'element') quote = `<div class="quote el">${esc(a.tag)}${a.elementText ? ' · ' + esc(a.elementText.slice(0, 80)) : ''}</div>`;
    else quote = `<div class="quote region">${pg}Box ${a.rect ? a.rect.w + '×' + a.rect.h : ''} in ${esc(a.tag || 'page')}${a.textInside ? ' · ' + esc(a.textInside.slice(0, 80)) : ''}</div>`;
    const isDraft = n.status === 'draft';
    const reply = n.reply ? `<div class="reply ${n.status === 'resolved' ? '' : 'open'}">${I.bot}<div>${esc(n.reply)}</div></div>` : '';
    const termBtn = (c, title) => CAN_SEND ? `<button class="pbtn ghost" data-c="${c}" title="${title} (${K.send})" style="white-space:nowrap">→ Claude</button>` : '';
    const foot = isDraft
      ? `<span class="hintkey">${K.save} save · esc cancel</span><span class="spacer"></span><button class="pbtn ghost" data-c="cancel">Cancel</button>${termBtn('save-send', "Save, then type this note into Claude's prompt")}<button class="pbtn" data-c="save">Save</button>`
      : n.status === 'resolved'
        ? `<span class="hintkey">Resolved</span><span class="spacer"></span><button class="pbtn ghost" data-c="reopen">Reopen</button>`
        : `<span class="hintkey">Autosaves</span><span class="spacer"></span>${termBtn('send', "Type this note into Claude's prompt")}<button class="pbtn ghost" data-c="done">Mark done</button>`;
    const card = document.createElement('div');
    card.className = 'card glass';
    card.innerHTML = `
      <div class="card-head"><span class="num">#${n.n}</span><span>${TYPE_LABEL[n.type]}</span>
        ${RT.get(n.id) && RT.get(n.id).orphan ? '<span style="color:var(--red)">· not on this page / view</span>' : ''}
        <span class="spacer"></span>
        ${isDraft ? '' : `<button class="mini" data-c="delete" title="Delete note">${I.trash}</button>`}
        <button class="mini" data-c="close" title="Close (esc)">${I.x}</button></div>
      ${quote}${reply}
      <textarea class="comment" placeholder="What should change?">${esc(n.comment)}</textarea>
      <div class="card-foot">${foot}</div>`;
    cards.appendChild(card);
    const ta = card.querySelector('textarea');
    ta.addEventListener('input', () => {
      n.comment = ta.value; n.updated = now();
      const pin = marks.querySelector(`[data-id="${n.id}"] .pin`); if (pin) pin.title = n.comment;
      if (n.status !== 'draft') { scheduleSave(); renderPanel(); }
    });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && e.shiftKey && CAN_SEND) { e.preventDefault(); sendNote(n, isDraft); return; }
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); isDraft ? commitDraft(n) : closeCard(); }
      if (e.key === 'Escape') { e.preventDefault(); isDraft ? removeNote(n.id, true) : closeCard(); }
    });
    card.addEventListener('click', (e) => {
      const c = e.target.closest('[data-c]'); if (!c) return;
      const act = c.dataset.c;
      if (act === 'save') commitDraft(n);
      else if (act === 'save-send') sendNote(n, true);
      else if (act === 'send') sendNote(n, false);
      else if (act === 'cancel') removeNote(n.id, true);
      else if (act === 'close') closeCard();
      else if (act === 'delete') removeNote(n.id);
      else if (act === 'done') { n.status = 'resolved'; n.updated = now(); activeId = null; render(); scheduleSave(); }
      else if (act === 'reopen') { n.status = 'open'; n.reopenedAt = now(); n.updated = now(); render(); scheduleSave(); }
    });
    if (isDraft || !n.comment) setTimeout(() => ta.focus({ preventScroll: true }), 30);
  }

  function renderPanel() {
    if (!panelOpen) { panel.classList.remove('open'); return; }
    panel.classList.add('open');
    const items = notes.filter((n) => n.status !== 'draft').sort((a, b) => a.n - b.n);
    if (!items.length) { list.innerHTML = `<div class="empty">No notes yet.<br>Pick Text${PDF_MODE ? '' : ', Element'} or Box in the toolbar, then point at the page.</div>`; return; }
    list.innerHTML = items.map((n) => {
      const rt = RT.get(n.id);
      const orphan = rt && rt.orphan;
      const a = n.anchor || {};
      const meta = (a.page ? 'p. ' + a.page + ' · ' : '') + (n.type === 'text' ? '“' + (a.textQuote || {}).exact + '”' : n.type === 'element' ? a.tag : 'Box in ' + (a.tag || 'page'));
      const cls = orphan ? 'orphan' : pinClass(n);
      return `<button class="item ${n.status === 'resolved' ? 'resolved' : ''}" data-id="${n.id}">
        <span class="pin-s ${cls}">${n.n}</span>
        <span class="body"><span class="tag ${orphan ? 'orphan' : ''}">${TYPE_LABEL[n.type]}${orphan ? ' · not on this page / view' : ''}${n.status === 'resolved' ? ' · resolved' : n.reply ? ' · Claude replied' : ''}</span>
        <span class="c">${esc(n.comment) || '<i>(empty)</i>'}</span><span class="m">${esc(meta)}</span></span></button>`;
    }).join('');
  }

  // ------------------------------------------------------------ positioning
  function textRects(n) {
    const rt = RT.get(n.id), a = n.anchor || {};
    if (rt && rt.range) return [...rt.range.getClientRects()].filter((q) => q.width > 0.5 && q.height < innerHeight / 2);
    const pe = hasPage(a) && pageEl(a.page);
    if (!pe) return [];
    return (a.pageRects || [a.pageRect]).map((pr) => { const r = fromPage(pr, pe); return { left: r.x, top: r.y, width: r.w, height: r.h, right: r.x + r.w }; });
  }

  function position() {
    const W = innerWidth, H = innerHeight;
    for (const g of marks.children) {
      const n = notes.find((x) => x.id === g.dataset.id);
      if (!n) continue;
      const pin = g.querySelector('.pin');
      const r = clientRect(n);
      if (!r) { g.style.display = 'none'; continue; }
      g.style.display = '';
      if (n.type === 'text') {
        const rects = textRects(n);
        const hls = g.querySelector('.hls');
        if (hls.childElementCount !== rects.length) hls.innerHTML = rects.map(() => `<div class="hl ${pinClass(n)}"></div>`).join('');
        rects.forEach((q, i) => Object.assign(hls.children[i].style, { left: q.left + 'px', top: q.top + 'px', width: q.width + 'px', height: q.height + 'px' }));
        const last = rects[rects.length - 1] || { right: r.x + r.w, top: r.y };
        pin.style.left = clamp(last.right + 6, 14, W - 14) + 'px';
        pin.style.top = last.top + 'px';
      } else {
        const o = g.querySelector('.outline');
        Object.assign(o.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
        if (n.id === activeId) o.classList.add('show');
        pin.style.left = clamp(r.x + r.w, 14, W - 14) + 'px';
        pin.style.top = clamp(r.y, 14, Math.max(14, r.y + r.h - 14)) + 'px';
      }
    }
    // card next to its anchor
    const card = cards.firstElementChild;
    const n = notes.find((x) => x.id === activeId);
    if (card && n) {
      let r = clientRect(n) || { x: W / 2 - 160, y: H / 3, w: 0, h: 0 };
      const rt = RT.get(n.id);
      if (n.type === 'text' && rt && rt.range) { // place below the whole paragraph, not just the selected line
        let blk = rt.range.commonAncestorContainer;
        if (blk.nodeType !== 1) blk = blk.parentElement;
        const br = blk && blk.getBoundingClientRect();
        if (br && br.height < 320) r = { x: r.x, y: Math.min(r.y, br.top), w: r.w, h: Math.max(r.y + r.h, br.bottom) - Math.min(r.y, br.top) };
      }
      const cw = card.offsetWidth || 320, ch = card.offsetHeight || 200;
      // prefer below the anchor, then above, then beside it, so the commented content stays visible
      const BOTTOM = H - 84; // keep clear of the toolbar
      let x = r.x, y;
      if (r.y + r.h + 14 + ch <= BOTTOM) y = r.y + r.h + 14;
      else if (r.y - 14 - ch >= 12) y = r.y - 14 - ch;
      else {
        y = r.y;
        x = r.x + r.w + 20 + cw <= W - 12 ? r.x + r.w + 20 : r.x - cw - 20;
      }
      card.style.left = clamp(x, 12, W - cw - 12) + 'px';
      card.style.top = clamp(y, 12, Math.max(12, BOTTOM - ch)) + 'px';
    }
  }

  let rafPending = false;
  const requestPosition = () => { if (rafPending) return; rafPending = true; requestAnimationFrame(() => { rafPending = false; position(); }); };
  window.addEventListener('scroll', requestPosition, true);
  window.addEventListener('resize', requestPosition);
  setInterval(requestPosition, 400); // animations, lazy layout

  // Re-anchor after the page changes its own DOM (charts, tabs, ...)
  let mutT = null;
  new MutationObserver(() => {
    IDX = null;
    clearTimeout(mutT);
    mutT = setTimeout(() => {
      for (const n of notes) {
        const rt = RT.get(n.id);
        if (needsRetry(rt) || (!PDF_MODE && n.type !== 'text')) anchor(n);
      }
      requestPosition();
      if (panelOpen) renderPanel();
    }, 300);
  }).observe(document.body || document.documentElement, { childList: true, subtree: true, characterData: true });

  // ------------------------------------------------------------ modes
  const HINTS = {
    text: PDF_MODE ? 'Select text on a page to comment on it · esc to exit' : 'Select any text to comment on it · esc to exit',
    element: 'Click an element to comment · ↑ / ↓ parent / child · esc to exit',
    box: 'Drag a box over any area · esc to exit',
  };
  function setMode(m) {
    if (PDF_MODE && m === 'element') return;
    mode = mode === m ? null : m;
    shadow.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    hint.textContent = mode ? HINTS[mode] : '';
    hint.classList.toggle('show', !!mode);
    boxCapture.classList.toggle('show', mode === 'box');
    if (mode !== 'element') { hoverBox.style.display = 'none'; hoverEl = null; hoverStack = []; }
  }

  // text mode
  document.addEventListener('mouseup', (e) => {
    if (mode !== 'text' || inHost(e)) return;
    setTimeout(() => {
      const sel = getSelection();
      if (!sel || !sel.rangeCount || sel.isCollapsed) return;
      const range = sel.getRangeAt(0).cloneRange();
      IDX = null;
      const q = quoteFromRange(range);
      if (!q) return;
      const exactRange = rangeFromPositions(q.a, q.b) || range;
      const common = exactRange.commonAncestorContainer.nodeType === 1 ? exactRange.commonAncestorContainer : exactRange.commonAncestorContainer.parentElement;
      sel.removeAllRanges();
      const data = {
        textQuote: { exact: q.exact, prefix: q.prefix, suffix: q.suffix },
        selector: cssPath(common), tag: describe(common),
        rect: docRect(exactRange.getBoundingClientRect()), viewport: viewport(),
      };
      const pe = PDF_MODE && pageOf(exactRange.startContainer);
      if (pe) {
        const pr = pe.getBoundingClientRect();
        Object.assign(data, {
          page: +pe.dataset.page, selector: `.pdf-page[data-page="${pe.dataset.page}"]`, tag: 'page ' + pe.dataset.page,
          pageRect: toPage(exactRange.getBoundingClientRect(), pe),
          pageRects: [...exactRange.getClientRects()]
            .filter((r) => r.width > 0.5 && r.height < pr.height * 0.2 && r.top < pr.bottom && r.bottom > pr.top)
            .slice(0, 80).map((r) => toPage(r, pe)),
        });
      }
      createNote('text', data, { range: exactRange });
    }, 10);
  });

  // element mode
  function showHover(el) {
    hoverEl = el;
    if (!el) { hoverBox.style.display = 'none'; return; }
    const r = el.getBoundingClientRect();
    Object.assign(hoverBox.style, { display: 'block', left: r.left - 2 + 'px', top: r.top - 2 + 'px', width: r.width + 4 + 'px', height: r.height + 4 + 'px' });
    hoverLabel.textContent = describe(el) + '  ' + Math.round(r.width) + '×' + Math.round(r.height);
    hoverLabel.classList.toggle('below', r.top < 30);
  }
  window.addEventListener('mousemove', (e) => {
    if (mode !== 'element') return;
    if (inHost(e)) { showHover(null); return; }
    const t = e.composedPath()[0];
    if (!t || t.nodeType !== 1) return;
    if (hoverStack.length && hoverEl && hoverEl.contains(t)) { showHover(hoverEl); return; } // keep ↑-chosen parent
    hoverStack = [];
    showHover(t);
  }, true);
  const swallow = (e) => { if (mode === 'element' && !inHost(e)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); } };
  ['mousedown', 'pointerdown', 'mouseup', 'pointerup', 'dblclick', 'auxclick'].forEach((t) => window.addEventListener(t, swallow, true));
  window.addEventListener('click', (e) => {
    if (mode !== 'element' || inHost(e)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const el = hoverEl || e.composedPath()[0];
    if (!el || el.nodeType !== 1) return;
    showHover(null);
    createNote('element', {
      selector: cssPath(el), tag: describe(el), elementText: textOf(el),
      rect: docRect(el.getBoundingClientRect()), viewport: viewport(),
    }, { el });
  }, true);

  // box mode
  let boxStart = null;
  boxCapture.addEventListener('pointerdown', (e) => {
    boxStart = { x: e.clientX, y: e.clientY };
    boxCapture.setPointerCapture(e.pointerId);
    Object.assign(boxDraft.style, { display: 'block', left: e.clientX + 'px', top: e.clientY + 'px', width: '0px', height: '0px' });
  });
  boxCapture.addEventListener('pointermove', (e) => {
    if (!boxStart) return;
    const x = Math.min(boxStart.x, e.clientX), y = Math.min(boxStart.y, e.clientY);
    Object.assign(boxDraft.style, { left: x + 'px', top: y + 'px', width: Math.abs(e.clientX - boxStart.x) + 'px', height: Math.abs(e.clientY - boxStart.y) + 'px' });
  });
  boxCapture.addEventListener('pointerup', (e) => {
    if (!boxStart) return;
    const x = Math.min(boxStart.x, e.clientX), y = Math.min(boxStart.y, e.clientY);
    const w = Math.abs(e.clientX - boxStart.x), h = Math.abs(e.clientY - boxStart.y);
    boxStart = null; boxDraft.style.display = 'none';
    if (w < 8 || h < 8) return;
    // container = smallest element at the centre that encloses the box
    boxCapture.style.display = 'none'; host.style.display = 'none';
    let el = document.elementFromPoint(x + w / 2, y + h / 2);
    host.style.display = ''; boxCapture.style.display = '';
    const textInside = textInBox(x, y, w, h);
    if (PDF_MODE) {
      const pe = pageOf(el) || nearestPage(x + w / 2, y + h / 2);
      if (pe) {
        const n = +pe.dataset.page;
        createNote('region', {
          page: n, selector: `.pdf-page[data-page="${n}"]`, tag: 'page ' + n,
          pageRect: toPage({ left: x, top: y, width: w, height: h }, pe),
          rect: { x: Math.round(x + scrollX), y: Math.round(y + scrollY), w: Math.round(w), h: Math.round(h) },
          textInside, viewport: viewport(),
        }, { el: pe });
        return;
      }
    }
    while (el && el !== document.body && el !== document.documentElement) {
      const r = el.getBoundingClientRect();
      if (r.left <= x + 2 && r.top <= y + 2 && r.right >= x + w - 2 && r.bottom >= y + h - 2) break;
      el = el.parentElement;
    }
    el = el || document.body;
    const cr = el.getBoundingClientRect(), k = scaleOf(el, cr);
    createNote('region', {
      selector: cssPath(el), tag: describe(el), elementText: textOf(el),
      offset: { x: Math.round((x - cr.left) / k), y: Math.round((y - cr.top) / k), w: Math.round(w / k), h: Math.round(h / k) },
      rect: { x: Math.round(x + scrollX), y: Math.round(y + scrollY), w: Math.round(w), h: Math.round(h) },
      textInside, viewport: viewport(),
    }, { el });
  });



  // ------------------------------------------------------------ toolbar / panel
  function setCollapsed(c) {
    toolbar.classList.toggle('collapsed', c);
    fab.classList.toggle('show', c);
    if (c) setMode(null);
  }
  shadow.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) return setMode(m.dataset.mode);
    const a = e.target.closest('[data-act]');
    if (a) {
      const act = a.dataset.act;
      if (act === 'panel') { panelOpen = !panelOpen; renderPanel(); }
      else if (act === 'copy') copyPrompt();
      else if (act === 'send-all' && CAN_SEND) sendAll();
      else if (act === 'eye') { marksHidden = !marksHidden; shadow.querySelector('[data-act="eye"]').innerHTML = marksHidden ? I.eyeOff : I.eye; render(); }
      else if (act === 'collapse') setCollapsed(true);
      else if (act === 'clear-resolved') {
        const n = notes.filter((x) => x.status === 'resolved').length;
        const q = `Delete ${n} resolved note${n > 1 ? 's' : ''}?`;
        // VS Code's sandboxed webview blocks confirm(): ask for a second click within 4 s instead
        const yes = n && (VSCODE ? (Date.now() - (clearAskedAt || 0) < 4000) : confirm(q));
        if (VSCODE && n && !yes) { clearAskedAt = Date.now(); showToast(q + ' Click again to confirm'); }
        if (yes) { clearAskedAt = 0; notes = notes.filter((x) => x.status !== 'resolved'); render(); scheduleSave(); }
      }
      return;
    }
    const item = e.target.closest('.item');
    if (item) {
      const n = notes.find((x) => x.id === item.dataset.id);
      const rt = n && (RT.get(n.id) || anchor(n));
      const target = rt && (rt.el || (rt.range && rt.range.startContainer.parentElement));
      const a = (n && n.anchor) || {};
      if (hasPage(a) && pageEl(a.page)) {
        const r = fromPage(a.pageRect, pageEl(a.page));
        scrollTo({ top: r.y + scrollY - innerHeight / 3, behavior: 'smooth' });
      } else if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      else if (n && n.anchor && n.anchor.rect) scrollTo({ top: n.anchor.rect.y - innerHeight / 3, behavior: 'smooth' });
      activeId = n ? n.id : null; render();
    }
  });
  fab.addEventListener('click', () => setCollapsed(false));

  // ------------------------------------------------------------ copy as prompt
  function promptMarkdown() {
    const open = notes.filter((n) => n.status === 'open').sort((a, b) => a.n - b.n);
    const lines = [`Review notes for \`${PATH}\` (${open.length} open):`, ''];
    for (const n of open) {
      const a = n.anchor || {};
      lines.push(`**#${n.n} · ${TYPE_LABEL[n.type]}${a.page ? ' · page ' + a.page : ''}**: ${n.comment.trim()}`);
      if (n.type === 'text') lines.push(`- Text: "${(a.textQuote || {}).exact}"`);
      if (n.type === 'element') lines.push(`- Element: \`${a.selector}\`${a.elementText ? ` ("${a.elementText.slice(0, 100)}")` : ''}`);
      if (n.type === 'region') lines.push(`- Box ${a.rect.w}×${a.rect.h} ${a.page ? 'on page ' + a.page : 'inside `' + a.selector + '`'}${a.textInside ? `, covering: "${a.textInside.slice(0, 160)}"` : ''}`);
      lines.push('');
    }
    return lines.join('\n');
  }
  async function copyPrompt() {
    const md = promptMarkdown();
    try { await navigator.clipboard.writeText(md); }
    catch (_) {
      const t = document.createElement('textarea'); t.value = md; shadow.appendChild(t); t.select();
      document.execCommand('copy'); t.remove();
    }
    showToast('Copied open notes as a prompt');
  }

  // ------------------------------------------------------------ send to Claude (workspace terminal)
  // One line, typed into Claude's prompt but not submitted, e.g.
  // [review: "/abs/file.pdf" · note #3 · p. 2 · text "Revenue grew 12%"] make this shorter
  const clip = (s, n) => { s = norm(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  function noteReference(n) {
    const a = n.anchor || {};
    const parts = [`"${FILE}"`, `note #${n.n}`];
    if (a.page) parts.push('p. ' + a.page);
    if (n.type === 'text') parts.push(`text "${clip((a.textQuote || {}).exact, 140)}"`);
    else if (n.type === 'element') parts.push(`element ${a.selector || a.tag || ''}${a.elementText ? ` "${clip(a.elementText, 80)}"` : ''}`);
    else parts.push(`box${a.page ? '' : ' in ' + (a.selector || a.tag || 'page')}${a.textInside ? ` covering "${clip(a.textInside, 100)}"` : ''}`);
    return `[review: ${parts.join(' · ')}] ${norm(n.comment)}`;
  }
  async function sendNote(n, fromDraft) {
    if (!norm(n.comment)) { showToast('Write the note first'); return; }
    if (fromDraft) commitDraft(n); else closeCard();
    if (saveTimer) await save();          // the note is on disk before Claude looks for it
    await sendToClaude(noteReference(n) + ' ');
  }
  async function sendAll() {
    const open = notes.filter((x) => x.status === 'open').length;
    if (!open) { showToast('No open notes'); return; }
    if (saveTimer) await save();
    await sendToClaude(`pick up my notes on "${FILE}"`);
  }

  // ------------------------------------------------------------ keyboard
  window.addEventListener('keydown', (e) => {
    const t = e.composedPath()[0];
    const editing = t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable);
    const handled = () => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
    if (e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyR') { handled(); setCollapsed(!toolbar.classList.contains('collapsed')); return; }
    if (WS && e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyT') { handled(); WS.toggle(); return; }
    if (editing) return;
    if (e.key === 'Escape') {
      if (activeId) { handled(); closeCard(); }
      else if (mode) { handled(); setMode(null); }
      else if (panelOpen) { handled(); panelOpen = false; renderPanel(); }
      return;
    }
    if (mode === 'element' && hoverEl && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      handled();
      if (e.key === 'ArrowUp' && hoverEl.parentElement && hoverEl.parentElement !== document.documentElement) { hoverStack.unshift(hoverEl); showHover(hoverEl.parentElement); }
      else if (e.key === 'ArrowDown' && hoverStack.length) showHover(hoverStack.shift());
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || toolbar.classList.contains('collapsed')) return;
    const m = { KeyT: 'text', KeyE: 'element', KeyB: 'box' }[e.code];
    if (m) { handled(); setMode(m); }
  }, true);

  // Clicking outside an open card closes it (drafts with text are saved)
  document.addEventListener('mousedown', (e) => {
    if (inHost(e) || !activeId || mode === 'element' || mode === 'box') return;
    closeCard();
  }, true);

  // ------------------------------------------------------------ live sync
  async function poll() {
    try {
      const r = await fetch(`${API}/mtime?path=${encodeURIComponent(PATH)}`, { cache: 'no-store' });
      const d = await r.json();
      if (htmlMtime == null) htmlMtime = d.html;
      else if (d.html !== htmlMtime) {
        if (saveTimer) await save();
        sessionStorage.setItem(SCROLL_KEY, String(scrollY));
        location.reload();
        return;
      }
      const editingCard = !!activeId || saveTimer || saving;
      if (d.notes && lastNotesMtime != null && d.notes !== lastNotesMtime && !editingCard) {
        await load(true);
        showToast('Notes updated');
      }
      if (dot.classList.contains('error')) setStatus('ok');
      detectTheme();
    } catch (_) { setStatus('error'); }
  }

  // ------------------------------------------------------------ init
  detectTheme();
  load();
  setInterval(poll, 1500);
  const y = sessionStorage.getItem(SCROLL_KEY);
  if (y != null) {
    sessionStorage.removeItem(SCROLL_KEY);
    const restore = () => scrollTo(0, parseFloat(y) || 0);
    if (document.readyState === 'complete') restore(); else window.addEventListener('load', restore, { once: true });
  }
})();
