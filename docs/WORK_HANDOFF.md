# TargetBud Engineering Handoff

> **Purpose:** Resume TargetBud development from the exact verified state without re-investigating completed work.  
> **Maintenance rule:** Update this file after every meaningful code, database, test, browser-QA or deployment change. Keep the root `README.md` linked to this handoff.

**Last updated:** 2026-12-17 (Asia/Kolkata)  
**Repository:** `hariaahil/targetbud`  
**Active branch:** `main`  
**Production workspace:** https://insights.targetbud.com/  
**Public website:** https://targetbud.com/  
**Production platform:** Cloudflare Workers / Assets only (do not move this project to Vercel).

---

## 1. Product goal and working rules

Build TargetBud into a genuinely useful, free-first SEO platform inspired by Semrush—not a screenshot or a menu of non-working mock tools.

- Implement real workflows, then build, deploy, verify the Cloudflare deployment, and test the live browser UI.
- Do not fabricate SEO metrics. Show `n/a` or a clear unavailable state when there is no trustworthy source.
- Keep the existing authentication, Google integrations, audit history, crawl engine, and working analyzer intact.
- Do not invoke paid keyword/backlink/competitor data providers (including DataForSEO) without explicit owner approval.
- Keep production infrastructure and current domain routing. Do not switch hosting providers.
- Use the connected GitHub, Cloudflare, Supabase and TargetBud browser tools to work directly. Do not ask the owner to repeat already-provided setup details.
- After each meaningful change, append/update the status below, record the new commit/migration/build IDs, tests and browser observations, and refresh the root README link if needed.
- Do not say something is deployed or tested until that exact commit/build/URL has been verified.

## 2. Verified production baseline

### Live platform
- `https://insights.targetbud.com/` returned HTTP 200.
- `https://targetbud.com/` returned HTTP 200.
- `https://targetbud1.thari6262.workers.dev/health` returned HTTP 200 with `ok: true`, `ready: true`, and no missing required health secrets.
- The previously repaired production release for the Google settings JSX issue was built successfully and its Worker version received 100% traffic.
- `digisgrow.com` was created in the project browser session; its TargetBud technical Site Audit score was **84/100**. This is a TargetBud checklist score, not a Semrush Authority Score.

### Google integrations
Both first-party Google integrations were verified against real production APIs and shown in the dashboard:
- GA4 project mapping: account `146779679`, property `284897271` (`Digis Grow`).
- Search Console project mapping: `sc-domain:digisgrow.com`.
- Google Analytics Admin API, Analytics Data API and Search Console API are enabled in the linked Google Cloud project.
- Real GA4 sessions/users/page views and Search Console clicks/impressions were successfully returned. Do not repeat old sample counts as current metrics without refetching.
- The API rate limit is 12 requests per minute per IP and route. Repeated QA bursts can temporarily return HTTP 429; wait for the window to reset rather than removing the limit.

## 3. Current project-persistence implementation

### Database
A new Supabase migration was applied successfully to the active `siteforge` Supabase project:

- Supabase project ref: `essqrkverkwwznymhsms` (status `ACTIVE_HEALTHY`).
- Migration name: `seo_user_projects`.
- Applied migration version: `20261217175009`.
- Table: `public.seo_projects`.
- Columns: `id`, `user_id`, `domain`, `url`, `created_at`, `last_opened_at`, `updated_at`, `settings`.
- Unique owner/domain key: `(user_id, domain)`.
- RLS is enabled. Authenticated users have separate owner-only SELECT, INSERT, UPDATE and DELETE policies using `(select auth.uid()) = user_id`; UPDATE also has a matching `WITH CHECK`.
- Public anon access is revoked; authenticated and server-side service roles have the required table privileges.
- The applied migration was also added to the repository at `src/supabase/seo-projects.sql`.

The policy definitions were queried directly from `pg_policies` and confirmed. The database table currently has zero rows at the time of creation; existing local projects are imported by the signed-in client, not inserted globally.

### API
Added:
- `src/server/api/seo-projects.js`
- `src/server/api/seo-projects.test.js`
- Worker route registration in `src/worker/legacy-adapter.js`
- Route-dispatch test in `src/worker/legacy-adapter.test.js`

API behavior:
- GET lists at most 20 projects and filters by the authenticated Supabase user.
- POST creates/upserts projects with owner ID derived from the verified session, never trusted from client input.
- PATCH updates last-opened metadata and filters by both project ID and owner ID.
- DELETE filters by both project ID and owner ID.
- Domain input is normalized and private/invalid hostnames are rejected.
- The API keeps Supabase service credentials server-side; do not expose them in browser code.

