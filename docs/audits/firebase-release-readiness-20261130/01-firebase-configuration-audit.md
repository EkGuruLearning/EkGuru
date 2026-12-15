# 01 — Firebase configuration audit

Status legend: **BLOCKED** = required authenticated access unavailable (not verified, not passed) ·
**SOURCE-ONLY** = derived from static inspection of this checkout · **N/A-HERE** = item cannot exist in this repository.

Audit date: 2026-11-30 UTC. Inspector environment: sandbox with GitHub-only egress, no gcloud/firebase
CLI, no Firebase/Google credentials (see `README.md` blocker).

## A. Project identity and environment isolation

| Item | Status | Evidence |
|---|---|---|
| Firebase project `ekguru-premium` exists / project number / state | **BLOCKED** | No authenticated Firebase or GCP access; `console.firebase.google.com` unreachable (HTTP 000). |
| Separation between `ekguru-premium` and any dev/staging project | **BLOCKED** | Same. |
| This repository's relationship to the Firebase project | **SOURCE-ONLY** | `grep -ri firebase` over the checkout (excluding `.git`) returns **0 files**. No `firebase.json`, `.firebaserc`, `google-services.json`, Firebase SDK import, or Firebase URL exists in `EkGuruLearning/EkGuru`. This repo is a static GitHub-Pages site + local Node preview server + Google Apps Script backend (per `server/server.js` header and `docs/GOOGLE_SHEETS_PAYMENT_SETUP.md`). |

## B. Registered web application configuration

| Item | Status | Evidence |
|---|---|---|
| Firebase console "Web app" registration (appId, messagingSenderId, storageBucket) | **BLOCKED** | Requires Firebase console or REST access. |
| Whether any registered web app's config is embedded in deployed pages | **SOURCE-ONLY** | No `firebaseConfig`, no `firebaseapp.com`/`gstatic.com/firebasejs` reference in any shipped file (0 grep hits). |

## C. Authorized domains and OAuth redirect configuration

| Item | Status | Evidence |
|---|---|---|
| Authorized domains list (Firebase Auth → Settings) | **BLOCKED** | Console access required. |
| OAuth client redirect URIs (Google Cloud → Credentials) | **BLOCKED** | Console access required. |
| DNS/host facts observable here | **SOURCE-ONLY** | `ekguru.shop` resolves to GitHub Pages IPs (185.199.108-111.153); `api.ekguru.shop` resolves to Cloudflare (2606:4700:3030::ac43:c68c / 2606:4700:3031::6815:2233). Consistent with site=GitHub Pages, API=Cloudflare. HTTPS to both fails from this sandbox (HTTP 000). |

## D. Authentication providers

| Item | Status | Evidence |
|---|---|---|
| Google provider enabled/disabled, client ID | **BLOCKED** | |
| Existing providers (email/password, anonymous, phone, Apple, etc.) | **BLOCKED** | |
| Provider compatibility inventory for Google-only enforcement (Phase 2 input) | **BLOCKED** | Cannot enumerate `providerData` of existing users without Identity Toolkit/Admin SDK access. |

## E. OAuth consent and verification status

| Item | Status | Evidence |
|---|---|---|
| Consent screen publishing status / test users / verification badges | **BLOCKED** | Google Cloud console access required. |

## F. API key restrictions and quotas

| Item | Status | Evidence |
|---|---|---|
| Browser key referrers, application restrictions, quotas | **BLOCKED** | |
| Firebase/Google API keys present in this repository | **SOURCE-ONLY** | No `AIza…` key found anywhere in the checkout. |

## G. Custom email domain verification

| Item | Status | Evidence |
|---|---|---|
| SPF/DKIM/domain verification for Firebase email | **BLOCKED — not re-checked** | The task statement records these DNS records as already corrected and verified by their owners; this audit did not repeat that work and has no DNS/Google-Postmaster access to re-verify. |

## H. Email authentication configuration

| Item | Status | Evidence |
|---|---|---|
| Firebase Auth email templates / link-vs-password / authorized domains for links | **BLOCKED** | |
| This repo's own mail path (context only) | **SOURCE-ONLY** | Mail is sent through Google Apps Script + Web3Forms/EmailJS fallback chains configured in `js/site-config.js`; unrelated to Firebase Auth email. |

