import {localInput,localDate,toInstant,addDays,startWeek,firstMonth,addMonths,daysFor,dayBounds,overlaps} from "./dates.js";
import {bindImport} from "./import-ui.js";
const $=id=>document.getElementById(id);
const labels={work:"Travail",sleep:"Sommeil",appointment:"Rendez-vous",sport:"Sport",leisure:"Loisirs",task:"Tâches"};
const textDate=(d,opts)=>new Intl.DateTimeFormat("fr-FR",{...opts,timeZone:"UTC"}).format(new Date(d+"T12:00:00Z"));
const time=iso=>localInput(iso).slice(11);
const today=localDate();let selected=today,view="week",calendarEvents=[],workDays=[],ready=false,loading=false,editing=null,loadSeq=0,toastTimer=null,busy=false;
const theme=$("theme");let selectedTheme="auto";
try{selectedTheme=localStorage.getItem("dams-theme")||"auto"}catch{}
if(!["auto","light","dark"].includes(selectedTheme))selectedTheme="auto";
function setTheme(){if(selectedTheme==="auto")document.documentElement.removeAttribute("data-theme");else document.documentElement.dataset.theme=selectedTheme;theme.textContent={auto:"Auto",light:"Clair",dark:"Sombre"}[selectedTheme];theme.setAttribute("aria-label","Thème actuel : "+theme.textContent+". Changer le thème.");try{localStorage.setItem("dams-theme",selectedTheme)}catch{}}
theme.addEventListener("click",()=>{selectedTheme={auto:"light",light:"dark",dark:"auto"}[selectedTheme];setTheme()});setTheme();
const errors={auth_configuration_required:"Connecte-toi avec ta clé privée.",authentication_required:"Connexion privée requise. Saisis ta clé d’accès.",invalid_access_key:"Clé d’accès incorrecte.",multiple_existing_owners:"Plusieurs identités existent dans la base. Contacte l’assistant pour une récupération sécurisée.",migration_required:"Migration D1 V0.3 requise.",database_unavailable:"Base indisponible. Réessaie.",invalid_preferences:"Vérifie ton nom, les seuils et le trajet (0 à 240 min).",invalid_import:"Import invalide : vérifie dates, horaires, changements d’heure et doublons.",invalid_event:"Vérifie le titre et les horaires.",invalid_origin:"Origine de la requête refusée.",revision_conflict:"Cet événement a changé. Ferme et actualise avant de réessayer.",locked:"Déverrouille d’abord cet événement.",not_found:"Événement introuvable.",too_many_events:"Trop d’événements : sélectionne une période plus courte."};
async function api(path,method="GET",body){
 const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),10000);
 try{
  const res=await fetch(path,{method,signal:controller.signal,cache:"no-store",credentials:"same-origin",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined});
  let d;try{d=await res.json()}catch{throw Error("Session expirée ou réponse indisponible. Recharge la page.")}
  if(!res.ok){const error=Error(errors[d.error]||"Une erreur est survenue.");error.code=d.error;throw error;}
  return d;
 }finally{clearTimeout(timeout)}
}
function element(tag,cls,txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el}
function eventsOn(d){return calendarEvents.filter(e=>overlaps(e,d))}
function render(){
 $("today-label").textContent=textDate(today,{weekday:"long",day:"numeric",month:"long"});
 for(const b of document.querySelectorAll("[data-view]"))b.setAttribute("aria-pressed",String(b.dataset.view===view));
 const dates=daysFor(selected,view);const calendar=$("calendar");calendar.replaceChildren();
 if(view==="month")$("period-label").textContent=textDate(selected,{month:"long",year:"numeric"});
 else if(view==="day")$("period-label").textContent=textDate(selected,{weekday:"long",day:"numeric",month:"long"});
 else $("period-label").textContent=textDate(dates[0],{day:"numeric",month:"short"})+" – "+textDate(dates[6],{day:"numeric",month:"short",year:"numeric"});
 if(view==="day"){
  const row=element("div","day-summary");row.append(element("strong","",textDate(selected,{weekday:"long",day:"numeric",month:"long"})),element("span","muted",selected===today?"Aujourd’hui":""));calendar.append(row);
 }else{
  const grid=element("div","calendar-grid");
  if(view==="month")for(const d of ["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"])grid.append(element("div","week-label",d));
  for(const d of dates){
   const list=ready?eventsOn(d):[];const rest=ready&&workDays.some(w=>w.date_local===d&&w.kind==="rest");
   const btn=element("button","day-cell "+view+(d===selected?" selected":"")+(d===today?" today":"")+(view==="month"&&firstMonth(d)!==firstMonth(selected)?" other":""));
   btn.type="button";btn.setAttribute("aria-pressed",String(d===selected));btn.setAttribute("aria-label",textDate(d,{weekday:"long",day:"numeric",month:"long"})+(ready?", "+list.length+" événement(s)":""));
   if(view==="week")btn.append(element("span","day-name",textDate(d,{weekday:"short"})));
   btn.append(element("span","day-number",String(Number(d.slice(-2)))));
   const dots=element("span","dots");for(const cat of [...new Set(list.map(e=>e.category))].slice(0,4)){const dot=element("i");dot.dataset.cat=cat;dot.setAttribute("aria-hidden","true");dots.append(dot)}if(rest)dots.append(element("span","rest-dot","R"));btn.append(dots);
   if(view==="week")btn.append(element("span","day-count",ready?(list.length?String(list.length):"—"):" "));
   btn.addEventListener("click",()=>{const changed=view==="month"&&firstMonth(selected)!==firstMonth(d);selected=d;if(changed)load();else render()});grid.append(btn);
  }
  calendar.append(grid);
 }
 $("agenda-title").textContent=textDate(selected,{weekday:"long",day:"numeric",month:"long"});
 const agenda=$("agenda");agenda.replaceChildren();
 const list=ready?eventsOn(selected):[];
 $("event-count").textContent=ready?list.length+" événement"+(list.length===1?"":"s"):"";
 if(!ready){agenda.append(element("div","empty",loading?"Chargement…":"Calendrier indisponible : vérifie la connexion sécurisée."));return}
 if(workDays.some(w=>w.date_local===selected&&w.kind==="rest"))agenda.append(element("div","rest-card","Repos professionnel"));
 if(!list.length){agenda.append(element("div","empty","Aucun événement pour cette journée."));return}
 const [low,high]=dayBounds(selected);
 for(const e of list){
  const button=element("button","event");button.dataset.cat=e.category;button.type="button";
  const times=element("span","event-time");times.append(element("span","",e.start_at<low?"00:00":time(e.start_at)),document.createElement("br"),element("span","",e.end_at>=high?"24:00":time(e.end_at)));
  const info=element("span","event-info");info.append(element("span","event-title",e.title),element("span","event-category",labels[e.category]+(e.locked?" · Verrouillé":"")));
  button.append(times,info,element("span","event-arrow","›"));button.addEventListener("click",()=>openEditor(e));agenda.append(button);
 }
}
async function load(){
 const seq=++loadSeq;ready=false;loading=true;calendarEvents=[];workDays=[];$("add").disabled=true;$("import-open").disabled=true;$("connection").dataset.state="pending";$("connection-text").textContent="Connexion sécurisée…";$("calendar-status").textContent="";render();
 const range=daysFor(selected,view),start=dayBounds(range[0])[0],end=dayBounds(range[range.length-1])[1];
 try{
  const data=await api("/api/events?"+new URLSearchParams({start,end}));
  if(seq!==loadSeq)return;
  calendarEvents=data.events;workDays=data.workDays||[];$("login-panel").hidden=true;ready=true;$("add").disabled=false;$("import-open").disabled=false;$("connection").dataset.state="ok";$("connection-text").textContent="Calendrier connecté et protégé";
  try{const session=await api("/api/session");if(seq===loadSeq)$("logout").hidden=session.mode!=="local";}catch{}
 }catch(e){if(seq!==loadSeq)return;$("connection").dataset.state="error";$("connection-text").textContent=e.message;$("login-panel").hidden=!["authentication_required","auth_configuration_required"].includes(e.code);$("logout").hidden=true;}
 finally{if(seq===loadSeq){loading=false;render()}}
}
function navigate(n){const next=view==="month"?addMonths(selected,n):addDays(selected,n*(view==="week"?7:1));if(!/^20\d\d/.test(next))return;selected=next;load()}
for(const b of document.querySelectorAll("[data-view]"))b.addEventListener("click",()=>{view=b.dataset.view;load()});
$("today").addEventListener("click",()=>{selected=localDate();load()});$("previous").addEventListener("click",()=>navigate(-1));$("next").addEventListener("click",()=>navigate(1));$("refresh").addEventListener("click",load);
const editor=$("editor"),form=$("event-form");
function showOccurrence(id,instant){
 const input=$(id);let repeated=false;
 try{toInstant(input.value)}catch(e){repeated=e.message.startsWith("Heure répétée")}
 const label=$(id+"-occurrence-label"),control=$(id+"-occurrence");label.hidden=!repeated;
 if(!repeated){control.value="";return}
 if(instant)control.value=toInstant(input.value,"early")===instant?"early":"late";
}
for(const id of ["start","end"])$(id).addEventListener("input",()=>{ $(id+"-occurrence").value="";showOccurrence(id);warnOverlap()});
for(const id of ["start-occurrence","end-occurrence"])$(id).addEventListener("change",warnOverlap);
function warnOverlap(){
 $("overlap").textContent="";
 try{const a=toInstant($("start").value,$("start-occurrence").value),b=toInstant($("end").value,$("end-occurrence").value);const hits=calendarEvents.filter(e=>e.id!==editing?.id&&e.start_at<b&&e.end_at>a);if(hits.length)$("overlap").textContent="Attention : "+hits.length+" événement(s) se chevauchent sur la période affichée."}catch{}
}
function openEditor(e=null){
 if(!ready)return;editing=e;$("editor-title").textContent=e?"Modifier l’événement":"Nouvel événement";$("title").value=e?.title||"";$("category").value=e?.category||"appointment";$("notes").value=e?.notes||"";$("locked").checked=!!e?.locked;
 const defaultStart=selected+"T09:00",defaultEnd=selected+"T10:00";$("start").value=e?localInput(e.start_at):defaultStart;$("end").value=e?localInput(e.end_at):defaultEnd;
 for(const id of ["start","end"]){$(id+"-occurrence").value="";showOccurrence(id,e?.[id+"_at"])}
 $("form-error").textContent="";$("remove").hidden=!e||!!e.locked;
 for(const id of ["title","category","start","end","notes","start-occurrence","end-occurrence"])$(id).disabled=!!e?.locked;
 $("lock-description").textContent=e?.locked?"Enregistre le déverrouillage avant de modifier ou supprimer.":"Le verrouillage empêche modification et suppression jusqu’au déverrouillage.";
 $("save").textContent=e?.locked?"Déverrouiller":"Enregistrer";warnOverlap();editor.showModal();
}
$("add").addEventListener("click",()=>openEditor());$("cancel").addEventListener("click",()=>{if(!busy)editor.close()});editor.addEventListener("cancel",e=>{if(busy)e.preventDefault()});
function notify(message){clearTimeout(toastTimer);$("toast").textContent=message;$("toast").hidden=false;toastTimer=setTimeout(()=>$("toast").hidden=true,2500)}
async function action(work){if(busy)return;busy=true;$("save").disabled=true;$("remove").disabled=true;$("cancel").disabled=true;$("form-error").textContent="";
 try{await work();editor.close();await load()}catch(e){$("form-error").textContent=e.message}finally{busy=false;$("save").disabled=false;$("remove").disabled=false;$("cancel").disabled=false}}
