# Marathi worksheet first paint

The existing indexing and editorial review state are preserved; worksheet content is unchanged. A closed static contents list provides stable `#sb-s1`–`#sb-s3` links. Generated vocabulary and progress appear below the worksheet, and optional voice-status space is reserved. Source-hash-checked first-paint subsets retain full CSS fallbacks without JavaScript.

Local mobile Lighthouse before: **79/100/100/100** (performance/accessibility/best practices/SEO), FCP/LCP 3.3 s, CLS 0.16, TBT 0. Two after samples: **99/100/100/100**, FCP/LCP 1.7 s, CLS 0, TBT 0. These are sandbox lab results, not live Google PageSpeed Insights or field data, evidence of traffic growth, or all-100 scores. Native-speaker review remains unrecorded.

Generate subsets using `CHROME_PATH=/path/to/chromium node tools/build-hindi-hub-critical.mjs --page mr-worksheets` and `--page mr-worksheets-storybook`, then apply `lib.marathi_worksheets_critical.apply`. Regression gates include the page integrity test, all nine worksheet builder and print tests, first-paint browser test, and `tools/quarantine-language-surfaces.py --check`. The owner indexing-freeze CI issue is separate and remains unresolved.
