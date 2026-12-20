import React, { useEffect, useState } from "react";
import { trackPageView } from "./src/targetbud-analytics.js";
import "./targetbud-home.css";
import "./targetbud-home-completion.css";

function Brand() {
  return <a className="brand" href="/" aria-label="TargetBud home"><img className="brand-logo" src="/favicon.svg" alt="" width="36" height="36" /><span>Target<span className="brand-accent">Bud</span></span></a>;
}

function Header() {
  return <header className="header">
    <Brand />
    <nav aria-label="Main navigation">
      <a href="/#how-it-works">How it works</a>
      <a href="/#checks">What we check</a>
      <a href="/#faq">FAQ</a>
    </nav>
    <a className="nav-cta" href="/#analyze">Run free audit <span>↗</span></a>
  </header>;
}

function Footer() {
  return <footer className="tb-simple-footer">
    <div className="tb-simple-footer-inner">
      <Brand />
      <p>Free website SEO auditing. Find issues. Improve your website.</p>
      <div className="tb-simple-footer-links">
        <span>© {new Date().getFullYear()} TargetBud</span>
        <a href="/about">About</a>
        <a href="/contact">Contact</a>
        <a href="/privacy-policy">Privacy</a>
        <a href="/terms">Terms</a>
      </div>
    </div>
  </footer>;
}

