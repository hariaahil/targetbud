import test from "node:test";
import assert from "node:assert/strict";
import { discoverSitemap } from "./sitemap-discovery.js";

function mockFetch(t, routes) {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    const route = routes[url.pathname];
    if (typeof route === "function") return route(url);
    if (!route) return new Response("Not found", { status: 404 });
    if (route.redirect) return new Response(null, { status: route.status || 301, headers: { location: route.redirect } });
    return new Response(route.body || "", { status: route.status || 200, headers: { "content-type": route.contentType || "application/xml" } });
  });
}

test("discovers robots sitemap directives and nested sitemap indexes", async t => {
  mockFetch(t, {
    "/robots.txt": { contentType: "text/plain", body: "User-agent: *\nSitemap: https://example.com/maps/index.xml" },
    "/sitemap.xml": { status: 404 },
    "/sitemap_index.xml": { status: 404 },
    "/sitemap-index.xml": { status: 404 },
    "/maps/index.xml": { body: '<sitemapindex><sitemap><loc>https://example.com/maps/pages.xml</loc></sitemap></sitemapindex>' },
    "/maps/pages.xml": { body: '<urlset><url><loc>https://example.com/a?utm_source=x#top</loc></url><url><loc>https://example.com/a</loc></url><url><loc>https://example.com/b</loc></url></urlset>' }
  });
  const result = await discoverSitemap("example.com");
  assert.equal(result.totalUrls, 2);
  assert.deepEqual(result.urls, ["https://example.com/a", "https://example.com/b"]);
  assert.equal(result.sitemapSources.filter(item => item.type === "index").length, 1);
  assert.equal(result.sitemapSources.filter(item => item.type === "urlset").length, 1);
  assert.equal(result.robots.found, true);
});

test("follows same-domain redirects and rejects cross-domain redirects", async t => {
  mockFetch(t, {
    "/robots.txt": { status: 404 },
    "/sitemap.xml": { redirect: "/canonical.xml" },
    "/canonical.xml": { body: "<urlset><url><loc>https://example.com/ok</loc></url></urlset>" },
    "/sitemap_index.xml": { status: 404 },
    "/sitemap-index.xml": { status: 404 }
  });
  const result = await discoverSitemap("https://example.com");
  assert.equal(result.totalUrls, 1);
  assert.equal(result.sitemapSources[0].url, "https://example.com/canonical.xml");
});

test("reports malformed XML, HTTP errors, and invalid cross-domain sitemap locations", async t => {
  mockFetch(t, {
    "/robots.txt": { contentType: "text/plain", body: "Sitemap: https://example.com/bad.xml" },
    "/sitemap.xml": { body: "<html><body>not a sitemap</body></html>" },
    "/sitemap_index.xml": { status: 404 },
    "/sitemap-index.xml": { status: 404 },
    "/bad.xml": { body: "<urlset><url><loc>https://evil.example/private</loc></url><url><loc>https://example.com/good</loc></url></urlset>" }
  });
  const result = await discoverSitemap("example.com");
  assert.equal(result.totalUrls, 1);
  assert.ok(result.errors.some(item => /invalid sitemap xml/i.test(item.message) || /exactly one/i.test(item.message)));
  assert.ok(result.errors.some(item => /outside the submitted domain/i.test(item.message)));
});

test("rejects private, IP-literal, credential, custom-port and malformed domain input before fetching", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; return new Response(""); });
  for (const domain of ["localhost", "127.0.0.1", "https://user:pass@example.com", "https://example.com:8443", "javascript:alert(1)", "not a domain"]) {
    await assert.rejects(() => discoverSitemap(domain));
  }
  assert.equal(calls, 0);
});

test("does not request sitemap documents disallowed by Googlebot robots rules", async t => {
  const requested = [];
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    requested.push(url.pathname);
    if (url.pathname === "/robots.txt") return new Response("User-agent: Googlebot\nDisallow: /private-sitemap.xml\nSitemap: https://example.com/private-sitemap.xml", { status: 200, headers: { "content-type": "text/plain" } });
    return new Response("missing", { status: 404 });
  });
  const result = await discoverSitemap("example.com");
  assert.equal(requested.includes("/private-sitemap.xml"), false);
  assert.ok(result.sitemapSources.some(source => source.url.endsWith("/private-sitemap.xml") && source.type === "blocked"));
  assert.ok(result.errors.some(error => /disallowed by Googlebot/i.test(error.message)));
});


