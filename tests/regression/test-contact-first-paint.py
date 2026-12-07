#!/usr/bin/env python3
"""Protect contact first-paint fallback and truthful search metadata."""
from pathlib import Path
import runpy

ROOT = Path(__file__).resolve().parents[2]
builder = runpy.run_path(str(ROOT / 'tools/build-contact-critical.py'))
html = (ROOT / 'contact/index.html').read_text(encoding='utf-8')
assert html.count(builder['START']) == html.count(builder['END']) == 1
assert builder['critical_block']() in html
assert '<noscript><link href="../css/style.min.css" rel="stylesheet"/></noscript>' in html
assert 'rel="preload" as="style"' in builder['critical_block']()
assert 'replies within 24h' not in html.lower()
assert 'nothing stored' not in html.lower()
assert 'may save a copy for follow-up' in html
assert 'name="description"' in html and 'Reply wit...' not in html
print('PASS contact CSS, no-JS fallback and accurate contact metadata')
