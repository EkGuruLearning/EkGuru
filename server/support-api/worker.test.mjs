import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { supportWorker } from "./worker.mjs";

const origin = "https://support-test.ekguru.shop";
async function setup() {
  const db = new DatabaseSync(":memory:");
  for (const file of ["0001_support_orders.sql", "0002_support_recovery.sql", "0003_support_public_note.sql", "0004_support_probe_state.sql", "0005_support_probe_http_status.sql", "0006_required_support_note.sql"]) db.exec(readFileSync(new URL("./migrations/" + file, import.meta.url), "utf8"));
  const env = {
    SHOP_ORIGIN: origin, SANDBOX_ORIGIN: origin, PAYMENT_MODE: "test", SUPPORT_CHECKOUT_ENABLED: "true",
    RAZORPAY_KEY_ID: "rzp_test_example", RAZORPAY_KEY_SECRET: "test-key-secret", RAZORPAY_WEBHOOK_SECRET: "test-webhook-secret",
    SUPPORT_LIMIT: { limit: async () => ({ success: true }) },
    DB: { prepare: sql => ({ bind: (...args) => ({
      first: async () => db.prepare(sql).get(...args),
      all: async () => ({ results: db.prepare(sql).all(...args) }),
      run: async () => db.prepare(sql).run(...args),
    }) }) }
  };
  let count = 0, payment, probeStatus = 200, recovered = [];
  const paths = [];
  const worker = supportWorker(async (url, options) => {
    assert.equal(new URL(url).hostname, "api.razorpay.com");
    assert.equal(options.redirect, "manual");
    paths.push([new URL(url).pathname, options.method]);
    if (url.endsWith("/orders?count=1")) return new Response("not parsed", { status: probeStatus });
    if (/\/orders\/order_[A-Za-z0-9]+\/payments$/.test(url)) return Response.json({items: recovered});
    if (url.endsWith("/orders")) {
      const { amount, currency, receipt, notes } = JSON.parse(options.body);
      assert.deepEqual(notes, { scope: "ekguru-support-v1" });
      return Response.json({ id: "order_test" + ++count, amount, currency, receipt });
    }
    assert.ok(url.endsWith("/payments/" + payment.id));
    return Response.json(payment);
  });
  function call(path, body, headers = { Origin: env.SHOP_ORIGIN }) {
    return worker.fetch(new Request("https://support-pay.ekguru.shop" + path, {
      headers: body === undefined ? headers : { "Content-Type": "application/json", ...headers },
      ...(body === undefined ? {} : { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }),
    }), env);
  }
  const post = async (path, fields) => (await call(path, fields)).json();
  const make = (fields = {}) => post("/orders", { amountMinor: 2000, ...fields });
  function settle(order, patch = {}) {
    payment = { id: "pay_example" + order.orderId.slice(-1), order_id: order.orderId, amount: order.amountMinor,
      currency: "INR", status: "captured", captured: true, amount_refunded: 0, refund_status: null, ...patch };
    const signature = createHmac("sha256", env.RAZORPAY_KEY_SECRET).update(order.orderId + "|" + payment.id).digest("hex");
    return { orderId: order.orderId, paymentId: payment.id, signature, statusToken: order.statusToken };
  }
  function webhook(paymentEntity, good) {
    const payload = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: paymentEntity } } });
    const signature = createHmac("sha256", good ? env.RAZORPAY_WEBHOOK_SECRET : "bad-secret").update(payload).digest("hex");
    return call("/webhooks/razorpay", payload, { "X-Razorpay-Signature": signature });
  }
  const health = async () => (await call("/health")).json();
  const supporters = async () => (await call("/supporters")).json();
  const names = async () => ({names:(await supporters()).names});
  const cron = () => { db.exec("DELETE FROM support_gateway_probe"); return worker.scheduled({}, env); };
  await cron();
  const due = order => db.prepare("UPDATE support_orders SET next_check_at = ? WHERE order_id = ?").run(Date.now()-10000,order.orderId);
  return { db, env, call, post, make, settle, webhook, health, names, supporters, count: () => count,
    cron, due, paths, setProbeStatus: s => {probeStatus = s;}, recovery: (...items) => { recovered = items; }, payment: () => payment
  };
}

test("default private, explicit opt-in, and captured status control publication", async () => {
  const a = await setup();
  assert.equal((await a.health()).checkoutOpen, true);
  const privateOrder = await a.make({ displayName: "Private Alias" });
  const publicOrder = await a.make({ showName: true, displayName: "नमस्ते दोस्त" });
  assert.deepEqual(await a.names(), { names: [] });
  let proof = a.settle(privateOrder);
  assert.equal((await a.post("/verify", { ...proof, showName: true, displayName: "Forged" })).status, "captured");
  assert.deepEqual(await a.names(), { names: [] });
  proof = a.settle(publicOrder, { status: "authorized", captured: false });
  assert.equal((await a.post("/verify", proof)).status, "pending");
  assert.deepEqual(await a.names(), { names: [] });
  proof = a.settle(publicOrder);
  for (let i = 0; i < 2; i++) assert.equal((await a.post("/verify", { ...proof, displayName: "Not the alias" })).status, "captured");
  assert.deepEqual(await a.names(), { names: ["नमस्ते दोस्त"] });
  assert.notEqual(a.db.prepare("SELECT token_hash FROM support_orders WHERE order_id=?").get(publicOrder.orderId).token_hash, publicOrder.statusToken);
});

