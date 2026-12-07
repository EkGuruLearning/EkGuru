#!/usr/bin/env python3
"""Validate the Barakhadi chart, truthful wording and stable public navigation."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin,urlsplit,unquote
from collections import Counter
import json,re,sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools'))
from lib.barakhadi_critical import apply
class Page(HTMLParser):
    def __init__(self):
        super().__init__();self.ids=[];self.links=[];self.meta={};self.scripts=[];self.rows=[];self.table=False;self.row=False;self.th=False;self.head='';self.forms=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if a.get('id'):self.ids.append(a['id'])
        if tag=='a' and a.get('href'):self.links.append(a['href'])
        if tag=='meta':self.meta[a.get('name') or a.get('property')]=a.get('content')
        if tag=='script' and a.get('src'):self.scripts.append(a)
        if tag=='table' and a.get('class')=='bara':self.table=True
        if self.table and tag=='tr':self.row=True;self.head='';self.forms=[]
        if self.table and self.row and tag=='th':self.th=True
        if self.table and self.row and tag=='button':self.forms.append(a.get('data-sb-say'))
    def handle_data(self,data):
        if self.table and self.row and self.th:self.head+=data
    def handle_endtag(self,tag):
        if tag=='th':self.th=False
        if tag=='tr' and self.table:self.row=False;self.rows.append((self.head,self.forms))
        if tag=='table':self.table=False
raw=(ROOT/'learn/hindi-barakhadi/index.html').read_text();p=Page();p.feed(raw)
desc='Explore a Hindi Barakhadi chart, vowel signs and short reading examples, with free worksheets for practice.'
assert p.meta['description']==p.meta['og:description']==p.meta['twitter:description']==desc
j=json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',raw,re.S).group(1))
assert next(x for x in j['@graph'] if x['@type']=='Article')['description']==desc
assert 'noindex' not in p.meta['robots'] and 'Reviewed by: not recorded' in raw
assert 'thirteen columns in all' in raw and 'not vowel matras' in raw and 'may be omitted in spoken words' in raw
assert all(s not in raw for s in ('the twelve signs never change','most offer a trial','<span class="dev">%s</span>%s','twelve vowel signs applied to every consonant'))
assert raw.count('data-eg-static-toc')==1 and raw.count('data-eg-keys-anchor')==1 and apply(raw)==raw
counts=Counter(p.ids)
for i in range(1,13):assert counts['sb-s'+str(i)]==1,i
rows=[(h,forms) for h,forms in p.rows if forms]
consonants=list('कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह')
marks=['','ा','ि','ी','ु','ू','ृ','े','ै','ो','ौ','ं','ः']
assert len(rows)==33 and [h for h,_ in rows]==consonants
for h,forms in rows:assert forms==[h+m for m in marks],h
for target in ('/learn/hindi/practice/worksheets/#original-worksheets','/toolbox/hindi-alphabet/','/learn/hindi/beginner/'):
    assert target in p.links
for link in p.links:
    u=urlsplit(urljoin('https://ekguru.shop/learn/hindi-barakhadi/',link))
    if u.netloc!='ekguru.shop':continue
    f=ROOT/unquote(u.path).lstrip('/')
    if u.path.endswith('/'):f/='index.html'
    assert f.is_file(),link
    if u.path=='/learn/hindi-barakhadi/' and u.fragment:assert counts[unquote(u.fragment)]==1,link
head=next(i for i,x in enumerate(p.scripts) if x['src']=='/js/global-srs.js')
compat=next(i for i,x in enumerate(p.scripts) if x['src'].endswith('/hindi-srs.js'))
assert head<compat and 'defer' in p.scripts[head] and 'defer' in p.scripts[compat]
assert 'js/course-player.js' not in raw and 'data-course-player' not in raw
search=json.loads((ROOT/'search-index.json').read_text())
assert next(x for x in search if x.get('u')=='learn/hindi-barakhadi/')['d']==desc
print('PASS Barakhadi 33×13 chart, content safeguards, anchors and learning controls')
