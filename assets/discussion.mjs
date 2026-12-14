import {threadComments} from './discussion-model.mjs';
const ENDPOINT='https://qrqgipnjlxjrbqgzrevj.supabase.co/functions/v1/pixelboard';
const make=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
const storage={get(key){try{return localStorage.getItem(key);}catch{return null;}},set(key,value){try{localStorage.setItem(key,value);}catch{}},remove(key){try{localStorage.removeItem(key);}catch{}}};
const positive=value=>Number.isSafeInteger(value)&&value>0;

export function mountDiscussion(root){
 const week=root.dataset.discussionWeek;if(!/^\d{4}-\d{2}-\d{2}$/.test(week||''))return;
 const local=['127.0.0.1','localhost'].includes(location.hostname);
 const base=root.dataset.endpoint||`${ENDPOINT}/discussion/${week}`;
 const parsed=new URL(base,location.href);
 if(!(parsed.origin===new URL(ENDPOINT).origin&&parsed.pathname===`/functions/v1/pixelboard/discussion/${week}`)&&!(local&&parsed.origin===location.origin))return;
 const draftKey=`abhikhur.discussion.draft.v1.${week}`,nameKey='abhikhur.discussion.name.v1',capKey='abhikhur.pixelboard.capability.v1';
 let capability=local?'':storage.get(capKey)||'',shown=null,latest=null,signature='',parentId=null,limit=10,busy=false,attempt=null;
 const collapsed=new Set();
 root.classList.add('discussion-widget');
 root.innerHTML=`<h2>Comments</h2><div class="d-reactions" aria-label="React to this issue"><button type="button" data-reaction="love" aria-pressed="false">Loved it <span>0</span></button><button type="button" data-reaction="insight" aria-pressed="false">Made me think <span>0</span></button><button type="button" data-reaction="curious" aria-pressed="false">Tell me more <span>0</span></button></div><form class="d-form"><p class="d-target" hidden></p><label>Your name (optional)<input name="name" maxlength="40" autocomplete="nickname" placeholder="Anonymous"></label><label>Your comment<textarea name="body" required maxlength="1000" rows="4" placeholder="A thought, a criticism, a question…"></textarea></label><div class="d-compose-controls"><span class="d-length" aria-live="off">0 of 1000</span><button type="button" class="d-cancel" hidden>Cancel reply</button><button type="button" class="d-discard" hidden>Discard draft</button><button type="submit">Post comment</button></div></form><p class="d-status" role="status" aria-live="polite"></p><div class="d-controls"><label>Thread order<select><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label><button type="button" class="d-refresh">Refresh</button><button type="button" class="d-updates" hidden>Show new replies</button></div><div class="d-threads" aria-label="Discussion threads"><p>Loading comments…</p></div><button type="button" class="d-more" hidden>Show more threads</button>`;
 const $=selector=>root.querySelector(selector),form=$('.d-form'),name=form.elements.name,body=form.elements.body,status=$('.d-status'),threads=$('.d-threads'),sort=$('select'),submit=$('button[type=submit]');
 name.value=(storage.get(nameKey)||'').slice(0,40);
 const say=text=>{status.textContent=text;};
 function save(){
  storage.set(nameKey,name.value);
  if(body.value||parentId)storage.set(draftKey,JSON.stringify({name:name.value,body:body.value,parentId,requestId:attempt?.payload.requestId,requestKey:attempt?.key}));else storage.remove(draftKey);
  $('.d-length').textContent=`${body.value.length} of 1000`;$('.d-discard').hidden=!body.value&&!parentId;
 }
 function target(){
  const parent=shown?.comments.find(c=>c.id===parentId);
  $('.d-target').hidden=!parentId;$('.d-target').textContent=parentId?`Replying to ${parent?.name||'this comment'}`:'';
  $('.d-cancel').hidden=!parentId;submit.textContent=parentId?'Post reply':'Post comment';save();
 }
 try{const saved=JSON.parse(storage.get(draftKey)||'null');if(saved&&typeof saved.body==='string'){
  name.value=typeof saved.name==='string'?saved.name.slice(0,40):name.value;body.value=saved.body.slice(0,1000);parentId=positive(saved.parentId)?saved.parentId:null;
  const data={name:name.value.trim()||'Anonymous',body:body.value.trim(),parentId},key=JSON.stringify(data);
  if(saved.requestKey===key&&/^[a-f0-9-]{36}$/.test(saved.requestId||''))attempt={key,payload:{requestId:saved.requestId,...data}};
 }}catch{}
 target();
 const messages={parent_unavailable:'That comment is no longer available. Cancel the reply to post a new comment.',thread_depth:'This thread is at its nesting limit. Reply to an earlier comment in the thread.',unknown_week:'This discussion is not open yet.',invalid_request:'Check the name and comment lengths, then try again.'};
 async function request(route,payload){
  let response;
  const options={credentials:'omit',headers:{...(capability?{'x-pixelboard-capability':capability}:{}),...(payload?{'content-type':'application/json'}:{})},...(payload?{method:'POST',body:JSON.stringify(payload)}:{})};
  for(let n=0;n<2;n++){try{response=await fetch(`${base}/${route}`,{...options,signal:AbortSignal.timeout(12000)});break;}catch{if(n===1)throw Error('Connection interrupted. Your draft is saved; try posting again.');}}
  let data;try{data=await response.json();}catch{throw Error('Comments are temporarily unavailable. Your draft is still here.');}
  if(!response.ok)throw Error(data.error==='rate_limit'?`A little too fast. Try again in ${data.retryAfter||60} seconds. Your draft is still here.`:messages[data.error]||'This could not be saved. Your draft is still here; try again.');
  return data;
 }
 function nodeFor(item,depth=0){
  const c=item.comment,article=make('article','d-comment');article.id=`comment-${c.id}`;article.tabIndex=-1;
  const heading=make('div','d-comment-heading');heading.append(make('h3','',c.name));
  const date=new Date(c.createdAt),time=make('time');time.dateTime=Number.isFinite(date.getTime())?date.toISOString():'';
  time.textContent=Number.isFinite(date.getTime())?date.toLocaleString('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'';
  time.title=time.textContent+' Central';heading.append(time);article.append(heading,make('p','d-body',c.body));
  const actions=make('div','d-comment-actions'),reply=make('button','','Reply');reply.type='button';reply.dataset.action='reply';reply.dataset.comment=String(c.id);reply.disabled=(c.depth??depth)>=8;actions.append(reply);
  const link=make('a','','Link');link.href=`#comment-${c.id}`;link.dataset.action='copy';link.dataset.comment=String(c.id);actions.append(link);
  if(item.replies.length){
   const count=(function count(items){return items.reduce((n,i)=>n+1+count(i.replies),0)})(item.replies);
   const toggle=make('button','',`${collapsed.has(c.id)?'Show':'Hide'} replies (${count})`);toggle.type='button';toggle.dataset.action='collapse';toggle.dataset.comment=String(c.id);toggle.setAttribute('aria-expanded',String(!collapsed.has(c.id)));toggle.setAttribute('aria-controls',`replies-${week}-${c.id}`);actions.append(toggle);
  }
  article.append(actions);
  if(item.replies.length&&depth<8){const children=make('div','d-replies');children.id=`replies-${week}-${c.id}`;children.hidden=collapsed.has(c.id);children.style.setProperty('--reply-indent',depth<3?'16px':'0px');for(const child of item.replies)children.append(nodeFor(child,depth+1));article.append(children);}
  return article;
 }
 function render(){
  if(!shown)return;
  const focused=document.activeElement?.closest('[data-action]');const focusId=root.contains(focused)?focused?.dataset.comment:null,focusAction=focused?.dataset.action;
  const rows=threadComments(shown.comments,sort.value);threads.replaceChildren();
  if(!rows.length)threads.append(make('p','d-empty','No comments yet. What do you think?'));
  for(const item of rows.slice(0,limit))threads.append(nodeFor(item));
  $('.d-more').hidden=rows.length<=limit;
  for(const button of root.querySelectorAll('[data-reaction]'))button.querySelector('span').textContent=String(shown.reactions?.[button.dataset.reaction]||0);
  if(focusId&&focusAction)root.querySelector(`[data-action="${focusAction}"][data-comment="${focusId}"]`)?.focus({preventScroll:true});
  target();
 }
 async function refresh(force=false){
  try{
   const data=await request('state');latest=data.discussion;
   if(!latest||!Array.isArray(latest.comments))throw Error('Comments are temporarily unavailable.');
   const next=JSON.stringify(latest);if(next===signature)return;
   if(shown&&!force&&(body.value||form.contains(document.activeElement))){$('.d-updates').hidden=false;return;}
   shown=latest;signature=next;$('.d-updates').hidden=true;render();
  }catch(error){say(error.message);if(!shown)threads.replaceChildren(make('p','d-empty','Comments could not load. Try Refresh.'));}
 }
 function revealHash(){
  const match=location.hash.match(/^#comment-([1-9]\d*)$/);if(!match||!shown)return;
  const wanted=Number(match[1]);let c=shown.comments.find(c=>c.id===wanted),rootId=c?.id;
  const seen=new Set();while(c&&c.parentId&&!seen.has(c.id)){seen.add(c.id);collapsed.delete(c.parentId);c=shown.comments.find(x=>x.id===c.parentId);rootId=c?.id;}
  const roots=threadComments(shown.comments,sort.value),index=roots.findIndex(r=>r.comment.id===rootId);if(index>=0)limit=Math.max(limit,index+1);
  render();const article=root.querySelector(`#comment-${wanted}`);article?.scrollIntoView({block:'center'});article?.focus({preventScroll:true});
 }
 form.addEventListener('input',save);
 form.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();form.requestSubmit();}});
 $('.d-cancel').addEventListener('click',()=>{parentId=null;attempt=null;target();body.focus();});
 $('.d-discard').addEventListener('click',()=>{body.value='';parentId=null;attempt=null;target();say('Draft cleared.');body.focus();});
 $('.d-refresh').addEventListener('click',()=>refresh(true));
 $('.d-updates').addEventListener('click',()=>{if(latest){shown=latest;signature=JSON.stringify(latest);render();$('.d-updates').hidden=true;}});
 $('.d-more').addEventListener('click',()=>{limit+=10;render();});
 sort.addEventListener('change',render);
 threads.addEventListener('click',async event=>{
  const control=event.target.closest('[data-action]');if(!control)return;const commentId=Number(control.dataset.comment);if(!positive(commentId))return;
  if(control.dataset.action==='reply'&&!busy){parentId=commentId;attempt=null;target();form.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});body.focus({preventScroll:true});}
  if(control.dataset.action==='collapse'){collapsed.has(commentId)?collapsed.delete(commentId):collapsed.add(commentId);render();}
  if(control.dataset.action==='copy'){
   event.preventDefault();const url=`${location.origin}${location.pathname}#comment-${commentId}`;
   try{await navigator.clipboard.writeText(url);say('Comment link copied.');}catch{say(`Comment link: ${url}`);}
   history.replaceState(null,'',`#comment-${commentId}`);
  }
 });
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy||!form.reportValidity())return;busy=true;for(const control of form.elements)control.disabled=true;form.setAttribute('aria-busy','true');
  const data={name:name.value.trim()||'Anonymous',body:body.value.trim(),parentId};const key=JSON.stringify(data);
  if(!attempt||attempt.key!==key)attempt={key,payload:{requestId:crypto.randomUUID(),...data}};save();
  try{
   if(!capability){const session=await request('session');capability=session.capability;if(!local)storage.set(capKey,capability);}
   const result=await request('comments',attempt.payload);body.value='';parentId=null;attempt=null;target();
   say(result.moderation==='approved'?'Posted.':'Saved for review. It will appear once approved.');
   await refresh(true);if(result.moderation==='approved'){history.replaceState(null,'',`#comment-${result.commentId}`);revealHash();}
  }catch(error){say(error.message);}finally{busy=false;for(const control of form.elements)control.disabled=false;form.removeAttribute('aria-busy');}
 });
 for(const button of root.querySelectorAll('[data-reaction]'))button.addEventListener('click',async()=>{
  button.disabled=true;try{if(!capability){const session=await request('session');capability=session.capability;if(!local)storage.set(capKey,capability);}await request('reactions',{requestId:crypto.randomUUID(),reaction:button.dataset.reaction});for(const b of root.querySelectorAll('[data-reaction]'))b.setAttribute('aria-pressed',String(b===button));say('Reaction saved.');await refresh();}catch(error){say(error.message);}finally{button.disabled=false;}
 });
 window.addEventListener('hashchange',revealHash);
 request('session').then(session=>{capability=session.capability;if(!local)storage.set(capKey,capability);}).catch(error=>say(error.message));
 refresh().then(revealHash);
 const poll=setInterval(()=>{if(!root.isConnected){clearInterval(poll);return;}if(!document.hidden&&!busy)refresh();},20000);
}
for(const root of document.querySelectorAll('[data-discussion-week]'))mountDiscussion(root);
