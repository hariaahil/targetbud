const LIMIT = 40;
const clean = (value, max = 220) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);

export function buildSeoActionPlan(report = {}) {
  const issues = new Map();
  const add = (key, item) => {
    if (issues.has(key)) {
      const old = issues.get(key);
      old.affectedUrls = [...new Set([...old.affectedUrls, ...(item.affectedUrls || [])])].slice(0, 30);
      return;
    }
    issues.set(key, { id: key, affectedUrls: [], ...item });
  };
  const pages = Array.isArray(report.crawl?.pages) ? report.crawl.pages : [];
  const checks = Array.isArray(report.checks) ? report.checks : [];
  const urls = pages.map(p => p.url).filter(Boolean);
  const duplicateTitles = report.duplicates?.titles || [];
  const duplicateDescriptions = report.duplicates?.descriptions || [];

  for (const page of pages) {
    const url = page.url ? [page.url] : [];
    if (!clean(page.title)) add("title-missing", { title: "Add a unique page title", priority: "high", category: "On-page SEO", effort: "Low", evidence: "A crawled page has no HTML title.", action: "Add a concise, descriptive title that reflects this page's main topic. Keep titles distinct across the site.", affectedUrls: url });
    else if (page.title.length < 10 || page.title.length > 60) add("title-length", { title: "Review page title length", priority: "low", category: "On-page SEO", effort: "Low", evidence: "A page title is outside the analyzer's 10–60 character guidance.", action: "Rewrite the title so it communicates the page topic clearly. Treat the character range as a writing guideline, not a Google ranking rule.", affectedUrls: url });
    if (!clean(page.description)) add("description-missing", { title: "Write a useful meta description", priority: "medium", category: "On-page SEO", effort: "Low", evidence: "A crawled page has no meta description.", action: "Write a unique summary that accurately describes the page and gives searchers a reason to visit.", affectedUrls: url });
    if (!Array.isArray(page.h1) || page.h1.length === 0) add("h1-missing", { title: "Add a primary page heading", priority: "high", category: "Content structure", effort: "Low", evidence: "A crawled page has no H1 heading.", action: "Add one clear H1 that describes the page's primary subject. Use H2 headings to organize supporting sections.", affectedUrls: url });
    else if (page.h1.length > 1) add("h1-multiple", { title: "Review multiple H1 headings", priority: "low", category: "Content structure", effort: "Low", evidence: "A crawled page contains more than one H1.", action: "Check the heading hierarchy and make sure the primary page title is clear. Multiple H1s are not automatically a ranking penalty.", affectedUrls: url });
    if (!clean(page.canonical)) add("canonical-missing", { title: "Review canonical URL signals", priority: "medium", category: "Indexing", effort: "Low", evidence: "A crawled page has no rel=canonical link.", action: "If this page has duplicate or alternate URLs, add an absolute canonical URL pointing to the preferred version. Confirm it is self-referential or intentionally consolidated.", affectedUrls: url });
    if (Number(page.imagesMissingAlt) > 0) add("image-alt", { title: "Add appropriate image alternative text", priority: "medium", category: "Accessibility", effort: "Medium", evidence: "The crawl found " + Number(page.imagesMissingAlt) + " images without an alt attribute on this page.", action: "Add concise descriptive alt text to informative images. Use empty alt text for decorative images; do not stuff keywords.", affectedUrls: url });
    if ((page.structuredData || []).some(x => !x.valid)) add("jsonld-invalid", { title: "Fix invalid JSON-LD syntax", priority: "medium", category: "Structured data", effort: "Medium", evidence: "At least one JSON-LD block on this page could not be parsed as JSON.", action: "Validate each application/ld+json block as valid JSON, then check its properties against the relevant Schema.org type.", affectedUrls: url });
    if (Number(page.wordCount) > 0 && Number(page.wordCount) < 80) add("thin-content-review", { title: "Review pages with very little text", priority: "low", category: "Content quality", effort: "Medium", evidence: "A crawled page contains fewer than 80 visible words. This is a review signal, not a minimum-word ranking rule.", action: "Check whether the page fully answers its intended visitor need. Add useful original detail only where it improves the experience.", affectedUrls: url });
  }
  if (duplicateTitles.length) add("duplicate-titles", { title: "Resolve duplicate page titles", priority: "high", category: "On-page SEO", effort: "Medium", evidence: duplicateTitles.length + " duplicate title groups were detected across the crawl.", action: "Give each indexable page a distinct title that describes its own content. Check whether template logic is repeating the same title.", affectedUrls: duplicateTitles.flatMap(x => x.urls || []) });
  if (duplicateDescriptions.length) add("duplicate-descriptions", { title: "Make meta descriptions page-specific", priority: "medium", category: "On-page SEO", effort: "Medium", evidence: duplicateDescriptions.length + " duplicate meta-description groups were detected.", action: "Write a page-specific summary for each important indexable URL. Prioritize pages with different search intent or content.", affectedUrls: duplicateDescriptions.flatMap(x => x.urls || []) });
  const failures = report.crawl?.failedPages || [];
  if (failures.length) add("crawl-failures", { title: "Investigate pages the crawler could not fetch", priority: "high", category: "Crawlability", effort: "Medium", evidence: failures.length + " discovered URLs could not be fetched successfully; some failures may be transient or intentionally blocked.", action: "Review the failed URL list and response status. Fix unexpected 4xx/5xx responses, redirect loops and internal links to unavailable pages; do not change intentional access controls.", affectedUrls: failures.map(x => x.url).filter(Boolean) });
  if (report.schema?.malformed?.length || report.schema?.findings?.length) add("structured-data-gaps", { title: "Review structured-data diagnostics", priority: "medium", category: "Structured data", effort: "Medium", evidence: (report.schema?.malformed?.length || 0) + " invalid JSON-LD blocks and " + (report.schema?.findings?.length || 0) + " missing common properties were reported.", action: "Correct invalid JSON first, then review the missing properties for the relevant Schema.org type. Confirm eligibility with Google's Rich Results Test before expecting rich results.", affectedUrls: [...(report.schema?.malformed || []), ...(report.schema?.findings || [])].map(x => x.url).filter(Boolean) });
  const perf = report.performance?.scores?.performance;
  if (Number.isFinite(Number(perf)) && Number(perf) < 90) add("mobile-performance", { title: "Improve mobile Lighthouse performance", priority: Number(perf) < 50 ? "high" : "medium", category: "Performance", effort: "High", evidence: "The latest mobile Lighthouse lab score was " + perf + "/100. Lab scores vary and are not field-user measurements.", action: "Inspect the Lighthouse opportunities and prioritize image sizing/compression, render-blocking resources, JavaScript work and server response time. Re-test on mobile after changes.", affectedUrls: urls.slice(0, 10) });
  for (const check of checks) {
    if (check.status !== "bad") continue;
    if (/https/i.test(check.name)) add("https", { title: "Move the site to HTTPS", priority: "high", category: "Security", effort: "High", evidence: clean(check.detail), action: "Install and verify a valid TLS certificate, redirect HTTP to HTTPS and update canonical/internal links to the secure origin.", affectedUrls: urls.slice(0, 10) });
    if (/http status/i.test(check.name)) add("http-status", { title: "Fix the root page HTTP response", priority: "high", category: "Crawlability", effort: "High", evidence: clean(check.detail), action: "Ensure the intended canonical homepage returns a successful response and does not expose an error page to search engines or visitors.", affectedUrls: urls.slice(0, 1) });
  }
  const order = { high: 0, medium: 1, low: 2 };
  const items = [...issues.values()].sort((a, b) => order[a.priority] - order[b.priority] || a.title.localeCompare(b.title)).slice(0, LIMIT);
  const counts = items.reduce((out, x) => { out[x.priority]++; return out; }, { high: 0, medium: 0, low: 0 });
  return { version: 1, method: "transparent-rule-based", generatedAt: new Date().toISOString(), pagesAnalyzed: pages.length, total: items.length, counts, items };
}
