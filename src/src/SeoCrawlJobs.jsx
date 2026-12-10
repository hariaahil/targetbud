import React,{useCallback,useEffect,useState}from"react";
function exportActionPlan(job){const plan=job.result?.seoActionPlan;if(!plan?.items?.length)return;const columns=["priority","category","title","evidence","action","effort","affectedUrls"];const quote=v=>"\""+String(Array.isArray(v)?v.join(" | "):v??"").replace(/"/g,"\"\"")+"\"";const csv=[columns.map(quote).join(","),...plan.items.map(item=>columns.map(k=>quote(item[k])).join(","))].join("\r\n");const blob=new Blob(["\\uFEFF"+csv],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="targetbud-seo-action-plan.csv";a.click();URL.revokeObjectURL(url)}
import "./seo-analyzer.css";
export default function SeoCrawlJobs({session}){
  const [url,setUrl]=useState(""),[pageLimit,setPageLimit]=useState("8"),[maxDepth,setMaxDepth]=useState("1"),[frequency,setFrequency]=useState("weekly");
  const [jobs,setJobs]=useState([]),[schedules,setSchedules]=useState([]),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
  const token=session?.access_token||"";
  const refresh=useCallback(async()=>{
    if(!token)return;
    const r=await fetch("/api/seo-crawl-jobs",{headers:{Authorization:"Bearer "+token}});
    const d=await r.json();if(!r.ok)throw Error(d.error||"Could not load crawl jobs.");
    setJobs(Array.isArray(d.jobs)?d.jobs:[]);setSchedules(Array.isArray(d.schedules)?d.schedules:[]);
  },[token]);
  useEffect(()=>{if(!token){setJobs([]);setSchedules([]);return}refresh().catch(e=>setError(e.message));const timer=setInterval(()=>refresh().catch(()=>{}),8000);return()=>clearInterval(timer)},[token,refresh]);
  async function send(method,body){
    setError("");setMessage("");setBusy(true);
    try{const r=await fetch("/api/seo-crawl-jobs",{method,headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error||"Crawl job request failed.");await refresh();return d}
    catch(e){setError(e.message||"Request failed.");return null}finally{setBusy(false)}
  }
  async function createJob(e){e.preventDefault();const d=await send("POST",{url,page_limit:Number(pageLimit),max_depth:Number(maxDepth)});if(d?.job){setMessage("Crawl job queued. It will start when a worker picks it up.");setUrl("")}}
  async function createSchedule(e){e.preventDefault();const d=await send("POST",{type:"schedule",url,page_limit:Number(pageLimit),max_depth:Number(maxDepth),frequency});if(d?.schedule){setMessage("Recurring crawl schedule saved.");setUrl("")}}
  if(!token)return <section className="seo-crawl-jobs"><h3>Full-site crawl jobs</h3><p>Sign in to queue background crawls, monitor progress and manage recurring audits. Your crawl history remains private to your account.</p></section>;
  return <section className="seo-crawl-jobs">
    <div className="seo-crawl-jobs-head"><div><span className="seo-kicker">BACKGROUND CRAWLER</span><h3>Full-site crawl jobs</h3><p>Run a bounded crawl in the background. You can leave this page and return to check the result.</p></div><span className="seo-job-limit">3 active jobs · 10 per 24h</span></div>
    <form className="seo-job-form" onSubmit={createJob}>
      <label>Website URL<input type="url" required maxLength="2048" placeholder="https://example.com" value={url} onChange={e=>setUrl(e.target.value)}/></label>
      <label>Page limit<select value={pageLimit} onChange={e=>setPageLimit(e.target.value)}><option value="8">8 pages · Quick</option><option value="15">15 pages · Standard</option><option value="25">25 pages · Extended</option></select></label>
      <label>Depth<select value={maxDepth} onChange={e=>setMaxDepth(e.target.value)}><option value="1">1 level</option><option value="2">2 levels</option><option value="3">3 levels</option></select></label>
      <button disabled={busy}>Queue crawl</button>
    </form>
    <form className="seo-job-schedule-form" onSubmit={createSchedule}>
      <label>Repeat this crawl<select value={frequency} onChange={e=>setFrequency(e.target.value)}><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label>
      <button type="submit" className="seo-export" disabled={busy||!url.trim()}>Save recurring schedule</button>
      <small>Schedules enqueue a new crawl when due. Maximum 5 active schedules.</small>
    </form>
    {message&&<p className="seo-job-message" role="status">{message}</p>}{error&&<p className="seo-error" role="alert">{error}</p>}
    <h4>Recent crawl jobs</h4>
    {!jobs.length?<p className="seo-job-empty">No crawl jobs yet. Queue your first website above.</p>:jobs.map(job=><article className="seo-job-card" key={job.id}>
      <div className="seo-job-top"><div><b>{job.url}</b><small>{new Date(job.created_at).toLocaleString()}</small></div><span className={"seo-job-status "+job.status}>{job.status}</span></div>
      <div className="seo-job-progress"><span style={{width:Math.max(0,Math.min(100,Number(job.progress)||0))+"%"}}/></div>
      <div className="seo-job-meta"><span>{job.stage||job.status}</span><span>{job.progress||0}% · {job.page_limit} pages · depth {job.max_depth}</span></div>
      {job.error&&<p className="seo-error">{job.error}</p>}
      {job.result?.crawl&&<p className="seo-job-result"><b>{job.result.crawl.pageCount||0} pages scanned</b> · {job.result.crawl.failedPages?.length||0} failed · {job.result.crawl.remainingDiscovered||0} discovered but not scanned</p>}
      <div className="seo-job-actions">
        {job.status==="queued"||job.status==="running"?<button type="button" className="seo-export" disabled={busy} onClick={()=>send("PATCH",{id:job.id,action:"pause"})}>Pause</button>:null}
        {job.status==="paused"?<button type="button" className="seo-export" disabled={busy} onClick={()=>send("PATCH",{id:job.id,action:"resume"})}>Resume</button>:null}
        {["queued","running","paused"].includes(job.status)?<button type="button" className="seo-export" disabled={busy} onClick={()=>send("PATCH",{id:job.id,action:"cancel"})}>Cancel</button>:null}
      </div>
      {job.result?.seoActionPlan&&<section className="seo-action-plan" aria-label="Automated SEO action plan"><div className="seo-action-plan-head"><div><b>Prioritized SEO action plan</b><small>Generated from crawl evidence · transparent rules, not an external AI claim</small></div><button type="button" className="seo-export" onClick={()=>exportActionPlan(job)}>Export action plan CSV</button></div><div className="seo-action-counts"><span>{job.result.seoActionPlan.counts.high} high</span><span>{job.result.seoActionPlan.counts.medium} medium</span><span>{job.result.seoActionPlan.counts.low} low</span></div>{job.result.seoActionPlan.items.length?job.result.seoActionPlan.items.map(item=><article className="seo-action-item" key={item.id}><div className="seo-action-item-top"><b>{item.title}</b><span className={"seo-action-priority "+item.priority}>{item.priority}</span></div><small>{item.category} · Effort: {item.effort}</small><p><b>Evidence:</b> {item.evidence}</p><p><b>Recommended action:</b> {item.action}</p>{item.affectedUrls?.length>0&&<details><summary>{item.affectedUrls.length} affected URL(s)</summary>{item.affectedUrls.map(url=><p className="seo-action-url" key={url}>{url}</p>)}</details>}</article>):<p>No actionable issues were detected by the current rule set. Review the crawl findings and coverage before treating this as a clean bill of health.</p>}<small>Recommendations are heuristic guidance from observed crawl data. They do not guarantee rankings; confirm each change against the page's intent and indexing requirements.</small></section>}
      {job.result?.checks?.length>0&&<details><summary>View crawl findings</summary>{job.result.checks.map((x,i)=><p key={i}><b>{x.name}:</b> {x.detail}</p>)}</details>}
    </article>)}
    <h4>Recurring schedules</h4>
    {!schedules.length?<p className="seo-job-empty">No recurring schedules configured.</p>:schedules.map(s=><article className="seo-job-card seo-schedule-card" key={s.id}><div><b>{s.url}</b><small>{s.frequency} · next run {new Date(s.next_run_at).toLocaleString()}</small></div><span className={"seo-job-status "+(s.active?"queued":"cancelled")}>{s.active?"active":"paused"}</span>{s.active&&<button type="button" className="seo-export" disabled={busy} onClick={()=>send("DELETE",{id:s.id})}>Pause schedule</button>}</article>)}
    <small className="seo-job-footnote">Jobs are private to your signed-in account. Each crawl is limited to 25 pages, 3 link levels, 28 fetches and the existing per-crawl time budget. Worker scheduling requires the configured Vercel Cron and Supabase SQL setup.</small>
  </section>;
}
