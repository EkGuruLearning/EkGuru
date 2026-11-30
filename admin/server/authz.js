"use strict";
/* =========================================================
   EkGuru — STAFF ADMIN AUTHORIZATION BOUNDARY  (admin/server/authz.js)
   ---------------------------------------------------------
   This is the SERVER-SIDE boundary that issue #91 requires. It is the
   only thing that decides who is staff and what they may do. The
   browser never decides this.

   Design:

   · A Google ID token presented by the browser is NEVER trusted on its
     own. It is verified server-side by a token verifier the owner
     injects (the Firebase Admin SDK's verifyIdToken, or an equivalent
     Google-signed-JWT verifier). If no verifier is configured, this
     module FAILS CLOSED: every request is denied.

   · On successful verification the boundary issues a bounded
     server-side session (an opaque id in an httpOnly cookie). Data
     endpoints authorize the REQUEST, not the token, against that
     server-side session. Revoking a session takes effect immediately.

   · Roles are assigned by the server from the verified identity (a
     claim or an owner-maintained directory). The client cannot set or
     escalate a role.

   · Authorization is deny-by-default: a role not listed for a
     resource is denied with 403, and an unauthenticated request is
     denied with 401. There is no implicit access.

   This file contains NO credentials and NO private endpoint contracts
   beyond the private admin API this server itself implements. It is a
   reference template: the owner deploys it on a private host and
   wires the real token verifier and role resolver.
   ========================================================= */

const crypto = require("crypto");

/* ---- role → resource permission matrix (deny-by-default) ---- */
const PERMISSIONS = {
  "session": new Set(["owner", "admin", "editor", "reviewer", "analyst", "viewer"]),
  "dashboard": new Set(["owner", "admin", "editor", "reviewer", "analyst", "viewer"]),
  "courses": new Set(["owner", "admin", "editor"]),
  "tutors": new Set(["owner", "admin"]),
  "students": new Set(["owner", "admin"]),
  "content": new Set(["owner", "admin", "editor", "reviewer"]),
  "reviews": new Set(["owner", "admin", "editor", "reviewer"]),
  "bookings": new Set(["owner", "admin", "reviewer"]),
  "analytics": new Set(["owner", "admin", "analyst"]),
  "health": new Set(["owner", "admin", "analyst", "viewer"]),
  "sheets": new Set(["owner", "admin"])
};

const SESSION_COOKIE = "ekg_admin_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

/* ---- a session store (in-memory reference; swap for a durable store) ---- */
function createSessionStore() {
  const sessions = new Map();
  return {
    create(claims) {
      const id = crypto.randomBytes(32).toString("base64url");
      sessions.set(id, { ...claims, id, expiresAt: Date.now() + SESSION_TTL_MS });
      return id;
    },
    get(id) {
      const s = sessions.get(id);
      if (!s) return null;
      if (s.expiresAt <= Date.now()) { sessions.delete(id); return null; }
      return s;
    },
    destroy(id) { sessions.delete(id); }
  };
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function setSessionCookie(res, id) {
  const attrs = [
    SESSION_COOKIE + "=" + id,
    "HttpOnly",
    "SameSite=Strict",
    "Secure",
    "Path=/",
    "Max-Age=" + Math.floor(SESSION_TTL_MS / 1000)
  ];
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", SESSION_COOKIE + "=; HttpOnly; SameSite=Strict; Secure; Path=/; Max-Age=0");
}

/**
 * Create the authorization boundary.
 * @param {object} opts
 * @param {function} [opts.verifyToken]  async (token) => claims. MUST be
 *   provided in production. If absent, every request is denied (fail closed).
 * @param {function} [opts.resolveRole]   async (claims) => role string.
 * @param {object}   [opts.store]         session store (default in-memory).
 */
function createAuthz({ verifyToken, resolveRole, store } = {}) {
  const sessions = store || createSessionStore();
  const configured = typeof verifyToken === "function" && typeof resolveRole === "function";
  const allowedStaffRoles = PERMISSIONS.session;

  // Both Google authentication and explicit staff authorization are mandatory.
  async function verifiedStaff(token) {
    if (!configured || typeof token !== "string" || !token || token.length > 16384) return null;
    try {
      const claims = await verifyToken(token);
      if (!claims || typeof claims.sub !== "string" || !claims.sub ||
          typeof claims.email !== "string" || !claims.email || claims.email_verified !== true ||
          claims.firebase?.sign_in_provider !== "google.com") return null;
      const role = await resolveRole(claims);
      if (!allowedStaffRoles.has(role)) return null;
      return { uid: claims.sub, email: claims.email, name: claims.name || claims.email, role };
    } catch (_) { return null; }
  }

  async function startSession(req, res, token) {
    const staff = await verifiedStaff(token);
    if (!staff) return null;
    const previous = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (previous) sessions.destroy(previous);
    // Reference store is process memory only. Never persist or log the token.
    const sid = sessions.create({ ...staff, token });
    setSessionCookie(res, sid);
    return staff;
  }

  // Explicit bearer credentials take precedence: never fall back to an old
  // staff cookie after a failed or switched Firebase login.
  async function authenticate(req, res) {
    if (!configured) return null;
    const sid = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    const header = req.headers.authorization;
    if (header !== undefined) {
      const m = /^Bearer\s+(.+)$/i.exec(String(header).trim());
      const staff = m ? await verifiedStaff(m[1]) : null;
      const previous = sid && sessions.get(sid);
      if (previous && (!staff || previous.uid !== staff.uid || previous.role !== staff.role)) {
        sessions.destroy(sid);
        clearSessionCookie(res);
      }
      return staff;
    }
    const s = sid && sessions.get(sid);
    if (!s) return null;
    const current = await verifiedStaff(s.token);
    if (!current || current.uid !== s.uid || current.role !== s.role) {
      sessions.destroy(sid);
      clearSessionCookie(res);
      return null;
    }
    return current;
  }

  async function requireAuth(req, res) {
    const identity = await authenticate(req, res);
    if (!identity) {
      const err = new Error("unauthorized");
      err.status = 401;
      throw err;
    }
    return identity;
  }

  async function requireRole(req, res, resource) {
    const identity = await requireAuth(req, res);
    const allowed = PERMISSIONS[resource];
    if (!allowed || !allowed.has(identity.role)) {
      const err = new Error("forbidden");
      err.status = 403;
      throw err;
    }
    return identity;
  }

  return {
    authenticate, startSession, requireAuth, requireRole,
    sessions, PERMISSIONS,
    setSessionCookie, clearSessionCookie,
    isConfigured: configured
  };
}

module.exports = {
  createAuthz, createSessionStore, parseCookies,
  setSessionCookie, clearSessionCookie,
  PERMISSIONS, SESSION_COOKIE, SESSION_TTL_MS
};
