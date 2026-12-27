# TargetBud — Project Operating Instructions

This file is the source of truth for ongoing work on TargetBud. Read it before making changes, and update it when the user makes a durable product decision.

## 1. Product goal

Build **TargetBud's public free website SEO audit and crawler** according to the authoritative phase roadmap in `README.md`. The active product scope is `https://targetbud.com/` and its numbered phases. Legacy Insights and SiteForge work is out of scope unless the user explicitly reopens it.

The user expects the assistant to own the work end-to-end: inspect the current implementation, make sensible decisions, implement, test, deploy, and verify in the real browser. Do not repeatedly ask the user to decide routine implementation details.

## 2. Hosting and deployment — do not get this wrong

- Production site: `https://targetbud.com/`
- Hosting/deployment: **Cloudflare Workers Builds**, Worker/script named `targetbud1`.
- GitHub repository: `hariaahil/targetbud`
- Production branch: `main`
- Cloudflare build root directory: `/src`
- Build command: `npm run test:seo && npm run test:siteforge && npm run build`
- Deploy command: `npx wrangler deploy --config wrangler.jsonc`
- Cloudflare Workers Builds is the sole production deployment path and uses its configured build token. Do not require Cloudflare API secrets in GitHub Actions or add a duplicate GitHub Actions deployment workflow.
- Do not use Vercel as the deployment target. Do not report a Vercel build as a production deployment.
- After each change, verify the matching Cloudflare build commit and outcome. Then open `https://targetbud.com/` in TargetBud MCP Free and inspect the live result.

## 3. User's working preference

- The user wants end goals and working results, not repeated explanations of errors or implementation details.
- Make reasonable engineering and product decisions independently.
- Do not ask the user to repeat information already present in the repo, screenshots, or conversation.
- Do not claim completion until deployment and browser verification are both done.
- If a build is queued, running, or failed, continue checking and fixing it rather than saying the work is complete.
- Keep progress updates short. Report blockers only when user action is genuinely required.

## 3A. Execution model

- TargetBud's audit and SEO analysis work is on-demand: run only in response to an explicit user action or API request.
- Do not add scheduled/background crawls, tracking refreshes, report delivery jobs, cron triggers, or cron-secret configuration unless the user explicitly changes this product decision.

## 4. Phase-based public audit workflow — preserve the journey

For Phase 1, the core anonymous journey is:

1. Visitor opens `https://targetbud.com/`.
2. Visitor uses the sole audit mode: Check my website (website crawl).
3. Visitor enters one website URL/domain and presses the single Search action.
4. The homepage navigates to `/report?mode=sitemap` with the submitted URL; it does not run the audit itself.
5. The report page validates the input, runs the first-party website-crawl API, and shows loading, cancellation, errors, results and crawl coverage.
6. Visitor can search/filter page results, inspect evidence, export website results to CSV, or print/save the report as PDF.

Preserve the no-login flow for Phases 1, 2 and 4. Add authenticated projects, saved reports, history or integrations only in the roadmap phase that explicitly introduces them. Do not replace the public audit flow with an Insights dashboard or decorative search form.

## 5. Public audit and report design principles

- Keep the homepage focused on one audit task: website crawl only, one shared website URL input and one Search action.
- Keep report navigation, coverage metrics, issue groups and page-by-page evidence easy to scan.
- Explain crawl limits, Googlebot robots-policy simulation, un-fetched external links and JavaScript-rendered discovery limitations in plain language.
- Do not show internal setup instructions, environment variable names, SQL commands or backend warnings to visitors.
- Use real crawler results only. Never fabricate traffic, rankings, keyword volume, backlinks, authority scores, performance measurements or issue counts.
- Distinguish passed, warning, failed, blocked, skipped and not-analyzed states accurately.
- Preserve responsive layouts, keyboard-accessible controls, cancellation, CSV export and print-to-PDF behavior.
- Do not introduce login, persistent projects, monitoring or third-party data connections into Phase 1.

## 6. Engineering safety

- Inspect the relevant JSX component and CSS before editing. Understand the full section boundaries and dependent state/handlers.
- Avoid brittle string/line slicing or broad CSS hiding as a substitute for a correct component structure.
- Do not remove components, state, APIs, auth, history, or crawl functionality without tracing dependencies and understanding the effect on the user journey.
- Keep JSX tags balanced and run the actual production build before committing whenever possible.
- Check existing tests and run relevant tests when practical.
- Prefer small, coherent commits with descriptive messages.
- Keep secrets and credentials out of source control and logs.

