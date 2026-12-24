import {DatabaseSync} from "node:sqlite";
import {readFile} from "node:fs/promises";
export const fixtureEnv={TEAM_DOMAIN:"https://calendar-fixture.cloudflareaccess.com",POLICY_AUD:"0123456789abcdef0123456789abcdef",OWNER_EMAIL:"owner@example.invalid"};
const encoder=new TextEncoder();
const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
const jwk={...await crypto.subtle.exportKey("jwk",pair.publicKey),kid:"fixture",alg:"RS256",use:"sig"};
export const keyFetcher=async url=>{
 if(String(url)!==fixtureEnv.TEAM_DOMAIN+"/cdn-cgi/access/certs")throw Error("unexpected network");
 return Response.json({keys:[jwk]});
};
const encode=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
export async function token(overrides={},header={}){
 const seconds=Math.floor(Date.now()/1000);
 const input=encode({alg:"RS256",kid:"fixture",...header})+"."+encode({iss:fixtureEnv.TEAM_DOMAIN,aud:[fixtureEnv.POLICY_AUD],exp:seconds+3600,nbf:seconds-10,type:"app",sub:"owner-test",email:fixtureEnv.OWNER_EMAIL,...overrides});
 return input+"."+Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",pair.privateKey,encoder.encode(input))).toString("base64url");
}
export async function database(){
 const sql=new DatabaseSync(":memory:"); for(const name of ["0001_init.sql","0002_events.sql","0003_work_days.sql"])sql.exec(await readFile(new URL("../migrations/"+name,import.meta.url),"utf8"));
 const DB={prepare(query){return {bind(...args){return {query,args,async first(){return sql.prepare(query).get(...args)},async all(){return {results:sql.prepare(query).all(...args)}},async run(){return {meta:sql.prepare(query).run(...args)}}}}}},async batch(stmts){sql.exec("BEGIN");try{const out=stmts.map(s=>({results:sql.prepare(s.query).all(...s.args)}));sql.exec("COMMIT");return out}catch(e){sql.exec("ROLLBACK");throw e}}};
 return {DB,sql};
}
