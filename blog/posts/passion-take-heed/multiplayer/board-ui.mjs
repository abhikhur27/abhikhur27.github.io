import {readCoordinates,bindCoordinates} from './coordinates.mjs';
const $=s=>document.querySelector(s),canvas=$('#board'),ctx=canvas.getContext('2d');
const localMode=['localhost','127.0.0.1'].includes(location.hostname);
const apiBase=localMode?'/api/multiplayer':(await import('./public-config.mjs')).pixelboardConfig.endpoint;
const api=path=>apiBase.replace(/\/$/,'')+'/'+path;
const capabilityKey='abhikhur.pixelboard.capability.v1';let storedCapability='';
if(!localMode){try{const value=localStorage.getItem(capabilityKey)||'';if(/^[a-f0-9]{32}\.\d{13,16}\.[a-f0-9]{64}$/.test(value))storedCapability=value;}catch{}}
document.title=localMode?'Pixelboard · local preview':'Pixelboard · December 7';
$('#environment-label').hidden=!localMode;$('#environment-label').textContent=localMode?'Local preview':'';
$('#environment-note').hidden=!localMode;$('#environment-note').textContent=localMode?'Local preview. These actions use only the isolated local database.':'';
let state,session,selected={x:15,y:15},busy=false,playing=false;
const say=(text,target='#status')=>{$(target).textContent=text;};
const id=()=>crypto.randomUUID();
async function get(path){const r=await fetch(api(path),{credentials:localMode?'same-origin':'omit',headers:!localMode&&storedCapability?{'x-pixelboard-capability':storedCapability}:{}});if(!r.ok)throw Error(localMode?'Local preview unavailable. Check the local server.':'Pixelboard is temporarily unavailable. Try again later.');const data=await r.json();if(!localMode&&path==='session'){storedCapability=data.capability;try{localStorage.setItem(capabilityKey,storedCapability);}catch{}}return data;}
async function post(path,payload){
  const options={method:'POST',credentials:localMode?'same-origin':'omit',headers:{'Content-Type':'application/json',...(localMode?{'X-CSRF-Token':session.csrf}:{'x-pixelboard-capability':storedCapability})},body:JSON.stringify(payload)};
  let response;
  try{response=await fetch(api(path),options);}
  catch(error){if(!(error instanceof TypeError))throw error;response=await fetch(api(path),options);}
  const data=await response.json();
  if(!response.ok){const message=data.error==='rate_limit'?`Allowance reached. Try again in ${data.retryAfter||60} seconds.`:data.error==='week_closed'?'This week is closed. Its pixels are permanent.':data.error==='idempotency_conflict'?'That request changed. Select the pixel again.':'This could not be saved. Refresh and try again.';throw Error(message);}
  return data;
}
function renderBoard(){
  if(!state)return;
  const b=state.board,cell=canvas.width/b.width;ctx.clearRect(0,0,512,512);
  b.pixels.forEach((color,i)=>{ctx.fillStyle=b.palette[color];ctx.fillRect((i%b.width)*cell,Math.floor(i/b.width)*cell,cell,cell);});
  ctx.strokeStyle='rgba(17,17,16,.13)';ctx.lineWidth=1;
  for(let i=0;i<=32;i++){ctx.beginPath();ctx.moveTo(i*cell,0);ctx.lineTo(i*cell,512);ctx.stroke();ctx.beginPath();ctx.moveTo(0,i*cell);ctx.lineTo(512,i*cell);ctx.stroke();}
  if(!b.frozen){ctx.strokeStyle=b.palette[1-b.pixels[selected.y*32+selected.x]];ctx.lineWidth=3;ctx.strokeRect(selected.x*cell+2,selected.y*cell+2,cell-4,cell-4);}
  $('#week-state').textContent=b.frozen?'WEEK CLOSED · SAVED FOR GOOD':localMode?'DEC 7–13 · LOCAL PREVIEW':'DEC 7–13 · OPEN';
  $('#marks').textContent=`${b.eventCount} accepted ${b.eventCount===1?'pixel':'pixels'}`;
  $('#paint').disabled=busy||b.frozen||!session||session.rate.remaining===0;
  $('#play').hidden=!b.archiveReady;
  canvas.setAttribute('aria-label',`Shared 32 by 32 pixel canvas. ${b.eventCount} accepted pixels. Selected column ${selected.x+1}, row ${selected.y+1}. ${b.frozen?'Week closed.':'Arrow keys move; Space paints.'}`);
  if(document.activeElement!==$('#x')&&document.activeElement!==$('#y')){$('#x').value=selected.x+1;$('#y').value=selected.y+1;}
}
function select(x,y){selected={x:Math.max(0,Math.min(31,x)),y:Math.max(0,Math.min(31,y))};renderBoard();}
async function refresh(){
  try{const [next,who]=await Promise.all([get('state'),get('session')]);state=next;session=who;renderBoard();$('#quota').textContent=`${who.rate.remaining} ${who.rate.remaining===1?'pixel':'pixels'} left`;
  }catch(error){say(error.message);$('#paint').disabled=true;}
}
async function paint(){
  if(busy||!state||state.board.frozen||!session)return;
  const cell=readCoordinates($('#x').value,$('#y').value);
  if(!cell){say('Choose a whole-number column and row from 1 to 32.');return;}
  selected=cell;
  busy=true;renderBoard();const payload={requestId:id(),...selected,color:Number($('input[name=color]:checked').value)};
  try{await post('pixels',payload);say(`Saved column ${selected.x+1}, row ${selected.y+1}.`);await refresh();}
  catch(error){say(error.message);}finally{busy=false;renderBoard();}
}
canvas.addEventListener('click',event=>{const r=canvas.getBoundingClientRect();select(Math.floor((event.clientX-r.left)/r.width*32),Math.floor((event.clientY-r.top)/r.height*32));});
canvas.addEventListener('keydown',event=>{const moves={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};if(moves[event.key]){event.preventDefault();const [dx,dy]=moves[event.key];select(selected.x+dx,selected.y+dy);}else if(event.key===' '||event.key==='Enter'){event.preventDefault();paint();}});
for(const button of document.querySelectorAll('[data-move]'))button.addEventListener('click',()=>{const [dx,dy]=button.dataset.move.split(',').map(Number);select(selected.x+dx,selected.y+dy);});
bindCoordinates($('#x'),$('#y'),select);
$('#paint').addEventListener('click',paint);
$('#play').addEventListener('click',()=>{playing=!playing;$('#archive').hidden=!playing;canvas.hidden=playing;if(playing)$('#archive').src=api('archive.gif');else $('#archive').removeAttribute('src');$('#play').textContent=playing?'Show the still canvas':'Play the finished week';});
await refresh();setInterval(()=>{if(!document.hidden&&!busy)refresh();},3000);
