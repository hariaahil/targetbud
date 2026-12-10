const base=()=>String(process.env.SUPABASE_URL||"").replace(/\/$/,"");
const anon=()=>process.env.SUPABASE_ANON_KEY;
const service=()=>process.env.SUPABASE_SERVICE_ROLE_KEY;
const timeout=()=>AbortSignal.timeout(9000);
async function db(path,options={}){const r=await fetch(base()+"/rest/v1/"+path,{...options,headers:{apikey:service(),Authorization:"Bearer "+service(),"Content-Type":"application/json",Prefer:"return=representation",...(options.headers||{})},signal:timeout()});const t=await r.text();if(!r.ok)throw Error("Crawl job database returned HTTP "+r.status+": "+t.slice(0,180));return t?JSON.parse(t):[]}
async function user(req){const token=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!token||!base()||!anon()||!service())return null;const r=await fetch(base()+"/auth/v1/user",{headers:{apikey:anon(),Authorization:"Bearer "+token},signal:timeout()});return r.ok?r.json():null}
function validUrl(raw){if(typeof raw!=="string"||raw.length>2048)return false;try{const u=new URL(raw);return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password&&(!u.port||u.port===(u.protocol==="http:"?"80":"443"))}catch{return false}}
function limits(body){const pageLimit=[8,15,25].includes(Number(body.page_limit))?Number(body.page_limit):8;const maxDepth=[1,2,3].includes(Number(body.max_depth))?Number(body.max_depth):1;return{page_limit:pageLimit,max_depth:maxDepth}}
export default async function handler(req,res){
  res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
  if(!["GET","POST","PATCH","DELETE"].includes(req.method)){res.setHeader("Allow","GET, POST, PATCH, DELETE");return res.status(405).json({error:"Method not allowed."})}
  if(!base()||!anon()||!service())return res.status(503).json({error:"Configure Supabase server credentials and run seo-crawl-jobs.sql in the intended database."});
  try{
    const u=await user(req);if(!u?.id)return res.status(401).json({error:"Sign in to manage crawl jobs."});
    if(req.method==="GET"){
      const [jobs,schedules]=await Promise.all([
        db("seo_crawl_jobs?user_id=eq."+u.id+"&select=id,url,page_limit,max_depth,status,progress,stage,error,result,created_at,started_at,completed_at,updated_at&order=created_at.desc&limit=30"),
        db("seo_crawl_schedules?user_id=eq."+u.id+"&select=id,url,page_limit,max_depth,frequency,active,next_run_at,last_enqueued_at,created_at&order=created_at.desc&limit=10")
      ]);
      return res.status(200).json({jobs,schedules});
    }
    if(req.method==="POST"){
      const body=req.body||{},cfg=limits(body);
      if(body.type==="schedule"){
        if(!validUrl(body.url)||!["daily","weekly"].includes(body.frequency))return res.status(400).json({error:"Provide a public HTTP(S) URL and daily or weekly frequency."});
        const existing=await db("seo_crawl_schedules?user_id=eq."+u.id+"&select=id&active=eq.true");
        if(existing.length>=5)return res.status(429).json({error:"Maximum 5 active crawl schedules per account."});
        const rows=await db("seo_crawl_schedules",{method:"POST",body:JSON.stringify({user_id:u.id,url:body.url,page_limit:cfg.page_limit,max_depth:cfg.max_depth,frequency:body.frequency,active:true,next_run_at:new Date().toISOString()})});
        return res.status(201).json({schedule:rows[0]});
      }
      if(!validUrl(body.url))return res.status(400).json({error:"Enter a valid public HTTP(S) URL without credentials or a custom port."});
      const [active,recent]=await Promise.all([
        db("seo_crawl_jobs?user_id=eq."+u.id+"&status=in.(queued,running,paused)&select=id"),
        db("seo_crawl_jobs?user_id=eq."+u.id+"&created_at=gte."+encodeURIComponent(new Date(Date.now()-86400000).toISOString())+"&select=id")
      ]);
      if(active.length>=3)return res.status(429).json({error:"You can have up to 3 active crawl jobs at a time."});
      if(recent.length>=10)return res.status(429).json({error:"Daily crawl-job limit reached (10 jobs per 24 hours)."});
      const rows=await db("seo_crawl_jobs",{method:"POST",body:JSON.stringify({user_id:u.id,url:body.url,...cfg,status:"queued",progress:0,stage:"Starting immediately"})});
      const origin=String(process.env.TARGETBUD_SEO_INTERNAL_URL||(process.env.VERCEL_URL?"https://"+process.env.VERCEL_URL:"")).replace(/\\/$/,"");
      const workerSecret=process.env.CRON_SECRET;
      if(origin&&workerSecret){
        try{
          const started=await fetch(origin+"/api/seo-crawl-worker",{method:"POST",headers:{Authorization:"Bearer "+workerSecret,"Content-Type":"application/json"},body:JSON.stringify({trigger:"on-demand"}),signal:AbortSignal.timeout(55000)});
          if(!started.ok){const detail=await started.text();return res.status(202).json({job:rows[0],worker:"queued",warning:"The job was saved, but immediate worker start did not complete: "+detail.slice(0,160)});}
          return res.status(201).json({job:rows[0],worker:"started"});
        }catch(e){return res.status(202).json({job:rows[0],worker:"queued",warning:"The job was saved and will remain queued until the worker can be invoked."});}
      }
      return res.status(202).json({job:rows[0],worker:"queued",warning:"Set TARGETBUD_SEO_INTERNAL_URL and CRON_SECRET to enable immediate worker invocation."});
    }
    if(req.method==="PATCH"){
      const id=String(req.body?.id||""),action=String(req.body?.action||"");
      if(!/^[0-9a-f-]{36}$/i.test(id)||!["pause","resume","cancel"].includes(action))return res.status(400).json({error:"Invalid crawl-job action."});
      const rows=await db("seo_crawl_jobs?id=eq."+id+"&user_id=eq."+u.id+"&select=id,status");
      if(!rows.length)return res.status(404).json({error:"Crawl job not found."});
      const current=rows[0];let patch;
      if(action==="pause"){
        if(!["queued","running"].includes(current.status))return res.status(409).json({error:"Only queued or running jobs can be paused."});
        patch=current.status==="queued"?{status:"paused",stage:"Paused by user"}:{pause_requested:true,stage:"Pause requested"};
      }else if(action==="resume"){
        if(current.status!=="paused")return res.status(409).json({error:"Only paused jobs can be resumed."});
        patch={status:"queued",pause_requested:false,cancel_requested:false,stage:"Queued to resume",error:null};
      }else{
        if(["completed","failed","cancelled"].includes(current.status))return res.status(409).json({error:"This job has already finished."});
        patch=current.status==="queued"||current.status==="paused"?{status:"cancelled",cancel_requested:true,stage:"Cancelled",completed_at:new Date().toISOString()}:{cancel_requested:true,stage:"Cancellation requested"};
      }
      const expectedStatus=action==="resume"?"paused":current.status;
      const updated=await db("seo_crawl_jobs?id=eq."+id+"&user_id=eq."+u.id+"&status=eq."+expectedStatus,{method:"PATCH",body:JSON.stringify({...patch,updated_at:new Date().toISOString()})});
      if(!updated.length)return res.status(409).json({error:"The crawl job changed state. Refresh and try again."});
      return res.status(200).json({job:updated[0]});
    }
    if(req.method==="DELETE"){
      const id=String(req.body?.id||"");
      if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(400).json({error:"Invalid schedule."});
      const rows=await db("seo_crawl_schedules?id=eq."+id+"&user_id=eq."+u.id,{method:"PATCH",body:JSON.stringify({active:false,updated_at:new Date().toISOString()})});
      if(!rows.length)return res.status(404).json({error:"Schedule not found."});
      return res.status(200).json({schedule:rows[0]});
    }
  }catch(e){return res.status(500).json({error:e.message||"Crawl job request failed."})}
}
