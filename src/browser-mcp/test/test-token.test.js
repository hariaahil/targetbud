import test from "node:test";
import assert from "node:assert/strict";
import { handleTestTokenRequest, renderHome, resolveTestToken } from "../src/test-token.js";

function createKv() {
  const values = new Map();
  return {
    values,
    async get(key, type) {
      const value = values.get(key);
      if (value === undefined) return null;
      return type === "json" ? JSON.parse(value) : value;
    },
    async put(key, value) { values.set(key, value); },
    async delete(key) { values.delete(key); }
  };
}

test("test key is generated once, hash-stored, scoped and resolvable", async () => {
  const OAUTH_KV = createKv();
  const env = { OAUTH_KV, MCP_RESOURCE: "https://browsermcp.targetbud.com/mcp" };
  const response = await handleTestTokenRequest(new Request("https://browsermcp.targetbud.com/test-token", {
    method: "POST",
    headers: { "CF-Connecting-IP": "203.0.113.10" }
  }), env);
  assert.equal(response.status, 200);
  const html = await response.text();
  const token = html.match(/value="(tbt_test_[^"]+)"/)?.[1];
  assert.ok(token);
  assert.equal([...OAUTH_KV.values.keys()].some((key) => key.includes(token)), false);

  const auth = await resolveTestToken({ token, env });
  assert.ok(auth);
  assert.equal(auth.audience, env.MCP_RESOURCE);
  assert.equal(auth.props.authType, "test-token");
  assert.deepEqual(auth.props.scopes, ["mcp:read", "mcp:write"]);
  assert.match(auth.props.userId, /^test_/);
  assert.equal(await resolveTestToken({ token: "invalid", env }), null);
});

test("test keys are rejected after expiry", async () => {
  const OAUTH_KV = createKv();
  const env = { OAUTH_KV, MCP_RESOURCE: "https://browsermcp.targetbud.com/mcp" };
  const token = "tbt_test_expired";
  const { sha256Hex } = await import("../src/security.js");
  await OAUTH_KV.put("test-token:" + await sha256Hex(token), JSON.stringify({
    userId: "test_expired",
    expiresAt: Date.now() - 1
  }));
  assert.equal(await resolveTestToken({ token, env }), null);
});

test("test-key generation is capped at three per IP per hour", async () => {
  const OAUTH_KV = createKv();
  const env = { OAUTH_KV, MCP_RESOURCE: "https://browsermcp.targetbud.com/mcp" };
  const makeRequest = () => new Request("https://browsermcp.targetbud.com/test-token", {
    method: "POST",
    headers: { "CF-Connecting-IP": "203.0.113.11" }
  });
  assert.equal((await handleTestTokenRequest(makeRequest(), env)).status, 200);
  assert.equal((await handleTestTokenRequest(makeRequest(), env)).status, 200);
  assert.equal((await handleTestTokenRequest(makeRequest(), env)).status, 200);
  assert.equal((await handleTestTokenRequest(makeRequest(), env)).status, 429);
});

test("homepage returns a valid HTML Response", async () => {
  const response = renderHome();
  assert.ok(response instanceof Response);
  assert.equal(response.status, 200);
  assert.ok((response.headers.get("content-type") || "").includes("text/html"));
  assert.match(await response.text(), /Generate Test API Key/);
});
