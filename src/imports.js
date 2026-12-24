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
  const [dayStart,dayEnd]=dayBounds(date);let a=null,b=null;
  if(kind==='rest'){if(start!=null||end!=null)throw Error('invalid_import')}
  else{if(!clock(start)||!clock(end)||start===end)throw Error('invalid_import');a=toInstant(date+'T'+start);b=toInstant((end<start?addDays(date,1):date)+'T'+end);if(b<=a||Date.parse(b)-Date.parse(a)>18*3600e3)throw Error('invalid_import');}
  rows.push({date,kind,a,b,dayStart,dayEnd,id:crypto.randomUUID(),title:title(kind)||null});
 }
 const working=rows.filter(x=>x.a).sort((a,b)=>a.a.localeCompare(b.a));
 if(working.some((x,i)=>i>0&&working[i-1].b>x.a))throw Error('overlapping_import');
 return rows;
}
// All changes and history triggers run in one SQLite transaction, with current locks checked inside the SQL statement.
const APPLY=`INSERT INTO work_days(owner,date_local,kind,start_at,end_at,event_id,updated_at)
SELECT ?,j.value->>'date',j.value->>'kind',j.value->>'a',j.value->>'b',j.value->>'id',?
FROM json_each(?) j
WHERE NOT EXISTS (
 SELECT 1 FROM events e WHERE e.owner=? AND e.deleted_at IS NULL AND e.category='work'
 AND e.id NOT IN (SELECT w.event_id FROM work_days w WHERE w.owner=e.owner AND w.date_local=j.value->>'date')
 AND (CASE WHEN j.value->>'kind'='rest' THEN e.start_at>=j.value->>'dayStart' AND e.start_at<j.value->>'dayEnd'
 ELSE e.start_at<j.value->>'b' AND e.end_at>j.value->>'a' END)
)
AND NOT EXISTS (SELECT 1 FROM work_days w JOIN events e ON e.id=w.event_id AND e.owner=w.owner
 WHERE w.owner=? AND w.date_local=j.value->>'date' AND e.locked=1 AND
 (w.kind IS NOT j.value->>'kind' OR w.start_at IS NOT j.value->>'a' OR w.end_at IS NOT j.value->>'b' OR
 (j.value->>'kind'='rest' AND e.deleted_at IS NULL) OR
 (j.value->>'kind'!='rest' AND (e.deleted_at IS NOT NULL OR e.start_at IS NOT j.value->>'a' OR e.end_at IS NOT j.value->>'b' OR e.title IS NOT j.value->>'title' OR e.category!='work'))))
ON CONFLICT(owner,date_local) DO UPDATE SET kind=excluded.kind,start_at=excluded.start_at,end_at=excluded.end_at,updated_at=excluded.updated_at
WHERE work_days.kind IS NOT excluded.kind OR work_days.start_at IS NOT excluded.start_at OR work_days.end_at IS NOT excluded.end_at
OR EXISTS(SELECT 1 FROM events e WHERE e.id=work_days.event_id AND e.owner=work_days.owner AND e.locked=0
 AND ((excluded.kind='rest' AND e.deleted_at IS NULL) OR (excluded.kind!='rest' AND (e.deleted_at IS NOT NULL OR e.start_at IS NOT excluded.start_at OR e.end_at IS NOT excluded.end_at OR e.category!='work' OR e.title!=CASE excluded.kind WHEN 'opening' THEN 'Travail · Ouverture' WHEN 'closing' THEN 'Travail · Fermeture' WHEN 'swing' THEN 'Travail · Swing' ELSE 'Travail · Type à préciser' END))))
RETURNING date_local`;
const READ=`SELECT w.date_local,w.kind,w.start_at,w.end_at,e.title,e.category,e.locked,e.deleted_at,e.start_at AS actual_start,e.end_at AS actual_end FROM work_days w LEFT JOIN events e ON e.id=w.event_id AND e.owner=w.owner WHERE w.owner=? AND w.date_local IN (SELECT value->>'date' FROM json_each(?))`;
export async function imports(request,db,owner,json){
 const u=new URL(request.url);
 if(request.method!=='POST')return json({error:'method_not_allowed'},405);
 if(request.headers.get('origin')!==u.origin)return json({error:'invalid_origin'},403);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_import'},400);
 let rows;try{const reader=request.body.getReader(),decoder=new TextDecoder();let raw='',size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>8192){await reader.cancel();return json({error:'invalid_import'},400)}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode();rows=normalizeDays(JSON.parse(raw).days)}catch{return json({error:'invalid_import'},400)}
 const payload=JSON.stringify(rows),now=new Date().toISOString();
 const [changed,current]=await db.batch([db.prepare(APPLY).bind(owner,now,payload,owner,owner),db.prepare(READ).bind(owner,payload)]);
 const dates=new Set(changed.results.map(x=>x.date_local)),existing=new Map(current.results.map(x=>[x.date_local,x]));
 const result={applied:[],unchanged:[],conflicts:[]};
 for(const row of rows){const old=existing.get(row.date);if(dates.has(row.date))result.applied.push(row.date);else if(old&&old.kind===row.kind&&old.start_at===row.a&&old.end_at===row.b&&(row.kind==='rest'?(old.actual_start==null||old.deleted_at!=null):old.deleted_at==null&&old.actual_start===row.a&&old.actual_end===row.b&&old.title===row.title&&old.category==='work'))result.unchanged.push(row.date);else result.conflicts.push({date:row.date,reason:old?.locked?'locked':'work_conflict'});}
 return json(result);
}

export async function workPreferences(request,db,owner,json){
 if(request.method==='GET'){const row=await db.prepare('SELECT display_name,open_before,close_after,commute_minutes FROM work_preferences WHERE owner=?').bind(owner).first();return json({preferences:row||{display_name:'',open_before:'',close_after:'',commute_minutes:0}})}
 if(request.method!=='PUT')return json({error:'method_not_allowed'},405);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'invalid_origin'},403);
 const d=await readJson(request);if(!d||typeof d.display_name!=='string'||d.display_name.trim().length<3||d.display_name.length>100||!Number.isInteger(d.commute_minutes)||d.commute_minutes<0||d.commute_minutes>240||!((d.open_before===''&&d.close_after==='')||(clock(d.open_before)&&clock(d.close_after)&&d.open_before<d.close_after)))return json({error:'invalid_preferences'},400);
 await db.prepare('INSERT INTO work_preferences(owner,display_name,open_before,close_after,commute_minutes) VALUES(?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET display_name=excluded.display_name,open_before=excluded.open_before,close_after=excluded.close_after,commute_minutes=excluded.commute_minutes').bind(owner,d.display_name.trim(),d.open_before,d.close_after,d.commute_minutes).run();return json({saved:true});
}
