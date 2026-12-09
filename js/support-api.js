/* The separate, verified on-site contribution flow. Hosted links remain usable
 * if the API or provider is unavailable. No personal details go in URLs. */
(function () {
  "use strict";
  const api = "https://support-pay.ekguru.shop";
  const byId = (id) => document.getElementById(id);
  const panel = byId("support-api");
  if (!panel) return;

  const form = byId("support-api-form");
  const amountInput = byId("support-api-amount");
  const nameInput = byId("support-api-display-name");
  const publicOption = byId("support-api-public-option");
  const consent = byId("support-api-public-consent");
  const publicFields = byId("support-api-public-fields");
  const noteInput = byId("support-api-public-note");
  const noteField = byId("support-api-note-field");
  const listMessage = byId("support-public-names-message");
  const payButton = byId("support-api-pay");
  const recheck = byId("support-api-recheck");
  const status = byId("support-api-status");
  const nameList = byId("support-public-names-list");
  const namePattern = /^[\p{L}\p{M}][\p{L}\p{M} .'’\-]{0,49}$/u;
  let canPublish = false;
  let requiresNote = false;
  let pending = null;
  let busy = false;

  async function request(path, body) {
    const options = {
      cache: "no-store", credentials: "omit", redirect: "error",
      signal: AbortSignal.timeout(10000)
    };
    if (body !== undefined) {
      options.method = "POST";
      options.headers = { "Content-Type": "application/json" };
      options.body = JSON.stringify(body);
    }
    const response = await fetch(api + path, options);
    if (!response.ok) {
      const info = await response.json().catch(() => ({}));
      const error = new Error("Support checkout unavailable");
      error.code = typeof info.error === "string" ? info.error : "";
      throw error;
    }
    return response.json();
  }

  function show(message) { status.textContent = message; }
  function setBusy(value) {
    busy = value;
    payButton.disabled = value || Boolean(pending);
    recheck.disabled = value;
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
    if (!canPublish) return;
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

  let sdk;
  function razorpaySdk() {
    if (typeof window.Razorpay === "function") return Promise.resolve(window.Razorpay);
    if (sdk) return sdk;
    sdk = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const timer = setTimeout(() => { script.remove(); reject(new Error("Checkout unavailable")); }, 8000);
      script.async = true;
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => {
        clearTimeout(timer);
        if (typeof window.Razorpay !== "function") {
          script.remove();
          reject(new Error("Checkout unavailable"));
          return;
        }
        resolve(window.Razorpay);
      };
      script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error("Checkout unavailable")); };
      document.head.append(script);
    }).catch((error) => { sdk = null; throw error; });
    return sdk;
  }

  async function verify() {
    if (!pending || busy) return;
    setBusy(true);
    show("Checking whether Razorpay received your payment…");
    try {
      const result = await request("/verify", pending);
      if (result.status === "captured") {
        pending = null;
        recheck.hidden = true;
        form.reset();
        syncNameChoice();
        show("Payment received. Thank you for supporting EkGuru!");
        refreshNames().catch(() => {});
      } else {
        show("Payment is not confirmed yet. Please check again before making another payment.");
      }
    } catch (_) {
      show("We couldn't confirm the payment yet. Use Check payment status before trying to pay again.");
    } finally { setBusy(false); }
  }

  function syncNameChoice() {
    const optedIn = canPublish && consent.checked;
    publicFields.hidden = !optedIn;
    nameInput.disabled = !optedIn;
    noteInput.disabled = !requiresNote;
    noteInput.required = requiresNote;
    nameInput.required = optedIn;
    nameInput.setCustomValidity("");
    noteInput.setCustomValidity("");
    if (!optedIn) nameInput.value = "";
  }
  consent.addEventListener("change", syncNameChoice);
  nameInput.addEventListener("input", () => nameInput.setCustomValidity(""));
  noteInput.addEventListener("input", () => noteInput.setCustomValidity(""));
  recheck.addEventListener("click", verify);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy || pending || panel.hidden) return;
    const amount = amountInput.value;
    if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) return show("Enter a valid amount in INR.");
    const parts = amount.split(".");
    const amountMinor = Number(parts[0]) * 100 + Number((parts[1] || "").padEnd(2, "0"));
    if (!Number.isSafeInteger(amountMinor) || amountMinor < 100 || amountMinor > 2500000) {
      return show("Choose an amount from ₹1 to ₹25,000.");
    }
    const showName = canPublish && consent.checked;
    const displayName = showName ? nameInput.value.trim().normalize("NFC") : "";
    if (showName && !namePattern.test(displayName)) {
      nameInput.setCustomValidity("Enter a name or alias using letters. Do not enter contact details.");
      nameInput.reportValidity();
      return;
    }

    const supportNote = requiresNote ? cleanPublicNote(noteInput.value) : "";
    if (requiresNote && !supportNote) {
      noteInput.setCustomValidity("Use up to 160 characters. Leave out contact details, payment references and links.");
      noteInput.reportValidity();
      return;
    }

    setBusy(true);
    show("Opening Razorpay checkout…");
    let stage = "sdk";
    try {
      const Razorpay = await razorpaySdk();
      stage = "order";
      const order = await request("/orders", {
        amountMinor, showName, ...(showName ? {displayName, publicConsentVersion:2} : {}), ...(requiresNote ? {noteVersion:1, supportNote} : {})
      });
      if (!/^order_[A-Za-z0-9]+$/.test(order.orderId || "") || !/^rzp_live_[A-Za-z0-9]+$/.test(order.keyId || "") ||
          order.amountMinor !== amountMinor || order.currency !== "INR" || typeof order.statusToken !== "string" || !order.statusToken) {
        throw new Error("Invalid checkout response");
      }
      stage = "window";
      const checkout = new Razorpay({
        key: order.keyId, order_id: order.orderId, amount: order.amountMinor, currency: order.currency,
        name: "EkGuru", description: "One-time contribution to EkGuru",
        handler(response) {
          pending = {
            orderId: order.orderId, paymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature, statusToken: order.statusToken
          };
          recheck.hidden = false;
          setBusy(false);
          verify();
        },
        modal: { confirm_close: true, ondismiss() {
          if (!pending) show("Checkout closed. If your bank shows a debit, check it before paying again.");
          if (!pending) setBusy(false);
        } }
      });
      checkout.on("payment.failed", () => {
        if (!pending) show("Razorpay did not confirm payment. Follow the instructions in the checkout window.");
      });
      checkout.open();
    } catch (error) {
      setBusy(false);
      const fallback = "The hosted Razorpay link above is still available.";
      if (stage === "sdk") show("The Razorpay checkout script did not load. " + fallback);
      else if (error.code === "rate_limit") show("Too many checkout requests. Wait a minute before trying again.");
      else if (error.code === "invalid_note" || error.code === "invalid_public_note") show("Enter a short note without contact details, payment references or links.");
      else if (stage === "order") show("Razorpay checkout could not prepare the order. " + fallback);
      else show("The Razorpay payment window did not open. " + fallback);
    }
  });

  syncNameChoice();
  request("/health").then((health) => {
    if (!Number.isSafeInteger(health.privacyVersion) || health.privacyVersion < 1) return;
    canPublish = health.privacyVersion >= 2;
    requiresNote = health.privacyVersion >= 3;
    noteField.hidden = !requiresNote;
    publicOption.hidden = !canPublish;
    consent.disabled = !canPublish;
    syncNameChoice();
    refreshNames().catch(() => {});
    if (health.checkoutOpen !== true) return;
    panel.hidden = false;
    payButton.disabled = false;
  }).catch(() => {});
})();
