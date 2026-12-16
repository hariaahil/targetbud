# TargetBud — Project Operating Instructions

This file is the source of truth for ongoing work on TargetBud. Read it before making changes, and update it when the user makes a durable product decision.

## 1. Product goal

Build **TargetBud Insights** as a useful, free Semrush-style SEO toolkit. The goal is a coherent product workflow, not a collection of disconnected SEO widgets or a landing page full of promotional copy.

The user expects the assistant to own the work end-to-end: inspect the current implementation, make sensible decisions, implement, test, deploy, and verify in the real browser. Do not repeatedly ask the user to decide routine implementation details.

## 2. Hosting and deployment — do not get this wrong

- Production app: `https://insights.targetbud.com/`
- Hosting/deployment: **Cloudflare Workers Builds**, Worker/script named `targetbud1`.
- GitHub repository: `hariaahil/targetbud`
- Production branch: `main`
- Cloudflare build root directory: `/src`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy --config wrangler.jsonc`
- Do not use Vercel as the deployment target. Do not report a Vercel build as a production deployment.
- After each change, verify the matching Cloudflare build commit and outcome. Then open the production URL in the browser and inspect a screenshot.

## 3. User's working preference

- The user wants end goals and working results, not repeated explanations of errors or implementation details.
- Make reasonable engineering and product decisions independently.
- Do not ask the user to repeat information already present in the repo, screenshots, or conversation.
- Do not claim completion until deployment and browser verification are both done.
- If a build is queued, running, or failed, continue checking and fixing it rather than saying the work is complete.
- Keep progress updates short. Report blockers only when user action is genuinely required.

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
