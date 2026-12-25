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

test("free-first SERP uses SearXNG without contacting paid providers",async()=>{
 await withEnv({SEARXNG_BASE_URL:"https://search.example",SEARXNG_API_KEY:null,SERPAPI_API_KEY:"paid-test",BRIGHTDATA_API_KEY:"paid-test",BRIGHTDATA_SERP_ZONE:"paid-zone",SUPABASE_URL:null,SUPABASE_SERVICE_ROLE_KEY:null},async()=>{
  const calls=[];
  globalThis.fetch=async(input)=>{calls.push(String(input));return response({results:[{title:"Example result",url:"https://example.com/page",content:"Snippet"}],suggestions:["example keyword"]})};
  const {default:handler}=await import("./serp.js?free-first="+Date.now());
  const result=await invoke(handler,{query:"example keyword",country:"in",language:"en",device:"desktop",targetDomain:"example.com"});
  assert.equal(result.status,200);
  assert.equal(result.body.provider,"SearXNG");
  assert.equal(result.body.matchedPosition,1);
  assert.equal(calls.length,1);
  assert.match(calls[0],/search\.example\/search/);
 });
});

test("paid SERP providers are not called without explicit per-request opt-in",async()=>{
 await withEnv({SEARXNG_BASE_URL:null,SEARXNG_API_KEY:null,SERPAPI_API_KEY:"paid-test",BRIGHTDATA_API_KEY:null,BRIGHTDATA_SERP_ZONE:null,SUPABASE_URL:null,SUPABASE_SERVICE_ROLE_KEY:null},async()=>{
  let calls=0;globalThis.fetch=async()=>{calls++;throw new Error("unexpected provider call")};
  const {default:handler}=await import("./serp.js?no-paid="+Date.now());
  const result=await invoke(handler,{query:"example keyword",targetDomain:"example.com",allowPaidProvider:false});
  assert.equal(result.status,503);
  assert.equal(calls,0);
  assert.match(result.body.setup,/explicit opt-in/i);
 });
});

test("paid SERP provider runs only after explicit opt-in and monthly reservation",async()=>{
 await withEnv({SEARXNG_BASE_URL:null,SEARXNG_API_KEY:null,SERPAPI_API_KEY:"paid-test",BRIGHTDATA_API_KEY:null,BRIGHTDATA_SERP_ZONE:null,SUPABASE_URL:"https://supabase.example",SUPABASE_SERVICE_ROLE_KEY:"service-test"},async()=>{
  const calls=[];
  globalThis.fetch=async(input)=>{const url=String(input);calls.push(url);if(url.includes("reserve_seo_serp_monthly_usage"))return new Response("true",{status:200});if(url.startsWith("https://serpapi.com/search.json"))return response({organic_results:[{position:2,title:"Example",link:"https://example.com/page"}],related_searches:[],related_questions:[],search_information:{total_results:10}});throw new Error("Unexpected request: "+url)};
  const {default:handler}=await import("./serp.js?paid-optin="+Date.now());
  const result=await invoke(handler,{query:"example keyword",targetDomain:"example.com",allowPaidProvider:true});
  assert.equal(result.status,200);
  assert.equal(result.body.provider,"SerpApi");
  assert.equal(result.body.matchedPosition,2);
  assert.equal(calls.length,2);
  assert.ok(calls[0].includes("reserve_seo_serp_monthly_usage"));
 });
});
