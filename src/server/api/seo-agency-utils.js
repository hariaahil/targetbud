export function normalizeSeoDomain(value){
 let raw=String(value??"").trim().toLowerCase();
 if(!raw)return "";
 try{
  if(!/^https?:\/\//.test(raw))raw="https://"+raw;
  const url=new URL(raw);
  if(!["http:","https:"].includes(url.protocol)||url.username||url.password)return "";
  const host=url.hostname.toLowerCase().replace(/^www\./,"");
  if(host.length>253||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(host))return "";
  return host;
 }catch{return ""}
}
export function auditMatchesDomain(auditUrl,domain){
 try{
  const host=new URL(String(auditUrl||"")).hostname.toLowerCase().replace(/^www\./,"");
  return !!domain&&host===domain;
 }catch{return false}
}

export function hasCronBearer(req,secret){
 return !!secret&&req?.headers?.authorization==="Bearer "+secret;
}
