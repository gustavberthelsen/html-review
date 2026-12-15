#!/usr/bin/env node
// Builds the self-contained launch page: docs/src/index.html -> docs/index.html.
// Inlines the screenshots (docs/assets/*.webp), the icon (docs/icon.png) and Hazeglow (docs/assets/hazeglow.js),
// so the page makes no network requests and can be opened straight from disk or served by GitHub Pages.
'use strict';
const fs = require('fs');
const path = require('path');

const DOCS = path.join(__dirname, '..', 'docs');
const src = fs.readFileSync(path.join(DOCS, 'src', 'index.html'), 'utf8');
const dataUri = (file, mime) => `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;

const hazeglow = fs.readFileSync(path.join(DOCS, 'assets', 'hazeglow.js'), 'utf8');
if (/<\/script/i.test(hazeglow)) throw new Error('hazeglow.js contains </script and cannot be inlined');

const icon = dataUri(path.join(DOCS, 'icon.png'), 'image/png');
const out = src
  .replace(/\{\{icon\}\}/g, () => icon)
  .replace(/\{\{img:([a-z0-9-]+)\}\}/g, (_, name) => dataUri(path.join(DOCS, 'assets', `${name}.webp`), 'image/webp'))
  .replace('{{hazeglow}}', () => hazeglow);

const left = out.match(/\{\{[a-z:0-9-]+\}\}/g);
if (left) throw new Error(`unfilled placeholders: ${left.join(', ')}`);

fs.writeFileSync(path.join(DOCS, 'index.html'), out);
console.log(`docs/index.html  ${(out.length / 1024).toFixed(0)} KB`);
