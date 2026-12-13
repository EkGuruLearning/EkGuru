# EkGuru — Worker handoff, corrected against the real Worker

**Supersedes `WORKER-HANDOFF-PROMPT.md`.** That version was written from
`books/shop.js` and the owner's description, because the Worker source was not
available to this session. An agent with Cloudflare access then read the real
Worker and found seven places where the brief was wrong. This file is that
brief with the corrections folded in.

Read §0 first. It explains why the last attempt failed, and it is not a code
problem.

---

## 0. Why the previous attempt failed: a stale deployment

The receiving agent got this from `/exec`:

```json
{ "ok": true, "unified": "2.2.0" }
```

and this when it posted a report:

```json
{ "ok": false, "error": "unknown kind" }
```

Two facts settle it:

1. The repository's health handler returns **five** keys — `ok`, `unified`,
   `at`, `feed`, `intake`. Only two came back, so the code answering the URL is
   **not** the code in this repository.
2. `"unknown kind"` is thrown at the end of `intakePost_`, which means
   `kind: "payment-mail"` fell all the way through — the handler that catches
   it did not exist in the deployed build.

**The paste was never deployed.** In Apps Script, saving the editor is not
publishing. `/exec` is a frozen snapshot taken at deploy time. Editing the code
changes nothing until a **new version** is deployed onto the **same**
deployment id.

That is the whole reason the receiver "did not work". It was never there.

### The fix, in order — this is the owner's job, not the agent's

1. Sheet → **Extensions → Apps Script**.
2. Select all in `Code.gs`, paste the current `apps-script/Code-fixed-combined.gs`,
   **Save** (`Ctrl+S`).
3. **Deploy → Manage deployments →** the existing deployment → **pencil (edit)**
   → **Version: New version** → **Deploy**.
   *Not* "New deployment" — that mints a new URL and the site keeps talking to
   the old one.
4. Open the `/exec` URL in a browser. It must now answer:

```json
{ "ok": true, "unified": "2.3.0", "build": "2026-12-13T20:30+05:30",
  "accepts_payment_mail": true, "accepts_problem": true, "at": "…",
  "feed": { … }, "intake": { … } }
```

`unified` **must** read `2.3.0`. `2.2.0` means step 3 did not take. This check
is now in the app so nobody has to guess again.

Only after that is true does any Worker work make sense.

---

## 1. The corrected facts about the real Worker

These replace the wrong assumptions in the first brief.

| The first brief said | The real Worker does | What the agent must do |
|---|---|---|
| table `ekguru_pdf_orders` | `pdf_orders` | use `pdf_orders` |
| INSERT after payment | INSERT **before** payment, UPDATE after verification | hook the **UPDATE**, not an insert |
| order id `EK-PDF-…` | UUID | pass the UUID through unchanged |
| public Drive links | **private signed download URLs** | never replace them; never log a signed URL |
| email status `sent`/`unavailable` | `sent`, `pending`, `unavailable` | treat `pending` as *not yet failed* |
| 3 routes | health, webhooks, downloads too | add no new route; reports go out, not in |
| price trusted from page | **server-side price verification** | keep it; never re-price from the report |

Three things the brief called "not implemented" are in fact **already correct
and must be preserved**: signed downloads, server-side pricing verification, and
automatic email retries. The first brief would have had an agent rip them out.

---

## 2. The one job

Report these eight failures to the owner's sheet. Nothing else.

| # | Failure | Why it matters |
|---|---|---|
| 1 | verified payment, then D1 `UPDATE` fails | money taken, order unmarked |
| 2 | Resend API rejects | buyer paid, no mail |
| 3 | email configuration failure (missing key, unverified domain) | same, and permanent until seen |
| 4 | email status missing from the response | the silent one |
| 5 | email **retry** exhausted | the automatic retry already exists — report when it gives up |
| 6 | paid webhook arrives with no matching order | a payment with no record |
| 7 | unexpected Worker crash | otherwise invisible |
| 8 | reporting to the sheet itself failed | so the owner knows the channel is down |

Number 8 matters most: a reporter that silently fails is worse than none.

---

## 3. The reporter

```javascript
const EK_EXEC = "https://script.google.com/macros/s/AKfycbwWJiuuZ5rqyPyEVd71svw-ggqW_kzjyXVl-7hE2lo8hPcgbAdkLjLl7hvmciTV3LtN/exec";

async function reportPaidMail(payload, ctx) {
  const send = fetch(EK_EXEC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "payment-mail", fields: payload })
  })
    .then(r => r.json().catch(() => ({ ok: false })))
    .then(out => {
      // Failure #8: the channel itself is broken. Say so, once, on stderr.
      if (!out || out.ok !== true) {
        console.error("[EkGuru] report rejected by the sheet:", JSON.stringify(out));
      }
      return out;
    })
    .catch(err => { console.error("[EkGuru] report failed", err); });

  // Never delay a buyer. The receipt must not wait on Google.
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(send);
  else send;
}
```

**`ctx.waitUntil` is mandatory.** Verified test: temporarily point `EK_EXEC` at
a 10-second endpoint and time a checkout. If the receipt slows by 10 seconds,
`waitUntil` is not wired.

