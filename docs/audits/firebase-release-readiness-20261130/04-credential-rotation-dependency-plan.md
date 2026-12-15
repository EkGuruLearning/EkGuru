# 04 — Credential rotation dependency plan (Phase 3)

Status: **PLAN ONLY — no rotation, revocation, or production activation performed.**
The task states the current Cloudflare Worker holds unsafe plaintext bindings and lacks verified
exact-source provenance. That claim could **not be re-verified here** (no Cloudflare access; source repo
`EkGuruLearning/EkGuru-Premium` returns 403/404 — see `README.md`). The plan below is written so it can
be executed by an authorized operator with the permissions listed in `07-remaining-permissions.md`.

Task constraint honored: the existing maintenance Worker stays at **100% traffic throughout** — every
step is a versioned redeploy or secret-value change on that same Worker, never a routing switch.

## 1. Credential inventory (candidate set)

| ID | Credential | Where it is believed to live | Verified here? | Rotation priority |
|---|---|---|---|---|
| C1 | Internal health token (Worker health endpoint) | Worker plaintext binding (per task) | NO — BLOCKED | P1 (rotate first: low blast radius, proves the pipeline) |
| C2 | Sheets synchronization token | Worker plaintext binding (per task) | NO — BLOCKED | P1 (paired with C1 window) |
| C3 | Email API credentials (unnecessary ones) | Worker bindings / possibly repo | PARTIAL (this checkout: Web3Forms/EmailJS keys are intentionally public, documented as metered and non-secret in `js/site-config.js`; they are **not** rotation candidates unless the Worker holds a *secret*-grade mail credential) | P2 — first **retire** if genuinely unnecessary (delete binding + revoke at provider), else rotate |
| C4 | Firebase administrative credentials (service-account key or Admin SDK config) | Unknown — task says "if actually present" | NO — BLOCKED. In this checkout: no service-account key material found (grep for `BEGIN PRIVATE KEY` = 0 hits) | P2 if present: replace with short-lived/OAuth ADC; revoke key after |
| C5 | Razorpay key secret / webhook secret (context: payment path) | Env vars for local server (`server/server.js:33-36`), Apps Script Script Properties in production | Source-level only | Out of this task's core scope; listed so C1–C4 rotation does not disturb it |
| C6 | Sheets ingest token (`SHEETS_INGEST_TOKEN`) | env of local server; docs say production path needs none (Apps Script talks to the sheet directly) | Source-level only | P3 — verify it is unused in production, then delete rather than rotate |

## 2. Secure secret storage target

- **Cloudflare Worker:** move every secret-grade value from plaintext `vars`/`wrangler.toml` `[vars]` into
  **Wrangler secrets** attached to an upload-only candidate (`wrangler versions secret put` /
  `wrangler versions upload --secrets-file`) or an account-level **Secret Store** binding.
  (Plain `wrangler secret put` deploys immediately — never use it mid-rotation; see R2.)
  Plaintext survivors must be limited to non-secret configuration (feature flags, public IDs).
- **Rule:** after remediation, `wrangler versions view <id>` / dashboard binding table shows `secret`
  type for C1–C4; a plaintext value for any of them = finding stays open.
- **Repo hygiene:** no secret values in Git (this checkout already passes its own gates 29–30);
  consumer config references secret **names**, never values.

## 3. Immutable candidate version inspection (do this before any activation)

1. `wrangler versions upload` (upload-only, **zero traffic**) of the candidate Worker build.
2. Inspect the candidate: `wrangler versions view <version-id>` — confirm bindings, secret *names*, and
   the exact source hash for provenance ("exact-source provenance" = version id ↔ git commit ↔ deployed
   script recorded in the change ticket).
3. Run candidate-specific smoke tests against a non-production route or with a non-production health
   token value (see §5 test matrix) — the version serves0% traffic until explicitly deployed.
4. Record: candidate version id, git SHA, operator, timestamp, expected binding diff.

## 4. Rotation / revocation / rollback order (staged)

