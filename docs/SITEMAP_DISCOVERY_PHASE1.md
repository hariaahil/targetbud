# Phase 1 — Sitemap discovery

TargetBud's public homepage now exposes a separate, user-triggered **Discover sitemap URLs** action. It does not start a crawl or alter the existing single-page audit.

## API

POST /api/sitemap-discovery with JSON { "domain": "example.com" } returns:

- Submitted domain and normalized origin.
- robots.txt retrieval status and sitemap directives.
- Sitemap documents checked, including sitemap indexes and nested child sitemaps.
- Deduplicated same-origin URLs, normalized by removing fragments and common tracking parameters.
- Per-source HTTP status, document type, discovered URL count and invalid location count.
- Parsing, access, redirect and safety-limit errors.

## Safety limits

- Public HTTP(S) domains only; no credentials, IP literals, local/reserved hostnames or custom ports.
- Sitemap locations and redirects must remain on the submitted origin.
- Manual redirects are revalidated at every hop.
- 8-second request timeout, 2 MB per sitemap response, maximum 50 sitemap documents and 10,000 discovered URLs.
- Cloudflare's global_fetch_strictly_public compatibility flag remains enabled.
- Discovery runs only after an explicit user action. No cron triggers or scheduled background processing are added.

## Scope

This phase discovers and displays sitemap URLs. It does not crawl those pages or generate a site-wide SEO report; that belongs to Phase 2 and later.
