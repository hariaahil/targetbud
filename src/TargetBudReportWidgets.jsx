import React, { useMemo, useState } from "react";

const PROGRESS_STAGES = [
  ["fetch", "Fetch"],
  ["onpage", "On-Page"],
  ["probes", "Robots & AI"],
  ["analysis", "Security & Schema"],
  ["score", "Action Plan"]
];

const SEVERITY_LABEL = {
  pass: "Pass",
  high: "High",
  medium: "Medium",
  low: "Low",
  info: "Info"
};

const CATEGORY_LABELS = {
  technical: "Technical & Indexing",
  onpage: "On-Page SEO",
  content: "Content Quality",
  ai: "AI Search",
  schema: "Structured Data",
  social: "Social & Sharing",
  accessibility: "Accessibility",
  developer: "Code & Perf",
  security: "Security & DNS",
  sitemaps: "Sitemaps"
};

export function formatCategoryLabel(category) {
  if (!category) return "";
  const key = String(category).toLowerCase();
  return CATEGORY_LABELS[key] || String(category).replace(/_/g, " ");
}

function formatSocialCardType(cardType) {
  if (!cardType) return "Summary";
  return String(cardType).replace(/_/g, " ").replace(/^\w/, ch => ch.toUpperCase());
}

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function CopyButton({ text, label = "Copy", className = "tbe-copy-btn" }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(String(text || ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const area = document.createElement("textarea");
      area.value = String(text || "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try { document.execCommand("copy"); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {}
      area.remove();
    }
  };
  return (
    <button type="button" className={className} onClick={handleCopy}>
      {copied ? "✓ Copied" : label}
    </button>
  );
}

export function AuditProgressView({ mode, url, stageInfo, onCancel, cancelLabel = "Cancel audit" }) {
  const activeStage = stageInfo?.stage || (mode === "sitemap" ? "onpage" : "fetch");
  const percent = stageInfo?.percent ?? (mode === "sitemap" ? 28 : 14);
  const activeIndex = Math.max(0, PROGRESS_STAGES.findIndex(([id]) => id === activeStage));
  const statusText = stageInfo?.label || (mode === "sitemap"
    ? "Discovering pages from internal links and sitemaps, then checking each accessible page."
    : "Checking on-page SEO, AI search readiness, structured data, accessibility, and security.");

  return (
    <div className="tbe-progress-card">
      <div className="tbe-progress-top">
        <div>
          <span className="tbe-progress-kicker">{mode === "sitemap" ? "WEBSITE CRAWL" : "SEO AUDIT IN PROGRESS"}</span>
          <h2>{mode === "sitemap" ? "Crawling your website" : "Analyzing your page"}</h2>
          <p className="tbe-progress-url">{url}</p>
        </div>
        <span className="tbe-progress-pct">{percent}%</span>
      </div>
      <div className="tbe-progress-bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${Math.min(100, Math.max(6, percent))}%` }} />
      </div>
      <p className="tbe-progress-status">{statusText}</p>
      {mode !== "sitemap" && (
        <div className="tbe-stage-pills" aria-label="Audit stages">
          {PROGRESS_STAGES.map(([id, label], index) => {
            const state = index < activeIndex ? "is-done" : index === activeIndex ? "is-active" : "";
            return <span key={id} className={`tbe-stage-pill ${state}`}>{index < activeIndex ? "✓ " : ""}{label}</span>;
          })}
        </div>
      )}
      <div className="tbe-progress-actions">
        <button className="tb-report-new" type="button" onClick={onCancel}>{cancelLabel}</button>
      </div>
    </div>
  );
}

export function RadialGauge({ value, label, sublabel, size = 108, stroke = 10 }) {
  const safeVal = value == null ? 0 : Math.max(0, Math.min(100, Number(value) || 0));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (safeVal / 100) * circumference;
  const color = value == null ? "#98a2b3" : safeVal >= 80 ? "#12b76a" : safeVal >= 55 ? "#f79009" : "#f04438";
  return (
    <div className="tbe-gauge" style={{ width: size, height: size }} role="img" aria-label={value == null ? `${label}: not measured` : `${label}: ${safeVal} percent`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#eaecf0" strokeWidth={stroke} />
        {value != null && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      <div className="tbe-gauge-center">
        <strong>{value == null ? "—" : `${safeVal}%`}</strong>
        {sublabel && <span>{sublabel}</span>}
      </div>
    </div>
  );
}

export function SiteIssueBarChart({ issues = [], onOpenIssues }) {
  const flagged = useMemo(
    () =>
      (issues || [])
        .filter((item) => (item.warn || 0) + (item.bad || 0) > 0)
        .slice()
        .sort((a, b) => (b.bad * 100 + b.warn) - (a.bad * 100 + a.warn))
        .slice(0, 6),
    [issues]
  );

  if (!flagged.length) {
    return (
      <div className="tbe-chart-card is-clean">
        <div className="tbe-chart-head">
          <div>
            <span className="section-kicker">SITE-WIDE ISSUE DISTRIBUTION</span>
            <h3>All tested check types passed</h3>
          </div>
          <span className="tbe-chart-badge is-ok">0 flagged</span>
        </div>
        <p className="tbe-chart-empty">Every check evaluated across the crawled pages passed without warnings or errors.</p>
      </div>
    );
  }

  return (
    <section className="tbe-chart-card" aria-label="Site-wide issue distribution chart">
      <div className="tbe-chart-head">
        <div>
          <span className="section-kicker">WHERE TO FOCUS FIRST · SITE-WIDE</span>
          <h3>Top flagged checks across crawled pages</h3>
        </div>
        {onOpenIssues && (
          <button type="button" className="tbe-toolbar-btn" onClick={onOpenIssues}>
            View all issues →
          </button>
        )}
      </div>
      <div className="tbe-hbar-list">
        {flagged.map((item) => {
          const total = Math.max(1, item.checked || (item.good + item.warn + item.bad));
          const passPct = Math.round((item.good / total) * 100);
          const warnPct = Math.round((item.warn / total) * 100);
          const badPct = Math.max(0, 100 - passPct - warnPct);
          return (
            <div key={item.issueKey || item.name} className="tbe-hbar-row">
              <div className="tbe-hbar-meta">
                <strong>{item.name}</strong>
                <span>
                  {item.bad > 0 && <b className="is-bad">{item.bad} failed</b>}
                  {item.bad > 0 && item.warn > 0 && " · "}
                  {item.warn > 0 && <b className="is-warn">{item.warn} warning{item.warn === 1 ? "" : "s"}</b>}
                  {" "}({item.good}/{total} passed)
                </span>
              </div>
              <div className="tbe-hbar-track" role="img" aria-label={`${item.name}: ${item.good} passed, ${item.warn} warnings, ${item.bad} failed out of ${total}`}>
                {passPct > 0 && <i className="is-pass" style={{ width: `${passPct}%` }} />}
                {warnPct > 0 && <i className="is-warn" style={{ width: `${warnPct}%` }} />}
                {badPct > 0 && <i className="is-bad" style={{ width: `${badPct}%` }} />}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function CrawlDepthChart({ crawlDepth = [], summary = {} }) {
  const buckets = useMemo(() => {
    const counts = { d0: 0, d1: 0, d2: 0, d3: 0, unknown: 0 };
    for (const page of crawlDepth || []) {
      if (page.depth === 0) counts.d0++;
      else if (page.depth === 1) counts.d1++;
      else if (page.depth === 2) counts.d2++;
      else if (typeof page.depth === "number" && page.depth >= 3) counts.d3++;
      else counts.unknown++;
    }
    return [
      { key: "d0", label: "Depth 0 (Homepage)", count: counts.d0, tone: "is-navy" },
      { key: "d1", label: "Depth 1 (1 click)", count: counts.d1, tone: "is-pass" },
      { key: "d2", label: "Depth 2 (2 clicks)", count: counts.d2, tone: "is-pass" },
      { key: "d3", label: "Depth 3+ (Deep)", count: counts.d3, tone: "is-warn" },
      { key: "unknown", label: "Sitemap / Unlinked", count: counts.unknown, tone: "is-muted" }
    ].filter((b) => b.count > 0);
  }, [crawlDepth]);

  const maxCount = Math.max(1, ...buckets.map((b) => b.count));
  const discovered = summary.discovered || 0;
  const analyzed = summary.analyzed ?? summary.crawled ?? 0;
  const blocked = summary.blocked || 0;
  const failed = summary.failed || 0;
  const skipped = summary.skipped || 0;
  const coveragePct = discovered > 0 ? Math.min(100, Math.round((analyzed / discovered) * 100)) : 0;

  if (!buckets.length && !discovered) return null;

  return (
    <div className="tbe-discovery-charts">
      {discovered > 0 && (
        <section className="tbe-chart-card" aria-label="Crawl coverage breakdown">
          <div className="tbe-chart-head">
            <div>
              <span className="section-kicker">CRAWL COVERAGE</span>
              <h3>{analyzed} of {discovered} discovered URLs analyzed ({coveragePct}%)</h3>
            </div>
          </div>
          <div className="tbe-hbar-track is-tall" role="img" aria-label={`${analyzed} analyzed out of ${discovered} discovered`}>
            <i className="is-pass" style={{ width: `${coveragePct}%` }} />
            {blocked > 0 && <i className="is-warn" style={{ width: `${Math.round((blocked / discovered) * 100)}%` }} />}
            {failed > 0 && <i className="is-bad" style={{ width: `${Math.round((failed / discovered) * 100)}%` }} />}
          </div>
          <div className="tbe-chart-legend">
            <span><i className="is-pass" />Analyzed: <b>{analyzed}</b></span>
            <span><i className="is-warn" />Robots blocked: <b>{blocked}</b></span>
            <span><i className="is-bad" />Failed: <b>{failed}</b></span>
            <span><i className="is-muted" />Skipped (non-HTML): <b>{skipped}</b></span>
          </div>
        </section>
      )}
      {buckets.length > 0 && (
        <section className="tbe-chart-card" aria-label="Crawl depth distribution">
          <div className="tbe-chart-head">
            <div>
              <span className="section-kicker">SITE ARCHITECTURE</span>
              <h3>Page depth from homepage</h3>
            </div>
          </div>
          <div className="tbe-hbar-list">
            {buckets.map((bucket) => (
              <div key={bucket.key} className="tbe-hbar-row">
                <div className="tbe-hbar-meta">
                  <strong>{bucket.label}</strong>
                  <span><b>{bucket.count}</b> page{bucket.count === 1 ? "" : "s"}</span>
                </div>
                <div className="tbe-hbar-track">
                  <i className={bucket.tone} style={{ width: `${Math.max(4, Math.round((bucket.count / maxCount) * 100))}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function TechnicalStatusChart({ counts = {} }) {
  const total = (counts.passed || 0) + (counts.warnings || 0) + (counts.errors || 0) + (counts.notMeasured || 0);
  if (!total) return null;
  const pct = (n) => Math.round((n / total) * 100);
  return (
    <div className="tbe-tech-meter" aria-label="Technical check status distribution">
      <div className="tbe-hbar-track is-tall" role="img" aria-label={`${counts.passed} passed, ${counts.warnings} warnings, ${counts.errors} errors, ${counts.notMeasured} not measured`}>
        {counts.passed > 0 && <i className="is-pass" style={{ width: `${pct(counts.passed)}%` }} />}
        {counts.warnings > 0 && <i className="is-warn" style={{ width: `${pct(counts.warnings)}%` }} />}
        {counts.errors > 0 && <i className="is-bad" style={{ width: `${pct(counts.errors)}%` }} />}
        {counts.notMeasured > 0 && <i className="is-muted" style={{ width: `${pct(counts.notMeasured)}%` }} />}
      </div>
    </div>
  );
}

export function BusinessSummaryBanner({ summaryData, developerBrief, onOpenActionPlan, actionPlanLabel = "View Action Plan →" }) {
  if (!summaryData) return null;
  return (
    <section className={`tbe-biz-banner ${summaryData.tone || "is-info"}`} aria-label="Business summary and next steps">
      <div className="tbe-biz-banner-copy">
        <span className="tbe-biz-badge">{summaryData.badge}</span>
        <h3>{summaryData.headline}</h3>
        <p>{summaryData.text}</p>
      </div>
      <div className="tbe-biz-banner-actions">
        {developerBrief && <CopyButton text={developerBrief} label="Copy summary for developer" className="tbe-toolbar-btn is-primary-soft" />}
        {onOpenActionPlan && (
          <button type="button" className="tbe-toolbar-btn" onClick={onOpenActionPlan}>
            {actionPlanLabel}
          </button>
        )}
      </div>
    </section>
  );
}

export function KpiStrip({ kpis, title, subtitle }) {
  if (!kpis) return null;
  const speedHint = kpis.timingMs == null
    ? "Not timed"
    : kpis.timingMs < 500
      ? "Fast response"
      : kpis.timingMs < 1500
        ? "Moderate response"
        : "Slow — check hosting";
  const wordHint = kpis.wordCount === 0
    ? "0 in initial HTML (JS-rendered)"
    : kpis.readingTimeMin
      ? `~${kpis.readingTimeMin} min read`
      : "In initial HTML";
  const items = [
    { label: "Server response", value: kpis.timingMs != null ? `${(kpis.timingMs / 1000).toFixed(2)}s` : "—", hint: speedHint },
    { label: "HTML size", value: kpis.htmlBytes != null ? `${(kpis.htmlBytes / 1024).toFixed(1)} KB` : "—", hint: "Page code size" },
    { label: "Word count", value: kpis.wordCount != null ? String(kpis.wordCount) : "—", hint: wordHint },
    { label: "Images", value: kpis.imageCount != null ? String(kpis.imageCount) : "—", hint: "In initial HTML" },
    { label: "Links", value: `${(kpis.internalLinks ?? 0) + (kpis.externalLinks ?? 0)}`, hint: `${kpis.internalLinks ?? 0} internal · ${kpis.externalLinks ?? 0} external` },
    { label: "HTTP status", value: kpis.httpStatus != null ? String(kpis.httpStatus) : "—", hint: kpis.httpStatus >= 200 && kpis.httpStatus < 300 ? "Page loads OK" : "Needs attention" }
  ];
  return (
    <section className="tbe-kpi-wrap" aria-label={title || "Key page metrics"}>
      {(title || subtitle) && (
        <div className="tbe-kpi-head">
          {title && <h4>{title}</h4>}
          {subtitle && <span>{subtitle}</span>}
        </div>
      )}
      <div className="tbe-kpi-strip">
        {items.map(item => (
          <article key={item.label} className="tbe-kpi-card">
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <small>{item.hint}</small>
          </article>
        ))}
      </div>
    </section>
  );
}

export function CategoryScorecardGrid({ categories = [], onSelect, title = "Results by category", subtitle = "Open any category to inspect checks, evidence, and copy-paste fixes." }) {
  if (!categories.length) return null;
  return (
    <section className="tbe-scorecard-section" aria-label={title}>
      <div className="tbe-scorecard-head">
        <div>
          <h3>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      <div className="tbe-scorecard-grid">
        {categories.map(cat => {
          const rate = cat.passRate;
          const tone = cat.errors > 0 ? "is-err" : cat.warnings > 0 ? "is-warn" : "is-ok";
          const barColor = rate == null ? "#d0d5dd" : rate >= 80 ? "#12b76a" : rate >= 55 ? "#f79009" : "#f04438";
          return (
            <button key={cat.id} type="button" className={`tbe-scorecard ${tone}`} onClick={() => onSelect?.("cat-" + cat.id)}>
              <div className="tbe-scorecard-top">
                <strong>{cat.label}</strong>
                <span className={`tbe-nav-badge ${tone}`}>{cat.errors ? `${cat.errors} err` : cat.warnings ? `${cat.warnings} warn` : "Pass"}</span>
              </div>
              <div className="tbe-scorecard-meter">
                <div className="tbe-scorecard-bar" aria-hidden="true">
                  <i style={{ width: `${rate ?? 0}%`, background: barColor }} />
                </div>
                <b>{rate == null ? "—" : `${rate}%`}</b>
              </div>
              <small>{cat.passed}/{cat.measured} passed{cat.notMeasured ? ` · ${cat.notMeasured} n/a` : ""}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function ActionPlanPreview({ actionPlan = [], onOpenActionPlan }) {
  if (!actionPlan.length) return null;
  const top = actionPlan.slice(0, 3);
  const quickWins = actionPlan.filter(i => i.quickWin).length;
  return (
    <section className="tbe-topfixes-strip" aria-label="Top priority fixes">
      <div className="tbe-topfixes-head">
        <div>
          <h3>Top fixes to start with</h3>
          <p>{plural(actionPlan.length, "action item")} total{quickWins ? ` · ${plural(quickWins, "quick win")}` : ""}</p>
        </div>
        <button type="button" className="tbe-toolbar-btn" onClick={onOpenActionPlan}>View all {actionPlan.length} →</button>
      </div>
      <div className="tbe-topfixes-list">
        {top.map((item, idx) => (
          <button key={item.key + idx} type="button" className={`tbe-topfix-row ${item.status === "bad" ? "is-err" : "is-warn"}`} onClick={onOpenActionPlan}>
            <span className="tbe-topfix-num">{idx + 1}</span>
            <span className="tbe-topfix-copy">
              <strong>{item.title}</strong>
              <small>{formatCategoryLabel(item.category)} · {item.impact} impact{item.quickWin ? " · Quick win" : ""}</small>
            </span>
            <span className="tbe-topfix-arrow" aria-hidden="true">→</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function TechStackCard({ stack }) {
  if (!stack?.technologies?.length) return null;
  const grouped = stack.technologies.reduce((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    acc[item.category].push(item.name);
    return acc;
  }, {});
  return (
    <div className="tbe-stack-card">
      <h3>Technologies detected</h3>
      <div className="tbe-stack-groups">
        {Object.entries(grouped).map(([category, names]) => (
          <div key={category} className="tbe-stack-group">
            <span>{category}</span>
            <div className="tbe-pill-row">
              {names.map(name => <b key={name} className="tbe-tech-pill">{name}</b>)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CategoryCheckCard({ check }) {
  const statusClass = check.status === "good" ? "is-pass" : check.status === "bad" ? "is-error" : check.status === "warn" ? "is-warn" : "is-info";
  const icon = check.status === "good" ? "✓" : check.status === "bad" ? "×" : check.status === "warn" ? "!" : "—";
  const pill = check.status === "not_measured" ? "Not measured" : SEVERITY_LABEL[check.severity] || (check.status === "good" ? "Pass" : "Review");
  const evidenceEntries = Object.entries(check.evidence || {});

  return (
    <article className={`tbe-check-card ${statusClass}`}>
      <div className="tbe-check-head">
        <span className="tbe-check-icon" aria-hidden="true">{icon}</span>
        <div className="tbe-check-main">
          <h4>{check.name}</h4>
          <p>{check.summary}</p>
        </div>
        <span className="tbe-check-pill">{pill}</span>
      </div>
      <details className="tbe-check-details">
        <summary>Details &amp; fix guidance</summary>
        <div className="tbe-check-body">
          {evidenceEntries.length > 0 && (
            <dl className="tbe-evidence-table">
              {evidenceEntries.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{String(v)}</dd>
                </div>
              ))}
            </dl>
          )}
          {check.whyItMatters && (
            <div className="tbe-guidance tbe-guidance-why">
              <strong>Why it matters</strong>
              <p>{check.whyItMatters}</p>
            </div>
          )}
          {check.howToFix && (
            <div className="tbe-guidance tbe-guidance-fix">
              <strong>How to fix</strong>
              <p>{check.howToFix}</p>
              {check.codeSnippet && (
                <div className="tbe-code-wrap">
                  <CopyButton text={check.codeSnippet} />
                  <pre><code>{check.codeSnippet}</code></pre>
                </div>
              )}
            </div>
          )}
        </div>
      </details>
    </article>
  );
}

function buildMarkdownChecklist(url, actionPlan, stack) {
  const lines = [
    `# TargetBud SEO Fix Checklist — ${url}`,
    "",
    `Generated: ${new Date().toISOString().slice(0, 10)}`,
    stack?.primaryHost && stack.primaryHost !== "Generic" ? `Detected stack: ${stack.primaryHost}` : null,
    `Total issues: ${actionPlan.length} (${actionPlan.filter(i => i.quickWin).length} quick wins)`,
    ""
  ].filter(v => v !== null);
  actionPlan.forEach((item, index) => {
    lines.push(`## ${index + 1}. ${item.title}`);
    lines.push(`- [ ] Done`);
    lines.push(`- **Severity:** ${SEVERITY_LABEL[item.severity] || item.severity} | **Impact:** ${item.impact} | **Effort:** ${item.effort} | **Category:** ${item.category}`);
    lines.push(`- **Finding:** ${item.summary}`);
    if (item.whyItMatters) lines.push(`- **Why it matters:** ${item.whyItMatters}`);
    if (item.howToFix) lines.push(`- **How to fix:** ${item.howToFix}`);
    if (item.codeSnippet) {
      lines.push("");
      lines.push("```");
      lines.push(item.codeSnippet);
      lines.push("```");
    }
    lines.push("");
  });
  return lines.join("\n");
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export function ActionPlanPanel({ url, actionPlan = [], stack, onJumpCategory, scopeKicker = "FIX THESE FIRST", scopeNote = "" }) {
  const [filter, setFilter] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const [savedMd, setSavedMd] = useState(false);

  const quickWins = useMemo(() => actionPlan.filter(i => i.quickWin), [actionPlan]);
  const errors = useMemo(() => actionPlan.filter(i => i.status === "bad"), [actionPlan]);
  const filtered = filter === "quick" ? quickWins : filter === "errors" ? errors : actionPlan;
  const visible = showAll ? filtered : filtered.slice(0, 8);
  const markdownText = useMemo(() => buildMarkdownChecklist(url, actionPlan, stack), [url, actionPlan, stack]);
  const hostSlug = (() => {
    try { return new URL(url).hostname; } catch { return "website"; }
  })();

  if (!actionPlan.length) {
    return (
      <div className="tbe-empty-good">
        <strong>No action items flagged</strong>
        <p>All measured checks in this run passed without warnings or errors.</p>
      </div>
    );
  }

  return (
    <section className="tbe-action-plan" aria-label="Prioritized action plan">
      <div className="tbe-section-bar">
        <div>
          <span className="section-kicker">{scopeKicker}</span>
          <h3>{plural(actionPlan.length, "issue")} ranked by impact &amp; effort</h3>
          <p className="tbe-action-sub">
            <span>Start with <strong>{plural(quickWins.length, "quick win")}</strong>.</span>
            {stack?.primaryHost && stack.primaryHost !== "Generic" && (
              <span className="tbe-stack-inline">Tailored for {stack.primaryHost}</span>
            )}
          </p>
          {scopeNote && <p className="tbe-scope-note">{scopeNote}</p>}
        </div>
        <div className="tbe-export-row">
          <CopyButton text={markdownText} label="Copy checklist" className="tbe-toolbar-btn" />
          <button
            type="button"
            className="tbe-toolbar-btn"
            onClick={() => {
              triggerDownload(`seo-fixes-${hostSlug}.md`, markdownText, "text/markdown;charset=utf-8");
              setSavedMd(true);
              setTimeout(() => setSavedMd(false), 1800);
            }}
          >
            {savedMd ? "✓ Saved .md" : "Markdown"}
          </button>
          <button
            type="button"
            className="tbe-toolbar-btn"
            onClick={() => triggerDownload(`seo-fixes-${hostSlug}.json`, JSON.stringify({ url, stack: stack?.primaryHost || "Generic", generatedAt: new Date().toISOString(), actionPlan }, null, 2), "application/json;charset=utf-8")}
          >
            JSON
          </button>
        </div>
      </div>

      <div className="tbe-filter-pills" role="group" aria-label="Filter action items">
        <button type="button" className={filter === "all" ? "is-active" : ""} onClick={() => setFilter("all")}>All ({actionPlan.length})</button>
        <button type="button" className={filter === "quick" ? "is-active" : ""} onClick={() => setFilter("quick")}>Quick wins ({quickWins.length})</button>
        <button type="button" className={filter === "errors" ? "is-active" : ""} onClick={() => setFilter("errors")}>Errors ({errors.length})</button>
      </div>

      <div className="tbe-action-list">
        {visible.map((item, idx) => (
          <article key={item.key + idx} className={`tbe-action-card ${item.status === "bad" ? "is-error" : "is-warn"}`}>
            <div className="tbe-action-top">
              <span className="tbe-action-num">{idx + 1}</span>
              <div className="tbe-action-copy">
                <h4>{item.title}</h4>
                <p>{item.summary}</p>
                <div className="tbe-meta-badges">
                  <span className="tbe-badge is-cat">{formatCategoryLabel(item.category)}</span>
                  <span className={`tbe-badge is-impact-${item.impact}`}>{item.impact} impact</span>
                  <span className="tbe-badge">{item.effort} fix</span>
                  {item.quickWin && <span className="tbe-badge is-quick">⚡ Quick win</span>}
                  {item.stackSpecific && <span className="tbe-badge is-stack">{item.stackName} fix</span>}
                </div>
              </div>
              {onJumpCategory && (
                <button type="button" className="tbe-jump-btn" onClick={() => onJumpCategory(item.category)}>
                  Show in report →
                </button>
              )}
            </div>
            <details className="tbe-action-fix">
              <summary>How to fix</summary>
              <div className="tbe-check-body">
                {item.whyItMatters && <p className="tbe-why-line"><strong>Why it matters:</strong> {item.whyItMatters}</p>}
                <p className="tbe-fix-line"><strong>How to fix:</strong> {item.howToFix}</p>
                {item.codeSnippet && (
                  <div className="tbe-code-wrap">
                    <CopyButton text={item.codeSnippet} />
                    <pre><code>{item.codeSnippet}</code></pre>
                  </div>
                )}
              </div>
            </details>
          </article>
        ))}
      </div>

      {filtered.length > 8 && (
        <button type="button" className="tbe-show-more" onClick={() => setShowAll(prev => !prev)}>
          {showAll ? "Show fewer issues" : `Show all ${filtered.length} issues`}
        </button>
      )}
    </section>
  );
}

export function AiReadinessPanel({ aiReadiness, scopeNote = "" }) {
  if (!aiReadiness) return null;
  return (
    <div className="tbe-ai-wrap">
      <div className="tbe-ai-hero">
        <RadialGauge value={aiReadiness.score} label="AI Search Readiness" sublabel={`${aiReadiness.passed}/${aiReadiness.measured}`} />
        <div className="tbe-ai-copy">
          <span className="section-kicker">AI SEARCH READINESS (GEO / AEO)</span>
          <h3>{aiReadiness.score >= 80 ? "Strong AI crawler visibility" : aiReadiness.score >= 55 ? "Partial AI visibility" : "Needs SSR & AI crawler improvements"}</h3>
          <p>{aiReadiness.spaShell ? `Raw server HTML contains only ${aiReadiness.rawWordCount} words (JS app shell detected). Many AI bots read initial HTML without executing JavaScript.` : `${aiReadiness.rawWordCount} words available directly in server HTML without requiring JavaScript execution.`}</p>
          {scopeNote && <p className="tbe-scope-note">{scopeNote}</p>}
          <div className="tbe-ai-readability-label">
            <strong>Content readability without JavaScript</strong>
            <span>Whether AI bots that skip JS can read your text in initial HTML (separate from robots.txt access below):</span>
          </div>
          <div className="tbe-engine-pills">
            {(aiReadiness.engines || []).map(engine => (
              <span key={engine.name} className={`tbe-engine-pill ${engine.ok ? "is-ok" : "is-blocked"}`}>
                {engine.ok ? "✓" : "×"} {engine.name}
              </span>
            ))}
          </div>
        </div>
      </div>

      {aiReadiness.bots?.length > 0 && (
        <details className="tbe-panel-accordion">
          <summary>AI &amp; Search Bot robots.txt Matrix ({aiReadiness.bots.filter(b => b.allowed).length}/{aiReadiness.bots.length} allowed)</summary>
          <div className="tbe-table-scroll">
            <table className="tbe-data-table">
              <thead><tr><th>Bot</th><th>Engine</th><th>Purpose</th><th>Status</th><th>Rule source</th></tr></thead>
              <tbody>
                {aiReadiness.bots.map(bot => (
                  <tr key={bot.agent}>
                    <td><code>{bot.label}</code></td>
                    <td>{bot.engine}</td>
                    <td>{bot.purpose}</td>
                    <td><span className={`tbe-status-tag ${bot.allowed ? "is-ok" : "is-bad"}`}>{bot.allowed ? "Allowed" : "Blocked"}</span></td>
                    <td>{bot.ruleSource}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      {!aiReadiness.llmsFound && aiReadiness.llmsTemplate && (
        <details className="tbe-panel-accordion">
          <summary>Ready-to-use /llms.txt starter template</summary>
          <div className="tbe-code-wrap">
            <CopyButton text={aiReadiness.llmsTemplate} label="Copy llms.txt" />
            <pre><code>{aiReadiness.llmsTemplate}</code></pre>
          </div>
        </details>
      )}
    </div>
  );
}

export function SchemaInspectorPanel({ schemaDetails }) {
  if (!schemaDetails) return null;
  return (
    <div className="tbe-schema-wrap">
      <div className="tbe-schema-top">
        <strong>Detected types:</strong>
        <div className="tbe-pill-row">
          {schemaDetails.types?.length ? schemaDetails.types.map(t => <span key={t} className="tbe-schema-chip">{t}</span>) : <span className="tbe-muted">No Schema.org types detected</span>}
        </div>
      </div>

      {schemaDetails.items?.length > 0 && (
        <div className="tbe-schema-grid">
          {schemaDetails.items.map((item, i) => (
            <article key={item.type + i} className="tbe-schema-card">
              <h4>{item.type}</h4>
              <div className="tbe-field-pills">
                {item.presentRequired.map(f => <span key={"pr-" + f} className="tbe-field-pill is-ok">✓ {f}</span>)}
                {item.missingRequired.map(f => <span key={"mr-" + f} className="tbe-field-pill is-bad">× {f} (required)</span>)}
                {item.presentRecommended.map(f => <span key={"prc-" + f} className="tbe-field-pill is-ok">✓ {f}</span>)}
                {item.missingRecommended.map(f => <span key={"mrc-" + f} className="tbe-field-pill is-warn">— {f}</span>)}
                {!item.presentRequired.length && !item.missingRequired.length && !item.presentRecommended.length && !item.missingRecommended.length && (
                  <span className="tbe-muted">No field checklist configured for this type.</span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {schemaDetails.rawBlocks?.length > 0 && (
        <details className="tbe-panel-accordion">
          <summary>View Raw JSON-LD ({schemaDetails.rawBlocks.length} block{schemaDetails.rawBlocks.length === 1 ? "" : "s"})</summary>
          {schemaDetails.rawBlocks.map((raw, idx) => (
            <div key={idx} className="tbe-code-wrap">
              <CopyButton text={raw} />
              <pre><code>{raw}</code></pre>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

export function SerpSocialPreview({ serpPreview, socialPreview }) {
  const [device, setDevice] = useState("desktop");
  if (!serpPreview && !socialPreview) return null;
  const title = serpPreview?.title || "";
  const desc = serpPreview?.description || "";
  const titleTruncated = title.length > (device === "mobile" ? 55 : 60) ? title.slice(0, device === "mobile" ? 54 : 59) + "…" : title;
  const descTruncated = desc.length > (device === "mobile" ? 120 : 158) ? desc.slice(0, device === "mobile" ? 119 : 157) + "…" : desc;

  return (
    <div className="tbe-preview-grid">
      {serpPreview && (
        <article className="tbe-preview-card">
          <div className="tbe-preview-head">
            <h4>Google Search Preview</h4>
            <div className="tbe-mini-toggle">
              <button type="button" className={device === "desktop" ? "is-active" : ""} onClick={() => setDevice("desktop")}>Desktop</button>
              <button type="button" className={device === "mobile" ? "is-active" : ""} onClick={() => setDevice("mobile")}>Mobile</button>
            </div>
          </div>
          <div className={`tbe-serp-box ${device === "mobile" ? "is-mobile" : ""}`}>
            <div className="tbe-serp-site">
              <span>{serpPreview.displayUrl}</span>
            </div>
            <div className="tbe-serp-title">{titleTruncated}</div>
            <p className="tbe-serp-desc">{descTruncated || "No meta description set — Google may pull text from your page."}</p>
          </div>
          <small className="tbe-muted">Preview approximates typical snippet truncation; Google may rewrite titles/descriptions.</small>
        </article>
      )}

      {socialPreview && (
        <article className="tbe-preview-card">
          <div className="tbe-preview-head">
            <h4>Social Share Card Preview</h4>
            <span className="tbe-badge">{formatSocialCardType(socialPreview.cardType)}</span>
          </div>
          <div className="tbe-social-box">
            {socialPreview.image ? (
              <img src={socialPreview.image} alt="" className="tbe-social-img" loading="lazy" />
            ) : (
              <div className="tbe-social-placeholder">No og:image set (recommended: 1200×630)</div>
            )}
            <div className="tbe-social-copy">
              <small>{socialPreview.siteName}</small>
              <strong>{socialPreview.title}</strong>
              <p>{socialPreview.description}</p>
            </div>
          </div>
        </article>
      )}
    </div>
  );
}

export function FocusKeywordChecker({ extended }) {
  const [keyword, setKeyword] = useState("");
  if (!extended) return null;
  const kw = keyword.trim().toLowerCase();
  const title = (extended.serpPreview?.title || "").toLowerCase();
  const desc = (extended.serpPreview?.description || "").toLowerCase();
  const h1 = ((extended.headings || []).find(h => h.level === 1)?.text || "").toLowerCase();
  const urlStr = (extended.serpPreview?.url || "").toLowerCase();
  const body = (extended.searchableText || "").toLowerCase();
  const countOccurrences = str => {
    if (!kw) return 0;
    let idx = 0, count = 0;
    while ((idx = str.indexOf(kw, idx)) !== -1) { count++; idx += kw.length; }
    return count;
  };
  const bodyHits = kw ? countOccurrences(body) : 0;

  return (
    <div className="tbe-keyword-box">
      <h4>Keywords &amp; focus keyword placement</h4>
      <div className="tbe-keyword-input-row">
        <label className="tb-report-sr-only" htmlFor="tbe-focus-kw">Focus keyword</label>
        <input id="tbe-focus-kw" type="text" placeholder="Enter a focus keyword to check placement…" value={keyword} onChange={e => setKeyword(e.target.value)} />
      </div>
      {kw && (
        <div className="tbe-kw-checks">
          {[
            ["Title tag", title.includes(kw)],
            ["Meta description", desc.includes(kw)],
            ["H1 heading", h1.includes(kw)],
            ["URL path", urlStr.includes(kw.replace(/\s+/g, "-")) || urlStr.includes(kw)],
            [`Body text (${bodyHits} match${bodyHits === 1 ? "" : "es"})`, bodyHits > 0]
          ].map(([label, ok]) => (
            <span key={label} className={`tbe-kw-pill ${ok ? "is-ok" : "is-miss"}`}>{ok ? "✓" : "—"} {label}</span>
          ))}
        </div>
      )}
      {extended.topKeywords?.length > 0 ? (
        <div className="tbe-top-kw">
          <span>Top terms in raw HTML:</span>
          <div className="tbe-pill-row">
            {extended.topKeywords.map(item => (
              <button key={item.term} type="button" className="tbe-kw-chip" onClick={() => setKeyword(item.term)}>
                {item.term} <b>{item.count}</b>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="tbe-muted">Not enough repeated text in raw HTML to list top keywords.</p>
      )}
    </div>
  );
}

export function ComparePanel({ primaryUrl, primaryExtended }) {
  const [competitorInput, setCompetitorInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [other, setOther] = useState(null);

  const handleCompare = async event => {
    event.preventDefault();
    const raw = competitorInput.trim();
    if (!raw) return;
    setLoading(true);
    setError("");
    try {
      const normalized = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : "https://" + raw).toString();
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: normalized, extended: true })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not analyze competitor URL.");
      setOther(data);
    } catch (err) {
      setError(err.message || "Comparison failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="tbe-compare-wrap">
      <div className="tbe-compare-head">
        <span className="section-kicker">SIDE-BY-SIDE COMPARISON</span>
        <h3>Compare with a competitor</h3>
        <p>Audit another public page URL and compare pass rate, KPIs, and category coverage side by side.</p>
      </div>
      <form className="tbe-compare-form" onSubmit={handleCompare}>
        <label htmlFor="tbe-compare-url" className="tb-report-sr-only">Competitor URL</label>
        <input id="tbe-compare-url" type="text" placeholder="competitor.com" value={competitorInput} onChange={e => setCompetitorInput(e.target.value)} required />
        <button type="submit" className="button button-primary" disabled={loading || !competitorInput.trim()}>
          {loading ? "Comparing…" : "Compare"}
        </button>
      </form>
      {error && <p className="tbe-compare-error" role="alert">{error}</p>}

      {other?.extended && primaryExtended && (
        <div className="tbe-table-scroll">
          <table className="tbe-data-table tbe-compare-table">
            <thead>
              <tr>
                <th>Metric</th>
                <th>{(() => { try { return new URL(primaryUrl).hostname; } catch { return "Your page"; } })()}</th>
                <th>{(() => { try { return new URL(other.url).hostname; } catch { return "Competitor"; } })()}</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>Pass rate (checks passed)</td><td><strong>{primaryExtended.summary.passRate ?? "—"}%</strong></td><td><strong>{other.extended.summary.passRate ?? "—"}%</strong></td></tr>
              <tr><td>Passed / Warnings / Errors</td><td>{primaryExtended.summary.passed} / {primaryExtended.summary.warnings} / {primaryExtended.summary.errors}</td><td>{other.extended.summary.passed} / {other.extended.summary.warnings} / {other.extended.summary.errors}</td></tr>
              <tr><td>Server fetch time</td><td>{primaryExtended.kpis.timingMs != null ? `${(primaryExtended.kpis.timingMs / 1000).toFixed(2)}s` : "—"}</td><td>{other.extended.kpis.timingMs != null ? `${(other.extended.kpis.timingMs / 1000).toFixed(2)}s` : "—"}</td></tr>
              <tr><td>HTML size</td><td>{(primaryExtended.kpis.htmlBytes / 1024).toFixed(1)} KB</td><td>{(other.extended.kpis.htmlBytes / 1024).toFixed(1)} KB</td></tr>
              <tr><td>Raw HTML words</td><td>{primaryExtended.kpis.wordCount}</td><td>{other.extended.kpis.wordCount}</td></tr>
              <tr><td>AI Search Readiness</td><td>{primaryExtended.aiReadiness?.score ?? "—"}%</td><td>{other.extended.aiReadiness?.score ?? "—"}%</td></tr>
              <tr><td>Security headers (of 6)</td><td>{primaryExtended.securityHeaderCount}/6</td><td>{other.extended.securityHeaderCount}/6</td></tr>
              <tr><td>Quick wins remaining</td><td>{primaryExtended.summary.quickWins}</td><td>{other.extended.summary.quickWins}</td></tr>
              {primaryExtended.categories.map(cat => {
                const match = other.extended.categories.find(c => c.id === cat.id);
                return (
                  <tr key={cat.id}>
                    <td>{cat.label} pass rate</td>
                    <td>{cat.passRate ?? "—"}%</td>
                    <td>{match?.passRate ?? "—"}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function LiveRenderPanel({ targetUrl }) {
  const [status, setStatus] = useState("idle"); // idle | loading | done | error
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [viewport, setViewport] = useState("desktop");
  const [mobileState, setMobileState] = useState("idle"); // idle | loading | done | cooldown | error
  const [mobileMessage, setMobileMessage] = useState("");
  const controllerRef = React.useRef(null);

  const runCheck = async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus("loading");
    setError("");
    setMobileState("idle");
    setMobileMessage("");
    setViewport("desktop");
    try {
      const response = await fetch("/api/browser-check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: targetUrl, viewport: "desktop", includeScreenshots: true }),
        signal: controller.signal
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Live preview could not be captured.");
      setData(payload);
      setStatus("done");
    } catch (err) {
      if (err.name === "AbortError") {
        setStatus("idle");
        return;
      }
      setError(err.message || "Live preview could not be captured.");
      setStatus("error");
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  };

  const captureMobile = async () => {
    if (mobileState === "loading") return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setMobileState("loading");
    setMobileMessage("");
    try {
      const response = await fetch("/api/browser-check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: targetUrl, viewport: "mobile", includeScreenshots: true }),
        signal: controller.signal
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Mobile screenshot could not be captured.");
      if (payload.screenshots?.mobile) {
        setData(prev => prev ? {
          ...prev,
          screenshots: {
            ...prev.screenshots,
            mobile: payload.screenshots.mobile,
            mobileOmitted: Boolean(payload.screenshots.mobileOmitted)
          }
        } : payload);
        setMobileState("done");
      } else {
        setMobileState(payload.status === "cooldown" ? "cooldown" : "error");
        setMobileMessage(payload.reason || "No mobile screenshot was returned for this page.");
      }
    } catch (err) {
      if (err.name === "AbortError") {
        setMobileState("idle");
        return;
      }
      setMobileState("error");
      setMobileMessage(err.message || "Mobile screenshot could not be captured.");
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  };

  const selectViewport = next => {
    setViewport(next);
    if (next === "mobile" && data?.available && !data.screenshots?.mobile && !data.screenshots?.mobileOmitted && mobileState === "idle") {
      captureMobile();
    }
  };

  React.useEffect(() => () => controllerRef.current?.abort(), []);

  const badge = !data
    ? { cls: "is-info", label: "On demand" }
    : !data.available
      ? { cls: "is-info", label: data.status === "cooldown" ? "Cooling down" : "Not measured" }
      : data.hydrationGap
        ? { cls: "is-err", label: "JS hydration gap" }
        : data.hasDifferences
          ? { cls: "is-warn", label: `${data.differences.length} JS change${data.differences.length === 1 ? "" : "s"}` }
          : { cls: "is-pass", label: "SSR ready" };

  const activeImage = data?.screenshots?.[viewport] || null;
  const activeOmitted = viewport === "desktop" ? data?.screenshots?.desktopOmitted : data?.screenshots?.mobileOmitted;
  const displayHost = (() => {
    try { return new URL(targetUrl).hostname; } catch { return targetUrl; }
  })();

  return (
    <section className="tbe-render-wrap" aria-label="Live browser rendering and screenshots">
      <div className="tbe-section-bar">
        <div>
          <span className="section-kicker">LIVE BROWSER CHECK</span>
          <h3>Rendered preview &amp; JavaScript diff</h3>
          <p>Capture desktop and mobile screenshots in a real browser and see whether JavaScript adds or changes key SEO tags.</p>
        </div>
        <div className="tbe-render-actions">
          <span className={`tbe-cat-pill ${badge.cls}`}>{badge.label}</span>
          {status === "loading" ? (
            <button type="button" className="tbe-toolbar-btn" onClick={() => controllerRef.current?.abort()}>Cancel</button>
          ) : (
            <button type="button" className="button button-primary tbe-render-btn" onClick={runCheck}>
              {data ? "Recapture preview" : "Capture live preview"}
            </button>
          )}
        </div>
      </div>

      {status === "loading" && (
        <div className="tbe-render-state" role="status">
          <span className="tb-report-spinner" aria-hidden="true" />
          <div>
            <strong>Rendering page in a real browser…</strong>
            <p>Capturing the desktop (1280×800) view and comparing DOM metadata. This usually takes 2–6 seconds.</p>
          </div>
        </div>
      )}

      {status === "error" && (
        <div className="tbe-render-note is-error" role="alert">
          <strong>Couldn’t capture live preview</strong>
          <p>{error}</p>
        </div>
      )}

      {status === "idle" && !data && (
        <div className="tbe-render-empty">
          <strong>On-demand headless browser inspection</strong>
          <p>Click <b>Capture live preview</b> to compare initial server HTML against the JavaScript-rendered DOM and inspect real desktop and mobile screenshots.</p>
        </div>
      )}

      {data && !data.available && status === "done" && (
        <div className="tbe-render-note" role="status">
          <strong>{data.status === "cooldown" ? "Headless browser cooling down" : "Live render not measured"}</strong>
          <p>{data.reason || "This page could not be rendered right now."}</p>
        </div>
      )}

      {data?.available && (
        <>
          <div className={`tbe-render-verdict ${data.hydrationGap ? "is-err" : data.hasDifferences ? "is-warn" : "is-pass"}`}>
            <strong>{data.hydrationGap ? "Important content depends on JavaScript" : data.hasDifferences ? "Minor JavaScript changes detected" : "HTML and rendered DOM match"}</strong>
            <p>{data.hydrationNote}</p>
            {data.durationMs != null && <small>Captured in {(data.durationMs / 1000).toFixed(1)}s</small>}
          </div>

          <div className="tbe-preview-card tbe-shot-card">
            <div className="tbe-preview-head">
              <h4>Visual screenshot</h4>
              <div className="tbe-mini-toggle" role="group" aria-label="Screenshot viewport">
                <button type="button" className={viewport === "desktop" ? "is-active" : ""} onClick={() => selectViewport("desktop")}>Desktop · 1280px</button>
                <button type="button" className={viewport === "mobile" ? "is-active" : ""} onClick={() => selectViewport("mobile")}>Mobile · 390px</button>
              </div>
            </div>
            {viewport === "mobile" && mobileState === "loading" ? (
              <div className="tbe-render-state" role="status">
                <span className="tb-report-spinner" aria-hidden="true" />
                <div>
                  <strong>Capturing mobile (390×844) screenshot…</strong>
                  <p>Checking how the page renders on a phone-sized viewport.</p>
                </div>
              </div>
            ) : activeImage ? (
              <div className={`tbe-shot-frame ${viewport === "mobile" ? "is-mobile" : ""}`}>
                <div className="tbe-shot-chrome" aria-hidden="true">
                  <span /><span /><span />
                  <small>{displayHost}</small>
                </div>
                <img src={activeImage} alt={`${viewport} rendered screenshot of ${displayHost}`} />
              </div>
            ) : viewport === "mobile" ? (
              <div className="tbe-render-note" role="status">
                <strong>{mobileState === "cooldown" ? "Wait a few seconds for mobile capture" : "Mobile screenshot not captured yet"}</strong>
                <p>{mobileMessage || "Click below to capture a 390×844 mobile viewport screenshot."}</p>
                <button type="button" className="tbe-toolbar-btn" style={{ marginTop: 10 }} onClick={captureMobile}>Capture mobile view</button>
              </div>
            ) : (
              <p className="tbe-muted">{activeOmitted ? "Screenshot exceeded the inline size limit and was omitted." : "No desktop screenshot was returned for this page."}</p>
            )}
          </div>

          <div className="tbe-table-scroll tbe-diff-wrap">
            <table className="tbe-data-table tbe-diff-table">
              <thead>
                <tr>
                  <th>SEO Field</th>
                  <th>Initial HTML</th>
                  <th>After JavaScript</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(data.fields || []).map(row => (
                  <tr key={row.field} className={row.changed ? "is-changed" : ""}>
                    <td><strong>{row.label}</strong></td>
                    <td className="tbe-diff-cell">{String(row.before)}</td>
                    <td className="tbe-diff-cell">{String(row.after)}</td>
                    <td>
                      <span className={`tbe-status-tag ${row.changed ? "is-warn" : "is-ok"}`}>
                        {row.changed ? "Changed" : "Match"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

