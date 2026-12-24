const SEVERITY = { critical: 5, high: 4, medium: 3, low: 2, informational: 1 };
const PRIORITY = { critical: 0, high: 1, medium: 2, low: 3, informational: 4 };
const TRACKING = /^(?:utm_.+|gclid|dclid|fbclid|msclkid|mc_cid|mc_eid|_ga)$/i;

function normalizedVariant(value) {
  try {
    const url = new URL(value);
    const original = url.toString();
    url.hash = "";
    const params = [...url.searchParams.entries()].filter(([key]) => !TRACKING.test(key)).sort(([a, av], [b, bv]) => a.localeCompare(b) || av.localeCompare(bv));
    url.search = "";
    for (const [key, item] of params) url.searchParams.append(key, item);
    const normalized = url.toString();
    return { original, normalized, changed: original !== normalized };
  } catch {
    return null;
  }
}

function buildAdvancedTechnicalFindings(pages = [], graph = {}, robots = {}) {
  const findings = [];
  const add = (key, category, severity, page, title, evidence, recommendation, heuristic = false) => {
    findings.push({
      id: key + ":" + (page?.requestedUrl || page?.url || "site"),
      issueKey: key, category, severity, title,
      url: page?.url || page?.requestedUrl || null, affectedUrlCount: 1,
      evidence, recommendation, heuristic
    });
  };
  const crawled = pages.filter(page => page.state === "crawled" && page.audit);
  const sitemapUrls = new Set((robots.sitemapUrls || []).map(String));
  const pageByUrl = new Map();
  for (const page of pages) {
    pageByUrl.set(page.requestedUrl || page.url, page);
    if (page.url) pageByUrl.set(page.url, page);
  }

  // Crawlability, indexability and response classification.
  const blockedNodes = (graph.nodes || []).filter(node => node.state === "blocked");
  for (const node of blockedNodes) {
    add("robots_blocked_url", "crawlability", "medium", { url: node.url }, "URL blocked by robots.txt",
      "Googlebot simulation disallowed this discovered URL; TargetBud did not request it.",
      "Review the matching robots.txt rule if this URL should be crawlable.");
  }
  for (const page of pages.filter(item => item.state === "blocked" && (item.redirectChain || []).length)) {
    add("redirect_target_robots_blocked", "redirects", "medium", page,
      "Redirect target was blocked by robots.txt",
      JSON.stringify(page.redirectChain) + " The final target was not requested because the Googlebot robots policy disallows it.",
      "Review the destination's robots rule and redirect behavior; TargetBud did not fetch the blocked target.");
  }
  const technicalChecks = [];
  if (!robots.found) {
    add("robots_txt_missing", "crawlability", "low", crawled[0] || { url: pages[0]?.url || null },
      "robots.txt was not found", "No readable robots.txt file was detected at the website origin.",
      "Publish a robots.txt file if you need to declare crawler access rules or sitemap locations.");
  }
  for (const page of crawled) {
    const snapshot = page.audit.page || {};
    const pageUrl = page.url || page.requestedUrl || "";
    let parsedPageUrl = null;
    try { parsedPageUrl = new URL(pageUrl); } catch {}
    const pushCheck = (name, issueKey, status, detail, severity = null) => technicalChecks.push({
      name, issueKey, status, severity, url: pageUrl, affectedPageCount: status === "good" ? 0 : 1, detail
    });
    pushCheck("Robots.txt", "robots_txt", robots.found ? "good" : "warn",
      robots.found ? "A readable robots.txt file was found at the website origin." : "No readable robots.txt file was found at the website origin. Add one if you need to declare crawler access rules or sitemap locations.",
      robots.found ? null : "low");
    pushCheck("HTTPS / SSL", "https", parsedPageUrl?.protocol === "https:" ? "good" : "warn",
      parsedPageUrl?.protocol === "https:" ? "The page was retrieved over HTTPS; this confirms a successful TLS connection, not certificate expiry or chain quality." : "The final page uses HTTP rather than HTTPS.",
      parsedPageUrl?.protocol === "https:" ? null : "medium");
    pushCheck("HTTP status code", "http_status", page.status >= 200 && page.status < 400 ? "good" : "bad",
      "Final response returned HTTP " + (page.status ?? "unknown") + ".", page.status >= 400 ? "high" : null);
    pushCheck("Mobile viewport", "mobile_viewport", snapshot.viewport ? "good" : "warn",
      snapshot.viewport ? "A viewport meta declaration was found." : "No viewport meta declaration was found; add a responsive viewport declaration.",
      snapshot.viewport ? null : "medium");
    const cacheControl = String(snapshot.responseCacheControl || "");
    pushCheck("Cache-Control header", "cache_control", cacheControl ? "good" : "warn",
      cacheControl ? "Cache-Control: " + cacheControl : "No Cache-Control response header was observed. Configure caching according to the page freshness and privacy requirements.",
      cacheControl ? null : "medium");
    const encoding = String(snapshot.responseContentEncoding || "").toLowerCase();
    pushCheck("Compression (GZIP/Brotli)", "compression", /(?:br|gzip)/.test(encoding) ? "good" : "warn",
      encoding ? "Content-Encoding: " + encoding : "No gzip or Brotli Content-Encoding was observed on this response.",
      encoding ? null : "low");
    const xRobots = String(snapshot.responseRobots || "");
    pushCheck("X-Robots-Tag header", "x_robots_tag", "good",
      xRobots ? "X-Robots-Tag: " + xRobots : "No X-Robots-Tag header was sent; no additional header-level robots directive was observed.");
    pushCheck("Canonical URL", "canonical_url", page.canonical ? "good" : "warn",
      page.canonical ? "Canonical target: " + page.canonical : "No canonical link was extracted. Add one when the page has a preferred URL; absence is not automatically an indexing error.",
      page.canonical ? null : "low");
    const path = parsedPageUrl?.pathname || "";
    const pathLooksClean = path === path.toLowerCase() && !path.includes(" ");
    pushCheck("URL structure", "url_structure", pathLooksClean ? "good" : "warn",
      pathLooksClean ? "The URL path uses lowercase characters and contains no spaces." : "The URL path contains uppercase characters or spaces. Review consistency; path case can be meaningful and this is a heuristic.",
      pathLooksClean ? null : "low");
    pushCheck("Page load speed", "page_load_speed", "not_analyzed",
      "A real browser-based performance measurement was not collected in this crawler run. Use a browser lab or PageSpeed Insights for load and Core Web Vitals.");
    if (!cacheControl) add("cache_control_missing", "performance", "medium", page,
      "Cache-Control header is missing", "No Cache-Control response header was observed.",
      "Set an appropriate Cache-Control policy for HTML and static assets; choose directives based on freshness and privacy needs.");
    if (!encoding || !/(?:br|gzip)/.test(encoding)) add("compression_missing", "performance", "low", page,
      "HTTP compression was not detected", encoding ? "Observed Content-Encoding: " + encoding + "." : "No gzip or Brotli Content-Encoding was observed.",
      "Enable Brotli or gzip compression for compressible text responses where supported.");
    const headerRobots = String(snapshot.responseRobots || "");
    const metaRobots = String(snapshot.robots || "");
    const noindexMeta = /(?:^|[,\s])noindex(?:$|[,\s])/i.test(metaRobots);
    const noindexHeader = /(?:^|[,\s])noindex(?:$|[,\s])/i.test(headerRobots);
    const indexMeta = /(?:^|[,\s])index(?:$|[,\s])/i.test(metaRobots);
    const indexHeader = /(?:^|[,\s])index(?:$|[,\s])/i.test(headerRobots);
    const followMeta = /(?:^|[,\s])nofollow(?:$|[,\s])/i.test(metaRobots);
    if (noindexMeta || noindexHeader) add("page_noindex", "crawlability", "high", page, "Page carries a noindex directive",
      [noindexMeta ? "meta robots: " + metaRobots : "", noindexHeader ? "X-Robots-Tag: " + headerRobots : ""].filter(Boolean).join("; "),
      "Remove noindex only if this page is intended to be eligible for search indexing.");
    if ((noindexMeta && indexHeader) || (indexMeta && noindexHeader)) {
      add("robots_directive_conflict", "crawlability", "medium", page, "Robots directives conflict",
        "The page exposes conflicting index/noindex instructions across its meta tag or response header.",
        "Align the robots meta and X-Robots-Tag directives.");
    }
    if (followMeta) add("page_nofollow", "crawlability", "low", page, "Page carries a nofollow directive",
      "meta robots: " + metaRobots, "Remove nofollow if search engines should follow links on this page.");
    if (page.status >= 500) add("server_error", "crawlability", "critical", page, "Server error prevents page analysis",
      "Final HTTP response status: " + page.status + ".", "Restore the page response and verify the origin server.");
    else if (page.status >= 400) add("http_error", "crawlability", "high", page, "Page returned an HTTP client error",
      "Final HTTP response status: " + page.status + ".", "Restore the page or update links to a valid destination.");
    if (page.status >= 300 && page.status < 400 && page.redirects === 0) add("unresolved_redirect", "redirects", "medium", page,
      "Redirect response was not resolved", "The crawl recorded a 3xx response without a completed redirect chain.",
      "Check the Location header and destination response.");
    if (page.redirects > 1) add("redirect_chain", "redirects", "medium", page, "Redirect chain detected",
      JSON.stringify(page.redirectChain || []) + " Final destination: " + page.url, "Update internal links to point directly to the final destination.");
    if (page.error && /unsafe redirect destination/i.test(page.error)) add("redirect_cross_domain_blocked", "redirects", "high", page,
      "Cross-domain or unsafe redirect was blocked", JSON.stringify(page.redirectChain || []) + " " + page.error,
      "Verify the redirect destination independently; TargetBud intentionally did not request it.");
    if ((page.redirectChain || []).length && page.status >= 400) add("redirect_broken_destination", "redirects", "high", page,
      "Redirect chain ends at an error response", JSON.stringify(page.redirectChain) + " Final destination " + page.url + " returned HTTP " + page.status + ".",
      "Repair the final destination or update the redirect to a working URL.");
    if ((page.malformedLinkCount || 0) > 0) add("malformed_internal_urls", "url_structure", "medium", page,
      "Malformed internal URL references found", page.malformedLinkCount + " link href value(s) could not be parsed or normalized.",
      "Correct malformed href values and verify each link target.");
    if ((page.longLinkCount || 0) > 0) add("long_internal_urls", "url_structure", "low", page,
      "Unusually long internal URL references found", page.longLinkCount + " link href value(s) exceeded the 2,000-character analysis limit.",
      "Review excessive parameters and use stable, concise URLs.");

    if (page.error && /redirect loop/i.test(page.error)) add("redirect_loop", "redirects", "high", page, "Redirect loop detected",
      page.error, "Remove the loop and ensure the URL resolves to one final destination.");
    if (page.error && /redirect/i.test(page.error) && /limit/i.test(page.error)) add("redirect_limit", "redirects", "medium", page,
      "Redirect chain exceeded the safe crawl limit", page.error, "Reduce redirect hops and point links directly to the final URL.");

    // Canonical syntax, uniqueness, sitemap and link consistency.
    const canonical = String(page.canonical || "");
    const canonicalCount = snapshot.canonicalCount ?? (snapshot.canonicalValid === false ? 2 : canonical ? 1 : 0);
    if (!canonical) add("canonical_missing", "canonicalization", "low", page, "Canonical link is missing",
      "No canonical href was extracted from the page HTML.", "Add one canonical URL when this page has a preferred version.");
    if (canonicalCount > 1 || snapshot.canonicalValid === false && snapshot.canonicalError) {
      add("canonical_malformed", "canonicalization", "high", page, "Canonical markup needs correction",
        snapshot.canonicalError || canonicalCount + " canonical link elements were detected.",
        "Use one valid HTTP(S) canonical URL without credentials or fragments.");
    }
    if (canonical && !page.canonicalSameOrigin) add("canonical_external", "canonicalization", "medium", page,
      "Canonical target is external or invalid", "Observed canonical href: " + canonical.slice(0, 300),
      "Confirm the cross-domain canonical is intentional and points to a valid preferred page.");
    if (canonical && page.canonicalSameOrigin) {
      const target = pageByUrl.get(canonical);
      if (!target) add("canonical_target_not_crawled", "canonicalization", "informational", page,
        "Canonical target was not verified in this crawl", canonical + " was not among the successfully discovered crawl URLs.",
        "Verify that the canonical target resolves and is the preferred indexable URL; it was not fetched separately to preserve crawl limits.");
      if (target?.state === "failed" || target?.status >= 400) add("canonical_broken_target", "canonicalization", "high", page,
        "Canonical target returns an error", canonical + " was discovered but returned " + (target.status || "a fetch failure") + ".",
        "Point the canonical to a working preferred URL.");
      if (target?.redirects > 0) add("canonical_redirect_target", "canonicalization", "medium", page,
        "Canonical target redirects", canonical + " redirects before reaching its final destination.",
        "Use the final destination as the canonical target.");
      if (sitemapUrls.has(page.requestedUrl || page.url) && canonical !== (page.requestedUrl || page.url)) {
        add("canonical_sitemap_mismatch", "canonicalization", "medium", page,
          "Sitemap URL declares a different canonical", "Sitemap URL " + (page.requestedUrl || page.url) + " declares " + canonical + ".",
          "Align sitemap entries with the preferred canonical URL.");
      }
    }

    for (const item of snapshot.structuredDataRecommendations || []) {
      add("jsonld_recommended_properties", "structured_data", "low", page,
        "Structured data is missing recommended properties", item.type + " is missing: " + item.missing.join(", ") + ".",
        "Consider adding accurate values for these recommended Schema.org properties where they apply.");
    }
    if ((snapshot.invalidStructuredDataBlocks || 0) > 0) add("jsonld_syntax", "structured_data", "high", page,
      snapshot.invalidStructuredDataBlocks + " JSON-LD block(s) contain invalid JSON",
      snapshot.invalidStructuredDataBlocks + " of " + (snapshot.structuredDataBlocks || 0) + " detected blocks failed JSON parsing.",
      "Correct JSON syntax and validate the markup with a structured-data testing tool.");
    if ((snapshot.unknownStructuredDataTypes || 0) > 0) add("jsonld_unknown_type", "structured_data", "low", page,
      "Unrecognized structured-data type", snapshot.unknownStructuredDataTypes + " type value(s) are outside TargetBud's maintained rule set.",
      "Check type names against Schema.org; unknown does not necessarily mean invalid.");
    if ((snapshot.invalidHreflangCount || 0) > 0) add("hreflang_syntax", "international", "medium", page,
      "Invalid hreflang annotation detected", snapshot.invalidHreflangCount + " of " + (snapshot.hreflangCount || 0) + " annotations failed basic language/URL validation.",
      "Use valid language-region values and absolute HTTP(S) alternate URLs.");
    if ((snapshot.hreflangCount || 0) > 0 && snapshot.hreflangSelfReference === false) add("hreflang_missing_self", "international", "medium", page,
      "Hreflang set lacks a self-reference", "No alternate annotation points to this page's own URL.",
      "Include a self-referencing hreflang entry for each localized page.");
  }

  // Hreflang reciprocity and canonical consistency are cross-page checks.
  for (const page of crawled) {
    const snapshot = page.audit.page || {};
    const sourceUrl = page.url;
    const alternates = Array.isArray(snapshot.hreflangAlternates) ? snapshot.hreflangAlternates : [];
    for (const alternate of alternates) {
      if (!alternate.url || alternate.url === sourceUrl) continue;
      const target = pageByUrl.get(alternate.url);
      if (!target || target.state !== "crawled" || !target.audit) {
        add("hreflang_target_not_crawled", "international", "informational", page,
          "Hreflang target could not be verified",
          alternate.language + " points to " + alternate.url + ", which was not successfully analyzed in this crawl.",
          "Verify the alternate URL is reachable and returns the intended localized page.");
        continue;
      }
      const targetAlternates = target.audit.page?.hreflangAlternates || [];
      const reciprocal = targetAlternates.some(item => item.url === sourceUrl);
      if (!reciprocal) add("hreflang_nonreciprocal", "international", "medium", page,
        "Hreflang alternate is not reciprocal",
        alternate.url + " does not link back to " + sourceUrl + " in its discovered hreflang set.",
        "Add matching reciprocal hreflang annotations to both localized pages.");
      const targetCanonical = target.canonical;
      if (targetCanonical && targetCanonical !== target.url) add("hreflang_canonical_conflict", "international", "medium", page,
        "Hreflang target canonical points elsewhere",
        alternate.url + " declares canonical " + targetCanonical + ".",
        "Ensure each hreflang alternate resolves to a canonical page representing that language or region.");
    }
    const entities = snapshot.structuredDataEntities || [];
    const byId = new Map();
    for (const entity of entities) {
      if (!entity.id) continue;
      const previous = byId.get(entity.id);
      if (previous && ((previous.name && entity.name && previous.name !== entity.name) ||
        (previous.url && entity.url && previous.url !== entity.url))) {
        add("jsonld_entity_conflict", "structured_data", "medium", page,
          "Structured-data entity identifiers conflict",
          "The same @id " + entity.id + " is associated with conflicting name or URL values.",
          "Use one consistent entity definition for each @id across the page.");
        break;
      }
      byId.set(entity.id, entity);
    }
  }

  // Internal graph: edge health, anchors, page depth and link coverage.
  const nodes = graph.nodes || [];
  const edges = graph.edges || [];
  const incoming = new Map();
  const outgoing = new Map();
  const anchors = new Map();
  const incomingEdges = new Map();
  const outgoingEdges = new Map();
  const rawLinkVariants = new Map();
  for (const edge of edges) {
    if (edge.rawHref) {
      let rawVariant = null;
      try { rawVariant = normalizedVariant(new URL(edge.rawHref, edge.source).toString()); } catch {}
      if (rawVariant?.changed) {
        if (!rawLinkVariants.has(rawVariant.normalized)) rawLinkVariants.set(rawVariant.normalized, []);
        rawLinkVariants.get(rawVariant.normalized).push({ source: edge.source, raw: rawVariant.original });
        add("url_normalization_candidate", "url_structure", "informational", pageByUrl.get(edge.source),
          "Internal link contains a fragment or tracking parameter", rawVariant.original + " normalizes to " + rawVariant.normalized,
          "Prefer consistent clean internal links. Preserve query parameters that identify distinct content.", true);
      }
    }
    if (["ok", "redirect", "broken", "blocked", "non-html"].includes(edge.status)) {
      outgoing.set(edge.source, (outgoing.get(edge.source) || 0) + 1);
      incoming.set(edge.target, (incoming.get(edge.target) || 0) + 1);
      if (!outgoingEdges.has(edge.source)) outgoingEdges.set(edge.source, []);
      outgoingEdges.get(edge.source).push(edge);
      if (!incomingEdges.has(edge.target)) incomingEdges.set(edge.target, []);
      incomingEdges.get(edge.target).push(edge);
      if (!anchors.has(edge.target)) anchors.set(edge.target, []);
      if (edge.anchor?.trim()) anchors.get(edge.target).push(edge.anchor.trim());
    }
    if (edge.status === "redirect") add("link_to_redirect", "internal_links", "low",
      pageByUrl.get(edge.source), "Internal link points to a redirect",
      edge.source + " links to " + edge.target + " which redirects (" + (edge.redirects || 1) + " hop(s)).",
      "Update the link to use the final destination URL.");
    if (edge.status === "broken") add("broken_internal_link", "internal_links", "high",
      pageByUrl.get(edge.source), "Broken internal link",
      edge.source + " links to " + edge.target + " (HTTP " + (edge.httpStatus || "unavailable") + ").",
      "Repair the destination or remove/update the link.");
    if (edge.status === "blocked") add("link_to_robots_blocked", "internal_links", "medium",
      pageByUrl.get(edge.source), "Internal link points to a robots-blocked URL",
      edge.source + " links to " + edge.target + ", which the robots policy disallows.",
      "Review whether the target should be crawlable and accessible.");
    if (edge.status === "non-html") add("link_to_non_html", "internal_links", "informational",
      pageByUrl.get(edge.source), "Internal link points to a non-HTML resource",
      edge.target + " returned a non-HTML response.", "Confirm the resource type and link destination are intentional.");
    const linkedPage = pageByUrl.get(edge.target);
    if (linkedPage?.canonical && linkedPage.canonical !== linkedPage.url) add("link_to_noncanonical", "internal_links", "low",
      pageByUrl.get(edge.source), "Internal link points to a non-canonical URL",
      edge.source + " links to " + edge.target + ", whose page declares " + linkedPage.canonical + " as canonical.",
      "Update internal links to point directly to the preferred canonical URL.");
  }
  const root = nodes[0]?.url;
  for (const node of nodes) {
    if (!node.url) continue;
    const page = pageByUrl.get(node.url);
    if (node.state === "crawled" && node.depth !== null && node.depth > 3) add("deep_page", "internal_links", "low",
      page, "Page is deeply buried", "Observed crawl depth: " + node.depth + " clicks from the homepage.",
      "Consider adding a relevant link from a shallower, contextually related page.", true);
    if (node.state === "crawled" && node.url !== root && (incoming.get(node.url) || 0) === 0) add("orphan_candidate",
      "internal_links", "medium", page, "Page has no discovered incoming internal links",
      "No incoming edge was found in the crawled internal-link graph.",
      "Review whether this page should be linked from relevant navigation or content.", true);
    if (node.state === "crawled" && (outgoing.get(node.url) || 0) === 0) add("no_outgoing_internal_links",
      "internal_links", "informational", page, "No outgoing internal links discovered",
      "No same-origin HTML links were extracted from this page.",
      "Add useful contextual links where they help visitors navigate.", true);
    const targetAnchors = anchors.get(node.url) || [];
    if (targetAnchors.length && targetAnchors.every(anchor => !anchor || anchor.startsWith("http://") || anchor.startsWith("https://"))) add("weak_anchor_text",
      "internal_links", "low", page, "Links use URL-like anchor text",
      targetAnchors.length + " incoming anchor(s) use a URL or empty text.",
      "Use concise descriptive anchor text when it helps explain the destination.", true);
  }

  const linkMetrics = nodes.filter(node => node.url).map(node => {
    const inbound = incomingEdges.get(node.url) || [];
    const outbound = outgoingEdges.get(node.url) || [];
    const counts = new Map();
    for (const edge of inbound) {
      const label = String(edge.anchor || "").trim() || "(empty anchor)";
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    const topAnchors = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([text, count]) => ({ text, count }));
    return { url: node.url, depth: node.depth, incomingLinks: inbound.length, outgoingLinks: outbound.length,
      nofollowIncoming: inbound.filter(edge => edge.nofollow).length,
      uniqueAnchorTexts: counts.size, topAnchors };
  });

  // URL hygiene: tracking variants and unusually long or malformed discovered URLs.
  const variants = new Map();
  for (const node of nodes) {
    if (!node.url) continue;
    const parsed = normalizedVariant(node.url);
    if (!parsed) {
      add("malformed_discovered_url", "url_structure", "medium", { url: node.url },
        "Malformed discovered URL", "The discovered URL could not be parsed.", "Correct the source link or sitemap entry.");
      continue;
    }
    if (parsed.changed) {
      if (!variants.has(parsed.normalized)) variants.set(parsed.normalized, []);
      variants.get(parsed.normalized).push(parsed.original);
      add("url_normalization_candidate", "url_structure", "informational", { url: node.url },
        "URL contains fragment or tracking parameters",
        "Normalization candidate: " + parsed.original + " → " + parsed.normalized,
        "Use consistent clean internal links; query parameters may identify distinct content, so review before consolidating.", true);
    }
    if (node.url.length > 2000) add("long_url", "url_structure", "low", { url: node.url },
      "Unusually long URL", "URL length: " + node.url.length + " characters.",
      "Review unnecessary parameters and keep URLs manageable.");
  }
  for (const [normalized, originals] of variants) {
    if (originals.length > 1) add("duplicate_url_variants", "url_structure", "medium", { url: normalized },
      "Multiple URL variants normalize to one address", originals.slice(0, 5).join(", "),
      "Review whether these variants should resolve consistently; do not consolidate distinct query-driven content without validation.", true);
  }

  const pathVariants = new Map();
  for (const node of nodes) {
    try {
      const url = new URL(node.url);
      let path = url.pathname.toLowerCase();
      while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
      const params = [...url.searchParams.entries()].sort(([a, av], [b, bv]) => a.localeCompare(b) || av.localeCompare(bv));
      const key = url.origin.toLowerCase() + path + (params.length ? "?" + new URLSearchParams(params).toString() : "");
      if (!pathVariants.has(key)) pathVariants.set(key, new Set());
      pathVariants.get(key).add(node.url);
    } catch {}
  }
  for (const [key, urls] of pathVariants) {
    if (urls.size > 1) add("url_path_variants", "url_structure", "low", { url: [...urls][0] },
      "Case or trailing-slash URL variants discovered", [...urls].slice(0, 5).join(", "),
      "Review whether these URLs should resolve consistently. Path case can be meaningful on some servers; this is a heuristic, not proof of duplication.", true);
  }

  // Group findings into prioritized issue records.
  const groups = new Map();
  for (const finding of findings) {
    const key = finding.issueKey;
    if (!groups.has(key)) groups.set(key, { issueKey: key, category: finding.category, severity: finding.severity,
      title: finding.title, affectedUrls: [], examples: [] });
    const group = groups.get(key);
    if (finding.url && !group.affectedUrls.includes(finding.url)) group.affectedUrls.push(finding.url);
    if (group.examples.length < 10) group.examples.push({ url: finding.url, evidence: finding.evidence,
      recommendation: finding.recommendation, heuristic: finding.heuristic });
    if (SEVERITY[finding.severity] > SEVERITY[group.severity]) group.severity = finding.severity;
  }
  const issues = [...groups.values()].map(group => ({ ...group, affectedPageCount: group.affectedUrls.length }))
    .sort((a, b) => PRIORITY[a.severity] - PRIORITY[b.severity] || b.affectedPageCount - a.affectedPageCount);
  return {
    findings, issues, total: findings.length, technicalChecks,
    bySeverity: Object.fromEntries(Object.keys(SEVERITY).map(level => [level, findings.filter(item => item.severity === level).length])),
    linkMetrics,
    coverage: { crawledPages: crawled.length, discoveredUrls: nodes.length, blockedUrls: blockedNodes.length,
      graphEdges: edges.length, robotsTxtAvailable: Boolean(robots.found), robotsHttpStatus: robots.status ?? null, robotsRulesEvaluated: robots.rules?.length || 0 }
  };
}

export { buildAdvancedTechnicalFindings, normalizedVariant };
