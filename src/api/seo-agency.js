const base=()=>String(process.env.SUPABASE_URL||"").replace(/\/$/,"");
const service=()=>process.env.SUPABASE_SERVICE_ROLE_KEY;
async function db(path,options={}){const key=service();const r=await fetch(base()+"/rest/v1/"+path,{...options,headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=representation",...(options.headers||{})},signal:AbortSignal.timeout(10000)});const body=await r.text();if(!r.ok)throw Error("Agency workspace database request failed: "+body.slice(0,180));return body?JSON.parse(body):[]}
async function authenticate(req){const token=String(req.headers.authorization||"").replace(/^Bearer\\s+/i,"");if(!token)throw Error("Sign in to manage an agency workspace.");const r=await fetch(base()+"/auth/v1/user",{headers:{apikey:process.env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token},signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error("Your session expired. Sign in again.");return r.json()}
const clean=s=>String(s??"").trim();
function domainOf(value){let raw=clean(value).toLowerCase();try{if(!/^https?:\\/\\//.test(raw))raw="https://"+raw;const u=new URL(raw);if(!["http:","https:"].includes(u.protocol)||u.username||u.password)return "";const host=u.hostname.toLowerCase().replace(/^www\\./,"");if(host.length>253||!/^([a-z0-9-]+\\.)+[a-z]{2,}$/i.test(host))return "";return host}catch{return ""}}
function validLogo(value){const s=clean(value);if(!s)return null;try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password&&s.length<=2048?s:null}catch{return null}}
function color(value,fallback){const s=clean(value);return /^#[0-9a-f]{6}$/i.test(s)?s:fallback}
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
 if(!base()||!service()||!process.env.SUPABASE_ANON_KEY)return res.status(503).json({error:"Supabase server credentials are required."});
 try{
  const user=await authenticate(req);
  const agencies=await db("seo_agencies?owner_user_id=eq."+user.id+"&select=*&limit=1");
  let agency=agencies[0]||null;
  if(req.method==="GET"){
   if(!agency)return res.status(200).json({agency:null,clients:[]});
   const clients=await db("seo_agency_clients?agency_id=eq."+agency.id+"&select=*&order=created_at.desc");
   return res.status(200).json({agency,clients});
  }
  if(req.method==="POST"){
   const action=clean(req.body?.action);
   if(action==="save-agency"){
    const name=clean(req.body?.name);
    if(name.length<2||name.length>120)return res.status(400).json({error:"Agency name must be 2–120 characters."});
    const payload={name,logo_url:validLogo(req.body?.logoUrl),primary_color:color(req.body?.primaryColor,"#263323"),updated_at:new Date().toISOString()};
    const rows=agency?await db("seo_agencies?id=eq."+agency.id,{method:"PATCH",body:JSON.stringify(payload)}):await db("seo_agencies",{method:"POST",body:JSON.stringify({...payload,owner_user_id:user.id})});
    return res.status(200).json({agency:rows[0]});
   }
   if(action==="add-client"){
    if(!agency)return res.status(400).json({error:"Create your agency workspace first."});
    const existing=await db("seo_agency_clients?agency_id=eq."+agency.id+"&select=id");
    if(existing.length>=25)return res.status(429).json({error:"This workspace supports up to 25 client websites."});
    const clientName=clean(req.body?.clientName),domain=domainOf(req.body?.domain),email=clean(req.body?.email).toLowerCase();
    if(clientName.length<2||clientName.length>120||!domain)return res.status(400).json({error:"Enter a client name and a valid website domain."});
    if(email&&!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))return res.status(400).json({error:"Enter a valid client report email."});
    const rows=await db("seo_agency_clients",{method:"POST",body:JSON.stringify({agency_id:agency.id,client_name:clientName,domain,contact_email:email||null})});
    return res.status(201).json({client:rows[0]});
   }
   return res.status(400).json({error:"Unknown agency action."});
  }
  if(req.method==="PATCH"){
   if(!agency)return res.status(404).json({error:"Agency workspace not found."});
   const id=clean(req.body?.id);if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(400).json({error:"Invalid client."});
   const owned=await db("seo_agency_clients?id=eq."+id+"&agency_id=eq."+agency.id+"&select=id");
   if(!owned.length)return res.status(404).json({error:"Client not found."});
   const p=req.body||{},payload={updated_at:new Date().toISOString()};
   if(p.clientName!==undefined){const v=clean(p.clientName);if(v.length<2||v.length>120)return res.status(400).json({error:"Client name must be 2–120 characters."});payload.client_name=v}
   if(p.domain!==undefined){const v=domainOf(p.domain);if(!v)return res.status(400).json({error:"Enter a valid website domain."});payload.domain=v}
   if(p.email!==undefined){const v=clean(p.email).toLowerCase();if(v&&!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(v))return res.status(400).json({error:"Enter a valid email."});payload.contact_email=v||null}
   if(p.reportBrandName!==undefined)payload.report_brand_name=clean(p.reportBrandName).slice(0,120)||null;
   if(p.reportLogoUrl!==undefined){const v=validLogo(p.reportLogoUrl);if(clean(p.reportLogoUrl)&&!v)return res.status(400).json({error:"Report logo must be a valid HTTPS URL."});payload.report_logo_url=v}
   if(p.reportPrimaryColor!==undefined)payload.report_primary_color=color(p.reportPrimaryColor,"#263323");
   if(p.active!==undefined)payload.active=!!p.active;
   const rows=await db("seo_agency_clients?id=eq."+id+"&agency_id=eq."+agency.id,{method:"PATCH",body:JSON.stringify(payload)});
   return res.status(200).json({client:rows[0]});
  }
  if(req.method==="DELETE"){
   if(!agency)return res.status(404).json({error:"Agency workspace not found."});
   const id=clean(req.body?.id);if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(400).json({error:"Invalid client."});
   await db("seo_agency_clients?id=eq."+id+"&agency_id=eq."+agency.id,{method:"DELETE"});
   return res.status(200).json({deleted:true});
  }
  return res.status(405).json({error:"Method not allowed."});
 }catch(e){return res.status(400).json({error:e.message||"Agency workspace request failed."})}
}
