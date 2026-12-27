import test from "node:test";
import assert from "node:assert/strict";
import { inspectPageData, traceRedirects, testRobotsTxt, generateSitemapData } from "./seo-tools.js";
import { handleSeoApi } from "./seo-api.js";

test("inspectPageData extracts meta tags, headings, canonicals, links and visible text", () => {
  const html = `<!doctype html>
  <html lang="en">
    <head>
      <title>TargetBud SEO Tools</title>
      <meta name="description" content="Free SEO tools for metadata, headings, canonicals and links." />
      <meta name="robots" content="index, follow" />
      <meta property="og:title" content="OG TargetBud" />
      <link rel="canonical" href="https://example.com/tools" />
    </head>
    <body>
      <h1>Main Heading</h1>
      <h3>Skipped Subheading</h3>
      <p>Technical SEO audit tools help optimize your website metadata and links.</p>
      <a href="/about">About us</a>
      <a href="https://external.example.org/docs" rel="nofollow">External Docs</a>
    </body>
  </html>`;
  const headers = new Headers({ "x-robots-tag": "all", link: '<https://example.com/tools>; rel="canonical"' });
  const data = inspectPageData(html, "https://example.com/tools", headers, 200);

  assert.equal(data.meta.title, "TargetBud SEO Tools");
  assert.equal(data.meta.descriptionLength, 60);
  assert.equal(data.meta.openGraph.title, "OG TargetBud");
  assert.equal(data.meta.httpCanonical, "https://example.com/tools");
  assert.equal(data.headings.counts.h1, 1);
  assert.equal(data.headings.counts.h3, 1);
  assert.equal(data.headings.skippedLevels.length, 1);
  assert.equal(data.links.internalCount, 1);
  assert.equal(data.links.externalCount, 1);
  assert.equal(data.links.nofollowCount, 1);
  assert.ok(data.content.wordCount >= 10);
});

test("traceRedirects follows hops and detects loops", async () => {
  const parseTargetImpl = raw => {
    const u = new URL(raw);
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") throw new Error("Only publicly accessible domain names can be analyzed.");
    return u;
  };
  const fetchImpl = async url => {
    if (url === "https://example.com/a") {
      return new Response(null, { status: 301, headers: { location: "https://example.com/b" } });
    }
    if (url === "https://example.com/b") {
      return new Response(null, { status: 302, headers: { location: "https://example.com/a" } });
    }
    return new Response("ok", { status: 200 });
  };

  const result = await traceRedirects("https://example.com/a", undefined, { fetchImpl, parseTargetImpl });
  assert.equal(result.totalRedirects, 2);
  assert.equal(result.loopDetected, true);
  assert.equal(result.hops.length, 2);

  await assert.rejects(
    () => traceRedirects("http://127.0.0.1/secret", undefined, { fetchImpl, parseTargetImpl }),
    /publicly accessible/i
  );
});

test("testRobotsTxt evaluates custom rules, winning rule and AI crawler matrix", async () => {
  const customRobotsTxt = [
    "User-agent: Googlebot",
    "Disallow: /private/",
    "Allow: /private/public-page",
    "Sitemap: https://example.com/sitemap.xml"
  ].join("\n");

  const blocked = await testRobotsTxt({
    customRobotsTxt,
    userAgent: "Googlebot",
    testPath: "/private/secret"
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.winningRule?.pattern, "/private/");
  assert.deepEqual(blocked.sitemaps, ["https://example.com/sitemap.xml"]);

  const allowed = await testRobotsTxt({
    customRobotsTxt,
    userAgent: "Googlebot",
    testPath: "/private/public-page"
  });
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.winningRule?.pattern, "/private/public-page");
});

test("generateSitemapData filters to indexable 2xx pages", async () => {
  const result = await generateSitemapData("https://example.com", undefined, {
    crawlImpl: async () => ({
      origin: "https://example.com",
      pages: [
        { url: "https://example.com/", status: 200, noindex: false, title: "Home", depth: 0 },
        { url: "https://example.com/hidden", status: 200, noindex: true, title: "Hidden", depth: 1 },
        { url: "https://example.com/missing", status: 404, noindex: false, title: "404", depth: 1 }
      ],
      summary: { crawledPages: 3, blockedUrls: 1 },
      limits: { pageLimitReached: false }
    })
  });
  assert.equal(result.totalUrls, 1);
  assert.equal(result.urls[0].url, "https://example.com/");
  assert.equal(result.blockedCount, 1);
});

test("handleSeoApi validates /api/seo-tool method, rate limit and unsupported actions", async () => {
  const getRes = await handleSeoApi(new Request("https://targetbud.com/api/seo-tool", { method: "GET" }), {});
  assert.equal(getRes.status, 405);

  const limitedRes = await handleSeoApi(
    new Request("https://targetbud.com/api/seo-tool", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "robots-test", customRobotsTxt: "User-agent: *\nAllow: /" })
    }),
    { SEO_RATE_LIMITER: { limit: async () => ({ success: false }) } }
  );
  assert.equal(limitedRes.status, 429);

  const badActionRes = await handleSeoApi(
    new Request("https://targetbud.com/api/seo-tool", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "unknown" })
    }),
    { SEO_RATE_LIMITER: { limit: async () => ({ success: true }) } }
  );
  assert.equal(badActionRes.status, 400);
});
