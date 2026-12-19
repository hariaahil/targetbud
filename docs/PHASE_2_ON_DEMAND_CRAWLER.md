# Phase 2 — On-demand website crawl

## Scope
Phase 2 adds a user-triggered full-site crawl for the canonical public website, `https://targetbud.com`. It builds on Phase 1 sitemap discovery and does not alter the existing single-page analyzer, authentication, or audit history.

## Safety and execution model
- The crawl runs only after the user presses **Run full-site crawl (targetbud.com)**.
- No scheduled jobs, cron triggers, queues, background refreshes, or report-delivery jobs are created.
- Only HTTPS URLs on the exact `targetbud.com` origin are eligible. `www.targetbud.com`, `insights.targetbud.com`, `seo.targetbud.com`, and all other subdomains are excluded.
- Redirect destinations and canonical targets are revalidated against the same exact origin.
- The crawler reads `robots.txt` before page requests. A missing file (404) means no robots rules were published; a robots server error stops the crawl.
- Page requests use manual redirect handling, an 8-second timeout, one retry for transient HTTP/network failures, and a 1 MB HTML response limit.
- Work is bounded to 100 URLs and three concurrent page requests. Sitemap discovery retains its own limits.
- Client cancellation aborts the active API request; the Worker passes the request signal to outbound page fetches.
- The crawler records HTTP status, fetch failures, robots-blocked URLs, canonical URLs, and duplicate canonical groups. It skips non-HTML resources.

## API
`POST /api/site-crawl`

Request:
```json
{ "url": "https://targetbud.com/" }
```

The URL is optional; the canonical homepage is used by default. Any URL outside the exact canonical origin is rejected. The response includes crawl summary counts, robots and sitemap metadata, and per-page results.

## Current limitations
- This phase returns a bounded crawl report after the synchronous request completes; it does not persist a crawl history record or provide server-pushed per-page progress events.
- The 100-page cap is a safety ceiling, not a promise that every page on a large site will be crawled.
- HTML is inspected as returned by the server; JavaScript-rendered links and content are not executed.
- Canonical duplicates are identified when multiple crawled pages declare the same valid canonical URL. Canonical tags are evidence, not an instruction to fetch another domain.
