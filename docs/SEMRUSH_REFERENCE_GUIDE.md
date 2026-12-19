# Semrush Reference Screenshots — TargetBud Insights

These references were supplied by the product owner on 16 December 2026. They are the visual and workflow baseline for TargetBud Insights. The original screenshot files are retained in the ChatGPT project file library; this guide records their meaning so future implementation sessions preserve the intent.

## Reference A — Projects dashboard (full workspace)
Source image: `image(20261216-105324).webp`

Observed structure:
- Full Semrush-style workspace with a persistent left navigation rail and tool navigation.
- Top-level website/keyword search with an Analyze action.
- Project context header showing the selected domain and project controls.
- A compact project setup/checklist area near the top.
- Summary metric cards for Organic Traffic, Authority Score, AI Visibility, Mentions, and Site Health.
- Trend/chart area below the summary cards.
- A lower site-performance area with Position Tracking and Site Audit modules.
- The screen is dense but organized into clear modules; avoid adding unrelated marketing content around it.

## Reference B — Projects dashboard, lower/expanded overview
Source image: `image(20261216-100119).webp`

Observed structure:
- Same left navigation, domain search, project identity and summary cards.
- Main chart is prominent and spans the content width.
- Site Performance section appears beneath the chart, including Position Tracking and Site Audit summaries.
- Project dashboard should prioritize actionable project data and audit status, not generic promotional copy.
- Only display metrics that have a real data source. If a metric is unavailable in the free product, show a clearly labelled unavailable/connection state; never invent values.

## Reference C — Start optimizing / add project
Source images: `image(20261216-105320).webp` and `image(20261216-105315).webp`

Observed structure:
- Persistent Semrush left navigation remains visible.
- Minimal central empty-state screen with heading: “Start optimizing your online presence”.
- One domain/website input and one primary “Start now” action.
- Soft, subtle abstract wave background behind the central content.
- Very little extra text or clutter.
- After domain entry, continue into a real project setup/dashboard flow; do not leave the user on a decorative input-only page.

## Product journey to implement

1. Empty Projects state: match Reference C.
2. Add/select domain: validate and create or select a persistent project.
3. Project dashboard: match the information hierarchy in References A and B.
4. Site Audit and Position Tracking modules: show actual free data and useful empty/connection states.
5. Project navigation and history: preserve the selected domain and let users return to the project dashboard.
6. Every visible control must navigate or perform its stated action. Do not render placeholder links as completed tools.

## Fidelity and data rules

- Keep the compact left navigation and clear workspace hierarchy.
- Use one primary domain search/action per screen; avoid duplicate search bars.
- Prefer compact metric cards, meaningful charts and action-focused site-performance modules.
- Do not copy Semrush branding, logos, proprietary text, or imply affiliation. Use TargetBud branding and original UI implementation.
- Do not fabricate Organic Traffic, Authority Score, AI Visibility, Mentions, Site Health, keyword, backlink, or ranking metrics. Clearly identify connected sources, sample sizes, and unavailable metrics.
- Reference screenshots are design guidance, not permission to copy proprietary assets.


## Reference D — Populated Projects dashboard (16 December 2026)
Source image: `image(20261216-114448).webp` (uploaded in the current project conversation).

Observed structure and behavior:
- Full workspace with a slim product-icon rail at far left and a wider SEO navigation column beside it.
- A single global website/keyword search with Analyze action in the top bar.
- Compact horizontal product/category cards across the top of the workspace.
- A Projects panel beneath the cards, with Share and Create Project actions aligned to the right.
- Each project appears as a wide card/row: domain identity at top, overflow menu, then a horizontal metrics strip.
- Metric categories shown in the reference: AI Visibility, Mentions, Site Health, Visibility, Organic Traffic, Organic Keywords, Backlinks.
- Unavailable values are explicitly shown as n/a; Site Health has a setup action; Search Console connection is an explicit action.
- The screenshot shows a sample Visibility percentage and backlink count, but TargetBud must not copy those values. Only display values from a real connected provider; otherwise show n/a / Connect source.
- Keep generous whitespace below the project list and the compact Semrush-like hierarchy, but use TargetBud branding and original styling.
- Create Project opens the domain-entry flow; selecting a project opens its dashboard. The overflow menu must provide a real remove action with appropriate confirmation, not a decorative icon.


## Reference E — SEO Dashboard overview (16 December 2026)
Source image: `image(20261216-115205.webp` (uploaded in the current project conversation).

