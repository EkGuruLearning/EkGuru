# EkGuru Support API checkout

This is only for optional one-time contributions on /support/. It does not reuse the legacy TEST-mode Apps Script or the book checkout Worker or database. The hosted Razorpay and PayPal links remain in place. They do not list payer names on EkGuru.

## Running the checks

Use Node.js 24 or later and run `node --test server/support-api/worker.test.mjs` from the repository root. The tests use isolated in-memory SQLite and a mocked Razorpay API. Run `python3 tools/build-public-dist.py --check` to verify that server code never reaches the public website artifact.

## Safe rollout

1. Apply the migrations in order only to the dedicated Support D1 database. Deploy the Worker with the example configuration and its five-minute schedule. Do not reuse the Books or legacy Apps Script configuration.
2. Add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` as two server-only Cloudflare secrets. Never put them in Git, chat, browser code, or the example configuration. Do not rotate a key shared with Books without coordinating that cutover separately.
3. Set `SUPPORT_CHECKOUT_ENABLED=true` to arm checkout. The public button remains hidden until a recent authenticated read from Razorpay succeeds using these exact keys. Test Mode remains blocked on the production origin. Never make a real payment just to smoke-test deployment.
4. No Razorpay webhook is required for this setup. Each scheduled run probes credentials without retaining provider data, then checks a small, indexed batch of known pending Support orders. This read-only recovery retries with backoff for up to seven days. It never authorizes or captures funds and relies on the merchant's Razorpay capture settings. An optional signed webhook can still be configured independently using a dedicated secret if explicitly needed.
5. To pause new API payments, set `SUPPORT_CHECKOUT_ENABLED=false`; hosted links stay in place and in-flight payments can still be verified automatically. The provider probe authenticates the keys only; it does not prove that a live payment can be captured.

## EkGuru DB reporting

- Private `support_payments`: the scheduled connector exports each verified, captured on-site Support API payment with its payment reference, amount, capture time and consent status. It must verify that the existing workbook is restricted and the ledger tab is not Google-published before any write. Hosted Razorpay / PayPal links and Book orders have no automatic export through this service.
- Public `supporters_api`: mirrors the verified public Support API snapshot, at most 15 entries. Newly opted-in supporters may explicitly share their chosen name, contribution amount and optional short note. Older name-only consent is never upgraded. The verification record in private Support D1 is authoritative; neither spreadsheet tab can grant consent.
- Notes are normalized, bounded, screened for contact details/links and always rendered as plain text. The public endpoint never returns payment references, phone, email, or details for non-consenting supporters.
