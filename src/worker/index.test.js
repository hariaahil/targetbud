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

test("SEO host maps only its root to the clean SEO Analyzer URL", async () => {
  const response = await worker.fetch(request("seo.targetbud.com"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/seo-analyzer");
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

test("SEO Analyzer clean URL is not rewritten back to an HTML filename", async () => {
  const response = await worker.fetch(request("seo.targetbud.com", "/seo-analyzer"), { ASSETS: assetsStub() });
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
  const response = await worker.fetch(request("seo.targetbud.com", "/assets/app.js", "*/*"), { ASSETS: assetsStub() });
  assert.equal(await response.text(), "/assets/app.js");
});

test("migrated API routes reject non-POST methods with a method error", async () => {
  const response = await worker.fetch(request("seo.targetbud.com", "/api/analyze", "application/json"), { ASSETS: assetsStub(), SEO_RATE_LIMITER: { async limit() { return { success: true }; } } });
  assert.equal(response.status, 405);
  assert.equal((await response.json()).error, "Method not allowed.");
});

test("health endpoint does not require a cron secret", async () => {
  const response = await worker.fetch(request("targetbud.com", "/health", "application/json"), {
    SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key"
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

test("preview workers.dev hostnames are rejected in production", async () => {
  const response = await worker.fetch(request("pr-123-targetbud1.thari6262.workers.dev"), { ASSETS: assetsStub() });
  assert.equal(response.status, 404);
});


test("SiteForge hostname serves the shared React entry for its root", async () => {
  const response = await worker.fetch(request("site.targetbud.com"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/");
});

test("SiteForge client routes serve the shared React entry", async () => {
  const response = await worker.fetch(request("site.targetbud.com", "/templates"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/");
});

test("legacy SiteForge hostname remains supported", async () => {
  const response = await worker.fetch(request("siteforge.targetbud.com", "/signup"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/");
});

test("SiteForge health endpoint identifies the SiteForge service", async () => {
  const response = await worker.fetch(request("site.targetbud.com", "/health", "application/json"), {});
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.service, "siteforge");
});

test("SiteForge API is not exposed on the TargetBud marketing hostname", async () => {
  const response = await worker.fetch(request("targetbud.com", "/api/siteforge-ai", "application/json"), {});
  assert.equal(response.status, 404);
});

test("SiteForge API unknown routes do not fall through to SEO APIs", async () => {
  const response = await worker.fetch(request("site.targetbud.com", "/api/seo-analyze", "application/json"), {});
  assert.equal(response.status, 404);
});
