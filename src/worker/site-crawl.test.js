import test from "node:test";
import assert from "node:assert/strict";
import { crawlTargetBud } from "./site-crawl.js";

function html(title, body = "") {
  return new Response(`<!doctype html><html lang="en"><head><title>${title}</title><meta name="description" content="A useful page"></head><body>${body}</body></html>`, {
    status: 200, headers: { "content-type": "text/html; charset=utf-8" }
  });
}

function installSite(t, { sitemap = true } = {}) {
  const requests = [];
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    requests.push(url.toString());
    if (url.pathname === "/robots.txt") return new Response(sitemap ? "User-agent: Googlebot\nDisallow: /private\nAllow: /private/open\nSitemap: https://example.com/sitemap.xml" : "User-agent: *\nDisallow: /private", { status: 200 });
    if (url.pathname === "/sitemap.xml") {
      if (!sitemap) return new Response("missing", { status: 404 });
      return new Response("<urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/about</loc></url><url><loc>https://example.com/orphan</loc></url><url><loc>https://example.com/private</loc></url></urlset>", { status: 200, headers: { "content-type": "application/xml" } });
    }
    if (["/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/") return html("Home", '<a href="/about"><span>About</span> us</a><a href="/broken">Broken</a><a href="/private">Private</a><a href="https://external.example/path">External</a>');
    if (url.pathname === "/about") return html("About", '<a href="/deep">Deep</a><a href="/">Home</a>');
    if (url.pathname === "/deep") return html("Deep", '<a href="/about">About</a>');
    if (url.pathname === "/orphan") return html("Orphan");
    if (url.pathname === "/broken") return new Response("<html><head><title>Not found</title></head><body>Missing</body></html>", { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
    if (url.pathname === "/private") return html("Private");
    throw new Error("Unexpected request: " + url.toString());
  });
  return requests;
}

test("crawl discovers internal links beyond sitemap, builds graph, detects orphan and broken pages", async t => {
  const requests = installSite(t);
  const result = await crawlTargetBud("https://example.com/");

  assert.equal(result.domain, "example.com");
  assert.equal(result.summary.crawled, 5);
  assert.equal(result.summary.orphanPages, 1);
  assert.equal(result.summary.brokenLinks, 1);
  assert.equal(result.sitemap.crawlCoveragePercent, 75);
  assert.ok(result.pages.some(page => page.state === "blocked" && page.url.endsWith("/private")));
  assert.equal(result.summary.internalLinks, 6);
  assert.equal(result.discovery.linkGraph.edges.find(edge => edge.target === "https://example.com/about").anchor, "About us");
  assert.equal(result.pages[0].textContent, undefined);
  assert.equal(result.pages[0].fingerprint, undefined);
  assert.equal(result.pages[0].externalLinkCount, 1);
  assert.equal(result.summary.maxDepth, 2);
  assert.equal(result.summary.linkDiscovered, 4, "count unique internal-link candidates, including blocked and failed URLs");
  assert.ok(result.discovery.linkGraph.nodes.some(node => node.url === "https://example.com/deep"));
  assert.ok(result.discovery.brokenLinks.some(link => link.target === "https://example.com/broken"));
  assert.ok(result.discovery.orphanPages.some(page => page.url === "https://example.com/orphan"));
  assert.ok(result.discovery.crawlDepth.some(page => page.url === "https://example.com/deep" && page.depth === 2));
  assert.equal(requests.some(url => new URL(url).pathname === "/private"), false);
  assert.equal(requests.some(url => url.includes("external.example")), false);
});

test("crawl starts from homepage when no sitemap exists", async t => {
  installSite(t, { sitemap: false });
  const result = await crawlTargetBud("example.com");
  assert.equal(result.summary.sitemapDiscovered, 0);
  assert.ok(result.pages.some(page => page.url === "https://example.com/about"));
  assert.ok(result.pages.some(page => page.url === "https://example.com/deep"));
});

test("crawl keeps nested sitemap discovery and Googlebot robots exclusions", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: Googlebot\nDisallow: /private\nAllow: /private/public\nSitemap: https://example.com/sitemap-index.xml", { status: 200 });
    if (url.pathname === "/sitemap.xml" || url.pathname === "/sitemap_index.xml") return new Response("missing", { status: 404 });
    if (url.pathname === "/sitemap-index.xml") return new Response("<sitemapindex><sitemap><loc>https://example.com/pages.xml</loc></sitemap></sitemapindex>", { status: 200 });
    if (url.pathname === "/pages.xml") return new Response("<urlset><url><loc>https://example.com/private</loc></url><url><loc>https://example.com/private/public</loc></url></urlset>", { status: 200 });
    if (url.pathname === "/") return html("Home");
    if (url.pathname === "/private/public") return html("Allowed private child");
    throw new Error("Unexpected request: " + url.toString());
  });
  const result = await crawlTargetBud("example.com");
  assert.ok(result.pages.some(page => page.url === "https://example.com/private" && page.state === "blocked"));
  assert.ok(result.pages.some(page => page.url === "https://example.com/private/public" && page.state === "crawled"));
});

