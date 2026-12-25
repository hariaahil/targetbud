import React, { useEffect, useRef, useState } from "react";
import { trackPageView } from "./src/targetbud-analytics.js";
import { buildCsv } from "./csv-export.js";
import { AdFrame, isDisplayAdsEnabled, useMediaMatches } from "./AdFrame.jsx";
import {
  AuditProgressView,
  KpiStrip,
  CategoryScorecardGrid,
  ActionPlanPreview,
  TechStackCard,
  CategoryCheckCard,
  ActionPlanPanel,
  AiReadinessPanel,
  SchemaInspectorPanel,
  SerpSocialPreview,
  FocusKeywordChecker,
  ComparePanel,
  RadialGauge,
  LiveRenderPanel
} from "./TargetBudReportWidgets.jsx";
import "./targetbud-home.css";
import "./targetbud-home-completion.css";
import "./targetbud-report.css";
import "./targetbud-extended-report.css";
import { BlogHome, BlogArticle, getBlogArticle } from "./TargetBudBlog.jsx";
import { ToolsLandingPage, RoiCalculatorPage } from "./TargetBudTools.jsx";

function Brand() {
  return <a className="brand" href="/" aria-label="TargetBud home"><img className="brand-logo" src="/favicon.svg" alt="" width="36" height="36" /><span>Target<span className="brand-accent">Bud</span></span></a>;
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  return <header className="header">
    <a className="tb-skip-link" href="#main-content">Skip to main content</a>
    <Brand />
    <button className="menu" type="button" aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => setMenuOpen(open => !open)}>{menuOpen ? "×" : "☰"}</button>
    <nav id="primary-navigation" className={menuOpen ? "nav-open" : ""} aria-label="Main navigation">
      <a href="/" onClick={closeMenu}>Home</a>
      <a href="/about" onClick={closeMenu}>About us</a>
      <a href="/contact" onClick={closeMenu}>Contact us</a>
      <a href="/blog" onClick={closeMenu}>Blogs</a>
      <a href="/free-tools" onClick={closeMenu}>Free tools</a>
    </nav>
    <a className="nav-cta" href="/#analyze">Run free audit <span>↗</span></a>
  </header>;
}

