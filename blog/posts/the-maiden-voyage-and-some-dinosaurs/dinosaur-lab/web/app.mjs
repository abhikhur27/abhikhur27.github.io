import {simulate,DEFAULTS,solveKnee} from './physics.mjs';
import {motionFrame,loadColor,COLLAPSE_SECONDS,COLLAPSE_PRESET} from './playback.mjs';
const $=id=>document.getElementById(id);
const canvas=$('world'),ctx=canvas.getContext('2d');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let result,frame=0,playing=false,startTime=0,animation=0;
const fmt=(x,n=2)=>Number(x).toFixed(n);
function line(points,color='#ecece6',width=3) {
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
}
function circle(x,y,r,color='#ecece6',fill=false) {
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=2;
  fill?(ctx.fillStyle=color,ctx.fill()):ctx.stroke();
}
function draw(time=0) {
  const view=motionFrame(result,time,{reduced}),m=result.model;
  const p={...view.sample,z:view.hipHeight};
  if(!p)return;
  ctx.clearRect(0,0,960,470);ctx.fillStyle='#111110';ctx.fillRect(0,0,960,470);
  const scale=110,ground=382,hipx=440,hipy=ground-p.z*scale;
  const project=(x,z)=>[hipx+(x-(p.x-m.com))*scale,ground-z*scale];
  ctx.font='11px "IBM Plex Mono",monospace';ctx.fillStyle='#a7a7a0';
  line([[22,ground],[938,ground]],'#343431',1);
  for(let x=20;x<960;x+=22)line([[x,ground+13],[x+12,ground+1]],'#343431',1);
  // Feet and force vectors are drawn directly from the sampled solver state.
  for(const i of [1,0]) {
    const foot=p.feet[i],h={x:p.x-m.com,z:p.z};
    const knee=solveKnee(h,foot,m.femur,m.distal);
    const hp=project(h.x,h.z),kp=project(knee.x,knee.z),fp=project(foot.x,foot.z);
    const color=loadColor(p.forces[i],m.torqueBudget);
    ctx.globalAlpha=i===1?.55:1;
    line([hp,kp,fp],color,i===1?4:6);circle(...kp,5,color,true);
    line([[fp[0]-8,fp[1]],[fp[0]+19,fp[1]]],color,4);
    ctx.globalAlpha=1;
    if(foot.stance&&p.forces[i].z>100) {
      const height=Math.min(135,p.forces[i].z/(m.mass*9.81)*80);
      const x=fp[0]+(i===0?14:-14);
      line([[x,fp[1]],[x,fp[1]-height]],'#a0c79a',2);
      line([[x-5,fp[1]-height+9],[x,fp[1]-height],[x+5,fp[1]-height+9]],'#a0c79a',2);
    }
  }
  const bodyHeight=37*m.ribs;
  ctx.save();ctx.translate(hipx,hipy);ctx.rotate(view.angle);ctx.translate(-hipx,-hipy);
  // Illustration is an educational skeleton, not a redigitization of the fossil.
  ctx.strokeStyle='#a7a7a0';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(hipx-8,hipy-12);ctx.bezierCurveTo(hipx+40,hipy-52,hipx+112,hipy-35,hipx+145,hipy-22);ctx.stroke();
  for(let i=0;i<8;i++) {
    const x=hipx+15+i*13;
    ctx.beginPath();ctx.moveTo(x,hipy-30);ctx.bezierCurveTo(x+25,hipy-24,x+28,hipy+bodyHeight,x+7,hipy+bodyHeight);ctx.stroke();
  }
  ctx.beginPath();ctx.moveTo(hipx-5,hipy-15);ctx.bezierCurveTo(hipx-95,hipy-24,hipx-245,hipy+15,hipx-338,hipy+47);ctx.bezierCurveTo(hipx-210,hipy+4,hipx-77,hipy+36,hipx+4,hipy+16);ctx.stroke();
  line([[hipx+132,hipy-25],[hipx+162,hipy-55+view.neckDrop*.1],[hipx+168,hipy-95+view.neckDrop*.4],[hipx+190,hipy-124+view.neckDrop*.75],[hipx+222,hipy-129+view.neckDrop]],'#a7a7a0',8);
  for(let i=0;i<6;i++)circle(hipx+144+i*12,hipy-28-i*19+view.neckDrop*(i/5)**2,3,'#111110',true);
  const headx=hipx+247,heady=hipy-127+view.neckDrop,hs=m.skull;
  ctx.save();ctx.translate(headx,heady);ctx.scale(hs,hs);
  line([[-25,-19],[17,-18],[44,-6],[51,8],[10,15],[-20,6],[-25,-19]],'#ecece6',3);
  circle(2,-5,5,'#ecece6');line([[-13,10],[43,12]],'#a7a7a0',2);ctx.restore();
  line([[hipx+123,hipy-12],[hipx+141,hipy+28],[hipx+161,hipy+35]],'#a7a7a0',4);
  circle(hipx,hipy,8,'#ecece6');
  ctx.restore();
  const com=project(p.x,p.z);ctx.save();ctx.translate(...com);ctx.rotate(Math.PI/4);ctx.fillStyle='#ecece6';ctx.fillRect(-4,-4,8,8);ctx.restore();
  line([[com[0],com[1]+11],[com[0],ground]],'#343431',1);
  ctx.fillStyle='#a7a7a0';ctx.fillText(`Δx ${fmt(p.x)} m`,28,35);
  ctx.fillText(`${Math.round(m.mass).toLocaleString()} kg model`,28,54);
  ctx.fillText('Torso-level point-mass model',28,443);
  ctx.fillText('Gait Margin',660,443);
  if(view.collapse>0){
    ctx.fillStyle='#df806d';ctx.font='16px "IBM Plex Mono",monospace';
    ctx.fillText('Support lost',695,35);
  }
  $('clock').textContent=`${fmt(p.t)} s`;
}
function plot() {
  const trace=result.trace,m=result.model;
  const peak=Math.max(2,...trace.flatMap(p=>p.forces.map(f=>f.z/(m.mass*9.81))));
  const x=t=>40+t/8*840,y=f=>112-f/(peak*1.1)*90;
  let svg='';
  for(let i=0;i<=2;i++) {
    const v=i*peak/2;
    svg+=`<path d="M40 ${y(v)}H880" stroke="#343431" fill="none"/><text x="2" y="${y(v)+4}" fill="#a7a7a0" font-size="10">${fmt(v,1)}</text>`;
  }
  for(const i of [1,0]) {
    const points=trace.map(p=>`${x(p.t)},${y(p.forces[i].z/(m.mass*9.81))}`).join(' ');
    svg+=`<polyline points="${points}" stroke="${i?'#65655f':'#a0c79a'}" stroke-width="1.8" fill="none"/>`;
  }
  svg+='<text x="40" y="135" fill="#a7a7a0" font-size="10">0 s</text><text x="859" y="135" fill="#a7a7a0" font-size="10">8 s</text>';
  $('force-chart').innerHTML=svg;
}
function stop(){playing=false;cancelAnimationFrame(animation);$('play').textContent=result?.metrics.falls?'Replay collapse':'Play solved motion';}
function renderResults() {
  const a=result.metrics,m=result.model;
  $('status').textContent=a.status;
  const metrics=[['Distance',fmt(a.distance)+' <small>m</small>'],['Peak foot force',fmt(a.peakForceBW)+' <small>BW</small>'],['Torque margin',fmt(a.torqueMargin)+' <small>×</small>'],['Motor saturation',fmt(a.saturationFraction*100,1)+' <small>%</small>']];
  $('metrics').innerHTML=metrics.map(([name,value])=>`<div><dt>${name}</dt><dd>${value}</dd></div>`).join('');
  $('interpretation').textContent=`${Math.round(m.mass).toLocaleString()} kg modeled mass. ${fmt(a.elapsed)} s simulated. Torque margin = chosen budget ÷ peak requested torque; below 1 means the controller asked for more than the motors could deliver.${a.falls?' The model lost height and the run stopped.':''}`;
}
function rerun() {
  stop(); const input={};
  for(const key of Object.keys(DEFAULTS)) {
    const value=Number($(key).value);input[key]=value;
    $(key+'-value').textContent=key==='softness'?(value===0?'firm':value===1?'very soft':fmt(value)):key==='speed'?`${fmt(value)} m/s`:`${fmt(value)}×`;
  }
  try { result=simulate(input,8);frame=result.metrics.falls?result.metrics.elapsed+COLLAPSE_SECONDS:0;renderResults();plot();draw(frame);stop(); }
  catch(e){$('status').textContent=`Cannot run: ${e.message}. Reset the anatomy and try again.`;}
}
$('controls').addEventListener('input',rerun);
$('controls').addEventListener('submit',e=>e.preventDefault());
$('reset').addEventListener('click',()=>{$('controls').reset();rerun();});
function play(tail=false){
  if(playing){stop();return;}
  const offset=tail?Math.max(0,result.metrics.elapsed-.65):0;
  if(reduced){frame=result.metrics.elapsed+COLLAPSE_SECONDS;draw(frame);stop();return;}
  playing=true;startTime=performance.now()-offset*1000;$('play').textContent='Pause motion';
  const tick=now=>{
    if(!playing)return;
    frame=(now-startTime)/1000;draw(frame);
    if(motionFrame(result,frame).done){stop();return;}
    animation=requestAnimationFrame(tick);
  };animation=requestAnimationFrame(tick);
}
$('play').addEventListener('click',()=>play());
$('collapse').addEventListener('click',()=>{
  for(const [key,value]of Object.entries(COLLAPSE_PRESET))$(key).value=String(value);
  rerun();play(true);
});
$('download').addEventListener('click',()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='gait-margin-run.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$('motion-note').textContent=reduced?'Reduced motion: the final pose is shown without a moving replay.':'Play the run, or try a collapse.';
// Integration override: only HTTP(S) destinations, never executable URLs.
for(const [query,id] of [['repo','repository-link'],['source','source-link']]) {
  const value=new URLSearchParams(location.search).get(query);
  if(value){try{const url=new URL(value,location.href);if(['http:','https:'].includes(url.protocol))$(id).href=url.href;}catch{}}
}
rerun();
document.fonts.ready.then(()=>draw(frame));
window.addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
const visibility=new IntersectionObserver(entries=>{if(!entries[0].isIntersecting)stop();});
visibility.observe(canvas);
