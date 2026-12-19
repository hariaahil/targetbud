# TargetBud SEO Analyzer


> **Current deployment authority (2026-12-11): Cloudflare only, main branch only.** The SEO Analyzer and TargetBud parent app are served by the single Worker named `targetbud`. The canonical hosts are `seo.targetbud.com` and `targetbud.com`. No Vercel deployment is used. The current Worker deliberately returns HTTP 503 for all API routes until the Workers-compatible API migration passes security and integration tests. The implementation notes below describe existing SEO features and legacy Node handlers; any Vercel, Vercel Cron, or Node-runtime configuration is historical reference only and is not active production infrastructure. Do not enable scheduled jobs, provider-backed features, or public crawling until their Cloudflare equivalents are implemented and verified.


## Current Cloudflare runtime (source on main)

- `/api/analyze` and `/api/technical` use the native Worker implementation in `src/worker/seo-api.js`.
- The other exposed SEO API paths are routed through `src/worker/legacy-adapter.js`; Node compatibility supplies the supported crypto and Buffer APIs used by the existing handlers.
- Deep audit and enhancements use strict URL validation and Cloudflare public-only outbound fetch mode. Redirects are manually revalidated. Browserless rendering is disabled until provider-side SSRF protections are verified.
- Crawl jobs invoke deep audit in-process; they do not self-fetch the Worker or depend on a Vercel origin.
- Cron schedules in `src/wrangler.jsonc`: crawl worker every 5 minutes, keyword tracking at 02:00 UTC, scheduled reports at 03:00 UTC.
- The `SEO_RATE_LIMITER` binding applies 12 requests per minute per IP and route. Deep-audit daily quotas and monthly SERP provider budgets use service-role-only Supabase storage; Upstash is not required by the Cloudflare runtime.
- Supabase migrations `seo_audit_history`, `seo_tracking`, `seo_integrations`, `seo_deep_audit_quota` and `seo_serp_usage` have been applied and verified with RLS enabled.
- GitHub Actions run `48639233107` passed SEO tests, syntax checks, dependency audit, Vite production build and Wrangler dry-run validation.

**Deployment gate:** the deployed Worker currently has no secret bindings and has not been redeployed. Add `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` as Cloudflare Worker secrets before deploying. The public Supabase URL and anon key are configured as non-secret Worker vars and in `src/.env.production` for browser Supabase Auth. Do not attach custom domains or change DNS until the release is verified.

The SEO Analyzer is served at `/tools/seo-analyzer` on the main TargetBud domain. It is a separate Vite HTML entry so its title, description, canonical URL and Open Graph metadata are present in the initial response. SiteForge continues to use the existing `index.html` and `src/main.jsx` entry.

## Included

- Read-only scan of one public HTTP(S) page.
- Page title and description checks, H1/H2 counts, canonical URL, robots/noindex directives, Open Graph title/description, mobile viewport, image alt attributes, JSON-LD presence and document language.
- Score, issue summaries, actionable recommendations, page details, copyable summary and print-to-PDF report.
- Optional, clearly labelled AdSense placements.
- Dedicated page audit endpoint at `/api/analyze` and technical audit endpoint at `/api/technical`.
- Technical checks for final HTTP status, HTTPS, redirect destination, root robots.txt, root sitemap.xml markup, and up to eight sampled same-origin links.
- Configurable same-origin crawl: 8, 15 or 25 pages and 1–3 link levels, discovered from sitemap and internal links. The synchronous endpoint enforces hard ceilings and a bounded crawl-fetch budget.
- Durable background crawl jobs: authenticated queue creation/status/actions, worker lease/claim and retry handling, per-page progress updates, pause/resume/cancel controls, and daily/weekly recurring schedules. The Phase 1B SQL migration has been applied to the connected Supabase project; server configuration, Vercel Cron compatibility and runtime validation are still required.
- Duplicate title/description detection across the sampled pages, word-count and heading summaries, basic frequent-topic term extraction, image-alt counts, internal/external link counts, hreflang and pagination annotations.
- JSON-LD syntax parsing and type detection (not full Schema.org or Google rich-result validation).
- Optional Google PageSpeed Insights mobile Lighthouse categories and lab diagnostics.
- Recent audit history is stored locally and optionally cloud-synced for signed-in users through Supabase.
- Technical checks run read-only using the Cloudflare `global_fetch_strictly_public` flag, strict URL validation, manual redirect revalidation, byte caps and timeouts.

## AdSense configuration

After AdSense approval and ad-slot creation, configure these build-time variables in the Cloudflare Workers Builds environment for the TargetBud Worker:

- `VITE_ADSENSE_CLIENT` — publisher client ID (for example, `ca-pub-...`).
- `VITE_ADSENSE_SEO_TOP_SLOT` — responsive ad slot below the analyzer form.
- `VITE_ADSENSE_SEO_REPORT_SLOT` — responsive ad slot below the audit report.

If these values are absent, ad placements are not rendered. Do not add test clicks or deceptive ad UI.

## Production rate limiting

