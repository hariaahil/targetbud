const MAX_DOCUMENTS = 50;
const MAX_URLS = 10000;
const MAX_XML_BYTES = 2_000_000;
const MAX_ROBOTS_BYTES = 100_000;
const MAX_REDIRECTS = 4;
const FETCH_TIMEOUT_MS = 8000;
const USER_AGENT = "TargetBudSitemapDiscovery/1.0 (+https://targetbud.com)";
const TRACKING_PARAM = /^(?:utm_.+|gclid|dclid|fbclid|msclkid|mc_cid|mc_eid|_ga)$/i;

function domainTarget(raw) {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 2048) throw new Error("Enter a website domain.");
  const input = raw.trim();
  let url;
  try { url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : "https://" + input); }
  catch { throw new Error("Enter a valid domain, such as example.com."); }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443"))) ||
      !host.includes(".") || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host.endsWith(".test") || host.endsWith(".invalid") ||
      host.endsWith(".example") || host.endsWith(".onion") || host.endsWith(".arpa") ||
      /^[0-9.]+$/.test(host) || host.includes(":")) {
    throw new Error("Only public HTTP(S) domains on standard ports are supported.");
  }
  return { origin: url.origin, hostname: host };
}

function normalizeLocation(raw, base, origin) {
  try {
    const url = new URL(raw, base);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
        (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443"))) ||
        url.origin !== origin) return null;
    url.hash = "";
    const retained = [...url.searchParams.entries()].filter(([key]) => !TRACKING_PARAM.test(key));
    url.search = "";
    for (const [key, value] of retained) url.searchParams.append(key, value);
    return url.toString();
  } catch { return null; }
}

function isWellFormedXml(source) {
  const xml = source.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "").replace(/<\?[\s\S]*?\?>/g, "");
  const stack = [];
  let roots = 0;
  for (const match of xml.matchAll(/<([^>]+)>/g)) {
    const token = match[1].trim();
    if (!token || token.startsWith("!") || token.startsWith("?")) continue;
    const closing = token.startsWith("/");
    const selfClosing = token.endsWith("/");
    const name = token.replace(/^\//, "").replace(/\/$/, "").trim().split(/\s+/)[0];
    if (!/^[A-Za-z_][\w.:-]*$/.test(name)) return false;
    if (closing) {
      if (stack.pop() !== name) return false;
    } else if (!selfClosing) {
      if (stack.length === 0) roots++;
      stack.push(name);
    } else if (stack.length === 0) roots++;
  }
  return roots === 1 && stack.length === 0;
}

function parseXml(xml, sourceUrl, origin) {
  const source = String(xml || "").replace(/^\uFEFF/, "").trim();
  if (!source || /<!DOCTYPE|<!ENTITY/i.test(source)) return { type: "invalid", locations: [], invalidCount: 0, error: "Unsafe or empty XML document." };
  if (!isWellFormedXml(source)) return { type: "invalid", locations: [], invalidCount: 0, error: "Sitemap XML is malformed or has mismatched tags." };
  const rootMatches = [...source.matchAll(/<(?:([\w.-]+):)?(sitemapindex|urlset)\b[^>]*>/gi)];
  if (rootMatches.length !== 1) return { type: "invalid", locations: [], invalidCount: 0, error: "XML does not contain exactly one sitemapindex or urlset root." };
  const root = rootMatches[0][2].toLowerCase();
  const closing = new RegExp("</(?:[\\w.-]+:)?" + root + "\\s*>", "i");
  if (!closing.test(source)) return { type: "invalid", locations: [], invalidCount: 0, error: "Sitemap XML root is not closed." };
  const locations = [];
  let invalidCount = 0;
  const locPattern = /<(?:[\w.-]+:)?loc\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?loc\s*>/gi;
  for (const match of source.matchAll(locPattern)) {
    const raw = match[1].replace(/<[^>]+>/g, "").trim()
      .replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
      .replace(/&#(\d+);/g, (_, n) => { const cp = Number(n); return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : ""; })
      .replace(/&#x([\da-f]+);/gi, (_, n) => { const cp = parseInt(n, 16); return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : ""; }).trim();
    const normalized = normalizeLocation(raw, sourceUrl, origin);
    if (normalized) locations.push(normalized);
    else invalidCount++;
  }
  return { type: root === "sitemapindex" ? "index" : "urlset", locations: [...new Set(locations)], invalidCount };
}

async function readLimited(response, maxBytes = MAX_XML_BYTES) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        const limitLabel = maxBytes >= 1_000_000 ? (maxBytes / 1_000_000) + " MB" : Math.round(maxBytes / 1_000) + " KB";
        throw new Error(`Response exceeds the ${limitLabel} safety limit.`);
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}

async function fetchText(rawUrl, origin, rules = [], requestSignal, maxBytes = MAX_XML_BYTES) {
  let url = new URL(rawUrl);
  if (url.origin !== origin || url.username || url.password) {
    throw new Error("Sitemap source must stay on the submitted origin and cannot contain credentials.");
  }
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(url.toString(), {
      method: "GET",
      redirect: "manual",
      headers: { "user-agent": USER_AGENT, accept: "text/plain,application/xml,text/xml;q=0.9,*/*;q=0.2" },
      signal: requestSignal ? AbortSignal.any([requestSignal, AbortSignal.timeout(FETCH_TIMEOUT_MS)]) : AbortSignal.timeout(FETCH_TIMEOUT_MS)
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || hop === MAX_REDIRECTS) throw new Error("Redirect limit exceeded.");
      const next = new URL(location, url);
      if (next.origin !== origin || next.username || next.password || !["http:", "https:"].includes(next.protocol)) {
        throw new Error("Redirect left the submitted domain or contained credentials and was blocked.");
      }
      if (!allowedByRobots(next.pathname + next.search, rules)) throw new Error("Redirect target is disallowed by Googlebot robots.txt rules and was not requested.");
      url = next;
      continue;
    }
    const body = await readLimited(response, maxBytes);
    return { status: response.status, body, url: url.toString(), contentType: response.headers.get("content-type") || "" };
  }
  throw new Error("Unable to fetch sitemap resource.");
}

