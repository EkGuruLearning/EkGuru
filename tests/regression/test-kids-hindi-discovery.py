#!/usr/bin/env python3
"""Guard truthful kids-book and independent Hindi lesson-note discovery."""
from pathlib import Path
from html.parser import HTMLParser
import json
import re
import runpy
import sys
from urllib.parse import urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[2]
class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta, self.ids, self.links = {}, [], []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'meta':
            key = a.get('name') or a.get('property')
            if key: self.meta[key] = a.get('content', '')
        if 'id' in a: self.ids.append(a['id'])
        if tag == 'a' and a.get('href'): self.links.append(a['href'])

def read_page(path):
    raw = (ROOT / path).read_text(encoding='utf-8')
    page = Page(); page.feed(raw)
    return raw, page

kids_path = 'ask/hindi-for-kids-how-to-start/index.html'
kids, kp = read_page(kids_path)
assert kp.meta['description'] == kp.meta['og:description'] == kp.meta['twitter:description']
assert 'children’s Hindi books' in kp.meta['description']
assert 'name="robots"' in kids and 'index, follow' in kp.meta['robots']
assert 'data-eg-static-toc' in kids and 'data-eg-static-toc open' not in kids
for fragment in ('everyday-words', 'playful-lessons', 'books-and-support', 'next-step'):
    assert kp.ids.count(fragment) == 1 and '#' + fragment in kp.links
assert '../../books/#free-hindi-book' in kp.links and '../../books/#book-requests' in kp.links and '../../materials/' in kp.links
assert 'this page does not process orders.' in kids
assert 'get confused by adults switching' not in kids
assert 'data-course-player' not in kids and 'js/course-player.js' not in kids
# The primary answer in both JSON-LD nodes must match the visible answer.
raw_json = re.search(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', kids, re.S).group(1)
graph = json.loads(raw_json)['@graph']
answer = re.search(r'<div class="answer">(.*?)</div>', kids, re.S).group(1)
for node in graph:
    if node.get('@type') == 'QAPage': assert node['mainEntity']['acceptedAnswer']['text'] == answer
    if node.get('@type') == 'FAQPage': assert node['mainEntity'][0]['acceptedAnswer']['text'] == answer

comparison, cp = read_page('ask/is-italki-or-preply-better-for-hindi/index.html')
assert cp.meta['description'] == cp.meta['og:description'] == cp.meta['twitter:description']
assert 'Preply' in cp.meta['description'] and 'Hindi lesson notes' in cp.meta['description']
for fragment in ('comparing-platforms', 'teaching-notes', 'choosing-a-tutor', 'practise-with-a-teacher'):
    assert cp.ids.count(fragment) == 1 and '#' + fragment in cp.links
assert 'data-eg-static-toc' in comparison and 'data-eg-static-toc open' not in comparison
preply_builder = runpy.run_path(str(ROOT / 'tools/build-preply-question-critical.py'))
assert comparison.count(preply_builder['START']) == comparison.count(preply_builder['END']) == 1
preply_block = preply_builder['critical_block']()
assert preply_block in comparison and '<noscript>' + preply_builder['LINK'] + '</noscript>' in preply_block
assert 'not official Preply materials' in comparison and 'an endorsement by Preply' in comparison
assert 'data-course-player' not in comparison and 'js/course-player.js' not in comparison
assert all(h in cp.links for h in ('../../hindi/greetings/', '../../materials/', '../../learn/hindi/'))
assert all(term in comparison for term in ('नमस्ते', 'आपका नाम क्या है?', 'मेरा नाम'))

hub, hp = read_page('learn/hindi/index.html')
assert '../../ask/hindi-for-kids-how-to-start/' in hp.links
assert '../../ask/is-italki-or-preply-better-for-hindi/#teaching-notes' in hp.links
assert 'Dedicated books for children and older adults are still to be developed' not in hub
for href in ('../../hindi/greetings/', '../../materials/', '../../learn/hindi/', '../../contact/', '../../toolbox/hindi-alphabet/'):
    path = urlsplit(urljoin('https://ekguru.shop/ask/hindi-for-kids-how-to-start/', href)).path.lstrip('/')
    assert (ROOT / path / 'index.html').is_file(), href

builder = runpy.run_path(str(ROOT / 'tools/build-kids-question-critical.py'))
assert kids.count(builder['START']) == kids.count(builder['END']) == 1
block = builder['critical_block']()
assert block in kids and '<noscript>' + builder['LINK'] + '</noscript>' in block
print('PASS kids book discovery, truthful tutor notes, schema, links, static TOC and first-paint fallback')