form.addEventListener("submit",e=>{e.preventDefault();action(async()=>{
 if(editing?.locked&&$("locked").checked)throw Error("Décoche le verrouillage avant d’enregistrer.");
 const body=editing?.locked?{...editing,locked:false}:{title:$("title").value,category:$("category").value,notes:$("notes").value,locked:$("locked").checked,start_at:toInstant($("start").value,$("start-occurrence").value),end_at:toInstant($("end").value,$("end-occurrence").value)};
 if(body.start_at>=body.end_at)throw Error("La fin doit être après le début.");
 if(editing)body.revision=editing.revision;
 const r=await api(editing?"/api/events/"+editing.id:"/api/events",editing?"PUT":"POST",body);selected=localDate(r.event.start_at);notify(editing?"Événement modifié":"Événement ajouté");
 })});
$("remove").addEventListener("click",()=>{if(editing&&!editing.locked&&confirm("Supprimer cet événement ? Il sera retiré du calendrier."))action(async()=>{await api("/api/events/"+editing.id,"DELETE",{revision:editing.revision});notify("Événement supprimé")})});
if("serviceWorker"in navigator&&isSecureContext)navigator.serviceWorker.register("/sw.js").then(()=>$("pwa").textContent="PWA prête").catch(()=>$("pwa").textContent="PWA non vérifiée");
$("login-form").addEventListener("submit",async e=>{e.preventDefault();$("login-submit").disabled=true;$("login-status").textContent="Connexion…";try{await api("/api/auth/login","POST",{key:$("login-key").value.trim()});$("login-key").value="";$("login-status").textContent="";await load();}catch(err){$("login-status").textContent=err.message;}finally{$("login-submit").disabled=false;}});
$("logout").addEventListener("click",async()=>{$("logout").disabled=true;try{await api("/api/auth/logout","POST",{});$("logout").hidden=true;await load()}catch(e){notify(e.message)}finally{$("logout").disabled=false;}});
bindImport({api,onImported:async date=>{selected=date;await load()}});
load();
