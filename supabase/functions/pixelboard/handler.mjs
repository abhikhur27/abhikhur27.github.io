import {historyGif} from './gif.mjs';
const HOST='qrqgipnjlxjrbqgzrevj.supabase.co',WEEK='2026-12-07';
const ORIGINS=new Set(['https://abhikhur.com','https://www.abhikhur.com','https://abhikhur27.github.io']);
const encoder=new TextEncoder(),hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
const same=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||!/^[a-f0-9]{64}$/.test(a)||!/^[a-f0-9]{64}$/.test(b))return false;let x=0;for(let i=0;i<64;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0;};
function canonicalIp(raw){
  if(typeof raw!=='string'||raw.length>64||raw.includes(',')||!raw)return null;
  const s=raw.trim().toLowerCase();
  if(/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(s)&&s.split('.').every(v=>Number(v)<=255))return s;
  if(s.includes(':')&&/^[a-f0-9:.]+$/.test(s)){try{return new URL(`http://[${s}]/`).hostname.slice(1,-1);}catch{return null;}}
  return null;
}
async function limitedJson(req){
  const reader=req.body?.getReader();if(!reader)throw Object.assign(Error(),{status:400});
  const chunks=[];let n=0;
  while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>8192){await reader.cancel();throw Object.assign(Error(),{status:413});}chunks.push(value);}
  const bytes=new Uint8Array(n);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  try{const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!data||Array.isArray(data)||typeof data!=='object')throw Error();return data;}catch{throw Object.assign(Error(),{status:400});}
}
export function postgrestRpc(projectUrl,serverKey,fetcher=fetch){
  if(projectUrl!==`https://${HOST}`||typeof serverKey!=='string'||!serverKey)throw Error('server_configuration');
  return async(name,args)=>{
    if(!/^portfolio_mp_[a-z_]+$/.test(name))throw Error('rpc_name');
    const response=await fetcher(`${projectUrl}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:serverKey,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(8000)});
    if(!response.ok){let code='unknown';try{const body=await response.json();if(/^[A-Z0-9]{5}$/.test(body.code))code=body.code;}catch{}console.error(JSON.stringify({component:'pixelboard',rpc:name,status:response.status,code}));throw Error('backend_unavailable');}
    return response.json();
  };
}
export function createPublicHandler({serverKey,rpc,clock=Date.now,verificationWeeks=null,publicWriteEnabled=true}){
  if(typeof serverKey!=='string'||serverKey.length<32||typeof rpc!=='function')throw Error('server_configuration');
  const signing=crypto.subtle.importKey('raw',encoder.encode(serverKey),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const mac=async(purpose,value)=>hex(await crypto.subtle.sign('HMAC',await signing,encoder.encode(`${purpose}:${value}`)));
  const digest=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));
  async function capability(raw){
    if(typeof raw!=='string'||raw.length>180)return null;
    const p=raw.split('.'),stamp=Number(p[1]),now=clock();
    if(p.length!==3||!/^[a-f0-9]{32}$/.test(p[0])||!/^\d{13,16}$/.test(p[1])||!Number.isSafeInteger(stamp)||stamp>now||stamp<=now-30*86400000)return null;
    return same(p[2],await mac('pixelboard-capability-v1',`${p[0]}.${p[1]}`))?{token:raw,nonce:p[0]}:null;
  }
  async function mint(){const nonce=hex(crypto.getRandomValues(new Uint8Array(16))),payload=`${nonce}.${clock()}`;return {token:`${payload}.${await mac('pixelboard-capability-v1',payload)}`,nonce};}
  return async req=>{
    const origin=req.headers.get('origin');
    const headers={'Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...(ORIGINS.has(origin)?{'Access-Control-Allow-Origin':origin}:{})};
    const json=(status,data,extra={})=>Response.json(data,{status,headers:{...headers,...extra}});
    if(origin&&!ORIGINS.has(origin))return json(403,{error:'origin_not_allowed'});
    const url=new URL(req.url);if(url.hostname!==HOST)return json(403,{error:'host_not_allowed'});if(url.search)return json(400,{error:'query_not_allowed'});
    const prefix=['/functions/v1/pixelboard','/pixelboard'].find(p=>url.pathname===p||url.pathname.startsWith(p+'/'));if(!prefix)return json(404,{error:'not_found'});
    let route=url.pathname.slice(prefix.length)||'/state',week=WEEK,discussionOnly=false;
    if(route.startsWith('/discussion/')){
      const match=route.match(/^\/discussion\/(\d{4}-\d{2}-\d{2})\/(session|state|comments|reactions)$/);
      if(!match)return json(404,{error:'not_found'});
      const date=new Date(match[1]+'T00:00:00Z');
      if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==match[1])return json(404,{error:'not_found'});
      week=match[1];route='/'+match[2];discussionOnly=true;
    }
    if(route.startsWith('/verification/')){const match=route.match(/^\/verification\/(race|discussion|frozen)\/(session|state|pixels|comments|reactions|archive\.gif)$/);if(!verificationWeeks||!match||!verificationWeeks[match[1]])return json(404,{error:'not_found'});week=verificationWeeks[match[1]];route='/'+match[2];}
    if(!['/session','/state','/pixels','/comments','/reactions','/archive.gif','/health'].includes(route))return json(404,{error:'not_found'});
    if(req.method==='POST'&&week===WEEK&&!publicWriteEnabled)return json(503,{error:'launch_pending'});
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'content-type,x-pixelboard-capability','Access-Control-Expose-Headers':'Retry-After','Access-Control-Max-Age':'600'}});
    if(!['GET','POST'].includes(req.method))return json(405,{error:'method_not_allowed'});
    try{
      // This deployment supports only the verified default hosted Cloudflare path.
      // X-Forwarded-For / X-Real-IP are NEVER fallback client identities. Missing,
      // malformed or duplicate CF addresses fail closed. No address is logged.
      const ip=canonicalIp(req.headers.get('cf-connecting-ip'));
      if(!ip||!req.headers.get('cf-ray'))return json(503,{error:'trusted_client_address_unavailable'});
      if(req.method==='GET'&&route==='/health')return json(200,{ok:true,service:'pixelboard',transport:'verified_default_cloudflare_path',version:1});
      let who=await capability(req.headers.get('x-pixelboard-capability'));
      const network=await mac('pixelboard-network-v1',`${week}:${ip}`);
      if(req.method==='GET'&&route==='/session'){
        if(!who)who=await mint();const browser=await mac('pixelboard-browser-v1',who.nonce);
        const rate=await rpc('portfolio_mp_rate',{p_week:week,p_network:network,p_browser:browser});return json(200,{capability:who.token,rate,public:true});
      }
      if(req.method==='GET'&&route==='/state'){
        let data=await rpc('portfolio_mp_snapshot',{p_week:week});if(!data)return json(404,{error:'unknown_week'});
        if(discussionOnly)return json(200,{week,discussion:{comments:data.comments,reactions:{love:0,insight:0,curious:0,...data.reactions},moderation:'automatic_with_review'}});
        if(data.closed&&!data.archiveReady){
          const history=await rpc('portfolio_mp_history',{p_week:week});if(!Array.isArray(history.events)||history.events.length!==history.eventCount||history.eventCount>50000)throw Error('invalid_history');
          const gif=historyGif(history.events,32,['#ecece6','#111110']);
          const frozen=await rpc('portfolio_mp_freeze',{p_week:week,p_gif:gif.toString('base64'),p_sha:await digest(gif),p_count:history.eventCount,p_revision:history.revision});if(!frozen.ok)throw Error('archive_unavailable');
          data=await rpc('portfolio_mp_snapshot',{p_week:week});
        }
        const pixels=Array(1024).fill(0);for(const c of data.cells)pixels[c.y*32+c.x]=c.color;
        return json(200,{board:{week,width:32,height:32,palette:['#ecece6','#111110'],pixels,eventCount:data.eventCount,revision:data.revision,frozen:data.closed,endsAt:data.endsAt,archiveReady:data.archiveReady,staged:false},discussion:{comments:data.comments,reactions:{love:0,insight:0,curious:0,...data.reactions},moderation:'automatic_with_review'}});
      }
      if(req.method==='GET'&&route==='/archive.gif'){
        const data=await rpc('portfolio_mp_archive',{p_week:week});if(!data)return json(404,{error:'archive_not_ready'});
        const raw=Uint8Array.from(atob(data.gif),c=>c.charCodeAt(0));return new Response(raw,{headers:{...headers,'Content-Type':'image/gif','Cache-Control':'public, max-age=31536000, immutable','ETag':`"${data.sha256}"`}});
      }
      if(req.method!=='POST'||!['/pixels','/comments','/reactions'].includes(route))return json(405,{error:'method_not_allowed'});
      if(!ORIGINS.has(origin)||!who)return json(403,{error:'origin_or_capability_invalid'});
      if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return json(415,{error:'json_required'});
      const {requestId,...data}=await limitedJson(req);if(typeof requestId!=='string'||!/^[A-Za-z0-9_-]{1,64}$/.test(requestId))return json(400,{error:'invalid_request'});
      const browser=await mac('pixelboard-browser-v1',who.nonce),kind={'/pixels':'pixel','/comments':'comment','/reactions':'reaction'}[route];
      const result=await rpc('portfolio_mp_action',{p_week:week,p_kind:kind,p_network:network,p_browser:browser,p_request:requestId,p_data:data});
      const status=!result.error?200:result.error==='rate_limit'?429:['week_closed','week_capacity','idempotency_conflict'].includes(result.error)?409:400;
      return json(status,result,status===429?{'Retry-After':String(result.retryAfter||60),'Access-Control-Expose-Headers':'Retry-After'}:{});
    }catch(error){return json(error.status||503,{error:error.status===413?'body_too_large':error.status===400?'invalid_request':'temporarily_unavailable'});}
  };
}
