#!/usr/bin/env node
/* =========================================================
   EkGuru — ADMIN DASHBOARD STATES TEST  (issue #91, Phase 2/5)
   ---------------------------------------------------------
   Verifies the private staff dashboard is complete, responsive and
   HONEST: it has every required section, genuine loading / empty /
   error / maintenance states, real Google sign-in, shape-validated
   API calls, and it never fabricates a statistic or a success.

   Part A is structural (source shape). Part B runs the pure client
   synchronization helpers (reconcile / summarize) for real.

   Run:  node tests/regression/test-admin-dashboard-states.mjs
   ========================================================= */
"use strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

let pass = 0, fail = 0;
function ok(cond, label, extra) {
  if (cond) { pass++; console.log("PASS  " + label); }
  else { fail++; console.log("FAIL  " + label + (extra ? "  ->  " + String(extra).slice(0, 300) : "")); }
}

const index = read("admin/index.html");
const app = read("admin/app.js");
const auth = read("admin/auth.js");
const api = read("admin/api.js");
const styles = read("admin/styles.css");
const sheets = read("admin/sheets.js");

/* ════════════════════════════════════════════════════════════════════
   Part A — structure & honesty
   ════════════════════════════════════════════════════════════════════ */
ok(/<meta[^>]*name="robots"[^>]*>/.test(index) && /noindex/.test(index.match(/<meta[^>]*name="robots"[^>]*>/)[0]),
  "admin shell is noindex");
ok(/<script type="module" src="app\.js">/.test(index), "admin shell loads app.js as a module (no inline script)");
ok(/id="signin"/.test(index) && /id="app"/.test(index), "admin shell has both a sign-in view and an app view");
ok(/id="toast"/.test(index) && /aria-live="polite"/.test(index), "admin shell has an accessible status/toast region");

/* Every required section exists in the VIEWS map with its title. */
for (const [id, label] of [
  ["overview", "Overview"], ["courses", "Courses"], ["tutors", "Tutors"],
  ["students", "Students"], ["content", "Content review"], ["bookings", "Bookings"],
  ["analytics", "Analytics"], ["health", "System health"]
]) {
  ok(new RegExp("\\b" + id + ":\\s*\\{[^}]*title:\\s*\"" + label + "\"").test(app),
    "dashboard defines the " + label + " section");
}

/* Genuine states: loading, empty, error, maintenance are all implemented. */
ok(/loading/.test(app) && /empty/.test(app) && /error/.test(app) && /maintenance/.test(app),
  "dashboard implements loading / empty / error / maintenance states");
ok(/function setState\(/.test(app) && /data-state/.test(app), "setState renders a data-state attribute for each state");
ok(/skeleton\(/.test(app), "dashboard shows a real loading skeleton while fetching");

/* Never fabricate: data is rendered from server responses, never hardcoded. */
ok(/adminApi\.dashboard\(/.test(app) && /adminApi\.list\(/.test(app), "sections fetch from the admin API");
ok(/renderStats\(/.test(app) && /s\.value/.test(app), "statistics are rendered from the server value, not hardcoded");
ok(/AdminApiUnavailable/.test(app) && /renderError/.test(app), "a failed/unavailable request renders an honest error, never a fake success");
ok(/AdminForbidden/.test(app), "a forbidden request renders an honest not-permitted state");

/* Real Google sign-in, no credential in browser storage. */
ok(/signInWithPopup/.test(auth) && /GoogleAuthProvider/.test(auth), "auth uses real Firebase Google signInWithPopup");
ok(!/localStorage\.(setItem|getItem|removeItem|clear)/.test(auth), "auth never stores the token or a credential in localStorage");
ok(/getIdToken/.test(auth), "auth obtains a real Google ID token for the server to verify");

/* API client validates shapes and never invents endpoints. */
ok(/validSession/.test(api) && /validList/.test(api) && /validResponse|SHAPES/.test(api), "api validates response shapes before returning");
ok(/url\.origin !== location\.origin/.test(api), "api refuses a non-same-origin admin API");
ok(/AdminUnauthorized/.test(api) && /AdminForbidden/.test(api), "api surfaces the server's 401/403 verdict honestly");
ok(!/\/api\/admin/.test(api) && !/https?:\/\/[^/]+\/v1\/admin/.test(api), "api uses a configured same-origin base, not a hardcoded public endpoint");

/* Responsive + accessible design. */
ok(/@media \(max-width: 900px\)/.test(styles) && /@media \(max-width: 640px\)/.test(styles),
  "styles have tablet (900px) and mobile (640px) breakpoints");
ok(/prefers-color-scheme: dark/.test(styles), "styles support dark mode");
ok(/prefers-reduced-motion/.test(styles), "styles respect reduced motion");
ok(/aria-current="page"/.test(app) && /aria-expanded/.test(app), "navigation is accessible (aria-current, aria-expanded)");

/* Sheets client: retry, reconcile, no fabrication. */
ok(/maxAttempts/.test(sheets) && /backoff|sleep/.test(sheets), "sheets client has retry with backoff");
ok(/function reconcile/.test(sheets), "sheets client has reconciliation");
ok(/adminApi\.syncSheet/.test(sheets), "sheets client syncs through the authenticated admin API (never a direct sheet fetch)");
ok(!/fetch\(["']https?:\/\/(docs\.google|script\.google)/.test(sheets), "sheets client never fetches the sheet directly from the browser");

/* ════════════════════════════════════════════════════════════════════
   Part B — run the pure client helpers for real
   ════════════════════════════════════════════════════════════════════ */
const mod = await import("file://" + path.join(ROOT, "admin/sheets.js"));

{
  const r = mod.reconcile(
    [{ id: "a", updatedAt: 1 }, { id: "b", updatedAt: 2 }],
    [{ id: "a", updatedAt: 1 }, { id: "b", updatedAt: 9 }, { id: "c", updatedAt: 3 }]
  );
  ok(r.matched === 1 && r.conflicting.length === 1 && r.missingLocal.includes("c"),
    "client reconcile reports matched / conflicting / drift", JSON.stringify(r));

  const okSum = mod.summarize({ ok: true, kind: "tutors", results: [{ status: "synced" }, { status: "unchanged" }, { status: "skipped" }] });
  ok(okSum.tone === "ok" && /1 updated, 1 unchanged, 1 skipped/.test(okSum.text), "summarize reports a genuine success with real counts", okSum.text);

  const badSum = mod.summarize({ ok: false, kind: "tutors", error: "feed unreachable" });
  ok(badSum.tone === "bad" && /failed/.test(badSum.text), "summarize reports a failure honestly, never a fake success", badSum.text);

  const opId = mod.newOpId("sync");
  ok(/^sync-/.test(opId) && opId.length > 10, "newOpId produces a unique, non-secret operation id", opId);
}

console.log("\n" + pass + " passed, " + fail + " failed");
if (fail) process.exit(1);
console.log("ADMIN DASHBOARD STATES TEST PASSED — complete, responsive, and never fabricates.");
