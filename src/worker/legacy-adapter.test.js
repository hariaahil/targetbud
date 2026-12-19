import test from "node:test";
import assert from "node:assert/strict";
import { handleLegacyApi } from "./legacy-adapter.js";

const env = {
  SEO_RATE_LIMITER: { async limit() { return { success: true }; } }
};

test("legacy SEO endpoints are dispatched to their existing handlers", async () => {
  const response = await handleLegacyApi(new Request("https://seo.targetbud.com/api/seo-history"), env);
  assert.equal(response.status, 400);
  const data = await response.json();
  assert.match(data.error, /Sign in to sync audit history/);
});

test("deep audit and enhancement routes load on the Worker adapter", async () => {
  for (const path of ["/api/deep-audit", "/api/seo-enhancements"]) {
    const response = await handleLegacyApi(new Request("https://seo.targetbud.com" + path), env);
    assert.equal(response.status, 405, path);
  }
});

test("unknown legacy routes are not dispatched", async () => {
  const response = await handleLegacyApi(new Request("https://seo.targetbud.com/api/not-real"), env);
  assert.equal(response.status, 404);
});

test("SEO projects route dispatches to the authenticated project handler", async () => {
  const response = await handleLegacyApi(new Request("https://insights.targetbud.com/api/seo-projects"), env);
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /not configured/);
});
