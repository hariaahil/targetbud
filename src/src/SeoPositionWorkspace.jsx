import React, { useEffect, useMemo, useState } from "react";
import "./seo-analyzer.css";

const COUNTRIES = [{code:"in",name:"India"},{code:"us",name:"United States"},{code:"gb",name:"United Kingdom"},{code:"au",name:"Australia"},{code:"ca",name:"Canada"}];
const STOP = new Set("about after again against all also and any are around because been before being between both but can could did does doing down each few for from further get got had has have having here how into its just more most much must near not now off once only other our out over own same she should some such than that the their them then there these they this those through too under until use using very was were what when where which while who why will with would your you website web page pages online service services company best".split(" "));
function hostOf(value){try{return new URL(/^https?:\/\//i.test(value)?value:"https://"+value).hostname.toLowerCase().replace(/^www\./,"")}catch{return""}}
function discoverFromAudit(audit){
 const pages=[audit?.page,...(audit?.deep?.crawl?.pages||[])].filter(Boolean);
 const candidates=new Map();
 const add=(phrase,weight,source)=>{
  const value=String(phrase||"").replace(/\s+/g," ").trim().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi,"");
  const words=value.toLowerCase().split(/\s+/).filter(Boolean);
  if(words.length<2||words.length>6||value.length<5||value.length>90||words.every(w=>STOP.has(w)))return;
  const key=value.toLowerCase();
  const old=candidates.get(key)||{keyword:value,score:0,sources:new Set()};
  old.score+=weight;old.sources.add(source);candidates.set(key,old);
 };
 for(const page of pages){
  add(page.title,5,"Page title");
  for(const h of [...(page.h1||[]),...(page.h2||[]),...(page.headings||[])])add(typeof h==="string"?h:h?.text,4,"Heading");
  for(const k of (page.keywords||[]).slice(0,12))add(k.word||k.keyword,3,"Page content");
  add(page.description,2,"Meta description");
 }
 const rows=[...candidates.values()].sort((a,b)=>b.score-a.score).slice(0,20).map(x=>({...x,sources:[...x.sources]}));
 return rows;
}
export default function SeoPositionWorkspace({audit,session,domain}){
 const [tracked,setTracked]=useState([]),[keyword,setKeyword]=useState(""),[country,setCountry]=useState("in"),[device,setDevice]=useState("desktop"),[allowPaid,setAllowPaid]=useState(false);
 const [busy,setBusy]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState(""),[history,setHistory]=useState({}),[results,setResults]=useState({});
 const suggestions=useMemo(()=>discoverFromAudit(audit),[audit]);
 const targetDomain=hostOf(domain||audit?.url||"");
 const headers=()=>({Authorization:"Bearer "+session?.access_token,"Content-Type":"application/json"});
 async function request(path,options={}){
  const response=await fetch(path,{...options,headers:{...headers(),...(options.headers||{})}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||"Request failed.");
  return data;
 }
 async function loadTracked(){
  if(!session?.access_token)return;
  try{const data=await request("/api/seo-tracking");setTracked(data.items||[])}catch(e){setError(e.message)}
 }
 useEffect(()=>{loadTracked()},[session?.access_token]);
 async function addKeyword(value){
  const phrase=String(value||keyword).trim();
  if(!session?.access_token){setError("Sign in to save keywords and their ranking history.");return}
  if(phrase.length<2){setError("Enter a keyword with at least 2 characters.");return}
  setBusy("add");setError("");setNotice("");
  try{
   await request("/api/seo-tracking",{method:"POST",body:JSON.stringify({keyword:phrase,domain:targetDomain,country,device})});
   setKeyword("");setNotice("Keyword added to Position Tracking.");await loadTracked();
  }catch(e){setError(e.message)}finally{setBusy("")}
 }
 async function checkKeyword(item){
  setBusy("check-"+item.id);setError("");setNotice("");
  try{
   const response=await fetch("/api/serp",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:item.keyword,country:item.country||country,language:"en",device:item.device||device,targetDomain:item.domain,allowPaidProvider:allowPaid})});
   const data=await response.json();if(!response.ok)throw new Error(data.error||"SERP lookup failed.");
   setResults(p=>({...p,[item.id]:data}));
   const observed={position:data.matchedPosition??null,ranking_url:data.matchedUrl??null,provider:data.provider,checked_at:data.checkedAt||new Date().toISOString()};
   await request("/api/seo-tracking",{method:"POST",body:JSON.stringify({action:"record-check",id:item.id,...observed})});
   setNotice("SERP observation saved to keyword history.");await loadTracked();
  }catch(e){setError(e.message)}finally{setBusy("")}
 }
 async function loadHistory(id){
  setBusy("history-"+id);setError("");
  try{const data=await request("/api/seo-tracking?id="+encodeURIComponent(id));setHistory(p=>({...p,[id]:data.history||[]}))}
  catch(e){setError(e.message)}finally{setBusy("")}
 }
 async function updateItem(item,patch){
  setBusy("update-"+item.id);setError("");
  try{await request("/api/seo-tracking",{method:"PATCH",body:JSON.stringify({id:item.id,...patch})});await loadTracked()}
  catch(e){setError(e.message)}finally{setBusy("")}
 }
 async function removeItem(item){
  setBusy("remove-"+item.id);setError("");
  try{await request("/api/seo-tracking",{method:"DELETE",body:JSON.stringify({id:item.id})});await loadTracked()}
  catch(e){setError(e.message)}finally{setBusy("")}
 }
 return <div className="seo-position-workspace">
  <div className="seo-position-head"><div><span className="seo-position-eyebrow">KEYWORD DISCOVERY &amp; SERP</span><h4>Discover and track search positions</h4><p>Find keyword phrases from this website's actual titles, headings and page content. Check observed search results on demand and keep a history for tracked terms.</p></div><div className="seo-position-count"><strong>{tracked.length}</strong><span>Tracked keywords</span></div></div>
  {!session&&<p className="seo-position-hint">Sign in to add keywords and save SERP observations.</p>}
  <section className="seo-position-discovery"><div className="seo-position-section-title"><div><b>Keyword opportunities from your website</b><p>Content-derived ideas only. These are not search-volume or demand estimates.</p></div><span>{suggestions.length} found</span></div>
   {suggestions.length?<div className="seo-position-suggestion-list">{suggestions.slice(0,12).map(item=><div className="seo-position-suggestion" key={item.keyword}><div><b>{item.keyword}</b><small>{item.sources.join(" · ")}</small></div><button type="button" disabled={!session||!!busy||tracked.some(t=>t.keyword.toLowerCase()===item.keyword.toLowerCase()&&t.domain===targetDomain)} onClick={()=>addKeyword(item.keyword)}>{tracked.some(t=>t.keyword.toLowerCase()===item.keyword.toLowerCase()&&t.domain===targetDomain)?"Added":"Track keyword"}</button></div>)}</div>:<p className="seo-position-empty"><strong>No keyword phrases could be extracted yet</strong><span>Run a website audit with page titles, headings and crawl content to discover relevant phrases.</span></p>}
  </section>
  <form className="seo-position-form" onSubmit={e=>{e.preventDefault();addKeyword()}}>
   <label><span>Add your own keyword</span><input required minLength={2} maxLength={120} placeholder="e.g. website development Hyderabad" value={keyword} onChange={e=>setKeyword(e.target.value)}/></label>
   <label><span>Country</span><select value={country} onChange={e=>setCountry(e.target.value)}>{COUNTRIES.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
   <label><span>Device</span><select value={device} onChange={e=>setDevice(e.target.value)}><option value="desktop">Desktop</option><option value="mobile">Mobile</option></select></label>
   <button disabled={!session||!!busy||!targetDomain}>{busy==="add"?"Adding…":"Add keyword"}</button>
  </form>
  <label className="seo-position-paid-optin"><input type="checkbox" checked={allowPaid} onChange={e=>setAllowPaid(e.target.checked)}/> Allow paid SERP providers for this manual check if the free provider is unavailable.</label>
  <p className="seo-position-hint">Free-first: the checker uses a configured SearXNG service first. Paid Bright Data or SerpApi requests are disabled unless you explicitly enable this option. SearXNG results are metasearch observations, not guaranteed Google rankings.</p>
  {error&&<p className="seo-error" role="alert">{error}</p>}{notice&&<p className="seo-position-notice" role="status">{notice}</p>}
  <div className="seo-position-table"><div className="seo-position-section-title"><div><b>Tracked keywords</b><p>Positions are recorded only after an actual SERP result is returned.</p></div></div>
   {tracked.length?<TablePlaceholder items={tracked} busy={busy} results={results} history={history} onCheck={checkKeyword} onHistory={loadHistory} onPause={updateItem} onRemove={removeItem}/>:<div className="seo-position-empty"><strong>No keywords tracked yet</strong><span>Add a discovered keyword or enter your own keyword above.</span></div>}
  </div>
 </div>;
}
function TablePlaceholder({items,busy,results,history,onCheck,onHistory,onPause,onRemove}){
 return <div className="seo-table-wrap"><table className="seo-data-table"><thead><tr><th>Keyword</th><th>Website</th><th>Latest position</th><th>Source</th><th>Last checked</th><th>Actions</th></tr></thead><tbody>{items.map(item=>{const result=results[item.id];return <React.Fragment key={item.id}><tr><td>{item.keyword}</td><td>{item.domain}</td><td>{item.last_position==null?(item.last_checked_at?"Not found in checked results":"Not checked"):"#"+item.last_position}</td><td>{result?.provider||item.last_provider||"—"}</td><td>{item.last_checked_at?new Date(item.last_checked_at).toLocaleString():"Pending"}</td><td><div className="seo-track-actions"><button type="button" disabled={!!busy} onClick={()=>onCheck(item)}>{busy==="check-"+item.id?"Checking…":"Check SERP"}</button><button type="button" className="seo-secondary" disabled={!!busy} onClick={()=>onHistory(item.id)}>History</button><button type="button" className="seo-secondary" disabled={!!busy} onClick={()=>onPause(item,{active:!item.active})}>{item.active?"Pause":"Resume"}</button><button type="button" className="seo-secondary" disabled={!!busy} onClick={()=>onRemove(item)}>Remove</button></div></td></tr>{result&&<tr><td colSpan="6"><div className="seo-position-result"><small>{result.provider} · {result.country?.toUpperCase()} · {result.device} · {result.matchedPosition==null?"Not found in checked results":"Observed position "+result.matchedPosition} · {result.note||"Observed SERP result; not a guaranteed or permanent ranking."}</small><details><summary>View returned search results ({result.results?.length||0})</summary>{result.results?.length?<div className="seo-position-serp-results">{result.results.slice(0,10).map((entry,index)=><div key={entry.url||index}><b>{entry.position}. <a href={entry.url} target="_blank" rel="noreferrer">{entry.title||entry.url}</a></b><small>{entry.domain}</small><p>{entry.snippet}</p></div>)}</div>:<p>No organic results were returned.</p>}{result.relatedSearches?.length>0&&<p><b>Related searches:</b> {result.relatedSearches.join(" · ")}</p>}{result.peopleAlsoAsk?.length>0&&<p><b>Related questions:</b> {result.peopleAlsoAsk.join(" · ")}</p>}</details></div></td></tr>}{history[item.id]&&<tr><td colSpan="6"><div className="seo-position-history"><b>Ranking history</b>{history[item.id].length?history[item.id].slice(0,10).map((entry,i)=><span key={entry.id||i}>{entry.position==null?"Not found":"#"+entry.position} · {entry.provider||"SERP"} · {new Date(entry.checked_at).toLocaleString()}</span>):<span>No observations recorded yet.</span>}</div></td></tr>}</React.Fragment>})}</tbody></table></div>;
}
