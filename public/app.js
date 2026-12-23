const $ = id => document.getElementById(id);
const theme = $("theme");
let selected = "auto";
try { selected = localStorage.getItem("dams-theme") || "auto"; } catch {}
if (!["auto","light","dark"].includes(selected)) selected = "auto";
function setTheme() {
  if (selected === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.dataset.theme = selected;
  theme.textContent = ["auto","light","dark"].includes(selected) ? {auto:"Auto",light:"Clair",dark:"Sombre"}[selected] : "Auto";
  theme.setAttribute("aria-label", "Thème actuel : " + theme.textContent + ". Changer le thème.");
  try { localStorage.setItem("dams-theme", selected); } catch {}
}
theme.addEventListener("click",()=>{selected={auto:"light",light:"dark",dark:"auto"}[selected];setTheme()});
setTheme();
function state(id, label, status) {
 $(""+id).textContent=label;
 $(id).dataset.state=status;
}
async function refresh() {
  $("refresh").disabled=true;
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),8000);
  state("worker","Vérification…","pending");
  state("database","Vérification…","pending");
  try {
    const r=await fetch("/api/health",{cache:"no-store",signal:controller.signal});
    const d=await r.json();
    if(d.worker!=="ok") throw Error("invalid response");
    state("worker","Connecté","ok");
    if (d.database==="ready" && r.ok) state("database","Connectée · schéma 1","ok");
    else state("database",{unbound:"Non reliée",schema_required:"Migration requise",unavailable:"Non opérationnelle"}[d.database]||"Non opérationnelle","error");
  } catch {
    state("worker","Non joignable","error");
    state("database","Non vérifiée","pending");
  } finally {clearTimeout(timeout);$("refresh").disabled=false;}
}
$("refresh").addEventListener("click",refresh);
refresh();
const standalone=matchMedia("(display-mode: standalone)").matches || navigator.standalone===true;
$("install-state").textContent=standalone?"Mode application détecté.":"L'installation nécessite l'ouverture du site depuis Safari.";
if ("serviceWorker" in navigator && isSecureContext) {
  navigator.serviceWorker.register("/sw.js").then(()=>state("pwa","Service worker enregistré","ok")).catch(()=>state("pwa","Échec de l'enregistrement","error"));
} else state("pwa","HTTPS requis","error");
