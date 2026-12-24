import {readJson} from './events.js';
import {addDays,dayBounds,toInstant} from '../public/dates.js';
const kinds=['opening','closing','swing','unknown','rest'];
const dateOK=d=>typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const clock=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const title=k=>({opening:'Travail · Ouverture',closing:'Travail · Fermeture',swing:'Travail · Swing',unknown:'Travail · Type à préciser'})[k];
export function normalizeDays(input){
 if(!Array.isArray(input)||input.length<1||input.length>31)throw Error('invalid_import');
 const seen=new Set(),rows=[];
 for(const row of input){
  const {date,kind,start,end}=row||{};
  if(!dateOK(date)||seen.has(date)||!kinds.includes(kind))throw Error('invalid_import');seen.add(date);
  const [dayStart,dayEnd]=dayBounds(date);let a=null,b=null;const segments=[];
  if(kind==='rest'){if(start!=null||end!=null||row.segments?.length)throw Error('invalid_import')}
  else{const pieces=row.segments??[{start,end}];if(!Array.isArray(pieces)||pieces.length<1||pieces.length>4)throw Error('invalid_import');let currentDate=date,prior=null;for(const [slot,p] of pieces.entries()){if(!clock(p?.start)||!clock(p?.end)||p.start===p.end)throw Error('invalid_import');let x=toInstant(currentDate+'T'+p.start);if(prior&&x<prior){currentDate=addDays(currentDate,1);x=toInstant(currentDate+'T'+p.start);}const y=toInstant((p.end<p.start?addDays(currentDate,1):currentDate)+'T'+p.end);if(y<=x||prior&&x<prior)throw Error('invalid_import');segments.push({slot,a:x,b:y,id:crypto.randomUUID()});prior=y;}a=segments[0].a;b=segments[0].b;if(Date.parse(segments.at(-1).b)-Date.parse(a)>18*3600e3)throw Error('invalid_import');}
  rows.push({date,kind,a,b,dayStart,dayEnd,id:crypto.randomUUID(),title:title(kind)||null,segments});
 }
 const working=rows.flatMap(x=>x.segments).sort((a,b)=>a.a.localeCompare(b.a));
 if(working.some((x,i)=>i>0&&working[i-1].b>x.a))throw Error('overlapping_import');
 return rows;
}
// The schema extension is automatic, after authentication. All per-day changes are staged and applied atomically.
const SCHEMA=[`CREATE TABLE IF NOT EXISTS work_segments(owner TEXT NOT NULL,date_local TEXT NOT NULL,slot INTEGER NOT NULL CHECK(slot BETWEEN 1 AND 3),event_id TEXT NOT NULL UNIQUE,kind TEXT NOT NULL,start_at TEXT NOT NULL,end_at TEXT NOT NULL,active INTEGER NOT NULL CHECK(active IN (0,1)),updated_at TEXT NOT NULL,PRIMARY KEY(owner,date_local,slot))`,`CREATE TABLE IF NOT EXISTS work_import_stage(run_id TEXT NOT NULL,owner TEXT NOT NULL,date_local TEXT NOT NULL,payload TEXT NOT NULL,state TEXT NOT NULL,PRIMARY KEY(run_id,date_local))`];
const STAGE=`WITH mapped AS (SELECT date_local,0 slot,event_id FROM work_days WHERE owner=? UNION ALL SELECT date_local,slot,event_id FROM work_segments WHERE owner=?),input AS (SELECT value p FROM json_each(?))
INSERT INTO work_import_stage(run_id,owner,date_local,payload,state)
SELECT ?,?,p->>'date',p,CASE
 WHEN EXISTS(SELECT 1 FROM mapped m JOIN events e ON e.id=m.event_id AND e.owner=? WHERE m.date_local=p->>'date' AND e.locked=1 AND ((e.deleted_at IS NULL AND NOT EXISTS(SELECT 1 FROM json_each(p->'segments') s WHERE s.value->>'slot'=m.slot AND s.value->>'a'=e.start_at AND s.value->>'b'=e.end_at AND e.title=p->>'title' AND e.category='work')) OR (e.deleted_at IS NOT NULL AND EXISTS(SELECT 1 FROM json_each(p->'segments') s WHERE s.value->>'slot'=m.slot)))) THEN 'locked'
 WHEN EXISTS(SELECT 1 FROM events e WHERE e.owner=? AND e.deleted_at IS NULL AND e.category='work' AND e.id NOT IN(SELECT event_id FROM mapped WHERE date_local=p->>'date') AND (CASE WHEN p->>'kind'='rest' THEN e.start_at>=p->>'dayStart' AND e.start_at<p->>'dayEnd' ELSE EXISTS(SELECT 1 FROM json_each(p->'segments') s WHERE e.start_at<s.value->>'b' AND e.end_at>s.value->>'a') END)) THEN 'work_conflict'
 WHEN EXISTS(SELECT 1 FROM work_days w WHERE w.owner=? AND w.date_local=p->>'date' AND w.kind=p->>'kind' AND w.start_at IS p->>'a' AND w.end_at IS p->>'b')
 AND NOT EXISTS(SELECT 1 FROM json_each(p->'segments') s WHERE NOT EXISTS(SELECT 1 FROM mapped m JOIN events e ON e.id=m.event_id AND e.owner=? WHERE m.date_local=p->>'date' AND m.slot=s.value->>'slot' AND e.deleted_at IS NULL AND e.start_at=s.value->>'a' AND e.end_at=s.value->>'b' AND e.category='work' AND e.title=p->>'title'))
 AND NOT EXISTS(SELECT 1 FROM mapped m JOIN events e ON e.id=m.event_id AND e.owner=? WHERE m.date_local=p->>'date' AND e.deleted_at IS NULL AND NOT EXISTS(SELECT 1 FROM json_each(p->'segments') s WHERE s.value->>'slot'=m.slot)) THEN 'unchanged'
 ELSE 'apply' END FROM input`;
