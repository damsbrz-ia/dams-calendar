// Access tokens must be validated explicitly because static assets routing
// does not propagate ctx.access to the user Worker.
const decoder = new TextDecoder();
const encoder = new TextEncoder();
const cache = new Map();
const b64 = (s) => {
  if(typeof s!=="string" || !/^[A-Za-z0-9_-]+$/.test(s)) throw Error("encoding");
  return Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
};
export function configured(env) {
  return typeof env.TEAM_DOMAIN==="string" && /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.TEAM_DOMAIN)
    && typeof env.POLICY_AUD==="string" && /^[A-Za-z0-9_-]{16,256}$/.test(env.POLICY_AUD)
    && typeof env.OWNER_EMAIL==="string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.OWNER_EMAIL);
}
async function keyFor(issuer,kid,fetcher,now) {
  let entry=cache.get(issuer);
  if(!entry || entry.until<now || !entry.keys.some(k=>k.kid===kid)) {
    const r=await fetcher(issuer+"/cdn-cgi/access/certs",{redirect:"error",signal:AbortSignal.timeout(5000)});
    if(!r.ok) throw Error("keys");
    const jwks=await r.json();
    if(!Array.isArray(jwks.keys) || jwks.keys.length>30) throw Error("keys");
    if(cache.size>=8) cache.clear();
    entry={keys:jwks.keys,until:now+300};cache.set(issuer,entry);
  }
  const jwk=entry.keys.find(k=>k.kid===kid && k.kty==="RSA" && (!k.alg||k.alg==="RS256") && (!k.use||k.use==="sig"));
  if(!jwk) throw Error("key");
  return crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
}
export async function authenticate(request,env,{fetcher=fetch,now=Math.floor(Date.now()/1000)}={}) {
  if(!configured(env)) return {error:"auth_configuration_required",status:503};
  try {
    const token=request.headers.get("cf-access-jwt-assertion");
    if(!token || token.length>16000) throw Error("token");
    const parts=token.split(".");
    if(parts.length!==3) throw Error("token");
    const header=JSON.parse(decoder.decode(b64(parts[0])));
    const data=JSON.parse(decoder.decode(b64(parts[1])));
    if(header.alg!=="RS256" || typeof header.kid!=="string" || !header.kid || header.kid.length>256) throw Error("header");
    if(data.iss!==env.TEAM_DOMAIN || !Array.isArray(data.aud) || !data.aud.includes(env.POLICY_AUD)
       || !Number.isSafeInteger(data.exp) || data.exp<=now || (data.nbf!==undefined&&(!Number.isSafeInteger(data.nbf)||data.nbf>now))
       || data.type!=="app" || typeof data.email!=="string" || data.email.toLowerCase()!==env.OWNER_EMAIL.toLowerCase()
       || typeof data.sub!=="string" || !data.sub || data.sub.length>256) throw Error("claims");
    const key=await keyFor(env.TEAM_DOMAIN,header.kid,fetcher,now);
    if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,b64(parts[2]),encoder.encode(parts[0]+"."+parts[1]))) throw Error("signature");
    return {owner:data.sub};
  } catch {return {error:"authentication_required",status:403};}
}
