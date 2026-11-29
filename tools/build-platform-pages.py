#!/usr/bin/env python3
"""EkGuru — PLATFORM PAGES  (python3 tools/build-platform-pages.py [--check])

Generates the remaining functional frontend pages that the public platform
needs:

    account.html          Google sign-in + account settings
    dashboard.html        student dashboard
    tutor-dashboard.html  tutor dashboard
    bookings.html         booking management
    checkout.html         checkout interface
    payment.html          payment status and receipt
    refund-policy.html    refund policy
    maintenance.html      maintenance status page
    error.html            generic error page

Design rules (see the task brief):

  * Every surface renders an HONEST state — loading, empty, maintenance,
    offline or error. Nothing here invents an authentication success, a
    booking, an availability slot, a payment confirmation, a review or any
    financial figure.
  * The account / booking / payment surfaces ask the approved private API
    (js/platform.js -> /api/platform). The private API is in maintenance
    mode, so when it is unreachable the page says so instead of faking a
    result.
  * App surfaces (account, dashboards, bookings, checkout, payment) are
    noindex,nofollow — they are not landing pages. Legal and status pages
    follow the same indexing contract as the rest of the site.
  * Pages carry the standard shell markers so tools/build-shell.js injects
    the shared header and footer (and the correct relative links).

--check regenerates into a temp dir and fails if any committed page is out
of date. Run by tests/regression/test-platform-pages.mjs and the gate.
"""
from __future__ import annotations

import argparse
import os
import sys
import tempfile
from pathlib import Path
from string import Template

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://ekguru.shop"

HEAD_TMPL = """<!DOCTYPE html>

<html lang="en" dir="ltr" data-ad-class="$ad_class">
<head>
<script>(function(){var t;try{t=localStorage.getItem('ekguru:theme:v2')}catch(e){}if(['light','dark','contrast'].indexOf(t)<0)t=typeof matchMedia==='function'&&matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';document.documentElement.dataset.theme=t;document.documentElement.classList.add('eg-js')})()</script>
<meta charset="utf-8"/>
<meta content="width=device-width,initial-scale=1" name="viewport"/>
<title>$title</title>
<meta content="$description" name="description"/>
<meta content="website" property="og:type"/>
<meta content="EkGuru" property="og:site_name"/>
<meta content="$title" property="og:title"/>
<meta content="$description" property="og:description"/>
<meta content="$canonical" property="og:url"/>
<meta content="https://ekguru.shop/images/og-cover.jpg" property="og:image"/>
<meta content="1200" property="og:image:width"/>
<meta content="630" property="og:image:height"/>
<meta content="summary_large_image" name="twitter:card"/>
<meta content="$title" name="twitter:title"/>
<meta content="$description" name="twitter:description"/>
<meta content="EkGuru" name="apple-mobile-web-app-title"/>
<meta content="EkGuru" name="application-name"/>
<link href="images/favicon.ico" rel="icon" sizes="any"/>
<link href="images/logo.svg" rel="icon" type="image/svg+xml"/>
<link href="images/apple-touch-icon.png" rel="apple-touch-icon"/>
<meta content="strict-origin-when-cross-origin" name="referrer"/>
<meta content="light dark" name="color-scheme"/>
<link href="$canonical" rel="canonical"/>
$robots
<link href="manifest.webmanifest" rel="manifest"/>
<link href="css/style.min.css" rel="stylesheet"/>
<link href="css/platform.css" rel="stylesheet"/>
</head>
<body>
<!-- ekguru:shell-header:start -->
<!-- header injected by tools/build-shell.js -->
<!-- ekguru:shell-header:end -->
<main id="main" class="plat" data-page="$slug">
$body
</main>
<!-- ekguru:shell-footer:start -->
<!-- footer injected by tools/build-shell.js -->
<!-- ekguru:shell-footer:end -->
<script src="js/platform.js" defer></script>
</body>
</html>
"""

ROBOTS_INDEX = '<meta content="index, follow" name="robots"/>'
ROBOTS_NOINDEX = '<meta content="noindex, nofollow" name="robots"/>'

