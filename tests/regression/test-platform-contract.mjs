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
   - Reviewed private account routes are /v1/auth/session, /v1/account
     (read-only) and /v1/auth/logout; every call carries a Firebase bearer token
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

/* Account-only read contract: execute real request code with a synthetic transport. */
check("account is a read-only reviewed endpoint", /account:\{method:'GET',path:'\/v1\/account'/.test(api));
const clientSource=api.replace("import { studentConfig } from './config.js';","const studentConfig={workerOrigin:'https://api.ekguru.shop'};");
const client=await import('data:text/javascript;base64,'+Buffer.from(clientSource).toString('base64'));
const originalFetch=globalThis.fetch;
let reply, sent=[];
const fakeUser={getIdToken:async()=> 'synthetic-test-token'};
globalThis.fetch=async (url,init)=>{sent.push({url,method:init.method,authorization:init.headers.Authorization});return new Response(JSON.stringify(reply),{headers:{'Content-Type':'application/json'}});};
try{
  reply={user:{id:'u1',email:'tutor@example.invalid',emailVerified:true,displayName:'Synthetic tutor',photoUrl:null,role:'tutor'}};
  check("actual session validator accepts tutor role",(await client.request('session',fakeUser)).user.role==='tutor');
  reply={accountId:'u1',accountType:'tutor',status:'active',emailVerified:true,canPurchaseEducation:true,canApplyAsTutor:true,canBookTutors:false,studentBookingEligible:false,courseSalesEnabled:false};
  check("actual account response validates",(await client.request('account',fakeUser)).accountId==='u1');
  check("account transport uses bearer GET and fixed origin",sent.at(-1).method==='GET'&&sent.at(-1).url==='https://api.ekguru.shop/v1/account'&&sent.at(-1).authorization==='Bearer synthetic-test-token');
  for(const bad of [{...reply,courseSalesEnabled:true},{...reply,accountType:'admin'},{...reply,status:'unknown'},{...reply,emailVerified:'true'}]){
    const saved=reply;reply=bad;let rejected=false;try{await client.request('account',fakeUser);}catch(e){rejected=e.name==='ApiUnavailable';}reply=saved;
    check("malformed or unsafe account response rejected",rejected);
  }
}finally{globalThis.fetch=originalFetch;}
check("all three account surfaces expose the guarded account status",["account.html","dashboard.html","tutor-dashboard.html"].every(p=>read(p).includes("data-account-overview")));
check("actual protected root is explicitly hidden on invalidation and shown on verified session",/main\.hidden = true/.test(platform)&&/main\.hidden = false/.test(platform));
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
/* BroadcastChannel mock: captures messages so the cross-tab logout path
   can be exercised, and lets the test simulate a message from another tab. */
const channelMessages = [];
const channelListeners = [];
const fakeChannel = {
  postMessage(msg) { channelMessages.push(msg); channelListeners.forEach(fn => fn({ data: msg })); },
  set onmessage(fn) { channelListeners.push(fn); },
  get onmessage() { return channelListeners[channelListeners.length - 1]; }
};
const win = {
  document: documentMock, navigator: { onLine: true },
  location: { replace(url) { events.push("redirect:" + url); } },
  BroadcastChannel: function () { return fakeChannel; },
  __auth: fakeAuth, __api: fakeApi
};
const instrumented = platform
  .replace('import("./student/auth.js")', 'Promise.resolve(root.__auth)')
  .replace('import("./student/api.js")', 'Promise.resolve(root.__api)')
  .replace("  root.EkGuruPlatform = {", "  root.__test = { initProtected: initProtected, initLogout: initLogout, revalidators: revalidators, fireHide: function () { pageSuspended = true; sessionInvalidators.forEach(function (r) { r(); }); }, fireRevalidate: function () { pageSuspended = false; revalidators.forEach(function (r) { r(); }); } };\n  root.EkGuruPlatform = {");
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
check("logout broadcasts a cross-tab clear message", channelMessages.some(m => m && m.type === "logout"));

/* ---- fresh context: logout failure, expired token, revoked, offline,
   cross-tab logout, and service-worker cache safety ---- */
function freshContext({ failSignOut = false } = {}) {
  const p = [], obs = [], ev = [];
  const f = () => ({ textContent: "", hidden: false });
  const em = f(), ve = f(), sec = f();
  const st = { innerHTML: "", setAttribute() {} };
  const logoutStatus = { innerHTML: "", hidden: true, setAttribute() {} };
  const btn = { handler: null, setAttribute() {}, removeAttribute() {}, addEventListener(n, fn) { if (n === "click") this.handler = fn; } };
  const els = { "[data-profile-email]": em, "[data-profile-verified]": ve, "[data-protected-status]": st, "[data-logout]": btn };
  const mnt = {
    querySelector(sel) { return els[sel] || null; },
    querySelectorAll(sel) {
      if (sel === "[data-protected]") return [sec];
      if (sel === "[data-profile-email], [data-profile-verified]") return [em, ve];
      if (sel === "[data-protected-status]") return [st];
      if (sel === "[data-logout-status]") return [logoutStatus];
      return [];
    }
  };
  const as = { currentUser: null, authStateReady: async () => {} };
  const chMsg = [], chLst = [];
  const ch = { postMessage(msg) { chMsg.push(msg); chLst.forEach(fn => fn({ data: msg })); }, set onmessage(fn) { chLst.push(fn); }, get onmessage() { return chLst[chLst.length - 1]; } };
  const auth = { configured: () => true, connect: async () => ({ auth: as, sdk: { signOut: async () => { ev.push("firebase-signout"); if (failSignOut) throw new Error("Firebase sign-out failed"); as.currentUser = null; } } }), watch: async cb => { obs.push(cb); return () => {}; } };
  const api = { request(op, user, options) { ev.push(op + ":" + user.id); return new Promise((resolve, reject) => p.push({ operation: op, user, options, resolve, reject })); } };
  const doc = { readyState: "loading", addEventListener() {}, querySelector: mnt.querySelector, querySelectorAll: mnt.querySelectorAll };
  const w = { document: doc, navigator: { onLine: true }, location: { replace(url) { ev.push("redirect:" + url); } }, BroadcastChannel: function () { return ch; }, __auth: auth, __api: api };
  const instr = platform
    .replace('import("./student/auth.js")', 'Promise.resolve(root.__auth)')
    .replace('import("./student/api.js")', 'Promise.resolve(root.__api)')
    .replace("  root.EkGuruPlatform = {", "  root.__test = { initProtected: initProtected, initLogout: initLogout, revalidators: revalidators, fireHide: function () { pageSuspended = true; sessionInvalidators.forEach(function (r) { r(); }); }, fireRevalidate: function () { pageSuspended = false; revalidators.forEach(function (r) { r(); }); } };\n  root.EkGuruPlatform = {");
  runInNewContext(instr, { window: w, AbortController });
  return { p, obs, ev, em, ve, sec, st, logoutStatus, btn, as, chMsg, ch, w, flush: () => new Promise(r => setImmediate(r)) };
}

/* bfcache re-validation: a persisted pageshow re-checks the session so
   restored private data is re-verified, not shown from the cached DOM. */
{
  const c = freshContext();
  const mnt = { querySelector: (s) => ({ "[data-profile-email]": c.em, "[data-profile-verified]": c.ve, "[data-protected-status]": c.st }[s] || null), querySelectorAll: (s) => s === "[data-protected]" ? [c.sec] : (s === "[data-profile-email], [data-profile-verified]" ? [c.em, c.ve] : (s === "[data-protected-status]" ? [c.st] : [])) };
  c.w.__test.initProtected("account", mnt);
  await c.flush();
  c.obs[0]({ id: "u1", emailVerified: true });
  await c.flush();
  c.p.at(-1).resolve({ user: { email: "u1@example.invalid", emailVerified: true } });
  await c.flush();
  check("bfcache: session renders before restore", !c.sec.hidden && c.em.textContent === "u1@example.invalid");
  const before = c.p.length;
  c.as.currentUser = { id: "u2", emailVerified: true };
  c.w.__test.fireHide();
  check("pagehide clears cached private DOM before restore", c.sec.hidden && c.em.textContent === "");
  c.w.__test.fireRevalidate();
  await c.flush();
  check("bfcache restore uses current identity", c.p.length > before && c.p.at(-1).user.id === "u2" && c.sec.hidden);
  c.p.at(-1).resolve({ user: { email: "u2@example.invalid", emailVerified: true } });
  await c.flush();
  check("bfcache renders current verified account", !c.sec.hidden && c.em.textContent === "u2@example.invalid");
  c.w.__test.fireHide();
  c.as.currentUser = null;
  const n = c.p.length;
  c.w.__test.fireRevalidate();
  await c.flush();
  check("signed-out restore never requests old account", c.sec.hidden && c.em.textContent === "" && c.p.length === n);
}

/* logout failure: backend logout rejects -> honest error, no redirect claim,
   private data stays cleared, Firebase still signs out. */
{
  const c = freshContext();
  c.w.__test.initProtected("account", c.w.document.querySelector ? c.w.document : { querySelector: c.w.document.querySelector, querySelectorAll: c.w.document.querySelectorAll });
  await c.flush();
  c.obs[0]({ id: "u1", emailVerified: true });
  await c.flush();
  c.p.at(-1).resolve({ user: { email: "u1@example.invalid", emailVerified: true } });
  await c.flush();
  c.as.currentUser = { id: "u1", emailVerified: true };
  c.w.__test.initLogout({ querySelector: (s) => s === "[data-logout]" ? c.btn : null });
  c.btn.handler();
  await c.flush();
  const lo = c.p.at(-1);
  check("logout-failure: backend logout is attempted", lo.operation === "logout");
  lo.reject(new Error("backend down"));
  await c.flush();
  check("logout-failure: private data cleared and no redirect claimed", c.sec.hidden && c.em.textContent === "" && !c.ev.includes("redirect:account.html"));
  check("logout-failure: Firebase sign-out still runs", c.ev.includes("firebase-signout"));
  check("logout-failure: feedback visible outside protected data", !c.logoutStatus.hidden && c.logoutStatus.innerHTML.includes("Signed out locally"));
  c.obs[0](null); await c.flush();
  check("logout-failure: late signed-out event preserves visible feedback", !c.logoutStatus.hidden && c.logoutStatus.innerHTML.includes("Signed out locally") && c.em.textContent === "");
}

/* Firebase sign-out failure must keep data cleared even after a late observer. */
{
  const c = freshContext({ failSignOut: true });
  c.w.__test.initProtected("account", c.w.document);
  await c.flush();
  c.obs[0]({ id: "u1", emailVerified: true });
  await c.flush();
  c.p.at(-1).resolve({ user: { email: "u1@example.invalid", emailVerified: true } });
  await c.flush();
  c.as.currentUser = { id: "u1", emailVerified: true };
  c.w.__test.initLogout({ querySelector: (s) => s === "[data-logout]" ? c.btn : null });
  c.btn.handler(); await c.flush();
  check("logout progress is visible outside protected root", !c.logoutStatus.hidden && c.logoutStatus.innerHTML.includes("Signing out"));
  c.p.at(-1).resolve({ loggedOut: true }); await c.flush();
  check("Firebase sign-out failure displays recovery", !c.logoutStatus.hidden && c.logoutStatus.innerHTML.includes("Sign-out could not complete"));
  const count = c.p.length;
  c.obs[0]({ id: "u1", emailVerified: true }); await c.flush();
  check("failed Firebase logout blocks stale account restoration", c.p.length === count && c.sec.hidden && c.em.textContent === "");
}
/* expired token: session request rejects with ApiUnauthorized -> clears. */
{
  const c = freshContext();
  const mnt = { querySelector: (s) => ({ "[data-profile-email]": c.em, "[data-profile-verified]": c.ve, "[data-protected-status]": c.st }[s] || null), querySelectorAll: (s) => s === "[data-protected]" ? [c.sec] : (s === "[data-profile-email], [data-profile-verified]" ? [c.em, c.ve] : (s === "[data-protected-status]" ? [c.st] : [])) };
  c.w.__test.initProtected("account", mnt);
  await c.flush();
  c.obs[0]({ id: "u1", emailVerified: true });
  await c.flush();
  const err = new Error("expired"); err.name = "ApiUnauthorized";
  c.p.at(-1).reject(err);
  await c.flush();
  check("expired token clears private data and shows error", c.sec.hidden && c.em.textContent === "");
}

/* revoked account: session request rejects with ApiForbidden -> clears. */
{
  const c = freshContext();
  const mnt = { querySelector: (s) => ({ "[data-profile-email]": c.em, "[data-profile-verified]": c.ve, "[data-protected-status]": c.st }[s] || null), querySelectorAll: (s) => s === "[data-protected]" ? [c.sec] : (s === "[data-profile-email], [data-profile-verified]" ? [c.em, c.ve] : (s === "[data-protected-status]" ? [c.st] : [])) };
  c.w.__test.initProtected("account", mnt);
  await c.flush();
  c.obs[0]({ id: "u1", emailVerified: true });
  await c.flush();
  const err = new Error("revoked"); err.name = "ApiForbidden";
  c.p.at(-1).reject(err);
  await c.flush();
  check("revoked account clears private data", c.sec.hidden && c.em.textContent === "");
}

/* offline: navigator.onLine false + network error -> offline state, clears. */
{
  const c = freshContext();
  c.w.navigator.onLine = false;
  const mnt = { querySelector: (s) => ({ "[data-profile-email]": c.em, "[data-profile-verified]": c.ve, "[data-protected-status]": c.st }[s] || null), querySelectorAll: (s) => s === "[data-protected]" ? [c.sec] : (s === "[data-profile-email], [data-profile-verified]" ? [c.em, c.ve] : (s === "[data-protected-status]" ? [c.st] : [])) };
  c.w.__test.initProtected("account", mnt);
  await c.flush();
  c.obs[0]({ id: "u1", emailVerified: true });
  await c.flush();
  const err = new TypeError("Failed to fetch");
  c.p.at(-1).reject(err);
  await c.flush();
  check("offline session clears private data", c.sec.hidden && c.em.textContent === "");
  check("offline session reports an offline state", /offline/i.test(c.st.innerHTML));
}

/* cross-tab logout: a logout message from another tab clears this tab's data. */
{
  const c = freshContext();
  const mnt = { querySelector: (s) => ({ "[data-profile-email]": c.em, "[data-profile-verified]": c.ve, "[data-protected-status]": c.st }[s] || null), querySelectorAll: (s) => s === "[data-protected]" ? [c.sec] : (s === "[data-profile-email], [data-profile-verified]" ? [c.em, c.ve] : (s === "[data-protected-status]" ? [c.st] : [])) };
  c.w.__test.initProtected("account", mnt);
  await c.flush();
  c.obs[0]({ id: "u1", emailVerified: true });
  await c.flush();
  c.p.at(-1).resolve({ user: { email: "u1@example.invalid", emailVerified: true } });
  await c.flush();
  check("cross-tab: data is visible before the other tab logs out", !c.sec.hidden && c.em.textContent === "u1@example.invalid");
  // Simulate the other tab's logout broadcast arriving in THIS tab. The
  // platform registered its onmessage handler on the channel; dispatch the
  // inbound message directly to that listener.
  const handler = c.ch.onmessage;
  if (handler) handler({ data: { type: "logout" } });
  await c.flush();
  check("cross-tab: inbound logout message clears this tab's private data", c.sec.hidden && c.em.textContent === "");
  const count = c.p.length;
  c.obs[0]({ id: "u1", emailVerified: true });
  await c.flush();
  check("cross-tab stale non-null event cannot restore account", c.p.length === count && c.sec.hidden);
  c.obs[0](null);
  c.obs[0]({ id: "u2", emailVerified: true });
  await c.flush();
  check("cross-tab sign-out observation permits later verification", c.p.length === count + 1 && c.p.at(-1).user.id === "u2");
  c.p.at(-1).resolve({ user: { email: "u2@example.invalid", emailVerified: true } });
  await c.flush();
  check("cross-tab later verified login renders new account", !c.sec.hidden && c.em.textContent === "u2@example.invalid");
}

/* cross-tab logout: a local logout broadcasts a clear message and clears
   this tab's data immediately (separate context: inbound test above already
   set logoutInProgress, which would block a second local logout). */
{
  const c = freshContext();
  const mnt = { querySelector: (s) => ({ "[data-profile-email]": c.em, "[data-profile-verified]": c.ve, "[data-protected-status]": c.st }[s] || null), querySelectorAll: (s) => s === "[data-protected]" ? [c.sec] : (s === "[data-profile-email], [data-profile-verified]" ? [c.em, c.ve] : (s === "[data-protected-status]" ? [c.st] : [])) };
  c.w.__test.initProtected("account", mnt);
  await c.flush();
  c.obs[0]({ id: "u1", emailVerified: true });
  await c.flush();
  c.p.at(-1).resolve({ user: { email: "u1@example.invalid", emailVerified: true } });
  await c.flush();
  c.as.currentUser = { id: "u1", emailVerified: true };
  c.w.__test.initLogout({ querySelector: (s) => s === "[data-logout]" ? c.btn : null });
  c.btn.handler();
  await c.flush();
  check("cross-tab: local logout broadcasts a logout message", c.chMsg.some(m => m && m.type === "logout"));
  check("cross-tab: local logout clears private data immediately", c.sec.hidden && c.em.textContent === "");
}

/* service-worker cache safety: authenticated requests are never cached. */
{
  const sw = read("sw.js");
  check("SW refuses requests carrying an Authorization header", /req\.headers\.has\("authorization"\)/.test(sw));
  check("SW only handles same-origin requests", /url\.origin !== self\.location\.origin/.test(sw));
  check("SW never caches no-store responses", /private\|no-store/.test(sw));
  const api = read("js/student/api.js");
  check("API requests use cache: no-store", /cache:'no-store'/.test(api));
  check("API requests omit credentials", /credentials:'omit'/.test(api));
  check("API bearer token is never written to persistent storage", !/localStorage|sessionStorage|document\.cookie/.test(api));
}

console.log("\n" + checks + " checks, " + failures + " failure(s)");
process.exit(failures ? 1 : 0);
