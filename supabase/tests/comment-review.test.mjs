import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../functions/comment-review/handler.mjs';

const now = 1800000000000;
const proof = 'a'.repeat(64);
const fingerprint = 'b'.repeat(64);
const origin = 'https://abhikhur.com';
function setup(clock=()=>now) {
  const calls=[];
  const comment={id:100,week:'2026-12-14',name:'Abhi',body:'<img src=x onerror=alert(1)>',parentId:80,reason:'rules_v2:reserved_name',createdAt:'2026-12-15T06:37:00Z',fingerprint,moderation:'pending'};
  const handler=createHandler({projectUrl:'https://example.supabase.co',secretKey:'test-secret-only',now:clock,fetcher:async(url,options)=>{
    const args=JSON.parse(options.body); calls.push({name:url.split('/').at(-1),args});
    if(url.endsWith('/portfolio_newsletter_worker')) return Response.json(args.p_key==='ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb'?{ok:true}:{error:'unauthorized'});
    if(url.endsWith('/portfolio_mp_review_pending')) return Response.json([comment]);
    if(url.endsWith('/portfolio_mp_review_resolve')) return Response.json({ok:true,comment:{...comment,moderation:args.p_decision==='inspect'?'pending':args.p_decision==='approve'?'approved':'hidden'}});
    throw Error('unexpected_rpc');
  }});
  const post=(path,data,headers={})=>handler(new Request('https://example.supabase.co/functions/v1/comment-review/'+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,...headers},body:JSON.stringify(data)}));
  return {handler,calls,post};
}
async function issued(s) {
  const r=await s.post('worker/pending',{}, {'x-newsletter-worker':proof});
  assert.equal(r.status,200);
  const {comments}=await r.json();
  const link=new URL(comments[0].approveUrl);
  assert.equal(link.origin,origin);
  assert.equal(link.search,'');
  return {token:new URLSearchParams(link.hash.slice(1)).get('token'),comments};
}
test('GET, query-string tokens and unknown routes never mutate a comment',async()=>{
  const s=setup();
  for(const path of ['decide?token=anything&decision=approve','review','worker/pending']) {
    assert.equal((await s.handler(new Request('https://example.supabase.co/functions/v1/comment-review/'+path))).status,405);
  }
  assert.deepEqual(s.calls,[]);
});
test('worker must authenticate before pending comments or review links are disclosed',async()=>{
  const s=setup();
  assert.equal((await s.post('worker/pending',{})).status,401);
  assert.equal((await s.post('worker/pending',{}, {'x-newsletter-worker':'c'.repeat(64)})).status,403);
  assert.equal(s.calls.some(c=>c.name==='portfolio_mp_review_pending'),false);
});
test('issued capability is fragment-only and inspect does not approve',async()=>{
  const s=setup(),{token,comments}=await issued(s);
  assert.equal(comments[0].denyUrl.includes('action=deny'),true);
  const r=await s.post('inspect',{token});
  assert.equal(r.status,200);
  assert.equal((await r.json()).comment.moderation,'pending');
  assert.deepEqual(s.calls.at(-1),{name:'portfolio_mp_review_resolve',args:{p_id:100,p_fingerprint:fingerprint,p_decision:'inspect'}});
});
test('approve and deny are explicit POST decisions, bound to the signed comment',async()=>{
  const s=setup(),{token}=await issued(s);
  for(const decision of ['approve','deny']) {
    const r=await s.post('decide',{token,decision,id:999});
    assert.equal(r.status,200);
    assert.deepEqual(s.calls.at(-1).args,{p_id:100,p_fingerprint:fingerprint,p_decision:decision});
  }
  assert.equal((await s.post('decide',{token,decision:'delete'})).status,400);
});
test('forged, expired and malformed capabilities cannot reach review RPC',async()=>{
  const s=setup(),{token}=await issued(s); const before=s.calls.length;
  for(const bad of ['',token.replace('100.','101.'),token.slice(0,-1)+(token.endsWith('0')?'1':'0'),'v1.100.'+fingerprint+'.1.'+'0'.repeat(64)]) {
    assert.equal((await s.post('decide',{token:bad,decision:'approve'})).status,403);
  }
  assert.equal(s.calls.length,before);
});
test('a correctly signed capability stops working after seven days',async()=>{
  let clock=now;const s=setup(()=>clock),{token}=await issued(s);
  assert.equal((await s.post('inspect',{token})).status,200);
  const before=s.calls.length;clock+=7*86400*1000;
  assert.equal((await s.post('decide',{token,decision:'approve'})).status,403);
  assert.equal(s.calls.length,before);
});
test('cross-origin, absent-origin, oversized and non-JSON decisions fail closed',async()=>{
  const s=setup(),{token}=await issued(s);
  assert.equal((await s.post('decide',{token,decision:'approve'},{Origin:'https://evil.example'})).status,403);
  assert.equal((await s.handler(new Request('https://example.supabase.co/functions/v1/comment-review/decide',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,decision:'approve'})}))).status,403);
  assert.equal((await s.post('decide',{token:'x'.repeat(5000),decision:'approve'})).status,413);
  assert.equal((await s.post('decide',{token,decision:'approve'},{'Content-Type':'text/plain'})).status,415);
});
test('responses are not cacheable and upstream errors do not disclose private details',async()=>{
  const s=setup(),{token}=await issued(s);
  const r=await s.post('inspect',{token});
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.equal(r.headers.get('access-control-allow-origin'),origin);
  const broken=createHandler({projectUrl:'https://example.supabase.co',secretKey:'test-secret-only',now:()=>now,fetcher:async()=>{throw Error('SECRET PRIVATE COMMENT');}});
  const response=await broken(new Request('https://example.supabase.co/functions/v1/comment-review/inspect',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token})}));
  assert.equal(response.status,503);
  assert.equal((await response.text()).includes('SECRET'),false);
});
