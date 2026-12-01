# 02 — Authentication acceptance matrix

Evidence class per row:
- **PROVIDER-ACTUAL** — live test against the real Firebase/Google provider. Requires authenticated Firebase access.
- **ACTUAL-LOCAL** — executed in this environment against the local Node preview server (`server/server.js`, mock mode) or the repository test suite.
- **SYNTHETIC** — crafted input executed locally; not a provider round-trip.
- **SOURCE-ONLY** — static analysis of this checkout; no execution.
- **NOT RUN** — could not be executed; **never counted as passed**.

Date: 2026-11-30 UTC. Environment limits: no Firebase credentials, no egress to Google APIs or `*.ekguru.shop`.

| # | Test | Class | Result | Evidence / reason |
|---|---|---|---|---|
| T01 | Successful Google sign-in (web) → ID token issued for `ekguru-premium` | PROVIDER-ACTUAL | **NOT RUN** | No Firebase project access; `identitytoolkit.googleapis.com` unreachable (HTTP 000). |
| T02 | Unauthorized access: request protected resource with no credentials → denied | ACTUAL-LOCAL (partial) | **PASS (local scope only)** | `POST /api/payments/razorpay/webhook` with no signature → HTTP 400 (`server/api.js:259-260` signature required). Integration suite gate 17 "invalid webhook signature" PASS. **Firebase-protected resources: NOT RUN.** |
| T03 | Wrong-project token (minted under another Firebase project) rejected | PROVIDER-ACTUAL | **NOT RUN** | Requires two projects + minting ability; no access. |
| T04 | Expired ID token rejected | PROVIDER-ACTUAL | **NOT RUN** | Requires token minting/backdating; no access. |
| T05 | Revoked token rejected (`revokeRefreshTokens` then refresh) | PROVIDER-ACTUAL | **NOT RUN** | Requires Admin SDK access; no access. |
| T06 | Logout clears session; subsequent API calls with old ID token → denied after TTL/revocation | PROVIDER-ACTUAL | **NOT RUN** | No Firebase client session exists in this repository to log out of (SOURCE-ONLY: 0 Firebase files). |
| T07 | UID preservation: user who signed in pre-enforcement keeps the same `uid` after Google-only enforcement | PROVIDER-ACTUAL | **NOT RUN** | No user directory access. Plan documented in `03-uid-migration-recovery-plan.md`; migration itself NOT executed. |
| T08 | Role boundaries: non-admin cannot perform admin operation; admin claim enforced server-side | SOURCE-ONLY + ACTUAL-LOCAL | **FAIL as product requirement (known, open)** | This checkout has **no server-side role enforcement**: `server/api.js` has no admin routes and no Authorization check on any route; `admin.html` (HTTP 200, no auth header required) is protected only by a client-side passcode (`js/gate.js`), which the file itself labels "NOT real security". Tracked by open issue #91 in this repository — out of scope to fix here, but it **must not be reported as passing** a role-boundary test. Firebase custom-claims enforcement: **NOT RUN** (no Firebase). |
| T09 | Blocked private routes: `/admin.html`, `/tools/`, `/reports/`, `/docs/`, `/server/`, `/tests/` not served to anonymous visitors | ACTUAL-LOCAL + SOURCE-ONLY | **FAIL (static host serves everything)** | Local server returns **200** for `/admin.html` (executed). `robots.txt` contains 3× `Disallow: /admin.html` — crawler policy, not access control. Mitigation documented as owner-side Cloudflare WAF rule in `docs/PUBLIC-SURFACE.md` (owner-configured, **NOT RUN** — no Cloudflare access). Live-site check: **NOT RUN** (`ekguru.shop` unreachable, HTTP 000). |
| T10 | Anonymous free content reachable without login | ACTUAL-LOCAL | **PASS (local scope only)** | `/`, `/privacy/`, `/courses/` → HTTP 200 with no `WWW-Authenticate` header (executed 2026-11-30). Live-site confirmation **NOT RUN** (no egress). |
| T11 | CORS: only intended origins may read responses from the API | ACTUAL-LOCAL + SOURCE-ONLY | **FAIL (observed)** | Executed against local server: preflight `OPTIONS` with `Origin: https://evil.example` → **204** with `Access-Control-Allow-Origin: https://evil.example` (origin reflection); actual `GET` with that origin → **200** with `Access-Control-Allow-Origin: *`. Cause: `server/api.js:22-23` reflects any Origin. **This is the local/preview server**; production `api.ekguru.shop` behaviour **NOT RUN** (unreachable). Severity: see `06-security-findings.md` F-02. |
| T12 | Payment verify rejects tampered signature (adjacent control, already in repo suite) | ACTUAL-LOCAL | **PASS** | `node tests/integration/test-razorpay-api.mjs` → **30/30 gates PASS** (2026-11-30), including invalid-signature, idempotent webhook, and "secret never appears in build output/client JS" gates. |
| T13 | Secrets absent from shipped artifacts | ACTUAL-LOCAL | **PASS** | Same suite gates 29–30 (6,842 public files + 170 client JS files scanned, 0 secrets). Independent grep this session: no `AIza…`, no `BEGIN PRIVATE KEY`, no `rzp_live_` key material in checkout. |
| T14 | App Check (if enabled) blocks unverified clients | PROVIDER-ACTUAL | **NOT RUN** | App Check status unknown (BLOCKED, see 01 §L). |

## Summary

- Provider-dependent tests executed: **0**. Provider-dependent tests passed: **0** (T01, T03–T07 = NOT RUN).
- Local/synthetic tests executed: T02 (partial), T09, T10, T11, T12, T13.
- Failures observed: **T08 (role boundary), T09 (private routes), T11 (CORS)** — all consistent with a static site that has no server-side auth boundary; two are already tracked (issue #91) or documented as owner-side mitigations.
- Nothing unavailable in this environment is reported as passed.