The following are legacy Node-handler variables only. They are not active in the current Worker runtime; do not treat them as configured production controls:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`
- `GOOGLE_PAGESPEED_API_KEY` — optional Google PageSpeed Insights API key to enable mobile Lighthouse diagnostics. Without it, the report clearly marks PageSpeed as not configured.

Legacy Node handlers used Upstash for shared request quotas. The Cloudflare runtime instead uses the `SEO_RATE_LIMITER` binding and Supabase service-only quota tables; Upstash is not required.

## Scanner safety boundaries

- Only HTTP and HTTPS are accepted; only standard web ports are allowed.
- The Worker enables `global_fetch_strictly_public` so outbound fetches are constrained to public Internet routing. URL validation rejects credentials, nonstandard ports, local/reserved hostnames and IP literals.
- Redirects are followed manually and every destination is resolved and checked again.
- Credentials in URLs, private/reserved address ranges, localhost, non-HTML responses and oversized pages are rejected.
- Request timeouts, redirect limits, a response-byte cap, per-instance request throttling and concurrency limits reduce abuse.
- The scanner never logs in, submits forms or changes the target website.

Cloudflare rate limiting is enforced before API adapter dispatch. Deep-audit daily quotas hash the authenticated Supabase user ID or guest IP and reserve one successful crawl per UTC day in the server-only `seo_deep_audit_usage` table. Failed crawls release the reservation.

## Scope

The one-shot deep-audit endpoint remains synchronous. Phase 1B adds a separate durable background-job path with per-page progress, pause/resume/cancel checks between page fetches, bounded worker leases and recurring schedules. The new path is code-present but not yet runtime-verified or enabled until its SQL migration and server configuration are applied. The core on-page HTML audit is not a ranking predictor. Separate optional modules provide bounded multi-page crawling, PageSpeed/CrUX data, Search Console indexing/query data, and third-party keyword/backlink estimates when configured. No module can guarantee rankings or fully validate Google's systems. The UI labels unavailable or heuristic signals so users do not mistake missing data for confirmed ranking issues.

## Cloudflare build and host routing

- One Vite build creates two HTML entries: `index.html` for `targetbud.com` and `seo-analyzer.html` for `seo.targetbud.com`.
- The canonical Cloudflare Worker is `targetbud`, defined by `src/worker/index.js` and `src/wrangler.jsonc`. Its host-aware router selects the correct entry and applies security headers.
- Static assets are served through the Worker's `ASSETS` binding. Both hostnames are intended to share the same Worker and API surface.
- The Worker dispatches `/api/analyze` and `/api/technical` to `src/worker/seo-api.js`; all other exposed SEO paths are mapped in `src/worker/legacy-adapter.js` to their existing handlers. The rate-limit binding is `SEO_RATE_LIMITER` (12 requests per minute per client IP and route, approximate per Cloudflare location). The `global_fetch_strictly_public` compatibility flag is enabled so outbound fetches are constrained to public Internet routing; application URL validation and per-redirect validation remain mandatory.
- The older launch-branch Worker is not the production Worker: it has a limited single-page analyzer and 501 responses for other routes, and its URL validation is not equivalent to DNS-pinned SSRF protection.
- Production build command from `src`: `npm install && npm run build`; production deploy command: `npm run deploy`.
- Cloudflare currently has no custom domains or routes attached to this Worker. Do not change DNS or attach domains until the API migration and browser/runtime tests pass.
- Cloudflare Workers Builds automation has been removed while the Worker is incomplete. Recreate a main-only build trigger after release readiness; do not add Vercel hosting or preview deployments.

## Legacy Node handler and scheduled-job notes

The remaining sections describe functionality implemented in the existing Node API handlers and their former scheduling model. They are a feature inventory/reference, not proof that these jobs are active on Cloudflare. Cloudflare Cron schedules are configured in source for crawl jobs, ranking checks and report delivery; they become active only after the Worker is deployed with the required secrets.

## Optional advanced integrations

The report now exposes optional integrations without making the free crawler dependent on paid services:

- **JavaScript-rendered snapshot:** headless-browser snapshots are disabled on Cloudflare until the Browserless provider confirms public-only egress and adequate SSRF protections. Do not configure `BROWSERLESS_TOKEN` before that review.
- **Google Search Console query data:** set `GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON` to the complete service-account JSON and optionally `GOOGLE_SEARCH_CONSOLE_SITE_URL` to the exact URL-prefix or domain property registered in Search Console. Add the service-account email as a permitted user of that property. This returns query clicks, impressions, CTR and average position for a recent finalized date range. Search Console is free, but requires property authorization.
- **Keyword search-volume, organic difficulty and competition estimates:** set `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD`. Optional `DATAFORSEO_LOCATION_CODE` defaults to India (2356); `DATAFORSEO_LANGUAGE_CODE` defaults to English. Keyword volume, organic difficulty and Ads competition are separate paid third-party estimates and should be enabled only for a paid plan or controlled trial.
- **Backlink summary:** uses the same DataForSEO credentials and returns provider-index backlink/referring-domain estimates. This is a paid data source, not Google's backlink database.

The advanced endpoint is `/api/seo-enhancements`. Provider credentials are server-side only and must never use a `VITE_` prefix. If a provider is not configured, the report explains which integration is unavailable and the core SEO scan continues.

## Structured-data diagnostics

The deep crawl now parses JSON-LD and applies a small set of common required-property checks for recognized types (for example, Organization, Product, Article, Event and Recipe). These are practical lint rules, not a complete Schema.org vocabulary validator and not Google's Rich Results Test. A missing property is a review prompt; requirements vary by type and search feature.

## Integration cost model

The standard crawler and local structured-data linting do not require a paid data API. Google Search Console access is free. Browser rendering and DataForSEO keyword/backlink datasets can incur third-party charges. Keep those credentials disabled on the free tier until usage, pricing and subscription controls are ready.

- Google URL Inspection API: with the Search Console service account configured, the report also checks Google's indexing verdict, coverage state, fetch and robots status, canonical URLs and last crawl timestamp for the submitted URL.
- Chrome UX Report field metrics: when Google PageSpeed Insights returns field data, the report displays available page- or origin-level LCP, INP and CLS percentiles. Field data may be unavailable for low-traffic pages; Lighthouse lab results remain separate.

- Cloud-synced history is optional and uses Supabase Auth. Set client build variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; set server variables `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. Run `src/supabase/seo-audit-history.sql` once in the Supabase SQL editor. The server validates the user's access token before reading or writing rows; the service-role key stays server-side.


