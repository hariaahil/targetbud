import React, { useEffect, useState } from "react";
import { trackPageView } from "./src/targetbud-analytics.js";
import "./targetbud-home.css";
import "./targetbud-home-completion.css";
import QuickMarketingTools from "./src/QuickMarketingTools.jsx";

const SEO = "/#analyze";
const SITEFORGE = "https://site.targetbud.com/";
const BROWSER_MCP = "https://browsermcp.targetbud.com/mcp";
const tools = [
  ["SEO Analyzer", "SEO", "Audit your pages, find technical issues and get a clear list of improvements.", "◎", "Available now", SEO],
  ["Keyword Research", "SEO", "Explore keyword ideas and understand what people are searching for.", "⌕", "Inside SEO Analyzer", SEO],
  ["Competitor Analysis", "SEO", "Compare search visibility and uncover opportunities to improve.", "◉", "Inside SEO Analyzer", SEO],
  ["Backlink Explorer", "SEO", "Review backlink and referring-domain insights where data is available.", "↗", "Inside SEO Analyzer", SEO],
  ["Rank Tracking", "SEO", "Monitor tracked keywords and review search-result history where enabled.", "↗", "Inside SEO Analyzer", SEO],
  ["Caption & Hashtag Generator", "Social", "Create editable social captions and topic-based hashtags for popular platforms.", "✳", "Available now", "/tools/social-caption-generator"],
  ["Marketing ROI Calculator", "Analytics", "Calculate CTR, CPC, conversion rate, ROAS and campaign ROI instantly.", "↗", "Available now", "/tools/marketing-roi-calculator"],
  ["AI Content Tools", "Content", "Plan useful content and turn research into a practical content workflow.", "✳", "Coming soon", null],
  ["Social Media Management", "Social", "Organize publishing workflows and manage social channels.", "◉", "Coming soon", null],
  ["Email Marketing", "Marketing", "Plan campaigns and improve the way you communicate with customers.", "✉", "Coming soon", null]
];
const posts = [
  ["SEO BASICS", "A practical website SEO audit checklist", "The key things to review before you publish or improve a page.", "6 min read"],
  ["TECHNICAL SEO", "Titles, descriptions and canonical URLs", "Understand the page signals that help search engines interpret your content.", "5 min read"],
  ["CONTENT", "Create content around search intent", "Start with what your audience needs, then build content that answers it.", "7 min read"]
];

function Brand() {
  return <a className="brand" href="/" aria-label="TargetBud home"><img className="brand-logo" src="/favicon.svg" alt="" width="36" height="36" /><span>Target<span className="brand-accent">Bud</span></span></a>;
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [productsOpen, setProductsOpen] = useState(false);
  const closeMenu = () => { setMenuOpen(false); setProductsOpen(false); };
  return <header className="header">
    <Brand />
    <button className="menu" type="button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? "×" : "☰"}</button>
    <nav className={menuOpen ? "nav-open" : ""} aria-label="Main navigation">
      <div className="nav-products">
        <button className="nav-product-trigger" type="button" aria-expanded={productsOpen} onClick={() => setProductsOpen(value => !value)}>Products <span aria-hidden="true">⌄</span></button>
        {productsOpen && <div className="nav-product-menu">
          <div className="nav-product-group"><small>SEO WORKSPACE</small><strong>Research, audit and improve</strong><p>Site Audit · Domain Overview · Keywords · Rank Tracking · Competitors · Backlinks</p><a href="https://insights.targetbud.com/" onClick={closeMenu}>Explore SEO workspace <span>↗</span></a></div>
          <div className="nav-product-group"><small>WEBSITE BUILDER</small><strong>Build your online presence</strong><p>Create and manage a business website with SiteForge.</p><a href="https://site.targetbud.com/" onClick={closeMenu}>Open SiteForge <span>↗</span></a></div>
          <div className="nav-product-group"><small>FREE TOOLS</small><strong>Quick marketing utilities</strong><p>Social captions, hashtags and marketing ROI calculations.</p><a href="/tools" onClick={closeMenu}>Browse free tools <span>↗</span></a></div>
        </div>}
      </div>
      <a href="/#tools" onClick={closeMenu}>Tools</a>
      <a href="/#features" onClick={closeMenu}>Features</a>
      <a href="/tools" onClick={closeMenu}>Free tools</a>
    </nav>
    <a className="nav-cta" href="https://insights.targetbud.com/">Open SEO Workspace <span>↗</span></a>
  </header>;
}

