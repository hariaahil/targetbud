const timeout = (ms = 15000) => AbortSignal.timeout(ms);
const PAGE_SIZE = 10;
const MAX_PAGES = 10;
const MAX_RESULTS = PAGE_SIZE * MAX_PAGES;

function isGoogleResult(row) {
  return Array.isArray(row?.engines)
    ? row.engines.includes("google")
    : String(row?.engine || "").toLowerCase() === "google";
}

function normalizeResults(rows, page) {
  return (Array.isArray(rows) ? rows : []).map((row, index) => {
    if (!isGoogleResult(row) || row.url_resolved === false) return null;
    const link = row.link || row.url;
    let parsed;
    try { parsed = new URL(link); } catch { return null; }
    if (!["https:", "http:"].includes(parsed.protocol) || !parsed.hostname ||
        parsed.hostname === "url" || /(^|\.)google\.com$/i.test(parsed.hostname)) return null;
    const localPosition = Number(row.positions?.[0] || row.position || row.rank || index + 1);
    return {
      position: (page - 1) * PAGE_SIZE + (Number.isInteger(localPosition) && localPosition > 0 ? localPosition : index + 1),
      title: String(row.title || "").slice(0, 500),
      url: parsed.toString().slice(0, 2048),
      domain: parsed.hostname.replace(/^www\./i, "").toLowerCase(),
      snippet: String(row.snippet || row.description || row.content || "").slice(0, 1200),
      provider: "Google"
    };
  }).filter(Boolean);
}

function googleIsUnresponsive(data) {
  return (data?.unresponsive_engines || []).some(entry => {
    const name = Array.isArray(entry) ? entry[0] : entry;
    return String(name || "").toLowerCase().includes("google");
  });
}

async function googleSearch(query, country, language, targetDomain) {
  const base = process.env.INSIGHTS_SEARXNG_BASE_URL || "https://api.targetbud.com/serp";
  const endpoint = new URL(base);
  endpoint.pathname = endpoint.pathname.replace(/\/+$/, "") + "/search";
  const headers = process.env.SEARXNG_API_KEY ? { Authorization: "Bearer " + process.env.SEARXNG_API_KEY } : {};
  const results = [];
  const seen = new Set();
  let pagesChecked = 0;
  let rawResultCount = 0;
  let unresolvedCount = 0;
  let relatedSearches = [];
  let partial = false;
  let exhausted = false;
  let matched = null;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const pageUrl = new URL(endpoint);
    pageUrl.searchParams.set("q", query);
    pageUrl.searchParams.set("format", "json");
    pageUrl.searchParams.set("engines", "google");
    pageUrl.searchParams.set("language", language + "-" + country.toUpperCase());
    pageUrl.searchParams.set("pageno", String(page));

    let response;
    try {
      response = await fetch(pageUrl, { headers, signal: timeout() });
    } catch (error) {
      if (page === 1) throw error;
      partial = true;
      break;
    }
    if (!response.ok) {
      if (page === 1) throw new Error("Google search service returned HTTP " + response.status + ".");
      partial = true;
      break;
    }

    const data = await response.json();
    pagesChecked++;
    const rows = Array.isArray(data.results) ? data.results.filter(isGoogleResult) : [];
    rawResultCount += rows.length;
    const normalized = normalizeResults(rows, page);
    unresolvedCount += rows.length - normalized.length;
    if (page === 1) relatedSearches = (data.suggestions || []).slice(0, 10);

    for (const result of normalized) {
      if (seen.has(result.url)) continue;
      seen.add(result.url);
      results.push(result);
    }

    matched = targetDomain
      ? results.find(result => result.domain === targetDomain || result.domain.endsWith("." + targetDomain))
      : null;
    if (matched) break;
    if (googleIsUnresponsive(data)) {
      partial = true;
      break;
    }
    if (rows.length === 0) {
      exhausted = true;
      break;
    }
  }

  const observationComplete = Boolean(matched) ||
    (!partial && unresolvedCount === 0 && (exhausted || pagesChecked === MAX_PAGES));
  let note;
  if (matched) {
    note = "Google organic results only; " + targetDomain + " was found at position " + matched.position + " within the first 100 results.";
  } else if (observationComplete) {
    note = "Google organic results only; target domain was not found in the " + rawResultCount + " results checked (maximum 100).";
  } else {
    note = "Google-only scan incomplete after " + pagesChecked + " page(s). " + unresolvedCount + " result URL(s) could not be resolved or Google limited the request; absence is inconclusive.";
  }

  return {
    provider: "Google",
    results,
    relatedSearches,
    peopleAlsoAsk: [],
    totalResults: rawResultCount,
    pagesChecked,
    scanLimit: MAX_RESULTS,
    unresolvedCount,
    observationComplete,
    note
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

    const target = String(req.body?.targetDomain || "").toLowerCase().replace(/^www\./, "");
    const result = await googleSearch(query, country, language, target);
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
      error: error.message || "Google search is temporarily unavailable.",
      setup: "Position Tracking uses Google organic web results only. No paid SERP provider or alternative search engine is used."
    });
  }
}
