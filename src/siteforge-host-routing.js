export function getAppForHost(hostname = "") {
  const host = String(hostname).trim().toLowerCase().replace(/\.$/, "");
  return host === "site.targetbud.com" || host === "siteforge.targetbud.com"
    ? "siteforge"
    : "targetbud";
}
