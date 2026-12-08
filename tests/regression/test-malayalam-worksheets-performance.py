#!/usr/bin/env python3
"""Stable first paint and navigation without changing worksheet content/review state."""
from pathlib import Path
from html.parser import HTMLParser
from collections import Counter
import sys
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'tools'))
from lib.malayalam_worksheets_critical import apply
class Page(HTMLParser):
 def __init__(self):super().__init__();self.ids=Counter();self.links=[];self.meta={}
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if a.get('id'):self.ids[a['id']]+=1
  if tag=='a':self.links.append(a.get('href'))
  if tag=='meta':self.meta[a.get('name')]=a.get('content')
s=(ROOT/'learn/malayalam/practice/worksheets/index.html').read_text();p=Page();p.feed(s)
assert apply(s)==s and s.count('data-eg-static-toc')==1 and s.count('data-eg-keys-anchor')==1
assert 'Draft: not yet reviewed by a native speaker.' in s and p.meta['robots'] == 'noindex, follow' and 'Research archive — this language track is not published.' in s and 'data-ad-class="RESEARCH_REQUIRED"' in s
for i in range(1,4):
 assert p.ids['sb-s'+str(i)]==1 and '#sb-s'+str(i) in p.links
assert p.ids['w-sheet']==1 and p.ids['ws-app']==1
assert s.index('data-eg-keys-anchor')>s.index('id="ws-app"') and s.index('class="sb-hint"')>s.index('id="ws-app"')
assert '/css/malayalam-worksheets.css' in s and 'data-print-target' in s
print('PASS Malayalam worksheet first paint, review state, anchors and printable fallback')
