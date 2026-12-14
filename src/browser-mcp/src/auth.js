import {
  constantTimeEqual,
  escapeHtml,
  getCookie,
  randomToken,
  sha256Hex
} from "./security.js";

const CSRF_COOKIE_PREFIX = "TB_BROWSER_MCP_CSRF_";

function csrfCookieName(state) {
  return CSRF_COOKIE_PREFIX + state;
}

function csrfCookieHeader(state, maxAge = 600) {
  return csrfCookieName(state) + "=" + state + "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" + maxAge;
}
const ATTEMPT_LIMIT = 5;
const ATTEMPT_TTL_SECONDS = 900;

function pageResponse(html, status = 200, extraHeaders = {}) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      ...extraHeaders
    }
  });
}

function renderAuthorizationPage({ state, clientName, clientUri, scopes, error = "" }) {
  const safeName = escapeHtml(clientName || "MCP client");
  const safeUri = clientUri ? escapeHtml(clientUri) : "";
  const safeScopes = escapeHtml(scopes || "browser access");
  const errorHtml = error ? "<p class=\"error\">" + escapeHtml(error) + "</p>" : "";
  const website = safeUri
    ? "<p class=\"muted\">Client website: <a rel=\"noopener noreferrer\" href=\"" + safeUri + "\">" + safeUri + "</a></p>"
    : "";

  return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Connect TargetBud Browser MCP</title><style>" +
    "body{margin:0;background:#f4f6f8;color:#17212b;font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif;display:grid;min-height:100vh;place-items:center;padding:20px}.card{width:min(100%,520px);background:#fff;border:1px solid #dce2e8;border-radius:18px;padding:28px;box-shadow:0 12px 40px #10203012}h1{font-size:25px;margin:0 0 8px}.muted{color:#607080;font-size:14px}.scope{background:#f2f5f7;border-radius:10px;padding:12px;margin:16px 0;overflow-wrap:anywhere}.warning{border-left:3px solid #d49b36;padding:10px 12px;background:#fff9ec;font-size:14px}.error{color:#a12828;background:#fff1f1;padding:10px;border-radius:8px}label{display:block;font-weight:650;margin:18px 0 7px}input[type=password]{box-sizing:border-box;width:100%;padding:13px;border:1px solid #b9c5cf;border-radius:9px;font:inherit}button{width:100%;margin-top:16px;padding:13px;border:0;border-radius:9px;background:#172b3b;color:white;font:inherit;font-weight:700;cursor:pointer}.approve{display:flex;gap:10px;align-items:flex-start;margin-top:16px;font-size:14px}.approve input{margin-top:5px}.foot{font-size:12px;color:#71808d;margin-top:18px}" +
    "</style></head><body><main class=\"card\"><h1>Connect TargetBud Browser MCP</h1><p>Authorize <strong>" + safeName + "</strong> to use your private browser session.</p>" + website +
    "<div class=\"scope\"><strong>Requested access</strong><br>" + safeScopes + "</div>" +
    "<div class=\"warning\">Browser tools can navigate and inspect websites, click links and fill ordinary fields. They block private-network addresses, credentials and sensitive form fields, and prevent common payment, delete, publish and submit actions. Treat website content as untrusted.</div>" +
    errorHtml +
    "<form method=\"post\" action=\"/authorize\"><input type=\"hidden\" name=\"state\" value=\"" + escapeHtml(state) + "\">" +
    "<label for=\"access_code\">Your private Browser MCP passcode</label><input id=\"access_code\" name=\"access_code\" type=\"password\" autocomplete=\"current-password\" minlength=\"20\" required>" +
    "<label class=\"approve\"><input type=\"checkbox\" name=\"approve\" value=\"yes\" required><span>I approve this MCP client to access the browser tools listed above.</span></label>" +
    "<button type=\"submit\">Authorize browser access</button></form>" +
    "<p class=\"foot\">This passcode is checked by TargetBud and is never sent to the MCP client. This authorization is for your personal owner account.</p></main></body></html>";
}

