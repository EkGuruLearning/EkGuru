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
  const nameField = byId("support-api-name-field");
  const payButton = byId("support-api-pay");
  const recheck = byId("support-api-recheck");
  const status = byId("support-api-status");
  const nameList = byId("support-public-names-list");
  const namePattern = /^[\p{L}\p{M}][\p{L}\p{M} .'’\-]{0,49}$/u;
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
    if (!response.ok) throw new Error("Support checkout unavailable");
    return response.json();
  }

  function show(message) { status.textContent = message; }
  function setBusy(value) {
    busy = value;
    payButton.disabled = value || Boolean(pending);
    recheck.disabled = value;
  }

  async function refreshNames() {
    const result = await request("/supporters");
    if (!Array.isArray(result.names)) return;
    const nodes = result.names.filter((name) => typeof name === "string" && namePattern.test(name))
      .slice(0, 15).map((name) => {
        const item = document.createElement("li");
        item.textContent = name;
        return item;
      });
    nameList.replaceChildren(...nodes);
    byId("support-public-names").hidden = !nodes.length;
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
    const optedIn = form.elements["support-visibility"].value === "public";
    nameField.hidden = !optedIn;
    nameInput.disabled = !optedIn;
    nameInput.required = optedIn;
    nameInput.setCustomValidity("");
    if (!optedIn) nameInput.value = "";
  }
  form.addEventListener("change", (e) => {
    if (e.target.name === "support-visibility") syncNameChoice();
  });
  nameInput.addEventListener("input", () => nameInput.setCustomValidity(""));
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
    const showName = form.elements["support-visibility"].value === "public";
    const displayName = showName ? nameInput.value.trim().normalize("NFC") : "";
    if (showName && !namePattern.test(displayName)) {
      nameInput.setCustomValidity("Enter a name or alias using letters. Do not enter contact details.");
      nameInput.reportValidity();
      return;
    }

    setBusy(true);
    show("Opening Razorpay checkout…");
    try {
      const Razorpay = await razorpaySdk();
      const order = await request("/orders", {
        amountMinor, showName, ...(showName ? {displayName} : {}), requestId: crypto.randomUUID()
      });
      if (!/^order_[A-Za-z0-9]+$/.test(order.orderId || "") || !/^rzp_live_[A-Za-z0-9]+$/.test(order.keyId || "") ||
          order.amountMinor !== amountMinor || order.currency !== "INR" || typeof order.statusToken !== "string" || !order.statusToken) {
        throw new Error("Invalid checkout response");
      }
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
    } catch (_) {
      setBusy(false);
      show("On-site checkout couldn't start. You can still use the hosted payment options above.");
    }
  });

  syncNameChoice();
  request("/health").then((health) => {
    if (health.privacyVersion !== 1) return;
    refreshNames().catch(() => {});
    if (health.checkoutOpen !== true) return;
    panel.hidden = false;
    payButton.disabled = false;
  }).catch(() => {});
})();
