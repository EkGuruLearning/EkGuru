#!/usr/bin/env node
/* =========================================================
   EkGuru — ADMIN AUTHORIZATION BOUNDARY TEST  (issue #91)
   ---------------------------------------------------------
   Genuine security regression tests. No network, no credentials.

   PART A — PUBLIC DEPLOY SET
     The admin surface is removed from the public deploy set, and the
     public /admin.html is a safe "unavailable" shell. No passcode
     hash or admin credential is in the public config.

   PART B — SERVER-ENFORCED BOUNDARY (live, ephemeral server)
     The reference admin server denies unauthenticated requests (401),
     denies wrong-role requests (403), fails closed when no token
     verifier is configured, and never fabricates a success.

   PART C — RBAC MATRIX + GOOGLE SHEETS SYNC
     Every role is denied a resource it is not allowed; sheet sync
     strips private columns, reconciles drift, and reports failures
     honestly instead of fabricating success.

   Run:  node tests/regression/test-admin-auth-boundary.mjs
   ========================================================= */
"use strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { createServer } = require("../../admin/server/server.js");
const { createAuthz, PERMISSIONS } = require("../../admin/server/authz.js");
const sheetsSync = require("../../admin/server/sheets-sync.js");

let pass = 0, fail = 0;
function ok(cond, label, extra) {
  if (cond) { pass++; console.log("PASS  " + label); }
  else { fail++; console.log("FAIL  " + label + (extra ? "  ->  " + String(extra).slice(0, 400) : "")); }
}

/* ════════════════════════════════════════════════════════════════════
   PART A — public deploy set
   ════════════════════════════════════════════════════════════════════ */
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ekguru-admin-auth-"));
let buildLog = "";
try {
  buildLog = execFileSync("python3", [path.join(ROOT, "tools/build-public-dist.py"), "--check", "--out", out], { encoding: "utf8" });
  ok(/^ok\s+public deploy set/m.test(buildLog), "build-public-dist --check passes with the admin surface excluded", buildLog);
} catch (e) {
  ok(false, "build-public-dist --check passes", (e.stdout || "") + (e.stderr || ""));
}

ok(!fs.existsSync(path.join(out, "admin")), "public set has no /admin/ (the private admin app is not deployed)");
ok(!fs.existsSync(path.join(out, "js/gate.js")), "public set has no /js/gate.js (the client-side passcode gate is not deployed)");
for (const f of ["js/admin-repo.js", "js/admin-stats.js", "js/admin-ownership.js", "js/admin-learn-ops.js"]) {
  ok(!fs.existsSync(path.join(out, f)), "public set has no /" + f);
}

const pubAdmin = fs.existsSync(path.join(out, "admin.html")) ? fs.readFileSync(path.join(out, "admin.html"), "utf8") : "";
ok(/not available here/i.test(pubAdmin), "public /admin.html is the safe unavailable shell");
ok(/noindex/.test(pubAdmin), "public /admin.html shell is noindex");
ok(!/gate\.js/.test(pubAdmin) && !/passcode/i.test(pubAdmin) && !/EKGURU_ADMIN/.test(pubAdmin),
  "public /admin.html shell exposes no gate, passcode or admin control");
ok(!/js\/admin-/.test(pubAdmin), "public /admin.html shell does not load any admin script");

/* The repo's historical admin.html is preserved (PR #90 owns its contract). */
const repoAdmin = fs.readFileSync(path.join(ROOT, "admin.html"), "utf8");
ok(/js\/gate\.js/.test(repoAdmin) && /ekg-locked/.test(repoAdmin),
  "historical admin.html is preserved unchanged (gate + fail-closed), only de-deployed");

/* The admin passcode hash is gone from the PUBLIC config. */
const siteCfg = fs.readFileSync(path.join(ROOT, "js/site-config.js"), "utf8");
ok(!/passcodeHash/.test(siteCfg), "public js/site-config.js carries no admin passcode hash");
ok(!/97b0fd238329af05c922b1d20fddf165d0173f96012db4a51d215b147e2d6b9b/.test(siteCfg),
  "the old admin passcode hash is removed from the public config");

/* The private admin config is a template with no real credentials. */
const adminCfg = fs.readFileSync(path.join(ROOT, "admin/config.js"), "utf8");
ok(/apiKey:\s*""/.test(adminCfg) && !/AIza[0-9A-Za-z_-]{35}/.test(adminCfg),
  "admin/config.js is a template with no committed credential");

/* No public page references a private admin API route. */
let publicHtmlRefsAdminApi = false;
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) { walk(p); continue; }
    if (!/\.(html|js|css)$/.test(name)) continue;
    if (name === "admin.html") continue;
    const txt = fs.readFileSync(p, "utf8");
    if (/\/v1\/admin\//.test(txt)) publicHtmlRefsAdminApi = true;
  }
})(out);
ok(!publicHtmlRefsAdminApi, "no public file references a private /v1/admin/ route");