Dashboard layout and workflow:
- Retain the shared product icon rail, SEO tool navigation, and single global website/keyword Analyze search.
- Header shows breadcrumb, selected domain, market/location selector, date, and actions for creating a project, connecting Google, sharing, and overflow actions.
- A four-step dashboard setup panel: Domain, Brand profile, Focus areas, Competitors. Each step must have an actionable setup state; domain is complete once a project exists.
- Five summary columns: Organic Traffic, Authority Score, AI Visibility, Mentions, Site Health. Secondary details include Organic Keywords, Referring Domains, Backlinks, AI citations/platform coverage, and a Site Health setup action.
- Trend panel has data-source tabs (first-party TargetBud data, Google Analytics, Google Search Console), selectable series, and a time axis.
- Below the visible screenshot fold, continue with useful site-performance, position tracking, site-audit and recent activity modules.
- Values shown in the reference (Authority Score 2, Referring Domains 67, Backlinks 325) are Semrush account data and MUST NOT be copied. Use only real TargetBud audit/provider data. Otherwise render n/a and clearly explain which integration is needed.
- Google integration actions must initiate a real OAuth/connection flow only when configured; if not configured, explain the connection is unavailable without pretending it is connected.
- TargetBud dashboard score from the site's own audit must be clearly labelled as an on-page/technical checklist score, not a proprietary Authority Score.


## Reference F — Google Analytics / Search Console settings dialogs (16 December 2026)
Sources: `image(20261216-122334).webp`, `image(20261216-122338).webp`, `image(20261216-122345).webp`.

Interaction model:
1. The first settings dialog is project-scoped and shows Google account, an **Add new** action, and a summary card for the current project's Analytics and Search Console properties.
2. **Add new** launches Google account authorization in a separate browser context. Request only the minimum Analytics read and Search Console read scopes required for reporting. Do not embed Google's sign-in page in an iframe or attempt to weaken Google's embedded-browser restrictions.
3. **More settings** expands a second configuration form in the same dialog, with Google Analytics Account, Property and Data stream selectors, followed by a Google Search Console Property selector.
4. Save applies the selected resources to the currently selected project. Cancel/close returns to the dashboard without changing settings.
5. Empty states must say no account/property is connected; never show the signed-in TargetBud email as if it were the connected Google account.
6. The reference's account/property labels and sample data are visual examples only; populate selectors from the authenticated Google APIs, not hard-coded values.

Implementation status:
- Dialog, Add new authorization launcher, advanced selectors, API list loaders, project-scoped browser persistence and close/cancel/save interactions have been added.
- OAuth has not been initiated in testing, by user instruction.
- Browser-local settings are not a secure shared connection. Before showing actual GA/GSC results across Echo and system Chrome, implement a secure server-side OAuth handoff/token store and test callback, refresh and revocation. Do not claim data sync works until that is implemented.


## Full SEO suite navigation checkpoint (16 December 2026)

- The live Semrush comparison confirmed the SEO dashboard has the expected project context, setup checklist, summary metrics, source tabs, and lower Site Performance modules. Semrush account metrics are visual reference only and must not be copied.
- The shared TargetBud SEO workspace includes real local audit and SEO suite modules for keyword research, competitor discovery, content gaps, backlink samples, content optimization, local SEO checks, scheduled ranking and reporting. Provider-dependent results must show actual connection/configuration states; do not use sample values as live metrics.
- Navigation items for Organic Research, Compare Domains, Keyword Gap, Keyword Overview, Keyword Magic, Content tools, Backlinks and Referring Domains now route to relevant suite panels. Domain Overview has no distinct implementation yet and remains explicitly marked Coming soon.
- The project-first shell hides suite content until the selected project is initialized. Commit `69f40859e1690e90aa9ce18ccfe40d6377e3412a` sets the project context on navigation to make the panel visible. Production build and browser verification for this commit are pending.
- DataForSEO-backed keyword, competitor and backlink lookups may incur provider charges. Keep them disabled unless credentials are configured and approved for use. Google OAuth was not tested.


## Domain Overview and tracking navigation update (16 December 2026)

