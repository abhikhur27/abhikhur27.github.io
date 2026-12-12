import {clamp,quack,surface,wet,wake,ring} from './world.js';
import {drop,toss,croak,hop,skipStone} from './physics.js';

export function attachInput(canvas,g,w,b,ui){
 const ctrl=new AbortController(),opt={signal:ctrl.signal},points=new Map(),keys=new Set();
 let action=null,dist0=0;const targetCam={...g.camera};
 const cell=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)/r.width*canvas.width/g.cw,(e.clientY-r.top)/r.height*canvas.height/g.ch];};
 const hit=([x,y])=>{for(const [dx,dy] of [[0,0],[.75,0],[-.75,0],[0,.75],[0,-.75]]){const id=g.ids[g.idx(x+dx,y+dy)];if(id===1||id===2)return id;}return 0;};
 const gap=()=>{const [a,c]=Array.from(points.values());return a&&c?Math.hypot(c.x-a.x,c.y-a.y):0;};
 const tap=()=>{quack(w,b);ui.say('Quack');};
 const rain=()=>{w.rain=!w.rain;if(w.rain)b.shake=.65;ui.say(w.rain?'Rain on':'Rain off');};
 const release=(cancel=false)=>{
   if(action?.type==='held'){
     const a=action;if(a.body===w.frog){const f=w.frog,p=cancel?null:g.pickGround(...a.end);
       hop(w,p?p[0]:f.x,p?p[2]:f.z);f.height=.08;}
     else toss(b,cancel?0:a.vx,cancel?0:a.vy,cancel?0:a.vz);
   }
   action=null;
 };
 canvas.addEventListener('pointerdown',e=>{
   if(e.button!==0&&e.button!==2)return;
   e.preventDefault();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
   if(ui.help){ui.dismiss();action=null;return;}
   points.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(points.size>=2){release(true);action={type:'multi'};dist0=gap();return;}
   const xy=cell(e);
   if(e.pointerType==='touch'&&xy[1]>=g.rows-2&&xy[0]>=g.cols-24){
     const slot=Math.floor((xy[0]-g.cols+24)/4);
     if(slot===0)ui.mute();else if(slot===1)ui.detail();else if(slot===2)rain();else if(slot===3)skipStone(w);else if(slot===4)ui.speed=(ui.speed+1)%3;else ui.help=true;
     points.delete(e.pointerId);return;}
   const id=hit(xy),body=id===2?w.frog:b,type=e.button===2?'orbit':id?'press':'drop';
   action={type,body,last:e.timeStamp,travel:0,vx:0,vy:0,vz:0,start:xy,end:xy};
   if(type==='press'){
     const p=g.project([body.x,body.y,body.z]);action.depth=p[2];action.offset=[p[0]-xy[0],p[1]-xy[1]];}
 },opt);
 canvas.addEventListener('pointermove',e=>{
   const prev=points.get(e.pointerId);if(!prev||!action){
     if(e.pointerType==='mouse'&&!ui.help&&w.clock>=(w.hoverAfter||0)){
       const p=g.pickGround(...cell(e));if(p&&!wet(p[0],p[2])&&Math.hypot(p[0]-b.x,p[2]-b.z)<2.7){
         w.hover={x:p[0],z:p[2],until:w.clock+1.4};w.hoverAfter=w.clock+2.65;}}
     return;}
   const dx=e.clientX-prev.x,dy=e.clientY-prev.y;points.set(e.pointerId,{x:e.clientX,y:e.clientY});
   const a=action,xy=cell(e);a.travel=(a.travel||0)+Math.hypot(dx,dy);
   a.end=xy;
   if(a.type==='press'&&a.travel>=4){a.type='held';if(a.body===w.frog){w.frog.state='held';w.frog.pad=null;}
     else{wake(b);b.state='GRABBED';b.ageState=0;b.vx=b.vy=b.vz=0;b.goal=null;}}
   if(a.type==='multi'||a.type==='orbit'){
     const multi=a.type==='multi';targetCam.yaw-=dx*(multi?.004:.008);targetCam.pitch=clamp(targetCam.pitch+dy*(multi?.002:.005),.10,.83);
     if(multi){const d=gap();if(d&&dist0)targetCam.dist=clamp(targetCam.dist*dist0/d,6.2,18);dist0=d;}return;
   }
   if(a.type==='held'){
     const c=xy[0]+a.offset[0],r=xy[1]+a.offset[1],u=(c-g.cols*.5)/g.fx,v=(g.rows*.585-r)/g.f;
     const target=g.eye.map((x,i)=>x+(g.fwd[i]+g.right[i]*u+g.up[i]*v)*a.depth);
     const edge=Math.max(1,Math.hypot(target[0]/10.7,target[2]/7.4));target[0]/=edge;target[2]/=edge;
     target[1]=clamp(target[1]+.32,surface(target[0],target[2])+.55,7);
     const dt=clamp((e.timeStamp-a.last)/1000,.01,.12);
     for(const [i,k] of ['x','y','z'].entries()){const speed=clamp((target[i]-a.body[k])/dt,-12,12);a['v'+k]=.45*a['v'+k]+.55*speed;a.body[k]=target[i];}
     a.last=e.timeStamp;if(a.body===b){b.roll=clamp(-a.vx*.038,-.35,.35);b.pitch=clamp(a.vy*.04,-.25,.25);}
   }
 },opt);
 const finish=e=>{if(!points.has(e.pointerId))return;
   const a=action;points.delete(e.pointerId);
   if(a?.type==='press'&&e.type==='pointerup'){if(a.body===w.frog){croak(w,true);ui.say('Ribbit');}else tap();}
   if(a?.type==='drop'&&e.type==='pointerup'){const p=g.pickGround(...a.start),end=g.pickGround(...cell(e));if(p){
     if(wet(p[0],p[2])){if(a.travel>=9&&end)skipStone(w,p[0],p[2],end[0]-p[0],end[2]-p[2]);else {ring(w,p[0],p[2],.9);w.sound?.('water',.27);}}
     else if(a.travel<9){drop(w,p[0],p[2]);wake(b);}
   }}
   if(a?.type==='held'&&e.timeStamp-a.last>130)a.vx=a.vy=a.vz=0;
   release(e.type!=='pointerup');};
 for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,finish,opt);
 canvas.addEventListener('contextmenu',e=>e.preventDefault(),opt);
 canvas.addEventListener('pointerup',()=>ui.resumeSound(),opt);
 canvas.addEventListener('pointerleave',()=>{w.hover=null;},opt);
 canvas.addEventListener('wheel',e=>{e.preventDefault();if(!ui.help)targetCam.dist=clamp(targetCam.dist*Math.exp(clamp(e.deltaY*(e.deltaMode===1?16:1),-180,180)*.0013),6.2,18);},{...opt,passive:false});
 window.addEventListener('keydown',e=>{
   if(e.metaKey||e.altKey||e.ctrlKey||['Tab','Shift','Control','Meta','Alt'].includes(e.key))return;
   const k=e.key.toLowerCase();if(ui.help){e.preventDefault();if(!e.repeat)ui.dismiss(k);return;}
   if(!['h','?',' ','s','f','a','d','r','p','c','m','v','b','arrowleft','arrowright','arrowup','arrowdown'].includes(k))return;e.preventDefault();keys.add(k);if(e.repeat)return;
   if(k==='m')ui.mute();if(k==='v')ui.detail();if(k==='b')ui.music();
   if(k==='h'||k==='?'){ui.help=true;release(true);points.clear();keys.clear();}
   if(k===' ')tap();if(k==='s'){ui.speed=(ui.speed+1)%3;ui.say(['Sun moving','Sun accelerated','Sun paused'][ui.speed]);}
   if(k==='f'){wake(b);drop(w,b.x+1.3*Math.cos(b.yaw),b.z+1.3*Math.sin(b.yaw));}
   if(k==='r')rain();if(k==='p'){skipStone(w);ui.say('Skipping stone');}if(k==='c'){croak(w,true);ui.say('Ribbit');}
 },opt);
 window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()),opt);
 const clear=()=>{keys.clear();points.clear();release(true);};window.addEventListener('blur',clear,opt);
 return {tick(dt){
   const move=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0);
   targetCam.yaw+=move*dt*1.55;
   targetCam.pitch=clamp(targetCam.pitch+dt*.72*((keys.has('arrowup')?1:0)-(keys.has('arrowdown')?1:0)),.10,.83);
   const gain=w.reduced?1:1-Math.exp(-18*dt);
   for(const key of ['yaw','pitch','dist']){const d=targetCam[key]-g.camera[key];
     g.camera[key]=Math.abs(d)<(key==='dist'?.003:.0008)?targetCam[key]:g.camera[key]+gain*d;}
 },clear,dispose(){clear();ctrl.abort();}};
}
