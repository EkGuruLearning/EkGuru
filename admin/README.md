# EkGuru — Staff Admin (private)

A professional, responsive staff dashboard for **course management, tutor
management, student management, content review, bookings, analytics and system
health**, backed by a **server-enforced authorization boundary**.

This application is **private**. It lives under `admin/`, which
`tools/build-public-dist.py` **excludes from the public deploy set**. It is never
served from the public GitHub Pages site. The only way to reach it is a private
host running `admin/server/server.js`.

## Why this exists (issue #91)

The previous public `admin.html` used a **client-side passcode gate**. A
passcode hashed in the browser and compared in the browser is not staff
authorization: the hash was in the public deploy set, and the unlock flag lived
in `sessionStorage`. Issue #91 requires a real, server-enforced boundary. This
app replaces that model.

## The security model

- **Google sign-in** — staff sign in with Google via Firebase Auth
  (`admin/auth.js`, `signInWithPopup`). The browser obtains a Google ID token.
- **Server-side verification** — `admin/server/authz.js` verifies the token
  with the Firebase Admin SDK (or an equivalent Google-signed-JWT verifier) and
  issues a short-lived **server-side session** (opaque id in an `HttpOnly`,
  `SameSite=Strict`, `Secure` cookie).
- **Role-based access** — the server assigns a role from the verified identity
  and enforces a **deny-by-default** permission matrix. The client only
  *displays* the role; it can never grant itself access.
- **Fail closed** — both a token verifier and explicit staff role resolver are required. A verified Google identity without an approved staff role is denied. Password and unverified identities are denied. Cookie sessions revalidate the token and current staff role on each request; role removal, token expiry or revocation invalidates the session. The reference session store keeps the token only in process memory; never log or persist it. An explicit bearer token is verified instead of falling back to an old staff cookie.
- **No fabrication** — every section shows a genuine loading / empty / error /
  maintenance state. Where a read model is not connected, the server returns an
  honest "not available" shape. No statistic, row or success is invented.

## Files

| File | Purpose |
|---|---|
| `index.html` | App shell: sign-in view + dashboard. `noindex`. |
| `styles.css` | Responsive design (laptop / tablet / mobile), light + dark. |
| `app.js` | Dashboard: navigation, sections, honest states, sheet sync UI. |
| `auth.js` | Google sign-in via Firebase; in-memory token; fail-closed. |
| `api.js` | Private admin API client; bearer token; shape-validated responses. |
| `sheets.js` | Sheets sync client: retry/backoff, reconciliation, failure handling. |
| `config.js` | **Private template.** Owner fills in on the private host. No secrets committed. |
| `server/authz.js` | The server-side authorization boundary + RBAC matrix. |
| `server/sheets-sync.js` | Server-side, token-gated, read-only sheet synchronization. |
| `server/server.js` | Reference HTTP server: serves the app + the private admin API. |

## Owner deployment (private host)

1. **Host privately.** Deploy `admin/` + `admin/server/` to a private host that
   is **not** the public GitHub Pages site (e.g. a private VM, a private
   Cloudflare Pages project, or a private container). Keep it off `ekguru.shop`.
2. **Configure `admin/config.js`** with your staff Firebase project and the SDK
   URL. This file is private — never commit real values.
3. **Set the server environment** (no secrets in the repo):
   - `FIREBASE_SERVICE_ACCOUNT` — the Firebase Admin SDK service-account JSON
     (used only server-side to verify Google ID tokens).
   - `EKGURU_FEED_URL` — your Apps Script `/exec` feed URL (sheets sync).
   - `EK_ADMIN_TOKEN` — the same owner token the Apps Script expects.
   - `FIREBASE_SDK_ORIGIN` — the origin of the Firebase JS SDK, for the CSP.
   - `ADMIN_ROLE_CLAIM` — explicit Firebase custom-claim **key** (for example `ekguru_staff_role`), not a role value or fallback; missing or invalid configuration denies access. Use an owner-controlled UID/role directory for immediate privilege removal, or revoke Firebase refresh tokens when removing a role. The reference SDK checks revoked ID tokens.
4. **Run:** `PORT=8787 node admin/server/server.js`. The server prints whether
   the authorization boundary is configured.
5. **Grant roles only after owner approval.** Map verified Google identities to roles (`owner`, `admin`,
   `editor`, `reviewer`, `analyst`, `viewer`) via a claim or a directory the
   server reads. Roles are enforced server-side.

## What is intentionally not done here

- **No public admin endpoint.** The `/v1/admin/*` routes are private to this
  deployment and are not part of the public site.
- **No invented backend.** Where a staff data store is not connected, the app
  shows an honest "not available" state instead of fake data.
- **No sheet writes.** Synchronization is read-only and goes through the
  authenticated Apps Script feed with the owner token. Workbook schemas,
  records and history are preserved.
- **No credential exposure.** `admin/config.js` is a template; real values stay
  in the private environment.

## Tests

`tests/regression/test-admin-auth-boundary.mjs` verifies that the admin surface
is excluded from the public deploy set, that the public config carries no admin
passcode, that the reference boundary denies unauthenticated and wrong-role
requests, and that the dashboard never fabricates. See the repository test suite.
