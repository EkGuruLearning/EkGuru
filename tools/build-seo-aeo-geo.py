#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""EkGuru — SEO + AEO + GEO Discovery Generator & Gate (`tools/build-seo-aeo-geo.py`).

Generates and verifies the machine-readable discovery surfaces across:
  1. Browsers:
     - `opensearch.xml` (OpenSearch 1.1 address-bar Tab-to-Search across Chrome,
       Edge, Brave, Firefox, Opera, Vivaldi)
     - `<script type="speculationrules">` JSON validity on hub pages
     - `<link rel="search" type="application/opensearchdescription+xml" href="/opensearch.xml">`
  2. AI Assistants, RAG & Generative Engines (GEO):
     - `llms.txt` + `.well-known/llms.txt` mirror
     - `llms-full.txt` assembled deterministically from real repository pages
       from the maintained `llms.txt` and a small set of learning entry points;
       internal `https://ekguru.shop/...` URLs are verified on disk. Existence
       of a URL is not proof of editorial review or indexing.
  3. Search & Answer Engines (SEO + AEO):
     - `robots.txt` search + AI bot coverage & RFC 9309 `/admin.html` protection
     - Valid Schema.org `application/ld+json` (`EducationalOrganization`,
       `Course`, `FAQPage`, `ProfilePage`, `SpeakableSpecification`) on core
       hubs and public tutor profiles.

Usage:
    python3 tools/build-seo-aeo-geo.py           # write .well-known/llms.txt + llms-full.txt & verify all checks
    python3 tools/build-seo-aeo-geo.py --check   # verify without writing (CI gate)
