"""Page-scoped first-paint CSS for the learning index."""
from hashlib import sha256
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
START = '<!-- ekguru:learn-index-critical:start -->'
END = '<!-- ekguru:learn-index-critical:end -->'
LINK = '<link href="../css/style.min.css" rel="stylesheet"/>'


def critical_block():
    subset = (ROOT / 'css/learn-index-critical.css').read_text(encoding='utf-8').strip()
    digest = sha256((ROOT / 'css/style.min.css').read_bytes()).hexdigest()
    if not subset.startswith('/* Source SHA-256: ' + digest + ';') or '</style' in subset.lower():
        raise ValueError('Learn index critical CSS is stale or unsafe; regenerate it first')
    return (START + '\n<style id="learn-index-critical">' + subset + '</style>\n'
            '<link href="../css/style.min.css" rel="preload" as="style" '
            'onload="this.onload=null;this.rel=\'stylesheet\'"/>\n'
            '<noscript>' + LINK + '</noscript>\n' + END)


def apply(html):
    block = critical_block()
    if START in html or END in html:
        if html.count(START) != 1 or html.count(END) != 1:
            raise ValueError('Expected exactly one complete learn index critical block')
        updated, count = re.subn(re.escape(START) + r'.*?' + re.escape(END), lambda _: block, html, flags=re.S)
        if count != 1:
            raise ValueError('Learn index critical markers out of order')
        return updated
    if html.count(LINK) != 1:
        raise ValueError('Expected exactly one learn index stylesheet link')
    return html.replace(LINK, block, 1)
