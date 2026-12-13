# Payment mail → error_log (Cloudflare Worker side)

The owner's words: *"jo email ka payment ke baad ka hai uska highlight hokr
aana chiye"*. This is the Worker half of that. Without it the sheet only sees
failures that happen **inside Apps Script** — and a paid-order mail failure
happens in Cloudflare + Resend, which Apps Script cannot see at all.

Everything on the Apps Script side is already deployed and tested. The Worker
only has to **tell it**.

---

## Where the failure can actually happen

```
Visitor pays
   ↓
checkout.ekguru.shop        ← Cloudflare Worker
   ↓ writes row
D1: ekguru-pdf-orders       ← database 4533e931-dd2d-4f35-911b-3f6555a0ae3f
   ↓ calls
Resend                      ← sends the download link mail
   ↓ answer to page
{ emailStatus: "sent" | "unavailable" }
   ↓
books/shop.js line 363      ← shows the buyer what happened
```

Three distinct breakages, and only the third is visible to the buyer:

| # | What broke | Buyer sees | Sheet gets |
|---|---|---|---|
| 1 | D1 write failed | error page | **nothing** ← worst |
| 2 | Resend refused | "we'll email you" | **nothing** |
| 3 | `emailStatus` never returned | "download below" | nothing |

All three must reach `error_log`.

---

## The one function to add to the Worker

Paste near the top of the Worker, after your constants.

```javascript
const EK_EXEC = "https://script.google.com/macros/s/AKfycbwWJiuuZ5rqyPyEVd71svw-ggqW_kzjyXVl-7hE2lo8hPcgbAdkLjLl7hvmciTV3LtN/exec";

/**
 * Tell the Apps Script sheet that a PAID order's mail is broken.
 * Never throws — reporting a failure must not become a second failure.
 */
async function reportPaidMail(env, payload) {
  try {
    await fetch(EK_EXEC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      // Apps Script needs this to treat it as a simple request, not a preflight
      body: JSON.stringify({ kind: "payment-mail", fields: payload })
    });
  } catch (err) {
    // Last resort only: this must be visible in `wrangler tail`
    console.error("[EkGuru] could not report paid-mail failure", err);
  }
}
```

---

## Where to call it

### 1. D1 write failed (the money-with-no-record case)

```javascript
try {
  await env.DB.prepare(
    "INSERT INTO ekguru_pdf_orders (order_id, email, amount, currency, status) VALUES (?,?,?,?,?)"
  ).bind(orderId, email, amount, currency, "paid").run();
} catch (err) {
  await reportPaidMail(env, {
    order_id: orderId,
    email,
    amount,
    currency,
    email_status: "no-record",
    detail: "D1 insert failed: " + String(err && err.message ? err.message : err)
  });
  // Do NOT return success. The buyer paid; the page must tell them to contact you.
  return json({ ok: false, error: "order could not be recorded" }, 500);
}
```

### 2. Resend refused

```javascript
let emailStatus = "unavailable";
try {
  const r = await fetch("https://api.resend.com/emails", { /* … */ });
  if (r.ok) {
    emailStatus = "sent";
  } else {
    const body = await r.text();
    await reportPaidMail(env, {
      order_id: orderId,
      email,
      amount,
      currency,
      product: productTitle,
      email_status: "unavailable",
      detail: "Resend " + r.status + ": " + body.slice(0, 300)
    });
  }
} catch (err) {
  await reportPaidMail(env, {
    order_id: orderId,
    email,
    amount,
    currency,
    product: productTitle,
    email_status: "unavailable",
    detail: "Resend threw: " + String(err && err.message ? err.message : err)
  });
}
```

### 3. `emailStatus` missing from the answer

If the response shape ever changes and `emailStatus` stops being set, the buyer
reads "we'll email you" and no mail exists. Report it:

```javascript
if (!emailStatus) {
  await reportPaidMail(env, {
    order_id: orderId, email, amount, currency, product: productTitle,
    email_status: "unknown",
    detail: "no emailStatus was produced — response shape may have changed"
  });
}
```

---

## A test you can run right now, with no Worker changes

Confirm the sheet receives payment reports before you wire anything:

```bash
curl -L -X POST \
  "https://script.google.com/macros/s/AKfycbwWJiuuZ5rqyPyEVd71svw-ggqW_kzjyXVl-7hE2lo8hPcgbAdkLjLl7hvmciTV3LtN/exec" \
  -H "content-type: application/json" \
  -d '{"kind":"payment-mail","fields":{"order_id":"EK-PDF-TEST-1","email":"test@example.com","email_status":"unavailable","amount":49,"currency":"INR","detail":"manual test of the paid-mail channel"}}'
```

Expected: `{"ok":true,"highlighted":true}`

Then in the sheet → `error_log` a red bold row appears, and running
`ekHighlightPayments` from the editor keeps it red.

---

## Reading it later

In the Apps Script editor, run:

```javascript
ekPaymentMailSummary()
```

Output:

```
=== PAID-ORDER MAIL ===
  rows recorded:     3
  buyers affected:   2

  ACTION REQUIRED — these people paid and may have no book:
   2026-12-13 19:30:00 IST  EK-PDF-8841  {"order_id":"EK-PDF-8841", …}
   2026-12-13 19:30:00 IST  EK-PDF-8842  {"order_id":"EK-PDF-8842", …}
```

Run `ekHighlightPayments()` whenever you have added rows by hand or via curl —
it repaints every `PAYMENT` row red and every other row plain, and it is safe
to run repeatedly.

---

## What this does NOT do

It does not fix Resend, and it does not resend the mail. It makes the failure
**impossible to miss**, which is what was asked for. Once a row is red in the
sheet the owner can send that buyer the Drive link by hand — that is a
seconds-long action, and it is the only thing that turns a lost sale back into
a sale.

Automatic resend would need a Resend API key inside Apps Script. That is
deliberately not done: it puts a mail-provider credential in a second place and
duplicates the Worker's job. If you want it later, say so and it can be added
with a kill switch.
