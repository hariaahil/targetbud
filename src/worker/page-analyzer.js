function safeCodePoint(codePoint) {
  return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff)
    ? String.fromCodePoint(codePoint)
    : "\uFFFD";
}

export function decode(value) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => safeCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => safeCodePoint(parseInt(n, 16))).trim();
}

export function attributes(tag) {
  const result = {};
  for (const match of tag.matchAll(/([a-z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    result[match[1].toLowerCase()] = decode(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return result;
}

export function meta(html, key, value) {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attributes(match[0]);
    if ((attrs[key] || "").toLowerCase() === value) return attrs.content || "";
  }
  return "";
}

export function analyzeHtml(rawHtml, url, headers, status) {
  const html = String(rawHtml || "").replace(/<!--[\s\S]*?-->/g, " ");
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decode(titleMatch[1].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ") : "";
  const description = meta(html, "name", "description");
  const robots = meta(html, "name", "robots");
  const ogTitle = meta(html, "property", "og:title");
  const ogDescription = meta(html, "property", "og:description");
  const h1 = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
  const h2Count = [...html.matchAll(/<h2\b/gi)].length;
  const canonicalTag = [...html.matchAll(/<link\b[^>]*>/gi)].map(m => m[0])
    .find(tag => (attributes(tag).rel || "").toLowerCase().split(/\s+/).includes("canonical"));
  const canonical = canonicalTag ? attributes(canonicalTag).href || "" : "";
  const images = [...html.matchAll(/<img\b([^>]*)>/gi)];
  const missingAlt = images.filter(match => {
    const attrs = attributes(match[0]);
    if (Object.hasOwn(attrs, "alt")) return false;
    return !/\balt(?:\s*=\s*|\s|>|\/)/i.test(match[1] || "");
  }).length;
  const viewport = !!meta(html, "name", "viewport");
  const htmlTag = html.match(/<html\b[^>]*>/i)?.[0] || "";
  const htmlLang = attributes(htmlTag).lang || "";
  const structuredData = /<script\b[^>]*type\s*=\s*["']application\/ld\+json(?:\s*;[^"']*)?["'][^>]*>/i.test(html);
  const metaTags = [...html.matchAll(/<meta\b[^>]*>/gi)].map(match => attributes(match[0]));
  const noindex = /(?:^|[,\s])noindex(?:$|[,\s])/i.test(robots) || /(?:^|[,\s])noindex(?:$|[,\s])/i.test(headers.get("x-robots-tag") || "");
  const titleTags = [...html.matchAll(/<title\b[^>]*>/gi)];
  const descriptionTags = metaTags.filter(tag => (tag.name || "").toLowerCase() === "description");
  const headings = [...html.matchAll(/<h([1-6])\b[^>]*>/gi)].map(match => Number(match[1]));
  const headingHierarchyIssue = headings.some((level, index) => index > 0 && level > headings[index - 1] + 1);
  const canonicalTags = [...html.matchAll(/<link\b[^>]*>/gi)].map(match => attributes(match[0])).filter(tag => (tag.rel || "").toLowerCase().split(/\s+/).includes("canonical"));
  let canonicalError = "";
  if (canonical) { try { const target = new URL(canonical, url); if (!["http:", "https:"].includes(target.protocol) || target.username || target.password) canonicalError = "Canonical target must be a public HTTP(S) URL."; else if (target.hash) canonicalError = "Canonical target should not contain a URL fragment."; } catch { canonicalError = "Canonical href is not a valid URL."; } }
  const jsonLdBlocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(match => (attributes("<script " + match[1] + ">").type || "").toLowerCase().split(";")[0].trim() === "application/ld+json");
  let invalidJsonLd = 0;
  const structuredDataTypes = new Set();
  const structuredDataEntities = [];
  const structuredDataRecommendations = [];
  const recommendedStructuredDataProperties = { Article:["headline","author","datePublished"], NewsArticle:["headline","author","datePublished"], BlogPosting:["headline","author","datePublished"], Product:["name","offers"], Organization:["name","url"], LocalBusiness:["name","address"], WebSite:["name","url"] };
  const knownStructuredDataTypes = new Set(["Article","NewsArticle","BlogPosting","Product","Offer","Organization","LocalBusiness","WebSite","WebPage","BreadcrumbList","Person","Event","Recipe","Review","FAQPage","HowTo","VideoObject","JobPosting","Course","SoftwareApplication"]);
  for (const block of jsonLdBlocks) {
    try {
      const parsed = JSON.parse(block[2].trim());
      if (!parsed || typeof parsed !== "object") { invalidJsonLd++; continue; }
      const visit = value => {
        if (Array.isArray(value)) { value.forEach(visit); return; }
        if (!value || typeof value !== "object") return;
        const types = Array.isArray(value["@type"]) ? value["@type"] : [value["@type"]];
        for (const type of types) if (typeof type === "string") {
          const localType = type.split("/").pop().split("#").pop();
          structuredDataTypes.add(localType);
          const missing = (recommendedStructuredDataProperties[localType] || []).filter(property => value[property] == null || value[property] === "");
          if (missing.length) structuredDataRecommendations.push({ type: localType, missing });
        }
        if (value["@id"] || value.name || value.url) structuredDataEntities.push({ id: value["@id"] || "", name: typeof value.name === "string" ? value.name : "", url: typeof value.url === "string" ? value.url : "" });
        Object.values(value).forEach(visit);
      };
      visit(parsed);
    } catch { invalidJsonLd++; }
  }
  const unknownStructuredDataTypes = [...structuredDataTypes].filter(type => !knownStructuredDataTypes.has(type)).length;
  const hreflangTags = [...html.matchAll(/<link\b[^>]*>/gi)].map(match => attributes(match[0])).filter(tag => (tag.rel || "").toLowerCase().split(/\s+/).includes("alternate") && tag.hreflang);
  const hreflangAlternates = hreflangTags.map(tag => {
    try { return { language: (tag.hreflang || "").trim(), url: new URL(tag.href || "", url).toString() }; }
    catch { return { language: (tag.hreflang || "").trim(), url: tag.href || "" }; }
  });
  const invalidHreflang = hreflangTags.filter(tag => { try { const code = (tag.hreflang || "").trim(); if (!code || (code.toLowerCase() !== "x-default" && !Intl.getCanonicalLocales(code).length)) return true; return !tag.href || !["http:", "https:"].includes(new URL(tag.href, url).protocol); } catch { return true; } }).length;
  const currentUrl = new URL(url).toString();
  const hreflangSelfReference = hreflangAlternates.some(item => item.url === currentUrl);
  const metaRefresh = metaTags.some(tag => (tag["http-equiv"] || "").toLowerCase() === "refresh");
  const checks = [
    { name:"Page HTTP status", issueKey:"http_status", status:status>=200&&status<400?"good":"bad", severity:status>=400?"error":null, affectedPageCount:1, detail:"Final response returned HTTP "+status+"." },
    { name:"Page title", issueKey:"page_title", status:!title?"bad":title.length<10||title.length>60?"warn":"good", severity:!title?"error":title.length<10||title.length>60?"notice":null, affectedPageCount:1, detail:!title?"Add a descriptive HTML title.":"Title detected ("+title.length+" characters). Length is a display guideline, not a fixed Google ranking threshold." },
    { name:"Meta description", issueKey:"meta_description", status:!description?"warn":description.length<70||description.length>160?"warn":"good", severity:!description?"warning":description.length<70||description.length>160?"notice":null, affectedPageCount:1, detail:!description?"Add a useful page-specific description. Search engines may generate their own snippets.":"Description detected ("+description.length+" characters). Snippet length varies by query and device; this is a writing guideline, not a strict ranking threshold." },
    { name:"H1 heading", issueKey:"h1_heading", status:h1.length===0?"warn":h1.length>1?"warn":"good", severity:h1.length===0?"warning":h1.length>1?"notice":null, affectedPageCount:1, detail:h1.length===0?"No H1 heading was found in the returned HTML.":h1.length>1?h1.length+" H1 headings were found. Review the page hierarchy and make the main topic clear.":"One H1 heading was found." },
    { name:"Canonical URL", issueKey:"canonical_url", status:canonical?"good":"warn", severity:canonical?null:"notice", affectedPageCount:1, detail:canonical?"A canonical link is present. Its target should still be reviewed.":"No canonical link was found. Add one when the page needs a preferred URL; it is not mandatory for every page." },
    { name:"Robots directive", issueKey:"robots_noindex", status:noindex?"warn":"good", severity:noindex?"warning":null, affectedPageCount:1, detail:noindex?"A noindex directive was detected. Confirm that search engines should exclude this page.":"No noindex directive was detected in the HTML meta tag or response header." },
    { name:"Open Graph title", issueKey:"open_graph_title", status:ogTitle?"good":"warn", severity:ogTitle?null:"notice", affectedPageCount:1, detail:ogTitle?"Social sharing title found.":"No og:title was found. This affects social previews rather than being a direct search ranking requirement." },
    { name:"Open Graph description", issueKey:"open_graph_description", status:ogDescription?"good":"warn", severity:ogDescription?null:"notice", affectedPageCount:1, detail:ogDescription?"Social sharing description found.":"No og:description was found. This is a social-preview recommendation." },
    { name:"Mobile viewport", issueKey:"mobile_viewport", status:viewport?"good":"warn", severity:viewport?null:"warning", affectedPageCount:1, detail:viewport?"A mobile viewport declaration was found.":"Add a responsive mobile viewport meta tag." },
    { name:"Image alt text", issueKey:"image_alt", status:missingAlt===0?"good":"warn", severity:missingAlt===0?null:"warning", affectedPageCount:1, detail:images.length?missingAlt+" of "+images.length+" images are missing an alt attribute. Empty alt text is valid for decorative images.":"No images were found in the returned HTML." },
    { name:"Structured data", issueKey:"structured_data", status:structuredData?"good":"warn", severity:structuredData?null:"notice", affectedPageCount:1, detail:structuredData?"JSON-LD structured data was detected. Detection does not mean the markup is valid or eligible for a rich result.":"No JSON-LD structured data was detected. Structured data is useful when relevant, but not required on every page." },
    { name:"HTML language", issueKey:"html_language", status:htmlLang?"good":"warn", severity:htmlLang?null:"notice", affectedPageCount:1, detail:htmlLang?"The document language is set to "+htmlLang+".":"No html lang attribute was found. Add the primary document language for accessibility and language identification." }
  ];
  checks.push(
    { name:"Duplicate title tags", issueKey:"duplicate_title_tags", status:titleTags.length>1?"bad":"good", severity:titleTags.length>1?"error":null, affectedPageCount:1, detail:titleTags.length>1?titleTags.length+" title elements were found; keep one clear document title.":"No duplicate title elements were found." },
    { name:"Duplicate meta descriptions", issueKey:"duplicate_meta_descriptions", status:descriptionTags.length>1?"warn":"good", severity:descriptionTags.length>1?"warning":null, affectedPageCount:1, detail:descriptionTags.length>1?descriptionTags.length+" description meta tags were found; keep one.":"No duplicate description tags were found." },
    { name:"Heading hierarchy", issueKey:"heading_hierarchy", status:headingHierarchyIssue?"warn":"good", severity:headingHierarchyIssue?"notice":null, affectedPageCount:1, detail:headingHierarchyIssue?"Heading levels skip one or more levels. Review the document outline.":"No skipped heading levels were detected." },
    { name:"Canonical validation", issueKey:"canonical_validation", status:canonicalTags.length>1||canonicalError?"bad":"good", severity:canonicalTags.length>1||canonicalError?"error":null, affectedPageCount:1, detail:canonicalTags.length>1?"Multiple canonical link elements were found.":canonicalError||"Canonical markup is syntactically valid." },
    { name:"Structured data JSON-LD", issueKey:"structured_data_json", status:!jsonLdBlocks.length?"warn":invalidJsonLd?"bad":"good", severity:!jsonLdBlocks.length?"notice":invalidJsonLd?"error":null, affectedPageCount:1, detail:!jsonLdBlocks.length?"No JSON-LD was detected; it is optional when not relevant.":invalidJsonLd?invalidJsonLd+" of "+jsonLdBlocks.length+" JSON-LD blocks contain invalid JSON.":jsonLdBlocks.length+" JSON-LD blocks contain valid JSON; schema eligibility is not evaluated." },
    { name:"Hreflang annotations", issueKey:"hreflang_validation", status:invalidHreflang?"warn":"good", severity:invalidHreflang?"warning":null, affectedPageCount:1, detail:hreflangTags.length?invalidHreflang+" of "+hreflangTags.length+" hreflang annotations appear invalid. Reciprocal references are not checked.":"No hreflang annotations were found; these are only needed for localized variants." },
    { name:"Meta refresh redirect", issueKey:"meta_refresh", status:metaRefresh?"warn":"good", severity:metaRefresh?"warning":null, affectedPageCount:1, detail:metaRefresh?"A meta refresh directive was found. Prefer a server-side HTTP redirect.":"No meta refresh redirect was detected." }
  );
  const responseCacheControl = headers.get("cache-control") || "";
  const responseContentEncoding = headers.get("content-encoding") || "";
  const urlObject = new URL(url);
  const cleanUrlPath = urlObject.pathname === urlObject.pathname.toLowerCase() && !urlObject.pathname.includes(" ");
  checks.push(
    { name:"HTTPS", issueKey:"https", status:urlObject.protocol==="https:"?"good":"warn", severity:urlObject.protocol==="https:"?null:"warning", affectedPageCount:1, detail:urlObject.protocol==="https:"?"The page was retrieved over HTTPS; certificate expiry and chain quality are not measured.":"The final page uses HTTP rather than HTTPS." },
    { name:"Cache-Control header", issueKey:"cache_control", status:responseCacheControl?"good":"warn", severity:responseCacheControl?null:"notice", affectedPageCount:1, detail:responseCacheControl?"Cache-Control: "+responseCacheControl:"No Cache-Control response header was observed. Configure caching according to content freshness and privacy needs." },
    { name:"Compression (GZIP/Brotli)", issueKey:"compression", status:/(?:br|gzip)/i.test(responseContentEncoding)?"good":"warn", severity:/(?:br|gzip)/i.test(responseContentEncoding)?null:"notice", affectedPageCount:1, detail:responseContentEncoding?"Content-Encoding: "+responseContentEncoding:"No gzip or Brotli Content-Encoding was observed on this response." },
    { name:"X-Robots-Tag header", issueKey:"x_robots_tag", status:"good", severity:null, affectedPageCount:1, detail:headers.get("x-robots-tag")?"X-Robots-Tag: "+headers.get("x-robots-tag"):"No X-Robots-Tag header was sent; no additional header-level robots directive was observed." },
    { name:"URL structure", issueKey:"url_structure", status:cleanUrlPath?"good":"warn", severity:cleanUrlPath?null:"notice", affectedPageCount:1, detail:cleanUrlPath?"The URL path uses lowercase characters and contains no spaces.":"The URL path contains uppercase characters or spaces. Review consistency; path case can be meaningful, so this is a heuristic." }
  );
  return {
    url, checkedAt: new Date().toISOString(), checks,
    page: { status, title, description, h1Count: h1.length, imageCount: images.length, imagesWithoutAlt: missingAlt,
      canonical, canonicalValid: !!canonical && canonicalTags.length === 1 && !canonicalError, canonicalError, robots: robots || "Not specified", ogTitle, ogDescription, viewport, htmlLang, h2Count, headingLevels: headings, headingHierarchyIssue,
      structuredData, structuredDataBlocks: jsonLdBlocks.length, invalidStructuredDataBlocks: invalidJsonLd, structuredDataTypes: [...structuredDataTypes], unknownStructuredDataTypes, structuredDataEntities: structuredDataEntities.slice(0, 100), structuredDataRecommendations: structuredDataRecommendations.slice(0, 100), canonicalCount: canonicalTags.length, hreflangCount: hreflangTags.length, hreflangAlternates, hreflangSelfReference: hreflangTags.length ? hreflangSelfReference : null, invalidHreflangCount: invalidHreflang, metaRefresh, responseRobots: headers.get("x-robots-tag") || "", responseCacheControl: headers.get("cache-control") || "", responseContentEncoding: headers.get("content-encoding") || "", responseContentType: headers.get("content-type") || "" }
  };
}

