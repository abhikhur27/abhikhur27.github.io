import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../functions/newsletter/handler.mjs';
const origin='https://abhikhur.com';
function setup(){const calls=[];const handler=createHandler({projectUrl:'https://example.supabase.co',secretKey:'server-only',publishableKey:'public',fetcher:async(url,request)=>{calls.push({url,...JSON.parse(request.body)});return Response.json({ok:true});}});return {handler,calls};}
test('untrusted origins and missing consent never reach the subscriber store',async()=>{
  const {handler,calls}=setup();
  for(const headers of [{origin:'https://evil.example',apikey:'public'},{origin,apikey:'wrong'}]) {
    assert.equal((await handler(new Request('https://example/newsletter',{method:'POST',headers:{...headers,'content-type':'application/json'},body:'{}'}))).status,403);
  }
  const r=await handler(new Request('https://example/newsletter',{method:'POST',headers:{origin,apikey:'public','content-type':'application/json'},body:JSON.stringify({action:'subscribe',email:'x@example.com'})}));
  assert.notEqual(r.status,200);assert.equal(calls.length,0);
});
test('signup returns no address or secret; sends only private RPC payload',async()=>{
  const {handler,calls}=setup();const r=await handler(new Request('https://example/newsletter',{method:'POST',headers:{origin,apikey:'public','content-type':'application/json'},body:JSON.stringify({action:'subscribe',email:'x@example.com',consent:true})}));
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true});
  assert.equal(calls[0].p_data.email,'x@example.com');assert.match(calls[0].p_data.confirm_hash,/^[a-f0-9]{64}$/);assert.equal(calls[0].p_action,'subscribe');
});
test('mail scanners GET does not unsubscribe; explicit one-click POST does',async()=>{
  const {handler,calls}=setup();const token='00000000-0000-0000-0000-000000000001.'+'a'.repeat(64);
  assert.equal((await handler(new Request('https://example/newsletter?token='+token))).status,200);assert.equal(calls.length,0);
  const r=await handler(new Request('https://example/newsletter?token='+token,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:'List-Unsubscribe=One-Click'}));
  assert.equal(r.status,200);assert.equal(calls[0].p_action,'unsubscribe');assert.equal(calls[0].p_data.id,'00000000-0000-0000-0000-000000000001');
});
test('oversized bodies fail before private RPC',async()=>{
  const {handler,calls}=setup();const r=await handler(new Request('https://example/newsletter',{method:'POST',headers:{origin,apikey:'public','content-type':'application/json'},body:' '.repeat(3000)}));assert.equal(r.status,413);assert.equal(calls.length,0);
});
test('public callers cannot claim outbox or send issues',async()=>{
  const {handler,calls}=setup();const r=await handler(new Request('https://example/newsletter',{method:'POST',headers:{origin,apikey:'public','content-type':'application/json'},body:JSON.stringify({action:'claim'})}));assert.equal(r.status,400);assert.equal(calls.length,0);
});
