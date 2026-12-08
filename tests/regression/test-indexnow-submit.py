#!/usr/bin/env python3
"""Offline IndexNow validation and explicit send safety; never contacts engines."""
import json
import os
import runpy
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
m = runpy.run_path(str(ROOT / 'tools/indexnow-submit.py'))
valid = ['https://ekguru.shop/world-languages/australia/', 'https://ekguru.shop/learn/hindi/']
assert m['validate_local'](valid) == valid
for urls in ([], [valid[0]] * 2, ['http://ekguru.shop/'],
             ['https://evil.example/'], ['https://ekguru.shop.evil.example/'],
             ['https://ekguru.shop/learn/hindi/?x=1'],
             ['https://ekguru.shop/learn/hindi/#example'],
             ['https://ekguru.shop/learn/%68indi/'],
             ['https://ekguru.shop/learn/../hindi/'],
             ['https://ekguru.shop/learn/hindi/practice/worksheets/print/'],
             ['https://ekguru.shop/tools/'], [valid[0]] * 101):
    try: m['validate_local'](urls)
    except ValueError: pass
    else: raise AssertionError(f'must reject {urls[:2]}')

seen = []
def fetch(url):
    seen.append(url)
    if url.endswith('/robots.txt'): return {'Content-Type':'text/plain'}, 'User-agent: *\nAllow: /\n'
    if url == m['KEY_URL']: return {'Content-Type':'text/plain'}, m['KEY']
    return {'Content-Type':'text/html'}, f'<html><head><link rel="canonical" href="{url}"><meta name="robots" content="index, follow"></head><body>OK</body></html>'
def sender(payload):
    assert payload['host'] == 'ekguru.shop' and payload['keyLocation'] == m['KEY_URL']
    assert payload['urlList'] == valid
    return 202
assert m['submit'](valid, fetch, sender) == 202
assert seen == [m['SITE'] + '/robots.txt', m['KEY_URL'], *valid]

def bad_key(url):
    if url.endswith('/robots.txt'): return {'Content-Type':'text/plain'}, 'User-agent: *\nAllow: /\n'
    return {}, 'incorrect key'
def noindex(url):
    if url.endswith('/robots.txt'): return {'Content-Type':'text/plain'}, 'User-agent: *\nAllow: /\n'
    if url == m['KEY_URL']: return {}, m['KEY']
    return {'Content-Type':'text/html', 'X-Robots-Tag':'noindex'}, f'<head><link rel="canonical" href="{url}"></head>'
def wrong_canonical(url):
    if url.endswith('/robots.txt'): return {'Content-Type':'text/plain'}, 'User-agent: *\nAllow: /\n'
    if url == m['KEY_URL']: return {}, m['KEY']
    return {'Content-Type':'text/html'}, '<head><link rel="canonical" href="https://ekguru.shop/"></head>'
def post_never(_): raise AssertionError('must never post')
def blocked(url): return {'Content-Type':'text/plain'}, 'User-agent: Bingbot\nDisallow: /\n'
for f in (bad_key, noindex, wrong_canonical, blocked):
    try: m['submit'](valid, f, post_never)
    except ValueError: pass
    else: raise AssertionError('live failure must block submission')
for status in (400,403,422,429,500):
    try: m['submit'](valid, fetch, lambda payload:status)
    except ValueError: pass
    else: raise AssertionError(f'HTTP {status} cannot be accepted')
assert m['submit'](valid, fetch, lambda payload:200) == 200
with tempfile.TemporaryDirectory() as tmp:
    source=Path(tmp)/'urls.txt';source.write_text('\n'.join(valid)+'\n')
    dry=subprocess.run([sys.executable, str(ROOT/'tools/indexnow-submit.py'), '--input',str(source)],capture_output=True,text=True,check=True)
    assert 'No network request sent' in dry.stdout
    env=dict(os.environ);env.pop('INDEXNOW_CONFIRM',None)
    send=subprocess.run([sys.executable, str(ROOT/'tools/indexnow-submit.py'), '--input',str(source),'--send'],capture_output=True,text=True,env=env)
    assert send.returncode != 0 and 'INDEXNOW_CONFIRM=SEND' in send.stderr
workflow=(ROOT/'.github/workflows/indexnow.yml').read_text()
assert 'workflow_dispatch:' in workflow and 'refs/heads/main' in workflow and 'test "$CONFIRM" = \'SEND\'' in workflow
assert 'cron:' not in workflow and 'REQUEST_URLS: ${{ inputs.urls }}' in workflow
admin=(ROOT/'admin.html').read_text()
assert 'every push submits automatically' not in admin and 'https://api.indexnow.org/indexnow' not in admin
assert 'does not prove a submission was sent or accepted' in admin
assert 'id="tab-seo"' in admin and 'id="seoRun"' in admin
print('PASS IndexNow offline preflight, explicit approval, HTTP failures and no false admin success')
