"use strict";
/* =========================================================
   EkGuru — STAFF ADMIN REFERENCE SERVER  (admin/server/server.js)
   ---------------------------------------------------------
   A private, server-enforced authorization boundary for the staff
   admin app. This is the thing issue #91 requires: actual staff data
   and actions are denied by the SERVER, not by a browser passcode,
   hidden DOM or localStorage.

   WHAT THIS IS
     · A reference template. The owner deploys it on a PRIVATE host
       (never the public GitHub Pages deploy) and wires the real
       Google token verifier + role resolver.
     · It serves the admin app (admin/) and a small private admin API.
     · It FAILS CLOSED: with no verifier configured it refuses every
       session and every data request.

   WHAT THIS IS NOT
     · Not the public backend. The public site still uses the Apps
       Script /exec feed. This server is staff-only.
     · Not a source of invented data. Where a read model is not yet
       backed by a store, it returns an honest "not available" shape —
       never a fabricated row or number.
     · Not a published contract. The /v1/admin/* routes are private to
       this deployment.

   WITHOUT CREDENTIALS: no token verifier is configured, so the server
   starts but denies everything. That is the safe default.
   ========================================================= */

const http = require("http");
const fs = require("fs");
const path = require("path");
const { createAuthz, parseCookies, SESSION_COOKIE } = require("./authz");
const sheetsSync = require("./sheets-sync");

const APP_DIR = path.resolve(__dirname, "..");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json"
};

/* ---- honest, config-derived health ---- */
function buildHealth(cfg) {
  const checks = [];
  checks.push({ name: "Authorization boundary", status: cfg.authz.isConfigured ? "ok" : "bad", detail: cfg.authz.isConfigured ? "Token verifier configured" : "No token verifier — all access denied (fail closed)" });
  checks.push({ name: "Admin API", status: "ok", detail: "Private admin API reachable" });
  checks.push({ name: "Sheets feed", status: cfg.feedUrl ? "ok" : "degraded", detail: cfg.feedUrl ? "Apps Script feed configured" : "Apps Script feed URL not configured" });
  checks.push({ name: "Sheets token", status: cfg.adminToken ? "ok" : "degraded", detail: cfg.adminToken ? "Owner token configured" : "EK_ADMIN_TOKEN not configured" });
  const ok = checks.every((c) => c.status === "ok");
  return { ok, checks };
}

/* ---- read model: honest, never fabricated ----
   A real deployment injects a `dataProvider`. Without one, list
   endpoints return an empty list and the dashboard marks modules as
   unavailable. An empty list is honest; a fake row is not. */
function readModel(cfg, resource) {
  const provider = cfg.dataProvider;
  if (provider && typeof provider[resource] === "function") {
    return provider[resource]();
  }
  return { items: [], count: 0, available: false, requires: "No staff data store is connected for this resource yet." };
}

function sendJson(res, status, obj, extra = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (_) { resolve({}); }
    });
    req.on("error", () => resolve({}));
  });
}

function setSecurityHeaders(res, cfg) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  const sdkOrigin = cfg.sdkOrigin || "";
  const csp = [
    "default-src 'self'",
    "script-src 'self'" + (sdkOrigin ? " " + sdkOrigin : ""),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'" + (sdkOrigin ? " " + sdkOrigin : ""),
    "form-action 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'"
  ].join("; ");
  res.setHeader("Content-Security-Policy", csp);
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === "/" || rel.endsWith("/")) rel += "index.html";
  const safe = path.normalize(path.join(APP_DIR, rel));
  if (!safe.startsWith(APP_DIR)) { res.statusCode = 403; res.end("Forbidden"); return; }
  fs.readFile(safe, (err, data) => {
    if (err) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end("<h1>404 — not found</h1>");
      return;
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", MIME[path.extname(safe).toLowerCase()] || "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.end(data);
  });
}

