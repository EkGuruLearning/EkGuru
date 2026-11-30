#!/usr/bin/env node
/* =========================================================
   EkGuru — PUBLIC SECRET-SCAN ALLOWLIST TEST  (no network)
   ---------------------------------------------------------
   Revalidates the one security-scanner exception: the
   owner-approved Firebase web API key is a public project
   identifier accepted ONLY at its exact config path.

   Positive: the approved key at js/student/config.js does NOT
   produce a finding.
   Negative: the same key at any other path, and ANY other
   Google API key anywhere (including a different key in the
   same config file), DOES produce a finding.

   Network-unreachable checks are intentionally NOT exercised
   here — this is a static scan of the allowlist logic.

   Run:  node tests/regression/test-public-secret-scan.mjs
   ========================================================= */
"use strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { findSecrets, FIREBASE_PATH, FIREBASE_WEB_KEY } = require("../../tools/lib/public-secret-scan.cjs");

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "../..");

let checks = 0, failures = 0;
function check(name, cond) {
  checks++;
  console.log((cond ? "PASS  " : "FAIL  ") + name);
  if (!cond) failures++;
}

/* ---- positive: the approved key at its approved path is allowed ---- */
check("approved Firebase key at its config path is not flagged",
  findSecrets(FIREBASE_WEB_KEY, FIREBASE_PATH).length === 0);

/* ---- negative: the same key anywhere else is flagged ---- */
check("the same key at a different path is flagged",
  findSecrets(FIREBASE_WEB_KEY, "js/other.js").length === 1);

/* ---- negative: a different Google API key is flagged everywhere ---- */
const otherKey = "AIza" + "B".repeat(35);
check("a different Google API key at the config path is flagged",
  findSecrets(otherKey, FIREBASE_PATH).length === 1);
check("a different Google API key elsewhere is flagged",
  findSecrets(otherKey, "js/app.js").length === 1);

/* ---- negative: other secret shapes are still caught ---- */
check("AWS access key is flagged", findSecrets("AKIAIOSFODNN7EXAMPLE", "a.js").length === 1);
check("private key block is flagged", findSecrets("-----BEGIN RSA PRIVATE KEY-----", "a.js").length === 1);
check("Razorpay live key id is flagged", findSecrets("rzp_live_AbCdEfGhIjKl", "a.js").length === 1);
check("GitHub token is flagged", findSecrets("ghp_" + "a".repeat(36), "a.js").length === 1);
check("admin token value is flagged", findSecrets('EK_ADMIN_TOKEN = "supersecret123"', "a.js").length === 1);

/* ---- the real config file on disk carries the approved key ---- */
const cfg = readFileSync(path.join(ROOT, FIREBASE_PATH), "utf8");
check("the real js/student/config.js carries the approved key",
  cfg.includes(FIREBASE_WEB_KEY));
check("the real js/student/config.js passes the scan",
  findSecrets(cfg, FIREBASE_PATH).length === 0);

console.log("\n" + checks + " checks, " + failures + " failure(s)");
process.exit(failures ? 1 : 0);
