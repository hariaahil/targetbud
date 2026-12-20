
function buildAdvancedTechnicalFindings(pages, graph, robots) {
  const findings = [];
  const add = (key, category, severity, page, title, evidence, recommendation, heuristic = false) => {
    findings.push({
      id: key + ":" + (page?.url || "site"),
      issueKey: key, category, severity, title,
      url: page?.url || null, affectedUrlCount: 1,
      evidence, recommendation, heuristic
    });
  };
  const crawled = pages.filter(page => page.state === "crawled" && page.audit);
  for (const page of crawled) {
    const snapshot = page.audit.page || {};
    const headerRobots = String(snapshot.responseRobots || "");
    const metaRobots = String(snapshot.robots || "");
    const noindexMeta = /(?:^|[,\\s])noindex(?:$|[,\\s])/i.test(metaRobots);
    const noindexHeader = /(?:^|[,\\s])noindex(?:$|[,\\s])/i.test(headerRobots);
    if (noindexMeta || noindexHeader) {
      add("page_noindex", "crawlability", "high", page, "Page carries a noindex directive",
        [noindexMeta ? "meta robots: " + metaRobots : "", noindexHeader ? "X-Robots-Tag: " + headerRobots : ""].filter(Boolean).join("; "),
        "Remove the noindex directive if this page should be eligible for search indexing.");
    }
    if (noindexMeta && noindexHeader && /index/i.test(metaRobots) && /noindex/i.test(headerRobots)) {
      add("robots_directive_conflict", "crawlability", "medium", page, "Robots directives conflict",
        "The HTML robots meta directive includes index while X-Robots-Tag includes noindex.",
        "Align the page-level meta directive and HTTP response header.");
    }
    if (!page.canonical) {
      add("canonical_missing", "canonicalization", "low", page, "Canonical link is missing",
        "No canonical href was extracted from the page HTML.",
        "Add one absolute or relative canonical URL when this page has a preferred URL.");
    } else if (!page.canonicalSameOrigin) {
      add("canonical_external_or_invalid", "canonicalization", "medium", page, "Canonical target is external or invalid",
        "Observed canonical href: " + String(page.canonical).slice(0, 300),
        "Confirm the target is intentional, publicly accessible and the preferred version.");
    }
    if (snapshot.canonicalError || snapshot.canonicalValid === false && page.canonicalSameOrigin) {
      add("canonical_malformed", "canonicalization", "high", page, "Canonical markup needs correction",
        snapshot.canonicalError || "Canonical validation did not pass.",
        "Use exactly one valid HTTP(S) canonical URL without credentials or fragments.");
    }
    if (page.redirects > 1) {
      add("redirect_chain", "redirects", "medium", page, "Redirect chain detected",
        page.redirects + " redirect hops ended at " + page.url,
        "Update internal links to point directly to the final destination.");
    }
    if (page.status >= 400) {
      add("http_error", "crawlability", "high", page, "Page returned an HTTP error",
        "Final response status: " + page.status + ".",
        "Restore the page or update links to a valid destination.");
    }
    if ((snapshot.invalidStructuredDataBlocks || 0) > 0) {
      add("jsonld_syntax", "structured_data", "high", page, snapshot.invalidStructuredDataBlocks + " JSON-LD block(s) contain invalid JSON",
        snapshot.invalidStructuredDataBlocks + " of " + (snapshot.structuredDataBlocks || 0) + " detected blocks failed JSON parsing.",
        "Correct the JSON syntax and validate the structured data before publishing.");
    }
    if ((snapshot.invalidHreflangCount || 0) > 0) {
      add("hreflang_syntax", "international", "medium", page, "Invalid hreflang annotation detected",
        snapshot.invalidHreflangCount + " of " + (snapshot.hreflangCount || 0) + " annotations failed basic language/URL validation.",
        "Use valid BCP 47 language-region values and absolute HTTP(S) alternate URLs.");
    }
  }

  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const incoming = new Map();
  const outgoing = new Map();
  const anchors = new Map();
  for (const edge of edges) {
    if (edge.status === "ok" || edge.status === "redirect" || edge.status === "broken" || edge.status === "blocked") {
      outgoing.set(edge.source, (outgoing.get(edge.source) || 0) + 1);
      incoming.set(edge.target, (incoming.get(edge.target) || 0) + 1);
      if (!anchors.has(edge.target)) anchors.set(edge.target, []);
      if (edge.anchor) anchors.get(edge.target).push(edge.anchor);
    }
    if (edge.status === "redirect") add("link_to_redirect", "internal_links", "low",
      pages.find(page => page.url === edge.source), "Internal link points to a redirect",
      edge.source + " links to " + edge.target + " which redirects.",
      "Update the link to use the final destination URL.");
    if (edge.status === "broken") add("broken_internal_link", "internal_links", "high",
      pages.find(page => page.url === edge.source), "Broken internal link",
      edge.source + " links to " + edge.target + " (HTTP " + (edge.httpStatus || "unavailable") + ").",
      "Repair the destination or remove/update the link.");
  }
  for (const node of nodes) {
    if (node.state !== "crawled" || !node.url) continue;
    if (node.depth !== null && node.depth > 3) add("deep_page", "internal_links", "low",
      pages.find(page => page.url === node.url), "Page is deeply buried",
      "Observed crawl depth: " + node.depth + " clicks from the homepage.",
      "Consider adding a relevant link from a shallower, contextually related page.", true);
    if (node.url !== (nodes[0]?.url) && (incoming.get(node.url) || 0) === 0) add("orphan_candidate", "internal_links", "medium",
      pages.find(page => page.url === node.url), "Page has no discovered incoming internal links",
      "No incoming edge was found in the crawled internal-link graph.",
      "Review whether this page should be linked from relevant navigation or content.", true);
    if ((outgoing.get(node.url) || 0) === 0) add("no_outgoing_internal_links", "internal_links", "informational",
      pages.find(page => page.url === node.url), "No outgoing internal links discovered",
      "No same-origin HTML links were extracted from this page.",
      "Add useful contextual links where they help visitors navigate.", true);
  }

  const groups = new Map();
  for (const finding of findings) {
    const key = finding.issueKey;
    if (!groups.has(key)) groups.set(key, { issueKey:key, category:finding.category, severity:finding.severity, title:finding.title, affectedUrls:[], examples:[] });
    const group = groups.get(key);
    if (finding.url && !group.affectedUrls.includes(finding.url)) group.affectedUrls.push(finding.url);
    if (group.examples.length < 5) group.examples.push({ url:finding.url, evidence:finding.evidence, recommendation:finding.recommendation, heuristic:finding.heuristic });
    const rank = { high:4, medium:3, low:2, informational:1 };
    if (rank[finding.severity] > rank[group.severity]) group.severity = finding.severity;
  }
  const priority = { high:0, medium:1, low:2, informational:3 };
  const issues = [...groups.values()].map(group => ({ ...group, affectedPageCount:group.affectedUrls.length }))
    .sort((a,b) => priority[a.severity] - priority[b.severity] || b.affectedPageCount - a.affectedPageCount);
  return { findings, issues, total:findings.length, bySeverity:Object.fromEntries(["high","medium","low","informational"].map(level => [level, findings.filter(item => item.severity === level).length])) };
}

export { buildAdvancedTechnicalFindings };