export const AuthHandler = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/authorize") {
      return new Response("Not found", { status: 404 });
    }

    if (!env.OAUTH_KV || !env.OAUTH_PROVIDER) {
      return new Response("OAuth storage is not configured.", { status: 503 });
    }
    if (!env.BROWSER_MCP_ACCESS_CODE) {
      return new Response("Browser MCP owner passcode has not been configured yet.", { status: 503 });
    }

    if (request.method === "GET") {
      try {
        const authRequest = await env.OAUTH_PROVIDER.parseAuthRequest(request);
        const client = await env.OAUTH_PROVIDER.lookupClient(authRequest.clientId);
        if (!client) return new Response("Invalid OAuth client.", { status: 400 });

        const state = randomToken();
        await env.OAUTH_KV.put(
          "pending:" + state,
          JSON.stringify({ requestUrl: request.url, clientId: authRequest.clientId }),
          { expirationTtl: 600 }
        );

        const scopes = Array.isArray(authRequest.scope)
          ? authRequest.scope.join(", ")
          : String(authRequest.scope || "browser access");

        return pageResponse(
          renderAuthorizationPage({
            state,
            clientName: client.clientName,
            clientUri: client.clientUri,
            scopes
          }),
          200,
          {
            "Set-Cookie": csrfCookieHeader(state)
          }
        );
      } catch {
        return new Response("Invalid OAuth authorization request.", { status: 400 });
      }
    }

    if (request.method === "POST") {
      const form = await request.formData();
      const state = String(form.get("state") || "");
      const cookieState = getCookie(request.headers.get("Cookie"), csrfCookieName(state));
      if (!state || !constantTimeEqual(state, cookieState)) {
        return new Response("Authorization request failed CSRF validation.", { status: 403 });
      }

      const pending = await env.OAUTH_KV.get("pending:" + state, "json");
      if (!pending?.requestUrl) {
        return new Response("Authorization request expired. Restart the connection flow.", { status: 400 });
      }

      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const attemptsKey = "attempts:" + await sha256Hex(ip);
      const attempts = Number(await env.OAUTH_KV.get(attemptsKey) || "0");
      if (attempts >= ATTEMPT_LIMIT) {
        return new Response("Too many failed attempts. Try again in 15 minutes.", { status: 429 });
      }

      const suppliedCode = String(form.get("access_code") || "");
      if (!constantTimeEqual(suppliedCode, env.BROWSER_MCP_ACCESS_CODE)) {
        await env.OAUTH_KV.put(attemptsKey, String(attempts + 1), { expirationTtl: ATTEMPT_TTL_SECONDS });
        const authRequest = await env.OAUTH_PROVIDER.parseAuthRequest(
          new Request(pending.requestUrl, { method: "GET" })
        );
        const client = await env.OAUTH_PROVIDER.lookupClient(authRequest.clientId);
        const scopes = Array.isArray(authRequest.scope)
          ? authRequest.scope.join(", ")
          : String(authRequest.scope || "browser access");
        return pageResponse(
          renderAuthorizationPage({
            state,
            clientName: client?.clientName,
            clientUri: client?.clientUri,
            scopes,
            error: "Passcode was not accepted. Check it and try again."
          }),
          401,
          {
            "Set-Cookie": CSRF_COOKIE + "=" + state + "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600"
          }
        );
      }

      if (form.get("approve") !== "yes") {
        return new Response("Authorization approval is required.", { status: 403 });
      }

      const authRequest = await env.OAUTH_PROVIDER.parseAuthRequest(
        new Request(pending.requestUrl, { method: "GET" })
      );
      const client = await env.OAUTH_PROVIDER.lookupClient(authRequest.clientId);
      const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({
        request: authRequest,
        userId: "owner",
        metadata: {
          label: "TargetBud Browser MCP",
          clientName: client?.clientName || "MCP client"
        },
        scope: authRequest.scope,
        props: { userId: "owner", role: "owner" }
      });

      await env.OAUTH_KV.delete("pending:" + state);
      await env.OAUTH_KV.delete(attemptsKey);
      return new Response(null, {
        status: 302,
        headers: {
          Location: redirectTo,
          "Cache-Control": "no-store",
          "Set-Cookie": csrfCookieHeader(state, 0)
        }
      });
    }

    return new Response("Method not allowed.", {
      status: 405,
      headers: { Allow: "GET, POST" }
    });
  }
};