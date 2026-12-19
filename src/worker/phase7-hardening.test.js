import test from "node:test";
import assert from "node:assert/strict";
import { handleSeoApi } from "./seo-api.js";
import { handleLegacyApi } from "./legacy-adapter.js";
import { discoverSitemap } from "./sitemap-discovery.js";
import { crawlTargetBud } from "./site-crawl.js";

test("SEO API fails closed when the Cloudflare rate-limit binding is missing", async () => {
  const request = new Request("https://seo.targetbud.com/api/sitemap-discovery", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ domain: "example.com" })
  });
  const response = await handleSeoApi(request, {}, {});
  assert.equal(response.status, 429);
  assert.match((await response.json()).error, /Too many requests/i);
});

test("legacy authenticated APIs fail closed when the Cloudflare rate-limit binding is missing", async () => {
  const response = await handleLegacyApi(
    new Request("https://insights.targetbud.com/api/seo-projects"),
    {}
  );
  assert.equal(response.status, 429);
  assert.match((await response.json()).error, /Too many requests/i);
});

test("rate-limit decisions are scoped by client IP and API route", async () => {
  const keys = [];
  const request = new Request("https://seo.targetbud.com/api/sitemap-discovery", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cf-connecting-ip": "198.51.100.42"
    },
    body: JSON.stringify({ domain: "example.com" })
  });
  const response = await handleSeoApi(request, {
    SEO_RATE_LIMITER: {
      async limit({ key }) {
        keys.push(key);
        return { success: false };
      }
    }
  }, {});
  assert.equal(response.status, 429);
  assert.deepEqual(keys, ["198.51.100.42:/api/sitemap-discovery"]);
});

test("large sitemap documents stop at the 10,000 URL safety ceiling", async t => {
  const locations = Array.from(
    { length: 10_250 },
    (_, index) => "<url><loc>https://example.com/page/" + index + "</loc></url>"
  ).join("");
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("Not found", { status: 404 });
    if (url.pathname === "/sitemap.xml") {
      return new Response("<urlset>" + locations + "</urlset>", {
        status: 200,
        headers: { "content-type": "application/xml" }
      });
    }
    return new Response("Not found", { status: 404 });
  });

  const result = await discoverSitemap("https://example.com");
  assert.equal(result.totalUrls, 10_000);
  assert.equal(result.limits.maxUrls, 10_000);
  assert.equal(result.limits.truncated, true);
  assert.ok(result.errors.some(error => /safety limit/i.test(error.message)));
});

test("large sitemap indexes stop after 50 documents", async t => {
  const children = Array.from(
    { length: 51 },
    (_, index) => "<sitemap><loc>https://example.com/maps/" + index + ".xml</loc></sitemap>"
  ).join("");
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("Not found", { status: 404 });
    if (url.pathname === "/sitemap.xml") {
      return new Response("<sitemapindex>" + children + "</sitemapindex>", {
        status: 200,
        headers: { "content-type": "application/xml" }
      });
    }
    const child = url.pathname.match(/^\/maps\/(\d+)\.xml$/);
    if (child) {
      return new Response(
        "<urlset><url><loc>https://example.com/page/" + child[1] + "</loc></url></urlset>",
        { status: 200, headers: { "content-type": "application/xml" } }
      );
    }
    return new Response("Not found", { status: 404 });
  });

  const result = await discoverSitemap("https://example.com");
  assert.equal(result.sitemapSources.length, 50);
  assert.equal(result.limits.maxDocuments, 50);
  assert.equal(result.limits.truncated, true);
});

test("full-site crawl caps work at 100 pages and three concurrent fetches", async t => {
  const locations = Array.from(
    { length: 150 },
    (_, index) => "<url><loc>https://targetbud.com/page/" + index + "</loc></url>"
  ).join("");
  let activePages = 0;
  let maxConcurrentPages = 0;

  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") {
      return new Response("User-agent: *\nAllow: /", {
        status: 200,
        headers: { "content-type": "text/plain" }
      });
    }
    if (url.pathname === "/sitemap.xml") {
      return new Response("<urlset>" + locations + "</urlset>", {
        status: 200,
        headers: { "content-type": "application/xml" }
      });
    }
    if (url.pathname === "/" || url.pathname.startsWith("/page/")) {
      activePages += 1;
      maxConcurrentPages = Math.max(maxConcurrentPages, activePages);
      await new Promise(resolve => setTimeout(resolve, 1));
      activePages -= 1;
      return new Response("<html><head><title>TargetBud test page</title></head><body></body></html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" }
      });
    }
    return new Response("Not found", { status: 404 });
  });

  const result = await crawlTargetBud("https://targetbud.com/");
  assert.equal(result.summary.crawled, 100);
  assert.equal(result.summary.limit, 100);
  assert.equal(result.summary.discovered, 151);
  assert.equal(result.summary.truncated, true);
  assert.ok(maxConcurrentPages <= 3);
  assert.ok(maxConcurrentPages > 1);
});
