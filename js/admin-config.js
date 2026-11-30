/* =========================================================
   EkGuru — ADMIN CONFIG (PRIVATE — never deployed publicly)
   ---------------------------------------------------------
   This file holds the admin passcode HASH and is loaded ONLY by
   admin.html, which is itself excluded from the public deploy set
   (tools/build-public-dist.py). It is never served to ekguru.shop.

   WHY IT IS SEPARATE FROM js/site-config.js
   js/site-config.js is part of the PUBLIC deploy set — every browser
   can download it. A client-side passcode is a convenience, NOT
   authorization: anyone who can read the public config can read the
   hash and brute-force a weak passcode offline. Keeping the hash out
   of the public config removes that exposure entirely.

   The admin dashboard is excluded from the public site, so the only
   place this file is ever read is the owner's own machine, running
   admin.html from the repo. There is no server authorization yet, so
   the honest public surface for /admin.html is "not available" (404).

   HOW TO SET / CHANGE THE PASSCODE
   1. Open admin.html locally. With no hash set it offers to create one.
   2. Type a long phrase; it prints:  admin: { passcodeHash: "…" }
   3. Paste that line into THIS file (js/admin-config.js), not into
      js/site-config.js.
   4. The phrase itself is never stored — only this salted SHA-256 hash.
   ========================================================= */
window.EKGURU_SITE = window.EKGURU_SITE || {};
window.EKGURU_SITE.admin = {
  /* Set 08/09/2026. SHA-256 of the phrase plus the fixed salt in
     js/gate.js ("EkGuru/admin/v1/"). The phrase is not recoverable
     from this hash. Losing the phrase means generating a new hash. */
  passcodeHash: "97b0fd238329af05c922b1d20fddf165d0173f96012db4a51d215b147e2d6b9b"
};