function parseRobotsRules(text, agent = "Googlebot") {
  const groups = [];
  let current = null;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.split("#", 1)[0].trim();
    const separator = line.indexOf(":");
    if (!line || separator < 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (key === "user-agent" && value) {
      if (!current || current.rules.length) { current = { agents: [], rules: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && current) current.rules.push({ allow: key === "allow", path: value });
  }
  const exact = groups.filter(group => group.agents.includes(agent.toLowerCase()));
  return (exact.length ? exact : groups.filter(group => group.agents.includes("*"))).flatMap(group => group.rules);
}

function allowedByRobots(path, rules) {
  let winner = null;
  for (const rule of rules) {
    if (!rule.path) continue;
    const terminal = rule.path.endsWith("$");
    const pattern = terminal ? rule.path.slice(0, -1) : rule.path;
    let expression = "^";
    for (const character of pattern) {
      if (character === "*") expression += ".*";
      else if ("\\.+?^\${}()|[]".includes(character)) expression += "\\" + character;
      else expression += character;
    }
    if (terminal) expression += "$";
    let matches = false;
    try { matches = new RegExp(expression).test(path); } catch {}
    const specificity = pattern.replace(/\*/g, "").length;
    if (matches && (!winner || specificity > winner.specificity || (specificity === winner.specificity && rule.allow && !winner.allow))) winner = { ...rule, specificity };
  }
  return !winner || winner.allow;
}

export async function discoverSitemap(rawDomain, requestSignal) {
  if (requestSignal?.aborted) throw new Error("Crawl cancelled by the user.");
  const { origin, hostname } = domainTarget(rawDomain);
  const errors = [];
  const robotsUrl = origin + "/robots.txt";
  let robots = { url: robotsUrl, status: 0, found: false, sitemapDirectives: [] };
  let robotsText = "";
  let robotsResponseTruncated = false;
  try {
    const result = await fetchText(robotsUrl, origin, [], requestSignal, MAX_ROBOTS_BYTES);
    robots.status = result.status;
    robots.url = result.url;
    if (result.status >= 200 && result.status < 300) {
      robots.found = true;
      robotsText = result.body;
      robots.sitemapDirectives = [...robotsText.matchAll(/^\s*Sitemap\s*:\s*(\S+)/gim)].map(match => match[1]);
    } else if (result.status !== 404) errors.push({ source: robotsUrl, message: "robots.txt returned HTTP " + result.status + "." });
  } catch (error) {
    if (requestSignal?.aborted) throw new Error("Crawl cancelled by the user.");
    if (/exceeds the .* safety limit/i.test(error.message || "")) robotsResponseTruncated = true;
    errors.push({ source: robotsUrl, message: error.message || "Could not retrieve robots.txt." });
  }

  const robotsRules = parseRobotsRules(robotsText, "Googlebot");
  robots.rules = robotsRules;
  if (robots.status !== 404 && (!robots.found || robots.status < 200 || robots.status >= 300)) {
    return {
      domain: hostname, origin, robots, sitemapSources: [], totalUrls: 0, urls: [],
      errors, limits: { maxDocuments: MAX_DOCUMENTS, maxUrls: MAX_URLS, maxXmlBytes: MAX_XML_BYTES, maxRobotsBytes: MAX_ROBOTS_BYTES, maxRedirects: MAX_REDIRECTS, requestTimeoutMs: FETCH_TIMEOUT_MS, truncated: robotsResponseTruncated }
    };
  }
  const queue = [origin + "/sitemap.xml", origin + "/sitemap_index.xml", origin + "/sitemap-index.xml", ...robots.sitemapDirectives];
  const queued = new Set();
  const seen = new Set();
  const urls = new Set();
  const documents = [];
  let documentQueueTruncated = false;
  let urlLimitReached = false;
  let responseSizeTruncated = false;
  while (queue.length && documents.length < MAX_DOCUMENTS && urls.size < MAX_URLS) {
    if (requestSignal?.aborted) throw new Error("Crawl cancelled by the user.");
    const candidate = queue.shift();
    const sitemapUrl = normalizeLocation(candidate, origin, origin);
    if (!sitemapUrl || queued.has(sitemapUrl) || seen.has(sitemapUrl)) {
      if (!sitemapUrl) errors.push({ source: String(candidate).slice(0, 500), message: "Sitemap source is outside the submitted domain or is not a valid public HTTP(S) URL." });
      continue;
    }
    queued.add(sitemapUrl);
    seen.add(sitemapUrl);
    const sitemapPath = new URL(sitemapUrl).pathname + new URL(sitemapUrl).search;
    if (!allowedByRobots(sitemapPath, robotsRules)) {
      documents.push({ url: sitemapUrl, status: 0, type: "blocked", discoveredUrls: 0, invalidLocations: 0 });
      errors.push({ source: sitemapUrl, message: "Sitemap URL is disallowed by Googlebot robots.txt rules and was not requested." });
      continue;
    }
    try {
      const response = await fetchText(sitemapUrl, origin, robotsRules, requestSignal);
      if (response.status < 200 || response.status >= 300) {
        documents.push({ url: response.url, status: response.status, type: "unavailable", discoveredUrls: 0, invalidLocations: 0 });
        if (response.status !== 404) errors.push({ source: response.url, message: "Sitemap returned HTTP " + response.status + "." });
        continue;
      }
      const parsed = parseXml(response.body, response.url, origin);
      if (parsed.type === "invalid") {
        documents.push({ url: response.url, status: response.status, type: "invalid", discoveredUrls: 0, invalidLocations: 0 });
        errors.push({ source: response.url, message: parsed.error || "Invalid sitemap XML." });
        continue;
      }
      let added = 0;
      for (const location of parsed.locations) {
        if (parsed.type === "index") {
          if (!queued.has(location) && !queue.includes(location)) {
            if (queue.length < MAX_DOCUMENTS * 2) queue.push(location);
            else documentQueueTruncated = true;
          }
        } else if (!urls.has(location)) {
          if (urls.size < MAX_URLS) {
            urls.add(location);
            added++;
          } else {
            urlLimitReached = true;
            break;
          }
        }
      }
      documents.push({ url: response.url, status: response.status, type: parsed.type, discoveredUrls: added, invalidLocations: parsed.invalidCount });
      if (parsed.invalidCount) errors.push({ source: response.url, message: parsed.invalidCount + " sitemap location(s) were invalid or outside the submitted domain." });
    } catch (error) {
      if (requestSignal?.aborted) throw new Error("Crawl cancelled by the user.");
      if (/exceeds the .* safety limit/i.test(error.message || "")) responseSizeTruncated = true;
      const blocked = /disallowed by Googlebot/i.test(error.message || "");
      documents.push({ url: sitemapUrl, status: 0, type: blocked ? "blocked" : "error", discoveredUrls: 0, invalidLocations: 0 });
      errors.push({ source: sitemapUrl, message: error.message || "Sitemap could not be retrieved." });
    }
  }
  const truncated = queue.length > 0 || documentQueueTruncated || urlLimitReached || responseSizeTruncated;
  if (truncated) errors.push({ source: origin, message: "Discovery reached a safety limit (" + MAX_DOCUMENTS + " sitemap documents, " + MAX_URLS + " URLs, or a response-size cap). Results may be incomplete." });
  if (!documents.some(item => item.type === "urlset" || item.type === "index")) errors.push({ source: origin, message: "No valid same-domain sitemap was found. Add a Sitemap directive to robots.txt or publish /sitemap.xml." });
  return {
    domain: hostname,
    origin,
    robots,
    sitemapSources: documents,
    totalUrls: urls.size,
    urls: [...urls],
    errors,
    limits: { maxDocuments: MAX_DOCUMENTS, maxUrls: MAX_URLS, maxXmlBytes: MAX_XML_BYTES, maxRobotsBytes: MAX_ROBOTS_BYTES, maxRedirects: MAX_REDIRECTS, requestTimeoutMs: FETCH_TIMEOUT_MS, truncated }
  };
}
