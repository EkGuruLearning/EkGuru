# 03 — UID migration and recovery plan (Phase 2)

Status: **PLAN ONLY — not executed.** No user records were read, written, merged, deleted, or disabled.
Inputs that remain BLOCKED: the actual provider inventory and user directory of `ekguru-premium`
(see `01-firebase-configuration-audit.md` §D). Everything below is a design prepared for owner execution
once access exists; each procedure names the permission it requires.

## 1. Core invariant — how existing accounts keep their original Firebase UID

A Firebase Auth `uid` is bound to the **user record in the project where it was created**. Therefore:

1. **Never delete and recreate users.** Deletion destroys the `uid`; all Firestore/Storage/D1 rows keyed
   by that `uid` become orphans. (Task constraint: no user deletion — this plan requires none.)
2. **Enforce Google-only by changing sign-IN methods, not by moving data.** The existing user record
   stays; the Google provider gets *linked onto it*. `linkWithProvider` / `linkWithCredential` preserves
   `uid` by construction — linking adds `providerData`, it does not create a record.
3. **Stay in the same Firebase project.** A "fresh" project means fresh UIDs; never migrate by exporting
   and re-importing users into a new project.
4. **Do not merge accounts by email match** (task constraint). Two records sharing an email are two
   accounts; merging on email alone is an account-takeover vector (attacker controls the second mailbox).
   Merging is only legitimate when the *same authenticated session* links a second provider, or when an
   owner-verified manual review proves both records belong to one human (§4.2).

Sequencing that preserves UIDs:

```
Phase A (prepare)   inventory users (Admin SDK listUsers, read-only) → classify by providerData
Phase B (link)      for each existing user: prompt next sign-in → user signs in with OLD method
                    → link Google provider to that session → uid unchanged, providerData += google.com
Phase C (enforce)   enable "Google" as the only *effective* method for new sign-ups
                    (blocking function or console policy) — existing linked users are unaffected
Phase D (observe)   monitor sign-in failure rates; keep old methods available for
                    unlinked accounts (see constraint below)
```

**Constraint from the task:** do not disable providers during this audit. Accordingly Phase C above is
written for a *future, separately authorized* window; until that authorization exists, the correct
state is: Google available, legacy methods still enabled, linking encouraged. Nothing in this plan
turns anything off.

## 2. Provider compatibility inventory (must run first; BLOCKED now)

Read-only Admin SDK script (owner-run, output sanitized — counts only, no emails/UIDs in reports):

```js
// owner-run, read-only: counts only — do not paste results with identifiers into issues
let pageToken, total = 0, byCombo = {};
for (;;) {
  // ListUsersResult = { users, pageToken } — alias them; a wrong field name
  // throws on the first page, and dropping the token silently stops at 1,000.
  const { users, pageToken: nextPageToken } = await admin.auth().listUsers(1000, pageToken);
  for (const u of users) {
    total++;
    const key = u.providerData.map(p => p.providerId).sort().join("+") || "(none)";
    byCombo[key] = (byCombo[key] || 0) + 1;
    if (u.disabled) byCombo.__disabled = (byCombo.__disabled || 0) + 1;
    if (!u.emailVerified && u.providerData.some(p => p.providerId === "password"))
      byCombo.__unverifiedPassword = (byCombo.__unverifiedPassword || 0) + 1;
  }
  if (!nextPageToken) break;
  pageToken = nextPageToken;
}
console.log(JSON.stringify({ total, byCombo }));  // aggregate only
```

Decision table produced by the inventory:

| Combo found | Migration treatment | UID risk if done wrong |
|---|---|---|
| `google.com` only | none — already compliant | — |
| `password` (+unverified email) | Phase B link flow at next sign-in | recreating the user instead of linking → new uid |
| anonymous | link Google **before** enforcement, or keep anonymous session and link later; anonymous→Google link keeps uid | signing up fresh with Google → second uid, split data |
| `password+google.com` | none | — |
| duplicate emails across two uids | §4.2 manual review — **no auto-merge** | email-based auto-merge → takeover vector |
| disabled users | §4.1 recovery | deleting → uid loss |
| phone / other providers | keep linked; Google-only policy must still let them through or they get locked out — owner decision recorded before enforcement | silently blocking → support load + lockout |

## 3. What "Google-only enforcement" must NOT do

- Must not call `admin.auth().deleteUser()` for anyone (task constraint + uid invariant).
- Must not `revokeRefreshTokens` as routine enforcement (only as incident response, §4.3).
- Must not reset passwords or remove providers as a shortcut.
- Must not create "migrated" shadow accounts keyed by email.

