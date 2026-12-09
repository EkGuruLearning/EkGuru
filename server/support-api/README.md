# EkGuru Support API checkout

This is only for optional one-time contributions on /support/. It does not reuse the legacy TEST-mode Apps Script or the book checkout Worker or database. The hosted Razorpay and PayPal links remain in place. They do not list payer names on EkGuru.

## Running the checks

Use Node.js 24 or later and run `node --test server/support-api/worker.test.mjs` from the repository root. The tests use isolated in-memory SQLite and a mocked Razorpay API. Run `python3 tools/build-public-dist.py --check` to verify that server code never reaches the public website artifact.

## Safe rollout

1. Apply both migrations only to the dedicated Support D1 database. Deploy the Worker with the example configuration and its five-minute schedule. Do not reuse the Books or legacy Apps Script configuration.
2. Add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` as two server-only Cloudflare secrets. Never put them in Git, chat, browser code, or the example configuration. Do not rotate a key shared with Books without coordinating that cutover separately.
3. Set `SUPPORT_CHECKOUT_ENABLED=true` to arm checkout. The public button remains hidden until a recent authenticated read from Razorpay succeeds using these exact keys. Test Mode remains blocked on the production origin. Never make a real payment just to smoke-test deployment.
4. No Razorpay webhook is required for this setup. Each scheduled run probes credentials without retaining provider data, then checks a small, indexed batch of known pending Support orders. This read-only recovery retries with backoff for up to seven days. It never authorizes or captures funds and relies on the merchant's Razorpay capture settings. An optional signed webhook can still be configured independently using a dedicated secret if explicitly needed.
5. To pause new API payments, set `SUPPORT_CHECKOUT_ENABLED=false`; hosted links stay in place and in-flight payments can still be verified automatically. The provider probe authenticates the keys only; it does not prove that a live payment can be captured.

The public names endpoint only returns chosen names from verified, captured orders with explicit opt-in stored at creation. EkGuru DB's `supporters_api` tab is a mirror of this public-name list, not a payment ledger and not an approval source. Transaction verification remains private in the dedicated Support D1. Neither surface exposes payment references, contact details, credentials, unrelated data, nor unconsented names.