test("invalid origin, amount, alias, token, signature, currency or order fail closed", async () => {
  const a = await setup();
  assert.equal((await a.call("/orders", { amountMinor: 100 }, { Origin: "https://other.example" })).status, 403);
  for (const invalid of [{amountMinor:200.1}, {showName:"true"}, {showName:true,displayName:"name@example.com"},{showName:true,displayName:"Alias 1"}]) {
    assert.equal((await a.call("/orders", { amountMinor: 2000, ...invalid })).status, 400);
  }
  assert.equal(a.count(), 0);
  const order = await a.make({showName:true,displayName:"Asha"});
  let proof = a.settle(order, { amount: 100 });
  assert.equal((await a.call("/verify", { ...proof, statusToken: "0".repeat(64) })).status, 404);
  assert.equal((await a.call("/verify", { ...proof, signature: "0".repeat(64) })).status, 401);
  for (const patch of [{amount:100},{currency:"USD"},{order_id:"order_wrong"}]) {
    proof = a.settle(order, patch);
    assert.equal((await a.call("/verify", proof)).status, 409);
  }
  assert.deepEqual(await a.names(), {names:[]});
});

test("signed webhook completes only known Support orders, including after activation is paused", async () => {
  const a = await setup();
  const order = await a.make({ showName: true, displayName: "Support Friend" });
  const { paymentId } = a.settle(order);
  a.env.SUPPORT_CHECKOUT_ENABLED = "false";
  assert.equal((await a.health()).checkoutOpen, false);
  assert.equal((await a.call("/orders", {amountMinor:2000})).status, 503);
  const payment = { id: paymentId, order_id: order.orderId, notes: { displayName: "Fake" } };
  assert.equal((await a.webhook(payment, false)).status, 401);
  assert.equal((await a.webhook(payment, true)).status, 200);
  assert.equal((await a.webhook(payment, true)).status, 200);
  assert.equal((await a.webhook({ ...payment, order_id: "order_else" }, true)).status, 200);
  assert.deepEqual(await a.names(), { names: ["Support Friend"] });
});

test("test credentials cannot enable production or undesignated origins", async () => {
  const a = await setup();
  a.env.SHOP_ORIGIN = "https://something.example";
  assert.equal((await a.health()).checkoutOpen, false);
  a.env.SHOP_ORIGIN = a.env.SANDBOX_ORIGIN = "https://ekguru.shop";
  assert.equal((await a.health()).checkoutOpen, false);
});


test("key-only readiness is refreshed by read-only cron and bound to these credentials", async () => {
  const a = await setup();
  delete a.env.RAZORPAY_WEBHOOK_SECRET;
  assert.equal((await a.health()).checkoutOpen, true);
  a.env.RAZORPAY_KEY_SECRET = "different-secret";
  assert.equal((await a.health()).checkoutOpen, false);
  a.setProbeStatus(401);
  await a.cron();
  assert.equal((await a.health()).checkoutOpen, false);
  a.setProbeStatus(200);
  await a.cron();
  assert.equal((await a.health()).checkoutOpen, true);
  assert.ok(a.paths.every(([,method])=>method==="GET"));
});

test("cron quietly recovers existing, exact captured orders even while new checkout is disabled", async () => {
  const a = await setup();
  delete a.env.RAZORPAY_WEBHOOK_SECRET;
  const order = await a.make({showName:true,displayName:"Asha"});
  const proof = a.settle(order);
  const good = a.payment();
  const start = a.paths.length;
  a.env.SUPPORT_CHECKOUT_ENABLED = "false";
  a.due(order);
  a.recovery({...good,amount_refunded:100},{...good,currency:"USD"},{...good,order_id:"order_other"});
  await a.cron();
  assert.deepEqual(await a.names(), {names:[]});
  a.due(order);
  a.recovery(good);
  await a.cron();
  await a.cron();
  assert.deepEqual(await a.names(), {names:["Asha"]});
  assert.equal((await a.post("/verify",proof)).status,"captured");
  assert.ok(a.paths.slice(start).every(([,method])=>method==="GET"));
});


