import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import worker from "../src/index.js";
import {fixtureEnv,token,keyFetcher,database} from "../test/helpers.js";
// Local-only fixture: signed test tokens + in-memory SQLite. Never deployed.
const {DB}=await database();
globalThis.fetch=keyFetcher;
const root=resolve("public");
const types={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"application/javascript; charset=utf-8",".mjs":"application/javascript; charset=utf-8",".wasm":"application/wasm",".webmanifest":"application/manifest+json",".png":"image/png"};
const localAuth=process.env.PREVIEW_LOCAL_AUTH==="1";
const env={...(localAuth?{}:fixtureEnv),DB,ASSETS:{async fetch(req){
 const {pathname}=new URL(req.url);
 const file=resolve(root,"."+ (pathname==="/" ? "/index.html":pathname));
 if (!file.startsWith(root+sep)) return new Response("Not found",{status:404});
 try{const b=await readFile(file);return new Response(req.method==="HEAD"?null:b,{headers:{"Content-Type":types[extname(file)]||"application/octet-stream"}})}catch{return new Response("Not found",{status:404})}
}}};
const port=Number(process.env.PORT||8787);
http.createServer(async(req,res)=>{
 try{
  const headers=new Headers(req.headers);if(!localAuth)headers.set("cf-access-jwt-assertion",await token());
  const chunks=[];for await(const chunk of req){chunks.push(chunk);if(chunks.reduce((n,x)=>n+x.length,0)>8192){res.writeHead(413);res.end();return}}
  const body=chunks.length?Buffer.concat(chunks):undefined;
  const request=new Request("http://"+(req.headers.host||"127.0.0.1:"+port)+req.url,{method:req.method,headers,body});
  const response=await worker.fetch(request,env);
  res.writeHead(response.status,Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500);res.end("Erreur locale")}
}).listen(port,"127.0.0.1",()=>console.log("Aperçu LOCAL SQLite mémoire et identité de test : http://127.0.0.1:"+port));