test("crawl detects canonical, duplicate title and duplicate content candidates", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("Sitemap: https://example.com/sitemap.xml", { status: 200 });
    if (url.pathname === "/sitemap.xml") return new Response("<urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/copy</loc></url></urlset>", { status: 200 });
    if (["/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/" || url.pathname === "/copy") return html("Same title", "<p>" + Array(50).fill("Exactly the same content for duplicate detection.").join(" ") + "</p>");
    throw new Error("Unexpected request: " + url.toString());
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(result.summary.duplicateContent, 1);
  assert.equal(result.summary.duplicateTitles, 1);
});

test("crawl never requests off-origin links or sitemap entries", async t => {
  let offOrigin = false;
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.origin !== "https://example.com") offOrigin = true;
    if (url.pathname === "/robots.txt") return new Response("Sitemap: https://example.com/sitemap.xml", { status: 200 });
    if (url.pathname === "/sitemap.xml") return new Response("<urlset><url><loc>https://other.example/page</loc></url></urlset>", { status: 200 });
    if (["/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/") return html("Home", '<a href="https://other.example/page">External</a>');
    throw new Error("Unexpected request: " + url.toString());
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(offOrigin, false);
  assert.equal(result.summary.crawled, 1);
});

test("HTML 404 pages are retained as crawl results and linked edges are marked broken", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (url.pathname === "/sitemap.xml") return new Response("missing", { status: 404 });
    if (["/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/") return html("Home", '<a href="/missing">Missing</a>');
    if (url.pathname === "/missing") return new Response("<html><head><title>Not found</title></head><body>Missing</body></html>", { status: 404, headers: { "content-type": "text/html" } });
    throw new Error("Unexpected request: " + url.toString());
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(result.summary.brokenLinks, 1);
  assert.equal(result.discovery.brokenLinks[0].httpStatus, 404);
});

test("empty single-page-app shells do not become duplicate-content findings", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("Sitemap: https://example.com/sitemap.xml", { status: 200 });
    if (url.pathname === "/sitemap.xml") return new Response("<urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/copy</loc></url></urlset>", { status: 200 });
    if (["/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/" || url.pathname === "/copy") return new Response('<html><head><title>Same application shell</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>', { status: 200, headers: { "content-type": "text/html" } });
    throw new Error("Unexpected request: " + url.toString());
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(result.summary.duplicateContent, 0);
  assert.equal(result.summary.duplicateTitles, 1);
});

test("crawl reports redirect chains and detects redirect loops", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/") return html("Home", '<a href="/old">Old URL</a><a href="/loop">Loop URL</a>');
    if (url.pathname === "/old") return new Response(null, { status: 301, headers: { location: "/middle" } });
    if (url.pathname === "/middle") return new Response(null, { status: 302, headers: { location: "/final" } });
    if (url.pathname === "/final") return html("Final destination");
    if (url.pathname === "/loop") return new Response(null, { status: 302, headers: { location: "/loop" } });
    throw new Error("Unexpected request: " + url.toString());
  });
  const result = await crawlTargetBud("example.com");
  const oldPage = result.pages.find(page => page.requestedUrl === "https://example.com/old");
  const loopPage = result.pages.find(page => page.requestedUrl === "https://example.com/loop");
  assert.equal(oldPage.redirects, 2);
  assert.equal(oldPage.url, "https://example.com/final");
  assert.deepEqual(oldPage.redirectChain.map(hop => [hop.status, hop.from, hop.location]), [
    [301, "https://example.com/old", "/middle"], [302, "https://example.com/middle", "/final"]
  ]);
  assert.equal(loopPage.redirectChain.length, 1);
  const redirectNode = result.discovery.linkGraph.nodes.find(node => node.url === "https://example.com/old");
  assert.equal(redirectNode.finalUrl, "https://example.com/final");
  assert.equal(redirectNode.redirects, 2);
  assert.equal(loopPage.state, "failed");
  assert.match(loopPage.error, /Redirect loop detected/);
  assert.equal(result.summary.redirectLinks, 1);
  assert.ok(result.discovery.redirectLinks.some(link => link.target === "https://example.com/old" && link.redirects === 2));
});

