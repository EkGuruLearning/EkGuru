# Issue #91 — Admin authorization boundary audit

**Scope:** the public admin surface (`admin.html` + `js/gate.js` + `js/admin-*.js`),
the public deploy set (`tools/build-public-dist.py`), the service worker / cache
rules, browser storage, every reachable admin data path, and the Google Sheets /
Apps Script integration contracts.

**Branch:** `arena/111c0f9f-ekguru` (isolated session branch, base
`dad785f495330759d3f7d20e672d266d4aae1107` of `arena/61aa2bc9-ekguru`).
**Date:** 2026-11-30. **No merge, no deploy, no credential exposure, no database change.**

This is an evidence-based audit. Every claim below is checkable against a file
in this checkout. Nothing is asserted that the source does not show.

---

## 1. How the site is actually deployed (the fact behind everything)

- The site is a **static** site on **GitHub Pages** (`ekguru.shop`, `CNAME`).
  There is no application server between a visitor and the files.
- Since 17 Nov 2026, `.github/workflows/pages.yml` publishes **only** the folder
  produced by `tools/build-public-dist.py` (`_site/`). That script copies every
  file that is not on a denylist.
- The production **backend** is a Google Apps Script Web App
  (`apps-script/Unified.gs`), reached at a single `/exec` URL configured in
  `js/site-config.js` (`feed.url` / `intake.url`). It is the only thing that
  reads the Google Sheet.
- `server/` (Node) is **local dev / preview / sandbox mock only** — it is on the
  private denylist and is never deployed. It mocks Razorpay and support.

Consequence: **anything in the public deploy set is downloadable by URL.** No
`noindex`, hidden DOM, or browser storage changes that. This is the premise the
rest of the audit rests on.

## 2. The current admin surface

| Artefact | Role | Publicly deployed today? |
|---|---|---|
| `admin.html` (319 KB) | Bookings / mail / site-health dashboard, 17 tabs | **Yes** — copied verbatim |
| `js/gate.js` | Client-side SHA-256 passcode gate | **Yes** |
| `js/admin-stats.js` | Build-time generated stats (`window.EKGURU_ADMIN_STATS`) | **Yes** |
| `js/admin-repo.js` | Read-only static "repository" layer | **Yes** |
| `js/admin-ownership.js` | Copy-index fingerprint panel | **Yes** |
| `js/admin-learn-ops.js` | Learn-ops tab (paths, tools, quality) | **Yes** |
| `js/site-config.js` | Carries `admin.passcodeHash` | **Yes** |

`admin.html` is `noindex,nofollow,noarchive`, `Disallow: /admin.html` in
`robots.txt`, and excluded from AdSense and the page inventory. None of that is
authorization — it is discoverability control.

## 3. Findings

### F-01 — The passcode gate is client-side and is not an authorization boundary
`js/gate.js` hashes a passcode with `crypto.subtle.digest("SHA-256", SALT + text)`
and compares to `admin.passcodeHash` in `js/site-config.js`. The comparison, the
lockout counter, and the "unlocked" flag (`sessionStorage["ekguru_admin_ok"]`)
all live in the browser.

- The **hash is in the public deploy set** (`js/site-config.js` is copied
  verbatim). Anyone can download it and brute-force a weak passcode offline.
- The **unlock flag is `sessionStorage`** — trivially set by any script on the
  page or by hand in DevTools.
- The gate's own header comment is honest that it is "a lock on the door, not a
  vault." Issue #91 requires that we stop treating it as staff authorization.

**Severity:** High (as an authorization control; the gate is a UX convenience).

### F-02 — Sensitive administration is in the public deploy set
`admin.html` and `js/admin-*.js` are copied to `_site/` and served at
`/admin.html`, `/js/admin-stats.js`, `/js/admin-repo.js`, `/js/admin-ownership.js`,
`/js/admin-learn-ops.js`. The dashboard renders booking data, mail routing,
relay/API-key controls and a release ladder. The data it shows is mostly
build-time / browser-local, but the surface itself is administrative and must not
be public.

**Severity:** High.

### F-03 — Bookings are browser-local, which is not durable and not secure
`admin.html` stores booking records in `localStorage` (`ekguru_payments`,
booking rows). The page is explicit that this is per-browser. It is not a
server-side record and cannot be an authorization target. Any "archive" tab that
reads a FormSubmit key is a separate, key-gated read of a third-party archive —
the key is pasted into the browser and stored in `localStorage`.

**Severity:** Medium (data-durability and secret-handling, not authorization).

