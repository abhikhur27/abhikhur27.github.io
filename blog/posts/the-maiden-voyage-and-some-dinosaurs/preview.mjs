export function bindStreamDisclosure(details,origin) {
  const onToggle=()=>{
    if(!details.open)details.querySelector('iframe')?.contentWindow?.postMessage('seismograph-stop',origin);
  };
  details.addEventListener('toggle',onToggle);
  return ()=>details.removeEventListener('toggle',onToggle);
}
if(typeof document!=='undefined') {
  document.querySelectorAll('details.stream-dropdown').forEach(details=>bindStreamDisclosure(details,location.origin));
}
