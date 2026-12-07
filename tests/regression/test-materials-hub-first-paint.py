#!/usr/bin/env python3
"""Keep materials' critical CSS, its builder and no-JS fallback in sync."""
from hashlib import sha256
from pathlib import Path
import runpy
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from lib.materials_critical import materials_critical_block

css = (ROOT / 'css/materials-hub-critical.css').read_text(encoding='utf-8').strip()
hash_value = sha256((ROOT / 'css/style.min.css').read_bytes()).hexdigest()
assert css.startswith('/* Source SHA-256: ' + hash_value + ';')
assert '</style' not in css.lower()
block = materials_critical_block()
html = (ROOT / 'materials/index.html').read_text(encoding='utf-8')
assert html.count('<!-- ekguru:materials-hub-critical:start -->') == 1
assert block in html
assert '<style id="materials-hub-critical">' + css + '</style>' in block
assert 'rel="preload" as="style"' in block and 'onload=' in block
assert '<noscript><link href="../css/style.min.css" rel="stylesheet"/></noscript>' in block
builder = runpy.run_path(str(ROOT / 'tools/build-materials.py'))
hub_head, _ = builder['head'](None, 'materials/')
assert block in hub_head
sample = {'category':builder['CATS'][0][0],'slug':'sample','title':'Sample','meta':'Sample','level':'Beginner'}
material_head, _ = builder['head'](sample, 'materials/sample/sample/')
assert 'materials-hub-critical' not in material_head
assert 'css/style.min.css' in material_head
expected = ('<details class="sb-toc" data-eg-static-toc><summary>Browse material categories</summary><ol>' +
            ''.join('<li><a href="#%s">%s</a></li>' % (slug, builder['esc'](label)) for slug, label in builder['CATS']) +
            '</ol></details>')
assert expected in html
print('PASS materials first-paint CSS, builder, full/no-JS fallback and category navigation')
