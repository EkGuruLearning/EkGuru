#!/usr/bin/env node
/* =========================================================
   EkGuru — PLATFORM CONTRACT TEST  (no network)
   ---------------------------------------------------------
   Guards the approved frontend contracts for the platform
   app pages. The review requires:

   - js/platform.js uses the REAL Firebase Google authentication
     (js/student/), not an invented /api/platform endpoint.
   - Sign-in is actual Firebase signInWithPopup, not a POST to a
     made-up /session route.
   - The only approved private account routes are /v1/auth/session
     and /v1/auth/logout; every call carries a Firebase bearer token
     and the response is validated against the approved shape.
   - A generic HTTP 200 is NOT treated as a confirmed business
     outcome — only a response that passes the approved validator
     is rendered.
   - Booking / checkout / payment surfaces are in maintenance and
     never fabricate an order, booking or payment confirmation.
   - admin.html is access-controlled by the passcode gate, not merely
     by noindex.

   Run:  node tests/regression/test-platform-contract.mjs
   ========================================================= */
"use strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "../..");
const read = (p) => readFileSync(path.join(ROOT, p), "utf8");

const platform = read("js/platform.js");
const api = read("js/student/api.js");
const auth = read("js/student/auth.js");
const admin = read("admin.html");
const gate = read("js/gate.js");

let checks = 0, failures = 0;
function check(name, cond) {
  checks++;
  console.log((cond ? "PASS  " : "FAIL  ") + name);
  if (!cond) failures++;
}

/* 1. platform.js uses the real student module, not /api/platform */
check("platform.js imports the approved student auth module",
  /import\("\.\/student\/auth\.js"\)/.test(platform) && /import\("\.\/student\/api\.js"\)/.test(platform));