## 7. Required Phase 1 completion checklist

Before declaring Phase 1 complete:

- [x] Read these instructions and inspect the current implementation and Phase 1 acceptance requirements.
- [x] Verify the shared website URL input and Search navigation; the public homepage now exposes only Website Crawl.
- [x] Verify the public website crawl end-to-end, including report direct-load and refresh; verify the shared page analyzer runs internally for each fetched page.
- [x] Verify robots.txt/sitemap discovery, nested indexes, same-origin links, orphan candidates, redirects, blocked URLs, broken links, duplicates and accurate counts.
- [x] Verify rate limiting, public-only URL validation, SSRF/redirect protections, timeouts, response-size/page/document/concurrency limits and cancellation.
- [x] Verify loading, error, empty, blocked, skipped and completed states; page search/filter/sort; CSV export and print-to-PDF.
- [x] Run all automated SEO/Worker tests, syntax checks, dependency/security audit and production build.
- [x] Confirm the matching Cloudflare Workers Build succeeds and deploys the intended commit to Worker `targetbud1`.
- [x] Use **TargetBud MCP Free** to test the actual production URL and primary journeys; inspect desktop and mobile screenshots, console messages and network failures.
- [x] Verify About, Contact, Privacy, Terms, robots.txt and sitemap.xml on the live domain.
- [x] Update README/handoff with the exact commit, tests, deployment version, browser results and remaining limitations.
- [x] If any item is incomplete, keep Phase 1 marked in progress and continue fixing it.

**Phase 1 status: production verified and complete (2026-12-20).** Final source commit `353ab543192cf432975fafb11ef18a77a58d81ce`; Cloudflare Workers Build `0e69cac7-35ce-4912-a686-77805e2f18c6`; Worker `targetbud1` version `239` (`5c3cb3dd-06d1-4b1c-8299-98dfcf9da355`) serves 100% of traffic. See the Phase 1 production release section in `README.md` for the full verification record and published limits.

## 8. Keep this file current

When the user establishes a durable product decision, update this file in the same change where appropriate. Treat this file as persistent project memory across coding sessions and assistants.


## 9. Screenshot-led autonomous execution — mandatory

Use screenshots the user supplies as visual references when a specific screen needs matching. For TargetBud.com Phase 1, the written acceptance requirements in this file and the live public workflow are the primary specification.

- Do not ask the user to choose architecture, libraries, component structure, implementation details, feature priorities, or routine UX decisions. Decide these independently in service of the product goal and the screenshots.
- Do not ask follow-up questions about screenshots when the intent can be inferred. Only request another screenshot when a required visual state or next screen is genuinely missing and cannot be inspected from the app itself.
- When the user shares a screenshot, identify the screen and its place in the product journey, compare it with the current implementation, then implement the whole relevant workflow—not just a static visual copy.
- Proactively inspect the repository, APIs, database schema, Cloudflare configuration, deployment/build logs, runtime logs, browser behavior, and network failures to determine what is implemented, incomplete, broken, or merely represented in the UI.
- Maintain an implementation/verification checklist. For each feature, distinguish: UI present, interaction working, backend/data source connected, error/loading/empty states handled, and verified in production.
- Test connected flows across screens. A button or navigation item is not "implemented" merely because it renders; verify its action, data handling, persistence where expected, and resulting screen.
- Do not stop after discovering a failure. Diagnose it, fix it, rerun tests/build, inspect Cloudflare build/runtime logs, redeploy, and re-test the live browser. Continue until the workflow works or a genuine external dependency/permission prevents progress.
- If blocked by missing credentials, unavailable third-party data, or a permission only the user can grant, keep the rest of the implementation moving and state the precise blocker briefly. Never disguise a blocker with mock metrics or fake success.
- Do not repeatedly narrate errors or ask the user what to do next. Make the next sensible decision and proceed.
- The user should not need to choose routine implementation details. The assistant owns product analysis, implementation, QA, deployment and verification; ask only for a missing reference or unavoidable user-controlled permission.
- "Never stop working" means do not abandon the task at the first issue or end with an unverified partial result. Work through available steps in the current session and resume from recorded project state in the next session; do not claim background work continues after the session ends.