### Frontend
Updated `src/src/SeoAnalyzer.jsx`:
- Adds authenticated project API calls.
- Loads the signed-in owner's projects from cloud storage.
- Routes create/open/delete actions through the API.
- Updates last-opened timestamps.
- Imports old `targetbud-seo-projects` localStorage records once, only if the first signed-in account has no cloud projects; then marks the local browser as claimed and removes the unscoped legacy key.
- Never imports the old browser project list into a different account after it has been claimed.
- Displays project sync status and errors.

Guest behavior remains local-only; cloud sync is for signed-in users.

## 4. Current Git history for this implementation

The following commits were created on `main` as part of the first project-sync slice:

- `274e2d5e4c27f2d4c99d0776894aecb405bf037a` — add authenticated SEO projects API.
- `fc9a605d34a97f568926f62b445d317e884e47b9` — add owner-isolated SQL migration file.
- `61c84f953aed90e8d77470718a5eaa18f2b5eb02` — add API tests.
- `8e12d8e83c007ada3c17effb310c073a5e742c8e` — route project API through Worker.
- `e7b2437a56d400cd0f3b27fddbd1d5ccd2908176` — add Worker route dispatch test.
- `64560ea6b9f00848ee398b0b061100eb2223bf0c` — add frontend cloud-load and one-time legacy-import logic.
- `19f4243dda0ae5bc50b7eef226134ceecabda2ae` — wire project create/open/delete UI actions.
- `08f046d5e1504a2b9d0bbe7ff1c2820d53b2c10e` — first attempt to fix the new API's port-validation syntax.
- `4d65c468ec9b90c4544471f00035cd3e0c8760a4` — simplify the invalid-port validation expression.

The application/API frontend source currently contains the above project-sync implementation. Confirm the precise latest commit from GitHub before the next edit.

## 5. Current build/test/deployment status — DO NOT ASSUME GREEN

Cloudflare build history:
- Earlier JSX fix build `6c787ef0-ed3a-4737-b0f9-54ae7cc30b36`: success and deployed.
- Project API builds for commits `64560ea` and `e7b2437` failed during Wrangler bundling because of an extra/misplaced parenthesis in `src/server/api/seo-projects.js`. The Vite frontend build itself had already succeeded.
- The syntax was simplified in commit `4d65c468ec9b90c4544471f00035cd3e0c8760a4`. A new Cloudflare build was queued:
  - Build ID: `45279b8d-9370-41b4-ba32-126e161781e9`.
  - Last observed state: `queued` (2026-12-17 17:54:31 UTC).
  - **Next action:** poll this exact build's status/logs. Do not claim success until the outcome is success and the deployment version is verified at 100% traffic.
- GitHub Actions for the earlier source commits reported failed workflow runs. Inspect the new run/checks for the latest commit. Previous expired job-log retrievals were unavailable, so do not guess about causes.
- No successful production release containing the new cloud project sync has been confirmed yet.

## 6. Immediate next actions — resume here

1. Poll Cloudflare build `45279b8d-9370-41b4-ba32-126e161781e9` and inspect the full logs. Fix any remaining build/bundle issues in the source, update this handoff, and allow a new build.
2. Run the SEO test suite from `src/package.json`: `npm run test:seo`. The script is `node --test api/*.test.js server/api/*.test.js worker/*.test.js`. If the connected environment cannot execute repository commands, rely on GitHub workflow results and state this limitation accurately.
3. Verify the Worker adapter routes `/api/seo-projects` to the new handler. A route smoke test without Supabase credentials should return the handler's explicit configuration/auth response rather than 404.
4. Verify the signed-in browser calls GET, POST, PATCH and DELETE on `/api/seo-projects`, then reload and confirm the project persists across reloads. Confirm the legacy localStorage import occurs once for the current signed-in account.
5. Test owner isolation: API reads/writes must use the authenticated session owner; a different user must not see, patch or delete the first user's project. Do not weaken RLS for test convenience.
6. Only after the Cloudflare build succeeds, verify:
   - Worker deployment has the new version at 100%.
   - Worker health, Insights route and public domain return HTTP 200.
   - Browser console has no page errors.
   - Existing `digisgrow.com` audit and Google mappings remain intact.
7. Update this file and the root README after every meaningful project-sync, database, test or deployment result.

