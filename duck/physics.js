import {clamp,land,wet,pond,island,emit,ring,TAU,frogFloor,padY,surface} from './world.js';
// A body carries linear velocity, orientation and angular velocity about its three local axes.
// Collision uses a short hull; self-righting and buoyancy act as damped springs.
export function makeBody(x,y,z,food=false){
  return {x,y,z,vx:0,vy:0,vz:0,yaw:food?0:-.38,pitch:0,roll:0,wx:0,wy:0,wz:0,
    food,clearance:food?.075:.51,grounded:false,afloat:false,age:0};
}
export function drop(w,x,z){
  if(!island(x,z))return null;
  if(w.food.length>=48)w.food.shift();
  const b=makeBody(x,Math.max(land(x,z),pond.level)+1.65,z,true);
  b.vx=(w.rng()-.5)*.35;b.wx=4;b.wz=2;w.food.push(b);return b;
}
export function integrate(b,w,dt){
  b.age+=dt;
  const ground=land(b.x,b.z),water=wet(b.x,b.z),floor=ground+b.clearance;
  const rest=pond.level+(b.food?.035:.24);
  const was=b.afloat, entry=b.vy; b.grounded=false;
  b.afloat=water&&b.y<rest+.12;
  if(b.afloat&&!was&&entry<-.75){ring(w,b.x,b.z,b.food?.45:1.35);emit(w,b.x,pond.level+.04,b.z,b.food?3:14,'water');w.sound?.('water',b.food?.28:Math.min(1.4,-entry*.22));}
  let ay=-10.2;
  if(b.afloat){
    const bob=.035*Math.sin(w.clock*2.7+b.z);
    ay+=(rest+bob-b.y)*40+10.2-b.vy*6;
    const drag=Math.exp(-2.4*dt);b.vx*=drag;b.vz*=drag;
  }
  b.vy+=ay*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
  if(!island(b.x,b.z)){const k=.97/Math.max(.97,Math.hypot(b.x/12,b.z/8.5));b.x*=k;b.z*=k;b.vx*=-.24;b.vz*=-.24;}
  const bottom=land(b.x,b.z)+b.clearance;
  if(b.y<=bottom){
    if(b.food&&!water&&!b.landed){b.landed=true;w.sound?.('tap',.78);}
    b.y=bottom;
    if(b.vy<-.95&&!b.afloat){b.wx+=clamp(b.vz*.3,-1,1);b.wz-=clamp(b.vx*.3,-1,1);b.vy*=-.21;}
    else {b.vy=Math.max(0,b.vy);b.grounded=true;}
    const f=Math.exp(-(b.food?6:3.7)*dt);b.vx*=f;b.vz*=f;
  }
  const contact=b.grounded||b.afloat;
  b.wx+=(-b.pitch*(contact?31:7)-b.wx*(contact?7:1.7))*dt;
  b.wz+=(-b.roll*(contact?31:7)-b.wz*(contact?7:1.7))*dt;
  b.wy*=Math.exp(-(contact?7:1)*dt);
  b.pitch+=b.wx*dt;b.roll+=b.wz*dt;b.yaw+=b.wy*dt;
}
export function toss(b,vx,vy,vz){
  b.vx=clamp(vx,-9,9);b.vy=clamp(vy,-5,8);b.vz=clamp(vz,-9,9);
  b.wx=clamp(vz*.55,-4,4);b.wz=clamp(-vx*.55,-4,4);b.wy=clamp(vx*.24,-2,2);
  b.grounded=b.afloat=false;b.state='AIRBORNE';b.ageState=0;
}
export function skipStone(w,x=pond.x-1,z=pond.z+.4,dx=1,dz=-.2){
 if(!wet(x,z))return;
 const len=Math.hypot(dx,dz)||1;w.pebbles.push({x,z,y:pond.level+.06,vx:dx/len*2.7,vz:dz/len*2.7,vy:1.8,hits:0});
 if(w.pebbles.length>8)w.pebbles.shift();ring(w,x,z,.42);
 w.sound?.('water',.28);
}
export function hop(w,x,z,happy=false){
 const f=w.frog,len=Math.hypot(x-f.x,z-f.z);f.pad=null;f.state='hopping';f.elapsed=0;
 f.from=[f.x,f.y,f.z];f.to=[x,z];f.duration=clamp(.37+len*.16,.42,1.05);f.height=.25+len*.17+(happy?.36:0);
 if(len>.05)f.yaw=Math.atan2(z-f.z,x-f.x);
}
export function croak(w,jump=false,level=1){
 const f=w.frog;f.croak=1.25;w.sound?.('croak',level);
 if(jump&&f.state!=='held')hop(w,f.x,f.z,true);
}
export function stepPond(w,b,dt){
 const f=w.frog;
 for(const p of w.pads){
   const dx=p.x-b.x,dz=p.z-b.z,d=Math.hypot(dx,dz)||.01,push=b.afloat&&d<1.5?(1.5-d)*.37:0;
   p.vx+=((p.homeX-p.x)*1.1-p.vx*1.45+push*dx/d)*dt;p.vz+=((p.homeZ-p.z)*1.1-p.vz*1.45+push*dz/d)*dt;
   p.x+=p.vx*dt;p.z+=p.vz*dt;p.wobble=Math.max(0,p.wobble-dt*.85);
 }
 f.croak=Math.max(0,f.croak-dt);f.cool=Math.max(0,f.cool-dt);
 if(f.state==='hopping'){
   f.elapsed+=dt;const u=Math.min(1,f.elapsed/f.duration),[x,z]=f.to,floor=frogFloor(w,x,z);
   f.x=f.from[0]+(x-f.from[0])*u;f.z=f.from[2]+(z-f.from[2])*u;
   f.y=f.from[1]+(floor.y-f.from[1])*u+4*f.height*u*(1-u);
   if(u===1){f.state='perched';f.wait=2.5+w.rng()*3.5;f.cool=1.7;f.pad=floor.pad;
    if(f.pad){f.pad.wobble=1;f.pad.vx+=.22*Math.cos(f.yaw);f.pad.vz+=.22*Math.sin(f.yaw);}
    if(wet(x,z)){ring(w,x,z,.57);emit(w,x,f.y,z,4,'water');w.sound?.('water',.30);}}
 }else if(f.state==='perched'){
   if(f.pad){f.x=f.pad.x;f.z=f.pad.z;f.y=padY(f.pad,w.clock);}
   const near=Math.hypot(f.x-b.x,f.z-b.z),dodge=near<1.35&&!f.cool;
   if((f.wait-=dt)<0||dodge){
     const spots=[...w.pads,w.stone].filter(p=>Math.hypot(p.x-f.x,p.z-f.z)>.35);
     const dist=p=>Math.hypot(p.x-b.x,p.z-b.z);
     if(dodge)spots.sort((a,c)=>dist(c)-dist(a));else if(w.rng()<.46)spots.sort((a,c)=>dist(a)-dist(c));else spots.sort((a,c)=>Math.hypot(a.x-f.x,a.z-f.z)-Math.hypot(c.x-f.x,c.z-f.z));
     const target=spots[0];if(target){if(dodge||w.night>.6||w.rain)croak(w);hop(w,target.x,target.z);}
   }else if(!f.croak&&w.rng()<dt*(w.rain?.48:w.night>.6?.21:.025))croak(w);
 }
 if(w.rain&&Math.floor(w.clock*6)!==Math.floor((w.clock-dt)*6)){
   const a=w.rng()*TAU,r=Math.sqrt(w.rng())*.85;ring(w,pond.x+pond.rx*r*Math.cos(a),pond.z+pond.rz*r*Math.sin(a),.28);
 }
 for(let i=w.pebbles.length-1;i>=0;i--){
   const p=w.pebbles[i];p.vy-=7.2*dt;p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;
   if(p.y<=surface(p.x,p.z)){if(!wet(p.x,p.z)){w.pebbles.splice(i,1);continue;}
    p.y=pond.level+.01;ring(w,p.x,p.z,.65-p.hits*.10);w.sound?.('water',.46-p.hits*.085);p.hits++;
    if(p.hits>=4){w.pebbles.splice(i,1);continue;}p.vy=Math.abs(p.vy)*.70;p.vx*=.74;p.vz*=.74;}
 }
}
