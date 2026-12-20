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

## 4. Product workflow — preserve the journey

The core journey is:

1. User opens Insights and sees a clean Projects / SEO Dashboard entry point.
2. User enters a website/domain and starts a project.
3. The selected domain becomes the active project and is carried into the audit flow.
4. User runs a site audit with clear crawl limits/depth.
5. User sees a focused audit report with actionable issues and recommendations.
6. User can revisit projects, audits, and progress/history without losing context.

Do not replace this journey with a decorative search box that does not create/select a project. Do not remove a workflow step just to make the page look simpler. If a feature is not implemented or cannot work because of missing infrastructure, make that state explicit and useful rather than showing a broken panel or fake data.

## 5. Dashboard design principles

- Keep the first screen focused on the user's next action and their projects.
- Remove duplicate website search bars, repeated headings, redundant marketing sections, filler cards, and irrelevant explanatory paragraphs.
- Avoid exposing internal setup instructions, environment variable names, SQL commands, or backend configuration warnings in the customer-facing dashboard.
- Keep navigation purposeful and consistent. Do not show links that all point to the same placeholder section as if the features are fully implemented.
- Use real data only. Never fabricate traffic, keyword volume, authority, backlinks, rankings, or competitor metrics.
- Clearly label unavailable, sampled, estimated, or externally sourced data.
- Preserve useful SEO audit functionality, authentication, and history unless the user explicitly asks to remove them.
- Make the UI responsive and visually consistent with the supplied Semrush screenshots/wireframes.

## 6. Engineering safety

- Inspect the relevant JSX component and CSS before editing. Understand the full section boundaries and dependent state/handlers.
- Avoid brittle string/line slicing or broad CSS hiding as a substitute for a correct component structure.
- Do not remove components, state, APIs, auth, history, or crawl functionality without tracing dependencies and understanding the effect on the user journey.
- Keep JSX tags balanced and run the actual production build before committing whenever possible.
- Check existing tests and run relevant tests when practical.
- Prefer small, coherent commits with descriptive messages.
- Keep secrets and credentials out of source control and logs.

## 7. Required completion checklist

Before saying a task is done:

- [ ] Read these instructions and inspect the current implementation.
- [ ] Confirm the intended workflow still works end-to-end.
- [ ] Run `npm run build` from `/src` (or verify the exact Cloudflare build for the commit).
- [ ] Confirm Cloudflare Workers Build for the latest intended commit succeeds.
- [ ] Open `https://insights.targetbud.com/` in the connected browser.
- [ ] Capture and inspect a screenshot at desktop size; check mobile layout when relevant.
- [ ] Test the actual primary action (not just page load) without creating unwanted production data.
- [ ] Check console/runtime errors and failed network requests.
- [ ] Report only what was actually verified. If any item is incomplete, say so briefly and continue working.

## 8. Keep this file current

When the user establishes a durable product decision, update this file in the same change where appropriate. Treat this file as persistent project memory across coding sessions and assistants.


## 9. Screenshot-led autonomous execution — mandatory

The user is the product visual reference provider. They will share Semrush screenshots when a screen or workflow needs visual matching. Treat those screenshots as the specification for layout, hierarchy, interactions, and expected user journey.

