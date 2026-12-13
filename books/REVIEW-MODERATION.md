# Book review moderation

Product review forms submit using the existing EkGuru contact intake with topic `Book review`. The private EkGuru DB contacts tab is the source of truth; the `Book Reviews` tab is a filtered read-only formula view.

1. Check the original submission, publication consent, paid order reference and email against authorized order records. Do not approve reviews that cannot be verified, duplicate reviews or reviews containing private information. Do not exclude genuine negative reviews simply because of the rating.
2. Record moderation in the private source queue. Do not edit the formula view.
3. For approved reviews, maintain `books/approved-reviews.json` as an array of public-only objects with keys `productId`, `stars` (integer 1–5), `name` (consented display name), `title`, `text`, and optional `date`. Never include order references, email, phone or payment details. Deploy using the normal website release path.
4. Remove publication if consent is withdrawn or private details are discovered. Aggregate stars are calculated exclusively from the published list.

No test or fabricated reviews are included. A submitted review is not automatically verified or published. The initial approved feed is empty.