test("Phase 1 reports measured check totals without a weighted Site Health score", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/") return html("Healthy home page", '<a href="/page">Page</a>');
    if (url.pathname === "/page") return html("Healthy child page");
    throw new Error("Unexpected request: " + url.toString());
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(result.summary.totalChecks, result.siteAudit.totalChecks);
  assert.equal(result.summary.passedChecks + result.summary.warningChecks + result.summary.failedChecks, result.summary.totalChecks);
  assert.equal("healthScore" in result.summary, false);
  assert.equal("healthScoreMethod" in result.summary, false);
  assert.ok(result.siteAudit.issues.every(issue => issue.affectedPageCount <= result.summary.crawled));
});


test("redirect targets disallowed by Googlebot are never requested and are counted as blocked", async t => {
  const requested = [];
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    requested.push(url.pathname);
    if (url.pathname === "/robots.txt") return new Response("User-agent: Googlebot\nDisallow: /private", { status: 200 });
    if (["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/") return html("Home", '<a href="/old">Old URL</a>');
    if (url.pathname === "/old") return new Response(null, { status: 302, headers: { location: "/private/secret" } });
    throw new Error("Unexpected request: " + url.pathname);
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(requested.includes("/private/secret"), false);
  assert.equal(result.summary.blocked, 1);
  assert.equal(result.summary.failed, 0);
  assert.equal(result.pages.find(page => page.requestedUrl === "https://example.com/old").state, "blocked");
  assert.equal(result.pages.find(page => page.requestedUrl === "https://example.com/old").redirectChain.length, 1);
  assert.ok(result.advancedTechnical.findings.some(item => item.issueKey === "redirect_target_robots_blocked"));
  assert.ok(result.discovery.linkGraph.edges.some(edge => edge.target.endsWith("/old") && edge.status === "blocked"));
});

test("non-HTML resources are skipped, not reported as failed or broken pages", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/") return html("Home", '<a href="/download">Download</a>');
    if (url.pathname === "/download") return new Response("binary", { status: 200, headers: { "content-type": "application/pdf" } });
    throw new Error("Unexpected request: " + url.pathname);
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(result.summary.skipped, 1);
  assert.equal(result.summary.failed, 0);
  assert.equal(result.summary.brokenLinks, 0);
  assert.equal(result.pages.find(page => page.requestedUrl === "https://example.com/download").state, "skipped");
});

test("crawl fails closed when robots.txt cannot be read", async t => {
  const requested = [];
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    requested.push(path);
    if (path === "/robots.txt") return new Response("Unavailable", { status: 503 });
    return new Response("unexpected", { status: 404 });
  });
  await assert.rejects(() => crawlTargetBud("example.com"), /robots\.txt could not be read successfully/i);
  assert.deepEqual(requested, ["/robots.txt"]);
});


test("website crawl enforces the 100-page limit and three-request concurrency", async t => {
  const urls = Array.from({ length: 101 }, (_, index) => "https://example.com/p" + index);
  let active = 0;
  let maxActive = 0;
  let pageRequests = 0;
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (url.pathname === "/sitemap.xml") return new Response("<urlset>" + urls.map(value => "<url><loc>" + value + "</loc></url>").join("") + "</urlset>", { status: 200 });
    if (["/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/" || /^\/p\d+$/.test(url.pathname)) {
      pageRequests++;
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise(resolve => setTimeout(resolve, 2));
      active--;
      return html(url.pathname, "");
    }
    throw new Error("Unexpected request: " + url.pathname);
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(result.summary.crawled, 100);
  assert.equal(result.summary.limit, 100);
  assert.equal(result.summary.discovered, 102);
  assert.equal(result.summary.truncated, true);
  assert.equal(result.summary.pageLimitReached, true);
  assert.equal(result.summary.notAttempted, 2);
  assert.equal(result.summary.sitemapDiscoveryTruncated, false);
  assert.equal(pageRequests, 100);
  assert.ok(maxActive > 1 && maxActive <= 3);
});


test("detects exact duplicate normalized content even on short pages", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (url.pathname === "/sitemap.xml") return new Response("<urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/copy</loc></url></urlset>", { status: 200 });
    if (["/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/" || url.pathname === "/copy") return html("Page " + url.pathname, "<p>Short but exactly duplicated body content.</p>");
    throw new Error("Unexpected request: " + url.pathname);
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(result.summary.duplicateContent, 1);
});


test("link totals include nofollow links while orphan candidates require a followed inbound link", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (url.pathname === "/sitemap.xml") return new Response("<urlset><url><loc>https://example.com/</loc></url><url><loc>https://example.com/nofollow</loc></url></urlset>", { status: 200 });
    if (["/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/") return html("Home", '<a href="/nofollow" rel="nofollow">No follow page</a>');
    if (url.pathname === "/nofollow") return html("No follow page");
    throw new Error("Unexpected request: " + url.pathname);
  });
  const result = await crawlTargetBud("example.com");
  const page = result.discovery.crawlDepth.find(item => item.url === "https://example.com/nofollow");
  assert.equal(page.incomingLinks, 1);
  assert.equal(result.summary.orphanPages, 1);
  assert.ok(result.discovery.orphanPages.some(item => item.url === "https://example.com/nofollow"));
});


