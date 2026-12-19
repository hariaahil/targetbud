# Phase 7 — Production hardening and QA

**Status:** implementation and verification work is staged on `feature/phase-7-production-hardening`. This document is the release checklist; it does not claim that production deployment or browser QA has completed.

## Scope

- Authorization and tenant-isolation regression tests.
- Fail-closed rate-limit behavior and abuse-control checks.
- Sitemap and crawler stress tests against deterministic fixtures.
- Concurrent project API tests with isolated user identities.
- Database query-plan and index review.
- Cloudflare Worker deployment verification.
- Browser MCP end-to-end verification.
- Operational documentation and README entry.

## Verified production baseline (19 December 2026)

### Cloudflare Worker

- Worker: `targetbud1`.
- Production domains include `insights.targetbud.com` and `targetbud.com`.
- Existing rate-limit binding: `SEO_RATE_LIMITER`, configured for 12 requests per 60 seconds per client IP and API route.
- Worker architecture inspection confirmed the deployed Worker, its preview version, static-assets and browser bindings, and the rate-limit binding.
- Current source configuration retains `global_fetch_strictly_public`, manual redirect validation, request timeouts and bounded response bodies.

### Sitemap and crawl bounds

- Sitemap discovery: maximum 50 sitemap documents and 10,000 discovered URLs; 2 MB response ceiling and 8-second fetch timeout.
- Full-site crawl: maximum 100 URLs, 3 concurrent page requests, 8-second timeout, one transient retry and a 1 MB page-response ceiling.
- The crawl remains user-triggered and restricted to the canonical `https://targetbud.com` origin. No scheduled crawl or cron job is introduced.

### Persistent project database

- Supabase project is active and healthy.
- `public.seo_projects` exists, has RLS enabled, four owner-specific policies and three indexes.
- The recent-project lookup index is `seo_projects_user_recent_idx`; the project API limits listing to 20 rows and filters by authenticated `user_id`.
- A read-only query plan selected the recent-project index for the owner filter. The live table is currently too small to establish meaningful production throughput or latency.
- The six existing SEO RLS initialization-plan warnings are addressed by the policy-only migration in `src/supabase/seo-phase7-rls-performance.sql`. **The migration is not applied to production by this branch.** Apply it only after reviewing and testing it against an isolated preview database.

## Automated tests

Run from `src/`:

```bash
npm run test:phase7
npm run test:seo
npm audit --audit-level=high
npm run build
npx wrangler deploy --dry-run --config wrangler.jsonc
```

The Phase 7 suite covers:

- Rate-limit binding missing or rejecting a request returns HTTP 429.
- Rate-limit keys are scoped to client IP and route.
- A sitemap with more than 10,000 URLs stops at the configured cap.
- A sitemap index with more than 50 documents stops at the configured cap.
- A 150-URL crawl remains bounded to 100 pages and no more than 3 simultaneous page fetches.
- 25 concurrent authenticated project-list requests remain isolated by user ID.
- Project listing retains its 20-row bound and owner/recent ordering.
- Cross-owner project update/delete requests return not found when the owner filter matches no row.\n- The internal crawl worker rejects the deployed placeholder, missing and short shared secrets before touching the database.

These are deterministic automated tests, not a claim of a live multi-account browser test or a production load test.


### Worker secret classification — release blocker

A read-only inspection of the active Worker version metadata showed that sensitive bindings `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_TOKEN_ENCRYPTION_KEY` and `OPENROUTER_API_KEY` are currently stored as `plain_text` bindings rather than encrypted Worker secrets. The internal `CRON_SECRET` binding is also a known placeholder, not a usable secret. The Phase 7 branch now rejects this placeholder and any internal worker token shorter than 32 characters; this means the worker route will remain disabled after the branch is deployed until a real secret is provisioned. Do not copy credential values into Git, issues, logs or this document. Before production approval, rotate the affected credentials with their respective providers, store them as Cloudflare Worker secrets (for example, via `wrangler secret put`), remove the corresponding plain-text bindings, and verify the new Worker version no longer exposes them in version metadata. This branch does not rotate or change production credentials.

### Observability

The feature branch enables Workers Logs and sampled Traces in `src/wrangler.jsonc` (100% log sampling and 1% trace sampling). This setting is staged for preview verification; it has not been deployed to production.

## Release gates

### Security and authorization

- [ ] Phase 7 automated tests pass in GitHub Actions.
- [ ] Verify project read/create/update/delete using two separately authenticated test accounts in an isolated environment.
- [ ] Verify invalid/expired tokens, missing authorization, spoofed `user_id`, and cross-owner project IDs.
- [ ] Review Supabase Security Advisor findings; do not weaken RLS or expose service-role credentials.

### Rate limiting and abuse prevention

- [ ] Verify the deployed `SEO_RATE_LIMITER` binding and HTTP 429 response in a non-production test environment.
- [ ] Confirm request body, URL, sitemap document, URL count, page count, concurrency, timeout and response-size bounds.
- [ ] Keep the current 12 requests / 60 seconds / IP / route policy unless measured evidence justifies a separately reviewed change.

### Load and performance

- [ ] Run the deterministic sitemap and crawler stress suite.
- [ ] Run concurrent authenticated user tests with isolated test identities.
- [ ] Run sustained API/load tests against an isolated Worker and preview database; do not generate synthetic writes in the production workspace.
- [ ] Record p50/p95/p99 latency, error rate, 429 rate, Worker CPU/time, database query latency and connection saturation.
- [ ] Recheck query plans and Supabase Performance Advisor after representative data volume exists.

### Cloudflare and browser

- [ ] Confirm the exact commit's Cloudflare Workers Build result and deployment version.
- [ ] Open the preview URL and verify health, application load, API behavior and response headers.
- [ ] Use the connected TargetBud Browser MCP for real end-to-end project creation, selection, persistence, reload and owner-isolation checks.
- [ ] Capture desktop and mobile screenshots; inspect browser console and failed requests.
- [ ] Verify the production URL only after the preview gates pass and the owner explicitly authorizes production release.

## Current external blockers

- The latest production workflow for `main` completed tests, API syntax checks, dependency audit, build and Wrangler dry-run successfully, then stopped at the credential gate. GitHub Actions reported `CLOUDFLARE_API_TOKEN` missing; the deployment and health-check steps were skipped.
- The TargetBud-specific authenticated browser tool required by `AGENTS.md` is not exposed in this session. Do not substitute the generic or free browser integration and call it TargetBud Browser QA.
- No isolated Supabase preview branch was created because branch provisioning can incur charges. No production database migration or production deployment was performed by this phase branch.

## Release decision

**Not production-ready yet.** The implementation branch must pass CI, the policy migration must be validated in a preview database, Cloudflare preview deployment must be verified, and TargetBud Browser end-to-end QA must pass before the release can be approved.
