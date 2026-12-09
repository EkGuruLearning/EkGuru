const enc = new TextEncoder();
const ORDER = /^order_[A-Za-z0-9]{1,64}$/;
const PAYMENT = /^pay_[A-Za-z0-9]{1,64}$/;
const HEX64 = /^[a-f0-9]{64}$/i;
const TAG = "ekguru-support-v1";
const MINUTE = 60000, RECOVERY_WINDOW = 7 * 24 * 60 * MINUTE;
const MAX_DUE = 6;
const MIN = 100, MAX = 2500000;
const hex = bytes => [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
const hash = async str => hex(await crypto.subtle.digest("SHA-256", enc.encode(str)));
const fail = (status, code) => { throw Object.assign(new Error(code), { status }); };
const query = (env, sql, ...params) => env.DB.prepare(sql).bind(...params);
const row = (env, id) => query(env, "SELECT * FROM support_orders WHERE order_id = ?", id).first();
const configured = env => Boolean(env.DB && env.SHOP_ORIGIN
  && ((env.PAYMENT_MODE === "live" && /^rzp_live_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID))
      || (env.PAYMENT_MODE === "test" && env.SHOP_ORIGIN !== "https://ekguru.shop" && env.SHOP_ORIGIN === env.SANDBOX_ORIGIN && /^rzp_test_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID)))
  && /^[!-~]{8,128}$/.test(env.RAZORPAY_KEY_SECRET || ""));
const credentialHash = env => hash(env.RAZORPAY_KEY_ID + "\0" + env.RAZORPAY_KEY_SECRET);
async function ready(env) {
  if (env.SUPPORT_CHECKOUT_ENABLED !== "true" || !env.SUPPORT_LIMIT || !configured(env)) return false;
  const saved = await query(env, "SELECT credential_hash, verified_at FROM support_gateway_ready WHERE slot = 1").first();
  const age = saved ? Date.now() - saved.verified_at : -1;
  return age >= 0 && age < 12 * MINUTE && saved.credential_hash === await credentialHash(env);
}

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
function cleanPublicNote(value) {
  if (typeof value !== "string") return null;
  const note = value.replace(/\s+/gu, " ").replace(/\p{Cc}/gu, "").replace(/\p{Cf}/gu, c => c === "\u200D" ? c : "").trim().normalize("NFC");
  const check = note.normalize("NFKC").replace(/\u200D/gu, "");
  if (Array.from(note).length > 160 ||
      !/^[\p{L}\p{M}\p{N}\p{P}\p{S} \u200D]*$/u.test(note) ||
      /[@<>]|(?:https?\s*:\s*[/\\]{2}|www\s*\.|\b(?:mailto|tel):)|\b[a-z0-9][a-z0-9-]*\.[a-z]{2,}\b|(?:\p{Nd}[\s().+/\p{Pd}]*){6}/iu.test(check)) return null;
  return note;
}

async function authentic(message, signature, key) {
  if (typeof signature !== "string" || !HEX64.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g), x => parseInt(x, 16));
  const secret = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", secret, bytes, message);
}
async function fetchWithTimeout(fetcher, url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await fetcher(url, { ...options, signal: controller.signal }); }
  finally { clearTimeout(timer); }
}

