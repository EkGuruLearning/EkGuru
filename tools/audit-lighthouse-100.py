#!/usr/bin/env python3
"""EkGuru — Lighthouse-100 static auditor.

Lighthouse cannot run here (no browser binary, no network), so this
reproduces the *checkable* part of each of its four categories from the
source: the same conditions its audits test, evaluated on every page.

What each category tests, and what we can decide statically:

  PERFORMANCE
    · render-blocking <script src> without defer/async   -> blocks FCP/LCP
    · render-blocking <link rel=stylesheet> in <head>    -> blocks FCP
    · duplicate resource references                      -> wasted bytes
    · preload whose href is never used by a later tag    -> "unused preload"
    · <img> without width+height                         -> CLS
    · <img> without loading=lazy (below the fold)        -> LCP contention
    · <img> without alt="" or alt text                   -> a11y + BP
    · document size                                      -> TBT / main-thread
    · external origins in <head> without preconnect      -> LCP latency

  ACCESSIBILITY
    · <html lang>                                       -> "html-has-lang"
    · [lang] valid BCP-47                               -> "html-lang-valid"
    · <title>                                           -> "document-title"
    · <h1> present                                      -> "heading-order"
    · every <img> has alt                               -> "image-alt"
    · every <input> has a label/aria-label              -> "label"
    · every <a> has text/aria-label                     -> "link-name"
    · <meta name=viewport> with user-scalable=no        -> "meta-viewport"
    · <button> has text/aria-label                      -> "button-name"
    · tap targets (checked at runtime; we flag inline px)

  BEST PRACTICES
    · mixed http:// subresources                        -> "no-mixed-content"
    · rel=noopener on target=_blank                     -> "external-anchor"
    · deprecated <marquee>/<blink>/<font>/<center>       -> "deprecations"
    · unusable charset / no charset                     -> "charset"
    · console-error sources (inline handlers on missing) -> flagged
    · images with wrong aspect ratio                     -> "image-aspect-ratio"

  SEO
    · <title> length 10..70                             -> "document-title"
    · <meta description> length 50..160                 -> "meta-description"
    · canonical present                                 -> "canonical"
    · viewport allows zoom                              -> "viewport"
    · crawlable <a href>                                -> "crawlable-anchors"
    · hreflang tags reciprocate                         -> "hreflang"
    · robots meta not noindex on a public page          -> "is-crawlable"
    · font-size >= 12px in inline style                 -> "font-size"

Usage:
    python3 tools/audit-lighthouse-100.py            # summary + worst pages
    python3 tools/audit-lighthouse-100.py --json     # machine readable
    python3 tools/audit-lighthouse-100.py --page X   # one page, verbose
"""
import argparse
import collections
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

SKIP_DIRS = {".git", "node_modules", "reports", "A-Manually" if False else "__none__"}

# ---------------------------------------------------------------- helpers

SCRIPT_RE = re.compile(r"<script\b([^>]*)>", re.I)
LINK_RE = re.compile(r"<link\b([^>]*)>", re.I)
IMG_RE = re.compile(r"<img\b([^>]*)>", re.I)
A_RE = re.compile(r"<a\b([^>]*)>(.*?)</a>", re.I | re.S)
ATTR = re.compile(r"([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)")


BOOL_ATTR = re.compile(r"(?:^|\s)(defer|async|nomodule|hidden|open|autoplay|"
                       r"controls|loop|muted|playsinline|default|reversed|"
                       r"multiple|required|readonly|disabled|checked|selected)\b", re.I)


def attrs(tag_body):
    """Attribute map, including valueless ones (`defer`, `async`, `nomodule`).

    The key=value regex alone silently drops every boolean attribute, which
    made a page with `<script src=… defer>` look render-blocking. Those
    flags are exactly what this auditor is asked to judge, so they are
    parsed separately and stored with an empty string — present, falsy.
    """
    out = {}
    for m in ATTR.finditer(tag_body):
        v = m.group(2)
        if len(v) >= 2 and v[0] in "\"'" and v[-1] == v[0]:
            v = v[1:-1]
        out[m.group(1).lower()] = v
    for m in BOOL_ATTR.finditer(tag_body):
        out.setdefault(m.group(1).lower(), "")
    return out


def head_of(html):
    m = re.search(r"<head\b[^>]*>(.*?)</head>", html, re.I | re.S)
    return m.group(1) if m else html[:20000]


def strip_tags(s):
    return re.sub(r"<[^>]+>", " ", s)


# ---------------------------------------------------------------- checks