# ---------------------------------------------------------------------------
# Page bodies
# ---------------------------------------------------------------------------

ACCOUNT_BODY = """  <nav class="plat-crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> › Account</nav>
  <div class="plat-head">
    <h1>EkGuru account</h1>
    <p>Sign in with Google to manage your profile, bookings and learning. No password is ever asked for or stored by EkGuru.</p>
  </div>

  <div class="plat-grid cols-2">
    <section class="plat-card" data-signin-card>
      <h2>Sign in</h2>
      <p class="sub">Use your Google account. EkGuru does not run a separate password login.</p>
      <button class="plat-google" type="button" data-signin>
        <span class="g-mark" aria-hidden="true"></span>
        <span>Continue with Google</span>
      </button>
      <div style="height:16px"></div>
      <div data-signin-status role="status" aria-live="polite"></div>
      <p class="hint">Sign in with your Google account. EkGuru uses real Firebase Google authentication — no account is created and nothing is signed in until Google confirms it.</p>
    </section>

    <section class="plat-card" data-protected-root data-page="account" hidden>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
        <h2>Your account</h2>
        <button class="plat-btn plat-btn-ghost" type="button" data-logout>Sign out</button>
      </div>
      <p class="sub">This is the profile tied to your Google account.</p>
      <div class="plat-row">
        <div><span class="plat-label">Email</span><span data-profile-email>—</span></div>
        <div><span class="plat-label">Email status</span><span data-profile-verified>—</span></div>
      </div>
      <div style="height:16px"></div>
      <div data-protected-status role="status" aria-live="polite"></div>
    </section>

    <section class="plat-card" data-protected-root data-page="account" hidden>
      <h2>Account settings</h2>
      <p class="sub">These fields apply once you are signed in.</p>
      <form class="plat-form" data-platform-form data-action="/settings" novalidate>
        <div class="field">
          <label for="acc-name">Display name</label>
          <input id="acc-name" name="displayName" type="text" autocomplete="name" placeholder="Your name" required/>
          <div class="field-error">Please enter a display name.</div>
        </div>
        <div class="field">
          <label for="acc-email">Email</label>
          <input id="acc-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required/>
          <div class="field-error">Please enter a valid email address.</div>
          <div class="hint">EkGuru uses this only for your bookings and receipts.</div>
        </div>
        <div class="field">
          <label for="acc-lang">Learning language</label>
          <select id="acc-lang" name="language">
            <option value="en">English</option>
            <option value="hi">Hindi</option>
            <option value="es">Español</option>
            <option value="fr">Français</option>
            <option value="de">Deutsch</option>
            <option value="pt">Português</option>
            <option value="ja">日本語</option>
            <option value="ar">العربية</option>
          </select>
        </div>
        <div class="check">
          <input id="acc-news" name="newsletter" type="checkbox"/>
          <label for="acc-news">Send me occasional learning updates (optional).</label>
        </div>
        <div data-form-status role="status" aria-live="polite"></div>
        <div class="plat-btn-row" style="margin-top:14px">
          <button class="plat-btn plat-btn-primary" type="submit" data-submit>Save settings</button>
        </div>
      </form>
    </section>
  </div>

  <div class="plat-note" style="margin-top:20px">
    <span class="ico" aria-hidden="true">🔒</span>
    <span>EkGuru does not ask for, store or reset passwords. Authentication is handled by Google. Read the <a href="privacy/">privacy policy</a> and <a href="terms/">terms of use</a>.</span>
  </div>"""

