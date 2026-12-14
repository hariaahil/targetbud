export function getAppForHost(hostname = "") {
  const host = String(hostname).trim().toLowerCase().replace(/\.$/, "");
  const siteForgePreview = /^targetbud-siteforge\.[a-z0-9-]+\.workers\.dev$/.test(host);
  return host === "site.targetbud.com" || host === "siteforge.targetbud.com" || siteForgePreview
    ? "siteforge"
    : "targetbud";
}
