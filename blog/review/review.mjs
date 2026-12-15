const endpoint='https://qrqgipnjlxjrbqgzrevj.supabase.co/functions/v1/comment-review';
export async function mountReview({document,location,history,fetcher=fetch}) {
  const params=new URLSearchParams(location.hash.slice(1));
  const token=params.get('token');
  // Keep private capabilities out of the visible URL, history and outgoing links.
  history.replaceState(null,'',location.pathname);
  const get=id=>document.getElementById(id),status=get('status');
  const buttons=[get('approve'),get('deny')];
  buttons.forEach(b=>b.disabled=true);
  async function rpc(path,extra={}) {
    const r=await fetcher(endpoint+'/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,...extra}),credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
    const data=await r.json();
    if(!r.ok||!data.ok)throw Error(data.error||'review_temporarily_unavailable');
    return data.comment;
  }
  function render(comment) {
    get('author').textContent=comment.name+' · #'+comment.id;
    get('body').textContent=comment.body;
    get('context').textContent=comment.week+(comment.parentId?' · Reply to #'+comment.parentId:' · New comment');
    get('reason').textContent='Held for review: '+(comment.reason||'manual review');
    get('comment').hidden=false;
    get('actions').hidden=comment.moderation!=='pending';
    buttons[0].disabled=!!comment.parentBlocked;
    buttons[1].disabled=false;
    status.textContent=comment.moderation==='approved'?'Approved. This comment is public.':comment.moderation==='hidden'?'Denied. This comment is hidden, not deleted.':comment.parentBlocked?'Its parent comment must be approved first. You can still deny this reply.':'Choose Approve or Deny below.';
  }
  const errors={invalid_or_expired_link:'This private link is invalid or expired. Use the newest Discord alert.',comment_changed:'The comment changed. Please use its newest alert.',already_reviewed:'This comment has already been reviewed. Reopen the link to see its current status.',parent_not_public:'Its parent comment is not public. Approve the parent first.'};
  const showError=e=>{status.textContent=errors[e.message]||'The review service is unavailable. Try again later; no decision was confirmed.';};
  if(!token){status.textContent='Open an Approve or Deny link from your private Discord alert.';return;}
  let current;
  try {current=await rpc('inspect');render(current);}catch(e){showError(e);return;}
  for(const [i,decision] of ['approve','deny'].entries()) buttons[i].addEventListener('click',async()=>{
    buttons.forEach(b=>b.disabled=true);status.textContent='Saving your decision…';
    try {current=await rpc('decide',{decision});render(current);}catch(e){showError(e);buttons[0].disabled=!!current.parentBlocked;buttons[1].disabled=false;}
  });
  if(current.moderation==='pending')get(params.get('action')==='deny'?'deny':'approve').focus();
}
if(typeof document!=='undefined')mountReview({document,location,history});
