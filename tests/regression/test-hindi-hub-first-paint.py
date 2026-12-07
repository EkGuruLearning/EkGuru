#!/usr/bin/env python3
"""Guard the Hindi hub's generated first-paint CSS and full/no-JS fallback."""
from hashlib import sha256
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
css = (ROOT / 'css/hindi-hub-critical.css').read_text(encoding='utf-8').strip()
source_hash = sha256((ROOT / 'css/style.min.css').read_bytes()).hexdigest()
assert css.startswith('/* Source SHA-256: ' + source_hash + ';')
html = (ROOT / 'learn/hindi/index.html').read_text(encoding='utf-8')
start = '<!-- ekguru:hindi-hub-critical:start -->'
end = '<!-- ekguru:hindi-hub-critical:end -->'
assert html.count(start) == html.count(end) == 1
block = html.split(start, 1)[1].split(end, 1)[0]
assert '<style id="hindi-hub-critical">' + css + '</style>' in block
assert re.search(r'<link\b[^>]*rel="preload"[^>]*as="style"[^>]*onload=', block)
assert '<noscript><link href="../../css/style.min.css" rel="stylesheet"/></noscript>' in block
assert '</style' not in css.lower()
print('PASS Hindi hub first-paint CSS matches its bundle, full stylesheet and no-JS fallback')
