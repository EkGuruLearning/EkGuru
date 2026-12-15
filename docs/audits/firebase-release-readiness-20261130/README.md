# C08 — Firebase Production Acceptance (sanitized audit package)

Task: https://github.com/EkGuruLearning/EkGuru-Premium/issues/11
Register: https://github.com/EkGuruLearning/EkGuru-Premium/issues/10
Requested branch: `audit/firebase-release-readiness-20261130` @ `e0b3dc0d4c164e7eb3d49320d87ec70095ddc844`
Package generated: 2026-11-30 (UTC) from workspace checkout `EkGuruLearning/EkGuru` @ `7a7cd64082d99a92c3cf74b42d634eefaa709b4e`, branch `arena/17d6fecf-ekguru`.

## Blocker (reported once, per task instruction)

**Authenticated Firebase / Google Cloud inspection was NOT possible in this environment.**
Evidence: no `gcloud`/`firebase`/`wrangler` CLI; no `~/.config/gcloud`, `~/.config/firebase`, `~/.wrangler`;
no Google/Cloudflare credentials in environment (only GitHub tokens); network egress to
`identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `console.firebase.google.com`,
`www.googleapis.com`, `ekguru.shop`, `api.ekguru.shop` all fail (HTTP 000 — sandbox egress is limited to
GitHub, npm and PyPI hosts).

**The assigned repository `EkGuruLearning/EkGuru-Premium` was NOT accessible.**
Evidence: REST API → HTTP 403 `Resource not accessible by integration`; web → HTTP 404;
`git ls-remote` → `Write access to repository not granted`. Issues #10/#11, the assigned branch and the
base commit `e0b3dc0d…` could not be read. The local checkout is `EkGuruLearning/EkGuru` (different
repository); the base commit does not exist in it.

Consequence: every Phase-1 configuration item is recorded as **BLOCKED — NOT VERIFIED**, every
provider-dependent Phase-4 test is recorded as **NOT RUN**, and no test unavailable in this environment is
reported as passed. What *was* executed is labelled **ACTUAL** (ran here), **SYNTHETIC** (local mock
server), or **SOURCE-ONLY** (static analysis of this checkout).

## Deliverables

| File | Phase | Contents |
|---|---|---|
| `01-firebase-configuration-audit.md` | 1 | Item-by-item configuration audit status + inspection runbook for when access exists |
| `02-authentication-acceptance-matrix.md` | 4 | Test matrix with honest statuses and evidence class per row |
| `03-uid-migration-recovery-plan.md` | 2 | UID preservation, account-linking rules, recovery procedures (no deletion, no provider disabling) |
| `04-credential-rotation-dependency-plan.md` | 3 | Staged, non-executed rotation plan for Worker/health/sheets/email/Firebase credentials |
| `05-failure-anticipation.md` | 5 | Per proposed change: expected result, dependents, failures, detection, rollback, evidence, owner permission |
| `06-security-findings.md` | 6 | Findings with severity (only what evidence supports) |
| `07-remaining-permissions.md` | 6 | Exact access/permissions required to complete the blocked work |
| `readiness-report.json` | 6 | Machine-readable, sanitized readiness report |

## Explicit non-actions

- No rotation, revocation, production activation, database write, provider disable or user deletion performed.
- No secrets, private user records, API keys, tokens or owner evidence included in this package.
- Course importer, public frontend, admin dashboard code and PRs #5/#7/#8 untouched.
- Work committed on the session branch `arena/17d6fecf-ekguru` (the assigned branch lives in an
  inaccessible repository); a checksummed patch is provided for transfer — see `PATCH-MANIFEST.txt`.