## 10. TargetBud MCP Free — mandatory production browser

**TargetBud MCP Free** is the required browser for live QA of `https://targetbud.com/`. The user explicitly selected this tool; do not substitute a generic browser, paid TargetBud browser, or unrelated cloud browser.

- At the start of QA, inspect current tabs and navigate to the exact TargetBud.com URL.
- Capture and inspect actual desktop and mobile screenshots; a DOM snapshot alone is not visual verification.
- Exercise real controls: select both modes, submit URLs, inspect report pages, refresh reports, test filters, CSV/PDF, cancellation and validation errors.
- Inspect resulting URLs, visible content, console messages and failed/network requests.
- Verify legal pages, robots.txt and sitemap.xml on the production domain.
- If a browser call fails, inspect its available actions/schema and retry correctly before reporting it unavailable.
- Do not claim QA passed unless the interactions and resulting states were observed.
- After a matching Cloudflare production build succeeds, use TargetBud MCP Free to verify the deployed commit and the complete primary user journey.
- Do not use or request paid/authenticated browser access for TargetBud.com QA unless the user explicitly changes this instruction.


## 11. Legacy Site Audit scoring contract — not Phase 1

- These weighted Site Health scoring rules apply only to legacy or future authenticated workspaces, not the public TargetBud.com Phase 1 report.
- Phase 1 must report measured passed, warning and failed check totals and may show the transparent passed-check ratio. Do not expose a weighted Site Health score in its crawler API or report.
- For other tools, TargetBud's Site Health score is a first-party, severity-weighted score. Never label it as Semrush's score or a Google ranking metric.
- Count unique issue types, not duplicate checks from separate API stages. Errors weigh more than warnings; affected-page coverage adjusts issue impact.
- Informational notices (such as absent pagination hints, optional social tags, recommended text lengths, and hreflang absence where variants are not established) and unavailable measurements (such as PageSpeed not configured) must not reduce Site Health.
- Keep evidence and affected URL counts attached to issue records. Distinguish sampled checks, crawl limits, unsupported checks, and measured failures.
- Test scoring, robots rules, sitemap discovery, and the live production crawl after every audit-engine change.

## 12. Public website scope — Stage 1 only

- The public marketing website at `https://targetbud.com/` is Stage 1: a free public website crawler and SEO audit.
- Keep the homepage focused on the audit's primary action, the checks it actually performs, a short how-it-works explanation, a concise FAQ, and a compact footer.
- Do not promote or link from the public homepage to SiteForge, Browser MCP, marketing utilities, keyword research, rank tracking, backlink tools, competitor tools, or other future products.
- Do not advertise roadmap or coming-soon products on the public homepage.
- Keep Phase 1 work scoped to `targetbud.com` and its numbered roadmap. Do not expand the task into other subdomains or products. When touching shared Worker code, avoid unrelated changes and run regression checks for shared behavior.
- The only public audit mode is Website Crawl: discover pages from the homepage, same-origin internal links and available sitemaps. Disclose crawl limits and un-fetched external links. Do not expose a standalone single-page audit mode.
- Keep About, Contact, Privacy and Terms pages reachable. Keep the sitemap limited to real, reachable public pages; never include redirected tool routes, API endpoints, temporary reports, or separate subdomains.
- Keep the public audit free and usable without login. Preserve public-only scanning and the existing request/rate/SSRF protections.


## 13A. Homepage website-crawl entry

- Keep one checked native radio option above the shared URL/domain input: **Check my website**. Do not expose a single-page option or a mode selector.
- Keep one website URL input and one **Run free SEO audit** action. Every homepage submission must navigate to `/report?mode=sitemap` and invoke the website crawler.
- Use website-specific input label, placeholder, helper text, loading state and report language.
- Keep the single radio option keyboard-accessible and responsive; it is a fixed indication of the only supported public audit mode, not a user-selectable choice.
- Do not expose separate sitemap preview/crawl buttons in the homepage primary flow.

## 13B. Audit report ownership

