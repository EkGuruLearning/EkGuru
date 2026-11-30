#!/usr/bin/env node
/* =========================================================
   EkGuru — SUPPORT LEGACY-PAYMENT RETIREMENT TEST  (no network)
   ---------------------------------------------------------
   The legacy PayPal + Razorpay contribution flows (and the
   sheet-driven extra payment methods) were retired as part of
   the public cleanup. This test is the guard: it proves the
   retired flows cannot reappear from a stale sheet row, a stale
   cache or a hand edit.

   Proves:
   1. support/index.html carries NO #support-link-paypal and NO
      #support-link-razorpay anchor, and no PayPal / Razorpay link.
   2. js/site-config.js has no supportPaypal / supportRazorpay keys
      and no centralized payment config.
   3. js/support.js renders no payment method (no OPTIONS /
      STATIC_LINKS payment rendering).
   4. The retired assets (css/support-razorpay.css,
      js/support-razorpay.js) are gone from the tree.
   5. The support page states plainly that contributions are paused.

   Run:  node tests/regression/test-support-static.mjs
   ========================================================= */
"use strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "../..");
const read = (p) => readFileSync(path.join(ROOT, p), "utf8");

const html = read("support/index.html");
const config = read("js/site-config.js");
const supportJs = read("js/support.js");

let checks = 0, failures = 0;
function check(name, cond) {
  checks++;
  console.log((cond ? "PASS  " : "FAIL  ") + name);
  if (!cond) failures++;
}

/* 1. no retired payment anchors or links on the support page */
for (const id of ["support-link-paypal", "support-link-razorpay"]) {
  const tags = html.match(new RegExp('<a[^>]*\\bid="' + id + '"[^>]*>', "gi")) || [];
  check("no #" + id + " anchor on support page", tags.length === 0);
}
check("support page links no PayPal", !/paypal\.me/i.test(html));
check("support page links no Razorpay", !/razorpay\.com|rzp\.io/i.test(html));
check("support page loads no razorpay stylesheet", !/support-razorpay\.css/i.test(html));

/* 2. no payment config in site-config.js */
check("site-config has no supportPaypal", !/supportPaypal/.test(config));
check("site-config has no supportRazorpay", !/supportRazorpay/.test(config));
check("site-config has no centralized PAYMENT_MODE", !/PAYMENT_MODE/.test(config));
check("site-config has no RAZORPAY_PAYMENT_LINK", !/RAZORPAY_PAYMENT_LINK/.test(config));
check("site-config has no baked payment snapshot", !/EKGURU_BAKED_SUPPORT/.test(config));

/* 3. support.js renders no payment method */
check("support.js has no payment OPTIONS renderer", !/var OPTIONS = \[/.test(supportJs));
check("support.js has no static payment link upgrader", !/STATIC_LINKS/.test(supportJs));
check("support.js still renders support hours", /renderHours/.test(supportJs));

/* 4. retired assets removed */
check("css/support-razorpay.css is deleted", !existsSync(path.join(ROOT, "css/support-razorpay.css")));
check("js/support-razorpay.js is deleted", !existsSync(path.join(ROOT, "js/support-razorpay.js")));

/* 5. the page tells the truth */
check("support page states contributions are paused",
  /contributions are paused|Contributions are temporarily unavailable/i.test(html));
check("support page does not promise a payment method",
  !/Pick any method below/i.test(html));

console.log("\n" + checks + " checks, " + failures + " failure(s)");
process.exit(failures ? 1 : 0);
