# Changelog

## 0.3.1

- **Install on machines that block plugin marketplaces:** `scripts/install_personal.py` installs the skill as a personal skill on macOS, Windows and Linux (`--dry-run`, `--uninstall`, never overwrites what it didn't create). The README and launch page now show both ways.
- Screenshot crops (`crop.mjs`) now also work from a personal-skill install: they find the review server in the installed VS Code extension (or `$STICKY_DIR`) instead of needing the repo. If it can't be found, the script exits with code 3 and a hint, like a missing Playwright.
- The VS Code extension itself is unchanged.

## 0.3.0

- Pages can save a result of their own: `POST /__review/sidecar` writes `.review/<stem>/<kind>.json` next to the page's notes (same token and host checks as notes). Used by [Hunch](https://github.com/gustavberthelsen/hunch) compare pages and reference cards.
- Open link for other tools: `vscode://gustavberthelsen.sticky/open?b64=<base64url of the absolute path>` opens a Review tab. Only for `.html`, `.htm` and `.pdf` files inside a folder that is open in the window, and only in trusted folders.

## 0.2.0

- Renamed from HTML Review to **Sticky**. The extension id is now `gustavberthelsen.sticky`, so uninstall the old `gustavberthelsen.html-review` first. The setting is now `sticky.autoPaste`, the plugin is `sticky@sticky` and the repository is `gustavberthelsen/sticky`.
- Notes saved in `.review/` folders carry over unchanged.

## 0.1.0

First public release.
- VS Code extension: **Review with Claude** opens an HTML page or PDF in a tab with a sticky-note toolbar (text, element and box notes). **→ Claude** puts a note into Claude Code's chat input. The tab reloads when the file changes and keeps its scroll position.
- Built-in review server (Node, no Python needed), bound to 127.0.0.1 with a per-session token.
- Claude Code plugin with the `html-review` skill: list notes, reply on pins, screenshot crops (optional), and export notes as PDF comments.
