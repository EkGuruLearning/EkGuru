#!/usr/bin/env python3
"""Apply the generated Sushila profile first-paint CSS without rebuilding other pages."""
from hashlib import sha256
from pathlib import Path
import argparse
import re

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / 'tutor/sushila-g/index.html'
START = '<!-- ekguru:sushila-profile-critical:start -->'
END = '<!-- ekguru:sushila-profile-critical:end -->'
LINK = '<link href="../../css/style.min.css" rel="stylesheet"/>'


def critical_block():
    css = (ROOT / 'css/sushila-profile-critical.css').read_text(encoding='utf-8').strip()
    digest = sha256((ROOT / 'css/style.min.css').read_bytes()).hexdigest()
    if not css.startswith('/* Source SHA-256: ' + digest + ';') or '</style' in css.lower():
        raise ValueError('Sushila profile critical CSS is stale or unsafe; regenerate it first.')
    return (START + '\n<style id="sushila-profile-critical">' + css + '</style>\n'
            '<link href="../../css/style.min.css" rel="preload" as="style" '
            'onload="this.onload=null;this.rel=\'stylesheet\'"/>\n'
            '<noscript>' + LINK + '</noscript>\n' + END)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    page = PAGE.read_text(encoding='utf-8')
    block = critical_block()
    if START in page or END in page:
        if page.count(START) != 1 or page.count(END) != 1:
            raise ValueError('Expected exactly one complete Sushila profile critical block')
        updated, n = re.subn(re.escape(START) + r'.*?' + re.escape(END), lambda _: block, page, flags=re.S)
        if n != 1:
            raise ValueError('Sushila profile critical block markers are out of order')
    else:
        if page.count(LINK) != 1:
            raise ValueError('Expected exactly one profile stylesheet link')
        updated = page.replace(LINK, block, 1)
    if args.check:
        if updated != page:
            raise SystemExit('Sushila profile critical block is stale')
        print('PASS Sushila profile critical CSS and full/no-JS fallback')
    else:
        if updated != page:
            PAGE.write_text(updated, encoding='utf-8')
        print('Sushila profile critical block is current')


if __name__ == '__main__':
    main()
