# Lesson-reader navigation rail

Level readers can have 65 or more steps. Previously their 44px navigation dots wrapped into many rows on laptop-sized screens; the sticky rail could cover much of the lesson and failed the existing J6 browser journey. The dots now form a horizontally scrollable row at every viewport width. The visible scrollbar and full-size keyboard-focusable buttons remain available; the existing reader keeps the current dot in view and preserves step-by-step and whole-lesson modes.

Local Chromium tests in `tests/e2e/test-book-rail-browser.mjs` cover four viewports, 65 steps, header clearance, no document-wide horizontal overflow, focus/keyboard activation of the final dot, Next and Whole lesson. The rail measured about 132–136px in those runs. The existing J6 GitHub Actions journey will provide an independent check after the change; do not claim it passed before it runs. This change does not address the separate owner indexing-freeze CI failure and is not a PageSpeed or traffic claim.

Run against a local preview with `CHROME_PATH=/path/to/chromium node tests/e2e/test-book-rail-browser.mjs`. The CSS is the source (`css/book-mode.css`); no unrelated bundle rebuild is required.
