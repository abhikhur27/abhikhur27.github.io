import test from 'node:test';
import assert from 'node:assert/strict';
import {createPublicHandler} from '../functions/pixelboard/handler.mjs';
const base='https://qrqgipnjlxjrbqgzrevj.supabase.co/functions/v1/pixelboard';
const origin='https://abhikhur.com',key='test-secret-not-a-real-server-key-123456789';
const headers={Origin:origin,'CF-Connecting-IP':'198.51.100.9','CF-Ray':'1234567890abcdef-DFW'};
const rate={remaining:10,limit:10,windowSeconds:60};
test('cross-origin browser receives only an anonymous capability and can mutate without cookies',async()=>{
  const calls=[];
  const handler=createPublicHandler({serverKey:key,rpc:async(name,data)=>{calls.push({name,data});return name==='portfolio_mp_rate'?rate:{ok:true,eventId:1,remaining:9};}});
  const session=await handler(new Request(base+'/session',{headers}));
  assert.equal(session.status,200);assert.equal(session.headers.get('access-control-allow-origin'),origin);assert.equal(session.headers.get('vary'),'Origin');
  assert.equal(session.headers.get('set-cookie'),null);const body=await session.json();assert.match(body.capability,/^[a-f0-9]{32}\.\d+\.[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(body).includes(key),false);
  const result=await handler(new Request(base+'/pixels',{method:'POST',headers:{...headers,'content-type':'application/json','x-pixelboard-capability':body.capability},body:JSON.stringify({requestId:'public-cap',x:0,y:0,color:1})}));
  assert.equal(result.status,200);assert.equal((await result.json()).remaining,9);
  assert.match(calls.at(-1).data.p_network,/^[a-f0-9]{64}$/);assert.equal(JSON.stringify(calls).includes('198.51.100.9'),false);
});
test('missing/malformed trusted address, forged capability, origin, route and body failures deny normally',async()=>{
  const handler=createPublicHandler({serverKey:key,rpc:async()=>rate});
  const missing=await handler(new Request(base+'/session',{headers:{Origin:origin,'X-Forwarded-For':'198.51.100.9'}}));assert.equal(missing.status,503);
  const malformed=await handler(new Request(base+'/session',{headers:{...headers,'CF-Connecting-IP':'198.51.100.9, 203.0.113.1'}}));assert.equal(malformed.status,503);
  const evil=await handler(new Request(base+'/session',{headers:{...headers,Origin:'https://evil.example'}}));assert.equal(evil.status,403);
  const forged=await handler(new Request(base+'/pixels',{method:'POST',headers:{...headers,'content-type':'application/json','x-pixelboard-capability':'é'.repeat(64)},body:'{}'}));assert.equal(forged.status,403);
  assert.equal((await handler(new Request(base+'/../unrelated',{headers}))).status,404);
  assert.equal((await handler(new Request(base+'/session?x=1',{headers}))).status,400);
});
