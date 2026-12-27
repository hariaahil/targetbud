const MAX_INPUT_LENGTH = 2048;
const MAX_RESULTS = 10;
const MAX_CANDIDATES = 14;
const SERP_CONCURRENCY = 3;
const CACHE_TTL_HOURS = 24;
const FETCH_TIMEOUT_MS = 6_000;
const AUTOCOMPLETE_TIMEOUT_MS = 4_000;
const METADATA_TIMEOUT_MS = 4_000;
const MAX_METADATA_BYTES = 200_000;

const SUPPORTED_COUNTRIES = {
  in: "India",
  us: "United States",
  gb: "United Kingdom",
  ca: "Canada",
  au: "Australia"
};

const MULTI_PART_TLDS = new Set([
  "co.uk", "org.uk", "ac.uk", "gov.uk",
  "co.in", "net.in", "org.in", "ac.in", "gov.in",
  "com.au", "net.au", "org.au",
  "co.nz", "co.jp", "com.br", "com.sg"
]);

export function normalizePublicDomain(raw) {
  if (typeof raw !== "string" || !raw.trim() || raw.trim().length > MAX_INPUT_LENGTH) {
    throw new Error("Enter a valid public website domain or URL (for example, target.com).");
  }
  const trimmed = raw.trim();
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    throw new Error("Enter a valid public website domain or URL (for example, target.com).");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Only public HTTP or HTTPS website domains are supported.");
  }
  if (
    url.port &&
    !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443"))
  ) {
    throw new Error("Only standard HTTP and HTTPS ports are supported.");
  }
  const rawHost = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (
    !rawHost ||
    !rawHost.includes(".") ||
    rawHost === "localhost" ||
    rawHost.endsWith(".localhost") ||
    rawHost.endsWith(".local") ||
    rawHost.endsWith(".internal") ||
    rawHost.endsWith(".test") ||
    rawHost.endsWith(".invalid") ||
    rawHost.endsWith(".example") ||
    rawHost.endsWith(".onion") ||
    rawHost.endsWith(".arpa") ||
    /^[0-9.]+$/.test(rawHost) ||
    rawHost.includes(":") ||
    !/^[a-z0-9.-]+$/.test(rawHost)
  ) {
    throw new Error("Only publicly accessible domain names are supported.");
  }
  const normalizedDomain = rawHost.replace(/^www\./, "");
  if (normalizedDomain.length < 3 || normalizedDomain.length > 253) {
    throw new Error("Enter a valid public website domain.");
  }
  return {
    normalizedDomain,
    rawHost,
    origin: `https://${rawHost}`
  };
}

export function matchDomainHost(resultHostname, targetNormalizedDomain) {
  const cleanResult = String(resultHostname || "")
    .toLowerCase()
    .replace(/\.+$/, "")
    .replace(/^www\./, "");
  const cleanTarget = String(targetNormalizedDomain || "")
    .toLowerCase()
    .replace(/\.+$/, "")
    .replace(/^www\./, "");
  if (!cleanResult || !cleanTarget) {
    return { matched: false, resultDomain: cleanResult, isSubdomain: false };
  }
  if (cleanResult === cleanTarget) {
    return { matched: true, resultDomain: cleanResult, isSubdomain: false };
  }
  if (cleanResult.endsWith(`.${cleanTarget}`)) {
    return { matched: true, resultDomain: cleanResult, isSubdomain: true };
  }
  return { matched: false, resultDomain: cleanResult, isSubdomain: false };
}

export function extractBrandLabel(normalizedDomain) {
  const parts = String(normalizedDomain || "").toLowerCase().split(".").filter(Boolean);
  if (parts.length <= 1) return parts[0] || "";
  if (parts.length >= 3) {
    const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
    if (MULTI_PART_TLDS.has(lastTwo)) {
      return parts[parts.length - 3].replace(/-/g, " ");
    }
  }
  return parts[parts.length - 2].replace(/-/g, " ");
}

function decodeHtmlEntities(text) {
  return String(text || "")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\s+/g, " ")
    .trim();
}

function isGoogleOwnedHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  return (
    host === "google.com" ||
    host.endsWith(".google.com") ||
    /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(host) ||
    host.endsWith(".googleusercontent.com") ||
    host.endsWith(".googleadservices.com") ||
    host.endsWith(".googlesyndication.com") ||
    host.endsWith(".doubleclick.net") ||
    host.endsWith(".gstatic.com")
  );
}

export function parseGoogleSerpHtml(html) {
  const source = String(html || "");
  if (!source) return { results: [], blocked: false };

  if (
    /\/sorry\/|unusual traffic from your computer|our systems have detected unusual traffic|g-recaptcha|captcha-form/i.test(
      source
    )
  ) {
    return { results: [], blocked: true };
  }

  let cleaned = source
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, " ");

  const rsoIndex = cleaned.search(/id=["']rso["']/i);
  const searchIndex = cleaned.search(/id=["']search["']/i);
  const startIndex = rsoIndex !== -1 ? rsoIndex : searchIndex !== -1 ? searchIndex : 0;
  let scoped = cleaned.slice(startIndex);

  const bottomAdsIndex = scoped.search(/id=["'](?:bottomads|botstuff|foot)["']/i);
  if (bottomAdsIndex > 0) {
    scoped = scoped.slice(0, bottomAdsIndex);
  }

  const results = [];
  const seenUrls = new Set();

  // Standard Google organic results wrap an <h3> inside an <a href="https://...">
  const linkPattern = /<a\b([^>]*)href=["']([^"']+)["']([^>]*)>([\s\S]*?)<\/a>/gi;
  for (const match of scoped.matchAll(linkPattern)) {
    const attrs = `${match[1]} ${match[3]}`;
    const rawHref = decodeHtmlEntities(match[2]);
    const innerHtml = match[4];
    if (/data-ae=|data-text-ad|adurl=/i.test(attrs)) continue;
    const contextBefore = scoped.slice(Math.max(0, (match.index || 0) - 250), match.index || 0);
    const lastClose = contextBefore.lastIndexOf("</div>");
    const openContext = lastClose >= 0 ? contextBefore.slice(lastClose) : contextBefore;
    if (/data-attrid=["'][^"']*ai_overview|related-question-pair|data-text-ad/i.test(openContext)) continue;
    const h3Match = innerHtml.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i);
    if (!h3Match) continue;

    let resolvedHref = rawHref;
    if (resolvedHref.startsWith("/url?")) {
      try {
        const params = new URL(`https://www.google.com${resolvedHref}`).searchParams;
        resolvedHref = params.get("q") || params.get("url") || "";
      } catch {
        continue;
      }
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(resolvedHref);
    } catch {
      continue;
    }

    if (!["http:", "https:"].includes(parsedUrl.protocol)) continue;
    if (isGoogleOwnedHost(parsedUrl.hostname)) continue;
    if (parsedUrl.pathname.startsWith("/aclk")) continue;

    const cleanUrl = parsedUrl.toString().slice(0, 2048);
    if (seenUrls.has(cleanUrl)) continue;
    seenUrls.add(cleanUrl);

    const title = decodeHtmlEntities(h3Match[1].replace(/<[^>]+>/g, " ")).slice(0, 300);
    results.push({
      position: results.length + 1,
      url: cleanUrl,
      hostname: parsedUrl.hostname.toLowerCase(),
      title
    });

    if (results.length >= 10) break;
  }

  return { results, blocked: false };
}

export function normalizeGatewayResults(data) {
  const rows = Array.isArray(data?.results) ? data.results : [];
  const results = [];
  const seenUrls = new Set();

  for (const row of rows) {
    const isGoogle = Array.isArray(row?.engines)
      ? row.engines.includes("google")
      : String(row?.engine || "").toLowerCase() === "google";
    if (!isGoogle || row?.url_resolved === false) continue;

    const link = row?.link || row?.url;
    let parsedUrl;
    try {
      parsedUrl = new URL(link);
    } catch {
      continue;
    }
    if (!["http:", "https:"].includes(parsedUrl.protocol)) continue;
    if (isGoogleOwnedHost(parsedUrl.hostname)) continue;

    const cleanUrl = parsedUrl.toString().slice(0, 2048);
    if (seenUrls.has(cleanUrl)) continue;
    seenUrls.add(cleanUrl);

    results.push({
      position: results.length + 1,
      url: cleanUrl,
      hostname: parsedUrl.hostname.toLowerCase(),
      title: String(row?.title || "").slice(0, 300)
    });

    if (results.length >= 10) break;
  }

  const suggestions = Array.isArray(data?.suggestions)
    ? data.suggestions.map(item => String(item || "").trim()).filter(Boolean).slice(0, 10)
    : [];

  return { results, suggestions };
}

async function fetchGoogleAutocomplete(seed, country, signal) {
  const url = new URL("https://suggestqueries.google.com/complete/search");
  url.searchParams.set("client", "firefox");
  url.searchParams.set("gl", country);
  url.searchParams.set("hl", "en");
  url.searchParams.set("q", seed);

  const timeout = AbortSignal.timeout(AUTOCOMPLETE_TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await fetch(url.toString(), {
    headers: { accept: "application/json" },
    signal: combined
  });
  if (!response.ok) return [];
  const payload = await response.json().catch(() => null);
  return Array.isArray(payload?.[1])
    ? payload[1].map(item => String(item || "").trim()).filter(Boolean)
    : [];
}

async function fetchSafeHomepageSeed(origin, signal) {
  try {
    let current = origin;
    for (let hop = 0; hop <= 2; hop++) {
      const timeout = AbortSignal.timeout(METADATA_TIMEOUT_MS);
      const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const response = await fetch(current, {
        method: "GET",
        redirect: "manual",
        headers: {
          "user-agent": "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)",
          accept: "text/html,application/xhtml+xml;q=0.9"
        },
        signal: combined
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        if (!location) return [];
        const next = normalizePublicDomain(new URL(location, current).toString());
        current = next.origin;
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel();
        return [];
      }
      const contentType = response.headers.get("content-type") || "";
      if (!/text\/html/i.test(contentType)) {
        await response.body?.cancel();
        return [];
      }
      const reader = response.body?.getReader();
      if (!reader) return [];
      const chunks = [];
      let total = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > MAX_METADATA_BYTES) {
            await reader.cancel();
            break;
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      const bytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      const html = new TextDecoder().decode(bytes);
      const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
      const h1Match = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
      const seeds = [];
      for (const rawText of [titleMatch?.[1], h1Match?.[1]]) {
        if (!rawText) continue;
        const clean = decodeHtmlEntities(rawText.replace(/<[^>]+>/g, " "));
        const primaryPart = clean.split(/\s*[|\-–—:]\s*/)[0]?.trim() || "";
        const words = primaryPart.split(/\s+/).filter(Boolean);
        if (words.length >= 2 && words.length <= 5 && primaryPart.length <= 60) {
          seeds.push(primaryPart.toLowerCase());
        }
      }
      return seeds;
    }
  } catch {
    return [];
  }
  return [];
}

export async function generateCandidateKeywords({ normalizedDomain, origin, country, cachedKeywords = [], signal }) {
  const brand = extractBrandLabel(normalizedDomain);
  const countryName = (SUPPORTED_COUNTRIES[country] || "").toLowerCase();

  const baseSeeds = [
    brand,
    normalizedDomain,
    countryName ? `${brand} ${countryName}` : "",
    `${brand} online`,
    `${brand} store`,
    `${brand} website`,
    `${brand} app`,
    `${brand} login`,
    `${brand} careers`,
    `${brand} customer service`
  ].filter(Boolean);

  const [autoBrand, autoSpace, autoDomain, pageSeeds] = await Promise.all([
    fetchGoogleAutocomplete(brand, country, signal).catch(() => []),
    fetchGoogleAutocomplete(`${brand} `, country, signal).catch(() => []),
    fetchGoogleAutocomplete(normalizedDomain, country, signal).catch(() => []),
    fetchSafeHomepageSeed(origin, signal).catch(() => [])
  ]);

  const combined = [
    ...cachedKeywords,
    ...baseSeeds,
    ...pageSeeds,
    ...autoDomain,
    ...autoBrand,
    ...autoSpace
  ];

  const deduped = [];
  const seen = new Set();
  for (const item of combined) {
    const clean = String(item || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (clean.length < 2 || clean.length > 160) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    deduped.push(clean);
    if (deduped.length >= MAX_CANDIDATES) break;
  }

  return deduped;
}

async function queryGatewaySerp(keyword, country, env, signal) {
  const base = env?.INSIGHTS_SEARXNG_BASE_URL || "https://api.targetbud.com/serp";
  const endpoint = new URL(base);
  endpoint.pathname = endpoint.pathname.replace(/\/+$/, "") + "/search";
  endpoint.searchParams.set("q", keyword);
  endpoint.searchParams.set("format", "json");
  endpoint.searchParams.set("engines", "google");
  endpoint.searchParams.set("language", `en-${country.toUpperCase()}`);
  endpoint.searchParams.set("pageno", "1");

  const headers = env?.SEARXNG_API_KEY ? { Authorization: `Bearer ${env.SEARXNG_API_KEY}` } : {};
  const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await fetch(endpoint.toString(), { headers, signal: combined });
  if (!response.ok) {
    throw new Error(`SERP gateway returned HTTP ${response.status}.`);
  }
  const data = await response.json();
  const normalized = normalizeGatewayResults(data);
  if (normalized.results.length === 0) {
    throw new Error("SERP gateway returned no Google organic results.");
  }
  return normalized;
}

export function normalizeSerperResults(data) {
  const rows = Array.isArray(data?.organic) ? data.organic : [];
  const results = [];
  const seenUrls = new Set();

  for (const row of rows) {
    const link = row?.link || row?.url;
    let parsedUrl;
    try {
      parsedUrl = new URL(link);
    } catch {
      continue;
    }
    if (!["http:", "https:"].includes(parsedUrl.protocol)) continue;
    if (isGoogleOwnedHost(parsedUrl.hostname)) continue;

    const cleanUrl = parsedUrl.toString().slice(0, 2048);
    if (seenUrls.has(cleanUrl)) continue;
    seenUrls.add(cleanUrl);

    const rawPosition = Number(row?.position);
    const position = Number.isInteger(rawPosition) && rawPosition >= 1 && rawPosition <= 10
      ? rawPosition
      : results.length + 1;

    results.push({
      position,
      url: cleanUrl,
      hostname: parsedUrl.hostname.toLowerCase(),
      title: String(row?.title || "").slice(0, 300)
    });

    if (results.length >= 10) break;
  }

  const suggestions = Array.isArray(data?.relatedSearches)
    ? data.relatedSearches.map(item => String(item?.query || "").trim()).filter(Boolean).slice(0, 10)
    : [];

  return { results, suggestions };
}

async function querySerperSerp(keyword, country, device, env, signal) {
  const apiKey = String(env?.SERPER_API_KEY || "").trim();
  if (!apiKey) {
    const err = new Error("Serper API is not configured yet (missing SERPER_API_KEY on the Worker).");
    err.status = 503;
    throw err;
  }

  const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const body = {
    q: keyword,
    gl: country,
    hl: "en",
    num: 10
  };
  if (device === "mobile") {
    body.device = "mobile";
  }

  const response = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: {
      "X-API-KEY": apiKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body),
    signal: combined
  });

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      const err = new Error("Serper API authentication failed. Check SERPER_API_KEY on the Worker.");
      err.status = 503;
      throw err;
    }
    if (response.status === 429) {
      const err = new Error("Serper API rate or credit limit reached. Please try again later.");
      err.status = 429;
      throw err;
    }
    throw new Error(`Serper API returned HTTP ${response.status}.`);
  }

  const data = await response.json();
  return normalizeSerperResults(data);
}

function getSupabaseConfig(env) {
  const url = String(env?.SUPABASE_URL || "").replace(/\/$/, "");
  const serviceKey = String(env?.SUPABASE_SERVICE_ROLE_KEY || "");
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

async function readCachedKeywords(domain, country, device, env, signal) {
  const cfg = getSupabaseConfig(env);
  if (!cfg) return { freshVerified: [], knownKeywords: [] };

  try {
    const cutoff = new Date(Date.now() - CACHE_TTL_HOURS * 60 * 60 * 1000).toISOString();
    const params = new URLSearchParams({
      select: "keyword,position,ranking_url,matched_domain,checked_at",
      domain: `eq.${domain}`,
      search_engine: "eq.google",
      country: `eq.${country}`,
      device: `eq.${device}`,
      checked_at: `gte.${cutoff}`,
      order: "position.asc.nullslast,checked_at.desc",
      limit: "25"
    });
    const timeout = AbortSignal.timeout(4_000);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const response = await fetch(`${cfg.url}/rest/v1/public_organic_keyword_cache?${params.toString()}`, {
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        Accept: "application/json"
      },
      signal: combined
    });
    if (!response.ok) return { freshVerified: [], knownKeywords: [] };
    const rows = await response.json();
    if (!Array.isArray(rows)) return { freshVerified: [], knownKeywords: [] };

    const freshVerified = rows
      .filter(row => Number.isInteger(row.position) && row.position >= 1 && row.position <= 10 && row.ranking_url)
      .slice(0, MAX_RESULTS)
      .map(row => ({
        keyword: row.keyword,
        position: row.position,
        rankingUrl: row.ranking_url,
        domain: row.matched_domain || domain,
        checkedAt: row.checked_at,
        cached: true
      }));

    const knownKeywords = rows.map(row => row.keyword).filter(Boolean);
    return { freshVerified, knownKeywords };
  } catch {
    return { freshVerified: [], knownKeywords: [] };
  }
}

async function writeCachedKeywords(rows, env) {
  const cfg = getSupabaseConfig(env);
  if (!cfg || !rows.length) return false;

  try {
    const response = await fetch(
      `${cfg.url}/rest/v1/public_organic_keyword_cache?on_conflict=domain,keyword,search_engine,country,device`,
      {
        method: "POST",
        headers: {
          apikey: cfg.serviceKey,
          Authorization: `Bearer ${cfg.serviceKey}`,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal"
        },
        body: JSON.stringify(rows),
        signal: AbortSignal.timeout(4_000)
      }
    );
    return response.ok;
  } catch {
    return false;
  }
}

export async function discoverOrganicKeywords(
  { domain, country = "in", device = "desktop", searchEngine = "google", refresh = false },
  env = {},
  signal
) {
  if (String(searchEngine || "google").toLowerCase() !== "google") {
    throw new Error("Only Google search is supported.");
  }
  const normalizedCountry = /^[a-z]{2}$/i.test(country || "") ? country.toLowerCase() : "in";
  const normalizedDevice = device === "mobile" ? "mobile" : "desktop";
  const { normalizedDomain, origin } = normalizePublicDomain(domain);

  const cacheState = await readCachedKeywords(normalizedDomain, normalizedCountry, normalizedDevice, env, signal);

  if (!refresh && cacheState.freshVerified.length > 0) {
    const sorted = cacheState.freshVerified.slice().sort((a, b) => a.position - b.position);
    return {
      domain: normalizedDomain,
      searchEngine: "google",
      country: normalizedCountry,
      countryName: SUPPORTED_COUNTRIES[normalizedCountry] || normalizedCountry.toUpperCase(),
      device: normalizedDevice,
      maxResults: MAX_RESULTS,
      cached: true,
      checkedAt: sorted[0]?.checkedAt || new Date().toISOString(),
      candidateCount: sorted.length,
      candidatesChecked: sorted.map(item => item.keyword),
      results: sorted,
      note: "Showing cached verified Google organic Top 10 results from the last 24 hours. Click Refresh results to run a fresh verification."
    };
  }

  const candidates = await generateCandidateKeywords({
    normalizedDomain,
    origin,
    country: normalizedCountry,
    cachedKeywords: cacheState.knownKeywords,
    signal
  });

  const verified = [];
  const checkedCandidates = [];
  const cacheRows = [];
  const hasSerper = Boolean(String(env?.SERPER_API_KEY || "").trim());
  const hasGateway = Boolean(String(env?.INSIGHTS_SEARXNG_BASE_URL || "").trim());
  if (!hasSerper && !hasGateway) {
    const err = new Error("Serper API is not configured yet (missing SERPER_API_KEY on the Worker).");
    err.status = 503;
    throw err;
  }

  let serpFailures = 0;
  let lastError = null;

  const verifyOne = async (keyword) => {
    let serp;
    try {
      if (hasSerper) {
        serp = await querySerperSerp(keyword, normalizedCountry, normalizedDevice, env, signal);
      } else {
        serp = await queryGatewaySerp(keyword, normalizedCountry, env, signal);
      }
    } catch (err) {
      serpFailures += 1;
      lastError = err;
      return;
    }

    checkedCandidates.push(keyword);
    const checkedAt = new Date().toISOString();
    const top10 = (serp.results || []).slice(0, 10);
    const match = top10.find(item => matchDomainHost(item.hostname, normalizedDomain).matched);

    if (match) {
      const hostInfo = matchDomainHost(match.hostname, normalizedDomain);
      verified.push({
        keyword,
        position: match.position,
        rankingUrl: match.url,
        domain: hostInfo.resultDomain,
        isSubdomain: hostInfo.isSubdomain,
        checkedAt,
        cached: false
      });
      cacheRows.push({
        domain: normalizedDomain,
        keyword,
        search_engine: "google",
        country: normalizedCountry,
        device: normalizedDevice,
        position: match.position,
        ranking_url: match.url,
        matched_domain: hostInfo.resultDomain,
        checked_at: checkedAt
      });
    } else {
      cacheRows.push({
        domain: normalizedDomain,
        keyword,
        search_engine: "google",
        country: normalizedCountry,
        device: normalizedDevice,
        position: null,
        ranking_url: null,
        matched_domain: null,
        checked_at: checkedAt
      });
    }
  };

  for (let i = 0; i < candidates.length; i += SERP_CONCURRENCY) {
    if (signal?.aborted) throw new Error("Request cancelled.");
    if (verified.length >= MAX_RESULTS) break;
    const batch = candidates.slice(i, i + SERP_CONCURRENCY);
    await Promise.all(batch.map(verifyOne));
    if (checkedCandidates.length === 0 && serpFailures > 0) break;
  }

  if (checkedCandidates.length === 0 && serpFailures > 0) {
    const err = new Error(
      lastError?.message ||
        "Google organic search results could not be retrieved right now. Please try again shortly."
    );
    if (lastError?.status) err.status = lastError.status;
    throw err;
  }

  await writeCachedKeywords(cacheRows, env);

  const sortedResults = verified
    .slice()
    .sort((a, b) => a.position - b.position)
    .slice(0, MAX_RESULTS);

  return {
    domain: normalizedDomain,
    searchEngine: "google",
    country: normalizedCountry,
    countryName: SUPPORTED_COUNTRIES[normalizedCountry] || normalizedCountry.toUpperCase(),
    device: normalizedDevice,
    maxResults: MAX_RESULTS,
    cached: false,
    checkedAt: new Date().toISOString(),
    candidateCount: checkedCandidates.length,
    candidatesChecked: checkedCandidates,
    results: sortedResults,
    note:
      sortedResults.length > 0
        ? `Verified ${sortedResults.length} ranking keyword(s) in Google's organic Top 10 out of ${checkedCandidates.length} candidate keywords checked.`
        : `Checked ${checkedCandidates.length} candidate keywords against Google's organic Top 10 for ${SUPPORTED_COUNTRIES[normalizedCountry] || normalizedCountry.toUpperCase()} (${normalizedDevice}); none ranked in the Top 10.`
  };
}
