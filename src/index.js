import { authenticateUser, localLogin, localLogout } from "./local-auth.js";
import { imports, workPreferences } from "./imports.js";
import { events } from "./events.js";
export const VERSION = "0.3.2";
export const securityHeaders = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cache-Control": "no-store"
};
function json(data, status=200, additional={}) {
  return new Response(JSON.stringify(data), {status, headers: {...securityHeaders, "Content-Type":"application/json; charset=utf-8", ...additional}});
}
export async function health(env) {
  if (!env.DB) return json({version:VERSION, worker:"ok", database:"unbound"},503);
  try {
    const row = await env.DB.prepare("SELECT value FROM app_meta WHERE key = ?").bind("schema_version").first();
    if (row?.value !== "3") return json({version:VERSION, worker:"ok", database:"schema_required"},503);
    return json({version:VERSION, worker:"ok", database:"ready"});
  } catch {
    return json({version:VERSION, worker:"ok", database:"unavailable"},503);
  }
}
export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url);
    if(pathname === "/api/auth/login") return localLogin(request,env,json);
    if(pathname === "/api/auth/logout") return localLogout(request,env,json);
    if (pathname === "/api/work-preferences" || pathname === "/api/imports" || pathname === "/api/session" || pathname === "/api/events" || pathname.startsWith("/api/events/")) {
      const auth = await authenticateUser(request,env);
      if(auth.error) return json({error:auth.error},auth.status);
      if(pathname === "/api/session") return request.method==="GET"?json({authenticated:true,mode:auth.mode}):json({error:"method_not_allowed"},405);
      if(!env.DB) return json({error:"database_unavailable"},503);
      try {
        const version=await env.DB.prepare("SELECT value FROM app_meta WHERE key = ?").bind("schema_version").first();
        if(version?.value!=="3")return json({error:"migration_required"},503);
        return pathname === "/api/work-preferences" ? await workPreferences(request,env.DB,auth.owner,json) : pathname === "/api/imports" ? await imports(request,env.DB,auth.owner,json) : await events(request,env.DB,auth.owner,json);
      } catch {return json({error:"database_unavailable"},503);}
    }
    if (!["GET", "HEAD"].includes(request.method)) return json({error:"method_not_allowed"},405, {Allow:"GET, HEAD"});
    if (pathname === "/api/health") {
      const response = await health(env);
      return request.method === "HEAD" ? new Response(null, response) : response;
    }
    if (pathname.startsWith("/api/") || pathname === "/api") return json({error:"not_found"},404);
    if (!env.ASSETS) return json({error:"assets_unavailable"},503);
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    for (const [k,v] of Object.entries(securityHeaders)) headers.set(k,v);
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  }
};
