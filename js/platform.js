/* =========================================================
   EkGuru — PLATFORM BEHAVIOUR  (js/platform.js)
   ---------------------------------------------------------
   Shared behaviour for the account, dashboard, tutor
   dashboard, booking, checkout, payment and status pages.

   This file uses the REAL approved authentication: the reviewed
   Firebase Google sign-in module in js/student/ (auth.js, api.js,
   firebase-sdk.js). It does NOT invent a private API endpoint of
   its own.

   The rule this file obeys: NEVER invent a result.

   - Sign-in uses the actual Firebase Google provider
     (signInWithPopup). It is not a POST to a made-up /session
     route.
   - Reviewed private account routes are /v1/auth/session,
     /v1/account (read-only) and /v1/auth/logout. Every call carries a
     Firebase bearer token (user.getIdToken()) and the response is
     validated against the approved shape before anything is shown.
   - A generic HTTP 200 is NOT treated as a confirmed business
     outcome. Only a response that passes the approved validator
     (validResponse) is rendered; anything else is an honest error.
   - Booking, checkout and payment surfaces are in maintenance
     because the approved commerce contracts are not yet deployed.
     They show an honest maintenance state and never fabricate an
     order, a booking, a payment confirmation or a receipt.

   Dependency-free except the dynamically imported js/student/
   module. Loaded with `defer` on every platform page.
   ========================================================= */
