#!/usr/bin/env python3
"""Guard name-writing claims, links, quiz consistency and first-paint assets."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit, unquote
from collections import Counter
import json, re, runpy, sys, tempfile, os
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools'))
from lib.name_critical import apply
class Page(HTMLParser):
    def __init__(self):
        super().__init__();self.ids=[];self.links=[];self.meta={};self.scripts=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if a.get('id'):self.ids.append(a['id'])
        if tag=='a' and a.get('href'):self.links.append(a['href'])
        if tag=='meta':self.meta[a.get('name') or a.get('property')]=a.get('content')
        if tag=='script' and a.get('src'):self.scripts.append(a)
raw=(ROOT/'learn/write-your-name-in-hindi/index.html').read_text();p=Page();p.feed(raw)
desc='Explore how to write a name in Devanagari, with examples, pronunciation tips and a free name tool.'
assert p.meta['description']==p.meta['og:description']==p.meta['twitter:description']==desc
j=json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>',raw,re.S).group(1))
assert next(x for x in j['@graph'] if x['@type']=='Article')['description']==desc
assert 'noindex' not in p.meta['robots'] and 'Reviewed by: not recorded' in raw
assert 'final न here has no visible halant' in raw and 'without a visible halant' in raw
assert 'preferred or official spelling' in raw and 'independent letter' in raw and 'conjunct' in raw
assert all(x not in raw for x in ('jo + n with halant', 'Hindi writes sound, not spelling', 'English D is ड', 'most offer a trial', 'Hindi does not like two vowels'))
assert raw.count('data-eg-static-toc')==1 and raw.count('data-eg-keys-anchor')==1 and apply(raw)==raw
counts=Counter(p.ids)
for i in range(1,12):assert counts['sb-s'+str(i)]==1,i
for target in ('/learn/hindi/practice/worksheets/#original-worksheets','/name-in-hindi/','/learn/hindi/beginner/'):assert target in p.links
for link in p.links:
    u=urlsplit(urljoin('https://ekguru.shop/learn/write-your-name-in-hindi/',link))
    if u.netloc!='ekguru.shop':continue
    f=ROOT/unquote(u.path).lstrip('/')
    if u.path.endswith('/'):f/='index.html'
    assert f.is_file(),link
    if u.path=='/learn/write-your-name-in-hindi/' and u.fragment:assert counts[unquote(u.fragment)]==1,link
head=next(i for i,x in enumerate(p.scripts) if x['src']=='/js/global-srs.js')
compat=next(i for i,x in enumerate(p.scripts) if x['src'].endswith('/hindi-srs.js'))
assert head<compat and 'defer' in p.scripts[head] and 'defer' in p.scripts[compat]
assert 'js/course-player.js' not in raw and 'data-course-player' not in raw
assert next(x for x in json.loads((ROOT/'search-index.json').read_text()) if x.get('u')=='learn/write-your-name-in-hindi/')['d']==desc
mod=runpy.run_path(str(ROOT/'tools/build-hindi-quizzes.py'))
qs=[q for q in mod['load_bank']()['questions'] if q['lesson']=='write-your-name-in-hindi']
assert len(qs)==3 and mod['quiz_html'](qs,'sb-s8') in raw
entities={e['id']:e for e in json.loads((ROOT/'data/content-graph.json').read_text())['entities']}
for q in qs:
    quiz=entities['quiz:'+q['id']]; card=entities['review_card:rc-quiz-'+q['id']]
    assert (quiz['prompt'],quiz['answer'],quiz['options'],quiz['explanation'])==(q['q'],q['a'],q['opts'],q['explain'])
    assert (card['prompt'],card['answer'])==(q['q'],q['a'])
# Exercise the generator on an isolated copy, not all other lessons.
with tempfile.TemporaryDirectory() as d:
    os.chdir(d);Path('reports').mkdir();Path('lesson.html').write_text(raw)
    main=mod['main'];main.__globals__['load_bank']=lambda:{'questions':qs};main.__globals__['lesson_path']=lambda slug:'lesson.html'
    main();once=Path('lesson.html').read_text();main();twice=Path('lesson.html').read_text()
    assert once==twice and 'id="sb-s8"' in twice and mod['quiz_html'](qs,'sb-s8') in twice
print('PASS name guide content, quiz synchronization, links and first paint')
