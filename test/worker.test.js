import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {DatabaseSync} from "node:sqlite";
import worker from "../src/index.js";
const request=(path,method="GET")=>new Request("https://calendar.test"+path,{method});
const envWith=(first)=>({DB:{prepare(){return {bind(){return {first}}}}}});
test("health absent binding: 503, no fake success",async()=>{
 const r=await worker.fetch(request("/api/health"),{}); assert.equal(r.status,503); assert.equal((await r.json()).database,"unbound");
});
test("health missing schema",async()=>{const r=await worker.fetch(request("/api/health"),envWith(async()=>null));assert.equal(r.status,503);assert.equal((await r.json()).database,"schema_required")});
test("health failure hides internals",async()=>{const r=await worker.fetch(request("/api/health"),envWith(async()=>{throw Error("database credentials")}));assert.equal(r.status,503);assert.equal((await r.json()).database,"unavailable")});
test("real SQL migration (local SQLite) idempotent and health checks read",async()=>{
 const db=new DatabaseSync(":memory:");const sql=await readFile(new URL("../migrations/0001_init.sql",import.meta.url),"utf8");db.exec(sql);db.exec(sql);
 const env={DB:{prepare(query){return {bind(...params){return {async first(){return db.prepare(query).get(...params)}}}}}}};
 const r=await worker.fetch(request("/api/health"),env); assert.equal(r.status,200);assert.deepEqual(await r.json(),{version:"0.1.0",worker:"ok",database:"ready"});db.close();
});
test("API rejects unknown and write methods",async()=>{
 assert.equal((await worker.fetch(request("/api/events"),{})).status,404);
 assert.equal((await worker.fetch(request("/api/health","POST"),{})).status,405);
});
test("HEAD, no private caching, CSP on static responses",async()=>{
 const r=await worker.fetch(request("/api/health","HEAD"),{});assert.equal(await r.text(),"");
 const a=await worker.fetch(request("/"),{ASSETS:{fetch:async()=>new Response("hello")}});assert.equal(a.headers.get("cache-control"),"no-store");assert.match(a.headers.get("content-security-policy"),/frame-ancestors 'none'/);
});
test("PWA manifest and source files",async()=>{
 const base=new URL("../public/",import.meta.url);const manifest=JSON.parse(await readFile(new URL("manifest.webmanifest",base),"utf8"));
 assert.equal(manifest.display,"standalone");for(const icon of manifest.icons){const bytes=await readFile(new URL(icon.src.slice(1),base));assert.equal(bytes.readUInt32BE(16),Number(icon.sizes.split("x")[0]))}
 assert.match(await readFile(new URL("index.html",base),"utf8"),/viewport-fit=cover/);
});
