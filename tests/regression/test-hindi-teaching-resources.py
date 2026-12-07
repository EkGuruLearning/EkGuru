#!/usr/bin/env python3
"""Discovery, content and generation contracts for the Hindi resource pages."""
from pathlib import Path
from html.parser import HTMLParser
import json
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from lib.hindi_resources import WORKSHEETS, hub_block, worksheet_content
from lib.worksheets_critical import apply as apply_worksheet_critical

class Page(HTMLParser):
    def __init__(self, raw):
        super().__init__(); self.links = []; self.ids = []; self.feed(raw)
    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if 'id' in d: self.ids.append(d['id'])
        if tag == 'a' and 'href' in d: self.links.append(d['href'])

hub = (ROOT / 'learn/hindi/practice/worksheets/index.html').read_text()
tutor = (ROOT / 'materials/hindi-teaching-resources/index.html').read_text()
paper = (ROOT / 'learn/hindi/practice/worksheets/print/index.html').read_text()
bank = (ROOT / 'js/hindi-quiz-bank.js').read_text()
quiz, _ = json.JSONDecoder().raw_decode(bank[bank.index('{', bank.index('window.EKGURU_HINDI_QUIZ')):])
assert hub_block() in hub
assert worksheet_content(True) in paper
assert hub.count('id="w-sheet"') == 1
assert hub.count('data-eg-static-toc') == 1
assert apply_worksheet_critical(hub) == hub
assert 'once you know the letters you can read anything' not in hub
assert 'once you know the letters you can read anything' not in bank
for ident, _, _, qs, answers in WORKSHEETS:
    assert len(qs) == len(answers) >= 4
    assert ident in Page(hub).ids and ident in Page(paper).ids
for ident in ('lesson', 'read-aloud', 'pronunciation', 'checklist', 'homework'):
    assert ident in Page(tutor).ids
assert 'not official Preply content' in tutor and 'has not been independently reviewed' in tutor
assert 'href="https://ekguru.shop/materials/hindi-teaching-resources/"' in tutor
assert 'noindex, follow' in paper
for link in ('/learn/hindi/practice/worksheets/print/', '/materials/hindi-teaching-resources/', '/books/#free-hindi-book'):
    assert link in Page(hub).links
assert '/materials/hindi-teaching-resources/' in Page((ROOT / 'materials/index.html').read_text()).links
assert '../../materials/hindi-teaching-resources/' in Page((ROOT / 'ask/is-italki-or-preply-better-for-hindi/index.html').read_text()).links
for q in quiz['questions']:
    assert q['a'] in q['opts'] and len(q['opts']) == 4
assert 'https://ekguru.shop/materials/hindi-teaching-resources/' in (ROOT / 'sitemap-published.xml').read_text()
assert 'https://ekguru.shop/learn/hindi/practice/worksheets/print/' not in (ROOT / 'sitemap-published.xml').read_text()
subprocess.run([sys.executable, 'tools/build-hindi-resources.py', '--check'], cwd=ROOT, check=True)
print('PASS original Hindi worksheets, answer keys, printable view, teacher guide, links and quiz bank')