function Home() {
  const [submittedDomain, setSubmittedDomain] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [analysisError, setAnalysisError] = useState("");
  const [isDiscoveringSitemap, setIsDiscoveringSitemap] = useState(false);
  const [sitemapResult, setSitemapResult] = useState(null);
  const [sitemapError, setSitemapError] = useState("");
  const [isCrawling, setIsCrawling] = useState(false);
  const [crawlResult, setCrawlResult] = useState(null);
  const [crawlError, setCrawlError] = useState("");
  const [crawlController, setCrawlController] = useState(null);

  const handleAnalyze = async event => {
    event.preventDefault();
    if (!submittedDomain.trim() || isAnalyzing) return;
    setIsAnalyzing(true);
    setAnalysisError("");
    const reportId = (window.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2));
    const reportTab = window.open("/report?reportId=" + encodeURIComponent(reportId), "_blank");
    if (!reportTab) {
      setAnalysisError("Please allow pop-ups for TargetBud to open your audit report in a new tab.");
      setIsAnalyzing(false);
      return;
    }
    try {
      const entered = submittedDomain.trim();
      const target = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(entered) ? entered : "https://" + entered);
      if (!["http:", "https:"].includes(target.protocol)) throw new Error("Enter a public website using HTTP or HTTPS.");
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: target.toString() })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "The page could not be analyzed. Please try again.");
      localStorage.setItem("targetbud-report-" + reportId, JSON.stringify({ status: "complete", createdAt: Date.now(), result: payload }));
      reportTab.focus();
    } catch (error) {
      localStorage.setItem("targetbud-report-" + reportId, JSON.stringify({ status: "error", createdAt: Date.now(), error: error.message || "The page could not be analyzed. Please try again." }));
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSitemapDiscovery = async () => {
    if (!submittedDomain.trim() || isDiscoveringSitemap) return;
    setIsDiscoveringSitemap(true);
    setSitemapError("");
    setSitemapResult(null);
    try {
      const response = await fetch("/api/sitemap-discovery", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ domain: submittedDomain.trim() })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Sitemap discovery failed. Please try again.");
      setSitemapResult(payload);
    } catch (error) {
      setSitemapError(error.message || "Sitemap discovery failed. Please try again.");
    } finally {
      setIsDiscoveringSitemap(false);
    }
  };

  const handleSiteCrawl = async () => {
    if (isCrawling) return;
    const controller = new AbortController();
    setCrawlController(controller);
    setIsCrawling(true);
    setCrawlError("");
    setCrawlResult(null);
    try {
      const response = await fetch("/api/site-crawl", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ domain: submittedDomain.trim() }),
        signal: controller.signal
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "The site crawl could not be completed.");
      setCrawlResult(payload);
    } catch (error) {
      setCrawlError(error.name === "AbortError"
        ? "Crawl cancelled. No further pages will be requested."
        : error.message || "The site crawl could not be completed.");
    } finally {
      setIsCrawling(false);
      setCrawlController(null);
    }
  };

  const checks = [
    ["Page title", "Check whether the page has a useful HTML title."],
    ["Meta description", "Check whether a search description is present."],
    ["H1 heading", "Review the primary heading structure."],
    ["Canonical URL", "Check for a canonical link element."],
    ["Robots directive", "Identify a noindex instruction."],
    ["Open Graph tags", "Check social sharing title and description."],
    ["Mobile viewport", "Check for a responsive viewport declaration."],
    ["Image alt attributes", "Identify images without an alt attribute."],
    ["Structured data", "Detect JSON-LD structured data."],
    ["HTML language", "Check whether the document language is declared."]
  ];

  return <main className="tb-stage-one">
    <section className="tb-stage-hero">
      <div className="tb-stage-hero-copy">
        <span className="tb-stage-eyebrow"><i /> FREE WEBSITE SEO AUDIT</span>
        <h1>Find what's holding your website back.</h1>
        <p>Check a public website page for common technical and on-page SEO issues. Get clear results you can act on.</p>
        <form className="tb-domain-analyze" id="analyze" onSubmit={handleAnalyze} aria-busy={isAnalyzing}>
          <label htmlFor="tb-domain-input">Enter a website URL</label>
          <div className="tb-domain-analyze-row">
            <input id="tb-domain-input" type="text" inputMode="url" autoComplete="url" placeholder="https://example.com" value={submittedDomain} onChange={event => { setSubmittedDomain(event.target.value); setAnalysisError(""); setAnalysisResult(null); setSitemapResult(null); setCrawlResult(null); }} required />
            <button className="button button-primary" type="submit" disabled={isAnalyzing}>{isAnalyzing ? "Checking…" : "Run free audit"} <span>↗</span></button>
          </div>
          <p className="tb-stage-form-note">Free to use · No registration required · Public pages only · Sitemap mode crawls sitemap URLs only</p>
          <button className="tb-sitemap-button" type="button" onClick={handleSitemapDiscovery} disabled={!submittedDomain.trim() || isDiscoveringSitemap}>{isDiscoveringSitemap ? "Discovering sitemap…" : "Preview sitemap URLs"}</button>
          <button className="tb-sitemap-button" type="button" onClick={handleSiteCrawl} disabled={!submittedDomain.trim() || isCrawling}>{isCrawling ? "Crawling sitemap URLs…" : "Crawl sitemap URLs"}</button>
          {isCrawling && <div className="tb-analysis-status" role="status">Crawling only URLs listed in the discovered sitemap files that Googlebot robots.txt rules allow. Links found on pages are not followed. You can cancel this run. <button type="button" onClick={() => crawlController?.abort()}>Cancel crawl</button></div>}
          {crawlError && <div className="tb-analysis-error" role="alert">{crawlError}</div>}
          {crawlResult && <section className="tb-sitemap-results tb-site-audit-results" aria-live="polite">
            <div className="tb-sitemap-results-heading">
              <div><span className="section-kicker">FULL WEBSITE SEO AUDIT</span><h2>{crawlResult.summary.analyzed || crawlResult.summary.crawled} pages analyzed</h2><p>{crawlResult.domain} · {crawlResult.summary.discovered} sitemap URLs discovered</p></div>
              <span className="tb-sitemap-count">{crawlResult.summary.truncated ? "100-page limit reached" : "Audit complete"}</span>
            </div>
            <div className="tb-site-audit-overview">
              <article><span>Pages analyzed</span><strong>{crawlResult.summary.analyzed ?? crawlResult.summary.crawled}</strong><small>HTML pages checked</small></article>
              <article><span>SEO checks run</span><strong>{crawlResult.summary.totalChecks ?? 0}</strong><small>Across all analyzed pages</small></article>
              <article><span>Passed</span><strong>{crawlResult.summary.passedChecks ?? 0}</strong><small>Checks meeting the tested condition</small></article>
              <article><span>Warnings</span><strong>{crawlResult.summary.warningChecks ?? 0}</strong><small>Items to review</small></article>
              <article><span>Issues</span><strong>{crawlResult.summary.failedChecks ?? 0}</strong><small>Checks marked as failed</small></article>
              <article><span>Not analyzed</span><strong>{crawlResult.summary.blocked + crawlResult.summary.failed}</strong><small>{crawlResult.summary.blocked} blocked · {crawlResult.summary.failed} fetch failures</small></article>
            </div>
            <div className="tb-sitemap-sources">
              <h3>Website crawl coverage</h3>
              <p>{crawlResult.summary.crawled} fetched · {crawlResult.summary.blocked} blocked by Googlebot robots rules · {crawlResult.summary.failed} failed · {crawlResult.summary.duplicates} canonical duplicates</p>
              <p>robots.txt: {crawlResult.robots.found ? "found" : "not found"} · Sitemap URLs: {crawlResult.sitemap.discovered} · Maximum pages per run: {crawlResult.summary.limit}</p>
            </div>
            {crawlResult.siteAudit?.issues?.length > 0 && <section className="tb-site-audit-issues">
              <div className="tb-site-audit-section-head"><div><span className="section-kicker">SITE-WIDE FINDINGS</span><h3>Issues across your website</h3></div><span>{crawlResult.siteAudit.issues.filter(issue => issue.warn + issue.bad > 0).length} check types need attention</span></div>
              <div className="tb-site-audit-issue-list">{crawlResult.siteAudit.issues.map(issue => <article key={issue.issueKey}>
                <div className="tb-site-audit-issue-title"><strong>{issue.name}</strong><span>{issue.affectedPageCount} affected pages / {issue.checked} checked</span></div>
                <div className="tb-site-audit-issue-counts"><span className="good">{issue.good} passed</span><span className="warn">{issue.warn} warnings</span><span className="bad">{issue.bad} failed</span></div>
                {issue.examples.length > 0 && <details><summary>View affected URL examples</summary><ul>{issue.examples.map(example => <li key={example.url}><a href={example.url} target="_blank" rel="noreferrer">{example.url}</a><p>{example.detail}</p></li>)}</ul></details>}
              </article>)}</div>
            </section>}
            <section className="tb-site-audit-pages">
              <div className="tb-site-audit-section-head"><div><span className="section-kicker">PAGE-BY-PAGE RESULTS</span><h3>SEO analysis for every crawled URL</h3></div><span>{crawlResult.pages.length} URLs</span></div>
              <div className="tb-site-audit-page-list">{crawlResult.pages.map((page, index) => <details className="tb-site-audit-page" key={page.url + index}>
                <summary>
                  <span className={"tb-site-audit-page-state " + (page.state === "crawled" ? "is-good" : "is-error")}>{page.state === "crawled" ? "Analyzed" : page.state}</span>
                  <span className="tb-site-audit-page-main"><strong>{page.audit?.page?.title || page.title || page.url}</strong><small>{page.url}</small></span>
                  <span className="tb-site-audit-page-meta">{page.audit ? page.audit.checks.filter(check => check.status === "good").length + " passed · " + page.audit.checks.filter(check => check.status === "warn").length + " warnings · " + page.audit.checks.filter(check => check.status === "bad").length + " failed" : (page.error || "Not analyzed")}</span>
                  <span className="tb-site-audit-page-http">{page.status ? "HTTP " + page.status : "—"}</span>
                </summary>
                {page.audit ? <div className="tb-site-audit-findings">{page.audit.checks.map((check, checkIndex) => <article className={"status-" + check.status} key={check.issueKey || checkIndex}>
                  <span>{check.status === "good" ? "✓" : check.status === "bad" ? "!" : "○"}</span><div><strong>{check.name}</strong><small>{check.detail}</small></div><b>{check.status === "good" ? "Passed" : check.status === "bad" ? "Failed" : "Warning"}</b>
                </article>)}</div> : <p className="tb-site-audit-page-error">{page.error || "This URL was not analyzed."}</p>}
              </details>)}</div>
            </section>
          </section>}
          {isDiscoveringSitemap && <p className="tb-analysis-status" role="status">Checking robots.txt and sitemap files. This runs only when you request it.</p>}
          {sitemapError && <div className="tb-analysis-error" role="alert">{sitemapError}</div>}
          {sitemapResult && <section className="tb-sitemap-results" aria-live="polite">
            <div className="tb-sitemap-results-heading"><div><span className="section-kicker">SITEMAP DISCOVERY</span><h2>{sitemapResult.totalUrls.toLocaleString()} URLs discovered</h2><p>{sitemapResult.domain} · {sitemapResult.sitemapSources.length} sitemap documents checked</p></div><span className="tb-sitemap-count">{sitemapResult.robots?.found ? "robots.txt found" : "robots.txt not found"}</span></div>
            <div className="tb-sitemap-sources"><h3>Sitemap sources</h3>{sitemapResult.sitemapSources.map((source, index) => <div className="tb-sitemap-source" key={source.url + index}><span>{source.type}</span><a href={source.url} target="_blank" rel="noreferrer">{source.url}</a><small>HTTP {source.status} · {source.discoveredUrls} URLs</small></div>)}</div>
            {sitemapResult.errors.length > 0 && <div className="tb-sitemap-errors"><h3>Discovery notes</h3>{sitemapResult.errors.map((item, index) => <p key={item.source + index}>{item.source}: {item.message}</p>)}</div>}
            <details className="tb-sitemap-url-list" open><summary>Discovered URLs ({sitemapResult.totalUrls.toLocaleString()})</summary><ol>{sitemapResult.urls.map((url, index) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{url}</a></li>)}</ol></details>
            {sitemapResult.limits?.truncated && <p className="tb-sitemap-truncated">Discovery stopped at a safety limit. The URL list may be incomplete.</p>}
          </section> }
          {isAnalyzing && <p className="tb-analysis-status" role="status">Fetching the page and checking its SEO elements…</p>}
          {analysisError && <div className="tb-analysis-error" role="alert">{analysisError}</div>}

        </form>
      </div>
      <div className="tb-stage-hero-art" aria-hidden="true">
        <div className="tb-stage-report">
          <div className="tb-stage-report-top"><span> TARGETBUD / PAGE AUDIT</span><b>SEO CHECK</b></div>
          <div className="tb-stage-report-title">Your page. Clearly checked.</div>
          <div className="tb-stage-report-row"><span>Page title</span><b>✓</b></div>
          <div className="tb-stage-report-row"><span>Meta description</span><b>✓</b></div>
          <div className="tb-stage-report-row"><span>Heading structure</span><b>✓</b></div>
          <div className="tb-stage-report-row"><span>Mobile viewport</span><b>✓</b></div>
          <div className="tb-stage-report-row"><span>Image alt attributes</span><b>!</b></div>
          <small>Illustrative report preview</small>
        </div>
      </div>
    </section>

    <section className="tb-stage-checks" id="checks">
      <div className="tb-stage-section-heading">
        <span className="section-kicker">WHAT THE AUDIT CHECKS</span>
        <h2>Essential on-page SEO signals.</h2>
        <p>The current public check inspects the HTML returned for the URL you submit.</p>
      </div>
      <div className="tb-stage-check-grid">{checks.map(([name, description]) => <article key={name}>
        <span aria-hidden="true">✓</span><div><h3>{name}</h3><p>{description}</p></div>
      </article>)}</div>
    </section>

    <section className="tb-stage-how" id="how-it-works">
      <div className="tb-stage-section-heading">
        <span className="section-kicker">HOW IT WORKS</span>
        <h2>A simple check. Clear next steps.</h2>
      </div>
      <div className="tb-stage-steps">
        <article><b>01</b><h3>Enter your URL</h3><p>Submit a publicly accessible website page.</p></article>
        <article><b>02</b><h3>Run the audit</h3><p>TargetBud retrieves the page and checks its on-page SEO elements.</p></article>
        <article><b>03</b><h3>Review the results</h3><p>See which checks passed and which items may need attention.</p></article>
      </div>
    </section>

    <section className="tb-stage-faq" id="faq">
      <div className="tb-stage-section-heading">
        <span className="section-kicker">FAQ</span>
        <h2>Frequently asked questions.</h2>
      </div>
      <details><summary>Is the website SEO audit free?</summary><p>Yes. The public page audit is free to use.</p></details>
      <details><summary>Do I need to create an account?</summary><p>No account is required to run this public page check.</p></details>
      <details><summary>Does this check my entire website?</summary><p>The current homepage tool checks the URL you submit. It does not claim to crawl every page of your website.</p></details>
      <details><summary>Does the result affect my Google ranking?</summary><p>No. TargetBud reports technical page signals; it does not change your website or provide a Google ranking score.</p></details>
    </section>
    <section className="tb-stage-final-cta">
      <h2>Start with a clearer view of your page.</h2>
      <a className="button button-primary" href="/#analyze">Run free SEO audit <span>↗</span></a>
    </section>
  </main>;
}


