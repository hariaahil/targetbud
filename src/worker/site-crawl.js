import { analyzeHtml } from "./page-analyzer.js";
import { buildAdvancedTechnicalFindings } from "./advanced-technical.js";
import { discoverSitemap } from "./sitemap-discovery.js";
import { parseRobotsRules as robotsRules, isRobotsAllowed as allowedByRobots } from "./robots.js";
import { buildExtendedReport, runOriginProbes } from "./extended-checks.js";

const USER_AGENT = "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)";
const MAX_PAGES = 100;
const MAX_BLOCKED_SAMPLES = 100;
const MAX_LINKS_PER_PAGE = 500;
const MAX_GRAPH_EDGES = 5000;
const MAX_GRAPH_NODES = 5000;
const MAX_BROKEN_LINK_EXAMPLES = 500;
const MAX_REDIRECT_LINK_EXAMPLES = 500;
const MAX_SITEMAP_NOT_LINKED_EXAMPLES = 200;
const CONCURRENCY = 3;
const MAX_HTML_BYTES = 1_000_000;
const TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 4;
const ASSET_PATH = /\.(?:pdf|jpg|jpeg|png|gif|webp|avif|svg|zip|xml|json|css|js|ico|woff2?|ttf|eot|mp4|webm|mp3|txt)(?:$|\?)/i;
const TRACKING_PARAM = /^(?:utm_.+|gclid|dclid|fbclid|msclkid|mc_cid|mc_eid|_ga)$/i;