const APPLY_FIRST=`INSERT INTO work_days(owner,date_local,kind,start_at,end_at,event_id,updated_at) SELECT owner,date_local,payload->>'kind',payload->>'a',payload->>'b',payload->>'id',? FROM work_import_stage WHERE run_id=? AND state='apply'
 ON CONFLICT(owner,date_local) DO UPDATE SET kind=excluded.kind,start_at=excluded.start_at,end_at=excluded.end_at,updated_at=excluded.updated_at
 WHERE work_days.kind IS NOT excluded.kind OR work_days.start_at IS NOT excluded.start_at OR work_days.end_at IS NOT excluded.end_at OR EXISTS(SELECT 1 FROM events e WHERE e.id=work_days.event_id AND e.owner=work_days.owner AND e.locked=0 AND ((excluded.kind='rest' AND e.deleted_at IS NULL) OR (excluded.kind!='rest' AND (e.deleted_at IS NOT NULL OR e.start_at IS NOT excluded.start_at OR e.end_at IS NOT excluded.end_at OR e.category!='work' OR e.title!=CASE excluded.kind WHEN 'opening' THEN 'Travail · Ouverture' WHEN 'closing' THEN 'Travail · Fermeture' WHEN 'swing' THEN 'Travail · Swing' ELSE 'Travail · Type à préciser' END))))`;
const APPLY_MAP=`INSERT INTO work_segments(owner,date_local,slot,event_id,kind,start_at,end_at,active,updated_at)
 SELECT st.owner,st.date_local,s.value->>'slot',s.value->>'id',st.payload->>'kind',s.value->>'a',s.value->>'b',1,? FROM work_import_stage st,json_each(st.payload->'segments') s WHERE st.run_id=? AND st.state='apply' AND s.value->>'slot'>0
 ON CONFLICT(owner,date_local,slot) DO UPDATE SET kind=excluded.kind,start_at=excluded.start_at,end_at=excluded.end_at,active=1,updated_at=excluded.updated_at WHERE work_segments.kind IS NOT excluded.kind OR work_segments.start_at IS NOT excluded.start_at OR work_segments.end_at IS NOT excluded.end_at OR work_segments.active=0`;