function ReportPage() {
  const reportId = new URLSearchParams(window.location.search).get("reportId") || "";
  const [record, setRecord] = useState(() => {
    try { return reportId ? JSON.parse(localStorage.getItem("targetbud-report-" + reportId) || "null") : null; }
    catch { return null; }
  });
  useEffect(() => {
    if (!reportId) return;
    const timer = window.setInterval(() => {
      try {
        const next = JSON.parse(localStorage.getItem("targetbud-report-" + reportId) || "null");
        if (next) { setRecord(next); if (next.status !== "pending") window.clearInterval(timer); }
      } catch { /* Ignore an incomplete local report record. */ }
    }, 250);
    return () => window.clearInterval(timer);
  }, [reportId]);
  if (!reportId) return <main className="tb-report-shell"><h1>Audit report not found</h1><p>Start a new audit from the TargetBud homepage.</p><a className="button button-primary" href="/">Run an audit</a></main>;
  if (!record || record.status === "pending") return <main className="tb-report-shell"><div className="tb-report-loading"><span className="tb-report-spinner" /><h1>Preparing your audit report</h1><p>TargetBud is checking the submitted page. This usually takes a few moments.</p></div></main>;
  if (record.status === "error") return <main className="tb-report-shell"><div className="tb-report-error"><h1>We couldn't complete this audit</h1><p>{record.error}</p><a className="button button-primary" href="/">Try another URL</a></div></main>;
  const result = record.result || {};
  const checks = Array.isArray(result.checks) ? result.checks : [];
  const good = checks.filter(item => item.status === "good").length;
  const bad = checks.filter(item => item.status === "bad").length;
  const review = checks.length - good - bad;
  const score = checks.length ? Math.round(good / checks.length * 100) : 0;
  const groups = [
    { title: "Passed", count: good, status: "good", description: "Checks that met the tested condition." },
    { title: "Needs attention", count: bad, status: "bad", description: "Findings that need a fix." },
    { title: "Review", count: review, status: "review", description: "Checks that need manual review or have a non-pass result." }
  ];
  return <main className="tb-report-shell">
    <div className="tb-report-topline"><div><span className="tb-stage-eyebrow"><i /> TARGETBUD / PAGE AUDIT</span><h1>SEO audit report</h1><p className="tb-report-url">{result.url}</p></div><a className="tb-report-new" href="/">＋ New audit</a></div>
    <section className="tb-report-overview">
      <article className="tb-report-score-card">
        <div className="tb-report-ring" style={{ "--score": score }}><div><strong>{score}</strong><span> / 100</span></div></div>
        <div><span className="tb-report-kicker">PAGE CHECK SCORE</span><h2>{score >= 80 ? "Good page health" : score >= 50 ? "Room to improve" : "Needs attention"}</h2><p>Calculated as passed checks divided by total checks. This is a TargetBud diagnostic, not a Google ranking score.</p></div>
      </article>
      <div className="tb-report-stat-grid">{groups.map(group => <article className={"tb-report-stat tb-report-stat-" + group.status} key={group.status}><span>{group.title}</span><strong>{group.count}</strong><small>{group.description}</small></article>)}</div>
    </section>
    <section className="tb-report-section">
      <div className="tb-report-section-head"><div><span className="tb-report-kicker">AUDIT BREAKDOWN</span><h2>Results at a glance</h2></div><span>{good} of {checks.length} checks passed</span></div>
      <div className="tb-report-breakdown">
        <div className="tb-report-donut" style={{ "--good": (good / Math.max(checks.length,1))*100, "--bad": (bad / Math.max(checks.length,1))*100 }}><div><strong>{checks.length}</strong><small>Total checks</small></div></div>
        <div className="tb-report-legend">{groups.map(group => <div key={group.status}><i className={"tb-report-legend-" + group.status}/><span>{group.title}</span><b>{group.count}</b></div>)}</div>
      </div>
    </section>
    <section className="tb-report-section">
      <div className="tb-report-section-head"><div><span className="tb-report-kicker">PAGE DETAILS</span><h2>Technical snapshot</h2></div><span>HTTP {result.page?.status ?? "—"}</span></div>
      <div className="tb-report-metrics">
        {[["H1 headings",result.page?.h1Count],["Images",result.page?.imageCount],["Images missing alt",result.page?.imagesWithoutAlt]].map(([label,value])=><article key={label}><span>{label}</span><strong>{value ?? "—"}</strong></article>)}
      </div>
    </section>
    <section className="tb-report-section">
      <div className="tb-report-section-head"><div><span className="tb-report-kicker">DETAILED FINDINGS</span><h2>What we checked</h2><p>Each result includes the evidence returned by the page analyzer.</p></div></div>
      <div className="tb-report-findings">{checks.map((check,index)=><article className={"tb-report-finding tb-report-finding-" + check.status} key={check.issueKey || check.name || index}>
        <span className="tb-report-finding-icon">{check.status === "good" ? "✓" : check.status === "bad" ? "!" : "?"}</span>
        <div className="tb-report-finding-copy"><div><h3>{check.name}</h3><span className={"tb-report-status tb-report-status-" + check.status}>{check.status === "good" ? "Passed" : check.status === "bad" ? "Issue found" : "Review"}</span></div><p>{check.detail}</p></div>
      </article>)}</div>
    </section>
    <p className="tb-report-disclaimer">This report analyzes the submitted URL and the HTML returned for that page. It is not a full-site crawl, Google ranking score, or guarantee of search performance. Report data is stored in this browser for up to 30 minutes.</p>
    <div className="tb-report-bottom"><a className="button button-primary" href="/">Audit another page <span>↗</span></a><span>Generated by TargetBud</span></div>
  </main>;
}

