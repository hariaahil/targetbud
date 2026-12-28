const CRAWL_CACHE_KEY = "targetbud-site-crawl-cache";
const SNAPSHOTS_KEY = "targetbud-crawl-snapshots";
const MAX_CACHED_DOMAINS = 3;
const MAX_SNAPSHOTS = 30;

export function normalizeAuditHost(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  try {
    const parsed = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return value.toLowerCase().replace(/^www\./, "");
  }
}

function safeGetStorage(storage) {
  if (storage) return storage;
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function extractIssuesFromCrawl(crawlData) {
  const issues = [];
  for (const item of crawlData?.siteAudit?.issues || []) {
    const hasBad = (item.bad || 0) > 0 || item.severity === "error";
    const hasWarn = (item.warn || 0) > 0 || item.severity === "warning";
    if (!hasBad && !hasWarn) continue;
    issues.push({
      key: `sa:${item.issueKey}`,
      title: item.name,
      severity: hasBad ? "error" : "warning",
      affectedCount: item.affectedPageCount || item.affectedUrls?.length || 0
    });
  }
  for (const f of crawlData?.advancedTechnical?.findings || []) {
    const sev = String(f.severity || "").toLowerCase();
    issues.push({
      key: `adv:${f.id || f.title}`,
      title: f.title,
      severity: sev === "critical" || sev === "high" ? "error" : sev === "medium" || sev === "low" ? "warning" : "notice",
      affectedCount: f.affectedCount ?? f.affectedUrls?.length ?? 0
    });
  }
  return issues;
}

export function loadCachedSiteCrawl(urlOrHost, storage) {
  const store = safeGetStorage(storage);
  const host = normalizeAuditHost(urlOrHost);
  if (!store || !host) return null;
  try {
    const raw = store.getItem(CRAWL_CACHE_KEY);
    if (!raw) return null;
    const cache = JSON.parse(raw);
    const entry = cache?.[host];
    return entry && typeof entry === "object" ? entry : null;
  } catch {
    return null;
  }
}

export function saveCachedSiteCrawl(crawlData, storage) {
  const store = safeGetStorage(storage);
  if (!store || !crawlData) return false;
  const host = normalizeAuditHost(crawlData.origin || crawlData.domain);
  if (!host) return false;
  try {
    let cache = {};
    try {
      const raw = store.getItem(CRAWL_CACHE_KEY);
      if (raw) cache = JSON.parse(raw) || {};
    } catch {
      cache = {};
    }
    const orderedKeys = [host, ...Object.keys(cache).filter(k => k !== host)].slice(0, MAX_CACHED_DOMAINS);
    const next = {};
    for (const k of orderedKeys) {
      next[k] = k === host ? crawlData : cache[k];
    }
    try {
      store.setItem(CRAWL_CACHE_KEY, JSON.stringify(next));
      return true;
    } catch {
      const compact = {
        ...crawlData,
        pages: Array.isArray(crawlData.pages) ? crawlData.pages.slice(0, 50) : []
      };
      store.setItem(CRAWL_CACHE_KEY, JSON.stringify({ [host]: compact }));
      return true;
    }
  } catch {
    return false;
  }
}

export function buildCrawlSnapshot(crawlData, score) {
  if (!crawlData) return null;
  const summary = crawlData.summary || {};
  const pages = Array.isArray(crawlData.pages) ? crawlData.pages : [];
  const issues = extractIssuesFromCrawl(crawlData);
  const errorCount =
    summary.failedChecks ?? issues.filter(i => i.severity === "error").length;
  const warningCount =
    summary.warningChecks ?? issues.filter(i => i.severity === "warning").length;
  return {
    checkedAt: crawlData.checkedAt || new Date().toISOString(),
    origin: crawlData.origin || crawlData.domain || "",
    score: Number.isFinite(Number(score)) ? Number(score) : 0,
    crawled: summary.crawled ?? pages.length,
    discovered: summary.discovered ?? 0,
    errors: errorCount,
    warnings: warningCount,
    passed: summary.passedChecks ?? 0,
    aiScore: crawlData.extended?.aiReadiness?.score ?? null,
    issues
  };
}

export function saveCrawlSnapshot(crawlData, score, storage) {
  const store = safeGetStorage(storage);
  const snapshot = buildCrawlSnapshot(crawlData, score);
  if (!store || !snapshot) return null;
  const host = normalizeAuditHost(snapshot.origin);
  if (!host) return null;
  const id = `${host}::${snapshot.checkedAt}`;
  try {
    let map = {};
    try {
      const raw = store.getItem(SNAPSHOTS_KEY);
      if (raw) map = JSON.parse(raw) || {};
    } catch {
      map = {};
    }
    const entries = [[id, snapshot], ...Object.entries(map).filter(([k]) => k !== id)].slice(0, MAX_SNAPSHOTS);
    store.setItem(SNAPSHOTS_KEY, JSON.stringify(Object.fromEntries(entries)));
    return snapshot;
  } catch {
    return snapshot;
  }
}

export function loadCrawlSnapshot(urlOrHost, checkedAt, storage) {
  const store = safeGetStorage(storage);
  const host = normalizeAuditHost(urlOrHost);
  if (!store || !host || !checkedAt) return null;
  try {
    const raw = store.getItem(SNAPSHOTS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) || {};
    return map[`${host}::${checkedAt}`] || null;
  } catch {
    return null;
  }
}

export function parseSummaryLines(summary) {
  return String(summary || "")
    .split("\n")
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => {
      const idx = line.indexOf(":");
      if (idx === -1) return { key: line.toLowerCase(), title: line, detail: "" };
      const title = line.slice(0, idx).trim();
      const detail = line.slice(idx + 1).trim();
      return { key: title.toLowerCase(), title, detail };
    });
}

