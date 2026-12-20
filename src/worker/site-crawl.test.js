import test from "node:test";
import assert from "node:assert/strict";
import { crawlTargetBud } from "./site-crawl.js";

test("crawl uses only URLs from nested same-origin sitemaps and skips Googlebot-disallowed URLs", async t => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    requests.push(url.toString());
    if (url.pathname === "/robots.txt") {
      return new Response("User-agent: Googlebot\nDisallow: /private\nAllow: /private/public\nDisallow: /exact$\nSitemap: https://example.com/sitemap-index.xml", {
        status: 200, headers: { "content-type": "text/plain" }
      });
    }
    if (url.pathname === "/sitemap.xml" || url.pathname === "/sitemap_index.xml") return new Response("missing", { status: 404 });
    if (url.pathname === "/sitemap-index.xml") {
      return new Response("<sitemapindex><sitemap><loc>https://example.com/pages.xml</loc></sitemap></sitemapindex>", { status: 200 });
    }
    if (url.pathname === "/pages.xml") {
      return new Response("<urlset><url><loc>https://example.com/about</loc></url><url><loc>https://example.com/private</loc></url><url><loc>https://example.com/private/public</loc></url><url><loc>https://example.com/exact</loc></url><url><loc>https://example.com/exact/child</loc></url><url><loc>https://outside.example/</loc></url></urlset>", { status: 200 });
    }
    if (url.pathname === "/about" || url.pathname === "/private/public" || url.pathname === "/exact/child") {
      return new Response('<html><head><title>About Example</title></head><body><a href="/not-in-sitemap">Unlisted link</a></body></html>', {
        status: 200, headers: { "content-type": "text/html; charset=utf-8" }
      });
    }
    throw new Error("Unexpected request: " + url.toString());
  });

  const result = await crawlTargetBud("https://example.com/");
  assert.equal(result.domain, "example.com");
  assert.equal(result.origin, "https://example.com");
  assert.equal(result.summary.discovered, 5);
  assert.equal(result.summary.crawled, 3);
  assert.equal(result.summary.blocked, 2);
  assert.equal(result.pages.find(page => page.url === "https://example.com/private").state, "blocked");
  assert.equal(requests.some(url => new URL(url).pathname === "/private"), false);
  assert.equal(requests.some(url => new URL(url).pathname === "/exact"), false);
  assert.equal(requests.some(url => new URL(url).pathname === "/private/public"), true);
  assert.equal(requests.some(url => new URL(url).pathname === "/exact/child"), true);
  assert.equal(requests.some(url => url.includes("/not-in-sitemap")), false);
  assert.equal(requests.some(url => url.includes("outside.example")), false);
  assert.equal(requests.some(url => new URL(url).pathname === "/"), false);
  assert.equal(result.robots.policy, "Googlebot");
  assert.equal(result.summary.analyzed, 3);
  assert.equal(result.summary.totalChecks, 36);
  assert.equal(result.siteAudit.totalChecks, 36);
  assert.equal(result.siteAudit.issues.length, 12);
  assert.ok(result.summary.passedChecks + result.summary.warningChecks + result.summary.failedChecks === 36);
  for (const page of result.pages.filter(item => item.state === "crawled")) {
    assert.equal(page.audit.checks.length, 12);
    assert.equal(page.audit.page.title, "About Example");
    assert.equal(page.audit.checks[0].issueKey, "http_status");
  }
});

test("crawl rejects a domain when no valid sitemap URLs are discovered", async t => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async input => {
    requests.push(String(input));
    return new Response("not found", { status: 404 });
  });
  await assert.rejects(() => crawlTargetBud("example.com"), /No valid same-domain URLs/);
  assert.ok(requests.some(url => url.endsWith("/robots.txt")));
});

test("crawl never follows a sitemap URL or redirect to another origin", async t => {
  let requestedOffOrigin = false;
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.origin !== "https://example.com") {
      requestedOffOrigin = true;
      throw new Error("Off-origin request attempted");
    }
    if (url.pathname === "/robots.txt") return new Response("Sitemap: https://example.com/sitemap.xml", { status: 200 });
    if (url.pathname === "/sitemap.xml") return new Response("<urlset><url><loc>https://other.example/page</loc></url></urlset>", { status: 200 });
    return new Response("missing", { status: 404 });
  });
  await assert.rejects(() => crawlTargetBud("example.com"), /No valid same-domain URLs/);
  assert.equal(requestedOffOrigin, false);
});

test("HTML 404 sitemap URLs still receive a page audit with a failed HTTP status check", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("Sitemap: https://example.com/sitemap.xml", { status: 200 });
    if (url.pathname === "/sitemap.xml") return new Response("<urlset><url><loc>https://example.com/missing</loc></url></urlset>", { status: 200 });
    if (url.pathname === "/sitemap_index.xml" || url.pathname === "/sitemap-index.xml") return new Response("missing", { status: 404 });
    if (url.pathname === "/missing") return new Response("<html><head><title>Not found</title></head><body>Missing</body></html>", {
      status: 404, headers: { "content-type": "text/html; charset=utf-8" }
    });
    throw new Error("Unexpected request: " + url.toString());
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(result.summary.analyzed, 1);
  assert.equal(result.summary.failed, 0);
  assert.equal(result.pages[0].audit.page.status, 404);
  assert.equal(result.pages[0].audit.checks[0].status, "bad");
});
