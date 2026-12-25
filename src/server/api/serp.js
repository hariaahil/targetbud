const timeout = (ms = 12000) => AbortSignal.timeout(ms);

function normalizeResults(rows) {
  return (Array.isArray(rows) ? rows : []).slice(0, 20).map((r, i) => {
    const link = r.link || r.url;
    let host = "";
    try { host = new URL(link).hostname.replace(/^www\./, ""); } catch {}
    return {
      position: Number(r.position || r.rank || r.global_rank || i + 1),
      title: String(r.title || "").slice(0, 500),
      url: String(link || "").slice(0, 2048),
      domain: host,
      snippet: String(r.snippet || r.description || r.content || "").slice(0, 1200),
      provider: "SearXNG"
    };
  }).filter(r => r.url.startsWith("https://") || r.url.startsWith("http://"));
}

async function searxng(query, country, language) {
  const base = process.env.INSIGHTS_SEARXNG_BASE_URL || "https://api.targetbud.com/serp";
  if (!base) throw new Error("Free search is not configured yet. Configure the self-hosted SearXNG service to enable SERP checks.");
  const endpoint = new URL(base);
  endpoint.pathname = endpoint.pathname.replace(/\\/+$/, "") + "/search";
  endpoint.searchParams.set("q", query);
  endpoint.searchParams.set("format", "json");
  endpoint.searchParams.set("language", language + "-" + country.toUpperCase());
  endpoint.searchParams.set("pageno", "1");
  const response = await fetch(endpoint, {
    headers: process.env.SEARXNG_API_KEY ? { Authorization: "Bearer " + process.env.SEARXNG_API_KEY } : {},
    signal: timeout(12000)
  });
  if (!response.ok) throw new Error("Free search service returned HTTP " + response.status + ".");
  const data = await response.json();
  return {
    provider: "SearXNG",
    results: normalizeResults(data.results),
    relatedSearches: (data.suggestions || []).slice(0, 10),
    peopleAlsoAsk: [],
    totalResults: data.number_of_results ?? null,
    note: "Free metasearch results; not an exact Google ranking position."
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  try {
    const query = typeof req.body?.query === "string" ? req.body.query.trim() : "";
    if (query.length < 2 || query.length > 160) return res.status(400).json({ error: "Enter a keyword between 2 and 160 characters." });
    const country = /^[a-z]{2}$/i.test(req.body?.country || "") ? req.body.country.toLowerCase() : "in";
    const language = /^[a-z]{2}$/i.test(req.body?.language || "") ? req.body.language.toLowerCase() : "en";
    const device = req.body?.device === "mobile" ? "mobile" : "desktop";
    const allowed = req.cloudflareRateLimitApplied ? true : null;
    if (allowed === null) return res.status(503).json({ error: "Search usage controls are temporarily unavailable." });
    if (!allowed) return res.status(429).json({ error: "Search limit reached temporarily. Please try again shortly." });

    const result = await searxng(query, country, language);
    const target = String(req.body?.targetDomain || "").toLowerCase().replace(/^www\./, "");
    const matched = target ? result.results.find(x => x.domain === target || x.domain.endsWith("." + target)) : null;
    return res.status(200).json({
      query, country, language, device,
      checkedAt: new Date().toISOString(),
      resultCount: result.results.length,
      matchedPosition: matched?.position ?? null,
      matchedUrl: matched?.url ?? null,
      ...result
    });
  } catch (error) {
    return res.status(503).json({
      error: error.message || "Free search is temporarily unavailable.",
      setup: "SERP checks use the self-hosted SearXNG service only. No paid search provider is used."
    });
  }
}
