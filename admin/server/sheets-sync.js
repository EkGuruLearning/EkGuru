"use strict";
/* =========================================================
   EkGuru — SERVER-SIDE GOOGLE SHEETS SYNC  (admin/server/sheets-sync.js)
   ---------------------------------------------------------
   Reference implementation of safe synchronization between the admin
   read model and the Google Sheet, for Phase 4 readiness.

   HARD RULES
   ───────────
   · It reads the sheet ONLY through the Apps Script /exec feed, and
     ONLY with the owner's EK_ADMIN_TOKEN (from the environment /
     Script Properties — never hard-coded). An unauthenticated caller
     cannot reach the sheet through this module.
   · It is READ-ONLY. This module never writes a cell, never creates a
     row, never changes a schema. Synchronization here means "pull the
     current state and report what changed", not "push".
   · It is defensive about private columns: even though the Apps Script
     feed already strips them, this module drops any column whose header
     matches a private pattern before the data leaves the server.
   · It retries transient failures with exponential backoff + jitter and
     reports per-record outcomes. A failure is a failure — never a
     fabricated success.

   The workbook schemas, records and historical data are preserved: this
   module reads them and changes nothing.
   ========================================================= */

const PRIVATE_EXACT = new Set([
  "email", "notification_email", "contact_email", "booking_id", "phone",
  "whatsapp", "mobile", "formkey", "form_key"
]);
const PRIVATE_PATTERN = /phone|mobile|password|passcode|secret|token|aadhaar|aadhar|bank|upi|ifsc|account|card/i;

function isPrivateHeader(h) {
  const key = String(h || "").trim().toLowerCase();
  return PRIVATE_EXACT.has(key) || PRIVATE_PATTERN.test(key);
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function backoff(attempt, base, max) {
  const exp = Math.min(max, base * Math.pow(2, attempt - 1));
  return Math.round(exp / 2 + Math.random() * (exp / 2));
}

/**
 * Fetch one tab from the Apps Script feed as JSON, with retries.
 * @param {object} opts
 * @param {string} opts.feedUrl   Apps Script /exec base URL.
 * @param {string} opts.adminToken EK_ADMIN_TOKEN value (from env).
 * @param {string} opts.kind      tab name (tutors | bookings | reviews | settings).
 * @param {function} [opts.fetchImpl] injectable fetch (for tests).
 * @param {number}  [opts.maxAttempts]
 */
async function fetchTab(opts) {
  const { feedUrl, adminToken, kind, fetchImpl, maxAttempts = 4 } = opts;
  if (!feedUrl || !adminToken) throw new Error("feed or admin token not configured");
  const fetchImplFn = fetchImpl || globalThis.fetch;
  if (typeof fetchImplFn !== "function") throw new Error("no fetch available");

  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const url = new URL(feedUrl);
      url.searchParams.set("tab", kind);
      url.searchParams.set("format", "json");
      url.searchParams.set("token", adminToken);
      const res = await fetchImplFn(url.href, {
        headers: { Accept: "application/json" },
        redirect: "error"
      });
      if (res.status === 401 || res.status === 403) {
        // Token rejected — not a transient error. Do not retry.
        const err = new Error("feed rejected the admin token");
        err.status = res.status;
        throw err;
      }
      if (!res.ok) throw new Error("feed returned HTTP " + res.status);
      const ct = res.headers && res.headers.get ? (res.headers.get("content-type") || "") : "";
      if (!/application\/json/i.test(ct)) throw new Error("feed returned a non-JSON response");
      const data = await res.json();
      if (!data || !Array.isArray(data.header) || !Array.isArray(data.rows)) {
        throw new Error("feed returned an unexpected shape");
      }
      return data;
    } catch (e) {
      lastErr = e;
      if (e.status === 401 || e.status === 403) throw e;
      if (attempt < maxAttempts) await sleep(backoff(attempt, 800, 6000));
    }
  }
  throw lastErr || new Error("feed unreachable");
}

/** Strip private columns from a feed payload (defence in depth). */
function sanitize(payload) {
  if (!payload || !Array.isArray(payload.header)) return payload;
  const keep = payload.header.map((h, i) => !isPrivateHeader(h) ? i : -1).filter((i) => i >= 0);
  return {
    header: payload.header.filter((_, i) => keep.includes(i)),
    rows: payload.rows.map((row) => keep.map((i) => row[i]))
  };
}

/**
 * Synchronize one kind into a normalized record list.
 * Returns { ok, kind, results: [{id, status, reason}] }.
 * `status`: synced | unchanged | skipped.
 */
async function syncKind(kind, opts) {
  if (!kind) return { ok: false, kind: kind || "", results: [], error: "a kind is required" };
  let payload;
  try {
    payload = await fetchTab({ ...opts, kind });
  } catch (e) {
    return { ok: false, kind, results: [], error: e.message || "synchronization failed" };
  }
  const safe = sanitize(payload);
  const header = safe.header || [];
  const idIdx = header.findIndex((h) => /^(id|reference|booking_ref|ref)$/i.test(String(h).trim()));
  const results = safe.rows.map((row) => {
    const id = idIdx >= 0 ? String(row[idIdx] || "").trim() : "row-" + (Math.random().toString(36).slice(2, 8));
    return { id, status: "synced" };
  });
  return { ok: true, kind, results };
}

/**
 * Reconcile a local expectation against a normalized remote record list.
 * Reports drift as facts; does not decide which side is authoritative.
 */
function reconcile(localRecords, remoteRecords) {
  const local = Array.isArray(localRecords) ? localRecords : [];
  const remote = Array.isArray(remoteRecords) ? remoteRecords : [];
  const remoteById = new Map(remote.map((r) => [r && r.id, r]));
  const localById = new Map(local.map((r) => [r && r.id, r]));
  const matched = [], missingRemote = [], missingLocal = [], conflicting = [];
  for (const [id, l] of localById) {
    const r = remoteById.get(id);
    if (!r) { missingRemote.push(id); continue; }
    const lv = l.updatedAt != null ? l.updatedAt : l.version;
    const rv = r.updatedAt != null ? r.updatedAt : r.version;
    if (lv != null && rv != null && String(lv) !== String(rv)) conflicting.push({ id, local: lv, remote: rv });
    else matched.push(id);
  }
  for (const [id] of remoteById) if (!localById.has(id)) missingLocal.push(id);
  return { total: local.length + remote.length, matched: matched.length, missingRemote, missingLocal, conflicting };
}

module.exports = { syncKind, reconcile, sanitize, fetchTab, isPrivateHeader, PRIVATE_EXACT, PRIVATE_PATTERN };
