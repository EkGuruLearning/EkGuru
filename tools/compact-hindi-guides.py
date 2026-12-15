#!/usr/bin/env python3
"""Keep Hindi guide learning content intact; remove repetitive directory/promotional copy."""
from pathlib import Path
import re
import argparse

ROOT = Path(__file__).resolve().parents[1]
SLUGS = (
    "hindi-alphabet-for-beginners", "hindi-how-to-write-vowels", "hindi-how-to-write-consonants",
    "hindi-barakhadi", "write-your-name-in-hindi", "hindi-numbers-1-to-100",
    "how-to-say-hello-in-hindi", "aap-tum-tu-hindi", "hindi-phrases-for-travel",
    "hindi-sentence-structure", "hindi-verbs-present-past-future", "hindi-gender-masculine-feminine",
    "hindi-days-months-time", "hindi-family-words", "common-hindi-mistakes",
    "hindi-or-urdu-difference", "learn-hindi-from-bollywood", "learn-hindi-online-guide",
    "hindi-100-most-common-words", "hindi-speaking-practice-alone",
)
def compact(html):
    def tutor(m):
        block=m[0]
        heading=re.search(r'<h2([^>]*)>Practise this with a real teacher</h2>',block)
        if not heading:
            return block
        # Keep the existing tutor / guide / location hrefs and heading IDs.
        links=re.findall(r'<a\b[^>]*>.*?</a>',block,re.S)
        return ('<aside class="cta-box" aria-label="Next step">\n<h2'+heading[1]+
                '>वैकल्पिक शिक्षक सहायता · Tutor help</h2>\n'
                '<p>Optional: confirm the tutor’s current price and availability directly.</p>\n'
                '<p>'+' · '.join(links)+'</p>\n</aside>')
    html=re.sub(r'<aside class="cta-box" aria-label="Next step">[\s\S]*?</aside>',tutor,html)
    def related(m):
        block=m[0]
        if not re.search(r'<h2[^>]*>Every free guide</h2>',block):
            return block
        block=re.sub(r'(<h2[^>]*>)Every free guide(</h2>)',r'\1अन्य पाठ · Related guides\2',block)
        block=re.sub(r'<p class="muted">Each one stands alone[^<]*</p>\s*','',block)
        return re.sub(r'(</a>)<span>[^<]*</span>',r'\1',block)
    return re.sub(r'<div class="related">[\s\S]*?</ul>\s*</div>',related,html)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--check',action='store_true')
    args=ap.parse_args()
    changes=[]
    for slug in SLUGS:
        path=ROOT/'learn'/slug/'index.html'
        old=path.read_text(encoding='utf-8')
        new=compact(old)
        # Prove the targeted edit preserves links, audio, images, and heading IDs.
        for pattern in (r'href="[^"]+"',r'data-sb-say="[^"]+"',r'<img\b[^>]*>',r'\bid="[^"]+"'):
            if re.findall(pattern,old)!=re.findall(pattern,new):
                raise SystemExit(f'{slug}: preservation check failed: {pattern}')
        if new!=old:
            changes.append(slug)
            if not args.check:
                path.write_text(new,encoding='utf-8')
    print(f'Hindi guide cleanup: {len(changes)} changed / {len(SLUGS)} checked')
    if args.check and changes:
        raise SystemExit('Stale guide copy: '+', '.join(changes))
if __name__=='__main__':
    main()