- Domain Overview now summarizes first-party page and crawl checks from the selected project's audit. Traffic, rankings, backlink and referring-domain figures remain unavailable until connected to a real data source.
- Position Tracking routes to the existing scheduled rank-tracking panel. Scheduled checks require a signed-in user and SERP provider configuration; manual SERP calls may consume configured provider allowance.
- Chrome production check on `https://insights.targetbud.com/`: the Site Audit for `digisgrow.com` returned page metadata and working internal-link checks, with a 94/100 TargetBud checklist score. Deep crawl failed gracefully because daily quota storage is unavailable.
- Google sign-in and paid DataForSEO actions were not triggered.
- Commits `e21a9e2`, `9e8776b`, and `ac837fc` contain the route, saved history and position tracking changes. Verify the final published version after Cloudflare finishes its build.


## Live implementation checkpoint — 16 December 2026

The project dashboard now reads the latest saved audit for the selected domain if the detailed audit is not loaded in the current session. The Site Health card shows the TargetBud audit checklist score, last checked date and recorded check count; this value is not Semrush Authority Score. The audit action opens Domain Overview, where the saved score and available recorded page checks are shown.

Verified in Chrome on production for `digisgrow.com`: **94/100 audit score**, updated 12/16/2026, with **18 recorded checks**. The Projects row and Recent activity show the same saved score. Build commit `11a626e06488efb07b5446d35f8cead9395fcc87` deployed to Cloudflare Worker `targetbud1` (version `a7a52ec5-ada3-4476-b860-b0e50c281fb1`).

The SEO suite is available as a set of working workflow panels. External keyword, competitor and backlink datasets require DataForSEO configuration and may incur provider charges. Google Business Profile requires approved API access; scheduled email reports need delivery configuration. Do not report these integrations as connected until configured and verified. Google OAuth remains untested; do not start sign-in without the owner's explicit authorization. Continue implementing and verifying each tool against this guide; this checkpoint does not claim full Semrush feature parity.


### Dashboard audit summary — 16 December 2026
The formerly empty TargetBud checks panel now shows the selected project's latest saved audit score, recorded check count and date, with a direct Domain Overview action. This is a saved audit summary, not a traffic trend or third-party authority metric. Verified in Chrome on production for `digisgrow.com` after Cloudflare deployment version `af37f4a0-3ca0-408b-b8b3-0b2fff6e697c`.


### Agency workspace configuration requirement
The agency panel now explains that saving agency/client profiles requires secure server-side database access. The live deployment does not currently have that server credential configured, so these write workflows remain unavailable. Keep the limitation visible and do not claim white-label client management is operational until the backend is configured and verified.


The latest production UI also disables agency write actions while server storage is unavailable and suppresses the misleading empty-profile prompt. Verified in Chrome on Cloudflare Worker version `a2c55e4f-cf76-4e3b-8bf8-fe2625ad9c5b`.


## Production QA follow-up — 16 December 2026

- Dashboard trend panel: show a clear no-time-series state until real Analytics or Search Console metrics have been fetched. A saved TargetBud audit score is a checklist snapshot and must not look like a trend chart.
- Analytics and Search Console connection actions remain separate. Their live authorization flow has not been tested; do not start Google sign-in without explicit owner authorization.
- Scheduled report setup now checks email delivery configuration before creating a subscription. The dashboard must show delivery unavailable when the sender is not configured.
- Production inspection found the Worker lacks `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET`; agency writes and scheduled server work cannot operate until those secure bindings are provisioned. Keep user-facing errors clear and do not reveal environment setup details.
- Semrush's dashboard modal is outside TargetBud's control; record it as a competitor-site observation, not a TargetBud defect.


## Independent Google connections — 16 December 2026

- Analytics and Search Console use separate Google OAuth authorizations. A user can select different Google accounts for the two services. Reconnecting one service replaces only that service’s grant.
- Google refresh tokens are encrypted server-side with AES-256-GCM; they are not passed to the browser or written to local storage. The seo_google_connections table uses (user_id, service) as its key and has no client data access policies.
- The settings dialog shows separate account emails and property selectors for GA4 and Search Console. The dashboard reads actual daily GA4 sessions/users/page views or Search Console clicks/impressions/CTR/position from the selected property. No sample metrics are used.
- The database migration has been applied to the production Supabase project. OAuth is not production-verified until Cloudflare secrets GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REDIRECT_URI, GOOGLE_TOKEN_ENCRYPTION_KEY, and SUPABASE_SERVICE_ROLE_KEY are provisioned. The redirect URI is https://insights.targetbud.com/api/seo-google-callback; it must also be authorized in the Google OAuth client. Enable Analytics Admin API, Analytics Data API, and Search Console API.
- Supabase manual identity linking is not required and should remain disabled for these independent data-source connections. OAuth consent, property discovery and metric queries remain unverified until those production settings are ready.
