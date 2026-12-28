const STOP_WORDS = new Set([
  "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are", "as", "at",
  "be", "because", "been", "before", "being", "below", "between", "both", "but", "by", "can", "could",
  "did", "do", "does", "doing", "down", "during", "each", "few", "for", "from", "further", "had", "has",
  "have", "having", "he", "her", "here", "hers", "herself", "him", "himself", "his", "how", "i", "if",
  "in", "into", "is", "it", "its", "itself", "just", "me", "more", "most", "my", "myself", "no", "nor",
  "not", "now", "of", "off", "on", "once", "only", "or", "other", "our", "ours", "ourselves", "out",
  "over", "own", "same", "she", "should", "so", "some", "such", "than", "that", "the", "their", "theirs",
  "them", "themselves", "then", "there", "these", "they", "this", "those", "through", "to", "too", "under",
  "until", "up", "very", "was", "we", "were", "what", "when", "where", "which", "while", "who", "whom",
  "why", "will", "with", "you", "your", "yours", "yourself", "yourselves", "www", "http", "https", "com"
]);

const clean = (v, n = 160) => (typeof v === "string" ? v.trim().slice(0, n) : "");

function normalizeDomainInput(raw) {
  const trimmed = clean(raw, 2048);
  if (!trimmed) throw new Error("Enter a valid website URL or domain.");
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : "https://" + trimmed;
  let url;
  try {
    url = new URL(withProto);
  } catch {
    throw new Error("Enter a valid website URL or domain.");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443")))
  ) {
    throw new Error("Only public HTTP(S) URLs on standard ports are supported.");
  }
  const host = url.hostname.toLowerCase().replace(/\.+$/, "").replace(/^\[|\]$/g, "");
  if (
    !host ||
    !host.includes(".") ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".test") ||
    host.endsWith(".invalid") ||
    host.endsWith(".example") ||
    host.endsWith(".onion") ||
    host.endsWith(".arpa") ||
    /^[0-9.]+$/.test(host) ||
    host.includes(":")
  ) {
    throw new Error("Private or reserved network addresses are not allowed.");
  }
  return url;
}

export function classifyIntent(query) {
  const s = String(query || "").toLowerCase();
  if (/\b(price|pricing|cost|buy|order|cheap|deal|discount|coupon|hire|quote|near me)\b/.test(s)) return "Transactional";
  if (/\b(best|top|vs|versus|review|reviews|alternative|alternatives|compare|comparison|software|tool|tools|platform)\b/.test(s)) return "Commercial";
  if (/\b(how|what|why|when|where|which|guide|tutorial|meaning|tips|examples|checklist|template)\b/.test(s)) return "Informational";
  if (/\b(login|sign in|official|website|contact|address|dashboard|portal)\b/.test(s)) return "Navigational";
  return "Informational";
}

