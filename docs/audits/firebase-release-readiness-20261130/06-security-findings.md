# 06 — Security findings with severity

Scope: evidence available in this environment on 2026-11-30 (this checkout + executed probes).
No Firebase/Cloudflare/live-site inspection was possible (see `README.md` blocker) — findings that would
require those surfaces are recorded as OPEN-VERIFICATION items, not as passed checks.
Severity: Critical / High / Medium / Low / Info, with CVSS-less rationale.

---

## F-01 — Admin surface has no server-side authorization boundary — **High** (known, tracked)

- **Evidence (ACTUAL-LOCAL):** `GET /admin.html` → **HTTP 200** with no credentials on the local
  preview server; `server/api.js` contains no admin routes and no auth middleware on any route.
- **Evidence (SOURCE-ONLY):** protection is a client-side passcode (`js/gate.js`, SHA-256 compare in
  browser). The gate's own header states it is "NOT real security".
- **Impact:** anyone can fetch the admin page and its scripts; real staff actions must never be
  reachable through it. Whether actual staff data/actions are exposed depends on deployment membership —
  exactly what open issue #91 in this repository is scoped to determine.
- **Status:** pre-existing, **tracked by issue #91** (opened 2026-11-29). This audit does not duplicate
  or supersede that work; it records that the boundary is still absent at `7a7cd64`.
- **Recommendation:** treat #91 as the remediation owner; do not claim private-route protection until it
  merges.

## F-02 — CORS reflects any origin and serves `ACAO: *` — **Medium**

- **Evidence (ACTUAL-LOCAL):** `OPTIONS /api/payments/health` with `Origin: https://evil.example` →
  204 with `Access-Control-Allow-Origin: https://evil.example`; `GET` same origin → 200 with
  `Access-Control-Allow-Origin: *`.
- **Cause (SOURCE-ONLY):** `server/api.js:22-23` echoes the request Origin; fallback is `*`.
- **Impact:** any website can read responses from this API in a victim's browser. Today the API serves
  payment/support data; combined with credentials-sending requests this is a classic misconfiguration.
  Mitigating context: this is the **local/preview** server per `server/server.js` header; production
  behaviour of `api.ekguru.shop` is **NOT RUN** (unreachable) and may differ.
- **Remediation:** explicit origin allowlist (`ekguru.shop` + preview origin), no reflection; never
  combine `*` with `Access-Control-Allow-Credentials: true`. See CH-2.

## F-03 — Private build/tooling paths are world-readable on the static host — **Medium**

- **Evidence (ACTUAL-LOCAL):** `/admin.html` → 200 (see F-01). `robots.txt` has 3×
  `Disallow: /admin.html` — crawler policy only, not access control.
- **Evidence (SOURCE-ONLY):** `docs/PUBLIC-SURFACE.md` documents an owner-side Cloudflare WAF rule to
  block `/(tools|reports|docs|research|apps-script|server|csv|live-sheets|tests|src|.github)/` — whether
  that rule is active in production is **NOT RUN/NOT VERIFIED** (no Cloudflare access).
- **Impact:** source of build tools, test harnesses and historical reports is disclosed if the WAF rule
  is off; low direct exploitability, high reconnaissance value.
- **Remediation:** CH-3; verify with live probe matrix once egress exists.

## F-04 — Task-reported plaintext secrets in the maintenance Worker — **High (pending verification)**

- **Evidence:** task statement: "current Cloudflare Worker has unsafe plaintext bindings and lacks
  verified exact-source provenance." **Not verifiable here** (no Cloudflare access; source repo 403/404).
- **Impact if true:** any repo/CI/log reader obtains health token, Sheets sync token, possibly mail
  credentials → data-plane access without authentication.
- **Remediation:** `04-credential-rotation-dependency-plan.md` (staged, authorization-gated).
- **Status:** OPEN — verification blocked, not dismissed.

## F-05 — Service-account key material absent from this repo — **Info (positive)**

- **Evidence (ACTUAL-LOCAL):** pattern scan for `BEGIN PRIVATE KEY`, `AIza…`, `rzp_live_…` key material
  across the checkout → **0 hits**; integration gates 29–30 (6,842 files + 170 client JS) PASS.
- **Note:** Web3Forms/EmailJS keys in `js/site-config.js` are intentionally public and metered (documented
  in-file); Apps Script `/exec` URLs are deployment identifiers. Neither is rotation-grade secret material
  *in this repo* — but they must be checked against the Worker's bindings when access exists (C3).

## F-06 — No Firebase surface in this repository — **Info (scope-defining)**

- **Evidence:** `grep -ri firebase` (excluding `.git`) → **0 files**; no `firebase.json`/`.firebaserc`/
  `google-services.json`/wrangler config anywhere.
- **Impact on this audit:** every Firebase acceptance item is necessarily provider-side and BLOCKED;
  nothing in this repo can substitute for it. Conversely, no Firebase misconfiguration can be *introduced*
  from this checkout.

## F-07 — Missing security headers on the static site — **Low** (previously recorded)

- **Evidence:** `reports/security-audit.json` (2026-09-11) records absent HSTS/CSP/X-Frame-Options etc.,
  attributable to GitHub Pages header limits. Not re-tested here (no egress). Re-listed for completeness
  of the security register; no new action beyond what that report already prescribes (edge header
  injection via Cloudflare, owner-side).

## F-08 — Payment webhook signature enforcement — **Info (positive, verified)**

- **Evidence (ACTUAL-LOCAL):** webhook without signature → 400; integration suite gates 17–19 (invalid
  signature, valid signature, idempotent duplicate) PASS — 30/30 overall on 2026-11-30.
- **Scope caveat:** verifies the *local/preview* implementation and repo test suite; production endpoint
  behaviour NOT RUN.

---

### Severity summary

| ID | Severity | State |
|---|---|---|
| F-01 | High | Known, tracked (issue #91), not fixed at audited commit |
| F-02 | Medium | Observed locally; production unverified |
| F-03 | Medium | Observed locally; mitigation owner-side and unverified |
| F-04 | High (pending) | Claimed by task; verification BLOCKED |
| F-05 | Info | Positive |
| F-06 | Info | Positive/scope |
| F-07 | Low | Pre-existing, previously reported |
| F-08 | Info | Positive, verified locally |

No Critical finding can be asserted without provider access; equally, **no Firebase/Cloudflare surface is
reported as passing** — those checks are NOT RUN.
