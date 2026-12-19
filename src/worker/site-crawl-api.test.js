import test from "node:test";
import assert from "node:assert/strict";
import { handleSeoApi } from "./seo-api.js";

function env() {
  return { SEO_RATE_LIMITER: { async limit() { return { success: true }; } } };
}

test("site crawl API rejects TargetBud subdomains before outbound requests", async t => {
  let called = false;
  t.mock.method(globalThis, "fetch", async () => { called = true; return new Response(""); });
  const response = await handleSeoApi(new Request("https://targetbud.com/api/site-crawl", {
    method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.1" },
    body: JSON.stringify({ url: "https://insights.targetbud.com/" })
  }), env());
  assert.equal(response.status, 400);
  assert.equal(called, false);
});

test("site crawl API runs only the canonical targetbud.com origin", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /private", { status: 200, headers: { "content-type": "text/plain" } });
    if (url.pathname === "/sitemap.xml") return new Response("<urlset><url><loc>https://targetbud.com/</loc></url></urlset>", { status: 200, headers: { "content-type": "application/xml" } });
    if (url.pathname === "/sitemap_index.xml" || url.pathname === "/sitemap-index.xml") return new Response("missing", { status: 404 });
    return new Response('<html><head><title>TargetBud Home</title></head><body></body></html>', { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  });
  const response = await handleSeoApi(new Request("https://targetbud.com/api/site-crawl", {
    method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "192.0.2.2" },
    body: JSON.stringify({ url: "https://targetbud.com/" })
  }), env());
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.domain, "targetbud.com");
  assert.equal(data.summary.crawled, 1);
  assert.equal(data.pages[0].title, "TargetBud Home");
});
