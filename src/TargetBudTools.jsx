import React, { useMemo, useState } from "react";
import { AdFrame, isDisplayAdsEnabled, useMediaMatches } from "./AdFrame.jsx";
import "./targetbud-tools.css";

const AD_KEYS = {
  leaderboard: "45e8d70ff721166ab007a0579d5ffe70",
  mobile: "6654b798bd3f492d6eb36790e0bed79a",
  rectangle: "7436fc51ca0c19f58b0046ad8c45a2be"
};

function ToolAd({ placement, width = 728, height = 90, adKey }) {
  return <AdFrame placement={placement} width={width} height={height} adKey={adKey} className="tb-tools-ad" labelClassName="tb-ad-label" />;
}

function AdBand({ placement }) {
  const isMobile = useMediaMatches("(max-width: 760px)");
  if (!isDisplayAdsEnabled()) return null;
  return <div className="tb-tools-ad-band">
    {isMobile
      ? <div className="tb-tools-ad-mobile"><ToolAd placement={placement + "-mobile"} width={320} height={50} adKey={AD_KEYS.mobile} /></div>
      : <div className="tb-tools-ad-desktop"><ToolAd placement={placement + "-leaderboard"} adKey={AD_KEYS.leaderboard} /></div>}
  </div>;
}

function ToolBrandIcon({ children }) {
  return <span className="tb-tool-card-icon" aria-hidden="true">{children}</span>;
}

const SEO_TOOL_CARDS = [
  {
    href: "/free-tools/meta-tag-checker",
    category: "On-Page SEO",
    title: "Meta Tag Checker",
    description: "Inspect title tags, meta descriptions, robots directives, Open Graph and Twitter Card tags on any URL.",
    bullets: ["Title & description length checks", "Robots & X-Robots-Tag inspection", "Full <meta> tag table"]
  },
  {
    href: "/free-tools/keyword-density-checker",
    category: "Content & SERP",
    title: "Keyword Density Checker",
    description: "Analyze 1-word, 2-word and 3-word keyword frequency and density from a live URL or pasted text.",
    bullets: ["1, 2 & 3-word n-gram density", "Stop-word filter toggle", "Target keyword placement check"]
  },
  {
    href: "/free-tools/serp-snippet-preview",
    category: "Content & SERP",
    title: "SERP Snippet Preview",
    description: "Preview how your title tag, URL breadcrumb and meta description appear on desktop and mobile search.",
    bullets: ["Desktop & mobile SERP cards", "Optional live URL prefill", "Copyable HTML meta snippet"]
  },
  {
    href: "/free-tools/robots-txt-tester",
    category: "Technical SEO",
    title: "Robots.txt Tester",
    description: "Fetch any domain's robots.txt or paste custom rules to test Googlebot, Bingbot and AI crawler access.",
    bullets: ["Live fetch or custom paste mode", "Shows exact matching rule", "AI & search crawler matrix"]
  },
  {
    href: "/free-tools/sitemap-generator",
    category: "Technical SEO",
    title: "Sitemap Generator",
    description: "Generate a valid XML sitemap by crawling up to 100 public pages or converting a list of URLs.",
    bullets: ["Auto-crawl or manual URL list", "Configurable changefreq & priority", "Copy or download sitemap.xml"]
  },
  {
    href: "/free-tools/heading-analyzer",
    category: "On-Page SEO",
    title: "Heading Analyzer",
    description: "Inspect H1–H6 heading hierarchy, structure, skipped levels and word counts on any webpage.",
    bullets: ["Visual H1–H6 outline tree", "Missing or multiple H1 detection", "Skipped heading level alerts"]
  },
  {
    href: "/free-tools/canonical-checker",
    category: "Technical SEO",
    title: "Canonical Checker",
    description: "Detect HTML canonical link tags and HTTP Link canonical headers, self-referencing status and conflicts.",
    bullets: ["HTML & HTTP Link header check", "Self-referencing vs cross-domain", "Multiple canonical detection"]
  },
  {
    href: "/free-tools/internal-link-analyzer",
    category: "On-Page SEO",
    title: "Internal Link Analyzer",
    description: "Analyze internal vs external links, anchor text quality and rel=nofollow attributes on any page.",
    bullets: ["Internal vs external breakdown", "Empty & nofollow link filters", "One-click CSV export"]
  },
  {
    href: "/free-tools/redirect-checker",
    category: "Technical SEO",
    title: "Redirect Checker",
    description: "Trace HTTP 301, 302, 307 and 308 redirect chains, hop counts, cross-domain redirects and loops.",
    bullets: ["Step-by-step hop timeline", "Redirect loop detection", "Cross-domain hop alerts"]
  },
  {
    href: "/free-tools/schema-generator",
    category: "Structured Data",
    title: "Schema Generator",
    description: "Generate valid JSON-LD structured data for Article, FAQPage, Product, LocalBusiness and Organization.",
    bullets: ["6 common Schema.org types", "Live JSON-LD script output", "Copy script or download JSON"]
  }
];

