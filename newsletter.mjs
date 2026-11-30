import {visitorConfig} from './visitor-config.mjs';
import {normalizeSignup} from './newsletter-core.mjs';
const endpoint=visitorConfig.endpoint.replace('/visitor-marks','/newsletter');
export async function newsletterRequest(payload, fetcher=fetch) {
  const response=await fetcher(endpoint,{method:'POST',headers:{apikey:visitorConfig.publishableKey,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)});
  if(!response.ok) throw new Error(response.status===429?'Too many attempts. Try again in an hour.':'That didn’t go through. Please try again in a moment.');
  return response.json();
}
if (typeof document!=='undefined') {
  for(const form of document.querySelectorAll('[data-newsletter-form]')) {
    const status=form.querySelector('[role=status]'), button=form.querySelector('button');
    form.addEventListener('submit',async event=>{
      event.preventDefault(); if(button.disabled)return;
      let email;
      try {email=normalizeSignup({email:form.elements.email.value,consent:form.elements.consent.checked,website:form.elements.website.value});}
      catch {status.textContent='Enter your email and check the signup box.';return;}
      button.disabled=true;status.textContent='Sending your confirmation…';
      try {await newsletterRequest({action:'subscribe',email,consent:true,website:''});status.textContent='Check your inbox for a confirmation link. It may take a few minutes. Not there? Check spam too.';form.reset();}
      catch(error){status.textContent=error.message;}
      finally {button.disabled=false;}
    });
  }
  const action=new URLSearchParams(location.search).get('newsletter');
  const token=location.hash.slice(1);
  const panel=document.querySelector('[data-newsletter-manage]');
  if(panel && ['confirm','unsubscribe'].includes(action)) {
    panel.hidden=false;
    const button=panel.querySelector('button'),status=panel.querySelector('[role=status]');
    button.textContent=action==='confirm'?'Confirm my subscription':'Unsubscribe me';
    // Keep the capability out of copied URLs, referrers and later navigation.
    history.replaceState(null,'',location.pathname+'?newsletter='+action);
    button.addEventListener('click',async()=>{
      if(!/^[0-9a-f-]{36}\.[0-9a-f]{64}$/.test(token)){status.textContent='This link is incomplete. Open the full link from your email.';return;}
      button.disabled=true;
      try {await newsletterRequest({action,token});status.textContent=action==='confirm'?'You’re in. See you Monday.':'You’re unsubscribed. No hard feelings.';button.hidden=true;}
      catch(error){status.textContent=error.message;button.disabled=false;}
    });
    panel.scrollIntoView({block:'center'});
  }
}
