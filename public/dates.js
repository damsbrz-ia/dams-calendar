export const ZONE="Europe/Paris";
const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:ZONE,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
export function localInput(instant){
 const p=Object.fromEntries(fmt.formatToParts(new Date(instant)).map(x=>[x.type,x.value]));
 return p.year+"-"+p.month+"-"+p.day+"T"+p.hour+":"+p.minute;
}
export function localDate(instant=Date.now()){return localInput(instant).slice(0,10);}
export function toInstant(value,choice=""){
 if(!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(value)) throw Error("Date invalide.");
 const millis=Date.parse(value+"Z");
 if(!Number.isFinite(millis)) throw Error("Date invalide.");
 const candidates=[120,60].map(offset=>new Date(millis-offset*60000).toISOString()).filter(iso=>localInput(iso)===value);
 if(!candidates.length) throw Error("Cette heure n’existe pas à Paris (changement d’heure).");
 if(candidates.length>1&&!["early","late"].includes(choice)) throw Error("Heure répétée : choisis la première ou la seconde occurrence.");
 return candidates[choice==="late"?candidates.length-1:0];
}
function utcDay(key){return new Date(key+"T12:00:00Z")}
export function addDays(key,n){const d=utcDay(key);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
export function startWeek(key){return addDays(key,-((utcDay(key).getUTCDay()+6)%7))}
export function firstMonth(key){return key.slice(0,7)+"-01"}
export function addMonths(key,n){const d=utcDay(firstMonth(key));d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,10)}
export function daysFor(key,view){
 if(view==="day") return [key];
 if(view==="week")return Array.from({length:7},(_,i)=>addDays(startWeek(key),i));
 const first=firstMonth(key), start=startWeek(first), last=addMonths(first,1);
 const days=[];for(let d=start;d<last||days.length%7!==0;d=addDays(d,1))days.push(d);return days;
}
export function dayBounds(key){return [toInstant(key+"T00:00"),toInstant(addDays(key,1)+"T00:00")]}
export function overlaps(event,key){const [s,e]=dayBounds(key);return event.start_at<e&&event.end_at>s}