const legal = {
  about: ["ABOUT TARGETBUD", "A straightforward website SEO audit.", "TargetBud helps website owners identify common technical and on-page SEO issues on publicly accessible pages. The goal is simple: make page-level SEO checks clear and easy to act on.", [["Our approach", "We show the checks performed and the findings returned for the URL you submit. Results are diagnostic guidance, not a Google ranking score."], ["Free to use", "The public page audit is free to use and does not require an account."], ["Current scope", "The public homepage currently checks the submitted page. It does not claim that every page on a website has been crawled."]]],
  "privacy-policy": ["LEGAL", "Privacy policy.", "This policy explains how TargetBud may handle information when you visit our website or use its tools.", [["Information you provide", "If you contact us or create an account in a tool, we may process details you submit, such as your email address and message."], ["Usage and technical information", "Hosting and security services may process basic browser, device, request and diagnostic data to operate and protect the service."], ["Cookies and advertising", "TargetBud may use cookies for essential operation, preferences, measurement and, if enabled, advertising. Google and other advertising providers may use cookies subject to their policies and applicable consent choices."], ["Third-party services", "Individual tools may connect to services such as Google Search Console or other data providers when you choose to enable them. Their own privacy terms apply."], ["Your choices", "Contact hariaahil@gmail.com with privacy questions or requests."]]],
  terms: ["LEGAL", "Terms of service.", "By using TargetBud, you agree to use the website and tools responsibly and lawfully.", [["Use of tools", "TargetBud provides digital marketing utilities and information for general assistance. You are responsible for reviewing results and deciding what actions to take."], ["No guarantees", "SEO metrics and recommendations are informational. We do not guarantee rankings, traffic, revenue or business outcomes."], ["Acceptable use", "Do not violate laws, disrupt systems, attempt unauthorized access, overload endpoints or scan websites without appropriate authorization."], ["Availability", "Features may change or be temporarily unavailable. Some integrations depend on external providers and may require separate accounts or credentials."], ["Contact", "Questions: hariaahil@gmail.com"]]],
  disclaimer: ["LEGAL", "Important disclaimer.", "TargetBud provides digital marketing tools and educational information for general informational purposes.", [["SEO results", "An audit score is a checklist-based diagnostic, not a Google ranking score. Recommendations do not guarantee improved rankings or traffic."], ["Third-party data", "Keyword volumes, backlink metrics, competitor estimates and search results may be supplied by third parties and may be incomplete."], ["Your responsibility", "Review recommendations before making website changes. You are responsible for your content, website, permissions and business decisions."]]],
  "cookie-policy": ["LEGAL", "Cookie policy.", "This page describes how cookies and similar technologies may be used on TargetBud.", [["Essential technologies", "Some cookies or storage may be needed for security, preferences, account sessions and basic functionality."], ["Analytics", "If enabled, analytics tools may use cookies to understand site usage and improve the experience."], ["Advertising", "If AdSense is enabled, Google and partners may use cookies to serve or measure advertising, subject to consent requirements and user settings."], ["Managing choices", "Manage cookies through browser settings. Where required, TargetBud will provide consent controls for non-essential technologies."], ["Updates", "Questions: hariaahil@gmail.com"]]]
};

