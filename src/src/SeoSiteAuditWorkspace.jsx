import React, { useEffect, useMemo, useState } from "react";
import { getIssueGuidance } from "../report-guidance.js";
import TargetBudLoader from "./TargetBudLoader.jsx";
import { compareCrawlRecords, normalizeAuditHost, parseSummaryLines } from "./site-audit-storage.js";

function SemiGauge({ value, tone = "purple", label }) {
  const pct = value == null || !Number.isFinite(Number(value)) ? 0 : Math.max(0, Math.min(100, Math.round(Number(value))));
  const r = 46;
  const c = Math.PI * r;
  const dash = (pct / 100) * c;
  return (
    <div className={"sa-gauge sa-gauge-" + tone} role="img" aria-label={label || `${pct}%`}>
      <svg viewBox="0 0 120 68">
        <path className="sa-gauge-track" d="M 14 58 A 46 46 0 0 1 106 58" />
        <path
          className="sa-gauge-fill"
          d="M 14 58 A 46 46 0 0 1 106 58"
          strokeDasharray={`${dash} ${c}`}
        />
      </svg>
      <div className="sa-gauge-value">
        <strong>{value == null ? "—" : `${pct}%`}</strong>
      </div>
    </div>
  );
}

function MiniSparkArea({ tone = "error", points = [] }) {
  const vals = points.length >= 2 ? points : [points[0] ?? 1, points[0] ?? 1];
  const max = Math.max(1, ...vals);
  const w = 110;
  const h = 34;
  const coords = vals.map((v, i) => {
    const x = (i / Math.max(1, vals.length - 1)) * w;
    const y = h - 4 - (v / max) * (h - 10);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const line = coords.join(" ");
  const area = `0,${h} ${line} ${w},${h}`;
  return (
    <svg className={"sa-spark sa-spark-" + tone} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <polygon className="sa-spark-area" points={area} />
      <polyline className="sa-spark-line" fill="none" points={line} />
    </svg>
  );
}

function formatHost(raw) {
  try {
    return new URL(raw).hostname;
  } catch {
    return raw || "Select a project";
  }
}

function formatShortPath(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.hostname + (u.pathname === "/" ? "/" : u.pathname + u.search);
  } catch {
    return rawUrl;
  }
}

function csvCell(v) {
  const s = String(Array.isArray(v) ? v.join(" | ") : v ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

function exportSiteCrawlCsv(siteCrawl) {
  if (!siteCrawl) return;
  const rows = [
    ["Type", "Severity", "Title / URL", "Status / Code", "Affected / Checks", "Category", "Detail / Recommendation"].map(csvCell).join(",")
  ];
  for (const issue of siteCrawl.siteAudit?.issues || []) {
    const guidance = getIssueGuidance(issue.issueKey);
    rows.push(
      [
        "Issue",
        issue.severity || (issue.bad > 0 ? "error" : "warning"),
        issue.name,
        `${issue.bad || 0} errors / ${issue.warn || 0} warnings`,
        `${issue.affectedPageCount || 0} pages`,
        "On-Page & Technical",
        guidance?.devFix || ""
      ]
        .map(csvCell)
        .join(",")
    );
  }
  for (const finding of siteCrawl.advancedTechnical?.findings || []) {
    rows.push(
      [
        "Technical Finding",
        finding.severity || "medium",
        finding.title,
        finding.category || "",
        `${finding.affectedCount ?? finding.affectedUrls?.length ?? 0} URLs`,
        finding.category || "Technical",
        finding.recommendation || finding.summary || ""
      ]
        .map(csvCell)
        .join(",")
    );
  }
  for (const page of siteCrawl.pages || []) {
    const checks = page.audit?.checks || [];
    const errors = checks.filter(c => c.status === "bad").length;
    const warnings = checks.filter(c => c.status === "warn").length;
    rows.push(
      [
        "Page",
        errors > 0 ? "error" : warnings > 0 ? "warning" : "passed",
        page.url,
        page.status || page.state || "",
        `${errors} errors · ${warnings} warnings`,
        `Depth ${page.depth ?? "—"}`,
        page.title || page.error || ""
      ]
        .map(csvCell)
        .join(",")
    );
  }
  const blob = new Blob(["\uFEFF" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = `targetbud-site-audit-${formatHost(siteCrawl.origin || siteCrawl.domain)}.csv`;
  a.click();
  URL.revokeObjectURL(href);
}

function classifyPage(page) {
  if (page.state === "blocked") return "blocked";
  if (page.state === "failed" || (page.status && page.status >= 400)) return "broken";
  if (page.redirects > 0 || (page.status && page.status >= 300 && page.status < 400)) return "redirects";
  const checks = page.audit?.checks || [];
  const hasBad = checks.some(c => c.status === "bad");
  const hasWarn = checks.some(c => c.status === "warn");
  if (hasBad || hasWarn) return "issues";
  return "healthy";
}

function severityRank(sev) {
  const s = String(sev || "").toLowerCase();
  if (s === "critical" || s === "error" || s === "bad") return 0;
  if (s === "high" || s === "warning" || s === "warn") return 1;
  if (s === "medium") return 2;
  return 3;
}

export default function SeoSiteAuditWorkspace({
  url,
  setUrl,
  loading,
  error,
  siteCrawl,
  history,
  score,
  onRunAudit,
  onCancelAudit,
  onSelectProjectUrl
}) {
  const [tab, setTab] = useState("overview");
  const [issueSeverityFilter, setIssueSeverityFilter] = useState("all");
  const [issueSearch, setIssueSearch] = useState("");
  const [expandedIssueKey, setExpandedIssueKey] = useState("");
  const [pageFilter, setPageFilter] = useState("all");
  const [pageSearch, setPageSearch] = useState("");
  const [pageSort, setPageSort] = useState("issues");
  const [selectedPageUrl, setSelectedPageUrl] = useState("");
  const [statsMode, setStatsMode] = useState("tile");
  const [compareOlderIdx, setCompareOlderIdx] = useState("");
  const [compareNewerIdx, setCompareNewerIdx] = useState("");
  const [showUrlEdit, setShowUrlEdit] = useState(false);
  const [trendShowHealth, setTrendShowHealth] = useState(true);
  const [trendShowIssues, setTrendShowIssues] = useState(true);

  const domain = formatHost(siteCrawl?.origin || url);
  const domainHistory = useMemo(() => {
    const host = normalizeAuditHost(siteCrawl?.origin || url);
    if (!host) return [];
    return (history || [])
      .filter(h => normalizeAuditHost(h.url) === host)
      .sort((a, b) => new Date(b.checkedAt) - new Date(a.checkedAt));
  }, [history, siteCrawl?.origin, url]);

  useEffect(() => {
    if (domainHistory.length < 2) {
      if (compareOlderIdx !== "") setCompareOlderIdx("");
      if (compareNewerIdx !== "") setCompareNewerIdx("");
      return;
    }
    const maxIdx = domainHistory.length - 1;
    const olderValid = compareOlderIdx !== "" && Number(compareOlderIdx) >= 0 && Number(compareOlderIdx) <= maxIdx;
    const newerValid = compareNewerIdx !== "" && Number(compareNewerIdx) >= 0 && Number(compareNewerIdx) <= maxIdx;
    if (!olderValid && !newerValid) {
      setCompareOlderIdx("1");
      setCompareNewerIdx("0");
    } else {
      if (!olderValid) setCompareOlderIdx("");
      if (!newerValid) setCompareNewerIdx("");
    }
  }, [domainHistory]);

  const crawlComparison = useMemo(() => {
    if (compareOlderIdx === "" || compareNewerIdx === "" || compareOlderIdx === compareNewerIdx) return null;
    const a = domainHistory[Number(compareOlderIdx)];
    const b = domainHistory[Number(compareNewerIdx)];
    if (!a || !b) return null;
    return compareCrawlRecords(a, b);
  }, [domainHistory, compareOlderIdx, compareNewerIdx]);

  const previousHistoryScore = domainHistory.length >= 2 ? domainHistory[1].score : null;
  const scoreDelta = siteCrawl && previousHistoryScore != null ? score - previousHistoryScore : null;

  const summary = siteCrawl?.summary || {};
  const pages = siteCrawl?.pages || [];

  const pageBuckets = useMemo(() => {
    const counts = { healthy: 0, issues: 0, broken: 0, redirects: 0, blocked: summary.blocked || 0 };
    for (const p of pages) {
      const bucket = classifyPage(p);
      if (bucket === "blocked") continue;
      counts[bucket] = (counts[bucket] || 0) + 1;
    }
    return counts;
  }, [pages, summary.blocked]);

  const totalBucketPages = Math.max(
    1,
    pageBuckets.healthy + pageBuckets.issues + pageBuckets.broken + pageBuckets.redirects + pageBuckets.blocked
  );

  const aiReadiness = siteCrawl?.extended?.aiReadiness || null;
  const aiBots = aiReadiness?.bots || [];
  const blockedBotsCount = useMemo(() => aiBots.filter(b => !b.allowed).length, [aiBots]);

  const unifiedIssues = useMemo(() => {
    if (!siteCrawl) return [];
    const list = [];
    for (const item of siteCrawl.siteAudit?.issues || []) {
      const hasErrors = (item.bad || 0) > 0 || item.severity === "error";
      const hasWarnings = (item.warn || 0) > 0 || item.severity === "warning";
      if (!hasErrors && !hasWarnings) continue;
      const severity = hasErrors ? "error" : "warning";
      const guidance = getIssueGuidance(item.issueKey);
      list.push({
        key: "sa:" + item.issueKey,
        issueKey: item.issueKey,
        title: item.name,
        severity,
        category: "On-Page & Technical",
        tag: "",
        affectedCount: item.affectedPageCount || item.affectedUrls?.length || 0,
        affectedUrls: item.affectedUrls || [],
        detail: item.examples?.[0]?.detail || "",
        why: guidance?.why || "",
        howToFix: guidance?.devFix || ""
      });
    }
    for (const f of siteCrawl.advancedTechnical?.findings || []) {
      const sev = String(f.severity || "").toLowerCase();
      const normalized =
        sev === "critical" || sev === "high" ? "error" : sev === "medium" || sev === "low" ? "warning" : "notice";
      list.push({
        key: "adv:" + (f.id || f.title),
        issueKey: f.id || "",
        title: f.title,
        severity: normalized,
        category: f.category || "Technical SEO",
        tag: "",
        affectedCount: f.affectedCount ?? f.affectedUrls?.length ?? 0,
        affectedUrls: f.affectedUrls || [],
        detail: f.summary || "",
        why: f.summary || "",
        howToFix: f.recommendation || ""
      });
    }
    if (aiReadiness && aiReadiness.llmsFound === false) {
      list.push({
        key: "ext:llms-txt",
        issueKey: "llms_txt",
        title: "Llms.txt not found",
        severity: "notice",
        category: "AI Search",
        tag: "AI Search",
        affectedCount: 1,
        affectedUrls: [siteCrawl.origin || url].filter(Boolean),
        detail: "Add an /llms.txt file to highlight key site content for AI crawlers.",
        why: "AI assistants and LLM search engines look for /llms.txt to discover canonical site summaries.",
        howToFix: "Publish a concise /llms.txt markdown file at your site root linking to your core pages."
      });
    }
    if (siteCrawl.extended && (siteCrawl.extended.securityHeaderCount ?? 0) === 0) {
      list.push({
        key: "ext:hsts",
        issueKey: "security_headers",
        title: "Security headers / HSTS missing",
        severity: "notice",
        category: "HTTPS & Security",
        tag: "",
        affectedCount: 1,
        affectedUrls: [siteCrawl.origin || url].filter(Boolean),
        detail: "Enable Strict-Transport-Security (HSTS) and core security headers on your server.",
        why: "HSTS enforces HTTPS connections and protects visitors from protocol downgrade attacks.",
        howToFix: "Configure your web server or CDN to send Strict-Transport-Security headers over HTTPS."
      });
    }
    return list.sort((a, b) => severityRank(a.severity) - severityRank(b.severity) || b.affectedCount - a.affectedCount);
  }, [siteCrawl, aiReadiness, url]);

  const errorIssues = useMemo(() => unifiedIssues.filter(i => i.severity === "error"), [unifiedIssues]);
  const warningIssues = useMemo(() => unifiedIssues.filter(i => i.severity === "warning"), [unifiedIssues]);
  const noticeIssues = useMemo(() => unifiedIssues.filter(i => i.severity === "notice"), [unifiedIssues]);

  const pagesToImprove = useMemo(() => {
    return [...pages]
      .map(p => {
        const badChecks = (p.audit?.checks || []).filter(c => c.status === "bad" || c.status === "warn");
        return {
          ...p,
          issueCount: badChecks.length,
          topIssue: badChecks[0]?.name || (p.status >= 400 ? `HTTP ${p.status}` : "")
        };
      })
      .filter(p => p.issueCount > 0 || (p.status && p.status >= 400))
      .sort((a, b) => b.issueCount - a.issueCount)
      .slice(0, 5);
  }, [pages]);

  const filteredIssues = useMemo(() => {
    const q = issueSearch.trim().toLowerCase();
    return unifiedIssues.filter(item => {
      if (issueSeverityFilter !== "all" && item.severity !== issueSeverityFilter) return false;
      if (q && !item.title.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [unifiedIssues, issueSeverityFilter, issueSearch]);

  const filteredPages = useMemo(() => {
    const q = pageSearch.trim().toLowerCase();
    const list = pages.filter(page => {
      const bucket = classifyPage(page);
      if (pageFilter !== "all" && bucket !== pageFilter) return false;
      if (q && !String(page.url || "").toLowerCase().includes(q) && !String(page.title || "").toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (pageSort === "url") return String(a.url).localeCompare(String(b.url));
      if (pageSort === "status") return (b.status || 0) - (a.status || 0);
      if (pageSort === "depth") return (a.depth ?? 99) - (b.depth ?? 99);
      if (pageSort === "inlinks") return (b.incomingLinks ?? 0) - (a.incomingLinks ?? 0);
      const aErr = (a.audit?.checks || []).filter(c => c.status === "bad").length * 10 + (a.audit?.checks || []).filter(c => c.status === "warn").length;
      const bErr = (b.audit?.checks || []).filter(c => c.status === "bad").length * 10 + (b.audit?.checks || []).filter(c => c.status === "warn").length;
      return bErr - aErr;
    });
  }, [pages, pageFilter, pageSearch, pageSort]);

  const selectedPage = useMemo(() => pages.find(p => p.url === selectedPageUrl) || null, [pages, selectedPageUrl]);

  const httpsPagesCount = useMemo(() => pages.filter(p => String(p.url || "").startsWith("https://")).length, [pages]);
  const httpsPercent = pages.length ? Math.round((httpsPagesCount / pages.length) * 100) : null;
  const schemaPagesCount = useMemo(
    () => pages.filter(p => (p.structuredData || []).length > 0 || p.audit?.page?.structuredData).length,
    [pages]
  );
  const schemaPercent = pages.length ? Math.round((schemaPagesCount / pages.length) * 100) : null;
  const hreflangPagesCount = useMemo(() => pages.filter(p => (p.hreflang || []).length > 0).length, [pages]);
  const crawlabilityPercent =
    summary.discovered > 0 ? Math.min(100, Math.round(((summary.crawled || 0) / summary.discovered) * 100)) : null;
  const internalLinkingPercent = pages.length
    ? Math.max(0, 100 - Math.round(((summary.orphanPages || 0) / pages.length) * 100))
    : null;

  const statusBuckets = useMemo(() => {
    const map = { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0, other: 0 };
    for (const p of pages) {
      const s = Number(p.status || 0);
      if (s >= 200 && s < 300) map["2xx"]++;
      else if (s >= 300 && s < 400) map["3xx"]++;
      else if (s >= 400 && s < 500) map["4xx"]++;
      else if (s >= 500) map["5xx"]++;
      else map.other++;
    }
    return map;
  }, [pages]);

  const depthBuckets = useMemo(() => {
    const map = { "0": 0, "1": 0, "2": 0, "3+": 0 };
    for (const p of pages) {
      const d = p.depth;
      if (d === 0) map["0"]++;
      else if (d === 1) map["1"]++;
      else if (d === 2) map["2"]++;
      else map["3+"]++;
    }
    return map;
  }, [pages]);

  const trendPoints = useMemo(() => {
    const pts = [...domainHistory].reverse().slice(-7);
    if (!pts.length && siteCrawl) {
      return [{ checkedAt: siteCrawl.checkedAt, score, issues: unifiedIssues.length }];
    }
    return pts.map((h, idx) => ({
      checkedAt: h.checkedAt,
      score: h.score,
      issues: idx === pts.length - 1 && siteCrawl ? unifiedIssues.length : 0
    }));
  }, [domainHistory, siteCrawl, score, unifiedIssues.length]);

  function openIssuesFiltered(sev) {
    setIssueSeverityFilter(sev);
    setTab("issues");
  }

  function openPagesFiltered(filter) {
    setPageFilter(filter);
    setTab("pages");
  }

  return (
    <section className="sa-workspace" id="seo-site-audit">
      {/* Semrush-style Site Audit Header */}
      <header className="sa-header">
        <div className="sa-header-main">
          <div className="seo-breadcrumb">Home &nbsp;›&nbsp; SEO &nbsp;›&nbsp; Site Audit</div>
          <div className="sa-title-row">
            <h1>
              Site Audit: <span>{domain}</span>
            </h1>
            {siteCrawl && <span className="sa-status-pill is-done">Completed</span>}
            {loading && <span className="sa-status-pill is-running">Crawling…</span>}
            <button type="button" className="sa-change-url-btn" onClick={() => setShowUrlEdit(v => !v)}>
              {showUrlEdit ? "Hide URL" : "Change URL"}
            </button>
          </div>
          <div className="sa-meta-strip">
            <span>{domain}</span>
            <span>
              Updated:{" "}
              <b>
                {siteCrawl?.checkedAt
                  ? new Date(siteCrawl.checkedAt).toLocaleString()
                  : domainHistory[0]?.checkedAt
                    ? new Date(domainHistory[0].checkedAt).toLocaleString()
                    : "Not audited yet"}
              </b>
            </span>
            <span>
              Crawler: <b>TargetBudSEOAnalyzer/1.0</b>
            </span>
            <span>
              JS rendering: <b>Coming soon</b>
            </span>
            <span>
              Pages crawled: <b>{siteCrawl ? `${summary.crawled ?? 0}/${summary.limit ?? 100}` : "Up to 100"}</b>
            </span>
          </div>
        </div>
        <div className="sa-header-actions">
          {loading ? (
            <button type="button" className="sa-btn-danger" onClick={onCancelAudit}>
              Cancel crawl
            </button>
          ) : (
            <button type="button" className="sa-btn-dark" onClick={onRunAudit} disabled={!url}>
              {siteCrawl || domainHistory.length > 0 ? "↻ Rerun audit" : "Start Site Audit"}
            </button>
          )}
          <button type="button" className="sa-btn-secondary" disabled={!siteCrawl} onClick={() => window.print()}>
            PDF
          </button>
          <button type="button" className="sa-btn-secondary" disabled={!siteCrawl} onClick={() => exportSiteCrawlCsv(siteCrawl)}>
            Export CSV
          </button>
          <button
            type="button"
            className="sa-btn-secondary"
            onClick={() => {
              if (navigator.share) navigator.share({ title: `Site Audit: ${domain}`, url: location.href }).catch(() => {});
              else navigator.clipboard?.writeText(location.href);
            }}
          >
            Share
          </button>
        </div>
      </header>

      {(showUrlEdit || !siteCrawl) && (
        <form className="sa-crawl-bar" onSubmit={onRunAudit}>
          <div className="sa-crawl-bar-input">
            <label htmlFor="seo-url" className="sr-only">
              Website URL
            </label>
            <input
              id="seo-url"
              type="url"
              required
              maxLength={2048}
              inputMode="url"
              placeholder="https://example.com"
              value={url}
              onChange={e => (onSelectProjectUrl ? onSelectProjectUrl(e.target.value) : setUrl(e.target.value))}
            />
          </div>
          <button type="submit" className="sa-btn-primary" disabled={loading}>
            {loading ? "Crawling site…" : siteCrawl ? "Run new audit →" : "Run Site Audit →"}
          </button>
          <small className="sa-crawl-bar-note">
            Crawls up to 100 same-origin pages via internal links &amp; sitemaps, respects Googlebot robots.txt, and runs full Phase 2 technical diagnostics.
          </small>
        </form>
      )}

      {loading && (
        <div className="sa-card sa-loading-card">
          <TargetBudLoader
            title={`Crawling ${domain}…`}
            subtitle="Discovering sitemaps, evaluating robots.txt, fetching same-origin pages, and running technical & AI readiness checks."
            onCancel={onCancelAudit}
          />
        </div>
      )}

      {error && (
        <div className="sa-error-banner" role="alert">
          <strong>Audit could not be completed:</strong> {error}
        </div>
      )}

      {/* Semrush-style Horizontal Tabs */}
      <nav className="sa-tabs" aria-label="Site Audit sections">
        <button type="button" className={tab === "overview" ? "is-active" : ""} onClick={() => setTab("overview")}>
          Overview
        </button>
        <button type="button" className={tab === "issues" ? "is-active" : ""} onClick={() => setTab("issues")}>
          Issues {siteCrawl && <span className="sa-tab-badge">{unifiedIssues.length}</span>}
        </button>
        <button type="button" className={tab === "pages" ? "is-active" : ""} onClick={() => setTab("pages")}>
          Crawled Pages {siteCrawl && <span className="sa-tab-badge">{pages.length}</span>}
        </button>
        <button type="button" className={tab === "statistics" ? "is-active" : ""} onClick={() => setTab("statistics")}>
          Statistics
        </button>
        <button type="button" className={tab === "compare" ? "is-active" : ""} onClick={() => setTab("compare")}>
          Compare Crawls
        </button>
        <button type="button" className={tab === "progress" ? "is-active" : ""} onClick={() => setTab("progress")}>
          Progress
        </button>
        <button type="button" className={tab === "js-impact" ? "is-active" : ""} onClick={() => setTab("js-impact")}>
          JS Impact <span className="sa-soon-pill">Soon</span>
        </button>
      </nav>

      {/* Empty or Last Saved Audit State when full crawl cache is absent */}
      {!siteCrawl && !loading && tab !== "compare" && tab !== "progress" && tab !== "js-impact" && (
        domainHistory.length > 0 ? (
          <div className="sa-card sa-saved-audit-card">
            <div className="sa-saved-audit-head">
              <div>
                <span className="sa-status-pill is-done">Last saved audit</span>
                <h2>Site Audit: {domain}</h2>
                <p className="sa-saved-audit-meta">
                  Audited on <b>{new Date(domainHistory[0].checkedAt).toLocaleString()}</b>
                </p>
              </div>
              <div className="sa-saved-audit-score">
                <SemiGauge value={domainHistory[0].score} tone="purple" label={`Site Health ${domainHistory[0].score}%`} />
                <span>Site Health</span>
              </div>
            </div>
            {domainHistory[0].summary && (
              <div className="sa-saved-audit-checks">
                <h4>Recorded check summary</h4>
                <ul>
                  {parseSummaryLines(domainHistory[0].summary)
                    .slice(0, 8)
                    .map((item, idx) => (
                      <li key={idx}>
                        <strong>{item.title}</strong>
                        {item.detail ? <span> — {item.detail}</span> : null}
                      </li>
                    ))}
                </ul>
              </div>
            )}
            <p className="sa-card-note">
              Showing your last saved audit summary. Rerun the audit to load full page-by-page crawl, issues, and technical details in this browser.
            </p>
            <div className="sa-saved-audit-actions">
              <button type="button" className="sa-btn-primary" onClick={onRunAudit} disabled={!url}>
                ↻ Rerun Site Audit →
              </button>
              {domainHistory.length >= 2 && (
                <button type="button" className="sa-btn-secondary" onClick={() => setTab("compare")}>
                  Compare Crawls ({domainHistory.length})
                </button>
              )}
              <button type="button" className="sa-btn-secondary" onClick={() => setTab("progress")}>
                View Progress
              </button>
            </div>
          </div>
        ) : (
          <div className="sa-empty-state">
            <div className="sa-empty-icon" aria-hidden="true">◉</div>
            <h2>Run your first Site Audit for {domain}</h2>
            <p>
              TargetBud’s crawler scans up to 100 pages, inspects sitemaps and robots.txt, checks canonicals, redirects,
              hreflang, structured data, internal linking, and AI bot access.
            </p>
            <button type="button" className="sa-btn-primary" onClick={onRunAudit} disabled={!url}>
              Start Site Audit →
            </button>
          </div>
        )
      )}

      {/* TAB 1: OVERVIEW (Matches Semrush Screenshot Structure) */}
      {siteCrawl && tab === "overview" && (
        <div className="sa-overview">
          {/* Row 1: 4 Summary Cards */}
          <div className="sa-top-grid">
            {/* Card 1: Site Health */}
            <article className="sa-card sa-card-health">
              <div className="sa-card-head">
                <h3>Site Health</h3>
                {scoreDelta != null ? (
                  <span className={"sa-delta " + (scoreDelta >= 0 ? "is-up" : "is-down")}>
                    {scoreDelta >= 0 ? `+${scoreDelta}%` : `${scoreDelta}%`}
                  </span>
                ) : (
                  <span className="sa-muted-count">no changes</span>
                )}
              </div>
              <SemiGauge value={score} tone="purple" label={`Site Health ${score}%`} />
              <div className="sa-health-bench">
                <span>Target benchmark</span>
                <strong>85%+</strong>
              </div>
            </article>

            {/* Card 2: AI Search Health */}
            <article className="sa-card sa-card-ai">
              <div className="sa-card-head">
                <h3>AI Search Health</h3>
                <span className={"sa-ai-pill " + ((aiReadiness?.score ?? 0) >= 75 ? "is-good" : "is-warn")}>
                  {(aiReadiness?.score ?? 0) >= 75 ? "Good" : "Needs review"}
                </span>
              </div>
              <SemiGauge
                value={aiReadiness?.score ?? null}
                tone="teal"
                label={`AI Search Health ${aiReadiness?.score ?? "not measured"}%`}
              />
              <div className="sa-ai-links">
                <button type="button" className="sa-link-btn" onClick={() => openIssuesFiltered("all")}>
                  {aiReadiness ? `${Math.max(0, aiReadiness.measured - aiReadiness.passed)} issues` : "Run probes"}
                </button>
                <button type="button" className="sa-link-btn" onClick={() => setTab("statistics")}>
                  {blockedBotsCount === 0 ? "No bots blocked" : `${blockedBotsCount} bots blocked`}
                </button>
              </div>
            </article>

            {/* Card 3: Errors & Warnings stacked with Sparklines */}
            <article className="sa-card sa-card-errwarn">
              <div className="sa-ew-row">
                <div>
                  <span className="sa-ew-label">Errors</span>
                  <button type="button" className="sa-ew-num is-error" onClick={() => openIssuesFiltered("error")}>
                    {summary.failedChecks ?? errorIssues.length}
                  </button>
                </div>
                <MiniSparkArea tone="error" points={[summary.failedChecks ?? errorIssues.length, summary.failedChecks ?? errorIssues.length]} />
              </div>
              <div className="sa-ew-divider" />
              <div className="sa-ew-row">
                <div>
                  <span className="sa-ew-label">Warnings</span>
                  <button type="button" className="sa-ew-num is-warning" onClick={() => openIssuesFiltered("warning")}>
                    {summary.warningChecks ?? warningIssues.length}
                  </button>
                </div>
                <MiniSparkArea tone="warning" points={[summary.warningChecks ?? warningIssues.length, summary.warningChecks ?? warningIssues.length]} />
              </div>
            </article>

            {/* Card 4: Crawled Pages */}
            <article className="sa-card sa-card-crawled">
              <div className="sa-card-head">
                <h3>Crawled Pages</h3>
                <span className="sa-muted-count">{summary.crawled ?? 0}/{summary.limit ?? 100}</span>
              </div>
              <div className="sa-big-num">
                <strong>{summary.crawled ?? 0}</strong>
              </div>
              <div className="sa-crawled-sub">
                <button type="button" className="sa-link-btn" onClick={() => openPagesFiltered("broken")}>
                  Broken: <b className="is-red">{pageBuckets.broken}</b>
                </button>
                <button type="button" className="sa-link-btn" onClick={() => openPagesFiltered("issues")}>
                  Have issues: <b>{pageBuckets.issues}</b>
                </button>
              </div>
              <div className="sa-stacked-bar" aria-label="Crawled pages status distribution">
                {pageBuckets.healthy > 0 && (
                  <span
                    className="seg-healthy"
                    style={{ width: `${(pageBuckets.healthy / totalBucketPages) * 100}%` }}
                    title={`Healthy: ${pageBuckets.healthy}`}
                  />
                )}
                {pageBuckets.issues > 0 && (
                  <span
                    className="seg-issues"
                    style={{ width: `${(pageBuckets.issues / totalBucketPages) * 100}%` }}
                    title={`Have issues: ${pageBuckets.issues}`}
                  />
                )}
                {pageBuckets.broken > 0 && (
                  <span
                    className="seg-broken"
                    style={{ width: `${(pageBuckets.broken / totalBucketPages) * 100}%` }}
                    title={`Broken: ${pageBuckets.broken}`}
                  />
                )}
                {pageBuckets.redirects > 0 && (
                  <span
                    className="seg-redirects"
                    style={{ width: `${(pageBuckets.redirects / totalBucketPages) * 100}%` }}
                    title={`Redirects: ${pageBuckets.redirects}`}
                  />
                )}
                {pageBuckets.blocked > 0 && (
                  <span
                    className="seg-blocked"
                    style={{ width: `${(pageBuckets.blocked / totalBucketPages) * 100}%` }}
                    title={`Blocked: ${pageBuckets.blocked}`}
                  />
                )}
              </div>
            </article>
          </div>

          {/* Row 2: Top Issues (left) + Issue Trend (right) */}
          <div className="sa-mid-two-col">
            <article className="sa-card sa-top-issues-card">
              <div className="sa-card-head">
                <h3>Top Issues</h3>
                <button type="button" className="sa-btn-outline" onClick={() => openIssuesFiltered("all")}>
                  View all
                </button>
              </div>
              {unifiedIssues.length > 0 ? (
                <div className="sa-semrush-table">
                  <div className="sa-semrush-thead">
                    <span>Description</span>
                    <span>Issues</span>
                  </div>
                  {unifiedIssues.slice(0, 5).map(item => (
                    <div className="sa-semrush-row-wrap" key={item.key}>
                      <div className="sa-semrush-row">
                        <div className="sa-semrush-desc">
                          <span className={"sa-sev-icon is-" + item.severity} aria-hidden="true">
                            {item.severity === "error" ? "!" : item.severity === "warning" ? "▲" : "i"}
                          </span>
                          <div>
                            <div className="sa-issue-title-line">
                              <button
                                type="button"
                                className="sa-issue-title-btn"
                                onClick={() => setExpandedIssueKey(expandedIssueKey === item.key ? "" : item.key)}
                              >
                                {item.title}
                              </button>
                              {item.tag && <span className="sa-inline-tag">{item.tag}</span>}
                            </div>
                            <small>{item.howToFix || item.detail || item.category}</small>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="sa-count-link"
                          onClick={() => {
                            setExpandedIssueKey(item.key);
                            setTab("issues");
                          }}
                        >
                          {item.affectedCount}
                        </button>
                      </div>
                      {expandedIssueKey === item.key && (
                        <div className="sa-howto-box">
                          {item.why && <p><b>Why it matters:</b> {item.why}</p>}
                          {item.howToFix && <p><b>How to fix:</b> {item.howToFix}</p>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="sa-clean-issues">
                  <strong>No errors or warnings detected</strong>
                  <p>All measured checks across {summary.crawled ?? 0} crawled pages passed.</p>
                </div>
              )}
            </article>

            {/* Issue Trend Chart */}
            <article className="sa-card sa-trend-card">
              <div className="sa-card-head">
                <h3>Issue Trend</h3>
                <span className="sa-muted-count">
                  {siteCrawl?.checkedAt ? new Date(siteCrawl.checkedAt).toLocaleDateString() : ""}
                </span>
              </div>
              <div className="sa-trend-toggles">
                <label>
                  <input type="checkbox" checked={trendShowHealth} onChange={e => setTrendShowHealth(e.target.checked)} />
                  <i className="dot-purple" /> Site Health
                </label>
                <label>
                  <input type="checkbox" checked={trendShowIssues} onChange={e => setTrendShowIssues(e.target.checked)} />
                  <i className="dot-slate" /> All Issues
                </label>
              </div>
              <div className="sa-trend-chart">
                {(() => {
                  const w = 360;
                  const h = 150;
                  const padL = 36;
                  const padR = 28;
                  const padT = 14;
                  const padB = 24;
                  const plotW = w - padL - padR;
                  const plotH = h - padT - padB;
                  const maxIssues = Math.max(10, ...trendPoints.map(p => p.issues || 0));
                  const xAt = idx =>
                    trendPoints.length === 1 ? padL + plotW / 2 : padL + (idx / (trendPoints.length - 1)) * plotW;
                  const yHealth = val => padT + plotH - (Math.max(0, Math.min(100, val)) / 100) * plotH;
                  const yIssues = val => padT + plotH - (Math.max(0, val) / maxIssues) * plotH;
                  const healthPts = trendPoints.map((p, i) => `${xAt(i)},${yHealth(p.score)}`).join(" ");
                  const issuePts = trendPoints.map((p, i) => `${xAt(i)},${yIssues(p.issues)}`).join(" ");
                  return (
                    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Site Health and Issue Trend">
                      {[0, 50, 100].map(pct => {
                        const y = yHealth(pct);
                        return (
                          <g key={pct}>
                            <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#eef1f6" strokeWidth="1" />
                            <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#64748b">
                              {pct}%
                            </text>
                          </g>
                        );
                      })}
                      {trendShowHealth && trendPoints.length > 1 && (
                        <polyline fill="none" stroke="#6c5ce7" strokeWidth="2.5" points={healthPts} />
                      )}
                      {trendShowIssues && trendPoints.length > 1 && (
                        <polyline fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="4 3" points={issuePts} />
                      )}
                      {trendPoints.map((p, i) => (
                        <g key={i}>
                          {trendShowHealth && <circle cx={xAt(i)} cy={yHealth(p.score)} r="4" fill="#6c5ce7" />}
                          {trendShowIssues && <circle cx={xAt(i)} cy={yIssues(p.issues)} r="3.5" fill="#64748b" />}
                          <text x={xAt(i)} y={h - 6} textAnchor="middle" fontSize="9" fill="#64748b">
                            {new Date(p.checkedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                          </text>
                        </g>
                      ))}
                    </svg>
                  );
                })()}
              </div>
              <small className="sa-card-note">
                Run additional audits over time to build a multi-point crawl history trend.
              </small>
            </article>
          </div>

          {/* Row 3: Pages to Improve (left) + Thematic Reports 2x4 Grid (right) */}
          <div className="sa-bottom-two-col">
            <article className="sa-card sa-pages-improve-card">
              <div className="sa-card-head">
                <h3>Pages to Improve</h3>
                <button type="button" className="sa-btn-outline" onClick={() => openPagesFiltered("all")}>
                  View all
                </button>
              </div>
              {pagesToImprove.length > 0 ? (
                <div className="sa-semrush-table">
                  <div className="sa-semrush-thead">
                    <span>Page</span>
                    <span>Issues</span>
                  </div>
                  {pagesToImprove.map(p => (
                    <div className="sa-semrush-row" key={p.url}>
                      <div className="sa-page-improve-info">
                        <button
                          type="button"
                          className="sa-url-link"
                          onClick={() => {
                            setSelectedPageUrl(p.url);
                            setTab("pages");
                          }}
                        >
                          {formatShortPath(p.url)}
                        </button>
                        <small>● {p.topIssue || "Review page checks"}</small>
                      </div>
                      <button
                        type="button"
                        className="sa-count-link"
                        onClick={() => {
                          setSelectedPageUrl(p.url);
                          setTab("pages");
                        }}
                      >
                        {p.issueCount || 1}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="sa-card-note">All crawled pages passed without errors or warnings.</p>
              )}
              <button type="button" className="sa-link-btn sa-mt-10" onClick={() => openPagesFiltered("all")}>
                View all crawled pages
              </button>
            </article>

            {/* Thematic Reports (2x4 Grid inside outer card) */}
            <article className="sa-card sa-thematic-outer">
              <div className="sa-card-head">
                <h3>Thematic Reports</h3>
                <span className="sa-muted-count">8 technical modules</span>
              </div>
              <div className="sa-thematic-2x4">
                <button type="button" className="sa-thematic-tile" onClick={() => setTab("statistics")}>
                  <span>Robots.txt</span>
                  <small>{siteCrawl.robots?.found ? `HTTP ${siteCrawl.robots.status} · ${siteCrawl.robots.rulesChecked} rules` : "Not found"}</small>
                </button>

                <button type="button" className="sa-thematic-tile" onClick={() => setTab("statistics")}>
                  <span>Crawlability</span>
                  <strong className="is-blue">{crawlabilityPercent != null ? `${crawlabilityPercent}%` : "—"}</strong>
                </button>

                <button type="button" className="sa-thematic-tile" onClick={() => openIssuesFiltered("all")}>
                  <span>HTTPS</span>
                  <strong className="is-blue">{httpsPercent != null ? `${httpsPercent}%` : "—"}</strong>
                </button>

                <button type="button" className="sa-thematic-tile" onClick={() => setTab("statistics")}>
                  <span>International SEO</span>
                  {hreflangPagesCount > 0 ? (
                    <strong className="is-blue">{hreflangPagesCount} pages</strong>
                  ) : (
                    <small>International SEO is not implemented on this site.</small>
                  )}
                </button>

                <div className="sa-thematic-tile is-muted">
                  <span>Core Web Vitals</span>
                  <small>Coming soon</small>
                </div>

                <button type="button" className="sa-thematic-tile" onClick={() => setTab("pages")}>
                  <span>Site Performance</span>
                  {siteCrawl.extended?.timingMs != null ? (
                    <strong className="is-blue">{siteCrawl.extended.timingMs} ms</strong>
                  ) : (
                    <small>Coming soon</small>
                  )}
                </button>

                <button type="button" className="sa-thematic-tile" onClick={() => setTab("statistics")}>
                  <span>Internal Linking</span>
                  <strong className="is-blue">{internalLinkingPercent != null ? `${internalLinkingPercent}%` : "—"}</strong>
                </button>

                <button type="button" className="sa-thematic-tile" onClick={() => setTab("statistics")}>
                  <span>Markup</span>
                  <strong className="is-blue">{schemaPercent != null ? `${schemaPercent}%` : "—"}</strong>
                </button>
              </div>
            </article>
          </div>
        </div>
      )}

      {/* TAB 2: ISSUES */}
      {siteCrawl && tab === "issues" && (
        <div className="sa-issues-view">
          <div className="sa-toolbar">
            <div className="sa-filter-pills">
              <button type="button" className={issueSeverityFilter === "all" ? "is-active" : ""} onClick={() => setIssueSeverityFilter("all")}>
                All ({unifiedIssues.length})
              </button>
              <button type="button" className={issueSeverityFilter === "error" ? "is-active" : ""} onClick={() => setIssueSeverityFilter("error")}>
                Errors ({errorIssues.length})
              </button>
              <button type="button" className={issueSeverityFilter === "warning" ? "is-active" : ""} onClick={() => setIssueSeverityFilter("warning")}>
                Warnings ({warningIssues.length})
              </button>
              <button type="button" className={issueSeverityFilter === "notice" ? "is-active" : ""} onClick={() => setIssueSeverityFilter("notice")}>
                Notices ({noticeIssues.length})
              </button>
            </div>
            <input
              type="search"
              className="sa-search-input"
              placeholder="Filter issues by name or category…"
              value={issueSearch}
              onChange={e => setIssueSearch(e.target.value)}
            />
          </div>

          <div className="sa-card sa-table-card">
            {filteredIssues.length > 0 ? (
              <div className="sa-issue-table">
                {filteredIssues.map(item => {
                  const isOpen = expandedIssueKey === item.key;
                  return (
                    <article className="sa-issue-row" key={item.key}>
                      <div className="sa-issue-row-main">
                        <span className={"sa-sev-badge is-" + item.severity}>{item.severity}</span>
                        <div className="sa-issue-info">
                          <b>{item.title}</b>
                          <small>{item.category}{item.detail ? " · " + item.detail : ""}</small>
                        </div>
                        <span className="sa-issue-affected">
                          <strong>{item.affectedCount}</strong> {item.affectedCount === 1 ? "URL" : "URLs"}
                        </span>
                        <button type="button" className="sa-btn-outline" onClick={() => setExpandedIssueKey(isOpen ? "" : item.key)}>
                          {isOpen ? "Hide details" : "Why & how to fix"}
                        </button>
                      </div>
                      {isOpen && (
                        <div className="sa-issue-drawer">
                          {item.why && <p><b>Why it matters:</b> {item.why}</p>}
                          {item.howToFix && <p><b>Recommended fix:</b> {item.howToFix}</p>}
                          {item.affectedUrls.length > 0 && (
                            <div className="sa-affected-urls">
                              <b>Affected URLs ({item.affectedUrls.length}):</b>
                              <ul>
                                {item.affectedUrls.slice(0, 20).map(u => (
                                  <li key={u}>
                                    <button
                                      type="button"
                                      className="sa-url-link"
                                      onClick={() => {
                                        setSelectedPageUrl(u);
                                        setTab("pages");
                                      }}
                                    >
                                      {u}
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="sa-empty-filter">No issues match the selected filter.</p>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CRAWLED PAGES */}
      {siteCrawl && tab === "pages" && (
        <div className="sa-pages-view">
          <div className="sa-toolbar">
            <div className="sa-filter-pills">
              <button type="button" className={pageFilter === "all" ? "is-active" : ""} onClick={() => setPageFilter("all")}>
                All ({pages.length})
              </button>
              <button type="button" className={pageFilter === "healthy" ? "is-active" : ""} onClick={() => setPageFilter("healthy")}>
                Healthy ({pageBuckets.healthy})
              </button>
              <button type="button" className={pageFilter === "issues" ? "is-active" : ""} onClick={() => setPageFilter("issues")}>
                Have issues ({pageBuckets.issues})
              </button>
              <button type="button" className={pageFilter === "broken" ? "is-active" : ""} onClick={() => setPageFilter("broken")}>
                Broken ({pageBuckets.broken})
              </button>
              <button type="button" className={pageFilter === "redirects" ? "is-active" : ""} onClick={() => setPageFilter("redirects")}>
                Redirects ({pageBuckets.redirects})
              </button>
            </div>
            <div className="sa-toolbar-right">
              <input
                type="search"
                className="sa-search-input"
                placeholder="Search URL or title…"
                value={pageSearch}
                onChange={e => setPageSearch(e.target.value)}
              />
              <select className="sa-select" value={pageSort} onChange={e => setPageSort(e.target.value)} aria-label="Sort pages">
                <option value="issues">Sort: Most issues</option>
                <option value="status">Sort: HTTP status</option>
                <option value="depth">Sort: Crawl depth</option>
                <option value="inlinks">Sort: Incoming links</option>
                <option value="url">Sort: URL</option>
              </select>
            </div>
          </div>

          <div className="sa-card sa-table-card">
            <div className="seo-table-wrap">
              <table className="seo-data-table sa-pages-table">
                <thead>
                  <tr>
                    <th>Page URL &amp; Title</th>
                    <th>HTTP</th>
                    <th>Issues</th>
                    <th>Depth</th>
                    <th>Inlinks</th>
                    <th>Words</th>
                    <th>Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPages.map(page => {
                    const checks = page.audit?.checks || [];
                    const errs = checks.filter(c => c.status === "bad").length;
                    const warns = checks.filter(c => c.status === "warn").length;
                    return (
                      <tr key={page.url} className={selectedPageUrl === page.url ? "is-selected" : ""}>
                        <td>
                          <div className="sa-page-cell">
                            <b>{page.title || "(No title)"}</b>
                            <small>{page.url}</small>
                          </div>
                        </td>
                        <td>
                          <span className={"sa-http-pill " + (page.status >= 400 ? "is-bad" : page.status >= 300 ? "is-warn" : "is-ok")}>
                            {page.status || page.state}
                          </span>
                        </td>
                        <td>
                          {errs > 0 && <span className="sa-cnt-err">{errs} err</span>}
                          {warns > 0 && <span className="sa-cnt-warn">{warns} warn</span>}
                          {errs === 0 && warns === 0 && <span className="sa-cnt-ok">Clean</span>}
                        </td>
                        <td>{page.depth ?? "—"}</td>
                        <td>{page.incomingLinks ?? 0}</td>
                        <td>{page.wordCount ?? "—"}</td>
                        <td>
                          <button
                            type="button"
                            className="sa-btn-outline"
                            onClick={() => setSelectedPageUrl(selectedPageUrl === page.url ? "" : page.url)}
                          >
                            {selectedPageUrl === page.url ? "Close" : "Details"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredPages.length === 0 && <p className="sa-empty-filter">No crawled pages match this filter.</p>}
          </div>

          {selectedPage && (
            <article className="sa-card sa-page-inspector">
              <div className="sa-card-head">
                <div>
                  <small>SINGLE PAGE INSPECTOR</small>
                  <h3>{selectedPage.title || selectedPage.url}</h3>
                  <p>{selectedPage.url}</p>
                </div>
                <button type="button" className="sa-btn-secondary" onClick={() => setSelectedPageUrl("")}>
                  Close
                </button>
              </div>
              <div className="sa-inspector-meta">
                <div><span>Status</span><b>{selectedPage.status || selectedPage.state}</b></div>
                <div><span>Canonical</span><b>{selectedPage.canonical || "Not specified"}</b></div>
                <div><span>Robots</span><b>{selectedPage.robots || "Default"}</b></div>
                <div><span>H1</span><b>{(selectedPage.h1 || []).join(" | ") || "Missing"}</b></div>
              </div>
              <div className="sa-inspector-checks">
                {(selectedPage.audit?.checks || []).map((c, idx) => (
                  <div className={"sa-check-pill is-" + c.status} key={c.issueKey || idx}>
                    <b>{c.name}</b>
                    <span>{c.detail}</span>
                  </div>
                ))}
              </div>
            </article>
          )}
        </div>
      )}

      {/* TAB 4: STATISTICS */}
      {siteCrawl && tab === "statistics" && (
        <div className="sa-stats-view">
          <div className="sa-toolbar">
            <div>
              <h2>Site Audit Statistics</h2>
              <p>Distribution across {pages.length} crawled pages and {summary.discovered ?? 0} discovered URLs</p>
            </div>
            <div className="sa-filter-pills">
              <button type="button" className={statsMode === "tile" ? "is-active" : ""} onClick={() => setStatsMode("tile")}>
                Tile view
              </button>
              <button type="button" className={statsMode === "graph" ? "is-active" : ""} onClick={() => setStatsMode("graph")}>
                Graph view
              </button>
            </div>
          </div>

          <div className={"sa-stats-grid is-" + statsMode}>
            <article className="sa-card">
              <h3>HTTP Status Codes</h3>
              <ul className="sa-stat-bars">
                {Object.entries(statusBuckets).map(([code, count]) => (
                  <li key={code}>
                    <span>{code}</span>
                    <div className="sa-bar-track"><i style={{ width: `${pages.length ? (count / pages.length) * 100 : 0}%` }} /></div>
                    <b>{count}</b>
                  </li>
                ))}
              </ul>
            </article>

            <article className="sa-card">
              <h3>Sitemap vs. Crawled Pages</h3>
              <ul className="sa-stat-bars">
                <li>
                  <span>Sitemap URLs</span>
                  <div className="sa-bar-track"><i style={{ width: "100%" }} /></div>
                  <b>{siteCrawl.sitemap?.discovered ?? 0}</b>
                </li>
                <li>
                  <span>Crawled from sitemap</span>
                  <div className="sa-bar-track"><i style={{ width: `${siteCrawl.sitemap?.crawlCoveragePercent ?? 0}%` }} /></div>
                  <b>{siteCrawl.sitemap?.crawled ?? 0}</b>
                </li>
                <li>
                  <span>Not linked internally</span>
                  <div className="sa-bar-track"><i className="is-warn" style={{ width: `${siteCrawl.sitemap?.discovered ? ((siteCrawl.sitemap?.notLinkedCount || 0) / siteCrawl.sitemap.discovered) * 100 : 0}%` }} /></div>
                  <b>{siteCrawl.sitemap?.notLinkedCount ?? 0}</b>
                </li>
              </ul>
            </article>

            <article className="sa-card">
              <h3>Pages Crawl Depth</h3>
              <ul className="sa-stat-bars">
                {Object.entries(depthBuckets).map(([depth, count]) => (
                  <li key={depth}>
                    <span>Depth {depth}</span>
                    <div className="sa-bar-track"><i style={{ width: `${pages.length ? (count / pages.length) * 100 : 0}%` }} /></div>
                    <b>{count}</b>
                  </li>
                ))}
              </ul>
            </article>

            <article className="sa-card">
              <h3>Markup &amp; Canonicals</h3>
              <ul className="sa-stat-bars">
                <li>
                  <span>JSON-LD Schema</span>
                  <div className="sa-bar-track"><i style={{ width: `${schemaPercent ?? 0}%` }} /></div>
                  <b>{schemaPagesCount}</b>
                </li>
                <li>
                  <span>HTTPS Pages</span>
                  <div className="sa-bar-track"><i style={{ width: `${httpsPercent ?? 0}%` }} /></div>
                  <b>{httpsPagesCount}</b>
                </li>
                <li>
                  <span>Hreflang Tags</span>
                  <div className="sa-bar-track"><i style={{ width: `${pages.length ? (hreflangPagesCount / pages.length) * 100 : 0}%` }} /></div>
                  <b>{hreflangPagesCount}</b>
                </li>
              </ul>
            </article>

            <article className="sa-card sa-stats-wide">
              <h3>Robots.txt &amp; AI Crawler Access</h3>
              {aiBots.length > 0 ? (
                <div className="sa-bot-matrix">
                  {aiBots.map(bot => (
                    <div className="sa-bot-chip" key={bot.agent}>
                      <div>
                        <b>{bot.agent}</b>
                        <small>{bot.engine} · {bot.purpose}</small>
                      </div>
                      <span className={bot.allowed ? "is-allowed" : "is-blocked"}>
                        {bot.allowed ? "Allowed" : "Blocked"}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="sa-card-note">Run an audit with extended probes to inspect all 13 AI and search bots.</p>
              )}
            </article>
          </div>
        </div>
      )}

      {/* TAB 5: COMPARE CRAWLS */}
      {tab === "compare" && (
        <div className="sa-card sa-compare-view">
          <h3>Compare Crawls · {domain}</h3>
          <p>Compare saved Site Audits for this domain. Signed-in history syncs to your account; guest history is stored in this browser.</p>
          {domainHistory.length < 2 ? (
            <p className="sa-card-note">Run at least 2 audits for {domain} to compare crawl-over-crawl changes.</p>
          ) : (
            <>
              <div className="sa-compare-selectors">
                <label>
                  Earlier crawl
                  <select value={compareOlderIdx} onChange={e => setCompareOlderIdx(e.target.value)}>
                    <option value="">Select earlier crawl</option>
                    {domainHistory.map((h, i) => (
                      <option key={h.checkedAt + i} value={i}>
                        {new Date(h.checkedAt).toLocaleString()} · {h.score}/100
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Later crawl
                  <select value={compareNewerIdx} onChange={e => setCompareNewerIdx(e.target.value)}>
                    <option value="">Select later crawl</option>
                    {domainHistory.map((h, i) => (
                      <option key={h.checkedAt + i} value={i}>
                        {new Date(h.checkedAt).toLocaleString()} · {h.score}/100
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {compareOlderIdx !== "" && compareNewerIdx !== "" && compareOlderIdx === compareNewerIdx && (
                <p className="sa-compare-notice" role="status">
                  You selected the same crawl in both dropdowns. Choose two different crawl dates to compare.
                </p>
              )}
              {crawlComparison && (
                <div className="sa-compare-result">
                  <div className="sa-compare-banner">
                    <span>
                      Comparing <b>{new Date(crawlComparison.older.checkedAt).toLocaleString()}</b> →{" "}
                      <b>{new Date(crawlComparison.newer.checkedAt).toLocaleString()}</b>
                    </span>
                    <span
                      className={
                        "sa-delta " +
                        (crawlComparison.scoreDelta > 0
                          ? "is-up"
                          : crawlComparison.scoreDelta < 0
                            ? "is-down"
                            : "is-flat")
                      }
                    >
                      {crawlComparison.scoreDelta > 0
                        ? `+${crawlComparison.scoreDelta} pts`
                        : crawlComparison.scoreDelta < 0
                          ? `${crawlComparison.scoreDelta} pts`
                          : "No score change"}
                    </span>
                  </div>

                  <div className="sa-compare-kpis">
                    <article>
                      <span>Site Health</span>
                      <strong>
                        {crawlComparison.scoreOlder}% → {crawlComparison.scoreNewer}%
                      </strong>
                      <small>
                        {crawlComparison.scoreDelta > 0
                          ? `+${crawlComparison.scoreDelta} points`
                          : `${crawlComparison.scoreDelta} points`}
                      </small>
                    </article>
                    <article>
                      <span>Pages Crawled</span>
                      <strong>
                        {crawlComparison.crawledOlder ?? "—"} → {crawlComparison.crawledNewer ?? "—"}
                      </strong>
                      <small>
                        {crawlComparison.crawledDelta == null
                          ? "Detailed count unavailable"
                          : `${crawlComparison.crawledDelta >= 0 ? "+" : ""}${crawlComparison.crawledDelta} pages`}
                      </small>
                    </article>
                    <article>
                      <span>Errors</span>
                      <strong>
                        {crawlComparison.errorsOlder ?? "—"} → {crawlComparison.errorsNewer ?? "—"}
                      </strong>
                      <small>
                        {crawlComparison.errorsDelta == null
                          ? "Detailed count unavailable"
                          : `${crawlComparison.errorsDelta > 0 ? "+" : ""}${crawlComparison.errorsDelta} errors`}
                      </small>
                    </article>
                    <article>
                      <span>Warnings</span>
                      <strong>
                        {crawlComparison.warningsOlder ?? "—"} → {crawlComparison.warningsNewer ?? "—"}
                      </strong>
                      <small>
                        {crawlComparison.warningsDelta == null
                          ? "Detailed count unavailable"
                          : `${crawlComparison.warningsDelta > 0 ? "+" : ""}${crawlComparison.warningsDelta} warnings`}
                      </small>
                    </article>
                  </div>

                  <div className="sa-compare-diffs">
                    {crawlComparison.fixedIssues.length > 0 && (
                      <div className="sa-compare-diff-group is-fixed">
                        <h4>Resolved / Fixed ({crawlComparison.fixedIssues.length})</h4>
                        <ul>
                          {crawlComparison.fixedIssues.map((item, idx) => (
                            <li key={item.key || idx}>
                              <strong>{item.title}</strong>
                              <span>
                                {item.affectedCount != null
                                  ? `Was ${item.affectedCount} page(s)`
                                  : item.detail || "Resolved"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {crawlComparison.newIssues.length > 0 && (
                      <div className="sa-compare-diff-group is-new">
                        <h4>New Issues ({crawlComparison.newIssues.length})</h4>
                        <ul>
                          {crawlComparison.newIssues.map((item, idx) => (
                            <li key={item.key || idx}>
                              <strong>{item.title}</strong>
                              <span>
                                {item.affectedCount != null
                                  ? `${item.affectedCount} page(s) affected`
                                  : item.detail || "Detected"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {crawlComparison.changedIssues.length > 0 && (
                      <div className="sa-compare-diff-group is-changed">
                        <h4>Changed Counts ({crawlComparison.changedIssues.length})</h4>
                        <ul>
                          {crawlComparison.changedIssues.map((item, idx) => (
                            <li key={item.key || idx}>
                              <strong>{item.title}</strong>
                              <span>
                                {item.beforeCount} → {item.afterCount} page(s) ({item.delta > 0 ? `+${item.delta}` : item.delta})
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {crawlComparison.fixedIssues.length === 0 &&
                      crawlComparison.newIssues.length === 0 &&
                      crawlComparison.changedIssues.length === 0 && (
                        <p className="sa-card-note">
                          No issue differences detected between these two crawls
                          {crawlComparison.unchangedCount > 0
                            ? ` (${crawlComparison.unchangedCount} check(s) unchanged).`
                            : "."}
                        </p>
                      )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 6: PROGRESS */}
      {tab === "progress" && (
        <div className="sa-card sa-progress-view">
          <h3>Site Health Progress · {domain}</h3>
          {domainHistory.length === 0 ? (
            <p className="sa-card-note">No saved audits for {domain} yet. Run a Site Audit to start tracking progress.</p>
          ) : (
            <ul className="sa-history-list">
              {domainHistory.slice(0, 12).map((h, idx) => (
                <li key={h.checkedAt + idx}>
                  <span>{new Date(h.checkedAt).toLocaleString()}</span>
                  <strong>{h.score}/100</strong>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* TAB 7: JS IMPACT (Coming soon) */}
      {tab === "js-impact" && (
        <div className="sa-card sa-coming-soon-panel">
          <span className="seo-coming-soon-badge">Coming soon</span>
          <h3>JS Impact Analysis</h3>
          <p>
            Comparing pre-render server HTML against headless Chromium-rendered DOM across every crawled page is coming soon.
            TargetBud never fabricates JavaScript rendering diffs.
          </p>
        </div>
      )}
    </section>
  );
}
