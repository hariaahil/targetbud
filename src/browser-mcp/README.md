# TargetBud Browser MCP

Cloudflare-hosted browser automation MCP service.

- Stable MCP endpoint: https://browsermcp.targetbud.com/mcp
- Health endpoint: https://browsermcp.targetbud.com/health
- Runtime control plane: Cloudflare Worker + Durable Objects
- Browser execution: configured private Playwright runtime
- Agent model: Cloudflare Workers AI

## Available MCP tools

- `browser_navigate` — open a public HTTP or HTTPS website.
- `browser_snapshot` — inspect title, URL, visible text and interactive elements.
- `browser_add_domains` — allow additional public domains for the current session.
- `browser_click` — click permitted non-destructive controls.
- `browser_fill` — fill ordinary, non-sensitive fields.
- `browser_press` — use navigation keys; Enter is restricted to search inputs.
- `browser_screenshot` — capture the current tab.
- `browser_close` — close the current browser session.
- `browser_status` — inspect session state.
- `browser_usage` — inspect runtime capacity.
- `browser_agent_run` — run a bounded autonomous public research or QA task.

## Identity and session isolation

The public endpoint remains no-OAuth for compatibility. Anonymous requests are assigned a Durable Object identity derived from a SHA-256 fingerprint of Cloudflare's source-IP header and the user-agent. This prevents the previous single global `owner` session from being shared by every caller, but it is **best-effort partitioning, not authentication**: clients sharing the same egress IP and user-agent may share a session, and those headers are not a verified account identity.

Do not use this no-auth endpoint for sensitive browsing. A production multi-tenant launch should bind sessions to verified TargetBud account identities or signed per-client credentials before advertising strong isolation.

## Safety boundaries

Only public HTTP and HTTPS destinations are accepted. Localhost, private IPv4/IPv6 literals, link-local metadata endpoints and internal hostnames are blocked. Website content is untrusted input to the autonomous agent. Password, email, phone, payment, OTP and secret fields are blocked; destructive actions and form submissions are restricted. The agent must stop when a task requires a blocked action.

## Runtime configuration

The Worker expects the private runtime URL and the following Worker secrets to be configured:

- `TARGETBUD_BROWSER_TOKEN`
- `TARGETBUD_IDENTITY_SECRET`

The private runtime must be reachable only through the Cloudflare Tunnel/private network and must validate the Worker-signed request. Never expose its control port publicly.

## Development and validation

From `src/browser-mcp`:

```sh
npm install
npm test
npm run dry-run
```

The automated tests cover public URL validation, domain allowlisting, sensitive-field detection and destructive-click detection.

## V2 status

This branch adds best-effort anonymous session partitioning and security regression tests without changing the production Worker or its public endpoint. Live interactive viewing, human handoff and a fully verified TargetBud account identity still require implementation and end-to-end validation before a V2 production release.
