/* Historical Support orders and opted-in supporters only. No order creation. */
(function () {
  "use strict";
  const api = "https://support-pay.ekguru.shop";
  const byId = id => document.getElementById(id);
  const panel = byId("support-api");
  if (!panel) return;
  const button = byId("support-api-recheck");
  const status = byId("support-api-status");
  const nameList = byId("support-public-names-list");
  const listMessage = byId("support-public-names-message");
  const storageKey = "ekguru-support-active-v1";
  const recoveryTTL = 7 * 24 * 60 * 60 * 1000;
  const namePattern = /^[\p{L}\p{M}][\p{L}\p{M} .'’\-]{0,49}$/u;
  let pending = restore();
  async function request(path, body) {
    const response = await fetch(api+path, {cache:"no-store",credentials:"omit",redirect:"error",
      ...(body ? {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)} : {})});
    if (!response.ok) throw new Error("Status unavailable");
    return response.json();
  }
  function restore() {
    try {
      const o = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (o && /^order_[A-Za-z0-9]{1,64}$/.test(o.orderId || "") &&
          /^[a-f0-9]{64}$/i.test(o.statusToken || "") && Number.isSafeInteger(o.savedAt) &&
          Date.now() - o.savedAt >= 0 && Date.now() - o.savedAt < recoveryTTL) {
        return {orderId:o.orderId, statusToken:o.statusToken, savedAt:o.savedAt};
      }
      localStorage.removeItem(storageKey);
    } catch (_) {}
    return null;
  }

function cleanPublicNote(value) {
    if (typeof value !== "string") return null;
    const note = value.replace(/\s+/gu, " ").replace(/\p{Cc}/gu, "").replace(/\p{Cf}/gu, c => c === "\u200D" ? c : "").trim().normalize("NFC");
    const check = note.normalize("NFKC").replace(/\u200D/gu, "");
    if (Array.from(note).length > 160 ||
        !/^[\p{L}\p{M}\p{N}\p{P}\p{S} \u200D]*$/u.test(note) ||
        /[@<>]|(?:https?\s*:\s*[/\\]{2}|www\s*\.|\b(?:mailto|tel):)|\b[a-z0-9][a-z0-9-]*\.[a-z]{2,}\b|(?:\p{Nd}[\s().+/\p{Pd}]*){6}/iu.test(check)) return null;
    return note;
  }

  async function refreshNames() {
    const result = await request("/supporters");
    if (!Array.isArray(result.supporters)) return;
    const fmt = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
    const nodes = result.supporters.slice(0, 15).flatMap((r) => {
      const name = r?.displayName;
      if (typeof name !== "string" || !namePattern.test(name)) return [];
      const item = document.createElement("li");
      const parts = [name];
      if (r.currency === "INR" && Number.isSafeInteger(r.amountMinor) && r.amountMinor >= 100 && r.amountMinor <= 2500000) {
        parts.push(fmt.format(r.amountMinor / 100));
        const note = cleanPublicNote(r.publicNote);
        if (note) parts.push(note);
      }
      item.textContent = parts.join(" · ");
      return [item];
    });
    nameList.replaceChildren(...nodes);
    listMessage.hidden = nodes.length > 0;
    if (!nodes.length) listMessage.textContent = "No supporters have chosen to appear here yet.";
  }


  async function check() {
    if (!pending || button.disabled) return;
    button.disabled = true;
    status.textContent = "Checking your existing payment…";
    try {
      const result = await request("/status",{orderId:pending.orderId,statusToken:pending.statusToken});
      if (result.status !== "captured") {
        status.textContent = "This payment has not been confirmed. If your bank shows a debit, do not pay again before checking.";
        return;
      }
      try { if (restore()?.orderId === pending.orderId) localStorage.removeItem(storageKey); } catch (_) {}
      pending = null;
      button.hidden = true;
      status.textContent = "Payment received. Thank you for supporting EkGuru!";
      refreshNames().catch(() => {});
    } catch (_) {
      status.textContent = "Payment status is temporarily unavailable. You can check again here.";
    } finally { button.disabled = false; }
  }
  button.addEventListener("click",check);
  if (pending) {
    panel.hidden = false;
    panel.open = true;
    check();
  }
  refreshNames().catch(() => {});
})();
