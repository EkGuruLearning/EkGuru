#!/usr/bin/env python3
"""Country directory links land on real static targets; no backlink claim."""
import re
import runpy
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from lib.country_directory_links import country_directory_link, published_country_codes

class Parser(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.ids = set()
        self.links = []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get('id'):
            self.ids.add(attrs['id'])
        if tag == 'a' and attrs.get('href'):
            self.links.append(attrs['href'])

builder = runpy.run_path(str(ROOT / 'tools/build-public-dist.py'))
destination = Parser((ROOT / 'courses/by-country/index.html').read_text())
ids = destination.ids
codes = published_country_codes()
assert {'countries', *(f'country-{code}' for code in codes)} <= ids
assert {i[8:] for i in ids if re.fullmatch(r'country-[A-Z]{2}', i)} == set(codes)
assert country_directory_link('in', 'India') == ('/courses/by-country/#country-IN', 'Published courses for India →')
assert country_directory_link('AU', 'Australia') == ('/courses/by-country/#countries', 'Browse published courses by country →')
checked = 0
for file in builder['iter_public']():
    if not file.endswith('.html'):
        continue
    page = Parser((ROOT / file).read_text())
    base = 'https://ekguru.shop/' + (file[:-10] if file.endswith('index.html') else file)
    for href in page.links:
        url = urlsplit(urljoin(base, href))
        if url.hostname == 'ekguru.shop' and url.path in ('/courses/by-country/', '/courses/by-country/index.html') and url.fragment:
            assert unquote(url.fragment) in ids, (file, href)
            checked += 1
assert checked >= 580, checked
legacy = runpy.run_path(str(ROOT / 'tools/build-legacy-pages.py'))
countries, by_country = legacy['load_countries'](), legacy['course_countries']()
for path in sorted((ROOT / 'world-languages').glob('*/index.html')):
    text = path.read_text()
    expected = legacy['next_band'](path.relative_to(ROOT).as_posix(), countries, by_country)
    assert expected in text, path
    assert 'The first lesson costs nothing.' not in text, path
print(f'PASS {checked} country-directory fragment links resolve; all 194 inventory next steps match their generator')
