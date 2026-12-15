const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g),n=>parseInt(n,16));
const origins=new Set(['https://abhikhur.com','https://www.abhikhur.com']);
const ttl=7*86400;
async function readJSON(req) {
  const reader=req.body?.getReader(); if(!reader)throw Error('json');
  let length=0; const chunks=[];
  while(true) {const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>4096){await reader.cancel();throw Error('large');}chunks.push(value);}
  const all=new Uint8Array(length);let at=0;for(const c of chunks){all.set(c,at);at+=c.length;}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));
}
export function createHandler({projectUrl,secretKey,fetcher=fetch,now=Date.now}) {
  const signingKey=crypto.subtle.importKey('raw',encoder.encode('portfolio-comment-review-v1:'+secretKey),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
  async function rpc(name,data) {
    const r=await fetcher(`${projectUrl}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:secretKey,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw Error('upstream');return r.json();
  }
  async function mint(comment) {
    const unsigned=`v1.${comment.id}.${comment.fingerprint}.${Math.floor(now()/1000)+ttl}`;
    return unsigned+'.'+hex(await crypto.subtle.sign('HMAC',await signingKey,encoder.encode(unsigned)));
  }
  async function verify(token) {
    if(typeof token!=='string'||!/^v1\.[1-9]\d{0,14}\.[a-f0-9]{64}\.[0-9]{10}\.[a-f0-9]{64}$/.test(token))return null;
    const [version,id,fingerprint,expiry,signature]=token.split('.');
    const seconds=Math.floor(now()/1000);
    if(+expiry<=seconds||+expiry>seconds+ttl+60)return null;
    if(!await crypto.subtle.verify('HMAC',await signingKey,unhex(signature),encoder.encode([version,id,fingerprint,expiry].join('.'))))return null;
    return {id:Number(id),fingerprint};
  }
  return async req=>{
    const origin=req.headers.get('origin');
    const headers={'Content-Type':'application/json','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Vary':'Origin',...(origins.has(origin)?{'Access-Control-Allow-Origin':origin}:{})};
    const json=(status,body)=>new Response(JSON.stringify(body),{status,headers});
    const path=new URL(req.url).pathname.split('/comment-review/').at(-1);
    if(origin&&!origins.has(origin))return json(403,{error:'origin'});
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type','Access-Control-Max-Age':'600'}});
    if(req.method!=='POST')return json(405,{error:'method'});
    if(!['worker/pending','inspect','decide'].includes(path))return json(404,{error:'route'});
    if(path!=='worker/pending'&&!origins.has(origin))return json(403,{error:'origin'});
    if(!(req.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))return json(415,{error:'json_required'});
    let data;try {data=await readJSON(req);}catch(e){return json(e.message==='large'?413:400,{error:'invalid_request'});}
    if(!data||typeof data!=='object'||Array.isArray(data))return json(400,{error:'invalid_request'});
    try {
      if(path==='worker/pending') {
        const proof=req.headers.get('x-newsletter-worker');
        if(!proof||!/^([a-f0-9]{64})$/.test(proof))return json(401,{error:'worker_required'});
        const auth=await rpc('portfolio_newsletter_worker',{p_key:hex(await crypto.subtle.digest('SHA-256',encoder.encode(proof))),p_action:'status',p_data:{}});
        if(auth.error||auth.ok!==true)return json(403,{error:'worker_rejected'});
        const pending=await rpc('portfolio_mp_review_pending',{});
        if(!Array.isArray(pending))throw Error('upstream');
        const comments=await Promise.all(pending.map(async comment=>{
          const token=await mint(comment);
          const link=action=>'https://abhikhur.com/blog/review/#'+new URLSearchParams({token,action}).toString();
          return {...comment,approveUrl:link('approve'),denyUrl:link('deny')};
        }));
        return json(200,{ok:true,comments});
      }
      const signed=await verify(data.token);
      if(!signed)return json(403,{error:'invalid_or_expired_link'});
      const decision=path==='inspect'?'inspect':data.decision;
      if(!['inspect','approve','deny'].includes(decision)||(path==='decide'&&decision==='inspect'))return json(400,{error:'decision'});
      const result=await rpc('portfolio_mp_review_resolve',{p_id:signed.id,p_fingerprint:signed.fingerprint,p_decision:decision});
      if(result.error)return json(result.error==='missing'?404:409,{error:result.error});
      return json(200,result);
    } catch {return json(503,{error:'review_temporarily_unavailable'});}
  };
}