function tokenizeWords(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .map(w => w.replace(/^-+|-+$/g, ""))
    .filter(w => w.length > 2 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
}

function clusterKeywords(rows) {
  const groups = [];
  for (const row of rows) {
    const set = new Set(tokenizeWords(row.keyword));
    let best = null;
    let score = 0;
    for (const g of groups) {
      const overlap = [...set].filter(x => g.tokens.has(x)).length / Math.max(1, Math.min(set.size, g.tokens.size));
      if (overlap > score) {
        score = overlap;
        best = g;
      }
    }
    if (best && score >= 0.45) {
      best.rows.push(row);
      for (const w of set) best.tokens.add(w);
    } else {
      groups.push({ topic: row.keyword, rows: [row], tokens: set });
    }
  }
  return groups.map(g => ({
    topic: g.topic,
    count: g.rows.length,
    intent: classifyIntent(g.rows.map(x => x.keyword).join(" ")),
    keywords: g.rows.slice(0, 15).map(x => x.keyword)
  }));
}

export function freeKeywordOverview(seed) {
  const q = clean(seed, 80);
  if (q.length < 2) throw new Error("Enter a keyword between 2 and 80 characters.");
  const words = q.split(/\s+/).filter(Boolean);
  const lengthType = words.length <= 1 ? "Short-tail (broad)" : words.length === 2 ? "Mid-tail" : "Long-tail (specific)";
  const intent = classifyIntent(q);
  const variations = [
    `what is ${q}`,
    `how to use ${q}`,
    `best ${q}`,
    `${q} examples`,
    `${q} checklist`,
    `${q} vs alternatives`,
    `free ${q} tools`,
    `${q} for beginners`,
    `${q} pricing`,
    `${q} guide`
  ].map(kw => ({ keyword: kw, intent: classifyIntent(kw), words: kw.split(/\s+/).length }));

  return {
    mode: "free-first-party",
    keyword: q,
    wordCount: words.length,
    charCount: q.length,
    lengthType,
    intent,
    variations,
    thirdPartyMetrics: {
      searchVolume: null,
      cpc: null,
      difficulty: null,
      comingSoon: true
    },
    note: "Intent and variations are generated locally without third-party paid APIs. Connect Google Search Console on your project to see real impressions, clicks, and average position for matching queries."
  };
}

export function freeKeywordMagic(seed, filters = {}) {
  const q = clean(seed, 80);
  if (q.length < 2) throw new Error("Enter a seed keyword between 2 and 80 characters.");
  const templates = [
    ["Questions", [`what is ${q}`, `how does ${q} work`, `how to do ${q}`, `why use ${q}`, `when to use ${q}`, `which ${q} is best`, `how much does ${q} cost`, `can you automate ${q}`]],
    ["Commercial", [`best ${q}`, `top ${q} tools`, `${q} software`, `${q} platform`, `${q} reviews`, `${q} comparison`, `${q} vs competitors`, `${q} alternatives`, `free ${q} tool`]],
    ["Transactional", [`${q} pricing`, `${q} cost`, `buy ${q}`, `${q} service`, `${q} agency`, `${q} consultant`, `${q} trial`]],
    ["Actionable", [`${q} checklist`, `${q} template`, `${q} guide`, `${q} tutorial`, `${q} examples`, `${q} best practices`, `${q} strategy`, `${q} audit`, `${q} metrics`]],
    ["Audience", [`${q} for small business`, `${q} for beginners`, `${q} for ecommerce`, `${q} for saas`, `${q} for startups`, `${q} for local business`]]
  ];

  const all = [];
  const seen = new Set();
  for (const [group, list] of templates) {
    for (const kw of list) {
      const norm = kw.toLowerCase().trim();
      if (seen.has(norm)) continue;
      seen.add(norm);
      all.push({
        keyword: norm,
        group,
        intent: classifyIntent(norm),
        wordCount: norm.split(/\s+/).length
      });
    }
  }

  const include = clean(filters.include, 80).toLowerCase();
  const exclude = clean(filters.exclude, 80).toLowerCase();
  const intentFilter = clean(filters.intent, 30).toLowerCase();

  const filtered = all.filter(row =>
    (!include || row.keyword.includes(include)) &&
    (!exclude || !row.keyword.includes(exclude)) &&
    (!intentFilter || intentFilter === "all" || row.intent.toLowerCase() === intentFilter)
  );

  return {
    mode: "free-first-party",
    seed: q,
    rows: filtered,
    filteredCount: filtered.length,
    clusters: clusterKeywords(filtered),
    note: "Free keyword idea generator and intent clustering. Monthly search volume and Keyword Difficulty require a third-party dataset (Coming soon)."
  };
}

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

function extractAttr(tag, attr) {
  const re = new RegExp(`\\b${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const m = tag.match(re);
  return decodeHtmlEntities(m ? (m[1] ?? m[2] ?? m[3] ?? "") : "").trim();
}

export async function freePageSeoExtract(rawUrl) {
  const initialUrl = normalizeDomainInput(rawUrl);
  const res = await fetch(initialUrl.toString(), {
    method: "GET",
    redirect: "follow",
    headers: {
      "user-agent": "TargetBudInsightsBot/1.0 (+https://targetbud.com/)",
      accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8"
    },
    signal: AbortSignal.timeout(10000)
  });

  const finalUrl = res.url || initialUrl.toString();
  const finalParsed = normalizeDomainInput(finalUrl);
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
    throw new Error(`Expected HTML page but received ${contentType || "non-HTML content"} (HTTP ${res.status}).`);
  }

  const rawText = await res.text();
  const html = rawText.slice(0, 1024 * 1024);

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]) : "";

  let description = "";
  let robots = "";
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const name = (extractAttr(tag, "name") || extractAttr(tag, "property")).toLowerCase();
    const content = extractAttr(tag, "content");
    if (name === "description" && !description) description = content;
    if (name === "robots" && !robots) robots = content;
  }

  let canonical = "";
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = extractAttr(tag, "rel").toLowerCase().split(/\s+/);
    if (rel.includes("canonical") && !canonical) {
      canonical = extractAttr(tag, "href");
    }
  }

  const langMatch = html.match(/<html\b[^>]*\blang\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const lang = langMatch ? (langMatch[1] || langMatch[2] || "").trim() : "";

  const h1 = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => stripTags(m[1])).filter(Boolean).slice(0, 20);
  const h2 = [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)].map(m => stripTags(m[1])).filter(Boolean).slice(0, 40);
  const h3 = [...html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi)].map(m => stripTags(m[1])).filter(Boolean).slice(0, 40);

  const structuredDataTypes = [];
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(m[1]);
      const items = Array.isArray(parsed) ? parsed : parsed["@graph"] && Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
      for (const item of items) {
        if (item && item["@type"]) {
          const types = Array.isArray(item["@type"]) ? item["@type"] : [item["@type"]];
          structuredDataTypes.push(...types.map(String));
        }
      }
    } catch {
      structuredDataTypes.push("Invalid JSON-LD");
    }
  }

  const baseHost = finalParsed.hostname.toLowerCase().replace(/^www\./, "");
  const internalLinks = [];
  const externalLinks = [];
  const outboundDomainMap = new Map();
  let nofollowCount = 0;

  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const attrs = m[1];
    const href = extractAttr(attrs, "href");
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) continue;
    const rel = extractAttr(attrs, "rel").toLowerCase();
    const isNofollow = /\bnofollow\b/.test(rel);
    if (isNofollow) nofollowCount += 1;
    const anchor = stripTags(m[2]).slice(0, 120) || "(no anchor text)";
    let resolved;
    try {
      resolved = new URL(href, finalUrl);
    } catch {
      continue;
    }
    if (!["http:", "https:"].includes(resolved.protocol)) continue;
    const linkHost = resolved.hostname.toLowerCase().replace(/^www\./, "");
    if (linkHost === baseHost) {
      if (internalLinks.length < 150) internalLinks.push({ url: resolved.toString(), anchor, isNofollow });
    } else {
      if (externalLinks.length < 150) externalLinks.push({ url: resolved.toString(), domain: linkHost, anchor, isNofollow });
      const entry = outboundDomainMap.get(linkHost) || { domain: linkHost, links: 0, nofollow: 0 };
      entry.links += 1;
      if (isNofollow) entry.nofollow += 1;
      outboundDomainMap.set(linkHost, entry);
    }
  }

  const imgTags = [...html.matchAll(/<img\b[^>]*>/gi)];
  const missingAltImages = imgTags.filter(m => !extractAttr(m[0], "alt")).length;

  const cleanBodyHtml = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const bodyText = stripTags(cleanBodyHtml);
  const allTokens = tokenizeWords(bodyText);
  const wordCount = (bodyText.match(/[\p{L}\p{N}]+/gu) || []).length;

  const titleLower = title.toLowerCase();
  const h1Lower = h1.join(" ").toLowerCase();
  const descLower = description.toLowerCase();

  const freqMap = new Map();
  for (let i = 0; i < allTokens.length; i++) {
    const w1 = allTokens[i];
    freqMap.set(w1, (freqMap.get(w1) || 0) + 1);
    if (i < allTokens.length - 1) {
      const w2 = `${w1} ${allTokens[i + 1]}`;
      freqMap.set(w2, (freqMap.get(w2) || 0) + 1);
    }
  }

  const topKeywords = [...freqMap.entries()]
    .filter(([phrase, count]) => count >= 2 || titleLower.includes(phrase) || h1Lower.includes(phrase))
    .sort((a, b) => {
      const scoreA = b[1] + (titleLower.includes(b[0]) ? 5 : 0) + (h1Lower.includes(b[0]) ? 4 : 0);
      const scoreB = a[1] + (titleLower.includes(a[0]) ? 5 : 0) + (h1Lower.includes(a[0]) ? 4 : 0);
      return scoreA - scoreB;
    })
    .slice(0, 30)
    .map(([keyword, count]) => ({
      keyword,
      count,
      inTitle: titleLower.includes(keyword),
      inH1: h1Lower.includes(keyword),
      inDescription: descLower.includes(keyword),
      intent: classifyIntent(keyword)
    }));

  return {
    mode: "free-first-party",
    domain: baseHost,
    finalUrl,
    status: res.status,
    title,
    titleLength: title.length,
    description,
    descriptionLength: description.length,
    canonical,
    robots,
    lang,
    h1,
    h2,
    h3,
    wordCount,
    imageCount: imgTags.length,
    missingAltImages,
    structuredDataTypes: [...new Set(structuredDataTypes)],
    internalLinkCount: internalLinks.length,
    externalLinkCount: externalLinks.length,
    nofollowCount,
    internalLinks: internalLinks.slice(0, 100),
    externalLinks: externalLinks.slice(0, 100),
    outboundDomains: [...outboundDomainMap.values()].sort((a, b) => b.links - a.links).slice(0, 50),
    topKeywords,
    extractedText: bodyText.slice(0, 15000),
    serpPreview: {
      title: title || baseHost,
      url: finalUrl,
      description: description || "No meta description found in page HTML."
    }
  };
}

export async function freeCompareDomains(primary, competitor) {
  const urlA = normalizeDomainInput(primary);
  const urlB = normalizeDomainInput(competitor);
  if (urlA.hostname.replace(/^www\./, "") === urlB.hostname.replace(/^www\./, "")) {
    throw new Error("Enter two different valid domains to compare.");
  }
  const [a, b] = await Promise.all([freePageSeoExtract(urlA.toString()), freePageSeoExtract(urlB.toString())]);
  const mapA = new Map(a.topKeywords.map(x => [x.keyword, x]));
  const mapB = new Map(b.topKeywords.map(x => [x.keyword, x]));
  const sharedKeywords = [];
  const primaryOnlyKeywords = [];
  const competitorOnlyKeywords = [];

  for (const [kw, item] of mapA) {
    if (mapB.has(kw)) {
      sharedKeywords.push({
        keyword: kw,
        yourCount: item.count,
        competitorCount: mapB.get(kw).count,
        intent: item.intent
      });
    } else {
      primaryOnlyKeywords.push(item);
    }
  }
  for (const [kw, item] of mapB) {
    if (!mapA.has(kw)) competitorOnlyKeywords.push(item);
  }

  return {
    mode: "free-first-party",
    primary: a,
    competitor: b,
    sharedKeywords,
    primaryOnlyKeywords,
    competitorOnlyKeywords,
    note: "Live first-party comparison of homepage HTML, metadata, headings, schema, links, and on-page keywords. Third-party traffic estimates are Coming soon."
  };
}

export async function freeContentGap(domain, competitor) {
  const comp = await freeCompareDomains(domain, competitor);
  return {
    mode: "free-first-party",
    domain: comp.primary.domain,
    competitor: comp.competitor.domain,
    keywordGaps: comp.competitorOnlyKeywords.map(item => ({
      keyword: item.keyword,
      competitorCount: item.count,
      inCompetitorTitle: item.inTitle ? "Yes" : "No",
      inCompetitorH1: item.inH1 ? "Yes" : "No",
      intent: item.intent
    })),
    sharedCount: comp.sharedKeywords.length,
    note: "On-page topic & keyword gap discovered by comparing your homepage against the competitor's public homepage HTML. SERP volume and rank gaps are Coming soon."
  };
}
