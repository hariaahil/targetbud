import { analyzeHtml } from "./page-analyzer.js";
const USER_AGENT = "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)";
const MAX_PAGES = 100;
const CONCURRENCY = 3;
const MAX_HTML_BYTES = 1_000_000;
const TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 4;

function normalizeUrl(raw, origin, base = origin) {
  const url = new URL(raw, base);
  if (url.origin !== origin || !["http:", "https:"].includes(url.protocol) ||
      url.username || url.password ||
      (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443")))) {
    throw new Error("Only public URLs on the submitted website's origin can be crawled.");
  }
  url.hash = "";
  return url;
}

function robotsRules(text, agent = "Googlebot") {
  const groups = [];
  let group = null;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.split("#", 1)[0].trim();
    const i = line.indexOf(":");
    if (!line || i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const value = line.slice(i + 1).trim();
    if (key === "user-agent" && value) {
      if (!group || group.rules.length) { group = { agents: [], rules: [] }; groups.push(group); }
      group.agents.push(value.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && group) {
      group.rules.push({ allow: key === "allow", path: value });
    }
  }
  const exact = groups.filter(g => g.agents.includes(agent.toLowerCase()));
  const selected = exact.length ? exact : groups.filter(g => g.agents.includes("*"));
  return selected.flatMap(g => g.rules);
}

function allowedByRobots(url, rules) {
  const path = url.pathname + url.search;
  let best = null;
  for (const rule of rules) {
    if (!rule.path) continue;
    const terminal = rule.path.endsWith("$");
    const pattern = terminal ? rule.path.slice(0, -1) : rule.path;
    const special = "\\.+?^${}()|[]";
    let expression = "^";
    for (const character of pattern) {
      if (character === "*") expression += ".*";
      else if (special.includes(character)) expression += "\\" + character;
      else expression += character;
    }
    if (terminal) expression += "$";
    let match = false;
    try { match = new RegExp(expression).test(path); } catch {}
    const specificity = pattern.replace(/\*/g, "").length;
    if (match && (!best || specificity > best.specificity ||
      (specificity === best.specificity && rule.allow && !best.allow))) best = { ...rule, specificity };
  }
  return !best || best.allow;
}
async function readHtml(response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_HTML_BYTES) {
        await reader.cancel();
        throw new Error("Page exceeded the 1 MB HTML limit.");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}

function decode(value) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}

function tagAttributes(tag) {
  const attrs = {};
  for (const m of tag.matchAll(/([a-z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

function inspectPage(html, finalUrl, headers, status, origin) {
  const title = decode(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]*>/g, " ") || "").replace(/\s+/g, " ");
  const descriptionTag = [...html.matchAll(/<meta\b[^>]*>/gi)].map(m => tagAttributes(m[0])).find(a => (a.name || "").toLowerCase() === "description");
  const robotsTag = [...html.matchAll(/<meta\b[^>]*>/gi)].map(m => tagAttributes(m[0])).find(a => (a.name || "").toLowerCase() === "robots");
  const canonicalTag = [...html.matchAll(/<link\b[^>]*>/gi)].map(m => tagAttributes(m[0])).find(a => (a.rel || "").toLowerCase().split(/\s+/).includes("canonical"));
  let canonical = "";
  let canonicalSameOrigin = false;
  if (canonicalTag?.href) {
    try {
      const candidate = normalizeUrl(canonicalTag.href, origin, finalUrl);
      canonical = candidate.toString();
      canonicalSameOrigin = true;
    } catch { canonical = canonicalTag.href.slice(0, 500); }
  }
  const links = new Set();
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi)) {
    const raw = (m[1] || m[2] || m[3] || "").trim();
    if (!raw || /^(mailto:|tel:|javascript:|data:)/i.test(raw)) continue;
    try {
      const target = normalizeUrl(raw, origin, finalUrl);
      if (!/\.(?:pdf|jpg|jpeg|png|gif|webp|svg|zip|xml|json|css|js|ico|woff2?)(?:$|\?)/i.test(target.pathname)) links.add(target.toString());
    } catch {}
  }
  return {
    url: finalUrl, status, title, description: descriptionTag?.content || "",
    canonical, canonicalSameOrigin,
    noindex: /noindex/i.test(robotsTag?.content || "") || /noindex/i.test(headers.get("x-robots-tag") || ""),
    links: [...links]
  };
}

async function fetchPage(rawUrl, requestSignal, origin) {
  let url = normalizeUrl(rawUrl, origin);
  let redirects = 0;
  const visited = new Set();
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (visited.has(url.toString())) throw new Error("Redirect loop detected.");
    visited.add(url.toString());
    let response;
    let lastError;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const signal = requestSignal ? AbortSignal.any([requestSignal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS);
        response = await fetch(url.toString(), {
          method: "GET", redirect: "manual",
          headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml;q=0.9" },
          signal
        });
        if (![408, 425, 429, 500, 502, 503, 504].includes(response.status) || attempt === 1) break;
        await response.body?.cancel();
      } catch (error) {
        lastError = error;
        if (requestSignal?.aborted) throw new Error("Crawl cancelled by the user.");
        if (attempt === 1) throw error;
      }
    }
    if (!response) throw lastError || new Error("Page request failed.");
    if ([301,302,303,307,308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || hop === MAX_REDIRECTS) throw new Error("Redirect limit exceeded.");
      url = normalizeUrl(location, origin, url);
      redirects++;
      continue;
    }
    const contentType = response.headers.get("content-type") || "";
    if (response.status >= 200 && response.status < 300 && !/text\/html|application\/xhtml\+xml/i.test(contentType)) {
      await response.body?.cancel();
      return { url: url.toString(), status: response.status, error: "Skipped: response is not HTML.", redirects };
    }
    if (response.status < 200 || response.status >= 300) {
      await response.body?.cancel();
      return { url: url.toString(), status: response.status, error: "HTTP " + response.status, redirects };
    }
    const html = await readHtml(response);
    const pageAudit = analyzeHtml(html, url.toString(), response.headers, response.status);
    return {
      ...inspectPage(html, url.toString(), response.headers, response.status, origin),
      redirects,
      audit: pageAudit
    };
  }
  throw new Error("Unable to retrieve page.");
}

