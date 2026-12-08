# Gujarati worksheets: first paint

The Gujarati worksheet hub has a static closed contents list with stable `#sb-s1`–`#sb-s3` targets. The generated key-word and device-progress strips appear after the worksheet, and space is reserved for the optional voice-status notice. Scoped, source-hash-checked first-paint CSS has full stylesheet fallbacks for visitors without JavaScript. The existing questions, answers, printable fallback, indexing and draft/review disclosure are retained; no native-speaker review is claimed.

Local mobile Lighthouse baseline: **88/100/100/100** (performance/accessibility/best practices/SEO), FCP/LCP 3.0 s, CLS 0, TBT 0. Two after samples: **99/100/100/100**, FCP/LCP 1.7 s, CLS 0, TBT 0. These are sandbox laboratory readings, not live Google PageSpeed Insights or field data, not all 100, and not evidence of traffic growth.

Regenerate with `CHROME_PATH=/path/to/chromium node tools/build-hindi-hub-critical.mjs --page gu-worksheets` and `--page gu-worksheets-storybook`, then apply `lib.gujarati_worksheets_critical.apply`. Check `python3 tests/regression/test-gujarati-worksheets-performance.py`, the nine worksheet and print tests, and `CHROME_PATH=/path/to/chromium node tests/e2e/test-hindi-hub-first-paint.mjs --page gu-worksheets`. Main's owner indexing-freeze CI issue remains unresolved; the previously failing J6 reader journey passed in PR 111.
