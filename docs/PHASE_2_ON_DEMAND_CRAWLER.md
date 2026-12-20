# Phase 2 — On-demand sitemap website crawl

## Scope
Phase 2 adds a user-triggered sitemap crawl for the visitor-submitted public website domain. It is separate from Direct URL Analysis: the direct analyzer checks only the submitted page, while this mode discovers and checks pages explicitly listed in the site's sitemap XML.

## Discovery and crawl contract
- The visitor enters a domain and explicitly presses **Crawl sitemap URLs**.
- The crawler reads the origin's `robots.txt`, discovers `Sitemap:` directives, checks standard sitemap locations, and expands nested sitemap indexes.
- Only valid HTTP(S) page URLs on the exact submitted origin that appear in discovered sitemap `urlset` documents are eligible.
- The homepage is not automatically added unless it appears in the sitemap.
- HTML links found on crawled pages are never enqueued. Sitemap-only mode must not silently become a link-following crawler.
- Applicable Googlebot-specific robots rules take precedence; otherwise wildcard rules apply. URLs disallowed by those rules are reported as blocked and are not requested. This simulates Google's robots policy; it does not assert that Google has crawled or indexed any URL.
- Redirect destinations are revalidated against the submitted origin. Cross-origin redirects are rejected.
- No scheduled jobs, cron triggers, queues, background refreshes, or report-delivery jobs are created.

## Safety and execution model
- Public HTTP(S) domains only; reject credentials, local/private-style hostnames, IP literals, non-standard ports, and off-origin sitemap locations.
- Sitemap discovery is bounded to 50 sitemap documents and 10,000 page URLs.
- Page crawling is bounded to 100 fetched pages and three concurrent requests.
- Page requests use manual redirect handling, an 8-second timeout, one retry for transient HTTP/network failures, and a 1 MB HTML response limit.
- A missing `robots.txt` (404) means no robots rules were published; a robots server error stops the crawl.
- Client cancellation aborts the active API request; the Worker passes the request signal to outbound page fetches.
- The crawler records discovered, crawled, blocked, failed, duplicate, and truncated counts, along with sitemap source metadata and per-page results. It skips non-HTML resources.

## API
`POST /api/site-crawl`

Request:
```json
{ "domain": "example.com" }
```

The `domain` field accepts a domain or a URL; only its origin is used. The legacy `url` field is also accepted as an alias. There is no default target: a submitted domain is required. If no valid same-origin sitemap URLs are found, the API returns a clear client error.

## Current limitations
- This phase returns a bounded crawl report after the synchronous request completes; it does not persist a crawl history record or provide server-pushed per-page progress events.
- The 100-page cap is a safety ceiling, not a promise that every sitemap URL on a large site will be crawled.
- HTML is inspected as returned by the server; JavaScript-rendered content is not executed.
- Canonical duplicates are identified when multiple crawled pages declare the same valid same-origin canonical URL. Canonical tags are evidence; they do not cause additional URLs to be fetched.
