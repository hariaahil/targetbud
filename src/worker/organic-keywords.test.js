import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizePublicDomain,
  matchDomainHost,
  parseGoogleSerpHtml,
  normalizeSerperResults,
  discoverOrganicKeywords
} from "./organic-keywords.js";
import { handleSeoApi } from "./seo-api.js";

test("normalizePublicDomain normalizes www/protocol/path and rejects private or malformed targets", () => {
  assert.deepEqual(normalizePublicDomain("https://www.Target.com/shop?ref=1"), {
    normalizedDomain: "target.com",
    rawHost: "www.target.com",
    origin: "https://www.target.com"
  });
  assert.deepEqual(normalizePublicDomain("target.com"), {
    normalizedDomain: "target.com",
    rawHost: "target.com",
    origin: "https://target.com"
  });

  for (const bad of [
    "",
    "localhost",
    "http://127.0.0.1",
    "http://192.168.1.1",
    "https://user:pass@target.com",
    "https://target.com:8443",
    "internal.local",
    "service.internal",
    "notadomain"
  ]) {
    assert.throws(() => normalizePublicDomain(bad), /valid|public|standard/i, `Expected rejection for: ${bad}`);
  }
});

test("matchDomainHost handles www, non-www, and subdomains consistently", () => {
  assert.deepEqual(matchDomainHost("www.target.com", "target.com"), {
    matched: true,
    resultDomain: "target.com",
    isSubdomain: false
  });
  assert.deepEqual(matchDomainHost("corporate.target.com", "target.com"), {
    matched: true,
    resultDomain: "corporate.target.com",
    isSubdomain: true
  });
  assert.equal(matchDomainHost("nottarget.com", "target.com").matched, false);
});

test("parseGoogleSerpHtml excludes ads and AI overview and extracts organic Top 10", () => {
  const html = `
    <div id="tads">
      <div data-text-ad="1"><a href="https://www.googleadservices.com/pagead/aclk?sa=L"><h3>Ad Target</h3></a></div>
    </div>
    <div id="search">
      <div id="rso">
        <div data-attrid="ai_overview_block"><a href="https://ai-citation.example.org/doc"><h3>AI Citation</h3></a></div>
        <div class="g"><a href="https://www.target.com/"><h3>Target: Expect More. Pay Less.</h3></a></div>
        <div class="g"><a href="https://en.wikipedia.org/wiki/Target_Corporation"><h3>Target Corporation - Wikipedia</h3></a></div>
        <div class="g"><a href="https://corporate.target.com/about"><h3>About Target</h3></a></div>
      </div>
    </div>
  `;
  const parsed = parseGoogleSerpHtml(html);
  assert.equal(parsed.blocked, false);
  assert.equal(parsed.results.length, 3);
  assert.deepEqual(
    parsed.results.map((r) => ({ pos: r.position, url: r.url })),
    [
      { pos: 1, url: "https://www.target.com/" },
      { pos: 2, url: "https://en.wikipedia.org/wiki/Target_Corporation" },
      { pos: 3, url: "https://corporate.target.com/about" }
    ]
  );
});

test("parseGoogleSerpHtml detects Google CAPTCHA / unusual traffic blocks", () => {
  const blockedHtml = `<html><body>Our systems have detected unusual traffic from your computer network. <form action="/sorry/index"><div class="g-recaptcha"></div></form></body></html>`;
  const parsed = parseGoogleSerpHtml(blockedHtml);
  assert.equal(parsed.blocked, true);
  assert.equal(parsed.results.length, 0);
});

