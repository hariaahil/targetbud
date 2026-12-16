import React,{useCallback,useEffect,useState} from "react";
import "./seo-analyzer.css";

function agencyErrorMessage(message,fallback){return message==="Supabase server credentials are required."?"Agency storage is not connected on this deployment. Configure secure server-side database access to save agency profiles, client websites and white-label reports.":message||fallback}
function ClientCard({client,onUpdate,onDelete,onSend,busy}){
 const [brandName,setBrandName]=useState(client.report_brand_name||"");
 const [logoUrl,setLogoUrl]=useState(client.report_logo_url||"");
 const [color,setColor]=useState(client.report_primary_color||"#263323");
 const [email,setEmail]=useState(client.contact_email||"");
 useEffect(()=>{setBrandName(client.report_brand_name||"");setLogoUrl(client.report_logo_url||"");setColor(client.report_primary_color||"#263323");setEmail(client.contact_email||"")},[client]);
 return <article className="seo-agency-client">
  <div className="seo-agency-client-head"><div><b>{client.client_name}</b><p>{client.domain} · {client.active?"Active":"Paused"}</p></div><button type="button" className="seo-secondary" onClick={()=>onDelete(client.id)}>Remove</button></div>
  <form className="seo-agency-brand-form" onSubmit={e=>{e.preventDefault();onUpdate(client.id,{reportBrandName:brandName,reportLogoUrl:logoUrl,reportPrimaryColor:color,email})}}>
   <label>Report brand name<input maxLength="120" value={brandName} onChange={e=>setBrandName(e.target.value)} placeholder="Defaults to agency name"/></label>
   <label>Logo URL (HTTPS)<input type="url" value={logoUrl} onChange={e=>setLogoUrl(e.target.value)} placeholder="https://example.com/logo.png"/></label>
   <label>Client email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="client@example.com"/></label>
   <label>Brand color<input type="color" value={color} onChange={e=>setColor(e.target.value)}/></label>
   <div className="seo-agency-actions"><button type="submit" disabled={!!busy}>Save white-label settings</button><button type="button" className="seo-secondary" disabled={!!busy||!email} onClick={()=>onSend(client.id)}>Send latest report</button></div>
  </form>
 </article>
}
export default function SeoAgencyWorkspace({session}){
 const [agency,setAgency]=useState(null),[clients,setClients]=useState([]),[agencyName,setAgencyName]=useState(""),[logoUrl,setLogoUrl]=useState(""),[primaryColor,setPrimaryColor]=useState("#263323");
 const [clientName,setClientName]=useState(""),[domain,setDomain]=useState(""),[email,setEmail]=useState("");
 const [loading,setLoading]=useState(false),[busy,setBusy]=useState(""),[error,setError]=useState(""),[message,setMessage]=useState("");
 const token=session?.access_token||"";
 const storageUnavailable=error.includes("Agency storage is not connected on this deployment.");
 const refresh=useCallback(async()=>{if(!token){setAgency(null);setClients([]);return}const r=await fetch("/api/seo-agency",{headers:{Authorization:"Bearer "+token}});const d=await r.json();if(!r.ok)throw Error(agencyErrorMessage(d.error,"Could not load agency workspace."));setAgency(d.agency||null);setClients(d.clients||[]);if(d.agency){setAgencyName(d.agency.name);setLogoUrl(d.agency.logo_url||"");setPrimaryColor(d.agency.primary_color||"#263323")}},[token]);
 useEffect(()=>{setLoading(true);refresh().catch(e=>setError(e.message)).finally(()=>setLoading(false))},[refresh]);
 async function request(method,body){setBusy(body?.action||body?.id||method);setError("");setMessage("");try{const r=await fetch("/api/seo-agency",{method,headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:method==="GET"?undefined:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(agencyErrorMessage(d.error,"Agency request failed."));await refresh();return d}catch(e){setError(agencyErrorMessage(e.message,"Agency request failed."));return null}finally{setBusy("")}}
 async function saveAgency(e){e.preventDefault();const d=await request("POST",{action:"save-agency",name:agencyName,logoUrl,primaryColor});if(d)setMessage("Agency workspace saved.")}
 async function addClient(e){e.preventDefault();const d=await request("POST",{action:"add-client",clientName,domain,email});if(d){setClientName("");setDomain("");setEmail("");setMessage("Client website added.")}}
 async function updateClient(id,patch){const d=await request("PATCH",{id,...patch});if(d)setMessage("Client white-label settings saved.")}
 async function deleteClient(id){if(!window.confirm("Remove this client website from the agency workspace?"))return;const d=await request("DELETE",{id});if(d)setMessage("Client website removed.")}
 async function sendReport(id){setBusy("send-"+id);setError("");setMessage("");try{const r=await fetch("/api/seo-report-delivery",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({action:"send-agency-client",clientId:id})});const d=await r.json();if(!r.ok)throw Error(d.error||"Could not send report.");setMessage("White-label report sent to the client's saved email.")}catch(e){setError(e.message)}finally{setBusy("")}}
 if(!token)return <section className="seo-suite-card seo-agency-workspace"><h4>Agency workspace · White-label reports</h4><p>Sign in to manage client websites and send branded SEO reports.</p></section>;
 return <section className="seo-suite-card seo-agency-workspace">
  <div className="seo-agency-heading"><div><span className="seo-kicker">AGENCY WORKSPACE</span><h4>Client websites & white-label reports</h4><p>Manage up to 25 client websites in one private workspace. Reports use the latest saved audit for each client domain.</p></div><span className="seo-job-limit">{clients.length}/25 clients</span></div>
  {error&&<p role="alert" className="seo-error">{error}</p>}{message&&<p role="status" className="seo-success">{message}</p>}
  <form className="seo-agency-brand-form" onSubmit={saveAgency}>
   <label>Agency name<input required minLength="2" maxLength="120" value={agencyName} onChange={e=>setAgencyName(e.target.value)} placeholder="Your agency name"/></label>
   <label>Agency logo URL (HTTPS)<input type="url" value={logoUrl} onChange={e=>setLogoUrl(e.target.value)} placeholder="https://example.com/logo.png"/></label>
   <label>Default report color<input type="color" value={primaryColor} onChange={e=>setPrimaryColor(e.target.value)}/></label>
   <button disabled={!!busy||storageUnavailable}>{busy==="save-agency"?"Saving…":"Save agency branding"}</button>
  </form>
  {!agency&&!storageUnavailable?<p>Create your agency profile to start adding clients.</p>:agency?<><h5>Add client website</h5><form className="seo-agency-brand-form" onSubmit={addClient}>
   <label>Client / business name<input required minLength="2" maxLength="120" value={clientName} onChange={e=>setClientName(e.target.value)} placeholder="Client name"/></label>
   <label>Website domain<input required value={domain} onChange={e=>setDomain(e.target.value)} placeholder="client.com"/></label>
   <label>Report recipient email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="client@example.com"/></label>
   <button disabled={!!busy||storageUnavailable||clients.length>=25}>{busy==="add-client"?"Adding…":"Add client"}</button>
  </form>
  <h5>Client portfolio</h5>{loading?<p>Loading client websites…</p>:clients.length?clients.map(c=><ClientCard key={c.id} client={c} busy={busy} onUpdate={updateClient} onDelete={deleteClient} onSend={sendReport}/>):<p>No client websites added yet.</p>}</>}
 </section>
}
