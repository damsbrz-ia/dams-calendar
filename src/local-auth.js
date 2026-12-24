import {authenticate} from './auth.js';
import {readJson} from './events.js';
import {LOGIN_VERIFIER} from './login-verifier.js';
const COOKIE='__Host-dams_session',SESSION_SECONDS=30*24*3600;
const tokenFormat=/^[A-Za-z0-9_-]{43}$/;
const sessionFormat=/^[a-f0-9]{64}$/;
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export const digest=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
function equal(a,b){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
function sessionToken(request){const matches=(request.headers.get('cookie')||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(COOKIE+'='));if(matches.length!==1)return null;const token=matches[0].slice(COOKIE.length+1);return sessionFormat.test(token)?token:null;}
const cookie=(token,age)=>`${COOKIE}=${token}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Strict`;
const CREATE_IDENTITY='CREATE TABLE IF NOT EXISTS dams_local_identity (id INTEGER PRIMARY KEY CHECK(id=1),owner TEXT NOT NULL)';
const CREATE_SESSIONS='CREATE TABLE IF NOT EXISTS dams_local_sessions (token_hash TEXT PRIMARY KEY NOT NULL, owner TEXT NOT NULL, verifier TEXT NOT NULL, expires_at INTEGER NOT NULL)';
const CREATE_INDEX='CREATE INDEX IF NOT EXISTS dams_local_session_expiry ON dams_local_sessions(expires_at)';
const ownerCandidates='SELECT owner FROM events UNION SELECT owner FROM work_days UNION SELECT owner FROM work_preferences LIMIT 2';
export async function localLogin(request,env,json,{verifier=LOGIN_VERIFIER,now=Date.now()}={}){
 if(request.method!=='POST')return json({error:'method_not_allowed'},405);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'invalid_origin'},403);
 const body=await readJson(request),key=body?.key;
 if(typeof key!=='string'||!tokenFormat.test(key)||!equal(await digest(key),verifier))return json({error:'invalid_access_key'},401);
 if(!env.DB)return json({error:'database_unavailable'},503);
 try{
  const db=env.DB,version=await db.prepare("SELECT value FROM app_meta WHERE key=?").bind('schema_version').first();
  if(version?.value!=='3')return json({error:'migration_required'},503);
  // Only a valid private access key can initialize the tables. The existing schema is untouched.
  await db.batch([db.prepare(CREATE_IDENTITY).bind(),db.prepare(CREATE_SESSIONS).bind(),db.prepare(CREATE_INDEX).bind()]);
  let identity=await db.prepare('SELECT owner FROM dams_local_identity WHERE id=1').bind().first();
  if(!identity){
   const {results}=await db.prepare(ownerCandidates).bind().all();
   if(results.length>1)return json({error:'multiple_existing_owners'},409);
   const owner=results[0]?.owner||'dams-local-owner-v1';
   await db.prepare('INSERT INTO dams_local_identity(id,owner) VALUES(1,?) ON CONFLICT(id) DO NOTHING').bind(owner).run();
   identity=await db.prepare('SELECT owner FROM dams_local_identity WHERE id=1').bind().first();
  }
  if(!identity?.owner)return json({error:'database_unavailable'},503);
  const session=hex(crypto.getRandomValues(new Uint8Array(32))),hashed=await digest(session),expiry=now+SESSION_SECONDS*1000;
  const previous=sessionToken(request);const statements=[db.prepare('DELETE FROM dams_local_sessions WHERE expires_at<=? OR verifier!=?').bind(now,verifier)];
  if(previous)statements.push(db.prepare('DELETE FROM dams_local_sessions WHERE token_hash=?').bind(await digest(previous)));
  statements.push(db.prepare('INSERT INTO dams_local_sessions(token_hash,owner,verifier,expires_at) VALUES(?,?,?,?)').bind(hashed,identity.owner,verifier,expiry));await db.batch(statements);
  return json({authenticated:true},200,{'Set-Cookie':cookie(session,SESSION_SECONDS)});
 }catch{return json({error:'database_unavailable'},503);}
}
export async function localSession(request,env,{verifier=LOGIN_VERIFIER,now=Date.now()}={}){
 const token=sessionToken(request);if(!token||!env.DB)return null;
 try{const row=await env.DB.prepare('SELECT owner FROM dams_local_sessions WHERE token_hash=? AND verifier=? AND expires_at>?').bind(await digest(token),verifier,now).first();return row?.owner?{owner:row.owner,mode:'local'}:null;}catch{return null;}
}
export async function authenticateUser(request,env){
 const session=await localSession(request,env);if(session)return session;
 const access=await authenticate(request,env);if(!access.error)return {...access,mode:'access'};
 // A missing Access configuration is NOT authorization. The private key login remains available.
 return {error:'authentication_required',status:401};
}
export async function localLogout(request,env,json){
 if(request.method!=='POST')return json({error:'method_not_allowed'},405);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'invalid_origin'},403);
 const token=sessionToken(request);if(token){if(!env.DB)return json({error:'database_unavailable'},503);try{await env.DB.prepare('DELETE FROM dams_local_sessions WHERE token_hash=?').bind(await digest(token)).run();}catch{return json({error:'database_unavailable'},503)}}
 return json({loggedOut:true},200,{'Set-Cookie':cookie('',0)});
}
