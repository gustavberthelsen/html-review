# Sticky

Pin sticky notes on an HTML page or PDF inside VS Code, and send them to Claude Code's chat.

1. Right-click an `.html`, `.htm` or `.pdf` file → **Review with Claude**. The page opens in a tab beside your editor.
2. Press **T** (text), **E** (element) or **B** (box), point at something, and write a note.
3. Click **→ Claude**. The note lands in Claude Code's chat input, anchored to the spot: `[review: "/path/page.html" · note #3 · text "…"] your note`. Press Enter.
4. Claude edits the file and the tab reloads by itself.

The review server is built in, so there's nothing else to install. For automatic pasting, install the Claude Code extension; otherwise notes are copied to the clipboard.

**Optional:** the Claude Code plugin lets Claude reply on every pin, see screenshots of each note and export notes as PDF comments:
```
/plugin marketplace add gustavberthelsen/sticky
/plugin install sticky@sticky
```
If your organisation blocks plugin marketplaces, install the skill as a personal skill instead: `git clone https://github.com/gustavberthelsen/sticky`, then `python3 sticky/scripts/install_personal.py` (on Windows `py -3`).

Notes are saved next to the file in `.review/`. Files are never modified by the preview. Everything runs on `127.0.0.1`, with no telemetry.

**Setting:** `sticky.autoPaste` (default on). Turn it off to only copy notes.

More: [github.com/gustavberthelsen/sticky](https://github.com/gustavberthelsen/sticky). Not affiliated with Anthropic.
