# Malayalam worksheet research page

The Malayalam worksheet remains a research archive, `noindex, follow`, ad-ineligible, and not approved for publication or native-speaker review. Questions and answer text are unchanged. The page has a closed static contents list and stable `#sb-s1`–`#sb-s3` links; dynamically generated vocabulary and progress appear below the worksheet, and optional voice-status space is reserved. Source-hash-checked first-paint subsets retain full CSS fallbacks without JavaScript.

Local mobile Lighthouse before: **89/100/100/69** (performance/accessibility/best practices/SEO), FCP/LCP 3.0 s, CLS 0, TBT 0. Two after samples: **99/100/100/69**, FCP/LCP 1.7 s, CLS 0, TBT 0. SEO 69 reflects the intentionally preserved `noindex`; do not bypass the publication gate to raise a score. These are sandbox lab results, not live Google PageSpeed Insights or field data, evidence of traffic growth, or all-100 scores.

Generate subsets using `CHROME_PATH=/path/to/chromium node tools/build-hindi-hub-critical.mjs --page ml-worksheets` and `--page ml-worksheets-storybook`, then apply `lib.malayalam_worksheets_critical.apply`. Regression gates include the page integrity test, all nine worksheet builder and print tests, first-paint browser test, and `tools/quarantine-language-surfaces.py --check`. The owner indexing-freeze CI issue is separate and remains unresolved.
