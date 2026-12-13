# EkGuru — Worker / backend handoff prompt

Paste everything below into the AI that has access to your Cloudflare account.
It is written so that agent can act without asking you anything it can find
out itself.

---

## THE PROMPT — copy from here

You are working on **EkGuru**, a Hindi-teaching website (`ekguru.shop`) with a
paid PDF shop. Your job is narrow and it is **not** to rewrite anything. Read
all of this before you touch a file.

### 0. Hard rules — breaking these breaks the business

1. **Do not change `https://checkout.ekguru.shop`** and do not add a redirect
   to it. `books/shop.js` line 4 hard-codes that origin for every non-local
   host. If it moves, the shop dies silently.
2. **Do not delete the D1 database or table.** It is
   `ekguru-pdf-orders`, id `4533e931-dd2d-4f35-911b-3f6555a0ae3f`. Paid orders
   live there. Add columns, never drop.
3. **Do not put a Razorpay/Resend secret anywhere except a Worker secret**
   (`wrangler secret put` / dashboard → Workers → Settings → Variables →
   Encrypt). Never in Git, never in a Google Sheet, never in a chat message.
4. **`ekguru.shop` is served by GitHub Pages**, not by Cloudflare. Do not move
   the site. The Worker only answers `/catalog`, `/orders`, `/orders/:id`.
5. **Do not send mail from Apps Script.** Mail is Resend's job, called from the
   Worker. Two mail systems already caused a month of silent booking failures.

### 1. What already works — do not re-implement

- **Payment** is Razorpay + Cashfree through the Worker. It works.
- **Mail on a paid order** is Resend, called from the Worker. It works.
- **Download links** are Google Drive links included in that mail.
- The **frontend contract is fixed** — `books/shop.js` already calls exactly
  three routes. Your Worker must keep answering them in the shapes below.

### 2. The frontend contract (exact, verified in `books/shop.js`)

`books/shop.js` line 4: `const api = 'https://checkout.ekguru.shop';`

**`GET /catalog`** → must answer JSON:

```json
{
  "products": [
    { "id": "bundle", "title": "Complete Hindi PDF Bundle",
      "amountMinor": 4900, "currency": "INR", "gateway": "razorpay" }
  ],
  "gateways": ["razorpay", "cashfree"],
  "fx": { "USD": 1, "INR": 83.2 }
}
```

`products[].id`, `title`, `amountMinor` are required. `gateways` filters which
buttons appear. `fx` drives the currency selector. If `/catalog` fails the page
falls back to a hard-coded list and says *"Live prices are temporarily
unavailable"* — the shop still renders, so a `/catalog` outage is survivable but
visible.

**`POST /orders`** → body from the page:

```json
{ "name": "...", "email": "...", "phone": "...",
  "gateway": "razorpay", "productId": "bundle",
  "amountMinor": 4900, "currency": "INR", "chargeMinor": 4900 }
```

Must answer:

```json
{ "id": "EK-PDF-…", "access": "<opaque token>",
  "gateway": "razorpay", "providerId": "order_…", "keyId": "rzp_live_…",
  "amountMinor": 4900, "currency": "INR",
  "emailStatus": "sent" }
```

- `access` is the bearer token the page sends back. Treat it as a capability
  secret: long, random, per-order.
- `providerId` is the Razorpay `order_id` (or the Cashfree session id).
- `keyId` is the **public** Razorpay key id. The secret never leaves the Worker.
- The page re-checks `order.currency` and `order.amountMinor` against what it
  asked for and throws `price_changed` if they differ. Send them back exactly.
- `emailStatus` must be one of `"sent"`, `"unavailable"`. The page renders
  three different sentences from it.

**`GET /orders/:id`** with `Authorization: Bearer <access>` → must answer:

```json
{ "paid": true, "productTitle": "Complete Hindi PDF Bundle",
  "downloads": [ { "title": "Book 02", "url": "https://drive.google.com/…" } ],
  "emailStatus": "sent" }
```

- The page polls this up to 7 times over ~30 s after payment. `paid: true`
  triggers the receipt.
