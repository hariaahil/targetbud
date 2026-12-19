import { randomToken, sha256Hex, escapeHtml } from "./security.js";

const TOKEN_PREFIX = "tbt_test_";
const TOKEN_TTL_SECONDS = 3600;
const RATE_LIMIT = 3;
const RATE_WINDOW_SECONDS = 3600;

function htmlResponse(html, status = 200) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
    }
  });
}

export function renderHome() {
  return htmlResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TargetBud Browser MCP</title><style>
  *{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f4f7fa;color:#172b3b;font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}.card{width:min(100%,560px);padding:32px;background:white;border:1px solid #dce4eb;border-radius:20px;box-shadow:0 16px 48px #172b3b12}h1{font-size:26px;margin:0 0 8px}.muted{color:#617384}.button{width:100%;margin-top:20px;padding:14px;border:0;border-radius:10px;background:#172b3b;color:#fff;font:inherit;font-weight:700;cursor:pointer}.endpoint{padding:12px;background:#f2f5f8;border-radius:9px;overflow-wrap:anywhere;font-family:ui-monospace,monospace;font-size:14px}.note{font-size:13px;color:#617384;margin-top:18px}
  </style></head><body><main class="card"><h1>TargetBud Browser MCP</h1><p class="muted">Generate a temporary API key to connect an MCP client and test your private cloud browser session.</p><p class="endpoint">https://browsermcp.targetbud.com/mcp</p><form method="post" action="/test-token"><button class="button" type="submit">Generate Test API Key</button></form><p class="note">Each key works for one hour. Maximum 3 keys per IP per hour. The key is displayed only once; copy it and keep it private.</p></main></body></html>`);
}

function renderToken(token, expiresAt) {
  const expiry = new Date(expiresAt).toISOString();
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your TargetBud test key</title><style>
  *{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f4f7fa;color:#172b3b;font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}.card{width:min(100%,600px);padding:32px;background:white;border:1px solid #dce4eb;border-radius:20px;box-shadow:0 16px 48px #172b3b12}h1{font-size:25px;margin:0 0 8px}.muted{color:#617384}.key{width:100%;padding:13px;border:1px solid #cbd5de;border-radius:9px;font:14px ui-monospace,monospace}.button{margin-top:12px;padding:12px 16px;border:0;border-radius:9px;background:#172b3b;color:white;font:inherit;font-weight:700;cursor:pointer}.warn{margin-top:18px;padding:12px;background:#fff7e8;border-left:3px solid #d69b32;font-size:14px}.endpoint{padding:12px;background:#f2f5f8;border-radius:9px;overflow-wrap:anywhere;font:14px ui-monospace,monospace}
  </style></head><body><main class="card"><h1>Your test API key is ready</h1><p class="muted">Copy this key now. It will not be shown again.</p><input class="key" id="token" readonly value="${escapeHtml(token)}"><button class="button" id="copy" type="button">Copy API Key</button><p id="status" class="muted" aria-live="polite"></p><div class="warn">Expires: <strong>${escapeHtml(expiry)}</strong> (in one hour). Keep this key private.</div><p><strong>MCP endpoint</strong></p><p class="endpoint">https://browsermcp.targetbud.com/mcp</p><p class="muted">Configure your MCP client to send this header: <code>Authorization: Bearer &lt;your-key&gt;</code></p><p><a href="/">Generate another key</a></p></main><script>document.getElementById('copy').addEventListener('click',async()=>{const input=document.getElementById('token');try{await navigator.clipboard.writeText(input.value);document.getElementById('status').textContent='Copied to clipboard.'}catch{input.select();document.execCommand('copy');document.getElementById('status').textContent='Copy attempted. Please verify it was copied.'}});</script></body></html>`;
}

export async function handleTestTokenRequest(request, env) {
  if (request.method !== "POST") {
    return new Response("Method not allowed.", { status: 405, headers: { Allow: "POST" } });
  }
  if (!env.OAUTH_KV) return new Response("Token storage is not configured.", { status: 503 });

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const ipHash = await sha256Hex(ip);
  const rateKey = "test-token-rate:" + ipHash;
  const current = Number(await env.OAUTH_KV.get(rateKey) || "0");
  if (current >= RATE_LIMIT) {
    return htmlResponse("<!doctype html><html><body><h1>Rate limit reached</h1><p>You can generate up to 3 test keys per IP every hour. Please try again later.</p><p><a href='/'>Back</a></p></body></html>", 429);
  }

  await env.OAUTH_KV.put(rateKey, String(current + 1), { expirationTtl: RATE_WINDOW_SECONDS });

  const token = TOKEN_PREFIX + randomToken();
  const tokenHash = await sha256Hex(token);
  const userId = "test_" + randomToken();
  const expiresAt = Date.now() + TOKEN_TTL_SECONDS * 1000;
  await env.OAUTH_KV.put(
    "test-token:" + tokenHash,
    JSON.stringify({ userId, expiresAt }),
    { expirationTtl: TOKEN_TTL_SECONDS }
  );
  return htmlResponse(renderToken(token, expiresAt));
}

export async function resolveTestToken({ token, env }) {
  if (typeof token !== "string" || !token.startsWith(TOKEN_PREFIX) || !env.OAUTH_KV) return null;
  const tokenHash = await sha256Hex(token);
  const record = await env.OAUTH_KV.get("test-token:" + tokenHash, "json");
  if (!record || !record.userId || !Number.isFinite(record.expiresAt) || record.expiresAt <= Date.now()) return null;
  return {
    props: {
      userId: record.userId,
      role: "test",
      authType: "test-token",
      scopes: ["mcp:read", "mcp:write"]
    },
    audience: env.MCP_RESOURCE
  };
}
