// Shared by the form, Edge Function and desktop issue builder. No secrets here.
export function normalizeSignup(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(k => !['email','consent','website'].includes(k)) || value.consent !== true ||
      (value.website ?? '') !== '' || typeof value.email !== 'string') throw new Error('invalid_signup');
  const email=value.email.trim().toLowerCase();
  if (email.length>254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(email)) throw new Error('invalid_email');
  return email;
}

export function mondayCutoff(now=new Date()) {
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
  const date=new Date(Date.UTC(+parts.year,+parts.month-1,+parts.day));
  const days=(date.getUTCDay()+6)%7 + (date.getUTCDay()===1 && +parts.hour<8 ? 7:0);
  date.setUTCDate(date.getUTCDate()-days);
  // At 08:00 Chicago the daylight-saving transition has already happened.
  const dateLabel=date.toISOString().slice(0,10);
  const probe=new Date(`${dateLabel}T14:00:00Z`);
  const hour=+new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'2-digit',hourCycle:'h23'}).format(probe);
  return new Date(probe.getTime()+(8-hour)*3600000).toISOString();
}

export function buildIssue(feed, since, cutoff) {
  const lo=Date.parse(since), hi=Date.parse(cutoff);
  if (!Number.isFinite(lo)||!Number.isFinite(hi)||lo>=hi) throw new Error('invalid_window');
  const seen=new Set();
  const posts=(feed.posts??[]).filter(p=>p.source==='blog' && Date.parse(p.publishedAt)>lo && Date.parse(p.publishedAt)<=hi)
    .sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)).map(p=>{
      if (seen.has(p.id) || !/^[a-z0-9][a-z0-9_-]{0,99}$/.test(p.id)||typeof p.title!=='string'||/[\r\n]/.test(p.title)||!p.body) throw new Error('invalid_post');
      seen.add(p.id);
      const url=new URL(p.url,'https://abhikhur.com');
      if (url.origin!=='https://abhikhur.com'||url.pathname!=='/blog/') throw new Error('invalid_post_url');
      return {...p,url:url.href};
    });
  if (!posts.length) return null;
  return {id:cutoff.slice(0,10),cutoff,subject:posts.length===1?posts[0].title:`Abhi's notes: ${posts.length} new posts`,posts,
    body:posts.map(p=>`${p.title}\n\n${p.body}\n\nRead on the site: ${p.url}`).join('\n\n--------------------\n\n')};
}
