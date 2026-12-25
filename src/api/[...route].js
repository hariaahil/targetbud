// Single Vercel function router for Hobby-plan function-count limits.
const handlers = {
  analyze: () => import("../server/api/analyze.js"),
  "deep-audit": () => import("../server/api/deep-audit.js"),
  "seo-agency": () => import("../server/api/seo-agency.js"),
  "seo-backlink-monitor": () => import("../server/api/seo-backlink-monitor.js"),
  "seo-competitor-monitor": () => import("../server/api/seo-competitor-monitor.js"),
  "seo-crawl-jobs": () => import("../server/api/seo-crawl-jobs.js"),
  "seo-crawl-worker": () => import("../server/api/seo-crawl-worker.js"),
  "seo-enhancements": () => import("../server/api/seo-enhancements.js"),
  "seo-gbp": () => import("../server/api/seo-gbp.js"),
  "seo-history": () => import("../server/api/seo-history.js"),
  "seo-keyword-discovery": () => import("../server/api/seo-keyword-discovery.js"),
  "seo-report-delivery": () => import("../server/api/seo-report-delivery.js"),
  "seo-suite": () => import("../server/api/seo-suite.js"),
  "seo-tracking": () => import("../server/api/seo-tracking.js"),
  serp: () => import("../server/api/serp.js"),
  "siteforge-ai": () => import("../server/api/siteforge-ai.js"),
  technical: () => import("../server/api/technical.js")
};

export default async function handler(req, res) {
  const segments = new URL(req.url, "https://targetbud.invalid").pathname.split("/").filter(Boolean);
  const name = segments.length === 2 && segments[0] === "api" ? segments[1] : "";
  const load = handlers[name];
  if (!load) return res.status(404).json({ error: "API route not found." });
  try {
    const mod = await load();
    return mod.default(req, res);
  } catch {
    return res.status(500).json({ error: "API route failed to load." });
  }
}