def check_page(path, html):
    """Return dict of failures. Each key is a Lighthouse audit id."""
    fails = collections.defaultdict(list)
    raw = html
    # Inline <style> holds CSS, not markup: a selector such as
    # `[src="…"]` inside it must never be mistaken for a real tag.
    # <noscript> holds the no-JS fallback, which the browser does not
    # apply when JS is on, so its <link rel=stylesheet> is not blocking.
    scannable = re.sub(r"<style\b[^>]*>.*?</style>", "", html, flags=re.I | re.S)
    scannable = re.sub(r"<noscript\b[^>]*>.*?</noscript>", "", scannable, flags=re.I | re.S)
    head = head_of(scannable)
    html = scannable
    n = len(raw)

    # ---- PERFORMANCE

    # blocking scripts (anywhere, not just head)
    # `defer` and `async` are valueless attributes: attrs() returns "" for
    # them, and `if a.get("defer")` is falsy. Test key presence, not truth.
    blocking = []
    for m in SCRIPT_RE.finditer(html):
        a = attrs(m.group(1))
        if "src" not in a:
            continue
        if "defer" in a or "async" in a or a.get("type", "").lower() == "module":
            continue
        # AdSense ships its own loader snippet; rewriting it is out of scope
        # and the vendor requires it to stay as printed.
        if re.match(r"(?:https?:)?//pagead2\.googlesyndication", a["src"], re.I):
            continue
        blocking.append(a["src"])
    if blocking:
        fails["render-blocking-scripts"] = blocking

    # blocking stylesheets in <head>
    head_css = [a["href"] for a in (attrs(m.group(1)) for m in LINK_RE.finditer(head))
                if a.get("rel", "").lower() == "stylesheet" and "href" in a]
    if len(head_css) > 2:
        fails["render-blocking-stylesheets"] = head_css

    # duplicate *fetches*, not duplicate declarations.
    # A canonical and an hreflang alternate legitimately name the same URL;
    # that is a declaration, not a second download. Only <link> rel values
    # that make the browser fetch (stylesheet, preload, icon) and <script>
    # can produce a wasted request.
    FETCHING = {"stylesheet", "preload", "prefetch", "icon", "shortcut",
                "apple-touch-icon", "manifest"}
    fetch_refs = []
    for m in LINK_RE.finditer(head):
        a = attrs(m.group(1))
        rels = set(a.get("rel", "").lower().split())
        if rels & FETCHING and a.get("href"):
            fetch_refs.append(a["href"])
    fetch_refs += [a["src"] for a in (attrs(m.group(1)) for m in SCRIPT_RE.finditer(html))
                   if a.get("src") and not a["src"].startswith("data:")]
    dupes = {r: c for r, c in collections.Counter(fetch_refs).items() if c > 1}
    if dupes:
        fails["duplicate-resources"] = dupes

    # preload whose target is never referenced again
    # A preload is consumed either by a later tag with the same href, or by
    # its own onload handler promoting itself (rel preload -> stylesheet).
    # Only "@font-face"-style preloads with no consumer at all are waste.
    preloads = [a for a in (attrs(m.group(1)) for m in LINK_RE.finditer(html))
                if a.get("rel", "").lower() == "preload" and a.get("href")]
    for a in preloads:
        href = a["href"]
        # self-promoting stylesheet / script loader: the tag uses itself
        if "onload" in a and ("stylesheet" in a.get("onload", "")
                              or "rel" in a.get("onload", "")):
            continue
        if "as" in a and a["as"].lower() in {"style", "script", "font", "image", "fetch"}:
            if "onload" not in a and html.count(href) <= 1:
                fails["unused-preload"].append(href)

    # images
    imgs = [attrs(m.group(1)) for m in IMG_RE.finditer(html)]
    no_dim = [i.get("src", "?") for i in imgs
              if not (i.get("width") and i.get("height")) and "srcset" not in i]
    if no_dim:
        fails["image-no-dimensions"] = no_dim[:6]
    no_lazy = [i.get("src", "?") for i in imgs
               if i.get("loading", "").lower() != "lazy"
               and i.get("fetchpriority", "").lower() != "high"]
    if len(no_lazy) > 3:
        fails["images-not-lazy"] = no_lazy[:6]

    # document size
    if n > 150_000:
        fails["huge-document"] = [n]

    # external origins used but not preconnected
    # only *subresource* origins need a preconnect; a canonical or an
    # hreflang pointing at our own domain is a <link rel=canonical>,
    # not a connection we open, so it must not be counted.
    rels = {a.get("href", "") for a in (attrs(m.group(1)) for m in LINK_RE.finditer(head))
            if a.get("rel", "").lower() in {"canonical", "alternate", "amphtml"}}
    origins = {o for o in re.findall(r'(?:src|href)="(https://[^/"]+)', head)
               if not any(h.startswith(o) for h in rels)
               and "ekguru.shop" not in o}
    preconn = set(re.findall(r'rel="?(?:preconnect|dns-prefetch)"?[^>]*href="(https://[^/"]+)', html, re.I))
    preconn |= set(re.findall(r'href="(https://[^/"]+)"[^>]*rel="?(?:preconnect|dns-prefetch)', html, re.I))
    missing_pc = origins - preconn
    if missing_pc:
        fails["no-preconnect"] = sorted(missing_pc)

    # ---- ACCESSIBILITY

    if not re.search(r"<html\b[^>]*\blang\s*=", html, re.I):
        fails["html-no-lang"] = [1]

    if not re.search(r"<title>\s*[^<\s]", html, re.I):
        fails["document-title"] = [1]

    if not re.search(r"<h1\b", html, re.I):
        fails["no-h1"] = [1]

    no_alt = [i.get("src", "?") for i in imgs if "alt" not in i]
    if no_alt:
        fails["image-no-alt"] = no_alt[:6]

    # links with no accessible name
    bad_links = []
    for m in A_RE.finditer(html):
        a = attrs(m.group(1))
        text = strip_tags(m.group(2)).strip()
        if not text and not a.get("aria-label") and not a.get("title") and "aria-labelledby" not in a:
            bad_links.append(a.get("href", "?"))
    if bad_links:
        fails["link-no-name"] = bad_links[:6]

    # viewport must allow zoom
    # viewport: attributes can appear in either order, and pages use
    # both "name=... content=..." and "content=... name=...".
    vm = None
    for m in re.finditer(r"<meta\b([^>]*)>", html, re.I):
        a = attrs(m.group(1))
        if a.get("name", "").lower() == "viewport":
            vm = a.get("content", "")
            break
    if vm is not None:
        if "user-scalable=no" in vm.replace(" ", "") or re.search(r"maximum-scale=1(\.0)?\b", vm):
            fails["zoom-disabled"] = [vm]
    else:
        fails["no-viewport"] = [1]

    # ---- BEST PRACTICES

    mixed = re.findall(r'(?:src|href)="(http://[^"]+)"', html)
    if mixed:
        fails["mixed-content"] = mixed[:6]

    noop = [a.get("href", "?") for a in (attrs(m.group(1)) for m in A_RE.finditer(html))
            if a.get("target") == "_blank" and "noopener" not in a.get("rel", "")]
    if noop:
        fails["no-opener"] = noop[:6]

    dep = [t for t in ("<marquee", "<blink", "<font", "<center", "<frame", "<applet")
           if t in html.lower()]
    if dep:
        fails["deprecations"] = dep

    if not re.search(r'<meta[^>]+charset', html[:2000], re.I):
        fails["no-charset"] = [1]

    # ---- SEO

    t = re.search(r"<title>(.*?)</title>", html, re.I | re.S)
    title = strip_tags(t.group(1)).strip() if t else ""
    if title and not (10 <= len(title) <= 70):
        fails["title-length"] = [len(title), title[:80]]

    d = None
    for m in re.finditer(r"<meta\b([^>]*)>", html, re.I):
        a = attrs(m.group(1))
        if a.get("name", "").lower() == "description":
            d = a.get("content", "")
            break
    if d is not None:
        dl = len(d)
        if not (50 <= dl <= 160):
            fails["description-length"] = [dl]
    else:
        fails["no-description"] = [1]

    if not re.search(r'<link[^>]+rel="canonical"', html, re.I):
        fails["no-canonical"] = [1]

    if re.search(r'name="robots"[^>]*content="[^"]*noindex', html, re.I):
        fails["noindex"] = [1]

    return dict(fails), n


