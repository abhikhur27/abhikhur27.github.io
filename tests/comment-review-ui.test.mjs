import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mountReview} from '../blog/review/review.mjs';
function page() {
  const elements=new Map();
  const document={getElementById(id){
    if(!elements.has(id))elements.set(id,{textContent:'',hidden:false,disabled:false,focus(){},listeners:{},addEventListener(type,fn){this.listeners[type]=fn;},set innerHTML(_){throw Error('unsafe HTML injection');}});
    return elements.get(id);
  }};
  const history={replaceState(_a,_b,value){this.path=value;}};
  const requests=[];
  const fetcher=async(_url,options)=>{
    const data=JSON.parse(options.body);requests.push(data);
    return Response.json({ok:true,comment:{id:100,name:'<script>name</script>',body:'<img onerror=bad()>',week:'2026-12-14',parentId:80,moderation:data.decision==='approve'?'approved':data.decision==='deny'?'hidden':'pending'}});
  };
  return {elements,document,history,requests,fetcher,location:{hash:'#token=private-test&action=approve',pathname:'/blog/review/'}};
}
test('opening an approve alert only inspects, strips the token and renders text safely',async()=>{
  const p=page();await mountReview(p);
  assert.deepEqual(p.requests,[{token:'private-test'}]);
  assert.equal(p.history.path,'/blog/review/');
  assert.equal(p.elements.get('body').textContent,'<img onerror=bad()>');
  assert.equal(p.elements.get('actions').hidden,false);
});
test('only an explicit button click approves or hides and shows the result',async()=>{
  for(const [button,expected] of [['approve','Approved. This comment is public.'],['deny','Denied. This comment is hidden, not deleted.']]) {
    const p=page();await mountReview(p);
    await p.elements.get(button).listeners.click();
    assert.deepEqual(p.requests[1],{token:'private-test',decision:button});
    assert.equal(p.elements.get('status').textContent,expected);
    assert.equal(p.elements.get('actions').hidden,true);
  }
});
test('without a private link the page sends no request',async()=>{
  const p=page();p.location.hash='';await mountReview(p);
  assert.deepEqual(p.requests,[]);
  assert.equal(p.elements.get('approve').disabled,true);
});
