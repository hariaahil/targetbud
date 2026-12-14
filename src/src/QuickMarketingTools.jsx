import React, { useEffect, useMemo, useRef, useState } from "react";
import AdSlot from "./AdSlot.jsx";
import { trackEvent } from "./targetbud-analytics.js";
import "./quick-marketing-tools.css";

const stopWords = new Set(["about","after","again","also","and","are","because","been","before","being","between","but","can","could","does","for","from","have","into","its","just","more","most","not","our","over","that","the","their","them","there","these","they","this","those","through","today","very","was","were","what","when","where","which","with","your","you"]);

function makeHashtags(topic, platform) {
  const words = topic.toLowerCase().normalize("NFKD").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(word => word.length > 2 && !stopWords.has(word));
  const unique = [...new Set(words)].slice(0, 8);
  const general = platform === "LinkedIn" ? ["DigitalMarketing", "BusinessGrowth"] : platform === "YouTube" ? ["ContentCreator", "YouTubeTips"] : ["ContentMarketing", "SocialMedia"];
  return [...new Set([...unique, ...general])].map(word => "#" + word.replace(/\s/g, ""));
}

function buildCaptions(topic, tone, platform) {
  const subject = topic.trim();
  const cta = platform === "LinkedIn" ? "What has worked for you? Share your perspective below." : platform === "YouTube" ? "Watch, try it out, and tell us what you think in the comments." : "Save this for later and share it with someone who needs it.";
  const options = {
    Professional: [
      `A smarter way to approach ${subject}. Focus on the details that make a real difference, stay consistent, and keep improving.`,
      `Looking to make progress with ${subject}? Start with a clear goal, take one practical step, and measure what changes.`
    ],
    Friendly: [
      `Let's make ${subject} a little easier! ✨ Small steps add up, so start where you are and keep going.`,
      `A little reminder about ${subject}: you don't need to do everything at once. Pick one thing and give it a try. 💚`
    ],
    Funny: [
      `Your sign to finally give ${subject} some attention. Your future self called — they're rooting for you. 😄`,
      `Plot twist: ${subject} gets easier when you stop overthinking and start experimenting. 🚀`
    ],
    Promotional: [
      `Ready to improve ${subject}? Discover a practical approach, put it into action, and take your next step today. ${cta}`,
      `Make more of your next move with ${subject}. Start today, keep it simple, and see what you can achieve. ${cta}`
    ]
  };
  return options[tone] || options.Professional;
}

function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }
  return <button className="quick-copy" type="button" onClick={copy}>{copied ? "Copied ✓" : label}</button>;
}

function CaptionTool() {
  const [platform, setPlatform] = useState("Instagram");
  const [topic, setTopic] = useState("");
  const [tone, setTone] = useState("Professional");
  const [generated, setGenerated] = useState(false);
  useEffect(() => { trackEvent("tool_view", { tool_name: "social_caption_generator" }); }, []);
  const captions = useMemo(() => buildCaptions(topic, tone, platform), [topic, tone, platform]);
  const hashtags = useMemo(() => makeHashtags(topic, platform), [topic, platform]);
  function generate(event) {
    event.preventDefault();
    if (topic.trim()) {
      setGenerated(true);
      trackEvent("tool_generate", { tool_name: "social_caption_generator", platform, tone });
    }
  }
  return <section className="quick-tool-panel" aria-labelledby="caption-tool-title">
    <div className="quick-tool-heading"><span className="quick-tool-icon">✳</span><div><p className="quick-tool-eyebrow">SOCIAL MEDIA</p><h2 id="caption-tool-title">Caption & hashtag generator</h2><p>Create a starting point for your next social post. Edit the result to match your brand voice.</p></div></div>
    <form className="quick-form" onSubmit={generate}>
      <label>Platform<select value={platform} onChange={event => { setPlatform(event.target.value); setGenerated(false); }}><option>Instagram</option><option>Facebook</option><option>LinkedIn</option><option>YouTube</option></select></label>
      <label>Tone<select value={tone} onChange={event => { setTone(event.target.value); setGenerated(false); }}><option>Professional</option><option>Friendly</option><option>Funny</option><option>Promotional</option></select></label>
      <label className="quick-full">What is your post about?<textarea value={topic} onChange={event => { setTopic(event.target.value); setGenerated(false); }} placeholder="Example: easy ways for small businesses to improve their online presence" rows="3" maxLength="240" required /></label>
      <div className="quick-form-foot"><small>{topic.length}/240 characters · No AI API required</small><button className="quick-primary" type="submit" disabled={!topic.trim()}>Generate ideas →</button></div>
    </form>
    {generated && <div className="quick-results" aria-live="polite">
      <div className="quick-result-head"><h3>Caption ideas</h3><span>Choose and edit your favourite</span></div>
      {captions.map((caption, index) => <article className="quick-caption" key={index}><div><b>Option {index + 1}</b><CopyButton value={caption} label="Copy caption"/></div><p>{caption}</p></article>)}
      <div className="quick-result-head"><h3>Suggested hashtags</h3><CopyButton value={hashtags.join(" ")} label="Copy hashtags"/></div>
      <p className="quick-hashtags">{hashtags.join(" ")}</p>
      <small className="quick-disclaimer">Hashtags are generated from your topic and general platform themes. Check relevance and current platform guidance before publishing.</small>
    </div>}
  </section>;
}

