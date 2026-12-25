import {hasCronBearer} from "./seo-agency-utils.js";
import { createHash } from "node:crypto";
const supa=process.env.SUPABASE_URL,anon=process.env.SUPABASE_ANON_KEY,service=process.env.SUPABASE_SERVICE_ROLE_KEY;
const timeout=()=>AbortSignal.timeout(15000);
async function supaFetch(path,options={}){const r=await fetch(supa.replace(/\/$/,"")+"/rest/v1/"+path,{...options,headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json",Prefer:"return=representation",...(options.headers||{})},signal:timeout()});const body=await r.text();if(!r.ok)throw Error("Tracking database returned HTTP "+r.status+": "+body.slice(0,200));return body?JSON.parse(body):[]}
async function userFrom(req){const token=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!token||!supa||!anon||!service)return null;const r=await fetch(supa.replace(/\/$/,"")+"/auth/v1/user",{headers:{apikey:anon,Authorization:"Bearer "+token},signal:timeout()});if(!r.ok)return null;return await r.json()}
function host(v){try{return new URL(v.includes("://")?v:"https://"+v).hostname.replace(/^www\./,"").toLowerCase()}catch{return""}}
const PAGE_SIZE=10,MAX_PAGES=10;
function isGoogleResult(row){return Array.isArray(row?.engines)?row.engines.includes("google"):String(row?.engine||"").toLowerCase()==="google"}
function googleIsUnresponsive(data){return(data?.unresponsive_engines||[]).some(entry=>String(Array.isArray(entry)?entry[0]:entry||"").toLowerCase().includes("google"))}
function normalizeGoogleRows(rows,page){return rows.map((row,index)=>{if(row.url_resolved===false)return null;let parsed;try{parsed=new URL(row.url||row.link)}catch{return null}if(!["http:","https:"].includes(parsed.protocol)||!parsed.hostname||parsed.hostname==="url"||/(^|\.)google\.com$/i.test(parsed.hostname))return null;const local=Number(row.positions?.[0]||row.position||row.rank||index+1);return{position:(page-1)*PAGE_SIZE+(Number.isInteger(local)&&local>0?local:index+1),url:parsed.toString(),domain:parsed.hostname.replace(/^www\./,"").toLowerCase()}}).filter(Boolean)}
async function recordRank(item){
const base=process.env.INSIGHTS_SEARXNG_BASE_URL||"https://api.targetbud.com/serp";
const u=new URL(base);u.pathname=u.pathname.replace(/\/+$/,"")+"/search";
const target=host(item.domain),seen=new Set();let results=[],unresolved=0,rawCount=0,partial=false,exhausted=false;
for(let page=1;page<=MAX_PAGES;page++){
const pageUrl=new URL(u);pageUrl.searchParams.set("q",item.keyword);pageUrl.searchParams.set("format","json");pageUrl.searchParams.set("engines","google");pageUrl.searchParams.set("language",(item.language||"en")+"-"+String(item.country||"in").toUpperCase());pageUrl.searchParams.set("pageno",String(page));
let r;try{r=await fetch(pageUrl,{headers:process.env.SEARXNG_API_KEY?{Authorization:"Bearer "+process.env.SEARXNG_API_KEY}:{},signal:timeout()})}catch(e){if(page===1)throw e;partial=true;break}
if(!r.ok){if(page===1)throw Error("Google search service returned HTTP "+r.status);partial=true;break}
const d=await r.json(),rows=Array.isArray(d.results)?d.results.filter(isGoogleResult):[];rawCount+=rows.length;
const normalized=normalizeGoogleRows(rows,page);unresolved+=rows.length-normalized.length;
for(const row of normalized)if(!seen.has(row.url)){seen.add(row.url);results.push(row)}
const match=results.find(x=>x.domain===target||x.domain.endsWith("."+target));
if(match)return{position:match.position,url:match.url,provider:"Google",checked_at:new Date().toISOString()};
if(googleIsUnresponsive(d)){partial=true;break}
if(!rows.length){exhausted=true;break}
}
if(partial||unresolved>0)return{error:"Google-only scan was incomplete ("+rawCount+" results, "+unresolved+" unresolved URLs). No negative ranking observation was saved."};
return{position:null,url:null,provider:"Google",checked_at:new Date().toISOString(),results_checked:rawCount,complete:exhausted||rawCount>=PAGE_SIZE*MAX_PAGES}
}
export default async function handler(req,res){
res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
if(!supa||!anon||!service)return res.status(503).json({error:"Configure Supabase server credentials and run the SEO tracking SQL migration."});
try{
if(req.method==="GET"&&hasCronBearer(req,process.env.CRON_SECRET)){
if(!process.env.CRON_SECRET||req.headers.authorization!=="Bearer "+process.env.CRON_SECRET)return res.status(401).json({error:"Unauthorized cron request."});

const items=await supaFetch("seo_tracked_keywords?active=eq.true&select=*&order=created_at.asc");
const dailyLimit=Math.max(1,Math.min(500,Number(process.env.SEO_TRACKING_DAILY_LIMIT||50)));
let checked=0,failed=0;
for(const item of items.slice(0,dailyLimit)){try{const rank=await recordRank(item);if(rank.error){failed++;continue}await supaFetch("seo_rank_history",{method:"POST",body:JSON.stringify({tracked_keyword_id:item.id,user_id:item.user_id,keyword:item.keyword,domain:item.domain,position:rank.position,ranking_url:rank.url,provider:rank.provider,checked_at:rank.checked_at})});await supaFetch("seo_tracked_keywords?id=eq."+item.id,{method:"PATCH",body:JSON.stringify({last_checked_at:rank.checked_at,last_position:rank.position,last_provider:rank.provider})});if(item.alert_below&&rank.position&&rank.position<=item.alert_below&&(!item.last_position||item.last_position>item.alert_below)&&process.env.SEO_ALERT_WEBHOOK_URL){try{await fetch(process.env.SEO_ALERT_WEBHOOK_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:"TargetBud rank alert: "+item.keyword+" for "+item.domain+" reached position "+rank.position+" (threshold "+item.alert_below+")."}) ,signal:timeout()})}catch{}}checked++}catch{failed++}}
return res.status(200).json({scheduled:true,total:items.length,processed:Math.min(items.length,dailyLimit),checked,failed,skipped:Math.max(0,items.length-dailyLimit),checkedAt:new Date().toISOString()})
}
if(!["GET","POST","DELETE","PATCH"].includes(req.method)){res.setHeader("Allow","GET, POST, DELETE, PATCH");return res.status(405).json({error:"Method not allowed."})}
const user=await userFrom(req);if(!user?.id)return res.status(401).json({error:"Sign in to manage scheduled keyword tracking."});
if(req.method==="GET"){const id=String(new URL(req.url,"https://targetbud.invalid").searchParams.get("id")||"");if(id){if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(400).json({error:"Invalid tracking item."});const rows=await supaFetch("seo_rank_history?tracked_keyword_id=eq."+id+"&user_id=eq."+user.id+"&select=*&order=checked_at.desc&limit=90");return res.status(200).json({history:rows})}const rows=await supaFetch("seo_tracked_keywords?user_id=eq."+user.id+"&select=*&order=created_at.desc");return res.status(200).json({items:rows})}
if(req.method==="DELETE"){const id=String(req.body?.id||"");if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(400).json({error:"Invalid tracking item."});await supaFetch("seo_tracked_keywords?id=eq."+id+"&user_id=eq."+user.id,{method:"DELETE"});return res.status(200).json({deleted:true})}
if(req.method==="POST"&&req.body?.action==="record-check"){
const id=String(req.body?.id||"");
if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(400).json({error:"Invalid tracking item."});
const rows=await supaFetch("seo_tracked_keywords?id=eq."+id+"&user_id=eq."+user.id+"&select=id,keyword,domain,country,device");
if(!rows.length)return res.status(404).json({error:"Tracked keyword not found."});
const rawPosition=req.body?.position;
const position=rawPosition===null?null:Number(rawPosition);
if(position!==null&&(!Number.isInteger(position)||position<1||position>100))return res.status(400).json({error:"Position must be between 1 and 100, or null when the domain is not in the checked results."});
const provider=typeof req.body?.provider==="string"?req.body.provider.trim().slice(0,40):"";
const checkedAt=typeof req.body?.checked_at==="string"&&Number.isFinite(Date.parse(req.body.checked_at))?new Date(req.body.checked_at).toISOString():new Date().toISOString();
let rankingUrl=null;
if(req.body?.ranking_url){try{const parsed=new URL(req.body.ranking_url);if(!["http:","https:"].includes(parsed.protocol))throw Error();rankingUrl=parsed.toString()}catch{return res.status(400).json({error:"Invalid ranking URL."})}}
await supaFetch("seo_rank_history",{method:"POST",body:JSON.stringify({tracked_keyword_id:id,user_id:user.id,keyword:rows[0].keyword,domain:rows[0].domain,position,ranking_url:rankingUrl,provider:provider||"SERP",checked_at:checkedAt})});
const updated=await supaFetch("seo_tracked_keywords?id=eq."+id+"&user_id=eq."+user.id,{method:"PATCH",body:JSON.stringify({last_checked_at:checkedAt,last_position:position,last_provider:provider||"Google"})});
return res.status(200).json({saved:true,item:updated[0]||null});
}
if(req.method==="PATCH"){const id=String(req.body?.id||"");if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(400).json({error:"Invalid tracking item."});const patch={};if(req.body?.alert_below===null||Number.isInteger(req.body?.alert_below)&&req.body.alert_below>=1&&req.body.alert_below<=100)patch.alert_below=req.body.alert_below;if(typeof req.body?.active==="boolean")patch.active=req.body.active;if(!Object.keys(patch).length)return res.status(400).json({error:"Provide an alert threshold (1–100 or null) or active state."});const rows=await supaFetch("seo_tracked_keywords?id=eq."+id+"&user_id=eq."+user.id,{method:"PATCH",body:JSON.stringify(patch)});if(!rows.length)return res.status(404).json({error:"Tracking item not found."});return res.status(200).json({item:rows[0]})}
const keyword=typeof req.body?.keyword==="string"?req.body.keyword.trim().slice(0,120):"",domain=host(String(req.body?.domain||"")),country=/^[a-z]{2}$/.test(req.body?.country||"")?req.body.country:"in",device=req.body?.device==="mobile"?"mobile":"desktop";
if(keyword.length<2||!domain)return res.status(400).json({error:"Provide a keyword and valid domain."});
const existing=await supaFetch("seo_tracked_keywords?user_id=eq."+user.id+"&keyword=eq."+encodeURIComponent(keyword)+"&domain=eq."+encodeURIComponent(domain)+"&select=id");
if(existing.length>=50)return res.status(429).json({error:"Maximum 50 tracked keyword/domain pairs per account."});
const rows=await supaFetch("seo_tracked_keywords",{method:"POST",body:JSON.stringify({user_id:user.id,keyword,domain,country,device,active:true,alert_below:10})});return res.status(201).json({item:rows[0]});
}catch(e){return res.status(500).json({error:e.message||"Rank tracking request failed."})}
}