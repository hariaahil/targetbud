# TARGETBUD — CURRENT OPERATING WORKFLOW (AUTHORITATIVE)

**Last updated:** 2026-12-16  
**Product:** TargetBud's active product is the free public website SEO audit and crawler at `https://targetbud.com/`. The phase roadmap below is the source of truth. Legacy Insights and SiteForge work is out of scope unless the user explicitly reopens it.

This section takes priority over older or conflicting planning notes elsewhere in this README. Every new ChatGPT conversation, AI coding tool or developer must read this section and the latest handoff/status below before making changes.


## Explicitly reopened Insights release — 2026-12-26

The user reopened TargetBud Insights specifically for a free Search Console-based Position Tracking workspace. This does not reopen or change the public TargetBud website scope. The Position Tracking workspace reads the active project's authorized Google Search Console property and displays real query metrics, average position, period-over-period changes and daily history. Google Search Console itself retains the daily history, so the feature does not need a paid SERP provider or a duplicate scheduled rank database. Search Console average position must never be described as an exact live SERP rank; recent data is subject to Google's normal reporting delay. Keep the existing shared Worker architecture; do not create a separate Insights Worker or change Worker/domain mappings. Scope application changes to the Insights experience at `insights.targetbud.com` and preserve `targetbud.com` and `www.targetbud.com` unchanged. Verify the Worker, build source and domain mapping before any deployment; if deployment could affect either public domain, stop and report the blocker.

## Historical TargetBud Insights handoff — legacy, not current phase scope

The notes in this section document older Insights work. They are not the active product roadmap and must not redirect current work away from `https://targetbud.com/`.

### Historical deployment details
- Repository: `hariaahil/targetbud`
- Active production URL: `https://targetbud.com/`
- Hosting: Cloudflare Workers Builds; Worker/script: `targetbud1`
- Production branch: `main`; build root: `/src`
- Build command: `npm run test:seo && npm run test:siteforge && npm run build`
- Deploy command: `npx wrangler deploy --config wrangler.jsonc`
- Cloudflare Workers Builds is the sole production deployment path. Do not require GitHub Actions Cloudflare API secrets or add a duplicate GitHub Actions deployment workflow.
- Do not deploy this application through Vercel.

### Semrush-reference workflow implemented
- **Projects workspace:** persistent project list in browser local storage; create/add project, open selected project, remove project, and share action.
- **Dashboard workspace:** selected project domain header, setup checklist, five metric areas (Organic Traffic, Authority Score, AI Visibility, Mentions, Site Health), trend/data-source panel, Site Performance modules and recent activity.
- **Navigation:** Projects and Dashboard are separate views under the shared SEO navigation. Site Audit and Position Tracking navigation entries route to their existing work areas/sections. Do not combine the Projects listing and SEO Dashboard into one page.
- **Dashboard cleanup:** duplicate audit form/history content is hidden in Dashboard/Projects views so the dashboard does not repeat the standalone Site Audit workspace.
- **Data integrity:** Semrush screenshot values are visual references only. Never copy sample metrics or fabricate traffic, Authority Score, AI visibility, mentions, backlinks, keyword or ranking data. Use `n/a` / a clear connection state until a real provider is connected. Label the TargetBud site-audit checklist score as an audit score, not a proprietary Authority Score.
- **Reference documentation:** see `docs/SEMRUSH_REFERENCE_GUIDE.md` for the Projects and Dashboard screenshots, expected hierarchy and data rules.

### Latest implementation and production verification
- Latest relevant production code commit: `1c320d21dd7b5f8db3c35f83d7ef148123a7108e` — removed duplicated audit content from the Dashboard workspace.
- Related implementation commits include `6ae81bea` (dashboard screen), `703ee706` (separate Projects/Dashboard workspaces), `a19eb0eb` (preserve selected project when switching), and `f33c8110` (active workspace class).
- Cloudflare build for the latest dashboard cleanup was reported successful; production browser verification was performed at `https://insights.targetbud.com/`.
- Verified in the live browser: Dashboard opens for the selected `digisgrow.com` project; desktop metric cards render in five columns; the page was scrolled through the lower dashboard to the footer; the duplicate standalone audit section no longer appears below the dashboard; no failed network requests were observed in that verification.
- Google OAuth was **not** clicked or tested, per the user's instruction. Do not test the Connect Google action unless the user explicitly asks.
- The user supplied a Google error screenshot showing “This browser or app may not be secure.” The current code uses Supabase Google OAuth. Treat the embedded-browser rejection as an unresolved OAuth handoff issue; do not claim Google connection works. Investigate a supported system-browser OAuth handoff and callback flow only when authorized, without weakening Google's security checks.

### Known limitations / next work
- The dashboard layout and navigation are still being refined against the supplied Semrush screenshots; do not describe the entire SEO suite as feature-complete.
- Several navigation entries outside Projects, Dashboard, Site Audit and Position Tracking may still be placeholders or partial routes. Verify each workspace before claiming it is implemented.
- Projects are currently stored in browser local storage, not synchronized across devices/users. Do not imply cloud persistence.
- Organic traffic, third-party authority, backlink, keyword, AI visibility and brand-mention data remain unavailable until their respective real data sources are implemented/connected.
- Dashboard setup steps (Brand profile, Focus areas, Competitors), country/date filters, chart series controls and Google data-source connections require complete interaction/backend verification before being called fully functional.
- Continue screenshot-led work: compare each supplied reference with the live TargetBud screen, implement the correct separate workspace and interactions, deploy through Cloudflare, then click through and scroll the full page in TargetBud Browser. Capture screenshots and inspect console/network errors. Do not stop at a successful build.
- User preference: independently make routine implementation decisions; ask only for missing product/reference information or an unavoidable user-controlled permission. Do not ask the user to choose technical implementation details.



### Full SEO suite navigation checkpoint — 2026-12-16
- Compared the live dashboard with the open Semrush SEO Dashboard and confirmed the principal dashboard hierarchy already exists. This is not evidence that every Semrush tool is feature-complete.
- The shared SEO suite already contains panels for keyword research/clustering, competitor discovery/history, content gap, backlink explorer/history, content optimization, local visibility/checklist, rank tracking, Google Business Profile and scheduled reporting. Their external data sources and account requirements remain feature-specific; DataForSEO usage may incur charges and must not be triggered without approval.
- Fixed the Insights navigation path to open the suite from the selected project instead of leaving the workspace blank. The project-first CSS requires setting project-started state when a tool route is selected; commit `69f40859e1690e90aa9ce18ccfe40d6377e3412a` contains that fix.
- Deployment and live verification for this latest commit are pending. Earlier blank-state testing was against the previous build. Do not claim all tools are complete until each visible workflow and its data/error states are verified.
- Google sign-in remains untested by instruction. Do not initiate it without explicit permission.


### Google Analytics and Search Console — multi-account, project-scoped integration (branch work)
- Backend now stores multiple Google Analytics and Search Console OAuth grants per TargetBud user in `seo_google_connections_v2`. OAuth refresh tokens remain AES-256-GCM encrypted and are never returned to the browser.
- Each SEO project maps independently to one GA4 property and one Search Console property through `seo_google_project_properties`, keyed by the normalized project hostname. The same Google account can be reused across projects, and different Google accounts can be selected for different projects.
- The Google settings modal lists connected accounts, lets the user add additional accounts, and loads properties from the selected account. Google metrics requests resolve the property mapping for the active project's hostname.
- **Supabase migration required before enabling this branch:** run `src/supabase/seo-google-connections.sql` in the Supabase SQL Editor. The migration retains the legacy table and copies existing OAuth grants; because old GA4 selections did not store a project hostname, reselect the GA4 property for each project after migration. Existing Search Console URL-prefix properties may be inferred where their URL contains a hostname; domain properties should be mapped again manually.
- **Cloudflare Worker secrets required:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`, and `GOOGLE_TOKEN_ENCRYPTION_KEY` (exactly 64 hexadecimal characters). Keep secrets in Cloudflare, never in Vite variables or committed files. Register the exact callback URI `https://insights.targetbud.com/api/seo-google-callback` in the Google OAuth client, and confirm the deployed hostname/route before production activation.
- Google OAuth was not clicked or tested in production. Do not claim the live connection works until the migration and Worker secrets are configured and the complete OAuth/property/metrics flow is tested with the user's approval.
- This branch has not been deployed. Review and merge only after build and regression checks pass.

## AUTHORITATIVE PRODUCT RELEASE ROADMAP — LOGIN AND ACCESS RULES

This roadmap is the durable product decision for all future ChatGPT conversations, AI coding tools and developers. Read it before planning or implementing SEO product phases. These are planned release scopes, not claims that every feature is already implemented.

### Release principle
Ship TargetBud incrementally. Each phase must be independently production-ready, deployed to production, verified, documented and regression-tested before the next phase is treated as released. Do not accumulate multiple unfinished phases and call them a release. Preserve existing live functionality during every release.

### Phase-by-phase release plan

| Phase | Production release | Login requirement | Access model |
|---|---|---|---|
| Phase 1 | Basic SEO Audit and Website Crawler | **Not required** | Anonymous public audit; bounded crawl and rate limits; view and download a basic report |
| Phase 2 | Advanced Technical SEO | **Not required** | Anonymous public audit within strict resource limits |
 
### Phase 2 — Advanced Technical SEO (released)

**Status: Production-verified and released 2026-12-20.** The agreed Phase 2 scope below has been implemented, tested, deployed and verified on `https://targetbud.com/`. Phase 2 extends the Phase 1 website crawler and report while preserving the existing public, anonymous audit journey.

**Product and access rules**
- Keep Phase 2 available without login or registration. Do not create persistent user projects or silently store user audit history.
- Use TargetBud's own crawler, first-party analysis and publicly accessible website data. Do not require Google Analytics, Google Search Console, OAuth, paid SEO APIs or other third-party integrations.
- Preserve Phase 1 single-page and website-crawl modes, report URLs, CSV export, print/PDF flow and existing security protections.
- Inherit Phase 1 crawl, concurrency, timeout, response-size, sitemap, link-extraction and rate-limit safeguards. Any proposed limit change requires explicit documentation and security tests; never relax limits to make a crawl appear more complete.
- Clearly distinguish confirmed errors from warnings and heuristic candidates. Explain why each issue matters, identify affected URLs and provide a practical remediation hint. Do not claim Google ranking impact or certainty where the crawler cannot establish it.

**Functional scope**
1. **Crawlability and indexability diagnostics**
   - Evaluate robots.txt access rules and page-level robots meta / X-Robots-Tag directives together.
   - Identify blocked, noindex, conflicting or potentially inaccessible important URLs, with the evidence and source of each directive.
   - Report HTTP status classes and distinguish fetch failures, blocked URLs, non-HTML resources and pages that were discovered but not analysed.
2. **Canonicalisation analysis**
   - Validate canonical URL syntax and same-site/external targets.
   - Detect missing, multiple, malformed, non-resolving, redirecting and conflicting canonical targets.
   - Compare canonical targets with sitemap inclusion and internal-link destinations; flag inconsistencies as findings, not automatic proof of incorrect indexing.
3. **Redirect diagnostics**
   - Trace redirect chains within safe crawl boundaries and identify multi-hop chains, loops, broken destinations and unexpected cross-domain redirects.
   - Show the source URL, each observed hop, final destination and HTTP status where available.
   - Do not follow unsafe destinations or bypass Phase 1 SSRF and redirect validation.
4. **URL structure and normalization**
   - Identify duplicate URL variants caused by query parameters, fragments, trailing slashes, case or other normalization differences where safely comparable.
   - Flag malformed or unusually long URLs and inconsistent internal-link URL formats.
   - Avoid treating distinct query-driven pages as duplicates without evidence; explain normalization rules used.
5. **Structured-data diagnostics**
   - Parse JSON-LD and report malformed JSON, unsupported/unknown types, missing recommended or required properties where a maintained first-party rule set exists, and conflicting structured-data entities.
   - Separate syntax errors from guideline warnings. Do not imply rich-result eligibility or guarantee search appearance.
6. **International SEO diagnostics**
   - Validate hreflang syntax, language/region values, self-references, reciprocal return links and canonical consistency.
   - Report missing or inconsistent alternates and distinguish crawl limitations from confirmed configuration errors.
7. **Advanced internal-link analysis**
   - Extend Phase 1 link graph analysis with page depth, incoming/outgoing internal-link counts, anchor-text visibility/distribution and links to non-canonical, redirected, blocked or error URLs.
   - Highlight deeply buried pages, weakly connected pages and orphan candidates with transparent thresholds.
   - Keep heuristic link-quality observations separate from confirmed broken-link errors; do not promise SEO benefit or generate automatic link changes.
8. **Prioritised technical report**
   - Group findings by category and severity (Critical, High, Medium, Low, Informational), with affected URL counts and evidence.
   - Provide a concise explanation, recommended corrective action and links from each finding to affected pages.
   - Add category/severity filters and preserve page-level search, sorting and CSV export. Include the new finding fields in exports.
   - Keep the report usable on desktop and mobile and retain a clear empty/loading/error state.

**Explicit exclusions**
- Website performance/Core Web Vitals and speed scoring belong to Phase 4.
- Content quality, keyword research, content briefs and optimisation progress belong to Phase 3.
- Competitor intelligence belongs to Phase 5.
- Saved projects, audit history, scheduled monitoring and notifications belong to Phase 6.
- Agency workspaces, roles and subscriptions belong to Phase 7.
- Google and other third-party integrations belong to Phase 8 and must not be introduced into the Free anonymous audit.

**Phase 2 acceptance criteria**
- Existing Phase 1 automated tests and production user journeys remain green; add regression tests for every shared crawler/report change.
- Unit and integration tests cover each diagnostic, severity assignment, evidence payload, URL normalization edge case and error/unknown state.
- Security tests cover SSRF, redirect hops/loops, DNS/IP changes where applicable, private/reserved destinations, malformed URLs, resource exhaustion, rate limits and anonymous abuse.
- Real-site fixtures cover robots directives, canonical conflicts, redirect chains/loops, URL variants, structured-data errors, hreflang reciprocity and complex internal-link graphs.
- Findings are reproducible from captured public-page evidence; uncertain/heuristic outcomes are labelled accordingly and false-positive handling is tested.
- Validate desktop and mobile layouts, report direct loading/refresh, filters, sorting, CSV export and print/PDF.
- Deploy only through the documented Cloudflare Workers Builds production path after review and all required checks. Verify the actual production URL and primary user journeys with TargetBud MCP Free.
- Update README and AGENTS handoff notes with the exact commit, build/deployment identifiers, tests, live QA evidence, known limitations and remaining work before marking Phase 2 production-verified.

**Phase 2 production verification — 2026-12-20**