export function ToolsLandingPage() {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const categories = ["All", "On-Page SEO", "Technical SEO", "Content & SERP", "Structured Data"];
  const visibleNewTools = selectedCategory === "All"
    ? SEO_TOOL_CARDS
    : SEO_TOOL_CARDS.filter(t => t.category === selectedCategory);

  return <main className="tb-tools-page">
    <section className="tb-tools-hero">
      <span className="tb-tools-kicker">TARGETBUD FREE TOOLS</span>
      <h1>Practical SEO &amp; marketing tools. <em>Free to use.</em></h1>
      <p>Understand your search visibility, audit technical SEO, and optimize your pages—with no account or signup required.</p>
    </section>

    <AdBand placement="free-tools-top" />

    <section className="tb-tools-list-section">
      <div className="tb-tools-section-head">
        <div><span className="section-kicker">AVAILABLE TOOLS</span><h2>Choose a tool to get started.</h2></div>
        <span className="tb-tools-free-note">13 Free Tools · No login</span>
      </div>
      <div className="tb-tools-filter-bar" role="tablist" aria-label="Filter tools by category">
        {categories.map(cat => (
          <button
            key={cat}
            type="button"
            className={`tb-tools-filter-btn ${selectedCategory === cat ? "is-active" : ""}`}
            onClick={() => setSelectedCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>
      <div className="tb-tools-grid">
        {selectedCategory === "All" && <>
          <article className="tb-tool-card tb-tool-card-featured">
            <div className="tb-tool-card-top">
              <ToolBrandIcon>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
              </ToolBrandIcon>
              <span className="tb-tool-live">FEATURED · FREE</span>
            </div>
            <span className="tb-tool-category">Search visibility</span>
            <h3>Organic Keyword Explorer</h3>
            <p>Discover keywords where any website ranks in Google&apos;s organic Top 10 search results.</p>
            <ul><li>Works for any public domain</li><li>Live Google Top 10 position &amp; URL verification</li><li>Country &amp; device selection with CSV export</li></ul>
            <a className="tb-tool-card-link" href="/free-tools/organic-keyword-explorer">Open Keyword Explorer <span>→</span></a>
          </article>
          <article className="tb-tool-card">
            <div className="tb-tool-card-top">
              <ToolBrandIcon>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>
              </ToolBrandIcon>
              <span className="tb-tool-live">AVAILABLE NOW</span>
            </div>
            <span className="tb-tool-category">Website SEO</span>
            <h3>Free SEO Audit</h3>
            <p>Crawl up to 100 pages on any website to find on-page, technical, and internal-link issues.</p>
            <ul><li>Page titles and meta descriptions</li><li>Technical &amp; AI readiness checks</li><li>Internal links and sitemap coverage</li></ul>
            <a className="tb-tool-card-link" href="/#analyze">Run Free SEO Audit <span>→</span></a>
          </article>
          <article className="tb-tool-card">
            <div className="tb-tool-card-top">
              <ToolBrandIcon>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>
              </ToolBrandIcon>
              <span className="tb-tool-live">AVAILABLE NOW</span>
            </div>
            <span className="tb-tool-category">Marketing performance</span>
            <h3>Marketing ROI Calculator</h3>
            <p>Estimate revenue, net return and return on investment from your ad spend or marketing campaign.</p>
            <ul><li>Simple ROI calculation</li><li>Marketing ROI using leads and conversions</li><li>Instant results with no signup</li></ul>
            <a className="tb-tool-card-link" href="/free-tools/roi-calculator">Open ROI Calculator <span>→</span></a>
          </article>
        </>}
        {visibleNewTools.map(tool => (
          <article className="tb-tool-card" key={tool.href}>
            <div className="tb-tool-card-top">
              <ToolBrandIcon>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="m9 12 2 2 4-4" /></svg>
              </ToolBrandIcon>
              <span className="tb-tool-live">NEW · FREE</span>
            </div>
            <span className="tb-tool-category">{tool.category}</span>
            <h3>{tool.title}</h3>
            <p>{tool.description}</p>
            <ul>{tool.bullets.map(b => <li key={b}>{b}</li>)}</ul>
            <a className="tb-tool-card-link" href={tool.href}>Open {tool.title} <span>→</span></a>
          </article>
        ))}
      </div>
      <ToolAd placement="free-tools-inline-rectangle" width={300} height={250} adKey={AD_KEYS.rectangle} />
      <p className="tb-tools-roadmap">All TargetBud free tools run on demand with no login required.</p>
    </section>

    <section className="tb-tools-bottom-cta">
      <div><span className="section-kicker">NEED HELP GROWING?</span><h2>Turn your marketing numbers into your next move.</h2><p>Explore TargetBud&apos;s digital marketing services and find a practical next step for your business.</p></div>
      <a className="button button-primary" href="/contact">Talk to TargetBud <span>→</span></a>
    </section>
    <AdBand placement="free-tools-bottom" />
  </main>;
}

const numberValue = value => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};
const money = value => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number.isFinite(value) ? value : 0);

export function RoiCalculatorPage() {
  const [mode, setMode] = useState("simple");
  const [investment, setInvestment] = useState("10000");
  const [revenue, setRevenue] = useState("30000");
  const [adSpend, setAdSpend] = useState("10000");
  const [leads, setLeads] = useState("100");
  const [conversion, setConversion] = useState("10");
  const [saleValue, setSaleValue] = useState("5000");

  const result = useMemo(() => {
    const cost = mode === "simple" ? numberValue(investment) : numberValue(adSpend);
    const sales = mode === "simple"
      ? numberValue(revenue)
      : numberValue(leads) * Math.min(numberValue(conversion), 100) / 100 * numberValue(saleValue);
    const net = sales - cost;
    return { cost, sales, net, roi: cost > 0 ? net / cost * 100 : null, customers: mode === "marketing" ? numberValue(leads) * Math.min(numberValue(conversion), 100) / 100 : null };
  }, [mode, investment, revenue, adSpend, leads, conversion, saleValue]);

  return <main className="tb-tools-page tb-roi-page">
    <div className="tb-tools-breadcrumb"><a href="/">Home</a><span>/</span><a href="/free-tools">Free Tools</a><span>/</span><span>ROI Calculator</span></div>
    <section className="tb-roi-hero">
      <span className="tb-tools-kicker">FREE MARKETING TOOL</span>
      <h1>Marketing ROI <em>Calculator</em></h1>
      <p>Estimate the return on your marketing investment. Use a quick calculation or include leads and conversion rates for a campaign estimate.</p>
    </section>

    <AdBand placement="roi-calculator-top" />

    <section className="tb-roi-workspace">
      <div className="tb-roi-calculator">
        <div className="tb-roi-heading"><div><span className="section-kicker">CALCULATOR</span><h2>Enter your numbers.</h2></div><span className="tb-roi-free-badge">Free to use</span></div>
        <div className="tb-roi-tabs" role="tablist" aria-label="ROI calculation type">
          <button type="button" role="tab" aria-selected={mode === "simple"} className={mode === "simple" ? "is-active" : ""} onClick={() => setMode("simple")}>Simple ROI</button>
          <button type="button" role="tab" aria-selected={mode === "marketing"} className={mode === "marketing" ? "is-active" : ""} onClick={() => setMode("marketing")}>Marketing ROI</button>
        </div>
        {mode === "simple" ? <div className="tb-roi-fields">
          <label>Investment cost (₹)<input type="number" min="0" step="any" inputMode="decimal" value={investment} onChange={event => setInvestment(event.target.value)} /></label>
          <label>Revenue generated (₹)<input type="number" min="0" step="any" inputMode="decimal" value={revenue} onChange={event => setRevenue(event.target.value)} /></label>
          <p className="tb-roi-help">Enter the total amount invested and the revenue generated from that investment.</p>
        </div> : <div className="tb-roi-fields">
          <label>Advertising / marketing spend (₹)<input type="number" min="0" step="any" inputMode="decimal" value={adSpend} onChange={event => setAdSpend(event.target.value)} /></label>
          <label>Leads generated<input type="number" min="0" step="1" inputMode="numeric" value={leads} onChange={event => setLeads(event.target.value)} /></label>
          <label>Lead-to-customer conversion (%)<input type="number" min="0" max="100" step="any" inputMode="decimal" value={conversion} onChange={event => setConversion(event.target.value)} /></label>
          <label>Average revenue per sale (₹)<input type="number" min="0" step="any" inputMode="decimal" value={saleValue} onChange={event => setSaleValue(event.target.value)} /></label>
          <p className="tb-roi-help">Estimated customers = leads × conversion rate. Estimated revenue = customers × average sale value.</p>
        </div>}
        <div className="tb-roi-results" aria-live="polite">
          <div className="tb-roi-results-title"><h3>Your estimated results</h3><span>Updates automatically</span></div>
          <div className="tb-roi-metrics">
            <article><span>Estimated revenue</span><strong>{money(result.sales)}</strong></article>
            <article><span>Investment</span><strong>{money(result.cost)}</strong></article>
            <article><span>Net return</span><strong className={result.net >= 0 ? "is-positive" : "is-negative"}>{money(result.net)}</strong></article>
            <article className="tb-roi-primary-metric"><span>Return on investment</span><strong>{result.roi === null ? "—" : `${result.roi.toFixed(1)}%`}</strong><small>{result.roi === null ? "Enter an investment above zero" : result.roi >= 0 ? "Positive return" : "Negative return"}</small></article>
          </div>
          {mode === "marketing" && <p className="tb-roi-customer-note">Estimated customers: <strong>{result.customers.toLocaleString("en-IN", { maximumFractionDigits: 1 })}</strong></p>}
          <p className="tb-roi-formula">ROI = (Revenue − Investment) ÷ Investment × 100</p>
        </div>
      </div>
      <aside className="tb-roi-ad-column"><ToolAd placement="roi-calculator-sidebar" width={300} height={250} adKey={AD_KEYS.rectangle} /><div className="tb-roi-tip"><strong>How to use this estimate</strong><p>Use actual campaign costs and revenue where possible. For a fuller business picture, also account for product costs, staff time, taxes and other operating expenses.</p></div></aside>
    </section>

    <ToolAd placement="roi-calculator-inline" width={300} height={250} adKey={AD_KEYS.rectangle} />

    <section className="tb-roi-explainer"><span className="section-kicker">UNDERSTANDING YOUR RESULT</span><h2>What does ROI tell you?</h2><p>ROI compares the net return from an investment with the amount invested. A positive result means the revenue entered is higher than the investment; a negative result means it is lower. This simple estimate does not automatically subtract product costs, fulfilment, salaries or taxes.</p></section>
    <AdBand placement="roi-calculator-bottom" />
    <div className="tb-tools-back"><a href="/free-tools">← Back to all free tools</a></div>
  </main>;
}
