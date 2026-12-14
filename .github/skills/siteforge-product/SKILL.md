---
name: siteforge-product
description: Product vision, implementation rules, and end-to-end workflow for building SiteForge, TargetBud's prompt-first AI website builder.
---

# SiteForge Product Skill

## 1. Mission

Build **SiteForge**, a new prompt-first AI website-building product at **https://site.targetbud.com/**, as a product from TargetBud.

The goal is not to preserve, repair, modernize, or imitate the current/legacy SiteForge UI. Build the product experience from the agreed product vision in this skill. Existing repository code and infrastructure are implementation resources only: reuse a component or service only after verifying that it supports the new product requirements.

SiteForge is not a replacement for TargetBud's main digital-marketing platform. Keep the products and their deployments isolated.

## 2. Product promise

A user should be able to describe a website in ordinary language and have SiteForge help create a complete, editable website—not merely copy, a wireframe, or a single section.

The core experience is:

1. Sign in or create an account.
2. Create a project by describing the website they want. Templates are optional and must never be a prerequisite.
3. SiteForge generates a complete website draft, including useful pages, sections, content, responsive design, and SEO foundations.
4. Show a live preview alongside the conversation.
5. Let the user refine the draft through chat.
6. Present proposed changes for review.
7. Apply changes only after the user approves them.
8. Keep the project, conversation, progress, and preview available across refreshes and future sessions.
9. Keep publishing as a separate, deliberate action. Never publish automatically.

The interface should be polished, calm, intuitive for non-technical users, responsive on mobile and desktop, and focused on the user's website rather than implementation details.

## 3. Non-negotiable AI and cost policy

- Use **eligible free inference providers/models only**.
- Never call a paid model or paid endpoint, even as a fallback.
- Never silently incur usage charges.
- Do not ask users to provide their own model API keys.
- Verify the actual inference route, provider terms, model eligibility, and pricing—not just a model name or a `:free` suffix.
- Discover and maintain multiple eligible providers where possible. Route tasks to suitable providers for website generation, frontend design, coding, content, and debugging.
- On rate limits or transient failures, retry another verified free provider using bounded retries/backoff.
- Carry forward the relevant user prompt, project specification, conversation history, generated state, and pending changes when switching providers.
- Make provider/model attribution and free-only status clear in the product.
- If every eligible free provider is unavailable, preserve the user's prompt and project state, explain the temporary limitation, and allow the user to retry later. Do not pretend the request succeeded or promise unlimited free inference.
- Do not add paid fallback, billing, user API-key settings, or a hidden metered route.

## 4. Product capabilities

### Projects and persistence
- Support multiple independent websites per user/workspace.
- Enforce tenant and project isolation in every database query and mutation.
- Persist project details, pages, sections, SEO metadata, conversation messages, summaries, context state, provider/model metadata, and pending proposals.
- Restore the user's project and conversation after refresh, sign-in, or a new chat.
- Keep context handoffs complete when continuing in another chat or switching providers.
- Use recoverable state and clear errors; do not lose prompts or generated work on failures.

### Website generation and editing
- Generate complete, coherent website drafts with appropriate page structure and sections.
- Support business and informational websites as well as storefront-style projects where the underlying product scope supports them.
- Treat templates as optional starting points, not the primary creation flow.
- Support chat-based edits to copy, layout, sections, style, page structure, and SEO.
- Keep a clear distinction between proposed changes, applied draft changes, and published changes.
- Never overwrite or delete existing content without explicit review and approval.
- Use safe, validated structured changes rather than executing arbitrary model-generated code in the user's browser or production environment.

### Preview and SEO
- Provide a live preview that reflects the current saved draft and proposed changes clearly.
- Provide desktop and mobile preview modes.
- Include SEO foundations: page title, meta description, canonical handling where appropriate, headings, image alt text, and relevant structured metadata when supported.
- Validate generated SEO fields and prevent accidental empty or duplicate metadata where feasible.
- Preview is not publication. A preview must never imply that a site is live.

### Accessibility, quality, and trust
- Responsive layouts and accessible controls, labels, keyboard focus, contrast, and semantic structure.
- Clear loading, empty, error, retry, and success states.
- No fake controls, dead-end buttons, placeholder functionality presented as complete, or misleading success messages.
- Do not expose secrets, provider credentials, service-role keys, or private tenant data in client code or logs.

## 5. Repository and deployment boundaries

Repository: `hariaahil/targetbud`

- Production branch: `main` (user-directed for the current SiteForge implementation workflow).
- Development branch: `feature/site` (use for development work when the user asks for it or when the agreed branch workflow changes).
- Product hostname: `site.targetbud.com`.
- Dedicated Cloudflare Worker: `targetbud-siteforge`.
- Dedicated Worker config: `src/wrangler.siteforge.jsonc`.
- Worker entry: `src/worker/siteforge.js`.
- SiteForge frontend currently enters through `src/targetbud-entry.jsx`; keep host-based routing isolated and verify the actual entry path before changing it.
- Existing Supabase auth and data infrastructure may be reused only with verified tenant isolation and least-privilege access.

