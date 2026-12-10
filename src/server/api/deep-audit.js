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
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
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
  return {url,title:title(html),description:meta(html,"description"),wordCount:words.length,h1,h2Count:h2.length,canonical,hreflang,prevNext,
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
  const redis=process.env.UPSTASH_REDIS_REST_URL,token=process.env.UPSTASH_REDIS_REST_TOKEN;
  const key="targetbud:seo:deep:daily:"+createHash("sha256").update(identity).digest("hex");
  if(redis&&token){try{const r=await fetch(redis.replace(/\/$/,"")+"/pipeline",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify([["SET",key,"1","EX",900,"NX"]]),signal:AbortSignal.timeout(2500)});if(!r.ok)return {allowed:null,key};const d=await r.json();return {allowed:d?.[0]?.result==="OK",key}}catch{return {allowed:null,key}}}
  if((process.env.TARGETBUD_ENV==="production"||process.env.VERCEL_ENV==="production"))return {allowed:null,key};
  const now=Date.now();for(const [k,v] of dailyFallback)if(v.until<=now)dailyFallback.delete(k);
  const old=dailyFallback.get(key);if(old)return {allowed:false,key};
  dailyFallback.set(key,{until:now+900000});return {allowed:true,key};
}
async function finishDaily(key,success){
  const redis=process.env.UPSTASH_REDIS_REST_URL,token=process.env.UPSTASH_REDIS_REST_TOKEN;
  if(redis&&token){const cmd=success?["SET",key,"1","EX",86400]:["DEL",key];await fetch(redis.replace(/\/$/,"")+"/pipeline",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify([cmd]),signal:AbortSignal.timeout(2500)}).catch(()=>{});return}
  if(!success)dailyFallback.delete(key);else dailyFallback.set(key,{until:Date.now()+86400000});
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
export default async function handler(req,res){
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
    const allowed=await rate(ip);if(allowed===null)return res.status(503).json({error:"Deep audit is temporarily unavailable."});if(!allowed)return res.status(429).json({error:"Audit limit reached; try again in a minute."});
    const quota=await reserveDaily(await quotaIdentity(req,ip));if(quota.allowed===null)return res.status(503).json({error:"Daily crawl limits are temporarily unavailable."});if(!quota.allowed)return res.status(429).json({error:"You have used your one deep crawl for the last 24 hours. Try again tomorrow."});dailyKey=quota.key;
  }
  if(active>=1){if(dailyKey)await finishDaily(dailyKey,false);dailyKey=null;return res.status(503).json({error:"A deep audit is already running. Try again shortly."});}active++;
  try{
    const raw=req.body?.url;if(typeof raw!=="string"||raw.length>2048)return res.status(400).json({error:"Enter a valid URL."});
    let start;try{start=new URL(raw)}catch{return res.status(400).json({error:"Enter a complete URL."})}
    if(!["http:","https:"].includes(start.protocol))return res.status(400).json({error:"Only HTTP and HTTPS are supported."});
    const root=await safeGet(start.toString());if(root.status<200||root.status>=300||!/(text\/html|application\/xhtml\+xml)/i.test(root.headers["content-type"]||""))throw new Error("The start URL did not return an HTML page.");
    const base=new URL(root.url),rootPage=pageData(root.body,root.url);rootPage.depth=0;
    const robots=await safeGet(base.origin+"/robots.txt").catch(()=>null);
    const sitemapRefs=[...(robots?.body||"").matchAll(/^\s*Sitemap:\s*(\S+)/gim)].map(m=>m[1]);
    const sitemapCandidates=[...new Set([base.origin+"/sitemap.xml",...sitemapRefs])].slice(0,3);
    const sitemapPages=[];
    for(const sm of sitemapCandidates){const r=await safeGet(sm).catch(()=>null);if(!r||r.status<200||r.status>=300)continue;for(const m of r.body.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)){try{const u=new URL(m[1].trim());if(u.origin===base.origin)sitemapPages.push(u.toString())}catch{}}}
    const crawlOptions=req.body?.crawl||{};
    const requestedLimit=Number(crawlOptions.pageLimit??8), requestedDepth=Number(crawlOptions.maxDepth??1);
    const pageLimit=[8,15,25].includes(requestedLimit)?Math.min(requestedLimit,MAX_PAGES):8;
    const maxDepth=[1,2,3].includes(requestedDepth)?Math.min(requestedDepth,MAX_DEPTH):1;
    const seen=new Set([root.url]),queue=[];
    const enqueue=(url,depth)=>{try{const u=new URL(url);if(u.origin!==base.origin||depth>maxDepth||seen.has(u.toString())||queue.length+pages.length>=pageLimit)return;seen.add(u.toString());queue.push({url:u.toString(),depth})}catch{}};
    const pages=[rootPage],failures=[];
    for(const url of sitemapPages)enqueue(url,1);
    for(const url of rootPage.links)enqueue(url,1);
    let crawlFetches=0;const crawlStartedAt=Date.now();
    let haltedStatus=null;
    while(queue.length&&pages.length<pageLimit&&crawlFetches<MAX_CRAWL_FETCHES&&Date.now()-crawlStartedAt<MAX_CRAWL_DURATION_MS){
      if(internal){const control=await readJobControl(jobId,workerToken);if(!control||control.status!=="running"||control.pause_requested||control.cancel_requested){haltedStatus=control?.cancel_requested?"cancelled":control?.pause_requested?"paused":control?.status||"cancelled";break}}
      const item=queue.shift();crawlFetches++;
      try{
        const r=await safeGet(item.url);
        if(r.status>=200&&r.status<300&&/(text\/html|application\/xhtml\+xml)/i.test(r.headers["content-type"]||"")){
          const page=pageData(r.body,r.url);page.depth=item.depth;pages.push(page);
          if(item.depth<maxDepth)for(const child of page.links)enqueue(child,item.depth+1);
        }else failures.push({url:item.url,depth:item.depth,status:r.status});
      }catch{failures.push({url:item.url,depth:item.depth,status:0})}
      if(internal){const done=pages.length+failures.length;await writeJobProgress(jobId,workerToken,Math.min(92,15+Math.round(done/pageLimit*77)),"Scanned "+done+" of up to "+pageLimit+" pages")}
    }
    const duplicate=(field)=>{const map=new Map();for(const p of pages){const v=(p[field]||"").toLowerCase().trim();if(v){if(!map.has(v))map.set(v,[]);map.get(v).push(p.url)}}return [...map.entries()].filter(([,urls])=>urls.length>1).map(([value,urls])=>({value,urls}))};
    const malformedSchema=pages.flatMap(p=>p.structuredData.filter(x=>!x.valid).map(x=>({url:p.url,issue:x.type}))); 
    const schemaFindings=pages.flatMap(p=>p.schemaDiagnostics.missingRequired.map(x=>({url:p.url,type:x.type,missingProperty:x.property})));
    const missingHreflang=pages.filter(p=>p.hreflang.length===0).map(p=>p.url);
    const psiKey=process.env.GOOGLE_PAGESPEED_API_KEY;
    let performance=null;
    if(psiKey&&!haltedStatus){try{const u=new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");u.searchParams.set("url",root.url);u.searchParams.set("key",psiKey);u.searchParams.set("strategy","mobile");for(const c of ["performance","seo","accessibility","best-practices"])u.searchParams.append("category",c);const r=await fetch(u,{signal:AbortSignal.timeout(25000)});if(r.ok){const d=await r.json();const audits=d.lighthouseResult?.audits||{};performance={strategy:"mobile",scores:d.lighthouseResult?.categories?Object.fromEntries(Object.entries(d.lighthouseResult.categories).map(([k,v])=>[k,Math.round((v.score??0)*100)])):null,metrics:Object.fromEntries(["largest-contentful-paint","interaction-to-next-paint","cumulative-layout-shift","first-contentful-paint","speed-index","total-blocking-time"].map(k=>[k,{value:audits[k]?.displayValue||null,numericValue:audits[k]?.numericValue??null}])),fieldData:{page:d.loadingExperience?.metrics||null,origin:d.originLoadingExperience?.metrics||null,source:d.loadingExperience?.id?"page":"origin"}}}}catch{}}
    const checks=[
      {name:"Multi-page crawl",status:pages.length>1?"good":"warn",detail:"Analyzed "+pages.length+" of "+pageLimit+" requested pages across up to "+maxDepth+" link levels; "+failures.length+" pages failed or were non-HTML."},
      {name:"Duplicate page titles",status:duplicate("title").length?"warn":"good",detail:duplicate("title").length+" duplicate title groups found."},
      {name:"Duplicate meta descriptions",status:duplicate("description").length?"warn":"good",detail:duplicate("description").length+" duplicate description groups found."},
      {name:"Hreflang",status:missingHreflang.length===pages.length?"warn":"good",detail:missingHreflang.length+" of "+pages.length+" pages have no hreflang annotations; only relevant for multilingual/multiregional sites."},
      {name:"Pagination hints",status:pages.some(p=>p.prevNext.length)?"good":"warn",detail:pages.filter(p=>p.prevNext.length).length+" pages include rel=prev/next hints. These are informational, not a Google ranking requirement."},
      {name:"Structured data validation",status:malformedSchema.length||schemaFindings.length?"warn":pages.some(p=>p.structuredData.length)?"good":"warn",detail:malformedSchema.length+" invalid JSON-LD blocks; "+schemaFindings.length+" missing common required properties for recognized Schema.org types. This is a lightweight rule check, not Google rich-result eligibility validation."}
    ];
    if(performance?.scores)checks.push({name:"PageSpeed Insights (mobile)",status:(performance.scores.performance??0)>=90?"good":(performance.scores.performance??0)>=50?"warn":"bad",detail:"Mobile Lighthouse performance score: "+performance.scores.performance+"/100. Lab measurement; results vary."});
    else checks.push({name:"PageSpeed Insights",status:"warn",detail:"Not configured. Add GOOGLE_PAGESPEED_API_KEY to enable mobile Lighthouse and Core Web Vitals lab diagnostics."});
    if(dailyKey){await finishDaily(dailyKey,true);dailyCommitted=true;}
    return res.status(200).json({checkedAt:new Date().toISOString(),crawl:{pages:pages.map(({links:unused,...p})=>p),pageCount:pages.length,failedPages:failures,limit:pageLimit,maxDepth,requests:crawlFetches,remainingDiscovered:queue.length,haltedStatus,timeBudgetReached:queue.length>0&&pages.length<pageLimit&&crawlFetches<MAX_CRAWL_FETCHES&&Date.now()-crawlStartedAt>=MAX_CRAWL_DURATION_MS},duplicates:{titles:duplicate("title"),descriptions:duplicate("description")},schema:{malformed:malformedSchema,findings:schemaFindings},hreflang:{pagesWithoutAnnotations:missingHreflang},performance,checks});
  }catch(e){return res.status(502).json({error:"Deep audit failed: "+(e.message||"Unknown error")})}
  finally{if(dailyKey&&!dailyCommitted)await finishDaily(dailyKey,false);active=Math.max(0,active-1)}
}
