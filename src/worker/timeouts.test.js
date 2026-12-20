import test from "node:test";
import assert from "node:assert/strict";
import { discoverSitemap } from "./sitemap-discovery.js";
import { crawlTargetBud } from "./site-crawl.js";
import { handleSeoApi } from "./seo-api.js";

function env() {
  return { SEO_RATE_LIMITER: { async limit() { return { success: true }; } } };
}

function shortTimeoutSignal() {
  const controller = new AbortController();
  setTimeout(() => controller.abort(new DOMException("Timed out", "TimeoutError")), 5);
  return controller.signal;
}

test("sitemap, crawler and single-page fetches enforce their request timeouts", async t => {
  // Sitemap discovery timeout: robots.txt stalls, so no sitemap document is requested.
  t.mock.method(AbortSignal, "timeout", shortTimeoutSignal);
  const sitemapRequests = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    sitemapRequests.push(new URL(String(input)).pathname);
    return new Promise((resolve, reject) => options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true }));
  });
  const sitemap = await discoverSitemap("example.com");
  assert.deepEqual(sitemapRequests, ["/robots.txt"]);
  assert.ok(sitemap.errors.some(error => /Timed out/i.test(error.message)));
  assert.equal(sitemap.sitemapSources.length, 0);
  t.mock.restoreAll();

  // Website page timeout: robots and the three standard sitemap probes return quickly;
  // the homepage request then receives the short timeout signal.
  const originalTimeout = AbortSignal.timeout.bind(AbortSignal);
  let timeoutCalls = 0;
  t.mock.method(AbortSignal, "timeout", milliseconds => {
    timeoutCalls++;
    return timeoutCalls <= 4 ? originalTimeout(milliseconds) : shortTimeoutSignal();
  });
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const path = new URL(String(input)).pathname;
    if (path === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"].includes(path)) return new Response("missing", { status: 404 });
    if (path === "/") return new Promise((resolve, reject) => options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true }));
    throw new Error("Unexpected request: " + path);
  });
  const crawl = await crawlTargetBud("example.com");
  assert.equal(crawl.summary.failed, 1);
  assert.match(crawl.pages[0].error, /Timed out/i);
  t.mock.restoreAll();

  // Single-page analyzer timeout.
  t.mock.method(AbortSignal, "timeout", shortTimeoutSignal);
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
  t.mock.restoreAll();
});