### F-04 — Incomplete / unwired functionality
- `js/admin-repo.js` is explicitly read-only and returns
  `{ available: false, requires: "…" }` for anything needing a backend. There is
  **no write path** — "save" is not implemented because there is nowhere to save.
- `tools/make-requirements.py` records several admin features as `PARTIAL` /
  `DEFERRED`: tutor add (`addtutor` referenced, not built), review moderation
  deferred, booking-ops UI deferred, sheet-driven content with no write path.
- `js/admin-learn-ops.js` "disable" control records a decision in the browser
  audit log only; it does not change the live site.

These are honest gaps, not fabricated successes. They need a **separately
approved backend integration**; this branch does not invent one.

### F-05 — Duplicate / overlapping surfaces
- `admin.html` "SEO monitor" and "Live health" tabs both run live checks with
  overlapping wording (documented in the file as a real duplication in
  *wording*, not ids).
- `dashboard.html` (student) and `tutor-dashboard.html` (tutor) are separate,
  Firebase-authenticated surfaces. The admin surface is the only one still on the
  client-side passcode model.

### F-06 — Service worker / cache rules
`sw.js` (23 KB) precaches and serves offline copies. It is on the public set.
Relevant checks exist: `tests/regression/test-hindi-learning-features.py`
asserts `sw.js` refuses admin/private pages, and
`tests/regression/test-learning-worker.mjs` asserts private/credentialed/blob
pins are refused. The SW must not cache the admin surface once it is removed from
the public set; because the admin surface is removed from the deploy set, its
precache entries must not reference it. The SW precache list is validated by
`build-public-dist.py --check`.

### F-07 — Google Sheets / Apps Script integration
- The public read path is `apps-script/Unified.gs` (`/exec`). `readTab_` strips
  `FEED_PRIVATE_EXACT` (`email`, `notification_email`, `contact_email`,
  `booking_id`, …) and `FEED_PRIVATE_PATTERN` (phone/mobile/password/secret/
  token/aadhaar/bank/upi/…) before the browser sees a row. Verified by
  `test-public-surface.mjs`.
- The only authenticated Apps Script action is `adminPing_` (`?action=ping&token=…`),
  compared against `EK_ADMIN_TOKEN` from **Script Properties**, never hard-coded.
  It is a pong, not a data read.
- There is **no server-enforced admin data path** on the Apps Script side today.
  Admin data would need a token-gated read endpoint plus reconciliation — see
  Phase 4.
- Workbook schemas are preserved; this branch changes no sheet, cell or formula.

### F-08 — Existing real authentication (the pattern to follow)
`js/student/` implements **real** Google sign-in: `js/student/auth.js`
(`signInWithPopup` + `GoogleAuthProvider`), `js/student/api.js` (only
`/v1/auth/session` and `/v1/auth/logout`, every call carrying a Firebase bearer
token, response validated against an approved shape), and `js/platform.js`
wires it into the platform pages. `tests/regression/test-platform-contract.mjs`
guards this contract. This is the approved pattern; the admin surface should
follow it, server-side.

## 4. Decisions taken for this branch

1. **Remove the admin surface from the public deploy set.** `admin.html`,
   `js/gate.js` and `js/admin-*.js` stay in the repository as historical source
   (and because `test-platform-contract.mjs` — owned by PR #90 — reads them),
   but `tools/build-public-dist.py` no longer copies them to `_site/`.
2. **Replace the public `/admin.html` with a safe, generated, `noindex`
   unavailable shell** so anyone who reaches the URL gets an honest "not
   available here" page instead of the dashboard.
3. **Remove the admin passcode hash from the public config.** `js/site-config.js`
   no longer carries `admin.passcodeHash`; staff credentials belong to the
   private admin host, never the public deploy set.
4. **Build a new private admin application** (`admin/`) with a real
   server-enforced authorization boundary (Phase 2/3): Google sign-in, RBAC,
   server-side session validation, honest states, no fabricated data.
5. **Prepare Google Sheets synchronization** (Phase 4) with retry,
   reconciliation and failure handling, all behind the authenticated boundary.
6. **Add security regression tests** and run the public-deploy + offline suites
   (Phase 5). Open a draft PR; no merge, no deploy.

## 5. What this branch does NOT do

- It does not modify PR #90's session-isolation files (`js/platform.js`,
  `tests/regression/test-platform-contract.mjs`).
- It does not touch existing Hindi course content.
- It does not modify the private backend implementation (`apps-script/`,
  `server/`) beyond adding new, clearly-marked private template files under
  `admin/server/`.
- It does not invent a public admin endpoint, publish a private API contract,
  expose credentials, deploy, merge, or change the database/Sheet.
