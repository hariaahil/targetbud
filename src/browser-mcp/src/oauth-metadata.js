export const BROWSER_MCP_SCOPES = Object.freeze(["mcp:read", "mcp:write"]);

const WELL_KNOWN_RESOURCE_PATH = "/.well-known/oauth-protected-resource";

export function protectedResourceMetadataPath(resource) {
  const resourceUrl = new URL(resource);
  return WELL_KNOWN_RESOURCE_PATH + (resourceUrl.pathname === "/" ? "" : resourceUrl.pathname);
}

export function isProtectedResourceMetadataPath(pathname, resource) {
  return pathname === WELL_KNOWN_RESOURCE_PATH ||
    pathname === protectedResourceMetadataPath(resource);
}

export function buildProtectedResourceMetadata(resource) {
  const resourceUrl = new URL(resource);
  if (resourceUrl.protocol !== "https:") {
    throw new TypeError("The MCP protected resource must use HTTPS.");
  }

  return {
    resource: resourceUrl.href,
    authorization_servers: [resourceUrl.origin],
    scopes_supported: [...BROWSER_MCP_SCOPES],
    bearer_methods_supported: ["header"]
  };
}
