const enc = new TextEncoder();
const ORDER = /^order_[A-Za-z0-9]{1,64}$/;
const PAYMENT = /^pay_[A-Za-z0-9]{1,64}$/;
const HEX64 = /^[a-f0-9]{64}$/i;
const TAG = "ekguru-support-v1";
const MIN = 100, MAX = 2500000;
const hex = bytes => [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
const hash = async str => hex(await crypto.subtle.digest("SHA-256", enc.encode(str)));
const fail = (status, code) => { throw Object.assign(new Error(code), { status }); };
const query = (env, sql, ...params) => env.DB.prepare(sql).bind(...params);
const row = (env, id) => query(env, "SELECT * FROM support_orders WHERE order_id = ?", id).first();
const configured = env => Boolean(env.DB && env.SHOP_ORIGIN
  && ((env.PAYMENT_MODE === "live" && /^rzp_live_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID))
      || (env.PAYMENT_MODE === "test" && env.SHOP_ORIGIN !== "https://ekguru.shop" && env.SHOP_ORIGIN === env.SANDBOX_ORIGIN && /^rzp_test_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID)))
  && /^[!-~]{8,128}$/.test(env.RAZORPAY_KEY_SECRET || "") && (env.RAZORPAY_WEBHOOK_SECRET || "").length >= 16);
const ready = env => env.SUPPORT_CHECKOUT_ENABLED === "true" && Boolean(env.SUPPORT_LIMIT) && configured(env);

