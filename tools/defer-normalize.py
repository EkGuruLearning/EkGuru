#!/usr/bin/env python3
"""EkGuru — Defer normaliser.

WHY THIS EXISTS
---------------
`tools/build-all.py` leaves ~960 `<script src>` tags without `defer`.
Each one blocks the parser until the file is fetched and executed, which
is what pushes First Contentful Paint out on a cold connection.

Most of those tags are written by generators that run one after another
(build-materials, build-say-pages, inject-modern, inject-recovery …), so
patching every generator means eleven edits that can drift apart. Instead
this runs ONCE after the whole chain and normalises the tree — the same
"one owner" idea the site already uses for the stylesheet layer.

WHAT IT IS CAREFUL ABOUT
------------------------
1. Order is preserved. `defer` keeps document order and runs before
   DOMContentLoaded, so a deferred `<script src>` behaves exactly like the
   blocking one for every listener that does not use `document.write`.

2. `document.write` is checked per FILE, not per page. A script that
   calls document.write after parsing has begun would corrupt the
   document if it stopped running immediately, so any page referencing
   such a file is left exactly as it is and reported.

3. Scripts already carrying `async` keep `async` — adding defer to an
   async script would change its semantics.

4. `type="module"`, `nomodule` and inline scripts are untouched. Inline
   scripts are where the JSON-LD, the theme bootstrap and the i18n
   defaults live; none of them fetch anything.

5. `scroll-restore.js` is included on purpose. It sets
   history.scrollRestoration="manual" at the top of its IIFE, and on
   every page it is loaded from the end of <body>, long after that first
   paint has already happened — so deferring it loses nothing. It used to
   be left blocking "so the browser does not restore first", but a script
   at the bottom of the body never ran before the restore anyway.

Usage:
    python3 tools/defer-normalize.py            # apply
    python3 tools/defer-normalize.py --check    # report, exit 1 if any
    python3 tools/defer-normalize.py --dry      # list what would change
"""
from __future__ import annotations

import argparse
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
os.chdir(ROOT)

# Directories that are not the deployed site.
SKIP_PARTS = {
    ".git", "node_modules", "reports", "docs", "templates", "research",
    "tools", "csv", "A-Manually", "src", "vendor", ".github",
}

SCRIPT_TAG = re.compile(r"<script\b([^>]*?)\bsrc\s*=\s*\"([^\"]+)\"([^>]*)>", re.I)
EXTERNAL_BLOCKING_OK = re.compile(
    r"^(?:https?:)?//(?:pagead2\.googlesyndication|www\.googletagmanager|"
    r"connect\.facebook|www\.google-analytics|googleads\.g\.doubleclick)", re.I)


def is_skipped(rel: Path) -> bool:
    return any(part in SKIP_PARTS or part.startswith(".") for part in rel.parts)


def scan_document_write() -> set[str]:
    """Return the set of js files that call document.write anywhere."""
    bad: set[str] = set()
    for js in (ROOT / "js").rglob("*.js"):
        try:
            text = js.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        if re.search(r"\bdocument\s*\.\s*write\s*\(", text):
            bad.add(js.name)
    return bad


def fix_tag(tag: str) -> str | None:
    """Return the tag with defer added, or None when it must stay as is."""
    head = tag
    if re.search(r"\b(?:defer|async)\b", head, re.I):
        return None
    if re.search(r"\btype\s*=\s*\"module\"", head, re.I):
        return None
    if re.search(r"\bnomodule\b", head, re.I):
        return None
    m = re.search(r'\bsrc\s*=\s*"([^"]+)"', head, re.I)
    if not m:
        return None
    src = m.group(1)
    if src.startswith(("data:", "javascript:")):
        return None
    # Third-party tags are owned by their vendor snippet; leave them.
    if EXTERNAL_BLOCKING_OK.search(src):
        return None
    # Inserting before the closing '>' keeps every other attribute intact.
    return head[: head.rfind(">")].rstrip() + " defer>"


def process(path: Path, protect: set[str], dry: bool) -> tuple[int, str]:
    try:
        text = path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        return 0, "unreadable"
    if "<script" not in text:
        return 0, ""

    # A page that loads a document.write script cannot be normalised.
    for name in protect:
        if name in text:
            return 0, f"protected (loads {name}, which calls document.write)"

    changed = 0
    out = []
    last = 0
    for m in SCRIPT_TAG.finditer(text):
        new = fix_tag(m.group(0))
        if new is None or new == m.group(0):
            continue
        out.append(text[last:m.start()])
        out.append(new)
        last = m.end()
        changed += 1
    if not changed:
        return 0, ""
    out.append(text[last:])
    if not dry:
        path.write_text("".join(out), encoding="utf-8")
    return changed, ""


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--dry", action="store_true")
    args = ap.parse_args()

    protect = scan_document_write()
    if protect:
        print(f"document.write files (their pages stay untouched): {sorted(protect)}")

    total = 0
    touched = 0
    notes: list[tuple[str, str]] = []
    for path in sorted(ROOT.rglob("*.html")):
        rel = path.relative_to(ROOT)
        if is_skipped(rel):
            continue
        n, note = process(path, protect, args.dry or args.check)
        if n:
            total += n
            touched += 1
        if note:
            notes.append((str(rel), note))

    verb = "would defer" if (args.dry or args.check) else "deferred"
    print(f"{verb}: {total} script tag(s) on {touched} page(s)")
    for rel, note in notes[:10]:
        print(f"  skipped {rel}: {note}")
    if len(notes) > 10:
        print(f"  … {len(notes) - 10} more protected pages")

    if args.check:
        return 1 if total else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
