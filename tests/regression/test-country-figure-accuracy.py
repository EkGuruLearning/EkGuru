#!/usr/bin/env python3
"""Country figures agree with the gated directory, including noindex pages."""
import json
import sys
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from lib.country_directory_links import published_country_directory

manifest = json.loads((ROOT / 'data/country-visuals.json').read_text())
assert 'not local tutor availability' in manifest['taught_field_note']
directory = published_country_directory()

class Figure(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.figure = None
        self.images = []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'section' and attrs.get('class') == 'ct-visual':
            assert self.figure is None
            self.figure = attrs
        if tag == 'img' and attrs.get('src', '').startswith('/images/vis/country-'):
            self.images.append(attrs)

pages = 0
for cc, fig in manifest['figures'].items():
    assert fig['taught'] == len(directory.get(cc, {})), cc
    svg = ElementTree.parse(ROOT / fig['path']).getroot()
    assert svg.attrib['aria-label'] == fig['alt'], cc
    assert 'preliminary inventory' in fig['alt'].lower(), cc
    for file in (ROOT / 'world-languages' / fig['slug'] / 'index.html',
                 ROOT / ('learn-hindi-from-' + fig['slug']) / 'index.html'):
        if not file.is_file():
            continue
        text = file.read_text()
        parsed = Figure(text)
        assert parsed.figure is not None and int(parsed.figure['data-taught']) == fig['taught'], file
        assert len(parsed.images) == 1 and parsed.images[0]['alt'] == fig['alt'], file
        assert 'The inventory has not had independent source review.' in text, file
        if fig['taught'] == 0:
            assert 'this does not mean courses are unavailable.' in text, file
        pages += 1
assert pages == 386, pages
print(f'PASS {len(manifest["figures"])} valid SVGs and {pages} figure captions match sourced directory counts and alt text')