function output(request, env, value, status = 200) {
  const headers = new Headers({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", Vary: "Origin" });
  if (env.SHOP_ORIGIN && request.headers.get("Origin") === env.SHOP_ORIGIN) {
    headers.set("Access-Control-Allow-Origin", env.SHOP_ORIGIN);
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
  }
  return status === 204 ? new Response(null, { status, headers }) : Response.json(value, { status, headers });
}
async function rawBody(request, cap) {
  const declared = request.headers.get("content-length");
  if (declared && Number(declared) > cap) fail(413, "body_too_large");
  const reader = request.body?.getReader();
  if (!reader) fail(400, "invalid_body");
  const bytes = new Uint8Array(cap);
  let offset = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return bytes.subarray(0, offset);
    if (value.length + offset > cap) { await reader.cancel(); fail(413, "body_too_large"); }
    bytes.set(value, offset);
    offset += value.length;
  }
}
function json(bytes) {
  let parsed;
  try { parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch {}
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) fail(400, "invalid_body");
  return parsed;
}
function alias(value) {
  const name = typeof value === "string" ? value.normalize("NFC").trim() : "";
  return /^[\p{L}\p{M}][\p{L}\p{M} .'’\-]{0,49}$/u.test(name) ? name : null;
}
async function authentic(message, signature, key) {
  if (typeof signature !== "string" || !HEX64.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g), x => parseInt(x, 16));
  const secret = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", secret, bytes, message);
}
async function provider(fetcher, env, path, body) {
  const resp = await fetcher("https://api.razorpay.com/v1" + path, {
    method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { Authorization: "Basic " + btoa(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET), "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!resp.ok) fail(502, "gateway_unavailable");
  return resp.json();
}
async function capture(fetcher, env, order, paymentId) {
  if (order.payment_id) {
    if (order.payment_id !== paymentId) fail(409, "payment_mismatch");
    return "captured";
  }
  const p = await provider(fetcher, env, "/payments/" + paymentId);
  if (p.id !== paymentId || p.order_id !== order.order_id || p.currency !== "INR" || p.amount !== order.amount_minor) fail(409, "payment_mismatch");
  if (p.status !== "captured" || p.captured !== true) return "pending";
  await query(env, "UPDATE support_orders SET payment_id = ?, captured_at = ? WHERE order_id = ? AND payment_id IS NULL",
    paymentId, Date.now(), order.order_id).run();
  if ((await row(env, order.order_id))?.payment_id !== paymentId) fail(409, "payment_mismatch");
  return "captured";
}
export function supportWorker(fetcher = fetch) {
  return { async fetch(request, env) {
    try {
      const path = new URL(request.url).pathname;
      const method = request.method, origin = request.headers.get("Origin");
      const respond = (data, status) => output(request, env, data, status);
      if (method === "OPTIONS") return origin && origin === env.SHOP_ORIGIN ? respond(null, 204) : respond({ error: "forbidden" }, 403);
      if (method === "GET" && path === "/health") return respond({ checkoutOpen: ready(env), privacyVersion: 1 });
      if (method === "GET" && path === "/supporters") {
        const { results } = await query(env, "SELECT display_name FROM support_orders WHERE show_name = 1 AND captured_at IS NOT NULL ORDER BY captured_at DESC LIMIT 15").all();
        return respond({ names: results.map(x => alias(x.display_name)).filter(Boolean) });
      }
      if (method !== "POST" || !["/orders", "/verify", "/webhooks/razorpay"].includes(path)) fail(404, "not_found");
      const webhook = path === "/webhooks/razorpay";
      if (!webhook && origin !== env.SHOP_ORIGIN) fail(403, "forbidden");
      if (!configured(env) || (path === "/orders" && !ready(env))) fail(503, "checkout_closed");
      if (!webhook) {
        if (!env.SUPPORT_LIMIT) fail(503, "checkout_closed");
        const { success } = await env.SUPPORT_LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" });
        if (!success) fail(429, "rate_limit");
      }
      const raw = await rawBody(request, webhook ? 65536 : 4096);
      if (webhook) {
        const signature = request.headers.get("X-Razorpay-Signature");
        if (!await authentic(raw, signature, env.RAZORPAY_WEBHOOK_SECRET)) fail(401, "invalid_signature");
        const event = json(raw);
        if (!["payment.captured", "order.paid"].includes(event.event)) return respond({ received: true });
        const p = event.payload?.payment?.entity;
        if (!ORDER.test(p?.order_id || "") || !PAYMENT.test(p?.id || "")) return respond({ received: true });
        const order = await row(env, p.order_id);
        if (order && await capture(fetcher, env, order, p.id) !== "captured") fail(503, "payment_pending");
        return respond({ received: true });
      }
      if (!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type") || "")) fail(415, "invalid_content_type");
      const data = json(raw);
      if (path === "/orders") {
        const { amountMinor, showName, displayName } = data;
        if (!Number.isSafeInteger(amountMinor) || amountMinor < MIN || amountMinor > MAX) fail(400, "invalid_amount");
        if (showName !== undefined && typeof showName !== "boolean") fail(400, "invalid_consent");
        const optedIn = showName === true;
        const name = optedIn ? alias(displayName) : null;
        if (optedIn && !name) fail(400, "invalid_display_name");
        const receipt = "sup_" + crypto.randomUUID().replaceAll("-", "");
        const p = await provider(fetcher, env, "/orders", { amount: amountMinor, currency: "INR", receipt, notes: { scope: TAG } });
        if (!ORDER.test(p.id) || p.amount !== amountMinor || p.currency !== "INR" || p.receipt !== receipt) fail(502, "gateway_unavailable");
        const statusToken = hex(crypto.getRandomValues(new Uint8Array(32)));
        await query(env, "INSERT INTO support_orders (order_id, amount_minor, token_hash, show_name, display_name, created_at) VALUES (?, ?, ?, ?, ?, ?)",
          p.id, amountMinor, await hash(statusToken), Number(optedIn), name, Date.now()).run();
        return respond({ orderId: p.id, keyId: env.RAZORPAY_KEY_ID, amountMinor, currency: "INR", statusToken }, 201);
      }
      const { orderId, paymentId, signature, statusToken } = data;
      if (typeof orderId !== "string" || !ORDER.test(orderId) || typeof paymentId !== "string" || !PAYMENT.test(paymentId)
          || typeof statusToken !== "string" || !HEX64.test(statusToken)) fail(400, "invalid_verification");
      const order = await row(env, orderId);
      if (!order || order.token_hash !== await hash(statusToken)) fail(404, "order_unavailable");
      if (!await authentic(enc.encode(order.order_id + "|" + paymentId), signature, env.RAZORPAY_KEY_SECRET)) fail(401, "invalid_signature");
      return respond({ status: await capture(fetcher, env, order, paymentId) });
    } catch (error) {
      const status = Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : 503;
      return output(request, env, { error: Number.isInteger(error.status) ? error.message : "temporarily_unavailable" }, status);
    }
  } };
}
export default supportWorker();
