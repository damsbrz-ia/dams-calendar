import {addDays,toInstant} from './dates.js';
const clean=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();
export const nameKey=s=>clean(s).replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const dateRE=/(?:\b20\d\d[-/]\d{1,2}[-/]\d{1,2}\b|\b\d{1,2}[/.\-]\d{1,2}(?:[/.\-](?:20\d\d|\d\d))?\b)/;
const dayNames=['lun','mar','mer','jeu','ven','sam','dim'];
function strictDate(y,m,d){const s=`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;return /^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s+'T00:00Z').toISOString().slice(0,10)===s?s:null;}
export function readDate(s,anchor=''){
 const t=clean(s),m=t.match(dateRE);if(m){let p=m[0].split(/[/.\-]/).map(Number);if(p[0]>=2000)return strictDate(...p);if(p.length===3)return strictDate(p[2]<100?2000+p[2]:p[2],p[1],p[0]);if(anchor){const possibilities=[-1,0,1].map(n=>strictDate(Number(anchor.slice(0,4))+n,p[1],p[0])).filter(Boolean).map(d=>[d,Math.abs(Date.parse(d)-Date.parse(anchor))]).filter(x=>x[1]<=35*864e5).sort((a,b)=>a[1]-b[1]);return possibilities.length===1?possibilities[0][0]:null;}return null;}
 if(anchor){const day=dayNames.findIndex(d=>new RegExp(`^${d}[a-z]*(?:\\s|$)`).test(t));if(day>=0&&new Date(anchor+'T12:00Z').getUTCDay()===1)return addDays(anchor,day);}
 return null;
}
function times(s){const out=[];for(const m of clean(s).matchAll(/(?<![\d:])([01]?\d|2[0-4])\s*[:h]\s*([0-5]\d)(?!\d)/g)){if(Number(m[1])===24&&m[2]!=='00')return [];out.push(`${String(Number(m[1])).padStart(2,'0')}:${m[2]}`)}return out}
export function kindOf(s,start,end,options){const t=clean(s);const k=[[/\b(?:ouverture|open)\b/,'opening'],[/\b(?:fermeture|close)\b/,'closing'],[/\bswing\b/,'swing']].filter(([r])=>r.test(t));if(k.length===1)return k[0][1];if(k.length>1)return 'unknown';if(options.openBefore&&options.closeAfter){const o=start<=options.openBefore,c=end>=options.closeAfter||end<start;return o&&c?'unknown':o?'opening':c?'closing':'swing'}return 'unknown';}
export function parseSegmentsCell(s,date,options){
 const t=clean(s);if(/^(?:repos|off|r|rh|rtt)$/.test(t))return {date,kind:'rest',start:null,end:null};
 const h=times(t);if(h.length<2||h.length>8||h.length%2!==0)return null;
 const segments=[];for(let i=0;i<h.length;i+=2){if(h[i]==='24:00'||h[i]===h[i+1])return null;segments.push({start:h[i],end:h[i+1]==='24:00'?'00:00':h[i+1]});}
 let prior=null,first=null,last=null,day=date;try{for(const seg of segments){let a=toInstant(day+'T'+seg.start);if(prior&&a<prior){day=addDays(day,1);a=toInstant(day+'T'+seg.start);}const b=toInstant((seg.end<seg.start?addDays(day,1):day)+'T'+seg.end);if(b<=a||prior&&a<prior)return null;first??=a;last=b;prior=b;}if(Date.parse(last)-Date.parse(first)>18*3600e3)return null;}catch{return null;}
 const start=segments[0].start,end=segments.at(-1).end,kind=kindOf(t,start,end,options);
 return segments.length===1?{date,kind,start,end}:{date,kind,start,end,segments};
}
function cell(s,date,options){return parseSegmentsCell(s,date,options)}
function csv(text,sep){let rows=[],row=[],v='',q=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(q&&text[i+1]==='"'){v+='"';i++}else q=!q;}else if(!q&&c===sep){row.push(v.trim());v=''}else if(!q&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;row.push(v.trim());if(row.some(Boolean))rows.push(row);row=[];v=''}else v+=c;}if(q)throw Error('Tableau CSV mal formé.');row.push(v.trim());if(row.some(Boolean))rows.push(row);return rows;}
export function parseTable(text){const first=text.split(/\r?\n/).find(x=>x.trim())||'';const sep=['\t',';',','].sort((a,b)=>first.split(b).length-first.split(a).length)[0];return csv(text.replace(/^\uFEFF/,''),sep);}
function collect(rows,opts){const name=nameKey(opts.name),found=new Map(),issues=new Map();let matched=false;const add=(date,value)=>{if(!date)return;const row=cell(value,date,opts);if(!row){issues.set(date,'Horaires ou repos illisibles');found.delete(date);return}if(issues.has(date))return;const old=found.get(date);if(old&&JSON.stringify(old)!==JSON.stringify(row)){found.delete(date);issues.set(date,'Plusieurs horaires différents pour la même date');return}found.set(date,row)};
 const isName=x=>nameKey(x)===name;let header=null,records=null;
 for(const row of rows){const h=row.map(clean),ni=h.findIndex(x=>['nom','nom prenom','prenom nom','employe','salarie','collaborateur'].includes(x)),di=h.findIndex(x=>['date','jour'].includes(x)),si=h.findIndex(x=>['debut','heure debut','heure de debut','start'].includes(x)),ei=h.findIndex(x=>['fin','heure fin','heure de fin','end'].includes(x));
  if(ni>=0&&di>=0){records={ni,di,si,ei,ki:h.findIndex(x=>['type','statut','shift','service'].includes(x))};header=null;continue;}
  const dates=row.map(x=>readDate(x,opts.anchor));if(dates.filter(Boolean).length>=2){header=dates;records=null;continue;}
  if(records&&isName(row[records.ni])){matched=true;const date=readDate(row[records.di],opts.anchor);if(!date){issues.set('date','Date non reconnue dans une ligne à ton nom');continue;}add(date,[row[records.si],row[records.ei],row[records.ki]].filter(Boolean).join(' '));continue;}
  if(header&&row.some(isName)){matched=true;header.forEach((date,i)=>{if(date)add(date,row[i]||'')});continue;}
  if(!header&&!records&&row.some(isName)){matched=true;const dates=row.map(x=>readDate(x,opts.anchor)).filter(Boolean);if(dates.length===1)add(dates[0],row.filter(x=>!isName(x)&&!readDate(x,opts.anchor)).join(' '));else issues.set('date','Date non reconnue dans une ligne à ton nom');}
 }
 return {matched,found,issues};
}
// Geometry-based table recognition: group word boxes into rows; infer columns only from distinct, dated headers.
export function boxesToRows(boxes,opts){
 const words=boxes.filter(b=>typeof b.text==='string'&&b.text.trim()&&[b.x,b.y,b.w,b.h].every(Number.isFinite)).sort((a,b)=>a.y-b.y||a.x-b.x);const rows=[];
 for(const w of words){const cy=w.y+w.h/2;let r=rows.findLast(r=>Math.abs(r.center-cy)<=Math.max(3,Math.min(w.h,r.h)*.65));if(!r){r={center:cy,h:w.h,words:[]};rows.push(r)}r.words.push(w)}
 const out=[];let columns=null;for(const line of rows){const ws=line.words.sort((a,b)=>a.x-b.x), candidates=[];for(let i=0;i<ws.length;i++){const d=readDate(ws[i].text,opts.anchor);if(d&&dateRE.test(ws[i].text))candidates.push({date:d,x:ws[i].x+ws[i].w/2});}
  if(candidates.length>=2&&new Set(candidates.map(x=>x.date)).size===candidates.length){columns=candidates;out.push(['Nom',...columns.map(x=>x.date)]);continue;}
  if(columns){const bounds=columns.slice(0,-1).map((c,i)=>(c.x+columns[i+1].x)/2);const left=columns[0].x-(columns[1].x-columns[0].x)/2;const cells=Array.from({length:columns.length+1},()=>[]);for(const w of ws){const x=w.x+w.w/2;const i=x<left?0:1+bounds.filter(b=>x>=b).length;cells[i].push(w.text);}const line=cells.map(c=>c.join(' '));const prior=out.at(-1);if(!line[0]&&prior&&prior[0]&&prior[0]!=='Nom'&&prior.length===line.length){for(let i=1;i<line.length;i++)if(line[i])prior[i]+=' '+line[i];}else out.push(line);}
  else{const pieces=[];for(const w of ws){const d=readDate(w.text,opts.anchor);if(d&&dateRE.test(w.text))pieces.push(d);else pieces.push(w.text)}out.push(pieces);}
 }return out;
}
export function recognize(pages,opts){if(!nameKey(opts.name)||nameKey(opts.name).length<3)throw Error('Saisis ton nom exact dans le planning.');const total=new Map(),problems=new Map();let foundName=false;
 for(const page of pages){if(page.structuredDays){foundName||=page.matched;for(const issue of page.issues||[]){const d=issue.date||'date';problems.set(d,issue.reason);total.delete(d)}for(const day of page.structuredDays){const d=day.date;if(problems.has(d))continue;if(total.has(d)&&JSON.stringify(total.get(d))!==JSON.stringify(day)){total.delete(d);problems.set(d,'Plusieurs horaires différents pour la même date')}else total.set(d,day)}continue;}const rows=page.boxes?boxesToRows(page.boxes,opts):page.rows;const r=collect(rows,opts);foundName||=r.matched;for(const [date,msg] of r.issues){problems.set(date,msg);total.delete(date)}for(const [date,d] of r.found){if(problems.has(date))continue;if(total.has(date)&&JSON.stringify(total.get(date))!==JSON.stringify(d)){total.delete(date);problems.set(date,'Plusieurs horaires différents pour la même date')}else total.set(date,d)}}
 if(!foundName)throw Error('Ton nom exact n’a pas été reconnu. Aucun horaire ajouté.');const days=[...total.values()].sort((a,b)=>a.date.localeCompare(b.date));const issues=[...problems.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,reason])=>({date:date==='date'?'':date,reason}));for(const d of days)if(d.kind==='unknown')issues.push({date:d.date,reason:'Type de service à préciser'});return {days,issues};
}
