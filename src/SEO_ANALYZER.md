# TargetBud SEO Analyzer

The SEO Analyzer is served at `/tools/seo-analyzer` on the main TargetBud domain. It is a separate Vite HTML entry so its title, description, canonical URL and Open Graph metadata are present in the initial response. SiteForge continues to use the existing `index.html` and `src/main.jsx` entry.

## Included

- Read-only scan of one public HTTP(S) page.
- Page title and description checks, H1/H2 counts, canonical URL, robots/noindex directives, Open Graph title/description, mobile viewport, image alt attributes, JSON-LD presence and document language.
- Score, issue summaries, actionable recommendations, page details, copyable summary and print-to-PDF report.
- Optional, clearly labelled AdSense placements.
- Dedicated page audit endpoint at `/api/analyze` and technical audit endpoint at `/api/technical`.
- Technical checks for final HTTP status, HTTPS, redirect destination, root robots.txt, root sitemap.xml markup, and up to eight sampled same-origin links.
- Bounded deep crawl of up to eight same-origin HTML pages discovered from sitemap and page links.
- Duplicate title/description detection across the sampled pages, word-count and heading summaries, basic frequent-topic term extraction, image-alt counts, internal/external link counts, hreflang and pagination annotations.
- JSON-LD syntax parsing and type detection (not full Schema.org or Google rich-result validation).
- Optional Google PageSpeed Insights mobile Lighthouse categories and lab diagnostics.
- Recent audit history stored locally in the visitor's browser (not cloud-synced).
- Technical checks run read-only and use public-address DNS validation, pinned connections, redirect revalidation, byte caps and timeouts.

## AdSense configuration

Set these Vercel environment variables after AdSense approval and ad-slot creation:

- `VITE_ADSENSE_CLIENT` — publisher client ID (for example, `ca-pub-...`).
- `VITE_ADSENSE_SEO_TOP_SLOT` — responsive ad slot below the analyzer form.
- `VITE_ADSENSE_SEO_REPORT_SLOT` — responsive ad slot below the audit report.

If these values are absent, ad placements are not rendered. Do not add test clicks or deceptive ad UI.

## Production rate limiting

Configure these server-side Vercel environment variables before enabling production traffic:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`
- `GOOGLE_PAGESPEED_API_KEY` — optional Google PageSpeed Insights API key to enable mobile Lighthouse diagnostics. Without it, the report clearly marks PageSpeed as not configured.

The endpoint uses Upstash Redis for a shared per-IP quota (12 scans per 60 seconds). It hashes the client address before using it as a Redis key. In production, requests fail closed with HTTP 503 if the distributed limiter is not configured or unavailable. The in-memory limiter is only a local/preview fallback.

## Scanner safety boundaries

- Only HTTP and HTTPS are accepted; only standard web ports are allowed.
- DNS answers are resolved and checked before connection. The request is pinned to the vetted IP to reduce DNS-rebinding/SSRF risk.
- Redirects are followed manually and every destination is resolved and checked again.
- Credentials in URLs, private/reserved address ranges, localhost, non-HTML responses and oversized pages are rejected.
- Request timeouts, redirect limits, a response-byte cap, per-instance request throttling and concurrency limits reduce abuse.
- The scanner never logs in, submits forms or changes the target website.

The shared Upstash limiter is the production control. The in-memory limiter is only a local/preview fallback and must not be relied on for public production traffic.

## Scope

This is an on-page HTML audit, not a ranking predictor. It does not execute page JavaScript, crawl multiple URLs, measure Core Web Vitals, verify Google indexing, evaluate backlinks or validate Schema.org data. The UI states these limitations so users do not mistake missing signals for confirmed ranking issues.

## Build and route

The Vercel project root is `src`. Vite builds both `index.html` (existing SiteForge) and `seo-analyzer.html` (TargetBud SEO Analyzer). `vercel.json` rewrites `/tools/seo-analyzer` to the dedicated SEO Analyzer HTML entry and preserves the existing SiteForge fallback route.
