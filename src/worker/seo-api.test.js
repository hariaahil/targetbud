import test from "node:test";
import assert from "node:assert/strict";
import { handleSeoApi } from "./seo-api.js";

function env(allowed = true) {
  return { SEO_RATE_LIMITER: { async limit() { return { success: allowed }; } } };
}

test("page analyzer returns core SEO checks from a public HTML page", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(
    '<!doctype html><html lang="en"><head><title>Example Website Home</title><meta name="description" content="A useful description for a sample website that is long enough to be checked by the analyzer."><meta name="viewport" content="width=device-width"><meta property="og:title" content="Example"><link rel="canonical" href="https://example.com/"></head><body><h1>Welcome</h1><img src="/a.png" alt="Example"></body></html>',
    { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }
  ));
  const response = await handleSeoApi(new Request("https://seo.targetbud.com/api/analyze", {
    method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.1" },
    body: JSON.stringify({ url: "https://example.com/" })
  }), env());
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.page.title, "Example Website Home");
  assert.equal(data.page.h1Count, 1);
  assert.ok(data.checks.some(item => item.name === "Mobile viewport" && item.status === "good"));
});

test("private and non-domain URL targets are rejected before fetch", async t => {
  let called = false;
  t.mock.method(globalThis, "fetch", async () => { called = true; return new Response("no"); });
  const response = await handleSeoApi(new Request("https://seo.targetbud.com/api/analyze", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "http://127.0.0.1/admin" })
  }), env());
  assert.equal(response.status, 400);
  assert.equal(called, false);
});

test("redirects are checked and cannot point to a private or local host", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls += 1;
    return new Response(null, { status: 302, headers: { location: "http://localhost/admin" } });
  });
  const response = await handleSeoApi(new Request("https://seo.targetbud.com/api/analyze", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "https://example.com/" })
  }), env());
  assert.equal(response.status, 400);
  assert.equal(calls, 1);
});

test("API fails closed when the Cloudflare rate-limit binding is missing", async () => {
  const response = await handleSeoApi(new Request("https://seo.targetbud.com/api/analyze", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "https://example.com/" })
  }), {});
  assert.equal(response.status, 429);
});

test("API rejects requests over the configured rate limit", async () => {
  const response = await handleSeoApi(new Request("https://seo.targetbud.com/api/analyze", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "https://example.com/" })
  }), env(false));
  assert.equal(response.status, 429);
});

test("API enforces a streamed JSON request-body ceiling", async () => {
  const response = await handleSeoApi(new Request("https://seo.targetbud.com/api/analyze", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "https://example.com/", extra: "x".repeat(9000) })
  }), env());
  assert.equal(response.status, 413);
});

test("page analyzer reports HTML 404 status instead of rejecting the page", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(
    '<html><head><title>Not Found</title></head><body><h1>Not Found</h1></body></html>',
    { status: 404, headers: { "content-type": "text/html; charset=utf-8" } }
  ));
  const response = await handleSeoApi(new Request("https://seo.targetbud.com/api/analyze", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "https://example.com/missing" })
  }), env());
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.page.status, 404);
  assert.equal(data.checks.find(item => item.name === "Page HTTP status").status, "bad");
});

test("technical audit checks Googlebot robots rules and avoids duplicate HTTP status", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /blocked", { status: 200, headers: { "content-type": "text/plain" } });
    if (url.pathname === "/sitemap.xml") return new Response('<?xml version="1.0"?><urlset><url><loc>https://example.com/</loc></url></urlset>', { status: 200, headers: { "content-type": "application/xml" } });
    if (url.pathname === "/blocked") return new Response("not found", { status: 404, headers: { "content-type": "text/plain" } });
    return new Response('<html><head><title>Example Home</title></head><body><a href="/blocked">Blocked</a></body></html>', { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  });
  const response = await handleSeoApi(new Request("https://seo.targetbud.com/api/technical", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: "https://example.com/" })
  }), env());
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.checks.some(item => item.name === "Page HTTP status"), false);
  assert.equal(data.checks.find(item => item.name === "Robots directives").severity, "warning");
  assert.match(data.checks.find(item => item.name === "Robots directives").detail, /disallowed for Googlebot/i);
  assert.equal(data.sitemap.valid, true);
  assert.equal(data.sitemap.discoveredUrlCount, 1);
});