- `404 { "error": "order_unavailable" }` makes the page stop polling.
- **`downloads[].url` must be absolute** and must work without the visitor
  being signed into Google. Use `https://drive.google.com/uc?export=download&id=…`
  for files shared "anyone with the link", never a private folder link.

### 3. THE JOB — one thing to build

**Every paid-order failure must land in the owner's Google Sheet.**

The owner's words: *"jo bhi problem ho, woh sheet me aa jaye"* and *"jo email
ka payment ke baad ka hai uska highlight hokr aana chiye"*.

Right now, three failures are invisible. He finds out days later, or never:

| # | Failure | Visitor sees | Sheet sees |
|---|---|---|---|
| 1 | D1 insert fails after payment | error page | nothing |
| 2 | Resend refuses | "we'll also email you" | nothing |
| 3 | `emailStatus` never set | "download below" | nothing |

Case 2 and 3 are the expensive ones: **the buyer paid and got no book.**

#### 3a. The receiver already exists and is deployed

Apps Script accepts two reporting kinds. Both write to an `error_log` tab and
both are already tested. Do not change this endpoint's shape.

```
POST https://script.google.com/macros/s/AKfycbwWJiuuZ5rqyPyEVd71svw-ggqW_kzjyXVl-7hE2lo8hPcgbAdkLjLl7hvmciTV3LtN/exec
content-type: application/json

{ "kind": "payment-mail",
  "fields": {
    "order_id": "EK-PDF-1234",
    "email": "buyer@example.com",
    "email_status": "unavailable",
    "amount": 49,
    "currency": "INR",
    "product": "Complete Hindi PDF Bundle",
    "detail": "Resend 403: domain not verified"
  } }
```

Answer: `{"ok":true,"highlighted":true}`

**First, verify this endpoint is alive before wiring anything to it.** Open it
in a browser:

```
https://script.google.com/macros/s/AKfycbwWJiuuZ5rqyPyEVd71svw-ggqW_kzjyXVl-7hE2lo8hPcgbAdkLjLl7hvmciTV3LtN/exec
```

- JSON back → alive, continue.
- Google's "Page not found" → **stop**. That deployment is not the one bound to
  the EkGuru DB sheet. Tell the owner; do not guess a replacement URL.

#### 3b. Add this helper to the Worker

```javascript
const EK_EXEC = "https://script.google.com/macros/s/AKfycbwWJiuuZ5rqyPyEVd71svw-ggqW_kzjyXVl-7hE2lo8hPcgbAdkLjLl7hvmciTV3LtN/exec";

/**
 * Report a paid-order failure to the owner's sheet.
 * MUST NEVER THROW: a reporter that crashes must not become a second outage.
 * MUST NOT BLOCK the visitor: a slow Apps Script must not delay the receipt.
 */
async function reportPaidMail(payload, ctx) {
  try {
    const p = fetch(EK_EXEC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "payment-mail", fields: payload })
    }).catch(err => console.error("[EkGuru] report failed", err));
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
    else await p;
  } catch (err) {
    console.error("[EkGuru] report threw", err);
  }
}
```

`ctx.waitUntil` matters: the buyer must not wait for Google.

#### 3c. Call it at all three failure points

**D1 insert fails** — the worst case, money taken and no record:

```javascript
try {
  await env.DB.prepare(
    "INSERT INTO ekguru_pdf_orders (order_id,email,amount,currency,product,status) VALUES (?,?,?,?,?,?)"
  ).bind(orderId, email, amountMinor, currency, productId, "paid").run();
} catch (err) {
  await reportPaidMail({
    order_id: orderId, email, amount: amountMinor, currency,
    product: productId, email_status: "no-record",
    detail: "D1 insert failed: " + String(err && err.message || err)
  }, ctx);
  return json({ ok: false, error: "order could not be recorded" }, 500);
}
```

**Resend refuses** — buyer paid, mail never went:

