function response(res,status,data){return res.status(status).json(data)}
async function authenticate(req){
  const token=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");
  if(!token)throw new Error("Sign in to sync audit history.");
  const url=process.env.SUPABASE_URL,anon=process.env.SUPABASE_ANON_KEY,service=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!anon||!service)throw new Error("Cloud history is not configured.");
  const r=await fetch(url.replace(/\/$/,"")+"/auth/v1/user",{headers:{apikey:anon,Authorization:"Bearer "+token},signal:AbortSignal.timeout(6000)});
  if(!r.ok)throw new Error("Your session expired. Please sign in again.");
  const user=await r.json();return {user,base:url.replace(/\/$/,""),service};
}
export default async function handler(req,res){
  res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
  if(!["GET","POST"].includes(req.method)){res.setHeader("Allow","GET, POST");return response(res,405,{error:"Method not allowed."})}
  try{
    const {user,base,service}=await authenticate(req);
    const headers={apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"};
    if(req.method==="GET"){
      const q=new URLSearchParams({select:"id,url,checked_at,score,summary",user_id:"eq."+user.id,order:"checked_at.desc",limit:"10"});
      const r=await fetch(base+"/rest/v1/seo_audit_history?"+q,{headers,signal:AbortSignal.timeout(7000)});
      if(!r.ok)throw new Error("Could not load cloud history. Check the database setup.");
      return response(res,200,{history:await r.json()});
    }
    const body=req.body||{};
    if(typeof body.url!=="string"||body.url.length>2048||!/^https?:\/\//i.test(body.url)||!Number.isFinite(body.score)||body.score<0||body.score>100)return response(res,400,{error:"Invalid audit history record."});
    const payload={user_id:user.id,url:body.url,checked_at:body.checkedAt||new Date().toISOString(),score:Math.round(body.score),summary:String(body.summary||"").slice(0,12000)};
    const r=await fetch(base+"/rest/v1/seo_audit_history",{method:"POST",headers:{...headers,Prefer:"return=minimal"},body:JSON.stringify(payload),signal:AbortSignal.timeout(7000)});
    if(!r.ok)throw new Error("Could not save cloud history. Check the database setup.");
    return response(res,201,{saved:true});
  }catch(e){return response(res,400,{error:e.message||"Cloud history unavailable."})}
}
