# Country directory link repair

The published course-by-country directory exposes only relationships passing its reviewed, sourced publication rules. Country visual captions and the world-language inventory next steps previously linked to country fragment IDs that were not present for many countries. The inventory text also described every relationship as a one-to-one tutor offering and promised a free first lesson without supporting evidence.

Links now use the directory builder's own eligibility rules: an existing country card is linked directly, otherwise the text clearly offers the general published-country list. Inventory next steps no longer assert unverified tutor availability or free first lessons. No indexing, canonical, course publication or editorial review state was changed; the preliminary research notices remain.

`tests/regression/test-country-directory-links.py` checks all public HTML links to this directory against its real static IDs and keeps the 194 inventory blocks aligned with their generator. `tests/e2e/test-country-directory-links.mjs` checks clicks to sourced and fallback targets with JavaScript enabled and disabled. This is internal-link work, not external backlinks, ranking, real production crawl data, or a guarantee of course availability in any location.
