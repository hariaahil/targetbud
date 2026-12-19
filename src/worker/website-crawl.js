const MAX_PAGES = 50;
const CONCURRENCY = 4;
const MAX_HTML_BYTES = 1_000_000;
const FETCH_TIMEOUT_MS = 6000;
const MAX_REDIRECTS = 4;
const USER_AGENT = "TargetBudBot (+https://targetbud.com)";

function target(raw) {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 2048) throw new Error("Enter a valid public website domain.");
  let url;
  try { url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw.trim()) ? raw.trim() : "https://" + raw.trim()); }
  catch { throw new Error("Enter a valid public website domain."); }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443"))) ||
      !host.includes(".") || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host.endsWith(".test") || host.endsWith(".invalid") ||
      host.endsWith(".example") || host.endsWith(".onion") || host.endsWith(".arpa") ||
      /^[0-9.]+$/.test(host) || host.includes(":")) throw new Error("Only public HTTP(S) domains on standard ports are supported.");
  return url;
}

function decode(value) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}
function attrs(tag) {
  const result = {};
  for (const match of tag.matchAll(/([a-z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) result[match[1].toLowerCase()] = decode(match[2] ?? match[3] ?? match[4] ?? "");
  return result;
}
function robotsRules(text) {
  const groups = []; let group = null;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.split("#", 1)[0].trim(); const at = line.indexOf(":");
    if (at < 0) continue;
    const key = line.slice(0, at).trim().toLowerCase(), value = line.slice(at + 1).trim();
    if (key === "user-agent" && value) {
      if (!group || group.rules.length) { group = { agents: [], rules: [] }; groups.push(group); }
      group.agents.push(value.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && group) group.rules.push({ allow: key === "allow", path: value });
  }
  const exact = groups.filter(g => g.agents.includes("targetbudbot"));
  const selected = exact.length ? exact : groups.filter(g => g.agents.includes("*"));
  return selected.flatMap(g => g.rules);
}
function allowed(path, rules) {
  let winner = null;
  for (const rule of rules) {
    if (!rule.path) continue;
    const terminal = rule.path.endsWith("$"), pattern = rule.path.replace(/[.*+?^{}()|[\]\\]/g, "\\$&").replace(/\\\*/g, ".*");
    let match = false; try { match = new RegExp("^" + pattern + (terminal ? "$" : "")).test(path); } catch {}
    if (match && (!winner || rule.path.length > winner.path.length || (rule.path.length === winner.path.length && rule.allow))) winner = rule;
  }
  return !winner || winner.allow;
}
async function limitedText(response) {
  const reader = response.body?.getReader(); if (!reader) return "";
  const chunks = []; let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > MAX_HTML_BYTES) { await reader.cancel(); throw new Error("Page exceeded the 1 MB response limit."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}
async function fetchPage(raw, origin, signal, retries = 1) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      let url = target(raw);
      if (url.origin !== origin) throw new Error("Cross-origin page URL was blocked.");
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const response = await fetch(url.toString(), { redirect: "manual", headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml;q=0.9" }, signal: signal ? AbortSignal.any([AbortSignal.timeout(FETCH_TIMEOUT_MS), signal]) : AbortSignal.timeout(FETCH_TIMEOUT_MS) });
        if ([301,302,303,307,308].includes(response.status)) {
          const location = response.headers.get("location"); await response.body?.cancel();
          if (!location || hop === MAX_REDIRECTS) throw new Error("Redirect limit exceeded.");
          const next = new URL(location, url);
          if (next.origin !== origin || !["http:","https:"].includes(next.protocol) || next.username || next.password) throw new Error("Cross-origin redirect was blocked.");
          url = next; continue;
        }
        const type = response.headers.get("content-type") || "";
        if (!/text\/html|application\/xhtml\+xml/i.test(type)) {
          await response.body?.cancel();
          return { requestedUrl: raw, finalUrl: url.toString(), status: response.status, state: "non_html", title: "", canonical: "", links: [], error: "Response was not HTML." };
        }
        const html = await limitedText(response);
        const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
        const canonicalTag = [...html.matchAll(/<link\b[^>]*>/gi)].map(m => attrs(m[0])).find(a => (a.rel || "").toLowerCase().split(/\s+/).includes("canonical"));
        const canonicalRaw = canonicalTag?.href || "";
        let canonical = "";
        if (canonicalRaw) { try { const c = new URL(canonicalRaw, url); if (c.origin === origin && ["http:","https:"].includes(c.protocol)) { c.hash = ""; canonical = c.toString(); } } catch {} }
        const links = new Set();
        for (const match of html.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi)) {
          const href = decode(match[1] || match[2] || match[3] || "").trim();
          if (!href || /^(?:mailto:|tel:|javascript:|data:|#)/i.test(href)) continue;
          try { const u = new URL(href, url); if (u.origin === origin && ["http:","https:"].includes(u.protocol)) { u.hash = ""; links.add(u.toString()); } } catch {}
          if (links.size >= 100) break;
        }
        return { requestedUrl: raw, finalUrl: url.toString(), status: response.status, state: response.status >= 200 && response.status < 400 ? "fetched" : "http_error", title: titleMatch ? decode(titleMatch[1].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()) : "", canonical, links: [...links], error: response.status >= 400 ? "HTTP " + response.status : "" };
      }
      throw new Error("Unable to fetch page.");
    } catch (error) { lastError = error; if (attempt === retries) break; }
  }
  return { requestedUrl: raw, finalUrl: raw, status: 0, state: "error", title: "", canonical: "", links: [], error: lastError?.message || "Page fetch failed." };
}

export async function crawlWebsite(rawDomain, seedUrls = [], options = {}) {
  const root = target(rawDomain); const origin = root.origin;
  if (root.hostname === "targetbud.com" || root.hostname.endsWith(".targetbud.com")) {
    if (root.hostname !== "targetbud.com") throw new Error("TargetBud public crawling is restricted to https://targetbud.com.");
    if (origin !== "https://targetbud.com") throw new Error("TargetBud public crawling requires https://targetbud.com.");
  }
  const requestedLimit = Number(options.maxPages || 50);
  const maxPages = Math.max(1, Math.min(50, Number.isFinite(requestedLimit) ? Math.floor(requestedLimit) : 50));
  const robotsUrl = origin + "/robots.txt";
  let robotsText = "";
  try {
    const response = await fetch(robotsUrl, { redirect: "manual", headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if ([301,302,303,307,308].includes(response.status)) throw new Error("robots.txt redirect is not followed.");
    if (response.status >= 500) throw new Error("robots.txt returned a server error; crawl stopped to avoid disallowed access.");
    if (response.status >= 200 && response.status < 300) robotsText = await limitedText(response);
  } catch (error) { throw new Error("Could not safely read robots.txt: " + (error.message || "request failed")); }
  const rules = robotsRules(robotsText);
  const queue = []; const queued = new Set(); const visited = new Set();
  const add = raw => {
    try { const u = target(raw); if (u.origin !== origin) return; u.hash = ""; const value = u.toString(); if (!queued.has(value) && !visited.has(value) && queue.length + visited.size < maxPages * 5) { queued.add(value); queue.push(value); } } catch {}
  };
  add(origin + "/");
  for (const item of seedUrls) add(item);
  const pages = []; const canonicalMap = {}; const aliases = [];
  let blockedCount = 0, discoveredLinks = 0;
  while (queue.length && pages.length < maxPages) {
    if (options.signal?.aborted) throw new Error("Crawl cancelled.");
    const batch = [];
    while (queue.length && batch.length < CONCURRENCY && pages.length + batch.length < maxPages) {
      const next = queue.shift(); queued.delete(next);
      const u = new URL(next);
      if (!allowed(u.pathname + u.search, rules)) { blockedCount++; visited.add(next); pages.push({ requestedUrl: next, finalUrl: next, status: 0, state: "blocked", title: "", canonical: "", error: "Disallowed by robots.txt." }); continue; }
      visited.add(next); batch.push(next);
    }
    if (!batch.length) continue;
    if (options.signal?.aborted) throw new Error("Crawl cancelled.");
    const results = await Promise.all(batch.map(url => fetchPage(url, origin, options.signal)));
    for (const page of results) {
      pages.push({ ...page, links: undefined });
      if (page.canonical) {
        if (canonicalMap[page.canonical]) aliases.push({ url: page.finalUrl, canonical: page.canonical });
        else canonicalMap[page.canonical] = page.finalUrl;
      }
      for (const link of page.links || []) {
        discoveredLinks++;
        if (!queued.has(link) && !visited.has(link) && queue.length + visited.size < maxPages * 5) add(link);
      }
    }
  }
  const duplicates = aliases.length + (pages.length - new Set(pages.map(p => p.finalUrl)).size);
  return {
    origin, checkedAt: new Date().toISOString(), status: "complete",
    summary: { totalPages: pages.length, successful: pages.filter(p => p.state === "fetched").length, httpErrors: pages.filter(p => p.state === "http_error").length, failed: pages.filter(p => p.state === "error").length, blockedByRobots: blockedCount, duplicateCanonical: duplicates, discoveredInternalLinks: discoveredLinks, queuedNotCrawled: queue.length, maxPages },
    pages, canonicalAliases: aliases, robots: { url: robotsUrl, rules: rules.length, found: !!robotsText }
  };
}