check("platform.js has no private API endpoint of its own",
  !/\/api\/platform/.test(platform) && !/fetch\(API/.test(platform));
check("platform.js has no invented /session POST",
  !/request\("\/session"/.test(platform) && !/method:\s*"POST".*\/session/.test(platform));
check("platform.js has no invented /order POST",
  !/request\("\/order"/.test(platform) && !/method:\s*"POST".*\/order/.test(platform));

/* 2. sign-in is real Firebase signInWithPopup */
check("platform.js uses Firebase signInWithPopup",
  /signInWithPopup/.test(platform) && /GoogleAuthProvider/.test(platform));

/* 3. approved routes only, with bearer token + shape validation */
check("platform.js calls the approved /v1/auth/session route",
  platform.includes('"session"') && /m\.request\("session"/.test(platform));
check("platform.js calls the approved /v1/auth/logout route",
  /m\.request\("logout"/.test(platform));
check("api.js defines the approved session route",
  /session:\{method:'GET',path:'\/v1\/auth\/session'/.test(api));
check("api.js defines the approved logout route",
  /logout:\{method:'POST',path:'\/v1\/auth\/logout'/.test(api));
check("api.js sends a Firebase bearer token",
  /Authorization:\s*'Bearer '\+token/.test(api) || /Authorization.*Bearer/.test(api));
check("api.js validates the response shape before returning",
  /validResponse/.test(api) && /validProfile/.test(api));
check("api.js rejects a generic 200 that does not match the shape",
  /validResponse\(op\.shape,value\)/.test(api));

/* 4. maintenance surfaces never fabricate outcomes */
check("checkout reports honest maintenance, no fabricated order",
  /Payment is in maintenance/.test(platform) && !/providerUrl/.test(platform));
check("forms report honest maintenance, no fabricated save",
  /Not sent — service in maintenance/.test(platform));

/* 5. admin.html is access-controlled by the gate, not just noindex */
check("admin.html is noindex", /<meta[^>]*name="robots"[^>]*>/.test(admin) && /noindex/.test(admin.match(/<meta[^>]*name="robots"[^>]*>/)[0]));
check("admin.html loads the passcode gate", /js\/gate\.js/.test(admin));
check("admin.html fails closed when the gate cannot load",
  /ekg-locked/.test(admin) && /fail CLOSED/i.test(admin));
check("gate.js requires a passcode hash and locks when absent",
  /passcodeHash/.test(gate) && /lockScreen/.test(gate) && /setupScreen/.test(gate));
check("gate.js never stores the passcode, only its hash",
  /only a hash/i.test(gate) && !/passcode\s*=/.test(gate.replace(/passcodeHash/g, "")));

/* Behavioral session-race tests execute the actual platform source with
   synthetic auth, API and DOM objects. No private data or network. */
const pending = [];
const observers = [];
const events = [];
const field = () => ({ textContent: "", hidden: false });
const emailField = field(), verifiedField = field(), privateSection = field();
const statusField = { innerHTML: "", setAttribute() {} };
const button = {
  handler: null, setAttribute() {}, removeAttribute() {},
  addEventListener(name, fn) { if (name === "click") this.handler = fn; }
};
const elements = {
  "[data-profile-email]": emailField,
  "[data-profile-verified]": verifiedField,
  "[data-protected-status]": statusField,
  "[data-logout]": button
};
const main = {
  querySelector(sel) { return elements[sel] || null; },
  querySelectorAll(sel) {
    if (sel === "[data-protected]") return [privateSection];
    if (sel === "[data-profile-email], [data-profile-verified]") return [emailField, verifiedField];
    if (sel === "[data-protected-status]") return [statusField];
    return [];
  }
};
const authState = { currentUser: null };
const fakeAuth = {
  configured: () => true,
  connect: async () => ({
    auth: authState,
    sdk: { signOut: async () => { events.push("firebase-signout"); authState.currentUser = null; } }
  }),
  watch: async cb => { observers.push(cb); return () => {}; }
};
const fakeApi = {
  request(operation, user, options) {
    events.push(operation + ":" + user.id);
    return new Promise((resolve, reject) => pending.push({ operation, user, options, resolve, reject }));
  }
};
const documentMock = {
  readyState: "loading", addEventListener() {},
  querySelector: main.querySelector, querySelectorAll: main.querySelectorAll
};
const win = {
  document: documentMock, navigator: { onLine: true },
  location: { replace(url) { events.push("redirect:" + url); } },
  __auth: fakeAuth, __api: fakeApi
};
const instrumented = platform
  .replace('import("./student/auth.js")', 'Promise.resolve(root.__auth)')
  .replace('import("./student/api.js")', 'Promise.resolve(root.__api)')
  .replace("  root.EkGuruPlatform = {", "  root.__test = { initProtected: initProtected, initLogout: initLogout };\n  root.EkGuruPlatform = {");
runInNewContext(instrumented, { window: win, AbortController });
const flush = () => new Promise(resolve => setImmediate(resolve));
const A = { id: "synthetic-a", emailVerified: true };
const B = { id: "synthetic-b", emailVerified: true };
const profile = email => ({ user: { email, emailVerified: true } });
win.__test.initProtected("account", main);
await flush();
check("private elements start hidden before session resolution", privateSection.hidden);
check("one protected observer is installed", observers.length === 1);
const observe = observers[0];
observe(A);
const requestA = pending.at(-1);
observe(B);
const requestB = pending.at(-1);
check("account switch aborts previous session request", requestA.options.signal.aborted);
requestB.resolve(profile("b@example.invalid"));
await flush();
check("current account renders after validated session", !privateSection.hidden && emailField.textContent === "b@example.invalid");
requestA.resolve(profile("a@example.invalid"));
await flush();
check("stale success cannot replace current account", emailField.textContent === "b@example.invalid");
observe(null);
check("signed-out state hides and clears account data immediately", privateSection.hidden && emailField.textContent === "");
observe(A);
const stale = pending.at(-1);
observe(null);
stale.resolve(profile("a@example.invalid"));
await flush();
check("in-flight response cannot restore signed-out account", privateSection.hidden && emailField.textContent === "");
observe(B);
pending.at(-1).reject(new Error("synthetic failure"));
await flush();
check("failed session never renders private fields", privateSection.hidden && emailField.textContent === "");
observe(B);
pending.at(-1).resolve(profile("b@example.invalid"));
await flush();
authState.currentUser = B;
win.__test.initLogout(main);
button.handler();
await flush();
const logout = pending.at(-1);
check("logout clears private UI immediately", privateSection.hidden && emailField.textContent === "");
check("backend logout starts before Firebase sign-out", logout.operation === "logout" && !events.includes("firebase-signout"));
logout.resolve({ loggedOut: true });
await flush();
check("successful logout signs out then redirects", events.indexOf("firebase-signout") >= 0 && events.indexOf("firebase-signout") < events.indexOf("redirect:account.html"));

console.log("\n" + checks + " checks, " + failures + " failure(s)");
process.exit(failures ? 1 : 0);
