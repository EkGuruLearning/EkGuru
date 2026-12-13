# Verified book reviews

The website uses only the checkout Worker's POST /book-reviews/verify and POST /book-reviews endpoints. Both authenticate against the paid pdf_orders record and require ownership of the product or an included book. Authentication uses the private checkout-session bearer or the original signed PDF download URL and matching purchase email. The download URL is never persisted in review storage or public output. Do not use the old generic contact intake for product reviews.

The pdf_book_reviews D1 table has unique buyer/product and order/product constraints. A successful submission is pending moderation. D1 is the source of truth; the Worker synchronizes rows to EkGuru DB > Verified Book Reviews using RAW cell writes and retries on the existing cron schedule. The old Book Reviews tab is historical, unverified contact intake and must not be used to publish reviews.

## Approval

1. Check the verified queue for consented, genuine, non-duplicated submissions. Do not remove genuine negative reviews because of their rating. Check refund/dispute status manually before publication if relevant (the existing checkout database has no refund state).
2. Record moderation status in the private Verified Book Reviews sheet.
3. Add approved entries only to books/approved-reviews.json: productId, stars (integer 1–5), name, title, text, optional date (ISO), verifiedPurchase: true. Do not copy private order IDs, customer emails, access tokens or download URLs.
4. Deploy through normal website release. Withdraw reviews if consent is withdrawn or private information is discovered.

A successful submission does not mean the review is already public. No fabricated reviews or ratings are included.

## Product gallery uploads

Upload genuine public-facing JPG, PNG, WebP, AVIF or JPEG images to books/media/<product-id>/, then register each file in books/product-media.json. For example:

```json
{"swar":[{"src":"media/swar/back-cover.webp","label":"Back cover"},{"src":"media/swar/sample-03.webp","label":"Sample page 3"}]}
```

The default cover and sample image are still loaded from covers/ and previews/. Additional images are rendered as thumbnails with arrows and an enlarged viewer. Do not upload the full paid PDF or private customer material. Keep preview images watermarked where appropriate. The UI supports up to 40 images per product, including defaults.

## Deployment maintenance

The checkout Worker ekguru-pdf-checkout was updated via Cloudflare's content-only API. The repository for the original Worker source was not located during this change; future Worker source deployments must incorporate the two review routes, D1 migration and Sheets sync, otherwise the frontend will fail closed.
