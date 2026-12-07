#!/usr/bin/env python3
"""Consonant-guide content, navigation, fallback and learning controls."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit, unquote
from collections import Counter
import json, re, sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools'))
from lib.consonants_critical import apply
class Page(HTMLParser):
    def __init__(self):
        super().__init__(); self.ids=[]; self.links=[]; self.meta={}; self.scripts=[]; self.grids=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if a.get('id'): self.ids.append(a['id'])
        if tag=='a' and a.get('href'): self.links.append(a['href'])
        if tag=='meta': self.meta[a.get('name') or a.get('property')] = a.get('content')
        if tag=='script' and a.get('src'): self.scripts.append(a)
        if tag=='div' and 'data-traces' in a: self.grids.append(a['data-traces'])
raw=(ROOT/'learn/hindi-how-to-write-consonants/index.html').read_text();p=Page();p.feed(raw)
desc='Practise Hindi consonant letters in pronunciation groups, explore the halant and find free printable worksheets.'
assert p.meta['description']==p.meta['og:description']==p.meta['twitter:description']==desc
j=json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',raw,re.S).group(1))
assert next(x for x in j['@graph'] if x['@type']=='Article')['description']==desc
assert 'noindex' not in p.meta['robots'] and 'Reviewed by: not recorded' in raw
assert 'not a stroke-order demonstration' in raw and 'not necessarily by similar written shapes' in raw
assert 'halant may not appear as a separate visible mark' in raw and 'क् + ष = क्ष' in raw
assert all(s not in raw for s in ('Headline last, always','share the same skeleton','most offer a trial','<span class="dev">%s</span>%s'))
assert 'The author and reviewer of this guide are not independently recorded' in raw
assert raw.count('data-eg-static-toc')==1 and raw.count('data-eg-keys-anchor')==1 and apply(raw)==raw
counts=Counter(p.ids)
for i in range(1,12): assert counts['sb-s'+str(i)]==1,i
assert p.grids==['क,ख,ग,घ,ङ','च,छ,ज,झ,ञ','ट,ठ,ड,ढ,ण','त,थ,द,ध,न','प,फ,ब,भ,म','य,र,ल,व,श,ष,स,ह']
assert raw.count('<noscript><p lang="hi">')==6
for target in ('/learn/hindi/practice/worksheets/#original-worksheets','/toolbox/hindi-alphabet/','/learn/hindi/beginner/'):
    assert target in p.links
for link in p.links:
    u=urlsplit(urljoin('https://ekguru.shop/learn/hindi-how-to-write-consonants/',link))
    if u.netloc!='ekguru.shop': continue
    f=ROOT/unquote(u.path).lstrip('/')
    if u.path.endswith('/'): f/='index.html'
    assert f.is_file(),link
    if u.path=='/learn/hindi-how-to-write-consonants/' and u.fragment: assert counts[unquote(u.fragment)]==1,link
head=next(i for i,x in enumerate(p.scripts) if x['src']=='/js/global-srs.js')
compat=next(i for i,x in enumerate(p.scripts) if x['src'].endswith('/hindi-srs.js'))
assert head<compat and 'defer' in p.scripts[head] and 'defer' in p.scripts[compat]
assert 'js/course-player.js' not in raw and 'data-course-player' not in raw
search=json.loads((ROOT/'search-index.json').read_text())
assert next(x for x in search if x.get('u')=='learn/hindi-how-to-write-consonants/')['d']==desc
print('PASS consonant guide copy, no-JS letters, anchors, metadata and learning controls')