test("website crawl enforces the 1 MB HTML response limit", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    if (path === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"].includes(path)) return new Response("missing", { status: 404 });
    if (path === "/") return new Response("<html><body>" + "x".repeat(1_000_001) + "</body></html>", { status: 200, headers: { "content-type": "text/html" } });
    throw new Error("Unexpected request: " + path);
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(result.summary.crawled, 0);
  assert.equal(result.summary.failed, 1);
  assert.match(result.pages[0].error, /1 MB HTML limit/i);
});

test("website crawl propagates cancellation during sitemap discovery", async t => {
  const controller = new AbortController();
  let signal;
  let start;
  const started = new Promise(resolve => { start = resolve; });
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const path = new URL(String(input)).pathname;
    if (path === "/robots.txt") return new Response("missing", { status: 404 });
    if (path === "/sitemap.xml") {
      signal = options.signal;
      start();
      return new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
    }
    throw new Error("Unexpected request after cancellation: " + path);
  });
  const pending = crawlTargetBud("example.com", controller.signal);
  await started;
  controller.abort();
  await assert.rejects(pending, /cancelled by the user/i);
  assert.equal(signal.aborted, true);
});


test("sitemap-seeded pages linked by another crawled page receive the internal-link source without inventing homepage depth", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (url.pathname === "/sitemap.xml") return new Response(
      "<urlset><url><loc>https://example.com/first</loc></url><url><loc>https://example.com/second</loc></url></urlset>",
      { status: 200, headers: { "content-type": "application/xml" } }
    );
    if (["/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/") return html("Home");
    if (url.pathname === "/first") return html("First", '<a href="/second">Second</a>');
    if (url.pathname === "/second") return html("Second");
    throw new Error("Unexpected request: " + url.pathname);
  });
  const result = await crawlTargetBud("example.com");
  const second = result.pages.find(page => page.requestedUrl === "https://example.com/second");
  assert.equal(second.discoverySource, "internal-link");
  assert.equal(second.depth, null, "a sitemap-only parent has no known homepage depth");
  assert.equal(result.summary.linkDiscovered, 1);
  assert.equal(result.summary.maxDepth, 0);
});




test("crawl cancellation aborts an active page request", async t => {
  let upstreamSignal;
  let markStarted;
  const started = new Promise(resolve => { markStarted = resolve; });
  t.mock.method(globalThis, "fetch", async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/") return html("Home", '<a href="/slow">Slow page</a>');
    if (url.pathname === "/slow") {
      upstreamSignal = init.signal;
      markStarted();
      return new Promise((resolve, reject) => {
        const abort = () => reject(init.signal.reason || new DOMException("Aborted", "AbortError"));
        if (init.signal.aborted) abort();
        else init.signal.addEventListener("abort", abort, { once: true });
      });
    }
    throw new Error("Unexpected request: " + url.pathname);
  });
  const controller = new AbortController();
  const pending = crawlTargetBud("example.com", controller.signal);
  await started;
  controller.abort();
  await assert.rejects(pending, /cancelled/i);
  assert.equal(upstreamSignal.aborted, true);
});


