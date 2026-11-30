/* =========================================================
   EkGuru — STAFF ADMIN AUTH  (admin/auth.js)
   ---------------------------------------------------------
   Google sign-in for STAFF, using the real Firebase Auth Google
   provider (signInWithPopup). This is the same approved pattern the
   learner platform uses (js/student/auth.js): the browser obtains a
   Google ID token, and the SERVER verifies it before it issues a
   session. The browser token is never trusted on its own.

   What this module does and does not do:

   ✅ It performs a real Google sign-in (popup) and exposes the
      Firebase user + ID token.
   ✅ It fails CLOSED: if the SDK cannot load, if configuration is
      missing, or if the popup fails, it reports an honest error and
      no session is created.
   ❌ It does NOT decide authorization. The role and the staff
      identity come from the server's verified response
      (adminApi.startSession), never from anything in the browser.
   ❌ It never stores a credential in localStorage. The token lives
      in memory for the lifetime of the page and is re-fetched from
      the server on each load.
   ========================================================= */

import { adminConfig } from "./config.js";

let sdkPromise = null;
let authPromise = null;
let auth = null;
let currentUser = null;
let listeners = [];

function configured() {
  const f = adminConfig.firebase || {};
  return !!(f.apiKey && f.authDomain && f.projectId && f.appId && f.sdkUrl);
}

/**
 * Load the Firebase JS SDK (compat build) from the owner-configured URL.
 * Resolves with the global `firebase` object, or rejects honestly.
 */
export function loadSdk() {
  if (sdkPromise) return sdkPromise;
  const f = adminConfig.firebase || {};
  if (!f.sdkUrl) {
    sdkPromise = Promise.reject(new Error("The sign-in service is not configured for this host."));
    return sdkPromise;
  }
  sdkPromise = new Promise((resolve, reject) => {
    if (typeof window !== "undefined" && window.firebase) return resolve(window.firebase);
    const el = document.createElement("script");
    el.src = f.sdkUrl;
    el.async = true;
    el.onload = () => {
      if (window.firebase) resolve(window.firebase);
      else reject(new Error("The sign-in service could not be initialised."));
    };
    el.onerror = () => reject(new Error("The sign-in service could not be loaded. Check your connection and try again."));
    document.head.appendChild(el);
  });
  return sdkPromise;
}

async function getAuth() {
  if (auth) return auth;
  if (authPromise) return authPromise;
  authPromise = loadSdk().then((sdk) => {
    if (!configured()) throw new Error("The sign-in service is not configured for this host.");
    const f = adminConfig.firebase;
    const app = sdk.initializeApp(f, "ekguru-admin");
    auth = sdk.getAuth(app);
    return auth;
  }).catch((e) => { authPromise = null; throw e; });
  return authPromise;
}

/**
 * Sign in with Google. Returns the Firebase user on success.
 * Throws an honest Error on any failure — it never fakes a session.
 */
export async function signIn() {
  const a = await getAuth();
  const provider = new (await loadSdk()).auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const result = await a.signInWithPopup(provider);
  currentUser = result.user;
  emit();
  return currentUser;
}

/** Sign out of Firebase (the server session is cleared via the API). */
export async function signOut() {
  try { if (auth && currentUser) await auth.signOut(); } catch (_) {}
  currentUser = null;
  emit();
}

export function getUser() { return currentUser; }

/** Fresh Google ID token, or null. Never cached in storage. */
export async function getToken(force = false) {
  if (!currentUser) return null;
  return currentUser.getIdToken(force);
}

/** Subscribe to sign-in / sign-out changes. Returns an unsubscribe fn. */
export function onAuthChanged(cb) {
  listeners.push(cb);
  return () => { listeners = listeners.filter((l) => l !== cb); };
}

function emit() {
  for (const cb of listeners) {
    try { cb(currentUser); } catch (_) {}
  }
}

/**
 * Wire Firebase's ID-token changes to our listeners. Called once by
 * app.js. A token change means "re-verify with the server" — the app
 * does that; this module just reports the user changed.
 */
export async function watch() {
  const a = await getAuth();
  await a.onIdTokenChanged((user) => {
    currentUser = user;
    emit();
  }, () => { currentUser = null; emit(); });
}