test("does not follow sitemap redirects to paths disallowed by Googlebot", async t => {
  const requested = [];
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    requested.push(url.pathname);
    if (url.pathname === "/robots.txt") return new Response("User-agent: Googlebot\nDisallow: /private.xml", { status: 200, headers: { "content-type": "text/plain" } });
    if (url.pathname === "/sitemap.xml") return new Response(null, { status: 302, headers: { location: "/private.xml" } });
    return new Response("missing", { status: 404 });
  });
  const result = await discoverSitemap("example.com");
  assert.equal(requested.includes("/private.xml"), false);
  assert.ok(result.sitemapSources.some(source => source.type === "blocked"));
  assert.ok(result.errors.some(error => /disallowed by Googlebot/i.test(error.message)));
});

test("does not request sitemap documents when robots.txt cannot be read safely", async t => {
  const requested = [];
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    requested.push(path);
    if (path === "/robots.txt") return new Response("Unavailable", { status: 503 });
    return new Response("unexpected", { status: 404 });
  });
  const result = await discoverSitemap("example.com");
  assert.deepEqual(requested, ["/robots.txt"]);
  assert.equal(result.sitemapSources.length, 0);
  assert.ok(result.errors.some(error => /HTTP 503/i.test(error.message)));
});


test("robots.txt is bounded to 100 KB and stops discovery when oversized", async t => {
  const requested = [];
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    requested.push(path);
    if (path === "/robots.txt") return new Response("x".repeat(100_001), { status: 200 });
    return new Response("unexpected", { status: 404 });
  });
  const result = await discoverSitemap("example.com");
  assert.deepEqual(requested, ["/robots.txt"]);
  assert.equal(result.sitemapSources.length, 0);
  assert.ok(result.errors.some(error => /100 KB safety limit/i.test(error.message)));
});

test("sitemap XML responses are bounded to 2 MB", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    if (path === "/robots.txt") return new Response("missing", { status: 404 });
    if (path === "/sitemap.xml") return new Response("x".repeat(2_000_001), { status: 200 });
    return new Response("missing", { status: 404 });
  });
  const result = await discoverSitemap("example.com");
  assert.equal(result.totalUrls, 0);
  assert.ok(result.errors.some(error => /safety limit/i.test(error.message)));
});

test("pre-cancelled sitemap discovery performs no network requests", async t => {
  let requests = 0;
  t.mock.method(globalThis, "fetch", async () => { requests++; return new Response(""); });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(() => discoverSitemap("example.com", controller.signal), /cancelled/i);
  assert.equal(requests, 0);
});


test("rejects localhost and private IP hostnames with trailing DNS dots", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; return new Response(""); });
  for (const domain of ["http://localhost./", "https://127.0.0.1./", "http://localhost.../"]) {
    await assert.rejects(() => discoverSitemap(domain));
  }
  assert.equal(calls, 0);
});


test("optional fallback sitemap 404s are not reported as errors when a valid sitemap exists", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    if (path === "/robots.txt") return new Response("missing", { status: 404 });
    if (path === "/sitemap.xml") return new Response("<urlset><url><loc>https://example.com/</loc></url></urlset>", { status: 200 });
    return new Response("missing", { status: 404 });
  });
  const result = await discoverSitemap("example.com");
  assert.equal(result.totalUrls, 1);
  assert.equal(result.errors.length, 0);
  assert.equal(result.sitemapSources.filter(source => source.status === 404).length, 2);
});


