const handlers = {
  "deep-audit": () => import("../server/api/deep-audit.js"),
  "seo-agency": () => import("../server/api/seo-agency.js"),
  "seo-backlink-monitor": () => import("../server/api/seo-backlink-monitor.js"),
  "seo-competitor-monitor": () => import("../server/api/seo-competitor-monitor.js"),
  "seo-crawl-jobs": () => import("../server/api/seo-crawl-jobs.js"),
  "seo-crawl-worker": () => import("../server/api/seo-crawl-worker.js"),
  "seo-enhancements": () => import("../server/api/seo-enhancements.js"),
  "seo-gbp": () => import("../server/api/seo-gbp.js"),
  "seo-google": () => import("../server/api/seo-google.js"),
  "seo-google-callback": () => import("../server/api/seo-google.js"),
  "seo-projects": () => import("../server/api/seo-projects.js"),
  "seo-keyword-discovery": () => import("../server/api/seo-keyword-discovery.js"),
  "seo-history": () => import("../server/api/seo-history.js"),
  "seo-report-delivery": () => import("../server/api/seo-report-delivery.js"),
  "seo-suite": () => import("../server/api/seo-suite.js"),
  "seo-tracking": () => import("../server/api/seo-tracking.js"),
  "serp": () => import("../server/api/serp.js")
};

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

async function readBody(request, maxBytes = 128_000) {
  if (["GET", "HEAD"].includes(request.method)) return undefined;
  const reader = request.body?.getReader();
  if (!reader) return undefined;
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return { tooLarge: true };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!size) return undefined;
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try { return JSON.parse(new TextDecoder().decode(bytes)); }
    catch { return { invalidJson: true }; }
  }
  return new TextDecoder().decode(bytes);
}

async function rateLimit(request, env, route) {
  if (!env.SEO_RATE_LIMITER) return false;
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const { success } = await env.SEO_RATE_LIMITER.limit({ key: ip + ":" + route });
  return success;
}

export async function handleLegacyApi(request, env, ctx) {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/api\/([a-z0-9-]+)$/);
  if (!match || !handlers[match[1]]) return json({ error: "API route not found." }, 404);
  if (!["GET", "POST", "PATCH", "DELETE"].includes(request.method)) {
    return json({ error: "Method not allowed." }, 405);
  }
  try {
    if (!await rateLimit(request, env, match[1])) {
      return json({ error: "Too many requests. Please wait and try again." }, 429);
    }
    const body = await readBody(request);
    if (body?.tooLarge) return json({ error: "Request body is too large." }, 413);
    if (body?.invalidJson) return json({ error: "Request body must be valid JSON." }, 400);

    const headers = Object.fromEntries([...request.headers].map(([key, value]) => [key.toLowerCase(), value]));
    const clientIp = request.headers.get("cf-connecting-ip") || "";
    if (clientIp && !headers["x-forwarded-for"]) headers["x-forwarded-for"] = clientIp;
    const req = {
      method: request.method,
      url: request.url,
      headers,
      body,
      query: Object.fromEntries(url.searchParams.entries()),
      socket: { remoteAddress: clientIp },
      cloudflareRateLimitApplied: true
    };

    let status = 200;
    let responseBody;
    let sent = false;
    const responseHeaders = new Headers({
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer"
    });
    const res = {
      status(code) { status = Number(code) || 200; return this; },
      setHeader(name, value) {
        if (Array.isArray(value)) responseHeaders.set(name, value.join(", "));
        else responseHeaders.set(name, String(value));
        return this;
      },
      getHeader(name) { return responseHeaders.get(name); },
      json(value) {
        responseHeaders.set("content-type", "application/json; charset=utf-8");
        responseBody = JSON.stringify(value);
        sent = true;
        return this;
      },
      send(value) {
        if (value instanceof Uint8Array || value instanceof ArrayBuffer) {
          responseBody = value;
          if (!responseHeaders.has("content-type")) responseHeaders.set("content-type", "application/octet-stream");
        } else if (typeof value === "object" && value !== null) {
          responseHeaders.set("content-type", "application/json; charset=utf-8");
          responseBody = JSON.stringify(value);
        } else {
          responseBody = String(value ?? "");
          if (!responseHeaders.has("content-type")) responseHeaders.set("content-type", "text/plain; charset=utf-8");
        }
        sent = true;
        return this;
      },
      end(value) {
        if (value !== undefined) this.send(value);
        else { responseBody = null; sent = true; }
        return this;
      },
      redirect(location) {
        status = 302;
        responseHeaders.set("location", String(location));
        responseBody = null;
        sent = true;
        return this;
      }
    };

    const module = await handlers[match[1]]();
    await module.default(req, res, env);
    if (!sent) responseBody = null;
    if (match[1] === "seo-crawl-jobs" && request.method === "POST" && status >= 200 && status < 300 &&
        env.CRON_SECRET && typeof ctx?.waitUntil === "function") {
      const workerRequest = new Request("https://insights.targetbud.com/api/seo-crawl-worker", {
        method: "POST",
        headers: { authorization: "Bearer " + env.CRON_SECRET, "content-type": "application/json" },
        body: "{}"
      });
      ctx.waitUntil(handleLegacyApi(workerRequest, env, ctx));
    }
    return new Response(responseBody, { status, headers: responseHeaders });
  } catch (error) {
    return json({ error: error?.message || "API request failed." }, 500);
  }
}