```javascript
let emailStatus = "unavailable";
try {
  const r = await fetch("https://api.resend.com/emails", { /* … */ });
  if (r.ok) emailStatus = "sent";
  else {
    const body = await r.text();
    await reportPaidMail({
      order_id: orderId, email, amount: amountMinor, currency, product: productId,
      email_status: "unavailable",
      detail: "Resend " + r.status + ": " + body.slice(0, 300)
    }, ctx);
  }
} catch (err) {
  await reportPaidMail({
    order_id: orderId, email, amount: amountMinor, currency, product: productId,
    email_status: "unavailable",
    detail: "Resend threw: " + String(err && err.message || err)
  }, ctx);
}
```

**`emailStatus` missing from the response** — the silent one:

```javascript
if (!emailStatus) {
  await reportPaidMail({
    order_id: orderId, email, amount: amountMinor, currency, product: productId,
    email_status: "unknown",
    detail: "no emailStatus produced — response shape may have changed"
  }, ctx);
}
```

#### 3d. Also report Worker crashes

Wrap the top-level handler so an unhandled throw also lands in the sheet:

```javascript
export default {
  async fetch(req, env, ctx) {
    try {
      return await handle(req, env, ctx);
    } catch (err) {
      await reportPaidMail({
        order_id: "", email: "", email_status: "worker-crash",
        detail: String(err && err.stack || err).slice(0, 500)
      }, ctx);
      return json({ ok: false, error: "temporarily_unavailable" }, 500);
    }
  }
};
```

### 4. What the owner will see

`error_log` tab in the EkGuru DB sheet. Columns:

`logged_at | level | area | what_failed | reference | visitor_page | error_text | detail`

Every **paid-order** row has `level = PAYMENT` and is painted **deep red with
bold white text** by `ekHighlightPayments()`. Every other row stays plain. So
red = "a customer paid and something went wrong", and nothing else is red.

He can run `ekPaymentMailSummary()` in the Apps Script editor to get:

```
=== PAID-ORDER MAIL ===
  rows recorded:     3
  buyers affected:   2
  ACTION REQUIRED — these people paid and may have no book:
   2026-12-13 19:30 IST  EK-PDF-8841  {"email_status":"unavailable", …}
```

### 5. How to verify your work — do all four

1. **Endpoint alive.** Open the `/exec` URL in a browser. JSON, not HTML.
2. **Report lands.** From the Worker:
   ```
   curl -X POST "$EK_EXEC" -H "content-type: application/json" \
     -d '{"kind":"payment-mail","fields":{"order_id":"EK-PDF-WORKERTEST","email_status":"unavailable","amount":49,"currency":"INR","detail":"worker wiring test"}}'
   ```
   Then the owner checks `error_log` for a red `EK-PDF-WORKERTEST` row.
3. **Report never blocks.** Time the checkout with the `/exec` URL temporarily
   pointed at `https://httpstat.us/200?sleep=10000`. The receipt must appear at
   the same speed as before. If it stalls, `ctx.waitUntil` is not wired.
4. **Failure really reports.** Temporarily set an invalid `RESEND_API_KEY`,
   run one test order, confirm a red row appears, then restore the key.

### 6. What NOT to do

- Do not add a fourth route. `shop.js` calls three.
- Do not change `amountMinor` semantics — it is **minor units** (paise/cents),
  so ₹49 is `4900`.
- Do not re-price in the Worker. The page sends `amountMinor` and re-checks it.
- Do not put `ekguru.shop` behind Cloudflare. It is GitHub Pages.
- Do not add auth to the reporting endpoint. A visitor reporting "the buy button
  did nothing" is exactly the signal wanted, and the payload is redacted and
  can only ever write to `error_log`.
- Do not delete rows from `error_log`. It is append-only and self-caps at 2000.

### 7. Report back

When finished, reply with:

1. Which of the three failure points you wired, and the code you added.
2. The four verification results from §5, with the actual output.
3. Anything in this brief you found to be **wrong**. Say so plainly — the
   brief was written from the repository and the owner's description, not from
   the Worker's source, so it may be misinformed about your internals.

## THE PROMPT ENDS HERE
