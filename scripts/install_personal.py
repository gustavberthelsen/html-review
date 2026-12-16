#!/usr/bin/env python3
"""Install the Sticky skill as a personal Claude Code skill, for machines where plugin marketplaces are blocked.

  python3 scripts/install_personal.py              install (or update) into ~/.claude
  python3 scripts/install_personal.py --dry-run    show what would happen, change nothing
  python3 scripts/install_personal.py --uninstall  remove what this script installed
  python3 scripts/install_personal.py --force      overwrite a folder this script didn't create

It copies skills/sticky to <claude dir>/skills/sticky (macOS, Windows and Linux; Python 3.8+, standard library
only). <claude dir> is ~/.claude, or $CLAUDE_CONFIG_DIR, or --claude-dir. To update: git pull, run this again.
This installs the skill only. The VS Code extension is a separate step (the .vsix from the latest release).
"""
import argparse, json, os, shutil, sys
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
NAME = "sticky"
MARKER = ".installed-by-sticky"
IGNORE = shutil.ignore_patterns("__pycache__", "*.pyc", ".DS_Store")


def version():
    try:
        return json.loads((REPO / ".claude-plugin" / "plugin.json").read_text(encoding="utf-8"))["version"]
    except Exception:
        return "unknown"


def main(argv=None):
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    ap = argparse.ArgumentParser(description="Install the Sticky skill as a personal Claude Code skill.")
    ap.add_argument("--claude-dir", help="Claude Code config folder (default: $CLAUDE_CONFIG_DIR or ~/.claude)")
    ap.add_argument("--uninstall", action="store_true", help="remove what this script installed")
    ap.add_argument("--dry-run", action="store_true", help="show what would happen, change nothing")
    ap.add_argument("--force", action="store_true", help="overwrite a folder this script didn't create")
    a = ap.parse_args(argv)

    claude = Path(a.claude_dir or os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude")
    src, dst = REPO / "skills" / NAME, claude / "skills" / NAME
    say = (lambda m: print(("[dry run] " if a.dry_run else "") + m))
    if not (src / "SKILL.md").is_file():
        print(f"Can't find {src / 'SKILL.md'}: run this from a full copy of the Sticky repo.", file=sys.stderr)
        return 1
    mine = (dst / MARKER).is_file()

    if a.uninstall:
        if not dst.exists():
            say(f"skip   {dst} (not installed)")
        elif not mine and not a.force:
            print(f"keep   {dst}: not installed by this script (use --force to remove it)", file=sys.stderr)
            return 1
        else:
            say(f"remove {dst}")
            if not a.dry_run:
                shutil.rmtree(dst)
                print("\nSticky skill removed. The VS Code extension and your notes (.review folders) were not touched.")
        return 0

    if dst.exists() and not mine and not a.force:
        print(f"STOP   {dst} already exists and wasn't installed by this script.\n"
              f"       Move it away, or run again with --force to replace it.", file=sys.stderr)
        return 1
    say(f"{'update' if dst.exists() else 'install'} {dst}")
    if a.dry_run:
        return 0
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(src, dst, ignore=IGNORE)
    (dst / MARKER).write_text(json.dumps({"version": version(), "source": str(REPO)}) + "\n", encoding="utf-8")
    print(f"\nSticky skill {version()} installed. Restart Claude Code (or start a new chat), then say \"pick up my notes on page.html\".\n"
          "Still needed: the VS Code extension. Download sticky-<version>.vsix from\n"
          "https://github.com/gustavberthelsen/sticky/releases/latest and use Extensions: Install from VSIX...")
    return 0


if __name__ == "__main__":
    sys.exit(main())
