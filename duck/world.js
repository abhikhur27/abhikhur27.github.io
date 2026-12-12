export const TAU = Math.PI * 2;
export const clamp = (v,a,b) => Math.min(b,Math.max(a,v));
export const mix = (a,b,t) => a + (b-a)*t;
export const smooth = (a,b,x) => { const t = clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
export const pond = { x: 2.1, z: -1.3, rx: 4.9, rz: 3.15, level: -.26 };
export function pd(x,z){return Math.hypot((x-pond.x)/pond.rx,(z-pond.z)/pond.rz);}
export function land(x,z){
  const d=pd(x,z);
  return -.98 + 1.24*smooth(.7,1.2,d) + smooth(.9,1.5,d)*(.21*Math.sin(x*.47+z*.3)+.13*Math.cos(z*.77-x*.21));
}
export function island(x,z){return (x/12)**2+(z/8.5)**2 < 1+.042*Math.sin(x*1.3)*Math.cos(z*.82);}
export const wet = (x,z) => land(x,z)<pond.level;
export const surface = (x,z) => Math.max(land(x,z),pond.level);
export const angleDelta = (a,b) => Math.atan2(Math.sin(b-a),Math.cos(b-a));
export function rand32(seed){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
export function makeWorld(seed=9239){
  const rng=rand32(seed), plants=[], rocks=[];
  const place=(arr,n,fn)=>{while(arr.length<n){const x=rng()*21-10.5,z=rng()*14-7;if(!island(x,z)||pd(x,z)<1.03||Math.hypot(x+1.9,z-1.5)<1.65)continue;arr.push(fn(x,z));}};
  place(plants,19,(x,z)=>({x,z,y:land(x,z),growth:.45+rng()*.55,seed:rng()*TAU}));
  for(const [x,z,seed] of [[-3.8,2.12,.7],[-3.52,2.23,1.2],[-3.66,1.94,.2],[1.25,2.76,.82]]){
    plants.push({x,z,y:land(x,z),growth:.94,seed});}
  place(rocks,8,(x,z)=>({x,z,y:land(x,z),size:.19+rng()*.33,seed:rng()*TAU}));
  const reeds=[];
  for(const angle of [-1.32, .36, 2.93, -2.27]){
    for(let i=0;i<9;i++){const a=angle+rng()*.18,d=1.02+rng()*.1,x=pond.x+Math.cos(a)*pond.rx*d,z=pond.z+Math.sin(a)*pond.rz*d;
      reeds.push({x,z,y:land(x,z),h:.26+rng()*.39,seed:rng()*TAU});}
  }
  const stone={x:4.8,z:1.24,y:surface(4.8,1.24),size:.77,seed:4,basking:true};
  rocks.push(stone);
  const pads=[[.55,.45,.64],[2.3,1.05,.58],[4,-1,.53],[.3,-2.65,.48]].map(([x,z,r],i)=>({x,z,homeX:x,homeZ:z,r,phase:i*2.3,vx:0,vz:0,wobble:0}));
  return {rng,plants,rocks,reeds,pads,stone,food:[],bits:[],rings:[],pebbles:[],clock:0,rain:false,night:0,
    frog:{x:pads[0].x,z:pads[0].z,y:pond.level+.08,pad:pads[0],state:'perched',wait:4.5,cool:0,croak:0,yaw:1.02}};
}
export function emit(w,x,y,z,n,kind){
  for(let i=0;i<n;i++){if(w.bits.length>=120)w.bits.shift();const a=w.rng()*TAU,s=.3+w.rng()*1.5;
    w.bits.push({x,y,z,vx:Math.cos(a)*s,vz:Math.sin(a)*s,vy:.8+w.rng()*2,life:.25+w.rng()*.5,kind});}
}
export function ring(w,x,z,size=1){if(w.rings.length>=16)w.rings.shift();w.rings.push({x,z,age:0,size});}
export function wake(b){if(b.state==='NAP'||b.state==='BEDTIME'){b.state='REST';b.until=1.8;b.ageState=0;b.goal=null;}b.awake=3;}
export function quack(w,b,level=1){wake(b);w.call={x:b.x+Math.cos(b.yaw)*.84,y:b.y+1.45,z:b.z+Math.sin(b.yaw)*.84,age:0};b.callTime=.42;w.sound?.('quack',level);}
export const padY=(p,t)=>pond.level+.057+Math.sin(t*2+p.phase)*(.019+p.wobble*.045);
export function frogFloor(w,x,z){
 const pad=w.pads.find(p=>Math.hypot(p.x-x,p.z-z)<p.r);
 const stone=Math.hypot((x-w.stone.x)/1.08,(z-w.stone.z)/.80)<.86;
 return {pad,y:pad?padY(pad,w.clock):stone?w.stone.y+.08+w.stone.size*.43*.61:surface(x,z)+.025};
}
export function insect(t,i=0){return [1.15+1.25*Math.sin(t*.85+i*4)+.23*Math.cos(t*3+i),.66+.15*Math.sin(t*2+i),1.50+.62*Math.cos(t*1.09+i*4)];}