### Strict isolation rules
- Do not modify or disrupt `targetbud.com`, `www.targetbud.com`, `seo.targetbud.com`, or other TargetBud domains.
- Do not modify the shared `targetbud1` Worker configuration or its deployment as part of SiteForge work.
- Do not change unrelated product code, DNS, domain associations, production routing, secrets, Supabase production schema/data, or other projects without explicit user approval.
- Do not use the legacy Vercel deployment as the target architecture. SiteForge's intended hosting path is its dedicated Cloudflare Worker.
- Build and test locally or in an isolated preview first. A production cutover, DNS change, or live deployment requires separate explicit approval.
- Cloudflare credentials are not required for code implementation, repository changes, local builds, or tests. They are needed only for an actual authenticated Cloudflare deployment when the selected deployment workflow requires them.

## 6. Implementation workflow

Follow this sequence for every meaningful task.

### Step A — Understand before changing
1. Read this skill and the current repository instructions.
2. Inspect the relevant files on the target branch and check recent commits.
3. Identify the actual app entry point, routing, database schema usage, auth flow, API contracts, and existing tests.
4. Read the relevant migrations, policies, and tests before changing data access.
5. Write down the user-visible outcome and acceptance criteria.
6. Identify which files and services are in scope. Do not infer that a legacy implementation is the desired product.

### Step B — Plan the smallest complete implementation
1. Break the work into independently verifiable changes.
2. Prefer isolated SiteForge modules and the dedicated Worker.
3. Reuse existing services only after checking that they satisfy the product promise and security rules.
4. Preserve unrelated TargetBud behavior.
5. Do not introduce paid services or new recurring costs.

### Step C — Implement
1. Build the prompt-first workflow and project experience before optional template browsing.
2. Use typed/validated request and response contracts for AI proposals.
3. Store conversations and project checkpoints so a provider switch or refresh can resume safely.
4. Treat AI output as untrusted input. Validate schema, allowed page/section types, field lengths, URLs, and styles server-side.
5. Apply database mutations only after explicit user approval, with tenant/project filters on every write.
6. Keep publishing separate from AI generation and draft application.
7. Provide clear user-facing errors and safe retry behavior.

### Step D — Verify
Run the relevant tests and builds; do not claim a check passed unless it was actually run.

Minimum checks for a SiteForge frontend/Worker change:
- `npm test -- --run` only if the project actually defines that script; otherwise use the repository's declared test command.
- `npm run test:siteforge`
- `npm run build:siteforge`
- Check the dedicated Worker configuration and asset paths.
- Test host routing for `site.targetbud.com` and the dedicated Worker preview host.
- Test API health, authentication failures, malformed requests, unknown API routes, and static asset/SPA fallback.
- Test mobile and desktop layouts.
- Test sign-in, project creation, multi-project switching, conversation restoration, provider failure/retry, proposal review, draft application, and no-auto-publish behavior when the affected feature exists.
- Check browser console and network errors in preview.
- Check that unrelated TargetBud routes and domains remain untouched.

If a check cannot run, say exactly which check was not run and why. Never invent test output, browser QA, deployment status, or provider availability.

### Step E — Preview and release
1. Use the dedicated SiteForge Cloudflare Worker preview path.
2. Verify the preview independently from the production hostname.
3. Report the commit, changed files, checks run, checks not run, and known limitations.
4. Do not deploy to production, change DNS, or cut over `site.targetbud.com` without the user's separate approval.
5. After approval, deploy only the dedicated `targetbud-siteforge` Worker and verify the requested hostname. Do not touch other domains or Workers.

## 7. Definition of done

A feature is not complete merely because a page renders. It is complete when:

- It advances the prompt-first website-builder product vision.
- The primary user flow works end to end.
- Data is persisted and isolated correctly.
- AI behavior obeys the strict free-only policy.
- The user can see and review generated changes before they are applied.
- No action publishes a site without explicit user action.
- Responsive and accessible states are implemented.
- Relevant tests/builds pass, or limitations are explicitly documented.
- No unrelated TargetBud products, domains, Workers, or data have been changed.
- The work is previewed and reported without implying production release.

## 8. Communication rules

- Be direct and implementation-oriented. Do not repeatedly ask the user to restate requirements already captured here.
- If a decision is genuinely blocking, ask one concise question.
- Distinguish implemented, tested, previewed, and deployed states.
- State risks and incomplete items plainly.
- Do not call the legacy UI the target or treat its limitations as product requirements.
- When the user says “next”, continue with the next logical implementation step in the agreed SiteForge workflow; do not restart discovery or repeat the plan.

## 9. Current known implementation context (verify before relying on it)

The repository has previously contained:
- A dedicated SiteForge Worker entry and Wrangler config.
- A legacy SiteForge React app and AI chat component.
- A SiteForge AI endpoint using OpenRouter free-model discovery.
- Supabase-backed tenant, store, page, section, and AI conversation data.
- A host-routing module and SiteForge-specific tests.

These are historical observations, not guarantees about the current branch. Re-fetch and verify files before editing. The legacy UI is not the product design target. The existing single-provider OpenRouter implementation does not by itself satisfy the multi-provider free-only requirement.