function normalizeUrl(raw, origin, base = origin) {
  const url = new URL(raw, base);
  if (url.origin !== origin || !["http:", "https:"].includes(url.protocol) ||
      url.username || url.password ||
      (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443")))) {
    throw new Error("Only public URLs on the submitted website's origin can be crawled.");
  }
  url.hash = "";
  const kept = [...url.searchParams.entries()].filter(([key]) => !TRACKING_PARAM.test(key));
  url.search = "";
  for (const [key, value] of kept) url.searchParams.append(key, value);
  return url;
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
  return String(value || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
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
  const metaTags = [...html.matchAll(/<meta\b[^>]*>/gi)].map(m => tagAttributes(m[0]));
  const descriptionTag = metaTags.find(a => (a.name || "").toLowerCase() === "description");
  const robotsTag = metaTags.find(a => (a.name || "").toLowerCase() === "robots");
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
  const links = [];
  const seen = new Set();
  let linksTruncated = false;
  let malformedLinkCount = 0;
  let longLinkCount = 0;
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const attrs = tagAttributes("<a " + m[1] + ">");
    const raw = (attrs.href || "").trim();
    if (!raw || /^(mailto:|tel:|javascript:|data:|sms:)/i.test(raw)) continue;
    if (raw.length > 2000) { longLinkCount++; continue; }
    try {
      const parsed = new URL(raw, finalUrl);
      const rel = (attrs.rel || "").toLowerCase().split(/\s+/).filter(Boolean);
      const external = parsed.origin !== origin;
      if (!external && (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || ASSET_PATH.test(parsed.pathname))) continue;
      if (external && !["http:", "https:"].includes(parsed.protocol)) continue;
      parsed.hash = "";
      const target = external ? parsed.toString() : normalizeUrl(parsed.toString(), origin, finalUrl).toString();
      const key = target + "|" + (external ? "external" : "internal");
      if (!seen.has(key)) {
        if (links.length >= MAX_LINKS_PER_PAGE) {
          linksTruncated = true;
          break;
        }
        seen.add(key);
        links.push({ url: target, rawHref: raw, type: external ? "external" : "internal", nofollow: rel.includes("nofollow") || rel.includes("sponsored") || rel.includes("ugc"), anchor: decode(m[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")).slice(0, 160) });
      }
    } catch { malformedLinkCount++; }
  }
  const bodyHtml = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || "";
  const textContent = bodyHtml
    .replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(?:br|hr)\b[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ").trim();
  return {
    url: finalUrl, status, title, description: descriptionTag?.content || "",
    canonical, canonicalSameOrigin,
    noindex: /noindex/i.test(robotsTag?.content || "") || /noindex/i.test(headers.get("x-robots-tag") || ""),
    links, linksTruncated, malformedLinkCount, longLinkCount, textContent
  };
}

async function contentFingerprint(text) {
  const normalized = String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalized));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function fetchPage(rawUrl, requestSignal, origin, robotsRules) {
  const requestedUrl = normalizeUrl(rawUrl, origin).toString();
  const fetchStartedAt = Date.now();
  let url = new URL(requestedUrl);
  let redirects = 0;
  const redirectChain = [];
  const visited = new Set();
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (visited.has(url.toString())) { const error = new Error("Redirect loop detected."); error.redirectChain = redirectChain; throw error; }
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
        if (requestSignal?.aborted) throw new Error("Crawl cancelled by the user.");
        await new Promise(resolve => setTimeout(resolve, 200 * (attempt + 1)));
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
      if (!location || hop === MAX_REDIRECTS) { const error = new Error("Redirect limit exceeded."); error.redirectChain = redirectChain; throw error; }
      redirectChain.push({ from: url.toString(), status: response.status, location });
      try { url = normalizeUrl(location, origin, url); } catch (cause) { const error = new Error("Unsafe redirect destination was not requested: " + (cause.message || "invalid target")); error.redirectChain = redirectChain; throw error; }
      if (!allowedByRobots(url, robotsRules)) {
        const blocked = new Error("Redirect target is disallowed by Googlebot robots.txt rules and was not requested.");
        blocked.name = "RobotsBlockedError";
        blocked.redirectChain = redirectChain;
        throw blocked;
      }
      redirects++;
      continue;
    }
    const contentType = response.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
      await response.body?.cancel();
      return {
        requestedUrl, url: url.toString(), status: response.status, redirects, redirectChain,
        skipped: response.status >= 200 && response.status < 300,
        skipReason: response.status >= 200 && response.status < 300 ? "Skipped: response is not HTML." : undefined,
        error: response.status < 200 || response.status >= 300 ? "HTTP " + response.status + " (non-HTML response)." : undefined
      };
    }
    const html = await readHtml(response);
    const audit = analyzeHtml(html, url.toString(), response.headers, response.status);
    const inspected = inspectPage(html, url.toString(), response.headers, response.status, origin);
    const fingerprint = await contentFingerprint(inspected.textContent);
    const { textContent, ...pageData } = inspected;
    return { ...pageData, requestedUrl, redirects, redirectChain, fingerprint, audit, ...(requestedUrl === origin + "/" ? { _capture: { rawHtml: html, headers: response.headers, url: url.toString(), status: response.status, redirectCount: redirects, timingMs: Date.now() - fetchStartedAt } } : {}) };
  }
  throw new Error("Unable to retrieve page.");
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

export async function crawlTargetBud(requestedDomain, requestSignal, options = {}) {
  const sitemap = await discoverSitemap(requestedDomain, requestSignal);
  const origin = sitemap.origin;
  const robots = { found: sitemap.robots.found, status: sitemap.robots.status, rules: sitemap.robots.rules || [], rawText: sitemap.robots.rawText || "" };
  let homepageCapture = null;
  if (robots.status !== 404 && (!robots.found || robots.status < 200 || robots.status >= 300)) {
    throw new Error("robots.txt could not be read successfully; the crawl stopped for safety.");
  }
  const sitemapUrls = [];
  const sitemapSet = new Set();
  for (const candidate of sitemap.urls) {
    try {
      const normalized = normalizeUrl(candidate, origin).toString();
      if (!sitemapSet.has(normalized)) { sitemapSet.add(normalized); sitemapUrls.push(normalized); }
    } catch {}
  }

  const rootUrl = origin + "/";
  const queue = [];
  const queued = new Set();
  const visited = new Set();
  const pages = [];
  const errors = [];
  const edgeMap = new Map();
  const depthByUrl = new Map();
  const sourceByUrl = new Map();
  const blocked = new Set();
  const discoveredCandidates = new Set(sitemapUrls);
  const internalLinkCandidates = new Set();
  discoveredCandidates.add(rootUrl);
  const addCandidate = (raw, depth, source) => {
    let normalized;
    try { normalized = normalizeUrl(raw, origin).toString(); } catch { return; }
    discoveredCandidates.add(normalized);
    if (source === "internal-link" && normalized !== rootUrl) internalLinkCandidates.add(normalized);
    if (depth !== null && (!depthByUrl.has(normalized) || depth < depthByUrl.get(normalized))) depthByUrl.set(normalized, depth);
    if (sourceByUrl.get(normalized) !== "internal-link" && source === "internal-link") sourceByUrl.set(normalized, source);
    else if (!sourceByUrl.has(normalized)) sourceByUrl.set(normalized, source);
    if (visited.has(normalized) || queued.has(normalized)) return;
    if (!allowedByRobots(new URL(normalized), robots.rules)) {
      blocked.add(normalized);
      return;
    }
    queued.add(normalized);
    queue.push({ url: normalized, depth, source });
  };

  // Start from the homepage so pages omitted from a sitemap can still be discovered.
  addCandidate(rootUrl, 0, "homepage");
  let fetchedCount = 0;
  let sitemapSeedsAdded = false;
  while ((queue.length || !sitemapSeedsAdded) && fetchedCount < MAX_PAGES) {
    if (requestSignal?.aborted) throw new Error("Crawl cancelled by the user.");
    if (!queue.length && !sitemapSeedsAdded) {
      sitemapSeedsAdded = true;
      for (const url of sitemapUrls) addCandidate(url, null, "sitemap");
      if (!queue.length) break;
    }
    const batch = queue.splice(0, Math.min(CONCURRENCY, MAX_PAGES - fetchedCount));
    if (!batch.length) break;
    fetchedCount += batch.length;
    const results = await runPool(batch, CONCURRENCY, async item => {
      try { return await fetchPage(item.url, requestSignal, origin, robots.rules); }
      catch (error) { if (requestSignal?.aborted) throw new Error("Crawl cancelled by the user."); return { requestedUrl: item.url, url: item.url, status: 0, redirects: error?.redirectChain?.length || 0, redirectChain: error?.redirectChain || [], blocked: error?.name === "RobotsBlockedError", error: error.message || "Fetch failed." }; }
    });
    for (let index = 0; index < results.length; index++) {
      const result = results[index];
      const candidate = batch[index];
      const extractedLinks = result.links || [];
      const externalLinks = extractedLinks.filter(link => link.type === "external");
      const { links: _links, _capture, ...pageResult } = result;
      if (_capture && !homepageCapture) homepageCapture = _capture;
      const page = {
        ...pageResult,
        externalLinks: externalLinks.slice(0, 25),
        externalLinkCount: externalLinks.length,
        state: result.blocked ? "blocked" : result.skipped ? "skipped" : result.error ? "failed" : "crawled",
        depth: candidate.depth,
        discoverySource: candidate.source
      };
      visited.add(candidate.url);
      if (result.url && result.url !== candidate.url) visited.add(result.url);
      pages.push(page);
      if (result.error) errors.push({ url: candidate.url, message: result.error });
      const internalLinks = extractedLinks.filter(link => link.type === "internal");
      for (const link of internalLinks) {
        const target = link.url;
        const edgeKey = candidate.url + "=>" + target;
        if (!edgeMap.has(edgeKey)) edgeMap.set(edgeKey, { source: candidate.url, target, rawHref: link.rawHref || link.url, anchor: link.anchor, nofollow: link.nofollow, status: "pending" });
        addCandidate(target, candidate.depth === null ? null : candidate.depth + 1, "internal-link");
      }
    }
    // Once homepage/internal-link discovery has progressed, add sitemap-only URLs.
    if (!queue.length && !sitemapSeedsAdded) {
      sitemapSeedsAdded = true;
      for (const url of sitemapUrls) addCandidate(url, null, "sitemap");
    }
  }

  const blockedPageUrls = new Set(pages.filter(page => page.state === "blocked").map(page => page.requestedUrl || page.url));
  const redirectBlockedCount = [...blockedPageUrls].filter(url => !blocked.has(url)).length;
  const blockedCount = blocked.size + redirectBlockedCount;
  for (const url of blocked) {
    if (blockedPageUrls.has(url)) continue;
    if (blockedPageUrls.size >= MAX_BLOCKED_SAMPLES) break;
    pages.push({ url, requestedUrl: url, status: 0, state: "blocked", error: "Disallowed by Googlebot robots.txt rules; URL was not requested.", depth: depthByUrl.get(url) ?? null, discoverySource: sourceByUrl.get(url) || "internal-link" });
    blockedPageUrls.add(url);
  }
  const blockedExamplesShown = blockedPageUrls.size;
  const blockedExamplesTruncated = blockedCount > blockedExamplesShown;

  // A sitemap candidate may already be queued or fetched when a later page links to it.
  // Apply the best-known source and shortest known homepage depth after discovery completes.
  for (const page of pages) {
    const candidateUrl = page.requestedUrl || page.url;
    if (depthByUrl.has(candidateUrl)) page.depth = depthByUrl.get(candidateUrl);
    if (sourceByUrl.has(candidateUrl)) page.discoverySource = sourceByUrl.get(candidateUrl);
  }

  const pageByRequested = new Map();
  const pageByFinal = new Map();
  for (const page of pages) {
    if (page.requestedUrl) pageByRequested.set(page.requestedUrl, page);
    if (page.url) pageByFinal.set(page.url, page);
  }
  for (const edge of edgeMap.values()) {
    const target = pageByRequested.get(edge.target) || pageByFinal.get(edge.target);
    if (blocked.has(edge.target) || target?.state === "blocked") edge.status = "blocked";
    else if (!target) edge.status = "not-crawled";
    else if (target.state === "skipped") edge.status = "non-html";
    else if (target.state === "blocked") edge.status = "blocked";
    else if (target.error) edge.status = "broken";
    else if (target.status >= 400) edge.status = "broken";
    else if (target.redirects > 0) edge.status = "redirect";
    else edge.status = "ok";
    edge.httpStatus = target?.status ?? 0;
    edge.redirects = target?.redirects ?? 0;
  }

  const crawledPages = pages.filter(page => page.state === "crawled" && page.audit);
  const canonicalOwners = new Map();
  const fingerprintOwners = new Map();
  const titleOwners = new Map();
  // Prefer self-canonical URLs as the canonical owner regardless of crawl order.
  for (const page of crawledPages) {
    if (page.canonical && page.canonicalSameOrigin && page.canonical === page.url) {
      canonicalOwners.set(page.canonical, page.url);
    }
  }
  for (const page of crawledPages) {
    if (page.canonical && page.canonicalSameOrigin) {
      const owner = canonicalOwners.get(page.canonical);
      if (owner && owner !== page.url) page.duplicateCanonicalOf = owner;
      else canonicalOwners.set(page.canonical, page.url);
    }
    if (page.fingerprint) {
      const owner = fingerprintOwners.get(page.fingerprint);
      if (owner && owner !== page.url) page.duplicateContentOf = owner;
      else fingerprintOwners.set(page.fingerprint, page.url);
    }
    const normalizedTitle = (page.title || "").toLowerCase().replace(/\s+/g, " ").trim();
    if (normalizedTitle) {
      const owner = titleOwners.get(normalizedTitle);
      if (owner && owner !== page.url) page.duplicateTitleOf = owner;
      else titleOwners.set(normalizedTitle, page.url);
    }
  }

  const incoming = new Map();
  const outgoing = new Map();
  const followedIncoming = new Map();
  const linkedTargets = new Set();
  for (const edge of edgeMap.values()) {
    if (edge.status === "ok" || edge.status === "redirect" || edge.status === "not-crawled") {
      linkedTargets.add(edge.target);
    }
    if (edge.status === "ok" || edge.status === "redirect") {
      incoming.set(edge.target, (incoming.get(edge.target) || 0) + 1);
      outgoing.set(edge.source, (outgoing.get(edge.source) || 0) + 1);
      if (!edge.nofollow) followedIncoming.set(edge.target, (followedIncoming.get(edge.target) || 0) + 1);
    }
  }
  const orphanPages = crawledPages.filter(page => page.requestedUrl !== rootUrl && page.status >= 200 && page.status < 400 && (followedIncoming.get(page.requestedUrl || page.url) || followedIncoming.get(page.url) || 0) === 0)
    .map(page => ({ url: page.url, title: page.title || "", discoverySource: page.discoverySource, sitemapListed: sitemapSet.has(page.requestedUrl || page.url) }));
  const brokenLinks = [...edgeMap.values()].filter(edge => edge.status === "broken");
  const redirectLinks = [...edgeMap.values()].filter(edge => edge.status === "redirect");
  const duplicatePages = crawledPages.filter(page => page.duplicateCanonicalOf || page.duplicateContentOf || page.duplicateTitleOf);
  const maxDepth = Math.max(0, ...depthByUrl.values());

  const allChecks = crawledPages.flatMap(page => page.audit.checks.map(check => ({
    ...check, url: page.url, pageTitle: page.audit.page.title || page.title || ""
  })));
  const issueMap = new Map();
  for (const check of allChecks) {
    let issue = issueMap.get(check.issueKey);
    if (!issue) issue = { issueKey: check.issueKey, name: check.name, good: 0, warn: 0, bad: 0, severity: null, affectedUrls: [], examples: [] };
    issue[check.status] = (issue[check.status] || 0) + 1;
    if (check.status !== "good") {
      issue.affectedUrls.push(check.url);
      if (check.severity === "error") issue.severity = "error";
      else if (check.severity === "warning" && issue.severity !== "error") issue.severity = "warning";
      if (issue.examples.length < 5) issue.examples.push({ url: check.url, detail: check.detail, status: check.status });
    }
    issueMap.set(check.issueKey, issue);
  }
  const issues = [...issueMap.values()].map(issue => ({
    ...issue,
    checked: issue.good + issue.warn + issue.bad,
    affectedPageCount: new Set(issue.affectedUrls).size,
    affectedUrls: [...new Set(issue.affectedUrls)]
  })).sort((a, b) => (b.bad - a.bad) || (b.warn - a.warn) || a.name.localeCompare(b.name));
  const passedChecks = allChecks.filter(check => check.status === "good").length;
  const warningChecks = allChecks.filter(check => check.status === "warn").length;
  const failedChecks = allChecks.filter(check => check.status === "bad").length;
  const totalChecks = allChecks.length;
  const discovered = discoveredCandidates.size;
  const analyzedCount = crawledPages.length;
  const failedCount = pages.filter(page => page.state === "failed").length;
  const skippedCount = pages.filter(page => page.state === "skipped").length;
  const notAttempted = Math.max(0, discovered - analyzedCount - blockedCount - failedCount - skippedCount);
  const pageLimitReached = fetchedCount >= MAX_PAGES && notAttempted > 0;
  const sitemapDiscoveryTruncated = Boolean(sitemap.limits.truncated);
  const linkDiscoveryTruncatedPages = crawledPages.filter(page => page.linksTruncated).length;
  const linkDiscoveryTruncated = linkDiscoveryTruncatedPages > 0;
  const brokenLinkExamplesTruncated = brokenLinks.length > MAX_BROKEN_LINK_EXAMPLES;
  const redirectLinkExamplesTruncated = redirectLinks.length > MAX_REDIRECT_LINK_EXAMPLES;
  const crawledSitemapCount = crawledPages.filter(page => sitemapSet.has(page.requestedUrl || page.url)).length;
  const sitemapNotLinked = sitemapUrls.filter(url => !linkedTargets.has(url) && url !== rootUrl);
  const sitemapCoverage = sitemapUrls.length ? Math.round((sitemapUrls.length - sitemapNotLinked.length) / sitemapUrls.length * 100) : null;
  const sitemapNotLinkedExamplesTruncated = sitemapNotLinked.length > MAX_SITEMAP_NOT_LINKED_EXAMPLES;
  const graphEdges = [...edgeMap.values()];
  const graphNodeUrls = [...new Set([rootUrl, ...pages.map(page => page.requestedUrl || page.url), ...discoveredCandidates])].slice(0, MAX_GRAPH_NODES);
  const graphNodes = graphNodeUrls.map(url => {
    const page = pageByRequested.get(url) || pageByFinal.get(url);
    return {
      url, finalUrl: page?.url || null, title: page?.title || "",
      depth: depthByUrl.get(url) ?? null,
      status: page?.status ?? (blocked.has(url) ? 0 : null),
      state: page?.state || (blocked.has(url) ? "blocked" : "not-crawled"),
      discoverySource: sourceByUrl.get(url) || (url === rootUrl ? "homepage" : "sitemap"),
      redirects: page?.redirects || 0
    };
  });
  const graphEdgesTruncated = graphEdges.length > MAX_GRAPH_EDGES;
  const graphNodesTruncated = discoveredCandidates.size > graphNodeUrls.length;
  const graphTruncated = graphEdgesTruncated || graphNodesTruncated;
  const truncated = pageLimitReached || sitemapDiscoveryTruncated || linkDiscoveryTruncated || notAttempted > 0;
  const linkDiscoveredCount = internalLinkCandidates.size;

  const advancedTechnical = buildAdvancedTechnicalFindings(pages, { nodes: graphNodes, edges: graphEdges }, { ...robots, sitemapUrls });
  let extended = null;
  if (homepageCapture) {
    const probes = options.extendedProbes
      ? await runOriginProbes(homepageCapture.url, requestSignal, {
          runLiveAiProbe: true,
          runDns: true,
          runSoft404: true,
          existingRobotsText: robots.rawText,
          existingRobotsStatus: robots.status
        })
      : { robots: { ok: robots.found, status: robots.status, body: robots.rawText } };
    extended = buildExtendedReport({
      rawHtml: homepageCapture.rawHtml,
      url: homepageCapture.url,
      headers: homepageCapture.headers,
      status: homepageCapture.status,
      redirectCount: homepageCapture.redirectCount,
      timingMs: homepageCapture.timingMs ?? null,
      probes,
      sitemapInfo: {
        found: sitemap.sitemapSources.some(s => s.type === "urlset" || s.type === "index"),
        totalUrls: sitemap.totalUrls,
        sourcesChecked: sitemap.sitemapSources.length
      }
    });
  }

  return {
    domain: sitemap.domain, origin, checkedAt: new Date().toISOString(),
    summary: {
      discovered, sitemapDiscovered: sitemapUrls.length, linkDiscovered: linkDiscoveredCount,
      crawled: crawledPages.length, analyzed: crawledPages.length,
      blocked: blockedCount, blockedExamplesShown, blockedExamplesTruncated, failed: failedCount, skipped: skippedCount, notAttempted, pageLimitReached,
      sitemapDiscoveryTruncated, linkDiscoveryTruncated, linkDiscoveryTruncatedPages,
      maxLinksPerPage: MAX_LINKS_PER_PAGE, maxGraphEdges: MAX_GRAPH_EDGES, maxGraphNodes: MAX_GRAPH_NODES, linkGraphTruncated: graphTruncated, maxConcurrency: CONCURRENCY,
      maxHtmlBytes: MAX_HTML_BYTES, requestTimeoutMs: TIMEOUT_MS, maxRedirects: MAX_REDIRECTS,
      brokenLinkExamplesTruncated, redirectLinkExamplesTruncated, sitemapNotLinkedExamplesTruncated,
      duplicates: duplicatePages.length, duplicateContent: crawledPages.filter(page => page.duplicateContentOf).length,
      duplicateCanonical: crawledPages.filter(page => page.duplicateCanonicalOf).length,
      duplicateTitles: crawledPages.filter(page => page.duplicateTitleOf).length,
      orphanPages: orphanPages.length, brokenLinks: brokenLinks.length, redirectLinks: redirectLinks.length,
      internalLinks: edgeMap.size, externalLinks: pages.reduce((sum, page) => sum + (page.externalLinkCount || 0), 0), maxDepth, totalChecks, passedChecks, warningChecks, failedChecks,
      limit: MAX_PAGES, truncated
    },
    siteAudit: { totalChecks, passed: passedChecks, warnings: warningChecks, failed: failedChecks, issues },
    robots: { found: robots.found, status: robots.status, rulesChecked: robots.rules.length, policy: "Googlebot" },
    sitemap: {
      discovered: sitemap.totalUrls, crawled: crawledSitemapCount, sourcesChecked: sitemap.sitemapSources.length,
      sources: sitemap.sitemapSources, errors: sitemap.errors, limits: sitemap.limits, notLinkedCount: sitemapNotLinked.length, linkedCoveragePercent: sitemapCoverage,
      crawlCoveragePercent: sitemap.totalUrls ? Math.round(crawledSitemapCount / sitemap.totalUrls * 100) : null,
      notLinked: sitemapNotLinked.slice(0, MAX_SITEMAP_NOT_LINKED_EXAMPLES),
      notLinkedExamplesShown: Math.min(sitemapNotLinked.length, MAX_SITEMAP_NOT_LINKED_EXAMPLES),
      notLinkedExamplesTruncated: sitemapNotLinkedExamplesTruncated
    },
    discovery: {
      strategy: "homepage-and-internal-links-plus-sitemap",
      orphanPages, brokenLinks: brokenLinks.slice(0, MAX_BROKEN_LINK_EXAMPLES), brokenLinkExamplesTruncated,
      redirectLinks: redirectLinks.slice(0, MAX_REDIRECT_LINK_EXAMPLES), redirectLinkExamplesTruncated,
      duplicates: duplicatePages.map(page => ({ url: page.url, canonicalOf: page.duplicateCanonicalOf || null, contentOf: page.duplicateContentOf || null, titleOf: page.duplicateTitleOf || null })),
      crawlDepth: graphNodes.map(node => ({ ...node, incomingLinks: incoming.get(node.url) || 0, outgoingLinks: outgoing.get(node.url) || 0 })),
      crawlDepthTotal: discoveredCandidates.size, crawlDepthTruncated: graphNodesTruncated,
      linkGraph: { nodes: graphNodes, totalNodes: discoveredCandidates.size, nodeLimit: MAX_GRAPH_NODES, nodesTruncated: graphNodesTruncated, edges: graphEdges.slice(0, MAX_GRAPH_EDGES), totalEdges: graphEdges.length, edgeLimit: MAX_GRAPH_EDGES, edgesTruncated: graphEdgesTruncated, truncated: graphTruncated }
    },
    advancedTechnical,
    extended,
    pages: pages.map(({ fingerprint, ...page }) => page), errors
  };
}
