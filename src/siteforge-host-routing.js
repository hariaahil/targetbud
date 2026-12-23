function normalizeHost(hostname = "") {
  return String(hostname).trim().toLowerCase().replace(/\.$/, "");
}

export function getAppForHost(hostname = "") {
  const host = normalizeHost(hostname);
  const siteForgePreview = /^targetbud-siteforge\.[a-z0-9-]+\.workers\.dev$/.test(host) || host === "siteforge-branding-preview-targetbud1.thari6262.workers.dev";
  return host === "siteforge.targetbud.com" || siteForgePreview
    ? "siteforge"
    : "targetbud";
}