## SERP keyword ranking lookup

The analyzer includes a manual keyword ranking lookup at `/api/serp`. It does not run automatically during a website audit; a visitor must submit a keyword, country and device. The backend normalizes provider responses into one result format and checks whether the audited domain appears in the returned organic results.

Provider order:

1. Bright Data Google SERP API (`BRIGHTDATA_API_KEY`, `BRIGHTDATA_SERP_ZONE`).
2. SerpApi Google Search API (`SERPAPI_API_KEY`).
3. Self-hosted SearXNG (`SEARXNG_BASE_URL`, optional `SEARXNG_API_KEY`).

Bright Data and SerpApi are actual Google SERP sources. SearXNG is a self-hosted metasearch fallback and must be labelled as metasearch data, not an exact Google ranking. Provider fallback occurs only when a configured provider cannot return results or its configured monthly request budget is exhausted.

Cloudflare applies per-route rate limiting. Monthly provider budgets use the Supabase service-only `seo_serp_monthly_usage` table and `reserve_seo_serp_monthly_usage` RPC. Configure:

- `SERP_BRIGHTDATA_MONTHLY_LIMIT` — defaults to 5000 requests.
- `SERP_SERPAPI_MONTHLY_LIMIT` — defaults to 250 requests.
- `SERP_SEARXNG_MONTHLY_LIMIT` — defaults to 1000 requests.
- No Upstash credentials are required for Cloudflare SERP quotas. The Worker requires `SUPABASE_SERVICE_ROLE_KEY` to call the quota RPC.

The endpoint limits each IP to three SERP lookups per UTC day and reserves monthly provider usage before calling a provider. A reservation is intentionally conservative: provider failures may still consume the configured internal allowance. No provider is called from the normal audit flow, and the frontend never receives provider credentials. The monthly limits are TargetBud's own caps, not a guarantee that a provider's account plan includes that number of free searches. Set each cap at or below the current allowance shown in that provider account. When all configured providers reach their caps, the endpoint stops and returns an unavailable response; it does not spend beyond the configured budgets.

Bright Data's parsed Google response uses `brd_json=1`; SerpApi uses its Google Search JSON endpoint; SearXNG requires JSON output to be enabled in the instance configuration. Review provider plan terms and quotas before enabling public access. SERP positions vary by country, language, device, personalization and time, and are a snapshot rather than a ranking guarantee.


## Advanced SEO workspace modules

