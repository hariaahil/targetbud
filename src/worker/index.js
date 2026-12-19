const MAX_HTML_BYTES = 1_500_000;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 8_000;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer"
    }
  });
}
function decode(value) {
  return value.replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'")
    .replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).trim();
}
function attr(tag, key) {
  const all = [...tag.matchAll(/([a-z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)];
  const item = all.find(x => x[1].toLowerCase() === key.toLowerCase());
  return item ? decode(item[2] ?? item[3] ?? "") : "";
}
function meta(html, key, value) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    if (attr(tag,key).toLowerCase() === value) return attr(tag,"content");
  }
  return "";
}
function privateHost(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g,"");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") ||
      h.endsWith(".internal") || h === "metadata.google.internal") return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    const p=h.split(".").map(Number), [a,b,c]=p;
    if(p.some(x=>x<0||x>255)) return true;
    return a===0||a===10||a===127||a>=224||(a===100&&b>=64&&b<=127)||
      (a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&(b===0||b===168))||
      (a===198&&(b===18||b===19||b===51))||(a===203&&b===0);
  }
  if (h.includes(":")) {
    const v=h.toLowerCase();
    return v==="::"||v==="::1"||v.startsWith("fc")||v.startsWith("fd")||
      v.startsWith("fe8")||v.startsWith("fe9")||v.startsWith("fea")||
      v.startsWith("feb")||v.startsWith("ff")||v.startsWith("::ffff:");
  }
  return false;
}
function validateUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { throw new Error("Enter a complete URL, such as https://example.com."); }
  if (!["http:","https:"].includes(u.protocol) || u.username || u.password ||
      (u.port && !((u.protocol==="http:"&&u.port==="80")||(u.protocol==="https:"&&u.port==="443"))) ||
      privateHost(u.hostname) || !u.hostname.includes(".")) {
    throw new Error("Only public HTTP or HTTPS website URLs are supported.");
  }
  return u;
}
async function fetchHtml(raw) {
  let url=validateUrl(raw);
  for(let hop=0;hop<=MAX_REDIRECTS;hop++) {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),TIMEOUT_MS);
    let response;
    try {
      response=await fetch(url.toString(),{
        method:"GET",redirect:"manual",signal:controller.signal,
        headers:{"user-agent":"TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)","accept":"text/html,application/xhtml+xml;q=0.9"}
      });
    } catch(e) {
      if(e.name==="AbortError") throw new Error("The website took too long to respond.");
      throw new Error("The website could not be reached. Check that it is publicly accessible.");
    } finally { clearTimeout(timer); }
    if([301,302,303,307,308].includes(response.status)) {
      const location=response.headers.get("location");
      if(!location||hop===MAX_REDIRECTS) throw new Error("The website redirected too many times.");
      url=validateUrl(new URL(location,url).toString());
      continue;
    }
    if(!response.ok) throw new Error("Website returned HTTP "+response.status+".");
    const type=response.headers.get("content-type")||"";
    if(!/text\/html|application\/xhtml\+xml/i.test(type)) throw new Error("The URL did not return an HTML page.");
    const reader=response.body?.getReader();
    if(!reader) throw new Error("The website returned an empty response.");
    const chunks=[]; let size=0;
    while(true) {
      const {done,value}=await reader.read(); if(done) break;
      size+=value.byteLength;
      if(size>MAX_HTML_BYTES) { await reader.cancel(); throw new Error("The page exceeds the 1.5 MB analysis limit."); }
      chunks.push(value);
    }
    const bytes=new Uint8Array(size); let offset=0;
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    return {html:new TextDecoder().decode(bytes),url:url.toString(),headers:response.headers};
  }
  throw new Error("Unable to retrieve this page.");
}
async function analyze(request) {
  if(request.method!=="POST") return json({error:"Method not allowed."},405);
  let body; try { body=await request.json(); } catch { return json({error:"Request body must be valid JSON."},400); }
  if(typeof body?.url!=="string"||body.url.length>2048) return json({error:"Enter a valid website URL."},400);
  try {
    const {html,url,headers}=await fetchHtml(body.url);
    const titleMatch=html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const title=titleMatch?decode(titleMatch[1].replace(/<[^>]*>/g," ").replace(/\s+/g," ")).trim():"";
    const description=meta(html,"name","description");
    const robots=meta(html,"name","robots");
    const ogTitle=meta(html,"property","og:title");
    const ogDescription=meta(html,"property","og:description");
    const h1=[...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(x=>decode(x[1].replace(/<[^>]*>/g," ").replace(/\s+/g," ")).trim()).filter(Boolean);
    const canonicalTag=(html.match(/<link\b[^>]*>/gi)||[]).find(tag=>attr(tag,"rel").toLowerCase().split(/\s+/).includes("canonical"));
    const canonical=canonicalTag?attr(canonicalTag,"href"):"";
    const images=[...html.matchAll(/<img\b([^>]*)>/gi)];
    const missingAlt=images.filter(x=>!(/\salt\s*=/i.test(x[1]))).length;
    const viewport=!!meta(html,"name","viewport");
    const htmlTag=html.match(/<html\b[^>]*>/i)?.[0]||"";
    const lang=attr(htmlTag,"lang");
    const h2Count=[...html.matchAll(/<h2\b/gi)].length;
    const schema=/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>/i.test(html);
    const noindex=/noindex/i.test(robots)||/noindex/i.test(headers.get("x-robots-tag")||"");
    const checks=[
      {name:"Page title",status:title.length>=10&&title.length<=60?"good":title?"warn":"bad",detail:title? "A title is present. Aim for a clear title around 50–60 characters.":"Add a descriptive HTML title."},
      {name:"Meta description",status:description.length>=70&&description.length<=160?"good":description?"warn":"bad",detail:description?"A description is present. Keep it useful and concise.":"Add a unique meta description."},
      {name:"H1 heading",status:h1.length===1?"good":h1.length?"warn":"bad",detail:h1.length===1?"One primary H1 was found.":h1.length?"Multiple H1 headings found; check the page hierarchy.":"Add a clear H1 heading."},
      {name:"Canonical URL",status:canonical?"good":"warn",detail:canonical?"A canonical link is present.":"Consider adding a canonical URL."},
      {name:"Robots directive",status:noindex?"warn":"good",detail:noindex?"A noindex directive was detected. Confirm this is intentional.":"No noindex directive was detected."},
      {name:"Open Graph title",status:ogTitle?"good":"warn",detail:ogTitle?"Social sharing title found.":"Add og:title for social previews."},
      {name:"Open Graph description",status:ogDescription?"good":"warn",detail:ogDescription?"Social sharing description found.":"Add og:description for social previews."},
      {name:"Mobile viewport",status:viewport?"good":"bad",detail:viewport?"A mobile viewport declaration was found.":"Add a responsive viewport meta tag."},
      {name:"Image alt text",status:missingAlt===0?"good":"warn",detail:images.length?missingAlt+" of "+images.length+" images are missing an alt attribute.":"No images were found in the returned HTML."},
      {name:"Structured data",status:schema?"good":"warn",detail:schema?"JSON-LD structured data was found.":"No JSON-LD structured data was detected."},
      {name:"HTML language",status:lang?"good":"warn",detail:lang?"The document language is set to "+lang+".":"Set a valid lang attribute on the html element."}
    ];
    return json({url,checkedAt:new Date().toISOString(),checks,page:{title,description,h1Count:h1.length,imageCount:images.length,imagesWithoutAlt:missingAlt,canonical,robots:robots||"Not specified",ogTitle,ogDescription,viewport,htmlLang:lang,h2Count,structuredData,responseRobots:headers.get("x-robots-tag")||""}});
  } catch(e) { return json({error:e.message||"The page could not be analyzed."},400); }
}
const COMING_SOON=new Set(["deep-audit","seo-agency","seo-backlink-monitor","seo-competitor-monitor","seo-crawl-jobs","seo-crawl-worker","seo-enhancements","seo-gbp","seo-history","seo-report-delivery","seo-suite","seo-tracking","serp","technical"]);
export default {
  async fetch(request,env,ctx) {
    const url=new URL(request.url);
    if(url.pathname==="/api/health") return json({ok:true,service:"targetbud-seo",runtime:"cloudflare-workers"});
    if(url.pathname==="/api/analyze") return analyze(request);
    const match=url.pathname.match(/^\/api\/([^/]+)\/?$/);
    if(match&&COMING_SOON.has(match[1])) return json({comingSoon:true,feature:match[1],message:"This integration is not enabled yet. We are bringing it to TargetBud soon."},501);
    if(url.pathname.startsWith("/api/")) return json({error:"API route not found."},404);

    // One production Worker serves both public hostnames.
    // The SEO hostname receives its own built HTML entry while sharing assets and API.
    const isSeoHost = url.hostname.toLowerCase() === "seo.targetbud.com";
    if (isSeoHost && (url.pathname === "/" || url.pathname === "/tools/seo-analyzer")) {
      const seoUrl = new URL("/seo-analyzer.html", request.url);
      return env.ASSETS.fetch(new Request(seoUrl, request));
    }
    return env.ASSETS.fetch(request);
  }
};
