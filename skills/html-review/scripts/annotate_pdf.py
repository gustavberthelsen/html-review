#!/usr/bin/env python3
"""
annotate_pdf.py: write review notes into a copy of a PDF as standard PDF comments.

  python3 annotate_pdf.py --file doc.pdf [--all] [--replies] [--author NAME] [--out OUT.pdf]

Reads <dir>/.review/<name.pdf>/feedback.json (written by the HTML Review extension). Needs: pip install pypdf
- Text notes become Highlight annotations on the selected lines.
- Box notes become rectangle (Square) annotations.
Each one carries "#N: comment" as its comment, so it shows in Preview's and
Acrobat's comment lists, plus a small numbered sticky-note icon next to it.
Appearance streams are written explicitly, so viewers that don't generate
their own (Preview, browsers) draw them too.

Default output: "<dir>/<stem> (review notes).pdf". The original is never modified.
Only open notes unless --all. --replies appends Claude's reply to each comment.
"""
import argparse
import datetime
import json
import subprocess
import sys
from pathlib import Path

try:
    from pypdf import PdfReader, PdfWriter
    from pypdf.annotations import Highlight, Rectangle, Text
    from pypdf.generic import (ArrayObject, DecodedStreamObject, DictionaryObject, FloatObject,
                               NameObject, NumberObject, TextStringObject)
except ImportError:
    sys.exit("annotate_pdf.py needs pypdf 4+. Install it with:  python3 -m pip install pypdf")

HIGHLIGHT_RGB = (1.0, 0.85, 0.0)      # yellow
BOX_RGB = (1.0, 0.624, 0.039)         # #FF9F0A, accent orange


def fb_path(f: Path) -> Path:
    return f.parent / ".review" / f.name / "feedback.json"


def default_author():
    # macOS: the account's full name; elsewhere (or if that fails): the login name
    if sys.platform == "darwin":
        try:
            name = subprocess.run(["id", "-F"], capture_output=True, text=True, timeout=2).stdout.strip()
            if name:
                return name
        except Exception:
            pass
    try:
        import getpass
        return getpass.getuser() or "Reviewer"
    except Exception:
        return "Reviewer"


def pdf_date(dt):
    return dt.strftime("D:%Y%m%d%H%M%S") + "Z"


def to_pdf_point(u, v, page):
    """Fraction of the *displayed* page (origin top-left) -> PDF user space."""
    rot = (page.rotation or 0) % 360
    if rot == 90:
        s, t = v, 1 - u
    elif rot == 180:
        s, t = 1 - u, 1 - v
    elif rot == 270:
        s, t = 1 - v, u
    else:
        s, t = u, v
    box = page.cropbox
    x0, y1 = float(box.left), float(box.top)
    return x0 + s * float(box.width), y1 - t * float(box.height)


def to_pdf_rect(pr, page):
    pts = [to_pdf_point(pr["x"] + dx * pr["w"], pr["y"] + dy * pr["h"], page) for dx in (0, 1) for dy in (0, 1)]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def appearance(writer, bbox, content, ext_gstate=None):
    st = DecodedStreamObject()
    st.set_data(content.encode("latin-1"))
    st[NameObject("/Type")] = NameObject("/XObject")
    st[NameObject("/Subtype")] = NameObject("/Form")
    st[NameObject("/BBox")] = ArrayObject([FloatObject(round(v, 3)) for v in bbox])
    if ext_gstate:
        gs = DictionaryObject({NameObject("/Type"): NameObject("/ExtGState")})
        for k, val in ext_gstate.items():
            gs[NameObject(k)] = val
        st[NameObject("/Resources")] = DictionaryObject({
            NameObject("/ExtGState"): DictionaryObject({NameObject("/GS0"): gs})})
    return DictionaryObject({NameObject("/N"): writer._add_object(st)})


def f3(*vals):
    return " ".join("%.3f" % v for v in vals)


def note_icon_ap(writer, rect, n):
    """Small orange numbered circle drawn as the sticky-note icon's appearance."""
    x1, y1, x2, y2 = rect
    cx, cy, r = (x1 + x2) / 2, (y1 + y2) / 2, (x2 - x1) / 2
    k = 0.5523 * r  # bezier circle
    circle = ("%s m %s %s %s c %s %s %s c %s %s %s c %s %s %s c f" % (
        f3(cx + r, cy),
        f3(cx + r, cy + k), f3(cx + k, cy + r), f3(cx, cy + r),
        f3(cx - k, cy + r), f3(cx - r, cy + k), f3(cx - r, cy),
        f3(cx - r, cy - k), f3(cx - k, cy - r), f3(cx, cy - r),
        f3(cx + k, cy - r), f3(cx + r, cy - k), f3(cx + r, cy)))
    label = str(n)
    size = 8 if len(label) < 3 else 6.5
    tw = 0.556 * size * len(label)  # Helvetica-Bold digit width
    content = "q %s rg %s 1 g BT /F1 %s Tf %s Td (%s) Tj ET Q" % (
        f3(*BOX_RGB), circle, f3(size), f3(cx - tw / 2, cy - size * 0.35), label)
    st = DecodedStreamObject()
    st.set_data(content.encode("latin-1"))
    st[NameObject("/Type")] = NameObject("/XObject")
    st[NameObject("/Subtype")] = NameObject("/Form")
    st[NameObject("/BBox")] = ArrayObject([FloatObject(round(v, 3)) for v in rect])
    font = DictionaryObject({NameObject("/Type"): NameObject("/Font"), NameObject("/Subtype"): NameObject("/Type1"),
                             NameObject("/BaseFont"): NameObject("/Helvetica-Bold")})
    st[NameObject("/Resources")] = DictionaryObject({NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})})
    return DictionaryObject({NameObject("/N"): writer._add_object(st)})


