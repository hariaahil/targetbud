import React, { useMemo, useState } from "react";
import { getIssueGuidance } from "../report-guidance.js";

function SemiGauge({ value, tone = "brand", label }) {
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

function MiniRing({ value, tone = "brand" }) {
  const pct = value == null || !Number.isFinite(Number(value)) ? 0 : Math.max(0, Math.min(100, Math.round(Number(value))));
  const r = 18;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;
  return (
    <svg className={"sa-mini-ring sa-ring-" + tone} viewBox="0 0 44 44" aria-hidden="true">
      <circle className="sa-mini-ring-track" cx="22" cy="22" r={r} />
      <circle
        className="sa-mini-ring-fill"
        cx="22"
        cy="22"
        r={r}
        strokeDasharray={`${dash} ${c}`}
        transform="rotate(-90 22 22)"
      />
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

  const domain = formatHost(siteCrawl?.origin || url);
  const domainHistory = useMemo(() => {
    const host = domain.toLowerCase();
    return (history || [])
      .filter(h => {
        try {
          return new URL(h.url).hostname.toLowerCase() === host;
        } catch {
          return false;
        }
      })
      .sort((a, b) => new Date(b.checkedAt) - new Date(a.checkedAt));
  }, [history, domain]);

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
        affectedCount: f.affectedCount ?? f.affectedUrls?.length ?? 0,
        affectedUrls: f.affectedUrls || [],
        detail: f.summary || "",
        why: f.summary || "",
        howToFix: f.recommendation || ""
      });
    }
    return list.sort((a, b) => severityRank(a.severity) - severityRank(b.severity) || b.affectedCount - a.affectedCount);
  }, [siteCrawl]);

  const errorIssues = useMemo(() => unifiedIssues.filter(i => i.severity === "error"), [unifiedIssues]);
  const warningIssues = useMemo(() => unifiedIssues.filter(i => i.severity === "warning"), [unifiedIssues]);
  const noticeIssues = useMemo(() => unifiedIssues.filter(i => i.severity === "notice"), [unifiedIssues]);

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

  const aiReadiness = siteCrawl?.extended?.aiReadiness || null;
  const aiBots = aiReadiness?.bots || [];
  const featuredBots = useMemo(() => {
    const priority = ["OAI-SearchBot", "ChatGPT-User", "Googlebot", "Google-Extended", "GPTBot", "ClaudeBot", "PerplexityBot"];
    return priority.map(name => aiBots.find(b => b.agent === name)).filter(Boolean);
  }, [aiBots]);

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
            <span>
              Updated:{" "}
              <b>{siteCrawl?.checkedAt ? new Date(siteCrawl.checkedAt).toLocaleString() : "Not audited yet"}</b>
            </span>
            <span>
              Crawler: <b>TargetBudSEOAnalyzer/1.0</b>
            </span>
            <span>
              Pages crawled: <b>{siteCrawl ? `${summary.crawled ?? 0} / ${summary.limit ?? 100}` : "Up to 100"}</b>
            </span>
            {siteCrawl && (
              <span>
                Discovered: <b>{summary.discovered ?? 0}</b>
              </span>
            )}
          </div>
        </div>
        <div className="sa-header-actions">
          {loading ? (
            <button type="button" className="sa-btn-danger" onClick={onCancelAudit}>
              Cancel crawl
            </button>
          ) : (
            <button type="button" className="sa-btn-primary" onClick={onRunAudit} disabled={!url}>
              {siteCrawl ? "Rerun audit" : "Start Site Audit"}
            </button>
          )}
          <button type="button" className="sa-btn-secondary" disabled={!siteCrawl} onClick={() => exportSiteCrawlCsv(siteCrawl)}>
            Export CSV
          </button>
          <button type="button" className="sa-btn-secondary" disabled={!siteCrawl} onClick={() => window.print()}>
            PDF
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
        <div className="sa-progress-banner" role="status">
          <div className="sa-spinner" aria-hidden="true" />
          <div>
            <strong>Crawling {domain}…</strong>
            <p>Discovering sitemaps, evaluating robots.txt, fetching same-origin pages, and running technical &amp; AI readiness checks.</p>
          </div>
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

      {/* Empty State when no audit has been run yet */}
      {!siteCrawl && !loading && tab !== "compare" && tab !== "progress" && tab !== "js-impact" && (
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
      )}

      {/* TAB 1: OVERVIEW */}
      {siteCrawl && tab === "overview" && (
        <div className="sa-overview">
          {/* Top 4 Summary Cards */}
          <div className="sa-top-grid">
            {/* Card 1: Site Health */}
            <article className="sa-card sa-card-health">
              <div className="sa-card-head">
                <h3>Site Health</h3>
                {scoreDelta != null && (
                  <span className={"sa-delta " + (scoreDelta >= 0 ? "is-up" : "is-down")}>
                    {scoreDelta >= 0 ? `+${scoreDelta}%` : `${scoreDelta}%`}
                  </span>
                )}
              </div>
              <SemiGauge value={score} tone="brand" label={`Site Health ${score}%`} />
              <div className="sa-health-bench">
                <div>
                  <span>Your site</span>
                  <strong>{score}%</strong>
                </div>
                <div>
                  <span>Target benchmark</span>
                  <strong>85%+</strong>
                </div>
              </div>
              <small className="sa-card-note">
                TargetBud checklist score across {summary.totalChecks ?? 0} checks. Not a Semrush proprietary score.
              </small>
            </article>

            {/* Card 2: Crawled Pages */}
            <article className="sa-card sa-card-crawled">
              <div className="sa-card-head">
                <h3>Crawled Pages</h3>
                <span className="sa-muted-count">{summary.crawled ?? 0} / {summary.limit ?? 100}</span>
              </div>
              <div className="sa-big-num">
                <strong>{summary.crawled ?? 0}</strong>
                <span>pages analyzed</span>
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
              <ul className="sa-legend-list">
                <li>
                  <button type="button" onClick={() => openPagesFiltered("healthy")}>
                    <span><i className="dot-healthy" />Healthy</span>
                    <b>{pageBuckets.healthy}</b>
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => openPagesFiltered("broken")}>
                    <span><i className="dot-broken" />Broken</span>
                    <b>{pageBuckets.broken}</b>
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => openPagesFiltered("issues")}>
                    <span><i className="dot-issues" />Have issues</span>
                    <b>{pageBuckets.issues}</b>
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => openPagesFiltered("redirects")}>
                    <span><i className="dot-redirects" />Redirects</span>
                    <b>{pageBuckets.redirects}</b>
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => openPagesFiltered("blocked")}>
                    <span><i className="dot-blocked" />Blocked</span>
                    <b>{pageBuckets.blocked}</b>
                  </button>
                </li>
              </ul>
            </article>

            {/* Card 3: AI Search Health */}
            <article className="sa-card sa-card-ai">
              <div className="sa-card-head">
                <h3>AI Search Health</h3>
                <span className="sa-beta-pill">Live</span>
              </div>
              <SemiGauge
                value={aiReadiness?.score ?? null}
                tone="purple"
                label={`AI Search Health ${aiReadiness?.score ?? "not measured"}%`}
              />
              <div className="sa-ai-meta">
                <p>
                  {aiReadiness
                    ? `${aiReadiness.passed} of ${aiReadiness.measured} AI readiness signals passed`
                    : "Run audit to measure AI readiness"}
                </p>
                <small>
                  llms.txt: <b>{aiReadiness?.llmsFound ? "Found" : "Not found"}</b> · Schema pages:{" "}
                  <b>{schemaPagesCount}/{pages.length}</b>
                </small>
              </div>
            </article>

            {/* Card 4: Blocked from AI Search */}
            <article className="sa-card sa-card-bots">
              <div className="sa-card-head">
                <h3>Blocked from AI Search</h3>
                <span className="sa-muted-count">{summary.crawled ?? 0} pages</span>
              </div>
              {featuredBots.length > 0 ? (
                <ul className="sa-bot-list">
                  {featuredBots.map(bot => (
                    <li key={bot.agent}>
                      <span>{bot.agent}</span>
                      <b className={bot.allowed ? "is-allowed" : "is-blocked"}>
                        {bot.allowed ? "Allowed" : "Blocked"}
                      </b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="sa-card-note">No robots.txt bot matrix returned for this run.</p>
              )}
              <button type="button" className="sa-link-btn" onClick={() => setTab("statistics")}>
                Inspect all {aiBots.length || 13} bots →
              </button>
            </article>
          </div>

          {/* Middle Section: Errors/Warnings + Top Issues */}
          <div className="sa-mid-grid">
            <div className="sa-severity-stack">
              <article className="sa-card sa-severity-card is-error">
                <div className="sa-severity-top">
                  <span>Errors</span>
                  <button type="button" className="sa-link-btn" onClick={() => openIssuesFiltered("error")}>
                    View all →
                  </button>
                </div>
                <div className="sa-severity-num">
                  <strong>{summary.failedChecks ?? errorIssues.length}</strong>
                  <small>{errorIssues.length} unique issue types</small>
                </div>
              </article>

              <article className="sa-card sa-severity-card is-warning">
                <div className="sa-severity-top">
                  <span>Warnings</span>
                  <button type="button" className="sa-link-btn" onClick={() => openIssuesFiltered("warning")}>
                    View all →
                  </button>
                </div>
                <div className="sa-severity-num">
                  <strong>{summary.warningChecks ?? warningIssues.length}</strong>
                  <small>{warningIssues.length} unique issue types</small>
                </div>
              </article>

              <article className="sa-card sa-severity-card is-notice">
                <div className="sa-severity-top">
                  <span>Notices &amp; Passed</span>
                  <button type="button" className="sa-link-btn" onClick={() => openIssuesFiltered("notice")}>
                    Notices →
                  </button>
                </div>
                <div className="sa-severity-num">
                  <strong>{summary.passedChecks ?? 0}</strong>
                  <small>passed checks · {noticeIssues.length} notices</small>
                </div>
              </article>
            </div>

            <article className="sa-card sa-top-issues-card">
              <div className="sa-card-head">
                <h3>Top Issues</h3>
                <button type="button" className="sa-link-btn" onClick={() => openIssuesFiltered("all")}>
                  View all {unifiedIssues.length} issues →
                </button>
              </div>
              {unifiedIssues.length > 0 ? (
                <div className="sa-top-issues-list">
                  {unifiedIssues.slice(0, 7).map(item => (
                    <div className="sa-top-issue-item" key={item.key}>
                      <div className="sa-top-issue-row">
                        <span className={"sa-sev-dot is-" + item.severity} title={item.severity} />
                        <div className="sa-top-issue-title">
                          <b>{item.title}</b>
                          <small>{item.category}</small>
                        </div>
                        <button
                          type="button"
                          className="sa-issue-count-link"
                          onClick={() => {
                            setExpandedIssueKey(item.key);
                            setTab("issues");
                          }}
                        >
                          {item.affectedCount} {item.affectedCount === 1 ? "page" : "pages"}
                        </button>
                        <button
                          type="button"
                          className="sa-howto-btn"
                          onClick={() => setExpandedIssueKey(expandedIssueKey === item.key ? "" : item.key)}
                        >
                          {expandedIssueKey === item.key ? "Hide fix" : "How to fix"}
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
          </div>

          {/* Bottom Section: Thematic Reports (4x2 Grid) */}
          <section className="sa-thematic-section">
            <div className="sa-section-heading">
              <h2>Thematic Reports</h2>
              <p>Focused technical diagnostics powered by TargetBud’s on-demand crawler</p>
            </div>
            <div className="sa-thematic-grid">
              <article className="sa-card sa-thematic-card">
                <div className="sa-thematic-top">
                  <h4>Robots.txt</h4>
                  <span className={"sa-badge " + (siteCrawl.robots?.found ? "is-good" : "is-warn")}>
                    {siteCrawl.robots?.found ? `HTTP ${siteCrawl.robots.status}` : "Not found"}
                  </span>
                </div>
                <div className="sa-thematic-body">
                  <strong>{siteCrawl.robots?.rulesChecked ?? 0} rules</strong>
                  <small>Policy evaluated: {siteCrawl.robots?.policy || "Googlebot"}</small>
                </div>
                <button type="button" className="sa-btn-outline" onClick={() => setTab("statistics")}>
                  View details
                </button>
              </article>

              <article className="sa-card sa-thematic-card">
                <div className="sa-thematic-top">
                  <h4>Crawlability</h4>
                  <MiniRing value={crawlabilityPercent ?? 0} tone="brand" />
                </div>
                <div className="sa-thematic-body">
                  <strong>{crawlabilityPercent != null ? `${crawlabilityPercent}%` : "—"}</strong>
                  <small>
                    {summary.crawled ?? 0} crawled · {summary.blocked ?? 0} blocked · {summary.failed ?? 0} failed
                  </small>
                </div>
                <button type="button" className="sa-btn-outline" onClick={() => setTab("statistics")}>
                  View details
                </button>
              </article>

              <article className="sa-card sa-thematic-card">
                <div className="sa-thematic-top">
                  <h4>HTTPS</h4>
                  <MiniRing value={httpsPercent ?? 0} tone="green" />
                </div>
                <div className="sa-thematic-body">
                  <strong>{httpsPercent != null ? `${httpsPercent}%` : "—"}</strong>
                  <small>
                    {httpsPagesCount}/{pages.length} HTTPS · {siteCrawl.extended?.securityHeaderCount ?? 0} security headers
                  </small>
                </div>
                <button type="button" className="sa-btn-outline" onClick={() => openIssuesFiltered("all")}>
                  View details
                </button>
              </article>

              <article className="sa-card sa-thematic-card">
                <div className="sa-thematic-top">
                  <h4>International SEO</h4>
                  <span className="sa-badge is-neutral">{hreflangPagesCount} pages</span>
                </div>
                <div className="sa-thematic-body">
                  <strong>{hreflangPagesCount > 0 ? "Hreflang active" : "Single-locale"}</strong>
                  <small>
                    {hreflangPagesCount > 0
                      ? `${hreflangPagesCount} pages declare hreflang alternates`
                      : "No hreflang tags detected in crawl"}
                  </small>
                </div>
                <button type="button" className="sa-btn-outline" onClick={() => setTab("statistics")}>
                  View details
                </button>
              </article>

              <article className="sa-card sa-thematic-card">
                <div className="sa-thematic-top">
                  <h4>Internal Linking</h4>
                  <MiniRing
                    value={pages.length ? Math.max(0, 100 - Math.round(((summary.orphanPages || 0) / pages.length) * 100)) : 0}
                    tone="blue"
                  />
                </div>
                <div className="sa-thematic-body">
                  <strong>{summary.internalLinks ?? 0} links</strong>
                  <small>
                    {summary.orphanPages ?? 0} orphan candidates · {summary.brokenLinks ?? 0} broken · depth {summary.maxDepth ?? 0}
                  </small>
                </div>
                <button type="button" className="sa-btn-outline" onClick={() => setTab("statistics")}>
                  View details
                </button>
              </article>

              <article className="sa-card sa-thematic-card">
                <div className="sa-thematic-top">
                  <h4>Markup</h4>
                  <MiniRing value={schemaPercent ?? 0} tone="purple" />
                </div>
                <div className="sa-thematic-body">
                  <strong>{schemaPercent != null ? `${schemaPercent}%` : "—"}</strong>
                  <small>{schemaPagesCount} of {pages.length} pages have JSON-LD schema</small>
                </div>
                <button type="button" className="sa-btn-outline" onClick={() => setTab("statistics")}>
                  View details
                </button>
              </article>

              <article className="sa-card sa-thematic-card">
                <div className="sa-thematic-top">
                  <h4>Site Performance</h4>
                  <span className="sa-soon-pill">Partial · Soon</span>
                </div>
                <div className="sa-thematic-body">
                  <strong>{siteCrawl.extended?.timingMs != null ? `${siteCrawl.extended.timingMs} ms` : "—"}</strong>
                  <small>Homepage HTML TTFB. Multi-page asset minification audit coming soon.</small>
                </div>
                <button type="button" className="sa-btn-outline" onClick={() => setTab("pages")}>
                  Inspect pages
                </button>
              </article>

              <article className="sa-card sa-thematic-card is-coming-soon">
                <div className="sa-thematic-top">
                  <h4>Core Web Vitals</h4>
                  <span className="sa-soon-pill">Coming soon</span>
                </div>
                <div className="sa-thematic-body">
                  <strong>—</strong>
                  <small>Field CrUX &amp; multi-URL Lighthouse Core Web Vitals integration coming soon.</small>
                </div>
                <button type="button" className="sa-btn-outline" disabled>
                  Coming soon
                </button>
              </article>
            </div>
          </section>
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
              {compareOlderIdx !== "" && compareNewerIdx !== "" && compareOlderIdx !== compareNewerIdx && (
                <div className="sa-compare-result">
                  <strong>
                    Site Health change:{" "}
                    {domainHistory[Number(compareNewerIdx)].score - domainHistory[Number(compareOlderIdx)].score >= 0 ? "+" : ""}
                    {domainHistory[Number(compareNewerIdx)].score - domainHistory[Number(compareOlderIdx)].score} points
                  </strong>
                  <p>
                    Earlier: {domainHistory[Number(compareOlderIdx)].score}/100 · Later: {domainHistory[Number(compareNewerIdx)].score}/100
                  </p>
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
