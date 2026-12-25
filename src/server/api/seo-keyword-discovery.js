function send(res,status,data){return res.status(status).json(data)}
const base=()=>String(process.env.SUPABASE_URL||"").replace(/\/$/,"");
const anonKey=()=>process.env.SUPABASE_ANON_KEY||"";
const serviceKey=()=>process.env.SUPABASE_SERVICE_ROLE_KEY||"";
const apiKey=()=>process.env.KWINDSIDE_API_KEY||"";
const DAILY_LIMIT=20;
const searchEngineId=()=>{const v=String(process.env.KWINDSIDE_SEARCH_ENGINE_ID||"1");return /^\d{1,8}$/.test(v)?Number(v):1};
function isInsightsHost(req){try{return new URL(req.url,"https://targetbud.invalid").hostname.toLowerCase()==="insights.targetbud.com"}catch{return false}}
function normalizeDomain(value){
 const raw=typeof value==="string"?value.trim():"";if(!raw||raw.length>2048)throw new Error("Enter a valid project domain.");
 let url;try{url=new URL(/^https?:\/\//i.test(raw)?raw:"https://"+raw)}catch{throw new Error("Enter a valid project domain.")}
 const host=url.hostname.toLowerCase().replace(/^www\./,"");
 if(!["http:","https:"].includes(url.protocol)||url.username||url.password||!host.includes(".")||host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||host.endsWith(".internal")||host.endsWith(".test")||host.endsWith(".invalid")||host.endsWith(".example")||host.endsWith(".onion")||host.endsWith(".arpa")||/^[0-9.]+$/.test(host)||host.includes(":")||(url.port&&!((url.protocol==="http:"&&url.port==="80")||(url.protocol==="https:"&&url.port==="443"))))throw new Error("Only public website domains are supported.");
 return host;
}
async function authenticate(req){
 const token=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!token||!base()||!anonKey()||!serviceKey())return null;
 const response=await fetch(base()+"/auth/v1/user",{headers:{apikey:anonKey(),Authorization:"Bearer "+token},signal:AbortSignal.timeout(8000)});
 if(!response.ok)return null;const user=await response.json();return user?.id?{id:user.id}:null;
}
async function database(path,options={}){
 const response=await fetch(base()+"/rest/v1/"+path,{...options,headers:{apikey:serviceKey(),Authorization:"Bearer "+serviceKey(),"Content-Type":"application/json",Prefer:"return=representation",...(options.headers||{})},signal:AbortSignal.timeout(10000)});
 const body=await response.text();if(!response.ok){let message="";try{const p=JSON.parse(body);message=p.message||p.details||p.hint||""}catch{}const e=new Error(message?String(message).slice(0,240):"Keyword discovery storage is unavailable.");e.status=response.status;throw e}
 return body?JSON.parse(body):[];
}
async function ownedProject(userId,domain){
 const q=new URLSearchParams({select:"id",user_id:"eq."+userId,domain:"eq."+domain,limit:"1"});const rows=await database("seo_projects?"+q.toString());return rows[0]||null;
}
async function latestSnapshot(userId,domain,engineId){
 const q=new URLSearchParams({select:"id,user_id,domain,search_engine_id,provider,keywords,total_available,provider_credits_used,provider_credits_remaining,fetched_at",user_id:"eq."+userId,domain:"eq."+domain,search_engine_id:"eq."+engineId,order:"fetched_at.desc",limit:"1"});
 const rows=await database("seo_domain_keyword_discovery?"+q.toString());return rows[0]||null;
}
async function reserveDailyRequest(){
 const usageDate=new Date().toISOString().slice(0,10);
 const reserved=await database("rpc/reserve_kwinside_daily_request",{method:"POST",body:JSON.stringify({p_usage_date:usageDate,p_limit:DAILY_LIMIT})});
 return reserved===true||reserved==="true";
}
function numberOrNull(value){if(value===null||value===undefined||value==="")return null;const n=Number(value);return Number.isFinite(n)?n:null}
function normalizeKeywords(payload){
 const groups=Array.isArray(payload?.data?.results)?payload.data.results:Array.isArray(payload?.results)?payload.results:[];
 const rows=[];
 for(const group of groups){
  const entries=Array.isArray(group?.data)?group.data:[group];
  const dated=entries.slice().sort((a,b)=>String(b?.date||"").localeCompare(String(a?.date||"")));
  const item=dated.find(x=>numberOrNull(x?.pos)!=null)||dated[0]||{};
  const keyword=String(group?.kw||item?.kw||"").trim().slice(0,300);if(!keyword)continue;
  const pos=numberOrNull(item?.pos),volume=numberOrNull(item?.searches),popularity=numberOrNull(item?.popularity);
  rows.push({keyword,position:pos!=null&&pos>0?Math.round(pos):null,searchVolume:volume!=null&&volume>=0?Math.round(volume):null,popularity,rankingPage:typeof item?.page==="string"?item.page.slice(0,2048):"",title:typeof item?.title==="string"?item.title.slice(0,500):"",dataDate:typeof item?.date==="string"?item.date.slice(0,40):""});
 }
 const unique=[...new Map(rows.map(row=>[row.keyword.toLowerCase(),row])).values()];
 return unique.sort((a,b)=>a.position==null?1:b.position==null?-1:a.position-b.position).slice(0,5);
}
async function requestKwinside(domain,engineId){
 const key=apiKey();if(!key){const e=new Error("Keyword discovery provider is not configured yet.");e.status=503;e.configured=false;throw e}
 const url=new URL("https://kwinside.com/api/v1/serp/keywords/list");
 for(const[name,value]of Object.entries({site:domain,se:String(engineId),sort_date:"desc",sort_by:"pos",sort_type:"asc",top_filter:"100",sub:"1",size:"5",offset:"0",key}))url.searchParams.set(name,value);
 const response=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(20000)});
 const payload=await response.json().catch(()=>({}));
 const providerError=payload?.error||payload?.data?.error;
 if(!response.ok||providerError){const message=typeof providerError==="string"?providerError:typeof payload?.message==="string"?payload.message:"Kwinside keyword discovery request failed.";const e=new Error(message.slice(0,240));e.status=response.status>=400?response.status:502;throw e}
 if(!Array.isArray(payload?.data?.results)&&!Array.isArray(payload?.results))throw new Error("Kwinside returned an unexpected keyword response.");
 const data=payload?.data||{};
 return{keywords:normalizeKeywords(payload),totalAvailable:numberOrNull(data.total),creditsUsed:numberOrNull(payload?.credits_info?.credits_used),creditsRemaining:numberOrNull(payload?.credits_info?.credits_remaining)};
}
function publicSnapshot(row,configured,reused=false){return{configured,saved:Boolean(row),reused,provider:"Kwinside",dailyLimit:DAILY_LIMIT,searchEngineId:row?.search_engine_id??searchEngineId(),domain:row?.domain||"",keywords:Array.isArray(row?.keywords)?row.keywords:[],totalAvailable:row?.total_available??null,creditsUsed:row?.provider_credits_used??null,creditsRemaining:row?.provider_credits_remaining??null,fetchedAt:row?.fetched_at||null}}
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","no-referrer");
 if(!isInsightsHost(req))return send(res,404,{error:"Not found."});
 if(req.method!=="GET"&&req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"Method not allowed."})}
 if(!base()||!anonKey()||!serviceKey())return send(res,503,{configured:false,error:"Project storage is not configured."});
 try{
  const user=await authenticate(req);if(!user)return send(res,401,{error:"Sign in to use keyword discovery."});
  const requestUrl=new URL(req.url,"https://insights.targetbud.com");
  let domain;try{domain=normalizeDomain(req.method==="GET"?(req.query?.domain||requestUrl.searchParams.get("domain")):req.body?.domain)}catch(error){return send(res,400,{error:error.message})}
  if(!await ownedProject(user.id,domain))return send(res,404,{error:"Add this domain to your Insights projects before discovering keywords."});
  const engineId=searchEngineId();
  if(req.method==="GET"){const row=await latestSnapshot(user.id,domain,engineId);return send(res,200,publicSnapshot(row,Boolean(apiKey())))}
  const action=req.body?.action==="rerun"?"rerun":req.body?.action==="discover"?"discover":"";
  if(!action)return send(res,400,{error:"Choose discover or rerun."});
  if(action==="discover"){const existing=await latestSnapshot(user.id,domain,engineId);if(existing)return send(res,200,publicSnapshot(existing,Boolean(apiKey()),true))}
  if(!apiKey())return send(res,503,{configured:false,saved:false,error:"Keyword discovery provider is not configured yet. No provider request was made."});
  if(!await reserveDailyRequest())return send(res,429,{configured:true,error:"The shared free allowance of 20 Kwinside requests per day has been reached. Try again after the daily reset."});
  const result=await requestKwinside(domain,engineId),fetchedAt=new Date().toISOString();
  const savedRows=await database("seo_domain_keyword_discovery",{method:"POST",body:JSON.stringify([{user_id:user.id,domain,search_engine_id:engineId,provider:"Kwinside",keywords:result.keywords,total_available:result.totalAvailable,provider_credits_used:result.creditsUsed,provider_credits_remaining:result.creditsRemaining,fetched_at:fetchedAt}])});
  const saved=savedRows[0]||{domain,search_engine_id:engineId,keywords:result.keywords,total_available:result.totalAvailable,provider_credits_used:result.creditsUsed,provider_credits_remaining:result.creditsRemaining,fetched_at:fetchedAt};
  return send(res,200,publicSnapshot(saved,true));
 }catch(error){return send(res,error.status||500,{configured:error.configured===false?false:Boolean(apiKey()),error:error.message||"Keyword discovery failed."})}
}
