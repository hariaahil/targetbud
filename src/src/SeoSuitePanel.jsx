import React,{useEffect,useState} from "react";
import SeoAgencyWorkspace from "./SeoAgencyWorkspace.jsx";
import SeoPositionWorkspace from "./SeoPositionWorkspace.jsx";
import "./seo-analyzer.css";
const api="/api/seo-suite";
function csvValue(value){const s=value==null?"":typeof value==="object"?JSON.stringify(value):String(value);return '"'+s.replace(/"/g,'""')+'"'}
function exportCSV(filename,rows){if(!rows?.length)return;const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];const csv=[keys.map(csvValue).join(","),...rows.map(r=>keys.map(k=>csvValue(r[k])).join(","))].join("\r\n");const blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url)}
function Table({columns,rows,exportName}){if(!rows?.length)return <div className="seo-table-empty" role="status"><strong>No matching rows</strong><p>No data was returned for this request. Try broadening the query or refreshing the selected data source.</p></div>;return (<><div className="seo-table-wrap"><table className="seo-data-table"><thead><tr>{columns.map(c=><th key={c.key}>{c.label}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{columns.map(c=><td key={c.key}>{c.render?c.render(r):r[c.key]??"—"}</td>)}</tr>)}</tbody></table></div>{exportName&&<button type="button" className="seo-export" onClick={()=>exportCSV(exportName+".csv",rows)}>Export CSV</button>}</>)}
function ComingSoonBadge({label="Coming soon"}){return <span className="seo-coming-soon-badge">{label}</span>}