## I. Session handling and token revocation

| Item | Status | Evidence |
|---|---|---|
| ID token TTL, refresh-token rotation, `revocation` settings, blocking functions | **BLOCKED** | Requires Identity Toolkit Admin/REST access. |
| Client-side session code in this repo | **SOURCE-ONLY** | No Firebase Auth session code exists here (0 Firebase files). The only gate is the admin passcode (`js/gate.js`, SHA-256 hash compare, localStorage) — client-side convenience, explicitly documented in-file as "NOT real security"; tracked separately by issue #91 in this repo. |

## J. Firestore / Storage / Realtime Database exposure

| Item | Status | Evidence |
|---|---|---|
| Presence of Firestore/Storage/RTDB in `ekguru-premium` and their security rules | **BLOCKED** | |
| Any such client in this repository | **SOURCE-ONLY** | None (0 Firebase references). |

## K. Service-account and IAM permissions

| Item | Status | Evidence |
|---|---|---|
| Service accounts of the project, key age, IAM bindings, least-privilege review | **BLOCKED** | No `gcloud`, no ADC (`~/.config/gcloud` absent), no `GOOGLE_APPLICATION_CREDENTIALS`. |
| Service-account keys committed to this repository | **SOURCE-ONLY** | No `BEGIN PRIVATE KEY` material found in the checkout. |

## L. App Check compatibility and necessity

| Item | Status | Evidence |
|---|---|---|
| App Check providers (Play Integrity, reCAPTCHA, DeviceCheck) status | **BLOCKED** | |
| Necessity assessment | **BLOCKED (partial reasoning only)** | App Check protects *native-app* API keys. For a web-only deployment the equivalent controls are authorized-domain key restrictions + security-rules enforcement. Whether `ekguru-premium` serves native apps is unknown from here; do not enable or disable App Check without that fact. |

## M. Billing configuration and paid-service dependencies

| Item | Status | Evidence |
|---|---|---|
| Blaze vs Spark plan, budget alerts, paid products in use | **BLOCKED** | Billing access required. |
| Unexpected paid dependencies | **BLOCKED** | Cannot be asserted either way. |

## N. Worker / D1 context (from task statement — unverified here)

The task describes Cloudflare Worker `ekguru-premium-api`, D1 `ekguru-premium-db`, 20 migrations,
94 tables, and a maintenance Worker that must stay at 100% traffic. **None of these are verifiable from
this environment**: no Cloudflare credentials, `wrangler` absent, `api.ekguru.shop` unreachable, and the
repository that would hold Worker source (`EkGuruLearning/EkGuru-Premium`) returns 403/404. Note also
that this checkout's own docs state the *EkGuru* Cloudflare Worker was retired in favour of Apps Script
(`docs/GOOGLE_SHEETS_PAYMENT_SETUP.md` line 6) — that statement concerns this site's payment path and
must not be conflated with the `ekguru-premium-api` maintenance Worker described in the task.

## Inspection runbook (execute once access exists — commands are read-only)

1. `gcloud projects describe ekguru-premium` and `gcloud beta projects get-iam-policy ekguru-premium` — identity, isolation, IAM.
2. `gcloud services list --enabled` + `gcloud billing projects describe ekguru-premium` — billing/paid dependencies.
3. Firebase CLI: `firebase projects:list`, `firebase experiments:list`, then export Auth configuration via Admin SDK `listProviders`-style calls in a scratch script (read-only) — providers, authorized domains come from `apiKey` restrictions instead:
4. `gcloud services api-keys list` + `gcloud services api-keys get <key>` — key restrictions/quotas.
5. `gcloud iam service-accounts list` + `gcloud iam service-accounts keys list` — service accounts/key age.
6. Identity Platform / Firebase Auth settings via console or `https://identitytoolkit.googleapis.com/v1/projects/*/config` with an owner-issued credential — session TTLs, revocation, email templates.
7. `gcloud firestore databases describe`, `gcloud storage buckets list`, `gcloud realtime-databases list` (if REST available) — exposure + rules export.
8. Cloudflare: `wrangler versions list --name ekguru-premium-api`, `wrangler d1 migrations list ekguru-premium-db` — Worker/D1 provenance (read-only).
