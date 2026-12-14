# TargetBud Browser MCP

A separate, cloud-hosted browser automation service for TargetBud. It does not modify the existing TargetBud production Worker or SiteForge deployment.

## What it provides

- Playwright browser tools over Streamable HTTP MCP.
- A multi-step autonomous browser agent using Cloudflare Workers AI.
- A private, persistent browser session per authorized user.
- Short-lived Live View links for manual login, MFA and CAPTCHA handling.
- Browser usage and session status tools.

MCP endpoint: https://browsermcp.targetbud.com/mcp

Test-key page: https://browsermcp.targetbud.com/

Fallback Worker endpoint: https://targetbud-browser-mcp.thari6262.workers.dev/mcp

## Tools

- browser_navigate — open a public website.
- browser_snapshot — read the current page and its interactive elements.
- browser_add_domains — explicitly allow additional public domains; resets the session and clears cookies/login state.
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

The autonomous agent uses Cloudflare Workers AI; it does not need an OpenRouter key. ChatGPT custom MCP connections are subject to the current plan, workspace-role and administrator-permission requirements documented by OpenAI. Other MCP clients that support Streamable HTTP and OAuth can connect to this endpoint.

## Free-tier limits

Cloudflare Browser Run Free currently includes 10 browser minutes per day and up to 3 concurrent browser sessions. Sessions use a 60-second idle timeout by default; longer keep-alive settings consume more of the daily browser quota. Workers AI includes 10,000 neurons per day at no charge. These are quotas, not unlimited hosting. If a quota is reached, browser or agent actions may stop until the quota resets.

## ChatGPT OAuth compatibility

The Worker publishes OAuth 2.1 authorization-server metadata at
`/.well-known/oauth-authorization-server` and protected-resource metadata at both
`/.well-known/oauth-protected-resource` and the RFC 9728 resource-path location
`/.well-known/oauth-protected-resource/mcp`. The resource metadata identifies the exact
`https://browsermcp.targetbud.com/mcp` resource and its authorization-server issuer. The
Cloudflare OAuth provider advertises RFC 9207 issuer identification and supports authorization
code with PKCE S256, resource-bound access tokens, refresh tokens, CIMD and DCR. The provider
is pinned to v1.3.0 for last-good CIMD metadata fallback during transient upstream failures.
Protected browser tools advertise their OAuth scopes in MCP tool metadata.
The owner must approve the requested scopes on the TargetBud authorization page using the
private owner passcode. Never share that passcode with an MCP client.

For ChatGPT, add `https://browsermcp.targetbud.com/mcp` and select OAuth authentication.
When ChatGPT selects CIMD, its client ID is `https://chatgpt.com/oauth/client.json` and its
stable redirect URI is `https://chatgpt.com/connector_platform_oauth_redirect`. The OAuth
provider validates the client metadata document and redirect URI, returns the RFC 9207 `iss`
parameter, and binds issued tokens to the MCP resource. DCR remains available as a fallback
for clients that use dynamic registration. The generated one-hour test API key is for
Inspector/VS Code-style clients and is not a substitute for ChatGPT's OAuth linking flow.

## Security controls

- Temporary test-key authentication: generate a random bearer key from the home page; keys expire after one hour and are stored by SHA-256 hash only.
- Test-key generation is limited to 3 keys per source IP per hour (KV-backed best-effort throttling).
- OAuth 2.1 authorization remains available for clients using the standard authorization flow; that legacy owner flow still requires the owner passcode.
- Five failed OAuth passcode attempts per source IP per 15 minutes.
- Test keys map to unique user IDs, isolating each key's browser session.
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
- Adding domains resets the browser session and clears cookies and login state; add all needed public domains before manually signing in.

The browser request filter is defense in depth. It is not a substitute for a dedicated egress proxy against DNS rebinding or a future multi-tenant deployment. The OAuth passcode is intended for one owner account; do not share it. Temporary test keys are for short-lived development/testing only and should not be used as permanent credentials. KV-based per-IP rate limiting is approximate under simultaneous requests.

## Deployment

Cloudflare Workers Builds is connected to the targetbud repository's main branch and deploys this Worker when files in this directory change. The GitHub Actions workflow independently runs tests, dependency audit and Wrangler dry-run validation; no Cloudflare API token is stored in GitHub.

Temporary test keys do not require the owner passcode. The standard OAuth authorization flow still requires `BROWSER_MCP_ACCESS_CODE`; configure it only if you intend to use that flow. Do not paste the passcode into ChatGPT, GitHub, or the repository.

    npx wrangler secret put BROWSER_MCP_ACCESS_CODE --config wrangler.jsonc

For quick testing, open the test-key page, click **Generate Test API Key**, and configure your MCP client with the `/mcp` endpoint and `Authorization: Bearer <generated-key>`. The key is shown once and expires after one hour.

Run tests:

    npm install
    npm test
    npm run dry-run

Deploy:

    npm run deploy

Do not commit the owner passcode, its hash, Cloudflare API tokens, OAuth tokens or browser session IDs.