**Never include a signed download URL in a report.** They are time-limited
capability links; writing one into a sheet hands it to anyone who can read the
sheet. Report the order id instead — the Worker can regenerate the link.

---

## 4. The payload — only these fields

```javascript
await reportPaidMail({
  order_id: orderId,              // UUID, never the signed URL
  email: buyerEmail,
  email_status: "unavailable",    // sent | pending | unavailable | unknown
  amount: amountMinor,            // integer, minor units (₹49 -> 4900)
  currency: "INR",
  product: productId,
  detail: "Resend 403: domain not verified"   // <= 300 chars, no secrets
}, ctx);
```

`email_status` values and what they mean to the owner:

| value | sheet wording | should it be red? |
|---|---|---|
| `sent` | recorded, verify it arrived | no |
| `pending` | retry in flight — not a failure yet | no |
| `unavailable` | **could not be sent** | **yes** |
| `unknown` | **page got no emailStatus** | **yes** |
| `worker-crash` | Worker crashed while handling a paid order | **yes** |
| `no-record` | **paid but the order row was not updated** | **yes** |

The receiver maps these to row text itself, so the Worker only has to send the
raw status.

---

## 5. Hook points, in the real architecture

```javascript
// 1 + 6. The UPDATE after a verified payment is where a paid order can vanish.
const { success } = await env.DB.prepare(
  "UPDATE pdf_orders SET status = 'paid', paid_at = ? WHERE id = ? AND status != 'paid'"
).bind(now, orderId).run();

if (!success) {
  await reportPaidMail({
    order_id: orderId, email, email_status: "no-record",
    amount: amountMinor, currency, product: productId,
    detail: "D1 UPDATE affected 0 rows after a verified payment"
  }, ctx);
}

// 2 + 3 + 4. Mail leg.
let emailStatus = "unavailable";
try {
  const r = await fetch("https://api.resend.com/emails", { /* … */ });
  if (r.ok) emailStatus = "sent";
  else {
    const body = await r.text();
    await reportPaidMail({
      order_id: orderId, email, email_status: "unavailable",
      amount: amountMinor, currency, product: productId,
      detail: "Resend " + r.status + ": " + body.slice(0, 300)
    }, ctx);
  }
} catch (err) {
  await reportPaidMail({
    order_id: orderId, email, email_status: "unavailable",
    amount: amountMinor, currency, product: productId,
    detail: "Resend threw: " + String(err && err.message || err)
  }, ctx);
}

// 5. The automatic retry already exists. Report only when it gives up.
if (retriesExhausted) {
  await reportPaidMail({
    order_id: orderId, email, email_status: "unavailable",
    amount: amountMinor, currency, product: productId,
    detail: "automatic email retry exhausted after N attempts"
  }, ctx);
}

// 7. Top-level crash guard.
export default {
  async fetch(req, env, ctx) {
    try { return await handle(req, env, ctx); }
    catch (err) {
      await reportPaidMail({
        order_id: "", email: "", email_status: "worker-crash",
        detail: String(err && err.stack || err).slice(0, 300)
      }, ctx);
      return json({ ok: false, error: "temporarily_unavailable" }, 500);
    }
  }
};
```

---

## 6. Verification — all five, in this order

1. **The receiver is real.** `/exec` answers `unified: "2.3.0"` with
   `accepts_payment_mail: true`. Anything else: stop, the deployment is stale.
2. **A report lands.** Post one by hand; a red `PAYMENT` row appears in
   `error_log` within a minute.
3. **The channel cannot be spoofed into breaking the sheet.** Post a report with
   a 5,000-character `detail` and confirm it is truncated, not rejected.
4. **Reporting never blocks.** Point `EK_EXEC` at a 10-second endpoint; the
   receipt must appear at unchanged speed.
5. **A real failure reports.** Use a Resend key that is deliberately wrong in a
   **staging** Worker with its own `EK_EXEC`, run one test order, confirm the red
   row, restore. Never invalidate the production Resend key to test this.

If test 2 is blocked by Cloudflare rate limiting, wait for the window to clear
rather than retrying in a loop — repeated 429s extend the block.

---

## 7. The separate deployment problem the agent found

The agent reported two Worker versions: production listed as **9 December**,
with a **13 December** build (Swar, Vyanjan, Classic 16 book changes) uploaded
but not active.

**This is the same class of bug as §0** — built, not deployed. It is unrelated
to error reporting, so keep it as a separate change with its own verification:
confirm the 13 December build is the one serving `checkout.ekguru.shop`, and
confirm `/catalog` returns the new products before announcing anything.

Do not bundle the two. If the shop breaks after a combined deploy, nobody will
know which change did it.

---

## 8. Report back

1. Which of the eight failures are wired, with the code.
2. The five verification results from §6, with actual output.
3. Confirmation that signed downloads, server-side pricing and the existing
   email retries are still intact.
4. Anything in **this** brief that is still wrong. The first brief had seven
   errors; assume this one has some too, and say so plainly.
