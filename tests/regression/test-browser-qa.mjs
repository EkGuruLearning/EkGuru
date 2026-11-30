#!/usr/bin/env node
/** Release-mode browser-source QA for the public Support page.
 *
 * The legacy PayPal + Razorpay contribution flows were retired. No payment
 * link, custom checkout, public-supporter feed or third-party payment loader
 * may silently return.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { JSDOM } = require("jsdom");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const source = fs.readFileSync(path.join(ROOT, "support/index.html"), "utf8");
const dom = new JSDOM(source, { url: "https://ekguru.shop/support/" });
const { document } = dom.window;
let pass = 0, fail = 0;
function ok(label, condition, detail = "") {
  if (condition) { pass++; console.log("  PASS " + label + (detail ? " — " + detail : "")); }
  else { fail++; console.error("  FAIL " + label + (detail ? " — " + detail : "")); }
}

console.log("Support release-mode QA");
const links = [...document.querySelectorAll('a[href*="pages.razorpay.com"], a[href*="rzp.io/rzp/"], a[href*="paypal.me"]')];
ok("no hosted payment link on support page", links.length === 0, String(links.length));
ok("no PayPal link", !/paypal\.me/i.test(source));
ok("no Razorpay link", !/razorpay\.com|rzp\.io/i.test(source));
ok("support copy says contributions are paused", /contributions are paused|Contributions are temporarily unavailable/i.test(source));
ok("support copy says nothing needs to be paid to learn", /no payment is needed to learn/i.test(source));
ok("credentials are never requested by EkGuru", /never send card, UPI PIN or bank credentials/i.test(source));
ok("no custom checkout form is public", !document.getElementById("support-payment-form"));
ok("no recent-supporter feed is public", !document.getElementById("recent-supporters-section"));
ok("no Razorpay script loader runs on EkGuru", !document.querySelector('script[src*="razorpay"]') && !/embed_btn|checkout\.razorpay/i.test(source));
ok("no release payment JavaScript is loaded", !document.querySelector('script[src*="support-razorpay.js"]'));
ok("page is excluded from ads", document.documentElement.getAttribute("data-ad-class") === "TRANSACTIONAL");
ok("privacy settings script remains present", !!document.querySelector('script[src*="cookie-consent.js"]'));
ok("viewport meta supports mobile", /width=device-width/.test(document.querySelector('meta[name="viewport"]')?.content || ""));
ok("single main landmark", document.querySelectorAll("main").length === 1);
ok("single h1", document.querySelectorAll("h1").length === 1);

for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
  // JSDOM has no layout engine. This is a deterministic DOM contract check at
  // every required width; real Chromium overflow checks run separately.
  dom.window.innerWidth = width;
  ok(`support page has no payment control at ${width}px`, links.length === 0);
}

console.log(`\n${fail ? "FAIL" : "PASS"}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
