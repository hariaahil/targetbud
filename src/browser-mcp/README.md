# TargetBud Browser MCP

A public, cloud-hosted browser automation MCP service for TargetBud.

MCP endpoint: https://browsermcp.targetbud.com/mcp

## Connect

Add the endpoint to ChatGPT or another Streamable HTTP MCP client and choose **No authentication**. The service does not require OAuth, a bearer token, or an owner passcode.

## Tools

- `browser_navigate` — open a public HTTP or HTTPS website.
- `browser_snapshot` — read the current page and its interactive elements.
- `browser_add_domains` — allow additional public domains; resets the browser session and clears cookies.
- `browser_click` — click safe links and non-destructive controls.
- `browser_fill` — fill ordinary, non-sensitive fields.
- `browser_press` — use navigation keys; Enter is restricted to search inputs.
- `browser_screenshot` — capture the current tab.
- `browser_close` — close the current browser session.
- `browser_status` — inspect the current session state.
- `browser_usage` — inspect Browser Run capacity.
- `browser_agent_run` — run a bounded public research or QA task.

Live View is disabled on the public endpoint. Browser tools cannot enter passwords, email, phone, payment, OTP, token or secret fields; submit forms; make purchases; publish; delete; or send messages. They do not expose arbitrary JavaScript or raw CDP.

## Public access and session behavior

Anyone who knows the endpoint can call its tools. Anonymous browser sessions are partitioned best-effort by Cloudflare source IP and user agent; those values are not verified identities, and clients behind the same network or proxy may share a session. Do not use this endpoint for private browsing, enter sensitive information, or rely on it to isolate different people.

Only public HTTP and HTTPS destinations are allowed. Localhost, private IPv4/IPv6, link-local metadata endpoints and internal hostnames are blocked. A per-session public-domain allowlist and a Playwright request filter check navigation, redirects and subresources. Website content is treated as untrusted input by the autonomous agent.

## Capacity

Cloudflare Browser Run Free currently includes 10 browser minutes per day and up to 3 concurrent browser sessions. Sessions use a 60-second idle timeout by default. Workers AI includes 10,000 neurons per day at no charge. These are quotas; browser or agent actions may stop when a quota is reached.

## Deployment and checks

Cloudflare Workers Builds is connected to the `main` branch and deploys this Worker when files in this directory change. GitHub Actions runs the security tests, dependency audit and Wrangler dry-run validation.

Run locally:

```sh
npm install
npm test
npm run dry-run
```

Deploy manually:

```sh
npm run deploy
```
