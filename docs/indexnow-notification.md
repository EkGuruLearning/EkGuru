# Manual IndexNow notification

This change adds a **manual**, explicitly confirmed workflow for telling IndexNow about a small batch of changed pages. It does not run automatically on each push and it does not notify Google, every AI service, or guarantee indexing or visitors. The workflow is available only after it is merged into the default branch.

## Notify only after deployment

1. Verify the relevant content is live and has changed; avoid repeatedly submitting an unchanged sitemap.
2. Open GitHub Actions → **Notify IndexNow of changed pages** → **Run workflow** on `main`.
3. Supply 1–100 changed, full `https://ekguru.shop/` canonical URLs, one per line. Type `SEND` in the confirmation field. Example changed URLs must be checked at the time of use; do not submit private, draft-noindex, noncanonical, deleted or query URLs with this workflow.
4. Inspect the job output. HTTP 200 means the endpoint received the batch. HTTP 202 means received with key validation pending. Neither proves engines crawled, indexed, ranked or cited a page. HTTP errors and preflight failures fail the job; no automatic retry occurs.

Offline preview: put URLs in a local UTF-8 file and run `python3 tools/indexnow-submit.py --input path/to/urls.txt`. This checks repository sitemap membership, local page eligibility and the local key; it does not send anything. The actual `--send` additionally requires `INDEXNOW_CONFIRM=SEND`, validates the live robots policy for Bingbot, key file, HTTP responses, canonicals and noindex, and makes a single JSON POST to the fixed IndexNow endpoint. Redirects are rejected and requests cannot target other domains. Live preflight uses an ordinary diagnostic user agent, not a verified crawler IP, and cannot prove a provider is not blocked by a CDN or firewall.

IndexNow documents that participating engines share notifications: https://www.indexnow.org/documentation. Sitemap discovery and separate submission through verified Search Console/Bing Webmaster accounts remain useful; access to those accounts and real traffic data is not available here. Robots policy and terms for AI training remain unchanged. The legacy admin browser code could not read the endpoint response and wrongly claimed automatic/confirmed submission; it now points to the workflow instead. `admin.html` is excluded from the public Pages deploy and robots.txt is not access control.
