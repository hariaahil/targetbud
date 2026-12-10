# TargetBud Cloudflare SEO Launch

## Product scope
TargetBud launches as an SEO product first. Additional TargetBud products/modules will be added incrementally after the SEO launch.

## Branch and safety boundaries
- Launch branch: `cloudflare/seo-launch`
- Source branch: `feature/targetbud-seo-analyzer`
- Keep `main`, SiteForge, all SiteForge projects, and unrelated branches untouched.
- Do not change production DNS until the Cloudflare test deployment has passed frontend and backend checks.
- Keep test and production databases and credentials separate.
- Do not delete or modify existing Vercel projects; retain them as rollback options.

## Credential and integration policy
A missing optional third-party credential must not block the overall SEO product launch.
- Ship and enable features that work without optional integrations.
- For a feature that genuinely requires an unconfigured provider or credential, show a clear **Coming Soon** state when the user opens or tries to enable it.
- Explain briefly which integration is not configured, without exposing secrets or implying the feature is working.
- Do not fabricate data, return fake successful results, or silently downgrade a provider-dependent feature.
- Keep the rest of the SEO Analyzer usable when an optional integration is unavailable.
- Revisit and enable each integration when its credentials and required provider setup become available.

Examples (subject to code capability and provider configuration):
- Core on-page analysis and locally computed technical checks: available when implemented and tested.
- Google Search Console and Google Business Profile: Coming Soon until properly configured.
- Paid backlink/SERP provider data: Coming Soon until provider credentials and setup exist.
- Email report delivery: Coming Soon until an email provider is configured.

## Launch acceptance criteria
1. The SEO product frontend loads on the test hostname.
2. Core website analysis and report generation work end-to-end on Cloudflare Workers.
3. Optional integrations without credentials show Coming Soon and do not break core flows.
4. No production data or secrets are used in test.
5. Production DNS is changed only after explicit test validation.
6. Keep SEO metadata, canonical URLs, robots rules, and sitemap aligned with the final launch routes.

## Long-term direction
TargetBud is intended to grow into a multi-product platform. Launch SEO first, then add other products/modules one at a time without coupling their availability to optional integrations in the SEO product.


## Implementation progress (2026-12-10)
- Created the isolated branch `cloudflare/seo-launch` from `feature/targetbud-seo-analyzer`.
- Connected the repository to Cloudflare Workers Builds and created the build configuration for root directory `/src`, branch `cloudflare/seo-launch`.
- Added `src/worker/index.js` with a Cloudflare Workers API entrypoint, a core on-page HTML analyzer endpoint, health endpoint, and explicit 501 Coming Soon responses for provider-dependent endpoints.
- Configured `src/wrangler.jsonc` for Workers Static Assets and API-first routing.
- Changed the launch branch homepage entry to the existing SEO Analyzer React entrypoint. This does not alter `main` or SiteForge.
- Aligned the core scan JSON response with the existing SEO Analyzer report component.

## Important release blockers — do not route production DNS yet
- Cloudflare Workers Builds accepted build requests, but the observed build status remained `queued`; no successful build/deployment has been confirmed yet.
- The new core scanner uses the Workers `fetch()` runtime instead of Node DNS-pinned sockets. It validates URL syntax, rejects obvious private/literal addresses, follows redirects manually and limits response size/time. This is not equivalent to the original DNS-pinned SSRF defense; before public production launch, add and verify an egress/SSRF control that prevents DNS rebinding and private-address access.
- The initial Worker intentionally returns Coming Soon for technical audit, deep audit, SERP, integrations, history, monitoring, background crawls and report delivery. Those handlers have not been ported yet.
- No distributed rate-limiting binding is configured. Do not treat the current Worker as production hardened until abuse controls are implemented and tested.
- No test hostname has been routed to the Worker and no end-to-end browser/API test has passed.
- No production DNS record has been changed.

## Next acceptance steps
1. Resolve the queued build and inspect build logs/outcome.
2. Run frontend build and Worker deployment successfully.
3. Harden outbound fetching with a verified SSRF-safe egress design and add distributed rate limiting.
4. Add a test hostname only after a successful deploy; validate health, core scan, invalid URL/redirect handling, and Coming Soon UI.
5. Port remaining endpoints or hide them behind a real Coming Soon modal in the frontend.
6. Switch production DNS only after all release acceptance tests pass and the user approves.