test("blocked sitemap candidates are counted accurately and only a bounded sample is returned", async t => {
  const locations = Array.from({ length: 150 }, (_, index) => "<url><loc>https://example.com/blocked-" + index + "</loc></url>").join("");
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /blocked", { status: 200 });
    if (url.pathname === "/sitemap.xml") return new Response("<urlset>" + locations + "</urlset>", { status: 200 });
    if (["/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/") return html("Home");
    throw new Error("Unexpected request: " + url.pathname);
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(result.summary.blocked, 150);
  assert.equal(result.summary.blockedExamplesShown, 100);
  assert.equal(result.summary.blockedExamplesTruncated, true);
  assert.equal(result.summary.notAttempted, 0);
  assert.equal(result.pages.filter(page => page.state === "blocked").length, 100);
  assert.equal(result.summary.truncated, false);
});


test("sitemap document truncation is not mislabeled as the 100-page limit", async t => {
  const nested = Array.from({ length: 51 }, (_, index) => "<sitemap><loc>https://example.com/child-" + index + ".xml</loc></sitemap>").join("");
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    if (path === "/robots.txt") return new Response("Sitemap: https://example.com/index.xml", { status: 200 });
    if (path === "/sitemap.xml" || path === "/sitemap_index.xml" || path === "/sitemap-index.xml") return new Response("missing", { status: 404 });
    if (path === "/index.xml") return new Response("<sitemapindex>" + nested + "</sitemapindex>", { status: 200 });
    if (/^\/child-\d+\.xml$/.test(path)) return new Response("<urlset></urlset>", { status: 200 });
    if (path === "/") return html("Home");
    throw new Error("Unexpected request: " + path);
  });
  const result = await crawlTargetBud("example.com");
  assert.equal(result.summary.crawled, 1);
  assert.equal(result.summary.pageLimitReached, false);
  assert.equal(result.summary.sitemapDiscoveryTruncated, true);
  assert.equal(result.summary.truncated, true);
  assert.equal(result.sitemap.limits.maxDocuments, 50);
});


test("a page with more than 500 unique links is marked as link-discovery truncated", async t => {
  const anchors = Array.from({ length: 501 }, (_, index) => '<a href="/blocked-' + index + '">Blocked ' + index + '</a>').join("");
  t.mock.method(globalThis, "fetch", async input => {
    const path = new URL(String(input)).pathname;
    if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /blocked-", { status: 200 });
    if (["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"].includes(path)) return new Response("missing", { status: 404 });
    if (path === "/") return html("Home", anchors);
    throw new Error("Unexpected request: " + path);
  });
  const result = await crawlTargetBud("example.com");
  const home = result.pages.find(page => page.url === "https://example.com/");
  assert.equal(home.linksTruncated, true);
  assert.equal(result.summary.internalLinks, 500);
  assert.equal(result.discovery.linkGraph.edges.length, 500);
  assert.equal(result.discovery.linkGraph.totalNodes, 501);
  assert.equal(result.discovery.linkGraph.nodes.length, 501);
  assert.equal(result.summary.maxDepth, 1);
  assert.equal(result.summary.linkDiscoveryTruncated, true);
  assert.equal(result.summary.linkDiscoveryTruncatedPages, 1);
  assert.equal(result.summary.maxLinksPerPage, 500);
  assert.equal(result.summary.blocked, 500);
  assert.equal(result.summary.blockedExamplesShown, 100);
  assert.equal(result.summary.notAttempted, 0);
  assert.equal(result.summary.truncated, true);
  assert.equal(result.discovery.linkGraph.totalEdges, 500);
  assert.equal(result.discovery.linkGraph.truncated, false);
});

test("preserves raw URL evidence and counts malformed internal hrefs", async t => {
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(String(input));
    if (url.pathname === "/robots.txt") return new Response("User-agent: *", { status: 200 });
    if (["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"].includes(url.pathname)) return new Response("missing", { status: 404 });
    if (url.pathname === "/") return html("Home", '<a href="/about?utm_source=nav#section">About</a><a href="http://[invalid">Broken href</a>');
    if (url.pathname === "/about") return html("About");
    throw new Error("Unexpected request: " + url.toString());
  });
  const result = await crawlTargetBud("example.com");
  const edge = result.discovery.linkGraph.edges.find(item => item.target === "https://example.com/about");
  assert.equal(edge.rawHref, "/about?utm_source=nav#section");
  assert.ok(result.advancedTechnical.findings.some(item => item.issueKey === "url_normalization_candidate"));
  assert.equal(result.pages.find(page => page.requestedUrl === "https://example.com/").malformedLinkCount, 1);
});