function Footer() {
  const socialLinks = [
    { name: "Facebook", href: "https://www.facebook.com/targetbud", icon: <path d="M13.5 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.5 1.6-1.5h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.3v3.2h2.8V21h3.4Z" /> },
    { name: "Instagram", href: "https://www.instagram.com/target_bud/", icon: <><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="17.7" cy="6.5" r="1.1" /></> },
    { name: "Threads", href: "https://www.threads.com/@target_bud", icon: <path d="M12.1 21c-4.7 0-7.7-3.2-7.7-8.1 0-5.1 2.9-8.9 7.7-8.9 4.1 0 6.6 2.4 7 6.1l-2.2.3c-.4-2.6-2-4.1-4.8-4.1-3.4 0-5.4 2.6-5.4 6.6 0 3.8 2 5.9 5.4 5.9 2.8 0 4.5-1.4 4.5-3.6 0-1.7-1-2.6-2.6-2.6-1.4 0-2.3.8-2.3 1.9 0 .9.6 1.4 1.6 1.4.6 0 1.2-.2 1.8-.6l.8 1.7c-.8.6-1.8.9-2.8.9-2.1 0-3.5-1.3-3.5-3.3 0-2.4 1.8-4.1 4.5-4.1 3 0 4.9 1.8 4.9 4.7 0 3.5-2.7 5.8-6.9 5.8Z" /> },
    { name: "YouTube", href: "https://www.youtube.com/@target_bud", icon: <><path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8A26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8Z" /><path d="m10 15.2 5.2-3.2L10 8.8v6.4Z" fill="#fff" /></> }
  ];
  return <footer className="tb-simple-footer">
    <div className="tb-simple-footer-inner">
      <Brand />
      <p>Free website SEO auditing. Find issues. Improve your website.</p>
      <nav className="tb-social-links" aria-label="TargetBud social media">
        {socialLinks.map(link => <a key={link.name} href={link.href} target="_blank" rel="noopener noreferrer" aria-label={link.name} title={link.name}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{link.icon}</svg>
        </a>)}
      </nav>
      <div className="tb-simple-footer-links">
        <span>© {new Date().getFullYear()} TargetBud</span>
        <a href="/about">About</a>
        <a href="/contact">Contact</a>
        <a href="/privacy-policy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="/disclaimer">Disclaimer</a>
        <a href="/cookie-policy">Cookie policy</a>
      </div>
    </div>
  </footer>;
}

function DisplayAd({ placement, width, height, adKey }) {
  return <AdFrame placement={placement} width={width} height={height} adKey={adKey} />;
}

function ResponsiveAdHeader({ className, prefix, includeMobileRect = false }) {
  const isMobile = useMediaMatches("(max-width: 760px)");
  if (!isDisplayAdsEnabled()) return null;
  return <div className={className} aria-label="Advertisement">
    {isMobile ? <>
      <DisplayAd placement={`${prefix}-mobile-banner`} width={320} height={50} adKey="6654b798bd3f492d6eb36790e0bed79a" />
      {includeMobileRect && <DisplayAd placement={`${prefix}-mobile-rectangle`} width={300} height={250} adKey="7436fc51ca0c19f58b0046ad8c45a2be" />}
    </> : (
      <DisplayAd placement={`${prefix}-leaderboard`} width={728} height={90} adKey="45e8d70ff721166ab007a0579d5ffe70" />
    )}
  </div>;
}

function ResponsiveAdRails({ showLeft = false }) {
  const isWide = useMediaMatches("(min-width: 1800px)");
  if (!isDisplayAdsEnabled() || !isWide) return null;
  return <>
    {showLeft && <aside className="tb-report-ad-rail tb-report-ad-rail-left" aria-label="Advertisement"><DisplayAd placement="report-left-skyscraper" width={160} height={600} adKey="394f1079540496856af96ae41087924d" /></aside>}
    <aside className="tb-report-ad-rail tb-report-ad-rail-right" aria-label="Advertisement"><DisplayAd placement="report-right-skyscraper" width={160} height={600} adKey="394f1079540496856af96ae41087924d" /></aside>
  </>;
}

function Home() {
  const [submittedDomain, setSubmittedDomain] = useState("");
  const [auditMode, setAuditMode] = useState("single");
  const handleSearch = event => {
    event.preventDefault();
    if (!submittedDomain.trim()) return;
    const reportUrl = "/report?mode=" + encodeURIComponent(auditMode) + "&url=" + encodeURIComponent(submittedDomain.trim());
    window.location.assign(reportUrl);
  };

  const checks = [
    ["Page titles & meta descriptions", "Review the page title and search description that help explain a page in search results."],
    ["Headings & page structure", "Check the main heading and heading hierarchy so the page is easier to understand."],
    ["Image descriptions (alt text)", "Find images that are missing alternative text."],
    ["Preferred URL & indexing settings", "Check which page URL is preferred and whether search engines are allowed to index it."],
    ["Page availability & redirects", "Find pages that return errors or send visitors through multiple redirects."],
    ["Broken internal links", "Identify same-site links that lead to unavailable pages."],
    ["Sitemap coverage", "Find sitemap files and compare their URLs with pages analyzed."],
    ["How your pages connect", "See which pages link to one another and find pages that may be hard to reach."],
    ["Language versions", "Check whether language versions of your pages point to one another correctly."],
    ["Structured data", "Check whether structured data (JSON-LD) is present and correctly formatted."],
    ["Repeated titles and content", "Find repeated page titles, descriptions and identical page content."],
    ["Social sharing & mobile setup", "Check social sharing details and the setting that helps pages fit mobile screens."]
  ];

  return <main id="main-content" className="tb-stage-one">
    <div className="tb-stage-hero-band">
    <section className="tb-stage-hero">
      <div className="tb-stage-hero-copy">
        <span className="tb-stage-eyebrow"><i /> FREE WEBSITE SEO AUDIT TOOL</span>
        <h1>Free Website SEO Audit. Find Issues. Know What to Fix.</h1>
        <p>Check on-page SEO, technical SEO, AI search readiness, and crawl structure. Audit one page or up to 100 pages with clear, actionable fixes.</p>
        <form className="tb-domain-analyze" id="analyze" onSubmit={handleSearch}>
          <fieldset className="tb-audit-mode-picker">
            <legend>What would you like to check?</legend>
            <label className={"tb-audit-mode-option" + (auditMode === "single" ? " is-selected" : "")}>
              <input type="radio" name="audit-mode" value="single" checked={auditMode === "single"} onChange={() => setAuditMode("single")} />
              <span><strong>Check one page</strong><small>Deep audit of one page URL</small></span>
            </label>
            <label className={"tb-audit-mode-option" + (auditMode === "sitemap" ? " is-selected" : "")}>
              <input type="radio" name="audit-mode" value="sitemap" checked={auditMode === "sitemap"} onChange={() => setAuditMode("sitemap")} />
              <span><strong>Check my website</strong><small>Up to 100 pages via links &amp; sitemap</small></span>
            </label>
          </fieldset>
          <label htmlFor="tb-domain-input">{auditMode === "single" ? "Enter a page URL" : "Enter your website URL"}</label>
          <div className="tb-domain-analyze-row">
            <input id="tb-domain-input" type="text" inputMode="url" autoComplete="url" placeholder={auditMode === "single" ? "https://example.com/page" : "https://example.com"} value={submittedDomain} onChange={event => setSubmittedDomain(event.target.value)} required />
            <button className="button button-primary" type="submit" disabled={!submittedDomain.trim()}>Run free SEO audit <span aria-hidden="true">↗</span></button>
          </div>
          <p className="tb-stage-form-note">{auditMode === "single" ? "Checks only the exact public URL you enter." : "Checks up to 100 pages using internal links and your sitemap."}</p>
          <div className="tb-stage-trust-row" aria-label="Audit details">
            <span><b aria-hidden="true">✓</b> Free to use</span>
            <span><b aria-hidden="true">✓</b> No sign-up</span>
            <span><b aria-hidden="true">✓</b> Public pages only</span>
          </div>
          <details className="tb-stage-limits">
            <summary>How much of my website does it check?</summary>
            <p>Limited to 100 analyzed pages, 50 sitemap documents and 10,000 sitemap URLs, with up to 500 links per page; external links are recorded but not fetched. Links created only after JavaScript runs may not be discovered.</p>
          </details>
        </form>
      </div>
      <aside className="tb-stage-hero-art" aria-label="Illustration of the sections in a TargetBud SEO audit report">
        <div className="tb-stage-report">
          <div className="tb-stage-report-top"><span>YOUR SEO AUDIT</span><b>REPORT PREVIEW</b></div>
          <div className="tb-stage-report-title">See what needs attention</div>
          <div className="tb-stage-report-row"><span>On-page SEO &amp; AI readiness</span><b aria-hidden="true">✓</b></div>
          <div className="tb-stage-report-row"><span>Technical &amp; security checks</span><b aria-hidden="true">✓</b></div>
          <div className="tb-stage-report-row"><span>Live render &amp; internal links</span><b aria-hidden="true">✓</b></div>
          <div className="tb-stage-report-row"><span>Prioritized fix checklist</span><b aria-hidden="true">✓</b></div>
          <small>Illustration of report sections · Not live audit data</small>
        </div>
        <div className="tb-stage-art-note"><span aria-hidden="true">↗</span><div><strong>Built for owners &amp; developers</strong><small>Plain-English summary + copy-paste fixes</small></div></div>
      </aside>
    </section>
    </div>

    <ResponsiveAdHeader className="tb-home-leaderboard-ad" prefix="homepage" />

    <section className="tb-stage-checks" id="checks">
      <div className="tb-stage-section-heading">
        <span className="section-kicker">WHAT THE SEO CHECKER REVIEWS</span>
        <h2>Check the SEO foundations behind your website.</h2>
        <p>TargetBud checks the SEO basics on a page. When you check your website, it also looks at how pages connect and checks for technical problems across the site.</p>
      </div>
      <div className="tb-stage-check-grid">{checks.map(([name, description]) => <article key={name}>
        <span aria-hidden="true">✓</span><div><h3>{name}</h3><p>{description}</p></div>
      </article>)}</div>
      <DisplayAd placement="homepage-inline-rectangle" width={300} height={250} adKey="7436fc51ca0c19f58b0046ad8c45a2be" />
    </section>

    <section className="tb-stage-plain-language" aria-labelledby="tb-plain-language-title">
      <div className="tb-stage-section-heading">
        <span className="section-kicker">SEO WITHOUT THE JARGON</span>
        <h2 id="tb-plain-language-title">Understand why an issue matters.</h2>
        <p>An SEO audit should do more than show technical labels. TargetBud helps connect common findings to what they mean for your website.</p>
      </div>
      <div className="tb-stage-explainer-grid">
        <article className="tb-stage-explainer-card"><span>01</span><h3>Missing page description</h3><p>Your page may not have a description that helps explain it in search results. Google can choose a different snippet when it displays your page.</p></article>
        <article className="tb-stage-explainer-card"><span>02</span><h3>Broken internal link</h3><p>A link on your website leads to a page that could not be reached. Visitors may hit a dead end, and crawlers may not follow that path.</p></article>
        <article className="tb-stage-explainer-card"><span>03</span><h3>Indexing or canonical issue</h3><p>A page may be marked as not for indexing, or it may send conflicting signals about which URL should be treated as the preferred version.</p></article>
      </div>
    </section>

    <section className="tb-stage-how" id="how-it-works">
      <div className="tb-stage-section-heading">
        <span className="section-kicker">HOW IT WORKS</span>
        <h2>From website URL to a clear SEO audit report.</h2>
        <p>No software to install and no account to create. Start with a public URL and review the findings in your browser.</p>
      </div>
      <div className="tb-stage-steps">
        <article><b>01</b><h3>Choose what to check</h3><p>Run a check on one page or choose Check my website to review pages across your site.</p></article>
        <article><b>02</b><h3>Let TargetBud analyze</h3><p>TargetBud checks the page or finds pages on your site using links and your sitemap.</p></article>
        <article><b>03</b><h3>Review and prioritize</h3><p>Explore findings, evidence and affected pages. Export website crawl findings to CSV or save the report as PDF.</p></article>
      </div>
    </section>

    <section className="tb-stage-faq" id="faq">
      <div className="tb-stage-section-heading">
        <span className="section-kicker">SEO AUDIT FAQ</span>
        <h2>Questions about the free SEO checker.</h2>
      </div>
      <details><summary>Is TargetBud a free SEO audit tool?</summary><p>Yes. You can run a public single-page SEO audit or a bounded website crawl for free. No account is required to start an audit.</p></details>
      <details><summary>How do I run a free SEO check?</summary><p>Choose Check one page to review one URL, or Check my website to review up to 100 pages found through your website links and sitemap. Enter the public URL and run the audit.</p></details>
      <details><summary>What does the website SEO audit check?</summary><p>It reviews titles, meta descriptions, headings, image alt text, canonical URLs, robots directives, HTTP status, redirects, structured data, hreflang, sitemap discovery and internal-link issues. Website Crawl also reports page discovery and cross-page technical findings.</p></details>
      <details><summary>Can TargetBud check my entire website?</summary><p>Check my website reviews up to 100 pages per run. It uses your homepage, internal links and available sitemaps to find pages. External links are recorded but not opened, and links added only by JavaScript may be missed.</p></details>
      <details><summary>Does TargetBud show my Google rankings, keyword data, backlinks or website speed?</summary><p>No. The public audit focuses on technical and on-page SEO signals and website crawl structure. It does not provide keyword rankings or search volumes, backlink profiles, domain authority, Google Search Console performance, PageSpeed scores or Core Web Vitals measurements.</p></details>
      <details><summary>Will fixing audit issues guarantee a higher Google ranking?</summary><p>No SEO audit can guarantee rankings. Search visibility depends on many factors, and Google decides what to crawl, index and show. Use the report to identify technical improvements, then monitor your search performance separately.</p></details>
      <details><summary>Does TargetBud check other websites linked from my pages?</summary><p>No. TargetBud checks pages on your own website. It lists links to other websites but does not open or analyze those websites.</p></details>
    </section>
    <section className="tb-stage-final-cta">
      <h2>Find your website's SEO issues. Start with a free audit.</h2>
      <a className="button button-primary" href="/#analyze">Run free SEO audit <span>↗</span></a>
    </section>
  </main>;
}

function downloadSiteAuditCsv(result) {
  const columns = ["URL", "Title", "HTTP status", "Crawl state", "Depth", "Discovery source", "Canonical URL", "Noindex", "Redirects", "Duplicate content of", "Duplicate title of", "Finding severity", "Finding category", "Finding", "Evidence", "Recommendation", "Heuristic"];
  const rows = [columns];
  for (const page of result.pages || []) {
    rows.push([
      page.url || page.requestedUrl || "",
      page.title || page.audit?.page?.title || "",
      page.status ?? "",
      page.state || "",
      page.depth ?? "",
      page.discoverySource || "",
      page.canonical || "",
      page.noindex ? "yes" : "no",
      page.redirects ?? 0,
      page.duplicateContentOf || "",
      page.duplicateTitleOf || "",
      "", "", "", "", "", ""
    ]);
  }
  for (const finding of result.advancedTechnical?.findings || []) {
    rows.push([finding.url || "", "", "", "", "", "", "", "", "", "", "", finding.severity || "", finding.category || "", finding.title || finding.issueKey || "", finding.evidence || "", finding.recommendation || "", finding.heuristic ? "yes" : "no"]);
  }
  const csv = buildCsv(rows);
  const blob = new Blob([String.fromCharCode(0xFEFF), csv], { type: "text/csv;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = (result.domain || "website") + "-targetbud-seo-audit.csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

/* WAI-ARIA tabs pattern: roving focus, arrow-key navigation, and labelled panels. */
function ReportNavigation({ items, groups, activeSection, onSelect }) {
  const flatItems = groups ? groups.flatMap(group => group.items) : (items || []);
  if (onSelect) {
    const handleKeyDown = (event, index) => {
      if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? flatItems.length - 1 :
        (index + (event.key === "ArrowRight" ? 1 : -1) + flatItems.length) % flatItems.length;
      const nextEntry = flatItems[nextIndex];
      const nextId = Array.isArray(nextEntry) ? nextEntry[0] : nextEntry.id;
      onSelect(nextId);
      event.currentTarget.closest('[role="tablist"]')?.querySelectorAll('[role="tab"]')[nextIndex]?.focus();
    };
    const renderTab = (entry, index) => {
      const id = Array.isArray(entry) ? entry[0] : entry.id;
      const label = Array.isArray(entry) ? entry[1] : entry.label;
      const badge = Array.isArray(entry) ? null : (entry.badge ?? null);
      const tone = Array.isArray(entry) ? "" : (entry.tone || "");
      return <button key={id} id={`report-tab-${id}`} type="button" role="tab" aria-selected={activeSection === id} aria-controls={id} tabIndex={activeSection === id ? 0 : -1} className={activeSection === id ? "is-active" : ""} onClick={() => onSelect(id)} onKeyDown={event => handleKeyDown(event, index)}>
        <span className="tb-nav-label">{label}</span>
        {badge !== null && <span className={`tbe-nav-badge ${tone}`}>{badge}</span>}
      </button>;
    };
    if (groups) {
      let cursor = 0;
      return <nav className="tb-report-nav tb-report-nav-grouped" aria-label="Report sections" role="tablist">
        {groups.filter(g => g.items.length > 0).map(group => (
          <div key={group.title} className="tb-report-nav-group" role="presentation">
            <span className="tb-report-nav-heading" aria-hidden="true">{group.title}</span>
            {group.items.map(entry => renderTab(entry, cursor++))}
          </div>
        ))}
      </nav>;
    }
    return <nav className="tb-report-nav" aria-label="Report sections" role="tablist">
      {flatItems.map((entry, index) => renderTab(entry, index))}
    </nav>;
  }
  return <nav className="tb-report-nav" aria-label="Report sections">{flatItems.map(entry => {
    const id = Array.isArray(entry) ? entry[0] : entry.id;
    const label = Array.isArray(entry) ? entry[1] : entry.label;
    return <a key={id} href={"#" + id}>{label}</a>;
  })}</nav>;
}

function ReportPage() {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get("mode") === "sitemap" ? "sitemap" : "single";
  const url = params.get("url") || "";
  const [status, setStatus] = useState("loading");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [stageInfo, setStageInfo] = useState(null);
  const [pageQuery, setPageQuery] = useState("");
  const [linkQuery, setLinkQuery] = useState("");
  const [pageFilter, setPageFilter] = useState("all");
  const [pageSort, setPageSort] = useState("priority");
  const [technicalSeverity, setTechnicalSeverity] = useState("all");
  const [technicalCategory, setTechnicalCategory] = useState("all");
  const [activeSection, setActiveSection] = useState("overview");
  const [singleSection, setSingleSection] = useState("overview");
  const [warningOnly, setWarningOnly] = useState(false);
  const controllerRef = useRef(null);

  useEffect(() => {
    if (!url) { setStatus("error"); setError("No URL was provided. Return to the homepage and start a new audit."); return; }
    const controller = new AbortController();
    controllerRef.current = controller;
    const run = async () => {
      setStatus("loading");
      setError("");
      setStageInfo({ stage: "fetch", label: mode === "sitemap" ? "Discovering robots.txt, sitemaps & homepage" : "Fetching page HTML & headers", percent: 12 });
      try {
        const entered = url.trim();
        const target = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(entered) ? entered : "https://" + entered);
        if (!["http:", "https:"].includes(target.protocol) || !target.hostname.includes(".")) throw new Error("Enter a valid public website URL using HTTP or HTTPS.");
        const normalizedUrl = target.toString();
        const endpoint = mode === "sitemap" ? "/api/site-crawl" : "/api/analyze";
        const body = mode === "sitemap" ? { domain: normalizedUrl, extendedProbes: true } : { url: normalizedUrl, stream: true };
        const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: controller.signal });
        const contentType = response.headers.get("content-type") || "";
        if (response.ok && contentType.includes("application/x-ndjson") && response.body) {
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          let finalResult = null;
          let streamError = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";
            for (const line of lines) {
              if (!line.trim()) continue;
              let event;
              try { event = JSON.parse(line); } catch { continue; }
              if (event.type === "stage") setStageInfo(event);
              else if (event.type === "result") finalResult = event.data;
              else if (event.type === "error") streamError = event.error || "Unable to analyze this page.";
            }
          }
          if (streamError) throw new Error(streamError);
          if (!finalResult) throw new Error("The page could not be analyzed.");
          setResult(finalResult);
          setStatus("complete");
          return;
        }
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || (mode === "sitemap" ? "The website crawl could not be completed." : "The page could not be analyzed."));
        setResult(payload);
        setStatus("complete");
      } catch (err) {
        if (err.name === "AbortError") { setStatus("cancelled"); setError("The audit was cancelled. You can start it again."); return; }
        setError(err.message || "The audit could not be completed. Please try again.");
        setStatus("error");
      }
    };
    run();
    return () => { controller.abort(); if (controllerRef.current === controller) controllerRef.current = null; };
  }, [mode, url]);

  useEffect(() => {
    const reportTitle = mode === "sitemap" ? "Website SEO Audit Report" : "Page SEO Audit Report";
    document.title = `${reportTitle} | TargetBud`;
    return () => {
      document.title = "Free Website SEO Audit & SEO Checker | TargetBud";
    };
  }, [mode]);

  if (!url) return <main id="main-content" className="tb-report-shell"><div className="tb-report-error"><h1>No audit URL provided</h1><p>Start a new audit from the TargetBud homepage.</p><a className="button button-primary" href="/">Run an audit</a></div></main>;
  if (status === "loading") return <main id="main-content" className="tb-report-shell"><div className="tb-report-topline"><div><span className="tb-stage-eyebrow"><i /> TARGETBUD / {mode === "sitemap" ? "WEBSITE CRAWL" : "PAGE AUDIT"}</span><h1>{mode === "sitemap" ? "Website SEO audit" : "SEO audit report"}</h1><p className="tb-report-url">{url}</p></div><a className="tb-report-new" href="/">＋ New audit</a></div><AuditProgressView mode={mode} url={url} stageInfo={stageInfo} cancelLabel="Cancel audit" onCancel={() => controllerRef.current?.abort()} /></main>;
  if (status === "cancelled") return <main id="main-content" className="tb-report-shell"><div className="tb-report-error"><h1>Audit cancelled</h1><p>{error}</p><a className="button button-primary" href="/">Start another audit</a></div></main>;
  if (status === "error") return <main id="main-content" className="tb-report-shell"><div className="tb-report-topline"><div><span className="tb-stage-eyebrow"><i /> TARGETBUD / AUDIT REPORT</span><h1>Audit could not be completed</h1><p className="tb-report-url">{url}</p></div><a className="tb-report-new" href="/">＋ New audit</a></div><div className="tb-report-error"><h2>We couldn't complete this audit</h2><p>{error}</p><a className="button button-primary" href="/">Try another URL</a></div></main>;

  if (mode === "sitemap") {
    const summary = result.summary || {};
    const totalChecks = Number(summary.totalChecks || 0);
    const passedChecks = Number(summary.passedChecks || 0);
    const warningChecks = Number(summary.warningChecks || 0);
    const failedChecks = Number(summary.failedChecks || 0);
    const hasChecks = totalChecks > 0;
    const hasAnalyzedPages = Number(summary.analyzed ?? summary.crawled ?? 0) > 0;
    const passRate = hasChecks ? Math.round((passedChecks / totalChecks) * 100) : null;
    const passShare = hasChecks ? (passedChecks / totalChecks) * 100 : 0;
    const warningShare = totalChecks ? (warningChecks / totalChecks) * 100 : 0;
    const failedShare = totalChecks ? (failedChecks / totalChecks) * 100 : 0;
    const issues = result.siteAudit?.issues || [];
    const discovery = result.discovery || {};
    const pages = result.pages || [];
    const siteExtended = result.extended || null;
    const externalLinkSamples = pages.flatMap(page => (page.externalLinks || []).map(link => ({ ...link, source: page.url || page.requestedUrl }))).slice(0, 50);
    const matchingPages = pages.filter(page => {
      const query = pageQuery.trim().toLowerCase();
      const matchesQuery = !query || `${page.url || ""} ${page.title || ""} ${page.audit?.page?.title || ""}`.toLowerCase().includes(query);
      const checks = page.audit?.checks || [];
      const hasErrors = checks.some(check => check.status === "bad");
      const hasWarnings = checks.some(check => check.status === "warn");
      const matchesFilter = pageFilter === "all"
        || (pageFilter === "errors" && hasErrors)
        || (pageFilter === "warnings" && hasWarnings)
        || (pageFilter === "not-analyzed" && !page.audit)
        || (pageFilter === "passed" && Boolean(page.audit) && !hasErrors && !hasWarnings);
      return matchesQuery && matchesFilter;
    });
    const prioritizedIssues = issues.filter(issue => (issue.bad || 0) > 0 || (issue.warn || 0) > 0).sort((a, b) => (b.bad || 0) - (a.bad || 0) || (b.warn || 0) - (a.warn || 0));
    const advancedTechnical = result.advancedTechnical || { findings: [], issues: [], bySeverity: {} };
    const technicalChecks = advancedTechnical.technicalChecks || [];
    const technicalStatusCounts = technicalChecks.reduce((counts, check) => {
      if (check.status === "good") counts.passed++;
      else if (check.status === "warn") counts.warnings++;
      else if (check.status === "bad") counts.errors++;
      else counts.notMeasured++;
      return counts;
    }, { passed: 0, warnings: 0, errors: 0, notMeasured: 0 });
    const technicalCheckGroups = [...technicalChecks.reduce((groups, check) => {
      const key = check.issueKey || check.name;
      if (!groups.has(key)) groups.set(key, { key, name: check.name, good: 0, warn: 0, bad: 0, notMeasured: 0, examples: [] });
      const group = groups.get(key);
      if (check.status === "good") group.good++;
      else if (check.status === "warn") group.warn++;
      else if (check.status === "bad") group.bad++;
      else group.notMeasured++;
      if (check.status !== "good" && group.examples.length < 4) group.examples.push({ url: check.url, detail: check.detail });
      return groups;
    }, new Map()).values()];
    const visibleTechnicalIssues = advancedTechnical.issues.filter(issue => (technicalSeverity === "all" || issue.severity === technicalSeverity) && (technicalCategory === "all" || issue.category === technicalCategory));
    const filteredPages = [...matchingPages].sort((a, b) => {
      if (pageSort === "url") return (a.url || "").localeCompare(b.url || "");
      if (pageSort === "title") return (a.audit?.page?.title || a.title || a.url || "").localeCompare(b.audit?.page?.title || b.title || b.url || "");
      const severity = page => (page.audit?.checks || []).filter(check => check.status === "bad").length * 100 + (page.audit?.checks || []).filter(check => check.status === "warn").length;
      return severity(b) - severity(a);
    });
    const pageCounts = pages.reduce((counts, page) => {
      const checks = page.audit?.checks || [];
      if (!page.audit) counts.unanalyzed++;
      else if (checks.some(check => check.status === "bad")) counts.errors++;
      else if (checks.some(check => check.status === "warn")) counts.warnings++;
      else counts.passed++;
      return counts;
    }, { errors: 0, warnings: 0, passed: 0, unanalyzed: 0 });
    const discoveryAlerts = (summary.orphanPages || 0) + (summary.brokenLinks || 0);
    const linkMetricsList = (advancedTechnical.linkMetrics || []).filter(item => item.incomingLinks || item.outgoingLinks);
    const filteredLinkMetrics = linkMetricsList.filter(item => {
      const q = linkQuery.trim().toLowerCase();
      if (!q) return true;
      const anchors = (item.topAnchors || []).map(a => a.text).join(" ");
      return `${item.url || ""} ${anchors}`.toLowerCase().includes(q);
    });
    const pluralWord = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
    const applyPageFilter = next => { setPageFilter(next); setWarningOnly(false); };
    const siteNavGroups = [
      {
        title: "Site crawl",
        items: [
          { id: "overview", label: "Overview", badge: null, tone: "" },
          { id: "discovery", label: "Discovery", badge: discoveryAlerts > 0 ? discoveryAlerts : "✓", tone: (summary.brokenLinks || 0) > 0 ? "is-err" : (summary.orphanPages || 0) > 0 ? "is-warn" : "is-ok" },
          ...(prioritizedIssues.length ? [{ id: "issues", label: "Issues", badge: prioritizedIssues.length, tone: failedChecks > 0 ? "is-err" : "is-warn" }] : []),
          ...(advancedTechnical ? [{ id: "technical-findings", label: "Technical SEO", badge: technicalStatusCounts.errors ? `${technicalStatusCounts.errors}!` : technicalStatusCounts.warnings ? technicalStatusCounts.warnings : "✓", tone: technicalStatusCounts.errors ? "is-err" : technicalStatusCounts.warnings ? "is-warn" : "is-ok" }] : []),
          ...(linkMetricsList.length > 0 ? [{ id: "internal-link-analysis", label: "Internal links", badge: linkMetricsList.length, tone: "" }] : []),
          { id: "pages", label: "Pages", badge: pages.length, tone: "" }
        ]
      },
      ...(siteExtended ? [{
        title: "Homepage deep dive",
        items: [
          ...(siteExtended.actionPlan?.length ? [{ id: "action-plan", label: "Action Plan", badge: siteExtended.actionPlan.length, tone: siteExtended.summary?.errors ? "is-err" : "is-warn" }] : []),
          ...(siteExtended.aiReadiness ? [{ id: "ai-readiness", label: "AI Search", badge: siteExtended.aiReadiness.score != null ? `${siteExtended.aiReadiness.score}%` : null, tone: (siteExtended.aiReadiness.score ?? 0) >= 80 ? "is-ok" : (siteExtended.aiReadiness.score ?? 0) >= 55 ? "is-warn" : "is-err" }] : []),
          { id: "live-render", label: "Live Preview", badge: "New", tone: "is-new" },
          { id: "homepage-specs", label: "Homepage Specs", badge: null, tone: "" }
        ]
      }] : [])
    ];
    const quickExploreCards = [
      { id: "discovery", title: "Links & Sitemap", stat: `${summary.internalLinks ?? 0} links`, meta: `${summary.orphanPages ?? 0} unlinked · ${summary.brokenLinks ?? 0} broken`, tone: discoveryAlerts > 0 ? "is-warn" : "is-ok" },
      ...(prioritizedIssues.length ? [{ id: "issues", title: "Site-Wide Issues", stat: `${prioritizedIssues.length} types`, meta: `${warningChecks} warnings · ${failedChecks} failed`, tone: failedChecks > 0 ? "is-err" : "is-warn" }] : []),
      { id: "technical-findings", title: "Technical SEO", stat: `${technicalChecks.length} checks`, meta: `${technicalStatusCounts.passed} passed · ${technicalStatusCounts.errors} errors`, tone: technicalStatusCounts.errors > 0 ? "is-err" : technicalStatusCounts.warnings > 0 ? "is-warn" : "is-ok" },
      { id: "pages", title: "Pages Breakdown", stat: `${pages.length} URLs`, meta: `${pageCounts.passed} clean · ${pageCounts.errors + pageCounts.warnings} flagged`, tone: pageCounts.errors > 0 ? "is-err" : pageCounts.warnings > 0 ? "is-warn" : "is-ok" },
      ...(siteExtended?.actionPlan?.length ? [{ id: "action-plan", title: "Developer Action Plan", stat: `${siteExtended.actionPlan.length} fixes`, meta: `${siteExtended.summary?.quickWins ?? 0} quick wins (homepage)`, tone: siteExtended.summary?.errors ? "is-err" : "is-warn" }] : []),
      ...(siteExtended?.aiReadiness ? [{ id: "ai-readiness", title: "AI Search (ChatGPT / AI)", stat: `${siteExtended.aiReadiness.score ?? "—"}%`, meta: `${siteExtended.aiReadiness.passed}/${siteExtended.aiReadiness.measured} signals (homepage & robots)`, tone: (siteExtended.aiReadiness.score ?? 0) >= 80 ? "is-ok" : "is-warn" }] : [])
    ];
    const notAnalyzedCount = (summary.blocked || 0) + (summary.failed || 0) + (summary.skipped || 0) + (summary.notAttempted || 0);
    const siteBusinessSummary = buildBusinessSummary({ mode: "sitemap", summary, extended: siteExtended });
    const siteDeveloperBrief = buildDeveloperBrief({ mode: "sitemap", url: result.domain || url, result, extended: siteExtended });
    return <main id="main-content" className="tb-report-shell tb-site-report-shell">
      <div className="tb-report-topline"><div><span className="tb-stage-eyebrow"><i /> TARGETBUD / FULL WEBSITE AUDIT</span><h1>Website SEO audit report</h1><p className="tb-report-url">{result.domain || url}</p></div><div className="tb-report-actions"><button className="tb-report-new" type="button" onClick={() => window.print()}>Save as PDF</button><button className="tb-report-new" type="button" onClick={() => downloadSiteAuditCsv(result)}>Export CSV</button><a className="tb-report-new" href="/">＋ New audit</a></div></div>
      <ResponsiveAdHeader className="tb-report-ad-header" prefix="report" includeMobileRect />
      <ResponsiveAdRails />
      <ReportNavigation groups={siteNavGroups} activeSection={activeSection} onSelect={setActiveSection} />
      <section className="tb-site-audit-results" aria-label="Website audit report">
        <div id="overview" className="tb-report-section-view" role="tabpanel" aria-labelledby="report-tab-overview" tabIndex={0} data-report-section="overview" hidden={activeSection !== "overview"}>
          <div className="tb-sitemap-results-heading"><div><span className="section-kicker">FULL WEBSITE SEO AUDIT</span><h2>{summary.analyzed || summary.crawled || 0} pages analyzed</h2><p>{result.domain || url} · {summary.discovered || 0} total URLs discovered</p></div><span className="tb-sitemap-count">{summary.pageLimitReached && summary.sitemapDiscoveryTruncated ? "Crawl limits reached" : summary.pageLimitReached ? "100-page limit reached" : summary.sitemapDiscoveryTruncated ? "Sitemap discovery limit reached" : summary.truncated ? "Partial results" : "Audit complete"}</span></div>
          <section className="tb-site-health-panel" aria-label="Audit check pass rate">
            <div className="tb-site-health-ring" style={{"--pass-share": passShare + "%","--warning-share": warningShare + "%","--failed-share": failedShare + "%"}} role="img" aria-label={hasChecks ? passRate + " percent of SEO checks passed" : "No SEO checks available"}>
              <div><strong>{hasChecks ? passRate + "%" : "—"}</strong><span>{hasChecks ? "checks passed" : "no checks"}</span></div>
            </div>
            <div className="tb-site-health-copy">
              <span className="tb-site-health-eyebrow">SITE-WIDE CHECK SNAPSHOT</span>
              <h3>{!hasChecks ? "No audit checks available" : passRate >= 90 ? "Strong check coverage" : passRate >= 70 ? "Some improvements needed" : "Prioritize these findings"}</h3>
              <p>{hasChecks ? "Share of checks passed across all analyzed pages—not a Google ranking score or weighted site-health rating." : hasAnalyzedPages ? "No SEO checks were returned for the analyzed pages." : "No HTML pages could be analyzed. Review blocked, failed and skipped URLs below."}</p>
              <div className="tb-site-health-legend">
                <span><i className="is-pass"/>Passed <b>{passedChecks}</b></span>
                <span><i className="is-warning"/>Warnings <b>{warningChecks}</b></span>
                <span><i className="is-failed"/>Failed <b>{failedChecks}</b></span>
              </div>
              {hasChecks && <div className="tb-site-health-bar" role="img" aria-label={passedChecks + " passed, " + warningChecks + " warnings, " + failedChecks + " failed"}>
                <i className="is-pass" style={{width: passShare + "%"}}/>
                <i className="is-warning" style={{width: warningShare + "%"}}/>
                <i className="is-failed" style={{width: failedShare + "%"}}/>
              </div>}
            </div>
          </section>
          <BusinessSummaryBanner
            summaryData={siteBusinessSummary}
            developerBrief={siteDeveloperBrief}
            onOpenActionPlan={siteExtended?.actionPlan?.length ? () => setActiveSection("action-plan") : prioritizedIssues.length ? () => setActiveSection("issues") : null}
            actionPlanLabel={siteExtended?.actionPlan?.length ? "View Action Plan →" : "View Issues →"}
          />
          <div className="tb-site-audit-overview">
            <article><span>Pages analyzed</span><strong>{summary.analyzed ?? summary.crawled ?? 0}</strong><small>HTML pages checked</small></article>
            <article><span>SEO checks run</span><strong>{summary.totalChecks ?? 0}</strong><small>Across all analyzed pages</small></article>
            <article className="is-tone-pass"><span>Passed checks</span><strong>{summary.passedChecks ?? 0}</strong><small>Met the tested condition</small></article>
            <button type="button" className="tb-report-summary-action is-tone-warn" onClick={() => { setPageFilter("warnings"); setWarningOnly(true); setActiveSection("pages"); }} aria-label={"Show " + warningChecks + " warning checks"}><span>Warnings</span><strong>{summary.warningChecks ?? 0}</strong><small>View affected pages <span aria-hidden="true">→</span></small></button>
            <article className="is-tone-err"><span>Failed checks</span><strong>{summary.failedChecks ?? 0}</strong><small>Needs attention site-wide</small></article>
            <article><span>Not analyzed</span><strong>{notAnalyzedCount}</strong><small>{summary.blocked || 0} blocked · {summary.failed || 0} failed · {summary.skipped || 0} skipped</small></article>
          </div>
          <section className="tbe-explore-section" aria-label="Explore report sections">
            <div className="tbe-scorecard-head">
              <div>
                <h3>Explore this report</h3>
                <p>Jump straight to a focused section instead of scrolling a single long report.</p>
              </div>
            </div>
            <div className="tbe-explore-grid">
              {quickExploreCards.map(card => (
                <button key={card.id} type="button" className={`tbe-explore-card ${card.tone}`} onClick={() => setActiveSection(card.id)}>
                  <span>{card.title}</span>
                  <strong>{card.stat}</strong>
                  <small>{card.meta}</small>
                </button>
              ))}
            </div>
          </section>
          <div className="tb-sitemap-sources">
            <div>
              <h3>Website crawl coverage</h3>
              <p>{summary.crawled || 0} HTML pages analyzed · {summary.blocked || 0} blocked by Googlebot robots rules · {summary.failed || 0} fetch failures · {summary.duplicates || 0} duplicate candidates</p>
            </div>
            <details className="tb-sitemap-detail">
              <summary>Crawl limits &amp; discovery details</summary>
              <div className="tb-limits-grid">
                <span><b>robots.txt</b>{result.robots?.found ? "Found" : "Not found"}</span>
                <span><b>Sitemap URLs</b>{summary.sitemapDiscovered ?? result.sitemap?.discovered ?? 0}</span>
                <span><b>Link discoveries</b>{summary.linkDiscovered ?? 0}</span>
                <span><b>Page limit</b>{summary.limit ?? 100}</span>
                <span><b>Sitemap files</b>{result.sitemap?.limits?.maxDocuments ?? 50}</span>
                <span><b>Sitemap cap</b>{result.sitemap?.limits?.maxUrls ?? 10000}</span>
                <span><b>HTML limit</b>{((summary.maxHtmlBytes ?? 1000000) / 1000000).toFixed(0)} MB/page</span>
                <span><b>Sitemap size</b>{((result.sitemap?.limits?.maxXmlBytes ?? 2000000) / 1000000).toFixed(0)} MB/file</span>
                <span><b>Robots size</b>{((result.sitemap?.limits?.maxRobotsBytes ?? 100000) / 1000).toFixed(0)} KB</span>
                <span><b>Concurrency</b>{summary.maxConcurrency ?? 3} parallel</span>
                <span><b>Timeout</b>{((summary.requestTimeoutMs ?? 8000) / 1000).toFixed(0)}s</span>
                <span><b>Redirects</b>{summary.maxRedirects ?? 4} max</span>
                <span><b>Links/page</b>{summary.maxLinksPerPage ?? 500}</span>
                <span><b>Graph cap</b>{summary.maxGraphNodes ?? 5000} nodes / {summary.maxGraphEdges ?? 5000} edges</span>
              </div>
              {(result.sitemap?.sources?.length || result.sitemap?.errors?.length) ? <details className="tb-sitemap-detail"><summary>View sitemap discovery details ({result.sitemap?.sources?.length || 0} sources · {result.sitemap?.errors?.length || 0} notes)</summary>{result.sitemap?.sources?.length > 0 && <ul>{result.sitemap.sources.map((source,index) => <li key={source.url + index}><a href={source.url} target="_blank" rel="noreferrer">{source.url}</a> — {source.type}, HTTP {source.status || "not fetched"}, {source.discoveredUrls || 0} URLs</li>)}</ul>}{result.sitemap?.errors?.length > 0 && <ul>{result.sitemap.errors.map((item,index) => <li key={item.source + index}>{item.source}: {item.message}</li>)}</ul>}</details> : null}
            </details>
          </div>
          <div className="tb-report-guide"><strong>How to use this report</strong><p>Site-wide counts above cover all {summary.analyzed ?? summary.crawled ?? 0} crawled pages. Homepage deep-dive tabs run extra checks (AI readiness, security headers, live preview) on the root URL only. Use the left menu to switch sections.</p></div>
        </div>
        <section className="tb-site-audit-issues" id="discovery" role="tabpanel" aria-labelledby="report-tab-discovery" tabIndex={0} data-report-section="discovery" hidden={activeSection !== "discovery"}><div className="tb-site-audit-section-head"><div><span className="section-kicker">CRAWL DISCOVERY</span><h3>How your pages connect</h3><p>Internal links are discovered from initial HTML. External links are listed but not fetched, and orphan results are candidates based on this crawl’s limits and simulated Googlebot robots.txt rules.</p></div></div>{summary.linkDiscoveryTruncated && <p className="tb-site-audit-limit-note">Link extraction reached the {summary.maxLinksPerPage ?? 500}-link limit on {summary.linkDiscoveryTruncatedPages} page(s); additional links on those pages were not discovered.</p>}{discovery.linkGraph?.truncated && <p className="tb-site-audit-limit-note">The link graph includes up to {discovery.linkGraph.nodeLimit} nodes and {discovery.linkGraph.edgeLimit} edges ({discovery.linkGraph.totalNodes} nodes and {discovery.linkGraph.totalEdges} edges observed); some graph detail is truncated.</p>}{(discovery.brokenLinkExamplesTruncated || discovery.redirectLinkExamplesTruncated || result.sitemap?.notLinkedExamplesTruncated) && <p className="tb-site-audit-limit-note">Some long URL lists are shown as samples: up to 500 broken/redirecting links and 200 sitemap URLs without inbound links.</p>}<div className="tb-site-audit-overview"><article><span>Internal links</span><strong>{summary.internalLinks ?? 0}</strong><small>Unique same-origin edges</small></article><article><span>External links found</span><strong>{summary.externalLinks ?? 0}</strong><small>Recorded, not fetched</small></article><article><span>Sitemap crawl coverage</span><strong>{result.sitemap?.crawlCoveragePercent == null ? "—" : result.sitemap.crawlCoveragePercent + "%"}</strong><small>Listed URLs analyzed</small></article><article><span>Sitemap link coverage</span><strong>{result.sitemap?.linkedCoveragePercent == null ? "—" : result.sitemap.linkedCoveragePercent + "%"}</strong><small>Listed URLs linked</small></article><article><span>Orphan candidates</span><strong>{summary.orphanPages ?? 0}</strong><small>No incoming internal link</small></article><article><span>Broken internal links</span><strong>{summary.brokenLinks ?? 0}</strong><small>Error or fetch failure</small></article><article><span>Redirecting links</span><strong>{summary.redirectLinks ?? 0}</strong><small>Targets that redirected</small></article><article><span>Maximum crawl depth</span><strong>{summary.maxDepth ?? 0}</strong><small>Clicks from homepage</small></article><article><span>Duplicate content</span><strong>{summary.duplicateContent ?? 0}</strong><small>Exact HTML text matches</small></article></div>{(discovery.orphanPages?.length || discovery.brokenLinks?.length || discovery.redirectLinks?.length || discovery.duplicates?.length || discovery.crawlDepth?.length || externalLinkSamples.length) ? <div className="tb-discovery-accordions">{discovery.orphanPages?.length > 0 && <details className="tbe-panel-accordion" open><summary>Orphan page candidates ({discovery.orphanPages.length})</summary><ul className="tb-discovery-list">{discovery.orphanPages.slice(0,50).map(page => <li key={page.url}><a href={page.url} target="_blank" rel="noreferrer">{page.url}</a></li>)}</ul></details>}{discovery.brokenLinks?.length > 0 && <details className="tbe-panel-accordion" open><summary>Broken internal links ({discovery.brokenLinks.length})</summary><ul className="tb-discovery-list">{discovery.brokenLinks.slice(0,50).map(link => <li key={link.source + link.target}><a href={link.target} target="_blank" rel="noreferrer">{link.target}</a> — HTTP {link.httpStatus || "unavailable"} (linked from {link.source})</li>)}</ul></details>}{discovery.redirectLinks?.length > 0 && <details className="tbe-panel-accordion"><summary>Redirecting internal links ({discovery.redirectLinks.length})</summary><ul className="tb-discovery-list">{discovery.redirectLinks.slice(0,50).map(link => <li key={link.source + link.target}><a href={link.target} target="_blank" rel="noreferrer">{link.target}</a> — {link.redirects || 1} redirect hop(s) from {link.source}</li>)}</ul></details>}{discovery.duplicates?.length > 0 && <details className="tbe-panel-accordion"><summary>Duplicate candidates ({discovery.duplicates.length})</summary><ul className="tb-discovery-list">{discovery.duplicates.slice(0,50).map(item => <li key={item.url}><a href={item.url} target="_blank" rel="noreferrer">{item.url}</a> — {item.contentOf ? "duplicate content of " + item.contentOf : item.canonicalOf ? "same canonical as " + item.canonicalOf : "duplicate title of " + item.titleOf}</li>)}</ul></details>}{externalLinkSamples.length > 0 && <details className="tbe-panel-accordion"><summary>External link references — not checked ({externalLinkSamples.length})</summary><ul className="tb-discovery-list">{externalLinkSamples.map((link,index) => <li key={link.source + link.url + index}><a href={link.url} target="_blank" rel="noreferrer">{link.url}</a> — found on {link.source}</li>)}</ul></details>}{discovery.crawlDepth?.length > 0 && <details className="tbe-panel-accordion"><summary>Page crawl depth ({Math.min(discovery.crawlDepth.length, 100)} URLs)</summary><ul className="tb-discovery-list">{discovery.crawlDepth.slice(0,100).map(page => <li key={page.url}><a href={page.url} target="_blank" rel="noreferrer">{page.url}</a> — depth {page.depth == null ? "unknown" : page.depth}, {page.incomingLinks} inbound, {page.outgoingLinks} outbound</li>)}</ul></details>}</div> : <p className="tbe-empty-good"><strong>Clean crawl structure</strong><br />No orphan, broken-link, redirecting or duplicate candidates were detected in the crawled sample.</p>}</section>
        {prioritizedIssues.length > 0 && <section className="tb-site-audit-issues" id="issues" role="tabpanel" aria-labelledby="report-tab-issues" tabIndex={0} data-report-section="issues" hidden={activeSection !== "issues"}><div className="tb-site-audit-section-head"><div><span className="section-kicker">SITE-WIDE FINDINGS</span><h3>Issues across your website</h3><p>Check types that returned warnings or errors on one or more crawled pages, with plain-English impact and developer fixes.</p></div><span>{issues.filter(issue => issue.warn + issue.bad > 0).length} check types</span></div><div className="tb-site-audit-issue-list">{prioritizedIssues.map(issue => { const guidance = getIssueGuidance(issue.issueKey); return <article key={issue.issueKey}><div className="tb-site-audit-issue-title"><strong>{issue.name}</strong><span>{issue.affectedPageCount} affected pages / {issue.checked} checked</span></div><div className="tb-site-audit-issue-counts"><span className="good">{issue.good} passed</span><span className="warn">{pluralWord(issue.warn, "warning")}</span><span className="bad">{issue.bad} failed</span></div><div className="tb-issue-guidance"><p><b>Why it matters:</b> {guidance.why}</p><p><b>Tell your developer:</b> {guidance.devFix}</p></div>{issue.examples?.length > 0 && <details><summary>View affected URL examples</summary><ul>{issue.examples.map(example => <li key={example.url}><a href={example.url} target="_blank" rel="noreferrer">{example.url}</a><p>{example.detail}</p></li>)}</ul></details>}</article>; })}</div></section>}
        {advancedTechnical && <section className="tb-site-audit-issues" id="technical-findings" role="tabpanel" aria-labelledby="report-tab-technical-findings" tabIndex={0} data-report-section="technical-findings" hidden={activeSection !== "technical-findings"}>
          <div className="tb-site-audit-section-head"><div><span className="section-kicker">TECHNICAL SEO</span><h3>Technical SEO checks</h3><p>Review the technical checks completed across crawled pages. Items not measured are kept separate.</p></div><span>{technicalChecks.length} checks evaluated</span></div>
          <div className="tb-technical-status-summary" aria-label="Technical SEO check summary">
            <article className="is-passed"><span className="tb-technical-status-icon" aria-hidden="true">✓</span><div><small>Passed</small><strong>{technicalStatusCounts.passed}</strong><span>Met the tested condition</span></div></article>
            <article className="is-warning"><span className="tb-technical-status-icon" aria-hidden="true">!</span><div><small>Warning</small><strong>{technicalStatusCounts.warnings}</strong><span>Review recommended</span></div></article>
            <article className="is-error"><span className="tb-technical-status-icon" aria-hidden="true">×</span><div><small>Error</small><strong>{technicalStatusCounts.errors}</strong><span>Needs attention</span></div></article>
            <article className="is-unmeasured"><span className="tb-technical-status-icon" aria-hidden="true">—</span><div><small>Not measured</small><strong>{technicalStatusCounts.notMeasured}</strong><span>Not tested in crawl</span></div></article>
          </div>
          <div className="tb-technical-check-grid">
            {technicalCheckGroups.map(check => {
              const state = check.bad ? "is-error" : check.warn ? "is-warning" : check.good ? "is-passed" : "is-unmeasured";
              const statusLabel = check.bad ? "Error" : check.warn ? "Warning" : check.good ? "Passed" : "Not measured";
              return <article className={"tb-technical-check-card " + state} key={check.key}>
                <div className="tb-technical-check-card-top"><span className="tb-technical-status-icon" aria-hidden="true">{check.bad ? "×" : check.warn ? "!" : check.good ? "✓" : "—"}</span><div><h4>{check.name}</h4><p>{check.good} passed · {pluralWord(check.warn, "warning")} · {pluralWord(check.bad, "error")}{check.notMeasured ? " · " + check.notMeasured + " not measured" : ""}</p></div><span className="tb-technical-status-pill">{statusLabel}</span></div>
                {check.examples.length > 0 && <details><summary>View affected pages and evidence</summary><ul>{check.examples.map((example,index) => <li key={(example.url || check.key) + index}>{example.url && <a href={example.url} target="_blank" rel="noreferrer">{example.url}</a>}<p>{example.detail}</p></li>)}</ul></details>}
              </article>;
            })}
          </div>
          {siteExtended?.schemaDetails && <details className="tbe-panel-accordion"><summary>Homepage Structured Data Inspector ({siteExtended.schemaDetails.types?.length || 0} type{siteExtended.schemaDetails.types?.length === 1 ? "" : "s"} detected)</summary><div style={{ padding: "12px 14px" }}><SchemaInspectorPanel schemaDetails={siteExtended.schemaDetails} /></div></details>}
          <div className="tb-site-audit-section-head tb-technical-findings-subhead"><div><h3>Grouped technical issues</h3><p>Additional issue patterns found during the crawl. Heuristic candidates are labelled for manual review.</p></div><span>{advancedTechnical.total} findings</span></div>
          <div className="tb-report-page-tools"><label className="tb-report-page-filter"><span className="tb-report-sr-only">Filter technical finding severity</span><select value={technicalSeverity} onChange={event => setTechnicalSeverity(event.target.value)}><option value="all">All severities</option><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option><option value="informational">Informational</option></select></label><label className="tb-report-page-filter"><span className="tb-report-sr-only">Filter technical finding category</span><select value={technicalCategory} onChange={event => setTechnicalCategory(event.target.value)}><option value="all">All categories</option>{[...new Set(advancedTechnical.issues.map(issue => issue.category))].sort().map(category => <option key={category} value={category}>{category.replace(/_/g," ")}</option>)}</select></label><span className="tb-report-page-result-count">{visibleTechnicalIssues.length} of {advancedTechnical.issues.length} finding types</span></div>
          <div className="tb-site-audit-issue-list">{visibleTechnicalIssues.map(issue => <article key={issue.issueKey}>
            <div className="tb-site-audit-issue-title"><strong>{issue.title}</strong><span>{issue.affectedPageCount} affected URLs · {issue.severity.toUpperCase()}</span></div>
            <div className="tb-site-audit-issue-counts"><span>{issue.category.replace(/_/g," ")}</span><span>{issue.affectedPageCount} affected</span></div>
            <details><summary>View evidence and recommendations</summary><ul>{issue.examples.map((example,index) => <li key={(example.url || "site") + index}>{example.url && <a href={example.url} target="_blank" rel="noreferrer">{example.url}</a>}<p>{example.evidence}</p><p><strong>Recommended action:</strong> {example.recommendation}</p>{example.heuristic && <small>Heuristic candidate — review manually.</small>}</li>)}</ul></details>
          </article>)}</div>
          {visibleTechnicalIssues.length === 0 && <p className="tb-report-empty-filter">{advancedTechnical.total === 0 ? "No advanced technical issues were detected within the pages and checks completed in this crawl." : "No technical findings match the selected filters."}</p>}
        </section>}
        {linkMetricsList.length > 0 && <section className="tb-site-audit-issues" id="internal-link-analysis" role="tabpanel" aria-labelledby="report-tab-internal-link-analysis" tabIndex={0} data-report-section="internal-link-analysis" hidden={activeSection !== "internal-link-analysis"}>
          <div className="tb-site-audit-section-head"><div><span className="section-kicker">INTERNAL LINKS</span><h3>Link depth and anchor text</h3><p>Counts reflect links found within this crawl’s page limit.</p></div><span>{linkMetricsList.length} linked URLs</span></div>
          <div className="tb-report-page-tools tb-link-tools"><label className="tb-report-page-search"><span className="tb-report-sr-only">Search URLs or anchor text</span><input type="search" value={linkQuery} onChange={event => setLinkQuery(event.target.value)} placeholder="Search URL or anchor text…" /></label><span className="tb-report-page-result-count">{filteredLinkMetrics.length} of {linkMetricsList.length} URLs</span></div>
          <div className="tb-site-audit-issue-list">{filteredLinkMetrics.slice(0,100).map(item => <article key={item.url}>
            <div className="tb-site-audit-issue-title"><strong><a href={item.url} target="_blank" rel="noreferrer">{item.url}</a></strong><span>Depth {item.depth == null ? "unknown" : item.depth}</span></div>
            <div className="tb-site-audit-issue-counts"><span>{item.incomingLinks} incoming</span><span>{item.outgoingLinks} outgoing</span><span>{item.nofollowIncoming} nofollow incoming</span><span>{item.uniqueAnchorTexts} unique anchors</span></div>
            {item.topAnchors.length > 0 && <small className="tb-anchor-note">Top incoming anchors: {item.topAnchors.map(anchor => anchor.text + " (" + anchor.count + ")").join(" · ")}</small>}
          </article>)}</div>
          {filteredLinkMetrics.length === 0 && <p className="tb-report-empty-filter">No internal links match this search.</p>}
        </section>}
        <section className="tb-site-audit-pages" id="pages" role="tabpanel" aria-labelledby="report-tab-pages" tabIndex={0} data-report-section="pages" hidden={activeSection !== "pages"}><div className="tb-site-audit-section-head"><div><span className="section-kicker">PAGE-BY-PAGE RESULTS</span><h3>SEO analysis for every crawled URL</h3></div><span>{pages.length} URLs</span></div><div className="tb-report-page-summary" aria-label="Page status filters"><button type="button" className={pageFilter === "all" ? "is-active" : ""} onClick={() => applyPageFilter("all")}><strong>{pages.length}</strong><span>All pages</span></button><button type="button" className={pageFilter === "errors" ? "is-active" : ""} onClick={() => applyPageFilter("errors")}><strong>{pageCounts.errors}</strong><span>With errors</span></button><button type="button" className={pageFilter === "warnings" ? "is-active" : ""} onClick={() => applyPageFilter("warnings")}><strong>{pageCounts.warnings}</strong><span>With warnings</span></button><button type="button" className={pageFilter === "passed" ? "is-active" : ""} onClick={() => applyPageFilter("passed")}><strong>{pageCounts.passed}</strong><span>Passed</span></button><button type="button" className={pageFilter === "not-analyzed" ? "is-active" : ""} onClick={() => applyPageFilter("not-analyzed")}><strong>{pageCounts.unanalyzed}</strong><span>Not analyzed</span></button></div><div className="tb-report-page-tools"><label className="tb-report-page-search"><span className="tb-report-sr-only">Search pages</span><input type="search" value={pageQuery} onChange={event => setPageQuery(event.target.value)} placeholder="Search URL or page title" /></label><label className="tb-report-page-filter"><span className="tb-report-sr-only">Filter pages</span><select value={pageFilter} onChange={event => applyPageFilter(event.target.value)}><option value="all">All pages</option><option value="errors">Has errors</option><option value="warnings">Has warnings</option><option value="not-analyzed">Not analyzed</option><option value="passed">Passed only</option></select></label><label className="tb-report-page-filter"><span className="tb-report-sr-only">Sort pages</span><select value={pageSort} onChange={event => setPageSort(event.target.value)}><option value="priority">Sort: issue priority</option><option value="url">Sort: URL</option><option value="title">Sort: page title</option></select></label><span className="tb-report-page-result-count">{matchingPages.length} of {pages.length} pages</span></div><div className="tb-site-audit-page-list">{filteredPages.map((page,index)=><details className="tb-site-audit-page" key={page.url + index}><summary><span className={"tb-site-audit-page-state " + (page.state === "crawled" ? "is-good" : page.state === "skipped" ? "is-warning" : "is-error")}>{page.state === "crawled" ? "Analyzed" : page.state === "skipped" ? "Skipped (non-HTML)" : page.state}</span><span className="tb-site-audit-page-main"><strong>{page.audit?.page?.title || page.title || page.url}</strong><small>{page.url}</small></span><span className="tb-site-audit-page-meta">{page.audit ? page.audit.checks.filter(check => check.status === "good").length + " passed · " + pluralWord(page.audit.checks.filter(check => check.status === "warn").length, "warning") + " · " + page.audit.checks.filter(check => check.status === "bad").length + " failed" : (page.error || page.skipReason || "Not analyzed")}</span><span className="tb-site-audit-page-http">{page.status ? "HTTP " + page.status : "—"}</span></summary>{page.audit ? <div className="tb-site-audit-findings">{page.audit.checks.map((check,checkIndex)=>{ if (warningOnly && check.status !== "warn") return null; const guidance = check.status !== "good" ? getIssueGuidance(check.issueKey) : null; return <article className={"status-" + check.status} key={check.issueKey || checkIndex}><span>{check.status === "good" ? "✓" : check.status === "bad" ? "!" : "○"}</span><div><strong>{check.name}</strong><small>{warningOnly ? "What we found: " : ""}{check.detail}</small>{guidance && <small className="tb-warning-next-step"><b>Tell your developer:</b> {guidance.devFix}</small>}</div><b>{check.status === "good" ? "Passed" : check.status === "bad" ? "Failed" : "Warning"}</b></article>; })}</div> : <p className="tb-site-audit-page-error">{page.error || "This URL was not analyzed."}</p>}</details>)}{filteredPages.length === 0 && <p className="tb-report-empty-filter">No pages match this search or filter. Try a different term or choose All pages.</p>}</div></section>
        {siteExtended?.actionPlan && <div id="action-plan" className="tb-report-section-view" role="tabpanel" aria-labelledby="report-tab-action-plan" tabIndex={0} data-report-section="action-plan" hidden={activeSection !== "action-plan"}>
          <ActionPlanPanel
            url={result.origin + "/"}
            actionPlan={siteExtended.actionPlan}
            stack={siteExtended.stack}
            scopeKicker="HOMEPAGE ACTION PLAN"
            scopeNote={`These ${siteExtended.actionPlan.length} ranked recommendations come from the extended homepage audit (${result.origin}/). See Issues and Pages for site-wide counts across all ${summary.analyzed ?? summary.crawled ?? 0} crawled pages.`}
          />
        </div>}
        {siteExtended?.aiReadiness && <div id="ai-readiness" className="tb-report-section-view" role="tabpanel" aria-labelledby="report-tab-ai-readiness" tabIndex={0} data-report-section="ai-readiness" hidden={activeSection !== "ai-readiness"}>
          <AiReadinessPanel
            aiReadiness={siteExtended.aiReadiness}
            scopeNote={`Evaluated using site-wide robots.txt rules and homepage HTML (${result.origin}/).`}
          />
        </div>}
        {siteExtended && <div id="live-render" className="tb-report-section-view" role="tabpanel" aria-labelledby="report-tab-live-render" tabIndex={0} data-report-section="live-render" hidden={activeSection !== "live-render"}>
          <LiveRenderPanel targetUrl={result.origin + "/"} />
        </div>}
        {siteExtended && <div id="homepage-specs" className="tb-report-section-view" role="tabpanel" aria-labelledby="report-tab-homepage-specs" tabIndex={0} data-report-section="homepage-specs" hidden={activeSection !== "homepage-specs"}>
          <div className="tb-site-audit-section-head">
            <div>
              <span className="section-kicker">HOMEPAGE DEEP DIVE</span>
              <h3>Homepage snapshot &amp; previews</h3>
              <p>Metrics, detected technologies, and search/social previews captured from {result.origin}/.</p>
            </div>
            <a className="tbe-toolbar-btn" href={`/report?mode=single&url=${encodeURIComponent(result.origin + "/")}`}>Open full single-page audit ↗</a>
          </div>
          {siteExtended.kpis && <KpiStrip kpis={siteExtended.kpis} title="Homepage metrics" subtitle="Measured from the root URL response" />}
          <SerpSocialPreview serpPreview={siteExtended.serpPreview} socialPreview={siteExtended.socialPreview} />
          {siteExtended.stack && <TechStackCard stack={siteExtended.stack} />}
        </div>}
      </section>
      <p className="tb-report-disclaimer">This report discovers pages from the homepage, same-origin internal links and available sitemaps. It follows a simulation of Googlebot robots.txt rules and is limited to {summary.limit ?? 100} pages per run. Sitemap inclusion is not proof of Google crawling or indexing; pages beyond the crawl limit may remain undiscovered.</p>
      <div className="tb-report-bottom"><a className="button button-primary" href="/">Run another audit <span>↗</span></a><span>Generated by TargetBud</span></div>
    </main>;
  }

  const checks = Array.isArray(result.checks) ? result.checks : [];
  const extended = result.extended || null;
  const good = extended ? extended.summary.passed : checks.filter(item => item.status === "good").length;
  const bad = extended ? extended.summary.errors : checks.filter(item => item.status === "bad").length;
  const review = extended ? extended.summary.warnings : checks.length - good - bad;
  const totalMeasured = extended ? extended.summary.measured : checks.length;
  const score = totalMeasured ? Math.round(good / totalMeasured * 100) : 0;
  const groups = [
    { title: "Passed", count: good, status: "good", description: "Checks passed" },
    { title: "Needs attention", count: bad, status: "bad", description: "Errors to fix" },
    { title: "Review", count: review, status: "review", description: "Warnings to review" }
  ];
  const extCategories = extended?.categories || [];
  const singleNavGroups = extended ? [
    {
      title: "Summary",
      items: [
        { id: "overview", label: "Overview", badge: null, tone: "" },
        { id: "fix-first", label: "Action Plan", badge: extended.summary.actionItems, tone: extended.summary.errors ? "is-err" : extended.summary.actionItems ? "is-warn" : "is-ok" }
      ]
    },
    {
      title: "Categories",
      items: extCategories.map(cat => ({
        id: "cat-" + cat.id,
        label: cat.label,
        badge: cat.errors ? `${cat.errors}!` : cat.warnings ? cat.warnings : "✓",
        tone: cat.errors ? "is-err" : cat.warnings ? "is-warn" : "is-ok"
      }))
    },
    {
      title: "Tools",
      items: [
        { id: "live-render", label: "Live Preview", badge: "New", tone: "is-new" },
        { id: "compare", label: "Compare URL", badge: null, tone: "" },
        { id: "findings", label: "Core Checks", badge: checks.length, tone: "" }
      ]
    }
  ] : [];

  return <main id="main-content" className={"tb-report-shell" + (extended ? " tb-site-report-shell" : "")}>
    <div className="tb-report-topline"><div><span className="tb-stage-eyebrow"><i /> TARGETBUD / PAGE AUDIT</span><h1>SEO audit report</h1><p className="tb-report-url">{result.url || url}</p></div><div className="tb-report-actions"><button className="tb-report-new" type="button" onClick={() => window.print()}>Save as PDF</button><a className="tb-report-new" href="/">＋ New audit</a></div></div>
    <ResponsiveAdHeader className="tb-report-ad-header" prefix="report" includeMobileRect />
    <ResponsiveAdRails showLeft />
    {!extended && <ReportNavigation items={[["overview", "Overview"], ["breakdown", "Breakdown"], ["details", "Technical details"], ["findings", "Findings"]]} />}

    {extended ? (
      <>
        <ReportNavigation groups={singleNavGroups} activeSection={singleSection} onSelect={setSingleSection} />
        <section className="tb-site-audit-results tb-single-audit-results" aria-label="Page audit report">
          <div id="overview" className="tb-report-section-view" role="tabpanel" aria-labelledby="report-tab-overview" tabIndex={0} data-report-section="overview" hidden={singleSection !== "overview"}>
            <section className="tb-report-overview">
              <article className="tb-report-score-card">
                <RadialGauge value={score} label="Page check score" sublabel={`${good}/${totalMeasured}`} size={116} stroke={11} />
                <div>
                  <span className="tb-report-kicker">PAGE CHECK SCORE</span>
                  <h2>{score >= 80 ? "Good page health" : score >= 55 ? "Room to improve" : "Needs attention"}</h2>
                  <p>Diagnostic score ({good} of {totalMeasured} checks passed{extended.summary.notMeasured ? `, ${extended.summary.notMeasured} not measured` : ""}) — not a Google ranking metric.</p>
                </div>
              </article>
              <div className="tb-report-stat-grid">{groups.map(group => <article className={"tb-report-stat tb-report-stat-" + group.status} key={group.status}><span>{group.title}</span><strong>{group.count}</strong><small>{group.description}</small></article>)}</div>
            </section>
            <BusinessSummaryBanner
              summaryData={buildBusinessSummary({ mode: "single", extended })}
              developerBrief={buildDeveloperBrief({ mode: "single", url: result.url || url, result, extended })}
              onOpenActionPlan={() => setSingleSection("fix-first")}
              actionPlanLabel="View Action Plan →"
            />
            <KpiStrip kpis={extended.kpis} title="Key page metrics" subtitle="Measured from server HTML response" />
            <CategoryScorecardGrid categories={extCategories} onSelect={setSingleSection} />
            <ActionPlanPreview actionPlan={extended.actionPlan} onOpenActionPlan={() => setSingleSection("fix-first")} />
            <TechStackCard stack={extended.stack} />
          </div>

          <div id="fix-first" className="tb-report-section-view tbe-panel-card" role="tabpanel" aria-labelledby="report-tab-fix-first" tabIndex={0} data-report-section="fix-first" hidden={singleSection !== "fix-first"}>
            <ActionPlanPanel url={result.url || url} actionPlan={extended.actionPlan} stack={extended.stack} onJumpCategory={catId => setSingleSection("cat-" + catId)} />
          </div>

          <div id="live-render" className="tb-report-section-view tbe-panel-card" role="tabpanel" aria-labelledby="report-tab-live-render" tabIndex={0} data-report-section="live-render" hidden={singleSection !== "live-render"}>
            <LiveRenderPanel targetUrl={result.url || url} />
          </div>

          {extCategories.map(cat => (
            <div key={cat.id} id={"cat-" + cat.id} className="tb-report-section-view tbe-panel-card" role="tabpanel" aria-labelledby={"report-tab-cat-" + cat.id} tabIndex={0} data-report-section={"cat-" + cat.id} hidden={singleSection !== "cat-" + cat.id}>
              <div className="tbe-section-bar">
                <div>
                  <span className="section-kicker">CATEGORY REPORT</span>
                  <h3>{cat.label}</h3>
                  <p>{cat.description ? `${cat.description} ` : ""}{cat.measured} measured check{cat.measured === 1 ? "" : "s"}{cat.passRate != null ? ` · ${cat.passRate}% passed` : ""}</p>
                </div>
              </div>
              <div className="tbe-category-summary">
                <span className="tbe-cat-pill is-pass">{cat.passed} Passed</span>
                <span className="tbe-cat-pill is-warn">{cat.warnings} Warning{cat.warnings === 1 ? "" : "s"}</span>
                <span className="tbe-cat-pill is-err">{cat.errors} Error{cat.errors === 1 ? "" : "s"}</span>
                {cat.notMeasured > 0 && <span className="tbe-cat-pill is-info">{cat.notMeasured} Not measured</span>}
              </div>
              {cat.id === "ai" && <AiReadinessPanel aiReadiness={extended.aiReadiness} />}
              {cat.id === "schema" && <SchemaInspectorPanel schemaDetails={extended.schemaDetails} />}
              {cat.id === "social" && <SerpSocialPreview serpPreview={extended.serpPreview} socialPreview={extended.socialPreview} />}
              {cat.id === "content" && extended.contentStats && (
                <div className="tbe-content-stats" aria-label="Content statistics">
                  <article><span>Words</span><strong>{extended.contentStats.wordCount}</strong><small>In server HTML</small></article>
                  <article><span>Reading time</span><strong>~{extended.contentStats.readingTimeMin}m</strong><small>Estimated pace</small></article>
                  <article><span>Paragraphs</span><strong>{extended.contentStats.paragraphCount}</strong><small>Substantive blocks</small></article>
                  <article><span>Text/HTML ratio</span><strong>{extended.contentStats.textToHtmlRatio}%</strong><small>Readable copy share</small></article>
                  <article><span>Headings</span><strong>{extended.contentStats.headingCount}</strong><small>H1–H6 detected</small></article>
                </div>
              )}
              {cat.id === "onpage" && <FocusKeywordChecker extended={extended} />}
              <div className="tbe-check-list" style={{ marginTop: 14 }}>
                {cat.checks.map(check => <CategoryCheckCard key={check.key} check={check} />)}
              </div>
            </div>
          ))}

          <div id="compare" className="tb-report-section-view tbe-panel-card" role="tabpanel" aria-labelledby="report-tab-compare" tabIndex={0} data-report-section="compare" hidden={singleSection !== "compare"}>
            <ComparePanel primaryUrl={result.url || url} primaryExtended={extended} />
          </div>

          <div id="findings" className="tb-report-section-view tbe-panel-card" role="tabpanel" aria-labelledby="report-tab-findings" tabIndex={0} data-report-section="findings" hidden={singleSection !== "findings"}>
            <section className="tb-report-section tb-report-section-bare"><div className="tb-report-section-head"><div><span className="tb-report-kicker">DETAILED FINDINGS</span><h2>Core HTML checklist ({checks.length} checks)</h2><p>The fast baseline HTML analyzer results also used across Website Crawl runs.</p></div></div><div className="tb-report-findings">{[...checks].sort((a,b) => ({bad:0,warn:1,good:2}[a.status] ?? 3) - ({bad:0,warn:1,good:2}[b.status] ?? 3)).map((check,index)=><article className={"tb-report-finding tb-report-finding-" + check.status} key={check.issueKey || check.name || index}><span className="tb-report-finding-icon">{check.status === "good" ? "✓" : check.status === "bad" ? "!" : "?"}</span><div className="tb-report-finding-copy"><div><h3>{check.name}</h3><span className={"tb-report-status tb-report-status-" + check.status}>{check.status === "good" ? "Passed" : check.status === "bad" ? "Issue found" : "Review"}</span></div><p>{check.detail}</p></div></article>)}</div></section>
          </div>
        </section>
      </>
    ) : (
      <>
        <section className="tb-report-overview" id="overview"><article className="tb-report-score-card"><div className="tb-report-ring" style={{ "--score": score, "--score-color": score >= 80 ? "#12b76a" : score >= 50 ? "#f79009" : "#f04438" }}><div><strong>{score}</strong><span> / 100</span></div></div><div><span className="tb-report-kicker">PAGE CHECK SCORE</span><h2>{score >= 80 ? "Good page health" : score >= 50 ? "Room to improve" : "Needs attention"}</h2><p>Calculated as passed checks divided by total checks. This is a TargetBud diagnostic, not a Google ranking score.</p></div></article><div className="tb-report-stat-grid">{groups.map(group => <article className={"tb-report-stat tb-report-stat-" + group.status} key={group.status}><span>{group.title}</span><strong>{group.count}</strong><small>{group.description}</small></article>)}</div></section>
        <div className="tb-report-guide"><strong>How to use this report</strong><p>Start with findings marked “Issue found”, then review items marked “Review”. Each result below shows what TargetBud detected on this page.</p></div>
        <section className="tb-report-section" id="breakdown"><div className="tb-report-section-head"><div><span className="tb-report-kicker">AUDIT BREAKDOWN</span><h2>Results at a glance</h2></div><span>{good} of {checks.length} checks passed</span></div><div className="tb-report-breakdown"><div className="tb-report-donut" style={{ "--good": (good / Math.max(checks.length,1))*100, "--bad": (bad / Math.max(checks.length,1))*100 }}><div><strong>{checks.length}</strong><small>Total checks</small></div></div><div className="tb-report-legend">{groups.map(group => <div key={group.status}><i className={"tb-report-legend-" + group.status}/><span>{group.title}</span><b>{group.count}</b></div>)}</div></div></section>
        <section className="tb-report-section" id="details"><div className="tb-report-section-head"><div><span className="tb-report-kicker">PAGE DETAILS</span><h2>Technical snapshot</h2></div><span>HTTP {result.page?.status ?? "—"}</span></div><div className="tb-report-metrics">{[["H1 headings",result.page?.h1Count],["Images",result.page?.imageCount],["Images missing alt",result.page?.imagesWithoutAlt]].map(([label,value])=><article key={label}><span>{label}</span><strong>{value ?? "—"}</strong></article>)}</div></section>
        <section className="tb-report-section" id="findings"><div className="tb-report-section-head"><div><span className="tb-report-kicker">DETAILED FINDINGS</span><h2>What we checked</h2><p>Each result includes the evidence returned by the page analyzer.</p></div></div><div className="tb-report-findings">{[...checks].sort((a,b) => ({bad:0,warn:1,good:2}[a.status] ?? 3) - ({bad:0,warn:1,good:2}[b.status] ?? 3)).map((check,index)=><article className={"tb-report-finding tb-report-finding-" + check.status} key={check.issueKey || check.name || index}><span className="tb-report-finding-icon">{check.status === "good" ? "✓" : check.status === "bad" ? "!" : "?"}</span><div className="tb-report-finding-copy"><div><h3>{check.name}</h3><span className={"tb-report-status tb-report-status-" + check.status}>{check.status === "good" ? "Passed" : check.status === "bad" ? "Issue found" : "Review"}</span></div><p>{check.detail}</p></div></article>)}</div></section>
      </>
    )}
    <p className="tb-report-disclaimer">This report analyzes the submitted URL and publicly accessible HTTP/DNS signals. It is not a Google ranking score, Core Web Vitals field test, or guarantee of search performance.</p>
    <div className="tb-report-bottom"><a className="button button-primary" href="/">Run another audit <span>↗</span></a><span>Generated by TargetBud</span></div>
  </main>;
}

