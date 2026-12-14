import siteForgeAiHandler from "../server/api/siteforge-ai.js";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

async function handleSiteForgeAi(request, env) {
  const headers = Object.fromEntries(request.headers.entries());
  let body = {};
  if (request.method !== "GET" && request.method !== "HEAD") {
    try {
      body = await request.json();
    } catch {
      return json({ error: "Request body must be valid JSON." }, 400);
    }
  }

  let statusCode = 200;
  let responseBody = {};
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(value) {
      responseBody = value;
      return json(value, statusCode);
    }
  };

  return siteForgeAiHandler({
    method: request.method,
    headers,
    body,
    url: request.url
  }, response, env);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return json({
        ok: true,
        service: "siteforge",
        runtime: "cloudflare-workers",
        assetsConfigured: Boolean(env.ASSETS),
        supabaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
        aiProviderConfigured: Boolean(env.OPENROUTER_API_KEY)
      });
    }

    if (url.pathname === "/api/siteforge-ai") {
      return handleSiteForgeAi(request, env);
    }

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      return json({ error: "SiteForge API route not found." }, 404);
    }

    if (!env.ASSETS || typeof env.ASSETS.fetch !== "function") {
      return json({ error: "SiteForge static assets are not configured." }, 503);
    }

    let assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status === 404 && request.method === "GET" &&
        (request.headers.get("accept") || "").includes("text/html")) {
      const fallback = new URL(request.url);
      fallback.pathname = "/index.html";
      assetResponse = await env.ASSETS.fetch(new Request(fallback, request));
    }

    const headers = new Headers(assetResponse.headers);
    headers.set("x-content-type-options", "nosniff");
    headers.set("referrer-policy", "strict-origin-when-cross-origin");
    if ((request.headers.get("accept") || "").includes("text/html")) {
      headers.set("cache-control", "no-cache");
    }
    return new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers
    });
  }
};
