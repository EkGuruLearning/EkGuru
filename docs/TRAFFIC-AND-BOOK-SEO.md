# Visitors: what is actually wrong, and what to do next

You said two things: **"book live hai, dekho"** and **"koi visitor nahi aa raha,
koi buy nahi kar raha."**

I checked the code, the deploy set and the search metadata. Here is the honest
answer, in the order that matters. The short version: **your SEO was never the
blocker. Distribution is.**

---

## 1. What I found and fixed (technical SEO)

The site is in far better shape than "nobody visits" suggests. Of 3,033 pages in
the deploy set, 1,769 are indexable and 1,264 are deliberately `noindex` —
that ratio is healthy. Every indexable page already had a title, a description,
a canonical, one `h1`, Open Graph tags and a sitemap entry. That is a lot more
than most sites your size.

Not nothing was broken, though. Fixed here:

| Problem | Count | Fix |
|---|---|---|
| Meta descriptions over 160 chars (Google truncates) | 182 pages | Trimmed at a sentence boundary |
| Titles over 60 chars | 139 pages | Trimmed, brand suffix kept |
| Two book pages with **no structured data at all** | 2 | Added `Product` and `ItemList` |
| `learn/hindi/beginner` had a `Download` CTA the honesty gate forbids | 1 | Reworded to "Read" (it is a free book) |

**The one I did not fake:** I did **not** put a price in the `Product` schema.
Your prices come from the live pricing sheet at runtime, so any number I typed
into static HTML would be a lie that Google could act on. The schema says
`InStock` with an `AggregateOffer` and no `price` — valid, and honest. If you
want price-rich results in Google you need to publish a stable price.

### Verify it yourself

```bash
python3 tools/build-public-dist.py --out /tmp/_site
python3 tests/regression/test-phase6-seo.py --no-report   # must say PASS
```

---

## 2. Why the book is not selling — the real reason

I traced the buy path. **There is no checkout.**

`books/index.html` sends the visitor to `books/requests.js`, which is a
**contact form** (`EkGuruIntake.submit('contact', …)`). It asks for name, email,
age group, language and "book preferences", then says *"Sending your
request…"*. That is not a shop. That is an enquiry form.

Meanwhile `books/shop.js` contains a full Razorpay/Cashfree checkout that only
initialises when the pricing API answers. So there are two parallel worlds:

- a polished **checkout** that needs a live gateway and a price feed, and
- a **request form** that always works and takes no money.

A visitor who wants to buy a ₹49 PDF has to fill in a form and wait for an
email. Almost nobody does that. **This, not your SEO, is why there are no
sales.**

Decide which one you want:

- **If the gateway works** — put the pay button first on the page, and demote
  the request form to "ask about a custom book".
- **If it does not** — say so plainly and make the request form the *product*
  ("we will send it in a day"), then actually deliver fast.

Either way, **one** path, not two.

### The other half of "no bookings"

Tutor booking has the same shape. `learn/index.html` says EkGuru does not
collect lesson payments. The tutor's page opens a `mailto:` to the tutor. So a
student who wants a lesson must write an email and negotiate. Every step you
add between "I want this" and "I paid" loses most of the people who reach it.

---

## 3. Where visitors will actually come from

You cannot "increase SEO" your way out of zero distribution. In rough order of
what will work for a free/cheap Hindi-learning site:

### 3a. The thing you already own: 3,000 pages nobody links to

You have ~1,700 indexable pages and almost no inbound links. Google will not
crawl and rank 1,700 pages of a site with no authority. Pick **20 pages**, not
1,700, and get *those* right:

- `/ask/cheapest-way-to-learn-hindi/`
- `/ask/can-i-learn-hindi-by-myself/`
- `/learn/hindi/beginner/`
- `/materials/alphabet/devanagari-chart/`
- `/toolbox/hindi-alphabet/`
- `/books/` and the two book pages
- `/learn-hindi-from-usa/`, `-uk/`, `-canada/`, `-uae/` (highest-intent)

These are the pages where someone is *about to act*. Everything else is
supporting cast.

### 3b. Answer real questions where people already look

The `/ask/` pages are built for this and are being wasted. For each of the top
20, post the *actual answer* on Reddit (r/Hindi, r/languagelearning), Quora and
Stack Exchange — the full answer, in the comment, with one link at the end if
it fits. Do not drop a bare link; that gets removed.

This is the single highest-return activity available to you and it costs
nothing.

### 3c. The Devanagari chart is your most shareable asset

Teachers and parents pin charts. Make `/materials/alphabet/devanagari-chart/`
downloadable as a clean one-page PDF, free, no email wall, and put a small
"from EkGuru" line on it. That PDF will travel through WhatsApp groups and
Pinterest in a way a page never will. Same for the swar tracing worksheet you
just published.

**This is also your one honest exception to the no-download rule:** the asset
is free, so a download button is not a lie. The gate only forbids it on pages
selling something.

### 3d. Pinterest and YouTube Shorts, not Instagram

Your audience is **parents of 0–6 year olds learning the alphabet**, and
Devanagari-teaching videos. Parents search Pinterest for "Hindi worksheets",
"Hindi alphabet chart", "Hindi tracing". Every chart and worksheet you have is
a Pinterest pin, and pins keep sending traffic for years. That is the cheapest
distribution you have for the books.

### 3e. Ask the 23 tutors you just published

They are your only existing network. Every one of them has WhatsApp groups of
Hindi teachers and parents. Give them a ready-to-send message and a banner
image, and ask them to share their own profile link. This is how a
two-sided marketplace starts — not with SEO.

---

## 4. What I would do this week

1. **Fix the buy path** (§2). One path. This is worth more than every SEO
   change in §1 combined.
2. **Free PDF of the Devanagari chart**, no email wall, with a credit line.
3. **Post the 5 best `/ask/` answers** on Reddit and Quora, from a real account,
   answering properly.
4. **10 Pinterest pins**, one per chart or worksheet, linking to the page.
5. **Give all 23 tutors** their profile link and a share message.

Do these before touching another meta tag. The meta tags are now clean; that is
as far as on-page work can take you with no distribution.

---

## 5. What I deliberately did not do

- **No price in the `Product` schema.** Your prices are runtime; a hard-coded
  price would be false and could get rich results revoked.
- **No fake urgency, no invented review counts.** Your `reviews_pending` has 5
  rows, none live. Star ratings in the schema without real reviews is a
  Google violation, and I will not add one.
- **No `Download` button on pages that sell.** The honesty gate exists for a
  reason and I kept it.
- **No bulk rewrite of 1,700 pages' copy.** Length was the measurable defect;
  the writing itself is not something to change blind, and Google does not
  reward word count.
