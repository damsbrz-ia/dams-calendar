export const VERSION = "0.1.0";
export const securityHeaders = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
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
    if (row?.value !== "1") return json({version:VERSION, worker:"ok", database:"schema_required"},503);
    return json({version:VERSION, worker:"ok", database:"ready"});
  } catch {
    return json({version:VERSION, worker:"ok", database:"unavailable"},503);
  }
}
export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url);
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
