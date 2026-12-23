import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import worker from "../src/index.js";
const db = new DatabaseSync(":memory:");
db.exec(await readFile(new URL("../migrations/0001_init.sql",import.meta.url),"utf8"));
const root=resolve("public");
const types={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"application/javascript; charset=utf-8",".webmanifest":"application/manifest+json",".png":"image/png"};
const env={
 DB:{prepare(sql){return {bind(...args){return {async first(){return db.prepare(sql).get(...args)}}}}}},
 ASSETS:{async fetch(req){
 const {pathname}=new URL(req.url);
 const file=resolve(root,"."+ (pathname==="/" ? "/index.html":pathname));
 if (!file.startsWith(root+sep)) return new Response("Not found",{status:404});
 try{const b=await readFile(file);return new Response(req.method==="HEAD"?null:b,{headers:{"Content-Type":types[extname(file)]||"application/octet-stream"}})}catch{return new Response("Not found",{status:404})}
 }}
};
const port=Number(process.env.PORT||8787);
http.createServer(async(req,res)=>{
 try{
  const request=new Request("http://localhost:"+port+req.url,{method:req.method,headers:req.headers});
  const response=await worker.fetch(request,env);
  res.writeHead(response.status,Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500);res.end("Erreur locale")}
}).listen(port,"127.0.0.1",()=>console.log("Aperçu local SQLite mémoire : http://127.0.0.1:"+port));
