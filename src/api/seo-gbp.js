import { createCipheriv,createDecipheriv,createHmac,randomBytes } from "node:crypto";
const base=()=>String(process.env.SUPABASE_URL||"").replace(/\/$/,"");
const key=()=>{const raw=process.env.GBP_TOKEN_ENCRYPTION_KEY||"";if(!/^[a-f0-9]{64}$/i.test(raw))throw Error("Set GBP_TOKEN_ENCRYPTION_KEY to 32 random bytes encoded as 64 hex characters.");return Buffer.from(raw,"hex")};
const redirect=()=>process.env.GBP_REDIRECT_URI;
const cookieName="tb_gbp_state";
function seal(value){const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key(),iv),data=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);return [iv.toString("hex"),cipher.getAuthTag().toString("hex"),data.toString("hex")].join(".")}
function unseal(value){const [iv,tag,data]=String(value||"").split(".");const decipher=createDecipheriv("aes-256-gcm",key(),Buffer.from(iv,"hex"));decipher.setAuthTag(Buffer.from(tag,"hex"));return Buffer.concat([decipher.update(Buffer.from(data,"hex")),decipher.final()]).toString("utf8")}
function sign(value){return createHmac("sha256",process.env.GBP_TOKEN_ENCRYPTION_KEY).update(value).digest("hex")}
function stateCookie(res,state){res.setHeader("Set-Cookie",cookieName+"="+state+"."+sign(state)+"; HttpOnly; Secure; SameSite=Lax; Path=/api/seo-gbp; Max-Age=600")}
function clearCookie(res){res.setHeader("Set-Cookie",cookieName+"=; HttpOnly; Secure; SameSite=Lax; Path=/api/seo-gbp; Max-Age=0")}
async function authUser(req){const token=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!token)return null;const r=await fetch(base()+"/auth/v1/user",{headers:{apikey:process.env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token},signal:AbortSignal.timeout(8000)});return r.ok?r.json():null}
async function db(path,options={}){const r=await fetch(base()+"/rest/v1/"+path,{...options,headers:{apikey:process.env.SUPABASE_SERVICE_ROLE_KEY,Authorization:"Bearer "+process.env.SUPABASE_SERVICE_ROLE_KEY,"Content-Type":"application/json",Prefer:"return=representation",...(options.headers||{})},signal:AbortSignal.timeout(10000)});const t=await r.text();if(!r.ok)throw Error("Google Business connection storage failed: "+t.slice(0,160));return t?JSON.parse(t):[]}
async function tokenFor(userId){const rows=await db("seo_gbp_connections?user_id=eq."+userId+"&select=*&limit=1");if(!rows.length)throw Error("Connect your Google Business Profile first.");const row=rows[0];let token=unseal(row.refresh_token_encrypted);const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:process.env.GBP_CLIENT_ID,client_secret:process.env.GBP_CLIENT_SECRET,refresh_token:token,grant_type:"refresh_token"}),signal:AbortSignal.timeout(10000)});const d=await r.json();if(!r.ok)throw Error(d.error_description||d.error||"Google token refresh failed.");return d.access_token}
async function google(url,token){const r=await fetch(url,{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(12000)});const d=await r.json();if(!r.ok)throw Error(d.error?.message||"Google Business Profile API request failed.");return d}
export default async function handler(req,res){
res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
try{
if(!base()||!process.env.SUPABASE_ANON_KEY||!process.env.SUPABASE_SERVICE_ROLE_KEY)return res.status(503).json({error:"Supabase server credentials are required."});
if(!process.env.GBP_CLIENT_ID||!process.env.GBP_CLIENT_SECRET||!redirect())return res.status(503).json({error:"Google Business Profile OAuth is not configured."});
if(req.method==="GET"&&new URL(req.url,"https://targetbud.invalid").searchParams.get("code")){
const cookies=Object.fromEntries(String(req.headers.cookie||"").split(";").map(x=>x.trim().split("=")).filter(x=>x.length===2));const packed=cookies[cookieName]||"",[state,mac]=packed.split(".");const q=new URL(req.url,"https://targetbud.invalid").searchParams;
if(!state||!mac||mac!==sign(state)||state!==q.get("state"))return res.status(400).send("OAuth state validation failed.");
const user=await authUser(req);if(!user?.id)return res.status(401).send("Your TargetBud session expired. Return to the analyzer and sign in again.");
const t=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code:q.get("code"),client_id:process.env.GBP_CLIENT_ID,client_secret:process.env.GBP_CLIENT_SECRET,redirect_uri:redirect(),grant_type:"authorization_code"}),signal:AbortSignal.timeout(10000)});const token=await t.json();if(!t.ok||!token.refresh_token)return res.status(400).send("Google did not return an offline refresh token. Revoke TargetBud access and reconnect.");
await db("seo_gbp_connections?on_conflict=user_id",{method:"POST",headers:{"Prefer":"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({user_id:user.id,refresh_token_encrypted:seal(token.refresh_token),scope:"business.manage",updated_at:new Date().toISOString()})});clearCookie(res);res.setHeader("Location","/tools/seo-analyzer?gbp=connected");return res.status(302).end();
}
const user=await authUser(req);if(!user?.id)return res.status(401).json({error:"Sign in to connect Google Business Profile."});
if(req.method==="GET"){
const action=new URL(req.url,"https://targetbud.invalid").searchParams.get("action")||"status";
if(action==="connect"){key();const state=randomBytes(24).toString("hex");stateCookie(res,state);const u=new URL("https://accounts.google.com/o/oauth2/v2/auth");for(const [k,v] of Object.entries({client_id:process.env.GBP_CLIENT_ID,redirect_uri:redirect(),response_type:"code",scope:"https://www.googleapis.com/auth/business.manage",access_type:"offline",prompt:"consent",include_granted_scopes:"true",state}))u.searchParams.set(k,v);res.setHeader("Location",u.toString());return res.status(302).end()}
if(action==="status"){const rows=await db("seo_gbp_connections?user_id=eq."+user.id+"&select=updated_at,scope&limit=1");return res.status(200).json({connected:!!rows.length,updatedAt:rows[0]?.updated_at||null})}
const token=await tokenFor(user.id);
if(action==="locations"){const accounts=await google("https://mybusinessaccountmanagement.googleapis.com/v1/accounts",token);const locations=[];for(const account of accounts.accounts||[]){const id=account.name.split("/").pop();const data=await google("https://mybusinessbusinessinformation.googleapis.com/v1/accounts/"+id+"/locations?readMask=name,title,storefrontAddress,websiteUri,phoneNumbers,regularHours,metadata&pageSize=100",token);for(const loc of data.locations||[])locations.push({...loc,accountName:account.name,accountId:id})}return res.status(200).json({locations})}
if(action==="reviews"){const accountId=String(new URL(req.url,"https://targetbud.invalid").searchParams.get("account")||""),locationId=String(new URL(req.url,"https://targetbud.invalid").searchParams.get("location")||"");if(!/^\d+$/.test(accountId)||!/^\d+$/.test(locationId))return res.status(400).json({error:"Select a valid Google Business account and location."});const d=await google("https://mybusiness.googleapis.com/v4/accounts/"+accountId+"/locations/"+locationId+"/reviews?pageSize=50",token);return res.status(200).json({reviews:d.reviews||[],averageRating:d.averageRating,totalReviewCount:d.totalReviewCount})}
return res.status(400).json({error:"Unknown Google Business action."})
}
if(req.method==="DELETE"){await db("seo_gbp_connections?user_id=eq."+user.id,{method:"DELETE"});return res.status(200).json({disconnected:true})}
return res.status(405).json({error:"Method not allowed."})
}catch(e){return res.status(400).json({error:e.message||"Google Business Profile request failed."})}
}