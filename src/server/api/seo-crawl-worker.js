import { randomUUID } from "node:crypto";
import { buildSeoActionPlan } from "./seo-action-plan.js";
import deepAuditHandler from "./deep-audit.js";
const base=()=>String(process.env.SUPABASE_URL||"").replace(/\/$/,"");
const service=()=>process.env.SUPABASE_SERVICE_ROLE_KEY;
const timeout=()=>AbortSignal.timeout(50000);
async function db(path,options={}){const r=await fetch(base()+"/rest/v1/"+path,{...options,headers:{apikey:service(),Authorization:"Bearer "+service(),"Content-Type":"application/json",Prefer:"return=representation",...(options.headers||{})},signal:timeout()});const t=await r.text();if(!r.ok)throw Error("Crawl worker database returned HTTP "+r.status+": "+t.slice(0,180));return t?JSON.parse(t):[]}
function isoNext(date,frequency){const d=new Date(date);d.setUTCDate(d.getUTCDate()+(frequency==="weekly"?7:1));return d.toISOString()}
async function enqueueDueSchedules(now){
  const due=await db("seo_crawl_schedules?active=eq.true&next_run_at=lte."+encodeURIComponent(now.toISOString())+"&select=*&order=next_run_at.asc&limit=20");
  let enqueued=0;
  for(const s of due){
    try{
      const next=isoNext(now,s.frequency);
      const [activeUser,recentUser,activeSchedule]=await Promise.all([
        db("seo_crawl_jobs?user_id=eq."+s.user_id+"&status=in.(queued,running,paused)&select=id"),
        db("seo_crawl_jobs?user_id=eq."+s.user_id+"&created_at=gte."+encodeURIComponent(new Date(now.getTime()-86400000).toISOString())+"&select=id"),
        db("seo_crawl_jobs?schedule_id=eq."+s.id+"&status=in.(queued,running,paused)&select=id")
      ]);
      const moved=await db("seo_crawl_schedules?id=eq."+s.id+"&active=eq.true&next_run_at=eq."+encodeURIComponent(s.next_run_at),{method:"PATCH",body:JSON.stringify({next_run_at:next,last_enqueued_at:now.toISOString(),updated_at:now.toISOString()})});
      if(!moved.length)continue;
      if(activeUser.length>=3||recentUser.length>=10||activeSchedule.length)continue;
      await db("seo_crawl_jobs",{method:"POST",body:JSON.stringify({user_id:s.user_id,schedule_id:s.id,url:s.url,page_limit:s.page_limit,max_depth:s.max_depth,status:"queued",progress:0,stage:"Scheduled crawl queued"})});
      enqueued++;
    }catch{}
  }
  return enqueued;
}
async function claimOne(now){
  const candidates=await db("seo_crawl_jobs?status=eq.queued&select=id,url,page_limit,max_depth,attempts,max_attempts&order=created_at.asc&limit=5");
  let expired=[];
  if(candidates.length<5)expired=await db("seo_crawl_jobs?status=eq.running&lease_expires_at=lt."+encodeURIComponent(now.toISOString())+"&select=id,url,page_limit,max_depth,attempts,max_attempts,lease_expires_at&order=lease_expires_at.asc&limit="+(5-candidates.length));
  for(const item of [...candidates,...expired]){
    if(Number(item.attempts)>=Number(item.max_attempts)){if(item.lease_expires_at)await db("seo_crawl_jobs?id=eq."+item.id+"&status=eq.running&lease_expires_at=lt."+encodeURIComponent(now.toISOString()),{method:"PATCH",body:JSON.stringify({status:"failed",stage:"Worker lease expired",error:"The worker stopped before completing this crawl.",completed_at:new Date().toISOString(),lease_expires_at:null,worker_token:null,updated_at:new Date().toISOString()})});continue;}
    const token=randomUUID(),lease=new Date(Date.now()+55000).toISOString();
    const filter=item.lease_expires_at
      ?"id=eq."+item.id+"&status=eq.running&lease_expires_at=lt."+encodeURIComponent(now.toISOString())
      :"id=eq."+item.id+"&status=eq.queued";
    const claimed=await db("seo_crawl_jobs?"+filter,{method:"PATCH",body:JSON.stringify({status:"running",worker_token:token,lease_expires_at:lease,attempts:Number(item.attempts||0)+1,started_at:new Date().toISOString(),progress:8,stage:"Worker claimed job",error:null,pause_requested:false,cancel_requested:false})});
    if(claimed.length)return {...claimed[0],worker_token:token};
  }
  return null;
}
async function updateJob(job,patch){return db("seo_crawl_jobs?id=eq."+job.id+"&worker_token=eq."+job.worker_token,{method:"PATCH",body:JSON.stringify({...patch,updated_at:new Date().toISOString(),lease_expires_at:null,worker_token:null})})}
export default async function handler(req,res){
  res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
  if(req.method!=="GET"&&req.method!=="POST"){res.setHeader("Allow","GET, POST");return res.status(405).json({error:"Method not allowed."})}
  const secret=process.env.CRON_SECRET;
  if(!secret||secret.length<32||secret==="REPLACE_WITH_CRON_SECRET"||req.headers.authorization!=="Bearer "+secret)return res.status(401).json({error:"Unauthorized crawl worker request."});
  if(!base()||!service())return res.status(503).json({error:"Supabase service credentials are not configured."});
  try{
    const now=new Date();
    await enqueueDueSchedules(now);
    const job=await claimOne(now);
    if(!job)return res.status(200).json({worker:true,processed:0,message:"No crawl jobs are ready."});
    await db("seo_crawl_jobs?id=eq."+job.id+"&worker_token=eq."+job.worker_token,{method:"PATCH",body:JSON.stringify({progress:15,stage:"Fetching and analyzing public pages",updated_at:new Date().toISOString()})});
    let response,data;
    try{
      let deepStatus=200,deepBody=null;
      const deepReq={
        method:"POST",
        url:"https://seo.targetbud.com/api/deep-audit",
        headers:{authorization:"Bearer "+secret,"x-forwarded-for":"127.0.0.1"},
        socket:{remoteAddress:"127.0.0.1"},
        body:{url:job.url,crawl:{pageLimit:job.page_limit,maxDepth:job.max_depth},jobId:job.id,workerToken:job.worker_token}
      };
      const deepRes={
        setHeader(){return this;},
        status(code){deepStatus=Number(code)||200;return this;},
        json(value){deepBody=value;return this;}
      };
      await deepAuditHandler(deepReq,deepRes);
      data=deepBody||{error:"Crawler returned an empty response."};
      response={ok:deepStatus>=200&&deepStatus<300,status:deepStatus};
    }catch(e){data={error:e.message||"Crawler request failed."};response={ok:false,status:502}}
    const currentRows=await db("seo_crawl_jobs?id=eq."+job.id+"&worker_token=eq."+job.worker_token+"&select=status,pause_requested,cancel_requested");
    const current=currentRows[0];
    if(!current)return res.status(200).json({worker:true,jobId:job.id,processed:1,staleLease:true});
    if(current.cancel_requested||current.status==="cancelled"){
      await updateJob(job,{status:"cancelled",progress:0,stage:"Cancelled",completed_at:new Date().toISOString()});
      return res.status(200).json({worker:true,jobId:job.id,processed:1,status:"cancelled"});
    }
    if(current.pause_requested||current.status==="paused"||data.crawl?.haltedStatus==="paused"){
      await updateJob(job,{status:"paused",progress:Math.min(95,Number(data.crawl?.pageCount||0)*4),stage:"Paused by user",result:data});
      return res.status(200).json({worker:true,jobId:job.id,processed:1,status:"paused"});
    }
    if(response.ok&&Array.isArray(data.checks)){
      const result={...data,seoActionPlan:buildSeoActionPlan(data)};
      await updateJob(job,{status:"completed",progress:100,stage:"Completed",result,error:null,completed_at:new Date().toISOString()});
      return res.status(200).json({worker:true,jobId:job.id,processed:1,status:"completed",pages:data.crawl?.pageCount||0});
    }
    const attempts=Number(job.attempts||0);
    if(attempts<Number(job.max_attempts||3)){
      await updateJob(job,{status:"queued",progress:0,stage:"Retry queued",error:String(data.error||"Crawl failed.").slice(0,1000)});
      return res.status(200).json({worker:true,jobId:job.id,processed:1,status:"retry"});
    }
    await updateJob(job,{status:"failed",progress:0,stage:"Failed",error:String(data.error||"Crawl failed.").slice(0,1000),completed_at:new Date().toISOString()});
    return res.status(200).json({worker:true,jobId:job.id,processed:1,status:"failed"});
  }catch(e){return res.status(500).json({error:e.message||"Crawl worker failed."})}
}