DASHBOARD_BODY = """  <nav class="plat-crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> › <a href="dashboard.html">Dashboard</a></nav>
  <div class="plat-head">
    <h1>Student dashboard</h1>
    <p>Track your bookings and learning in one place. Sign in to see your own activity.</p>
  </div>

  <section class="plat-card" data-signin-card style="margin-bottom:20px">
    <h2>Sign in to continue</h2>
    <p class="sub">Your dashboard is tied to your Google account.</p>
    <button class="plat-google" type="button" data-signin>
      <span class="g-mark" aria-hidden="true"></span>
      <span>Continue with Google</span>
    </button>
    <div style="height:16px"></div>
    <div data-signin-status role="status" aria-live="polite"></div>
  </section>

  <section class="plat-card" data-protected-root data-page="dashboard" hidden style="margin-bottom:20px">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
      <div>
        <h2 style="margin:0">Signed in</h2>
        <p class="sub" style="margin:4px 0 0">Your session is verified by the learning service.</p>
      </div>
      <button class="plat-btn plat-btn-ghost" type="button" data-logout>Sign out</button>
    </div>
    <div class="plat-row">
      <div><span class="plat-label">Email</span><span data-profile-email>—</span></div>
      <div><span class="plat-label">Email status</span><span data-profile-verified>—</span></div>
    </div>
    <div style="height:16px"></div>
    <div data-protected-status role="status" aria-live="polite"></div>
  </section>

  <div class="plat-grid cols-2">
    <section class="plat-card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
        <h2>Your bookings</h2>
        <span class="plat-badge muted">app surface</span>
      </div>
      <p class="sub">Lessons you have booked with a tutor.</p>
      <div data-state-loading></div>
      <div class="plat-btn-row" style="margin-top:14px"><a class="plat-btn plat-btn-ghost" href="bookings.html">Manage bookings</a></div>
    </section>

    <section class="plat-card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
        <h2>Your learning</h2>
        <span class="plat-badge muted">self-paced</span>
      </div>
      <p class="sub">Free lessons and practice you can start right now, no sign-in required.</p>
      <div class="plat-btn-row">
        <a class="plat-btn plat-btn-primary" href="learn/">Start learning</a>
        <a class="plat-btn plat-btn-ghost" href="courses/">Course catalogue</a>
      </div>
    </section>
  </div>

  <div class="plat-note" style="margin-top:20px">
    <span class="ico" aria-hidden="true">ℹ️</span>
    <span>Booking availability and lesson progress are loaded from EkGuru's booking service. Until that service is live the booking panel shows an honest status rather than invented data.</span>
  </div>"""

TUTOR_DASHBOARD_BODY = """  <nav class="plat-crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> › <a href="tutor-dashboard.html">Tutor dashboard</a></nav>
  <div class="plat-head">
    <h1>Tutor dashboard</h1>
    <p>Manage your profile, availability and bookings as a tutor on EkGuru.</p>
  </div>

  <section class="plat-card" data-signin-card style="margin-bottom:20px">
    <h2>Sign in to your tutor account</h2>
    <p class="sub">Tutors sign in with Google. If you are not yet listed, apply first.</p>
    <button class="plat-google" type="button" data-signin>
      <span class="g-mark" aria-hidden="true"></span>
      <span>Continue with Google</span>
    </button>
    <div style="height:16px"></div>
    <div data-signin-status role="status" aria-live="polite"></div>
    <div class="plat-btn-row" style="margin-top:14px"><a class="plat-btn plat-btn-ghost" href="join.html">Apply to become a tutor</a></div>
  </section>

  <section class="plat-card" data-protected-root data-page="tutor-dashboard" hidden style="margin-bottom:20px">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
      <div>
        <h2 style="margin:0">Tutor signed in</h2>
        <p class="sub" style="margin:4px 0 0">Your tutor session is verified by the learning service.</p>
      </div>
      <button class="plat-btn plat-btn-ghost" type="button" data-logout>Sign out</button>
    </div>
    <div class="plat-row">
      <div><span class="plat-label">Email</span><span data-profile-email>—</span></div>
      <div><span class="plat-label">Email status</span><span data-profile-verified>—</span></div>
    </div>
    <div style="height:16px"></div>
    <div data-protected-status role="status" aria-live="polite"></div>
  </section>

  <div class="plat-grid cols-3">
    <section class="plat-card">
      <h2>Profile</h2>
      <p class="sub">Your public tutor profile and intro video.</p>
      <div data-state-loading></div>
    </section>
    <section class="plat-card">
      <h2>Bookings</h2>
      <p class="sub">Requests from students who booked you.</p>
      <div data-state-loading></div>
    </section>
    <section class="plat-card">
      <h2>Availability</h2>
      <p class="sub">Slots you open for students to book.</p>
      <div data-state-loading></div>
    </section>
  </div>

  <div class="plat-note" style="margin-top:20px">
    <span class="ico" aria-hidden="true">ℹ️</span>
    <span>Tutor booking and availability surfaces are served by the private booking API, which is in maintenance. They show a clear status instead of placeholder bookings or earnings.</span>
  </div>"""