test("public notes and amounts require version 2 opt-in; legacy and private donations stay private", async () => {
  const a = await setup();
  assert.equal((await a.health()).privacyVersion, 3);
  const old = await a.make({showName:true,displayName:"Old Consent",publicNote:"This must not show"});
  const priv = await a.make({showName:false,displayName:"Private Name",publicNote:"Private note",publicConsentVersion:2});
  const next = await a.make({showName:true,displayName:"Asha",publicNote:"Free Hindi lessons 🙌",publicConsentVersion:2});
  const d = a.db.prepare("SELECT public_note FROM support_orders WHERE order_id=?");
  assert.equal(d.get(priv.orderId).public_note, null);
  for (const o of [old,priv,next]) assert.equal((await a.post("/verify",a.settle(o))).status,"captured");
  const data = (await a.supporters()).supporters;
  assert.equal(data.length,2);
  assert.deepEqual(data.find(x=>x.displayName==="Old Consent"),{displayName:"Old Consent",amountMinor:null,currency:"INR",publicNote:""});
  assert.deepEqual(data.find(x=>x.displayName==="Asha"),{displayName:"Asha",amountMinor:2000,currency:"INR",publicNote:"Free Hindi lessons 🙌"});
});

test("long or identifying notes are rejected before making an order", async () => {
  const a = await setup();
  for (const publicNote of ["a".repeat(161),"hello@example.com","www.example.com","१२-३४-५६","<script>"]) {
    assert.equal((await a.call("/orders",{amountMinor:100,showName:true,displayName:"Asha",publicConsentVersion:2,publicNote})).status,400);
  }
  assert.equal(a.count(),0);
});

test("private ledger records every captured opt-in or opt-out exactly once", async () => {
  const a = await setup();
  const priv = await a.make({showName:false,displayName:"Private Name"});
  const pub = await a.make({showName:true,displayName:"Public Alias",publicConsentVersion:2,publicNote:"Thanks"});
  assert.equal(a.db.prepare("SELECT COUNT(*) AS n FROM support_sheet_export").get().n, 0);
  for (const p of [priv,pub]) {
    const proof = a.settle(p);
    assert.equal((await a.post("/verify",proof)).status,"captured");
    assert.equal((await a.post("/verify",proof)).status,"captured");
  }
  const report = a.db.prepare("SELECT * FROM support_sheet_export ORDER BY seq").all();
  assert.deepEqual(report.map(r=>[r.seq,r.show_name]),[[1,0],[2,1]]);
  assert.deepEqual(Object.keys(report[0]),["seq","payment_id","captured_at","amount_minor","show_name"]);
});


test("live readiness can recover before cron and failed auth is throttled privately", async () => {
  const a = await setup();
  a.env.PAYMENT_MODE = "live";
  a.env.SHOP_ORIGIN = "https://ekguru.shop";
  a.env.RAZORPAY_KEY_ID = "rzp_live_mockedkey";
  a.db.exec("DELETE FROM support_gateway_probe");
  a.setProbeStatus(401);
  const before = a.paths.length;
  assert.equal((await a.health()).checkoutOpen, false);
  assert.equal((await a.health()).checkoutOpen, false);
  assert.equal(a.paths.length, before + 1);
  assert.equal(a.db.prepare("SELECT result FROM support_gateway_probe").get().result,"gateway_auth");
  a.db.exec("DELETE FROM support_gateway_probe");
  a.setProbeStatus(200);
  assert.equal((await a.health()).checkoutOpen, true);
  assert.equal(a.db.prepare("SELECT result FROM support_gateway_probe").get().result,"ok");
});


test("new form requires a note for everyone and keeps unchecked notes private", async () => {
  const a = await setup();
  for (const supportNote of ["", "https://example.test", "hello@example.test"]) {
    assert.equal((await a.call("/orders",{amountMinor:100,showName:false,noteVersion:1,supportNote})).status,400);
  }
  const order = await a.make({showName:false,noteVersion:1,supportNote:"Thanks for the lessons"});
  const row = a.db.prepare("SELECT support_note,public_note FROM support_orders WHERE order_id=?").get(order.orderId);
  assert.equal(row.support_note,"Thanks for the lessons");
  assert.equal(row.public_note,null);
  assert.equal((await a.post("/verify",a.settle(order))).status,"captured");
  assert.deepEqual((await a.supporters()).supporters,[]);
});


test("token-only recheck recovers a missed callback without creating another order", async () => {
  const a = await setup();
  const o = await a.make({noteVersion:1,supportNote:"Thank you"});
  const c = {orderId:o.orderId,statusToken:o.statusToken};
  assert.equal((await a.call("/status",{...c,statusToken:"0".repeat(64)})).status,404);
  assert.equal((await a.post("/status",c)).status,"unpaid");
  const p = a.settle(o,{status:"authorized",captured:false});
  a.recovery(a.payment());
  assert.deepEqual(await a.post("/status",c),{status:"pending",amountMinor:2000,currency:"INR"});
  a.settle(o);
  a.recovery(a.payment());
  assert.deepEqual(await a.post("/status",c),{status:"captured",amountMinor:2000,currency:"INR"});
  a.recovery();
  assert.equal((await a.post("/status",c)).status,"captured");
  assert.equal(a.count(),1);
  assert.equal(a.db.prepare("SELECT COUNT(*) AS n FROM support_sheet_export").get().n,1);
});
