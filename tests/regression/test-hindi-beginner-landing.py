#!/usr/bin/env python3
"""Beginner discovery, truthful content, structured data and first-paint contracts."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
import json, re, runpy, sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from lib.hindi_beginner_intro import DESCRIPTION, OUTCOMES, intro
from lib.beginner_critical import apply

class Page(HTMLParser):
    def __init__(self, text):
        super().__init__(); self.ids=[]; self.links=[]; self.meta={}; self.srcset=[]; self.feed(text)
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if a.get('id'): self.ids.append(a['id'])
        if tag == 'a' and a.get('href'): self.links.append(a['href'])
        if tag == 'meta': self.meta[a.get('name') or a.get('property')] = a.get('content')
        if tag in ('img','source') and a.get('srcset'): self.srcset.extend(x.strip().split()[0] for x in a['srcset'].split(','))

path = ROOT / 'learn/hindi/beginner/index.html'
raw = path.read_text(encoding='utf-8')
p = Page(raw)
assert intro() in raw and OUTCOMES in raw
assert p.meta['description'] == p.meta['og:description'] == p.meta['twitter:description'] == DESCRIPTION
schema = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', raw, re.S).group(1))
collection = next(item for item in schema['@graph'] if item['@type'] == 'CollectionPage')
assert collection['description'] == DESCRIPTION
assert 'noindex' not in p.meta['robots']
assert 'Draft: not yet reviewed by a native speaker' in raw
assert raw.count('data-eg-static-toc') == 1 and apply(raw) == raw
assert 'js/course-player.js' not in raw and 'data-course-player' not in raw
counts = Counter(p.ids)
for anchor in ('first-hindi-steps', 'sb-s1', 'sb-s2', 'sb-s3', 'sb-s4', 'sb-s5', 'sb-s6'):
    assert counts[anchor] == 1, anchor
for target in ('/toolbox/hindi-alphabet/', '/learn/hindi/practice/worksheets/#original-worksheets', '/books/#free-hindi-book', '/materials/hindi-teaching-resources/', '/find-tutors.html'):
    assert target in p.links, target
for target in p.links:
    url = urlsplit(urljoin('https://ekguru.shop/learn/hindi/beginner/', target))
    if url.netloc != 'ekguru.shop': continue
    local = ROOT / unquote(url.path).lstrip('/')
    if url.path.endswith('/'): local /= 'index.html'
    assert local.is_file(), target
    if url.path == '/learn/hindi/beginner/' and url.fragment:
        assert counts[unquote(url.fragment)] == 1, target
assert len(p.srcset) == 6
for target in p.srcset:
    url=urlsplit(urljoin('https://ekguru.shop/learn/hindi/beginner/',target))
    assert (ROOT / url.path.lstrip('/')).is_file(), target
assert 'loading="lazy"' in raw and 'width="1536" height="1024"' in raw
search = json.loads((ROOT / 'search-index.json').read_text())
assert next(item for item in search if item.get('u') == 'learn/hindi/beginner/')['d'] == DESCRIPTION
builder = runpy.run_path(str(ROOT / 'tools/build-hindi-structure.py'))
generated, _ = builder['render_level']('beginner')
assert intro() in generated and DESCRIPTION in generated and OUTCOMES in generated
assert apply(generated) == generated
assert all('id="sb-s%d"' % i in generated for i in range(1,7))
assert all(x in generated for x in ('level-beginner-576.webp', 'level-beginner-1152.jpg'))
print('PASS beginner lesson, links, stable anchors, metadata, responsive images and critical CSS')