function Metric({ label, value, suffix = "", help }) {
  return <article className="quick-metric"><span>{label}</span><strong>{value}{suffix}</strong>{help && <small>{help}</small>}</article>;
}

function MarketingRoiTool() {
  const interactionTracked = useRef(false);
  useEffect(() => { trackEvent("tool_view", { tool_name: "marketing_roi_calculator" }); }, []);
  const recordInteraction = () => {
    if (interactionTracked.current) return;
    interactionTracked.current = true;
    trackEvent("tool_interaction", { tool_name: "marketing_roi_calculator" });
  };
  const [spend, setSpend] = useState("1000");
  const [impressions, setImpressions] = useState("50000");
  const [clicks, setClicks] = useState("1200");
  const [conversions, setConversions] = useState("60");
  const [revenue, setRevenue] = useState("3000");
  const number = value => Math.max(0, Number(value) || 0);
  const s = number(spend), i = number(impressions), c = number(clicks), conv = number(conversions), rev = number(revenue);
  const metrics = {
    ctr: i ? (c / i) * 100 : null,
    cpc: c ? s / c : null,
    conversion: c ? (conv / c) * 100 : null,
    roas: s ? rev / s : null,
    roi: s ? ((rev - s) / s) * 100 : null
  };
  const fmt = (value, digits = 2) => value === null ? "—" : value.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits });
  return <section className="quick-tool-panel" aria-labelledby="roi-tool-title">
    <div className="quick-tool-heading"><span className="quick-tool-icon">↗</span><div><p className="quick-tool-eyebrow">CAMPAIGN ANALYTICS</p><h2 id="roi-tool-title">Marketing ROI calculator</h2><p>Enter your campaign numbers to calculate key performance metrics instantly. Values stay in this browser.</p></div></div>
    <div className="quick-form quick-roi-form">
      <label>Ad spend<input type="number" min="0" step="0.01" value={spend} onChange={event => { setSpend(event.target.value); recordInteraction(); }} /><small>Campaign cost</small></label>
      <label>Impressions<input type="number" min="0" step="1" value={impressions} onChange={event => { setImpressions(event.target.value); recordInteraction(); }} /><small>Total ad views</small></label>
      <label>Clicks<input type="number" min="0" step="1" value={clicks} onChange={event => { setClicks(event.target.value); recordInteraction(); }} /><small>Ad clicks</small></label>
      <label>Conversions<input type="number" min="0" step="1" value={conversions} onChange={event => { setConversions(event.target.value); recordInteraction(); }} /><small>Desired actions</small></label>
      <label>Revenue<input type="number" min="0" step="0.01" value={revenue} onChange={event => { setRevenue(event.target.value); recordInteraction(); }} /><small>Revenue attributed to campaign</small></label>
    </div>
    <div className="quick-results">
      <div className="quick-result-head"><h3>Campaign results</h3><span>Updates as you type</span></div>
      <div className="quick-metrics-grid">
        <Metric label="Click-through rate (CTR)" value={fmt(metrics.ctr)} suffix="%" help="Clicks ÷ impressions" />
        <Metric label="Cost per click (CPC)" value={fmt(metrics.cpc)} help="Spend ÷ clicks" />
        <Metric label="Conversion rate" value={fmt(metrics.conversion)} suffix="%" help="Conversions ÷ clicks" />
        <Metric label="Return on ad spend (ROAS)" value={metrics.roas === null ? "—" : fmt(metrics.roas) + "×"} help="Revenue ÷ spend" />
        <Metric label="Return on investment (ROI)" value={fmt(metrics.roi)} suffix="%" help="(Revenue − spend) ÷ spend" />
      </div>
      <p className="quick-disclaimer">Enter all monetary values in the same currency. ROI is based on revenue minus ad spend only; it does not include product costs, agency fees, taxes or other operating expenses. A dash means the metric cannot be calculated from the values entered.</p>
    </div>
  </section>;
}

export default function QuickMarketingTools() {
  const path = window.location.pathname.replace(/\/$/, "");
  const captionPage = path.endsWith("social-caption-generator");
  return <main className="inner-page quick-tools-page">
    <div className="section-kicker">{captionPage ? "SOCIAL MEDIA TOOL" : "CAMPAIGN ANALYTICS TOOL"}</div>
    <h1>{captionPage ? <>Create posts with <em>purpose.</em></> : <>Understand campaign <em>returns.</em></>}</h1>
    <p className="inner-lead">{captionPage ? "Generate caption ideas and topic-based hashtags for popular social platforms. Free, instant and easy to edit." : "Calculate the core metrics behind your marketing campaigns without spreadsheets or paid integrations."}</p>
    <nav className="quick-tool-switch" aria-label="Marketing tools"><a className={captionPage ? "selected" : ""} href="/tools/social-caption-generator">Caption & hashtags</a><a className={!captionPage ? "selected" : ""} href="/tools/marketing-roi-calculator">Marketing ROI</a></nav>
    {captionPage ? <CaptionTool /> : <MarketingRoiTool />}
    <AdSlot placement="tools" />
    <p className="quick-back-link"><a href="/tools">← Back to all TargetBud tools</a></p>
  </main>;
}
