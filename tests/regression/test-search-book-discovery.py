#!/usr/bin/env python3
"""Check the homepage search snippet and honest Hindi book discovery path."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[2]

class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.meta, self.scripts, self.links, self.text = {}, [], [], []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'meta':
            key = attrs.get('name') or attrs.get('property')
            if key: self.meta[key] = attrs.get('content', '')
        if tag == 'script' and attrs.get('src'):
            self.scripts.append(urlsplit(urljoin('https://ekguru.shop/', attrs['src'])).path)
        if tag == 'a' and attrs.get('href'): self.links.append(attrs['href'])
    def handle_data(self, data): self.text.append(data)

home = Page()
home.feed((ROOT / 'index.html').read_text(encoding='utf-8'))
desc = home.meta['description']
assert 'Hindi tutor' in desc and 'free lessons' in desc
assert desc == home.meta['og:description'] == home.meta['twitter:description']
assert Counter(home.scripts)['/js/global-srs.js'] == 1
assert '/js/course-player.js' not in home.scripts
for path in ('js/i18n.js', 'js/seo.js'):
    assert desc in (ROOT / path).read_text(encoding='utf-8')

hub = Page()
hub.feed((ROOT / 'learn/hindi/index.html').read_text(encoding='utf-8'))
assert all(href in hub.links for href in ('beginner/', '../../materials/', '../../books/#free-hindi-book'))
assert not any(path.endswith('/js/course-player.js') for path in hub.scripts)
for path in ('materials/index.html', 'contact/index.html', 'find-tutors.html', 'tutor/sushila-g/index.html'):
    text = (ROOT / path).read_text(encoding='utf-8')
    assert 'data-course-player' not in text and 'js/course-player.js' not in text, path
assert 'data-course-player' in (ROOT / 'courses/index.html').read_text(encoding='utf-8')
assert 'js/course-player.js' in (ROOT / 'courses/index.html').read_text(encoding='utf-8')
assert 'Book requests and any available paid checkout are on the Books page.' in ' '.join(hub.text)
print('PASS homepage metadata, single SRS script, and honest Hindi book discovery links')