const APPLY_EVENTS=`INSERT INTO events(id,owner,title,start_at,end_at,category,notes,locked,created_at,updated_at)
 SELECT m.event_id,m.owner,st.payload->>'title',m.start_at,m.end_at,'work','',0,?,? FROM work_import_stage st JOIN work_segments m ON m.owner=st.owner AND m.date_local=st.date_local JOIN json_each(st.payload->'segments') s ON s.value->>'slot'=m.slot WHERE st.run_id=? AND st.state='apply'
 ON CONFLICT(id) DO UPDATE SET title=excluded.title,start_at=excluded.start_at,end_at=excluded.end_at,category='work',deleted_at=NULL,updated_at=excluded.updated_at,revision=events.revision+1 WHERE events.owner=excluded.owner AND events.locked=0 AND (events.title IS NOT excluded.title OR events.start_at IS NOT excluded.start_at OR events.end_at IS NOT excluded.end_at OR events.category!='work' OR events.deleted_at IS NOT NULL)`;
const OBSOLETE=`SELECT m.event_id FROM work_import_stage st JOIN work_segments m ON m.owner=st.owner AND m.date_local=st.date_local WHERE st.run_id=? AND st.state='apply' AND NOT EXISTS(SELECT 1 FROM json_each(st.payload->'segments') s WHERE s.value->>'slot'=m.slot)`;
export async function imports(request,db,owner,json){
 const u=new URL(request.url);
 if(request.method!=='POST')return json({error:'method_not_allowed'},405);
 if(request.headers.get('origin')!==u.origin)return json({error:'invalid_origin'},403);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_import'},400);
 let rows;try{const reader=request.body.getReader(),decoder=new TextDecoder();let raw='',size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>8192){await reader.cancel();return json({error:'invalid_import'},400)}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode();rows=normalizeDays(JSON.parse(raw).days)}catch{return json({error:'invalid_import'},400)}
 const payload=JSON.stringify(rows),now=new Date().toISOString(),run=crypto.randomUUID();
 await db.batch(SCHEMA.map(s=>db.prepare(s).bind()));
 const resultSet=await db.batch([
 db.prepare(STAGE).bind(owner,owner,payload,run,owner,owner,owner,owner,owner,owner),
 db.prepare(APPLY_FIRST).bind(now,run),db.prepare(APPLY_MAP).bind(now,run),db.prepare(APPLY_EVENTS).bind(now,now,run),
 db.prepare(`UPDATE events SET deleted_at=?,updated_at=?,revision=revision+1 WHERE owner=? AND locked=0 AND deleted_at IS NULL AND id IN (${OBSOLETE})`).bind(now,now,owner,run),
 db.prepare(`UPDATE work_segments SET active=0,updated_at=? WHERE owner=? AND active=1 AND event_id IN (${OBSOLETE})`).bind(now,owner,run),
 db.prepare('SELECT date_local,state FROM work_import_stage WHERE run_id=? ORDER BY date_local').bind(run),
 db.prepare('DELETE FROM work_import_stage WHERE run_id=?').bind(run)]);
 const result={applied:[],unchanged:[],conflicts:[]};for(const r of resultSet[6].results){if(r.state==='apply')result.applied.push(r.date_local);else if(r.state==='unchanged')result.unchanged.push(r.date_local);else result.conflicts.push({date:r.date_local,reason:r.state});}

 return json(result);
}

export async function workPreferences(request,db,owner,json){
 if(request.method==='GET'){const row=await db.prepare('SELECT display_name,open_before,close_after,commute_minutes FROM work_preferences WHERE owner=?').bind(owner).first();return json({preferences:row||{display_name:'',open_before:'',close_after:'',commute_minutes:0}})}
 if(request.method!=='PUT')return json({error:'method_not_allowed'},405);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'invalid_origin'},403);
 const d=await readJson(request);if(!d||typeof d.display_name!=='string'||d.display_name.trim().length<3||d.display_name.length>100||!Number.isInteger(d.commute_minutes)||d.commute_minutes<0||d.commute_minutes>240||!((d.open_before===''&&d.close_after==='')||(clock(d.open_before)&&clock(d.close_after)&&d.open_before<d.close_after)))return json({error:'invalid_preferences'},400);
 await db.prepare('INSERT INTO work_preferences(owner,display_name,open_before,close_after,commute_minutes) VALUES(?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET display_name=excluded.display_name,open_before=excluded.open_before,close_after=excluded.close_after,commute_minutes=excluded.commute_minutes').bind(owner,d.display_name.trim(),d.open_before,d.close_after,d.commute_minutes).run();return json({saved:true});
}
