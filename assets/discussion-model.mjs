// Only roots and descendants of those roots are rendered. Missing/hidden ancestors
// never turn a reply into an unrelated top-level comment.
export function threadComments(comments,sort='newest'){
  const nodes=new Map();
  for(const comment of comments||[]){
    if(!Number.isSafeInteger(comment?.id)||comment.id<1||nodes.has(comment.id))continue;
    const parentId=comment.parentId??null;
    if(parentId!==null&&(!Number.isSafeInteger(parentId)||parentId<1))continue;
    nodes.set(comment.id,{comment:{...comment,parentId},replies:[]});
  }
  const roots=[];
  for(const node of [...nodes.values()].sort((a,b)=>a.comment.id-b.comment.id)){
    if(node.comment.parentId===null)roots.push(node);
    else nodes.get(node.comment.parentId)?.replies.push(node);
  }
  if(sort==='newest')roots.reverse();
  return roots;
}