## 4. Recovery procedures (all require owner permission; none executed here)

### 4.1 Disabled users
1. **Detect:** `listUsers` filter `disabled === true` (aggregate count in Phase A inventory).
2. **Verify identity** out-of-band (owner-controlled channel: reply to the account's verified email from
   the known support mailbox, or an identity question the owner already uses). Never re-enable on the
   request alone — request-only re-enable is the classic account-recovery phishing path.
3. **Re-enable:** `admin.auth().updateUser(uid, { disabled: false })` — `uid` untouched, providerData
   untouched, no merge.
4. **Evidence:** before/after `disabled` flag for that uid in the owner's private log (not committed).
5. **Permission required:** Firebase IAM `firebaseauth.admin` (or owner console access) + owner approval
   per user.

### 4.2 Duplicate identities (same human, two uids)
1. Confirm duplication by evidence the owner accepts (e.g., both accounts' provider emails resolve to
   mailboxes the owner can verify, or the user proves control of both sessions in one live session).
2. **Preferred resolution: link, don't merge.** Have the user sign in to the *surviving* account and link
   the second provider if it is a provider (Google) rather than a second password account. Linking keeps
   one uid.
3. If two full accounts must be consolidated: **copy data** from the retiring uid to the surviving uid
   (documented field-by-field mapping), then mark the retiring account as disabled *only with owner
   approval*, keeping it recoverable — never delete (task constraint; also preserves audit trail).
4. **Never** trigger this path from an email-match alone.
5. **Permission required:** owner approval per pair + Admin SDK write access + any datastore copy rights
   (Firestore/D1 — currently unknown, BLOCKED).

### 4.3 Legacy accounts (password-only, pre-Google)
- The Phase B link flow is the migration. To make it observable: after linking, `providerData` contains
  `google.com` — re-run the Phase A inventory and watch the `password`-only bucket shrink.
- Accounts whose owners never return: they remain valid with password sign-in until the separately
  authorized enforcement window; at that window the owner chooses one of (a) grace period with notice,
  (b) per-user outreach, (c) disable with §4.1 recovery path — **owner decision, not this audit**.

### 4.4 Revoked tokens
- Cause: `admin.auth().revokeRefreshTokens(uid)` (incident response) or security-triggered revocation.
- Effect: refresh fails until the user re-authenticates; ID tokens already issued stay valid until their
  short TTL expires.
- Recovery: user signs in again (Google flow) → new refresh token issued, **same uid**.
- Detection: spike in `refresh-token-invalid` / `user-token-expired` errors (Admin SDK auth blocking
  logs or Identity Platform metrics — access BLOCKED today).
- Permission: same as §4.1; rotation of signing keys (if any) is a separate, coordinated event.

### 4.5 Expired sessions
- Normal expiry (ID token ~1 h) is handled by the client SDK refresh; "expired session" complaints mean
  refresh failed (offline too long, revoked, or clock skew).
- Recovery: silent `signInWithPopup`/`getIdToken(true)` re-auth, else full sign-in — uid unchanged.
- No data action required; verify the client integrates `onIdTokenChanged` (client code for Firebase
  does not exist in this repository — it lives in the inaccessible repo, BLOCKED for inspection).

### 4.6 Lost Google access (user locked out of the Google account itself)
1. First line: Google's own account recovery (out of EkGuru's control — direct the user there).
2. If the Google account is unrecoverable and the user has no other linked provider: **owner-assisted
   identity proof** (the same out-of-band channel as §4.1), then one of:
   - owner links a *new* verified provider (e.g., password with a one-time reset link, or a new Google
     account) **onto the existing uid** via Admin SDK `linkWithProvider`/`linkWithCredential` — uid
     preserved; or
   - owner issues a password reset for password-linked accounts (`sendPasswordResetEmail`) — this
     changes credentials, not uid.
3. Never "fix" this by creating a fresh account and copying nothing — that is silent data loss.
4. **Permission:** owner approval per user + Admin SDK write access.

## 5. Verification evidence to capture when executed (owner-side)

- Aggregate inventory JSON before/after (counts only).
- Per-user (private log, not committed): `uid`, action, operator, timestamp.
- Test accounts through T01/T07 of `02-authentication-acceptance-matrix.md` (currently NOT RUN).
- Sign-in error-rate dashboard for 72 h after each phase.

## 6. What was NOT done here

No inventory ran (BLOCKED), no linking ran, no users touched, no providers disabled, no merges, no
deletions. This document is a plan, not a result.
