import test from "node:test";
import assert from "node:assert/strict";
import { crawlTargetBud } from "./site-crawl.js";

test("crawl is restricted to canonical targetbud.com before making requests", async t => {
  let called = false;
  t.mock.method(globalThis, "fetch", async () => { called = true; return new Response(""); });
  await assert.rejects(() => crawlTargetBud("https://insights.targetbud.com/"), /Only canonical/);
  assert.equal(called, false);
});

test("crawl follows same-origin sitemap and links while respecting robots rules", async t => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    requests.push(url.toString());
    if (url.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /private", { status: 200, headers: { "content-type": "text/plain" } });
    if (url.pathname === "/sitemap.xml") return new Response("<urlset><url><loc>https://targetbud.com/</loc></url><url><loc>https://targetbud.com/about</loc></url><url><loc>https://targetbud.com/private</loc></url><url><loc>https://insights.targetbud.com/</loc></url></urlset>", { status: 200, headers: { "content-type": "application/xml" } });
    if (url.pathname === "/sitemap_index.xml" || url.pathname === "/sitemap-index.xml") return new Response("missing", { status: 404 });
    if (url.pathname === "/") return new Response('<html><head><title>TargetBud Home</title><link rel="canonical" href="https://targetbud.com/"></head><body><a href="/about">About</a><a href="https://insights.targetbud.com/">Insights</a><a href="/private">Private</a></body></html>', { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
    if (url.pathname === "/about") return new Response('<html><head><title>About TargetBud</title><link rel="canonical" href="https://targetbud.com/"></head><body>About</body></html>', { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
    return new Response("missing", { status: 404 });
  });
  const result = await crawlTargetBud("https://targetbud.com/");
  assert.equal(result.domain, "targetbud.com");
  assert.equal(result.summary.crawled, 2);
  assert.equal(result.summary.blocked, 1);
  assert.equal(result.summary.duplicates, 1);
  assert.equal(result.pages.find(page => page.url === "https://targetbud.com/private").state, "blocked");
  assert.equal(requests.some(url => url.includes("insights.targetbud.com")), false);
});
