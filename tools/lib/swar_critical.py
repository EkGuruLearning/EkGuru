"""First-paint stylesheet subsets for the first Hindi Foundation lesson only."""
from hashlib import sha256
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
STYLES = (('swar-critical', 'css/style.min.css'),
          ('swar-storybook-critical', 'css/storybook.css'))


def details(marker, source):
    prefix = '../../../../'
    start = '<!-- ekguru:' + marker + ':start -->'
    end = '<!-- ekguru:' + marker + ':end -->'
    link = '<link rel="stylesheet" href="' + prefix + source + '">'
    subset = (ROOT / ('css/' + marker + '.css')).read_text(encoding='utf-8').strip()
    digest = sha256((ROOT / source).read_bytes()).hexdigest()
    if not subset.startswith('/* Source SHA-256: ' + digest + ';') or '</style' in subset.lower():
        raise ValueError(marker + ' is stale or unsafe; regenerate it first')
    block = (start + '\n<style id="' + marker + '">' + subset + '</style>\n'
             '<link rel="preload" href="' + prefix + source + '" as="style" '
             'onload="this.onload=null;this.rel=\'stylesheet\'">\n'
             '<noscript>' + link + '</noscript>\n' + end)
    return start, end, link, block


def apply(html):
    for marker, source in STYLES:
        start, end, link, block = details(marker, source)
        if start in html or end in html:
            if html.count(start) != 1 or html.count(end) != 1:
                raise ValueError('Expected one complete ' + marker + ' block')
            html, count = re.subn(re.escape(start) + r'.*?' + re.escape(end), lambda _: block, html, flags=re.S)
            if count != 1:
                raise ValueError(marker + ' block markers out of order')
        else:
            if html.count(link) != 1:
                raise ValueError('Expected one ' + source + ' stylesheet link')
            html = html.replace(link, block, 1)
    return html
