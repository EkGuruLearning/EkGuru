#!/usr/bin/env python3
"""Check published discovery hints, not external indexing or real bot access."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.robotparser import RobotFileParser
import runpy

ROOT = Path(__file__).resolve().parents[2]
robots = (ROOT / 'robots.txt').read_text()
rp = RobotFileParser()
rp.parse(robots.splitlines())
for bot in ('Googlebot', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User',
            'Claude-SearchBot', 'Claude-User', 'PerplexityBot'):
    assert rp.can_fetch(bot, 'https://ekguru.shop/learn/hindi/practice/worksheets/'), bot
    assert not rp.can_fetch(bot, 'https://ekguru.shop/admin.html'), bot
    assert not rp.can_fetch(bot, 'https://ekguru.shop/tools/'), bot
    assert not rp.can_fetch(bot, 'https://ekguru.shop/search/'), bot
assert 'Sitemap: https://ekguru.shop/sitemap-index.xml' in robots
# Explicit current training permissions are unchanged; no claim that these are
# a substitute for the terms, permission, a WAF audit, or copyright consent.
for bot in ('GPTBot', 'ClaudeBot', 'Google-Extended'):
    assert rp.can_fetch(bot, 'https://ekguru.shop/learn/hindi/'), bot

short = (ROOT / 'llms.txt').read_text()
full = (ROOT / 'llms-full.txt').read_text()
assert (ROOT / '.well-known/llms.txt').read_text() == short
builder = runpy.run_path(str(ROOT / 'tools/build-seo-aeo-geo.py'))
assert full == builder['build_llms_full'](short)
for text in (short, full):
    for required in ('https://ekguru.shop/learn/hindi/',
                     'https://ekguru.shop/learn/hindi/practice/worksheets/',
                     'https://ekguru.shop/materials/hindi-teaching-resources/',
                     'https://ekguru.shop/terms/',
                     'https://ekguru.shop/editorial-policy/',
                     'no native-speaker review has been recorded',
                     'Tutor profiles and photographs have separate rights'):
        assert required in text, required
    for unsupported in ('0 Free Self-Paced Language Courses', 'no cookies',
                        'source-checked answers', 'complete CEFR A1–C2',
                        'Verified Platform Facts'):
        assert unsupported not in text, unsupported
assert 'intentionally noindex' in full

class Head(HTMLParser):
    def __init__(self, content):
        super().__init__(); self.robots=[]; self.canonical=[]; self.feed(content.split('</head>',1)[0])
    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        if tag == 'meta' and attrs.get('name','').lower() == 'robots': self.robots.append(attrs.get('content','').lower())
        if tag == 'link' and 'canonical' in attrs.get('rel','').split(): self.canonical.append(attrs.get('href'))

for rel in ('learn/hindi/index.html', 'learn/hindi/beginner/index.html',
            'learn/hindi/practice/worksheets/index.html',
            'materials/hindi-teaching-resources/index.html'):
    p = Head((ROOT / rel).read_text())
    assert p.canonical == ['https://ekguru.shop/' + rel[:-10]], (rel, p.canonical)
    assert all('noindex' not in r for r in p.robots), (rel, p.robots)
print('PASS robot permissions, privacy restrictions, learning references, review disclosures and intentional noindex')
