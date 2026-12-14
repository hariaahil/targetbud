# TargetBud Browser MCP

A separate, cloud-hosted browser automation service for TargetBud. It does not modify the existing TargetBud production Worker or SiteForge deployment.

## What it provides

- Playwright browser tools over Streamable HTTP MCP.
- A multi-step autonomous browser agent using Cloudflare Workers AI.
- A private, persistent browser session per authorized user.
- Short-lived Live View links for manual login, MFA and CAPTCHA handling.
- Browser usage and session status tools.

MCP endpoint: https://targetbud-browser-mcp.thari6262.workers.dev/mcp

## Tools

- browser_navigate — open a public website.
- browser_snapshot — read the current page and its interactive elements.
- browser_click — click safe links and non-destructive controls.
- browser_fill — fill ordinary, non-sensitive fields.
- browser_press — use navigation keys; Enter is restricted to search inputs.
- browser_screenshot — capture the current tab.
- browser_live_view — open a private five-minute manual browser view.
- browser_close — close the browser and release the session slot.
- browser_status — inspect the current session state.
- browser_usage — inspect Browser Run capacity.
- browser_agent_run — autonomously research or QA a website with a bounded tool loop.

## Architecture

- Cloudflare Worker: MCP transport, OAuth authorization and tool routing.
- Cloudflare Durable Object: per-user browser session state and serialized Playwright actions.
- Cloudflare Browser Run: remote Chromium sessions.
- Cloudflare Workers AI: GLM-4.7-Flash for the autonomous browser agent.
- Cloudflare KV: OAuth state, pending authorization and failed-login throttling.

The autonomous agent uses Cloudflare Workers AI; it does not need an OpenRouter key. ChatGPT can also orchestrate the basic browser tools directly.

## Free-tier limits

Cloudflare Browser Run Free currently includes 10 browser minutes per day, up to 3 concurrent browser sessions, and a 60-second browser timeout. Workers AI includes 10,000 neurons per day at no charge. These are quotas, not unlimited hosting. If a quota is reached, browser or agent actions may stop until the quota resets.

## Security controls

- OAuth 2.1 authorization; the owner passcode is checked server-side and stored only as an encrypted Cloudflare Worker secret.
- Five failed passcode attempts per source IP per 15 minutes.
- A CSRF cookie and server-side pending authorization state.
- Browser sessions are isolated by authenticated user ID.
- Only HTTP and HTTPS destinations are accepted.
- Localhost, private IPv4, IPv6 literals, link-local metadata endpoints and internal hostnames are blocked.
- A per-session public-domain allowlist controls navigation and redirects; users or the agent must explicitly add additional domains.
- A Playwright request route checks every browser request, including redirects and subresources.
- Password, email, phone, payment, OTP, token and secret fields cannot be filled by MCP tools.
- Submit, login, payment, purchase, publish, delete, send, transfer, logout and settings-save controls are blocked.
- No arbitrary JavaScript or raw CDP execution is exposed.
- Website content is treated as untrusted input by the autonomous agent.
- Live View URLs are short-lived credentials and must not be shared.

The browser request filter is defense in depth. It is not a substitute for a dedicated egress proxy against DNS rebinding or a future multi-tenant deployment. The current OAuth passcode is intended for one owner account; do not share it.

## Deployment

The GitHub Actions workflow deploys this Worker separately when files in this directory change on main. It uses the existing production GitHub environment secrets for Cloudflare.

Required one-time Worker secret after first deployment:

- BROWSER_MCP_ACCESS_CODE — a strong random owner passcode (at least 32 random characters).

Set it with Wrangler from this directory, or add it in Cloudflare Dashboard → Workers & Pages → targetbud-browser-mcp → Settings → Variables and Secrets → Add secret. Do not paste the passcode into ChatGPT, GitHub, or the repository.

    npx wrangler secret put BROWSER_MCP_ACCESS_CODE --config wrangler.jsonc

Run tests:

    npm install
    npm test
    npm run dry-run

Deploy:

    npm run deploy

Do not commit the owner passcode, its hash, Cloudflare API tokens, OAuth tokens or browser session IDs.