#!/usr/bin/env python3
"""Protect the Sushila profile's generated critical CSS and fallbacks."""
from pathlib import Path
import runpy

ROOT = Path(__file__).resolve().parents[2]
builder = runpy.run_path(str(ROOT / 'tools/build-sushila-profile-critical.py'))
html = (ROOT / 'tutor/sushila-g/index.html').read_text(encoding='utf-8')
assert html.count(builder['START']) == html.count(builder['END']) == 1
block = builder['critical_block']()
assert block in html
assert '<noscript><link href="../../css/style.min.css" rel="stylesheet"/></noscript>' in block
assert 'rel="preload" as="style"' in block
assert 'href="../../tutor.html?id=sushila-g"' in html
assert 'name="booking_id"' in html
print('PASS Sushila first-paint CSS, no-JS fallback, enquiry and review links')
