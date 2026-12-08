#!/usr/bin/env python3
"""Manually notify IndexNow of a small set of changed, public canonical pages.

Dry-run is the default and performs only repository checks. Sending requires
--send plus INDEXNOW_CONFIRM=SEND, a live key check and live page validation.
There is no automatic retry. An accepted notification is not proof of indexing.
"""
from __future__ import annotations
import argparse
import json
import os
import re
import runpy
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.robotparser import RobotFileParser

ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://ekguru.shop'
ENDPOINT = 'https://api.indexnow.org/indexnow'
KEY = 'f28bc2b1708bb36cf11365b735f24f14'
KEY_URL = SITE + '/' + KEY + '.txt'
NS = '{http://www.sitemaps.org/schemas/sitemap/0.9}'
MAX_URLS = 100

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

OPENER = build_opener(NoRedirect())

class Head(HTMLParser):
    def __init__(self, body):
        super().__init__(convert_charrefs=True)
        self.canonicals = []
        self.robots = []
        self.feed(body.split('</head>', 1)[0])

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'link' and 'canonical' in attrs.get('rel', '').lower().split():
            self.canonicals.append(attrs.get('href', ''))
        if tag == 'meta' and attrs.get('name', '').lower() in ('robots', 'bingbot'):
            self.robots.append(attrs.get('content', '').lower())


def indexed_sitemap_urls():
    index = ET.parse(ROOT / 'sitemap-index.xml').getroot()
    if index.tag != NS + 'sitemapindex':
        raise ValueError('invalid sitemap index')
    urls = set()
    for node in index.findall(NS + 'sitemap/' + NS + 'loc'):
        loc = node.text or ''
        parsed = urlsplit(loc)
        if parsed.scheme != 'https' or parsed.netloc != 'ekguru.shop' or parsed.query or parsed.fragment:
            raise ValueError('invalid sitemap child host')
        name = parsed.path.lstrip('/')
        if not re.fullmatch(r'sitemap-[a-z0-9-]+\.xml', name):
            raise ValueError('invalid sitemap child path')
        root = ET.parse(ROOT / name).getroot()
        if root.tag != NS + 'urlset':
            raise ValueError('invalid sitemap child')
        urls.update((item.text or '').strip() for item in root.findall(NS + 'url/' + NS + 'loc'))
    return urls


def validate_local(urls):
    if not urls or len(urls) > MAX_URLS:
        raise ValueError(f'provide 1–{MAX_URLS} changed URLs')
    if len(set(urls)) != len(urls):
        raise ValueError('duplicate URL')
    valid = indexed_sitemap_urls()
    sitemap = runpy.run_path(str(ROOT / 'tools/build-sitemaps.py'))
    disallows = sitemap['generic_disallows']()
    for url in urls:
        parsed = urlsplit(url)
        if parsed.scheme != 'https' or parsed.netloc != 'ekguru.shop' or parsed.query or parsed.fragment:
            raise ValueError('only canonical https://ekguru.shop URLs without query or fragment are allowed')
        if not parsed.path.startswith('/') or '%' in parsed.path or '//' in parsed.path or any(p in ('.', '..') for p in parsed.path.split('/')):
            raise ValueError('invalid URL path')
        if url not in valid:
            raise ValueError(f'URL absent from indexed sitemap: {url}')
        ok, reason = sitemap['inspect_url'](url, disallows)
        if not ok:
            raise ValueError(f'URL not eligible: {url} ({reason})')
    if (ROOT / (KEY + '.txt')).read_text().strip() != KEY:
        raise ValueError('local IndexNow key file is missing or does not match')
    return urls


def get(url):
    # Never accept an externally supplied host or follow an HTTP redirect.
    if not url.startswith(SITE + '/'):
        raise ValueError('invalid live fetch host')
    req = Request(url, headers={'User-Agent': 'EkGuruIndexNowPreflight/1.0'})
    with OPENER.open(req, timeout=20) as res:
        if res.status != 200 or res.geturl() != url:
            raise ValueError(f'unexpected live response for {url}')
        data = res.read(2_000_001)
        if len(data) > 2_000_000:
            raise ValueError(f'live response too large: {url}')
        return dict(res.headers.items()), data.decode('utf-8', 'strict')


def validate_live(urls, fetch=get):
    headers, robots_body = fetch(SITE + '/robots.txt')
    headers = {k.lower(): v for k, v in headers.items()}
    if 'text/plain' not in headers.get('content-type', '').lower():
        raise ValueError('live robots.txt is not text/plain')
    robots = RobotFileParser()
    robots.parse(robots_body.splitlines())
    for url in [KEY_URL, *urls]:
        if not robots.can_fetch('Bingbot', url):
            raise ValueError(f'live robots.txt blocks Bingbot: {url}')
    headers, body = fetch(KEY_URL)
    if body.strip() != KEY:
        raise ValueError('live key file does not match')
    for url in urls:
        headers, body = fetch(url)
        headers = {k.lower(): v for k, v in headers.items()}
        if 'text/html' not in headers.get('content-type', '').lower():
            raise ValueError(f'live page is not HTML: {url}')
        page = Head(body)
        if page.canonicals != [url]:
            raise ValueError(f'live page is not self-canonical: {url}')
        if any(re.search(r'\bnoindex\b', v, re.I) for v in page.robots + [headers.get('x-robots-tag', '')]):
            raise ValueError(f'live page is noindex: {url}')


def post(payload):
    req = Request(ENDPOINT, data=json.dumps(payload).encode('utf-8'), method='POST',
                  headers={'Content-Type': 'application/json; charset=utf-8', 'User-Agent': 'EkGuruIndexNow/1.0'})
    with OPENER.open(req, timeout=30) as res:
        return res.status


def submit(urls, fetch=get, send=post):
    validate_local(urls)
    validate_live(urls, fetch)
    status = send({'host':'ekguru.shop', 'key':KEY, 'keyLocation':KEY_URL, 'urlList':urls})
    if status not in (200, 202):
        raise ValueError(f'IndexNow returned HTTP {status}')
    return status


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', required=True, help='UTF-8 file with one changed canonical URL per line')
    parser.add_argument('--send', action='store_true', help='send after local and live checks')
    args = parser.parse_args()
    try:
        urls = [line.strip() for line in Path(args.input).read_text(encoding='utf-8').splitlines() if line.strip()]
        validate_local(urls)
        if not args.send:
            print(f'DRY RUN: {len(urls)} URLs pass local checks. No network request sent.')
            return 0
        if os.environ.get('INDEXNOW_CONFIRM') != 'SEND':
            raise ValueError('set INDEXNOW_CONFIRM=SEND to authorize this submission')
        status = submit(urls)
        print(f'IndexNow HTTP {status}: {len(urls)} URLs received' + ('; key validation may be pending' if status == 202 else '') + '. Crawling and indexing are not guaranteed.')
        return 0
    except (OSError, ValueError, UnicodeError, ET.ParseError, HTTPError) as exc:
        print(f'IndexNow: no confirmed submission: {exc}', file=sys.stderr)
        return 1

if __name__ == '__main__':
    sys.exit(main())