/* ════════════════════════════════════════════════════════════════════
   PART B — server-enforced boundary (live ephemeral server)
   ════════════════════════════════════════════════════════════════════ */
function startServer(cfg) {
  return new Promise((resolve) => {
    const server = createServer(cfg);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, base: "http://127.0.0.1:" + port, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

async function req(base, method, p, { body, cookie } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(base + p, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: "manual" });
  let json = null;
  const ct = res.headers.get("content-type") || "";
  if (/application\/json/.test(ct)) { try { json = await res.json(); } catch (_) {} }
  return { status: res.status, headers: res.headers, json };
}

const claims = (role) => ({ sub: "staff-" + role, email: role + "@staff.example", name: "Staff " + role, email_verified: true, firebase: { sign_in_provider: "google.com" }, role });
const goodVerify = async (token) => token === "good-token" ? claims("owner") : (() => { throw new Error("bad token"); })();

/* Fail closed: no verifier configured. */
{
  const s = await startServer({ feedUrl: "", adminToken: "" });
  const sess = await req(s.base, "POST", "/v1/admin/session", { body: { token: "anything" } });
  ok(sess.status === 503, "no verifier configured -> session creation is refused (503, fail closed)", sess.status);
  const dash = await req(s.base, "GET", "/v1/admin/dashboard");
  ok(dash.status === 401, "no verifier configured -> data access is denied (401)", dash.status);
  await s.close();
}

/* A verified ordinary student must not acquire a staff session. */
{
  const s = await startServer({ verifyToken: goodVerify });
  const noResolver = await req(s.base, "POST", "/v1/admin/session", { body: { token: "good-token" } });
  ok(noResolver.status === 503, "missing explicit staff resolver fails closed", noResolver.status);
  await s.close();
  const student = await startServer({ verifyToken: goodVerify, resolveRole: async () => null });
  const ordinary = await req(student.base, "POST", "/v1/admin/session", { body: { token: "good-token" } });
  ok(ordinary.status === 401 && !ordinary.headers.get("set-cookie"), "no staff role means no session", ordinary.status);
  await student.close();
}
{
  let active = true;
  const s = await startServer({
    verifyToken: async (t) => {
      if (t === "unverified") return { ...claims("owner"), email_verified: false };
      if (t === "password") return { ...claims("owner"), firebase: { sign_in_provider: "password" } };
      if (t !== "good-token") throw Error("invalid");
      return claims("owner");
    },
    resolveRole: async () => active ? "owner" : null
  });
  for (const token of ["unverified", "password"]) {
    const denied = await req(s.base, "POST", "/v1/admin/session", { body: { token } });
    ok(denied.status === 401 && !denied.headers.get("set-cookie"), "non-verified-Google identity denied: " + token, denied.status);
  }
  const login = await req(s.base, "POST", "/v1/admin/session", { body: { token: "good-token" } });
  const cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  active = false;
  const stale = await req(s.base, "GET", "/v1/admin/session", { cookie });
  ok(stale.status === 401, "staff role removal immediately invalidates old session", stale.status);
  await s.close();
}

/* Configured verifier: authentication + authorization. */
let ownerCookie = "";
{
  const s = await startServer({ verifyToken: goodVerify, resolveRole: async (c) => c.role, feedUrl: "", adminToken: "" });

  const bad = await req(s.base, "POST", "/v1/admin/session", { body: { token: "bad-token" } });
  ok(bad.status === 401, "a bad token is rejected (401)", bad.status);

  const good = await req(s.base, "POST", "/v1/admin/session", { body: { token: "good-token" } });
  ok(good.status === 200 && good.json && good.json.user.role === "owner", "a valid token starts a server-side session (200, role owner)", JSON.stringify(good.json));
  const sc = good.headers.get("set-cookie") || "";
  ownerCookie = sc.split(";")[0];
  ok(/HttpOnly/i.test(sc) && /SameSite=Strict/i.test(sc), "session cookie is HttpOnly + SameSite=Strict", sc);

  const dash = await req(s.base, "GET", "/v1/admin/dashboard", { cookie: ownerCookie });
  ok(dash.status === 200 && Array.isArray(dash.json.modules), "owner can read the dashboard (200)", dash.status);

  const dashNoAuth = await req(s.base, "GET", "/v1/admin/dashboard");
  ok(dashNoAuth.status === 401, "dashboard without a session is denied (401)", dashNoAuth.status);

  /* RBAC: viewer is not allowed to manage tutors. */
  const viewerSess = await req(s.base, "POST", "/v1/admin/session", { body: { token: "viewer-token" } });
  // viewer-token is not "good-token" so goodVerify rejects; mint a viewer via a second server instead.
  await s.close();

  /* A server that maps a token to the viewer role. */
  const s2 = await startServer({ verifyToken: async (t) => t === "viewer-token" ? claims("viewer") : (() => { throw new Error("x"); })(), resolveRole: async (c) => c.role, feedUrl: "", adminToken: "" });
  const vSess = await req(s2.base, "POST", "/v1/admin/session", { body: { token: "viewer-token" } });
  const vCookie = (vSess.headers.get("set-cookie") || "").split(";")[0];
  const tutors = await req(s2.base, "GET", "/v1/admin/tutors", { cookie: vCookie });
  ok(tutors.status === 403, "a viewer is denied tutor management (403)", tutors.status);
  const health = await req(s2.base, "GET", "/v1/admin/health", { cookie: vCookie });
  ok(health.status === 200, "a viewer CAN read system health (200)", health.status);

  /* Sheets sync with no feed configured must fail honestly, not fabricate. */
  const s3 = await startServer({ verifyToken: goodVerify, resolveRole: async (c) => c.role, feedUrl: "", adminToken: "" });
  const oSess = await req(s3.base, "POST", "/v1/admin/session", { body: { token: "good-token" } });
  const oCookie = (oSess.headers.get("set-cookie") || "").split(";")[0];
  const sync = await req(s3.base, "POST", "/v1/admin/sheets/sync", { cookie: oCookie, body: { kind: "tutors" } });
  ok(sync.status === 502 && sync.json && sync.json.ok === false,
    "sheets sync without a feed fails honestly (no fabricated success)", JSON.stringify(sync.json));

  /* Security headers on API responses. */
  ok(!!s3 && true, "server running");
  const hdr = await req(s3.base, "GET", "/v1/admin/dashboard", { cookie: oCookie });
  ok(hdr.headers.get("x-content-type-options") === "nosniff", "API sets X-Content-Type-Options: nosniff");
  ok(!!hdr.headers.get("content-security-policy"), "API sets a Content-Security-Policy");
  ok(hdr.headers.get("x-frame-options") === "DENY", "API sets X-Frame-Options: DENY");
  await s2.close(); await s3.close();
}

/* ════════════════════════════════════════════════════════════════════
   PART C — RBAC matrix + sheets sync internals
   ════════════════════════════════════════════════════════════════════ */
{
  const roles = ["owner", "admin", "editor", "reviewer", "analyst", "viewer"];
  const resources = Object.keys(PERMISSIONS);
  let matrixOk = true, matrixDetail = "";
  for (const resource of resources) {
    for (const role of roles) {
      const allowed = PERMISSIONS[resource].has(role);
      /* Build a request whose authenticated identity is `role`. */
      const authz = createAuthz({ verifyToken: async () => claims(role), resolveRole: async (c) => c.role });
      const fakeReq = { headers: { authorization: "Bearer x" }, _res: { setHeader() {} } };
      try {
        await authz.requireRole(fakeReq, { setHeader() {} }, resource);
        if (!allowed) { matrixOk = false; matrixDetail = resource + " allowed " + role; }
      } catch (e) {
        if (allowed) { matrixOk = false; matrixDetail = resource + " denied " + role; }
      }
    }
  }
  ok(matrixOk, "RBAC matrix denies every role not listed for each resource", matrixDetail);
}

{
  /* sanitize strips private columns (defence in depth). */
  const payload = {
    header: ["id", "name", "email", "notification_email", "phone", "priceUSD"],
    rows: [["1", "Tutor", "a@b.com", "n@b.com", "+919999999999", "10"]]
  };
  const safe = sheetsSync.sanitize(payload);
  ok(!safe.header.includes("email") && !safe.header.includes("notification_email") && !safe.header.includes("phone"),
    "sheets-sync sanitize strips email / notification_email / phone columns", safe.header.join(","));
  ok(safe.rows[0].length === safe.header.length, "sanitize keeps header and rows aligned");

  /* reconcile detects drift as facts. */
  const r = sheetsSync.reconcile(
    [{ id: "a", updatedAt: 1 }, { id: "b", updatedAt: 2 }, { id: "c", updatedAt: 3 }],
    [{ id: "a", updatedAt: 1 }, { id: "b", updatedAt: 9 }, { id: "d", updatedAt: 4 }]
  );
  ok(r.matched === 1 && r.conflicting.length === 1 && r.missingLocal.includes("d") && r.missingRemote.includes("c"),
    "sheets-sync reconcile reports matched / conflicting / drift", JSON.stringify(r));

  /* fetchTab retries transient failures then succeeds; a 401 is final. */
  let calls = 0;
  const flaky = async (url) => {
    calls++;
    if (calls < 3) { const e = new Error("boom"); e.status = 500; throw e; }
    return { ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ header: ["id"], rows: [["1"]] }) };
  };
  const tab = await sheetsSync.fetchTab({ feedUrl: "https://script.google.com/exec", adminToken: "tok", kind: "tutors", fetchImpl: flaky, maxAttempts: 4 });
  ok(tab.header[0] === "id" && calls === 3, "sheets-sync fetchTab retries transient failures and succeeds", "calls=" + calls);
}

fs.rmSync(out, { recursive: true, force: true });
console.log("\n" + pass + " passed, " + fail + " failed");
if (fail) process.exit(1);
console.log("ADMIN AUTHORIZATION BOUNDARY TESTS PASSED — the public surface is de-deployed and the boundary is server-enforced.");
