# Changelog

## 0.2.0

- Renamed from HTML Review to **Sticky**. The extension id is now `gustavberthelsen.sticky`, so uninstall the old `gustavberthelsen.html-review` first. The setting is now `sticky.autoPaste`, the plugin is `sticky@sticky` and the repository is `gustavberthelsen/sticky`.
- Notes saved in `.review/` folders carry over unchanged.

## 0.1.0

First public release.
- VS Code extension: **Review with Claude** opens an HTML page or PDF in a tab with a sticky-note toolbar (text, element and box notes). **→ Claude** puts a note into Claude Code's chat input. The tab reloads when the file changes and keeps its scroll position.
- Built-in review server (Node, no Python needed), bound to 127.0.0.1 with a per-session token.
- Claude Code plugin with the `html-review` skill: list notes, reply on pins, screenshot crops (optional), and export notes as PDF comments.
