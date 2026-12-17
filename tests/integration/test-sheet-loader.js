#!/usr/bin/env node
/* Loader smoke test against the LIVE production tutor feed.

   What it proves, in CI (this is the network step):

   1. The configured Apps Script feed serves the public tutor data. If that
      fails, the published Sheet is still tried through the shared fetch
      contract: output=csv first, output=tsv fallback.
   2. js/sheet.js applies the fetched data through the exact browser code path
      (parse -> records -> applyRecords) and publishes exactly the current
      rule: active registry tutors, plus approved=yes sheet-only tutors that
      have a safe id and a name (a photo is optional since 17 Nov 2026). Approved, active
      Sheet rows are intentional public listings; their dynamic profiles stay
      noindex until the static publication workflow runs.

   Expectations are derived from the fetched rows, so changes to the approved
   roster do not make this smoke test stale.

   Run:  node tests/integration/test-sheet-loader.js
   ============================================================ */
"use strict";
const fs = require("fs");
const path = require("path");

const SHEET_FETCH = require(path.join(__dirname, "../../tools/sheet-fetch.js"));

const cfgText = fs.readFileSync(path.join(__dirname, "../..", "js", "site-config.js"), "utf8");
const m = /sheet:\s*\{[\s\S]*?csvUrl:\s*"([^"]+)"/.exec(cfgText);
if (!m) { console.error("could not find sheet.csvUrl in js/site-config.js"); process.exit(1); }
const CSV_URL = m[1];
const feedMatch = /feed:\s*\{[\s\S]*?url:\s*"([^"]*)"/.exec(cfgText);
const FEED_URL = feedMatch && /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(feedMatch[1])
  ? feedMatch[1] : "";
console.log("tutor feed:", FEED_URL ? FEED_URL.slice(0, 70) + "…" : "not configured");