BOOKINGS_BODY = """  <nav class="plat-crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> › <a href="dashboard.html">Dashboard</a> › Bookings</nav>
  <div class="plat-head">
    <h1>Booking management</h1>
    <p>Book a lesson with a tutor, or review the bookings tied to your account.</p>
  </div>

  <div class="plat-grid cols-2">
    <section class="plat-card">
      <h2>Book a lesson</h2>
      <p class="sub">Choose a tutor and a slot. Availability is confirmed by EkGuru's booking service.</p>
      <form class="plat-form" data-platform-form data-action="/bookings" novalidate>
        <div class="field">
          <label for="bk-tutor">Tutor</label>
          <select id="bk-tutor" name="tutor" required>
            <option value="">Select a tutor</option>
            <option value="sushila-g">Sushila G.</option>
            <option value="shikha-dutta">Shikha Dutta</option>
            <option value="neha-sharma">Neha Sharma</option>
          </select>
          <div class="field-error">Please choose a tutor.</div>
        </div>
        <div class="field">
          <label for="bk-date">Preferred date</label>
          <input id="bk-date" name="date" type="date" required/>
          <div class="field-error">Please choose a date.</div>
        </div>
        <div class="field">
          <label for="bk-note">Note for the tutor (optional)</label>
          <textarea id="bk-note" name="note" rows="3" placeholder="Anything the tutor should know"></textarea>
        </div>
        <div data-form-status role="status" aria-live="polite"></div>
        <div class="plat-btn-row" style="margin-top:14px">
          <button class="plat-btn plat-btn-primary" type="submit" data-submit>Request booking</button>
        </div>
      </form>
      <p class="hint" style="margin-top:12px">Live tutor availability is not shown until the booking service is live. A real request is only recorded when the service confirms it.</p>
    </section>

    <section class="plat-card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
        <h2>Your bookings</h2>
        <span class="plat-badge muted">app surface</span>
      </div>
      <p class="sub">Lessons you have requested or confirmed.</p>
      <div data-state-loading></div>
    </section>
  </div>

  <div class="plat-note" style="margin-top:20px">
    <span class="ico" aria-hidden="true">ℹ️</span>
    <span>EkGuru never invents an available slot or a confirmed booking. If the booking service is unavailable, the form reports that honestly and nothing is recorded.</span>
  </div>"""

CHECKOUT_BODY = """  <nav class="plat-crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> › <a href="courses/">Courses</a> › Checkout</nav>
  <div class="plat-head">
    <h1>Checkout</h1>
    <p>Review your selection before paying. EkGuru does not ask for card details on this site.</p>
  </div>

  <div class="plat-grid cols-2">
    <section class="plat-card">
      <h2>Order summary</h2>
      <p class="sub">Pricing and payment are finalised by EkGuru's payment service before you are asked to pay.</p>
      <div data-state-loading></div>
      <div class="plat-btn-row" style="margin-top:14px">
        <a class="plat-btn plat-btn-ghost" href="courses/">Back to catalogue</a>
      </div>
    </section>

    <section class="plat-card">
      <h2>Payment</h2>
      <p class="sub">You will be taken to the payment provider to complete a real payment. EkGuru never stores card details.</p>
      <div class="plat-btn-row">
        <button class="plat-btn plat-btn-primary" type="button" data-checkout>Continue to payment</button>
      </div>
      <div style="height:16px"></div>
      <div data-checkout-status role="status" aria-live="polite"></div>
      <div class="plat-note" style="margin-top:14px">
        <span class="ico" aria-hidden="true">🛠️</span>
        <span>Online payment is in maintenance and is not available right now. No order is placed and no payment is taken until the payment service is live.</span>
      </div>
    </section>
  </div>

  <div class="plat-note" style="margin-top:20px">
    <span class="ico" aria-hidden="true">🔒</span>
    <span>EkGuru does not run a legacy card form, Razorpay or PayPal flow on this site. Payment happens only through the approved payment service once it is available. See the <a href="refund-policy.html">refund policy</a>.</span>
  </div>"""

