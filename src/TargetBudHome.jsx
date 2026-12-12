import React, { useState } from "react";
import "./targetbud-home.css";
import QuickMarketingTools from "./src/QuickMarketingTools.jsx";

const SEO = "https://seo.targetbud.com/";
const tools = [
  ["SEO Analyzer", "SEO", "Audit your pages, find technical issues and get a clear list of improvements.", "⌕", "Available now", SEO],
  ["Keyword Research", "SEO", "Explore keyword ideas and understand what people are searching for.", "⌗", "Inside SEO Analyzer", SEO],
  ["Competitor Analysis", "SEO", "Compare search visibility and uncover opportunities to improve.", "◎", "Inside SEO Analyzer", SEO],
  ["Backlink Explorer", "SEO", "Review backlink and referring-domain insights where data is available.", "↗", "Inside SEO Analyzer", SEO],
  ["Rank Tracking", "SEO", "Monitor tracked keywords and review search-result history where enabled.", "⌁", "Inside SEO Analyzer", SEO],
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
      <div className="footer-brand"><Brand /><p>Practical digital marketing tools to help you build visibility and grow online.</p></div>
      <div><b>Explore</b><a href="/tools">All tools</a><a href="/blog">Guides & insights</a><a href="/about">About TargetBud</a></div>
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
          <h1>Make your next<br /><em>growth move</em><br />with confidence.</h1>
          <p className="hero-lead">Useful digital marketing tools, clear insights and practical guidance — gathered in one place to help you grow your online presence.</p>
          <div className="hero-actions">
            <a className="button button-primary" href="/tools">Explore free tools <span>↗</span></a>
            <a className="button button-quiet" href={SEO} target="_blank" rel="noreferrer">Try SEO Analyzer <span>→</span></a>
          </div>
          <div className="hero-proof"><span>✓ No subscription required</span><i /> <span>✓ Practical, easy-to-use tools</span></div>
        </div>
        <div className="hero-art" aria-label="Illustration of the TargetBud digital marketing toolkit">
          <div className="art-glow" />
          <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
          <div className="dashboard-card">
            <div className="dashboard-top"><img className="dashboard-logo" src="/favicon.svg" alt="" width="26" height="26" /><span>YOUR GROWTH WORKSPACE</span><span className="dashboard-menu">•••</span></div>
            <div className="dashboard-heading"><small>START WITH THE BASICS</small><strong>Build a stronger<br /><em>online presence.</em></strong></div>
            <div className="dashboard-tools">
              <div><b>⌕</b><span>Website SEO</span><i>↗</i></div>
              <div><b>⌗</b><span>Keyword ideas</span><i>↗</i></div>
              <div><b>◎</b><span>Competitor insights</span><i>↗</i></div>
            </div>
            <div className="dashboard-foot"><span className="pulse-dot" /> ONE STEP AT A TIME</div>
          </div>
          <div className="floating-note"><span className="floating-icon">✳</span><span><b>Start with SEO</b><small>Explore your website health</small></span><span className="floating-arrow">↗</span></div>
          <div className="art-caption">A clearer path to digital growth</div>
        </div>
        <div className="hero-bottom-line"><span>TOOLS TO HELP YOU MOVE FORWARD</span><span>01 — DISCOVER&nbsp;&nbsp; 02 — IMPROVE&nbsp;&nbsp; 03 — GROW</span></div>
      </section>

      <section className="section intro-section">
        <div className="section-kicker">A BETTER PLACE TO BEGIN</div>
        <div className="intro-grid"><h2>Good marketing<br />starts with <em>clarity.</em></h2><div><p>Whether you're improving a website, researching a topic or planning your next campaign, knowing what to do next makes all the difference.</p><p>TargetBud brings practical tools together so you can spend less time searching and more time making progress.</p><a className="inline-link" href="/about">Get to know TargetBud <span>→</span></a></div></div>
      </section>

      <section className="section tools-section" id="tools">
        <div className="section-heading"><div><div className="section-kicker">THE TARGETBUD TOOLKIT</div><h2>Tools that turn ideas<br />into <em>action.</em></h2></div><a className="inline-link" href="/tools">Explore all tools <span>↗</span></a></div>
        <div className="tools-grid">{tools.slice(0, 7).map(tool => <ToolCard key={tool[0]} tool={tool} />)}</div>
        <div className="tools-note"><span className="note-check">i</span><p>SEO, social media and campaign analytics tools are available now. More categories will be introduced as they are ready — no placeholder tools pretending to be live.</p></div>
      </section>

      <section className="section featured-section">
        <div className="featured-panel">
          <div className="featured-copy"><div className="section-kicker">YOUR FIRST TOOL</div><span className="available-label"><i /> AVAILABLE NOW · FREE TO USE</span><h2>Know where your<br />website <em>stands.</em></h2><p>Run an SEO audit to review important on-page and technical elements. Understand what needs attention and get practical recommendations to improve your website.</p><ul><li>Review titles, descriptions and headings</li><li>Check technical SEO foundations</li><li>Find issues and prioritize next steps</li></ul><a className="button button-light" href={SEO} target="_blank" rel="noreferrer">Open SEO Analyzer <span>↗</span></a></div>
          <div className="featured-visual"><div className="audit-window"><div className="audit-window-bar"><span /><span /><span /><small>SEO ANALYZER</small></div><div className="audit-window-body"><div className="audit-label">WEBSITE REVIEW</div><div className="audit-title">A clearer view<br />of your SEO.</div><div className="audit-row"><b>01</b><span>On-page elements</span><i>Review</i></div><div className="audit-row"><b>02</b><span>Technical foundations</span><i>Review</i></div><div className="audit-row"><b>03</b><span>Actionable recommendations</span><i>Review</i></div><div className="audit-window-foot">ANALYZE · UNDERSTAND · IMPROVE</div></div></div><div className="visual-sticker">START<br />HERE <span>↗</span></div></div>
        </div>
      </section>

      <section className="section process-section">
        <div className="section-kicker">SIMPLE BY DESIGN</div><h2>A small step can<br />create <em>momentum.</em></h2>
        <div className="process-grid"><article><span>01</span><h3>Choose your focus</h3><p>Pick the marketing task or challenge you want to work on.</p></article><article><span>02</span><h3>Get a clearer picture</h3><p>Use practical checks and insights to understand what matters.</p></article><article><span>03</span><h3>Make your next move</h3><p>Apply what you learn and come back as your business grows.</p></article></div>
      </section>

      <section className="section journal-section">
        <div className="section-heading"><div><div className="section-kicker">LEARN AS YOU GROW</div><h2>Ideas worth<br /><em>putting to work.</em></h2></div><a className="inline-link" href="/blog">Browse guides <span>↗</span></a></div>
        <div className="journal-grid">{posts.map((post, index) => <a className="journal-card" href="/blog" key={post[1]}><div className="journal-number">0{index + 1}</div><div className="journal-content"><span>{post[0]} · {post[3]}</span><h3>{post[1]}</h3><p>{post[2]}</p><b>Read guide <i>↗</i></b></div></a>)}</div>
      </section>

      <section className="closing-cta"><div><div className="section-kicker">READY WHEN YOU ARE</div><h2>Make your next<br /><em>move count.</em></h2><p>Start with a free tool and take one useful step towards better digital growth.</p></div><a className="button button-dark" href="/tools">Explore TargetBud <span>↗</span></a><div className="cta-decoration">T</div></section>
    </main>
  </>;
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
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  let page;
  if (path === "/") page = <Home />;
  else if (path === "/tools") page = <Tools />;
  else if (path === "/blog") page = <Blog />;
  else if (path === "/tools/social-caption-generator" || path === "/tools/marketing-roi-calculator") page = <QuickMarketingTools />;
  else page = <ContentPage type={Object.prototype.hasOwnProperty.call(legal, path.slice(1)) || path === "/contact" ? path.slice(1) : "about"} />;
  return <div className="site-shell"><Header />{page}<Footer /></div>;
}
