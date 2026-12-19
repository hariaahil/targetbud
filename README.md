

## Preview build retry (2026-12-10)
- Cloudflare Workers Builds preview configuration runs `npm install && npm run build` followed by `npx wrangler preview` from `/src`.
- PR #5 branch `fix/cloudflare-worker-config` was the earlier preview candidate. The current parent-site preview is tracked separately on `feature/targetbud-main-site`.
- Trigger and verify preview builds only; do not deploy production or change DNS.

## TargetBud parent digital-marketing platform (2026-12-10)

### Product direction
- TargetBud is the parent digital-marketing tools platform. It is not a general intelligence dashboard or a website builder.
- All tools are free for users for now. Initial monetization goal: Google AdSense, subject to approval and policy compliance. Do not show subscriptions, premium tiers, or paywalls at this stage.
- SEO Analyzer is the first standalone product and remains a separate application at https://seo.targetbud.com/.
- Main platform: https://targetbud.com/ — homepage, tool directory, blog, about, contact, and legal/trust pages.
- New digital-marketing tools will be introduced progressively, roughly one per month as a planning target, not a fixed promise.

### Main-site pages committed on feature/targetbud-main-site
- / — TargetBud product homepage and featured SEO Analyzer.
- /tools — tool directory. SEO Analyzer and keyword research, competitor, backlink and rank/SERP capabilities represented as part of that product link to the SEO Analyzer workspace. Unbuilt standalone products are labelled Coming soon and are not broken links.
- /blog — editorial index (initial guide topics are currently editorial placeholders; publish complete original articles before relying on them for organic traffic or AdSense approval).
- /about, /contact, /privacy-policy, /terms, /disclaimer, /cookie-policy.
- React entry: src/targetbud-entry.jsx; page component: src/TargetBudHome.jsx; styling: src/targetbud-home.css.

### Architecture and release boundaries
- targetbud.com is the parent digital-marketing platform.
- seo.targetbud.com is the separate SEO Analyzer product. Keep its own HTML entry and tool code isolated from the parent homepage.
- Each future product should have a real destination and working interface before it is advertised as Available. Do not link coming-soon cards to nonexistent routes.
- SiteForge has been retired from the active product direction. Preserve historical source and infrastructure; do not route users to it or delete historical project/data without separate approval.
- Keep preview and production data/configuration separate. Never put provider secrets in client VITE_ variables.

### Current branch and deployment state
- Parent-site work is on feature/targetbud-main-site, based on fix/cloudflare-worker-config so it retains existing SEO Analyzer and Cloudflare Worker routing work.
- Cloudflare Workers Builds preview is the validation path. Preview deploy command remains npx wrangler preview; do not change it to a production deploy command for preview builds.
- Do not merge to main, deploy production, change DNS, or alter production data until preview routes, SEO application, APIs and security settings have been validated. Production release requires explicit approval and a verified release candidate.
- Existing Worker API stubs and SEO runtime integration gaps remain documented in src/SEO_ANALYZER.md; code presence is not proof of live functionality.

### Next steps
1. Finish the TargetBud main-site preview build and test root, /tools, /blog, /about, /contact, and legal routes, mobile layout, and outgoing SEO links.
2. Improve the blog index with complete original articles and verify legal copy, privacy/consent behavior, and AdSense requirements before applying for AdSense.
3. Validate seo.targetbud.com independently: basic audit, technical audit, deep crawl, keyword/SERP features, account/history, tracking, competitor/backlink monitors, report delivery, and optional integrations. Identify features that need free Google authorization or paid third-party APIs.
4. Fix Cloudflare Worker API parity and SSRF protections before enabling SEO endpoints publicly; current Worker route has a smaller basic analyzer and several advanced API routes return 501.
5. Only after preview validation, prepare a production release plan. Keep main, DNS, and production untouched until the explicit production release is approved.


## Parent-site preview verification — 2026-12-11

### Build result
- Cloudflare Workers Builds preview for branch `feature/targetbud-main-site` completed successfully.
- Build commit: `6cc3e9dab27304889736ccfa9c18022d71e5b5fd` (message: `Fix parent homepage Vite entry path`).
- Build command: `npm install && npm run build`; deploy command: `npx wrangler preview`; root directory: `/src`.
- Vite produced both `dist/index.html` and `dist/seo-analyzer.html`; Wrangler uploaded 11 asset files and reported preview deployment success.
- Branch preview URL: https://feature-targetbud-main-site-targetbud.thari6262.workers.dev/
- Unique build URL: https://af36052f-targetbud.thari6262.workers.dev/
- Separate Vercel auto-deployments for this commit were cancelled by the Vercel Ignored Build Step. They are not the source of truth for this Cloudflare Workers Builds preview.

### Route checks
- Successfully fetched and rendered: /, /tools, /blog, /about, /contact, /privacy-policy, /terms, /disclaimer, and /cookie-policy.
- The homepage, tool directory, blog index, informational pages and legal pages returned their expected page content.
- The SEO Analyzer destination is configured in source as https://seo.targetbud.com/. Automated external verification of that destination was inconclusive; do not mark the SEO Analyzer integration as verified based on the parent-site link alone.
- Visual mobile/device testing and interactive click-through testing have not yet been completed.

### Issues found — must fix before release
1. **Canonical metadata:** all checked routes return the same canonical URL, https://targetbud.com/. Add route-specific canonical URLs (or correct canonical handling) so /tools, /blog, /about and legal routes do not all canonicalize to the homepage.
2. **Page metadata:** all routes currently share the same title and description. Add unique, accurate title and meta description values for each route, plus matching Open Graph metadata.
3. **Blog content:** the three blog entries are index placeholders, not complete articles. Write and publish original full articles before treating the blog as an organic-search or AdSense asset.
4. **SEO Analyzer verification:** independently verify https://seo.targetbud.com/ and test the parent-site outbound links in a real browser session.
5. **Consent/legal readiness:** review the privacy and cookie policy against the actual analytics/advertising implementation and add a working consent mechanism before enabling non-essential cookies or advertising where required.

### Release status
- Parent-site preview build: **successful**.
- Listed route content checks: **successful**.
- SEO metadata: **needs correction**.
- SEO Analyzer end-to-end integration: **not yet verified**.
- Mobile visual and interaction checks: **pending**.
- Production release: **not approved**.
- Keep `main`, SiteForge, production deployment, production data and DNS unchanged until explicit approval.


## User-approved execution priority (2026-12-11)

Follow this order for the TargetBud release work:
1. **SEO Analyzer first:** independently validate the live SEO Analyzer at `https://seo.targetbud.com/`, including core audit, technical audit, crawl, account/history, tracking, and the enabled integrations. Fix blockers and verify the Analyzer before proceeding.
2. **Production release second:** only after the SEO Analyzer has passed the required checks, prepare and execute the production release for the approved TargetBud build. Preserve the existing production safeguards and do not change DNS or deploy until the release candidate and required approval are confirmed.
3. **Parent-site SEO third:** after production release, fix TargetBud parent-site SEO: route-specific canonical URLs, unique title/meta descriptions and Open Graph metadata, complete original blog articles, and consent/legal readiness. Re-test indexing metadata after changes.

Do not reorder these phases without the user's direction. The parent-site preview has passed route-content checks, but its SEO metadata issues are intentionally scheduled after the SEO Analyzer and production phases under this priority. Keep SiteForge preserved.
