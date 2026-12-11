---
name: html-review
description: Visual review loop for HTML and PDF files. The user pins sticky notes on a page in VS Code's HTML Review tab (on selected text, an element, or a dragged box), and Claude picks the notes up, optionally sees screenshot crops of each spot, edits the source and replies on each note. For other people's PDFs, Claude exports the notes as standard PDF comments or writes a feedback summary. Use when the user says "/html-review", "review this html/pdf", "start a review", "I left notes", "pick up my notes", "apply my feedback", "check my comments on the page", "annotate this pdf", mentions sticky notes or review notes on an HTML or PDF file, or when a prompt starts with "[review:" (a note sent from the review tab).
allowed-tools: Read, Edit, Write, Bash, Glob, Grep
---

# HTML/PDF Review: sticky notes on a page, picked up by Claude

The user reviews pages with the **HTML Review** VS Code extension: right-click an `.html`/`.htm`/`.pdf` → **Review with Claude**. The page opens in a tab with a sticky-note toolbar; PDFs open in a bundled PDF.js viewer (Text and Box notes, no Element mode). **Files on disk are never changed by the tab.**
- Notes autosave next to the file:
  - HTML: `<dir>/.review/<stem>/feedback.json`
  - PDF: `<dir>/.review/<name.pdf>/feedback.json`
- The tab **reloads when the file changes**. Pins show Claude's replies: green = resolved, orange = Claude replied but the note is still open.

Scripts (each takes `--file X`, where X is the absolute path of the .html or .pdf):
- `python3 "${CLAUDE_SKILL_DIR}/scripts/notes.py" list --file X [--all]`: compact list of open notes with their anchors (page numbers for PDFs). Use this; **never read feedback.json whole**.
- `python3 "${CLAUDE_SKILL_DIR}/scripts/notes.py" reply --file X --n N --reply "..." [--status resolved|open]`: answer a note (atomic, safe while the tab is open).
- `python3 "${CLAUDE_SKILL_DIR}/scripts/notes.py" latest [--root DIR]`: the newest file with open notes under the current folder.
- `node "${CLAUDE_SKILL_DIR}/scripts/crop.mjs" --file X`: one screenshot per open note, saved as `.review/<…>/shots/nN.png`, with the anchor outlined in orange. **Optional:** it needs Playwright. Exit code 3 means Playwright or a browser is missing: continue without crops, and mention the install line it printed once.
- `python3 "${CLAUDE_SKILL_DIR}/scripts/annotate_pdf.py" --file X.pdf [--replies] [--all] [--author NAME] [--out P]`: writes `<stem> (review notes).pdf`, with text notes as highlights and box notes as rectangles, each with a numbered comment icon. Needs `pypdf`.

If `python3` isn't found (common on Windows), try `python` or `py -3`.

## A. Start a review ("review this page/PDF", "let me leave notes")
Tell the user to right-click the file in VS Code's Explorer → **Review with Claude** (or use the 💬 button in the editor title bar). Then:
- **T** (text) or **B** (box). HTML also has **E** (element; ↑/↓ for parent/child).
- Write the note, then press ⌘↵ / Ctrl+Enter to save.
- **→ Claude** on a note puts it in Claude's chat input; the toolbar's terminal icon sends "pick up my notes" for all open notes.

If the extension isn't installed, point to the project's README (install the `.vsix` from GitHub Releases).

## A2. A single note from the review tab ("[review: …] <instruction>")
**→ Claude** pastes a prompt into the chat input, and the user presses Enter:
`[review: "<abs file>" · note #N · p. P · text "<quote>" | element <selector> "<text>" | box … covering "<text>"] <instruction>`
1. Treat it as one anchored note. Locate the anchor in the source as in B1 (Grep the quote, use the selector/text, or the page number for PDFs). Only crop if the anchor is ambiguous.
2. Make the edit. For a PDF, re-export to the same path as in B1. The tab reloads by itself, so don't tell the user to reload.
3. Reply on the note: `notes.py reply --file "<abs file>" --n N --reply "<what changed>"`, so the pin turns green.
4. Answer in one or two lines. The user is watching the page change, not reading a report.

## B. Pick up notes ("/html-review", "pick up my notes")
1. **Find the file.** Use the path the user gave (the toolbar sends `pick up my notes on "<abs path>"`). Otherwise run `notes.py latest`, and ask if nothing is found.
2. **List** with `notes.py list --file X`. Only open notes count.
3. **Look** with `crop.mjs --file X`, then `Read` every `shots/nN.png`. Look before you act. If cropping isn't available, rely on the anchors from `list`.
4. **Choose the path:**

### B1. HTML, or a PDF the user or Claude generated: edit the source
- **HTML:** locate each anchor in the source:
  - text: `Grep` for the quoted text; use the prefix to tell repeats apart.
  - element: use the element text, then the selector's classes.
  - box: use `textInside` plus the crop.
  - The selectors describe the *rendered* DOM. For JS-generated content, find the code or data that produces it.
- **Own PDF:** find the source first:
  - a file with the same stem nearby (`.html`, `.md`, `.docx`, `.pptx`), or
  - the PDF's metadata: `python3 -c "from pypdf import PdfReader; print(PdfReader('X.pdf').metadata)"`. Creator "HeadlessChrome" means an HTML export; "Microsoft Word" or "PowerPoint" means Office.
  - If the source is unclear, ask. Never guess.

  Then edit the source and export the PDF again **to the same path**, so the open tab reloads:
  - HTML source: headless Chromium `page.pdf()` (Playwright), same paper size as the old PDF (check its mediabox), `printBackground: true`.
  - docx/pptx source: edit it, then ask the user to export from Word/PowerPoint if you can't.
- Notes phrased as questions get an answer with `--status open`; ambiguous notes get a question back.
- **Reply on every note** after editing: `notes.py reply --file X --n N --reply "<what changed>"`. For PDFs, X is the PDF, not the source. Write replies in the note's language.

### B2. Someone else's PDF (a client deck, a colleague's draft): don't edit, hand back feedback
Ask which output the user wants, unless they already said:
- **Annotated copy:** `annotate_pdf.py --file X.pdf`. Give the output path. Comments are in the notes' language, so offer to polish terse wording first.
- **Feedback summary:** a short written review for the author, grouped by page, in the recipient's language. Tighten the user's notes into clear, polite, actionable points, and **don't add claims or facts that aren't in the notes**.
- Leave the notes open unless the user says the feedback has been sent. Then reply with `--reply "Sent to <who>"`.

5. **Report in chat** as a table: `# | Page | Note | What I did | Open question` (leave out Page for HTML).

## Notes
- Text notes on text you rewrote show as "not found on page" after the reload. That's expected once resolved. PDF text notes fall back to their page position.
- crop.mjs renders at the viewport the note was made in.
