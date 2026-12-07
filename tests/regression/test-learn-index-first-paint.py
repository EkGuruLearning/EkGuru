#!/usr/bin/env python3
"""Learning index CSS, schema ordering and no-JS fallback regression checks."""
from pathlib import Path
import runpy
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from lib.learn_index_critical import START, END, LINK, critical_block, apply

page = (ROOT / 'learn/index.html').read_text(encoding='utf-8')
assert page.count(START) == page.count(END) == 1
assert critical_block() in page and apply(page) == page
assert '<noscript>' + LINK + '</noscript>' in page
assert page.index(START) < page.index('href="../css/storybook.css"')
assert 'href="hindi/"' in page and 'id="li-world"' in page
assert '<link href="https://ekguru.shop/learn/" rel="canonical"/>' in page
builder = runpy.run_path(str(ROOT / 'tools/build-learn-index.py'))
region, counts = builder['build_region']()
rebuilt = apply(builder['apply_schema'](builder['apply_page'](page, region), counts['schema_courses']))
assert rebuilt == page
ultra = runpy.run_path(str(ROOT / 'tools/apply-ultra.py'))
metadata = ultra['load']('data/editorial/page-metadata.json', {'pages': {}})['pages']
assert ultra['transform'](page, 'learn/index.html', metadata) == page
# The schema builder is idempotent even with Ultra stripped and reapplied.
stripped = ultra['strip'](page)
rebuilt_stripped = builder['apply_schema'](builder['apply_page'](stripped, region), counts['schema_courses'])
assert ultra['transform'](rebuilt_stripped, 'learn/index.html', metadata) == page
print('PASS learning index critical CSS, no-JS fallback, links, schema and Ultra ordering')
