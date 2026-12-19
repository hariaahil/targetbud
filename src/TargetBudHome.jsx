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

  const handleAnalyze = async event => {
    event.preventDefault();
    if (!submittedDomain.trim() || isAnalyzing) return;
    setIsAnalyzing(true);
    setAnalysisError("");
    setAnalysisResult(null);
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
      setAnalysisResult(payload);
    } catch (error) {
      setAnalysisError(error.message || "The page could not be analyzed. Please try again.");
    } finally {
      setIsAnalyzing(false);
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
            <input id="tb-domain-input" type="text" inputMode="url" autoComplete="url" placeholder="https://example.com" value={submittedDomain} onChange={event => { setSubmittedDomain(event.target.value); setAnalysisError(""); setAnalysisResult(null); }} required />
            <button className="button button-primary" type="submit" disabled={isAnalyzing}>{isAnalyzing ? "Checking…" : "Run free audit"} <span>↗</span></button>
          </div>
          <p className="tb-stage-form-note">Free to use · No registration required · Public pages only</p>
          {isAnalyzing && <p className="tb-analysis-status" role="status">Fetching the page and checking its SEO elements…</p>}
          {analysisError && <div className="tb-analysis-error" role="alert">{analysisError}</div>}
          {analysisResult && <section className="tb-analysis-results" aria-live="polite" aria-label="SEO audit results">
            <div className="tb-analysis-results-head">
              <div><strong>Page SEO results</strong><span>{analysisResult.url}</span></div>
              <span>{analysisResult.checks.filter(check => check.status === "good").length} of {analysisResult.checks.length} checks passed</span>
            </div>
            <div className="tb-analysis-page-details">
              <div><small>HTTP status</small><b>{analysisResult.page.status}</b></div>
              <div><small>H1 headings</small><b>{analysisResult.page.h1Count}</b></div>
              <div><small>Images</small><b>{analysisResult.page.imageCount}</b></div>
              <div><small>Missing alt</small><b>{analysisResult.page.imagesWithoutAlt}</b></div>
            </div>
            <ul className="tb-analysis-checks">{analysisResult.checks.map(check => <li key={check.issueKey || check.name}>
              <span className={"tb-check-dot tb-check-" + check.status} aria-hidden="true" />
              <div><strong>{check.name}</strong><small>{check.detail}</small></div>
              <b>{check.status === "good" ? "Passed" : check.status === "bad" ? "Issue" : "Review"}</b>
            </li>)}</ul>
            <small className="tb-analysis-disclaimer">This result checks the URL entered. It is a diagnostic of returned page HTML, not a Google ranking score or a full-site crawl.</small>
          </section>}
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

const legal = {
  about: ["ABOUT TARGETBUD", "Digital marketing, made more accessible.", "TargetBud brings practical digital marketing tools together in one place. Our goal is to make useful workflows easier to discover and use, whether you're improving a website, learning SEO or building your online presence.", [["Our approach", "We focus on clear, useful tools that help people understand a task and take the next step. We introduce products progressively and improve them based on real use."], ["Free to use", "TargetBud tools are free to use for now. We aim to keep the experience accessible while growing a sustainable platform."], ["A growing platform", "SEO Analyzer is our first product. More digital marketing tools will be added over time, each with a clear purpose and a direct path to its workspace."]]],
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
  else if (["/privacy-policy", "/terms", "/disclaimer", "/cookie-policy", "/about", "/contact"].includes(path)) page = <ContentPage type={path.slice(1)} />;
  else if (path.startsWith("/tools") || path === "/blog" || path === "/browser-mcp") {
    window.location.replace("/");
    page = <Home />;
  } else page = <Home />;
  return <div className="site-shell"><Header />{page}<Footer /></div>;
}


