"""First-paint stylesheets for the existing beginner Hindi landing page."""
from hashlib import sha256
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
STYLES = (('beginner-critical', 'css/style.min.css'),
          ('beginner-storybook-critical', 'css/storybook.css'))


def apply(html):
    for marker, source in STYLES:
        start = '<!-- ekguru:' + marker + ':start -->'
        end = '<!-- ekguru:' + marker + ':end -->'
        href = '../../../' + source
        normal = '<link href="' + href + '" rel="stylesheet"/>'
        generated = '<link rel="stylesheet" href="' + href + '">'
        subset = (ROOT / ('css/' + marker + '.css')).read_text(encoding='utf-8').strip()
        digest = sha256((ROOT / source).read_bytes()).hexdigest()
        if not subset.startswith('/* Source SHA-256: ' + digest + ';') or '</style' in subset.lower():
            raise ValueError(marker + ' is stale or unsafe; regenerate it first')
        block = (start + '\n<style id="' + marker + '">' + subset + '</style>\n'
                 '<link href="' + href + '" rel="preload" as="style" '
                 'onload="this.onload=null;this.rel=\'stylesheet\'"/>\n'
                 '<noscript>' + normal + '</noscript>\n' + end)
        if start in html or end in html:
            if html.count(start) != 1 or html.count(end) != 1:
                raise ValueError('Expected one complete ' + marker + ' block')
            html, count = re.subn(re.escape(start) + r'.*?' + re.escape(end), lambda _: block, html, flags=re.S)
            if count != 1: raise ValueError(marker + ' markers out of order')
        else:
            matches = [link for link in (normal, generated) if link in html]
            if len(matches) != 1 or html.count(matches[0]) != 1:
                raise ValueError('Expected one ' + source + ' stylesheet link')
            html = html.replace(matches[0], block, 1)
    return html