function ContentPage({ type }) {
  let data = legal[type];
  if (type === "contact") data = ["GET IN TOUCH", "We'd love to hear from you.", "Questions, feedback or a tool idea? Reach out and tell us how we can improve TargetBud.", [["Email", "hariaahil@gmail.com"], ["Product feedback", "Tell us which tool you were using, what you expected and what happened."]]];
  const title = data[1];
  return <main className="inner-page"><div className="section-kicker">{data[0]}</div><h1>{title}</h1><p className="inner-lead">{data[2]}</p>{type === "contact" && <a className="button button-primary contact-button" href="mailto:hello@targetbud.com?subject=TargetBud%20enquiry">Email hello@targetbud.com ↗</a>}{data[3].map(section => <section className="prose-block" key={section[0]}><h2>{section[0]}</h2><p>{section[1]}</p></section>)}</main>;
}

export default function TargetBudHome() {
  useEffect(() => { trackPageView(); }, []);
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  let page;
  if (path === "/") page = <Home />;
  else if (path === "/report") page = <ReportPage />;
  else if (["/privacy-policy", "/terms", "/disclaimer", "/cookie-policy", "/about", "/contact"].includes(path)) page = <ContentPage type={path.slice(1)} />;
  else if (path.startsWith("/tools") || path === "/blog" || path === "/browser-mcp") {
    window.location.replace("/");
    page = <Home />;
  } else page = <Home />;
  return <div className="site-shell"><Header />{page}<Footer /></div>;
}


