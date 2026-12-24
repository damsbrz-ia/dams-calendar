import {localDate} from "../public/dates.js";
export const CATEGORIES=["work","sleep","appointment","sport","leisure","task"];
const fields="id,title,start_at,end_at,category,notes,locked,revision,created_at,updated_at";
const iso=v=>typeof v==="string" && /^20\d{2}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString()===v;
const idRegex=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function validate(data) {
 if(!data||typeof data!=="object"||Array.isArray(data))return null;
 const {title,start_at,end_at,category,notes="",locked=false}=data;
 if(typeof title!=="string"||!title.trim()||title.trim().length>120||!iso(start_at)||!iso(end_at)||start_at>=end_at||Date.parse(end_at)-Date.parse(start_at)>366*864e5||!CATEGORIES.includes(category)||typeof notes!=="string"||notes.length>1000||typeof locked!=="boolean")return null;
 return {title:title.trim(),start_at,end_at,category,notes,locked:Number(locked)};
}
export async function readJson(request) {
 if(!/^application\/json(?:;|$)/i.test(request.headers.get("content-type")||""))return null;
 if(Number(request.headers.get("content-length"))>8192)return null;
 try{
  const reader=request.body?.getReader();
  if(!reader)return null;
  let size=0;const chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>8192){await reader.cancel();return null;}chunks.push(value);}
  return JSON.parse(new TextDecoder().decode(new Uint8Array(chunks.flatMap(x=>Array.from(x)))));
 }catch{return null;}
}
export async function events(request,db,owner,json) {
 const u=new URL(request.url), m=request.method, match=u.pathname.match(/^\/api\/events(?:\/([^/]+))?$/);
 if(!match)return json({error:"not_found"},404);
 const id=match[1];
 if(id&&!idRegex.test(id))return json({error:"not_found"},404);
 const now=new Date().toISOString();
 const read=async id=>db.prepare("SELECT "+fields+" FROM events WHERE owner=? AND id=? AND deleted_at IS NULL").bind(owner,id).first();
 if(m==="GET"&&!id){
   const start=u.searchParams.get("start"),end=u.searchParams.get("end");
   if(!iso(start)||!iso(end)||start>=end||Date.parse(end)-Date.parse(start)>46*864e5)return json({error:"invalid_range"},400);
   const result=await db.prepare("SELECT "+fields+" FROM events WHERE owner=? AND deleted_at IS NULL AND start_at<? AND end_at>? ORDER BY start_at,id LIMIT 2001").bind(owner,end,start).all();
   if(result.results.length>2000)return json({error:"too_many_events"},422);
   const work=await db.prepare("SELECT date_local,kind FROM work_days WHERE owner=? AND date_local>=? AND date_local<=? ORDER BY date_local").bind(owner,localDate(start),localDate(Date.parse(end)-1)).all();
   return json({events:result.results,workDays:work.results});
 }
 if(m==="GET"&&id){const result=await read(id);return result?json({event:result}):json({error:"not_found"},404);}
 if(!["POST","PUT","DELETE"].includes(m) || (m==="POST"&&id)||(m!=="POST"&&!id))return json({error:"method_not_allowed"},405);
 if(request.headers.get("origin")!==u.origin)return json({error:"invalid_origin"},403);
 const body=await readJson(request);
 if(m==="DELETE"){
   if(!Number.isSafeInteger(body?.revision)||body.revision<1)return json({error:"invalid_revision"},400);
   const old=await read(id);if(!old)return json({error:"not_found"},404);
   if(old.locked)return json({error:"locked"},409);
   const result=await db.prepare("UPDATE events SET deleted_at=?,updated_at=?,revision=revision+1 WHERE owner=? AND id=? AND revision=? AND locked=0 AND deleted_at IS NULL").bind(now,now,owner,id,body.revision).run();
   return result.meta.changes===1?json({deleted:true}):json({error:"revision_conflict"},409);
 }
 const data=validate(body);if(!data)return json({error:"invalid_event"},400);
 const args=[data.title,data.start_at,data.end_at,data.category,data.notes,data.locked];
 if(m==="POST"){
   const newId=crypto.randomUUID();
   await db.prepare("INSERT INTO events(id,owner,title,start_at,end_at,category,notes,locked,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(newId,owner,...args,now,now).run();
   return json({event:await read(newId)},201);
 }
 if(!Number.isSafeInteger(body.revision)||body.revision<1)return json({error:"invalid_revision"},400);
 const old=await read(id);if(!old)return json({error:"not_found"},404);
 // A locked event can be explicitly unlocked first, without changing its other fields.
 if(old.locked && (data.locked!==0||["title","start_at","end_at","category","notes"].some(k=>data[k]!==old[k])))return json({error:"locked"},409);
 const result=await db.prepare("UPDATE events SET title=?,start_at=?,end_at=?,category=?,notes=?,locked=?,updated_at=?,revision=revision+1 WHERE owner=? AND id=? AND revision=? AND deleted_at IS NULL").bind(...args,now,owner,id,body.revision).run();
 return result.meta.changes===1?json({event:await read(id)}):json({error:"revision_conflict"},409);
}