PAYMENT_BODY = """  <nav class="plat-crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> › <a href="checkout.html">Checkout</a> › Payment</nav>
  <div class="plat-head">
    <h1>Payment status &amp; receipt</h1>
    <p>Check the status of a payment and view a receipt once a payment has completed.</p>
  </div>

  <div class="plat-grid cols-2">
    <section class="plat-card">
      <h2>Payment status</h2>
      <p class="sub">A real payment shows its real status here.</p>
      <div data-state-loading></div>
      <div class="plat-btn-row" style="margin-top:14px">
        <a class="plat-btn plat-btn-ghost" href="checkout.html">Back to checkout</a>
      </div>
    </section>

    <section class="plat-card">
      <h2>Receipt</h2>
      <p class="sub">A receipt is generated only after a payment is confirmed by the payment service.</p>
      <div data-state-loading></div>
    </section>
  </div>

  <div class="plat-note" style="margin-top:20px">
    <span class="ico" aria-hidden="true">🛠️</span>
    <span>Online payment is in maintenance. No payment status or receipt is shown for a payment that has not happened, and EkGuru never fabricates a confirmation. See the <a href="refund-policy.html">refund policy</a>.</span>
  </div>"""

REFUND_BODY = """  <nav class="plat-crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> › Refund policy</nav>
  <div class="plat-head">
    <h1>Refund policy</h1>
    <p>How refunds work for paid EkGuru services, and how to request one.</p>
  </div>

  <div class="plat-legal">
    <h2>1. Scope</h2>
    <p>This policy applies to paid services offered through EkGuru once online payment is available. Free lessons, tools and practice on EkGuru require no payment and are not refundable because there is nothing to refund.</p>

    <h2>2. Before you pay</h2>
    <p>EkGuru does not take payment on this site until the payment service is live and the price for the service is shown to you before you confirm. If you are not shown a price, do not pay.</p>

    <h2>3. Requesting a refund</h2>
    <ul>
      <li>Contact <a href="contact/">EkGuru support</a> from the email address used for the payment.</li>
      <li>Include the service name and the date of payment. EkGuru does not need, and will not ask for, your full card number, UPI PIN or online-banking credentials.</li>
      <li>Refunds are processed by the payment provider that processed the original payment.</li>
    </ul>

    <h2>4. Eligibility</h2>
    <ul>
      <li>A service that was not delivered as described is eligible for a refund.</li>
      <li>Refund timing depends on the payment provider and your bank or wallet, not on EkGuru.</li>
      <li>EkGuru does not offer refunds for a service that was delivered and used as described, except where local law provides otherwise.</li>
    </ul>

    <h2>5. No fabricated charges</h2>
    <p>EkGuru does not charge you without a real, confirmed payment. If you see a charge you did not authorise, contact your payment provider and EkGuru support. This policy does not limit any rights you have under applicable law.</p>
  </div>"""

MAINTENANCE_BODY = """  <div class="status-page">
    <div class="big" aria-hidden="true">🛠️</div>
    <h1>EkGuru is temporarily under maintenance</h1>
    <p>A part of EkGuru is being updated. The pages that need this service are unavailable for a short time. Your learning lessons and tools remain available.</p>
    <div class="plat-btn-row">
      <a class="plat-btn plat-btn-primary" href="index.html">Back to home</a>
      <a class="plat-btn plat-btn-ghost" href="learn/">Keep learning</a>
    </div>
    <p class="hint" style="margin-top:22px">If the problem persists, contact <a href="contact/">EkGuru support</a>.</p>
  </div>"""

