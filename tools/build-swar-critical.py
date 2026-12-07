#!/usr/bin/env python3
"""Apply/check the first-paint bundle subset without rebuilding other lessons."""
import argparse
from pathlib import Path
from lib.swar_critical import apply

PAGE = Path(__file__).resolve().parents[1] / 'learn/hindi/foundation/swar/index.html'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--check', action='store_true')
args = parser.parse_args()
original = PAGE.read_text(encoding='utf-8')
updated = apply(original)
if args.check:
    if original != updated:
        raise SystemExit('Swar critical block is stale')
    print('PASS Swar critical CSS and full/no-JS stylesheet fallback')
elif original != updated:
    PAGE.write_text(updated, encoding='utf-8')
    print('Updated Swar critical CSS')
else:
    print('Swar critical CSS already current')
