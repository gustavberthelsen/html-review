#!/usr/bin/env node
/*
 * Package the VS Code extension as dist/sticky-<version>.vsix (a zip in VSIX layout).
 * No dependencies: run with Node 18+.
 *
 *   node scripts/build_vsix.js              # build
 *   node scripts/build_vsix.js --install    # build, then install with the `code` CLI
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const REPO = path.resolve(__dirname, '..');
const EXT = path.join(REPO, 'extension');
const pkg = JSON.parse(fs.readFileSync(path.join(EXT, 'package.json'), 'utf8'));

// ---------------------------------------------------------------- files
// [zip path, absolute source]
const files = [];
const add = (zipPath, src) => files.push([zipPath, src]);
for (const f of ['package.json', 'extension.js', 'server.js', 'uri.js', 'icon.png']) add('extension/' + f, path.join(EXT, f));
add('extension/README.md', path.join(EXT, 'README.md'));
add('extension/CHANGELOG.md', path.join(REPO, 'CHANGELOG.md'));
add('extension/LICENSE.txt', path.join(REPO, 'LICENSE'));
add('extension/THIRD_PARTY_NOTICES.md', path.join(REPO, 'THIRD_PARTY_NOTICES.md'));
(function walk(dir, zipDir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith('.')) continue;
    const src = path.join(dir, e.name);
    if (e.isDirectory()) walk(src, zipDir + e.name + '/');
    else add(zipDir + e.name, src);
  }
})(path.join(EXT, 'media'), 'extension/media/');
for (const [, src] of files) if (!fs.existsSync(src)) throw new Error('Missing file: ' + path.relative(REPO, src));

// ---------------------------------------------------------------- VSIX metadata
const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const manifest = `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="${x(pkg.name)}" Version="${x(pkg.version)}" Publisher="${x(pkg.publisher)}" />
    <DisplayName>${x(pkg.displayName)}</DisplayName>
    <Description xml:space="preserve">${x(pkg.description)}</Description>
    <Tags>${x((pkg.keywords || []).join(','))}</Tags>
    <Categories>${x((pkg.categories || []).join(','))}</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="${x(pkg.engines.vscode)}" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="${x((pkg.extensionKind || []).join(','))}" />
      <Property Id="Microsoft.VisualStudio.Services.Links.Source" Value="${x(pkg.repository.url)}" />
      <Property Id="Microsoft.VisualStudio.Services.Links.Support" Value="${x(pkg.bugs.url)}" />
    </Properties>
    <License>extension/LICENSE.txt</License>
    <Icon>extension/icon.png</Icon>
  </Metadata>
  <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code" /></Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Changelog" Path="extension/CHANGELOG.md" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE.txt" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/icon.png" Addressable="true" />
  </Assets>
</PackageManifest>
`;
const MIME = { '.json': 'application/json', '.js': 'application/javascript', '.mjs': 'application/javascript',
  '.png': 'image/png', '.md': 'text/markdown', '.txt': 'text/plain', '.html': 'text/html', '.css': 'text/css',
  '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.vsixmanifest': 'text/xml' };
const exts = new Set(['.vsixmanifest']);
const overrides = [];
for (const [zp] of files) {
  const e = path.posix.extname(zp).toLowerCase();
  if (e) exts.add(e); else overrides.push(zp);
}
const contentTypes = `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
${[...exts].sort().map((e) => `  <Default Extension="${e}" ContentType="${MIME[e] || 'application/octet-stream'}" />`).join('\n')}
${overrides.map((p) => `  <Override PartName="/${x(p)}" ContentType="text/plain" />`).join('\n')}
</Types>
`;

// ---------------------------------------------------------------- zip writer
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(entries) {   // entries: [name, Buffer]
  const parts = [], central = [];
  let offset = 0;
  const DOS_TIME = 0, DOS_DATE = (2026 - 1980) << 9 | 1 << 5 | 1;   // fixed date: reproducible builds
  for (const [name, data] of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const deflated = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(useDeflate ? 8 : 0, 8); local.writeUInt16LE(DOS_TIME, 10); local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    parts.push(local, nameBuf, body);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(useDeflate ? 8 : 0, 10); cen.writeUInt16LE(DOS_TIME, 12); cen.writeUInt16LE(DOS_DATE, 14);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(body.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);
    offset += local.length + nameBuf.length + body.length;
  }
  const cenBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cenBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cenBuf, end]);
}

const entries = [
  ['[Content_Types].xml', Buffer.from(contentTypes, 'utf8')],
  ['extension.vsixmanifest', Buffer.from(manifest, 'utf8')],
  ...files.map(([zp, src]) => [zp, fs.readFileSync(src)]),
];
const out = path.join(REPO, 'dist', `${pkg.name}-${pkg.version}.vsix`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, zip(entries));
console.log(`Built ${path.relative(REPO, out)} (${entries.length} files, ${(fs.statSync(out).size / 1024 / 1024).toFixed(1)} MB)`);

if (process.argv.includes('--install')) {
  const candidates = process.platform === 'darwin'
    ? ['/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code', 'code'] : ['code'];
  const code = candidates.find((c) => c === 'code' || fs.existsSync(c));
  execFileSync(code, ['--install-extension', out, '--force'], { stdio: 'inherit', shell: process.platform === 'win32' });
  console.log('Installed. Reload VS Code (Command Palette → "Developer: Reload Window") if it is open.');
}