The report now includes a separate advanced workspace served by \`/api/seo-suite\`:

- **Keyword research:** DataForSEO Labs keyword suggestions and related keywords, approximate search-volume/difficulty fields when returned, heuristic search-intent labels, and token-overlap keyword clusters.
- **Competitor discovery:** DataForSEO Labs competing-domain estimates for the selected country/language.
- **Content gaps:** DataForSEO Labs domain-intersection results comparing the analyzed domain with one competitor.
- **Backlink explorer:** DataForSEO backlink summary, up to 100 backlink rows and up to 100 referring-domain rows, including source/target URLs, anchor text, follow status and available provider rank fields.
- **Content optimizer:** local editorial checklist for title, description, target phrase, headings, content depth and related terms. It requires the user to paste the page content. Its score is a heuristic, not a Google score; keyword density and word-count checks are not ranking prescriptions.
- **Local SEO checklist:** page-signal checks for local business schema, NAP/contact details, local wording, maps link and hours. It does not access Google Business Profile or validate map-pack rankings.

These research datasets require server-side \`DATAFORSEO_LOGIN\` and \`DATAFORSEO_PASSWORD\`, and may incur provider charges. Set \`DATAFORSEO_LOCATION_CODE\` and \`DATAFORSEO_LANGUAGE_CODE\` to match the target market. The endpoint uses the Cloudflare rate-limit binding. Provider output is third-party index data, not a guarantee of Google's complete keyword or backlink graph.

## Scheduled rank tracking and alerts

- Signed-in users can save up to 50 keyword/domain pairs. The API uses Supabase Auth and the service role only on the server.
- Run \`src/supabase/seo-tracking.sql\` in the Supabase SQL editor after the audit-history migration. It creates tracked-keyword and rank-history tables with per-user RLS.
- Configure \`SUPABASE_URL\`, \`SUPABASE_ANON_KEY\`, and \`SUPABASE_SERVICE_ROLE_KEY\`.
- Configure \`SERPAPI_API_KEY\` for daily scheduled Google SERP snapshots.
- Vercel Cron calls \`/api/seo-tracking\` daily at 03:00 UTC. Set \`CRON_SECRET\` in Vercel so the scheduled request is authenticated.
- \`SEO_TRACKING_DAILY_LIMIT\` caps the number of saved keywords checked per daily run (default 50, maximum 500). If more are saved, remaining items wait for the next run.
- Each new rank record is stored in \`seo_rank_history\`. Optional \`SEO_ALERT_WEBHOOK_URL\` receives a Slack-compatible text webhook when a tracked keyword first reaches the default top-10 threshold. Do not expose this URL to the browser.

Scheduled tracking becomes active after the Worker is deployed with `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` and `SERPAPI_API_KEY`. The webhook is optional; no email delivery provider is included. Cron availability depends on the Vercel plan and project configuration.

## Configurable crawl controls

- The deep audit accepts `crawl.pageLimit` values of 8, 15 or 25 and `crawl.maxDepth` values of 1, 2 or 3. Invalid values fall back to the safe defaults (8 pages, depth 1).
- The UI exposes Quick (8), Standard (15) and Extended (25) page limits plus depth selection.
- The crawler stays same-origin, uses the existing public-IP/redirect/timeout/response-size protections, and has hard internal crawl-fetch and 18-second page-crawl time budgets. A requested limit is a ceiling, not a promise that every discovered page will be fetched. The optional PageSpeed integration runs separately and may add time.
- Live progress, pause/resume and scheduled full-site crawls are not implemented in this synchronous phase. They should be built as authenticated durable jobs with per-tenant quotas, cancellation and worker time budgets—not as a long-running browser request.

## Release checklist

The new modules have not been build-, runtime-, provider-, security- or end-to-end-tested in this implementation pass. Before release, validate DataForSEO task payloads and account quotas, Supabase migrations/RLS, cron authentication and schedule, SERP response normalization, webhook delivery, and the full responsive UI. Do not treat provider fields as guaranteed when a provider omits them.


## Rank tracking controls and data export

- Each saved keyword can have an independent alert threshold: Off, Top 3, Top 5, Top 10, Top 20, Top 50 or Top 100. The scheduled job sends a webhook notification when a newly checked rank crosses into the configured threshold. This is a transition alert, not a notification on every daily run.
- Tracking can be paused and resumed without deleting its historical rank records. Removing a tracked keyword deletes its associated rank history through the database foreign key cascade.
- Keyword research, competitor lists, content-gap results, backlink samples and referring-domain samples can be exported as CSV from the workspace. Exports contain only the rows currently returned to the browser; they do not trigger additional provider calls.
- The CSV export is generated locally in the browser. Review exported data before sharing because it may contain URLs, keyword research and competitor information.


## Competitor rank comparisons and audit history

- Rank tracking accepts a custom domain as well as the analyzed website's domain. Add the same keyword for multiple domains to compare their latest observed positions side by side.
- Each tracked keyword/domain pair retains its own daily rank history. The existing history action shows up to 90 snapshots.
- The audit history section compares two saved audits for the same URL, including score movement and changed summary lines. Signed-in cloud history is account-synced; guest history is local to the browser.

## Local map visibility snapshot

- The advanced workspace can query Google Maps search results through SerpApi using a keyword and city, then show whether the audited domain appears in the returned local listings.
- Configure `SERPAPI_API_KEY`. This is a localized snapshot and may incur provider usage charges.
- It is not an official Google Business Profile ranking API, does not provide a fixed geographic grid scan, and cannot guarantee a map-pack position.

## Google Business Profile connection

The optional `/api/seo-gbp` integration uses Google OAuth to read locations and reviews for a connected, authorized Business Profile account. It does not create, edit or delete listings or reply to reviews.

Configure these Vercel server environment variables:

- `GBP_CLIENT_ID` and `GBP_CLIENT_SECRET` — OAuth web application credentials.
- `GBP_REDIRECT_URI` — exact OAuth redirect URI, normally `https://YOUR_DOMAIN/api/seo-gbp`; register this exact URI in Google Cloud.
- `GBP_TOKEN_ENCRYPTION_KEY` — 32 cryptographically random bytes encoded as 64 hexadecimal characters. Used for AES-256-GCM encryption of refresh tokens at rest.
- Existing `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.

Enable the Google Business Profile APIs in Google Cloud, configure the OAuth consent screen and authorized domain, request/obtain Business Profile API access where required, and grant the OAuth scope `https://www.googleapis.com/auth/business.manage`. Run `src/supabase/seo-integrations.sql` in Supabase. OAuth is user-initiated and uses signed, short-lived state; refresh tokens are encrypted server-side. Disconnecting removes the stored connection.

Google may restrict API access or require project approval and an eligible verified profile. A missing API entitlement will result in a provider error rather than fabricated listing data.

