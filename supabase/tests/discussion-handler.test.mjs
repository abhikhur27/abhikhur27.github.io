import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createPublicHandler} from '../functions/pixelboard/handler.mjs';
globalThis.crypto??=webcrypto;
const host='https://qrqgipnjlxjrbqgzrevj.supabase.co/functions/v1/pixelboard';
const origin='https://abhikhur.com';
const headers={origin,'cf-connecting-ip':'192.0.2.14','cf-ray':'dummy-local-ray'};
function setup(){
 const calls=[];
 const rpc=async(name,args)=>{calls.push({name,args});if(name==='portfolio_mp_snapshot')return args.p_week==='2026-12-14'?{comments:[{id:5,parentId:null,name:'Reader',body:'A question',createdAt:1},{id:6,parentId:5,name:'Another reader',body:'A reply',createdAt:2}],reactions:{love:2},closed:false}:null;
 if(name==='portfolio_mp_rate')return {remaining:10};
 if(name==='portfolio_mp_action')return {ok:true,commentId:7,parentId:5,moderation:'approved'};throw Error('Unexpected RPC');};
 return {calls,handler:createPublicHandler({serverKey:'local-dummy-key-not-a-real-secret-value',rpc,clock:()=>1797250000000})};
}
test('a dated discussion returns replies without loading or freezing a pixel archive',async()=>{
 const {handler,calls}=setup();const r=await handler(new Request(host+'/discussion/2026-12-14/state',{headers}));
 assert.equal(r.status,200);const data=await r.json();assert.equal(data.week,'2026-12-14');assert.equal(data.discussion.comments[1].parentId,5);assert.equal(data.board,undefined);assert.deepEqual(calls.map(c=>c.name),['portfolio_mp_snapshot']);
});
test('reply requests keep the chosen parent and the same idempotency ID at the database boundary',async()=>{
 const {handler,calls}=setup();const s=await handler(new Request(host+'/discussion/2026-12-14/session',{headers}));assert.equal(s.status,200);const session=await s.json();
 const r=await handler(new Request(host+'/discussion/2026-12-14/comments',{method:'POST',headers:{...headers,'content-type':'application/json','x-pixelboard-capability':session.capability},body:JSON.stringify({requestId:'same-reply-1',name:'Reader',body:'A follow-up',parentId:5})}));
 assert.equal(r.status,200);assert.equal((await r.json()).parentId,5);
 const call=calls.find(c=>c.name==='portfolio_mp_action');assert.equal(call.args.p_week,'2026-12-14');assert.equal(call.args.p_request,'same-reply-1');assert.deepEqual(call.args.p_data,{name:'Reader',body:'A follow-up',parentId:5});
});
test('the discussion namespace does not open a second pixel-painting or archive endpoint',async()=>{
 const {handler,calls}=setup();for(const route of ['pixels','archive.gif','2026-99-99/state']){
 const path=route.includes('/')?route:'2026-12-14/'+route;
 assert.equal((await handler(new Request(host+'/discussion/'+path,{headers}))).status,404);
 }assert.equal(calls.length,0);
});
test('a nonexistent dated issue remains unavailable instead of borrowing another issue discussion',async()=>{
 const {handler}=setup();const r=await handler(new Request(host+'/discussion/2026-12-15/state',{headers}));assert.equal(r.status,404);assert.equal((await r.json()).error,'unknown_week');
});
