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
