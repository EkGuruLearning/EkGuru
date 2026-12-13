# D1 safety net — Worker ke liye brief

Paste-ready. Delegate karo ya khud karo. Har section independent hai.

---

## Problem

Aaj ka flow:

```
buyer pays  →  Worker  →  D1 INSERT order  →  D1 UPDATE status='paid'
                                          →  Resend mail
                                          →  download link
```

Teen jagah **D1** par poora bharosa hai:

1. **D1 full** (`D1_ERROR: database or disk is full`) → naya order INSERT hi
   nahi hota → **paisa kat jata hai, order ka koi record nahi, PDF nahi
   jaata**. Buyer refund maangta hai, owner ko pata bhi nahi chalta.
2. **D1 down/outage** → wahi.
3. **D1 me row hai par UPDATE fail** → `docs/WORKER-HANDOFF-CORRECTED.md` §1
   me already likha hai, aur receiver `no-record` report se handle karta hai.
   **Yeh kaam ho gaya hai.** Uske aage ki baat neeche.

**Sach yeh hai:** D1 ka storage free tier 5 GB hai aur yeh books list
(`pdf_orders`) usse bharne wali nahi hai — har row kuch hundred bytes. Toh
"D1 full" practically **tabhi** hota hai jab:
- koi bug loop me rows likhta rahe, ya
- plan downgrade ho, ya
- D1 bilkul naya account limit pe ho

**Phir bhi** — buyer paisa de raha hai. "Practically nahi hota" kaafi jawab
nahi hai. **Teen-layer safety chahiye.**

---

## Layer 1 — Sheet me pehle likho (D1 se PEHLE)

**Sabse zaroori change.** Aaj D1 pehla likhne wala hai. Usko **doosra** karo.

```
buyer pays  →  Worker
             ├─ 1. Sheet me bhejo (fire-and-forget, await nahi)
             ├─ 2. D1 me likho
             ├─ 3. Resend mail
             └─ 4. Download link banao (D1 token, ya signed fallback)
```

**Kyun pehle Sheet:** Sheet kabhi "full" nahi hoti (Google 10 million cells
deta hai). Agar D1 mar jaye, Sheet me **already** woh order hai — owner use
dekh kar manually PDF bhej sakta hai.

### Code — `reportPaidOrder` (naya function)

`docs/WORKER-HANDOFF-CORRECTED.md` §3 wala reporter use karo, par **naya kind**
aur **paid hone se PEHLE** call karo:

```javascript
/* Called the moment the gateway confirms payment, BEFORE the D1 write.
   `ctx.waitUntil` so it never delays the buyer's redirect, and a failure
   here never blocks the download link. */
async function recordPaidOrder(order, ctx) {
  const payload = {
    order_id:  order.id,
    email:     order.email,
    amount:    order.amountMinor,        // minor units, receiver renders "INR 49.00 (minor 4900)"
    currency:  order.currency,
    product:   order.productTitle,
    gateway:   order.gateway,            // razorpay | cashfree
    provider:  order.providerId,         // gateway's own id, for a manual refund
    status:    "paid-awaiting-d1",
    detail:    "payment verified; recorded here before the D1 write",
  };

  ctx.waitUntil(
    fetch(EK_EXEC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "paid-order", secret: EK_REPORT_SECRET, fields: payload }),
    }).catch(() => {})          // never surface this to the buyer
  );
}
```

**Call site** — webhook handler me, verification ke turant baad, D1 se pehle.

---

## Layer 2 — D1 write fail ho to buyer ko PDF DO

Aaj agar D1 `UPDATE` fail hota hai, worker error deta hai aur buyer ko kuch
nahi milta. **Ghalat.** Buyer ne paisa diya hai.

Aaj ka download route: D1 se `token` padhta hai, phir `/download/<order>/<book>/<sig>`.

Naya: **signed URL fallback** — D1 ki zaroorat hi nahi, sirf `HMAC(order_id + book_id, DOWNLOAD_SECRET)`.

```javascript
/* Same signature the download route already verifies — no D1 read.
   Used when the order row is missing, so a buyer who paid still gets
   their file even if the database never recorded the sale. */
async function signedFallbackLinks(orderId, books, env) {
  const enc = new TextEncoder();
  return Promise.all(books.map(async book => {
    const sig = await hmacSha256Hex(env.DOWNLOAD_SECRET,
      `${orderId}/${book.id}`);          // exact string the route verifies
    return {
      title: book.title,
      url: `${env.SITE_ORIGIN}/download/${orderId}/${book.id}/${sig}`,
    };
  }));
}
```

**Wiring** — `resendPaidMail` / receipt builder me:

```javascript
let downloads;
try {
  downloads = await paidDownloadsFromD1(orderId, env);
} catch (e) {
  downloads = await signedFallbackLinks(orderId, booksFor(order), env);
  await reportPaidMail({
    order_id: orderId, email: order.email, email_status: "sent",
    charged_amount: order.amountMinor, charged_currency: order.currency,
    product: order.productTitle,
    detail: `D1 read failed (${e.message}); used the signed fallback so the buyer still got the file`,
  }, ctx);
}
```