## Scheduled branded email reports

- Signed-in users can schedule daily or weekly branded HTML email summaries for a domain with a saved cloud audit.
- Configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL` using a sender/domain verified with Resend. Optional `TARGETBUD_SEO_URL` overrides the Analyzer link in the email.
- Configure `CRON_SECRET`; Vercel Cron calls `/api/seo-report-delivery` daily at 04:00 UTC. The job sends daily subscriptions no more than once per day and weekly subscriptions on Mondays, using the latest saved audit for the domain.
- Run `src/supabase/seo-integrations.sql` to create the Google Business token and report-subscription tables.
- Email contains a branded HTML summary and a generated multi-page PDF attachment. Users can also use the existing browser print-to-PDF action for a full report. The generated PDF uses a clean TargetBud-branded template; custom per-client logos and layouts remain future enhancements.
- Delivery requires an active Resend account, verified sender and Vercel Cron support. Provider charges and sending limits depend on the connected Resend account.

## Phase 1B: background crawl jobs

The feature branch includes the following new background-crawl path:

- UI workspace: signed-in users can queue a crawl, inspect recent jobs/results, pause/resume/cancel jobs and create/pause daily or weekly schedules.
- API: `/api/seo-crawl-jobs` validates the signed-in Supabase user and scopes every read/action by that user ID. The server uses the Supabase service-role key for writes; the browser never receives it.
- Worker: `/api/seo-crawl-worker` is authenticated by `Authorization: Bearer <CRON_SECRET>`. It materializes due schedules, claims one job with a conditional status/lease update, and invokes the existing SSRF-hardened `/api/deep-audit` path using an internal server-side authorization header.
- Progress: the crawler writes page-count progress and renews the job lease after each page fetch. Pause/cancel requests are checked between page fetches; an in-flight HTTP fetch is allowed to finish within the existing timeout.
- Reliability: jobs use worker tokens and 55-second leases, up to three attempts, retry after transient failure, and a terminal failure state if a worker lease expires after attempts are exhausted.
- Quotas: up to 3 active jobs and 10 jobs per user per rolling 24 hours; up to 5 active recurring schedules. Scheduled enqueueing observes the same per-user job caps.
- Crawl safety: the worker reuses the existing same-origin public-address-validated fetcher and its page/depth/fetch/time/byte limits. No arbitrary worker URL is accepted from the browser.

### Phase 1B setup requirements

1. **Database migration applied:** `src/supabase/seo-crawl-jobs.sql` was applied to the connected Supabase project on December 10, 2026 (migration `20261210060935`). Verification confirmed both tables exist, RLS is enabled, owner-scoped SELECT policies are present, `anon` cannot SELECT, and `authenticated` cannot directly INSERT/UPDATE/DELETE. Do not reapply this migration.
2. Configure server-only `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `CRON_SECRET`. Never expose the service-role key or cron secret through a `VITE_` variable.
3. Ensure `TARGETBUD_SEO_INTERNAL_URL` points to the same deployment's base URL, or rely on Vercel's `VERCEL_URL` environment variable.
4. Vercel Cron is configured for `/api/seo-crawl-worker` every five minutes. The worker and deep-audit functions request a 60-second maximum duration. Confirm the deployed Vercel plan supports sub-daily Cron and this function duration; otherwise the schedule/worker needs a compatible scheduler/runtime.
5. Verify auth isolation, migration/RLS, lease races, retries, pause/cancel behavior, cron authentication, worker duration and full crawl output before enabling for customers.

**Current status:** code is committed on `feature/targetbud-seo-analyzer`; the SQL migration is applied and its table/RLS/privilege state is verified in the connected Supabase project. No deployment, build, runtime, worker, cron or end-to-end verification has been performed for Phase 1B.

## Integration readiness notes

Google Business Profile and scheduled email integrations are implemented as optional, credential-gated integrations. They cannot function until the corresponding Google Cloud/Supabase/Resend configuration is completed. Map visibility uses a third-party localized SERP snapshot, not Google's official local ranking data. Build, provider, OAuth, cron, email-delivery and security validation remain required before release.


## Phase 2: historical backlink monitoring

The feature branch now includes a historical backlink monitoring module:

- **Projects:** signed-in users can monitor up to five domains per account. Each domain can be Manual, Daily or Weekly. Automatic schedules are explicit opt-ins because DataForSEO backlink endpoints may incur provider charges.
- **Snapshots:** a manual scan or scheduled scan stores a dated DataForSEO backlink summary and up to 1,000 returned backlink rows.
- **History and comparison:** each snapshot is compared with the previous snapshot. The UI shows newly observed links and links absent from the latest returned sample, with snapshot history and CSV export of newly observed backlinks.
- **Interpretation:** a link absent from a limited provider sample is not proof it was deleted. The API records whether the provider summary indicates the returned sample is complete; only a sample marked complete may trigger a sample-absence alert. UI wording intentionally avoids claiming deletion when completeness is unknown.
- **Alerts:** optional server-only `SEO_BACKLINK_ALERT_WEBHOOK_URL` receives a concise alert for newly observed links and, only when the provider sample is marked complete, links absent from that sample. Alerts can be disabled per monitored domain.
- **Usage controls:** manual scans have a six-hour per-domain cooldown; up to five active domains per account; the scheduled endpoint processes at most ten due domains per invocation. Each snapshot uses two DataForSEO live tasks (summary and backlink rows). Review provider pricing and quotas before enabling scheduled scans.
- **Security:** project creation/actions are authenticated and owner-scoped; the service-role key is server-only. Both tables have RLS with owner-scoped SELECT policies, no anonymous SELECT and no direct authenticated writes.

