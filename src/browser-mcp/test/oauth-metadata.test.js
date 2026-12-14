import test from "node:test";
import assert from "node:assert/strict";
import {
  BROWSER_MCP_SCOPES,
  buildProtectedResourceMetadata,
  isProtectedResourceMetadataPath,
  protectedResourceMetadataPath
} from "../src/oauth-metadata.js";

const RESOURCE = "https://browsermcp.targetbud.com/mcp";

test("builds RFC 9728 metadata bound to the exact MCP resource URL", () => {
  assert.deepEqual(buildProtectedResourceMetadata(RESOURCE), {
    resource: RESOURCE,
    authorization_servers: ["https://browsermcp.targetbud.com"],
    scopes_supported: ["mcp:read", "mcp:write"],
    bearer_methods_supported: ["header"]
  });
});

test("publishes both root and path-specific protected resource discovery routes", () => {
  assert.equal(
    protectedResourceMetadataPath(RESOURCE),
    "/.well-known/oauth-protected-resource/mcp"
  );
  assert.equal(
    isProtectedResourceMetadataPath("/.well-known/oauth-protected-resource", RESOURCE),
    true
  );
  assert.equal(
    isProtectedResourceMetadataPath("/.well-known/oauth-protected-resource/mcp", RESOURCE),
    true
  );
  assert.equal(
    isProtectedResourceMetadataPath("/.well-known/oauth-protected-resource/other", RESOURCE),
    false
  );
});

test("keeps the advertised scope list aligned with browser tool authorization", () => {
  assert.deepEqual(BROWSER_MCP_SCOPES, ["mcp:read", "mcp:write"]);
});

test("rejects non-HTTPS protected resources", () => {
  assert.throws(
    () => buildProtectedResourceMetadata("http://browsermcp.targetbud.com/mcp"),
    /must use HTTPS/
  );
});
