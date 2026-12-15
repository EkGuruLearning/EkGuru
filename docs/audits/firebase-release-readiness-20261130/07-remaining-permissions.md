# 07 — Exact remaining permissions

What this audit could not do, and precisely what access would unblock it. Nothing below is requested
from *this* session's credentials — it is the owner's checklist for the next authorized run.

## A. Firebase / Google Cloud (unblocks Phase 1, Phase 4 provider tests, Phase 2 inventory)

| # | Permission | Scope | Unblocks |
|---|---|---|---|
| A1 | Firebase project **viewer** (or `firebaseauth.admin` read parts) on `ekguru-premium` | Auth settings: providers, authorized domains, OAuth redirects, email templates, session/revocation config | 01 §B–§I, T01/T03–T07 |
| A2 | Google Cloud **project viewer** + **API keys viewer** (`serviceusage.apiKeys.list/get` or console equivalent) | API key restrictions/quotas, OAuth consent screen status | 01 §C/§E/§F |
| A3 | **Billing viewer** on the project | Blaze/Spark, budget, paid dependencies | 01 §M |
| A4 | **IAM viewer** + **service-account viewer** (`iam.serviceAccounts.list`, `…keys.list`) | service accounts, key age, least privilege | 01 §K |
| A5 | Firestore/Storage/RTDB **database viewer + rules exporter** (if those products exist) | exposure/rules | 01 §J |
| A6 | **Admin SDK service access** (owner-run script, read-only first) | `listUsers` inventory for Phase 2; later, per-user link/re-enable writes under separate approval | 02 T07, 03 §2 |
| A7 | App Check **viewer** (Firebase console) | enablement decision | 01 §L, T14 |
| A8 | Egress allowlist: `identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `www.googleapis.com`, `console.firebase.google.com` from the audit environment | — | all provider tests (currently HTTP 000) |

## B. GitHub (unblocks task register + assigned-branch delivery)

| # | Permission | Scope | Unblocks |
|---|---|---|---|
| B1 | Read access to `EkGuruLearning/EkGuru-Premium` (currently 403 `Resource not accessible by integration` / web 404) | issues #10, #11; branch `audit/firebase-release-readiness-20261130`; base commit `e0b3dc0d…` | verifying task text against the register; auditing the Worker/D1 source |
| B2 | Write access to that branch (or permission to open a PR from a fork) | committing this package to the assigned branch | delivery path requested by the task |

## C. Cloudflare (unblocks Phase 3 verification and F-04)

| # | Permission | Scope | Unblocks |
|---|---|---|---|
| C1 | Account **read** on Worker `ekguru-premium-api`: `wrangler versions list/view`, bindings dump | confirm/deny plaintext bindings, provenance | F-04 verification, 04 §1 |
| C2 | D1 **read** on `ekguru-premium-db`: `d1 migrations list`, schema export | verify "20 migrations / 94 tables" claim | task-stated infrastructure verification |
| C3 | (For execution only, later) Worker **deploy** + `wrangler versions secret put` / `wrangler versions upload` rights | rotation steps R1–R8 | 04 §4 — **explicitly not authorized by this task** |
| C4 | Egress: `api.ekguru.shop`, `ekguru.shop`, Cloudflare API | live CORS/route/header probes (T09/T11 production legs) | currently HTTP 000 |

## D. Owner authorizations (gates, not credentials)

| # | Authorization | Gates |
|---|---|---|
| D1 | Explicit approval to execute credential rotation / production activation | 04 §7 — withheld by task design |
| D2 | Approval per user for §4.1/§4.2 recovery actions (re-enable, consolidate) | 03 §4 |
| D3 | Enforcement-window decision for Google-only sign-in (when to flip policy) | 03 §1 Phase C |
| D4 | Cloudflare WAF rule confirmation (is the `PUBLIC-SURFACE.md` rule active?) | F-03 |

## E. Already satisfied (recorded so they are not re-requested)

- GitHub token for `EkGuruLearning/EkGuru` (this checkout) — present.
- DNS record corrections for Firebase SPF/DKIM/domain verification — task records them as done; not
  re-audited here.
- Existing maintenance Worker traffic split — must remain 100% (constraint, not a request).
