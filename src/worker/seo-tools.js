import { analyzeHtml, attributes, decode, meta } from "./page-analyzer.js";
import { parseRobotsRules, isRobotsAllowed, evaluateAiBotsMatrix } from "./robots.js";
import { crawlTargetBud } from "./site-crawl.js";

const MAX_REDIRECT_HOPS = 10;
const MAX_ROBOTS_BYTES = 100 * 1024;
const FETCH_TIMEOUT_MS = 8_000;
const USER_AGENT = "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)";

function stripTags(html) {
  return decode(String(html || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

export function extractVisibleText(rawHtml, maxChars = 100_000) {
  const withoutBlocks = String(rawHtml || "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  const bodyMatch = withoutBlocks.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const source = bodyMatch ? bodyMatch[1] : withoutBlocks;
  const text = decode(source.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  return text.length > maxChars ? text.slice(0, maxChars) : text;
}

function parseLinkCanonicalHeader(headers) {
  const raw = headers?.get?.("link") || "";
  if (!raw) return "";
  for (const part of raw.split(",")) {
    const match = part.match(/<([^>]+)>[^;]*;\s*rel\s*=\s*["']?[^"';]*\bcanonical\b/i);
    if (match) return match[1].trim();
  }
  return "";
}

function findWinningRobotsRule(pathOrUrl, rules = []) {
  let path = "/";
  try {
    const raw = String(pathOrUrl || "/");
    if (/^https?:\/\//i.test(raw)) {
      const parsed = new URL(raw);
      path = (parsed.pathname || "/") + (parsed.search || "");
    } else {
      path = raw.startsWith("/") ? raw : "/" + raw;
    }
  } catch {
    path = "/";
  }

  let winner = null;
  for (const rule of rules) {
    if (!rule?.path) continue;
    const terminal = rule.path.endsWith("$");
    const value = terminal ? rule.path.slice(0, -1) : rule.path;
    const special = "\\.+?^${}()|[]";
    let expression = "^";
    for (const ch of value) {
      if (ch === "*") expression += ".*";
      else if (special.includes(ch)) expression += "\\" + ch;
      else expression += ch;
    }
    if (terminal) expression += "$";
    let matched = false;
    try { matched = new RegExp(expression).test(path); } catch { matched = false; }
    if (!matched) continue;
    const specificity = value.replace(/\*/g, "").length;
    if (!winner || specificity > winner.specificity || (specificity === winner.specificity && rule.allow && !winner.allow)) {
      winner = { allow: rule.allow, pattern: rule.path, specificity };
    }
  }
  return winner;
}

export function inspectPageData(rawHtml, finalUrl, headers, status, redirectChain = []) {
  const html = String(rawHtml || "").replace(/<!--[\s\S]*?-->/g, " ");
  const origin = new URL(finalUrl).origin;

  const titleMatches = [...html.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)];
  const title = titleMatches[0] ? stripTags(titleMatches[0][1]) : "";
  const description = meta(html, "name", "description");
  const robots = meta(html, "name", "robots");
  const xRobotsTag = headers?.get?.("x-robots-tag") || "";
  const viewport = meta(html, "name", "viewport");
  const charsetTag = [...html.matchAll(/<meta\b[^>]*>/gi)].map(m => attributes(m[0])).find(a => a.charset);
  const charset = charsetTag?.charset || "";
  const htmlTag = html.match(/<html\b[^>]*>/i)?.[0] || "";
  const lang = attributes(htmlTag).lang || "";

  const canonicalTags = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map(m => attributes(m[0]))
    .filter(attrs => (attrs.rel || "").toLowerCase().split(/\s+/).includes("canonical"));
  const canonicals = canonicalTags.map(attrs => {
    const rawHref = attrs.href || "";
    let resolvedUrl = "";
    let valid = false;
    let sameOrigin = false;
    try {
      const u = new URL(rawHref, finalUrl);
      resolvedUrl = u.toString();
      valid = ["http:", "https:"].includes(u.protocol);
      sameOrigin = u.origin === origin;
    } catch {}
    return { rawHref, resolvedUrl, valid, sameOrigin };
  });
  const canonical = canonicals[0]?.rawHref || "";
  const httpCanonical = parseLinkCanonicalHeader(headers);

  const openGraph = {
    title: meta(html, "property", "og:title"),
    description: meta(html, "property", "og:description"),
    image: meta(html, "property", "og:image"),
    url: meta(html, "property", "og:url"),
    type: meta(html, "property", "og:type"),
    siteName: meta(html, "property", "og:site_name")
  };
  const twitter = {
    card: meta(html, "name", "twitter:card"),
    title: meta(html, "name", "twitter:title"),
    description: meta(html, "name", "twitter:description"),
    image: meta(html, "name", "twitter:image")
  };

  const allMetaTags = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map(m => attributes(m[0]))
    .filter(a => a.name || a.property || a["http-equiv"] || a.charset)
    .slice(0, 60)
    .map(a => ({
      key: a.name || a.property || a["http-equiv"] || (a.charset ? "charset" : ""),
      attrType: a.name ? "name" : a.property ? "property" : a["http-equiv"] ? "http-equiv" : "charset",
      content: a.content ?? a.charset ?? ""
    }));

  const hreflang = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map(m => attributes(m[0]))
    .filter(a => (a.rel || "").toLowerCase().split(/\s+/).includes("alternate") && a.hreflang)
    .slice(0, 40)
    .map(a => ({ language: a.hreflang, href: a.href || "" }));

  const headings = [];
  const counts = { h1: 0, h2: 0, h3: 0, h4: 0, h5: 0, h6: 0 };
  for (const match of html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    const level = Number(match[1]);
    const text = stripTags(match[2]);
    counts[`h${level}`] += 1;
    if (headings.length < 250) {
      headings.push({
        level,
        text,
        wordCount: text ? text.split(/\s+/).length : 0
      });
    }
  }
  const skippedLevels = [];
  for (let i = 1; i < headings.length; i++) {
    if (headings[i].level > headings[i - 1].level + 1) {
      skippedLevels.push({ from: headings[i - 1].level, to: headings[i].level, text: headings[i].text });
    }
  }

  const genericAnchors = new Set(["click here", "read more", "learn more", "more", "here", "link", "this"]);
  const links = [];
  let internalCount = 0;
  let externalCount = 0;
  let nofollowCount = 0;
  let emptyAnchorCount = 0;
  let genericAnchorCount = 0;

  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const attrs = attributes("<a " + match[1] + ">");
    const rawHref = (attrs.href || "").trim();
    if (!rawHref || rawHref.startsWith("#") || /^(mailto:|tel:|javascript:|data:)/i.test(rawHref)) continue;
    let resolvedUrl = "";
    let isInternal = false;
    try {
      const target = new URL(rawHref, finalUrl);
      if (!["http:", "https:"].includes(target.protocol)) continue;
      target.hash = "";
      resolvedUrl = target.toString();
      isInternal = target.origin === origin;
    } catch {
      continue;
    }
    const text = stripTags(match[2]);
    const relTokens = (attrs.rel || "").toLowerCase().split(/\s+/).filter(Boolean);
    const isNofollow = relTokens.includes("nofollow");
    const isSponsored = relTokens.includes("sponsored");
    const isUgc = relTokens.includes("ugc");

    if (isInternal) internalCount += 1;
    else externalCount += 1;
    if (isNofollow) nofollowCount += 1;
    if (!text) emptyAnchorCount += 1;
    else if (genericAnchors.has(text.toLowerCase())) genericAnchorCount += 1;

    if (links.length < 400) {
      links.push({
        rawHref,
        resolvedUrl,
        text,
        rel: attrs.rel || "",
        isInternal,
        isExternal: !isInternal,
        isNofollow,
        isSponsored,
        isUgc
      });
    }
  }

  const visibleText = extractVisibleText(rawHtml);
  const wordCount = visibleText ? visibleText.split(/\s+/).filter(Boolean).length : 0;
  const analyzed = analyzeHtml(rawHtml, finalUrl, headers, status);

  return {
    url: finalUrl,
    status,
    redirectChain,
    meta: {
      title,
      titleCount: titleMatches.length,
      titleLength: title.length,
      description,
      descriptionLength: description.length,
      robots,
      xRobotsTag,
      canonical,
      canonicals,
      httpCanonical,
      viewport,
      charset,
      lang,
      openGraph,
      twitter,
      hreflang,
      allMetaTags
    },
    headings: {
      items: headings,
      counts,
      total: headings.length,
      skippedLevels
    },
    links: {
      items: links,
      totalLinks: internalCount + externalCount,
      internalCount,
      externalCount,
      nofollowCount,
      emptyAnchorCount,
      genericAnchorCount,
      truncated: internalCount + externalCount > links.length
    },
    content: {
      wordCount,
      visibleText
    },
    checks: analyzed.checks
  };
}

export async function traceRedirects(rawUrl, requestSignal, { fetchImpl = fetch, parseTargetImpl } = {}) {
  let currentUrl = parseTargetImpl(rawUrl);
  const hops = [];
  const seen = new Set();
  let loopDetected = false;
  let crossDomain = false;
  const initialHost = currentUrl.hostname.toLowerCase();

  for (let hop = 1; hop <= MAX_REDIRECT_HOPS + 1; hop++) {
    const urlStr = currentUrl.toString();
    if (seen.has(urlStr)) {
      loopDetected = true;
      break;
    }
    seen.add(urlStr);

    const timeoutSignal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const signal = requestSignal ? AbortSignal.any([requestSignal, timeoutSignal]) : timeoutSignal;
    const response = await fetchImpl(urlStr, {
      method: "GET",
      redirect: "manual",
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8"
      },
      signal
    });

    const isRedirect = [301, 302, 303, 307, 308].includes(response.status);
    const location = response.headers.get("location") || "";

    hops.push({
      hop,
      url: urlStr,
      status: response.status,
      isRedirect,
      location: isRedirect ? location : "",
      crossDomain: currentUrl.hostname.toLowerCase() !== initialHost
    });

    if (currentUrl.hostname.toLowerCase() !== initialHost) crossDomain = true;

    if (!isRedirect) {
      await response.body?.cancel();
      break;
    }

    await response.body?.cancel();
    if (!location || hop > MAX_REDIRECT_HOPS) break;
    currentUrl = parseTargetImpl(new URL(location, currentUrl).toString());
  }

  const finalHop = hops[hops.length - 1] || null;
  return {
    initialUrl: hops[0]?.url || rawUrl,
    finalUrl: finalHop?.url || rawUrl,
    finalStatus: finalHop?.status || 0,
    totalRedirects: hops.filter(h => h.isRedirect).length,
    loopDetected,
    crossDomain,
    maxHopsReached: hops.length > MAX_REDIRECT_HOPS && Boolean(finalHop?.isRedirect),
    hops
  };
}

export async function testRobotsTxt({ domain, userAgent = "Googlebot", testPath = "/", customRobotsTxt = "" } = {}, requestSignal, { fetchImpl = fetch, parseTargetImpl } = {}) {
  let robotsText = typeof customRobotsTxt === "string" && customRobotsTxt.trim() ? customRobotsTxt : "";
  let robotsUrl = "";
  let fetchStatus = null;
  let source = "custom";

  if (!robotsText) {
    const normalizedInput = /^https?:\/\//i.test(String(domain || "").trim())
      ? String(domain).trim()
      : `https://${String(domain || "").trim()}`;
    const target = parseTargetImpl(normalizedInput);
    robotsUrl = `${target.origin}/robots.txt`;
    source = "live";

    const timeoutSignal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const signal = requestSignal ? AbortSignal.any([requestSignal, timeoutSignal]) : timeoutSignal;
    const response = await fetchImpl(robotsUrl, {
      method: "GET",
      redirect: "follow",
      headers: { "user-agent": USER_AGENT, accept: "text/plain,*/*;q=0.8" },
      signal
    });
    fetchStatus = response.status;
    if (response.status >= 200 && response.status < 300) {
      const raw = await response.text();
      robotsText = raw.length > MAX_ROBOTS_BYTES ? raw.slice(0, MAX_ROBOTS_BYTES) : raw;
    } else {
      robotsText = "";
    }
  }

  const sitemaps = [...String(robotsText || "").matchAll(/^\s*Sitemap:\s*(\S+)/gim)].map(m => m[1]);
  const rules = parseRobotsRules(robotsText, userAgent);
  const allowed = isRobotsAllowed(testPath, rules);
  const winningRule = findWinningRobotsRule(testPath, rules);
  const aiBots = evaluateAiBotsMatrix(robotsText, testPath);

  return {
    source,
    robotsUrl,
    fetchStatus,
    userAgent,
    testPath: testPath.startsWith("/") ? testPath : "/" + testPath,
    allowed,
    winningRule,
    rulesCount: rules.length,
    rules: rules.slice(0, 100),
    sitemaps: [...new Set(sitemaps)].slice(0, 30),
    aiBots,
    robotsText
  };
}

export async function generateSitemapData(rawDomain, requestSignal, { crawlImpl = crawlTargetBud } = {}) {
  const crawl = await crawlImpl(rawDomain, requestSignal, { extendedProbes: false });
  const pages = (crawl.pages || [])
    .filter(p => p.status >= 200 && p.status < 300 && !p.noindex)
    .map(p => ({
      url: p.url,
      title: p.title || "",
      depth: p.depth ?? null,
      status: p.status
    }));

  return {
    origin: crawl.origin,
    urls: pages,
    totalUrls: pages.length,
    crawledPages: crawl.summary?.crawledPages ?? pages.length,
    blockedCount: crawl.summary?.blockedUrls ?? 0,
    truncated: Boolean(crawl.limits?.pageLimitReached)
  };
}