**Zaroori:** `DOWNLOAD_SECRET` rotate mat karo jab tak purane orders pending
hain — warna fallback links bhi expire ho jayenge. 7 din ka window hai,
`links valid for 7 days` page pe likha hai.

---

## Layer 3 — D1 full ho to alert, aur naye writes rok do

D1 `INSERT` fail ho to **retry mat karo** (full DB pe retry sirf sasta nahi
hota). Bajaye:

```javascript
async function writeOrder(order, env, ctx) {
  try {
    await env.DB.prepare(`INSERT INTO pdf_orders (...) VALUES (...)`).bind(...).run();
    return { ok: true };
  } catch (e) {
    const full = /D1_ERROR|disk is full|database is full/i.test(String(e));
    ctx.waitUntil(reportPaidMail({
      order_id: order.id, email: order.email,
      charged_amount: order.amountMinor, charged_currency: order.currency,
      product: order.productTitle,
      email_status: full ? "no-record" : "worker-crash",
      detail: full
        ? `D1 FULL: INSERT rejected. Payment is real, the row is not. Send the book by hand. ${e.message}`
        : `D1 INSERT failed: ${e.message}`,
    }, ctx));
    return { ok: false, reason: full ? "storage" : "database", error: e };
  }
}
```

**Aur buyer ko message** — receipt page pe, `docs/WORKER-HANDOFF-CORRECTED.md`
§5 ke status list me ek naya word jodo:

| `emailStatus` | Receipt page pe text |
|---|---|
| `queued` (naya) | "Payment received. Your download link is being prepared — it will also arrive by email within a few minutes." |

Yeh **jhooth nahi** hai: Layer 1 ne Sheet me record kar diya, Layer 2 ne
signed link bana diya, aur owner ko red row mil gayi. Buyer ko bas thoda
intezaar.

---

## Layer 4 — D1 ke andar safety (optional par sasta)

`wrangler d1 execute` se ek baar:

```sql
-- a paid order that never got a mail is the expensive failure; make it
-- impossible to lose the email address
ALTER TABLE pdf_orders ADD COLUMN emailed_at TEXT;

-- find the ones that need a human, one query
CREATE INDEX IF NOT EXISTS idx_pdf_orders_needs_action
  ON pdf_orders (status, emailed_at)
  WHERE status = 'paid' AND emailed_at IS NULL;
```

Phir worker ke `/health` route pe ek line:

```javascript
const stuck = await env.DB.prepare(
  `SELECT COUNT(*) AS n FROM pdf_orders
   WHERE status = 'paid' AND emailed_at IS NULL
     AND created_at < datetime('now', '-1 hour')`
).first();
// stuck.n > 0 -> reportPaidMail one summary row, koī
```

**Cost:** ek index, ek column. **Fayda:** koi paid order chup-chaap gum
nahi hota.

---

## Test — deploy se pehle

`wrangler dev` me:

```bash
# 1. D1 ko jaan-boojh ke tod do
wrangler d1 execute ekguru-pdf-orders --command \
  "CREATE TRIGGER block_insert BEFORE INSERT ON pdf_orders BEGIN SELECT RAISE(ABORT,'simulated disk full'); END;"

# 2. ek test checkout karo
# 3. yeh check karo:
#    - [ ] Sheet me ek red row aayi (kind paid-order, status no-record)
#    - [ ] Buyer ko download link mila (signed fallback)
#    - [ ] Resend mail gaya
#    - [ ] Buyer ko receipt page pe "being prepared" message dikha
#    - [ ] Worker crash nahi hua (health 200)

# 4. trigger hatao
wrangler d1 execute ekguru-pdf-orders --command "DROP TRIGGER block_insert;"
```

Agar **saare paanch** tick ho gaye, D1 mar bhi jaye to buyer ko PDF milega.

---

## Kya NAHI karna

- **D1 ko replace mat karo.** D1 tumhara order ledger hai — usko hata ke
  sirf Sheet rakhna galat hai (Sheet concurrent writes pe race karti hai,
  aur `pdf_orders` UUID/token ke liye SQL chahiye).
- **`INSERT` ko `INSERT OR REPLACE` mat banao.** Woh silent data loss hai.
- **`DOWNLOAD_SECRET` mat badlo** jab tak purane orders pending hain.
- **`ctx.waitUntil` hatao mat** — `await` karne se buyer ko 2–3 second extra
  intezaar hota hai, aur Sheet down ho to checkout hi fail ho jata hai.

---

## Checklist — Worker pe apply karne ke baad

- [ ] `recordPaidOrder` webhook se **pehle** chalta hai (D1 se pehle)
- [ ] D1 read fail hone par `signedFallbackLinks` chalta hai
- [ ] D1 full hone par `no-record` report jaati hai, retry nahi
- [ ] Receipt page pe `queued` status ka text hai
- [ ] `emailed_at` column aur index bana hua hai
- [ ] `/health` stuck orders count deta hai
- [ ] Upar ka trigger test pass hua (paanch ticks)
