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

test("main host serves the main HTML entry", async () => {
  const response = await worker.fetch(request("targetbud.com"), { ASSETS: assetsStub() });
  assert.equal(await response.text(), "/index.html");
});

test("SEO host serves the SEO Analyzer HTML entry", async () => {
  const response = await worker.fetch(request("seo.targetbud.com"), { ASSETS: assetsStub() });
  assert.equal(await response.text(), "/seo-analyzer.html");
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

test("health endpoint is available without static assets", async () => {
  const response = await worker.fetch(request("targetbud.com", "/health", "application/json"), {});
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
});

test("unknown hosts are rejected", async () => {
  const response = await worker.fetch(request("not-targetbud.example"), { ASSETS: assetsStub() });
  assert.equal(response.status, 404);
});

test("canonical workers.dev hostname serves the main entry", async () => {
  const response = await worker.fetch(request("targetbud1.thari6262.workers.dev"), { ASSETS: assetsStub() });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "/index.html");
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
