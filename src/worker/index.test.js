import test from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";

function request(host, path = "/", accept = "text/html") {
  return new Request(`https://${host}${path}`, { headers: { accept } });
}

function assetsStub() {
  return {
    async fetch(req) {
      return new Response(new URL(req.url).pathname, {
        headers: { "content-type": "text/html" }
      });
    }
  };
}

test("main host lets static assets serve the root index without an HTML redirect loop", async () => {
  const response = await worker.fetch(request("targetbud.com"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/");
});

test("Insights host maps its root to the clean SEO Analyzer URL", async () => {
  const response = await worker.fetch(request("insights.targetbud.com"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/seo-analyzer");
});

test("Insights host serves the SEO Analyzer clean URL without rewriting it", async () => {
  const response = await worker.fetch(request("insights.targetbud.com", "/seo-analyzer"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/seo-analyzer");
});

test("Insights keeps the SEO Analyzer clean URL without rewriting it", async () => {
  const response = await worker.fetch(request("insights.targetbud.com", "/seo-analyzer"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/seo-analyzer");
});

test("main site clean routes serve the React entry without changing the browser URL", async () => {
  const response = await worker.fetch(request("targetbud.com", "/tools"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/");
});

test("nested marketing tool routes serve the React entry", async () => {
  const response = await worker.fetch(request("targetbud.com", "/tools/social-caption-generator"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/");
});

test("main site content routes serve the React entry", async () => {
  const response = await worker.fetch(request("www.targetbud.com", "/privacy-policy"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/");
});

test("non-document asset requests keep their path", async () => {
  const response = await worker.fetch(request("insights.targetbud.com", "/assets/app.js", "*/*"), { ASSETS: assetsStub() });
  assert.equal(await response.text(), "/assets/app.js");
});

test("migrated API routes reject non-POST methods with a method error", async () => {
  const response = await worker.fetch(request("insights.targetbud.com", "/api/analyze", "application/json"), { ASSETS: assetsStub(), SEO_RATE_LIMITER: { async limit() { return { success: true }; } } });
  assert.equal(response.status, 405);
  assert.equal((await response.json()).error, "Method not allowed.");
});

test("Phase 1 health endpoint is ready without Supabase or AI-provider secrets", async () => {
  const response = await worker.fetch(request("targetbud.com", "/health", "application/json"), {
    ASSETS: assetsStub()
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.ready, true);
  assert.deepEqual(body.missingSecrets, []);
});

test("unknown hosts are rejected", async () => {
  const response = await worker.fetch(request("not-targetbud.example"), { ASSETS: assetsStub() });
  assert.equal(response.status, 404);
});

test("canonical workers.dev hostname serves the main root", async () => {
  const response = await worker.fetch(request("targetbud1.thari6262.workers.dev"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/");
});

test("unrelated workers.dev hostnames are rejected", async () => {
  const response = await worker.fetch(request("another-account.workers.dev"), { ASSETS: assetsStub() });
  assert.equal(response.status, 404);
});

test("unknown hosts cannot reach API routes", async () => {
  const response = await worker.fetch(request("attacker.example", "/api/analyze", "application/json"), { ASSETS: assetsStub() });
  assert.equal(response.status, 404);
});

test("SEO homepage preview hostname serves the main root", async () => {
  const response = await worker.fetch(request("seo-homepage-search-intent-refresh-2026-12-targetbud1.thari6262.workers.dev"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/");
});

test("Cloudflare build-hash preview hostname serves the Insights app and stays noindex", async () => {\n  const response = await worker.fetch(request("d156d688-targetbud1.thari6262.workers.dev"), { ASSETS: assetsStub() });\n  assert.equal(response.status, 200);\n  assert.equal(await response.text(), "/seo-analyzer");\n  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");\n});\n\ntest("arbitrary build-hash workers.dev hostnames remain rejected", async () => {\n  for (const host of ["d156d688-other.thari6262.workers.dev", "not-a-hash-targetbud1.thari6262.workers.dev"]) {\n    const response = await worker.fetch(request(host), { ASSETS: assetsStub() });\n    assert.equal(response.status, 404, host);\n  }\n});\n\ntest("preview workers.dev hostnames are rejected in production", async () => {
  const response = await worker.fetch(request("pr-123-targetbud1.thari6262.workers.dev"), { ASSETS: assetsStub() });
  assert.equal(response.status, 404);
});

test("SiteForge preview host serves the SiteForge app and remains noindex", async () => {
  const response = await worker.fetch(request("siteforge-branding-preview-targetbud1.thari6262.workers.dev"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/");
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
});


test("legacy SiteForge hostname remains supported", async () => {
  const response = await worker.fetch(request("siteforge.targetbud.com", "/signup"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/");
});

test("SiteForge API is not exposed on the TargetBud marketing hostname", async () => {
  const response = await worker.fetch(request("targetbud.com", "/api/siteforge-ai", "application/json"), {});
  assert.equal(response.status, 404);
});

test("retired SiteForge and SEO hostnames are rejected", async () => {
  for (const host of ["site.targetbud.com", "seo.targetbud.com"]) {
    const response = await worker.fetch(request(host), { ASSETS: assetsStub() });
    assert.equal(response.status, 404, host);
    assert.equal(await response.text(), "Unknown TargetBud host", host);
  }
});


function htmlAssetsStub() {
  return {
    async fetch() {
      return new Response(`<!doctype html><html><head>
        <meta name="description" content="Original description">
        <meta property="og:title" content="Original title">
        <meta property="og:description" content="Original description">
        <meta name="twitter:title" content="Original title">
        <meta name="twitter:description" content="Original description">
        <link rel="canonical" href="https://targetbud.com/">
        <title>Free Website SEO Audit &amp; SEO Checker | TargetBud</title>
      </head><body><div id="root"></div></body></html>`, {
        headers: { "content-type": "text/html; charset=utf-8" }
      });
    }
  };
}

test("public content routes receive unique server-rendered titles, descriptions and canonicals", async () => {
  const routes = [
    ["/about", "About TargetBud | Free Website SEO Audit"],
    ["/contact", "Contact TargetBud | Support and Feedback"],
    ["/privacy-policy", "Privacy Policy | TargetBud"],
    ["/terms", "Terms of Service | TargetBud"],
    ["/disclaimer", "Disclaimer | TargetBud"],
    ["/cookie-policy", "Cookie Policy | TargetBud"],
    ["/free-tools", "Free Marketing Tools and ROI Calculator | TargetBud"],
    ["/free-tools/roi-calculator", "Free Marketing ROI Calculator | TargetBud"]
  ];
  for (const [path, title] of routes) {
    const response = await worker.fetch(request("targetbud.com", path), { ASSETS: htmlAssetsStub() });
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.ok(html.includes(`<title>${title}</title>`), `missing title for ${path}`);
    assert.ok(html.includes(`href="https://targetbud.com${path}"`), `missing canonical for ${path}`);
    assert.ok(html.includes('name="description" content="'), `missing description for ${path}`);
    assert.ok(!html.includes('href="https://targetbud.com/"'), `homepage canonical leaked into ${path}`);
  }
});

test("generated audit report routes are excluded from search indexing", async () => {
  const response = await worker.fetch(request("targetbud.com", "/report?mode=single&url=https%3A%2F%2Fexample.com"), { ASSETS: htmlAssetsStub() });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
});

test("public HTML includes server-delivered same-origin links for crawler discovery", async () => {
  const response = await worker.fetch(request("targetbud.com", "/"), { ASSETS: htmlAssetsStub() });
  const html = await response.text();
  for (const path of ["/", "/about", "/contact", "/privacy-policy", "/terms"]) {
    assert.ok(html.includes(`href="${path}"`), `missing crawlable link ${path}`);
  }
  assert.ok(html.includes("<noscript><main><h1>"), "links and heading should be a no-JavaScript fallback, not duplicate the hydrated navigation");
});

test("public SEO metadata is not injected into Insights or SiteForge apps", async () => {
  const response = await worker.fetch(request("insights.targetbud.com", "/"), { ASSETS: htmlAssetsStub() });
  const html = await response.text();
  assert.ok(html.includes("<title>Free Website SEO Audit &amp; SEO Checker | TargetBud</title>"));
  assert.ok(!html.includes("<noscript><nav"));
});


test("public HTML exposes the visible route H1 to non-JavaScript crawlers", async () => {
  const routes = [
    ["/", "Free Website SEO Audit. Find Issues. Know What to Fix."],
    ["/about", "A straightforward website SEO audit."],
    ["/contact", "We&#39;d love to hear from you."],
    ["/privacy-policy", "Privacy policy."],
    ["/terms", "Terms of service."],
    ["/disclaimer", "Important disclaimer."],
    ["/cookie-policy", "Cookie policy."]
  ];
  for (const [path, heading] of routes) {
    const response = await worker.fetch(request("targetbud.com", path), { ASSETS: htmlAssetsStub() });
    const html = await response.text();
    assert.ok(html.includes(`<noscript><main><h1>${heading}</h1>`), `missing server-delivered H1 for ${path}; response tail: ${html.slice(-500)}`);
  }
});

test("legal, policy and utility routes are explicitly excluded from search indexes", async () => {
  for (const path of ["/privacy-policy", "/terms", "/disclaimer", "/cookie-policy", "/browser-mcp"]) {
    const response = await worker.fetch(request("targetbud.com", path), { ASSETS: htmlAssetsStub() });
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.ok(html.includes('<meta name="robots" content="noindex, nofollow" />'));
  }
});

test("public sitemap excludes all legal and policy pages", async () => {
  const response = await worker.fetch(request("targetbud.com", "/sitemap.xml", "application/xml"), { ASSETS: assetsStub() });
  const xml = await response.text();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/xml; charset=utf-8");
  assert.ok(xml.includes("https://targetbud.com/"));
  assert.ok(xml.includes("https://targetbud.com/about"));
  assert.ok(xml.includes("https://targetbud.com/contact"));
  assert.ok(xml.includes("https://targetbud.com/blog"));
  assert.ok(xml.includes("https://targetbud.com/blog/seo-audit-checklist-for-small-business-websites"));
  assert.ok(xml.includes("https://targetbud.com/blog/how-to-write-seo-friendly-blog-posts"));
  assert.ok(xml.includes("https://targetbud.com/blog/title-tags-meta-descriptions-headings-guide"));
  assert.ok(xml.includes("https://targetbud.com/free-tools"));
  assert.ok(xml.includes("https://targetbud.com/free-tools/roi-calculator"));
  for (const excluded of ["/privacy-policy", "/terms", "/disclaimer", "/cookie-policy", "/browser-mcp"]) {
    assert.ok(!xml.includes(excluded), `sitemap should exclude ${excluded}`);
  }
});

test("blog routes receive unique server-rendered titles, descriptions, canonicals, and H1s", async () => {
  const routes = [
    ["/blog", "SEO Blog: Practical SEO Guides and Tutorials | TargetBud"],
    ["/blog/seo-audit-checklist-for-small-business-websites", "SEO Audit Checklist for Small Business Websites: 15 Checks That Matter | TargetBud"],
    ["/blog/how-to-write-seo-friendly-blog-posts", "How to Write SEO-Friendly Blog Posts: A Practical Step-by-Step Guide | TargetBud"],
    ["/blog/title-tags-meta-descriptions-headings-guide", "Title Tags, Meta Descriptions and Headings: How to Optimise Them Correctly | TargetBud"]
  ];
  for (const [path, title] of routes) {
    const response = await worker.fetch(request("targetbud.com", path), { ASSETS: htmlAssetsStub() });
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.ok(html.includes(`<title>${title}</title>`), `missing SSR title for ${path}`);
    assert.ok(html.includes(`href="https://targetbud.com${path}"`), `missing SSR canonical for ${path}`);
    assert.ok(html.includes("<noscript><main><h1>"), `missing SSR H1 fallback for ${path}`);
  }
});

test("non-apex robots.txt returns real newlines and www /report is noindex", async () => {
  const robotsResponse = await worker.fetch(request("www.targetbud.com", "/robots.txt", "text/plain"), { ASSETS: assetsStub() });
  const robotsText = await robotsResponse.text();
  assert.equal(robotsText, "User-agent: *\nAllow: /\n");
  assert.ok(!robotsText.includes("\\n"));

  const reportResponse = await worker.fetch(request("www.targetbud.com", "/report?mode=single&url=https://example.com"), { ASSETS: htmlAssetsStub() });
  assert.equal(reportResponse.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal(reportResponse.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.ok(reportResponse.headers.get("strict-transport-security"));
  assert.ok(reportResponse.headers.get("permissions-policy"));
});

test("unknown public routes return HTTP 404 instead of a soft 200", async () => {
  const response = await worker.fetch(request("targetbud.com", "/definitely-does-not-exist"), { ASSETS: htmlAssetsStub() });
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
});

test("insights host injects only public Supabase runtime config and never leaks secrets", async () => {
  const response = await worker.fetch(request("insights.targetbud.com", "/"), {
    ASSETS: htmlAssetsStub(),
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_ANON_KEY: "public-anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "super-secret-service-role",
    GOOGLE_OAUTH_CLIENT_SECRET: "super-secret-google-client-secret"
  });
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.ok(html.includes("window.__TARGETBUD_AUTH_CONFIG__="));
  assert.ok(html.includes("https://example.supabase.co"));
  assert.ok(html.includes("public-anon-key"));
  assert.ok(!html.includes("super-secret-service-role"));
  assert.ok(!html.includes("super-secret-google-client-secret"));

  const mainResponse = await worker.fetch(request("targetbud.com", "/"), {
    ASSETS: htmlAssetsStub(),
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_ANON_KEY: "public-anon-key"
  });
  assert.ok(!(await mainResponse.text()).includes("__TARGETBUD_AUTH_CONFIG__"));
});




test("all non-canonical TargetBud subdomains are excluded from search indexes", async () => {
  for (const host of ["insights.targetbud.com", "siteforge.targetbud.com", "targetbud1.thari6262.workers.dev"]) {
    const response = await worker.fetch(request(host), { ASSETS: htmlAssetsStub() });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow", `missing noindex for ${host}`);
  }
});

test("subdomain robots.txt permits crawling so Google can read the noindex response header", async () => {
  const response = await worker.fetch(request("insights.targetbud.com", "/robots.txt", "text/plain"), { ASSETS: assetsStub() });
  const body = await response.text();
  assert.equal(response.status, 200);
  assert.match(body, /User-agent: \*/);
  assert.ok(body.includes("Allow: /"));
  assert.ok(!body.includes("Disallow: /"));
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
});

test("canonical TargetBud domain remains indexable", async () => {
  const response = await worker.fetch(request("targetbud.com"), { ASSETS: htmlAssetsStub() });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-robots-tag"), null);
});


test("free tools routes are indexable and included in the public sitemap", async () => {
  for (const [path, title] of [
    ["/free-tools", "Free Marketing Tools and ROI Calculator | TargetBud"],
    ["/free-tools/roi-calculator", "Free Marketing ROI Calculator | TargetBud"]
  ]) {
    const response = await worker.fetch(request("targetbud.com", path), { ASSETS: htmlAssetsStub() });
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-robots-tag"), null);
    assert.ok(html.includes(`<title>${title}</title>`));
    assert.ok(html.includes(`href="https://targetbud.com${path}"`));
  }
  const sitemap = await worker.fetch(request("targetbud.com", "/sitemap.xml", "application/xml"), { ASSETS: assetsStub() });
  const xml = await sitemap.text();
  assert.ok(xml.includes("https://targetbud.com/free-tools"));
  assert.ok(xml.includes("https://targetbud.com/free-tools/roi-calculator"));
});
