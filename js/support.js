/* =========================================================
   EkGuru — SUPPORT TAB RENDERER
   ---------------------------------------------------------
   The legacy PayPal + Razorpay contribution flows and the
   sheet-driven extra payment methods (UPI, Stripe, crypto,
   Revolut) were retired as part of the public cleanup. This
   file no longer renders any payment method.

   It now does one thing: fill the optional "support hours"
   line from the sheet (js/settings.js loads the support tab
   into EKGURU_SITE and fires "ekguru:settings"). An empty or
   missing value simply leaves the line hidden — it never
   renders a payment option and never invents a value.

   No payment link is hardcoded or rendered here. The support
   page states plainly that contributions are paused.
   ========================================================= */
(function (root) {
  "use strict";

  function value(key) {
    var v = String((root.EKGURU_SITE || {})[key] || "").trim();
    if (/^(none|no|off)$/i.test(v)) v = "";
    return v;
  }

  function renderHours() {
    if (!root.document || !root.document.getElementById) return;
    var el = root.document.getElementById("support-hours");
    if (!el) return;
    var h = value("supportHours");
    el.textContent = h || "";
    el.style.display = h ? "" : "none";
  }

  var POLL_MS = 60000;
  var pollTimer = null;

  function startPolling() {
    if (pollTimer) return;
    if (!root.EkGuruSettings || !root.EkGuruSettings.refresh) return;
    pollTimer = root.setInterval(function () {
      try { root.EkGuruSettings.refresh(); } catch (e) {}
    }, POLL_MS);
  }

  function init() {
    renderHours();
    root.addEventListener("ekguru:settings", function () {
      renderHours();
    });
    startPolling();
  }

  root.EkGuruSupport = { renderHours: renderHours, init: init, value: value };
  if (root.document.readyState === "loading") {
    root.document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(typeof window !== "undefined" ? window : globalThis);
