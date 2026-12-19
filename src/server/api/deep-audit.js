import { createHash } from "node:crypto";

const TIMEOUT = 6000, MAX_BYTES = 900000, MAX_PAGES = 25, MAX_DEPTH = 3, MAX_CRAWL_FETCHES = 28, MAX_CRAWL_DURATION_MS = 18000, MAX_REQUESTS = 24;
const buckets = new Map();
let active = 0;

function publicTarget(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new Error("Enter a valid website URL."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443")))) {
    throw new Error("Only public HTTP(S) URLs on standard ports are supported.");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || !host.includes(".") || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host.endsWith(".test") || host.endsWith(".invalid") ||
      host.endsWith(".example") || host.endsWith(".onion") || host.endsWith(".arpa") ||
      /^[0-9.]+$/.test(host) || host.includes(":")) {
    throw new Error("Only publicly accessible domain names can be analyzed.");
  }
  url.hash = "";
  return url;
}

async function readResponse(response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw new Error("Response too large");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(bytes);
}

async function safeGet(raw) {
  let url = publicTarget(raw);
  for (let hop = 0; hop <= 3; hop++) {
    const response = await fetch(url.toString(), {
      method: "GET",
      redirect: "manual",
      headers: {
        "user-agent": "TargetBudSEOAnalyzer/1.0 (+https://targetbud.com)",
        accept: "text/html,application/xhtml+xml,application/xml,text/plain;q=0.8,*/*;q=0.3"
      },
      signal: AbortSignal.timeout(TIMEOUT)
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || hop === 3) throw new Error("Redirect limit");
      url = publicTarget(new URL(location, url).toString());
      continue;
    }
    const body = await readResponse(response);
    return {
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      body,
      url: url.toString()
    };
  }
  throw new Error("Fetch failed");
}
function attr(tag,key){const m=[...tag.matchAll(/([a-z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].find(x=>x[1].toLowerCase()===key);return (m?.[2]??m?.[3]??"").replace(/&amp;/g,"&").trim()}
function title(html){return (html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"").replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim()}
function meta(html,name){for(const t of html.match(/<meta\b[^>]*>/gi)||[])if(attr(t,"name").toLowerCase()===name)return attr(t,"content");return ""}
function links(html,base){const out=new Set();for(const m of html.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi)){try{const u=new URL(m[1]||m[2]||m[3],base);if(["http:","https:"].includes(u.protocol)){u.hash="";out.add(u.toString())}}catch{}}return [...out]}
export function normalizeCrawlUrl(raw, base) {
  const url = new URL(raw, base);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  if ((url.protocol === "https:" && url.port === "443") || (url.protocol === "http:" && url.port === "80")) url.port = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_[a-z0-9_]+|gclid|dclid|fbclid|msclkid|mc_cid|mc_eid)$/i.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url.toString();
}
export function parseRobotsRules(text, agent = "TargetBudSEOAnalyzer") {
  const groups = [];
  let current = null;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.split("#", 1)[0].trim();
    const i = line.indexOf(":");
    if (!line || i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const value = line.slice(i + 1).trim();
    if (key === "user-agent" && value) {
      if (!current || current.hasRule) { current = { agents: [], rules: [], hasRule: false }; groups.push(current); }
      current.agents.push(value.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && current) {
      current.hasRule = true;
      if (value) current.rules.push({ allow: key === "allow", path: value });
    }
  }
  const exact = groups.filter(group => group.agents.includes(agent.toLowerCase()));
  const selected = exact.length ? exact : groups.filter(group => group.agents.includes("*"));
  return selected.flatMap(group => group.rules);
}
export function robotsAllows(path, rules = []) {
  let winner = null;
  for (const rule of rules) {
    const terminal = rule.path.endsWith("$");
    const pattern = terminal ? rule.path.slice(0, -1) : rule.path;
    const escaped = pattern.split("*").map(part => part.replace(/[.+?^$()|[\]\\]/g, "\\$&")).join(".*");
    let matched = false;
    try { matched = new RegExp("^" + escaped + (terminal ? "$" : "")).test(path); } catch {}
    if (!matched) continue;
    if (!winner || rule.path.length > winner.path.length ||
        (rule.path.length === winner.path.length && rule.allow && !winner.allow)) winner = rule;
  }
  return !winner || winner.allow;
}
function crawlableLinks(html, base) {
  const out = new Set();
  for (const match of html.matchAll(/<a\b[^>]*>/gi)) {
    const rel = attr(match[0], "rel").toLowerCase().split(/\s+/);
    if (rel.includes("nofollow")) continue;
    const href = attr(match[0], "href");
    if (!href || /^(mailto:|tel:|javascript:|data:)/i.test(href)) continue;
    try {
      const url = new URL(href, base);
      if (["http:", "https:"].includes(url.protocol)) { url.hash = ""; out.add(url.toString()); }
    } catch {}
  }
  return [...out];
}
function schemaDiagnostics(html){
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>/application\/ld\+json/i.test(m[1]));
  const required={
    Organization:["name"],LocalBusiness:["name","address"],Product:["name","image"],Article:["headline","author","datePublished"],
    NewsArticle:["headline","author","datePublished"],BlogPosting:["headline","author","datePublished"],Event:["name","startDate","location"],
    Recipe:["name","image","recipeIngredient","recipeInstructions"],JobPosting:["title","description","datePosted","hiringOrganization","jobLocation"],
    Course:["name","description","provider"],SoftwareApplication:["name","offers"],Review:["itemReviewed","reviewRating","author"]
  };
  const nodes=[];
  const walk=(value)=>{if(!value||typeof value!=="object")return;if(Array.isArray(value)){value.forEach(walk);return}if(value["@type"]){const types=Array.isArray(value["@type"])?value["@type"]:[value["@type"]];for(const type of types){const short=String(type).split("/").pop();const missing=(required[short]||[]).filter(k=>value[k]===undefined||value[k]===null||value[k]==="");nodes.push({type:short,missingRequired:missing,knownType:!!required[short]});}}if(value["@graph"])walk(value["@graph"]);};
  const errors=[];for(const m of scripts){try{walk(JSON.parse(m[2]))}catch{errors.push("Invalid JSON-LD syntax")}}
  return {nodes,syntaxErrors:errors,knownTypeNodes:nodes.filter(n=>n.knownType).length,missingRequired:nodes.flatMap(n=>n.missingRequired.map(property=>({type:n.type,property})))};
}
export function extractBrowserRunHtml(payload) {
  if (typeof payload === "string" && /<(?:!doctype\\s+html|html|head|body)\\b/i.test(payload)) return payload;
  if (!payload || typeof payload !== "object") return null;
  const candidates = [
    payload.html,
    payload.content,
    payload.result,
    payload.result?.html,
    payload.result?.content,
    payload.data?.html,
    payload.data?.content,
    payload.data?.result
  ];
  return candidates.find(value => typeof value === "string" &&
    /<(?:!doctype\\s+html|html|head|body)\\b/i.test(value)) || null;
}

async function renderWithBrowserRun(env, url) {
  if (typeof env?.BROWSER?.quickAction !== "function") {
    return { configured: false, available: false, message: "JavaScript rendering is not configured for this Worker." };
  }
  const startedAt = Date.now();
  try {
    const response = await env.BROWSER.quickAction("content", {
      url,
      gotoOptions: { waitUntil: "networkidle2", timeout: 12000 },
      rejectResourceTypes: ["image", "media", "font"]
    });
    const raw = typeof response?.text === "function"
      ? await response.text()
      : JSON.stringify(response ?? {});
    let payload = raw;
    try { payload = JSON.parse(raw); } catch {}
    if (response?.ok === false || (Number(response?.status) >= 400)) {
      const detail = payload?.errors?.[0]?.message || payload?.error || "Browser Run could not render this page.";
      throw new Error(String(detail).slice(0, 240));
    }
    const html = extractBrowserRunHtml(payload);
    if (!html) throw new Error("Browser Run returned no rendered HTML.");
    return {
      configured: true,
      available: true,
      html,
      durationMs: Date.now() - startedAt,
      browserMsUsed: Number(response?.headers?.get?.("X-Browser-Ms-Used") || 0) || null
    };
  } catch (error) {
    return {
      configured: true,
      available: false,
      message: String(error?.message || "JavaScript rendering was unavailable.").slice(0, 300),
      durationMs: Date.now() - startedAt
    };
  }
}

function compareRenderedPage(initialPage, renderedPage) {
  const fields = [
    ["title", initialPage.title, renderedPage.title],
    ["description", initialPage.description, renderedPage.description],
    ["H1 headings", initialPage.h1.length, renderedPage.h1.length],
    ["canonical", initialPage.canonical, renderedPage.canonical],
    ["robots directive", initialPage.robots, renderedPage.robots],
    ["word count", initialPage.wordCount, renderedPage.wordCount],
    ["internal links", initialPage.internalLinks, renderedPage.internalLinks]
  ];
  return fields.filter(([,before,after]) => String(before ?? "") !== String(after ?? ""))
    .map(([field,before,after]) => ({ field, before: before ?? "", after: after ?? "" }));
}

function pageData(html,url){
  const text=html.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<[^>]+>/gi," ").replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
  const h1=[...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(x=>x[1].replace(/<[^>]+>/g," ").trim());
  const h2=[...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)].map(x=>x[1].replace(/<[^>]+>/g," ").trim());
  const canonicalTag=(html.match(/<link\b[^>]*>/gi)||[]).find(t=>attr(t,"rel").toLowerCase().split(/\s+/).includes("canonical"));
  const canonical=canonicalTag?attr(canonicalTag,"href"):"";
  const hreflang=(html.match(/<link\b[^>]*>/gi)||[]).filter(t=>attr(t,"rel").toLowerCase().split(/\s+/).includes("alternate")&&attr(t,"hreflang")).map(t=>({lang:attr(t,"hreflang"),href:attr(t,"href")}));
  const prevNext=(html.match(/<link\b[^>]*>/gi)||[]).filter(t=>["prev","next"].includes(attr(t,"rel").toLowerCase())).map(t=>({rel:attr(t,"rel").toLowerCase(),href:attr(t,"href")}));
  const imgs=[...html.matchAll(/<img\b([^>]*)>/gi)];
  const jsonLd=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>/application\/ld\+json/i.test(m[1])).map(m=>{try{return {valid:true,type:(JSON.parse(m[2])["@type"]||"Unknown")}}catch{return {valid:false,type:"Invalid JSON"}}});
  const words=text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)||[];
  const counts={};for(const w of words)counts[w]=(counts[w]||0)+1;
  const keywords=Object.entries(counts).filter(([w])=>!["the","and","for","with","that","this","from","your","you","are","was","were","have","has","not","but","all","can","our","their","will","into","about","more","than","when","what","how","why","www","http","https"].includes(w)).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([word,count])=>({word,count}));
  const allLinks=links(html,url);
  return {url,title:title(html),description:meta(html,"description"),robots:meta(html,"robots"),wordCount:words.length,h1,h2Count:h2.length,canonical,hreflang,prevNext,
    images:imgs.length,imagesMissingAlt:imgs.filter(m=>!(/\salt\s*=/.test(m[1]))).length,structuredData:jsonLd,schemaDiagnostics:schemaDiagnostics(html),keywords,
    internalLinks:allLinks.filter(x=>new URL(x).origin===new URL(url).origin).length,externalLinks:allLinks.filter(x=>new URL(x).origin!==new URL(url).origin).length,links:allLinks};
}
const dailyFallback=new Map();
async function quotaIdentity(req,ip){
  const token=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  const base=process.env.SUPABASE_URL,anon=process.env.SUPABASE_ANON_KEY;
  if(token&&base&&anon){try{const r=await fetch(base.replace(/\/$/,"")+"/auth/v1/user",{headers:{apikey:anon,Authorization:"Bearer "+token},signal:AbortSignal.timeout(3000)});if(r.ok){const u=await r.json();if(u.id)return "user:"+u.id}}catch{}}
  return "ip:"+ip;
}
async function reserveDaily(identity){
  const base=String(process.env.SUPABASE_URL||"").replace(/\/$/,"");
  const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!service)return {allowed:null,key:null};
  const identity_hash=createHash("sha256").update(identity).digest("hex");
  const usage_date=new Date().toISOString().slice(0,10);
  let r;
  try {
    r=await fetch(base+"/rest/v1/seo_deep_audit_usage",{method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({identity_hash,usage_date}),signal:AbortSignal.timeout(4000)});
  } catch {
    return {allowed:null,key:{identity_hash,usage_date}};
  }
  if(r.status===409)return {allowed:false,key:{identity_hash,usage_date}};
  if(!r.ok)return {allowed:null,key:{identity_hash,usage_date}};
  return {allowed:true,key:{identity_hash,usage_date}};
}
async function finishDaily(key,success){
  if(success||!key)return;
  const base=String(process.env.SUPABASE_URL||"").replace(/\/$/,"");
  const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!service)return;
  const q=new URLSearchParams({identity_hash:"eq."+key.identity_hash,usage_date:"eq."+key.usage_date});
  await fetch(base+"/rest/v1/seo_deep_audit_usage?"+q,{method:"DELETE",headers:{apikey:service,Authorization:"Bearer "+service},signal:AbortSignal.timeout(4000)}).catch(()=>{});
}
async function readJobControl(jobId,workerToken){
  const base=String(process.env.SUPABASE_URL||"").replace(/\/$/,""),key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!key)return null;
  const q=new URLSearchParams({id:"eq."+jobId,worker_token:"eq."+workerToken,select:"status,pause_requested,cancel_requested"});
  const r=await fetch(base+"/rest/v1/seo_crawl_jobs?"+q,{headers:{apikey:key,Authorization:"Bearer "+key},signal:AbortSignal.timeout(2500)});
  if(!r.ok)return null;const rows=await r.json();return rows[0]||null;
}
async function writeJobProgress(jobId,workerToken,progress,stage){
  const base=String(process.env.SUPABASE_URL||"").replace(/\/$/,""),key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!base||!key)return;
  const q=new URLSearchParams({id:"eq."+jobId,worker_token:"eq."+workerToken,status:"eq.running"});
  await fetch(base+"/rest/v1/seo_crawl_jobs?"+q,{method:"PATCH",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({progress,stage,updated_at:new Date().toISOString(),lease_expires_at:new Date(Date.now()+55000).toISOString()}),signal:AbortSignal.timeout(2500)}).catch(()=>{});
}
async function rate(ip){
  const url=process.env.UPSTASH_REDIS_REST_URL,token=process.env.UPSTASH_REDIS_REST_TOKEN;
  if(url&&token){try{const key="targetbud:seo:deep:"+createHash("sha256").update(ip).digest("hex");const r=await fetch(url.replace(/\/$/,"")+"/pipeline",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify([["INCR",key],["EXPIRE",key,60]]),signal:AbortSignal.timeout(2500)});if(!r.ok)return null;const d=await r.json();const n=Number(d?.[0]?.result);return Number.isFinite(n)?n<=MAX_REQUESTS:null}catch{return null}}
  if((process.env.TARGETBUD_ENV==="production"||process.env.VERCEL_ENV==="production"))return null;
  const now=Date.now();for(const [k,v] of buckets)if(v.until<=now)buckets.delete(k);
  const b=buckets.get(ip);if(!b||b.until<=now){buckets.set(ip,{n:1,until:now+60000});return true}if(b.n>=MAX_REQUESTS)return false;b.n++;return true;
}
export default async function handler(req,res,env={}){
  res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
  if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Method not allowed."})}
  const ip=String(req.headers["x-vercel-forwarded-for"]||req.headers["x-forwarded-for"]||req.socket?.remoteAddress||"unknown").split(",")[0].trim();
  const internal=!!process.env.CRON_SECRET&&req.headers.authorization==="Bearer "+process.env.CRON_SECRET;
  const jobId=String(req.body?.jobId||""),workerToken=String(req.body?.workerToken||"");
  if(internal){
    if(!/^[0-9a-f-]{36}$/i.test(jobId)||!/^[0-9a-f-]{36}$/i.test(workerToken))return res.status(401).json({error:"Invalid internal crawl-job credentials."});
    const control=await readJobControl(jobId,workerToken);
    if(!control||control.status!=="running"||control.cancel_requested||control.pause_requested)return res.status(409).json({error:"Crawl job is no longer runnable."});
  }
  let dailyKey=null,dailyCommitted=false;
  if(!internal){
    const allowed=req.cloudflareRateLimitApplied?true:await rate(ip);if(allowed===null)return res.status(503).json({error:"Deep audit is temporarily unavailable."});if(!allowed)return res.status(429).json({error:"Audit limit reached; try again in a minute."});
    const quota=await reserveDaily(await quotaIdentity(req,ip));if(quota.allowed===null)return res.status(503).json({error:"Daily crawl limits are temporarily unavailable."});if(!quota.allowed)return res.status(429).json({error:"You have used your one deep crawl for the last 24 hours. Try again tomorrow."});dailyKey=quota.key;
  }
  if(active>=1){if(dailyKey)await finishDaily(dailyKey,false);dailyKey=null;return res.status(503).json({error:"A deep audit is already running. Try again shortly."});}active++;
  try{
    const raw=req.body?.url;if(typeof raw!=="string"||raw.length>2048)return res.status(400).json({error:"Enter a valid URL."});
    let start;try{start=new URL(raw)}catch{return res.status(400).json({error:"Enter a complete URL."})}
    if(!["http:","https:"].includes(start.protocol))return res.status(400).json({error:"Only HTTP and HTTPS are supported."});
    const robots=await safeGet(start.origin+"/robots.txt").catch(()=>null);
    const robotsRules=parseRobotsRules(robots?.body||"");
    if(!robotsAllows(start.pathname+start.search,robotsRules))return res.status(403).json({error:"robots.txt disallows the start URL for TargetBudSEOAnalyzer. The crawl was stopped without fetching the page."});
    const root=await safeGet(start.toString());if(root.status<200||root.status>=300||!/(text\/html|application\/xhtml\+xml)/i.test(root.headers["content-type"]||""))throw new Error("The start URL did not return an HTML page.");
    const base=new URL(root.url),rootPage=pageData(root.body,root.url);rootPage.depth=0;
    const sitemapRefs=[...(robots?.body||"").matchAll(/^\s*Sitemap:\s*(\S+)/gim)].map(m=>m[1]);
    const sitemapQueue=[base.origin+"/sitemap.xml",...sitemapRefs];
    const sitemapSeen=new Set(),sitemapPages=new Set();
    let sitemapDocumentsChecked=0,sitemapValidDocuments=0,sitemapFailedDocuments=0;
    while(sitemapQueue.length&&sitemapDocumentsChecked<8&&sitemapPages.size<5000){
      let sitemapUrl;
      try{sitemapUrl=new URL(sitemapQueue.shift(),base.origin);if(sitemapUrl.origin!==base.origin||!["http:","https:"].includes(sitemapUrl.protocol))continue;sitemapUrl.hash="";}catch{continue}
      const sitemapKey=sitemapUrl.toString();if(sitemapSeen.has(sitemapKey))continue;sitemapSeen.add(sitemapKey);sitemapDocumentsChecked++;
      const sitemapResponse=await safeGet(sitemapKey).catch(()=>null);
      if(!sitemapResponse||sitemapResponse.status<200||sitemapResponse.status>=300){sitemapFailedDocuments++;continue}
      const isSitemapIndex=/<sitemapindex\b/i.test(sitemapResponse.body),isUrlSet=/<urlset\b/i.test(sitemapResponse.body);
      if(!isSitemapIndex&&!isUrlSet){sitemapFailedDocuments++;continue}
      sitemapValidDocuments++;
      for(const match of sitemapResponse.body.matchAll(/<loc\b[^>]*>([\s\S]*?)<\/loc>/gi)){
        const loc=match[1].replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").trim();
        try{
          const target=new URL(loc,sitemapKey);if(target.origin!==base.origin||!["http:","https:"].includes(target.protocol))continue;target.hash="";
          if(isSitemapIndex){if(!sitemapSeen.has(target.toString())&&sitemapQueue.length<20)sitemapQueue.push(target.toString());}
          else sitemapPages.add(target.toString());
        }catch{}
        if(sitemapPages.size>=5000)break;
      }
    }
    const crawlOptions=req.body?.crawl||{};
    const requestedLimit=Number(crawlOptions.pageLimit??8), requestedDepth=Number(crawlOptions.maxDepth??1);
    const pageLimit=[8,15,25].includes(requestedLimit)?Math.min(requestedLimit,MAX_PAGES):8;
    const maxDepth=[1,2,3].includes(requestedDepth)?Math.min(requestedDepth,MAX_DEPTH):1;
    const seen=new Set([normalizeCrawlUrl(root.url)]),queue=[];
    const enqueue=(rawUrl,depth)=>{try{const normalized=normalizeCrawlUrl(rawUrl,base.origin);if(!normalized)return;const u=new URL(normalized);if(u.origin!==base.origin||depth>maxDepth||seen.has(normalized)||queue.length+pages.length>=pageLimit||!robotsAllows(u.pathname+u.search,robotsRules))return;seen.add(normalized);queue.push({url:normalized,depth})}catch{}};
    const pages=[rootPage],failures=[];
    for(const url of sitemapPages)enqueue(url,1);
    for(const url of rootPage.links)enqueue(url,1);
    let crawlFetches=0;const crawlStartedAt=Date.now();
    let haltedStatus=null;
    const processedUrls=new Set([root.url]);
    while(queue.length&&pages.length<pageLimit&&crawlFetches<MAX_CRAWL_FETCHES&&Date.now()-crawlStartedAt<MAX_CRAWL_DURATION_MS){
      if(internal){const control=await readJobControl(jobId,workerToken);if(!control||control.status!=="running"||control.pause_requested||control.cancel_requested){haltedStatus=control?.cancel_requested?"cancelled":control?.pause_requested?"paused":control?.status||"cancelled";break}}
      const item=queue.shift();crawlFetches++;processedUrls.add(item.url);
      try{
        const r=await safeGet(item.url);
        if(r.status>=200&&r.status<300&&/(text\/html|application\/xhtml\+xml)/i.test(r.headers["content-type"]||"")){
          const page=pageData(r.body,r.url);page.depth=item.depth;pages.push(page);
          if(item.depth<maxDepth)for(const child of crawlableLinks(r.body,r.url))enqueue(child,item.depth+1);
        }else failures.push({url:item.url,depth:item.depth,status:r.status});
      }catch{failures.push({url:item.url,depth:item.depth,status:0})}
      if(internal){const done=pages.length+failures.length;await writeJobProgress(jobId,workerToken,Math.min(92,15+Math.round(done/pageLimit*77)),"Scanned "+done+" of up to "+pageLimit+" pages")}
    }
    const duplicate=(field)=>{const map=new Map();for(const p of pages){const v=(p[field]||"").toLowerCase().trim();if(v){if(!map.has(v))map.set(v,[]);map.get(v).push(p.url)}}return [...map.entries()].filter(([,urls])=>urls.length>1).map(([value,urls])=>({value,urls}))};
    const malformedSchema=pages.flatMap(p=>p.structuredData.filter(x=>!x.valid).map(x=>({url:p.url,issue:x.type}))); 
    const schemaFindings=pages.flatMap(p=>p.schemaDiagnostics.missingRequired.map(x=>({url:p.url,type:x.type,missingProperty:x.property})));
    const missingHreflang=pages.filter(p=>p.hreflang.length===0).map(p=>p.url);
    const sitemapNotProcessed=[...sitemapPages].filter(url=>!processedUrls.has(url));
    const coverageIncomplete=sitemapNotProcessed.length>0||queue.length>0||!!haltedStatus;
    const psiKey=process.env.GOOGLE_PAGESPEED_API_KEY;
    let performance=null;
    if(psiKey&&!haltedStatus){try{const u=new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");u.searchParams.set("url",root.url);u.searchParams.set("key",psiKey);u.searchParams.set("strategy","mobile");for(const c of ["performance","seo","accessibility","best-practices"])u.searchParams.append("category",c);const r=await fetch(u,{signal:AbortSignal.timeout(25000)});if(r.ok){const d=await r.json();const audits=d.lighthouseResult?.audits||{};performance={strategy:"mobile",scores:d.lighthouseResult?.categories?Object.fromEntries(Object.entries(d.lighthouseResult.categories).map(([k,v])=>[k,Math.round((v.score??0)*100)])):null,metrics:Object.fromEntries(["largest-contentful-paint","interaction-to-next-paint","cumulative-layout-shift","first-contentful-paint","speed-index","total-blocking-time"].map(k=>[k,{value:audits[k]?.displayValue||null,numericValue:audits[k]?.numericValue??null}])),fieldData:{page:d.loadingExperience?.metrics||null,origin:d.originLoadingExperience?.metrics||null,source:d.loadingExperience?.id?"page":"origin"}}}}catch{}}
    const renderedResult=await renderWithBrowserRun(env,root.url);
    let rendering={configured:renderedResult.configured,available:false,message:renderedResult.message||"JavaScript rendering was not available."};
    let renderDifferences=[];
    if(renderedResult.available){
      const renderedPage=pageData(renderedResult.html,root.url);
      renderDifferences=compareRenderedPage(rootPage,renderedPage);
      const importantFields=["title","description","H1 headings","canonical","robots directive"];
      const importantChanges=renderDifferences.filter(change=>importantFields.includes(change.field));
      const renderedHasCriticalGap=!renderedPage.title||renderedPage.h1.length===0||/noindex/i.test(renderedPage.robots||"");
      const severity=renderedHasCriticalGap?"warning":importantChanges.length?"notice":renderDifferences.length?"notice":null;
      rendering={
        configured:true,available:true,durationMs:renderedResult.durationMs,browserMsUsed:renderedResult.browserMsUsed,
        before:{title:rootPage.title,description:rootPage.description,h1Count:rootPage.h1.length,canonical:rootPage.canonical,robots:rootPage.robots,wordCount:rootPage.wordCount,internalLinks:rootPage.internalLinks},
        after:{title:renderedPage.title,description:renderedPage.description,h1Count:renderedPage.h1.length,canonical:renderedPage.canonical,robots:renderedPage.robots,wordCount:renderedPage.wordCount,internalLinks:renderedPage.internalLinks},
        differences:renderDifferences
      };
      rendering.check={name:"JavaScript rendering",issueKey:"js_rendering",status:severity?"warn":"good",severity,affectedPageCount:1,
        detail:renderedHasCriticalGap?"The browser-rendered homepage is missing a title or H1, or introduces a noindex directive. Review the rendered result.":importantChanges.length?importantChanges.length+" SEO-critical field(s) changed after JavaScript execution. Compare the before/after values; this is informational unless the rendered version removes important content.":renderDifferences.length?renderDifferences.length+" field(s) changed after browser rendering; no missing critical title/H1 or rendered noindex was detected.":"No differences were detected in the measured SEO fields after JavaScript rendering."};
    }else{
      rendering.check={name:"JavaScript rendering",issueKey:"js_rendering_unavailable",status:"warn",severity:"unavailable",affectedPageCount:1,
        detail:rendering.message||"Browser rendering was not available for this audit. This is a missing measurement, not a website SEO issue."};
    }
    const duplicateTitles=duplicate("title"),duplicateDescriptions=duplicate("description");
    const hreflangMissing=missingHreflang.length;
    const schemaStatus=malformedSchema.length?"bad":schemaFindings.length?"warn":pages.some(p=>p.structuredData.length)?"good":"warn";
    const checks=[
      {name:"Crawl failures",issueKey:"crawl_failures",status:failures.length?"warn":"good",severity:failures.length?"warning":null,affectedPageCount:failures.length,detail:pages.length+" pages fetched; "+failures.length+" discovered pages failed or returned non-HTML responses."},
      {name:"Crawl coverage",issueKey:"crawl_coverage",status:coverageIncomplete||pages.length===1?"warn":"good",severity:coverageIncomplete||pages.length===1?"unavailable":null,affectedPageCount:1,detail:"Analyzed "+pages.length+" of up to "+pageLimit+" requested pages across "+maxDepth+" link level(s); "+sitemapNotProcessed.length+" sitemap URLs were not processed and "+queue.length+" discovered URLs remain queued. This coverage limitation is not treated as a site defect."},
      {name:"Duplicate page titles",issueKey:"duplicate_titles",status:duplicateTitles.length?"warn":"good",severity:duplicateTitles.length?"warning":null,affectedPageCount:duplicateTitles.reduce((n,item)=>n+item.urls.length,0),detail:duplicateTitles.length+" duplicate title groups found across "+duplicateTitles.reduce((n,item)=>n+item.urls.length,0)+" affected pages."},
      {name:"Duplicate meta descriptions",issueKey:"duplicate_descriptions",status:duplicateDescriptions.length?"warn":"good",severity:duplicateDescriptions.length?"warning":null,affectedPageCount:duplicateDescriptions.reduce((n,item)=>n+item.urls.length,0),detail:duplicateDescriptions.length+" duplicate description groups found across "+duplicateDescriptions.reduce((n,item)=>n+item.urls.length,0)+" affected pages."},
      {name:"Hreflang",issueKey:"hreflang",status:hreflangMissing?"warn":"good",severity:hreflangMissing?"notice":null,affectedPageCount:hreflangMissing,detail:hreflangMissing+" of "+pages.length+" pages have no hreflang annotations. This is an informational notice unless the site has language or regional variants."},
      {name:"Pagination hints",issueKey:"pagination_hints",status:pages.some(p=>p.prevNext.length)?"good":"warn",severity:pages.some(p=>p.prevNext.length)?null:"notice",affectedPageCount:pages.filter(p=>!p.prevNext.length).length,detail:pages.filter(p=>p.prevNext.length).length+" pages include rel=prev/next hints. Their absence is informational, not a general Google ranking requirement."},
      {name:"Sitemap discovery",issueKey:"sitemap_discovery",status:sitemapValidDocuments?"good":"warn",severity:sitemapValidDocuments?null:"notice",affectedPageCount:1,detail:sitemapValidDocuments+" valid sitemap document(s) checked; "+sitemapPages.size+" same-origin page URLs discovered across "+sitemapDocumentsChecked+" document fetches and "+sitemapFailedDocuments+" failed documents."},
      {name:"Structured data validation",issueKey:"structured_data_validation",status:schemaStatus,severity:malformedSchema.length?"error":schemaFindings.length?"warning":pages.some(p=>p.structuredData.length)?null:"notice",affectedPageCount:malformedSchema.length||schemaFindings.length||pages.filter(p=>!p.structuredData.length).length,detail:malformedSchema.length+" invalid JSON-LD blocks; "+schemaFindings.length+" missing common properties for recognized Schema.org types. This is a lightweight rule check, not Google's rich-result eligibility validator."}
    ];
    checks.push(rendering.check);
    if(performance?.scores)checks.push({name:"PageSpeed Insights (mobile)",issueKey:"pagespeed_mobile",status:(performance.scores.performance??0)<90?"warn":"good",severity:(performance.scores.performance??0)<50?"warning":(performance.scores.performance??0)<90?"notice":null,affectedPageCount:1,detail:"Mobile Lighthouse performance score: "+performance.scores.performance+"/100. Lab measurement; results vary."});
    else checks.push({name:"PageSpeed Insights",issueKey:"pagespeed_unavailable",status:"warn",severity:"unavailable",affectedPageCount:1,detail:"Not measured: PageSpeed Insights is not configured for this audit. This is a missing measurement, not a website SEO issue."});
    if(dailyKey){await finishDaily(dailyKey,true);dailyCommitted=true;}
    return res.status(200).json({checkedAt:new Date().toISOString(),crawl:{pages:pages.map(({links:unused,...p})=>p),pageCount:pages.length,failedPages:failures,limit:pageLimit,maxDepth,requests:crawlFetches,remainingDiscovered:queue.length,haltedStatus,timeBudgetReached:queue.length>0&&pages.length<pageLimit&&crawlFetches<MAX_CRAWL_FETCHES&&Date.now()-crawlStartedAt>=MAX_CRAWL_DURATION_MS,sitemap:{documentsChecked:sitemapDocumentsChecked,validDocuments:sitemapValidDocuments,failedDocuments:sitemapFailedDocuments,discoveredUrlCount:sitemapPages.size,notProcessedCount:sitemapNotProcessed.length,notProcessedUrls:sitemapNotProcessed.slice(0,1000),urls:[...sitemapPages].slice(0,1000)}},duplicates:{titles:duplicateTitles,descriptions:duplicateDescriptions},schema:{malformed:malformedSchema,findings:schemaFindings},hreflang:{pagesWithoutAnnotations:missingHreflang},rendering,performance,checks});
  }catch(e){return res.status(502).json({error:"Deep audit failed: "+(e.message||"Unknown error")})}
  finally{if(dailyKey&&!dailyCommitted)await finishDaily(dailyKey,false);active=Math.max(0,active-1)}
}