function createServer(cfg = {}) {
  const authz = cfg.authz || createAuthz({
    verifyToken: cfg.verifyToken,
    resolveRole: cfg.resolveRole,
    store: cfg.sessionStore
  });
  const finalCfg = { ...cfg, authz };

  const server = http.createServer(async (req, res) => {
    try {
      setSecurityHeaders(res, finalCfg);
      const url = new URL(req.url, "http://" + (req.headers.host || "localhost"));
      const p = url.pathname;

      /* ---- API ---- */
      if (p === "/v1/admin/session" && req.method === "POST") {
        if (!authz.isConfigured) return sendJson(res, 503, { error: "admin_auth_not_configured" });
        const body = await readBody(req);
        const token = body && body.token;
        if (!token || typeof token !== "string") return sendJson(res, 400, { error: "token_required" });
        let claims;
        try { claims = await cfg.verifyToken(token); }
        catch (_) { return sendJson(res, 401, { error: "invalid_token" }); }
        if (!claims || !claims.sub) return sendJson(res, 401, { error: "invalid_token" });
        const role = await cfg.resolveRole(claims);
        const sid = authz.sessions.create({ uid: claims.sub, email: claims.email, name: claims.name || claims.email, role });
        authz.setSessionCookie(res, sid);
        return sendJson(res, 200, { user: { id: claims.sub, email: claims.email, displayName: claims.name || claims.email, emailVerified: !!claims.email_verified, role } });
      }

      if (p === "/v1/admin/session" && req.method === "GET") {
        try {
          const identity = await authz.requireAuth(req, res);
          return sendJson(res, 200, { user: { id: identity.uid, email: identity.email, displayName: identity.name, emailVerified: true, role: identity.role } });
        } catch (e) { return sendJson(res, e.status || 401, { error: e.message }); }
      }

      if (p === "/v1/admin/logout" && req.method === "POST") {
        const cookies = parseCookies(req.headers.cookie);
        authz.sessions.destroy(cookies[SESSION_COOKIE]);
        authz.clearSessionCookie(res);
        return sendJson(res, 200, { loggedOut: true });
      }

      if (p === "/v1/admin/dashboard" && req.method === "GET") {
        let identity;
        try { identity = await authz.requireRole(req, res, "dashboard"); }
        catch (e) { return sendJson(res, e.status || 403, { error: e.message }); }
        const courses = readModel(finalCfg, "courses");
        const tutors = readModel(finalCfg, "tutors");
        const bookings = readModel(finalCfg, "bookings");
        return sendJson(res, 200, {
          generatedAt: new Date().toISOString(),
          modules: [
            { id: "courses", title: "Courses", available: courses.available !== false, stats: courses.available === false ? [] : [{ label: "Courses", value: courses.count }] },
            { id: "tutors", title: "Tutors", available: tutors.available !== false, stats: tutors.available === false ? [] : [{ label: "Active tutors", value: tutors.count }] },
            { id: "bookings", title: "Bookings", available: bookings.available !== false, stats: bookings.available === false ? [] : [{ label: "Bookings", value: bookings.count }] },
            { id: "analytics", title: "Analytics", available: !!(finalCfg.dataProvider && finalCfg.dataProvider.analytics), requires: "Connect an analytics read model to populate this module." }
          ]
        });
      }

      const LIST_RESOURCES = {
        "/v1/admin/courses": "courses",
        "/v1/admin/tutors": "tutors",
        "/v1/admin/students": "students",
        "/v1/admin/bookings": "bookings",
        "/v1/admin/reviews": "reviews"
      };
      if (LIST_RESOURCES[p] && req.method === "GET") {
        const resource = LIST_RESOURCES[p];
        let identity;
        try { identity = await authz.requireRole(req, res, resource); }
        catch (e) { return sendJson(res, e.status || 403, { error: e.message }); }
        const model = readModel(finalCfg, resource);
        if (model.available === false) {
          return sendJson(res, 200, { items: [], count: 0, available: false, requires: model.requires });
        }
        return sendJson(res, 200, { items: model.items || [], count: (model.items || []).length, available: true });
      }

      if (p === "/v1/admin/health" && req.method === "GET") {
        let identity;
        try { identity = await authz.requireRole(req, res, "health"); }
        catch (e) { return sendJson(res, e.status || 403, { error: e.message }); }
        return sendJson(res, 200, buildHealth(finalCfg));
      }

      if (p === "/v1/admin/sheets/sync" && req.method === "POST") {
        let identity;
        try { identity = await authz.requireRole(req, res, "sheets"); }
        catch (e) { return sendJson(res, e.status || 403, { error: e.message }); }
        const body = await readBody(req);
        const report = await sheetsSync.syncKind(body && body.kind, {
          feedUrl: finalCfg.feedUrl,
          adminToken: finalCfg.adminToken,
          fetchImpl: finalCfg.fetchImpl
        });
        return sendJson(res, report.ok ? 200 : 502, report);
      }

      /* ---- static app ---- */
      if (req.method === "GET") return serveStatic(req, res, p);

      res.statusCode = 405;
      res.end("Method not allowed");
    } catch (err) {
      console.error("[admin-server] error:", err && err.message);
      try { sendJson(res, 500, { error: "internal_error" }); } catch (_) {}
    }
  });

  return server;
}

if (require.main === module) {
  const PORT = parseInt(process.env.PORT || "8787", 10);
  const HOST = process.env.HOST || "0.0.0.0";
  /* Production wiring (NOT committed): a Firebase Admin SDK verifier.
     Without it the server starts and denies everything — fail closed. */
  let verifyToken = null;
  try {
    const admin = require("firebase-admin");
    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
      admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
      verifyToken = (token) => admin.auth().verifyIdToken(token);
    }
  } catch (_) { verifyToken = null; }
  const resolveRole = process.env.ADMIN_ROLE_CLAIM
    ? (claims) => (claims.role || process.env.ADMIN_ROLE_CLAIM)
    : async () => "viewer";

  const server = createServer({
    verifyToken, resolveRole,
    feedUrl: process.env.EKGURU_FEED_URL || "",
    adminToken: process.env.EK_ADMIN_TOKEN || "",
    sdkOrigin: process.env.FIREBASE_SDK_ORIGIN || ""
  });
  server.listen(PORT, HOST, () => {
    console.log(`[EkGuru Admin] listening on http://${HOST}:${PORT}`);
    console.log(`[EkGuru Admin] authorization boundary: ${verifyToken ? "configured" : "NOT configured — all access denied (fail closed)"}`);
  });
}

module.exports = { createServer, buildHealth };