- **Merged source:** Phase 2 implementation PR #74; merge commit `af8f37a3fcd8d9e6662feb6dd137b78afc58e528`. Production empty-state QA fix PR #75; merge commit `7ea2487806cb7420ebba1e27e6fc3d3608d3e78a`.
- **Cloudflare production build:** `d8197f24-6e9e-4ff7-8dbf-6c4eb73257a5` — `build_outcome: success`. The build ran `npm run test:seo && npm run test:siteforge && npm run build`, then `npx wrangler deploy --config wrangler.jsonc`.
- **Production Worker:** `targetbud1`, version `88b9b022-e9ab-4825-8822-88011bfb4299`, deployment `e6029efe-edaa-442b-b8a5-f8fd0e0bd665`, serving 100% of traffic.
- **Automated validation:** 191 SEO/API/Worker tests passed; 25 SiteForge regression tests passed; API syntax checks passed; dependency audit reported 0 vulnerabilities; Vite production build and Wrangler deployment succeeded.
- **TargetBud MCP Free production QA — clean site:** Website Crawl of `targetbud.com` analyzed all 5 discovered HTML pages; 95 checks passed, 0 warnings, 0 failures, 0 blocked URLs, 0 fetch failures and 0 not-analyzed pages. The graph contained 25 internal-link edges; no orphan, broken-link, redirecting-link or duplicate candidates were detected. Sitemap coverage was 100%.
- **TargetBud MCP Free production QA — issue-bearing fixture:** Website Crawl of `example.com` rendered a canonical-missing finding (Low) and a no-outgoing-internal-links notice (Informational). Severity/category filters selected the expected findings and displayed the no-match empty state correctly. CSV export included finding severity, category, evidence and recommendation rows.
- **Report and responsive QA:** Direct report URL loading and refresh worked; the technical findings section and navigation remain visible when there are zero findings. Print-to-PDF invoked the browser print flow. At a 375px viewport, document width and scroll width were both 360px with no horizontal overflow. No JavaScript console errors or page errors were observed during the issue-bearing report journey.
- **Phase 1 regression:** Direct URL Analysis of `example.com` still returned its page report (HTTP 200, 19 checks), preserving the existing single-page journey.
- **Boundaries and limitations:** Phase 2 advanced cross-page diagnostics are produced by Website Crawl. Direct URL Analysis retains its existing page-level audit checks. External destinations are never fetched; JavaScript-rendered links may be missed; canonical/hreflang targets outside the bounded crawl are marked unverified rather than fetched separately; path-variant, deep-page and orphan observations are heuristics. The crawler retains Phase 1 page, concurrency, timeout, response-size, sitemap, redirect and rate-limit safeguards. No login, paid SEO API, OAuth, saved projects or scheduled monitoring was added.
- **Next:** proceed to Phase 3 — Content SEO Intelligence. Keep Phases 1 and 2 production-stable and run their regression checks for shared Worker changes.



| Phase 3 | Content SEO Intelligence | **Required** | Registered account to save projects, reports and optimization progress; may include registered Free access |
| Phase 4 | Website Performance | **Not required** | Anonymous, bounded performance audit and basic report |
| Phase 5 | Competitor Intelligence | **Required** | Registered account to save competitor projects and comparison history |
| Phase 6 | SEO Monitoring and Historical Reports | **Required** | Registered account for saved projects, audit history, scheduled monitoring and notifications |
| Phase 7 | Agency and Business Platform | **Required** | Authenticated accounts, roles, client/team workspaces and subscription-based entitlements |
| Phase 8 | Google and Third-party Integrations | **Required** | Authenticated Paid capability; explicit provider authorization and project/property permissions |

### Authentication and plan rules
- "Login required" means a user must authenticate before using that phase's protected functionality. It does not automatically mean the feature is Paid.
- Registered Free accounts may access features explicitly assigned to Free. Paid-only capabilities must be gated by subscription entitlements.
- Phases 1, 2 and 4 must remain usable without creating an account. Anonymous usage must be protected with rate limits, crawl/page/concurrency/time/response-size limits, abuse prevention and SSRF protections.
- Phase 3 and phases 5–8 require login as specified above. Saved projects, reports, monitoring data and integrations must be user-scoped with correct authorization and tenant isolation.
- **Free plan must not offer third-party integrations.** Do not add Google OAuth, Google Search Console, Google Analytics, third-party SEO data providers or other external account connections to Free. Third-party integrations are reserved for the appropriate Paid capability in Phase 8.
- Core Free SEO auditing and analysis must use TargetBud's own crawler, first-party algorithms and publicly accessible website content. Never require a third-party connection for the core audit.
- Do not invent traffic, rankings, search volume, backlink metrics, authority scores or other private/provider data. Clearly label unavailable information and the data source for any externally sourced metric.
- Public, unauthenticated phases must not silently create persistent user projects. Offer account creation only as an optional way to save results where appropriate.

### Production acceptance requirements for every phase
Each phase must have a written scope and acceptance criteria; complete implementation; unit/integration/regression tests; security and authorization checks; real-world tests; responsive desktop/mobile QA; successful Cloudflare production deployment; verification of the actual production URL and primary user journey; and README/handoff updates. A build passing alone is not a production release. Do not begin the next phase's release until the current phase passes its production gates.

### Current implementation status
The roadmap above defines intended releases and authentication policy. It does not certify that future-phase features are implemented. Always inspect the current code and record each feature as not started, in progress, implemented, or production-verified. Do not advertise roadmap features as currently available.

### Phase 1 production release — 2026-12-20
**Status: Production-verified. Phase 1 is complete and released.** This checkpoint supersedes older Phase 1 status notes later in this historical README.

