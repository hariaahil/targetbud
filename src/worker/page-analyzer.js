export function decode(value) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).trim();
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

export function analyzeHtml(html, url, headers, status) {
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
  const missingAlt = images.filter(match => !Object.hasOwn(attributes(match[0]), "alt")).length;
  const viewport = !!meta(html, "name", "viewport");
  const htmlTag = html.match(/<html\b[^>]*>/i)?.[0] || "";
  const htmlLang = attributes(htmlTag).lang || "";
  const structuredData = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>/i.test(html);
  const noindex = /noindex/i.test(robots) || /noindex/i.test(headers.get("x-robots-tag") || "");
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
  return {
    url, checkedAt: new Date().toISOString(), checks,
    page: { status, title, description, h1Count: h1.length, imageCount: images.length, imagesWithoutAlt: missingAlt,
      canonical, robots: robots || "Not specified", ogTitle, ogDescription, viewport, htmlLang, h2Count,
      structuredData, responseRobots: headers.get("x-robots-tag") || "" }
  };
}

