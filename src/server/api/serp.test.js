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

test("SERP uses only free SearXNG and returns normalized results",async()=>{
 await withEnv({INSIGHTS_SEARXNG_BASE_URL:"https://search.example",SEARXNG_BASE_URL:null,SEARXNG_API_KEY:null,SERPAPI_API_KEY:"must-not-be-used",BRIGHTDATA_API_KEY:"must-not-be-used",BRIGHTDATA_SERP_ZONE:"paid-zone"},async()=>{
  const calls=[];globalThis.fetch=async(input)=>{calls.push(String(input));return response({results:[{title:"Example result",url:"https://example.com/page",content:"Snippet"}],suggestions:["example keyword"]})};
  const {default:handler}=await import("./serp.js?free-only="+Date.now());
  const result=await invoke(handler,{query:"example keyword",country:"in",language:"en",device:"desktop",targetDomain:"example.com",allowPaidProvider:true});
  assert.equal(result.status,200);assert.equal(result.body.provider,"SearXNG");assert.equal(result.body.matchedPosition,1);
  assert.equal(calls.length,1);assert.ok(calls[0].includes("search.example/search"));
 });
});

test("SERP defaults to the TargetBud self-hosted SERP gateway",async()=>{
 await withEnv({INSIGHTS_SEARXNG_BASE_URL:null,SEARXNG_BASE_URL:"https://searx.ononoki.org",SEARXNG_API_KEY:null},async()=>{
  const calls=[];globalThis.fetch=async(input)=>{calls.push(String(input));return response({results:[{title:"Target result",url:"https://example.com/page"}]})};
  const {default:handler}=await import("./serp.js?targetbud-gateway="+Date.now());
  const result=await invoke(handler,{query:"example keyword",targetDomain:"example.com"});
  assert.equal(result.status,200);
  assert.equal(result.body.provider,"SearXNG");
  assert.equal(new URL(calls[0]).origin,"https://api.targetbud.com");
  assert.equal(new URL(calls[0]).pathname,"/serp/search");
 });
});

test("SERP never contacts paid providers even if legacy opt-in is submitted",async()=>{
 await withEnv({INSIGHTS_SEARXNG_BASE_URL:null,SEARXNG_BASE_URL:null,SEARXNG_API_KEY:null,SERPAPI_API_KEY:"paid-test",BRIGHTDATA_API_KEY:"paid-test",BRIGHTDATA_SERP_ZONE:"paid-zone"},async()=>{
  const calls=[];globalThis.fetch=async(input)=>{calls.push(String(input));throw new Error("gateway unavailable")};
  const {default:handler}=await import("./serp.js?never-paid="+Date.now());
  const result=await invoke(handler,{query:"example keyword",targetDomain:"example.com",allowPaidProvider:true});
  assert.equal(result.status,503);assert.equal(calls.length,1);assert.equal(new URL(calls[0]).origin,"https://api.targetbud.com");
  assert.match(result.body.setup,/No paid search provider/);
 });
});

test("SERP rejects invalid keyword input before making a search request",async()=>{
 await withEnv({INSIGHTS_SEARXNG_BASE_URL:"https://search.example"},async()=>{
  let calls=0;globalThis.fetch=async()=>{calls++;return response({results:[]})};
  const {default:handler}=await import("./serp.js?invalid="+Date.now());
  const result=await invoke(handler,{query:"x"});
  assert.equal(result.status,400);assert.equal(calls,0);
 });
});
