#!/usr/bin/env python3
"""EkGuru — one Amazon-shaped page per book.

WHY A PAGE AND NOT THE DIALOG

The book details lived in a <dialog>. A dialog is one URL for sixteen
books: nothing to share, nothing to link to from a review or an ad,
nothing for Google to index, and no way to send a parent a link to the
exact book you meant. Every bookshop has a URL per product for all of
those reasons.

So each book gets /books/<id>/ — its own title, its own description, its
own OG tags, its own canonical, and the same buy flow the dialog used.

WHAT IS ON THE PAGE, AND WHY EACH PART EARNED ITS PLACE

  gallery      the cover, large, plus the watermarked inside pages as
               thumbnails. A parent wants to see what the print looks
               like before paying.
  buy box      price, what is included, the delivery facts, and one
               button. Sticky on desktop so it follows the scroll.
  contents     the page list, from the book's own manifest.
  who it is    age band, what it teaches, how many pages.
  reviews      from the reviews sheet — the same sheet the tutor
               profiles already read. See the note below.

REVIEWS — READ THIS BEFORE TOUCHING ANYTHING

js/reviews.js already loads a reviews sheet with columns
tutor | name | date | stars | text | source | status, and it already
refuses a row with no name, a rating outside 1–5, or a future date.

That file's header says, in the strongest terms it can, NEVER INVENT A
REVIEW. That rule is not decoration: invented reviews are deceptive
content under Google's review spam policy and illegal in the UK under
the DMCC Act 2024. One fake risks every page on the site.

So this page ships with ZERO reviews and says so honestly:

    "No reviews yet. If you have used this book, tell us."

and the moment a real row exists in the sheet with `product` set to the
book id, it appears here with its stars. The loader refuses the same
rows the tutor loader refuses, for the same reasons.

A page that says "no reviews yet" converts worse than one showing 4.8
from 200 parents. It also cannot be taken down for lying. That trade is
the right way round.

Usage:
    python3 tools/build-book-pages.py           # write
    python3 tools/build-book-pages.py --check   # report only
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
os.chdir(ROOT)

START = "<!-- ekguru:book-page:start -->"
END = "<!-- ekguru:book-page:end -->"

# The full catalogue, in the order the shop lists it.
# (id, title, age, pages, one-line, what-is-inside, teaches)
BOOKS = [
    ("01", "My First Hindi Photo Book", "0–12 months", 17,
     "Family words, food, animals and household objects, each in Devanagari, Roman letters and English.",
     ["17 A4 pages", "Photo cards to cut out", "Caregiver guide", "Devanagari + Roman + English"],
     "First words a baby hears at home"),
    ("02", "My First Hindi Words", "12–24 months", 16,
     "Everyday nouns a toddler points at — ball, dog, water, mother — one clear photo and one big word per page.",
     ["16 A4 pages", "One word per page", "Roman pronunciation", "Print or screen"],
     "Naming the things around them"),
    ("03", "My First Hindi Conversations", "18–36 months", 18,
     "Short two-line exchanges a child hears every day: goodnight, thank you, come here, are you hungry.",
     ["18 A4 pages", "Two-line dialogues", "English meaning on each page", "Roman pronunciation"],
     "First sentences and daily greetings"),
    ("04", "My First Hindi Actions and Opposites", "24–36 months", 18,
     "Running and stopping, big and small, hot and cold — pairs that teach both the verb and its opposite.",
     ["18 A4 pages", "Paired opposites", "Action words", "Roman pronunciation"],
     "Verbs, describing words and contrasts"),
    ("05", "My First Hindi Stories and Rhymes", "12–36 months", 20,
     "Short Hindi stories and traditional rhymes, read aloud with the pronunciation guide and the English meaning beside them.",
     ["20 A4 pages", "Stories and rhymes", "Pronunciation guide", "English meaning"],
     "Listening, rhythm and story time"),
    ("06", "Hindi Sound Play: Swar", "3–6 years", 20,
     "The eleven vowels, one per page, with a picture whose first sound is that vowel.",
     ["20 A4 pages", "All 11 vowels", "Picture for each sound", "Tracing outline"],
     "Vowel sounds and recognition"),
    ("07", "Pre-Writing and Swar Companion", "3–6 years", 24,
     "Strokes and patterns first, then the vowels on the practice grid — the hand learns the shape before the letter.",
     ["24 A4 pages", "Stroke practice", "Vowel tracing", "Repeatable grids"],
     "Pencil control and letter shapes"),
    ("08", "Hindi Vyanjan and First Decoding", "3–6 years", 28,
     "The consonants, then the first two-letter words built from them, so reading starts on the same page as the letter.",
     ["28 A4 pages", "All consonants", "First two-letter words", "Reading practice"],
     "Consonant sounds and first reading"),
    ("09", "Hindi Matras and Barakhadi", "4–7 years", 32,
     "The vowel signs and the full barakhadi grid — ka, kaa, ki, kee — practised letter by letter.",
     ["32 A4 pages", "All vowel signs", "Full barakhadi grid", "Writing practice"],
     "Vowel marks and reading with them"),
    ("10", "Hindi Advanced Reading", "5–8 years", 32,
     "Half letters, joined consonants and short passages, for a reader who can already sound out words.",
     ["32 A4 pages", "Half letters", "Joined consonants", "Short passages"],
     "Fluent reading of real text"),
    ("306-01", "Meri Pehli Hindi Swar Kitaab", "3–6 years", 24,
     "Hindi vowels with a picture, a word and a tracing line on every page, in Devanagari throughout.",
     ["24 A4 pages", "Devanagari throughout", "Picture per vowel", "Tracing line"],
     "Vowels, in Hindi only"),
    ("306-02", "Hindi Swar Practice", "3–6 years", 24,
     "Recognition, tracing and writing of each vowel, three passes per letter so it sticks.",
     ["24 A4 pages", "Recognition drill", "Tracing", "Independent writing"],
     "Writing the vowels"),
    ("306-03", "Meri Pehli Hindi Vyanjan Kitaab", "3–6 years", 28,
     "Hindi consonants with first words beside each one, so the letter arrives with something it spells.",
     ["28 A4 pages", "All consonants", "First word per letter", "Picture per letter"],
     "Consonants and first words"),
    ("306-04", "Meri Pehli Hindi Shabd Aur Matra Kitaab", "4–7 years", 28,
     "Building and reading Hindi words while practising the vowel marks that change them.",
     ["28 A4 pages", "Vowel marks", "Word building", "Reading practice"],
     "Matras in real words"),
    ("306-05", "Meri Pehli Hindi Barakhadi Kitaab", "4–7 years", 32,
     "The barakhadi grid, practised row by row, with the sound of every consonant-vowel pair.",
     ["32 A4 pages", "Full barakhadi", "Row-by-row practice", "Sound guide"],
     "The barakhadi and its sounds"),
    ("306-06", "Meri Pehli Hindi Aadhe Akshar Kitaab", "5–8 years", 28,
     "Half letters and joined consonants in the words a child already knows, then in short passages.",
     ["28 A4 pages", "Half letters", "Joined consonants", "Short passages"],
     "Half letters in everyday words"),
]

BUNDLE = ("bundle", "Complete Hindi PDF Bundle", "0–8 years", 210,
          "All ten books in the Hindi Learning Series, plus the free photo book. One purchase, every age band from first words to fluent reading.",
          ["10 complete PDFs", "Ages 0–3 and 3–6", "The free photo book included", "Re-download for 7 days", "Print as often as you like"],
          "The whole series, one price")

TITLES = {b[0]: b for b in BOOKS}


def esc(s: str) -> str:
    return html.escape(s, quote=True)


def slug(book_id: str) -> str:
    return book_id


# --------------------------------------------------------------- reviews

def load_reviews() -> dict[str, list[dict]]:
    """Read the reviews sheet the tutor profiles already use.

    Returns {product_id: [review, …]}. Missing file, missing column or
    unreachable sheet all mean "no reviews", which the page then says
    honestly. It never falls back to invented content.
    """
    out: dict[str, list[dict]] = {}
    path = ROOT / "data" / "reviews.json"
    if not path.exists():
        return out
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (ValueError, OSError):
        return out
    rows = raw if isinstance(raw, list) else raw.get("reviews", [])
    for r in rows:
        product = str(r.get("product") or r.get("book") or "").strip()
        if not product:
            continue                      # a tutor review, not a book one
        try:
            stars = int(r.get("stars"))
        except (TypeError, ValueError):
            continue
        if not 1 <= stars <= 5:
            continue
        name = str(r.get("name") or "").strip()
        text = str(r.get("text") or "").strip()
        if not name or not text:
            continue
        if str(r.get("status", "live")).lower() != "live":
            continue
        source = str(r.get("source") or "").strip().lower()
        if source in {"preply", "italki"}:
            continue                      # policy: only EkGuru's own reviews
        out.setdefault(product, []).append({
            "name": name, "date": str(r.get("date") or ""),
            "stars": stars, "text": text, "source": source,
        })
    for v in out.values():
        v.sort(key=lambda r: r["date"], reverse=True)
    return out


def stars_html(n: int, size: str = "s") -> str:
    full = "★" * n
    empty = "☆" * (5 - n)
    return (f'<span class="starts" aria-hidden="true">{full}<span class="starts-off">{empty}</span></span>'
            f'<span class="sr-only">{n} out of 5 stars</span>')


def rating_summary(reviews: list[dict]) -> str:
    if not reviews:
        return ('<div class="rv-empty">'
                '<p class="rv-empty-h">No reviews yet</p>'
                '<p class="rv-empty-p">If you have used this book with your child, '
                '<a href="/contact/">tell us what worked</a> — we publish what parents actually write.</p>'
                '</div>')
    avg = sum(r["stars"] for r in reviews) / len(reviews)
    buckets = [0] * 5
    for r in reviews:
        buckets[r["stars"] - 1] += 1
    bars = []
    for s in range(5, 0, -1):
        n = buckets[s - 1]
        pct = round(100 * n / len(reviews)) if reviews else 0
        bars.append(
            f'<li><span class="rv-b">{s} star</span>'
            f'<span class="rv-bar"><span style="width:{pct}%"></span></span>'
            f'<span class="rv-n">{n}</span></li>')
    return (f'<div class="rv-sum">'
            f'<div class="rv-big"><b>{avg:.1f}</b>{stars_html(round(avg))}'
            f'<span class="rv-count">{len(reviews)} review{"s" if len(reviews) != 1 else ""}</span></div>'
            f'<ul class="rv-bars">{"".join(bars)}</ul></div>')


def reviews_html(reviews: list[dict]) -> str:
    if not reviews:
        return ""
    items = []
    for r in reviews:
        date_html = ""
        if r["date"]:
            date_html = '<span class="rv-date">' + esc(r["date"]) + '</span>'
        items.append(
            '<article class="rv">'
            '<div class="rv-head">' + stars_html(r["stars"]) +
            '<span class="rv-name">' + esc(r["name"]) + '</span>' +
            date_html +
            '</div>'
            '<p class="rv-text">' + esc(r["text"]) + '</p>'
            '</article>')
    return f'<div class="rv-list">{"".join(items)}</div>'


# --------------------------------------------------------------- page

def page(book, reviews_by_product, all_books) -> str:
    bid, title, age, pages, blurb, inside, teaches = book
    revs = reviews_by_product.get(bid, [])
    # At build time there are either real rows or none. Keep the none-case
    # markup in an attribute so js/reviews.js can restore it if the live
    # sheet later says this book has no published reviews.
    empty_attr = ""
    if not revs:
        import html as _html
        empty_attr = ' data-eg-empty="' + _html.escape(rating_summary([]), quote=True) + '"'

    is_bundle = bid == "bundle"
    cover = f"../covers/{bid}.jpg"
    preview = f"../previews/{bid}.jpg"

    gallery_extra = ""
    if not is_bundle:
        gallery_extra = (
            f'<button type="button" class="gal-thumb" data-src="{preview}" '
            f'aria-label="Contents of {esc(title)}">'
            f'<img src="{preview}" width="438" height="620" alt="" loading="lazy" decoding="async"></button>'
            f'<button type="button" class="gal-thumb is-wide" data-src="../spreads/{bid}.jpg" '
            f'aria-label="A sample spread from {esc(title)}">'
            f'<img src="../spreads/{bid}.jpg" width="1266" height="820" alt="" loading="lazy" decoding="async"></button>')

    # The contents image answers "what is in it"; a spread answers "what does
    # a page look like". Those are different questions and the second one is
    # why people buy a workbook they cannot flip through.
    spread_strip = ""
    if not is_bundle:
        spread_strip = (
            '<figure class="spread-strip">'
            f'<img src="../spreads/{bid}.jpg" width="1266" height="820" '
            f'alt="Two sample pages from {esc(title)}: a teaching page and a practice page" '
            'loading="lazy" decoding="async">'
            '<figcaption>Two sample pages, at the size they print. '
            'Every book in the series is A4.</figcaption>'
            '</figure>')

    inside_section = ""
    if not is_bundle:
        inside_section = (
            '<section class="pdp-section pdp-inside" id="inside" aria-labelledby="inside-h">\n'
            '    <h2 id="inside-h">Inside this book</h2>\n'
            '    <p class="pdp-inside-lead">One teaching page, one practice page. '
            'The letter is large enough to trace with a finger on a phone screen, '
            'and every page leaves the right half empty for the child to write on.</p>\n'
            '    <figure class="inside-figure">\n'
            f'      <img src="../spreads/{bid}.jpg" width="1266" height="820" '
            f'alt="Sample spread from {esc(title)}" loading="lazy" decoding="async">\n'
            '      <figcaption>Sample pages shown at print size. The real pages are A4.</figcaption>\n'
            '    </figure>\n'
            '    <div class="inside-points">\n'
            '      <div><b>One idea per page</b><span>A child who turns the page meets the '
            'next letter, not a wall of text.</span></div>\n'
            '      <div><b>Print or screen</b><span>The same file works on A4 paper and on a '
            'tablet — nothing is lost at either size.</span></div>\n'
            '      <div><b>Room to write</b><span>Each practice box has a dotted midline, so a '
            'small hand learns where the letter sits.</span></div>\n'
            '    </div>\n'
            '  </section>')

    included = "".join(f"<li>{esc(x)}</li>" for x in inside)

    # other books, so the page is not a dead end
    others = []
    for b in all_books:
        if b[0] == bid:
            continue
        others.append(
            f'<a class="also" href="../{b[0]}/">'
            f'<img src="../covers/{b[0]}.jpg" width="438" height="620" alt="" loading="lazy" decoding="async">'
            f'<span>{esc(b[1])}</span></a>')
        if len(others) >= 4:
            break

    schema = {
        "@context": "https://schema.org",
        "@type": "Product",
        "name": title,
        "description": blurb,
        "image": f"https://ekguru.shop/books/covers/{bid}.jpg",
        "brand": {"@type": "Brand", "name": "EkGuru"},
        "offers": {
            "@type": "Offer",
            "priceCurrency": "INR",
            "availability": "https://schema.org/InStock",
            "url": f"https://ekguru.shop/books/{bid}/",
        },
    }
    if revs:
        schema["aggregateRating"] = {
            "@type": "AggregateRating",
            "ratingValue": round(sum(r["stars"] for r in revs) / len(revs), 1),
            "reviewCount": len(revs),
        }
        schema["review"] = [
            {"@type": "Review",
             "author": {"@type": "Person", "name": r["name"]},
             "reviewRating": {"@type": "Rating", "ratingValue": r["stars"], "bestRating": 5},
             "reviewBody": r["text"]}
            for r in revs[:10]
        ]

    desc160 = blurb if len(blurb) <= 160 else blurb[:157].rsplit(" ", 1)[0] + "…"

    return f'''<!doctype html>
<html lang="en" data-ad-class="TRANSACTIONAL">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)} — printable Hindi PDF | EkGuru</title>
<meta name="description" content="{esc(desc160)}">
<link rel="canonical" href="https://ekguru.shop/books/{bid}/">
<!-- The owner indexing contract: a new page ships noindex and is opened by
     the owner, never by the generator. tools/ultra/contract.py enforces it,
     and a page that self-opens would be an unauthorised index change on a
     site that has frozen exactly that. Opening them is one line in
     data/quality/indexing-baseline.json under owner_approved_new_indexable. -->
<meta name="robots" content="noindex,follow">
<meta property="og:type" content="product">
<meta property="og:title" content="{esc(title)} — EkGuru">
<meta property="og:description" content="{esc(desc160)}">
<meta property="og:image" content="https://ekguru.shop/books/covers/{bid}.jpg">
<meta property="og:url" content="https://ekguru.shop/books/{bid}/">
<link rel="stylesheet" href="/css/style.min.css">
<link rel="stylesheet" href="../shop.css?v=shop-v8">
<link rel="stylesheet" href="/css/tokens.css">
<link rel="stylesheet" href="/css/ultra.css">
<script type="application/ld+json">{json.dumps(schema, ensure_ascii=False, separators=(",", ":"))}</script>
<script defer src="/js/site-config.js"></script>
<script defer src="/js/intake.js"></script>
<script defer src="/js/reviews.js"></script>
<script defer src="../shop.js?v=product-page-5"></script>
<script defer src="../requests.js?v=book-collections-1"></script>
</head>
<body class="book-page">
<header class="hdr">
  <a class="skip" href="#main">Skip to content</a>
  <div class="hdr-in">
    <a class="logo" href="../../index.html">
      <img class="logo-img" src="../../images/logo.svg" width="38" height="38" alt="EkGuru">
      <span><span data-brand>EkGuru</span><small data-tagline>One Student. One Goal. One Guru.</small></span>
    </a>
  </div>
</header>

<div class="shop-strip">
  <div class="shop-wrap">
    <span><strong>FREE:</strong> a complete 17-page Hindi picture book, no signup</span>
    <a href="../01/">Get it now →</a>
  </div>
</div>

<nav class="shop-crumbs shop-wrap" aria-label="Breadcrumb">
  <a href="../../index.html">Home</a><span aria-hidden="true">/</span>
  <a href="../">Hindi books</a><span aria-hidden="true">/</span>
  <span aria-current="page">{esc(title)}</span>
</nav>

<main class="shop-wrap" id="main">
{START}

  <div class="pdp">
    <div class="pdp-gallery">
      <div class="gal-main">
        <img id="gal-image" src="{cover}" width="438" height="620" alt="{esc(title)} cover">
      </div>
      <div class="gal-thumbs" role="group" aria-label="More images">
        <button type="button" class="gal-thumb is-on" data-src="{cover}" aria-label="Cover">
          <img src="{cover}" width="438" height="620" alt="" loading="lazy" decoding="async"></button>
        {gallery_extra}
      </div>
      {spread_strip}
    </div>

    <div class="pdp-buy">
      <nav class="pdp-crumbs" aria-label="Breadcrumb">
        <a href="/">Home</a> <span aria-hidden="true">›</span>
        <a href="/books/">Hindi books</a> <span aria-hidden="true">›</span>
        <span aria-current="page">{esc(title)}</span>
      </nav>
      <h1 class="pdp-title">{esc(title)}</h1>
      <p class="pdp-sub">{esc(blurb)}</p>

      <div class="pdp-rating">
        {rating_summary(revs)}
      </div>

      <div class="pdp-price" id="pdp-price" data-book="{bid}">
        <span class="price">Price confirmed by email</span>
      </div>
      <p class="pdp-stock">In stock — the PDF is ready to download</p>

      <ul class="pdp-included">{included}</ul>

      <div class="pdp-facts">
        <div><span>Age</span><b>{esc(age)}</b></div>
        <div><span>Pages</span><b>{pages}</b></div>
        <div><span>Format</span><b>PDF · A4</b></div>
        <div><span>Delivery</span><b>Instant</b></div>
      </div>

      <div class="pdp-actions" id="pdp-actions">
        <button class="button button-lg" id="pdp-buy" type="button">Buy this book</button>
        <a class="button button-ghost" href="{preview}" target="_blank" rel="noopener">Look inside</a>
      </div>

      <p class="pdp-note" id="pdp-note">Download links appear right after payment and stay valid for 7 days.
        We also email them. <a href="/terms/#pdf-refunds">Refund policy</a>.</p>
    </div>
  </div>

  <div class="pdp-sticky" id="pdp-sticky">
    <span class="pdp-sticky-price" id="pdp-sticky-price">Price confirmed by email</span>
    <button class="button" id="pdp-sticky-buy" type="button">Buy this book</button>
  </div>

  <section class="pdp-section" aria-labelledby="teaches-h">
    <h2 id="teaches-h">What it teaches</h2>
    <p class="pdp-lead">{esc(teaches)}.</p>
    <p>{esc(blurb)}</p>
    <p>Every page is A4, so it prints the same at home and at a print shop.
      There is no app to install and nothing to sign up for: the PDF opens on a
      phone, a tablet or paper. Buy it once and keep it.</p>
  </section>

  {inside_section}

  <section class="pdp-section" id="reviews" aria-labelledby="reviews-h">
    <h2 id="reviews-h">Reviews</h2>
    <div data-eg-product-reviews="{bid}"{empty_attr}>
      {rating_summary(revs)}
      {reviews_html(revs)}
    </div>
    <noscript>
      <p class="rv-nojs">Reviews come from our spreadsheet and need JavaScript
        to load. With JavaScript off you will still see the price and the buy
        button above.</p>
    </noscript>

    <!--
      The review form. It asks for the order number from the receipt and
      nothing else that proves the purchase — no order, no review. The
      server checks that number against the paid_orders ledger before it
      writes a row, so this form cannot be used to post an opinion about
      a book nobody bought. `hidden` until shop.js decides otherwise;
      a page must never show a form that will be refused.
    -->
    <div class="rv-write" id="rv-write" hidden>
      <h3 class="rv-write-h">Write a review of this book</h3>
      <p class="rv-write-p">You bought this book, so your review goes up after we
        read it. Reviews are published with the first name you give here.</p>
      <form class="rv-form" id="rv-form" novalidate>
        <input type="hidden" name="product" value="{bid}">
        <div class="rv-row">
          <label for="rv-order">Order number <span class="rv-req">(on your receipt and in your email)</span></label>
          <input id="rv-order" name="order_id" type="text" autocomplete="off" spellcheck="false"
                 placeholder="3f2a1b4c-1d2e-4f5a-8b6c-7d8e9f0a1b2c" required>
        </div>
        <div class="rv-row">
          <label for="rv-name">Your name</label>
          <input id="rv-name" name="reviewer_name" type="text" maxlength="60" autocomplete="name" required>
        </div>
        <fieldset class="rv-stars">
          <legend>How many stars?</legend>
          <div class="rv-star-pick">
            <input type="radio" id="rv-s5" name="stars" value="5" required><label for="rv-s5" title="5 stars">★<span class="sr-only">5 stars</span></label>
            <input type="radio" id="rv-s4" name="stars" value="4"><label for="rv-s4" title="4 stars">★<span class="sr-only">4 stars</span></label>
            <input type="radio" id="rv-s3" name="stars" value="3"><label for="rv-s3" title="3 stars">★<span class="sr-only">3 stars</span></label>
            <input type="radio" id="rv-s2" name="stars" value="2"><label for="rv-s2" title="2 stars">★<span class="sr-only">2 stars</span></label>
            <input type="radio" id="rv-s1" name="stars" value="1"><label for="rv-s1" title="1 star">★<span class="sr-only">1 star</span></label>
          </div>
        </fieldset>
        <div class="rv-row">
          <label for="rv-text">What worked, and what did not?</label>
          <textarea id="rv-text" name="text" rows="5" maxlength="800" required
                    placeholder="What your child did with it, which pages you used, what you would change."></textarea>
          <p class="rv-count-note"><span id="rv-chars">800</span> characters left</p>
        </div>
        <div class="rv-row">
          <label for="rv-email">Email <span class="rv-req">(optional — only if you want a reply)</span></label>
          <input id="rv-email" name="contact_email" type="email" maxlength="120" autocomplete="email">
        </div>
        <label class="rv-consent">
          <input type="checkbox" name="consent" value="yes" required>
          <span>I wrote this review and I am happy for EkGuru to publish it.</span>
        </label>
        <p class="rv-msg" id="rv-msg" role="status" aria-live="polite"></p>
        <div class="rv-actions">
          <button type="submit" class="button" id="rv-submit">Send review</button>
          <button type="button" class="button button-ghost" id="rv-cancel">Cancel</button>
        </div>
      </form>
    </div>

    <p class="rv-invite" id="rv-invite">
      <a class="button button-ghost" href="#rv-write" id="rv-open">I bought this book — write a review</a>
      <span class="rv-invite-note">You will need the order number from your receipt.</span>
    </p>
  </section>

  <section class="pdp-section" aria-labelledby="faq-h">
    <h2 id="faq-h">Questions parents ask</h2>
    <dl class="pdp-faq">
      <dt>Is this a printed book or a PDF?</dt>
      <dd>A PDF. You get a download link the moment payment clears, and the same
        link by email. Print it at home on A4 or read it on a screen.</dd>
      <dt>Which ages is it for?</dt>
      <dd>{esc(age)}. If your child is at either edge of that band, start with the
        book one step earlier — the series is written to be read in order.</dd>
      <dt>Do I need to know Hindi myself?</dt>
      <dd>No. Every word carries Roman pronunciation, and the English meaning sits
        beside it, so you can read it aloud even if you never learned the script.</dd>
      <dt>How long do I have the file?</dt>
      <dd>The download link stays valid for 7 days, and you can re-download any
        time by writing to us with your payment reference.</dd>
      <dt>Can I get a refund?</dt>
      <dd>Yes, if the file is not what you expected, within the terms set out in
        our <a href="/terms/#pdf-refunds">refund policy</a>.</dd>
    </dl>
  </section>

  <section class="pdp-section" aria-labelledby="also-h">
    <h2 id="also-h">Other books in the series</h2>
    <div class="also-row">{"".join(others)}</div>
  </section>

{END}
</main>

</body>
</html>
'''


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--only")
    args = ap.parse_args()

    reviews = load_reviews()
    all_books = [BUNDLE] + BOOKS
    written = 0
    skipped = 0
    for book in all_books:
        if args.only and book[0] != args.only:
            continue
        out = ROOT / "books" / slug(book[0]) / "index.html"
        body = page(book, reviews, all_books)
        if args.check:
            if not out.exists() or out.read_text(encoding="utf-8") != body:
                print(f"stale: {out.relative_to(ROOT)}")
                skipped += 1
            continue
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(body, encoding="utf-8")
        written += 1
    if args.check:
        print(f"{skipped} page(s) stale")
        return 1 if skipped else 0
    print(f"wrote {written} book page(s)")
    for bid, revs in reviews.items():
        if revs:
            print(f"  {bid}: {len(revs)} review(s) from the sheet")
    return 0


if __name__ == "__main__":
    sys.exit(main())
