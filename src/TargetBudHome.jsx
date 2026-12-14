import React, { useEffect, useState } from "react";
import { trackPageView } from "./src/targetbud-analytics.js";
import "./targetbud-home.css";
import "./targetbud-home-completion.css";
import QuickMarketingTools from "./src/QuickMarketingTools.jsx";

const SEO = "https://seo.targetbud.com/";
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
  const closeMenu = () => setMenuOpen(false);
  return <header className="header">
    <Brand />
    <button className="menu" type="button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? "×" : "☰"}</button>
    <nav className={menuOpen ? "nav-open" : ""} aria-label="Main navigation">
      <a href="/" onClick={closeMenu}>Home</a>
      <a href="/tools" onClick={closeMenu}>Tools</a>
      <a href="/blog" onClick={closeMenu}>Guides</a>
      <a href="/about" onClick={closeMenu}>About</a>
      <a href="/contact" onClick={closeMenu}>Contact</a>
      <a className="nav-mobile-cta" href="/tools" onClick={closeMenu}>Explore tools <span>↗</span></a>
    </nav>
    <a className="nav-cta" href="/tools">Explore tools <span>↗</span></a>
  </header>;
}

function Footer() {
  return <footer className="footer">
    <div className="footer-main">
      <div className="footer-brand"><Brand /><p>Practical tools to build your website, improve visibility and grow online.</p></div>
      <div><b>Explore</b><a href="/tools">All tools</a><a href="https://site.targetbud.com/" target="_blank" rel="noreferrer">SiteForge website builder</a><a href="/browser-mcp">Browser MCP preview</a><a href="/blog">Guides & insights</a><a href="/about">About TargetBud</a></div>
      <div><b>Get in touch</b><a href="/contact">Contact</a><a href="mailto:hello@targetbud.com">hello@targetbud.com</a></div>
      <div><b>Legal</b><a href="/privacy-policy">Privacy policy</a><a href="/terms">Terms of service</a><a href="/disclaimer">Disclaimer</a><a href="/cookie-policy">Cookie policy</a></div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} TargetBud. All rights reserved.</span><span>Built for practical, sustainable digital growth.</span></div>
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
  return <>
    <main>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> DIGITAL MARKETING, MADE PRACTICAL</div>
          <h1>Make your next<br /><em>growth move</em><br />with clarity.</h1>
          <p className="hero-lead">Free, practical tools and clear guidance for the work behind a stronger online presence. Start with the task in front of you, then take the next useful step.</p>
          <div className="hero-actions">
            <a className="button button-primary" href="/tools">Explore free tools <span aria-hidden="true">↗</span></a>
            <a className="button button-quiet" href={SITEFORGE} target="_blank" rel="noreferrer">Build a website <span aria-hidden="true">↗</span></a>
          </div>
          <div className="hero-proof"><span>✓ No subscription required</span><i aria-hidden="true" /> <span>✓ Clear limits and practical guidance</span></div>
        </div>
        <div className="hero-art" aria-label="Illustration of available TargetBud tools">
          <div className="art-glow" aria-hidden="true" />
          <div className="art-orbit orbit-one" aria-hidden="true" /><div className="art-orbit orbit-two" aria-hidden="true" />
          <div className="dashboard-card">
            <div className="dashboard-top"><img className="dashboard-logo" src="/favicon.svg" alt="" width="26" height="26" /><span>YOUR MARKETING TOOLKIT</span><span className="dashboard-menu" aria-hidden="true">•••</span></div>
            <div className="dashboard-heading"><small>START WITH ONE CLEAR TASK</small><strong>Understand what<br /><em>to do next.</em></strong></div>
            <div className="dashboard-tools">
              <div><b aria-hidden="true">◎</b><span>Website SEO</span><i>Open tool</i></div>
              <div><b aria-hidden="true">✳</b><span>Social captions</span><i>Available</i></div>
              <div><b aria-hidden="true">↗</b><span>Campaign results</span><i>Calculate</i></div>
            </div>
            <div className="dashboard-foot"><span className="pulse-dot" /> SIMPLE, USEFUL, FREE TO START</div>
          </div>
          <div className="floating-note"><span className="floating-icon" aria-hidden="true">✓</span><span><b>Start with a real task</b><small>Choose a tool and explore</small></span><span className="floating-arrow" aria-hidden="true">↗</span></div>
          <div className="art-caption">Tools for the work you do</div>
        </div>
        <div className="hero-bottom-line"><span>TOOLS TO HELP YOU MOVE FORWARD</span><span>01 · EXPLORE&nbsp;&nbsp; 02 · UNDERSTAND&nbsp;&nbsp; 03 · IMPROVE</span></div>
      </section>

      <section className="section intro-section">
        <div className="section-kicker">A BETTER PLACE TO BEGIN</div>
        <div className="intro-grid"><h2>Good marketing<br />starts with <em>clarity.</em></h2><div><p>SEO, content, social and paid campaigns work best when you can see how they connect. TargetBud brings approachable tools together so you can focus on one practical decision at a time.</p><p>Every available tool explains what it does, what its results mean and where its limits are.</p><a className="inline-link" href="/about">Get to know TargetBud <span aria-hidden="true">→</span></a></div></div>
      </section>

      <section className="section tools-section" id="tools">
        <div className="section-heading"><div><div className="section-kicker">THE TARGETBUD TOOLKIT</div><h2>Start with a tool<br />built for <em>your task.</em></h2></div><a className="inline-link" href="/tools">Explore all tools <span aria-hidden="true">↗</span></a></div>
        <div className="tools-grid">{tools.slice(0, 7).map(tool => <ToolCard key={tool[0]} tool={tool} />)}</div>
        <div className="tools-note"><span className="note-check" aria-hidden="true">i</span><p>Available tools are labelled clearly. Some SEO research and tracking features depend on workspace access or configured data providers; availability is labelled honestly, so visitors can tell what is ready and what is still being developed.</p></div>
      </section>

      <section className="section platform-section" aria-labelledby="platform-title">
        <div className="section-heading">
          <div><div className="section-kicker">ONE CONNECTED TOOLKIT</div><h2 id="platform-title">Build. Improve.<br /><em>Work smarter.</em></h2></div>
          <p className="platform-intro">Start with the product that matches your next task. TargetBud brings website creation, search visibility and AI-assisted browser workflows under one roof.</p>
        </div>
        <div className="platform-grid">
          <article className="platform-card platform-card-primary">
            <div className="platform-card-top"><span className="platform-icon">↗</span><span className="platform-pill">Website builder</span></div>
            <h3>Create your website with SiteForge.</h3>
            <p>Turn an idea into a responsive website with an AI-assisted building workflow. Shape the pages, refine the content and keep improving your site.</p>
            <a className="platform-link" href={SITEFORGE} target="_blank" rel="noreferrer">Explore SiteForge <span>↗</span></a>
          </article>
          <article className="platform-card">
            <div className="platform-card-top"><span className="platform-icon">◎</span><span className="platform-pill">SEO workspace</span></div>
            <h3>Understand how your website is performing.</h3>
            <p>Review on-page elements and technical signals, understand the findings and identify practical improvements.</p>
            <a className="platform-link" href={SEO} target="_blank" rel="noreferrer">Open SEO Analyzer <span>↗</span></a>
          </article>
          <article className="platform-card">
            <div className="platform-card-top"><span className="platform-icon">⌘</span><span className="platform-pill platform-pill-preview">Public Preview</span></div>
            <h3>Connect AI assistants to browser workflows.</h3>
            <p>TargetBud Browser MCP lets compatible AI clients navigate public websites, inspect pages and interact with supported page elements within defined safety limits.</p>
            <a className="platform-link" href="/browser-mcp">Explore Browser MCP <span>→</span></a>
          </article>
        </div>
        <p className="platform-footnote">Browser MCP is in Public Preview. It is designed for public websites and does not support sign-in, payments, publishing, sending or deletion actions.</p>
      </section>

      <section className="section infographic-section" aria-labelledby="marketing-map-title">
        <div className="infographic-intro"><div className="section-kicker">A PRACTICAL FIELD GUIDE</div><h2 id="marketing-map-title">See how the pieces fit together.</h2><p>Use these simple diagrams to understand common marketing workflows. They are educational guides, not performance data or predictions.</p></div>
        <div className="diagram-grid">
          <article className="diagram-card diagram-card-wide">
            <div className="diagram-card-head"><div><h3>Digital marketing ecosystem</h3><p>Different channels can support the same customer journey.</p></div><span className="diagram-tag">Educational overview</span></div>
            <ol className="flow-list" aria-label="SEO leads to content, social media, email and paid advertising"><li>SEO</li><span className="flow-arrow" aria-hidden="true">→</span><li>Content</li><span className="flow-arrow" aria-hidden="true">→</span><li>Social media</li><span className="flow-arrow" aria-hidden="true">→</span><li>Email</li><span className="flow-arrow" aria-hidden="true">→</span><li>Paid advertising</li></ol>
          </article>
          <article className="diagram-card">
            <div className="diagram-card-head"><div><h3>Marketing funnel</h3><p>A common path from discovery to a lasting customer relationship.</p></div><span className="diagram-tag">Educational model</span></div>
            <div className="funnel-list" role="list"><div className="funnel-stage" role="listitem"><span>Awareness</span><small>People discover you</small></div><div className="funnel-stage" role="listitem"><span>Visitors</span><small>They explore</small></div><div className="funnel-stage" role="listitem"><span>Leads</span><small>They show interest</small></div><div className="funnel-stage" role="listitem"><span>Conversions</span><small>They take action</small></div><div className="funnel-stage" role="listitem"><span>Customers</span><small>They come back</small></div></div>
          </article>
          <article className="diagram-card">
            <div className="diagram-card-head"><div><h3>Five areas of SEO health</h3><p>A useful way to group checks in a site review.</p></div><span className="diagram-tag">No score shown</span></div>
            <div className="health-list" aria-label="Technical SEO, on-page SEO, content, links and performance"><span><b/>Technical SEO</span><span><b/>On-page SEO</span><span><b/>Content</span><span><b/>Links</span><span><b/>Performance</span></div>
          </article>
          <article className="diagram-card">
            <div className="diagram-card-head"><div><h3>Keyword topic cluster</h3><p>Group related questions around one clear subject.</p></div><span className="diagram-tag">Illustrative example</span></div>
            <div className="keyword-map" aria-label="Illustrative coffee topic with related guide, brewing and equipment topics"><span className="keyword-main">coffee</span><div className="keyword-cluster"><span>brewing guides</span><span>coffee grinders</span><span>bean storage</span><span>roast types</span></div></div>
            <small className="diagram-disclaimer">Example topics only; no search-volume or ranking data is shown.</small>
          </article>
          <article className="diagram-card diagram-card-wide">
            <div className="diagram-card-head"><div><h3>Campaign workflow</h3><p>Measure results, then use what you learn to guide the next cycle.</p></div><span className="diagram-tag">Repeatable process</span></div>
            <ol className="workflow-list" aria-label="Research, strategy, creation, publishing, measurement and optimization"><li>Research</li><span className="flow-arrow" aria-hidden="true">→</span><li>Strategy</li><span className="flow-arrow" aria-hidden="true">→</span><li>Creation</li><span className="flow-arrow" aria-hidden="true">→</span><li>Publishing</li><span className="flow-arrow" aria-hidden="true">→</span><li>Measurement</li><span className="flow-arrow" aria-hidden="true">→</span><li>Optimization</li></ol>
          </article>
          <article className="diagram-card">
            <div className="diagram-card-head"><div><h3>Marketing ROI</h3><p>Connect the campaign cost to the revenue you attribute to it.</p></div><span className="diagram-tag">Formula guide</span></div>
            <div className="roi-flow" aria-label="Advertising spend, clicks, conversions, revenue and return on investment"><div>Ad spend<small>Campaign cost</small></div><div>Clicks<small>Visits from ads</small></div><div>Conversions<small>Desired actions</small></div><div>Revenue<small>Attributed sales</small></div><div>ROI<small>(Revenue − spend) ÷ spend</small></div></div>
            <small className="diagram-disclaimer">The calculator's ROI excludes product costs, agency fees, taxes and other operating costs.</small>
          </article>
          <article className="diagram-card">
            <div className="diagram-card-head"><div><h3>SEO audit report</h3><p>Findings show what passed and what needs a closer look.</p></div><span className="diagram-tag">Status key</span></div>
            <div className="audit-legend" aria-label="Audit statuses: passed, review and missing"><div><b><i/>Passed</b></div><div><b><i/>Review</b></div><div><b><i/>Missing</b></div></div>
            <small className="diagram-disclaimer">This is an explanatory status key. It contains no simulated audit results.</small>
          </article>
        </div>
      </section>

      <section className="section featured-section">
        <div className="featured-panel">
          <div className="featured-copy"><div className="section-kicker">START WITH SEO</div><span className="available-label"><i /> AVAILABLE NOW · FREE TO USE</span><h2>Know what your<br />website <em>shows.</em></h2><p>Review on-page elements and technical signals returned by a basic web crawler. Get plain-language findings and recommendations for your next review.</p><ul><li>Check titles, descriptions and headings</li><li>Review core technical signals</li><li>See what was checked and what was unavailable</li></ul><a className="button button-light" href={SEO} target="_blank" rel="noreferrer">Open SEO Analyzer <span aria-hidden="true">↗</span></a></div>
          <div className="featured-visual"><div className="audit-window"><div className="audit-window-bar"><span /><span /><span /><small>SEO ANALYZER · REPORT GUIDE</small></div><div className="audit-window-body"><div className="audit-label">REVIEW YOUR FINDINGS</div><div className="audit-title">Clear checks.<br />Useful next steps.</div><div className="audit-row"><b>01</b><span>On-page elements</span><i>Review</i></div><div className="audit-row"><b>02</b><span>Technical signals</span><i>Review</i></div><div className="audit-row"><b>03</b><span>Recommendations</span><i>Read</i></div><div className="audit-window-foot">BASED ON THE CHECKS THAT RAN</div></div></div><div className="visual-sticker">YOUR<br />SITE <span aria-hidden="true">↗</span></div></div>
        </div>
      </section>

      <section className="section process-section">
        <div className="section-kicker">SIMPLE BY DESIGN</div><h2>Turn one question<br />into a <em>next step.</em></h2>
        <div className="process-grid"><article><span>01</span><h3>Choose your task</h3><p>Pick the tool that matches the question you are trying to answer.</p></article><article><span>02</span><h3>Understand the result</h3><p>Review what the tool checked, where its information came from and what it could not check.</p></article><article><span>03</span><h3>Decide what to do</h3><p>Use the findings as practical guidance and verify important changes on your own site.</p></article></div>
      </section>

      <section className="section journal-section">
        <div className="section-heading"><div><div className="section-kicker">LEARN AS YOU GROW</div><h2>Guides for your<br /><em>next decision.</em></h2></div><a className="inline-link" href="/blog">Browse guides <span aria-hidden="true">↗</span></a></div>
        <div className="journal-grid">{posts.map((post, index) => <a className="journal-card" href="/blog" key={post[1]}><div className="journal-number">0{index + 1}</div><div className="journal-content"><span>{post[0]} · {post[3]}</span><h3>{post[1]}</h3><p>{post[2]}</p><b>Read guide <i aria-hidden="true">↗</i></b></div></a>)}</div>
      </section>

      <section className="closing-cta"><div><div className="section-kicker">READY WHEN YOU ARE</div><h2>Start with a free tool.<br /><em>Take the next step.</em></h2><p>Choose a practical task, see what you learn and build from there.</p></div><a className="button button-dark" href="/tools">Explore TargetBud <span aria-hidden="true">↗</span></a><div className="cta-decoration" aria-hidden="true">T</div></section>
    </main>
  </>;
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
  const [filter, setFilter] = useState("All");
  const categories = ["All", "SEO", "Content", "Social", "Analytics", "Marketing"];
  const filtered = tools.filter(tool => filter === "All" || tool[1] === filter);
  return <main className="inner-page"><div className="section-kicker">THE TARGETBUD TOOLKIT</div><h1>Free tools for<br /><em>digital growth.</em></h1><p className="inner-lead">Explore the tools available today and see what's being developed next. Each available tool takes you directly to its workspace.</p><div className="filter-row" aria-label="Filter tools">{categories.map(category => <button type="button" key={category} className={filter === category ? "filter-active" : ""} onClick={() => setFilter(category)}>{category}</button>)}</div><div className="tools-grid">{filtered.map(tool => <ToolCard key={tool[0]} tool={tool} />)}</div><p className="tools-note-text">Tools marked “Inside SEO Analyzer” open the SEO workspace. Future standalone tools will receive their own links when released.</p></main>;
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
  else if (path === "/blog") page = <Blog />;
  else if (path === "/browser-mcp") page = <BrowserMcpPage />;
  else if (path === "/tools/social-caption-generator" || path === "/tools/marketing-roi-calculator") page = <QuickMarketingTools />;
  else page = <ContentPage type={Object.prototype.hasOwnProperty.call(legal, path.slice(1)) || path === "/contact" ? path.slice(1) : "about"} />;
  return <div className="site-shell"><Header />{page}<Footer /></div>;
}


