import test from "node:test";
import assert from "node:assert/strict";
import worker from "./siteforge.js";

test("health endpoint reports isolated SiteForge runtime readiness without leaking secrets", async () => {
  const response = await worker.fetch(new Request("https://targetbud-siteforge.example.workers.dev/health"), {
    ASSETS: { fetch: async () => new Response("asset") },
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_ANON_KEY: "public-anon",
    OPENROUTER_API_KEY: "test-secret"
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.service, "siteforge");
  assert.equal(body.runtime, "cloudflare-workers");
  assert.equal(body.assetsConfigured, true);
  assert.equal(body.supabaseConfigured, true);
  assert.equal(body.aiProviderConfigured, true);
  assert.equal(JSON.stringify(body).includes("test-secret"), false);
});

test("SiteForge API GET responds through the Worker adapter", async () => {
  const response = await worker.fetch(new Request("https://targetbud-siteforge.example.workers.dev/api/siteforge-ai"), {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_ANON_KEY: "public-anon"
  });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.provider, "OpenRouter");
  assert.equal(body.configured, false);
});

test("unknown API routes return JSON 404", async () => {
  const response = await worker.fetch(new Request("https://targetbud-siteforge.example.workers.dev/api/unknown"), {});
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, "SiteForge API route not found.");
});

test("SPA document routes fall back to the built index asset", async () => {
  const requested = [];
  const assets = {
    fetch: async (request) => {
      requested.push(new URL(request.url).pathname);
      if (new URL(request.url).pathname === "/index.html") return new Response("<main>SiteForge</main>", { headers: { "content-type": "text/html" } });
      return new Response("Not found", { status: 404 });
    }
  };
  const response = await worker.fetch(new Request("https://targetbud-siteforge.example.workers.dev/projects/demo", {
    headers: { accept: "text/html" }
  }), { ASSETS: assets });
  assert.equal(response.status, 200);
  assert.deepEqual(requested, ["/projects/demo", "/index.html"]);
  assert.match(await response.text(), /SiteForge/);
});
