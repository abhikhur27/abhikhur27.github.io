import {normalizeSignup} from '../../../newsletter-core.mjs';
const origins=new Set(['https://abhikhur.com','https://www.abhikhur.com','https://abhikhur27.github.io','http://127.0.0.1:8765','http://localhost:8765']);
const enc=new TextEncoder();
const hex=buffer=>Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
const hash=async text=>hex(await crypto.subtle.digest('SHA-256',enc.encode(text)));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
async function limited(req,max) {
  const reader=req.body?.getReader();if(!reader)return '';
  const chunks=[];let total=0;
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>max){await reader.cancel();throw Error('too_large');}chunks.push(value);}
  const all=new Uint8Array(total);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length;}
  return new TextDecoder('utf-8',{fatal:true}).decode(all);
}
export function createHandler({projectUrl,secretKey,publishableKey,fetcher=fetch}) {
  async function rpc(name,data){
    const r=await fetcher(`${projectUrl}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:secretKey,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw Error('upstream');return r.json();
  }
  return async req=>{
    const origin=req.headers.get('origin'),url=new URL(req.url);
    const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Vary':'Origin',...(origins.has(origin)?{'Access-Control-Allow-Origin':origin}:{})};
    const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json'}});
    const token=url.searchParams.get('token');
    if(origin&&!origins.has(origin)&&!token)return json(403,{error:'origin'});
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'apikey, content-type','Access-Control-Max-Age':'600'}});
    if(req.method==='GET') {
      if(token&&/^[0-9a-f-]{36}\.[0-9a-f]{64}$/.test(token))return new Response('<!doctype html><meta name="viewport" content="width=device-width"><meta name="referrer" content="no-referrer"><title>Unsubscribe</title><h1>Unsubscribe from Abhi’s notes</h1><form method="post"><button name="List-Unsubscribe" value="One-Click">Unsubscribe me</button></form>',{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'"}});
      return json(200,{ok:true,service:'newsletter'});
    }
    if(req.method!=='POST')return json(405,{error:'method'});
    try {
      let action,data;
      if(token) {
        if(!/^[0-9a-f-]{36}\.[0-9a-f]{64}$/.test(token))return json(400,{error:'invalid_link'});
        const body=await limited(req,256);
        if(new URLSearchParams(body).get('List-Unsubscribe')!=='One-Click')return json(400,{error:'invalid_request'});
        action='unsubscribe';data={token};
      } else {
        const workerToken=req.headers.get('x-newsletter-worker');
        if(!workerToken&&(!origins.has(origin)||req.headers.get('apikey')!==publishableKey))return json(403,{error:'authorization'});
        if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return json(415,{error:'json_required'});
        data=JSON.parse(await limited(req,workerToken?120000:2048));
        if(!data||Array.isArray(data))return json(400,{error:'invalid_request'});
        if(workerToken) {
          if(!/^[0-9a-f]{64}$/.test(workerToken)||!['status','issue','claim','preflight','ack'].includes(data.action))return json(403,{error:'authorization'});
          if(data.action==='issue' && (typeof data.body!=='string'||data.body.length>80000||typeof data.subject!=='string'||data.subject.length>500||/[\r\n]/.test(data.subject)||!/^\d{4}-\d{2}-\d{2}$/.test(data.id)||!Number.isFinite(Date.parse(data.cutoff))))return json(400,{error:'invalid_issue'});
          const result=await rpc('portfolio_newsletter_worker',{p_key:await hash(workerToken),p_action:data.action,p_data:data});
          return json(result.error?403:200,result);
        }
        action=data.action;
      }
      let payload;
      if(action==='subscribe') {
        const {action:_,...signup}=data;const email=normalizeSignup(signup);
        const network=(req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]||'unknown').slice(0,128);
        const hmac=await crypto.subtle.importKey('raw',enc.encode(secretKey),{name:'HMAC',hash:'SHA-256'},false,['sign']);
        const networkHash=hex(await crypto.subtle.sign('HMAC',hmac,enc.encode(new Date().toISOString().slice(0,10)+':'+network)));
        const c=random(),u=random();
        payload={email,id:crypto.randomUUID(),network:networkHash,confirm_token:c,confirm_hash:await hash(c),unsubscribe_token:u,unsubscribe_hash:await hash(u)};
      } else if(['confirm','unsubscribe'].includes(action)) {
        if(Object.keys(data).some(k=>!['action','token'].includes(k))||typeof data.token!=='string'||!/^[0-9a-f-]{36}\.[0-9a-f]{64}$/.test(data.token))return json(400,{error:'invalid_link'});
        const [id,t]=data.token.split('.');payload={id,hash:await hash(t)};
      } else return json(400,{error:'invalid_action'});
      const result=await rpc('portfolio_newsletter',{p_action:action,p_data:payload});
      return json(result.error?(result.error==='rate_limit'?429:400):200,result);
    } catch(error) {return json(error.message==='too_large'?413:503,{error:'temporarily_unavailable'});}
  };
}
