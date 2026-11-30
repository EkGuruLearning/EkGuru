/* =========================================================
   EkGuru — GOOGLE SHEETS SYNC CLIENT  (admin/sheets.js)
   ---------------------------------------------------------
   Safe synchronization of staff-owned Google Sheet data into the
   admin read model. Phase 4 readiness.

   HARD RULES THIS FILE OBEYS
   ─────────────────────────
   · It NEVER reads a private report or sheet directly from the
     browser. Every read goes through the authenticated admin API
     (adminApi.syncSheet), which runs server-side with the owner's
     Apps Script token. An unauthenticated browser cannot reach the
     sheet through this module.
   · It NEVER rewrites a sheet. Synchronization is a server-side
     operation; this module only orchestrates the request, retries
     transient failures, and reports what the server did.
   · It NEVER fabricates a result. A failed sync is reported as
     failed, with the reason. A partial sync is reported per record.
   · It is idempotent at the call level: the same (kind, opId)
     retried within the window is safe to re-issue; the server is
     responsible for not double-writing.

   The retry policy: exponential backoff with jitter, a hard cap on
   attempts, and a final honest failure. Reconciliation compares the
   local expectation to the server's returned state and reports drift
   without inventing which side is "right" — it reports the facts.
   ========================================================= */

import { adminApi } from "./api.js";

const DEFAULTS = {
  maxAttempts: 4,
  baseDelayMs: 800,
  maxDelayMs: 6000
};

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

/** Generate a short, non-secret operation id for idempotent retries. */
export function newOpId(prefix = "op") {
  const rnd = (typeof crypto !== "undefined" && crypto.getRandomValues)
    ? Array.from(crypto.getRandomValues(new Uint8Array(6))).map((b) => b.toString(16).padStart(2, "0")).join("")
    : String(Date.now()) + Math.random().toString(16).slice(2, 10);
  return prefix + "-" + Date.now().toString(36) + "-" + rnd;
}

function backoff(attempt, { baseDelayMs, maxDelayMs }) {
  const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
  return Math.round(exp / 2 + Math.random() * (exp / 2)); // full jitter
}

/**
 * Synchronize one sheet kind (e.g. "tutors", "bookings", "reviews").
 * Returns a structured report:
 *   { ok, kind, attempts, results: [{ id, status, reason }], durationMs }
 * `status` is one of: synced | unchanged | skipped | failed.
 * On total failure, ok is false and results carries the last error.
 */
export async function syncSheet(token, kind, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  if (!kind || typeof kind !== "string") {
    return { ok: false, kind: kind || "", attempts: 0, results: [], error: "a sheet kind is required" };
  }
  const opId = options.opId || newOpId("sync");
  const started = Date.now();
  let lastError = "";

  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      const res = await adminApi.syncSheet(token, kind, { opId, attempt });
      return {
        ok: res.ok === true,
        kind, opId, attempts: attempt,
        results: res.results || [],
        durationMs: Date.now() - started
      };
    } catch (e) {
      lastError = e && e.message ? e.message : "unknown error";
      // Authorization errors are final — retrying will not help.
      if (e && (e.name === "AdminUnauthorized" || e.name === "AdminForbidden")) break;
      if (attempt < opts.maxAttempts) await sleep(backoff(attempt, opts));
    }
  }
  return {
    ok: false, kind, opId, attempts: opts.maxAttempts,
    results: [], error: lastError || "synchronization failed",
    durationMs: Date.now() - started
  };
}

/**
 * Reconcile a local expectation against the server's reported state.
 * Both inputs are arrays of records with a stable `id`. The result
 * names what differs; it does not decide which side is authoritative.
 *
 *   { total, matched, missingRemote, missingLocal, conflicting }
 *
 * `conflicting` lists ids present on both sides whose `updatedAt`
 * (or `version`, if provided) differs — a fact for a human to resolve.
 */
export function reconcile(localRecords, remoteRecords) {
  const local = Array.isArray(localRecords) ? localRecords : [];
  const remote = Array.isArray(remoteRecords) ? remoteRecords : [];
  const localById = new Map(local.map((r) => [r && r.id, r]));
  const remoteById = new Map(remote.map((r) => [r && r.id, r]));
  const matched = [];
  const missingRemote = [];
  const missingLocal = [];
  const conflicting = [];

  for (const [id, l] of localById) {
    const r = remoteById.get(id);
    if (!r) { missingRemote.push(id); continue; }
    const lv = l.updatedAt != null ? l.updatedAt : l.version;
    const rv = r.updatedAt != null ? r.updatedAt : r.version;
    if (lv != null && rv != null && String(lv) !== String(rv)) {
      conflicting.push({ id, local: lv, remote: rv });
    } else {
      matched.push(id);
    }
  }
  for (const [id] of remoteById) if (!localById.has(id)) missingLocal.push(id);

  return {
    total: local.length + remote.length,
    matched: matched.length,
    missingRemote,
    missingLocal,
    conflicting
  };
}

/**
 * Present a sync/reconcile report as an honest, human-readable summary
 * for the dashboard. Never invents a success.
 */
export function summarize(report) {
  if (!report) return { tone: "error", text: "No synchronization result to report." };
  if (report.ok) {
    const synced = (report.results || []).filter((r) => r.status === "synced").length;
    const unchanged = (report.results || []).filter((r) => r.status === "unchanged").length;
    const skipped = (report.results || []).filter((r) => r.status === "skipped").length;
    return {
      tone: "ok",
      text: `Synchronized ${report.kind}: ${synced} updated, ${unchanged} unchanged, ${skipped} skipped.`
    };
  }
  return { tone: "bad", text: `Synchronization of ${report.kind} failed: ${report.error || "unknown error"}.` };
}