- Keep the homepage focused on the single website-crawl entry: one checked **Check my website** radio option, one shared website URL input and one Search action.
- The homepage must not execute audit API requests or render audit loading, error, score, aggregate, or page-by-page result states.
- Search opens `/report?mode=sitemap` with the entered website URL. The report page owns input validation, website-crawl execution, loading/error states, and all aggregate website-crawl report output.
- Treat legacy report URLs with `mode=single` as website-crawl requests; do not expose the standalone single-page report flow.


## 13. Public sitemap crawl contract

- The public homepage has exactly one audit mode: **Website Crawl**.
- Website Crawl accepts the visitor's submitted public domain and discovers pages from the origin homepage, same-origin internal links, and sitemap documents found through `robots.txt` Sitemap directives, standard sitemap locations and nested sitemap indexes.
- The shared page-level analyzer runs internally for each successfully fetched HTML page; it is not exposed as a standalone public audit mode.
- The website crawler starts at the submitted origin homepage and discovers valid same-origin HTML pages through internal links. It also adds same-origin URLs from discovered sitemap XML as additional crawl candidates, including pages not linked from the homepage so they can be identified as potential orphans.
- Follow only HTTP(S) links on the exact submitted origin. Record external links as references but do not fetch them in this public crawler. Ignore non-HTML asset links, fragments and known tracking parameters; deduplicate normalized URLs.
- Evaluate applicable Googlebot robots.txt rules before requesting each candidate. Disallowed URLs must be recorded as blocked/skipped and must never be fetched. This is a Googlebot-policy simulation, not a claim that Google has crawled or indexed those URLs.
- Build a directed internal-link graph with source, target, anchor text, rel=nofollow signal and observed target status. Report crawl depth from the homepage, inbound/outbound link counts, orphan-page candidates, broken internal-link targets, redirecting targets and sitemap-to-crawl coverage.
- Orphan-page candidates are pages fetched from the sitemap or link discovery that have no incoming followed internal link from the crawled graph (excluding the homepage). Label these as candidates because crawl limits, blocked pages, JavaScript-only links and inaccessible content can affect the result.
- Detect exact normalized-content duplicates, duplicate titles and same-origin canonical collisions. Label these as heuristic duplicate candidates; do not claim semantic duplicate detection.
- Keep the crawl strictly on-demand. Do not add scheduled/background crawls, queues, cron triggers, recurring jobs, or report delivery.
- Evaluate applicable `Googlebot` robots.txt rules before requesting each sitemap URL. Do not request URLs disallowed for Googlebot; report them as blocked/skipped. This is a Googlebot-policy simulation, not a claim that Google has crawled or indexed those URLs.
- Revalidate every sitemap URL and redirect against the exact submitted origin; reject off-origin, private, local, credential-bearing, and non-standard-port targets.
- Crawl only after an explicit user action. Do not add scheduled/background crawls, queues, cron triggers, recurring jobs, or report delivery.
- Enforce bounded sitemap document count, URL count, page count, concurrency, response size and timeouts; support request cancellation.
- Run the shared page-level SEO analyzer on every successfully fetched HTML sitemap URL. Each crawled page must return its complete page checks and technical snapshot, not only its URL/title/status.
- Aggregate page findings into site-wide check totals and issue groups with affected-page counts and representative affected URLs. Show both the overall audit and expandable per-page findings in the public result.
- Report discovered, crawled, analyzed, blocked, failed, duplicate and truncated counts accurately. Sitemap inclusion is a discovery hint, not proof of Google indexing.

## 13B. Audit report ownership

- Keep the homepage focused on the two crawl-mode radio options (single page and website crawl), one shared URL/domain input, and the Search action, alongside its informational/marketing content.
- The homepage must not execute audit API requests or render audit loading, error, score, aggregate, or page-by-page result states.
- Search opens `/report` with the selected mode and entered URL. The report page owns input validation, audit execution, loading/error states, and all single-page or website-crawl report output.
- Support direct loading and refresh of report URLs using query parameters; all public report URLs run the site-crawl API, including legacy URLs that contain `mode=single`.


## 13C. Report page UX and responsive design

