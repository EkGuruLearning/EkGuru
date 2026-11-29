/* =========================================================
   EkGuru — PLATFORM BEHAVIOUR  (js/platform.js)
   ---------------------------------------------------------
   Shared behaviour for the account, dashboard, booking,
   checkout, payment and status pages.

   The rule this file obeys: NEVER invent a result.

   The private account / booking / payment API is in maintenance
   mode. When a surface needs that API and it is not reachable,
   the page shows an honest maintenance (or offline / error)
   state. It never renders a fake "signed in", a fake booking, a
   fake payment confirmation or a fake receipt. If a real
   endpoint answers with a real result, only that result is shown.

   Dependency-free. Loaded with `defer` on every platform page.
   ========================================================= */
(function (root) {
  "use strict";

  var doc = root.document;
  if (!doc) return; // also loaded by Node tooling/tests

  /* The approved private API base. Relative so it works behind any
     host/origin (the dev preview proxies it to the backend). When the
     backend is in maintenance the requests fail and the pages fall back
     to an honest state — they never fabricate a response. */
  var API = (root.EKGURU_PLATFORM_API && root.EKGURU_PLATFORM_API.base) || "/api/platform";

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

  /* Render an honest state into a host element. `kind` is one of
     loading | empty | maintenance | offline | error. `opts` may carry
     title, message and an optional action label + href. */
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

  /* ---- API request (honest fallback) ---------------------------- */
  /* Returns a promise. It NEVER resolves with invented data: a network
     error, a non-2xx response or a maintenance flag rejects, and the
     caller renders the matching honest state. */
  function request(path, options) {
    return fetch(API + path, options).then(function (r) {
      if (!r.ok) {
        var err = new Error("HTTP " + r.status);
        err.status = r.status;
        throw err;
      }
      return r.json();
    });
  }

  /* Classify a failure into the most honest state. */
  function classifyError(err) {
    if (root.navigator && root.navigator.onLine === false) return "offline";
    if (err && (err.name === "TypeError" || /Failed to fetch|NetworkError/i.test(String(err.message || err)))) {
      return root.navigator && root.navigator.onLine === false ? "offline" : "maintenance";
    }
    return "error";
  }

  /* ---- sign-in --------------------------------------------------- */
  /* A Google sign-in entry. It asks the approved private auth contract
     for a session. In maintenance mode the request fails and the card
     shows an honest maintenance state — it never claims a signed-in
     user. */
  function initSignIn(card) {
    var btn = $("[data-signin]", card);
    if (!btn) return;
    var status = $("[data-signin-status]", card);
    btn.addEventListener("click", function () {
      btn.setAttribute("disabled", "disabled");
      if (status) setState(status, "loading", { title: "Connecting to Google…", message: "Asking the sign-in service to confirm your account." });
      request("/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
        .then(function (data) {
          // Only a REAL server response reaches here. Redirect to the
          // account page; the page itself still shows the real state.
          if (data && data.redirect) { root.location.href = data.redirect; return; }
          throw new Error("no redirect");
        })
        .catch(function (err) {
          var kind = classifyError(err);
          if (status) {
            setState(status, kind, {
              title: kind === "offline" ? "Sign-in is offline" : "Sign-in is preparing",
              message: kind === "offline"
                ? "EkGuru can't reach the sign-in service right now. Check your connection and try again."
                : "Google sign-in is being rolled out and is not available yet. No account has been created or signed in."
            });
          }
        })
        .then(function () { btn.removeAttribute("disabled"); });
    });
  }

  /* ---- forms ----------------------------------------------------- */
  /* Light, dependency-free validation. On submit the form shows a
     loading state and asks the private API; in maintenance it reports
     honestly and never claims a saved record. */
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
      submit.setAttribute("disabled", "disabled");
      if (status) setState(status, "loading", { title: "Submitting…", message: "Sending your request to EkGuru." });
      var action = form.getAttribute("data-action") || "";
      request(action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(serialize(form))
      })
        .then(function (data) {
          if (status) setState(status, "success", { title: "Request received", message: "EkGuru received your request." });
        })
        .catch(function (err) {
          var kind = classifyError(err);
          if (status) setState(status, kind, {
            title: kind === "offline" ? "Not sent — you're offline" : "Not sent — service in maintenance",
            message: kind === "offline"
              ? "EkGuru couldn't reach the service. Your input is still on this page — try again when you're back online."
              : "This request needs a live EkGuru service, which is in maintenance right now. Nothing was recorded."
          });
        })
        .then(function () { submit.removeAttribute("disabled"); });
    });
  }

  function serialize(form) {
    var out = {};
    $all("input, select, textarea", form).forEach(function (el) {
      if (!el.name) return;
      if (el.type === "checkbox") out[el.name] = el.checked;
      else out[el.name] = el.value;
    });
    return out;
  }

  /* ---- checkout -------------------------------------------------- */
  /* The checkout "continue to payment" button asks the approved payment
     service for a real order. In maintenance it reports honestly; it
     never fabricates an order id or a confirmation. */
  function initCheckout(root) {
    var btn = $("[data-checkout]", root);
    if (!btn) return;
    var status = $("[data-checkout-status]", root);
    btn.addEventListener("click", function () {
      btn.setAttribute("disabled", "disabled");
      if (status) setState(status, "loading", { title: "Preparing payment…", message: "Asking the payment service for a real order." });
      request("/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })
        .then(function (data) {
          if (data && data.providerUrl) { root.location.href = data.providerUrl; return; }
          throw new Error("no provider url");
        })
        .catch(function (err) {
          var kind = classifyError(err);
          if (status) {
            setState(status, kind, {
              title: kind === "offline" ? "Payment is offline" : "Payment is in maintenance",
              message: kind === "offline"
                ? "EkGuru can't reach the payment service right now. No order was placed."
                : "Online payment is being prepared and is not available yet. No order was placed and no payment was taken."
            });
          }
        })
        .then(function () { btn.removeAttribute("disabled"); });
    });
  }

  /* ---- data panels ---------------------------------------------- */
  /* A panel marked data-state-loading shows a loading state, then asks
     the private API named by data-endpoint (if any). Any failure is
     rendered as the honest maintenance / offline / error state. A panel
     with no endpoint is a placeholder for a service that is in
     maintenance, so it reports that directly instead of spinning forever. */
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
      request(endpoint, { method: "GET" })
        .then(function (data) {
          var render = host.getAttribute("data-render");
          if (render && typeof root[render] === "function") root[render](host, data);
          else setState(host, "empty", { title: "Nothing to show", message: "The service returned no data for this view." });
        })
        .catch(function (err) {
          var kind = classifyError(err);
          setState(host, kind, {
            title: kind === "offline" ? "Offline" : "Service in maintenance",
            message: kind === "offline"
              ? "EkGuru can't reach this service right now. Try again when you are back online."
              : "This panel needs EkGuru's private service, which is in maintenance right now."
          });
        });
    });
  }

  /* ---- page wiring ---------------------------------------------- */
  function init() {
    $all("[data-signin-card]").forEach(initSignIn);
    $all("form[data-platform-form]").forEach(initForm);
    $all("[data-checkout-card], [data-page=\"checkout\"]").forEach(initCheckout);
    initDataPanels();

    /* A maintenance banner can be toggled by the owner without code. */
    var maint = $("#platform-maintenance");
    if (maint && maint.getAttribute("data-force") !== "off") {
      maint.hidden = false;
    }
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init);
  else init();

  root.EkGuruPlatform = { setState: setState, request: request, classifyError: classifyError, validateField: validateField };
})(typeof window !== "undefined" ? window : globalThis);