(function (root) {
  "use strict";

  var doc = root.document;
  if (!doc) return; // also loaded by Node tooling/tests

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* ---- state rendering ------------------------------------------ */
  var STATE_ICO = {
    loading: "⏳", empty: "📭", maintenance: "🛠️",
    offline: "📡", error: "⚠️", success: "✅"
  };

  function setState(host, kind, opts) {
    if (!host) return;
    opts = opts || {};
    var title = opts.title || defaultTitle(kind);
    var message = opts.message || defaultMessage(kind);
    var action = opts.action ? '<a class="plat-btn plat-btn-ghost" href="' + esc(opts.action.href) + '">' + esc(opts.action.label) + "</a>" : "";
    host.className = "plat-state " + kind;
    host.innerHTML =
      '<span class="ico" aria-hidden="true">' + (STATE_ICO[kind] || "") + "</span>" +
      "<h3>" + esc(title) + "</h3>" +
      "<p>" + esc(message) + "</p>" +
      (action ? '<div class="plat-btn-row">' + action + "</div>" : "");
    host.setAttribute("data-state", kind);
    host.setAttribute("role", kind === "error" ? "alert" : "status");
  }

  function defaultTitle(kind) {
    return {
      loading: "Loading…", empty: "Nothing here yet",
      maintenance: "Temporarily unavailable", offline: "You're offline",
      error: "Something went wrong"
    }[kind] || "Status";
  }
  function defaultMessage(kind) {
    return {
      loading: "Fetching the latest information.",
      empty: "There is nothing to show here right now.",
      maintenance: "This part of EkGuru is being prepared and is not available yet. Please try again shortly.",
      offline: "EkGuru can't reach the service right now. Check your connection and try again.",
      error: "We couldn't load this. Please try again."
    }[kind] || "";
  }

  /* ---- error classification -------------------------------------- */
  function classifyError(err) {
    if (root.navigator && root.navigator.onLine === false) return "offline";
    if (err && (err.name === "TypeError" || /Failed to fetch|NetworkError/i.test(String(err.message || err)))) {
      return root.navigator && root.navigator.onLine === false ? "offline" : "maintenance";
    }
    return "error";
  }

  function describeError(err) {
    // Map the approved Firebase / API error codes to honest copy.
    var code = err && err.code ? String(err.code) : "";
    if (code === "auth/popup-closed-by-user") return "Google sign-in was closed before it finished.";
    if (code === "auth/popup-blocked") return "Your browser blocked the sign-in window. Allow popups and try again.";
    if (code === "auth/unauthorized-domain") return "This domain is not authorised for sign-in yet.";
    if (code === "auth/too-many-requests") return "Too many attempts. Please try again later.";
    if (code === "auth/network-request-failed") return "Network unavailable. Check your connection and try again.";
    if (err && err.name === "ApiUnauthorized") return "Your session could not be verified. Please sign in again.";
    if (err && err.name === "ApiForbidden") return "This request is not permitted.";
    if (err && err.name === "ApiUnavailable") return "The learning service is temporarily unavailable.";
    return "We could not complete that request. Please try again later.";
  }

  /* ---- the approved student module (lazy) ------------------------ */
  /* js/student/ is an ES module. It is imported on demand so the
     platform pages only pay for it when they actually need Firebase.
     The approved auth (configured/connect/watch) comes from auth.js
     and the approved private routes (request) from api.js. If the
     module or the network is unavailable, the pages fall back to an
     honest state — they never fabricate an auth result. */
  var studentMod = null;
  function student() {
    if (studentMod) return Promise.resolve(studentMod);
    studentMod = Promise.all([
      import("./student/auth.js"),
      import("./student/api.js")
    ]).then(function (mods) {
      return {
        configured: mods[0].configured,
        connect: mods[0].connect,
        watch: mods[0].watch,
        request: mods[1].request,
        ApiUnauthorized: mods[1].ApiUnauthorized,
        ApiForbidden: mods[1].ApiForbidden,
        ApiUnavailable: mods[1].ApiUnavailable
      };
    }).catch(function () { studentMod = null; throw new Error("student module unavailable"); });
    return studentMod;
  }

  /* The approved private account routes and their response validators
     are re-exported from js/student/api.js. We never call a route that
     is not in that allow-list. */
  function approvedOperation(name) {
    // Reviewed operations (js/student/api.js operations map):
    //   session  -> GET  /v1/auth/session   (shape: session)
    //   logout   -> POST /v1/auth/logout   (shape: logout)
    var OP = {
      session: { method: "GET", path: "/v1/auth/session", shape: "session" },
      logout: { method: "POST", path: "/v1/auth/logout", shape: "logout" },
      account: { method: "GET", path: "/v1/account", shape: "account" }
    };
    return OP[name] || null;
  }

  /* ---- sign-in (real Firebase Google) ---------------------------- */
  /* The Google button triggers the actual Firebase signInWithPopup.
     On success the browser is sent to the dashboard; on failure an
     honest error is shown. No fake session is ever created. */
  function initSignIn(card) {
    var btn = $("[data-signin]", card);
    if (!btn) return;
    var status = $("[data-signin-status]", card);
    btn.addEventListener("click", function () {
      if (btn.getAttribute("disabled")) return;
      btn.setAttribute("disabled", "disabled");
      if (status) setState(status, "loading", { title: "Opening Google sign-in…", message: "Asking Google to confirm your account." });
      student().then(function (m) {
        return m.configured() ? m.connect() : Promise.reject(new Error("AUTH_NOT_CONFIGURED"));
      }).then(function (conn) {
        var sdk = conn.sdk;
        return sdk.setPersistence(conn.auth, sdk.browserSessionPersistence)
          .then(function () { return sdk.signInWithPopup(conn.auth, new sdk.GoogleAuthProvider()); })
          .then(function () { root.location.assign("dashboard.html"); });
      }).catch(function (err) {
        var kind = classifyError(err);
        if (status) {
          setState(status, kind === "offline" ? "offline" : "error", {
            title: kind === "offline" ? "Sign-in is offline" : "Sign-in could not complete",
            message: kind === "offline"
              ? "EkGuru can't reach the sign-in service right now. Check your connection and try again."
              : describeError(err)
          });
        }
      }).then(function () { btn.removeAttribute("disabled"); });
    });
  }

  /* ---- protected surface (dashboard / tutor dashboard) ----------- */
  /* Watches the real Firebase auth state. When signed in, it calls
     the approved /v1/auth/session route with a Firebase bearer token
     and validates the response shape before rendering anything. A
     generic 200 that does not match the approved shape is an error,
     not a confirmed outcome. */
  var logoutInProgress = false;
  var pageSuspended = false;
  var sessionInvalidators = [];
  var remoteInvalidators = [];
  /* Re-validators run after a back-forward cache (bfcache) restore, where
     the page is restored without re-running init(). Each protected surface
     and data panel registers one so private data is re-verified against the
     server (or cleared) instead of being shown from the restored DOM. */
  var revalidators = [];
  /* Cross-tab logout: when one tab signs out, other tabs clear their
     protected data immediately rather than waiting for Firebase's token
     propagation. Firebase still revokes the token; this closes the window
     in which another tab keeps showing private data after a logout. */
  var sessionChannel = (root.BroadcastChannel) ? new root.BroadcastChannel("ekguru-session") : null;
  if (sessionChannel) {
    sessionChannel.onmessage = function (ev) {
      if (ev && ev.data && ev.data.type === "logout") {
        remoteInvalidators.forEach(function (invalidate) { invalidate(); });
      }
    };
  }
  function clearProtected(main) {
    $all("[data-protected]", main).forEach(function (el) { el.hidden = true; });
    $all("[data-profile-email], [data-profile-verified]", main).forEach(function (el) { el.textContent = ""; });
    var overview = $("[data-account-overview]", main);
    if (overview) overview.replaceChildren();
    var form = $("form[data-platform-form]", main);
    if (form && typeof form.reset === "function") form.reset();
    // The actual HTML marks the entire protected root hidden, not just its descendants.
    main.hidden = true;
  }

  function sessionGuard(clear) {
    var generation = 0, controller = null, remoteBlocked = false;
    function invalidate() {
      generation++;
      if (controller) controller.abort();
      controller = null;
      clear();
    }
    sessionInvalidators.push(invalidate);
    remoteInvalidators.push(function () { remoteBlocked = true; invalidate(); });
    return {
      // Remote sign-out is not a local logout operation. A stale non-null
      // event must not restore data. A signed-out observation or fresh
      // document following explicit Google sign-in permits verification.
      allow: function (user) {
        if (!user) remoteBlocked = false;
        return !remoteBlocked && !logoutInProgress && !pageSuspended;
      },
      begin: function () {
        invalidate();
        var current = generation;
        controller = new AbortController();
        return { signal: controller.signal, latest: function () { return current === generation && !pageSuspended; }, current: function () {
          return current === generation && !logoutInProgress && !remoteBlocked && !pageSuspended;
        } };
      },
      invalidate: invalidate
    };
  }

  // Resolve the settled Firebase identity, not a user captured before
  // suspension. Observer events and invalidation supersede this request.
  function restoreSession(auth, guard, verify, onFailure) {
    var ticket = guard.begin();
    if (!auth || typeof auth.authStateReady !== "function") {
      if (ticket.latest()) onFailure();
      return;
    }
    Promise.resolve().then(function () { return auth.authStateReady(); }).then(function () {
      if (ticket.latest()) verify(auth.currentUser);
    }).catch(function () { if (ticket.latest()) onFailure(); });
  }

  function initProtected(page, main) {
    var status = $("[data-protected-status]", main);
    var guard = sessionGuard(function () { clearProtected(main); if (status) setState(status, "loading"); });
    clearProtected(main);
    var settledAuth = null;
    var m = null;
    function checkSession(user) {
      var request = guard.begin();
      if (!guard.allow(user)) return;
      if (!user) {
        if (page === "dashboard") root.location.replace("account.html");
        else if (status) setState(status, "empty", { title: "Not signed in", message: "Sign in with Google to see this page." });
        return;
      }
      if (!m) return;
      if (status) {
        main.hidden = false; // status and sign-out are safe; private fields were cleared
        setState(status, "loading", { title: "Verifying your session…", message: "Checking your account with the learning service." });
      }
      // Approved route only, with a Firebase bearer token.
      m.request("session", user, { signal: request.signal }).then(async function (session) {
        if (!request.current()) return;
        var overview = $("[data-account-overview]", main);
        var role = session.user.role;
        if (page === "tutor-dashboard" && role !== "tutor") {
          if (status) setState(status, "error", { title: "Tutor account required", message: "Sign in with an activated tutor account. No tutor information was loaded.", action: { href: "dashboard.html", label: "Open account dashboard" } });
          return;
        }
        // This extra read is opt-in on the actual account/dashboard surface only.
        // The session and account must describe the same server-side identity.
        if (overview) {
          if (role === "admin") {
            overview.textContent = "Staff identity verified. Administrative actions are not available here.";
          } else {
            var account = await m.request("account", user, { signal: request.signal });
            if (!request.current()) return;
            if (account.accountId !== session.user.id || account.accountType !== role || account.emailVerified !== session.user.emailVerified) throw new Error("account_session_mismatch");
            overview.textContent = (role === "tutor" ? "Tutor" : "Student") + " account · " + (account.status === "active" ? "Active" : "Suspended") + " · " + (account.emailVerified ? "Email verified" : "Email not verified") + ". Account status does not establish tutor profile approval. Booking and course purchases remain unavailable in this pilot.";
            if (role === "tutor" && account.status === "active" && page !== "tutor-dashboard") {
              var link = doc.createElement("a");
              link.href = "tutor-dashboard.html";
              link.className = "plat-btn plat-btn-ghost";
              link.textContent = "Open tutor dashboard";
              overview.appendChild(doc.createElement("br"));
              overview.appendChild(link);
            }
          }
        }
        main.hidden = false;
        // validResponse already ran inside request(); a shape mismatch
        // throws ApiUnavailable. Only a validated session is rendered.
        if (status) {
          setState(status, "success", { title: "Signed in", message: "Your session was verified by the learning service." });
        }
        var email = $("[data-profile-email]", main);
        if (email) email.textContent = (session.user && session.user.email) || "Not available";
        var verified = $("[data-profile-verified]", main);
        if (verified) verified.textContent = (session.user && session.user.emailVerified === true && user.emailVerified === true) ? "Verified" : "Not verified";
        $all("[data-protected]", main).forEach(function (el) { el.hidden = false; });
      }).catch(function (err) {
        if (!request.current()) return;
        clearProtected(main);
        if (status) {
          main.hidden = false; // show the failure without restoring private data
          var kind = err && err.name === "ApiUnauthorized" ? "error" : classifyError(err);
          setState(status, kind, {
            title: kind === "offline" ? "Offline" : "Session could not be verified",
            message: kind === "offline"
              ? "EkGuru can't reach the learning service right now. Try again when you are back online."
              : describeError(err)
          });
        }
      });
    }
    revalidators.push(function () { restoreSession(settledAuth, guard, checkSession, function () { if (status) setState(status, "error", { title: "Session could not be restored", message: "Please sign in again." }); }); });
    student().then(function (mod) {
      m = mod;
      if (!m.configured()) {
        if (status) setState(status, "maintenance", { title: "Sign-in is not configured", message: "Student sign-in is not connected yet. Free lessons remain available." });
        return;
      }
      return m.connect().then(function (conn) {
        settledAuth = conn.auth;
        return m.watch(checkSession).catch(function () {
          guard.invalidate();
          if (status) setState(status, "error", { title: "Session could not be restored", message: "Please sign in again." });
        });
      });
    }).catch(function () {
      guard.invalidate();
      if (status) setState(status, "maintenance", { title: "Sign-in is temporarily unavailable", message: "The sign-in service could not be reached. Free lessons remain available." });
    });
  }

  /* ---- logout (approved /v1/auth/logout) ------------------------ */
  // Logout feedback lives outside the protected root: invalidation and late
  // Firebase observer events may hide that root but must not hide failures.
  function logoutFeedback(kind, opts) {
    $all("[data-logout-status]").forEach(function (host) {
      setState(host, kind, opts);
      host.hidden = false;
    });
  }
  function initLogout(card) {
    var btn = $("[data-logout]", card);
    if (!btn) return;
    btn.addEventListener("click", function () {
      if (logoutInProgress) return;
      logoutInProgress = true;
      sessionInvalidators.forEach(function (invalidate) { invalidate(); });
      // Tell other tabs to clear their protected data now, not when Firebase
      // propagates the token change. Firebase still revokes the token.
      if (sessionChannel) { try { sessionChannel.postMessage({ type: "logout" }); } catch (_) {} }
      $all("[data-protected-status]").forEach(function (status) {
        setState(status, "loading", { title: "Signing out", message: "Closing your session." });
      });
      logoutFeedback("loading", { title: "Signing out", message: "Closing your session." });
      btn.setAttribute("disabled", "disabled");
      student().then(function (m) {
        return m.connect().then(function (conn) {
          var user = conn.auth.currentUser;
          // Obtain the authenticated backend result before clearing Firebase auth.
          var remote = user ? m.request("logout", user, {}).then(function () { return true; }, function () { return false; }) : Promise.resolve(true);
          return remote.then(function (confirmed) {
            return conn.sdk.signOut(conn.auth).then(function () {
              // Do not claim backend revocation when the endpoint was unavailable.
              if (!confirmed) {
                $all("[data-protected-status]").forEach(function (status) {
                  setState(status, "error", { title: "Signed out locally", message: "The server could not confirm logout. Close this tab." });
                });
                logoutFeedback("error", { title: "Signed out locally", message: "The server could not confirm logout. Close this tab." });
                return;
              }
              root.location.replace("account.html");
            });
          });
        });
      }).catch(function () {
        $all("[data-protected-status]").forEach(function (status) {
          setState(status, "error", { title: "Sign-out could not complete", message: "Close this tab and retry sign-out. Private information remains hidden." });
        });
        logoutFeedback("error", { title: "Sign-out could not complete", message: "Private information remains hidden. Close this tab and reopen the account page to retry sign-out.", action: { href: "account.html", label: "Reopen account page" } });
        // Stay invalidated in this document. A failed sign-out must not
        // let a late non-null auth event restore private information.
      });
    });
  }

  /* ---- forms (honest maintenance; no invented endpoints) --------- */
  /* Account reads and logout are reviewed; these write forms are not. Forms
     that would write to a service that is not yet deployed (settings,
     bookings) are shown as an honest maintenance state on submit:
     nothing is recorded and no success is claimed. */
  function validateField(field) {
    var input = $("input, select, textarea", field);
    if (!input) return true;
    var value = (input.value || "").trim();
    var required = input.hasAttribute("required");
    var bad = false;
    if (required && !value) bad = true;
    if (value && input.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) bad = true;
    field.classList.toggle("invalid", bad);
    return !bad;
  }

  function initForm(form) {
    var fields = $all(".field", form);
    fields.forEach(function (f) {
      var input = $("input, select, textarea", f);
      if (input) input.addEventListener("blur", function () { validateField(f); });
    });
    var submit = $("[data-submit]", form) || $("button[type=submit]", form);
    var status = $("[data-form-status]", form);
    if (!submit) return;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var ok = fields.map(validateField).every(Boolean);
      if (!ok) {
        if (status) setState(status, "error", { title: "Please check the form", message: "Some fields need attention before continuing." });
        var first = $(".field.invalid input, .field.invalid select", form);
        if (first) first.focus();
        return;
      }
      // The approved account routes do not include a write endpoint for
      // these forms yet. Report honestly; never claim a saved record.
      submit.setAttribute("disabled", "disabled");
      if (status) setState(status, "maintenance", {
        title: "Not sent — service in maintenance",
        message: "This request needs a live EkGuru service, which is in maintenance right now. Nothing was recorded."
      });
      submit.removeAttribute("disabled");
    });
  }

  /* ---- checkout (honest maintenance; no invented /order) --------- */
  /* Online payment is in maintenance. The checkout button does NOT
     call a made-up /order route. It reports the honest maintenance
     state: no order is placed and no payment is taken. */
  function initCheckout(root) {
    var btn = $("[data-checkout]", root);
    if (!btn) return;
    var status = $("[data-checkout-status]", root);
    btn.addEventListener("click", function () {
      btn.setAttribute("disabled", "disabled");
      if (status) setState(status, "maintenance", {
        title: "Payment is in maintenance",
        message: "Online payment is being prepared and is not available yet. No order was placed and no payment was taken."
      });
      btn.removeAttribute("disabled");
    });
  }

  /* ---- data panels (approved session only; else maintenance) ----- */
  function initDataPanels() {
    $all("[data-state-loading]").forEach(function (host) {
      if (host.getAttribute("data-state")) return;
      setState(host, "loading");
      var endpoint = host.getAttribute("data-endpoint");
      if (!endpoint) {
        setState(host, "maintenance", {
          title: "Loading from the service",
          message: "This panel is served by EkGuru's private service, which is in maintenance right now. It will appear here once the service is live."
        });
        return;
      }
      // Only the approved /v1/auth/session route may be fetched here,
      // and only with a Firebase bearer token. Any other endpoint is
      // not an approved contract, so it reports maintenance honestly.
      if (endpoint !== "/v1/auth/session") {
        setState(host, "maintenance", {
          title: "Service in maintenance",
          message: "This panel needs EkGuru's private service, which is in maintenance right now."
        });
        return;
      }
      var guard = sessionGuard(function () {
        setState(host, "loading");
      });
      var settledAuth = null;
      var m = null;
      function checkPanel(user) {
        var request = guard.begin();
        if (!guard.allow(user)) return;
        if (!user) {
          setState(host, "empty", { title: "Not signed in", message: "Sign in with Google to see this panel." });
          return;
        }
        if (!m) return;
        m.request("session", user, { signal: request.signal }).then(function (data) {
          if (!request.current()) return;
          var render = host.getAttribute("data-render");
          if (render && typeof root[render] === "function") root[render](host, data);
          else setState(host, "empty", { title: "Nothing to show", message: "The service returned no data for this view." });
        }).catch(function (err) {
          if (!request.current()) return;
          var kind = err && err.name === "ApiUnauthorized" ? "error" : classifyError(err);
          setState(host, kind, {
            title: kind === "offline" ? "Offline" : "Service in maintenance",
            message: kind === "offline"
              ? "EkGuru can't reach this service right now. Try again when you are back online."
              : "This panel needs EkGuru's private service, which is in maintenance right now."
          });
        });
      }
      revalidators.push(function () { restoreSession(settledAuth, guard, checkPanel, function () { setState(host, "error", { title: "Session could not be restored", message: "Please sign in again." }); }); });
      student().then(function (mod) {
        m = mod;
        return m.connect().then(function (conn) {
          settledAuth = conn.auth;
          return m.watch(checkPanel);
        });
      }).catch(function () {
        setState(host, "maintenance", { title: "Service in maintenance", message: "This panel needs EkGuru's private service, which is in maintenance right now." });
      });
    });
  }

  /* ---- page wiring ---------------------------------------------- */
  function init() {
    $all("[data-signin-card]").forEach(initSignIn);
    $all("[data-protected-root]").forEach(function (el) {
      initProtected(el.getAttribute("data-page") || "dashboard", el);
    });
    $all("[data-logout]").forEach(function (b) { initLogout(b.closest("[data-logout-card]") || b.parentElement); });
    $all("form[data-platform-form]").forEach(initForm);
    $all("[data-checkout-card], [data-page=\"checkout\"]").forEach(initCheckout);
    initDataPanels();

    /* Back-forward cache (bfcache): when the browser restores this page
       from cache, init() does NOT re-run, so any private data left in the
       restored DOM would be shown without re-verification. On a persisted
       pageshow, re-run every registered revalidator so each surface is
       re-checked against the server (or cleared) before it is shown again. */
    if (root.addEventListener) {
      root.addEventListener("pagehide", function () {
        pageSuspended = true;
        sessionInvalidators.forEach(function (invalidate) { invalidate(); });
      });
      root.addEventListener("pageshow", function (ev) {
        if (ev && ev.persisted) {
          pageSuspended = false;
          revalidators.forEach(function (revalidate) { revalidate(); });
        }
      });
    }

    var maint = $("#platform-maintenance");
    if (maint && maint.getAttribute("data-force") !== "off") {
      maint.hidden = false;
    }
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init);
  else init();

  root.EkGuruPlatform = {
    setState: setState, classifyError: classifyError,
    validateField: validateField, approvedOperation: approvedOperation
  };
})(typeof window !== "undefined" ? window : globalThis);
