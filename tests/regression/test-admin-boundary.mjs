#!/usr/bin/env node
/* EkGuru — ADMIN SECURITY BOUNDARY GATE  (Issue #91)
   node tests/regression/test-admin-boundary.mjs

   WHY THIS EXISTS
   A client-side passcode (js/gate.js) is a convenience, NOT
   authorization. The admin dashboard (admin.html) and its scripts
   must not be part of the public deploy set, because anyone who can
   read the public config could read a passcode hash and brute-force a
   weak passcode offline. There is no server authorization yet, so the
   honest public surface for /admin.html is "not available" (404).

   This gate builds the exact public set tools/build-public-dist.py
   would publish and enforces the boundary in BOTH directions:

   POSITIVE (the boundary holds):
     · admin.html + js/gate.js + js/admin-*.js + js/admin-config.js
       are NOT in the public deploy set
     · the public config (js/site-config.js) carries no admin secret
       (no passcodeHash, no admin block)
     · the build --check still passes (sitemaps + sw precache intact)
     · the owner workflow is preserved: admin.html loads
       js/admin-config.js before js/gate.js, and gate.js reads
       window.EKGURU_SITE.admin (config wiring intact in the repo)

   NEGATIVE (the boundary is real, not just nominal):
     · the passcode hash value does NOT appear anywhere in the public set
     · no public file references js/admin-config.js or js/gate.js
       (no broken or leaking reference to the excluded admin surface)
     · the admin surface files still EXIST in the repo (historical
       source + owner data preserved — they are excluded from deploy,
       not deleted)

   Exit 1 on any failure. Runs in CI (ci.yml) and tools/build-all.py check. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
let pass = 0, fail = 0;
function ok(cond, label, extra) {
  if (cond) { pass++; console.log("PASS  " + label); }
  else { fail++; console.log("FAIL  " + label + (extra ? "  ->  " + String(extra).slice(0, 300) : "")); }
}

/* ---- build the public set exactly as the deploy would ---- */
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ekguru-adminbnd-"));
let built = "";
try {
  built = execFileSync("python3", [path.join(ROOT, "tools/build-public-dist.py"), "--check", "--out", out], { encoding: "utf8" });
  ok(/^ok\s+public deploy set/m.test(built), "build-public-dist --check passes (sitemap URLs + sw precache intact)", built);
} catch (e) {
  ok(false, "build-public-dist --check passes", (e.stdout || "") + (e.stderr || ""));
}

const has = (rel) => fs.existsSync(path.join(out, rel));

/* ================= POSITIVE: boundary holds ================= */
console.log("\n-- positive: admin surface excluded from public deploy --");
const ADMIN_SURFACE = [
  "admin.html",
  "js/gate.js",
  "js/admin-stats.js",
  "js/admin-repo.js",
  "js/admin-learn-ops.js",
  "js/admin-ownership.js",
  "js/admin-config.js",
];
for (const f of ADMIN_SURFACE) {
  ok(!has(f), "public set excludes " + f);
}

console.log("\n-- positive: public config carries no admin secret --");
const sc = fs.existsSync(path.join(out, "js/site-config.js"))
  ? fs.readFileSync(path.join(out, "js/site-config.js"), "utf8")
  : "";
ok(!/passcodeHash/i.test(sc), "public js/site-config.js has no passcodeHash");
ok(!/admin:\s*{/.test(sc), "public js/site-config.js has no admin config block");
ok(/window\.EKGURU_SITE\s*=/.test(sc), "public js/site-config.js still defines EKGURU_SITE (site config intact)");

/* ================= NEGATIVE: boundary is real ================= */
console.log("\n-- negative: no admin secret leaks into the public set --");
// The actual hash value (from the private admin-config.js). It must not
// appear anywhere in the public deploy set.
const HASH = "97b0fd238329af05c922b1d20fddf165d0173f96012db4a51d215b147e2d6b9b";

const TEXT_EXT = new Set([".html", ".js", ".mjs", ".css", ".json", ".xml", ".txt", ".webmanifest", ".svg", ".csv", ".tsv", ".md"]);
const pubFiles = [];
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p);
    else if (TEXT_EXT.has(path.extname(name).toLowerCase())) pubFiles.push(p);
  }
})(out);

let hashLeaks = [];
let adminRefLeaks = [];
for (const p of pubFiles) {
  const txt = fs.readFileSync(p, "utf8");
  if (txt.includes(HASH)) hashLeaks.push(path.relative(out, p));
  if (/js\/admin-config\.js|js\/gate\.js/.test(txt)) {
    // robots.txt legitimately Disallows /admin.html in prose; only flag
    // script/link references to the excluded admin scripts.
    const rel = path.relative(out, p);
    if (/\.(js|html|css|webmanifest)$/.test(rel)) adminRefLeaks.push(rel);
  }
}
ok(hashLeaks.length === 0, "passcode hash value appears nowhere in the public set",
  hashLeaks.length ? hashLeaks.slice(0, 5).join(", ") : "");
ok(adminRefLeaks.length === 0, "no public html/js/css references js/admin-config.js or js/gate.js",
  adminRefLeaks.length ? adminRefLeaks.slice(0, 5).join(", ") : "");

/* ================= NEGATIVE: source preserved (excluded, not deleted) ================= */
console.log("\n-- negative: admin surface source is preserved in the repo (excluded, not deleted) --");
for (const f of ADMIN_SURFACE) {
  ok(fs.existsSync(path.join(ROOT, f)), "repo still has " + f + " (owner workflow + historical source preserved)");
}

/* ================= POSITIVE: owner workflow wiring intact in repo ================= */
console.log("\n-- positive: owner workflow wiring intact in the repo --");
const adminHtml = fs.readFileSync(path.join(ROOT, "admin.html"), "utf8");
const adminCfgIdx = adminHtml.indexOf('src="js/admin-config.js"');
const gateIdx = adminHtml.indexOf('src="js/gate.js"');
ok(adminCfgIdx !== -1, "admin.html loads js/admin-config.js");
ok(gateIdx !== -1, "admin.html loads js/gate.js");
ok(adminCfgIdx !== -1 && gateIdx !== -1 && adminCfgIdx < gateIdx,
  "admin-config.js loads BEFORE gate.js (gate reads EKGURU_SITE.admin)");

const gateJs = fs.readFileSync(path.join(ROOT, "js/gate.js"), "utf8");
ok(/window\.EKGURU_SITE\.admin|S\.admin|CFG\s*=\s*S\.admin/.test(gateJs),
  "gate.js reads EKGURU_SITE.admin (private config wiring intact)");
ok(/js\/admin-config\.js/.test(gateJs), "gate.js instructs owner to use js/admin-config.js (not public site-config.js)");

const adminCfgJs = fs.readFileSync(path.join(ROOT, "js/admin-config.js"), "utf8");
ok(/window\.EKGURU_SITE\.admin\s*=/.test(adminCfgJs), "js/admin-config.js sets window.EKGURU_SITE.admin");
ok(/passcodeHash/.test(adminCfgJs), "js/admin-config.js holds the passcode hash (private, not public)");

fs.rmSync(out, { recursive: true, force: true });

console.log("\n" + pass + " passed, " + fail + " failed");
if (fail) {
  console.log("ADMIN SECURITY BOUNDARY GATE FAILED");
  process.exit(1);
}
console.log("ADMIN SECURITY BOUNDARY GATE PASSED — the admin surface is excluded from the public deploy set; no admin secret is public; owner workflow is preserved.");
