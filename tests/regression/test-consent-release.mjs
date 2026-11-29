#!/usr/bin/env node
/** Consent/analytics/advertising fail-closed release test in a browser DOM. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { JSDOM } = require("jsdom");
const ROOT = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
let pass = 0, fail = 0;
function ok(name, condition, detail = "") {
  if (condition) { pass++; console.log("PASS " + name + (detail ? " — " + detail : "")); }
  else { fail++; console.error("FAIL " + name + (detail ? " — " + detail : "")); }
}
const dom = new JSDOM('<!doctype html><html><head></head><body><main><h1>Test</h1><button id="directory-reset">Reset filters</button></main><footer class="ftr"><a href="/privacy/">Privacy policy</a></footer></body></html>', {
  url: "https://ekguru.shop/",
  runScripts: "outside-only",
  pretendToBeVisual: true,
});
const { window } = dom;
window.scrollTo = () => {};
window.HTMLElement.prototype.scrollIntoView = () => {};
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
window.EKGURU_SITE = { analytics: { provider: "goatcounter", site: "ekguru" } };
const loaded = [];
const append = window.document.head.appendChild.bind(window.document.head);
window.document.head.appendChild = (node) => {
  if (node.tagName === "SCRIPT") loaded.push(node.src);
  return append(node);
};
function load(file) { window.eval(fs.readFileSync(path.join(ROOT, file), "utf8")); }

/* THE GATE (js/analytics.js, 18 Nov 2026): GoatCounter is cookieless and keeps
   no personal data, so counting runs by default and the privacy notice, Do Not
   Track and Global Privacy Control are honoured as an OPT-OUT. Advertising
   stays fail-closed. */
const isCounter = (url) => /goatcounter|gc\.zgo\.at/.test(url);

/* 1. a stored "no" from an earlier visit: nothing is requested */
window.localStorage.setItem("ekguru_cookie_consent_v3", JSON.stringify({ necessary: true, functional: true, analytics: false, advertising: false, timestamp: 1 }));
load("js/analytics.js");
ok("a saved analytics opt-out means no analytics request", !loaded.some(isCounter), loaded.join(","));
window.localStorage.removeItem("ekguru_cookie_consent_v3");

/* 2. Do Not Track: nothing is requested even with no record */
Object.defineProperty(window.navigator, "doNotTrack", { value: "1", configurable: true });
load("js/analytics.js");
ok("Do Not Track means no analytics request", !loaded.some(isCounter), loaded.join(","));
Object.defineProperty(window.navigator, "doNotTrack", { value: null, configurable: true });

/* 3. the ordinary new visitor: the cookieless counter loads by default */
load("js/analytics.js");
ok("a new visitor is counted by the cookieless provider by default", loaded.some(isCounter), loaded.join(","));
ok("no advertising or Google Analytics request", !loaded.some((url) => /googlesyndication|doubleclick|googletagmanager|google-analytics/.test(url)), loaded.join(","));
load("js/cookie-consent.js");
window.document.dispatchEvent(new window.Event("DOMContentLoaded"));
await new Promise((resolve) => setTimeout(resolve, 1300));
ok("new visitor sees privacy controls", !!window.document.getElementById("ekguru-consent"));
const launcher = window.document.getElementById("ekguru-cookie-settings");
ok("privacy settings launcher lives inside the footer", launcher?.parentElement === window.document.querySelector("footer.ftr"));
ok("launcher stays hidden while the dialog is open", launcher?.hidden === true);
const consentCss = fs.readFileSync(path.join(ROOT, "css/cookie-consent.css"), "utf8");
const launcherRule = consentCss.match(/^#ekguru-cookie-settings\s*\{([^}]+)\}/m)?.[1] || "";
ok("persistent launcher is in normal flow and has a 44px touch target", /position:static/.test(launcherRule) && /min-height:44px/.test(launcherRule));
ok("the analytics box shows the state in force (ticked)", window.document.getElementById("cc-analytics")?.checked === true);
ok("advertising checkbox is disabled", window.document.getElementById("cc-advertising")?.disabled === true);
const requestsBeforeReject = loaded.length;
window.goatcounter = window.goatcounter || {};
let directCalls = 0;
window.goatcounter.count = () => { directCalls++; };
window.document.getElementById("consent-reject").focus();
window.document.getElementById("consent-reject").click();
ok("closing restores focus to the visible privacy launcher", launcher.hidden === false && window.document.activeElement === launcher);
let state = JSON.parse(window.localStorage.getItem("ekguru_cookie_consent_v3"));
ok("reject denies analytics", state.analytics === false);
ok("reject denies advertising", state.advertising === false);
ok("reject causes no further analytics request", loaded.length === requestsBeforeReject);
let threw = false;
try { window.goatcounter.count({ path: "event/x", event: true }); } catch (e) { threw = true; }
ok("reject silences later direct count() calls", !threw && directCalls === 0);
await new Promise((resolve) => setTimeout(resolve, 450));
window.document.getElementById("ekguru-cookie-settings").click();
window.document.getElementById("consent-accept-all").click();
state = JSON.parse(window.localStorage.getItem("ekguru_cookie_consent_v3"));
ok("accept allows optional analytics", state.analytics === true);
ok("accept still denies unavailable advertising", state.advertising === false);

load("js/monetization.js");
window.localStorage.setItem("ekguru_cookie_consent_v3", JSON.stringify({ necessary: true, functional: true, analytics: true, advertising: true }));
window.document.dispatchEvent(new window.CustomEvent("ekguru:consent", { detail: { advertising: true } }));
await new Promise((resolve) => setTimeout(resolve, 0));
ok("global ad runtime gate prevents AdSense loader", !loaded.some((url) => /googlesyndication|doubleclick/.test(url)), loaded.join(","));
ok("global ad runtime gate creates no ad slot", window.document.querySelectorAll("ins.adsbygoogle").length === 0);
window.EKGURU_COOKIES.withdrawOptional();
state = JSON.parse(window.localStorage.getItem("ekguru_cookie_consent_v3"));
ok("withdrawal denies all optional purposes", state.functional === false && state.analytics === false && state.advertising === false);

// A legacy page without a footer must still expose the same control.
const fallback = new JSDOM('<!doctype html><html><body><main>Legacy page</main></body></html>', {url:"https://ekguru.shop/",runScripts:"outside-only",pretendToBeVisual:true});
await new Promise(resolve => fallback.window.addEventListener("load",resolve,{once:true}));
fallback.window.localStorage.setItem("ekguru_cookie_consent_v3", JSON.stringify({necessary:true,functional:true,analytics:false,advertising:false,timestamp:1}));
fallback.window.eval(fs.readFileSync(path.join(ROOT,"js/cookie-consent.js"),"utf8"));
ok("footerless pages retain an accessible body-flow launcher", fallback.window.document.getElementById("ekguru-cookie-settings")?.parentElement === fallback.window.document.body);
fallback.window.close();
console.log(`\n${fail ? "FAIL" : "PASS"}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