function Footer() {
  return <footer className="footer">
    <div className="footer-main">
      <div className="footer-brand"><Brand /><p>Practical SEO tools to understand, improve and grow your search visibility.</p></div>
      <div><b>Product</b><a href="/#analyze">SEO Analyzer</a><a href="/tools">Free tools</a></div>
      <div><b>Legal</b><a href="/privacy-policy">Privacy policy</a><a href="/terms">Terms of service</a><a href="/disclaimer">Disclaimer</a><a href="/cookie-policy">Cookie policy</a></div>
      <div><b>Contact</b><a href="mailto:hello@targetbud.com">hello@targetbud.com</a></div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} TargetBud. All rights reserved.</span><span>Make search work harder for your business.</span></div>
  </footer>;
}

function ToolCard({ tool }) {
  const [name, category, description, icon, status, url] = tool;
  return <article className="tool-card">
    <div className="tool-card-top"><span className="tool-icon" aria-hidden="true">{icon}</span><span className={"tool-status " + (url ? "status-live" : "status-soon")}>{status}</span></div>
    <span className="tool-category">{category}</span>
    <h3>{name}</h3>
    <p>{description}</p>
    {url ? <a className="card-link" href={url} {...(url.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}>Open tool <span>↗</span></a> : <span className="card-coming">In the roadmap</span>}
  </article>;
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
      if (!["http:", "https:"].includes(target.protocol)) throw new Error("Enter a website using HTTP or HTTPS.");
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: target.toString() })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "The website could not be analyzed. Please try again.");
      setAnalysisResult(payload);
    } catch (error) {
      setAnalysisError(error.message || "The website could not be analyzed. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };
  const capabilities = [
    ["◎", "Site audit", "Find technical and on-page issues that can affect how search engines understand your website."],
    ["⌕", "Keyword research", "Discover search terms and content opportunities relevant to your audience."],
    ["◉", "Competitor research", "Review competing websites and identify opportunities to strengthen your search strategy."],
    ["↗", "Rank tracking", "Keep an eye on keyword positions and visibility trends over time."],
    ["⛓", "Backlink analysis", "Understand referring domains and the links pointing to your website."],
    ["✳", "On-page SEO", "Review page elements and get practical recommendations for improvement."]
  ];
  return <main className="tb-sem-home">
    <section className="tb-sem-hero">
      <div className="tb-sem-hero-copy">
        <span className="tb-sem-eyebrow"><i/> THE SEO WORKSPACE FOR GROWING BUSINESSES</span>
        <h1>Grow your search visibility. <em>Own your next move.</em></h1>
        <p>Audit your website, uncover search opportunities and understand what to improve — with practical SEO tools in one workspace.</p>
        <form className="tb-domain-analyze" id="analyze" onSubmit={handleAnalyze} aria-busy={isAnalyzing}>
          <label htmlFor="tb-domain-input">Enter your website domain</label>
          <div className="tb-domain-analyze-row"><input id="tb-domain-input" type="text" inputMode="url" autoComplete="url" placeholder="example.com" value={submittedDomain} onChange={event => { setSubmittedDomain(event.target.value); setAnalysisError(""); setAnalysisResult(null); }} required /><button className="button button-primary" type="submit" disabled={isAnalyzing}>{isAnalyzing ? "Analyzing…" : "Analyze"} <span>↗</span></button></div>
          {isAnalyzing && <p className="tb-analysis-status" role="status">Fetching the page and checking its on-page SEO signals…</p>}
          {analysisError && <div className="tb-analysis-error" role="alert">{analysisError}</div>}
          {analysisResult && <section className="tb-analysis-results" aria-live="polite" aria-label="SEO analysis results">
            <div className="tb-analysis-results-head"><div><strong>Page SEO checks</strong><span>{analysisResult.url}</span></div><span>{analysisResult.checks.filter(check => check.status === "good").length} of {analysisResult.checks.length} checks passed</span></div>
            <div className="tb-analysis-page-details"><div><small>HTTP status</small><b>{analysisResult.page.status}</b></div><div><small>H1 headings</small><b>{analysisResult.page.h1Count}</b></div><div><small>Images</small><b>{analysisResult.page.imageCount}</b></div><div><small>Images missing alt</small><b>{analysisResult.page.imagesWithoutAlt}</b></div></div>
            <ul className="tb-analysis-checks">{analysisResult.checks.map(check => <li key={check.issueKey}><span className={"tb-check-dot tb-check-" + check.status} aria-hidden="true"/><div><strong>{check.name}</strong><small>{check.detail}</small></div><b>{check.status === "good" ? "Passed" : check.status === "bad" ? "Issue" : "Review"}</b></li>)}</ul>
            <small className="tb-analysis-disclaimer">This is a single-page diagnostic based on the HTML returned to the crawler, not a Google ranking score or a full-site crawl.</small>
          </section>}
        </form>
        <div className="tb-sem-actions"><a className="button button-quiet" href="#features">Explore features <span>↓</span></a></div>
        <div className="tb-sem-proof"><span>✓ Practical SEO insights</span><span>✓ Clear recommendations</span><span>✓ Free tools to get started</span></div>
      </div>
      <div className="tb-sem-visual" aria-label="Illustration of an SEO analytics dashboard">
        <div className="tb-sem-window">
          <div className="tb-sem-window-top"><span/><span/><span/><b>TargetBud · SEO Overview</b><small>WORKSPACE PREVIEW</small></div>
          <div className="tb-sem-window-body">
            <div className="tb-sem-window-title"><div><small>WEBSITE PERFORMANCE</small><strong>Your SEO, at a glance.</strong></div><span>SEO OVERVIEW</span></div>
            <div className="tb-sem-metrics"><div><small>Site health</small><b>Audit</b><i>Find issues</i></div><div><small>Keywords</small><b>Research</b><i>Find demand</i></div><div><small>Visibility</small><b>Track</b><i>Measure change</i></div></div>
            <div className="tb-sem-chart"><div><span>Search visibility</span><b>Understand performance trends</b></div><svg viewBox="0 0 520 120" role="img" aria-label="Illustrative upward trend line"><path d="M0 96 C45 88 55 78 90 84 S145 68 180 72 S230 55 260 61 S315 37 350 48 S405 20 440 30 S485 12 520 8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/><path d="M0 96 C45 88 55 78 90 84 S145 68 180 72 S230 55 260 61 S315 37 350 48 S405 20 440 30 S485 12 520 8 L520 120 L0 120Z" fill="currentColor" opacity=".08"/></svg><small>Illustrative dashboard preview · not live performance data</small></div>
          </div>
        </div>
        <div className="tb-sem-float"><b>One workspace.</b><span>Clearer SEO decisions.</span></div>
      </div>
    </section>
    <section className="tb-sem-trust"><span>BUILT FOR THE WORK THAT MOVES SEARCH PERFORMANCE</span><div><b>Audit</b><i/> <b>Research</b><i/> <b>Analyze</b><i/> <b>Improve</b><i/> <b>Track</b></div></section>
    <section className="tb-home-tools" id="tools">
      <div className="tb-home-tools-head"><div><span className="section-kicker">START WITH THE ESSENTIALS</span><h2>Three tools. <em>Clear next steps.</em></h2></div><p>Start with a website audit, then explore keyword positions and backlinks from one SEO workspace.</p></div>
      <div className="tb-home-tools-grid">
        <article className="tb-home-tool-card"><span className="tb-home-tool-icon">◎</span><small>TECHNICAL SEO</small><h3>Site Audit</h3><p>Check page SEO, crawlability signals, sitemap discovery and sampled internal links. Run a deeper crawl when your quota is available.</p><a href="https://seo.targetbud.com/#seo-site-audit">Open Site Audit <b>↗</b></a></article>
        <article className="tb-home-tool-card"><span className="tb-home-tool-icon">⌕</span><small>SEARCH PERFORMANCE</small><h3>Keyword Tracking</h3><p>Set up keyword position tracking and review available ranking history. Search-volume and ranking data depend on a configured provider.</p><a href="https://seo.targetbud.com/?tool=position#seo-suite">Open Keyword Tracking <b>↗</b></a></article>
        <article className="tb-home-tool-card"><span className="tb-home-tool-icon">⛓</span><small>OFF-PAGE SEO</small><h3>Backlinks</h3><p>Explore backlink and referring-domain monitoring. Provider-backed link metrics appear only when a supported data source is configured.</p><a href="https://seo.targetbud.com/?tool=backlinks#seo-suite">Open Backlink Analysis <b>↗</b></a></article>
      </div>
      <p className="tb-home-tools-note">Data transparency: TargetBud does not invent keyword volumes, ranking positions or backlink counts when provider data is unavailable.</p>
    </section>
    <section className="tb-sem-features" id="features">
      <div className="tb-sem-section-head"><div><span className="section-kicker">ONE SEO TOOLKIT</span><h2>Everything you need to<br/><em>make smarter SEO moves.</em></h2></div><p>Bring the essential parts of search optimization together. Start with a clear view of your website, then focus on the opportunities that matter.</p></div>
      <div className="tb-sem-feature-grid">{capabilities.map(([icon,title,desc])=><article key={title}><span>{icon}</span><h3>{title}</h3><p>{desc}</p><a href="/#analyze">Explore in SEO Analyzer <b>↗</b></a></article>)}</div>
    </section>
    <section className="tb-sem-workflow"><div><span className="section-kicker">FROM INSIGHT TO ACTION</span><h2>Know what to fix.<br/><em>Know what to do next.</em></h2><p>Turn website checks and search insights into a focused plan. TargetBud helps make SEO easier to understand, so you can spend less time guessing and more time improving.</p><a className="button button-primary" href="/#analyze">Start with SEO Analyzer <span>↗</span></a></div><div className="tb-sem-steps"><article><b>01</b><div><h3>Analyze</h3><p>Review your website and understand its current SEO foundations.</p></div></article><article><b>02</b><div><h3>Discover</h3><p>Explore keywords, competitors and opportunities for growth.</p></div></article><article><b>03</b><div><h3>Improve</h3><p>Prioritize changes and monitor progress over time.</p></div></article></div></section>
    <section className="tb-sem-bottom"><span className="section-kicker">MAKE YOUR NEXT MOVE COUNT</span><h2>Better SEO starts with<br/><em>a clearer picture.</em></h2><p>Explore the TargetBud SEO workspace and take the next step with confidence.</p><a className="button button-primary" href="/#analyze">Open TargetBud SEO <span>↗</span></a></section>
  </main>;
}

function BrowserMcpPage() {
  const [copied, setCopied] = useState(false);
  const copyEndpoint = async () => {
    try {
      await navigator.clipboard.writeText(BROWSER_MCP);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };
  return <main className="inner-page browser-mcp-page">
    <div className="section-kicker">TARGETBUD BROWSER MCP · PUBLIC PREVIEW</div>
    <h1>Give your AI assistant<br /><em>a browser to work with.</em></h1>
    <p className="inner-lead">TargetBud Browser MCP connects compatible AI clients to a controlled browser session, so they can open public websites, inspect page content and perform supported interactions.</p>
    <section className="mcp-endpoint-card">
      <div><span className="mcp-label">REMOTE MCP ENDPOINT</span><code>{BROWSER_MCP}</code></div>
      <button className="button button-primary mcp-copy-button" type="button" onClick={copyEndpoint}>{copied ? "Endpoint copied" : "Copy endpoint"} <span aria-hidden="true">{copied ? "✓" : "↗"}</span></button>
    </section>
    <div className="mcp-feature-grid">
      <article><span>01</span><h2>Browse public pages</h2><p>Navigate to public HTTP and HTTPS websites and inspect their visible content.</p></article>
      <article><span>02</span><h2>Understand page structure</h2><p>Capture page snapshots and screenshots to help an AI assistant reason about what is on screen.</p></article>
      <article><span>03</span><h2>Interact within limits</h2><p>Use supported click, fill and keyboard actions on permitted public pages.</p></article>
    </div>
    <section className="mcp-safety">
      <h2>Built with clear safety boundaries.</h2>
      <p>Public Preview is intended for public website research and QA. It blocks private or local network destinations and sensitive workflows. It does not support logging in, entering sensitive credentials, making payments, publishing content, sending messages or deleting data. Availability is subject to service quotas and fair-use limits.</p>
      <a className="inline-link" href="/contact">Questions about connecting? Contact us <span>→</span></a>
    </section>
    <a className="mcp-back-link" href="/">← Back to TargetBud</a>
  </main>;
}

function Tools() {
  const liveTools = tools.filter(tool => tool[4] === "Available now");
  return <main className="inner-page">
    <div className="section-kicker">TARGETBUD FREE TOOLS</div>
    <h1>Practical tools for<br/><em>better marketing.</em></h1>
    <p className="inner-lead">Start with a task and use a focused tool to take the next step.</p>
    <div className="tools-grid">{liveTools.map(tool => <ToolCard key={tool[0]} tool={tool}/>)}</div>
  </main>;
}

function Blog() {
  return <main className="inner-page"><div className="section-kicker">THE TARGETBUD JOURNAL</div><h1>Learn what helps<br /><em>you grow.</em></h1><p className="inner-lead">Practical guides about SEO, websites and digital marketing.</p>{posts.map((post, index) => <article className="blog-row" key={post[1]}><span>0{index + 1} · {post[0]} · {post[3]}</span><h2>{post[1]}</h2><p>{post[2]}</p></article>)}</main>;
}

const legal = {
  about: ["ABOUT TARGETBUD", "Digital marketing, made more accessible.", "TargetBud brings practical digital marketing tools together in one place. Our goal is to make useful workflows easier to discover and use, whether you're improving a website, learning SEO or building your online presence.", [["Our approach", "We focus on clear, useful tools that help people understand a task and take the next step. We introduce products progressively and improve them based on real use."], ["Free to use", "TargetBud tools are free to use for now. We aim to keep the experience accessible while growing a sustainable platform."], ["A growing platform", "SEO Analyzer is our first product. More digital marketing tools will be added over time, each with a clear purpose and a direct path to its workspace."]]],
  "privacy-policy": ["LEGAL", "Privacy policy.", "This policy explains how TargetBud may handle information when you visit our website or use its tools.", [["Information you provide", "If you contact us or create an account in a tool, we may process details you submit, such as your email address and message."], ["Usage and technical information", "Hosting and security services may process basic browser, device, request and diagnostic data to operate and protect the service."], ["Cookies and advertising", "TargetBud may use cookies for essential operation, preferences, measurement and, if enabled, advertising. Google and other advertising providers may use cookies subject to their policies and applicable consent choices."], ["Third-party services", "Individual tools may connect to services such as Google Search Console or other data providers when you choose to enable them. Their own privacy terms apply."], ["Your choices", "Contact hello@targetbud.com with privacy questions or requests."]]],
  terms: ["LEGAL", "Terms of service.", "By using TargetBud, you agree to use the website and tools responsibly and lawfully.", [["Use of tools", "TargetBud provides digital marketing utilities and information for general assistance. You are responsible for reviewing results and deciding what actions to take."], ["No guarantees", "SEO metrics and recommendations are informational. We do not guarantee rankings, traffic, revenue or business outcomes."], ["Acceptable use", "Do not violate laws, disrupt systems, attempt unauthorized access, overload endpoints or scan websites without appropriate authorization."], ["Availability", "Features may change or be temporarily unavailable. Some integrations depend on external providers and may require separate accounts or credentials."], ["Contact", "Questions: hello@targetbud.com"]]],
  disclaimer: ["LEGAL", "Important disclaimer.", "TargetBud provides digital marketing tools and educational information for general informational purposes.", [["SEO results", "An audit score is a checklist-based diagnostic, not a Google ranking score. Recommendations do not guarantee improved rankings or traffic."], ["Third-party data", "Keyword volumes, backlink metrics, competitor estimates and search results may be supplied by third parties and may be incomplete."], ["Your responsibility", "Review recommendations before making website changes. You are responsible for your content, website, permissions and business decisions."]]],
  "cookie-policy": ["LEGAL", "Cookie policy.", "This page describes how cookies and similar technologies may be used on TargetBud.", [["Essential technologies", "Some cookies or storage may be needed for security, preferences, account sessions and basic functionality."], ["Analytics", "If enabled, analytics tools may use cookies to understand site usage and improve the experience."], ["Advertising", "If AdSense is enabled, Google and partners may use cookies to serve or measure advertising, subject to consent requirements and user settings."], ["Managing choices", "Manage cookies through browser settings. Where required, TargetBud will provide consent controls for non-essential technologies."], ["Updates", "Questions: hello@targetbud.com"]]]
};

function ContentPage({ type }) {
  let data = legal[type];
  if (type === "contact") data = ["GET IN TOUCH", "We'd love to hear from you.", "Questions, feedback or a tool idea? Reach out and tell us how we can improve TargetBud.", [["Email", "hello@targetbud.com"], ["Product feedback", "Tell us which tool you were using, what you expected and what happened."]]];
  const title = data[1];
  return <main className="inner-page"><div className="section-kicker">{data[0]}</div><h1>{title}</h1><p className="inner-lead">{data[2]}</p>{type === "contact" && <a className="button button-primary contact-button" href="mailto:hello@targetbud.com?subject=TargetBud%20enquiry">Email hello@targetbud.com ↗</a>}{data[3].map(section => <section className="prose-block" key={section[0]}><h2>{section[0]}</h2><p>{section[1]}</p></section>)}</main>;
}

export default function TargetBudHome() {
  useEffect(() => { trackPageView(); }, []);
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  let page;
  if (path === "/") page = <Home />;
  else if (path === "/tools") page = <Tools />;
  else if (path === "/tools/social-caption-generator" || path === "/tools/marketing-roi-calculator") page = <QuickMarketingTools />;
  else if (["/privacy-policy", "/terms", "/disclaimer", "/cookie-policy"].includes(path)) page = <ContentPage type={path.slice(1)} />;
  else if (path === "/blog" || path === "/about" || path === "/contact" || path === "/browser-mcp") {
    window.location.replace("/");
    page = <Home />;
  } else page = <Home />;
  return <div className="site-shell"><Header />{page}<Footer /></div>;
}


