# 05 — Failure anticipation for proposed configuration changes (Phase 5)

Every *proposed* change carries the seven required fields. **None of these changes were applied** —
this is pre-change analysis. Permission column states who must approve before anything moves.

---

## CH-1 — Enable Google provider / prepare Google-only enforcement (Firebase Auth)

1. **Expected result:** new sign-ups authenticate via Google; existing users keep their `uid` after
   linking (per `03-uid-migration-recovery-plan.md`).
2. **Dependent systems:** all clients using Firebase sign-in (source in the inaccessible
   `EkGuru-Premium` repo — BLOCKED), Firestore/D1 rows keyed by `uid`, any server route trusting ID
   tokens, the Worker's token-verification path.
3. **Possible failures:** users with only password/anonymous providers locked out if enforcement
   precedes linking; OAuth consent screen not verified → "access blocked" popup for non-test users;
   authorized-domain mismatch → `auth/unauthorized-domain`; App-Check/SHA mismatches on mobile.
4. **Detection:** sign-in error-rate metric (`auth/*` error codes) baseline vs. post-change; support
   inbox; blocking-function logs.
5. **Safe recovery / rollback:** disable Google-only policy (re-enable previous providers) — providers
   are switches, not data; no uid affected; users already linked stay linked. Provider disablement was
   forbidden *for this audit*, so the change itself waits for owner authorization.
6. **Verification evidence:** T01/T07 rows of `02-authentication-acceptance-matrix.md` executed with
   real provider (currently NOT RUN), plus aggregate provider inventory before/after.
7. **Required owner permission:** Firebase project owner (Auth settings change) + product owner sign-off
   on enforcement window.

---

## CH-2 — Tighten CORS on the API (Worker and/or `server/api.js`)

1. **Expected result:** responses readable only by intended origins (`ekguru.shop`, admin origin if
   any); arbitrary origins rejected.
2. **Dependent systems:** every browser caller of `api.ekguru.shop` and of the local preview server;
   embeds/iframes; mobile WebView callers if any.
3. **Possible failures:** over-tight allowlist breaks a legitimate caller (missing `www`/trailing-slash
   variant, preview domains); preflight failures if `Access-Control-Allow-Headers` drops a header the
   client sends (`X-Razorpay-Signature`, `Authorization`).
4. **Detection:** browser console CORS errors in real sessions; synthetic probe per origin
   (the T11 probe pattern, run against production once egress exists); 4xx/5xx rate by `Origin` header.
5. **Safe recovery / rollback:** revert the Worker version (`wrangler versions deploy V0`, immutable
   prior version); local server: git revert of `server/api.js` change. CORS is a header policy — no data
   migration, immediate rollback.
6. **Verification evidence:** T11 re-run: evil origin → no ACAO / 403; intended origin → ACAO present;
   OPTIONS preflight still 204 for intended origin only.
7. **Required owner permission:** production Worker deploy right (owner) — deploy forbidden in this task.

---

## CH-3 — Restrict private routes (`/admin.html`, `/tools/`, `/reports/`, `/docs/`, `/server/`, `/tests/`)

1. **Expected result:** anonymous HTTP requests to private paths get 404/403 instead of 200.
2. **Dependent systems:** GitHub Pages deploy set (exclusion must not break the build), Cloudflare WAF
   rule documented in `docs/PUBLIC-SURFACE.md`, any internal bookmark/automation hitting those paths,
   `tests/regression/test-public-surface.mjs` (asserts deploy-set contents).
3. **Possible failures:** WAF rule blocks a legitimate path segment (`/docs/` used by a public page?);
   build exclusion removes files the site still references (broken assets); admin functionality for the
   owner breaks if the owner relied on public reachability.
4. **Detection:** live probe matrix (each private path → expect 404) from outside Cloudflare; WAF event
   log; site regression suite.
5. **Safe recovery / rollback:** disable the WAF rule (Cloudflare change is instantly reversible);
   restore build exclusion via revert. Static files are never deleted by these controls — only hidden.
6. **Verification evidence:** T09 re-run against production (currently NOT RUN — no egress); CI suite
   green.
7. **Required owner permission:** Cloudflare account edit (owner) + repo admin for deploy-set change.
   **Coordination:** issue #91 in this repo owns the real authorization boundary for the admin surface —
   CH-3 is the *static-host* layer only and must not be conflated with it.

---

## CH-4 — Move Worker plaintext secrets to Wrangler secrets / Secret Store (rotation pipeline)

See `04-credential-rotation-dependency-plan.md` §2–§4 for the full seven-field treatment per step
(R0–R8). Summary: expected = no secret readable from source/config; failure modes = missed consumer
starts failing after revoke (mitigated by add→verify→cut→revoke order); detection = health/sync/mail
probes + old-token negative test; rollback = deploy `V0` until revocation, re-issue after; permission =
owner authorization, explicitly absent in this task.

---

## CH-5 — Retire unnecessary email API credentials (C3)

1. **Expected result:** fewer live credentials; mail chain loses one fallback hop at most.
2. **Dependent systems:** email fallback chain in `js/site-config.js` (Web3Forms → EmailJS → Apps Script
   relay), receipt delivery, booking notifications.
3. **Possible failures:** retiring a key that is still the *active* fallback → silent mail loss when the
   primary path fails (the in-file comments document exactly this chain history).
4. **Detection:** mail E2E probe (send through fallback path), delivery-bounce monitoring, the repo's
   email health reports (`reports/email-*.json` patterns).
5. **Safe recovery:** re-enable the key at the provider (keys are re-creatable; no data impact).
6. **Verification evidence:** one successful probe through each remaining hop after removal.
7. **Required owner permission:** owner of each mail provider account.

---

## CH-6 — Replace Firebase admin credentials with short-lived ADC / remove if absent (C4)

1. **Expected result:** no long-lived service-account key sitting in Worker bindings.
2. **Dependent systems:** any Worker/function calling Firebase Admin APIs; scheduled jobs.
3. **Possible failures:** workload-identity not available on the compute platform → auth failures;
   clock/permission skew; key revoked while a forgotten consumer still uses it.
4. **Detection:** Admin API error rates (`401/403`) immediately post-change; job success counters.
5. **Safe recovery:** re-issue a key (temporary) — key issuance is fast; version rollback `V0` if the
   binding itself breaks.
6. **Verification evidence:** one successful Admin SDK call via the new auth path; old key listed as
   disabled in GCP console.
7. **Required owner permission:** GCP project IAM admin + owner authorization.

---

## CH-7 — App Check enablement (only if native apps exist — currently unknown)

1. **Expected result:** unverified clients blocked from Firebase APIs.
2. **Dependent systems:** all Firebase clients; CI (needs debug tokens); release signing.
3. **Possible failures:** enabling in enforce mode without registering CI/debug builds → all dev/test
   traffic rejected; web reCAPTCHA site-key mismatch → production web app blocked (worst case: full
   auth outage).
4. **Detection:** App Check metrics (unverified request share); client error spike.
5. **Safe recovery:** set provider to monitor-only → then off; reversible within minutes, no data change.
6. **Verification evidence:** T14 (currently NOT RUN) — unverified client rejected, verified client OK.
7. **Required owner permission:** Firebase project owner. **Gate:** first establish whether native apps
   exist (BLOCKED fact, `01` §L) — do not enable blindly.
