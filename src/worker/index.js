const MAIN_HOST = "targetbud.com";
const SEO_HOST = "seo.targetbud.com";
const WORKERS_DEV_HOST = "targetbud.thari6262.workers.dev";

function isAllowedHost(hostname) {
  return hostname === MAIN_HOST || hostname === "www.targetbud.com" || hostname === SEO_HOST ||
    hostname === WORKERS_DEV_HOST || /^[a-z0-9-]+-targetbud\\.thari6262\\.workers\\.dev$/.test(hostname);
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const hostname = url.hostname.toLowerCase();
    if (!isAllowedHost(hostname)) return new Response("Unknown TargetBud host", { status: 404 });

    if (url.pathname === "/health") {
      return json({ ok: true, service: "targetbud-edge", release: "cloudflare-host-router" });
    }

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      return json({
        error: "api_migration_incomplete",
        message: "The Cloudflare API migration is not complete. No legacy API handler is exposed through this Worker."
      }, 503);
    }

    if (!env.ASSETS || typeof env.ASSETS.fetch !== "function") {
      return json({ error: "static_assets_binding_missing" }, 503);
    }

    const isSeoHost = hostname === SEO_HOST;

    const assetUrl = new URL(request.url);
    if (isDocumentNavigation(request) && (assetUrl.pathname === "/" || !assetUrl.pathname.split("/").pop().includes("."))) {
      assetUrl.pathname = isSeoHost ? "/seo-analyzer.html" : "/index.html";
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
  }
};