const legal = {
  about: ["ABOUT TARGETBUD", "A straightforward website SEO audit.", "TargetBud helps website owners identify common technical and on-page SEO issues on publicly accessible pages. The goal is simple: make page-level SEO checks clear and easy to act on.", [["Our approach", "We show the checks performed and the findings returned for the URL you submit. Results are diagnostic guidance, not a Google ranking score."], ["Free to use", "The public page audit is free to use and does not require an account."], ["Current scope", "The public audit supports a single submitted URL or a bounded website crawl through same-origin links and discovered sitemaps. It does not guarantee that every page on a website has been discovered."]]],
  "privacy-policy": ["LEGAL", "Privacy policy.", "This policy explains how TargetBud may handle information when you visit our website or use its tools.", [["Information you provide", "If you contact us or create an account in a tool, we may process details you submit, such as your email address and message."], ["Usage and technical information", "Hosting and security services may process basic browser, device, request and diagnostic data to operate and protect the service."], ["Cookies and advertising", "TargetBud may use cookies for essential operation, preferences, measurement and, if enabled, advertising. Google and other advertising providers may use cookies subject to their policies and applicable consent choices."], ["Third-party services", "Individual tools may connect to services such as Google Search Console or other data providers when you choose to enable them. Their own privacy terms apply."], ["Your choices", "Contact hello@targetbud.com with privacy questions or requests."]]],
  terms: ["LEGAL", "Terms of service.", "By using TargetBud, you agree to use the website and tools responsibly and lawfully.", [["Use of tools", "TargetBud provides digital marketing utilities and information for general assistance. You are responsible for reviewing results and deciding what actions to take."], ["No guarantees", "SEO metrics and recommendations are informational. We do not guarantee rankings, traffic, revenue or business outcomes."], ["Acceptable use", "Do not violate laws, disrupt systems, attempt unauthorized access, overload endpoints or scan websites without appropriate authorization."], ["Availability", "Features may change or be temporarily unavailable. Some integrations depend on external providers and may require separate accounts or credentials."], ["Contact", "Questions: hello@targetbud.com"]]],
  disclaimer: ["LEGAL", "Important disclaimer.", "TargetBud provides digital marketing tools and educational information for general informational purposes.", [["SEO results", "An audit score is a checklist-based diagnostic, not a Google ranking score. Recommendations do not guarantee improved rankings or traffic."], ["Third-party data", "Keyword volumes, backlink metrics, competitor estimates and search results may be supplied by third parties and may be incomplete."], ["Your responsibility", "Review recommendations before making website changes. You are responsible for your content, website, permissions and business decisions."]]],
  "cookie-policy": ["LEGAL", "Cookie policy.", "This page describes how cookies and similar technologies may be used on TargetBud.", [["Essential technologies", "Some cookies or storage may be needed for security, preferences, account sessions and basic functionality."], ["Analytics", "If enabled, analytics tools may use cookies to understand site usage and improve the experience."], ["Advertising", "If AdSense is enabled, Google and partners may use cookies to serve or measure advertising, subject to consent requirements and user settings."], ["Managing choices", "Manage cookies through browser settings. Where required, TargetBud will provide consent controls for non-essential technologies."], ["Updates", "Questions: hello@targetbud.com"]]]
};