- Do not ask the user to choose architecture, libraries, component structure, implementation details, feature priorities, or routine UX decisions. Decide these independently in service of the product goal and the screenshots.
- Do not ask follow-up questions about screenshots when the intent can be inferred. Only request another screenshot when a required visual state or next screen is genuinely missing and cannot be inspected from the app itself.
- When the user shares a screenshot, identify the screen and its place in the product journey, compare it with the current implementation, then implement the whole relevant workflow—not just a static visual copy.
- Proactively inspect the repository, APIs, database schema, Cloudflare configuration, deployment/build logs, runtime logs, browser behavior, and network failures to determine what is implemented, incomplete, broken, or merely represented in the UI.
- Maintain an implementation/verification checklist. For each feature, distinguish: UI present, interaction working, backend/data source connected, error/loading/empty states handled, and verified in production.
- Test connected flows across screens. A button or navigation item is not "implemented" merely because it renders; verify its action, data handling, persistence where expected, and resulting screen.
- Do not stop after discovering a failure. Diagnose it, fix it, rerun tests/build, inspect Cloudflare build/runtime logs, redeploy, and re-test the live browser. Continue until the workflow works or a genuine external dependency/permission prevents progress.
- If blocked by missing credentials, unavailable third-party data, or a permission only the user can grant, keep the rest of the implementation moving and state the precise blocker briefly. Never disguise a blocker with mock metrics or fake success.
- Do not repeatedly narrate errors or ask the user what to do next. Make the next sensible decision and proceed.
- The user should only need to provide Semrush reference screenshots (and any unavoidable access through secure supported flows). The assistant owns product analysis, implementation, integration, QA, deployment, and verification.
- "Never stop working" means do not abandon the task at the first issue or end with an unverified partial result. Work through available steps in the current session and resume from recorded project state in the next session; do not claim background work continues after the session ends.


## 10. Connected TargetBud Browser — mandatory, no waiting

The connected **TargetBud Browser MCP** is an approved, available project tool. It is the default browser for all live TargetBud QA and browser tasks. The user may invoke it with `$targetbud-browser`; that invocation is authorization and an instruction to use it, not a suggestion.

- **Never wait for the user to repeat the request, provide browser setup instructions, or ask whether to use the browser.** If the connected browser tool is available, use it immediately.
- Use the authenticated/local `mcp__TargetBud_Browser__*` tools for the user's active browser session. Do not silently substitute `mcp__TargetBud_Browser___Free__*`, generic web search, or an unrelated cloud browser.
- At the start of a browser task, inspect the active tabs and current page. Navigate to the exact target URL if needed.
- For visual QA, capture and inspect an actual screenshot; a DOM snapshot alone is not visual verification. Use the DOM snapshot to identify controls and interact with them.
- For functional QA, fill/click the real controls, wait for the resulting state, and inspect the resulting URL, visible content, screenshot, console errors, and network failures where available.
- When the user provides a test domain or workflow, execute it in the browser and verify the outcome. Do not stop after merely confirming that the page loaded.
- If a tool call fails, inspect the available tool descriptions/schema and retry with the correct action and arguments. Do not report the browser as unavailable until an actual attempt proves it.
- If the connected browser is available, do not ask the user to take screenshots that the browser can capture itself. Ask for a Semrush reference screenshot only when the missing reference cannot be inferred or inspected.
- Never claim browser QA passed unless the interaction and resulting state were actually observed. Record any failed or untested steps explicitly.
- Before ending a TargetBud implementation task, use this browser for production verification after the matching Cloudflare build succeeds. Capture the final screenshot and inspect it; then run the primary user journey and check runtime/network errors.
- A user mention such as `$targetbud-browser` must trigger immediate browser use in that same turn. Do not respond with a promise to use it later.


## 11. Site Audit scoring contract

- TargetBud's Site Health score is a first-party, severity-weighted score. Never label it as Semrush's score or a Google ranking metric.
- Count unique issue types, not duplicate checks from separate API stages. Errors weigh more than warnings; affected-page coverage adjusts issue impact.
- Informational notices (such as absent pagination hints, optional social tags, recommended text lengths, and hreflang absence where variants are not established) and unavailable measurements (such as PageSpeed not configured) must not reduce Site Health.
- Keep evidence and affected URL counts attached to issue records. Distinguish sampled checks, crawl limits, unsupported checks, and measured failures.
- Test scoring, robots rules, sitemap discovery, and the live production crawl after every audit-engine change.

## 12. Public website scope — Stage 1 only