### Phase 2 database and configuration

1. **Database migration applied:** `src/supabase/seo-backlink-monitor.sql` was applied to the connected Supabase project on December 10, 2026 as migration `20261210061235`. Verification confirmed both tables, RLS, one owner-scoped SELECT policy per table, no anonymous SELECT, no direct authenticated INSERT/UPDATE/DELETE, and service-role INSERT access.
2. Configure `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD` server-side. Do not use `VITE_` prefixes.
3. Optional alert destination: `SEO_BACKLINK_ALERT_WEBHOOK_URL` (server-side only).
4. Vercel Cron is configured for `/api/seo-backlink-monitor` daily at 05:00 UTC. Only active Daily/Weekly projects whose `next_run_at` is due are scanned. Confirm the Vercel plan supports the cron schedule and 60-second function duration.
5. No provider, API, Cron or end-to-end runtime tests have been performed. Do not treat the module as production-verified until those checks pass.



## Phase 3: historical competitor intelligence

A historical organic competitor workspace is implemented on the feature branch.

- Users can track up to five active domains. Each project supports Manual, Daily or Weekly snapshots; Manual is the default to avoid unexpected provider charges.
- A snapshot calls DataForSEO Labs `competitors_domain/live` for the configured location and stores up to 20 competing domains plus estimated organic keyword count, estimated traffic and the provider's count of keywords ranking in organic position 1.
- The history view compares snapshots, identifies newly observed domains and domains absent from the latest top-20 sample, and calculates keyword-count and estimated-traffic deltas for competitors present in both samples.
- Missing from the latest sample does not mean a competitor has definitely disappeared. Metrics are provider estimates, not first-party analytics.
- Manual scans use a six-hour conditional timestamp claim to prevent duplicate concurrent scans. User operations require Supabase Auth and are filtered by owner ID. Service-role credentials stay server-side.
- Optional new-competitor webhook alerts use `SEO_COMPETITOR_ALERT_WEBHOOK_URL`. Automatic scans and alerts are opt-in and may incur DataForSEO charges.

### Phase 3 database and configuration

1. Migration `20261210061633` (`seo_competitor_history`) was applied on December 10, 2026. It creates `seo_competitor_projects` and `seo_competitor_snapshots`.
2. Post-migration checks confirmed RLS enabled, one owner-scoped SELECT policy per table, no `anon` SELECT, no direct authenticated INSERT/UPDATE/DELETE, and service-role SELECT/INSERT access.
3. Reuse server-side `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD`. Optional server-side webhook: `SEO_COMPETITOR_ALERT_WEBHOOK_URL`.
4. Vercel Cron: `/api/seo-competitor-monitor` every 15 minutes at minute 0, 15, 30 and 45 UTC. It processes at most two due projects per invocation to stay within the 60-second function budget. Confirm the Vercel plan supports the configured Cron and 60-second function duration.
5. Runtime, provider, webhook, cron and end-to-end tests have not yet been performed.


## Phase 4: automated SEO issue detection and action plans

Completed crawl jobs now receive a prioritized, evidence-linked SEO action plan automatically.

- New pure rules module: `src/api/seo-action-plan.js`.
- Detects missing/long titles, missing descriptions, missing/multiple H1s, missing canonical hints, image alt gaps, invalid JSON-LD, duplicate titles/descriptions, crawl fetch failures, lightweight structured-data gaps and low mobile Lighthouse scores when configured.
- Each recommendation includes priority (High/Medium/Low), category, observed evidence, a concrete next action, effort estimate and affected URLs.
- Repeated page-level issues are grouped into one site-level recommendation with the affected URL list. Output is capped at 40 recommendations per audit.
- The worker attaches the generated plan to the saved crawl result; the signed-in crawl history UI displays the plan and supports CSV export.
- The rules are transparent and deterministic. This phase does **not** call an LLM or claim that heuristic recommendations are AI-generated. It avoids new AI-provider costs and keeps each recommendation tied to crawl evidence.
- Recommendations are guidance, not ranking guarantees. For example, short content and title length are review signals rather than asserted Google ranking penalties.

### Phase 4 files and checks

- `src/api/seo-action-plan.js` — reusable recommendation rules.
- `src/api/seo-action-plan.test.js` — Node test coverage for priorities, grouping, key findings, empty reports and output caps.
- `src/api/seo-crawl-worker.js` — generates and persists the action plan on successful crawl completion.
- `src/src/SeoCrawlJobs.jsx` and `src/src/seo-analyzer.css` — action-plan UI and CSV export.
- `src/package.json` — `npm run test:seo` runs the focused unit tests.
- No database migration or new provider credential is required.
- Tests and production build have not yet been executed in this environment; do not treat code presence as runtime validation.