async function loadRobots(origin, requestSignal) {
  const signal = requestSignal ? AbortSignal.any([requestSignal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS);
  const response = await fetch(origin + "/robots.txt", {
    headers: { "user-agent": USER_AGENT }, redirect: "manual", signal
  });
  if ([301, 302, 303, 307, 308].includes(response.status)) {
    await response.body?.cancel();
    throw new Error("robots.txt redirects are not followed; crawl stopped for safety.");
  }
  if (response.status === 404) return { found: false, rules: [], status: 404 };
  if (!response.ok) throw new Error("robots.txt returned HTTP " + response.status + "; crawl stopped for safety.");
  const text = await response.text();
  if (text.length > 100_000) throw new Error("robots.txt exceeded the 100 KB safety limit.");
  return { found: true, rules: robotsRules(text, "Googlebot"), status: response.status };
}

async function runPool(items, concurrency, worker) {
  let next = 0;
  const results = new Array(items.length);
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

export async function crawlTargetBud(requestedDomain, requestSignal) {
  const sitemap = await (await import("./sitemap-discovery.js")).discoverSitemap(requestedDomain);
  const origin = sitemap.origin;
  const robots = await loadRobots(origin, requestSignal);
  const candidates = [];
  const candidateSet = new Set();
  for (const candidate of sitemap.urls) {
    try {
      const normalized = normalizeUrl(candidate, origin).toString();
      if (!candidateSet.has(normalized)) {
        candidateSet.add(normalized);
        candidates.push(normalized);
      }
    } catch { /* Sitemap discovery rejects invalid and off-origin locations. */ }
  }
  if (!candidates.length) {
    throw new Error("No valid same-domain URLs were found in the website's sitemap. Publish a sitemap and reference it in robots.txt, or add /sitemap.xml.");
  }

  const pages = [];
  const errors = [];
  const canonicalOwners = new Map();
  const crawlQueue = [];
  for (const candidate of candidates) {
    if (allowedByRobots(new URL(candidate), robots.rules)) crawlQueue.push(candidate);
    else pages.push({ url: candidate, status: 0, state: "blocked", error: "Disallowed by Googlebot robots.txt rules; URL was not requested." });
  }

  let next = 0;
  let fetchedCount = 0;
  while (next < crawlQueue.length && fetchedCount < MAX_PAGES) {
    if (requestSignal?.aborted) throw new Error("Crawl cancelled by the user.");
    const batch = crawlQueue.slice(next, next + Math.min(CONCURRENCY, MAX_PAGES - fetchedCount));
    next += batch.length;
    fetchedCount += batch.length;
    const results = await runPool(batch, CONCURRENCY, async pageUrl => {
      try { return await fetchPage(pageUrl, requestSignal, origin); }
      catch (error) { return { url: pageUrl, status: 0, error: error.message || "Fetch failed." }; }
    });
    for (const result of results) {
      const page = { ...result, state: result.error ? "failed" : "crawled" };
      if (result.canonical && result.canonicalSameOrigin) {
        const owner = canonicalOwners.get(result.canonical);
        if (owner) page.duplicateOf = owner;
        else canonicalOwners.set(result.canonical, result.url);
      }
      pages.push(page);
      if (result.error) errors.push({ url: result.url, message: result.error });
    }
  }

  const crawledPages = pages.filter(page => page.state === "crawled" && page.audit);
  const allChecks = crawledPages.flatMap(page => page.audit.checks.map(check => ({
    ...check, url: page.url, pageTitle: page.audit.page.title || page.title || ""
  })));
  const issueMap = new Map();
  for (const check of allChecks) {
    let issue = issueMap.get(check.issueKey);
    if (!issue) {
      issue = { issueKey: check.issueKey, name: check.name, good: 0, warn: 0, bad: 0, affectedUrls: [], examples: [] };
      issueMap.set(check.issueKey, issue);
    }
    issue[check.status] = (issue[check.status] || 0) + 1;
    if (check.status !== "good") {
      issue.affectedUrls.push(check.url);
      if (issue.examples.length < 5) issue.examples.push({ url: check.url, detail: check.detail, status: check.status });
    }
  }
  const issues = [...issueMap.values()].map(issue => ({
    ...issue,
    checked: issue.good + issue.warn + issue.bad,
    affectedPageCount: issue.affectedUrls.length
  })).sort((a, b) => (b.bad - a.bad) || (b.warn - a.warn) || a.name.localeCompare(b.name));
  const passedChecks = allChecks.filter(check => check.status === "good").length;
  const warningChecks = allChecks.filter(check => check.status === "warn").length;
  const failedChecks = allChecks.filter(check => check.status === "bad").length;
  const totalChecks = allChecks.length;
  const analyzedCount = crawledPages.length;

  return {
    domain: sitemap.domain,
    origin,
    checkedAt: new Date().toISOString(),
    summary: {
      discovered: candidates.length,
      crawled: crawledPages.length,
      analyzed: analyzedCount,
      blocked: pages.filter(page => page.state === "blocked").length,
      failed: pages.filter(page => page.state === "failed").length,
      duplicates: pages.filter(page => page.duplicateOf).length,
      totalChecks,
      passedChecks,
      warningChecks,
      failedChecks,
      healthScore: totalChecks ? Math.round((passedChecks / totalChecks) * 100) : 0,
      limit: MAX_PAGES,
      truncated: crawlQueue.length > MAX_PAGES
    },
    siteAudit: { totalChecks, passed: passedChecks, warnings: warningChecks, failed: failedChecks, issues },
    robots: { found: robots.found, status: robots.status, rulesChecked: robots.rules.length, policy: "Googlebot" },
    sitemap: { discovered: sitemap.totalUrls, sourcesChecked: sitemap.sitemapSources.length, sources: sitemap.sitemapSources },
    pages,
    errors
  };
}