ERROR_BODY = """  <div class="status-page">
    <div class="big" aria-hidden="true">⚠️</div>
    <h1>Something went wrong</h1>
    <p>The page you were looking for could not be loaded. This may be a temporary problem, or the address may be wrong.</p>
    <div class="plat-btn-row">
      <a class="plat-btn plat-btn-primary" href="index.html">Back to home</a>
      <a class="plat-btn plat-btn-ghost" href="contact/">Contact support</a>
    </div>
  </div>"""

# slug, title, description, robots, ad_class, body
PAGES = [
    ("account", "EkGuru Account — Sign in & settings",
     "Sign in to EkGuru with Google and manage your profile, language and notification preferences. No password login.",
     ROBOTS_NOINDEX, "TRANSACTIONAL", ACCOUNT_BODY),
    ("dashboard", "Student Dashboard — EkGuru",
     "Your EkGuru student dashboard for bookings and learning. Sign in with Google to see your own activity.",
     ROBOTS_NOINDEX, "TRANSACTIONAL", DASHBOARD_BODY),
    ("tutor-dashboard", "Tutor Dashboard — EkGuru",
     "Tutor dashboard for managing your EkGuru profile, availability and student bookings.",
     ROBOTS_NOINDEX, "TRANSACTIONAL", TUTOR_DASHBOARD_BODY),
    ("bookings", "Booking Management — EkGuru",
     "Book a lesson with an EkGuru tutor or manage your existing bookings.",
     ROBOTS_NOINDEX, "TRANSACTIONAL", BOOKINGS_BODY),
    ("checkout", "Checkout — EkGuru",
     "Review your EkGuru selection before paying. Payment is completed with the approved payment service.",
     ROBOTS_NOINDEX, "TRANSACTIONAL", CHECKOUT_BODY),
    ("payment", "Payment Status & Receipt — EkGuru",
     "Check the status of an EkGuru payment and view a receipt after a payment has completed.",
     ROBOTS_NOINDEX, "TRANSACTIONAL", PAYMENT_BODY),
    ("refund-policy", "Refund Policy — EkGuru",
     "How refunds work for paid EkGuru services and how to request one.",
     ROBOTS_NOINDEX, "INFORMATIONAL", REFUND_BODY),
    ("maintenance", "Service Maintenance — EkGuru",
     "EkGuru is briefly under maintenance. Learning lessons and tools remain available.",
     ROBOTS_NOINDEX, "INFORMATIONAL", MAINTENANCE_BODY),
    ("error", "Page Not Available — EkGuru",
     "The EkGuru page you were looking for could not be loaded.",
     ROBOTS_NOINDEX, "INFORMATIONAL", ERROR_BODY),
]


def render(slug, title, description, robots, ad_class, body) -> str:
    canonical = f"{BASE}/{slug}.html"
    return Template(HEAD_TMPL).substitute(
        slug=slug, title=title, description=description,
        canonical=canonical, robots=robots, ad_class=ad_class, body=body,
    )


def build(check: bool) -> int:
    tmp = None
    if check:
        tmp = tempfile.mkdtemp(prefix="ekguru-platform-")
    written = 0
    for slug, title, desc, robots, ad_class, body in PAGES:
        html = render(slug, title, desc, robots, ad_class, body)
        path = Path(tmp or ROOT) / f"{slug}.html"
        path.write_text(html, encoding="utf-8")
        if not check:
            written += 1
    if check:
        stale = []
        for slug, *_ in PAGES:
            want = Path(tmp) / f"{slug}.html"
            got = ROOT / f"{slug}.html"
            if not got.exists() or got.read_text(encoding="utf-8") != want.read_text(encoding="utf-8"):
                stale.append(slug)
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)
        if stale:
            print("STALE " + ", ".join(stale))
            return 1
        print(f"ok    all {len(PAGES)} platform page(s) are current")
        return 0
    print(f"wrote {written} platform page(s)")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    return build(args.check)


if __name__ == "__main__":
    sys.exit(main())
