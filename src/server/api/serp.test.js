import test from "node:test";
import assert from "node:assert/strict";

function response(body,status=200){return new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}})}
function invoke(handler,body){
 let status=200,output=null;
 const res={setHeader(){return this},status(code){status=code;return this},json(value){output=value;return this}};
 return Promise.resolve(handler({method:"POST",body,cloudflareRateLimitApplied:true},res)).then(()=>({status,body:output}));
}
async function withEnv(values,run){
 const previous={};for(const key of Object.keys(values)){previous[key]=process.env[key];if(values[key]===null)delete process.env[key];else process.env[key]=values[key]}
 const originalFetch=globalThis.fetch;
 try{return await run()}finally{globalThis.fetch=originalFetch;for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value}}
}
function googleRows(page,matchPage=0,matchLocal=0){
 return Array.from({length:10},(_,index)=>{
  const local=index+1,matched=page===matchPage&&local===matchLocal;
  return {title:matched?"Target domain result":"Google result "+page+"-"+local,url:"https://"+(matched?"example.com":"result-"+page+"-"+local+".test")+"/page",content:"Google snippet",engines:["google"],engine:"google",positions:[local]};
 });
}

test("SERP uses Google only and finds a target domain on the first page",async()=>{
 await withEnv({INSIGHTS_SEARXNG_BASE_URL:"https://api.targetbud.com/serp",SEARXNG_BASE_URL:"https://searx.ononoki.org",SEARXNG_API_KEY:null,SERPAPI_API_KEY:"must-not-be-used",BRIGHTDATA_API_KEY:"must-not-be-used",BRIGHTDATA_SERP_ZONE:"paid-zone"},async()=>{
  const calls=[];globalThis.fetch=async(input)=>{calls.push(new URL(String(input)));return response({results:googleRows(1,1,3),suggestions:["related phrase"]})};
  const {default:handler}=await import("./serp.js?google-first-page="+Date.now());
  const result=await invoke(handler,{query:"example keyword",country:"in",language:"en",device:"desktop",targetDomain:"example.com",allowPaidProvider:true});
  assert.equal(result.status,200);assert.equal(result.body.provider,"Google");assert.equal(result.body.matchedPosition,3);assert.equal(result.body.observationComplete,true);
  assert.equal(calls.length,1);assert.equal(calls[0].searchParams.get("engines"),"google");assert.equal(calls[0].searchParams.get("pageno"),"1");
 });
});

test("SERP scans subsequent Google pages and computes absolute position up to 100",async()=>{
 await withEnv({INSIGHTS_SEARXNG_BASE_URL:"https://api.targetbud.com/serp",SEARXNG_API_KEY:null},async()=>{
  const calls=[];globalThis.fetch=async(input)=>{const url=new URL(String(input));calls.push(url);const page=Number(url.searchParams.get("pageno"));return response({results:page===1?googleRows(1):googleRows(2,2,5)})};
  const {default:handler}=await import("./serp.js?google-page-two="+Date.now());
  const result=await invoke(handler,{query:"example keyword",targetDomain:"example.com"});
  assert.equal(result.status,200);assert.equal(result.body.provider,"Google");assert.equal(result.body.matchedPosition,15);assert.equal(result.body.pagesChecked,2);assert.equal(result.body.scanLimit,100);
  assert.deepEqual(calls.map(x=>x.searchParams.get("pageno")),["1","2"]);
  assert.ok(calls.every(x=>x.searchParams.get("engines")==="google"));
 });
});

test("SERP does not claim a negative rank when Google URLs cannot be resolved",async()=>{
 await withEnv({INSIGHTS_SEARXNG_BASE_URL:"https://api.targetbud.com/serp",SEARXNG_API_KEY:null},async()=>{
  let calls=0;globalThis.fetch=async(input)=>{calls++;const url=new URL(String(input));const page=Number(url.searchParams.get("pageno"));return response({results:page===1?Array.from({length:10},(_,i)=>({title:"Google result "+i,url:"http:///url?opi=1&q=CAESopaque",engine:"google",engines:["google"],positions:[i+1],url_resolved:false})):[]})};
  const {default:handler}=await import("./serp.js?google-incomplete="+Date.now());
  const result=await invoke(handler,{query:"example keyword",targetDomain:"example.com"});
  assert.equal(result.status,200);assert.equal(result.body.matchedPosition,null);assert.equal(result.body.observationComplete,false);assert.equal(result.body.unresolvedCount,10);assert.match(result.body.note,/inconclusive/);assert.equal(calls,2);
 });
});

test("SERP never contacts paid providers even if legacy opt-in is submitted",async()=>{
 await withEnv({INSIGHTS_SEARXNG_BASE_URL:null,SEARXNG_BASE_URL:null,SEARXNG_API_KEY:null,SERPAPI_API_KEY:"paid-test",BRIGHTDATA_API_KEY:"paid-test",BRIGHTDATA_SERP_ZONE:"paid-zone"},async()=>{
  const calls=[];globalThis.fetch=async(input)=>{calls.push(String(input));throw new Error("gateway unavailable")};
  const {default:handler}=await import("./serp.js?never-paid="+Date.now());
  const result=await invoke(handler,{query:"example keyword",targetDomain:"example.com",allowPaidProvider:true});
  assert.equal(result.status,503);assert.equal(calls.length,1);assert.equal(new URL(calls[0]).origin,"https://api.targetbud.com");
  assert.match(result.body.setup,/Google organic web results only/);
 });
});

test("SERP rejects invalid keyword input before making a search request",async()=>{
 await withEnv({INSIGHTS_SEARXNG_BASE_URL:"https://api.targetbud.com/serp"},async()=>{
  let calls=0;globalThis.fetch=async()=>{calls++;return response({results:[]})};
  const {default:handler}=await import("./serp.js?invalid="+Date.now());
  const result=await invoke(handler,{query:"x"});
  assert.equal(result.status,400);assert.equal(calls,0);
 });
});