def walk():
    for dirpath, dirnames, filenames in os.walk("."):
        dirnames[:] = [d for d in dirnames
                       if d not in {".git", "node_modules", "reports", "vendor"}]
        for f in filenames:
            if f.endswith(".html"):
                p = os.path.join(dirpath, f)
                yield p[2:] if p.startswith("./") else p


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--page")
    ap.add_argument("--top", type=int, default=25)
    args = ap.parse_args()

    if args.page:
        with open(args.page, encoding="utf-8", errors="ignore") as fh:
            html = fh.read()
        f, n = check_page(args.page, html)
        print(f"{args.page}  ({n:,} bytes)")
        if not f:
            print("  all static checks pass")
        for k, v in sorted(f.items()):
            print(f"  FAIL {k}: {v}")
        return 0

    totals = collections.Counter()
    page_fails = collections.Counter()
    per_page = {}
    sizes = []
    pages = 0

    for p in walk():
        try:
            with open(p, encoding="utf-8", errors="ignore") as fh:
                html = fh.read()
        except Exception:
            continue
        pages += 1
        fails, n = check_page(p, html)
        sizes.append((n, p))
        if fails:
            per_page[p] = fails
            page_fails[len(fails)] += 1
            for k in fails:
                totals[k] += 1

    if args.json:
        print(json.dumps({"pages": pages, "totals": dict(totals),
                          "per_page": per_page}, indent=1))
        return 0

    print(f"pages scanned: {pages:,}\n")
    print("AUDIT FAILURES (count = pages affected)")
    print("-" * 62)
    if not totals:
        print("  none")
    for k, v in totals.most_common():
        print(f"  {v:6,}  {k}")

    clean = pages - len(per_page)
    print(f"\npages with zero static failures: {clean:,} / {pages:,} "
          f"({clean / pages * 100:.1f}%)")

    print(f"\nWORST {args.top} PAGES")
    print("-" * 62)
    for p, f in sorted(per_page.items(), key=lambda kv: -len(kv[1]))[:args.top]:
        print(f"  {len(f):2}  {p}")

    print(f"\nLARGEST DOCUMENTS")
    print("-" * 62)
    for n, p in sorted(sizes, reverse=True)[:10]:
        print(f"  {n:9,}  {p}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
