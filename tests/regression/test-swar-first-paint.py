#!/usr/bin/env python3
"""Protect generated Swar first-paint CSS, cascade order, fallbacks and noindex."""
from pathlib import Path
import runpy
import tempfile

ROOT = Path(__file__).resolve().parents[2]
import sys
sys.path.insert(0, str(ROOT / 'tools'))
from lib.swar_critical import STYLES, apply, details

page = (ROOT / 'learn/hindi/foundation/swar/index.html').read_text(encoding='utf-8')
assert apply(page) == page
for marker, source in STYLES:
    start, end, link, block = details(marker, source)
    assert page.count(start) == page.count(end) == 1
    assert block in page
    assert '<noscript>' + link + '</noscript>' in block
    assert 'rel="preload"' in block and 'as="style"' in block
assert page.index('ekguru:swar-critical:start') < page.index('ekguru:swar-storybook-critical:start') < page.index('css/foundation.css')
assert '<meta name="robots" content="noindex, follow">' in page
assert 'not yet reviewed by a native speaker' in page
assert 'id="fd-mark"' in page and 'js/book-mode.js' in page

# Check the real lesson builder in isolation: it must retain both blocks when
# regenerating this particular lesson, without touching other repository pages.
builder = runpy.run_path(str(ROOT / 'tools/build-hindi-foundation.py'))
func = builder['lesson_page']
lesson = builder['C'].LESSONS[0]
assert lesson['slug'] == 'swar'
with tempfile.TemporaryDirectory() as tmp:
    func.__globals__['SECTION'] = tmp
    path = Path(func(lesson, None, builder['C'].LESSONS[1], len(builder['C'].LESSONS)))
    generated = path.read_text(encoding='utf-8')
    assert apply(generated) == generated
    assert '<meta name="robots" content="noindex, follow">' in generated
print('PASS Swar first-paint CSS, stylesheet order, no-JS fallback, noindex and lesson builder')
