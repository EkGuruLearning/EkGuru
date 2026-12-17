#!/usr/bin/env python3
"""Create a noindex /join/ alias from the established tutor application page.

The existing join.html remains the owner-approved canonical. This builder
keeps the full form as the source of truth while making resource and site links
root-relative in the nested index.html copy.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "join.html"
DEST_DIR = ROOT / "join"
DEST = DEST_DIR / "index.html"
ORIGIN = "https://ekguru.shop"

ATTR = re.compile(r"(?P<head>\b(?:href|src|action|poster|data-src|formaction)\s*=\s*)(?P<quote>[\"'])(?P<url>[^\"']*)(?P=quote)", re.I)
SHELL_HEADER = re.compile(r"<!-- ekguru:shell-header:start -->[\s\S]*?<!-- ekguru:shell-header:end -->", re.I)
SHELL_FOOTER = re.compile(r"<!-- ekguru:shell-footer:start -->[\s\S]*?<!-- ekguru:shell-footer:end -->", re.I)
ALT_LINK = re.compile(r"<link\b[^>]*>", re.I)
ALT_HREF = re.compile(r"(\bhref=[\"'])https://ekguru\.shop/join/(?:index\.html)?([\"'])", re.I)
ROBOTS_TAG = re.compile(r"<meta\b(?=[^>]*\bname=[\"']robots[\"'])[^>]*>", re.I)
ALT_LANG = re.compile(r"\bhreflang=[\"'](?:en|x-default)[\"']", re.I)
LOCALE_JOIN_PAGES = tuple(ROOT / code / "join.html" for code in ("es", "fr", "de", "pt", "ja", "ar"))


def without_shell(html: str) -> str:
    html = SHELL_HEADER.sub("<!-- HEADER SHELL -->", html)
    return SHELL_FOOTER.sub("<!-- FOOTER SHELL -->", html)


def root_link(match: re.Match[str]) -> str:
    url = match.group("url")
    if not url or url.startswith(("/", "#", "//")):
        return match.group(0)
    low = url.lower()
    if low.startswith(("http:", "https:", "mailto:", "tel:", "javascript:", "data:", "blob:")):
        return match.group(0)
    if url == "join.html" or url.startswith("join.html?") or url.startswith("join.html#"):
        url = "/join/" + url[len("join.html"):]
    else:
        url = "/" + url
    return f"{match.group('head')}{match.group('quote')}{url}{match.group('quote')}"


def preserve_route_shell(html: str) -> str:
    """Keep the shared shell already generated for the nested route.

    build-shell emits path-aware links for /join/. Rebuilding the route from
    join.html must not replace that nested shell with the source page's shell.
    """
    if not DEST.exists():
        return html
    existing = DEST.read_text(encoding="utf-8")
    for pattern in (SHELL_HEADER, SHELL_FOOTER):
        match = pattern.search(existing)
        if match:
            html = pattern.sub(lambda _match, block=match.group(0): block, html, count=1)
    return html


def render() -> str:
    html = SOURCE.read_text(encoding="utf-8")

    # /join/ is a convenience alias, not a new indexed landing page. Preserve
    # join.html as the original canonical and keep the alias noindex.
    def noindex_robots(match: re.Match[str]) -> str:
        tag = match.group(0)
        return re.sub(r"\bcontent=[\"'][^\"']*[\"']", 'content="noindex, follow"', tag, count=1, flags=re.I)

    html = ROBOTS_TAG.sub(noindex_robots, html, count=1)
    html = ATTR.sub(root_link, html)
    return preserve_route_shell(html)


def render_locale(path: Path) -> str:
    html = path.read_text(encoding="utf-8")

    def update_link(match: re.Match[str]) -> str:
        tag = match.group(0)
        if not ALT_LANG.search(tag):
            return tag
        return ALT_HREF.sub(lambda href: href.group(1) + ORIGIN + "/join.html" + href.group(2), tag)

    return ALT_LINK.sub(update_link, html)


def main() -> int:
    html = render()
    if "--check" in sys.argv:
        stale = not DEST.exists() or without_shell(DEST.read_text(encoding="utf-8")) != without_shell(html)
        stale = stale or any(not page.exists() or page.read_text(encoding="utf-8") != render_locale(page) for page in LOCALE_JOIN_PAGES)
        if stale:
            print("stale: clean tutor application URLs should be rebuilt from join.html")
            return 1
        print("ok    clean tutor application routes and reciprocal English hreflang")
        return 0
    DEST_DIR.mkdir(parents=True, exist_ok=True)
    DEST.write_text(html, encoding="utf-8")
    for page in LOCALE_JOIN_PAGES:
        page.write_text(render_locale(page), encoding="utf-8")
    print("wrote /join/ and aligned translated application hreflang")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
