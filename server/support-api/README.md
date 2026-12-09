# EkGuru Support API checkout

This is only for optional one-time contributions on /support/. It does not reuse the legacy TEST-mode Apps Script or the book checkout Worker or database. The hosted Razorpay and PayPal links remain in place. They do not list payer names on EkGuru.

## Running the checks

Use Node.js 24 or later and run `node --test server/support-api/worker.test.mjs` from the repository root. The tests use isolated in-memory SQLite and a mocked Razorpay API. Run `python3 tools/build-public-dist.py --check` to verify that server code never reaches the public website artifact.

## Safe rollout

1. Use a dedicated D1 database, not the book checkout database. Apply the support migration, then set up the Worker using the example configuration, with order creation **disabled**.
2. For testing, use a separate D1 database, designated preview origin in both `SHOP_ORIGIN` and `SANDBOX_ORIGIN`, and only Test Mode credentials. The production origin cannot enable checkout with Test Mode credentials.
3. Confirm the approved Razorpay account and use case before going live. Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and a dedicated `RAZORPAY_WEBHOOK_SECRET` directly in Cloudflare as Worker secrets. Never put them in Git, chat, browser code, or the example configuration. Do not rotate a key shared with Books without coordinating that cutover separately.
4. In Razorpay, configure the Live Mode webhook at `https://support-pay.ekguru.shop/webhooks/razorpay` with the matching dedicated secret and the `payment.captured` and `order.paid` events. Confirm the account's payment capture settings. A successful authorization alone does not list a supporter or confirm payment.
5. Check the new endpoint, CORS from `https://ekguru.shop`, existing hosted links, and the sandbox sequence before changing `SUPPORT_CHECKOUT_ENABLED`. Do not make real payments merely to smoke-test the deployment.
6. To pause new API payments, set `SUPPORT_CHECKOUT_ENABLED=false`; the hosted links stay in place and in-flight callbacks or webhooks can still be verified.

The public endpoint returns only a chosen display name for a captured order with an explicit opt-in stored at order creation. It does not serve payment IDs, amounts, email, phone, credentials, legacy rows, or user-controlled callback fields.
