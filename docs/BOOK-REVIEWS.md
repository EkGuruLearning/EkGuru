# Book reviews — how a review reaches a product page

A review can only be written by someone who paid. That is enforced in the
server, not just hidden in the browser, and this page is the whole path a
review takes.

## The short version

1. Buyer pays → the Worker reports the sale to Apps Script **before** it
   writes to D1 → `ekRecordPaidOrder_` writes a row to **`paid_orders`**.
2. Months later they open the book page and fill the review form with the
   **order number** from their receipt.
3. Apps Script checks that number against `paid_orders`. No row → no review.
   Wrong book → refused.
4. The review lands in **`book_reviews_pending`**. Nothing is public yet.
5. You read it. If you publish it, copy the row into **`reviews_pending`**
   with `status = live` and the same `product` id.
6. The page reads `reviews_pending` and shows it. The browser never
   publishes anything.

Step 5 is deliberate. A form that publishes on submit is a form anyone can
spam, and a fake review is a legal problem (Google's review spam policy, the
UK DMCC Act 2024), not just a bad look.

## One-time setup (5 minutes)

1. Paste `apps-script/Code-fixed-combined.gs` into the Apps Script project
   bound to the EkGuru DB sheet. **Save.**
2. In the editor, choose the function **`ekSetupBookReviews`** and **Run**.
   It creates `book_reviews_pending`, adds the `product` column to
   `reviews_pending`, and creates `paid_orders` if it is missing. It is safe
   to run again.
3. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.**
   Editing the existing deployment keeps the URL the same. A new deployment
   mints a new URL and every form on the site stops working.
4. Confirm: open `/books/08/?reviews=debug` and check the line
   `feed url … answered: yes`.

The site picks the deployed version up. No rebuild is needed for this part.

## Adding a book review by hand

Same rule as the tutors tab — you can add a row yourself, and it must be a
review a real buyer actually wrote.

Open **`reviews_pending`** and add one row:

| column | what goes in it |
|---|---|
| `product` | the book id: `01` … `10`, `306-01` … `306-06`, or `bundle` |
| `reviewer_name` | the first name the buyer gave |
| `lesson_date` | the date they wrote it, `YYYY-MM-DD` |
| `stars` | 1–5, whole numbers only |
| `text` | what they wrote — do not rewrite it |
| `status` | `live` publishes it. Anything else keeps it hidden. |

Leave `tutor_id` empty for a book row. The site sorts tutor rows and book
rows apart by which of the two is filled.

**Never invent a review.** If you need something on the page before the
first real one arrives, the honest state ("No reviews yet", with a link to
the contact form) converts better than a lie and cannot be taken down for
lying.

## Where the pieces live

| piece | file |
|---|---|
| gate + ledger writer | `apps-script/Code-fixed-combined.gs` — `intakeBookReviewGate_`, `ekAppendPaidOrder_` |
| one-time setup | `apps-script/Code-fixed-combined.gs` — `ekSetupBookReviews` |
| form behaviour | `books/shop.js` — the `rv-form` block at the end |
| painting reviews onto the page | `js/reviews.js` — `applyProducts`, `paintProducts` |
| product page markup | `tools/build-book-pages.py` |
| tests | `tests/regression/test-book-review-form.mjs`, `test-book-product-reviews.mjs` |

## What a buyer sees when it goes wrong

| situation | message |
|---|---|
| order number typed wrong | "that does not look like an order number — it is on your receipt and in your email" |
| order exists, different book | "that order is for a different book, so this review was not saved" |
| order not in the ledger | "we could not find that order, so the review was not saved" |
| ledger unreadable | "we could not verify that order just now, so the review was not saved" |

Every one of those refuses the write. A gate that fails open is not a gate.

## Checking it works

```
node tests/regression/test-book-review-form.mjs
```

Seven tests: the form is hidden until asked for, the receipt link fills the
order number in, a mangled paste still matches, an unverified review never
leaves the browser, a two-word review is refused, the server gate reads the
ledger, and a paid order is written somewhere a human can read.