- The public marketing website at `https://targetbud.com/` is Stage 1: a free public website crawler and SEO audit.
- Keep the homepage focused on the audit's primary action, the checks it actually performs, a short how-it-works explanation, a concise FAQ, and a compact footer.
- Do not promote or link from the public homepage to SiteForge, Browser MCP, marketing utilities, keyword research, rank tracking, backlink tools, competitor tools, or other future products.
- Do not advertise roadmap or coming-soon products on the public homepage.
- Preserve the separate `insights.targetbud.com` application and its code; public homepage simplification must not delete or silently disable that separate product.
- Keep the two audit modes accurately described: Direct URL Analysis checks one URL; Website Crawl discovers pages from the homepage, same-origin internal links and available sitemaps. Disclose crawl limits and un-fetched external links.
- Keep About, Contact, Privacy and Terms pages reachable. Keep the sitemap limited to real, reachable public pages; never include redirected tool routes, API endpoints, temporary reports, or separate subdomains.
- Keep the public audit free and usable without login. Preserve public-only scanning and the existing request/rate/SSRF protections.


## 13A. Homepage audit mode selector

- Place exactly two mutually exclusive radio options above the single URL/domain input: **Crawl Single Page** and **Crawl Website**.
- Keep one shared input and one **Search** action. The selected radio mode determines which existing audit endpoint runs.
- Single Page mode submits the exact entered URL to the page analyzer and shows the page report. Website mode submits the domain to the homepage/internal-link/sitemap crawler and shows the aggregate website report with page-by-page and discovery findings.
- Do not expose separate sitemap preview/crawl buttons in the homepage primary flow; one Search action must execute the selected mode.
- Keep mode labels, input label/placeholder, loading state, errors and result report aligned with the selected mode, including mobile layout and keyboard-accessible native radio controls.

## 13. Public sitemap crawl contract

- The public homepage has exactly two primary audit modes: **Direct URL Analysis** and **Website Crawl**.
- Direct URL Analysis checks only the exact submitted public page URL; it must not expand into a site crawl.
- Website Crawl accepts the visitor's submitted public domain and discovers pages from the origin homepage, same-origin internal links, and sitemap documents found through `robots.txt` Sitemap directives, standard sitemap locations and nested sitemap indexes.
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
- Support direct loading and refresh of report URLs using query parameters; website mode uses the site-crawl API and single-page mode uses the page analyzer API.


## 13C. Report page UX and responsive design

- Treat `/report` as the complete customer-facing audit experience for both single-page and sitemap modes.
- Design desktop and mobile together. Mobile reports must avoid horizontal page scrolling, keep controls touch-friendly, and present tables/lists as readable stacked content.
- Lead with a clear overview, explain the meaning of each status in plain language, and prioritize errors before warnings and passed checks.
- Provide report-section navigation, crawl-discovery metrics and searchable/filterable page results for website crawls. Include CSV export and browser print-to-PDF for the website report.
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
- Phase 3 — Content SEO Intelligence: **login required**; account required to save projects, reports and progress. Login does not automatically mean Paid.
- Phase 4 — Website Performance: **login not required**; anonymous bounded audit.
- Phase 5 — Competitor Intelligence: **login required**.
- Phase 6 — SEO Monitoring and Historical Reports: **login required**.
- Phase 7 — Agency and Business Platform: **login required**.
- Phase 8 — Google and Third-party Integrations: **login required** and reserved for Paid capability with explicit provider authorization.

Free plan must not include third-party integrations, including Google OAuth, Search Console, Analytics or third-party SEO data providers. Core Free SEO functionality must run on TargetBud's own crawler/analysis and public website data. Do not make third-party integrations a prerequisite for the core audit.

Every phase is a separate production release. Finish its scope, tests, security checks, real-site QA, Cloudflare deployment, production-browser verification, regression checks and documentation before calling it live or moving the release milestone forward. The roadmap is a plan, not evidence that a feature exists. Clearly distinguish planned, implemented and production-verified capabilities.