"""
from __future__ import annotations

import json
import os
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
SITE = "https://ekguru.shop"

JSONLD_RE = re.compile(r'<script\b[^>]*\btype=["\']application/ld\+json["\'][^>]*>(.*?)</script>', re.I | re.S)
SPECRULES_RE = re.compile(r'<script\b[^>]*\btype=["\']speculationrules["\'][^>]*>(.*?)</script>', re.I | re.S)
URL_RE = re.compile(r"https://ekguru\.shop(/[^\s\)\]>\"'`]*)?")


def url_exists_on_disk(url: str) -> bool:
    if not url.startswith(SITE):
        return False
    sub = url[len(SITE):]
    sub = sub.split("#", 1)[0].split("?", 1)[0]
    if sub in ("", "/"):
        return (ROOT / "index.html").is_file()
    rel = sub.lstrip("/")
    p = ROOT / rel
    if p.is_file():
        return True
    if (p / "index.html").is_file():
        return True
    return False


def build_llms_full(llms_short: str) -> str:
    """Keep the longer discovery file aligned with the maintained summary.

    Avoid inferring publication, quality or availability from a catalogue
    status or from the existence of a page. This is navigation, not proof of
    editorial review, indexing, crawler access or copyright permission.
    """
    return (
        "# EkGuru — Learning Resource Reference\n\n"
        "> Maintained summary: https://ekguru.shop/llms.txt\n\n"
        + llms_short.strip() + "\n\n"
        + "## More useful entry points\n\n"
        + "- [Printable Hindi activity pack](https://ekguru.shop/learn/hindi/practice/worksheets/print/): printable draft activities and answer key; this utility page is intentionally noindex.\n"
        + "- [Hindi materials](https://ekguru.shop/materials/): printable learning materials and references.\n"
        + "- [Hindi academy](https://ekguru.shop/learn/hindi/academy/): suggested learning paths.\n"
        + "- [EkGuru books](https://ekguru.shop/books/): the book information and current availability.\n"
        + "\nFollow each page's current notices, copyright terms and review status.\n"
    )


def verify_all() -> list[str]:
    errors: list[str] = []

    # 1. OpenSearch XML validation
    os_path = ROOT / "opensearch.xml"
    if not os_path.is_file():
        errors.append("missing opensearch.xml")
    else:
        try:
            root = ET.fromstring(os_path.read_text(encoding="utf-8"))
            ns = {"os": "http://a9.com/-/spec/opensearch/1.1/"}
            short = root.findtext("os:ShortName", default="", namespaces=ns)
            urls = [u.attrib.get("template", "") for u in root.findall("os:Url", namespaces=ns)]
            if short != "EkGuru":
                errors.append(f"opensearch.xml ShortName={short!r} (expected 'EkGuru')")
            if "https://ekguru.shop/search/?q={searchTerms}" not in urls:
                errors.append("opensearch.xml missing search template https://ekguru.shop/search/?q={searchTerms}")
        except ET.ParseError as exc:
            errors.append(f"opensearch.xml invalid XML: {exc}")

    # 2. robots.txt crawler & safety checks
    robots = (ROOT / "robots.txt").read_text(encoding="utf-8")
    required_bots = [
        "Googlebot", "Bingbot", "Bravebot", "DuckDuckBot", "Applebot", "YandexBot", "Yeti", "SeznamBot",
        "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User",
        "Google-Extended", "Applebot-Extended", "Meta-ExternalAgent", "MistralAI-User", "YouBot", "DuckAssistBot",
    ]
    for bot in required_bots:
        if f"User-agent: {bot}" not in robots:
            errors.append(f"robots.txt missing User-agent: {bot}")
    if "Sitemap: https://ekguru.shop/sitemap-index.xml" not in robots:
        errors.append("robots.txt missing Sitemap: https://ekguru.shop/sitemap-index.xml")
    if "Disallow: /admin.html" not in robots:
        errors.append("robots.txt missing Disallow: /admin.html")

    # 3. Verify every internal URL referenced in llms.txt and llms-full.txt resolves on disk
    for fname in ("llms.txt", "llms-full.txt", ".well-known/llms.txt"):
        fpath = ROOT / fname
        if not fpath.is_file():
            errors.append(f"missing {fname}")
            continue
        txt = fpath.read_text(encoding="utf-8")
        for m in URL_RE.finditer(txt):
            u = m.group(0).rstrip(".,;:")
            if not url_exists_on_disk(u):
                errors.append(f"{fname}: broken internal URL {u}")

    # 4. JSON-LD & Speculation Rules validity on key hubs + all public tutor profiles
    hub_pages = [
        "index.html",
        "find-tutors.html",
        "hindi-classes/index.html",
        "hindi-tutor-near-me/index.html",
        "about/index.html",
        "learn/hindi/index.html",
        "learn/index.html",
        "toolbox/index.html",
        "name-in-hindi/index.html",
    ]
    tutor_pages = [
        str(p.relative_to(ROOT))
        for p in sorted((ROOT / "tutor").glob("*/index.html"))
        if 'content="noindex' not in p.read_text(encoding="utf-8").split("</head>", 1)[0]
    ]
    for rel in hub_pages + tutor_pages:
        p = ROOT / rel
        head = p.read_text(encoding="utf-8").split("</head>", 1)[0]
        if 'href="/opensearch.xml"' not in head:
            errors.append(f"{rel}: missing <link rel=\"search\" href=\"/opensearch.xml\">")
        blocks = JSONLD_RE.findall(head)
        if not blocks:
            errors.append(f"{rel}: missing application/ld+json")
        for idx, raw_json in enumerate(blocks):
            try:
                parsed = json.loads(raw_json)
                if not isinstance(parsed, dict):
                    errors.append(f"{rel}: JSON-LD[{idx}] is not an object")
            except json.JSONDecodeError as exc:
                errors.append(f"{rel}: invalid JSON-LD[{idx}]: {exc}")
        for idx, raw_spec in enumerate(SPECRULES_RE.findall(head)):
            try:
                spec = json.loads(raw_spec)
                if "prefetch" not in spec and "prerender" not in spec:
                    errors.append(f"{rel}: speculationrules[{idx}] missing prefetch/prerender")
            except json.JSONDecodeError as exc:
                errors.append(f"{rel}: invalid speculationrules[{idx}]: {exc}")

    return errors


def main() -> int:
    check_only = "--check" in sys.argv
    llms_short = (ROOT / "llms.txt").read_text(encoding="utf-8")
    expected_full = build_llms_full(llms_short)

    wk_path = ROOT / ".well-known/llms.txt"
    full_path = ROOT / "llms-full.txt"

    if check_only:
        stale: list[str] = []
        if not wk_path.is_file() or wk_path.read_text(encoding="utf-8") != llms_short:
            stale.append(".well-known/llms.txt")
        if not full_path.is_file() or full_path.read_text(encoding="utf-8") != expected_full:
            stale.append("llms-full.txt")
        if stale:
            print("STALE SEO/AEO/GEO files:", ", ".join(stale), "— run: python3 tools/build-seo-aeo-geo.py")
            return 1
    else:
        wk_path.parent.mkdir(parents=True, exist_ok=True)
        wk_path.write_text(llms_short, encoding="utf-8")
        full_path.write_text(expected_full, encoding="utf-8")
        print(f"wrote .well-known/llms.txt ({len(llms_short):,} bytes) and llms-full.txt ({len(expected_full):,} bytes)")

    errors = verify_all()
    if errors:
        print(f"SEO/AEO/GEO gate: FAIL ({len(errors)} error(s))")
        for err in errors[:30]:
            print("  -", err)
        return 1

    print("SEO/AEO/GEO gate: PASS (OpenSearch, robots.txt, llms.txt, llms-full.txt, .well-known/llms.txt, JSON-LD & Speculation Rules)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
