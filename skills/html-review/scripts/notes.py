#!/usr/bin/env python3
"""
notes.py — read and answer html-review notes without hand-editing JSON.

  python3 notes.py list   --file page.html|doc.pdf [--all]
  python3 notes.py reply  --file page.html --n 3 --reply "Tightened the intro." [--status resolved|open]
  python3 notes.py latest [--root DIR]          # newest file with open notes (default: current folder)

Notes live in <dir>/.review/<stem>/feedback.json for HTML and <dir>/.review/<name.pdf>/feedback.json
for PDF (written by the HTML Review extension). Stdlib only, Python 3.8+.
`reply` stamps claudeAt, so the overlay's autosave won't overwrite it. Writes are atomic.
"""
import argparse
import datetime
import json
import os
import sys
import tempfile
from pathlib import Path

def fb_path(f: Path) -> Path:
    # HTML: .review/<stem>/   PDF and others: .review/<name.ext>/  (same rule as the extension's server.js)
    name = f.stem if f.suffix.lower() in (".html", ".htm") else f.name
    return f.parent / ".review" / name / "feedback.json"


def load(html: Path):
    p = fb_path(html)
    if not p.exists():
        sys.exit("No notes yet: %s" % p)
    return p, json.loads(p.read_text(encoding="utf-8"))


def save(p: Path, data):
    fd, tmp = tempfile.mkstemp(dir=str(p.parent), prefix=".tmp-", suffix=".json")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, p)


def describe(n):
    a = n.get("anchor") or {}
    t = n.get("type")
    if a.get("page") and t == "text":
        q = a.get("textQuote") or {}
        return 'page %s, text "%s"  (prefix: "%s")' % (a["page"], q.get("exact", ""), (q.get("prefix") or "")[-25:])
    if a.get("page") and t == "region":
        r = a.get("pageRect") or {}
        return 'page %s, box at %d%%/%d%% of the page (%d%% x %d%%)  covering: "%s"' % (
            a["page"], r.get("x", 0) * 100, r.get("y", 0) * 100, r.get("w", 0) * 100, r.get("h", 0) * 100,
            (a.get("textInside") or "")[:160])
    if t == "text":
        q = a.get("textQuote") or {}
        return 'text "%s"  (prefix: "%s", in `%s`)' % (q.get("exact", ""), (q.get("prefix") or "")[-25:], a.get("selector", ""))
    if t == "element":
        return 'element `%s`  text: "%s"' % (a.get("selector", ""), (a.get("elementText") or "")[:120])
    r = a.get("rect") or {}
    return 'box %sx%s at page (%s,%s) inside `%s`  covering: "%s"' % (
        r.get("w"), r.get("h"), r.get("x"), r.get("y"), a.get("selector", ""), (a.get("textInside") or "")[:160])


def cmd_list(args):
    p, d = load(Path(args.file).resolve())
    notes = sorted(d.get("notes", []), key=lambda n: n.get("n", 0))
    if not args.all:
        notes = [n for n in notes if n.get("status") == "open"]
    print("# %s  (%d %s notes)  viewport %s" % (d.get("file"), len(notes), "total" if args.all else "open",
          ((notes[0].get("anchor") or {}).get("viewport") if notes else "-")))
    for n in notes:
        print("\n#%s [%s] %s" % (n.get("n"), n.get("status"), (n.get("comment") or "").strip()))
        print("   anchor: " + describe(n))
        if n.get("reply"):
            print("   earlier reply: " + n["reply"])


def cmd_reply(args):
    p, d = load(Path(args.file).resolve())
    hit = [n for n in d.get("notes", []) if n.get("n") == args.n]
    if not hit:
        sys.exit("No note #%s" % args.n)
    n = hit[0]
    n["reply"] = args.reply
    n["status"] = args.status
    n["claudeAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    save(p, d)
    print("#%s -> %s" % (args.n, args.status))


def cmd_latest(args):
    root = Path(args.root).expanduser() if args.root else Path.cwd()
    best = None
    for fb in root.rglob(".review/*/feedback.json"):
        if any(part in ("node_modules", ".venv", ".git") for part in fb.parts):
            continue
        try:
            d = json.loads(fb.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if any(n.get("status") == "open" for n in d.get("notes", [])):
            m = fb.stat().st_mtime
            if not best or m > best[0]:
                best = (m, d.get("file") or str(fb))
    print(best[1] if best else "No open review notes found under %s" % root)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("list"); s.add_argument("--file", required=True); s.add_argument("--all", action="store_true")
    s.set_defaults(fn=cmd_list)
    s = sub.add_parser("reply"); s.add_argument("--file", required=True); s.add_argument("--n", type=int, required=True)
    s.add_argument("--reply", required=True); s.add_argument("--status", default="resolved", choices=["resolved", "open"])
    s.set_defaults(fn=cmd_reply)
    s = sub.add_parser("latest"); s.add_argument("--root"); s.set_defaults(fn=cmd_latest)
    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