## 7. Remaining product roadmap

1. Finish and verify account-owned Projects persistence.
2. Make the selected project the stable context for all independent SEO workspaces.
3. Implement Position Tracking end to end, with real SERP provider usage only after owner approval/configuration.
4. Separate Organic Research, Compare Domains and Keyword Gap into functional workflows.
5. Complete Keyword Overview and Keyword Magic Tool with clear source/usage accounting.
6. Complete Backlinks and Referring Domains with real data only; paid provider calls require approval.
7. Complete the on-page, technical SEO crawl, reporting and local SEO workflows, preserving current functionality.
8. AI visibility, brand mentions and citations need a trustworthy provider; keep them explicitly unavailable until one is configured.
9. Add automated tests for account isolation, per-project Google mappings, CRUD, project switching, data-source selection and reload behavior.

---

**Resume instruction for the next session:** Start with Cloudflare build `45279b8d-9370-41b4-ba32-126e161781e9`, inspect its latest state and logs, then continue the project CRUD test/deploy sequence above. Do not restart research or repeat the already verified Google API setup.

---

## TargetBud Vercel disconnection — 2026-12-17

- The Vercel project `targetbud-platform` (project ID `prj_msaRWqldUlKkvTxrfOxXN8wXSPgX`) was the TargetBud Vercel project linked to `hariaahil/targetbud`.
- Disconnected `hariaahil/targetbud` from that Vercel project via Project Settings → Git. Verified that the page states: `This Project is not connected to a Git repository`, and the Vercel Git deployment context no longer lists `targetbud-platform`.
- Removed these three domain attachments from the TargetBud Vercel project: `targetbud.com`, `seo.targetbud.com`, and `targetbud-seo-analyzer.vercel.app`. Verified that the project's domain list is empty. No Cloudflare DNS records were changed.
- Set the parked TargetBud Vercel project's Ignored Build Step command to exit 0 and disabled preview deployments as a safeguard against accidental re-use. This is redundant after the Git disconnect but intentionally prevents new builds if someone reconnects the project without first reviewing its settings.
- Verified the active Cloudflare Worker `targetbud1` still has the TargetBud custom domains `targetbud.com` and `seo.targetbud.com` (plus Insights) and that `https://insights.targetbud.com/` returns HTTP 200.
- **Do not disconnect or alter the separate Vercel project `site`**. It is a different SiteForge deployment on the same Git repository, with SiteForge subdomain attachments. The shared `src/vercel.json` contains SiteForge route rewrites; leave it in place until SiteForge is fully migrated off that Vercel project. It is not used by the TargetBud Cloudflare Worker deployment.
- TargetBud's production deployment path remains Cloudflare Workers / Static Assets only. Do not create a replacement Vercel project or reattach `targetbud-platform` to Git.


---

## Site Audit scoring and crawl accuracy — implementation slice

- Added a shared score model in `src/server/seo-scoring.js`: unique issue types, errors weighted above warnings, affected-page prevalence, and notices/unavailable measurements excluded from penalties. This is a transparent TargetBud formula, not a reproduction of Semrush's proprietary weights.
- Updated the Cloudflare Worker analyzer to classify optional metadata recommendations separately from technical warnings, remove the duplicate HTTP-status check from the technical stage, interpret Googlebot/wildcard robots rules, detect redirect chains, and inspect same-origin sitemap indexes recursively.
- Updated the deep audit to inspect sitemap indexes and URL sets, report sitemap coverage, and classify optional hreflang/pagination checks and unconfigured PageSpeed as notices or unavailable measurements.
- Updated the report UI to show error, warning, notice and not-measured counts and explain the TargetBud scoring method.
- Added Node tests for the scoring model and Worker robots/sitemap logic.
- Deployment and live production verification are pending for the commit that contains this slice.

- Follow-up QA correction: crawl coverage is now marked as not fully measured when sitemap URLs were not processed within the chosen page limit/depth; report shows discovered versus unprocessed sitemap URLs.

- Coverage accounting includes the homepage when it appears in a sitemap, so the unprocessed sitemap count excludes the already-fetched root URL.

- Site Audit navigation uses an 88px scroll offset for the sticky header so the URL analysis form remains visible when the menu is selected.

- JavaScript rendering uses Cloudflare Browser Run's one-page `content` Quick Action per audit. It is optional, reports before/after SEO fields, and records unavailable measurements without scoring penalties. Browser Run availability and usage quotas are account-level limits; do not claim all pages are JS-rendered.