test("sitemap discovery API returns robots sources and deduplicated nested sitemap URLs", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    const routes = {
      "/robots.txt": new Response("User-agent: *\\nSitemap: https://example.com/sitemap-index.xml", { status: 200, headers: { "content-type": "text/plain" } }),
      "/sitemap.xml": new Response("not found", { status: 404 }),
      "/sitemap_index.xml": new Response("not found", { status: 404 }),
      "/sitemap-index.xml": new Response("<sitemapindex><sitemap><loc>https://example.com/pages.xml</loc></sitemap></sitemapindex>", { status: 200 }),
      "/pages.xml": new Response("<urlset><url><loc>https://example.com/a?utm_source=test#top</loc></url><url><loc>https://example.com/a</loc></url><url><loc>https://example.com/b</loc></url></urlset>", { status: 200 })
    };
    return routes[url.pathname] || new Response("not found", { status: 404 });
  });
  const response = await handleSeoApi(new Request("https://seo.targetbud.com/api/sitemap-discovery", {
    method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.4" },
    body: JSON.stringify({ domain: "example.com" })
  }), env());
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.totalUrls, 2);
  assert.deepEqual(data.urls, ["https://example.com/a", "https://example.com/b"]);
  assert.equal(data.robots.found, true);
  assert.equal(Object.hasOwn(data.robots, "rules"), false);
  assert.equal(data.sitemapSources.find(item => item.type === "index").url, "https://example.com/sitemap-index.xml");
});

test("sitemap discovery API rejects private targets before outbound fetch", async t => {
  let called = false;
  t.mock.method(globalThis, "fetch", async () => { called = true; return new Response(""); });
  const response = await handleSeoApi(new Request("https://seo.targetbud.com/api/sitemap-discovery", {
    method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.5" },
    body: JSON.stringify({ domain: "127.0.0.1" })
  }), env());
  assert.equal(response.status, 400);
  assert.equal(called, false);
});


test("single-page API rejects local and private hosts with trailing DNS dots", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; return new Response(""); });
  for (const url of ["http://localhost./", "https://127.0.0.1./"]) {
    const response = await handleSeoApi(new Request("https://targetbud.com/api/analyze", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ url })
    }), env());
    assert.equal(response.status, 400);
  }
  assert.equal(calls, 0);
});


test("single-page analyzer propagates request cancellation to the outbound fetch", async t => {
  let fetchSignal;
  t.mock.method(globalThis, "fetch", async (_input, options) => {
    fetchSignal = options.signal;
    if (fetchSignal.aborted) throw new DOMException("Aborted", "AbortError");
    return new Promise((_, reject) => fetchSignal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true }));
  });
  const controller = new AbortController();
  const request = new Request("https://targetbud.com/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "https://example.com/" }),
    signal: controller.signal
  });
  const pending = handleSeoApi(request, env());
  await new Promise(resolve => setImmediate(resolve));
  controller.abort();
  const response = await pending;
  assert.ok(fetchSignal?.aborted);
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /too long to respond/i);
});


test("single-page analyzer stops when its outbound request timeout fires", async t => {
  t.mock.method(AbortSignal, "timeout", () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("Timed out", "TimeoutError")), 5);
    return controller.signal;
  });
  t.mock.method(globalThis, "fetch", async (_input, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
  }));
  const response = await handleSeoApi(new Request("https://targetbud.com/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "https://example.com/" })
  }), env());
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /too long to respond/i);
});


test("single-page analyzer enforces its 1.5 MB HTML response limit", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(
    "<html><body>" + "x".repeat(1_500_001) + "</body></html>",
    { status: 200, headers: { "content-type": "text/html" } }
  ));
  const response = await handleSeoApi(new Request("https://targetbud.com/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "https://example.com/" })
  }), env());
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /analysis size limit/i);
});
