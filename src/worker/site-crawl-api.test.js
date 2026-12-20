import test from "node:test";
import assert from "node:assert/strict";
import { handleSeoApi } from "./seo-api.js";

function env() {
  return { SEO_RATE_LIMITER: { async limit() { return { success: true }; } } };
}

test("site crawl API rejects private domains before outbound requests", async t => {
  let called = false;
  t.mock.method(globalThis, "fetch", async () => { called = true; return new Response(""); });
  const response = await handleSeoApi(new Request("https://targetbud.com/api/site-crawl", {
    method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.1" },
    body: JSON.stringify({ domain: "127.0.0.1" })
  }), env());
  assert.equal(response.status, 400);
  assert.equal(called, false);
});

test("site crawl API follows same-origin internal links discovered from the homepage", async t => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    requests.push(url.toString());
    if (url.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /private", { status: 200, headers: { "content-type": "text/plain" } });
    if (url.pathname === "/sitemap.xml") return new Response("<urlset><url><loc>https://example.com/about</loc></url></urlset>", { status: 200, headers: { "content-type": "application/xml" } });
    if (url.pathname === "/sitemap_index.xml" || url.pathname === "/sitemap-index.xml") return new Response("missing", { status: 404 });
    if (url.pathname === "/") return new Response('<html><head><title>Home</title></head><body><a href="/about">About</a></body></html>', { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });\n    if (url.pathname === "/about") return new Response('<html><head><title>About Example</title></head><body>About</body></html>', { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
    throw new Error("Unexpected request: " + url.toString());
  });
  const response = await handleSeoApi(new Request("https://targetbud.com/api/site-crawl", {
    method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.2" },
    body: JSON.stringify({ domain: "https://example.com/" })
  }), env());
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.domain, "example.com");
  assert.equal(data.summary.crawled, 1);
  assert.equal(data.pages[0].title, "About Example");
  assert.equal(requests.some(url => url.includes("targetbud.com")), false);
  assert.equal(requests.some(url => new URL(url).pathname === "/about"), true);
});
