import { handleSeoApi } from "./seo-api.js";
import siteForgeAiHandler from "../server/api/siteforge-ai.js";

const MAIN_HOST = "targetbud.com";
// Both SEO subdomains serve the same SEO Analyzer entry point.
const SEO_HOSTS = new Set(["seo.targetbud.com", "insights.targetbud.com"]);
const SITEFORGE_HOSTS = new Set(["site.targetbud.com", "siteforge.targetbud.com"]);
const WORKERS_DEV_HOST = "targetbud1.thari6262.workers.dev";

function isAllowedHost(hostname) {
  return hostname === MAIN_HOST || hostname === "www.targetbud.com" ||
    SEO_HOSTS.has(hostname) || SITEFORGE_HOSTS.has(hostname) ||
    hostname === WORKERS_DEV_HOST;
}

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

function isDocumentNavigation(request) {
  return request.method === "GET" &&
    (request.headers.get("accept") || "").includes("text/html");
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
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(value) {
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
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const hostname = url.hostname.toLowerCase();
    if (!isAllowedHost(hostname)) return new Response("Unknown TargetBud host", { status: 404 });

    // Keep search-engine discovery on the canonical apex domain only.
    // Every TargetBud subdomain remains usable by people, but is excluded from crawling.
    if (url.pathname === "/robots.txt" && hostname !== MAIN_HOST) {
      return new Response("User-agent: *\\nDisallow: /\\n", {
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600", "x-robots-tag": "noindex, nofollow" }
      });
    }

    const isSiteForgeHost = SITEFORGE_HOSTS.has(hostname);

    if (url.pathname === "/health") {
      if (isSiteForgeHost) {
        return json({
          ok: true,
          service: "siteforge",
          runtime: "cloudflare-workers",
          assetsConfigured: Boolean(env.ASSETS),
          supabaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY),
          aiProviderConfigured: Boolean(env.OPENROUTER_API_KEY)
        });
      }
      const missing = [];
      if (!env.SUPABASE_SERVICE_ROLE_KEY) missing.push("SUPABASE_SERVICE_ROLE_KEY");
      if (!env.CRON_SECRET) missing.push("CRON_SECRET");
      if (!env.GOOGLE_OAUTH_CLIENT_SECRET) missing.push("GOOGLE_OAUTH_CLIENT_SECRET");
      if (!env.GOOGLE_TOKEN_ENCRYPTION_KEY) missing.push("GOOGLE_TOKEN_ENCRYPTION_KEY");
      return json({
        ok: true,
        ready: missing.length === 0,
        missingSecrets: missing,
        service: "targetbud-edge",
        release: "cloudflare-seo-worker"
      });
    }

    if (url.pathname === "/api/siteforge-ai") {
      if (!isSiteForgeHost) return json({ error: "Not found." }, 404);
      return handleSiteForgeAi(request, env);
    }

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      if (isSiteForgeHost) return json({ error: "SiteForge API route not found." }, 404);
      return handleSeoApi(request, env, ctx);
    }

    if (!env.ASSETS || typeof env.ASSETS.fetch !== "function") {
      return json({ error: "static_assets_binding_missing" }, 503);
    }

    // Cloudflare Static Assets applies clean-URL redirects for HTML files.
    // Never rewrite "/" to "/index.html" or "/seo-analyzer" to
    // "/seo-analyzer.html", or the redirect returns to the same path forever.
    const isSeoHost = SEO_HOSTS.has(hostname);
    const assetUrl = new URL(request.url);
    if (isDocumentNavigation(request) && isSeoHost && assetUrl.pathname === "/") {
      assetUrl.pathname = "/seo-analyzer";
    } else if (
      isDocumentNavigation(request) &&
      !isSeoHost &&
      assetUrl.pathname !== "/" &&
      !assetUrl.pathname.split("/").pop().includes(".")
    ) {
      // TargetBud and SiteForge are client-routed React apps. Serve the shared
      // entry HTML while the browser retains its original route and hostname.
      assetUrl.pathname = "/";
    }

    const assetRequest = new Request(assetUrl, request);
    const response = await env.ASSETS.fetch(assetRequest);
    const headers = new Headers(response.headers);
    headers.set("x-content-type-options", "nosniff");
    headers.set("referrer-policy", "strict-origin-when-cross-origin");
    if (isDocumentNavigation(request)) headers.set("cache-control", "no-cache");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  },

  async scheduled(controller, env, ctx) {
    if (!env.CRON_SECRET || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return;
    const headers = { authorization: "Bearer " + env.CRON_SECRET };
    let request = null;
    if (controller.cron === "*/5 * * * *") {
      request = new Request("https://seo.targetbud.com/api/seo-crawl-worker", {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: "{}"
      });
    } else if (controller.cron === "0 2 * * *") {
      request = new Request("https://seo.targetbud.com/api/seo-tracking", { headers });
    } else if (controller.cron === "0 3 * * *") {
      request = new Request("https://seo.targetbud.com/api/seo-report-delivery", { headers });
    }
    if (request) ctx.waitUntil(handleSeoApi(request, env, ctx));
  }
};