function ContentPage({ type }) {
  let data = legal[type];
  if (type === "contact") data = ["GET IN TOUCH", "We'd love to hear from you.", "Questions, feedback or a tool idea? Reach out and tell us how we can improve TargetBud.", [["Email", "hello@targetbud.com"], ["Product feedback", "Tell us which tool you were using, what you expected and what happened."]]];
  const title = data[1];
  return <main id="main-content" className="inner-page"><div className="section-kicker">{data[0]}</div><h1>{title}</h1><p className="inner-lead">{data[2]}</p>{type === "contact" && <a className="button button-primary contact-button" href="mailto:hello@targetbud.com?subject=TargetBud%20enquiry">Email hello@targetbud.com ↗</a>}{data[3].map(section => <section className="prose-block" key={section[0]}><h2>{section[0]}</h2><p>{section[1]}</p></section>)}{(type === "about" || type === "contact") && <DisplayAd placement={`${type}-page-card`} width={300} height={250} adKey="7436fc51ca0c19f58b0046ad8c45a2be" />}</main>;
}

const CLIENT_NOINDEX_PATHS = new Set(["/privacy-policy", "/terms", "/disclaimer", "/cookie-policy", "/browser-mcp", "/report"]);

export default function TargetBudHome() {
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  const article = getBlogArticle(path);
  const isLegacyRedirect = path.startsWith("/tools") || path === "/browser-mcp";

  useEffect(() => {
    trackPageView();
    if (isLegacyRedirect) {
      window.location.replace("/");
      return;
    }
    const isNoindex = CLIENT_NOINDEX_PATHS.has(path);
    let robots = document.querySelector('meta[name="robots"]');
    if (!robots) {
      robots = document.createElement("meta");
      robots.setAttribute("name", "robots");
      document.head.appendChild(robots);
    }
    robots.setAttribute("content", isNoindex ? "noindex, nofollow" : "index, follow");
    let googlebot = document.querySelector('meta[name="googlebot"]');
    if (isNoindex) {
      if (!googlebot) {
        googlebot = document.createElement("meta");
        googlebot.setAttribute("name", "googlebot");
        document.head.appendChild(googlebot);
      }
      googlebot.setAttribute("content", "noindex, nofollow");
    } else if (googlebot) {
      googlebot.remove();
    }
  }, [path, isLegacyRedirect]);

  let page;
  if (path === "/") page = <Home />;
  else if (path === "/blog") page = <BlogHome />;
  else if (article) page = <BlogArticle article={article} />;
  else if (path === "/report") page = <ReportPage />;
  else if (path === "/free-tools") page = <ToolsLandingPage />;
  else if (path === "/free-tools/roi-calculator") page = <RoiCalculatorPage />;
  else if (["/privacy-policy", "/terms", "/disclaimer", "/cookie-policy", "/about", "/contact"].includes(path)) page = <ContentPage type={path.slice(1)} />;
  else if (isLegacyRedirect) page = <Home />;
  else page = <main id="main-content" className="inner-page"><div className="section-kicker">404 · PAGE NOT FOUND</div><h1>We couldn't find that page.</h1><p className="inner-lead">The URL you opened does not exist on TargetBud. Run a free SEO audit or return to the homepage.</p><a className="button button-primary" href="/">Back to TargetBud home ↗</a></main>;
  return <div className="site-shell"><Header />{page}<Footer /></div>;
}