def stamp(annot, author, subject, contents, now):
    annot[NameObject("/T")] = TextStringObject(author)
    annot[NameObject("/Subj")] = TextStringObject(subject)
    annot[NameObject("/Contents")] = TextStringObject(contents)
    annot[NameObject("/M")] = TextStringObject(pdf_date(now))
    annot[NameObject("/CreationDate")] = TextStringObject(pdf_date(now))
    annot[NameObject("/F")] = NumberObject(4)  # print


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--file", required=True)
    ap.add_argument("--out")
    ap.add_argument("--author")
    ap.add_argument("--all", action="store_true", help="include resolved notes")
    ap.add_argument("--replies", action="store_true", help="append Claude's reply to each comment")
    args = ap.parse_args()

    pdf = Path(args.file).expanduser().resolve()
    fb = fb_path(pdf)
    if not fb.exists():
        sys.exit("No notes for this PDF: %s" % fb)
    notes = json.loads(fb.read_text(encoding="utf-8")).get("notes", [])
    notes = sorted((n for n in notes if args.all or n.get("status") == "open"), key=lambda n: n.get("n", 0))
    out = Path(args.out).expanduser().resolve() if args.out else pdf.with_name(pdf.stem + " (review notes).pdf")
    if out == pdf:
        sys.exit("Refusing to overwrite the original PDF")
    author = args.author or default_author()
    now = datetime.datetime.now(datetime.timezone.utc)

    writer = PdfWriter(clone_from=PdfReader(str(pdf)))
    added, skipped = 0, []
    for n in notes:
        a = n.get("anchor") or {}
        pno, pr = a.get("page"), a.get("pageRect")
        if not pno or not pr or pno > len(writer.pages):
            skipped.append(n.get("n"))
            continue
        page = writer.pages[pno - 1]
        text = "#%s: %s" % (n.get("n"), (n.get("comment") or "").strip())
        if args.replies and n.get("reply"):
            text += "\n\nReply: " + n["reply"]
        subject = "Review note #%s" % n.get("n")

        if n.get("type") == "text":
            rects = [to_pdf_rect(r, page) for r in (a.get("pageRects") or [pr])]
            quads, fills = [], []
            for (x1, y1, x2, y2) in rects:
                quads += [x1, y2, x2, y2, x1, y1, x2, y1]
                fills.append("%s re f" % f3(x1, y1, x2 - x1, y2 - y1))
            bbox = (min(r[0] for r in rects), min(r[1] for r in rects), max(r[2] for r in rects), max(r[3] for r in rects))
            annot = Highlight(rect=bbox, quad_points=ArrayObject([FloatObject(round(q, 3)) for q in quads]),
                              highlight_color="ffd900", printing=True)
            annot[NameObject("/AP")] = appearance(
                writer, bbox, "q /GS0 gs %s rg %s Q" % (f3(*HIGHLIGHT_RGB), " ".join(fills)),
                {"/BM": NameObject("/Multiply"), "/ca": FloatObject(0.9)})
        else:
            x1, y1, x2, y2 = bbox = to_pdf_rect(pr, page)
            annot = Rectangle(rect=bbox)
            annot[NameObject("/C")] = ArrayObject([FloatObject(c) for c in BOX_RGB])
            annot[NameObject("/BS")] = DictionaryObject({NameObject("/W"): NumberObject(2)})
            annot[NameObject("/AP")] = appearance(
                writer, bbox,
                "q /GS0 gs %s rg %s re f Q q %s RG 2 w %s re S Q" % (
                    f3(*BOX_RGB), f3(x1, y1, x2 - x1, y2 - y1), f3(*BOX_RGB), f3(x1 + 1, y1 + 1, x2 - x1 - 2, y2 - y1 - 2)),
                {"/ca": FloatObject(0.10)})
        stamp(annot, author, subject, text, now)
        writer.add_annotation(page_number=pno - 1, annotation=annot)

        # numbered sticky-note icon on the anchor's top-right corner *as displayed* (clamped to the page)
        box = page.cropbox
        ax, ay = to_pdf_point(min(pr["x"] + pr["w"], 1.0), pr["y"], page)
        ix = min(max(ax - 8, float(box.left)), float(box.right) - 16)
        iy = min(max(ay - 8, float(box.bottom)), float(box.top) - 16)
        irect = (ix, iy, ix + 16, iy + 16)
        icon = Text(rect=irect, text=text, open=False)
        icon[NameObject("/Name")] = NameObject("/Comment")
        icon[NameObject("/C")] = ArrayObject([FloatObject(c) for c in BOX_RGB])
        icon[NameObject("/AP")] = note_icon_ap(writer, irect, n.get("n"))
        stamp(icon, author, subject, text, now)
        icon[NameObject("/F")] = NumberObject(4 | 8 | 16)  # print, no zoom, no rotate
        writer.add_annotation(page_number=pno - 1, annotation=icon)
        added += 1

    with open(out, "wb") as f:
        writer.write(f)
    print(json.dumps({"out": str(out), "annotated": added, "skipped_without_page": skipped, "author": author}, ensure_ascii=False))


if __name__ == "__main__":
    main()