export function compareCrawlRecords(recordA, recordB, storage) {
  if (!recordA || !recordB) return null;
  const timeA = new Date(recordA.checkedAt).getTime();
  const timeB = new Date(recordB.checkedAt).getTime();
  const [older, newer] = timeA <= timeB ? [recordA, recordB] : [recordB, recordA];

  const olderSnap = loadCrawlSnapshot(older.url, older.checkedAt, storage);
  const newerSnap = loadCrawlSnapshot(newer.url, newer.checkedAt, storage);

  const scoreOlder = Number(older.score ?? olderSnap?.score ?? 0);
  const scoreNewer = Number(newer.score ?? newerSnap?.score ?? 0);
  const scoreDelta = scoreNewer - scoreOlder;

  const hasSnapshots = Boolean(olderSnap && newerSnap);

  const fixedIssues = [];
  const newIssues = [];
  const changedIssues = [];
  let unchangedCount = 0;

  if (hasSnapshots) {
    const olderMap = new Map((olderSnap.issues || []).map(i => [i.key || i.title, i]));
    const newerMap = new Map((newerSnap.issues || []).map(i => [i.key || i.title, i]));

    for (const [key, item] of olderMap.entries()) {
      const next = newerMap.get(key);
      if (!next) {
        fixedIssues.push(item);
      } else if (next.affectedCount !== item.affectedCount || next.severity !== item.severity) {
        changedIssues.push({
          key,
          title: next.title || item.title,
          severity: next.severity,
          beforeCount: item.affectedCount,
          afterCount: next.affectedCount,
          delta: (next.affectedCount || 0) - (item.affectedCount || 0)
        });
      } else {
        unchangedCount++;
      }
    }
    for (const [key, item] of newerMap.entries()) {
      if (!olderMap.has(key)) {
        newIssues.push(item);
      }
    }
  } else {
    const olderLines = parseSummaryLines(older.summary);
    const newerLines = parseSummaryLines(newer.summary);
    const olderMap = new Map(olderLines.map(l => [l.key + "::" + l.detail, l]));
    const newerMap = new Map(newerLines.map(l => [l.key + "::" + l.detail, l]));

    for (const [k, item] of olderMap.entries()) {
      if (!newerMap.has(k)) {
        fixedIssues.push({ key: k, title: item.title, detail: item.detail, severity: "info" });
      } else {
        unchangedCount++;
      }
    }
    for (const [k, item] of newerMap.entries()) {
      if (!olderMap.has(k)) {
        newIssues.push({ key: k, title: item.title, detail: item.detail, severity: "info" });
      }
    }
  }

  return {
    older,
    newer,
    olderSnap,
    newerSnap,
    hasSnapshots,
    scoreOlder,
    scoreNewer,
    scoreDelta,
    crawledOlder: olderSnap?.crawled ?? null,
    crawledNewer: newerSnap?.crawled ?? null,
    crawledDelta: olderSnap && newerSnap ? (newerSnap.crawled || 0) - (olderSnap.crawled || 0) : null,
    errorsOlder: olderSnap?.errors ?? null,
    errorsNewer: newerSnap?.errors ?? null,
    errorsDelta: olderSnap && newerSnap ? (newerSnap.errors || 0) - (olderSnap.errors || 0) : null,
    warningsOlder: olderSnap?.warnings ?? null,
    warningsNewer: newerSnap?.warnings ?? null,
    warningsDelta: olderSnap && newerSnap ? (newerSnap.warnings || 0) - (olderSnap.warnings || 0) : null,
    fixedIssues,
    newIssues,
    changedIssues,
    unchangedCount
  };
}
