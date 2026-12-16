<p align="center"><img src="docs/icon.png" width="96" alt=""></p>

# Sticky

**Pin sticky notes on an HTML page or PDF inside VS Code, and send them straight to Claude Code.** Claude edits the file, the preview reloads by itself, and each pin turns green with Claude's reply.

- Right-click an `.html`, `.htm` or `.pdf` → **Review with Claude**. The page opens in a tab beside your editor.
- Comment on **selected text**, an **element** (HTML) or a **dragged box**.
- **→ Claude** puts the note into Claude Code's chat input, already anchored: `[review: "/path/page.html" · note #3 · text "Revenue grew 12%"] make this the headline`. Add to it, then press Enter.
- Claude edits in the same conversation. The tab reloads and keeps your scroll position.
- With the optional Claude Code plugin, Claude can also pick up all notes at once, see screenshot crops of each spot, reply on every pin, and turn notes on someone else's PDF into standard PDF comments.

Works on macOS, Windows and Linux. Not affiliated with Anthropic.

## Install

### 1. The VS Code extension
1. Download `sticky-<version>.vsix` from the [latest release](https://github.com/gustavberthelsen/sticky/releases/latest).
2. In VS Code: Command Palette → **Extensions: Install from VSIX…** and pick the file.
   Or from a terminal: `code --install-extension sticky-0.3.0.vsix`

It needs VS Code 1.90+ (or Cursor/VSCodium) and nothing else: the review server is built in.
For **→ Claude** to paste notes for you, install the [Claude Code extension](https://marketplace.visualstudio.com/items?itemName=anthropic.claude-code). Without it, notes are copied to the clipboard.

### 2. The Claude Code skill (optional, recommended)
This adds the `sticky` skill, which runs when you send a `[review: …]` note or say "pick up my notes on page.html". It needs Python 3 for the note scripts. Pick **one** of the two ways:

**A. As a plugin**, in Claude Code:
```
/plugin marketplace add gustavberthelsen/sticky
/plugin install sticky@sticky
```

**B. As a personal skill**, if `/plugin marketplace add` says it is *blocked by enterprise policy* (your organisation only allows approved marketplaces). Same skill, no marketplace. In a terminal:
```
git clone https://github.com/gustavberthelsen/sticky
python3 sticky/scripts/install_personal.py
```
On Windows, use `py -3` instead of `python3`. Restart Claude Code afterwards. To update: `git pull` and run the script again. Remove it with `--uninstall`; `--dry-run` shows what it would do. Check your organisation's rules for personal skills first.

The skill and the VS Code extension are separate installs. If your organisation restricts VS Code extensions, ask your IT team to allow `gustavberthelsen.sticky`: without the extension you can't pin notes.

- Screenshot crops (optional): `npm install -g playwright-core && npx playwright install chromium-headless-shell`. Google Chrome or Edge also works as the browser.
- Annotated-PDF export (optional): `python3 -m pip install pypdf`.

## Use
1. Right-click a file → **Review with Claude** (or the 💬 button in the editor title bar).
2. In the tab, press **T** (text), **E** (element) or **B** (box), point at something, write a note, and save with ⌘↵ / Ctrl+Enter.
3. Click **→ Claude** on the note (⌘⇧↵ / Ctrl+Shift+Enter). It lands in Claude's chat input. Press Enter there.
   Or click the terminal icon in the toolbar to send `pick up my notes on "<file>"` for every open note.
4. Watch the page update. Green pin = resolved, orange = Claude replied with a question.

If a note doesn't appear in the chat input, press ⌘V / Ctrl+V: it's on the clipboard. Setting **Sticky: Auto Paste** turns automatic pasting off.

## How it works
- The extension starts a small HTTP server on `127.0.0.1` (random port) for the folder you're working in. It serves your files and injects the overlay script into HTML pages. **Files on disk are never modified.** PDFs open in a bundled [PDF.js](https://mozilla.github.io/pdf.js/) viewer.
- Notes are saved as JSON next to the file: `<dir>/.review/<stem>/feedback.json` (HTML) or `<dir>/.review/<name.pdf>/feedback.json` (PDF). Add `.review/` to your `.gitignore` if you don't want to commit them.
- **→ Claude** copies the note, focuses the Claude Code chat (`claude-vscode.focus`) and pastes. Nothing is sent until you press Enter.
- The tab polls for changes and reloads when the file or its notes change.
- Pages can save results of their own through the same server (`POST /__review/sidecar` → `.review/<stem>/<kind>.json`). [Hunch](https://github.com/gustavberthelsen/hunch) uses this for its compare pages and reference cards.
- Other tools can open a Review tab with `vscode://gustavberthelsen.sticky/open?b64=<base64url of the absolute path>` (e.g. `code --open-url …`). It only opens `.html`/`.htm`/`.pdf` files inside a folder open in that window.

## Privacy and security
- Everything stays on your machine: there are no network calls beyond `127.0.0.1` and no telemetry.
- The server only answers requests addressed to `127.0.0.1`/`localhost` (DNS-rebinding guard), and every write needs a random per-session token.
- The preview runs the page's own JavaScript, so the extension is disabled in VS Code's Restricted Mode (untrusted folders).

## Limits
- Local files only: not remote workspaces over SSH or in containers, and not live websites.
- Scanned PDFs (images with no text layer): box notes only.
- Pages that load files from outside the opened workspace folder (`../../`) may miss those assets.
- Automatic pasting into the Claude chat depends on the Claude Code extension's chat input accepting VS Code's paste command. If your version doesn't, notes stay on the clipboard.
- Windows and Linux are covered by automated tests; most hands-on testing has been on macOS. Issues are welcome.

## Development
```
extension/          VS Code extension: extension.js, server.js (review server), uri.js (open link), media/ (overlay, PDF viewer, PDF.js)
skills/sticky/ Claude Code skill: SKILL.md + scripts (notes.py, crop.mjs, annotate_pdf.py)
.claude-plugin/     plugin + marketplace manifests (the repo root is the plugin)
scripts/            build_vsix.js: packages dist/sticky-<version>.vsix, no dependencies
test/               node --test "test/*.test.js"
```
- `node --test "test/*.test.js"` runs the tests (Node 22+; the browser test skips itself unless Playwright is installed).
- `node scripts/build_vsix.js [--install]` builds the extension, and installs it with `--install`.
- To try the plugin from a local checkout: `/plugin marketplace add ./path/to/sticky`.
- Releases: bump the version in `extension/package.json` and `.claude-plugin/plugin.json`, update `CHANGELOG.md`, then push a `v<version>` tag. CI builds the `.vsix` and attaches it to a GitHub release.

## License
MIT. Bundles PDF.js (Apache-2.0); see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
