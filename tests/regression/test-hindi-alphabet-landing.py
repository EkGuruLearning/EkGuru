#!/usr/bin/env python3
"""Truthful content, discovery, asset and deferred-SRS contracts for alphabet guide."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit, unquote
from collections import Counter
import json, re, sys
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from lib.alphabet_critical import apply

class Page(HTMLParser):
    def __init__(self):
        super().__init__(); self.ids=[]; self.links=[]; self.meta={}; self.srcset=[]; self.scripts=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if a.get('id'): self.ids.append(a['id'])
        if tag=='a' and a.get('href'): self.links.append(a['href'])
        if tag=='meta': self.meta[a.get('name') or a.get('property')] = a.get('content')
        if tag in ('img','source') and a.get('srcset'): self.srcset.extend(x.strip().split()[0] for x in a['srcset'].split(','))
        if tag=='script' and a.get('src'): self.scripts.append(a)

raw=(ROOT/'learn/hindi-alphabet-for-beginners/index.html').read_text(); p=Page();p.feed(raw)
desc='Learn the basics of the Hindi alphabet: vowels, consonants and matras, with examples, practice ideas and a printable worksheet.'
assert p.meta['description'] == p.meta['og:description'] == p.meta['twitter:description'] == desc
j=json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',raw,re.S).group(1))
assert next(x for x in j['@graph'] if x['@type']=='Article')['description']==desc
assert 'noindex' not in p.meta['robots'] and 'Reviewed by: not recorded' in raw
assert 'inherent vowel is often not pronounced' in raw and 'not a deadline' in raw
assert all(s not in raw for s in ('every letter makes exactly one sound','read it anywhere, in any word, forever','you will\nread Hindi signs and menus','most offer a trial','all 46 letters'))
assert 'The author and reviewer of this guide are not independently recorded' in raw
assert raw.count('data-eg-static-toc') == 1 and raw.count('data-eg-keys-anchor') == 1
assert apply(raw) == raw
counts=Counter(p.ids)
for i in range(1,12): assert counts['sb-s'+str(i)] == 1, i
for target in ('/learn/hindi/practice/worksheets/#original-worksheets','/toolbox/hindi-alphabet/','/learn/hindi/beginner/'):
    assert target in p.links
for link in p.links:
    u=urlsplit(urljoin('https://ekguru.shop/learn/hindi-alphabet-for-beginners/',link))
    if u.netloc != 'ekguru.shop': continue
    f=ROOT/unquote(u.path).lstrip('/')
    if u.path.endswith('/'): f/='index.html'
    assert f.is_file(),link
    if u.path == '/learn/hindi-alphabet-for-beginners/' and u.fragment: assert counts[unquote(u.fragment)]==1,link
assert len(p.srcset)==6
for src in p.srcset:
    u=urlsplit(urljoin('https://ekguru.shop/learn/hindi-alphabet-for-beginners/',src))
    assert (ROOT/u.path.lstrip('/')).is_file(),src
head=next(i for i,x in enumerate(p.scripts) if x['src']=='/js/global-srs.js')
compat=next(i for i,x in enumerate(p.scripts) if x['src'].endswith('/hindi-srs.js'))
assert head < compat and 'defer' in p.scripts[head] and 'defer' in p.scripts[compat]
assert 'js/course-player.js' not in raw and 'data-course-player' not in raw
search=json.loads((ROOT/'search-index.json').read_text())
assert next(x for x in search if x.get('u')=='learn/hindi-alphabet-for-beginners/')['d']==desc
print('PASS alphabet guide copy, review status, anchors, links, first paint and deferred review deck')