- Treat `/report` as the complete customer-facing website-crawl audit experience.
- Design desktop and mobile together. Mobile reports must avoid horizontal page scrolling, keep controls touch-friendly, and present tables/lists as readable stacked content.
- Lead with a clear overview, explain the meaning of each status in plain language, and prioritize errors before warnings and passed checks.
- Provide report-section navigation, crawl-discovery metrics and searchable/filterable page results for website crawls. For website-crawl reports, navigation switches the main panel between focused Overview, Discovery, Issues (when present), Technical SEO, Internal Links and Pages views; do not stack every report section into one long page. Keep the section switcher visible while scrolling on desktop and mobile. Include CSV export and browser print-to-PDF for the website report.
- Keep technical evidence available without overwhelming beginners; use expandable details for affected URLs and per-page checks.
- Use only actual crawler response data. Do not fabricate health scores, issue counts, recommendations, page metrics, or performance measurements.
- Preserve existing audit APIs, crawler limits, cancellation behavior, and accurate crawl coverage disclosures while improving presentation.


## 14. Product-wide design quality
- Treat UX and visual design as core product requirements, not a final styling pass.
- Build a coherent TargetBud design system across the public audit journey: consistent typography, spacing, color semantics, components, navigation, and interaction states.
- Prioritize clarity, hierarchy, accessibility, and responsive behavior over decorative effects.
- Use charts only when they visualize real measured or calculated product data; label derived ratios precisely and never present a simple pass rate as a weighted Site Health score.
- Validate meaningful visual changes in the connected TargetBud Browser on desktop and mobile before declaring them complete.

## 15. Authoritative release roadmap and authentication policy

The README section **"AUTHORITATIVE PRODUCT RELEASE ROADMAP — LOGIN AND ACCESS RULES"** is the source of truth for release phases and login requirements. Read it before planning or implementing phase work, and keep it synchronized with this file.

Mandatory phase access matrix:
- Phase 1 — Basic SEO Audit and Website Crawler: **login not required**; anonymous public audit with strict crawl and abuse limits.
- Phase 2 — Advanced Technical SEO: **login not required**; anonymous bounded use.
  - Phase 2 is the Advanced Technical SEO release. Its agreed scope and acceptance criteria are in the README section "Phase 2 — Advanced Technical SEO (planned scope; not yet released)".
  - Extend Phase 1 rather than replacing it. Preserve both audit modes, report routes, exports and existing security protections.
  - Phase 2 diagnostics cover crawlability/indexability, canonicalisation, redirect chains/loops, URL normalization, structured data, hreflang relationships, advanced internal-link analysis and prioritised technical findings.
  - Keep performance/Core Web Vitals in Phase 4; content/keyword intelligence in Phase 3; competitor analysis in Phase 5; monitoring/history in Phase 6; agency features in Phase 7; third-party integrations in Phase 8.
  - Treat the README scope as planned until implementation, security/regression tests, real-site QA, Cloudflare deployment and TargetBud MCP Free production verification are complete. Do not advertise planned capabilities as live.
- Phase 3 — Content SEO Intelligence: **login required**; account required to save projects, reports and progress. Login does not automatically mean Paid.
- Phase 4 — Website Performance: **login not required**; anonymous bounded audit.
- Phase 5 — Competitor Intelligence: **login required**.
- Phase 6 — SEO Monitoring and Historical Reports: **login required**.
- Phase 7 — Agency and Business Platform: **login required**.
- Phase 8 — Google and Third-party Integrations: **login required** and reserved for Paid capability with explicit provider authorization.

Free plan must not include third-party integrations, including Google OAuth, Search Console, Analytics or third-party SEO data providers. Core Free SEO functionality must run on TargetBud's own crawler/analysis and public website data. Do not make third-party integrations a prerequisite for the core audit.

Every phase is a separate production release. Finish its scope, tests, security checks, real-site QA, Cloudflare deployment, production-browser verification, regression checks and documentation before calling it live or moving the release milestone forward. The roadmap is a plan, not evidence that a feature exists. Clearly distinguish planned, implemented and production-verified capabilities.



## 14. Phase 2 Advanced Technical SEO — production-verified

**Status: Released 2026-12-20; production-readiness hardening verified 2026-12-21.** Phase 2 is merged and production-verified on `https://targetbud.com/`. The follow-up added `X-Robots-Tag: noindex, nofollow` to `/report`, merged as `d946decf2350758a80030d3db1b334d485fb13d2`, and deployed in Cloudflare Workers Build `24b516c1-def8-4bc9-9333-3ccebf276537`. The release passed 192 SEO/Worker tests, 25 SiteForge regression tests, the Vite production build and Wrangler deployment.