async function provider(fetcher, env, path, body, discard = false) {
  const resp = await fetchWithTimeout(fetcher, "https://api.razorpay.com/v1" + path, {
    method: body ? "POST" : "GET", redirect: "manual",
    headers: { Authorization: "Basic " + btoa(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET), "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }, 8000);
  if (!resp.ok || discard) {
    await resp.body?.cancel();
    if (!resp.ok) fail(502, "gateway_unavailable");
    return;
  }
  return resp.json();
}
function successfulCapture(p, order) {
  return PAYMENT.test(p?.id || "") && p.order_id === order.order_id && p.currency === "INR" &&
    p.amount === order.amount_minor && p.status === "captured" && p.captured === true &&
    p.amount_refunded === 0 && !p.refund_status;
}

async function capture(fetcher, env, order, paymentId, providerPayment) {
  if (order.payment_id) {
    if (order.payment_id !== paymentId) fail(409, "payment_mismatch");
    return "captured";
  }
  const p = providerPayment || await provider(fetcher, env, "/payments/" + paymentId);
  if (p.id !== paymentId || p.order_id !== order.order_id || p.currency !== "INR" || p.amount !== order.amount_minor) fail(409, "payment_mismatch");
  if (!successfulCapture(p, order)) return "pending";
  await query(env, "UPDATE support_orders SET payment_id = ?, captured_at = ?, next_check_at = NULL WHERE order_id = ? AND payment_id IS NULL",
    paymentId, Date.now(), order.order_id).run();
  if ((await row(env, order.order_id))?.payment_id !== paymentId) fail(409, "payment_mismatch");
  return "captured";
}
async function existingPaymentStatus(fetcher, env, order) {
  if (order.payment_id) return "captured";
  const reply = await provider(fetcher, env, "/orders/" + order.order_id + "/payments");
  if (!Array.isArray(reply.items)) fail(502, "gateway_unavailable");
  const verified = reply.items.filter(p => successfulCapture(p, order));
  if (verified.length === 1) return capture(fetcher, env, order, verified[0].id, verified[0]);
  // An ambiguous or authorizing payment never makes the order safe to retry.
  const completeList = reply.count === undefined || reply.count === reply.items.length;
  const definitelyUnpaid = completeList && reply.items.every(p => p?.order_id === order.order_id &&
    p.amount === order.amount_minor && p.currency === "INR" && p.status === "failed" && p.captured === false);
  return definitelyUnpaid ? "unpaid" : "pending";
}

async function reconcileDue(fetcher, env, now) {
  const records = (await query(env,
    "SELECT * FROM support_orders WHERE payment_id IS NULL AND next_check_at <= ? ORDER BY next_check_at LIMIT ?",
    now, MAX_DUE).all()).results;
  for (const row of records) {
    const age = now - row.created_at;
    const delay = age < 30 * MINUTE ? 5 * MINUTE : age < 4 * 60 * MINUTE ? 20 * MINUTE : age < 1440 * MINUTE ? 2 * 60 * MINUTE : 8 * 60 * MINUTE;
    const due = age >= RECOVERY_WINDOW ? null : now + delay;
    const claimed = await query(env,
      "UPDATE support_orders SET next_check_at = ? WHERE order_id = ? AND payment_id IS NULL AND next_check_at = ? RETURNING *",
      due, row.order_id, row.next_check_at).first();
    if (!claimed || due === null || !ORDER.test(claimed.order_id)) continue;
    try {
      await existingPaymentStatus(fetcher, env, claimed);
    } catch (_) {
      // The persisted backoff is the retry. Never log gateway records or secrets.
    }
  }
}

async function verifyGateway(fetcher, env, now) {
  const claim = await query(env, `INSERT INTO support_gateway_probe(slot,attempted_at,result) VALUES (1,?,'checking')
    ON CONFLICT(slot) DO UPDATE SET attempted_at=excluded.attempted_at,result='checking',gateway_status=NULL
    WHERE support_gateway_probe.attempted_at <= excluded.attempted_at - 120000 RETURNING attempted_at`, now).first();
  if (!claim) return ready(env);
  let gatewayStatus = null;
  const finish = result => query(env,
    "UPDATE support_gateway_probe SET result=?, gateway_status=? WHERE slot=1 AND attempted_at=?", result, gatewayStatus, now).run();
  if (!configured(env)) {
    await finish("credential_format");
    return false;
  }
  let problem = "unavailable";
  try {
    // Authenticate with a read; never parse, keep or expose merchant order data.
    const auth = "Basic " + btoa(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET);
    const res = await fetchWithTimeout(fetcher, "https://api.razorpay.com/v1/orders?count=1", {
      method:"GET", headers:{Authorization:auth}, redirect:"manual"
    }, 10000);
    gatewayStatus = res.status;
    if (res.status === 401 || res.status === 403) problem = "gateway_auth";
    if (res.body) res.body.cancel().catch(() => {});
    if (!res.ok) throw new Error("gateway_unavailable");
    await query(env, "INSERT INTO support_gateway_ready (slot, credential_hash, verified_at) VALUES (1, ?, ?) ON CONFLICT(slot) DO UPDATE SET credential_hash=excluded.credential_hash, verified_at=excluded.verified_at WHERE excluded.verified_at >= support_gateway_ready.verified_at",
      await credentialHash(env), now).run();
    await finish("ok");
    return true;
  } catch (error) {
    if (gatewayStatus === null) gatewayStatus = error?.name === "AbortError" ? -2 : error?.name === "TypeError" ? -1 : -3;
    await query(env, "DELETE FROM support_gateway_ready WHERE slot=1 AND verified_at<=?", now).run();
    await finish(problem);
    return false;
  }
}

export function supportWorker(fetcher = (...args) => globalThis.fetch(...args)) {
  return {
    async scheduled(_event, env) {
      if (!configured(env)) return;
      const now = Date.now();
      if (!await verifyGateway(fetcher, env, now)) return;
      await reconcileDue(fetcher, env, now);
    },
    async fetch(request, env) {
    let attemptPhase = "";
    const recordAttempt = async (phase, result) => {
      try {
        await query(env, "INSERT INTO support_checkout_attempt(slot,at_ms,phase,result) VALUES (1,?,?,?) ON CONFLICT(slot) DO UPDATE SET at_ms=excluded.at_ms,phase=excluded.phase,result=excluded.result",
          Date.now(), phase, result).run();
      } catch (_) { /* Diagnostics must not create a checkout failure. */ }
    };
    try {
      const path = new URL(request.url).pathname;
      const method = request.method, origin = request.headers.get("Origin");
      const respond = (data, status) => output(request, env, data, status);
      if (method === "OPTIONS") return origin && origin === env.SHOP_ORIGIN ? respond(null, 204) : respond({ error: "forbidden" }, 403);
      if (method === "GET" && path === "/health") {
        let open = await ready(env);
        if (!open && origin === env.SHOP_ORIGIN && env.PAYMENT_MODE === "live" &&
            env.SUPPORT_CHECKOUT_ENABLED === "true" && env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
          // A single globally throttled probe can recover readiness if cron is delayed.
          await verifyGateway(fetcher, env, Date.now());
          open = await ready(env);
        }
        return respond({ checkoutOpen: open, privacyVersion: 3, statusRecovery: 1 });
      }
      if (method === "GET" && path === "/supporters") {
        const { results } = await query(env, "SELECT display_name, amount_minor, public_consent_version, public_note FROM support_orders WHERE show_name = 1 AND captured_at IS NOT NULL ORDER BY captured_at DESC, payment_id DESC LIMIT 15").all();
        const supporters = results.flatMap(x => {
          const displayName = alias(x.display_name);
          if (!displayName) return [];
          const full = x.public_consent_version === 2;
          return [{ displayName, amountMinor: full ? x.amount_minor : null, currency: "INR",
            publicNote: full ? (cleanPublicNote(x.public_note) || "") : "" }];
        });
        return respond({ names: supporters.map(x => x.displayName), supporters });
      }
      if (method !== "POST" || !["/orders", "/verify", "/status", "/webhooks/razorpay"].includes(path)) fail(404, "not_found");
      const webhook = path === "/webhooks/razorpay";
      if (!webhook && origin !== env.SHOP_ORIGIN) fail(403, "forbidden");
      if (!configured(env) || (webhook && (env.RAZORPAY_WEBHOOK_SECRET || "").length < 16) ||
          (path === "/orders" && !await ready(env))) fail(503, "checkout_closed");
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
        const { amountMinor, showName, displayName, publicConsentVersion, publicNote, supportNote, noteVersion } = data;
        if (!Number.isSafeInteger(amountMinor) || amountMinor < MIN || amountMinor > MAX) fail(400, "invalid_amount");
        if (showName !== undefined && typeof showName !== "boolean") fail(400, "invalid_consent");
        const optedIn = showName === true;
        const name = optedIn ? alias(displayName) : null;
        if (optedIn && !name) fail(400, "invalid_display_name");
        if (publicConsentVersion !== undefined && publicConsentVersion !== 2) fail(400, "invalid_consent");
        const full = optedIn && publicConsentVersion === 2;
        if (noteVersion !== undefined && noteVersion !== 1) fail(400, "invalid_note");
        const privateNote = noteVersion === 1 ? cleanPublicNote(supportNote) : "";
        if (noteVersion === 1 && !privateNote) fail(400, "invalid_note");
        const note = full ? (noteVersion === 1 ? privateNote : publicNote !== undefined ? cleanPublicNote(publicNote) : "") : "";
        if (note === null) fail(400, "invalid_public_note");
        attemptPhase = "prepare";
        const receipt = "sup_" + hex(crypto.getRandomValues(new Uint8Array(16)));
        attemptPhase = "razorpay";
        const p = await provider(fetcher, env, "/orders", { amount: amountMinor, currency: "INR", receipt, notes: { scope: TAG } });
        attemptPhase = "provider_reply";
        if (!ORDER.test(p.id) || p.amount !== amountMinor || p.currency !== "INR" || p.receipt !== receipt) fail(502, "gateway_unavailable");
        attemptPhase = "local_insert";
        const statusToken = hex(crypto.getRandomValues(new Uint8Array(32)));
        await query(env, "INSERT INTO support_orders (order_id, amount_minor, token_hash, show_name, display_name, created_at, next_check_at, public_consent_version, public_note, support_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          p.id, amountMinor, await hash(statusToken), Number(optedIn), name, Date.now(), Date.now() + 5 * MINUTE, full ? 2 : 1, note || null, privateNote || null).run();
        await recordAttempt("finished", "order_created");
        return respond({ orderId: p.id, keyId: env.RAZORPAY_KEY_ID, amountMinor, currency: "INR", statusToken }, 201);
      }
      const { orderId, paymentId, signature, statusToken } = data;
      if (typeof orderId !== "string" || !ORDER.test(orderId) ||
          typeof statusToken !== "string" || !HEX64.test(statusToken)) fail(400, "invalid_verification");
      const order = await row(env, orderId);
      if (!order || order.token_hash !== await hash(statusToken)) fail(404, "order_unavailable");
      if (path === "/status") {
        if (Date.now() - order.created_at > RECOVERY_WINDOW) fail(404, "order_unavailable");
        const status = await existingPaymentStatus(fetcher, env, order);
        const mayReopen = status === "unpaid" && Date.now() - order.created_at < 24 * 60 * MINUTE && await ready(env);
        return respond({status, amountMinor:order.amount_minor, currency:"INR",
          ...(mayReopen ? {keyId:env.RAZORPAY_KEY_ID} : {})});
      }
      if (typeof paymentId !== "string" || !PAYMENT.test(paymentId)) fail(400, "invalid_verification");
      if (!await authentic(enc.encode(order.order_id + "|" + paymentId), signature, env.RAZORPAY_KEY_SECRET)) fail(401, "invalid_signature");
      return respond({ status: await capture(fetcher, env, order, paymentId) });
    } catch (error) {
      if (attemptPhase) {
        const raw = String(error?.message || "");
        const result = Number.isInteger(error.status) ? "http_" + error.status :
          /D1_TYPE_ERROR/i.test(raw) ? "db_bind" : /D1_ERROR/i.test(raw) ? "db_query" :
          /aborted/i.test(raw) ? "aborted" : /illegal invocation/i.test(raw) ? "illegal_invocation" :
          ["TypeError", "SyntaxError", "AbortError"].includes(error?.name) ? error.name : "internal";
        await recordAttempt(attemptPhase, result);
      }
      const status = Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : 503;
      return output(request, env, { error: Number.isInteger(error.status) ? error.message : "temporarily_unavailable" }, status);
    }
  } };
}
export default supportWorker();
