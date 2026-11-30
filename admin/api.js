/* =========================================================
   EkGuru — STAFF ADMIN API CLIENT  (admin/api.js)
   ---------------------------------------------------------
   Talks to the PRIVATE admin API served by the reference server
   (admin/server/server.js). Same-origin only.

   Rules this file obeys:

   · It NEVER invents an endpoint. Every path below is a contract
     of the private admin API; if the API is not configured or not
     reachable, the call fails with an honest error.
   · It NEVER trusts a bare HTTP 200. Every response is validated
     against an approved shape before it is returned. A 200 that does
     not match is treated as an error.
   · It never fabricates data. Empty is empty; unavailable is
     unavailable; the caller decides what to render.
   · Authorization is the server's job. This client only carries the
     Firebase bearer token and surfaces the server's verdict (401 =
     not signed in, 403 = not permitted). It never grants itself a
     role or a record.
   ========================================================= */

import { adminConfig } from "./config.js";

const API_BASE = (adminConfig.apiBase || "").replace(/\/+$/, "");

export class AdminApiUnavailable extends Error {
  constructor(message = "The admin service is temporarily unavailable.") {
    super(message);
    this.name = "AdminApiUnavailable";
  }
}
export class AdminUnauthorized extends Error {
  constructor(message = "Your session could not be verified. Please sign in again.") {
    super(message);
    this.name = "AdminUnauthorized";
  }
}
export class AdminForbidden extends Error {
  constructor(code = "access_denied") {
    super("This action is not permitted for your role.");
    this.name = "AdminForbidden";
    this.code = code;
  }
}

/* ---- approved response shapes (validated, not assumed) ---- */
const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const isStr = (x) => typeof x === "string";

function validSession(v) {
  return isObj(v) && isObj(v.user) && isStr(v.user.id) && isStr(v.user.email)
    && typeof v.user.emailVerified === "boolean" && isStr(v.user.displayName)
    && isStr(v.user.role) && ["owner", "admin", "editor", "reviewer", "analyst", "viewer"].includes(v.user.role);
}
function validList(v) {
  return isObj(v) && Array.isArray(v.items) && typeof v.count === "number";
}
function validStatus(v) {
  return isObj(v) && typeof v.ok === "boolean";
}

const SHAPES = {
  session: validSession,
  dashboard: (v) => isObj(v) && Array.isArray(v.modules),
  list: validList,
  status: validStatus,
  sync: (v) => isObj(v) && typeof v.ok === "boolean" && Array.isArray(v.results)
};

async function request(path, { method = "GET", body, token, shape } = {}) {
  if (!API_BASE) throw new AdminApiUnavailable("The admin API is not configured for this host.");
  const url = new URL(path, API_BASE + "/");
  if (url.origin !== location.origin) throw new AdminApiUnavailable("The admin API must be same-origin.");

  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) {
    if (!isStr(token) || !token || /[\r\n]/.test(token)) throw new AdminUnauthorized();
    headers.Authorization = "Bearer " + token;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url.href, {
      method, headers, body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store", credentials: "same-origin", redirect: "error", signal: controller.signal
    });
    if (res.status === 401) throw new AdminUnauthorized();
    if (res.status === 403) {
      let err = {}; try { err = await res.json(); } catch (_) {}
      throw new AdminForbidden(isStr(err.error) ? err.error : "access_denied");
    }
    if (res.status === 404) throw new AdminApiUnavailable("That admin resource does not exist.");
    if (!res.ok) throw new AdminApiUnavailable("The admin service could not complete this request.");
    if (!/^application\/json(?:\s*;|$)/i.test(res.headers.get("content-type") || "")) {
      throw new AdminApiUnavailable("The admin service returned an unexpected response.");
    }
    const value = await res.json();
    if (shape && !SHAPES[shape](value)) {
      throw new AdminApiUnavailable("The admin service returned an unexpected response.");
    }
    return value;
  } catch (e) {
    if (e instanceof AdminUnauthorized || e instanceof AdminForbidden || e instanceof AdminApiUnavailable) throw e;
    if (e && e.name === "AbortError") throw new AdminApiUnavailable("The admin service took too long to respond.");
    throw new AdminApiUnavailable();
  } finally {
    clearTimeout(timer);
  }
}

/* ---- the approved private admin routes ----
   These mirror the reference server's contract. They are PRIVATE:
   served only from the admin host, never from the public deploy set. */
export const adminApi = {
  /* Verify a Firebase token and start a server-side session. */
  async startSession(token) {
    return request("/v1/admin/session", { method: "POST", body: { token }, shape: "session" });
  },
  /* Read the current server-verified session.
     The session is carried by an httpOnly cookie set at sign-in, so
     this call does NOT need a bearer token — and a bare cookie is
     never trusted for data, only to look up the server-side session. */
  async getSession() {
    return request("/v1/admin/session", { shape: "session" });
  },
  async logout() {
    return request("/v1/admin/logout", { method: "POST", shape: "status" });
  },
  /* Aggregated read model for the overview. */
  async dashboard(token) {
    return request("/v1/admin/dashboard", { token, shape: "dashboard" });
  },
  /* Generic, role-gated list endpoint (courses, tutors, students, …). */
  async list(token, resource) {
    return request("/v1/admin/" + encodeURIComponent(resource), { token, shape: "list" });
  },
  /* Content review queue. */
  async reviews(token) {
    return request("/v1/admin/reviews", { token, shape: "list" });
  },
  /* Bookings. */
  async bookings(token) {
    return request("/v1/admin/bookings", { token, shape: "list" });
  },
  /* System health (read-only). */
  async health(token) {
    return request("/v1/admin/health", { token, shape: "status" });
  },
  /* Google Sheets synchronization (server-side, token-gated). */
  async syncSheet(token, kind, options = {}) {
    return request("/v1/admin/sheets/sync", {
      method: "POST", token, body: { kind, ...options }, shape: "sync"
    });
  }
};