test("discoverOrganicKeywords verifies candidates against Google Top 10 and uses Supabase cache", async () => {
  const originalFetch = globalThis.fetch;
  const supabaseWrites = [];
  let serpCalls = 0;

  try {
    globalThis.fetch = async (input, init = {}) => {
      const url = new URL(String(input));
      if (url.hostname === "suggestqueries.google.com") {
        return new Response(JSON.stringify(["target", ["target", "target online", "unrelated query"]]), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }
      if (url.hostname === "api.targetbud.com" && url.pathname.endsWith("/search")) {
        serpCalls += 1;
        const q = url.searchParams.get("q");
        if (q === "target" || q === "target.com") {
          return new Response(
            JSON.stringify({
              results: [
                { title: "Other", url: "https://other.org/", engines: ["google"], positions: [1] },
                { title: "Target", url: "https://www.target.com/", engines: ["google"], positions: [2] }
              ]
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            results: [{ title: "Other", url: "https://other.org/", engines: ["google"], positions: [1] }]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      if (url.hostname === "supabase.example.co" && url.pathname.includes("/rest/v1/public_organic_keyword_cache")) {
        if ((init.method || "GET") === "POST") {
          supabaseWrites.push(JSON.parse(init.body));
          return new Response("", { status: 201 });
        }
        return new Response(JSON.stringify([]), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response("", { status: 404 });
    };

    const env = {
      INSIGHTS_SEARXNG_BASE_URL: "https://api.targetbud.com/serp",
      SUPABASE_URL: "https://supabase.example.co",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-test-key"
    };

    const res = await discoverOrganicKeywords(
      { domain: "target.com", country: "in", device: "desktop", searchEngine: "google" },
      env
    );

    assert.equal(res.domain, "target.com");
    assert.equal(res.country, "in");
    assert.equal(res.device, "desktop");
    assert.equal(res.cached, false);
    assert.ok(serpCalls >= 2);
    assert.equal(res.results.length, 2);
    assert.equal(res.results[0].position, 2);
    assert.equal(res.results[0].rankingUrl, "https://www.target.com/");
    assert.ok(supabaseWrites.length > 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("handleSeoApi enforces rate limit and validation on /api/organic-keywords", async () => {
  const denied = await handleSeoApi(
    new Request("https://targetbud.com/api/organic-keywords", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ domain: "target.com" })
    }),
    { SEO_RATE_LIMITER: { async limit() { return { success: false }; } } }
  );
  assert.equal(denied.status, 429);

  const invalid = await handleSeoApi(
    new Request("https://targetbud.com/api/organic-keywords", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ domain: "localhost" })
    }),
    { SEO_RATE_LIMITER: { async limit() { return { success: true }; } } }
  );
  assert.equal(invalid.status, 400);
});

test("normalizeSerperResults extracts organic Top 10 and excludes google-owned hosts", () => {
  const normalized = normalizeSerperResults({
    organic: [
      { title: "Google Maps", link: "https://maps.google.com/?q=target", position: 1 },
      { title: "Target India", link: "https://india.target.com/", position: 1 },
      { title: "Target", link: "https://www.target.com/", position: 2 }
    ],
    relatedSearches: [{ query: "target online" }]
  });
  assert.equal(normalized.results.length, 2);
  assert.deepEqual(normalized.results.map((r) => ({ pos: r.position, url: r.url })), [
    { pos: 1, url: "https://india.target.com/" },
    { pos: 2, url: "https://www.target.com/" }
  ]);
  assert.deepEqual(normalized.suggestions, ["target online"]);
});

test("discoverOrganicKeywords verifies candidates via Serper API and fails clearly when SERPER_API_KEY is missing", async () => {
  await assert.rejects(
    () => discoverOrganicKeywords({ domain: "target.com", country: "in", device: "desktop" }, {}),
    /missing SERPER_API_KEY/i
  );

  const originalFetch = globalThis.fetch;
  const serperCalls = [];
  try {
    globalThis.fetch = async (input, init = {}) => {
      const url = new URL(String(input));
      if (url.hostname === "suggestqueries.google.com") {
        return new Response(JSON.stringify(["target", ["target", "target india"]]), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }
      if (url.hostname === "google.serper.dev" && url.pathname === "/search") {
        assert.equal(init.headers["X-API-KEY"], "serper-test-key");
        const body = JSON.parse(init.body);
        serperCalls.push(body);
        if (body.q === "target") {
          return new Response(
            JSON.stringify({
              organic: [{ title: "Target India", link: "https://india.target.com/", position: 1 }]
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({ organic: [] }), {
          status: 200,
          headers: { "content-type": "application/json" }
        });
      }
      return new Response("", { status: 404 });
    };

    const res = await discoverOrganicKeywords(
      { domain: "target.com", country: "in", device: "desktop" },
      { SERPER_API_KEY: "serper-test-key" }
    );
    assert.ok(serperCalls.length > 0);
    assert.equal(serperCalls[0].gl, "in");
    assert.equal(res.results.length, 1);
    assert.equal(res.results[0].keyword, "target");
    assert.equal(res.results[0].position, 1);
    assert.equal(res.results[0].rankingUrl, "https://india.target.com/");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
