# Phase 2 — On-demand website crawl

Phase 2 adds an explicit **Start website crawl** action after sitemap discovery. It uses the discovered URL inventory as crawl seeds and follows same-origin internal links to build a bounded crawl.

## API

`POST /api/website-crawl` accepts JSON with:
- `domain`: submitted public domain/origin.
- `urls`: URL array returned by Phase 1 sitemap discovery.
- `maxPages`: requested page cap, clamped to 1–50.

The response includes page-level requested/final URL, HTTP status, fetch state, title, canonical URL and error; plus totals for fetched pages, HTTP errors, failed pages, robots exclusions, duplicate canonical aliases, discovered links and unvisited queued pages.

## Crawl behavior and limits

- Runs only in response to an explicit API request initiated by the user.
- Checks `robots.txt` before crawling; a robots server error or inaccessible robots file stops the crawl rather than guessing permission.
- Uses the TargetBudBot user-agent group when present, otherwise `User-agent: *`; longest matching Allow/Disallow rule wins.
- Starts with the homepage and same-origin sitemap URLs, then follows same-origin internal HTML links.
- Cross-origin seeds and redirects are rejected; fragments are removed and repeated URLs are not fetched twice.
- Four concurrent requests, at most 50 pages, 6-second per-request timeout, one retry for request failures and 1 MB maximum HTML response per page.
- Non-HTML pages, HTTP errors, robots exclusions and fetch failures are recorded without stopping the rest of the crawl.
- Browser cancellation aborts the request and is propagated to in-flight page fetches.
- TargetBud's own public crawler is restricted to exactly `https://targetbud.com`; it never scans `www`, `insights`, `seo`, or other TargetBud subdomains.

## Scope

This phase creates a page inventory and basic crawl diagnostics. It does not yet generate the full technical SEO issue scoring/report, persist a new crawl history, or add scheduled/background processing. The existing single-page audit, authentication and audit history remain separate and unchanged.