## Phase 5 — Agency workspace and white-label client reporting

- A signed-in account can create one private agency workspace and manage up to 25 client websites.
- Each client record stores a normalized domain, recipient email, optional report brand name, HTTPS logo URL and report color. Agency-level logo and color provide defaults.
- Client records are scoped through the agency owner. The API authenticates the Supabase user, looks up only that user's agency, and applies the agency ID to every client read/update/delete. The service-role key remains server-side.
- The agency can send a client a manually triggered white-label HTML email and PDF attachment using the latest saved SEO audit for that owner's matching domain. A six-hour per-client delivery cooldown reduces accidental or abusive repeat sends.
- Existing personal scheduled report subscriptions remain unchanged. Agency reports in this phase are manual; recurring agency delivery and multi-user agency roles/client portal are future work.
- Run src/supabase/seo-agency-workspace.sql in the intended Supabase project before enabling the feature. It creates the two agency tables, enables RLS, provides owner-scoped read policies, revokes direct anon/authenticated table privileges and grants table access to service_role only. The migration was applied to the connected Supabase project on December 10, 2026 as migration 20261210062612 (seo_agency_workspace). Post-apply checks confirmed both tables exist, RLS is enabled, owner-scoped SELECT policies are present, service_role has required privileges, and anon/authenticated have no direct table SELECT or INSERT privileges.
- Reuses existing SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY and RESEND_FROM_EMAIL; no new provider is required. Resend usage may incur charges.
- Source files: src/api/seo-agency.js, src/src/SeoAgencyWorkspace.jsx, src/supabase/seo-agency-workspace.sql; report delivery extension in src/api/seo-report-delivery.js.
- Validation status: source changes are committed to the feature branch. Build, API/auth/RLS integration, Resend delivery, PDF rendering and browser end-to-end checks have not been run. Do not treat this as production-ready until those checks pass.


## Phase 6 — Validation and release readiness

- Added `.github/workflows/seo-validation.yml`: Node 22 install, SEO API unit tests, npm dependency audit and production Vite build run on feature-branch pushes and PRs.
- Latest validation run for commit `91cad33601d09c7753d10d5c1b07a005ba0ad00c` completed successfully: **8/8 unit tests passed**, production build passed, and `npm audit` reported **no dependency findings**.
- Upgraded Vite to `^8.4.2` and `@vitejs/plugin-react` to `^6.3.1`, and migrated build config to `build.rolldownOptions`. The earlier Vite/esbuild audit findings are cleared.
- Fixed the SEO suite JSX literal-newline build error found by CI.
- Fixed scheduled rank-tracking and email-report cron bearer-token routing. Added tested shared helpers for exact cron-secret matching, strict website-domain normalization and exact audited-host matching; agency reports now match `www` and non-`www` variants without accepting suffix lookalikes.
- White-label PDF page headings now use the selected brand name.
- Applied Supabase migration `seo_security_hardening` on December 10, 2026 as version `20261210063610`. It revokes unnecessary `anon` EXECUTE on `public.is_current_user_tenant_owner(uuid)`; the authenticated EXECUTE grant remains because the helper is used by an authenticated-only tenant-membership RLS policy. Post-migration checks confirmed anon no longer has EXECUTE.
- Supabase Security Advisor no longer reports anonymous execution for that function. It still reports (1) authenticated execution of the SECURITY DEFINER helper used by the RLS policy and (2) leaked-password protection disabled. The latter is an Auth project setting and was not changed in this pass.
- Corrected the `siteforge-public` Vercel project's root directory to `src` after its build log showed it was installing from repository root, where no `package.json` exists. This project is marked `live:false` and has no custom domains. No deployment was triggered.
- **Vercel plan blocker:** the connected team is on Hobby. Its Cron Jobs support only once-daily execution; the current app config includes a five-minute crawl worker and fifteen-minute competitor monitor. Those sub-daily schedules cannot be relied on with this plan. Keep the current functionality intact; use Vercel Pro or an external scheduler before enabling production background processing.
- Not executed: authenticated API integration tests, cross-account isolation tests, worker lease/retry and pause/cancel runtime tests, live DataForSEO/SERPAPI/Google/Resend/PageSpeed provider tests, scheduled invocation tests and browser end-to-end tests. These require deployed preview/runtime credentials and provider access.
- Release decision: **not release-ready** until the Hobby scheduling constraint is resolved and runtime/security integration tests pass. PR #4 remains draft/open. No merge, production deployment or promotion was performed.

## Validation follow-up — 2026-12-11