- **Production:** `https://targetbud.com/` and `www.targetbud.com` are served by Cloudflare Worker `targetbud1`. The sole production deployment path is the Cloudflare Workers Builds trigger `TargetBud production - main` (GitHub `main`, root `/src`).
- **Released source:** merge commit `353ab543192cf432975fafb11ef18a77a58d81ce` (final Phase 1 production code commit, including truthful handling when a crawl has no analyzable checks; includes PR #64 crawler hardening).
- **Cloudflare production build:** `0e69cac7-35ce-4912-a686-77805e2f18c6` — success. Build ran `npm run test:seo && npm run test:siteforge && npm run build`, then `npx wrangler deploy --config wrangler.jsonc`. Deployed Worker version 239: `5c3cb3dd-06d1-4b1c-8299-98dfcf9da355`, serving 100% of traffic.
- **Automated validation:** 176 SEO/API/Worker tests passed; 25 SiteForge regression tests passed; production Vite build passed; Wrangler deployment completed. The suite covers public-target validation and SSRF/redirect protections, rate-limit responses, sitemap and page limits, timeouts, concurrency, cancellation, crawl graph/counts, duplicates, report UI and export behavior.
- **TargetBud MCP Free production QA:** both homepage modes were exercised. Single-page mode returned HTTP 200 and 19 measured checks; website mode returned HTTP 200 and analyzed all 5 discovered public pages (95 checks, 0 blocked, 0 failed, 0 skipped, 0 not attempted, no truncation). Direct report loading and refresh worked. Page search, status filters, URL/title sorting and empty-filter handling worked; CSV generation produced a valid CSV blob and download anchor; Save as PDF invoked print. Desktop and 390px mobile screenshots were captured and inspected; the report had no horizontal overflow. Blocked/skipped, cancellation, invalid-target and no-check report states were also verified.
- **Live security/availability checks:** `/health` returned HTTP 200 with `ready: true`; loopback URL analysis was rejected with HTTP 400; a live burst reached HTTP 429 from the configured rate limiter. About, Contact, Privacy, Terms, `robots.txt` and `sitemap.xml` returned HTTP 200. No console errors were observed during normal page/report/legal-page journeys.
- **Phase 1 boundaries:** anonymous and on-demand; no persistent projects or third-party SEO integrations. Rate limit: 12 requests per 60 seconds. Website crawl is limited to 100 pages, 3 concurrent requests, 8-second per-request timeout, one transient retry, 1 MB HTML per page, 500 extracted links per page, 50 sitemap documents and 10,000 sitemap URLs. Single-page analysis allows 1.5 MB HTML; robots.txt is capped at 100 KB and sitemap XML at 2 MB; blocked URL examples are capped at 100 while exact totals remain visible. External links are recorded but not fetched; JavaScript-rendered links may be missed; robots behavior simulates Googlebot policy; exact normalized-text duplicate detection is not semantic analysis; orphan results are candidates, not proof of indexing.
- **Next:** Phase 2 is now production-verified. Proceed to Phase 3 only, keeping Phases 1 and 2 production-stable and rerunning their regression suites for shared Worker changes.

---

## 1. Our product strategy: free-first, competitor-quality

Our goal is to build a broad, genuinely useful digital-marketing toolkit that can compete with established products.

For every tool/module:

1. **Build the strongest useful version possible with free capabilities first.** Prefer browser-native functionality, open-source libraries, free public data, and APIs with a genuinely free allowance. Do not add a paid dependency just to make a demo look impressive.
2. **Improve existing tools before duplicating them.** Inspect what already exists, identify real user gaps, and upgrade the existing feature where that is the right design.
3. **Do not artificially limit a tool just to force an upgrade.** While we are in the free-first stage, provide the useful capabilities we can sustainably support for free.
4. **Be transparent about limits.** Clearly distinguish free/local functionality, free-tier provider quotas, optional integrations, paid-provider data, and unavailable capabilities. Never describe a trial, a temporary quota or a paid API as unlimited/free.
5. **After the free-first product is competitive, add integrations deliberately.** First research and test suitable free integrations; then add optional limited-free integrations with visible quotas and graceful fallback. Only later consider paid integrations/limited-free plans where ongoing cost or provider value justifies them.
6. **Never silently spend money.** No paid API, account, service, subscription or usage-based provider may be enabled without the owner's explicit approval. Keep provider keys server-side and document expected cost, quota, terms and fallback.

## 2. Mandatory build/upgrade/test loop — repeat for every tool

No tool is considered complete merely because code exists or a card appears on the homepage. Follow this loop for every new tool and every material upgrade:

1. **Inspect first:** read current `main`, README and relevant module docs; inspect existing code, APIs, database tables, integrations and tests. Reuse what is already working.
2. **Define the real capability:** write down what the tool actually does, inputs/outputs, supported platforms, limitations, data sources and what is not included. Avoid vague marketing promises.
3. **Choose the free-first implementation:** prefer client-side/local processing when suitable; otherwise use secure server-side APIs. Assess reliability, privacy, rate limits, provider terms, accessibility and ongoing cost.
4. **Implement the complete useful workflow:** include validation, loading/empty/error/success states, responsive/mobile behavior, accessible controls, clear explanations, safe defaults and graceful handling when data or integrations are unavailable.
5. **Test the feature immediately:** add/update unit and integration tests; test normal, boundary, invalid and failure cases; test mobile layout and keyboard/accessibility basics. Test API security, authorization, tenant isolation, quotas and SSRF protections where relevant.
6. **Run the full project checks:** dependencies/build, all automated tests, lint/type/syntax checks and security audit that the repository supports. Fix failures before moving on.
7. **Test the deployed/public experience after each change:** verify the exact public URL, page load, core user journey, console/runtime errors, network/API responses and mobile behavior. Do not bundle several untested tools and test them only at the end.
8. **Only then update the homepage and public descriptions:** reflect the exact verified feature set. If a tool has one working feature, describe only that one. If a new feature is added, update the relevant description to match the new verified capabilities. Remove or correct claims that are no longer true.
9. **Update documentation and handoff:** record what changed, files/commit, tests, live verification, limitations, dependencies and next step in this README and the module docs.
10. **Move to the next tool only after the current tool's checks pass.** If a test or deployment fails, stop, diagnose and fix it; do not mark it complete.

## 3. Mandatory UX/UI quality standard — every tool

Every TargetBud tool must be powerful and genuinely useful while remaining simple to understand. A technically correct feature is not complete if users cannot easily discover, understand or use it.

- **Clarity first:** use plain-language titles, labels, instructions and action names. Explain specialist terms and metrics in concise, beginner-friendly language; show examples or sensible defaults when they help.
- **Simple workflows:** make the primary task obvious. Group related inputs, use a logical order, avoid unnecessary fields, clutter, jargon, and confusing navigation. Keep advanced controls out of the way until needed.
- **Clear outcomes:** explain what the result means and what the user can do next. Make important outputs easy to scan; provide copy, download or export actions when genuinely useful and implemented.
- **Complete interaction states:** design helpful empty, loading, success, validation, no-data, offline, rate-limit and error states as applicable. Never leave users guessing whether an action worked.
- **Consistent design:** reuse TargetBud's visual language, components, spacing, typography, buttons, forms and feedback patterns across tools. Do not make each tool feel like a different product.
- **Responsive and accessible:** design mobile-first and verify phone, tablet and desktop layouts. Use readable text, sufficient contrast, clear focus states, keyboard-operable controls, labels and accessible feedback.
- **Trust and transparency:** explain required inputs, calculations, data sources, freshness, privacy implications and limitations where relevant. Do not disguise unavailable features or show misleading sample/live results.
- **UX acceptance test for every tool/change:** walk through the complete user journey as a first-time beginner; test mobile layouts, keyboard navigation, labels, validation, empty/error/success states and all primary actions. Fix confusing or broken interactions before release. Include these checks in the same build/upgrade/test loop as functional, security and deployment tests.

A tool passes only when it is both functionally verified and easy for its intended user to understand and complete the main task.

## 4. Homepage truthfulness is a release requirement

The homepage, tool directory, cards, tool pages, metadata, FAQs and guides must always describe the product as it exists today—not the roadmap or intended future.

- Keep a capability-to-copy checklist for every public tool description.
- A feature may be described as available only when it is implemented and verified.
- If only one feature works, say that it has one feature. Do not imply the tool offers a full suite.
- When a new feature is implemented and tested, update the corresponding homepage/tool-directory description in the same change.
- If a feature depends on a provider key, OAuth approval, user account, paid plan, database migration, cron or quota, state that dependency beside the feature.
- Label unimplemented features "Coming soon" (or omit them); never create fake metrics, sample results presented as live, testimonials, integrations or capabilities.
- Do not claim AI generation when output is rule-based/template-based. Explain whether a result is heuristic, locally generated, provider-supplied or AI-generated.
- Display data source, timestamp/freshness and provider attribution where relevant. Do not imply Google ranking guarantees or official Google data where the source is a third-party estimate.
- Recheck all claims whenever a feature, API, provider, quota, UI or data source changes.

## 5. Integrations: phase them in after free-first capability

For each proposed integration, document:
- Provider and exact feature it enables.
- Whether it is open-source, genuinely free, free-tier/limited, trial-only or paid.
- Quotas, fair-use terms, rate limits, geographic/feature restrictions and likely cost after the free allowance.
- Data sent to the provider, retention/privacy implications and required user consent.
- Secret handling, OAuth scopes, authorization and tenant isolation.
- Fallback behavior when disconnected, quota-exhausted, rate-limited or unavailable.
- How users can see usage and disconnect the integration.

Start with integrations that are free and stable. Add limited-free integrations only when they materially improve the product, make the quota visible and prevent surprise charges. Never make core local/free features fail simply because an optional provider is disconnected.

## 6. Development, release and safety rules

- Repository: `hariaahil/targetbud`; branch: `main` only. Work directly on `main`; no feature branches or pull requests unless the owner explicitly changes this rule.
- `main` is the single source of truth.
- TargetBud production runs on Cloudflare. Do not move TargetBud to Vercel or Netlify.
- Preserve the existing production Worker, domains, DNS, Supabase data/schema, credentials and other useful infrastructure. Never delete or recreate production resources without explicit approval.
- Do not expose secrets in code, browser bundles, logs, README or screenshots. Provider secrets stay server-side.
- Preserve authentication, RLS, tenant isolation, rate limiting, SSRF protections and API compatibility.
- Use additive, backward-compatible database migrations; document whether each migration has only been written, applied, or runtime-verified.
- No production deployment until the relevant checks pass. After deployment, verify the actual public URL and record the result. A successful build is not proof of a successful deployment.
- Never claim success when a tool, browser session or deployment check is still pending.

## 7. Mandatory handoff when a chat ends or context is limited

The README is the durable project handoff for another ChatGPT conversation, AI tool or developer. Update it at the end of each meaningful work session, especially before the chat reaches its context limit.

Maintain a **Current work handoff** section with:
- Last updated date and latest `main` commit SHA.
- Current task and exact stopping point.
- What was completed and what was not completed.
- Files changed and relevant routes.
- Exact automated test/build/security results.
- Public URL test results, including failures and pending checks.
- Current production/deployment status; do not confuse GitHub CI success with Cloudflare deployment success.
- Free integrations/provider quotas and credentials/configuration still required (never write secret values).
- Known bugs, risks, inaccurate homepage claims and outstanding work.
- The single next action another chat should perform.

When a new chat starts, it must:
1. Read this README and the latest Current work handoff.
2. Inspect the latest `main` commit and current production state.
3. Verify whether any previously pending test/deployment completed.
4. Continue from the recorded next action without asking the owner to repeat known context.
5. Update this README again before handing off.

Do not paste secrets, private customer data, access tokens or personal information into the README.

---

## CURRENT WORK HANDOFF — 2026-12-12

### Product workflow
The authoritative free-first, test-after-every-change workflow is defined above. Follow it for every new tool and every upgrade. The owner wants to reach competitor-quality with free capabilities first, then add free integrations, then optional limited-free integrations only with transparent quotas/costs. Homepage claims must match verified capabilities exactly. Update this handoff before ending a work session or when chat context is running low.

### Live Cloudflare and SEO Analyzer runtime recheck — 2026-12-12

- **Latest main commit observed:** `dd71aeb11a367c72db97699abff2a972df477652`. No newer code commit was found during this check. The README content blob SHA before this handoff update was `4549815d355f6e69049312cc0190333a5fb6bab9`.
- **Live Cloudflare account state (read-only):** exactly one TargetBud Worker script was listed: `targetbud1`. Its latest deployment is `57e41a15-dd91-4a33-82ef-ffa9b740adbb`, serving version `f17d3845-556c-4a8f-91fe-5fd228e1daa5` at 100%. The three enabled production custom domains are `targetbud.com`, `www.targetbud.com` and `seo.targetbud.com`, all attached to `targetbud1`. This supersedes stale references elsewhere in this README to a Worker named `targetbud`, missing custom domains, or the domains being unattached. No Worker, DNS, secret, or deployment changes were made during this inspection.
- **Live Worker bindings:** `ASSETS`, `SEO_RATE_LIMITER`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `TARGETBUD_ENV`. Cloudflare Worker settings did not list the required secret bindings `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET`.
- **Health endpoint:** `https://seo.targetbud.com/health` returned `ok: true`, `ready: false`, and `missingSecrets: ["SUPABASE_SERVICE_ROLE_KEY","CRON_SECRET"]`.
- **Public page smoke checks:** `https://seo.targetbud.com/` and `https://targetbud.com/tools` both returned HTTP 200 and rendered without observed console/runtime errors. Both passed read-only overflow checks at desktop 1512px and mobile 390px. No tool action was triggered in this page-layout check.
- **Controlled SEO audit smoke test:** submitted only `https://example.com/`. `/api/analyze`, `/api/technical` and `/api/seo-enhancements` returned HTTP 200 and the report rendered (score 56/100 for this intentionally sparse example page). `/api/deep-audit` returned HTTP 503 with `Daily crawl limits are temporarily unavailable.`. UI recovered cleanly; no JavaScript runtime exceptions were observed.
- **Root cause confirmed in source and runtime:** `src/server/api/deep-audit.js` calls `reserveDaily()`; that function returns `allowed: null` when `SUPABASE_SERVICE_ROLE_KEY` is absent, and the handler intentionally fails closed with HTTP 503. Do not bypass the daily quota or allow public deep crawling without restoring the server-only service-role secret and verifying the Supabase quota table/RPC path.
- **Required owner action before the fix can be deployed:** add `SUPABASE_SERVICE_ROLE_KEY` and a strong `CRON_SECRET` as secrets to the existing Cloudflare Worker `targetbud1` (Worker → Settings → Variables and Secrets). Never place either value in Git, README or chat. The service-role key cannot be recovered from the current Worker configuration because it is absent. Once both are configured, re-test `/health`, deep-audit quota behavior (first successful reservation, duplicate/day-limit response, failure release), and cron authentication. Only then assess and approve deployment.
- **Next action:** owner adds the two missing Worker secrets; then continue runtime verification and repair any quota/table issue without weakening fail-closed behavior. Do not begin Keyword Research or another new tool until deep audit and required SEO runtime paths are healthy. Do not claim production readiness based on CI alone.

### SEO Analyzer blank-page repair — 2026-12-12

- **Root causes found:** `SeoAnalyzer.jsx` evaluated effect dependency arrays referencing `audit` and `session` before their `useState` declarations, creating a temporal-dead-zone risk during render. `SeoCrawlJobs.jsx` also called an undeclared `setSchedules` when no user was signed in; its unused `createSchedule` handler referenced an undeclared `frequency` value.
- **Fixes committed directly to `main`:**
  - `b5b35b7c23baf4e8d24719c30391d3900944c200` — moved all SEO Analyzer state declarations before effects.
  - `6525a6ecbdd732df205cbf2a105185f4e6104260` — removed the invalid schedule setter call and unused broken schedule handler. Recurring crawl schedules remain unavailable in the UI and must not be advertised as enabled.
  - `f4d5220e601ca76764be375047cf09d519fd0e79` — added `src/api/seo-ui-regression.test.js` covering state-before-effects ordering and the broken crawl-schedule references.
- **CI:** GitHub Actions run `48935826478` (run #216) completed successfully. All steps passed: dependency installation, SEO API unit tests (including the new UI regression tests), API syntax checks, dependency security audit, production Vite build, and Cloudflare Worker bundle/config validation.
- **Public browser verification:** `https://seo.targetbud.com/` was rechecked in a fresh browser session after the code changes. The SEO Analyzer rendered (not blank), with the URL field, Analyze button, page-limit and crawl-depth controls visible. No uncaught exceptions, unhandled promise rejections or console errors were observed in the final clean-session check. No URL was submitted and no crawl/API action was triggered.
- **Observed diagnostic:** an earlier load during the same browser verification was blank and reported `ReferenceError: setSchedules is not defined`. Subsequent reloads and the final clean session rendered normally. The source-level fix and green CI cover both this defect and the effect/state initialization ordering.
- **Next action:** continue with the next basic tool only after confirming the current public SEO Analyzer remains stable; keep the first-time user flow, mobile layout, empty/error states and accessibility in the acceptance checklist. Do not claim recurring crawl scheduling is available.
- **Mobile UX verification:** public page passed a read-only 390×844 CSS-pixel check on 2026-12-12. URL field and Analyze button were visible; page-limit and crawl-depth controls were stacked and readable; document width matched viewport (390px, zero horizontal overflow); no console errors, uncaught exceptions or unhandled rejections. The form was not submitted and no crawl was started.

### Latest completed work: two browser-based marketing tools

Repository: `hariaahil/targetbud`  
Branch: `main` only  
Code commits:
- `3085b5ef374be45d1e14811cd181ffd77b794cf4` — added `src/src/QuickMarketingTools.jsx`.
- `f58681df10ed4468f8f043d03060217d3b078819` — added `src/src/quick-marketing-tools.css`.
- `032b116e3e3e4293a026bc7b28e7297d5361ded6` — added the tools to `src/TargetBudHome.jsx` and client routes.
- `85aee1521bb2480908f776d49fa1688f0c40267e` — updated `src/worker/index.js` to serve the React SPA entry for clean main-site routes.
- `41c410891d34b4c8a580ad5cf9f4547b52581c48` — updated `src/worker/index.test.js` with clean-route tests.
- `095df53b069f9bec3ad98e6922899bcefe34ccc0` — added this free-first workflow and handoff documentation.

### Tool capability truth — verified 2026-12-12

1. **Caption & Hashtag Generator** — `https://targetbud.com/tools/social-caption-generator`
   - Supports Instagram, Facebook, LinkedIn and YouTube; Professional, Friendly, Funny and Promotional tones.
   - Produces two editable caption ideas and topic-derived/general hashtags, with copy controls.
   - **Important accuracy note:** this is local template/rule-based generation, not an AI model, not a live trend search and not a guarantee of platform reach. No external API, provider key or paid service is used.
   - Hashtag suggestions are basic word extraction and general tags; do not advertise them as trending, researched or performance-ranked.

2. **Marketing ROI Calculator** — `https://targetbud.com/tools/marketing-roi-calculator`
   - Calculates CTR, CPC, conversion rate, ROAS and ROI live from spend, impressions, clicks, conversions and attributed revenue.
   - All monetary values must use the same currency.
   - **Important accuracy note:** ROI currently subtracts ad spend only. It does not include product/COGS, agency fees, taxes or other operating costs; explain this limitation wherever the metric is described. A zero denominator produces an unavailable dash.

### Homepage/tool-directory accuracy
- `src/TargetBudHome.jsx` lists both tools as available and describes only their implemented scope: caption/topic-based hashtag ideas and campaign ROI metrics.
- Tool directory route: `https://targetbud.com/tools`.
- Do not expand claims to AI captions, trending hashtags, publishing/scheduling, live competitor research or full marketing attribution unless those features are implemented and tested.
- When upgrading either tool, update the relevant card and tool-page explanation in the same change.

### Verification record
- GitHub Actions validation run `48933846277` completed successfully on commit `41c410891d34b4c8a580ad5cf9f4547b52581c48`.
- Passed: SEO/API unit tests (including Worker route tests), API syntax checks, dependency security audit, production Vite build, Cloudflare Worker bundle/config validation.
- An earlier run on Worker-only commit `85aee1521bb2480908f776d49fa1688f0c40267e` failed one old route test because its expected asset path had not been updated. The test was corrected in `41c4108`; the subsequent complete run passed.
- Public browser verification on 2026-12-12:
  - `https://targetbud.com/tools` — HTTP 200; React app and both tool cards rendered.
  - Caption route — HTTP 200; test input `small business marketing` generated two captions and hashtags; two caption copy controls and one hashtag copy control were present.
  - ROI route — HTTP 200; test inputs spend 1000, impressions 50000, clicks 1200, conversions 60, revenue 3000 produced CTR 2.40%, CPC 0.83, conversion 5.00%, ROAS 3.00x, ROI 200.00%. Changing spend to 2000 recalculated CPC 1.67, ROAS 1.50x and ROI 50.00%; CTR and conversion rate stayed unchanged.
  - No page errors, unhandled rejections or console errors were observed during those route and interaction tests.
- This verifies the public routes and core flows at the check time. Re-run after every future tool change/deployment.

### Outstanding issue and next action
- The SEO Analyzer previously rendered a blank page on `https://seo.targetbud.com/` with a browser runtime error: `Cannot access 'd' before initialization` in a Vite shared JSX runtime chunk. This was observed before the two new tools were added and has not yet been confirmed fixed. Treat it as an open bug, not a completed feature.
- **Next action:** inspect `src/src/SeoAnalyzer.jsx`, `src/src/SeoSuitePanel.jsx`, `src/src/SeoCrawlJobs.jsx` and their imports to identify and fix the SEO Analyzer runtime error. Add a regression test where practical, run the full validation loop, and verify the live SEO Analyzer before starting another tool.
- No new paid/free-tier external integration was added for the two tools. They run locally in the browser and do not require new secrets or migrations.

---


# TargetBud

**Current product direction (authoritative):** TargetBud is a digital-marketing tools platform. The SEO Analyzer is the first standalone product; the parent platform is `targetbud.com`. SiteForge is historical/retired from the active product direction and must be preserved without expanding or changing its production environment.

Older SiteForge-centric and Vercel-centric sections in this handover are historical notes only. The authoritative execution rules are: work directly on `main`; deploy TargetBud only on Cloudflare; keep `targetbud.com` and `seo.targetbud.com` on the single TargetBud Worker; preserve SiteForge and its infrastructure; do not change DNS until the Worker is complete and verified. Any older branch, Vercel, or release instructions below that conflict with these rules are superseded.

## Production application architecture (authoritative — Cloudflare only)
- `main` is the single source of truth. All approved TargetBud application code, public pages, SEO Analyzer code, API implementation, tests, migrations and deployment configuration belong in this repository on `main`.
- Cloudflare is the hosting and deployment platform. Do not deploy TargetBud to Vercel or create/maintain a Vercel production project for it.
- One Cloudflare Worker with Workers Static Assets serves both canonical hosts:
  - `https://targetbud.com/` — TargetBud public digital-marketing platform.
  - `https://seo.targetbud.com/` — SEO Analyzer application.
- The Vite build has two HTML entries (`index.html` and `seo-analyzer.html`). Cloudflare Worker host routing must serve the correct entry by request hostname. Both hosts share built static assets and the same Cloudflare Worker API.
- Cloudflare is authoritative DNS for `targetbud.com`. Manage the apex and `seo` records in the existing Cloudflare zone; do not change nameservers or disturb mail/domain verification records.
- Existing SiteForge infrastructure and `siteforge.targetbud.com` must be preserved. Do not redirect it or replace its Worker/project.
- Cloudflare Worker configuration lives in `src/wrangler.jsonc`; build from the `src` root with `npm run build`, then deploy production with `npm run deploy` (`wrangler deploy --config wrangler.jsonc`). Do not use `npx wrangler preview` as the production deploy command. The `previews` block is present for Wrangler preview compatibility.
- The currently deployed Cloudflare Worker named `targetbud` has not yet been updated from its fail-closed API stub. The `main` source now has Cloudflare-native `/api/analyze` and `/api/technical`, plus a compatibility adapter for the existing authenticated SEO APIs. Deep audit, crawl jobs, ranking/report schedules and persistence are wired in source; do not treat them as live until Worker secrets are configured and the new release is deployed and runtime-tested.
- Node-specific APIs used by the current analyzer (`node:dns`, `node:http`, `node:https`, `node:net`, `Buffer`, `process.env`) require an explicit Workers-compatible redesign. Preserve SSRF protection, redirect validation, request limits, rate limits, authentication, tenant isolation and safe outbound fetch behavior. Do not weaken security to make the port compile.
- Scheduled crawl/competitor/backlink jobs must use Cloudflare Cron Triggers or Queues/Workflows only after their Worker implementation, credentials and schedules are tested. Never claim a schedule is active until it is configured in Cloudflare and verified.
- Vercel configuration is not part of the TargetBud deployment path.

## Current release sequence
1. Keep all source and documentation on `main`; no separate feature-branch handoff.
2. Build the Cloudflare Worker entrypoint and Static Assets configuration in this repository.
3. Port every real SEO API endpoint from `src/server/api` to the Workers runtime; do not substitute HTTP 501 stubs.
4. Run unit tests, API security tests and a Cloudflare local/preview integration test for both hostnames.
5. Configure Cloudflare Worker routes/custom domains for `targetbud.com` and `seo.targetbud.com` without changing SiteForge.
6. Deploy from `main` through Cloudflare Workers Builds or the approved Cloudflare deployment path.
7. Verify the public site, SEO Analyzer, API endpoints, Supabase auth/RLS, sitemap/robots, mobile layout and scheduled jobs.

## Non-negotiable architecture
- One GitHub repository: `hariaahil/targetbud`
- Existing SiteForge infrastructure is preserved; TargetBud runs on Cloudflare Workers.
- One existing Supabase project (Mumbai region)
- Keep the existing production deployment and Supabase data intact while migrating.
- Canonical SiteForge domain: `https://siteforge.targetbud.com`
- Do not create separate public/admin applications or repositories.

## Application routes
- `/` — public SiteForge homepage
- `/templates` — template marketplace
- `/preview/:slug` — public template preview
- `/login`, `/signup` — authentication
- `/admin` — platform administration
- `/dashboard` — customer workspace
- `/builder/:siteId` — website editor
- `/tools/seo-analyzer` — TargetBud SEO Analyzer (separate Vite HTML entry)

## Product vision and goals

### Long-term vision (12–36 months)

Build TargetBud into a dependable, modular, AI-assisted business growth platform for individuals, creators, small businesses and agencies. The goal is to bring the practical tools needed to launch, operate, measure and grow a business into one connected ecosystem—not a collection of disconnected demos.

Long-term outcomes:
- **One connected platform:** a shared identity, workspace, billing/plan model, tenant isolation and consistent navigation across modules.
- **Launch online quickly:** SiteForge website/store builder, reusable industry templates, custom domains, hosting and publishing workflows.
- **Run commerce end to end:** reusable commerce services for catalog, variants, inventory, cart, checkout, orders, payments, shipping, returns/refunds and customer management, using trusted external payment/shipping providers where appropriate.
- **Grow visibility and acquisition:** SEO Analyzer, keyword and competitor research, technical audits, rank monitoring, local SEO, content planning and reporting.
- **Understand business performance:** a TargetBud Today command center with a live snapshot, important trends, tracked items, actionable alerts and useful metrics.
- **AI-assisted execution:** turn goals into guided learning/action plans, recommendations and repeatable workflows; explain why an action is recommended and let the user approve consequential actions.
- **Agency-ready delivery:** multi-client workspaces, permissions, reusable templates, white-label reporting and client-friendly collaboration.
- **Sustainable product:** reliable security, privacy, accessibility, performance, supportability and transparent operating costs; prefer free/open services where practical, but do not compromise reliability or user data to avoid reasonable provider costs.

A separate market-intelligence/trading workspace has also been explored for TargetBud Today, including scheduled FYERS market scans and dashboards such as Top 10, Early Momentum and Extended/Chase Warning. Treat this as an optional, separately permissioned module with clear risk disclosures and data-provider limits; do not mix brokerage credentials or trading actions into SiteForge/Commerce or imply guaranteed returns.

### Short-term goals (next 1–3 development cycles)

Prioritize a usable, testable foundation over adding many unfinished features:
1. **Stabilize `main`:** inspect the current main commit, fix build/runtime issues directly on `main`, and keep repeatable tests green.
2. **Finish SEO Analyzer safely:** configurable crawl limits with hard safety ceilings; then backlink history and competitor history; then client-ready white-label reports.
3. **Prove end-to-end SiteForge flows without disturbing production:** authentication, tenant isolation, create/edit/preview/publish a site, product management, cart/checkout integration, order status and refund workflow in a non-production environment.
4. **Strengthen shared foundations:** consistent API/error handling, tenant-aware authorization, database migrations/RLS, audit logs, rate limits, monitoring and backup/recovery procedures.
5. **Build the command center incrementally:** live snapshot, trending topics, tracked items and actionable alerts; clearly show data source, last-updated time, unavailable data and alert rationale.
6. **Validate market scanner separately if pursued:** scheduled FYERS data retrieval, historical backtesting, Top 10/Early Momentum/Extended-Chase views, stale-data handling and paper/simulation validation before considering any live execution.
7. **Prepare a real pilot:** choose a small number of test businesses/users, measure setup time, successful publishing, SEO task completion, checkout/order reliability and user feedback before broad launch.
8. **Control costs:** document which integrations are free, usage-limited or paid; set quotas and alerts; never silently incur paid API usage.

### Product and engineering principles

- Ship complete user journeys, not just screens or API stubs.
- Keep modules independently testable but share authentication, billing, tenant, design-system and observability foundations.
- Make AI suggestions explainable and user-controlled. Require explicit confirmation for publishing, payments, refunds, external messages, account changes or financial transactions.
- Show source, freshness and confidence for live/third-party data. Never fabricate rankings, metrics, reviews or market signals.
- Build security and tenant isolation into every feature from the start.
- Prefer additive migrations and backwards-compatible changes.
- Measure quality through real tests and pilot outcomes; code presence alone is not proof of readiness.
- Keep production stable. Feature-branch development and staging validation come before any approved release.

## Product modules
1. Public SiteForge marketplace and template previews.
2. Basic and Advanced website editor modes using one shared page model.
3. Shared Commerce Engine for products, variants, inventory, carts, checkout, orders, refunds, shipping and customer accounts.
4. Platform administration, tenant management, plans and analytics.
5. TargetBud Advanced SEO Analyzer and research workspace (details and handoff status below).

## Existing infrastructure to preserve
- Vercel project: `siteforge-admin` (Vite)
- Supabase project ref: `essqrkverkwwznymhsms` (Mumbai)
- Existing schema includes tenants, tenant_memberships, stores, products, product_variants, orders, site_pages and site_page_sections.
- Existing tenant-scoped RLS and published-site/page/section public-read policies must be reviewed before any schema change.
- Existing seeded store templates: Atelier, Volt, Daily Market, Glow, Haven and Foundry.

## Migration / safety rules
- Recover and inspect the existing source before replacing it.
- Preserve current production behavior until the replacement is built and tested.
- Never commit Supabase service-role keys, payment secrets, OAuth secrets, API credentials, or customer data.
- Never store raw payment-card data; use provider tokenization and store provider references/status only.
- Make schema changes through reviewed, additive migrations; preserve tenant isolation and RLS.
- Verify build, authentication, public pages, tenant boundaries and commerce flows before production promotion.

---

# AI / developer handoff — TargetBud SEO Analyzer

> Read this section before making any changes to the repository. It records the current working branch, non-negotiable instructions, completed work, known gaps, configuration dependencies and the next steps so another ChatGPT conversation or AI coding tool can continue without restarting or duplicating work.

## Current working state

- Repository: `hariaahil/targetbud`
- Active development branch: `main` (the only branch to change for TargetBud work).
- Base branch: `main`
- Last inspected comparison (December 10, 2026): feature branch is **111 commits ahead of main and 0 behind**. Re-check GitHub before relying on this count.
- Existing PR reference from project discussions: PR #4. Verify its live status before taking PR actions.
- The SEO Analyzer is served at `https://seo.targetbud.com/` using a separate Vite HTML entry. The TargetBud parent site is served at `https://targetbud.com/`.
- Do not create feature branches or PRs for TargetBud unless the project owner explicitly changes this instruction.

## Critical instructions — do not violate

1. **Do all TargetBud and SEO development directly on `main`. Do not create feature branches or PRs.**
2. **`main` is the sole source of truth and production branch.**
3. **Deploy TargetBud only through Cloudflare. Never use Vercel for TargetBud hosting or production deployment.**
4. Keep existing SiteForge application, routes, infrastructure and Supabase data untouched.
5. Do not replace SiteForge files or its entry point to add SEO functionality. Keep the SEO Analyzer as its separate entry.
6. Inspect the current branch and existing code before editing. Reuse existing modules; do not rebuild features that already exist.
7. Make focused, additive changes. Preserve existing API contracts, authentication, RLS, tenant isolation, rate limits and SSRF protections.
8. Never commit secrets. Provider credentials belong in server-side environment variables only; never expose them through `VITE_` variables.
9. Update this README (or the relevant module documentation) when implementation/configuration status materially changes.
10. Do not call a feature complete merely because source code exists. Distinguish **implemented in code**, **configured**, and **verified by tests/runtime**.
11. Before any merge/release, run build and functional/security/integration checks and report exact results. Do not claim tests were run unless they were actually run.
12. When continuing in a new AI chat/tool, first read this handoff, inspect the current branch/PR and recent commits, then verify the code before deciding what remains.

## SEO Analyzer implementation map

The SEO work is under the `src` project directory. Key files observed on the feature branch:

- `src/SEO_ANALYZER.md` — module documentation, configuration requirements, safety boundaries and release checklist.
- `src/seo-analyzer.html` — separate HTML entry.
- `src/src/SeoAnalyzer.jsx` — analyzer UI.
- `src/src/SeoSuitePanel.jsx` — advanced SEO workspace UI.
- `src/src/seo-analyzer.css` — analyzer styles.
- `src/src/seo-entry.jsx` — SEO entry point.
- `src/api/analyze.js` — page analysis endpoint.
- `src/api/technical.js` — technical SEO checks.
- `src/api/deep-audit.js` — bounded multi-page crawl and audit, including worker-only job control/progress hooks.
- `src/api/seo-crawl-jobs.js` — authenticated crawl job and recurring schedule management.
- `src/api/seo-crawl-worker.js` — CRON_SECRET-protected worker, lease claims, retries and recurring schedule enqueueing.
- `src/src/SeoCrawlJobs.jsx` — signed-in background crawl job workspace.
- `src/supabase/seo-crawl-jobs.sql` — durable crawl-job/schedule schema and owner-scoped RLS.
- `src/api/serp.js` — SERP lookup and provider normalization.
- `src/api/seo-suite.js` — keyword research, competitors, content gaps, backlink explorer, local checks and map visibility.
- `src/api/seo-backlink-monitor.js` — authenticated backlink snapshots, scheduled scans, history diffs and optional webhook alerts.
- `src/api/seo-competitor-monitor.js` — authenticated organic competitor snapshots, scheduled scans, top-20 sample comparisons and metric deltas.
- `src/supabase/seo-backlink-monitor.sql` — backlink monitor projects/snapshots schema and owner-scoped RLS.
- `src/supabase/seo-competitor-history.sql` — competitor history projects/snapshots schema and owner-scoped RLS.
- `src/api/seo-enhancements.js` — optional advanced integrations such as Search Console, indexing and provider-backed data.
- `src/api/seo-tracking.js` — authenticated keyword tracking, rank history, threshold controls and scheduled checks.
- `src/api/seo-gbp.js` — optional Google Business Profile OAuth, locations and reviews.
- `src/api/seo-history.js` — saved audit history.
- `src/api/seo-report-delivery.js` — scheduled branded email/PDF report delivery.
- `src/supabase/seo-audit-history.sql` — audit history schema and RLS.
- `src/supabase/seo-tracking.sql` — tracked keywords, rank history and RLS.
- `src/supabase/seo-integrations.sql` — Google Business Profile token storage and report subscriptions.
- `src/vercel.json` — SEO route rewrites and scheduled cron definitions.
- `src/vite.config.js` — multiple Vite HTML entries.

Always fetch the latest branch version of a file before editing; this file map can become stale.

## Completed / present in feature branch

The following functionality was found in source during the December 10, 2026 branch review. The project owner also confirmed the latest implementation checkpoint below.

### Core analyzer and crawl
- Single-page on-page SEO analysis: title, description, headings, canonical, robots/noindex, Open Graph, viewport, image alt attributes, JSON-LD presence and language.
- Technical checks: HTTP status, HTTPS, redirects, root robots.txt, sitemap and a small sample of same-origin links.
- Bounded deep audit: discovers pages through sitemap and page links; configurable 8, 15 or 25-page ceilings and 1–3 link levels, subject to hard fetch/time budgets; reports duplicate titles/descriptions and content/heading/structured-data signals.
- Optional Google PageSpeed Insights mobile diagnostics and CrUX field data where available.
- Read-only crawler with DNS/public-IP checks, redirect revalidation, request limits, timeouts and byte limits to reduce SSRF risk.

### SERP and research workspace
- Manual keyword SERP lookup with configured provider options (Bright Data, SerpApi, SearXNG fallback).
- Keyword research and keyword clustering.
- Competitor discovery.
- Competitor keyword/content-gap analysis.
- Backlink explorer and referring-domain samples.
- Content optimizer (editorial heuristic, not a Google ranking score).
- Local SEO on-page checklist.
- Local Maps visibility snapshot using a configured SERP provider. This is a localized third-party snapshot, not an official Google local ranking grid/API.

### Tracking and reporting
- Signed-in users can save keyword/domain tracking pairs.
- Rank history and latest-position comparison for the same keyword tracked across multiple domains.
- Per-keyword alert thresholds: Off, Top 3, Top 5, Top 10, Top 20, Top 50 or Top 100.
- Pause/resume tracking without deleting history.
- Authenticated API controls for tracking settings.
- CSV export for keyword research, competitor lists, content gaps, backlink samples, referring domains and local map results. CSV exports only include rows already returned to the browser.
- Saved audit history and comparison between two saved audits for the same URL.
- Google Business Profile OAuth connection, location listing and review reading (credential/API-access dependent).
- Scheduled daily/weekly branded HTML email summaries with a generated PDF attachment (Resend, Supabase and Vercel Cron dependent).
- Existing browser print-to-PDF report.

### Latest owner-confirmed implementation checkpoint

Historical checkpoint: the project owner previously reported the following work on `feature/targetbud-seo-analyzer`. Treat that branch as historical; inspect `main` before reusing any of it:
- Custom rank alerts: Off, Top 3, 5, 10, 20, 50 or 100 per tracked keyword.
- Pause/resume keyword tracking without deleting ranking history.
- CSV exports for keyword research, competitors, content gaps, backlinks and referring-domain results.
- Authenticated tracking controls through the signed-in user's API.
- Updated database migration, setup documentation and PR description.

This checkpoint is consistent with the source inspected on the branch. Do not re-implement these features unless a fresh code review or test demonstrates a defect.

## Known remaining development gaps

These are the next practical development items identified during the branch review. Re-check the latest source and PR before starting because work may have progressed since this snapshot.

1. **Configurable full-site crawler**
   - **Phase 1A implemented in code:** page-limit choices of 8, 15 or 25; depth choices of 1, 2 or 3; hard ceilings of 25 pages, 3 link levels, 28 page fetches and an 18-second crawl time budget; same-origin breadth-first discovery; UI reports failed and discovered-but-unscanned pages and whether the time budget was reached.
   - The original one-shot audit remains synchronous. Phase 1B background-job code is now present on this branch: signed-in job creation/listing, pause/resume/cancel actions, per-page progress persistence, a CRON_SECRET-protected worker with conditional lease claims/retries, and daily/weekly recurring schedules.
   - Limits in code: 3 active jobs and 10 jobs per rolling 24 hours per user; up to 5 active schedules; one job per worker invocation; up to 3 worker attempts with a 55-second lease.
   - `src/supabase/seo-crawl-jobs.sql` was applied to the connected Supabase project on December 10, 2026 (migration `20261210060935`). Post-apply checks confirmed both tables exist, RLS is enabled, each table has one owner-scoped SELECT policy, `anon` has no SELECT access, and `authenticated` has no direct INSERT/UPDATE/DELETE privileges. Server configuration and runtime validation are still required; the UI/worker is not yet confirmed operational.
   - Vercel Cron is configured for every five minutes and the worker/deep-audit functions request 60-second duration. Confirm the Vercel plan supports both settings before deployment.
   - Phase 1B code is committed but has not been build-, runtime-, race-, auth/RLS-, cron- or end-to-end-tested. Do not describe it as production-ready.
   - The worker reuses the existing SSRF-hardened crawler; pause/cancel are checked between page fetches, not during an in-flight request. Do not move crawl work into a long-running browser request.
   - Preserve the existing SSRF defenses: public DNS/IP validation, pinned connections, redirect revalidation, standard ports only, size/time limits and no private/localhost targets.
2. **Historical backlink monitoring — Phase 2 implemented in code and database**
   - Signed-in users can save up to five domains, take manual snapshots, or opt into daily/weekly DataForSEO snapshots.
   - Each snapshot stores the provider summary and up to 1,000 returned backlink rows; it compares with the previous snapshot for newly observed links and links absent from the latest sample.
   - The UI shows dated history, snapshot counts, newly observed links and CSV export. Optional webhook alerts report newly observed links; sample-absent links are only alerted when the provider result indicates the sample is complete.
   - Missing from a limited provider sample is not proof that a backlink was deleted. Provider sample completeness is surfaced and no unsupported lost-link claim is made.
   - Manual scans have a six-hour cooldown. Daily/weekly schedules are opt-in and provider usage may incur DataForSEO charges.
   - `src/supabase/seo-backlink-monitor.sql` was applied as migration `20261210061235`; RLS and privilege checks passed. API/provider/Cron runtime tests remain outstanding.
3. **Competitor history and richer comparisons**
   - Competitor discovery and keyword-gap analysis exist.
   - Tracked keyword positions can be compared across domains, but a dedicated historical competitor intelligence/reporting view was not confirmed.
4. **White-label client reporting**
   - Scheduled branded email/PDF delivery exists in code.
   - Custom per-client logos, brand colors, layouts and client-facing report customization remain future enhancements.
5. **Validation and release readiness**
   - Full production build, endpoint/runtime checks, provider integration checks, Supabase migration/RLS verification, OAuth test, cron test, email/PDF delivery test, responsive UI test, security review and end-to-end tests were not verified in the branch inspection.
   - The module documentation itself says the new modules had not yet completed build, runtime, provider, security or end-to-end validation in that implementation pass.

## External configuration / integration dependencies

Features that are present in code may remain unavailable until configured. Verify environment variables and provider permissions without exposing secret values.

- **Upstash Redis:** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` — shared production rate limits/quotas.
- **PageSpeed Insights:** `GOOGLE_PAGESPEED_API_KEY` — optional mobile Lighthouse diagnostics.
- **Search Console:** `GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON`, optional `GOOGLE_SEARCH_CONSOLE_SITE_URL` — requires service account access to the property.
- **DataForSEO:** `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`; optional `DATAFORSEO_LOCATION_CODE`, `DATAFORSEO_LANGUAGE_CODE` — paid keyword, competitor and backlink datasets; check account quotas/costs.
- **SERP providers:** `BRIGHTDATA_API_KEY`, `BRIGHTDATA_SERP_ZONE`, `SERPAPI_API_KEY`, or `SEARXNG_BASE_URL` and optional `SEARXNG_API_KEY`. Use the provider actually configured and label metasearch data accurately.
- **Deep crawl/browser rendering:** optional `BROWSERLESS_TOKEN`; external service may incur charges.
- **Supabase history/tracking/integrations:** client `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`; server `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Service-role key must remain server-side.
- **Google Business Profile:** `GBP_CLIENT_ID`, `GBP_CLIENT_SECRET`, `GBP_REDIRECT_URI`, `GBP_TOKEN_ENCRYPTION_KEY`; Google Cloud APIs, OAuth consent, Business Profile API access and user authorization are required.
- **Scheduled jobs:** `CRON_SECRET`; verify Vercel Cron availability and project settings. Existing cron entries are daily rank tracking at 03:00 UTC, report delivery at 04:00 UTC, backlink monitoring at 05:00 UTC (only opted-in domains), and the five-minute crawl worker.
- **Email reports:** `RESEND_API_KEY`, `RESEND_FROM_EMAIL`; sender/domain must be verified with Resend. Optional `TARGETBUD_SEO_URL`.
- **Backlink alerts:** optional server-only `SEO_BACKLINK_ALERT_WEBHOOK_URL`; notifications are sent for newly observed links and only for sample-absent links when the provider sample is marked complete.
- **Provider quota controls:** review `SERP_BRIGHTDATA_MONTHLY_LIMIT`, `SERP_SERPAPI_MONTHLY_LIMIT`, `SERP_SEARXNG_MONTHLY_LIMIT`, `SEO_TRACKING_DAILY_LIMIT` and any module-specific quotas. Configure caps at or below actual provider entitlements.
- Supabase migrations `src/supabase/seo-crawl-jobs.sql` and `src/supabase/seo-backlink-monitor.sql` were applied to the connected Supabase project and verified on December 10, 2026 (migrations `20261210060935` and `20261210061235`). The audit-history, tracking and integrations SQL files remain unverified/unapplied there. Do not apply further schema changes without explicit authorization and a migration/RLS review.

The detailed and potentially more current setup instructions are in `src/SEO_ANALYZER.md`. Read it before changing integrations.

## Recommended next work order

1. **Phase 1A is now implemented in code:** configurable page/depth controls, same-origin breadth-first crawl, page/fetch/time ceilings and crawl coverage feedback. It has not yet been build- or runtime-tested.
2. **Phase 1B code is now committed but unverified:** complete SQL/RLS review and non-production migration, verify Vercel Cron/function-duration compatibility, then run build, API, auth isolation, worker lease/retry, pause/cancel and end-to-end tests.
3. **Phase 2 historical backlink monitoring is implemented in code and its database migration is applied.** Complete provider, API, Cron, security and end-to-end validation before release.
4. Implement dedicated competitor history and historical comparison reports.
5. Implement white-label PDF/client report branding and client-facing report controls.
6. Run full build, API, database/RLS, provider, cron, OAuth, report delivery, responsive, security and end-to-end validation.
7. Update this handoff with exact completed items and test evidence.
8. Only after owner approval, discuss merge/release. Do not merge or deploy by default.

## Required handoff format for future AI sessions

At the start of a continuation:
- State the repository and active branch discovered from GitHub.
- State whether main/production were left untouched.
- List verified completed work separately from code-present-but-unconfigured features.
- List remaining work and test evidence.
- Identify the single next task before editing.
- Do not ask the owner to repeat instructions already recorded here.

At the end of a work session:
- Record changed files and the commit SHA.
- Record build/test commands and their actual outcomes (including failures/not run).
- Record required environment variables/migrations without revealing values.
- Update the completed/remaining sections above.
- Confirm no merge or production deployment occurred unless explicitly authorized.

---

## Recovery status (2026-12-09)

The current production deployment source tree contains:
- `src/index.html`
- `src/package.json`
- `src/src/main.jsx`
- `src/src/style.css`
- `src/vite.config.js`

The Vercel deployment file-content endpoint returned truncated contents for `main.jsx` and `style.css`. The built production JS and CSS assets are readable, but they are not a substitute for the complete editable source. Do not overwrite the existing Vercel project until the full source is recovered or a reviewed replacement is ready.


## Phase 3: historical competitor intelligence

The feature branch now includes a historical organic competitor workspace:

- Signed-in users can track up to five active domains per account.
- Manual, Daily and Weekly snapshots use the existing DataForSEO Labs `competitors_domain/live` endpoint and the configured country/location.
- Each snapshot stores up to 20 organic competitors with estimated organic keyword count, estimated traffic and the provider's position metric.
- Snapshot comparisons show newly observed competitors, domains absent from the latest top-20 sample and metric deltas for competitors present in both samples.
- The UI includes snapshot history, CSV exports, pause/resume, schedule controls and optional alerts for newly observed competitors.
- Manual is the default. Daily/Weekly checks and alerts are opt-in; provider usage may incur DataForSEO charges.
- A domain missing from a limited top-20 result is **not** treated as a confirmed lost competitor. Metric estimates are third-party estimates, not Google Analytics/Search Console measurements.
- Manual scans use a six-hour atomic timestamp claim to reduce duplicate concurrent paid scans. The API is authenticated and owner-scoped; service-role credentials remain server-only.

### Phase 3 database and configuration

1. `src/supabase/seo-competitor-history.sql` was applied to the connected Supabase project on December 10, 2026 as migration `20261210061633` (`seo_competitor_history`).
2. Verification confirmed RLS on both tables, one owner-scoped SELECT policy per table, no anonymous SELECT, no authenticated direct writes, and service-role SELECT/INSERT access.
3. DataForSEO credentials already used by the SEO research workspace are required: `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`. Optional alert destination: `SEO_COMPETITOR_ALERT_WEBHOOK_URL` (server-side only).
4. Vercel Cron is configured for `/api/seo-competitor-monitor` every 15 minutes at minute 0, 15, 30 and 45 UTC. Only active Daily/Weekly projects whose next run is due are scanned; at most two projects are processed per invocation to stay within the 60-second function budget.
5. Build, authenticated API, DataForSEO provider, Cron, alert webhook and end-to-end runtime tests have not yet been run. Keep the PR draft until those checks pass.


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

---

# Current product direction and release gate — 2026-12-11

This section supersedes older SiteForge-centric product descriptions below where they conflict with the current product decision.

## Current TargetBud direction
- TargetBud is the parent digital-marketing tools platform. The SEO Analyzer is the first standalone product at `https://seo.targetbud.com/`.
- The parent website is `https://targetbud.com/`.
- All tools are intended to be free to users for now. Initial monetization may use AdSense after policy/consent readiness. Do not introduce subscriptions, paid tiers or paywalls without a separate product decision.
- SiteForge was reactivated by the owner on 2026-12-13 as the public website builder at `https://site.targetbud.com/`. Preserve its existing source, data and infrastructure; follow the SiteForge AI Builder handoff below for SiteForge-specific work. The SEO Analyzer remains a separate TargetBud product.
- Keep all TargetBud code, including the SEO Analyzer and parent platform, directly on `main`. Do not create separate feature branches.

## User-approved execution order
1. **SEO Analyzer first:** validate and fix the Analyzer; do not proceed to production until its required checks pass.
2. **Production second:** release the verified Analyzer build with explicit approval. Do not alter DNS or production deployment during Phase 1.
3. **Parent-site SEO third:** after production release, fix route-specific canonical URLs, unique metadata, original blog articles, sitemap/robots, structured data and consent/legal readiness on the parent website.

## Phase 1 work completed in this pass
- Fixed the Vercel catch-all API router to parse `/api/{route}` paths safely; the previous escaped regular expression was invalid JavaScript and prevented API routing.
- Fixed the agency utility unit-test import after server modules were consolidated under `src/server/api`.
- Expanded `npm run test:seo` to run both `src/api/*.test.js` and `src/server/api/*.test.js`.
- Corrected over-escaped regex patterns in the on-page analyzer, technical audit and crawl-job URL normalization. The technical audit now extracts same-origin links and robots sitemap references using the intended patterns.
- Technical audit now returns HTTP 400 for explicitly blocked/non-public/unsupported targets instead of misclassifying those user inputs as upstream 502 failures.
- Added tests for API router dispatch/404 handling and for on-page/technical analyzer SSRF boundaries.
- GitHub Actions strict validation passed on commit `c145d8b3b63801d9517f6602fa9e0f0e9556d961` (run `48626515191`): all SEO API unit tests, syntax checks for every API JavaScript module, `npm audit --audit-level=high`, and the Vite production build succeeded. The earlier syntax gate exposed and led to correction of a malformed apostrophe in `seo-report-delivery.js`.

## Current verification blockers
- The live `seo.targetbud.com` application could not be independently reached during this validation pass.
- The Vercel project `targetbud-seo-analyzer` currently reports `live: false`, has no `seo.targetbud.com` project-domain attachment, and has no completed preview deployment for the current fixed commit.
- A preview deployment attempt was blocked by Vercel's account-level deployment API limit (more than 100 deployments in 24 hours). Do not retry until the quota resets or the account owner resolves the limit. This is a deployment-tool quota, not an application build failure.
- Cloudflare's `targetbud.com` DNS zone currently has no `seo.targetbud.com` DNS record. Do not add it during Phase 1; DNS changes belong to the approved production-release phase.
- The project is on Vercel Hobby. Sub-daily Cron schedules (for example, five-minute crawl workers and fifteen-minute competitor monitors) cannot be relied on with this plan. Keep recurring background features disabled until an approved external scheduler or compatible plan is configured. Manual core audits can be validated separately.
- Optional integrations are not equivalent to free built-in functionality: DataForSEO, SERP providers, Browserless and Resend may incur charges; Search Console/Business Profile require account authorization and, in some cases, API eligibility. Keep optional provider credentials disabled unless the user approves the cost and setup.

## Phase 1 release checklist — still required
- [ ] Strict GitHub Actions run passes API syntax checks, all unit tests, high-severity dependency audit and production build.
- [ ] Create a fresh preview after the Vercel deployment quota resets; verify the exact current commit.
- [ ] Exercise the UI in desktop and mobile browsers.
- [ ] Test a public website through basic on-page audit, technical audit, deep crawl and report rendering.
- [ ] Confirm SSRF protections reject localhost/private/reserved IPs, credentials in URLs, unsafe redirects and unsupported ports/protocols.
- [ ] Verify signed-in auth, owner isolation, audit history and rank tracking against the intended Supabase project.
- [ ] Verify background crawl job lease/retry/pause/resume/cancel behavior and scheduler compatibility before exposing it to customers.
- [ ] Verify provider-backed modules only when their credentials, permissions, quota and cost are explicitly approved.
- [ ] Verify the production domain and DNS plan only after Phase 1 passes; do not change production during this phase.

**Release status:** Phase 1 is in progress, not complete. Source fixes and CI checks are not a substitute for a deployed preview and end-to-end runtime verification. No production deployment, DNS change, merge to `main`, or SiteForge change has been performed.

## Latest Phase 1 checkpoint — 2026-12-11

- **CI:** strict validation passed on `c145d8b3b63801d9517f6602fa9e0f0e9556d961`: tests, all API syntax checks, high-severity dependency audit and production build passed.
- **Database hardening:** applied migration `seo_table_privilege_hardening` (version `20261210191819`) to the connected Supabase project. Verified all eight SEO tables have RLS enabled; anon has no SELECT; authenticated has SELECT only on the six owner-scoped job/backlink/competitor tables; authenticated has no INSERT, UPDATE, DELETE, TRUNCATE or TRIGGER privilege. Agency tables remain server/service-role only.
- **Remaining Supabase security notices:** the SECURITY DEFINER tenant-owner helper is intentionally used by an RLS policy and checks `owner_user_id = auth.uid()`; keep it unless the RLS design is safely refactored. Leaked-password protection remains disabled and needs an owner decision. Do not change this Auth setting silently.
- **Vercel:** the latest available preview is still an old failed deployment from commit `bbec797`, rejected by the Hobby 12-serverless-function limit. The new catch-all router reduces the API surface to one Vercel function, but a fresh preview has not yet been created.
- **Deployment API quota:** Vercel refused a new preview creation because the account exceeded 100 deployment API calls in 24 hours. Wait for quota reset or have the account owner resolve the limit; do not keep retrying.
- **Domain:** `seo.targetbud.com` is not attached to the Vercel Analyzer project and no matching DNS record exists in the connected Cloudflare zone. This is intentionally left unchanged until the approved production phase.
- **Phase 1 status:** source-level fixes and strict CI pass; database SEO-table grants are hardened. Live preview, real-browser UI, authenticated multi-user isolation and end-to-end provider/runtime tests are still pending. **Not production-ready yet.**



## Authoritative continuation note — 2026-12-11 (supersedes older handoff text)

- Repository: `hariaahil/targetbud`; branch: `main` only.
- TargetBud hosting: Cloudflare Workers + Static Assets only. Do not deploy TargetBud to Vercel.
- Canonical hosts: `targetbud.com` for the main digital-marketing platform and `seo.targetbud.com` for the SEO Analyzer.
- Existing SiteForge service and its infrastructure must remain untouched.
- Do not modify DNS until the complete Worker and API have passed preview/integration tests.
- The current GitHub Actions validation run `48631065677` completed successfully: SEO tests, API syntax checks, npm high-severity audit and Vite production build all passed.
- Historical checkpoint: the deployed Cloudflare Worker still serves the two static HTML entries and returns HTTP 503 for all `/api/*` routes because it has not been redeployed. The current `main` source has since migrated `/api/analyze` and `/api/technical`; other API routes remain unavailable pending migration.
- `src/wrangler.jsonc` includes the Static Assets binding and `previews: {}`. From the `src` working directory, production command is `npm run deploy`; local development is `npm run preview`. Do not configure `npx wrangler preview` as a production deploy command.
- The successful GitHub validation does not prove a Cloudflare deployment. No production deploy, DNS change, or public-domain verification is recorded as completed.
- Next engineering task: port the existing SEO API handlers to the Workers runtime without weakening SSRF, authentication, tenant isolation, rate limits or Supabase RLS. Keep paid providers disabled unless the owner approves credentials and costs. Add Worker integration/security tests before enabling API routing.


## Verified operational status — 11 December 2026

This section records observed repository and Cloudflare state. It supersedes any older status statements elsewhere in this handover.

### GitHub
- Repository: `hariaahil/targetbud`; `main` is the only active source-of-truth branch for new work.
- Last inspected main commit before this status update: `da96791ad4d51223985e107dda33c41cde364fd2`.
- Historical CI checkpoint only: run `48631065677` validated the earlier 503 stub. It does not validate the newer Cloudflare API migration. Use the latest CI run for the current `main` commit before release.
- PR #4 (SEO Analyzer + TargetBud parent application) is merged into main.
- PR #5 (Cloudflare host-router launch) was closed as superseded, not merged. It targeted the obsolete `cloudflare/seo-launch` branch and carried stale Vercel configuration. Do not reopen or merge it.
- PR #3 (Digital Marketing MVP) remains an unmerged older branch with a separate `digitalmarketing.targetbud.com` host assumption. Review and selectively port useful browser-only tools/content into the current TargetBud app; do not merge its old host routing or Vercel configuration wholesale.
- PRs #1 and #2 concern SiteForge changes/commerce. Preserve SiteForge and its production environment; do not fold these into TargetBud or alter SiteForge without a separate explicit request.
- Several legacy feature branches remain. Do not bulk-delete branches: some contain unique work not yet reconciled. Preserve them until each unique feature has been reviewed and either ported or explicitly retired.

### Cloudflare — verified current state
- Cloudflare zone `targetbud.com` is active and authoritative.
- Existing Worker name: `targetbud`; Worker script tag: `f5e0171e276e4a698aca063523a98dba`.
- Deployed Worker version observed: `948b7b57-7f7b-4496-b460-e838354cc647`; deployment ID `d9508c1b-e100-4a6c-b066-b8e76f226a4b`.
- The deployed Worker is still a prototype/stub. Its source currently returns HTTP 503 with `api_migration_incomplete` for every `/api/*` route. Do not represent it as a complete production application.
- Cloudflare Worker architecture inspection found only the `workers.dev` hostname and preview URL. No custom domains and no zone Worker routes are configured.
- Current DNS records include apex `targetbud.com` A record `160.153.0.37` with proxy disabled and `www` CNAME to apex with proxy disabled. No `seo.targetbud.com` record exists. Do not change DNS until the Worker and APIs are complete and verified.
- Existing Workers Builds configuration is attached to this Worker, but it watches branch `feature/targetbud-main-site` and uses `npx wrangler preview` as its deploy command. This is wrong for production. The correct production command is `npm run deploy` from `/src`, after `npm install && npm run build`.
- A GitHub repository connection for `hariaahil/targetbud` exists in Cloudflare. The existing Worker build configuration was not replaced because it already exists. Do not start a production build or change the watched branch until the Worker API migration is ready; automatic builds could otherwise publish the current 503 API stub.
- No production deployment, custom-domain attachment or DNS modification was performed during this status check.

### Required next work before production
1. Keep working directly on `main`; do not create feature branches or PRs.
2. Verify the Cloudflare Workers API adapter and all SEO routes end-to-end, then deploy only after the required Worker secrets are installed. Public-site fetching uses the `global_fetch_strictly_public` compatibility flag, URL validation and redirect revalidation; the old Node implementation remains as reference.
3. Add Worker integration tests for all supported API routes. Do not accept a test suite that merely asserts the 503 migration placeholder.
4. Verify Supabase auth/RLS and required bindings. Keep paid third-party integrations disabled until approved credentials are configured.
5. Only then update Workers Builds to watch `main`, set production deploy command to `npm run deploy`, run and verify the production build, attach `targetbud.com` and `seo.targetbud.com` to the same Worker, and update DNS/proxy settings as required.
6. Verify both hostnames, every API route, authentication, reports, SEO history, crawl/rank monitoring and mobile behavior before calling the release live.

### Tooling constraint
TinyFish is not required for GitHub or Cloudflare administration. Use the GitHub and Cloudflare connectors/API directly. TinyFish browser automation was not started because its wallet was below zero; do not block GitHub/Cloudflare work on TinyFish.


# Final SEO branch reconciliation and Cloudflare operating rules — 2026-12-11

This is the latest authoritative status. It supersedes conflicting historical handoff notes, especially any instructions to use Vercel, develop on feature branches, deploy a separate SEO Worker, or keep Cloudflare builds watching a non-main branch.

## Branch reconciliation result

Repository: `hariaahil/targetbud`. The only active TargetBud source-of-truth branch is `main`.

A recursive Git tree comparison was performed for `main`, `feature/targetbud-seo-analyzer`, and `cloudflare/seo-launch`.

- The SEO Analyzer UI, API handler modules, API tests, Supabase SQL migrations, Vite dual-entry setup, SEO documentation, and Worker files from the SEO implementation are already present on `main`.
- `feature/targetbud-seo-analyzer` had no missing SEO implementation files. Its only branch-only file was `src/vercel.json`, which is intentionally not imported because TargetBud is Cloudflare-only.
- `cloudflare/seo-launch` had the same SEO implementation family, plus `CLOUDFLARE_SEO_LAUNCH.md` and an obsolete `src/vercel.json`. The useful launch acceptance criteria and security warnings have been consolidated into this README and `src/SEO_ANALYZER.md`. The Vercel config is intentionally excluded.
- The launch branch's Worker is not a replacement for the current Worker: it only implements a limited on-page analyzer and returns 501 for most advanced features. Its outbound fetch protection is not equivalent to the existing DNS-resolved, IP-pinned Node scanner and must not be exposed as a production substitute.
- Do not merge either old branch snapshot over `main`. This would downgrade newer files and could reintroduce Vercel settings. Treat the code already on `main` as the consolidated SEO implementation baseline.
- Keep SiteForge branches and infrastructure separate. Do not merge SiteForge PRs/branches as part of this SEO reconciliation. The separate Digital Marketing MVP PR is also not an SEO branch and should be reviewed independently before any selective port.

## Canonical Cloudflare Worker and cleanup

- There is one TargetBud Worker script in the Cloudflare account: `targetbud`. It is the canonical Worker; do not create or deploy a duplicate SEO Worker.
- Worker routing in `src/worker/index.js` is the correct host-aware foundation: `targetbud.com` and `www.targetbud.com` use `index.html`; `seo.targetbud.com` uses `seo-analyzer.html`.
- The deployed Worker still returns HTTP 503 for `/api/*` until the next verified release. The current `main` source routes the legacy SEO endpoints through `src/worker/legacy-adapter.js`; `deep-audit`, `seo-suite`, and `seo-enhancements` have Workers-compatible public URL validation, and crawl jobs call deep audit in-process rather than self-fetching. Remote Browserless rendering is intentionally disabled until provider-side SSRF protections are verified.
- Cloudflare currently has no Worker custom domains or routes attached, and the `targetbud.com` zone has no `seo.targetbud.com` DNS record. Do not change DNS or attach production domains until the Worker and APIs pass the release gates.
- The only configured Worker build trigger was watching `feature/targetbud-main-site` and using `npx wrangler preview` as its deploy command. That is not an acceptable production configuration. Keep automatic builds disabled until the Worker API migration is verified; when release-ready, configure the trigger to watch `main`, build from `/src`, run `npm install && npm run build`, and deploy with `npm run deploy`.
- Do not delete the canonical `targetbud` Worker, the GitHub repository connection needed for its future deployment, DNS verification records, mail records, or SiteForge resources. No duplicate TargetBud Worker scripts were found in the account inventory.

## Security and release blockers

- The Node API handlers use `node:dns/promises`, `node:http`, `node:https`, `node:net` and IP-pinned sockets. Cloudflare Workers do not provide the same DNS pinning primitive. Design a verified SSRF-safe egress approach before exposing public crawl/analyze endpoints. Validate every redirect, reject credentials/nonstandard ports/private/reserved IPv4 and IPv6, enforce timeouts and response-size ceilings, and add distributed rate limits.
- Port all currently supported API functionality with authentication, tenant isolation, Supabase RLS, persistence and rate limits. Do not route advanced API paths to fake results or pretend provider-dependent functionality is enabled.
- Keep paid integrations disabled until credentials, permissions, quotas and costs are explicitly approved. Show honest unavailable/Coming Soon states.
- Run unit tests, API security tests, Worker integration tests, production build, and browser checks for both hostnames before deploying. A passing static CI build does not prove production readiness.
- Keep DNS unchanged until explicit release approval and successful end-to-end verification.

## Work completed in this reconciliation

- Compared the complete file trees of both SEO branches with `main` and confirmed the SEO feature files are already consolidated on `main`.
- Excluded stale Vercel configuration instead of importing it.
- Consolidated the useful Cloudflare launch notes and the security/release blockers into this handoff and `src/SEO_ANALYZER.md`.
- Preserved the current canonical Worker and its fail-closed API behavior. No Worker deployment or DNS mutation was performed.

## Next steps (main only)

1. Finish a Workers-compatible API design that preserves the original SSRF, auth, tenant, quota and persistence guarantees.
2. Add Worker-native handlers and integration tests for each SEO endpoint; keep unsupported provider-backed features visibly disabled.
3. Verify build and runtime behavior on a non-production test hostname before any domain attachment.
4. Configure Cloudflare Workers Builds for `main` and `npm run deploy` only after release readiness; then attach the two canonical hosts and verify them.
5. Keep this README updated after each verified milestone. Never claim deployment, DNS or feature readiness without evidence.


## Latest cleanup checkpoint — Cloudflare automation paused (2026-12-11)

- Cloudflare inventory confirmed exactly one TargetBud Worker script: `targetbud`. It is preserved as the canonical Worker. No duplicate SEO Worker script was found, so there was no extra Worker to delete.
- The obsolete Workers Builds configuration and its build trigger were removed because they were attached to an old feature branch and had used `npx wrangler preview` as the deploy command. The trigger could otherwise publish an incomplete Worker.
- The existing Worker script remains deployed on its `workers.dev` hostname. It has no custom domains and no zone routes. The DNS records were inspected and left unchanged; no `seo.targetbud.com` record was added.
- No production Worker deployment, DNS edit, custom-domain attachment, or SiteForge change was performed.
- The GitHub source remains on `main`. The two SEO branches were tree-compared and their SEO implementation files were found on `main`; their only branch-only code/config files were obsolete Vercel configs, which were intentionally excluded. Useful Cloudflare launch/security notes were moved into the README and `src/SEO_ANALYZER.md`.
- The obsolete SEO branches remain as dormant Git refs because the connected GitHub actions available in this session do not expose a branch-delete operation. They are not used for Cloudflare deployment. Do not push new work to them; continue only on `main`.
- Cloudflare Workers Builds automation is intentionally absent until the API migration is complete. When ready, recreate a single build configuration/trigger for `main`, with root `/src`, build command `npm install && npm run build`, and deploy command `npm run deploy`.

**Current readiness (December 11, 2026):** SEO source remains consolidated on `main`. All currently exposed API paths are mapped in the Cloudflare Worker adapter; deep audit uses Workers Fetch with public-only egress and redirect checks; crawl jobs use in-process worker execution; cron triggers are configured for crawl, rank tracking and reports; per-route rate limiting and monthly SERP provider quotas use Cloudflare/Supabase rather than requiring Upstash. Supabase migrations for audit history, keyword tracking, GBP/report integrations, deep-audit quota and SERP usage have been applied and verified with RLS enabled. GitHub Actions run `48639233107` passed unit tests, API syntax checks, dependency audit, Vite production build and `wrangler deploy --dry-run`. **Production is still blocked:** the deployed Worker has no secret bindings and has not been redeployed. `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` must be installed as Cloudflare Worker secrets before deployment; optional provider credentials remain disabled until supplied. DNS, custom domains and the existing deployed Worker have not been changed.


## Worker host hardening checkpoint — 2026-12-11

- Updated `src/worker/index.js` on `main` to allow only the canonical TargetBud hosts and the known `targetbud.thari6262.workers.dev` hostname plus its version-preview host pattern. The previous broad `*.workers.dev` acceptance was removed.
- Host validation now occurs before health/API handling, so unrelated hostnames cannot call even the fail-closed API routes.
- Added Worker tests for the canonical workers.dev host, rejection of unrelated workers.dev hosts, and rejection of API requests on unknown hosts.
- GitHub Actions validation run `48634653486` for the SEO documentation correction completed successfully. The Worker code/test validation run for latest Worker commit `9ea8d2613f53e0c0cb98eb75c51c428cb6b86f78` is still in progress at the time of this note; do not mark the Worker change as test-passed until that run completes successfully.


### Worker host hardening validation result

- GitHub Actions run `48634816668` (run #142) for commit `9ea8d2613f53e0c0cb98eb75c51c428cb6b86f78` completed successfully. SEO API unit tests, API syntax checks, `npm audit --audit-level=high`, and the Vite production build all passed.
- This earlier validation predates the December 11 API migration. The current `main` source has migrated `/api/analyze` and `/api/technical`; a new green CI run and Cloudflare runtime verification are still required before deployment.


## Cloudflare production secrets required

The public Supabase URL and anon key are configured as non-secret Worker vars in `src/wrangler.jsonc` and as Vite build variables in `src/.env.production` for browser Supabase Auth. Never commit the Supabase service-role key or cron token.

Before the first production deploy, add these two secrets to the existing Worker named `targetbud` (Cloudflare Dashboard → Workers & Pages → targetbud → Settings → Variables and Secrets → Add secret), or run the Wrangler commands from `src/`:

```bash
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --config wrangler.jsonc
npx wrangler secret put CRON_SECRET --config wrangler.jsonc
```

Generate a strong random value for `CRON_SECRET` locally (for example, `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). Do not paste either secret into GitHub or this chat. Optional paid/provider integrations (DataForSEO, SERPAPI, Bright Data, Resend, Google Business Profile and Search Console) should remain unconfigured until their credentials and spending limits are approved. Browserless rendering is disabled until provider-side SSRF protection is confirmed.

After the secrets exist, run the verified production deploy from `src/` using `npm run deploy`. Only then attach `targetbud.com`, `www.targetbud.com` and `seo.targetbud.com` to this one Worker. Do not create a second production Worker or change SiteForge infrastructure.


## Current handoff — Premium White SaaS redesign (2026-12-12)

- **Base reviewed:** `main` at `c7a95ea0b05153ab5c661a9c12010ce734af923d`. The redesign was prepared and checked against that revision.
- **Design:** Reworked the public home and tools directory in a premium white, navy and blue visual system; added seven educational diagrams with clearly illustrative examples and no simulated metrics; aligned the standalone caption and ROI tool screens; and improved SEO Analyzer report navigation, accessible status summaries and styling based on checks that actually ran.
- **Files changed:** `src/TargetBudHome.jsx`, `src/targetbud-home.css`, `src/src/SeoAnalyzer.jsx`, `src/src/seo-analyzer.css`.
- **Verification:** Production Vite build passed. All 46 API, router, UI regression, worker and security tests passed. Desktop and 390px mobile previews were reviewed locally. No live SEO crawl was submitted.
- **Production state:** No Cloudflare deployment, binding, secret, route or DNS changes were made. The previously observed SEO health endpoint reported `ready:false` because `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` are absent. Do not describe deep audits as production-ready until that is resolved and verified.
- **Next step:** Review the resulting main commit and arrange a production deploy separately when authorized and when the missing secrets are configured.


---

## CURRENT WORK HANDOFF — SiteForge AI Website Builder (2026-12-13)

This handoff records the owner's explicit reactivation of SiteForge. It supersedes older README statements that SiteForge is paused or no longer active. SiteForge is the public website builder at **https://site.targetbud.com/**. TargetBud remains the parent digital-marketing platform at **https://targetbud.com/**, and the SEO Analyzer remains separate.

### Repository and release state

- Repository: `hariaahil/targetbud`; branch: `main` only.
- Latest main commit: `46f6a13c8201f12e390a10ba15b826abb78cf9d3`.
- GitHub Actions validation run #230 (`49055154570`) passed: unit tests, API syntax checks, dependency security audit, Vite production build, and Cloudflare Worker bundle/config validation.
- Vercel project: `siteforge-admin` (`prj_Z31WuuF4YXrWWlldPHuqyvoxeJVG`), latest deployment for the latest commit is READY and aliases include `site.targetbud.com` and `siteforge.targetbud.com`.
- Vercel project domain `site.targetbud.com` is verified. Cloudflare DNS record is CNAME `site.targetbud.com -> cname.vercel-dns.com`, DNS-only (not proxied).
- Browser verification on 2026-12-13 confirmed the public page renders SiteForge content, correct SiteForge title/description/Open Graph metadata and canonical `https://site.targetbud.com/`; no runtime errors were observed. This read-only check did not sign in. The signed-in editor journey is not yet browser-verified.

### Implemented and verified

1. **Host routing:** `src/targetbud-entry.jsx` routes `site.targetbud.com` and the legacy `siteforge.targetbud.com` hostname to `src/src/main.jsx`. The TargetBud apex and `www` remain on the digital-marketing homepage. SiteForge metadata is overridden per hostname.
2. **Multi-site workspace:** `src/src/main.jsx` now preserves existing website entries when a new site is created and offers a `Create another website` action. There is no hard-coded site-count cap in this flow; storage, hosting and fair-use limits still apply.
3. **AI assistant UI:** `src/src/SiteForgeAIBuilder.jsx` is mounted inside the signed-in website editor. It provides saved conversations, new chats, continuation in a new chat, a prompt composer, provider status and a review/apply action for generated website designs.
4. **AI endpoint:** `src/server/api/siteforge-ai.js`, dispatched by `src/api/[...route].js`, authenticates the signed-in user and scopes session/store queries through Supabase RLS. User prompts are saved before inference so work is not lost when a model is unavailable.
5. **Free-only routing:** OpenRouter is configured to try coding-oriented models discovered from its live catalogue only when model IDs end in `:free` and both prompt/completion pricing are zero; it then falls back to `openrouter/free`. Account-wide quota errors stop retries to avoid burning more daily requests. Paid models are never selected.
6. **Context continuity:** the AI session stores a durable summary and task state, provider attempts, last model and pending site patch. Messages are persisted. A new chat can be seeded from the previous conversation's saved summary/state so another model can continue.
7. **Safe website patching:** the model returns structured page/section data, not executable HTML/JavaScript. The user must explicitly review and apply it. Existing matching-page sections are hidden rather than deleted; generated sections remain draft and are not published automatically.
8. **Database:** `src/supabase/siteforge-ai-context.sql` documents the applied additive schema. Tables `siteforge_ai_sessions` and `siteforge_ai_messages` exist with RLS enabled and tenant-scoped policies. Write access is restricted to tenant roles `owner`, `admin`, and `manager`; read access is tenant-member scoped.

### Current blocker — OpenRouter key not configured

- The production `siteforge-admin` Vercel project currently has `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, but no `OPENROUTER_API_KEY`.
- Live check: `GET https://site.targetbud.com/api/siteforge-ai` returns HTTP 200 with `configured: false`.
- **Owner action:** create an OpenRouter API key and add it as an encrypted Vercel environment variable named `OPENROUTER_API_KEY` for the `siteforge-admin` project (Production, Preview and Development as appropriate). Do not paste the key into Git, README or chat.
- Until that secret is configured, the UI correctly reports that the AI provider is not connected; prompts can be saved but inference cannot run. No real AI generation or authenticated editor flow has been claimed as tested.
- OpenRouter's current free plan documents 25+ free models, four free providers and a 50-request/day limit. Free model variants are rate-limited. Do not describe this as unlimited AI. See https://openrouter.ai/pricing and https://openrouter.ai/openrouter/free/.
- Current fallback is across eligible free models on OpenRouter. A second direct provider (for example, Groq) is not yet enabled; only add one after confirming the account can be restricted to free usage and that no paid tier can be used accidentally.

### Important scope and safety boundaries

- This phase is an AI website-content/section generator integrated into SiteForge's existing visual builder. It is **not yet** a full autonomous coding agent, terminal, arbitrary repository editor, cloud sandbox or automatic deployment agent.
- Do not add paid inference, credits or usage-based providers without explicit owner approval.
- Keep provider secrets server-side; never expose them in `VITE_*` variables or browser code.
- Keep generated content in draft state until the user approves it. Never auto-publish.
- Preserve tenant isolation, Supabase RLS, existing SiteForge stores/pages/products, TargetBud homepage and SEO Analyzer.
- Continue on `main` only. Inspect the current main commit before editing and test each addition/upgrade before proceeding.

### Next action

1. Owner adds `OPENROUTER_API_KEY` to the `siteforge-admin` Vercel project.
2. Verify `GET /api/siteforge-ai` reports `configured: true`.
3. Sign in with a test account and test: create a second website, create/load a chat, send a prompt, force a model-level failure to verify free-model fallback, start a continuation chat, apply a generated patch, and confirm the page remains draft.
4. Test tenant isolation using two separate test users/tenants. Verify one tenant cannot read or write another tenant's sessions/messages.
5. Only after these pass, add and test another genuinely free provider as an independent fallback. Update this handoff after every meaningful change.


---

# SITEFORGE — CLOUDFLARE MIGRATION PLAN & CURRENT HANDOFF (2026-12-14)

> **Scope:** This section is the latest authoritative SiteForge handoff and supersedes the older December 13 SiteForge deployment notes below wherever they conflict. It does not change the operating rules for TargetBud's main website or SEO Analyzer.

## 1. Product and domain scope

- Product: **SiteForge**, the chat-first AI website builder.
- The only domain in scope for this migration is **`site.targetbud.com`**.
- Do not change, detach, redirect, deploy to, or edit DNS/configuration for any other domain. In particular, preserve `targetbud.com`, `www.targetbud.com`, `seo.targetbud.com`, and the legacy `siteforge.targetbud.com` unless the owner separately authorizes a specific change.
- Repository: `hariaahil/targetbud`.
- SiteForge migration/development branch: `feature/site`.
- Production branch remains `main`; do not merge or deploy to production without the owner's separate approval.
- Hosting target: a **dedicated Cloudflare Worker with Static Assets** for SiteForge. Do not modify the existing shared TargetBud Worker.

## 2. Hosting and application architecture

| Layer | Target |
|---|---|
| SiteForge frontend | Cloudflare Workers Static Assets |
| SiteForge API | Dedicated Cloudflare Worker handlers |
| Database | Existing Supabase project |
| Authentication | Existing Supabase Auth |
| Sessions and conversation history | Existing SiteForge Supabase tables |
| AI inference | Eligible free cloud-inference providers only |
| Preview | Separate Cloudflare preview URL; no production custom-domain mapping |
| Production hostname | `site.targetbud.com` |

Preserve existing Supabase authentication, tenant/store isolation, RLS policies, website data, saved projects, conversations, context summaries and context state. Prefer additive, backward-compatible changes. Do not reset, replace or recreate the existing database or auth configuration.

## 3. Free-cloud-AI requirements

The AI engine must follow the owner's selected free-only architecture:

1. Discover and integrate eligible cloud inference providers automatically where technically and legally supported.
2. Prefer genuinely free, unauthenticated public inference endpoints where reliable.
3. TargetBud-managed server-side credentials may be used only for providers whose inference path can be kept free without a credit card, paid billing or paid credits.
4. Never ask end users for API keys. Never expose provider credentials in browser code, `VITE_*` variables, logs, README or client responses.
5. Never silently call paid models, paid fallbacks or usage-billed endpoints. Free model weights do not mean free hosted inference.
6. Select providers/models by task type (website generation, frontend design, coding, debugging and content).
7. On provider/model rate limits or transient failures, retry other eligible free providers with bounded backoff. Preserve the user's full relevant context across provider switches.
8. If all eligible providers are exhausted, queue/retry only where a durable, bounded mechanism is available; otherwise return a clear recoverable status. Do not promise unlimited inference or silently discard prompts.
9. Verify provider eligibility and availability regularly and before use. Disable providers if card/payment requirements, paid billing, unexpected charges or incompatible terms are detected.
10. Apply reasonable abuse controls without inventing arbitrary tiny daily quotas. Clearly communicate provider limits and temporary unavailability.

**No-cost guardrail:** if a provider cannot be safely restricted to a genuinely free inference path, it must not be used. If all eligible providers are unavailable, fail gracefully rather than switching to a paid service.

## 4. SiteForge product acceptance scope

The migration must preserve and verify the existing builder experience, then improve it without replacing working behavior:

- Chat-first website creation and editing.
- Multi-page website support and multiple projects/sites.
- Live website preview.
- Chat-based design/content changes.
- Review-before-apply workflow for generated changes.
- SEO title and description generation where supported.
- Saved projects, chats and conversation history.
- Context recovery after refresh, continuation in a new chat, and model/provider fallback.
- Generated changes remain drafts until the user explicitly reviews/applies them; never auto-publish.
- Preserve the existing visual builder and structured page/section patch safety. Do not execute model-generated arbitrary HTML or JavaScript.

Do not advertise any capability as available until it has been implemented and verified. Clearly label provider-dependent or unfinished features.

## 5. Migration execution plan

### Phase A — Inspect and prepare
- Inspect the latest `feature/site` branch, repository tree, package scripts, Vite configuration, current API routing, SiteForge components, tests and Worker entrypoints.
- Inspect the current Cloudflare account and existing Worker bindings without modifying the shared Worker.
- Read current Cloudflare documentation for Workers Static Assets and the recommended Vite deployment approach.
- Record compatibility gaps before changing code.

### Phase B — Implement isolated Cloudflare hosting
- Add a dedicated SiteForge Worker entrypoint and Static Assets configuration on `feature/site`.
- Port/adapt the SiteForge API route(s), including `/api/siteforge-ai`, to the Workers runtime.
- Preserve Supabase bearer-token verification, RLS, tenant/store scoping, persistence and context behavior.
- Do not import Node-only APIs or weaken existing authorization/security checks.
- Keep the SiteForge Worker separate from the shared TargetBud Worker and all other domains.

### Phase C — Complete the free-only AI routing
- Refactor the current single-provider implementation into a provider registry/eligibility layer.
- Implement task-aware selection, provider health checks, safe retries, context continuity and recoverable queue/unavailable states.
- Ensure all providers are demonstrably free for the actual inference path; do not rely solely on model catalogue labels.
- Add tests proving paid models/endpoints cannot be selected and secrets cannot reach client responses.

### Phase D — Test and deploy an isolated preview
- Deploy a preview using a Cloudflare preview/`workers.dev` URL.
- Do not attach `site.targetbud.com` to the preview.
- Do not use production Supabase credentials/bindings for a preview that can write production data unless the owner explicitly approves that risk. Prefer isolated preview resources; if unavailable, disable write paths and clearly mark backend tests as pending.
- Test page load, navigation, authentication, API routing, project persistence, chat history, context recovery, provider fallback, draft/apply flow, error handling, mobile responsiveness, accessibility and browser console/network failures.
- Run the repository's supported unit/integration tests, lint/type checks, dependency/security audit and production build.
- Report exactly what passed, failed or remains unverified. A successful build is not proof of a working preview.

### Phase E — Production cutover (approval required)
- Only after preview acceptance and explicit owner approval, configure the dedicated Cloudflare Worker for `site.targetbud.com`.
- Add only the DNS mapping required for this exact hostname and verify HTTPS, routing and application behavior.
- Detach `site.targetbud.com` from the Vercel project only after Cloudflare production is working and the owner approves the final cutover.
- Do not delete the Vercel project or affect its other domain associations/deployments.
- Do not merge `feature/site` into `main` or deploy production without separate approval.

## 6. Current migration status — 2026-12-14

### Completed
- The development branch `feature/site` exists in `hariaahil/targetbud`.
- The existing SiteForge implementation and Supabase context schema have been inspected in prior work; preserve them.
- In Cloudflare zone `targetbud.com`, the exact DNS record `CNAME site.targetbud.com -> cname.vercel-dns.com` was deleted.
- A follow-up DNS record query confirmed that no DNS records currently exist for `site.targetbud.com`.
- No other DNS records or domains were changed.

### Not completed / do not claim complete
- No SiteForge code changes or commits have yet been made on `feature/site` for this Cloudflare migration.
- No dedicated SiteForge Cloudflare Worker or Static Assets deployment has been created.
- No Cloudflare preview has been deployed or browser-tested.
- No replacement DNS record or production custom-domain mapping has been created.
- The Vercel project still exists. Its project-domain association for `site.targetbud.com` was previously verified as attached; only the Cloudflare DNS record was removed. The Vercel association has **not** been detached.
- The existing SiteForge AI implementation uses OpenRouter free-model selection; multi-provider routing, durable queue/retry behavior and the full free-only provider policy are not yet implemented.
- Do not claim SiteForge is production-ready or that AI generation works on the future Cloudflare deployment until the relevant preview tests pass.

### DNS and domain safety state
- `site.targetbud.com` currently has no DNS record and therefore will not resolve through the zone until a replacement mapping is deliberately configured.
- Do not add a DNS record pointing back to Vercel.
- Do not touch any other hostname, zone, Worker, deployment, project or DNS record.
- Do not remove the Vercel project. The only eventual Vercel cleanup in scope is detaching the exact `site.targetbud.com` project-domain association after successful Cloudflare cutover and owner approval.

## 7. Known implementation facts to re-check before coding

- Existing AI API module: `src/server/api/siteforge-ai.js`.
- Existing API tests: `src/api/siteforge-ai.test.js`.
- Existing AI builder UI: `src/src/SiteForgeAIBuilder.jsx`.
- Existing Supabase context schema: `src/supabase/siteforge-ai-context.sql` (previously reported applied; verify status before any schema change).
- Existing AI route currently uses Supabase authentication/RLS and OpenRouter's live model catalogue, selecting only `:free` model IDs with zero prompt/completion prices. It is a single-provider implementation, not the agreed multi-provider architecture.
- The existing shared Worker serves other TargetBud domains and must not be edited for this migration.
- Re-fetch the current `src/package.json`, Vite config, Worker entrypoints and route adapter from `feature/site` before implementation. Do not assume earlier snippets are current.

## 8. Required handoff format after every work session

Update this section (or add a dated SiteForge checkpoint beneath it) with:
- Current branch and exact latest commit SHA.
- Files changed and why.
- Tests/build/security checks actually run and their exact outcomes.
- Preview URL and browser verification results, or explicit reason none exists.
- Cloudflare Worker/deployment/binding status.
- DNS status for `site.targetbud.com` only.
- AI providers implemented, verified free eligibility, quotas and limitations (never secret values).
- Outstanding blockers and the single next action.

**Next action:** inspect the current `feature/site` repository files and Cloudflare documentation/resources, then implement the isolated SiteForge Worker/Static Assets preview path. Do not change DNS or production resources during this step.


---

## SiteForge Phase 1 implementation checkpoint — 2026-12-14

### Implemented on `feature/site`
- Added isolated Worker entrypoint: `src/worker/siteforge.js`.
- Added dedicated Static Assets config: `src/wrangler.siteforge.jsonc`, Worker name `targetbud-siteforge`. The existing `wrangler.jsonc` and shared `targetbud1` Worker were not changed.
- Added Worker-runtime environment injection to the existing SiteForge AI handler while retaining its Vercel-compatible default environment behavior.
- Added a Worker adapter for `GET/POST /api/siteforge-ai`, health endpoint, JSON 404 handling, static asset serving and SPA document fallback.
- Added preview hostname recognition for `targetbud-siteforge.<account-subdomain>.workers.dev`.
- Added package scripts: `build:siteforge`, `test:siteforge`, `preview:siteforge`, `deploy:siteforge`.
- Added `.github/workflows/siteforge-preview.yml` to install dependencies, run focused tests, build the Vite assets and deploy the dedicated Worker on pushes to `feature/site`.

### Verification
- GitHub Actions run `49294044779`: **success**.
- Focused SiteForge test suite: **23 passed, 0 failed**.
- Vite production build: **passed**.
- Cloudflare deployment step: **skipped**, because repository deployment credentials are not configured.
- Previous broad `test:seo` run had 2 unrelated homepage regression failures; the focused SiteForge suite was separated so SiteForge checks can run independently. Those unrelated failures remain visible and are not represented as passing.
- TargetBud Browser could not open `https://site.targetbud.com/` because its DNS record remains intentionally absent. No live preview URL exists yet, so browser QA is pending.

### Required deployment configuration
Set these repository-level GitHub settings for `hariaahil/targetbud`:
- Secret: `CLOUDFLARE_API_TOKEN` — token with permission to deploy Workers for the intended Cloudflare account.
- Variable: `CLOUDFLARE_ACCOUNT_ID` — the Cloudflare account ID.

After both are set, push a new commit to `feature/site` or manually run the **SiteForge Cloudflare Preview** workflow. It deploys only Worker `targetbud-siteforge` with a `workers.dev` preview; it does not create or change any custom-domain DNS record.

### Remaining Phase 1 items
- Complete a real Cloudflare preview deployment and verify the generated `workers.dev` URL.
- Configure preview-only Supabase and AI provider secrets before testing authenticated generation. Do not point preview writes at production data without explicit approval.
- Use TargetBud Browser to verify homepage, deep links, health endpoint, API GET response, login flow and responsive layout once the preview exists.

**Safety confirmation:** no production domain mapping was added; `site.targetbud.com` DNS remains absent; no other domain, DNS record, existing Worker, Vercel project or `main` branch was changed.


### Google Analytics / Search Console settings work (16 December 2026)
- Added a project-scoped Google connection settings dialog matching the supplied Semrush interaction: account row with **Add new**, a selected-project data summary, and an expandable **More settings** panel.
- **Add new** starts Supabase Google identity linking in a separate popup and requests read-only Google Analytics and Search Console access. Google sign-in itself has deliberately not been triggered or tested in the browser.
- **More settings** exposes selectors for Analytics account, GA4 property, data stream and Search Console property. The UI retrieves options from Google's Analytics Admin API and Search Console API after a provider access token is received.
- Selected values currently persist in browser local storage per project domain. This is a UI/configuration persistence step only; it is not yet a secure cross-browser/server-side connection store and does not yet make dashboard metrics populate.
- Cross-browser OAuth handoff remains unverified. A popup callback can message its opener only when the authorization browser shares the opener context. Echo-to-system-Chrome handoff requires a secure server-side one-time callback/token exchange to make the Google connection available back in Echo; do not claim this is complete.
- Do not click **Connect Google** or **Add new** for testing unless explicitly requested. Verify modal opening and More settings UI without initiating OAuth.


### Dashboard Google data-source panels
- Dashboard chart tabs are separate: **TargetBud checks**, **Google Analytics**, and **Google Search Console**.
- The top-level **Connect Google** action starts the Analytics-only authorization flow.
- The Google Analytics tab has its own Connect action and settings gear. It requests Analytics read-only access and discovers GA accounts, GA4 properties and data streams.
- The Google Search Console tab has its own Connect action and requests Search Console read-only access, then discovers Search Console properties only.
- Analytics and Search Console have independent tab state and resource-loading handlers; connecting one must not require the other.
- These changes establish the dashboard's separate connection UX. Real metric reporting, durable server-side token storage, refresh/revocation, and a production OAuth callback still require completion before claiming the integrations are end-to-end operational.


### Build fix and deployment verification — 16 December 2026
- Cloudflare build `81128404-c461-4b02-b7ae-276feb64b864`, for commit `851b6507a20a3d37db54579b5d20f3b054e8b13f`, completed with `build_outcome: success`.
- This build includes the fix for the invalid escaped newline in `src/SeoAnalyzer.jsx` that caused Vite's `Invalid Unicode escape sequence` error in the preceding build log.
- The log previously shared by the user belongs to the earlier failed build and should not be treated as the result of commit `851b6507`.
- Build success confirms compilation and deployment pipeline completion; it does not by itself verify Google OAuth, secure token persistence, or live GA4/Search Console metric retrieval.


### Domain overview and tracking navigation update — 2026-12-16
- Added a first-party Domain Overview that uses the selected project's latest audit details and keeps traffic, ranking, backlink, and referring-domain metrics unavailable until a real source is connected. It offers an audit action when no report is available; saved audit summary persistence is being completed.
- Routed Position Tracking to the existing scheduled rank-tracking panel. Scheduled Google rank checks require a configured SERP provider and user sign-in; manual SERP lookups use configured provider allowance only on user action.
- Production verification: Chrome confirmed the new Domain Overview route renders for digisgrow.com, and the Site Audit workflow returned real page metadata, link checks, and a 94/100 TargetBud checklist score. The deep crawl returned “Daily crawl limits are temporarily unavailable” because server quota storage is not configured. No Google sign-in or paid provider call was made.
- Current code commit: `e21a9e271f62ba3cd3fc9f167f47e0ea124f3746`. Cloudflare's latest deployment observed during verification was version `0ece2701-da50-4635-8c0b-ac427d724a21`; subsequent Navigation/Domain Overview persistence updates require production verification.
- The panel remains a set of existing SEO tools, not a full Semrush replacement. External keyword, competitor and backlink metrics are provider-dependent and may incur charges; do not call them without the owner's explicit approval.


### Saved audit status in project dashboard — 2026-12-16
- Fixed the dashboard to derive its latest audit status from the selected domain's saved audit history when the detailed audit is not loaded in the current page session.
- Site Health now shows the saved TargetBud checklist score, last audit date and recorded check count, and the audit action opens Domain Overview. It does not relabel this score as Semrush Authority Score.
- Deployed and verified in Chrome on `https://insights.targetbud.com/` for `digisgrow.com`: saved audit 94/100, updated 12/16/2026, 18 recorded checks; recent activity and project list also show the same saved score.
- The SEO tools route contains working forms and report panels for keyword research, competitor discovery, content gap, backlink exploration, content optimization, local SEO, rank tracking, monitoring, reports and agency settings. Keyword/competitor/backlink data require configured DataForSEO credentials (usage may incur charges); Google Business Profile requires approved Google API access; scheduled reports require mail delivery configuration. Those integrations have not been represented as connected or tested with Google sign-in.
- Production build: Cloudflare Worker `targetbud1`, version `a7a52ec5-ada3-4476-b860-b0e50c281fb1`, built from commit `11a626e06488efb07b5446d35f8cead9395fcc87`.

- Follow-up dashboard refinement (commit `17391e7a6177a324d9f866767df288286165ca22`): replaced the empty TargetBud checks area with the selected project's latest saved audit score, recorded check count, date, and a direct Domain Overview action. Production was verified in Chrome on `digisgrow.com` after Cloudflare deployment (version `af37f4a0-3ca0-408b-b8b3-0b2fff6e697c`).

- Agency workspace error handling (commit `0838e4fd71af97e34fa8a338f989e6532f038367`): replaced the raw Supabase server-credential error with a clear explanation that secure server-side database access is required to save agency/client workspaces. The related flow remains unavailable until that server credential is configured; no credential was added or exposed.

- Follow-up agency guard (commit `1f193ecafbeec623b0517f82b04ac84bf3d61283`): when secure server storage is unavailable, the agency profile form no longer shows the empty-profile prompt and the branding save action is disabled. Verified in Chrome on production Worker version `a2c55e4f-cf76-4e3b-8bf8-fe2625ad9c5b`.


### Production QA follow-up — 2026-12-16
- The project dashboard must show an explicit no-time-series state until real Analytics or Search Console metrics are loaded; saved site-audit scores are not traffic trends.
- Scheduled report creation now checks mail-delivery configuration before accepting a subscription and exposes availability to the UI. Do not claim report delivery works until a configured sender and a successful production delivery are verified.
- The current production Worker is missing `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET`, so server-backed agency and scheduled workflows remain unavailable until those secrets are provisioned through the authorized secret store. Google OAuth remains untested without explicit permission.
- Semrush is a third-party service; TargetBud cannot change Semrush's own dashboard overlays.


### Independent Google Analytics and Search Console connections — 2026-12-16
- Dashboard Google authorization now has separate server-side OAuth flows for Analytics and Search Console. Each service can be connected to a different Google account; connecting or changing one does not overwrite the other.
- Refresh tokens are encrypted with AES-256-GCM and stored in the seo_google_connections table. The additive migration was applied to the siteforge Supabase project on 2026-12-16. Tokens never enter browser storage or page messages.
- Property discovery and dashboard time-series data use Google’s Analytics Admin/Data APIs and Search Console APIs. Values are returned only from the selected real Google property.
- The production OAuth flow is not yet verified. Configure Cloudflare Worker secrets GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REDIRECT_URI (https://insights.targetbud.com/api/seo-google-callback), GOOGLE_TOKEN_ENCRYPTION_KEY (32 random bytes encoded as 64 hex characters), and the existing server-only SUPABASE_SERVICE_ROLE_KEY. Add the callback URI to the Google OAuth client and enable Analytics Admin API, Analytics Data API and Search Console API.
- Supabase manual identity linking is not needed for this feature; Google data-source connections are separate OAuth grants and do not link a Google identity to the TargetBud login.

---

## Latest TargetBud SEO production handoff — 2026-12-17

### Production fix and deployment
- Current application commit: `f2cc312e3ac5fdc7ba6affe7e0d9cc25caf21a55` on `main`.
- Fixed a JSX parse error in `src/src/SeoAnalyzer.jsx`: the connected Search Console branch rendered a label, loading state and error state as sibling elements directly inside a ternary. Wrapping those elements in a fragment restored valid JSX.
- Cloudflare Workers Build `6c787ef0-ed3a-4737-b0f9-54ae7cc30b36` completed with `build_outcome: success`. Production deployment `a58cd40e-1e76-487b-9fd0-4a4e2d170faf` assigned version `3624309e-efb4-4326-b612-fea1b31c8cf4` 100% traffic.
- Verified in the TargetBud browser: `https://insights.targetbud.com/`, `https://targetbud.com/` and the Worker health endpoint returned HTTP 200. Worker health reported `ok: true`, `ready: true`, and no missing secrets. The Insights page loaded the new `seoAnalyzer-C9JF2viT.js` bundle without page-level JavaScript errors.
- The live project dashboard retained `digisgrow.com` and its saved TargetBud Site Health audit score of 84/100 (25 recorded checks). This is a TargetBud checklist score, not Semrush Authority Score.

### Google Analytics and Search Console — verified end to end
- The existing independent Google Analytics and Search Console connections were present and could discover their Google resources after the APIs were enabled in the linked Google Cloud project.
- Enabled and confirmed all three required Google APIs: Analytics Admin API (`analyticsadmin.googleapis.com`), Analytics Data API (`analyticsdata.googleapis.com`) and Search Console API (`searchconsole.googleapis.com`).
- Saved project-scoped mappings for `digisgrow.com`: GA4 account `146779679`, property `284897271` (`Digis Grow`); Search Console property `sc-domain:digisgrow.com`.
- Verified authenticated production API responses and dashboard rendering for both sources. GA4 returned real sessions, users and page views (including 29 sessions / 25 users / 34 views for 2026-12-13, and 20 / 20 / 20 for 2026-12-14). Search Console returned real results for 2026-12-12 through 2026-12-14 (3 clicks and 8 impressions in total, across those returned dates). These figures are source data, not estimates.
- During repeated QA, the existing per-route Cloudflare rate limiter (12 requests per 60 seconds per IP and API route) temporarily returned HTTP 429. After the limit window reset, both metrics endpoints returned HTTP 200. Keep the rate limit in place; do not treat the test-only burst as a persistent integration failure.

### CI status and verification distinction
- The direct Cloudflare Workers Build and production deployment for the fix are successful.
- GitHub Actions still reports failed jobs for SEO Analyzer validation, the Cloudflare production workflow and SiteForge preview. The connected GitHub Actions job responses exposed no execution steps, and the job-log downloads returned `BlobNotFound`; the cause could not be established from the available job evidence. Do not mark GitHub Actions green or infer a code failure from those empty job records.
- Vercel status checks for the latest application commit reported success; TargetBud's intended production hosting remains Cloudflare.

### Remaining product work
1. Move project persistence from browser-only local storage to authenticated Supabase-backed project records with owner isolation and safe migration of existing local projects.
2. Give Position Tracking, Organic Research, Compare Domains, Keyword Gap, Keyword Overview, Keyword Magic Tool, Backlinks and Referring Domains distinct end-to-end workspaces rather than treating shared panels as complete tools.
3. Complete first-party dashboard setup fields and real reporting flows. Keep unknown source metrics as unavailable rather than inventing values.
4. SERP, keyword, competitor and backlink research still needs a configured provider; DataForSEO usage may incur charges and must not be invoked without explicit owner approval.
5. AI visibility, citations and brand mentions still need a real data provider. Scheduled reports still require verified delivery configuration.

**Next engineering priority:** implement account-owned cloud project persistence, then test owner isolation and project CRUD before connecting every dashboard module to the selected project.


## Phase 1 — on-demand sitemap discovery

The public TargetBud homepage includes a separate **Discover sitemap URLs** action backed by `POST /api/sitemap-discovery`. It checks `robots.txt`, common sitemap paths, sitemap index files and nested sitemaps, then displays the sitemap sources, URL inventory, totals and discovery errors. Results are same-origin only, deduplicated, and bounded to 50 sitemap documents and 10,000 URLs. This feature is on-demand; it does not start a page crawl or add scheduled/background jobs. See `docs/SITEMAP_DISCOVERY_PHASE1.md` for API behavior and safety limits.


## Phase 1 — on-demand website crawler

Phase 1 website crawl is a bounded, user-triggered crawl for the visitor-submitted public domain. It starts at the origin homepage, follows same-origin internal HTML links, and adds URLs from `robots.txt` sitemap directives, standard sitemap locations and nested sitemap indexes. It follows applicable Googlebot `robots.txt` rules, never fetches off-origin links, and reports the internal-link graph, crawl depth, orphan-page candidates, broken/redirecting internal-link targets, duplicate title/content/canonical candidates, sitemap coverage, blocked/failed/truncated URLs and per-page findings. It supports request cancellation. Limits: 100 fetched pages, 3 concurrent requests, 8-second page timeout, one transient retry, 1 MB HTML per page, and 500 internal links extracted per page. External links are recorded but not fetched. Duplicate-content detection is exact normalized-text matching, not semantic similarity. No scheduled/background crawl or cron configuration is used.

## Public TargetBud website — website crawl

The public homepage at `https://targetbud.com/` offers one audit mode: **Check my website**. Visitors enter a website URL and start a bounded website crawl; the homepage does not offer a separate single-page analysis choice.

The website crawler starts from the origin homepage, follows discovered same-origin internal HTML links, and adds same-origin sitemap URLs discovered through `robots.txt`, standard sitemap locations and nested sitemap indexes. It applies Googlebot's applicable `robots.txt` rules before requesting each candidate; blocked URLs are reported and not fetched. The report includes per-page SEO checks, a directed internal-link graph, crawl depth, orphan-page candidates, broken and redirecting internal-link targets, duplicate title/content/canonical candidates, sitemap coverage and per-page findings. External links are recorded but not fetched. Exact-content and duplicate-title checks are heuristic, and orphan status is limited to the crawled graph. Sitemap inclusion is a discovery hint, not a guarantee of Google crawling or indexing. Audits remain on-demand and bounded by crawl limits and public-target protections.

The shared page-level analyzer remains an internal building block used to score each successfully fetched page in a website crawl; it is not offered as a standalone homepage audit mode.


## Production readiness follow-up — 2026-12-21
- Added `X-Robots-Tag: noindex, nofollow` to the public `/report` route so user-generated audit URLs and result pages are not eligible for search indexing.
- Added a Worker regression test covering the report indexing policy.
- Change merged as `d946decf2350758a80030d3db1b334d485fb13d2`; Cloudflare Workers Build `24b516c1-def8-4bc9-9333-3ccebf276537` completed successfully and deployed Worker version `65464c1c-ec24-4d65-a9b6-a98bd8cc6a95`.
- Build validation: 192 SEO/Worker tests passed, 25 SiteForge regression tests passed, and the Vite production build and Wrangler deployment completed successfully.
- Production browser verification: `/`, `/about`, `/contact`, `/privacy-policy`, `/terms`, `/robots.txt` and `/sitemap.xml` returned HTTP 200; `/report` returned HTTP 200 with `X-Robots-Tag: noindex, nofollow`.
- TargetBud website crawl re-run after deployment: 5 pages analyzed, 95 checks passed, no warnings, failures, blocked pages or fetch failures. Mobile viewport check at 390 CSS px found no horizontal overflow; report section navigation worked; no browser console errors were observed.
- This is an incremental production hardening release, not a claim of guaranteed Google rankings or exhaustive compatibility across every device/browser.
