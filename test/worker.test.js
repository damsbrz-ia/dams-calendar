import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import worker from "../src/index.js";
import {authenticate} from "../src/auth.js";
import {fixtureEnv,token,keyFetcher,database} from "./helpers.js";
const origin="https://calendar.test";
const request=(path,method="GET",body,auth,ori=origin)=>new Request(origin+path,{method,headers:{...(auth?{"cf-access-jwt-assertion":auth}:{}),...(body?{"Content-Type":"application/json","Origin":ori}:{})},body:body?JSON.stringify(body):undefined});
const range="/api/events?start=2026-12-01T00:00:00.000Z&end=2027-01-01T00:00:00.000Z";
const data={title:"Rendez-vous test",start_at:"2026-12-24T10:00:00.000Z",end_at:"2026-12-24T11:00:00.000Z",category:"appointment",notes:"test",locked:false};
const envWith=first=>({DB:{prepare(){return {bind(){return {first}}}}}});
test("health absent binding, schema old, error and migration current",async()=>{
 assert.equal((await worker.fetch(request("/api/health"),{})).status,503);
 assert.equal((await (await worker.fetch(request("/api/health"),envWith(async()=>({value:"1"})))).json()).database,"schema_required");
 assert.equal((await (await worker.fetch(request("/api/health"),envWith(async()=>{throw Error("private")}))).json()).database,"unavailable");
 const {DB,sql}=await database();const r=await worker.fetch(request("/api/health"),{DB});assert.deepEqual(await r.json(),{version:"0.3.1",worker:"ok",database:"ready"});sql.close();
});
test("migration idempotent and preserves schema/event",async()=>{
 const {sql}=await database();const migration=await readFile(new URL("../migrations/0002_events.sql",import.meta.url),"utf8");
 sql.exec(migration);assert.equal(sql.prepare("SELECT value FROM app_meta").get().value,"3");
 assert.equal(sql.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='trigger'").get().n,4);sql.close();
});
test("fail closed without config or token; email header is not authentication",async()=>{
 let r=await worker.fetch(request(range),{});assert.equal(r.status,401);
 r=await worker.fetch(new Request(origin+range,{headers:{"cf-access-authenticated-user-email":fixtureEnv.OWNER_EMAIL}}),fixtureEnv);assert.equal(r.status,401);
});
test("cryptographic validation succeeds for signed owner, rejects wrong claims and tampering",async()=>{
 const valid=await token();assert.equal((await authenticate(request(range,"GET",null,valid),fixtureEnv,{fetcher:keyFetcher})).owner,"owner-test");
 for(const bad of [{aud:["another"]},{iss:"https://evil.invalid"},{email:"other@example.invalid"},{exp:1},{nbf:Math.floor(Date.now()/1000)+1000},{type:"org"},{sub:""}]){
  assert.equal((await authenticate(request(range,"GET",null,await token(bad)),fixtureEnv,{fetcher:keyFetcher})).status,403);
 }
 const pieces=valid.split(".");const buf=Buffer.from(pieces[2],"base64url");buf[0]^=1;pieces[2]=buf.toString("base64url");
 assert.equal((await authenticate(request(range,"GET",null,pieces.join(".")),fixtureEnv,{fetcher:keyFetcher})).status,403);
 assert.equal((await authenticate(request(range,"GET",null,await token({}, {alg:"none"})),fixtureEnv,{fetcher:keyFetcher})).status,403);
});
test("event CRUD, history, lock, owner isolation, overlap, CSRF, revision and persistence",async()=>{
 const {DB,sql}=await database(),env={...fixtureEnv,DB};const oldFetch=globalThis.fetch;globalThis.fetch=keyFetcher;
 try{
  const owner=await token();const other=await token({sub:"other-sub"});
  const call=async(path,method="GET",body,auth=owner,ori=origin)=>worker.fetch(request(path,method,body,auth,ori),env);
  assert.equal((await call("/api/session")).status,200);
  assert.equal((await call("/api/events","POST",data,owner,"https://other.invalid")).status,403);
  assert.equal((await call("/api/events","POST",{...data,end_at:data.start_at})).status,400);
  const c=await call("/api/events","POST",data);assert.equal(c.status,201);const e=(await c.json()).event;assert.equal(e.revision,1);const path="/api/events/"+e.id;
  assert.equal((await (await call(range)).json()).events.length,1);
  assert.equal((await (await call(range,"GET",null,other)).json()).events.length,0);
  assert.equal((await call(path,"GET",null,other)).status,404);
  assert.equal((await call(path,"PUT",{...data,revision:1},other)).status,404);
  assert.equal((await call(path,"DELETE",{revision:1},other)).status,404);
  assert.equal((await call(path,"PUT",{...data,locked:true,revision:1})).status,200);
  assert.equal((await call(path,"DELETE",{revision:2})).status,409);
  assert.equal((await call(path,"PUT",{...data,title:"Bypass",locked:false,revision:2})).status,409);
  assert.equal((await call(path,"PUT",{...data,locked:false,revision:2})).status,200);
  assert.equal((await call(path,"PUT",{...data,revision:2})).status,409);
  const modified=await call(path,"PUT",{...data,title:"Modifié",revision:3});assert.equal(modified.status,200);
  assert.equal((await (await call(path)).json()).event.title,"Modifié");
  const overlap="/api/events?start=2026-12-24T10:30:00.000Z&end=2026-12-24T11:30:00.000Z";assert.equal((await (await call(overlap)).json()).events.length,1);
  const boundary="/api/events?start=2026-12-24T11:00:00.000Z&end=2026-12-24T12:00:00.000Z";assert.equal((await (await call(boundary)).json()).events.length,0);
  assert.equal((await call(path,"DELETE",{revision:4})).status,200);
  assert.equal((await (await call(range)).json()).events.length,0);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM event_history").get().n,5);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM events WHERE deleted_at IS NOT NULL").get().n,1);
 }finally{globalThis.fetch=oldFetch;sql.close()}
});
test("migration missing prevents personal reads and writes",async()=>{
 const owner=await token(),env={...fixtureEnv,...envWith(async()=>({value:"1"}))};
 assert.equal((await worker.fetch(request(range,"GET",null,owner),env)).status,503);
});
test("unknown API, HEAD, CSP/no-store",async()=>{
 assert.equal((await worker.fetch(request("/api/unknown"),{})).status,404);
 assert.equal((await worker.fetch(request("/api/health","POST"),{})).status,405);
 assert.equal(await (await worker.fetch(request("/api/health","HEAD"),{})).text(),"");
 const a=await worker.fetch(request("/"),{ASSETS:{fetch:async()=>new Response("hello")}});assert.equal(a.headers.get("cache-control"),"no-store");assert.match(a.headers.get("content-security-policy"),/frame-ancestors 'none'/);
});
test("PWA assets and configuration",async()=>{
 const base=new URL("../public/",import.meta.url),manifest=JSON.parse(await readFile(new URL("manifest.webmanifest",base),"utf8"));
 assert.equal(manifest.display,"standalone");for(const icon of manifest.icons){const bytes=await readFile(new URL(icon.src.slice(1),base));assert.equal(bytes.readUInt32BE(16),Number(icon.sizes.split("x")[0]))}
 assert.match(await readFile(new URL("index.html",base),"utf8"),/viewport-fit=cover/);
 const cfg=JSON.parse(await readFile(new URL("../wrangler.jsonc",import.meta.url),"utf8"));assert.equal(cfg.d1_databases[0].binding,"DB");assert.equal(cfg.keep_vars,true);assert.equal(cfg.preview_urls,false);assert.equal(cfg.vars,undefined);
});