- Implementation PR #74 merged as `af8f37a3fcd8d9e6662feb6dd137b78afc58e528`; production empty-state QA fix PR #75 merged as `7ea2487806cb7420ebba1e27e6fc3d3608d3e78a`.
- Cloudflare Workers Build `d8197f24-6e9e-4ff7-8dbf-6c4eb73257a5` succeeded; Worker `targetbud1` version `88b9b022-e9ab-4825-8822-88011bfb4299`, deployment `e6029efe-edaa-442b-b8a5-f8fd0e0bd665`, serves 100% traffic.
- Automated checks: 191 SEO/API/Worker tests, 25 SiteForge regression tests, API syntax checks, dependency audit (0 vulnerabilities), Vite build and Wrangler deployment all passed.
- TargetBud MCP Free QA: targetbud.com website crawl analyzed 5 pages / 95 checks with no warnings, failures, blocked pages or fetch failures; 25 internal-link edges and no broken/redirect/orphan/duplicate candidates. Example.com issue fixture exposed canonical and link findings; severity/category filtering and CSV evidence/recommendation export worked. Print flow, direct report refresh, 375px mobile layout and clean console/page-error state were verified. Direct single-page analysis remained functional.
- Website Crawl runs the shared page-level checks on every successfully fetched page and adds cross-page diagnostics. External URLs are not fetched; canonical/hreflang targets outside the bounded crawl remain unverified; deep/orphan/path-variant signals are heuristics. Keep all Phase 1 SSRF, rate, timeout, concurrency, response-size and crawl caps intact.
- Next release is Phase 3 — Content SEO Intelligence. Do not add login, projects/history, third-party integrations or scheduled monitoring to anonymous Phase 1/2.


## 15. SiteForge holding page — exact-host scope

- `https://site.targetbud.com/` is intentionally a minimal, empty coming-soon holding page until SiteForge is reopened.
- Render that holding page only for the exact hostname `site.targetbud.com`; do not apply it to `siteforge.targetbud.com`, preview hostnames, `targetbud.com`, `www.targetbud.com`, `seo.targetbud.com`, or `insights.targetbud.com`.
- Keep the TargetBud logo, navy/orange brand treatment, animated coming-soon banner, page title, canonical URL and noindex policy on `site.targetbud.com`.
- Do not delete or modify SiteForge accounts, Supabase rows, storage objects, APIs, AI provider configuration, or user-created website data when clearing the public UI.
- Any future change to this holding page must remain host-scoped and include regression tests proving all other TargetBud hosts and SiteForge aliases remain unchanged.


## 16. Explicitly reopened TargetBud Insights — free Position Tracking

On 2026-12-26 the user explicitly reopened the legacy Insights product for a free Position Tracking release. This is a narrowly scoped exception to the earlier public-site-only work scope.

- Apply this feature only to `https://insights.targetbud.com/`; the public `https://targetbud.com/` website, its routes, APIs, styles, authentication and deployment must remain untouched.
- The free Position Tracking source is the user's authorized Google Search Console property. Display Search Console's **average position**, clicks, impressions, CTR, query trends and daily history. Never label average position as an exact live SERP rank.
- Google Search Console provides historical daily data and updates it with a normal reporting delay (typically a few days). Fetch its retained daily history on demand; do not add a paid SERP API, extra scheduled crawler, or duplicate rank-history database for this feature.
- Search Console OAuth is an explicitly authorized free-plan exception for Insights Position Tracking only. It does not change the anonymous public audit's no-third-party-integration rule or make other third-party SEO modules free.
- If no Search Console account/property is connected and mapped to the active project, show a clear connect/configure state. Never fabricate query or position data.
- Keep the existing shared Worker architecture; do not create a separate Insights Worker or change Worker/domain mappings. Scope application changes to the Insights experience at `insights.targetbud.com`. Preserve `targetbud.com` and `www.targetbud.com` and their production behavior unchanged. Before deployment, verify the actual Worker, build source and domain mapping. If deploying the shared Worker could affect either public domain, stop before deployment and report the blocker.
