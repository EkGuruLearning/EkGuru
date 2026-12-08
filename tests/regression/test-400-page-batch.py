#!/usr/bin/env python3
"""Scope and truthfulness checks for 400 corrected pages; not editorial review."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
import collections, html, re, runpy, sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools'))
mod=runpy.run_path(str(ROOT/'tools/build-country-language-pages.py'))
printer=runpy.run_path(str(ROOT/'tools/build-print-sheets.py'))
note=mod['INVENTORY_CAVEAT']
assert '("Official or national (preliminary)", off_names)' in (ROOT/'tools/build-country-language-pages.py').read_text()
class Page(HTMLParser):
    def __init__(self):super().__init__();self.ids=collections.Counter();self.links=[];self.canonical=[]
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if a.get('id'):self.ids[a['id']]+=1
        if tag=='a' and a.get('href'):self.links.append(a['href'])
        if tag=='link' and a.get('rel')=='canonical':self.canonical.append(a.get('href'))
country=sorted(ROOT.glob('learn-hindi-from-*/index.html'));world=sorted(ROOT.glob('world-languages/*/index.html'))
worksheets=sorted(p for p in ROOT.glob('learn/*/practice/worksheets/index.html') if p.parts[-4]!='hindi')
assert (len(country),len(world),len(worksheets))==(196,194,9)
assert len(country)+len(world)+len(worksheets)+1==400
for p in country:
    s=p.read_text();assert s.count('A realistic first month from')==1,p
    section=re.search(r'<h2>A realistic first month from [^<]+</h2>\s*(<ol>.*?</ol>)',s,re.S).group(1)
    assert section.count('<li>')==4 and 'month is a suggestion, not a fluency promise' in section,p
    assert 'accent that never' not in section and 'sound before script' not in section,p
    for link in ['../toolbox/hindi-alphabet/','../learn/hindi/practice/worksheets/#original-worksheets','../learn/hindi-sentence-structure/']:
        assert 'href="'+link+'"' in section,p
        path=urlsplit(urljoin('https://ekguru.shop/'+p.parent.relative_to(ROOT).as_posix()+'/',link)).path
        assert (ROOT/path.lstrip('/')/'index.html').is_file(),(p,link)
    t=Page();t.feed(s);assert t.canonical==['https://ekguru.shop/'+p.parent.relative_to(ROOT).as_posix()+'/'],p
for p in world+[ROOT/'world-languages/index.html']:
    s=p.read_text();assert s.count(note)==1,p
    if p != ROOT/'world-languages/index.html':
        heading=re.search(r'<h1>Languages of (.*?)</h1>',s).group(1)
        expected=html.escape(mod['inventory_lede'](html.unescape(heading)),quote=True)
        assert f'<p class="lede">{expected}</p>' in s,p
        assert s.count("<span>Official or national (preliminary)</span>")==1,p
        assert "<span>Official</span>" not in s,p
    assert s.index(note)>s.index('<h1>') and s.index(note)<s.index('<h2>'),p
    assert 'language codes are verified against SIL' not in s,p
    t=Page();t.feed(s);assert t.canonical==['https://ekguru.shop/'+p.parent.relative_to(ROOT).as_posix()+'/'],p
for p in worksheets:
    s=p.read_text();t=Page();t.feed(s)
    assert t.ids['w-sheet']==1 and t.ids['ws-app']==1,p
    assert not any(n>1 for n in t.ids.values()),p
    assert '<!-- ekguru:static-sheet -->\n<!-- ekguru:sample-sheet -->' in s,p
    assert 'With JavaScript enabled' in s and 'otherwise print this sample.' in s,p
    fallback=s[s.index('<!-- ekguru:static-sheet -->'):re.search(r'<h2(?: id="sb-s2")?>How the ',s).start()]
    assert 'lang="' in fallback and not re.search(r'<div lang="',fallback),p
    out,kind=printer['mark']('./'+p.relative_to(ROOT).as_posix(),s)
    assert kind=='worksheet builder' and out==s,p
    # A freshly generated page with no baked sample must not acquire two.
    opening=re.search(r'<div id="ws-app"[^>]*>',s)
    end=re.search(r'<h2(?: id="sb-s2")?>How the ',s[opening.end():]).start()+opening.end()
    fresh=s[:opening.end()]+'</div>\n  '+s[end:]
    created,_=printer['mark']('./'+p.relative_to(ROOT).as_posix(),fresh)
    assert created.count('id="w-sheet"')==1,p
    assert printer['mark']('./'+p.relative_to(ROOT).as_posix(),created)[0]==created,p
assert 'accent that never' not in (ROOT/'tools/templates/country-funnel-base.tmpl').read_text()
print('PASS 400 pages: 196 study routines, 195 inventory notices, 9 single printable worksheet fallbacks')
