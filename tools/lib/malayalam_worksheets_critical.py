"""First-paint subsets for the Malayalam worksheet hub only."""
import re
from lib.swar_critical import details

STYLES = (('malayalam-worksheets-critical', 'css/style.min.css'),
          ('malayalam-worksheets-storybook-critical', 'css/storybook.css'))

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