const REGISTRY = (() => {
  const src = fs.readFileSync(path.join(__dirname, "../..", "js", "tutors", "_registry.js"), "utf8");
  const mm = /window\.EKGURU_TUTOR_ORDER\s*=\s*\[([\s\S]*?)\]/.exec(src);
  return (mm[1].match(/"[a-z0-9-]+"/g) || []).map((s) => s.replace(/"/g, ""));
})();

(async function () {
  /* ---- 1. live fetch follows the browser's feed-first contract ---- */
  let rows, fmt, usedFallback, rawText;
  let feedError = "";
  if (FEED_URL) {
    try {
      const response = await fetch(FEED_URL + "?tab=tutors&t=" + Date.now());
      const text = await response.text();
      if (!response.ok || /^\s*</.test(text)) throw new Error("HTTP " + response.status + " or HTML response");
      const feedRows = SHEET_FETCH.parseCSV(text);
      const feedHead = SHEET_FETCH.headerOf(feedRows);
      if (feedHead.indexOf("id") === -1) throw new Error("feed has no tutor id column");
      rows = feedRows; fmt = "Apps Script feed"; usedFallback = false; rawText = text;
    } catch (e) { feedError = e.message || String(e); }
  } else {
    feedError = "no valid feed.url in js/site-config.js";
  }
  if (!rows) {
    try {
      const got = await SHEET_FETCH.fetchSheetRows((u) => fetch(u), CSV_URL);
      rows = got.rows; fmt = got.format; usedFallback = true; rawText = got.text;
      console.log("feed unavailable; CSV/TSV fallback:", feedError);
    } catch (e) {
      console.log("FAIL: tutor feed and published Sheet are unreachable: feed=" + feedError + "; " + e.message);
      process.exit(1);
    }
  }
  console.log(`live sheet: ${rows.length} rows via ${fmt}` +
    (usedFallback ? "  (published CSV/TSV fallback)" : ""));
  if (usedFallback) console.log("PASS  feed -> published Sheet fallback");

  const head = SHEET_FETCH.headerOf(rows);
  const recs = SHEET_FETCH.toRecords(rows);
  const isHidden = (r) => /^(no|false|0|n|hidden)$/i.test(String(r.active || "yes").trim());
  const approved = (r) => /^(yes|true|1|y|approved)$/i.test(String(r.approved || "").trim());
  const hasRealPhoto = (r) => {
    const photo = String(r.photo || "").trim();
    return !!photo && !/placeholder/i.test(photo);
  };
  const safeId = (r) => /^[a-z0-9][a-z0-9-]{1,59}$/.test(String(r.id || ""));
  const shouldShow = recs
    .filter((r) => {
      if (!r.id || r.id.charAt(0) === "#" || isHidden(r)) return false;
      if (REGISTRY.indexOf(r.id) > -1) return true;
      /* 17 Nov 2026 — a photo is no longer required; hasRealPhoto() is kept only for the log line */
      return approved(r) && safeId(r) && !!String(r.name || "").trim();
    })
    .map((r) => r.id);

  /* ---- 2. the browser code path against the same live bytes ---- */
  const warns = [];
  const origWarn = console.warn;
  console.warn = function () { warns.push([].join.call(arguments, " ")); origWarn.apply(console, arguments); };

  global.window = {};
  window.EKGURU_SITE = { sheet: { csvUrl: CSV_URL, cacheMinutes: 5, alwaysRevalidate: true }, feed: { url: FEED_URL, cacheSeconds: 30 } };
  window.EKGURU_TUTORS = REGISTRY.map((id) => ({ id, name: id }));
  window.EKGURU_TUTOR_DEFAULTS = { thumb: "images/placeholder-tutor.jpg", photo: null, headline: "" };
  window.EKGURU_TUTOR_ORDER = REGISTRY.slice();

  /* Stub the network with the exact live bytes — js/sheet.js parses and
     applies them exactly as a browser would have (its own parser, its own
     csv/tsv sniff). Never a rows -> text round trip: multi-line about/bio
     cells would lose their quoting. */
  const browserRequests = [];
  global.fetch = window.fetch = (url) => {
    browserRequests.push(String(url));
    const isFeed = !!FEED_URL && String(url).startsWith(FEED_URL);
    const failFeed = usedFallback && isFeed;
    return Promise.resolve({
      ok: !failFeed, status: failFeed ? 503 : 200,
      headers: { get: () => (fmt === "tsv" ? "text/tab-separated-values" : "text/csv") },
      text: () => Promise.resolve(failFeed ? "temporarily unavailable" : rawText)
    });
  };
  global.localStorage = (function () {
    const s = {};
    return { getItem: (k) => (k in s ? s[k] : null), setItem: (k, v) => { s[k] = String(v); }, removeItem: (k) => { delete s[k]; } };
  })();
  global.document = { addEventListener() {} };
  global.CustomEvent = function (type, opts) { this.type = type; this.detail = (opts || {}).detail || {}; };

  require(path.join(__dirname, "../..", "js", "sheet.js"));

  const deadline = Date.now() + 20000;
  (function poll() {
    const info = window.EKGURU_SHEET_INFO;
    if (!info || info.loaded === undefined) {
      if (Date.now() > deadline) return finish();
      return setTimeout(poll, 250);
    }
    finish();
  })();

  function finish() {
    const info = window.EKGURU_SHEET_INFO || {};
    console.log("EKGURU_SHEET_INFO:", JSON.stringify(info));
    const missing = warns.filter((w) => /missing columns/.test(w));
    const privateFeedColumns = new Set(["email", "notification_email", "formkey"]);
    const unexpectedMissing = usedFallback ? missing : missing.filter((w) => {
      const start = w.indexOf("missing columns:");
      const end = w.indexOf(" —", start);
      if (start < 0 || end < 0) return true;
      const cols = w.slice(start + "missing columns:".length, end).trim();
      return cols.split(",").some((column) => !privateFeedColumns.has(column.trim().toLowerCase()));
    });
    console.log("tutors published after apply:", window.EKGURU_TUTORS.map((t) => t.id).join(", ") || "(none)");
    console.log("expected (active registry + approved/photo-eligible sheet rows):", shouldShow.join(", ") || "(none)");

    let ok = true;
    if (info.loaded !== true) { console.log("FAIL: sheet did not load"); ok = false; }
    if (!(info.rows >= 1)) { console.log("FAIL: expected >=1 rows, got " + info.rows); ok = false; }
    if (unexpectedMissing.length) { console.log("FAIL: unexpected missing-column warnings:\n" + unexpectedMissing.join("\n")); ok = false; }
    if (!usedFallback) {
      const privateLeaks = head.filter((column) => ["email", "notification_email", "formkey", "whatsapp", "phone", "mobile"].includes(column));
      if (privateLeaks.length) { console.log("FAIL: private tutor columns in public feed: " + privateLeaks.join(", ")); ok = false; }
    }
    if (FEED_URL && !(browserRequests[0] || "").startsWith(FEED_URL + "?tab=tutors")) {
      console.log("FAIL: browser did not try the configured tutors feed first"); ok = false;
    }
    if (!usedFallback && browserRequests.some((u) => u.startsWith(CSV_URL))) {
      console.log("FAIL: browser touched the retired published Sheet although the feed worked"); ok = false;
    }
    if (usedFallback && !browserRequests.some((u) => u.startsWith("https://docs.google.com/spreadsheets/"))) {
      console.log("FAIL: browser did not attempt the published Sheet fallback"); ok = false;
    }

    const present = window.EKGURU_TUTORS.map((t) => t.id);
    const wrongMissing = shouldShow.filter((id) => present.indexOf(id) === -1);
    const wrongExtra = present.filter((id) => shouldShow.indexOf(id) === -1);
    if (wrongMissing.length) { console.log("FAIL: should be public but is not: " + wrongMissing.join(", ")); ok = false; }
    if (wrongExtra.length) { console.log("FAIL: published against the rule: " + wrongExtra.join(", ")); ok = false; }

    window.EKGURU_TUTORS.forEach((t) => {
      if (!t.name || t.name === t.id) {
        /* hidden rows carry no name (they are excluded anyway) */
        if (shouldShow.indexOf(t.id) > -1) { console.log("FAIL: tutor lost its name: " + t.id); ok = false; }
      }
    });

    console.log(ok ? "PASS" : "FAIL");
    process.exit(ok ? 0 : 1);
  }
})();