Ordering principle: **add new → verify new → cut over consumer → revoke old → verify → (rollback path
stays open until the last verification passes).** Never revoke before the consumer cut-over is verified;
never activate a candidate that has not been inspected (§3).

| Step | Action | Traffic impact | Rollback if it fails |
|---|---|---|---|
| R0 | Freeze: record current version id as `V0`; owner authorization captured (§7) | none | n/a |
| R1 | Issue **new values** at the source of truth (token generator / provider "create key") — old values still valid | none | delete new value (old untouched) |
| R2 | Add new values to a **candidate version** (`V1`) with an upload-only command — `wrangler versions secret put <NAME>` or `wrangler versions upload --secrets-file` — then inspect `V1` per §3. **Never plain `wrangler secret put` here:** per Cloudflare's secrets docs it "creates a new version of the Worker and deploys it immediately", which would bypass the §3 inspection gate and change production credentials before the R4 consumer sync. Keep the old binding present but unused | 0% (upload-only) | discard `V1` |
| R3 | Deploy `V1` (candidate → 100% or canary if the platform allows; otherwise immediate full deploy with `V0` one command away) | brief, same Worker | `wrangler versions deploy V0` — restores previous bindings+secret values in seconds |
| R4 | **Consumer synchronization:** update every consumer of each token to the new value *in the same window*: health-checker cron, Sheets sync job, email sender. Consumers that authenticate with C1/C2 must be re-configured **before** R5 or they start failing at R5 | coordinated | revert consumer configs to old values and redeploy `V0` |
| R5 | Verify: health endpoint with new token → 200; sync job run → row written; email probe → delivered; negative test: old token → **401/403** (proves old value dead at the edge) | none | if old token still works, do **not** revoke at source yet; fix consumer, retry |
| R6 | **Revoke old values at the source** (provider-side invalidate). This is the point of no return for the old value | none | if a missed consumer breaks: re-issue that old credential (new value, same name) — never un-revoke blindly |
| R7 | Remove dead plaintext bindings from config; re-inspect version (§3) — secret-type bindings only | none | n/a |
| R8 | 24–72 h observation: error rates, sync-lag, mail delivery failures | none | see per-step above |

**Rollback stance:** `V0` (previous immutable version) remains deployable until R6 completes. After R6,
rollback = re-issue the credential for the straggling consumer, not version rollback.

## 5. Test matrix to run during the window (all owner-run; NOT RUN here)

| Test | Expect | Class |
|---|---|---|
| New health token → health route | 200 | ACTUAL (when executed) |
| Old health token after R6 | 401/403 | ACTUAL |
| Sheets sync job one full cycle | row lands, no dupes (idempotent) | ACTUAL |
| Email probe (one message to owner mailbox) | delivered | ACTUAL |
| Wrong-project/expired Firebase token against any Firebase route | rejected | PROVIDER-ACTUAL (needs Firebase access — currently NOT RUN) |
| Regression: `node tests/integration/test-razorpay-api.mjs` | 30/30 | ACTUAL (baseline recorded 2026-11-30: 30/30 PASS) |

## 6. Consumer synchronization map (to be confirmed against real Worker source — BLOCKED)

Known/likely consumers, to be validated when `EkGuru-Premium` source is readable:

1. Health prober (cron or external uptime checker) → C1.
2. Sheets sync job (scheduled Worker or CI) → C2.
3. Email sender path → C3 (retire-if-unused first).
4. Anything importing a Firebase service-account JSON → C4 (replace with ADC/OIDC, then revoke key).
5. This checkout's local server → C5/C6 env vars (dev-only; rotate only if the same values are used in
   production — verification BLOCKED).

## 7. Required owner permission (hard gate)

Execution requires explicit owner authorization for: (a) creating/revoking credentials at each source of
truth, (b) deploying a Worker version, (c) touching consumer jobs. **No such authorization exists in this
task** ("Do not execute rotation or production activation without the actual required authorization").
Nothing in §4 was executed; all values remain unchanged.
