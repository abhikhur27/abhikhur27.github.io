import {TAU,clamp,surface,land,pond,pd,island,wet,angleDelta,emit,ring,quack} from './world.js';
import {makeBody,integrate,stepPond,croak} from './physics.js';
export function spawnDuck(){return Object.assign(makeBody(-1.9,surface(-1.9,1.5)+.51,1.5),{
  state:'REST',ageState:0,until:1.6,hunger:.32,thirst:.22,step:0,callTime:0,look:0,goal:null
});}
function enter(b,state,until=0){b.state=state;b.ageState=0;b.until=until;}
function near(b,p){return Math.hypot(b.x-p.x,b.z-p.z);}
function notice(w,b,dt){
 const f=w.frog,dist=near(b,f),allowed=['REST','WATCH','WANDER'].includes(b.state);
 if(allowed&&f.state==='perched'&&dist<2.05&&w.clock>=(w.nextHello??3)&&!w.food.length&&!b.afloat){
   const a=Math.atan2(f.z-b.z,f.x-b.x);b.goal=null;enter(b,'REST',1.5);b.greet=a;
   f.yaw=a+Math.PI;f.cool=1.65;f.wait=Math.max(f.wait,1.65);w.replyTime=w.clock+.43;w.nextHello=w.clock+18+w.rng()*16;quack(w,b,.48);
 }
 if(w.replyTime&&w.clock>=w.replyTime){if(f.state==='perched'&&dist<2.45&&b.state==='REST')croak(w,false,.52);w.replyTime=0;}
 if(b.greet!=null){if(b.state!=='REST'||b.ageState>1.35)b.greet=null;else b.yaw+=angleDelta(b.yaw,b.greet)*(1-Math.exp(-6*dt));}
 const curious=w.hover&&w.clock<w.hover.until&&allowed&&!b.afloat&&b.greet==null;
 const aim=curious?clamp(angleDelta(b.yaw,Math.atan2(w.hover.z-b.z,w.hover.x-b.x)),-1,1):0;
 b.look+=(aim-b.look)*(1-Math.exp(-5*dt));
}
function next(w,b){
  const grain=w.food.filter(p=>p.age>.22).sort((a,c)=>near(b,a)-near(b,c))[0];
  if(grain){b.goal=grain;enter(b,'SEEK_FOOD');return;}
  if(b.thirst>.61){const a=Math.atan2((b.z-pond.z)/pond.rz,(b.x-pond.x)/pond.rx);b.goal={x:pond.x+pond.rx*.88*Math.cos(a),z:pond.z+pond.rz*.88*Math.sin(a)};enter(b,'SEEK_WATER');return;}
  if(b.hunger>.51){const goal=w.plants.filter(p=>p.growth>.72).sort((a,c)=>near(b,a)-near(b,c))[0];if(goal){b.goal=goal;enter(b,'SEEK_FOOD');return;}}
  if(w.night>.76&&!b.awake&&b.hunger<.52&&b.thirst<.61){
    if(b.afloat||pd(b.x,b.z)>.04+1.32){const a=Math.atan2((b.z-pond.z)/pond.rz,(b.x-pond.x)/pond.rx);
      b.goal={x:pond.x+pond.rx*1.23*Math.cos(a),z:pond.z+pond.rz*1.23*Math.sin(a)};enter(b,'BEDTIME',12);}
    else {b.goal=null;enter(b,'NAP');}return;
  }
  if(w.night<.3&&w.rng()<.13){b.goal=null;enter(b,'WATCH',1.7);return;}
  if(b.afloat){const a=w.rng()*TAU;b.goal={x:pond.x+pond.rx*1.2*Math.cos(a),z:pond.z+pond.rz*1.2*Math.sin(a)};enter(b,'SWIM',8);return;}
  if(w.rng()<.32){enter(b,w.rng()<.5?'REST':'PREEN',1.4+w.rng()*2.4);return;}
  for(let i=0;i<16;i++){const a=w.rng()*TAU,r=1.4+w.rng()*3,x=b.x+r*Math.cos(a),z=b.z+r*Math.sin(a);
    if(island(x,z)&&!wet(x,z)){b.goal={x,z};enter(b,'WANDER',7);return;}}
  enter(b,'REST',1);
}
export function advance(w,b,dt){
  w.clock+=dt;b.ageState+=dt;b.callTime=Math.max(0,b.callTime-dt);
  b.awake=Math.max(0,(b.awake||0)-dt);notice(w,b,dt);stepPond(w,b,dt);
  b.shake=Math.max(0,(b.shake||0)-dt);if(w.rain&&!b.shake&&b.state!=='NAP'&&w.rng()<dt*.19)b.shake=.65;
  for(const p of w.plants)p.growth=Math.min(1,p.growth+dt*(w.rain?2.6:1)/27);
  for(let i=w.food.length-1;i>=0;i--){const p=w.food[i];integrate(p,w,dt);if(p.age>(p.afloat?22:65))w.food.splice(i,1);}
  for(let i=w.bits.length-1;i>=0;i--){const p=w.bits[i];p.life-=dt;if(p.life<=0){w.bits.splice(i,1);continue;}p.vy-=4*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;}
  for(let i=w.rings.length-1;i>=0;i--){if((w.rings[i].age+=dt)>1.6)w.rings.splice(i,1);}
  if(w.call&&(w.call.age+=dt)>.9)w.call=null;
  if(b.state==='GRABBED'){b.step+=dt*10;return;}
  b.hunger=clamp(b.hunger+dt*.009,0,1);b.thirst=clamp(b.thirst+dt*.012,0,1);
  if(!['GRABBED','AIRBORNE','EAT'].includes(b.state)&&w.food.some(p=>p.age>.22)&&(b.state!=='SEEK_FOOD'||!w.food.includes(b.goal)))next(w,b);
  if(b.state==='SEEK_FOOD'&&!w.food.includes(b.goal)&&!w.plants.includes(b.goal))next(w,b);
  if(b.state==='EAT'){
    if(b.ageState>b.until){if(w.food.includes(b.goal))w.food.splice(w.food.indexOf(b.goal),1);else if(w.plants.includes(b.goal))b.goal.growth=0;
      w.sound?.('peck',.85);emit(w,b.x+Math.cos(b.yaw)*.6,b.y-.15,b.z+Math.sin(b.yaw)*.6,7,'grain');b.hunger=Math.max(0,b.hunger-.42);b.goal=null;next(w,b);}
  }else if(b.state==='DRINK'){
    b.thirst=Math.max(0,b.thirst-dt*.34);if(b.ageState>b.until){b.goal={x:pond.x,z:pond.z};enter(b,'SWIM',3.2);}
  }else if(b.state==='NAP'){
    if(w.night<.54||b.hunger>.57||b.thirst>.65)next(w,b);
  }else if(['REST','PREEN','WATCH'].includes(b.state)){if(b.ageState>b.until)next(w,b);}
  else if(b.state!=='AIRBORNE'&&b.goal){
    const d=near(b,b.goal),desired=Math.atan2(b.goal.z-b.z,b.goal.x-b.x);
    b.yaw+=clamp(angleDelta(b.yaw,desired),-3*dt,3*dt);
    if(d<.72||(b.until>0&&b.ageState>b.until)){
      if(b.state==='SEEK_FOOD'&&(w.food.includes(b.goal)||w.plants.includes(b.goal)))enter(b,'EAT',1.15);
      else if(b.state==='SEEK_WATER')enter(b,'DRINK',2.1);
      else if(b.state==='BEDTIME'&&!b.afloat&&w.night>.76){b.goal=null;enter(b,'NAP');}
      else next(w,b);
    }else{const speed=b.afloat?.93:1.15;
      b.vx+=(Math.cos(b.yaw)*speed-b.vx)*Math.min(1,dt*12);
      b.vz+=(Math.sin(b.yaw)*speed-b.vz)*Math.min(1,dt*12);
    }
  }
  integrate(b,w,dt);b.step+=dt*(1+Math.hypot(b.vx,b.vz)*7);
  if(b.state==='AIRBORNE'&&(b.grounded||b.afloat)&&Math.abs(b.vy)<1)next(w,b);
  if(b.afloat&&Math.hypot(b.vx,b.vz)>.28&&Math.floor(w.clock*1.5)!==Math.floor((w.clock-dt)*1.5))ring(w,b.x,b.z,.58);
}
