import { DurableObject } from "cloudflare:workers";
import { isSafePublicUrl, normalizeAllowedDomain, isAllowedHost } from "./security.js";
function err(e){return e instanceof Error?e.message:String(e)}
function hex(b){return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("")}
async function digest(s){return hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))}
async function sign(secret,s){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return hex(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(s)))}
function nonce(){return hex(crypto.getRandomValues(new Uint8Array(16)))}
function b64(bytes){let s="";for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s)}
export class BrowserSession extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.queue=Promise.resolve()}
 async fetch(req){
  if(req.method!=="POST")return new Response("Method not allowed",{status:405,headers:{Allow:"POST"}});
  let b;try{b=await req.json()}catch{return Response.json({ok:false,error:"Invalid JSON request."},{status:400})}
  const run=async()=>{if(b.userId)await this.ctx.storage.put("userId",String(b.userId).slice(0,100));return this.runAction(String(b.action||""),b.args||{})};
  const p=this.queue.then(run,run);this.queue=p.catch(()=>{});
  try{return Response.json({ok:true,result:await p})}catch(e){return Response.json({ok:false,error:err(e)},{status:400})}
 }
 async request(method,path,body={}){
  const base=String(this.env.LOCAL_BROWSER_URL||"").replace(/\/$/,""),token=this.env.TARGETBUD_BROWSER_TOKEN,secret=this.env.TARGETBUD_IDENTITY_SECRET;
  if(!base||!token||!secret)throw Error("Local Playwright runtime is not configured on this Worker.");
  const uid=String(await this.ctx.storage.get("userId")||"owner");
  const sessionKey=await digest(uid);
  const parts=path.split("/").filter(Boolean);
  let action="",payload={};
  if(path==="/usage"){action="usage";}
  else if(path==="/session"&&method==="POST"){action="status";}
  else if(parts[0]==="status"){action="status";}
  else if(parts[0]==="snapshot"){action="snapshot";}
  else if(parts[0]==="screenshot"){action="screenshot";}
  else if(parts[0]==="session"&&method==="DELETE"){action="close";}
  else if(parts[0]==="navigate"){action="navigate";payload=body;}
  else if(parts[0]==="click"){action="click";payload=body;}
  else if(parts[0]==="fill"){action="fill";payload=body;}
  else if(parts[0]==="press"){action="press";payload=body;}
  else if(parts[0]==="live_view"){action="live_view";payload=body;}
  else if(parts[0]==="allow_domains"){action="allow_domains";payload=body;}
  else if(parts[0]==="resume"){action="resume";payload=body;}
  else throw Error("Unsupported local browser runtime route: "+path);
  const signedBody={...payload,action};
  const targetPath="/session/"+sessionKey,ts=String(Date.now()),n=nonce(),hash=await digest(JSON.stringify(signedBody));
  const sig=await sign(secret,uid+"\n"+["POST",targetPath,ts,n,hash].join("\n"));
  const headers={Authorization:"Bearer "+token,"X-TargetBud-User":uid,"X-TargetBud-Timestamp":ts,"X-TargetBud-Nonce":n,"X-TargetBud-Signature":sig,"Content-Type":"application/json"};
  let response;try{response=await fetch(base+targetPath,{method:"POST",headers,body:JSON.stringify(signedBody),signal:AbortSignal.timeout(35000)})}catch(e){throw Error("Could not reach local Playwright runtime through Cloudflare Tunnel: "+err(e))}
  if(!response.ok){let msg="";try{msg=(await response.json()).error||""}catch{};throw Error(msg||("Local runtime HTTP "+response.status))}
  const data=await response.json();
  if(!data.ok)throw Error(data.error||"Local browser runtime action failed.");
  return new Response(JSON.stringify(data.result),{status:200,headers:{"Content-Type":"application/json"}});
 }
 async json(method,path,body={}){return (await this.request(method,path,body)).json()}
 async ensureSession(){
  const uid=String(await this.ctx.storage.get("userId")||"owner");
  const id=await digest(uid);
  await this.ctx.storage.put("localSessionId",id);
  return id
 }
 async runAction(action,args){
  if(action==="status"){const id=await this.ctx.storage.get("localSessionId"),lastUrl=await this.ctx.storage.get("lastUrl");if(!id)return{active:false,lastUrl:lastUrl||null,provider:"local-playwright"};const s=await this.json("GET","/status/"+encodeURIComponent(id));if(!s.active)await this.ctx.storage.delete("localSessionId");return{...s,humanControl:Boolean(await this.ctx.storage.get("humanControl")),provider:"local-playwright"}}
  if(action==="usage")return{...(await this.json("GET","/usage")),provider:"local-playwright"};
  if(action==="close"){const id=await this.ctx.storage.get("localSessionId");let closed=false;if(id){try{await this.json("DELETE","/session/"+encodeURIComponent(id));closed=true}catch(e){if(!/session not found/i.test(err(e)))throw e}}await this.ctx.storage.delete("localSessionId");await this.ctx.storage.delete("lastUrl");await this.ctx.storage.put("humanControl",false);return{closed,allowedDomains:await this.ctx.storage.get("allowedDomains")||[],provider:"local-playwright"}}
  if(action==="allow_domains"){const ds=Array.isArray(args.domains)?args.domains:[];if(!ds.length||ds.length>10)throw Error("Provide between 1 and 10 public domains.");const merged=[...new Set([...(await this.ctx.storage.get("allowedDomains")||[]),...ds.map(normalizeAllowedDomain)])];if(merged.length>20)throw Error("A browser session can allow at most 20 site domains.");await this.ctx.storage.put("allowedDomains",merged);const id=await this.ctx.storage.get("localSessionId");if(id)await this.json("POST","/allow_domains",{sessionId:id,domains:merged});return{allowedDomains:merged,sessionReset:false,provider:"local-playwright"}}
  if(action==="handoff"){const id=await this.ctx.storage.get("localSessionId");if(!id)throw Error("Navigate to a website before requesting human control.");await this.ctx.storage.put("humanControl",true);try{const view=await this.json("POST","/live_view",{sessionId:id});return{...view,humanControl:true,provider:"local-playwright"};}catch(e){await this.ctx.storage.put("humanControl",false);throw e;}}
  if(action==="resume"){const id=await this.ctx.storage.get("localSessionId");if(id)await this.json("POST","/resume",{sessionId:id});await this.ctx.storage.put("humanControl",false);return{resumed:true,humanControl:false,provider:"local-playwright"};}
  if(await this.ctx.storage.get("humanControl") && !["status","usage","close"].includes(action))throw Error("Human control is active. Call browser_resume before the AI continues.");
  if(action==="navigate"){const url=String(args.url||"");if(!isSafePublicUrl(url))throw Error("Only public HTTP and HTTPS websites are allowed.");let domains=await this.ctx.storage.get("allowedDomains")||[];if(!domains.length){domains=[normalizeAllowedDomain(new URL(url).hostname)];await this.ctx.storage.put("allowedDomains",domains)}if(!isAllowedHost(new URL(url).hostname,domains)){const host=normalizeAllowedDomain(new URL(url).hostname);if(domains.length>=20)throw Error("This browser session has reached the 20-domain allowlist limit.");domains=[...new Set([...domains,host])];await this.ctx.storage.put("allowedDomains",domains);}const id=await this.ensureSession(),r=await this.json("POST","/navigate",{sessionId:id,url});await this.ctx.storage.put("lastUrl",r.url||url);return{url:r.url||url,title:r.title||"",provider:"local-playwright"}}
  const id=await this.ctx.storage.get("localSessionId");if(!id)throw Error("No browser session is open. Call browser_navigate first.");
  if(action==="snapshot")return this.json("GET","/snapshot/"+encodeURIComponent(id));
  if(action==="screenshot"){const r=await this.json("GET","/screenshot/"+encodeURIComponent(id));return{mimeType:r.mimeType||"image/png",base64:r.base64,url:r.url||await this.ctx.storage.get("lastUrl")||""}}
  if(action==="click"){const selector=String(args.selector||"");if(!selector||selector.length>500)throw Error("Invalid selector.");const r=await this.json("POST","/click",{sessionId:id,selector});if(r.url)await this.ctx.storage.put("lastUrl",r.url);return r}
  if(action==="fill"){const selector=String(args.selector||""),value=String(args.value??"");if(!selector||selector.length>500||value.length>2000)throw Error("Invalid selector or text value.");return this.json("POST","/fill",{sessionId:id,selector,value})}
  if(action==="press"){const selector=String(args.selector||""),key=String(args.key||"");if(!selector||selector.length>500||!new Set(["Tab","Escape","ArrowDown","ArrowUp","ArrowLeft","ArrowRight","Home","End","PageDown","PageUp","Enter"]).has(key))throw Error("Invalid selector or disallowed key.");return this.json("POST","/press",{sessionId:id,selector,key})}
  throw Error("Unknown browser action.")
 }
}