- Fixed the single-function API router to parse only exact `/api/{route}` paths and added route dispatch/404 tests.
- Corrected over-escaped regular expressions in `analyze.js`, `technical.js` and `seo-crawl-jobs.js`. The technical scanner now correctly discovers same-origin links and sitemap references and strips trailing URL slashes.
- Added loopback/private-target rejection tests for both the on-page and technical audit endpoints. Unsafe/non-public targets in the technical audit are now returned as HTTP 400 client errors.
- Expanded the SEO test command to run tests from both `api/` and `server/api/`.
- Added a CI syntax-check step for every API JavaScript module and changed the dependency audit to fail on high-severity vulnerabilities. The first syntax-check run exposed a malformed apostrophe in the scheduled-report email HTML string; it was corrected in `seo-report-delivery.js`. Verify a fresh run on the corrected branch head before marking the syntax gate passed.
- A previous full test/build run on commit `c9e503ab63eb99110d1ef15fdc25bbc36c784265` passed. The stricter syntax-check gate has not yet passed on the corrected latest commit.
- Live preview and end-to-end testing remain blocked by the Vercel deployment API daily quota. The production domain is not attached to the Vercel Analyzer project and no `seo.targetbud.com` DNS record exists in the connected Cloudflare zone. Do not change DNS or production during this validation phase.

## Latest Phase 1 verification — 2026-12-11

- Strict GitHub Actions run `48626515191` passed on commit `c145d8b3b63801d9517f6602fa9e0f0e9556d961`: SEO API tests, all API JavaScript syntax checks, high-severity npm audit and Vite production build.
- Supabase migration `seo_table_privilege_hardening` (version `20261210191819`) was applied. Verified RLS remains enabled on all eight SEO tables; anonymous SELECT is denied; authenticated users retain SELECT only on the six owner-scoped SEO job/backlink/competitor tables and have no direct INSERT/UPDATE/DELETE/TRUNCATE/TRIGGER privileges. Agency tables are server/service-role only.
- Supabase Security Advisor still reports the intentionally used tenant-owner SECURITY DEFINER helper (its body checks `owner_user_id = auth.uid()`) and leaked-password protection disabled. The latter remains an owner decision; do not change it without approval.
- Vercel's latest available Analyzer preview is still an older failed deployment rejected by the Hobby 12-function limit. The current branch consolidates APIs into one catch-all function, but a fresh preview has not yet been created.
- Vercel deployment API calls are temporarily blocked by the account's 100-per-24-hour limit. Wait for reset; do not repeatedly retry.
- `seo.targetbud.com` is not attached to the Vercel Analyzer project and no matching DNS record exists in the connected Cloudflare zone. Leave DNS unchanged until the production-release phase.
- Phase 1 is **not complete** until a fresh preview is available and browser/API/authentication/provider runtime checks pass. No merge to `main`, production deployment or DNS change has been performed.


## Scheduling availability

The current Vercel team is on the Hobby plan, which does not support the sub-daily worker cadence required for the five-minute crawl worker and 15-minute competitor monitor. The production `vercel.json` therefore intentionally contains no recurring Cron definitions. Do not describe recurring crawl, backlink or competitor monitoring as live until an approved external scheduler or compatible hosting plan is configured and its invocation is tested. Keep manual audit paths separate from scheduled monitoring. No paid scheduler or plan upgrade is enabled without owner approval.


## Authoritative Cloudflare + main-branch handoff (2026-12-11)

This section supersedes all older Vercel deployment instructions above.

- Repository: `hariaahil/targetbud`. The only active TargetBud development and release branch is `main`.
- Hosting is Cloudflare Workers + Static Assets only. Do not use Vercel for TargetBud.
- The existing Worker named `targetbud` is the canonical Worker. It must serve `targetbud.com` from `index.html` and `seo.targetbud.com` from `seo-analyzer.html`. Do not create a second SEO Worker.
- The currently deployed Worker still returns HTTP 503 for `/api/*` because it has not been redeployed. The current `main` source contains the Cloudflare API adapter and migrated handlers. Do not deploy until the required secrets are installed and runtime verification passes; do not replace it with the older `cloudflare/seo-launch` Worker.
- The original Node handlers under `src/server/api` use DNS lookup and IP-pinned HTTP(S) sockets. Those protections are not directly portable to the Workers runtime. The older launch-branch scanner validates URL syntax and obvious private addresses but does not provide equivalent DNS pinning/rebinding protection. Do not expose it publicly until an equivalent SSRF-safe egress design, distributed rate limiting, auth and tenant isolation are implemented and tested.
- Keep optional paid integrations (SERP/backlink providers, Browserless, Resend, PageSpeed API) disabled until credentials, quotas and costs are approved. Missing optional integrations must show an honest Coming Soon/unconfigured state, never fabricated data.
- The SEO branch review found that the feature code, tests, SQL migrations and analyzer UI are already present on `main`. The only branch-only files were stale Vercel configuration files and the launch notes; do not copy the Vercel files. Preserve the useful launch notes here and in the root README.
- No DNS changes or production Worker deployment are authorized by this handoff. Test both hostnames and every enabled API before production routing.


## Phase 1 — public sitemap discovery

`POST /api/sitemap-discovery` is a separate on-demand endpoint used by the public homepage. It accepts a domain, reads `robots.txt`, checks common sitemap paths, follows sitemap indexes and nested sitemap references, and returns a deduplicated same-origin URL inventory with per-document status and parsing errors. It is intentionally separate from the existing single-page analyzer. It does not fetch the discovered HTML pages or produce a site-wide SEO report; those belong to later phases. Safety limits: 50 sitemap documents, 10,000 URLs, 2 MB per document, 8-second fetch timeout, same-origin-only sitemap locations and manually revalidated redirects. No scheduled/background processing is introduced.