test("sitemap discovery enforces the 50-document limit", async t => {
  const nested = Array.from({ length: 51 }, (_, index) => "<sitemap><loc>https://example.com/child-" + index + ".xml</loc></sitemap>").join("");
  const requested = [];
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    requested.push(path);
    if (path === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (path === "/sitemap.xml") return new Response("<sitemapindex>" + nested + "</sitemapindex>", { status: 200 });
    if (/^\/child-\d+\.xml$/.test(path)) return new Response("<urlset></urlset>", { status: 200 });
    return new Response("missing", { status: 404 });
  });
  const result = await discoverSitemap("example.com");
  assert.equal(result.sitemapSources.length, 50);
  assert.equal(result.limits.maxDocuments, 50);
  assert.equal(result.limits.truncated, true);
  assert.equal(requested.filter(path => /^\/child-\d+\.xml$/.test(path)).length, 47);
});

test("sitemap discovery enforces the 10,000-URL limit", async t => {
  const locations = Array.from({ length: 10001 }, (_, index) => "<url><loc>https://example.com/page-" + index + "</loc></url>").join("");
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    if (path === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (path === "/sitemap.xml") return new Response("<urlset>" + locations + "</urlset>", { status: 200 });
    return new Response("missing", { status: 404 });
  });
  const result = await discoverSitemap("example.com");
  assert.equal(result.totalUrls, 10000);
  assert.equal(result.limits.maxUrls, 10000);
  assert.equal(result.limits.truncated, true);
});


test("exactly 50 processed sitemap documents are not reported as truncated", async t => {
  const directives = Array.from({ length: 47 }, (_, index) => "Sitemap: https://example.com/extra-" + index + ".xml").join("\n");
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    if (path === "/robots.txt") return new Response(directives, { status: 200, headers: { "content-type": "text/plain" } });
    if (path === "/sitemap.xml" || path === "/sitemap_index.xml" || path === "/sitemap-index.xml" || /^\/extra-\d+\.xml$/.test(path)) {
      return new Response("<urlset></urlset>", { status: 200, headers: { "content-type": "application/xml" } });
    }
    throw new Error("Unexpected sitemap request: " + path);
  });
  const result = await discoverSitemap("example.com");
  assert.equal(result.sitemapSources.length, 50);
  assert.equal(result.limits.truncated, false);
});

test("sitemap URL limit reports truncation only when additional unique URLs were omitted", async t => {
  const locations = Array.from({ length: 10001 }, (_, index) => "<url><loc>https://example.com/page-" + index + "</loc></url>").join("");
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    if (path === "/robots.txt") return new Response("missing", { status: 404 });
    if (path === "/sitemap.xml") return new Response("<urlset>" + locations + "</urlset>", { status: 200, headers: { "content-type": "application/xml" } });
    return new Response("missing", { status: 404 });
  });
  const result = await discoverSitemap("example.com");
  assert.equal(result.totalUrls, 10000);
  assert.equal(result.limits.truncated, true);
});


test("rejects same-origin robots redirects containing embedded credentials before fetching them", async t => {
  const requested = [];
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    requested.push(url.toString());
    if (url.pathname === "/robots.txt") {
      return new Response(null, {
        status: 302,
        headers: { location: "https://user:secret@example.com/robots-redirected.txt" }
      });
    }
    return new Response("unexpected", { status: 200 });
  });
  const result = await discoverSitemap("example.com");
  assert.deepEqual(requested, ["https://example.com/robots.txt"]);
  assert.equal(result.robots.found, false);
  assert.ok(result.errors.some(error => /contained credentials/i.test(error.message)));
});


test("sitemap response-size limit marks discovery as truncated and exposes configured limits", async t => {
  const oversized = "<urlset>" + "x".repeat(2_000_001) + "</urlset>";
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    if (path === "/robots.txt") return new Response("missing", { status: 404 });
    if (path === "/sitemap.xml") return new Response(oversized, { status: 200 });
    if (["/sitemap_index.xml", "/sitemap-index.xml"].includes(path)) return new Response("missing", { status: 404 });
    throw new Error("Unexpected request: " + path);
  });
  const result = await discoverSitemap("example.com");
  assert.equal(result.limits.maxDocuments, 50);
  assert.equal(result.limits.maxUrls, 10000);
  assert.equal(result.limits.maxXmlBytes, 2_000_000);
  assert.equal(result.limits.maxRobotsBytes, 100_000);
  assert.equal(result.limits.maxRedirects, 4);
  assert.equal(result.limits.requestTimeoutMs, 8000);
  assert.equal(result.limits.truncated, true);
});
