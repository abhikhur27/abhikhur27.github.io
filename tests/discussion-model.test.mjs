import test from 'node:test';
import assert from 'node:assert/strict';
const module=await import('../assets/discussion-model.mjs').catch(()=>null);
test('a reply belongs under its parent regardless of incoming comment order',()=>{
 assert.equal(typeof module?.threadComments,'function','thread builder is not implemented');
 const threads=module.threadComments([{id:4,parentId:3},{id:1,parentId:null},{id:3,parentId:1},{id:7,parentId:null}],'newest');
 assert.deepEqual(threads.map(t=>t.comment.id),[7,1]);assert.deepEqual(threads[1].replies.map(t=>t.comment.id),[3]);assert.equal(threads[1].replies[0].replies[0].comment.id,4);
});
test('oldest sorting changes roots while replies stay in conversational order',()=>{
 assert.equal(typeof module?.threadComments,'function','thread builder is not implemented');
 const threads=module.threadComments([{id:5,parentId:1},{id:3,parentId:1},{id:9,parentId:null},{id:1,parentId:null}],'oldest');
 assert.deepEqual(threads.map(t=>t.comment.id),[1,9]);assert.deepEqual(threads[0].replies.map(t=>t.comment.id),[3,5]);
});
test('malformed cycles and missing parents cannot recurse forever or leak orphan replies',()=>{
 assert.equal(typeof module?.threadComments,'function','thread builder is not implemented');
 const threads=module.threadComments([{id:1,parentId:2},{id:2,parentId:1},{id:3,parentId:999},{id:4,parentId:null}]);assert.deepEqual(threads.map(t=>t.comment.id),[4]);
});