export default function SeoSuitePanel({audit,session,tool="all",gscData=null,onConnectSearchConsole}){
 const [seed,setSeed]=useState(""),[competitor,setCompetitor]=useState(""),[busy,setBusy]=useState(""),[error,setError]=useState(""),[data,setData]=useState({});
 const [targetKeyword,setTargetKeyword]=useState(""),[content,setContent]=useState(""),[fetchPageUrl,setFetchPageUrl]=useState(""),[fetchedMeta,setFetchedMeta]=useState(null);
 const [gbp,setGbp]=useState({connected:false,configured:null}),[gbpLocations,setGbpLocations]=useState([]),[gbpReviews,setGbpReviews]=useState(null),[reportEmail,setReportEmail]=useState(""),[reportFrequency,setReportFrequency]=useState("weekly"),[subscriptions,setSubscriptions]=useState([]),[reportDeliveryReady,setReportDeliveryReady]=useState(null);
 const [magicInclude,setMagicInclude]=useState(""),[magicExclude,setMagicExclude]=useState(""),[magicIntent,setMagicIntent]=useState("all");
 const domain=(()=>{try{return new URL(audit?.url||"").hostname.replace(/^www\./,"")}catch{return""}})();
 const toolGroups={
  all:["keyword-research","organic-research","competitor-discovery","compare-domains","content-gap","backlinks","referring-domains","optimizer","local-map","local-audit","rank-tracking","gbp","reports","agency"],
  suite:["keyword-research","organic-research","competitor-discovery","compare-domains","content-gap","backlinks","referring-domains","optimizer","local-map","local-audit","rank-tracking","gbp","reports","agency"],
  position:["rank-tracking"],
  organic:["organic-research","competitor-discovery"],
  compare:["compare-domains"],
  gap:["content-gap"],
  "keyword-overview":["keyword-research"],
  "keyword-magic":["keyword-research"],
  content:["optimizer","local-map","local-audit","gbp","reports","agency"],
  backlinks:["backlinks","backlink-history"],
  "referring-domains":["referring-domains","backlink-history"]
 };
 const showCard=(key)=>(toolGroups[tool]||toolGroups.all).includes(key);

 async function run(action,extra={}){
  setBusy(action);setError("");
  try{
   const r=await fetch(api,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...extra})});
   const d=await r.json();
   if(!r.ok)throw Error(d.error||"Request failed.");
   setData(p=>({...p,[action]:d}));
   return d;
  }catch(e){
   setError(e.message);
   return null;
  }finally{
   setBusy("");
  }
 }

 useEffect(()=>{
  if(session?.access_token){
   fetch("/api/seo-gbp?action=status",{headers:{Authorization:"Bearer "+session.access_token}}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"Google Business Profile status is unavailable.");setGbp(d)}).catch(error=>setGbp({connected:false,configured:false,message:error.message||"Google Business Profile status is unavailable."}));
   fetch("/api/seo-report-delivery",{headers:{Authorization:"Bearer "+session.access_token}}).then(r=>r.json()).then(d=>{setSubscriptions(d.subscriptions||[]);setReportDeliveryReady(d.deliveryAvailable===true)}).catch(()=>{});
  }
 },[session?.access_token]);

 async function loadGbpLocations(){if(!session?.access_token)return;setBusy("gbp");setError("");try{const r=await fetch("/api/seo-gbp?action=locations",{headers:{Authorization:"Bearer "+session.access_token}});const d=await r.json();if(!r.ok)throw Error(d.error||"Could not load Google Business locations.");setGbpLocations(d.locations||[])}catch(e){setError(e.message)}finally{setBusy("")}}
 async function loadGbpReviews(location){if(!session?.access_token)return;setBusy("gbp");try{const r=await fetch("/api/seo-gbp?action=reviews&account="+encodeURIComponent(location.accountId)+"&location="+encodeURIComponent(location.name.split("/").pop()),{headers:{Authorization:"Bearer "+session.access_token}});const d=await r.json();if(!r.ok)throw Error(d.error||"Could not load reviews.");setGbpReviews({...d,title:location.title})}catch(e){setError(e.message)}finally{setBusy("")}}
 async function addReportSubscription(e){e.preventDefault();if(!session?.access_token)return;setBusy("report");setError("");try{const r=await fetch("/api/seo-report-delivery",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({email:reportEmail,domain,frequency:reportFrequency})});const d=await r.json();if(!r.ok)throw Error(d.error||"Could not schedule reports.");setReportEmail("");const list=await fetch("/api/seo-report-delivery",{headers:{Authorization:"Bearer "+session.access_token}}).then(x=>x.json());setSubscriptions(list.subscriptions||[]);setReportDeliveryReady(list.deliveryAvailable===true)}catch(e){setError(e.message)}finally{setBusy("")}}
 async function removeReportSubscription(id){if(!session?.access_token)return;setBusy("report");try{const r=await fetch("/api/seo-report-delivery",{method:"DELETE",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({id})});const d=await r.json();if(!r.ok)throw Error(d.error||"Could not remove report schedule.");setSubscriptions(p=>p.filter(x=>x.id!==id))}catch(e){setError(e.message)}finally{setBusy("")}}

 const pages=audit?.deep?.crawl?.pages||[];
 const localText=[audit?.page?.title,audit?.page?.description,...pages.flatMap(p=>[p.title,p.description,...(p.h1||[]),...(p.h2||[])])].filter(Boolean).join(" ");
 const schemaTypes=pages.flatMap(p=>(p.structuredData||[]).map(s=>s.type));
 const links=pages.flatMap(p=>p.links||[]);
 const gscMatchingQueries=(gscData?.rows||[]).filter(r=>seed.trim()&&r.query.toLowerCase().includes(seed.trim().toLowerCase())).slice(0,20);

 return <section className="seo-checks seo-suite">
  {(tool==="all"||tool==="suite")&&<h3>Advanced SEO workspace</h3>}
  <p className="seo-suite-intro" hidden={tool==="content"}>
   {tool==="position"
    ?"Free Google Search Console data shows query-level average position and daily history. It is not an exact live SERP rank, and recent data may be delayed."
    :tool==="backlinks"||tool==="referring-domains"
     ?"Inspect your page’s internal and outbound link profile for free. Global third-party external backlink indexes are marked Coming soon."
     :"Free unlimited first-party SEO tools powered by live HTML analysis and connected Google Search Console / Analytics. Features requiring paid third-party datasets are marked Coming soon."}
  </p>
  {error&&<p className="seo-error" role="alert">{error}</p>}
  {tool==="content"&&<div className="seo-suite-group-heading"><h2>Content &amp; local SEO</h2><p>Improve page content, fetch live page copy, and run local-page SEO checks for free.</p></div>}

  <div className="seo-suite-grid">
   {/* KEYWORD OVERVIEW & KEYWORD MAGIC TOOL */}
   <article className="seo-suite-card" id="seo-suite-keywords" hidden={!showCard("keyword-research")}>
    <div className="seo-card-head-row">
     <h4>{tool==="keyword-overview"?"Keyword metrics":tool==="keyword-magic"?"Keyword idea filters":"Keyword research & clustering"}</h4>
     <span className="seo-free-badge">Free unlimited</span>
    </div>
    <p>{tool==="keyword-overview"?"Analyze search intent, keyword structure, variations, and matching Google Search Console queries.":tool==="keyword-magic"?"Generate unlimited keyword ideas, question modifiers, and topic clusters with intent filters.":"Generate free keyword ideas and group them into topic clusters."}</p>
    <form onSubmit={e=>{
     e.preventDefault();
     if(tool==="keyword-overview")run("free-keyword-overview",{keyword:seed});
     else run("free-keyword-magic",{keyword:seed,filters:{include:magicInclude,exclude:magicExclude,intent:magicIntent}});
    }}>
     <input required minLength="2" maxLength="80" placeholder="Seed keyword (e.g. seo audit)" value={seed} onChange={e=>setSeed(e.target.value)}/>
     {tool==="keyword-magic"&&<div className="seo-suite-filters">
      <input placeholder="Include phrase" value={magicInclude} onChange={e=>setMagicInclude(e.target.value)}/>
      <input placeholder="Exclude phrase" value={magicExclude} onChange={e=>setMagicExclude(e.target.value)}/>
      <select aria-label="Search intent filter" value={magicIntent} onChange={e=>setMagicIntent(e.target.value)}>
       <option value="all">All intents</option>
       <option value="informational">Informational</option>
       <option value="commercial">Commercial</option>
       <option value="transactional">Transactional</option>
       <option value="navigational">Navigational</option>
      </select>
     </div>}
     <button disabled={!!busy}>{busy==="free-keyword-overview"||busy==="free-keyword-magic"?"Generating…":tool==="keyword-overview"?"Analyze keyword":"Find keyword ideas"}</button>
    </form>

    {data["free-keyword-overview"]&&tool==="keyword-overview"&&<>
     <div className="seo-dashboard-metrics">
      <div><small>Search intent</small><strong>{data["free-keyword-overview"].intent}</strong></div>
      <div><small>Keyword type</small><strong>{data["free-keyword-overview"].lengthType}</strong></div>
      <div><small>Monthly volume</small><strong>—</strong><ComingSoonBadge/></div>
      <div><small>Keyword difficulty</small><strong>—</strong><ComingSoonBadge/></div>
     </div>
     <h5>Suggested keyword variations</h5>
     <Table exportName="targetbud-keyword-variations" columns={[{key:"keyword",label:"Keyword variation"},{key:"intent",label:"Intent"},{key:"words",label:"Words"}]} rows={data["free-keyword-overview"].variations}/>
     {gscMatchingQueries.length>0&&<>
      <h5>Matching Google Search Console queries (28d)</h5>
      <Table exportName="targetbud-gsc-keyword-matches" columns={[{key:"query",label:"Query"},{key:"position",label:"Avg. position",render:r=>r.position!=null?Number(r.position).toFixed(1):"—"},{key:"clicks",label:"Clicks"},{key:"impressions",label:"Impressions"}]} rows={gscMatchingQueries}/>
     </>}
     <small>{data["free-keyword-overview"].note}</small>
    </>}

    {data["free-keyword-magic"]&&tool!=="keyword-overview"&&<>
     <p><b>{data["free-keyword-magic"].filteredCount}</b> free keyword ideas generated across {data["free-keyword-magic"].clusters?.length||0} topic clusters.</p>
     <Table exportName="targetbud-keyword-magic" columns={[{key:"keyword",label:"Keyword"},{key:"group",label:"Category"},{key:"intent",label:"Intent"},{key:"wordCount",label:"Words"}]} rows={data["free-keyword-magic"].rows}/>
     <h5>Topic clusters</h5>
     <div className="seo-cluster-list">
      {(data["free-keyword-magic"].clusters||[]).slice(0,8).map((g,i)=><p key={i}><b>{g.topic}</b> · {g.count} terms · {g.intent}</p>)}
     </div>
     <small>{data["free-keyword-magic"].note}</small>
    </>}
   </article>

   {/* ORGANIC RESEARCH */}
   <article className="seo-suite-card" id="seo-suite-organic-research" hidden={!showCard("organic-research")}>
    <div className="seo-card-head-row">
     <h4>Organic Research · {domain||"Select a project"}</h4>
     <span className="seo-free-badge">Free live scan</span>
    </div>
    <p>Extract targeted on-page keywords, SERP snippet preview, and metadata signals from your website, alongside real Google Search Console queries if connected.</p>
    <button disabled={!!busy||!domain} onClick={()=>run("free-organic-research",{domain})}>{busy==="free-organic-research"?"Scanning…":"Analyze organic page signals"}</button>
    {data["free-organic-research"]&&<>
     <div className="seo-dashboard-metrics">
      <div><small>HTTP status</small><strong>{data["free-organic-research"].status}</strong></div>
      <div><small>Word count</small><strong>{data["free-organic-research"].wordCount?.toLocaleString()}</strong></div>
      <div><small>H1 / H2 count</small><strong>{data["free-organic-research"].h1?.length||0} / {data["free-organic-research"].h2?.length||0}</strong></div>
      <div><small>Keywords found</small><strong>{data["free-organic-research"].topKeywords?.length||0}</strong></div>
     </div>
     {data["free-organic-research"].serpPreview&&<div className="seo-serp-preview"><span>SERP Snippet Preview</span><strong>{data["free-organic-research"].serpPreview.title}</strong><cite>{data["free-organic-research"].serpPreview.url}</cite><p>{data["free-organic-research"].serpPreview.description}</p></div>}
     <h5>Top on-page keywords &amp; placement</h5>
     <Table exportName="targetbud-onpage-keywords" columns={[{key:"keyword",label:"Keyword"},{key:"count",label:"Frequency"},{key:"inTitle",label:"In Title",render:r=>r.inTitle?"Yes":"No"},{key:"inH1",label:"In H1",render:r=>r.inH1?"Yes":"No"},{key:"intent",label:"Intent"}]} rows={data["free-organic-research"].topKeywords}/>
    </>}
    {gscData?.rows?.length>0&&<>
     <h5>Real Google Search Console queries (28d)</h5>
     <Table exportName="targetbud-gsc-organic-queries" columns={[{key:"query",label:"Query"},{key:"position",label:"Avg. pos",render:r=>r.position!=null?Number(r.position).toFixed(1):"—"},{key:"clicks",label:"Clicks"},{key:"impressions",label:"Impressions"}]} rows={gscData.rows.slice(0,25)}/>
    </>}
   </article>

   <article className="seo-suite-card seo-card-coming-soon" hidden={!showCard("competitor-discovery")}>
    <div className="seo-card-head-row">
     <h4>Third-party Traffic &amp; Competitor Discovery</h4>
     <ComingSoonBadge/>
    </div>
    <p>Global clickstream traffic estimates and automated SERP competitor discovery require a third-party search database and are marked Coming soon.</p>
    {!gscData?.configured&&<button type="button" className="seo-secondary" onClick={()=>onConnectSearchConsole?.()}>Connect free Search Console instead</button>}
   </article>

   {/* COMPARE DOMAINS */}
   <article className="seo-suite-card" id="seo-suite-compare-domains" hidden={!showCard("compare-domains")}>
    <div className="seo-card-head-row">
     <h4>Compare Domains</h4>
     <span className="seo-free-badge">Free live comparison</span>
    </div>
    <p>Compare your project and any competitor domain side-by-side on metadata, headings, schema, links, and on-page keyword overlap.</p>
    <form onSubmit={e=>{e.preventDefault();run("free-compare-domains",{domain,competitor})}}>
     <input required placeholder="Competitor domain (e.g. competitor.com)" value={competitor} onChange={e=>setCompetitor(e.target.value)}/>
     <button disabled={!!busy||!domain}>{busy==="free-compare-domains"?"Comparing…":"Compare domains"}</button>
    </form>
    {data["free-compare-domains"]&&<>
     <div className="seo-suite-metrics">
      <div><small>{data["free-compare-domains"].primary.domain} words</small><strong>{data["free-compare-domains"].primary.wordCount}</strong></div>
      <div><small>{data["free-compare-domains"].competitor.domain} words</small><strong>{data["free-compare-domains"].competitor.wordCount}</strong></div>
      <div><small>Shared keywords</small><strong>{data["free-compare-domains"].sharedKeywords.length}</strong></div>
      <div><small>Competitor-only</small><strong>{data["free-compare-domains"].competitorOnlyKeywords.length}</strong></div>
     </div>
     <h5>Technical &amp; On-Page Comparison</h5>
     <Table columns={[{key:"metric",label:"Metric"},{key:"primary",label:data["free-compare-domains"].primary.domain},{key:"competitor",label:data["free-compare-domains"].competitor.domain}]} rows={[
      {metric:"HTTP Status",primary:data["free-compare-domains"].primary.status,competitor:data["free-compare-domains"].competitor.status},
      {metric:"Title Length",primary:data["free-compare-domains"].primary.titleLength+" chars",competitor:data["free-compare-domains"].competitor.titleLength+" chars"},
      {metric:"Meta Description",primary:data["free-compare-domains"].primary.descriptionLength+" chars",competitor:data["free-compare-domains"].competitor.descriptionLength+" chars"},
      {metric:"H1 / H2 Headings",primary:data["free-compare-domains"].primary.h1.length+" / "+data["free-compare-domains"].primary.h2.length,competitor:data["free-compare-domains"].competitor.h1.length+" / "+data["free-compare-domains"].competitor.h2.length},
      {metric:"Word Count",primary:data["free-compare-domains"].primary.wordCount,competitor:data["free-compare-domains"].competitor.wordCount},
      {metric:"Schema Types",primary:data["free-compare-domains"].primary.structuredDataTypes.join(", ")||"None",competitor:data["free-compare-domains"].competitor.structuredDataTypes.join(", ")||"None"},
      {metric:"Internal / Outbound Links",primary:data["free-compare-domains"].primary.internalLinkCount+" / "+data["free-compare-domains"].primary.externalLinkCount,competitor:data["free-compare-domains"].competitor.internalLinkCount+" / "+data["free-compare-domains"].competitor.externalLinkCount}
     ]}/>
     <h5>Shared on-page keywords</h5>
     <Table exportName="targetbud-shared-keywords" columns={[{key:"keyword",label:"Keyword"},{key:"yourCount",label:"Your frequency"},{key:"competitorCount",label:"Competitor frequency"},{key:"intent",label:"Intent"}]} rows={data["free-compare-domains"].sharedKeywords}/>
     <h5>Keywords unique to competitor</h5>
     <Table exportName="targetbud-competitor-only-keywords" columns={[{key:"keyword",label:"Keyword"},{key:"count",label:"Frequency"},{key:"inTitle",label:"In Title",render:r=>r.inTitle?"Yes":"No"},{key:"intent",label:"Intent"}]} rows={data["free-compare-domains"].competitorOnlyKeywords}/>
     <small>{data["free-compare-domains"].note}</small>
    </>}
   </article>

   {/* KEYWORD GAP */}
   <article className="seo-suite-card" id="seo-suite-content-gap" hidden={!showCard("content-gap")}>
    <div className="seo-card-head-row">
     <h4>Keyword &amp; Topic Gap</h4>
     <span className="seo-free-badge">Free live gap check</span>
    </div>
    <p>Discover topics and keywords present on a competitor’s public homepage that are missing from your homepage.</p>
    <form onSubmit={e=>{e.preventDefault();run("free-content-gap",{domain,competitor})}}>
     <input required placeholder="competitor.com" value={competitor} onChange={e=>setCompetitor(e.target.value)}/>
     <button disabled={!!busy||!domain}>{busy==="free-content-gap"?"Comparing…":"Find missing keywords"}</button>
    </form>
    {data["free-content-gap"]&&<>
     <p>Found <b>{data["free-content-gap"].keywordGaps.length}</b> competitor topics missing from {data["free-content-gap"].domain} ({data["free-content-gap"].sharedCount} shared).</p>
     <Table exportName="targetbud-content-gaps" columns={[{key:"keyword",label:"Keyword gap"},{key:"competitorCount",label:"Competitor frequency"},{key:"inCompetitorTitle",label:"In Title"},{key:"inCompetitorH1",label:"In H1"},{key:"intent",label:"Intent"}]} rows={data["free-content-gap"].keywordGaps}/>
     <small>{data["free-content-gap"].note}</small>
    </>}
   </article>

   {/* BACKLINKS & REFERRING DOMAINS */}
   {tool==="backlinks"&&<div className="seo-suite-group-heading"><h2>Backlink profile</h2><p>Inspect live internal and outbound links on your site for free. Global external backlink indexes are marked Coming soon.</p></div>}
   <article className="seo-suite-card" id="seo-suite-backlinks" hidden={!showCard("backlinks")}>
    <div className="seo-card-head-row">
     <h4>Internal &amp; Outbound Link Profile</h4>
     <span className="seo-free-badge">Free live scan</span>
    </div>
    <p>Inspect outbound links, anchor text, and dofollow/nofollow attributes on {domain||"your project"}.</p>
    <button disabled={!!busy||!domain} onClick={()=>run("free-link-profile",{domain})}>{busy==="free-link-profile"?"Scanning…":"Analyze page links"}</button>
    {data["free-link-profile"]&&<>
     <p><b>{data["free-link-profile"].internalLinkCount}</b> internal links · <b>{data["free-link-profile"].externalLinkCount}</b> outbound links · <b>{data["free-link-profile"].nofollowCount}</b> nofollow · <b>{data["free-link-profile"].outboundDomains?.length||0}</b> outbound domains</p>
     <h5>Outbound links</h5>
     <Table exportName="targetbud-outbound-links" columns={[{key:"domain",label:"Target domain"},{key:"url",label:"Target URL"},{key:"anchor",label:"Anchor text"},{key:"isNofollow",label:"Nofollow",render:r=>String(!!r.isNofollow)}]} rows={data["free-link-profile"].externalLinks}/>
    </>}
   </article>

   <article className="seo-suite-card" id="seo-suite-referring-domains" hidden={!showCard("referring-domains")}>
    <div className="seo-card-head-row">
     <h4>Outbound Target Domains</h4>
     <span className="seo-free-badge">Free live scan</span>
    </div>
    <p>Review unique external domains linked from {domain||"your project"}.</p>
    <button disabled={!!busy||!domain} onClick={()=>run("free-link-profile",{domain})}>{busy==="free-link-profile"?"Scanning…":"Load outbound domains"}</button>
    {data["free-link-profile"]&&<Table exportName="targetbud-outbound-domains" columns={[{key:"domain",label:"Domain"},{key:"links",label:"Links"},{key:"nofollow",label:"Nofollow links"}]} rows={data["free-link-profile"].outboundDomains}/>}
   </article>

   {(tool==="backlinks"||tool==="referring-domains")&&<div className="seo-suite-group-heading"><h2>Historical monitoring &amp; external backlinks</h2><p>Third-party web-wide backlink crawling and historical link indexes are marked Coming soon.</p></div>}
   <article className="seo-suite-card seo-tracking seo-card-coming-soon" hidden={!showCard("backlink-history")}>
    <div className="seo-card-head-row">
     <h4>Global Backlink &amp; Referring Domains Index</h4>
     <ComingSoonBadge/>
    </div>
    <p>Tracking external backlinks pointing to your domain across the wider web requires a third-party link index and is marked Coming soon.</p>
   </article>

   {/* CONTENT OPTIMIZER */}
   <article className="seo-suite-card" id="seo-suite-optimizer" hidden={!showCard("optimizer")}>
    <div className="seo-card-head-row">
     <h4>Content optimizer</h4>
     <span className="seo-free-badge">Free unlimited</span>
    </div>
    <div className="seo-fetch-inline">
     <input type="url" placeholder={"Auto-fill from URL (e.g. https://"+(domain||"example.com")+")"} value={fetchPageUrl} onChange={e=>setFetchPageUrl(e.target.value)}/>
     <button type="button" className="seo-secondary" disabled={!!busy} onClick={async()=>{
      const target=fetchPageUrl.trim()||(domain?"https://"+domain:"");
      if(!target)return;
      const d=await run("free-fetch-page",{url:target});
      if(d){setFetchedMeta(d);setContent(d.extractedText||"");}
     }}>{busy==="free-fetch-page"?"Fetching…":"Fetch page text"}</button>
    </div>
    <form onSubmit={e=>{
     e.preventDefault();
     run("optimize",{
      keyword:targetKeyword,
      title:fetchedMeta?.title||audit?.page?.title||"",
      description:fetchedMeta?.description||audit?.page?.description||"",
      headings:fetchedMeta?[...(fetchedMeta.h1||[]),...(fetchedMeta.h2||[])]:pages.flatMap(p=>[...(p.h1||[]),...(p.h2||[])]),
      content
     });
    }}>
     <input required placeholder="Target keyword" value={targetKeyword} onChange={e=>setTargetKeyword(e.target.value)}/>
     <textarea required minLength="50" rows="5" placeholder="Paste the page's main content here (or click Fetch page text above)" value={content} onChange={e=>setContent(e.target.value)}/>
     <button disabled={!!busy}>{busy==="optimize"?"Scoring…":"Optimize content"}</button>
    </form>
    {data.optimize&&<>
     <p><b>{data.optimize.score}/100</b> editorial checklist score · {data.optimize.wordCount} words · {data.optimize.approximateKeywordDensity}% approximate keyword density</p>
     {data.optimize.checks.map((c,i)=><p key={i}>{c.ok?"✓":"!"} <b>{c.name}</b> — {c.ok?"Pass":c.tip}</p>)}
     <small>{data.optimize.disclaimer}</small>
    </>}
   </article>

   <article className="seo-suite-card seo-card-coming-soon" hidden={!showCard("local-map")}>
    <div className="seo-card-head-row">
     <h4>Local map visibility snapshot</h4>
     <ComingSoonBadge/>
    </div>
    <p>Live Google Maps pack rank checking requires a third-party SERP provider and is marked Coming soon.</p>
   </article>

   <article className="seo-suite-card" hidden={!showCard("local-audit")}>
    <div className="seo-card-head-row">
     <h4>Local SEO checklist</h4>
     <span className="seo-free-badge">Free unlimited</span>
    </div>
    <p>Uses available page metadata and crawl details; checks LocalBusiness schema, NAP details, contact info, and opening hours.</p>
    <button disabled={!!busy} onClick={()=>run("local-audit",{title:audit?.page?.title||"",description:audit?.page?.description||"",text:localText,schemaTypes,links})}>{busy==="local-audit"?"Checking…":"Run local SEO check"}</button>
    {data["local-audit"]&&<>
     <p><b>{data["local-audit"].score}/100</b> local-page checklist</p>
     {data["local-audit"].checks.map((c,i)=><p key={i}>{c.ok?"✓":"!"} <b>{c.name}</b> — {c.ok?"Present":c.tip}</p>)}
     <small>{data["local-audit"].disclaimer}</small>
    </>}
   </article>
  </div>

  <article className="seo-suite-card seo-tracking seo-position-panel" hidden={!showCard("rank-tracking")}>
   <SeoPositionWorkspace audit={audit} session={session} domain={domain||audit?.url} onConnectSearchConsole={onConnectSearchConsole}/>
  </article>

  <div className="seo-suite-grid">
   <article className="seo-suite-card" hidden={!showCard("gbp")||(gbp.configured===false&&!gbp.connected)}>
    <h4>Google Business Profile</h4>
    <p>Connect a verified Google Business Profile to view your business locations and customer reviews. Google must approve your project for Business Profile API access.</p>
    {!session?<small>Sign in to connect Google Business Profile.</small>:gbp.configured===null?<small role="status">Checking connection status…</small>:gbp.configured===false?<p className="seo-integration-unavailable" role="status">{gbp.message||"Google Business Profile is not configured for this deployment."}</p>:gbp.connected?<><p>Connected · Last linked {gbp.updatedAt?new Date(gbp.updatedAt).toLocaleDateString():"—"}</p><button disabled={!!busy} onClick={loadGbpLocations}>{busy==="gbp"?"Loading…":"Load business locations"}</button><button className="seo-secondary" onClick={()=>{window.location.href="/api/seo-gbp?action=connect"}}>Reconnect Google</button><button className="seo-secondary" onClick={async()=>{if(!session?.access_token)return;const r=await fetch("/api/seo-gbp",{method:"DELETE",headers:{Authorization:"Bearer "+session.access_token}});if(r.ok){setGbp({connected:false});setGbpLocations([]);setGbpReviews(null)}}}>Disconnect</button>{gbpLocations.map((loc,i)=><div key={loc.name||i}><p><b>{loc.title}</b> · {loc.storefrontAddress?.locality||""} · {loc.phoneNumbers?.primaryPhone||""}</p><button className="seo-secondary" onClick={()=>loadGbpReviews(loc)}>View reviews</button></div>)}{gbpReviews&&<><p><b>{gbpReviews.averageRating??"—"}</b> average rating · {gbpReviews.totalReviewCount??0} reviews · {gbpReviews.title}</p>{(gbpReviews.reviews||[]).slice(0,10).map((r,i)=><p key={r.reviewId||i}><b>{r.reviewer?.displayName||"Customer"}</b> · {r.starRating} · {r.comment||"No written comment"}</p>)}</>}</>:<button disabled={!!busy} onClick={()=>{window.location.href="/api/seo-gbp?action=connect"}}>Connect Google Business Profile</button>}
   </article>

   <article className="seo-suite-card" hidden={!showCard("reports")||(reportDeliveryReady===false&&subscriptions.length===0)}>
    <h4>Scheduled branded email reports</h4>
    <p>Schedule a branded email summary of the latest saved SEO audit. Delivery is available only when email service and account storage are ready.</p>
    <form onSubmit={addReportSubscription}><input required type="email" placeholder="Report recipient email" value={reportEmail} onChange={e=>setReportEmail(e.target.value)}/><select value={reportFrequency} onChange={e=>setReportFrequency(e.target.value)}><option value="weekly">Weekly</option><option value="daily">Daily</option></select><button disabled={!!busy||!session||!domain||reportDeliveryReady===false}>{busy==="report"?"Saving…":reportDeliveryReady===false?"Delivery unavailable":"Schedule report"}</button></form>
    {reportDeliveryReady===false&&<small role="status">Scheduled email delivery is unavailable right now. No report can be scheduled.</small>}
    {subscriptions.map(x=><p key={x.id}><b>{x.email}</b> · {x.domain} · {x.frequency} <button className="seo-secondary" onClick={()=>removeReportSubscription(x.id)}>Remove</button></p>)}
   </article>
  </div>

  {tool==="content"&&<div className="seo-suite-group-heading"><h2>Business profile &amp; reporting</h2><p>Connect a verified business profile or manage report delivery when the required services are configured.</p></div>}
  <div className="seo-suite-grid">
   {showCard("agency")&&<div className="seo-suite-group-heading"><h2>Agency workspace</h2><p>Manage client websites and branded reporting.</p></div>}
   {showCard("agency")&&<SeoAgencyWorkspace session={session}/>}
  </div>
 </section>
}