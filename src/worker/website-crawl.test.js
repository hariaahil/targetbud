import test from "node:test";
import assert from "node:assert/strict";
import { crawlWebsite } from "./website-crawl.js";

function mockFetch(t, routes) {
  t.mock.method(globalThis, "fetch", async (input, options = {}) => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response(routes.robots ?? "User-agent: *\nDisallow: /private", { status: 200, headers: { "content-type": "text/plain" } });
    const route = routes[url.pathname];
    if (!route) return new Response("<html><title>Missing</title></html>", { status: 404, headers: { "content-type": "text/html" } });
    if (route.redirect) return new Response(null, { status: 301, headers: { location: route.redirect } });
    return new Response(route.body || "<html><head><title>Page</title></head><body></body></html>", { status: route.status || 200, headers: { "content-type": route.type || "text/html" } });
  });
}

test("crawls sitemap seeds and same-origin links, extracts canonical and reports duplicates", async t => {
  mockFetch(t, {
    "/": { body: '<html><head><title>Home</title></head><body><a href="/about">About</a></body></html>' },
    "/about": { body: '<html><head><title>About</title><link rel="canonical" href="/canonical-about"></head><body></body></html>' },
    "/canonical-about": { body: '<html><head><title>Canonical</title><link rel="canonical" href="/canonical-about"></head><body></body></html>' }
  });
  const result = await crawlWebsite("https://example.com", ["https://example.com/about", "https://example.com/private"]);
  assert.equal(result.summary.totalPages, 3);
  assert.equal(result.summary.blockedByRobots, 1);
  assert.equal(result.pages.find(page => page.requestedUrl.endsWith("/about")).canonical, "https://example.com/canonical-about");
  assert.equal(result.pages.some(page => page.requestedUrl.endsWith("/canonical-about")), true);
  assert.equal(result.summary.duplicateCanonical, 1);
});

test("rejects cross-origin seed URLs and redirects", async t => {
  mockFetch(t, { "/": { redirect: "https://evil.example/landing" } });
  const result = await crawlWebsite("https://example.com", ["https://evil.example/private"]);
  assert.equal(result.pages.some(page => page.requestedUrl.includes("evil.example")), false);
  assert.equal(result.pages[0].state, "error");
  assert.match(result.pages[0].error, /Cross-origin redirect/);
});

test("reports non-HTML and HTTP errors without stopping the crawl", async t => {
  mockFetch(t, {
    "/": { body: '<html><body><a href="/file.pdf">PDF</a><a href="/missing">Missing</a></body></html>' },
    "/file.pdf": { type: "application/pdf", body: "pdf" },
    "/missing": { status: 404, body: "<html><title>Not found</title></html>" }
  });
  const result = await crawlWebsite("https://example.com");
  assert.equal(result.summary.httpErrors, 1);
  assert.equal(result.pages.some(page => page.state === "non_html"), true);
});

test("blocks TargetBud subdomains and enforces the apex HTTPS origin", async () => {
  await assert.rejects(() => crawlWebsite("https://insights.targetbud.com", []), /restricted/);
  await assert.rejects(() => crawlWebsite("http://targetbud.com", []), /requires https/);
});

test("obeys robots rules and enforces a 50-page ceiling", async t => {
  const routes = { robots: "User-agent: *\nDisallow: /private", "/": { body: "<html><body>" + Array.from({length:70}, (_,i)=>'<a href="/p'+i+'">p</a>').join("") + "</body></html>" } };
  for (let i=0;i<70;i++) routes["/p"+i] = { body: "<html><title>Page</title></html>" };
  mockFetch(t, routes);
  const result = await crawlWebsite("https://example.com", [], { maxPages: 500 });
  assert.equal(result.summary.totalPages, 50);
  assert.equal(result.summary.maxPages, 50);
});
