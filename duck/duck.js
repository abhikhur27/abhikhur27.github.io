import {AXES} from './renderer.js';
import {TAU,pond,wet,surface,padY,insect} from './world.js';
import {lobe} from './field.js';
function rotate([x,y,z],yaw=0,lift=0,bank=0){
  const ca=Math.cos(lift),sa=Math.sin(lift),cb=Math.cos(bank),sb=Math.sin(bank),cy=Math.cos(yaw),sy=Math.sin(yaw);
  const X=x*ca-y*sa,Y=x*sa+y*ca,Z=Y*sb+z*cb;
  return [X*cy-Z*sy,Y*cb-z*sb,X*sy+Z*cy];
}
export function drawDuck(g,b,t){
  const s=b.state,grab=s==='GRABBED',air=s==='AIRBORNE',flying=grab||air,swim=b.afloat;
  const moving=Math.min(1,Math.hypot(b.vx,b.vz)),stride=Math.sin(b.step);
  const bob=flying?0:Math.abs(stride)*moving*.06;
  const pitch=b.pitch+(air?-.08:0),roll=b.roll+stride*moving*(swim?.035:.073)+(b.shake?Math.sin(b.shake*57)*.15*Math.sin(Math.PI*b.shake/.65):0);
  const scale=1.24,root=[b.x,b.y+.09+bob-(s==='NAP'?.15:s==='REST'?.07:0),b.z];
  const trans=p=>{const q=rotate(p,b.yaw,pitch,roll);return q.map((v,i)=>v*scale+root[i]);};
  function part(p,r,mat,yaw=0,tilt=0,bank=0,shine=.22){
    const axes=AXES.map(a=>rotate(rotate(a,yaw,tilt,bank),b.yaw,pitch,roll));g.oval(trans(p),r.map(v=>v*scale),axes,mat,shine,1);
  }
  const dip=s==='EAT'?.63+.23*Math.sin(t*12):s==='DRINK'?.69+.14*Math.sin(t*5):0;
  const tuck=s==='NAP',preen=s==='PREEN'||tuck,bug=insect(t),tracking=Math.atan2(bug[2]-b.z,bug[0]-b.x)-b.yaw;
  const turn=preen?(tuck?2.65:1.98+.28*Math.sin(t*4)):Math.abs(b.look)>.04?b.look:s==='WATCH'?Math.atan2(Math.sin(tracking),Math.cos(tracking))*.76:.12*Math.sin(t*1.5);
  const neck=[.41,.35,0],head=[neck[0]+(preen?(tuck?-.35:-.18):.22)+dip*.48,neck[1]+(tuck?.34:.68)-dip+.032*Math.sin(b.step*2)*moving,preen?.22:.025*Math.sin(t)];
  head[2]+=.095*b.look;head[1]+=.055*Math.abs(b.look);
  const body=[lobe(-.10,.12,0,.96,.51,.49,0),lobe(.40,.21,0,.54,.48,.45,.13,1,0,.14),
    lobe(-.94,.26,0,.46,.145,.21,.115,0,0,-.32)];
  for(let j=0;j<3;j++){const u=(j+.3)/3;
    body.push(lobe(neck[0]+(head[0]-neck[0])*u-.095*Math.sin(TAU*u),neck[1]+(head[1]-neck[1])*u,head[2]*u,j===1?.244:.222,.22,j===1?.25:.218,.074,j===0?.95:0,j===2?.92:0));}
  body.push(lobe(...head,.39,.375,.355,.09,0,1));
  g.organic(root,AXES.map(a=>rotate(a,b.yaw,pitch,roll)),scale,[-1.44,-.42,-.52,Math.max(.99,head[0]+.42),Math.max(.77,head[1]+.404),Math.max(.52,head[2]+.39)],body,null,1);
  for(const sign of [-1,1]){
    const flap=flying?.58+.48*Math.sin(t*17):.04;
    part([-.28,.26+flap*.23,sign*(.355+flap*.24)],[.77,.235+flap*.13,.15+flap*.2],'wing',sign*flap*.40,.11,sign*flap*.72,.36);
    part([-.48,.24+flap*.23,sign*(.487+flap*.32)],[.30,.074,.043],'teal',sign*flap*.4,.08,sign*flap*.72,.75);
  }
  const hPart=(off,r,mat,tilt,gloss)=>{const p=rotate(off,turn,-dip*.59);part(p.map((v,i)=>v+head[i]),r,mat,turn,-dip*.59+tilt,0,gloss);};
  hPart([.474,-.092,0],[.306,.103,.202],'gold',-.06,.86);
  if(b.callTime>0)hPart([.45,-.20,0],[.25,.05,.174],'foot',-.22,.42);
  for(const sign of [-1,1]){
    hPart([.16,.065,sign*.302],[.095,tuck?.025:.088,.061],'ink',0,.03);
    const p=rotate([.178,.088,sign*.366],turn,-dip*.59),e=trans(p.map((v,i)=>v+head[i]));
    if(!tuck)g.point(...e,'*','petal',1,1);
    const swing=(sign*stride)*(flying?.80:swim?.64:moving*.50);
    const foot=[.03+Math.sin(swing)*.28,-.265-(flying?.13:0)+Math.max(0,sign*stride)*moving*.075,sign*.21];
    part(foot,[.067,.17,.067],'foot',0,swing);
    part([foot[0]+.082,foot[1]-.133,foot[2]],[.218,.065,.131],'foot',0,-swing*.56);
    for(const k of [-1,0,1])part([foot[0]+.21,foot[1]-.14,foot[2]+k*.086],[.123,.045,.043],'foot',k*.24,-swing*.56);
  }
  if(wantsTwinkle(t)){const e=trans([head[0]+.04,head[1]+.32,head[2]+.13]);
    const n=rotate([.12,.84,.52],b.yaw,pitch,roll),l=g.sun.dir;
    const eye=g.eye.map((v,i)=>v-e[i]),len=Math.hypot(...eye);
    const h=l.map((v,i)=>v+eye[i]/len),alignment=n.reduce((a,k,i)=>a+k*h[i],0)/Math.hypot(...h);
    if(alignment>.85)g.point(...e,'*','cream',1,1);
  }
}
const wantsTwinkle=t=>Math.sin(t*5.3)>.82;
const frogBody=[lobe(-.08,.18,0,.39,.235,.33),lobe(.18,.28,0,.27,.21,.30,.085),
 lobe(-.23,.13,-.23,.25,.13,.16,.055),lobe(-.23,.13,.23,.25,.13,.16,.055)];
function drawFrog(g,w){
 const f=w.frog,axes=AXES.map(a=>rotate(a,f.yaw)),root=[f.x,f.y,f.z],p=(x,y,z)=>rotate([x,y,z],f.yaw).map((v,i)=>v+root[i]);
 g.organic(root,axes,1,[-.55,-.09,-.47,.51,.54,.47],frogBody,'frog',2);
 for(const s of [-1,1]){
  g.oval(p(.16,.44,s*.23),[.143,.178,.145],axes,'frog',.22,2);
  g.oval(p(.22,.48,s*.24),[.112,.112,.116],axes,'petal',.1,2);
  g.oval(p(.295,.49,s*.26),[.074,.077,.071],axes,'ink',.06,2);g.point(...p(.348,.523,s*.278),'.','moon',1,2);
  g.point(...p(.30,.035,s*.27),'v','pad',.81,2);
 }
 for(const s of [-1,0,1])g.point(...p(.439,.228+s*s*.032,s*.112),s===0?'_':s===1?'/':'\\','ink',.9,2);
 if(f.croak>.35){const u=Math.sin(f.croak*14)*.035;g.oval(p(.33,.18,0),[.125+u,.095+u,.18],axes,'petal',.33,2);}
}
function wildlife(g,w){
 const t=w.reduced?0:w.clock;
 if(w.night<.70)for(let j=0;j<2;j++){const [x,y,z]=insect(t,j);
  g.point(x,y,z,'>','teal',.84);g.point(x-.09,y+.065*Math.sin(t*16+j),z,'v','petal',.76);}
 if(w.night>.12)for(let j=0;j<14;j++){const phase=j*4.12,l=.5+.48*Math.sin(t*1.6+phase);if(l*w.night<.23)continue;
  const x=pond.x+Math.sin(phase)*4+Math.sin(t*.43+phase)*.42,z=pond.z+Math.cos(phase*1.72)*3+.36*Math.cos(t*.39+phase);
  g.point(x,surface(x,z)+.48+.24*Math.sin(t*.7+phase),z,l>.82?'*':'.','fire',l);}
 if(w.rain)for(let j=0;j<(w.reduced?18:66);j++){const phase=j*3.93,frac=(t*(.67+(j%4)*.1)+j*.618)%1;
  const x=Math.sin(phase)*8+(1-frac)*.82,z=Math.cos(phase*2.78)*5;
  g.point(x,surface(x,z)+(1-frac)*3.7,z,j%4?'/':'|','mist',.35+.16*(j%3));}
}
export function drawScene(g,w,b){
  for(const reed of w.reeds){
    const bend=Math.sin(w.clock*1.7+reed.seed)*.05;
    for(let j=0;j<4;j++){const u=j/3;g.point(reed.x+u*bend,reed.y+u*reed.h,reed.z,u===1?"'":'|','reed',.36+.26*u);}
  }
  for(const r of w.rocks){const s=r.size;
    for(const [dx,dy,dz,width] of [[.74,0,.20,.53],[-.46,0,.48,.47],[0,.08,0,1]]){
      g.oval([r.x+s*dx,r.y+dy,r.z+s*dz],[s*1.28*width,s*(r.basking?.43:.68)*width,s*width],AXES,'stone',.10,3,true);}}
  for(const p of w.plants){
    const k=Math.min(3,Math.floor(p.growth*4)),height=.09+.16*k,lean=Math.sin(w.clock*1.65+p.seed)*.07;
    const sprout=Math.floor(p.seed*2)%3,col=['petal','clover','poppy'][sprout];
    for(let j=0;j<=k;j++){const u=j/Math.max(1,k);g.point(p.x+lean*u,p.y+.045+height*u,p.z,j===0?'v':j===k&&k>1?['@','*','%'][sprout]:'|',j===k&&k>1?col:'pad',j===k?.89:.65,4);}
    if(k){g.point(p.x-.11,p.y+height*.48,p.z,'\\','pad',.69,4);g.point(p.x+.11,p.y+height*.54,p.z,'/','pad',.64,4);}
    if(k===3){g.point(p.x+.14+lean,p.y+height+.015,p.z,'o',col,.88,4);g.point(p.x+lean,p.y+height+.13,p.z,'.','gold',.95,4);}
  }
  for(const p of w.pads){
    const y=padY(p,w.clock);g.oval([p.x,y-.026,p.z],[p.r,.053,p.r*.77],AXES,'pad',.53,6);
    for(let j=1;j<5;j++)g.point(p.x+j*p.r*.18,y+.032,p.z-j*.045,'-','frog',.46,6);
    if(w.night<.56&&p.phase>1){g.point(p.x-.16,y+.10,p.z,'v','clover',.8,6);g.point(p.x-.16,y+.21,p.z,'*','petal',.95,6);}
  }
  for(const f of w.food){const a=AXES.map(v=>rotate(v,f.yaw,f.pitch,f.roll));
    if(!wet(f.x,f.z))g.oval([f.x+.045,surface(f.x,f.z)+.018,f.z+.045],[.25,.022,.15],AXES,'shadow',0);
    g.oval([f.x,f.y+.033,f.z],[.205,.125,.133],a,'gold',.55,5);g.point(f.x,f.y+.16,f.z,'*','gold',.96,5);}
  for(const p of w.pebbles)g.point(p.x,p.y,p.z,'o','stone',.93);
  drawFrog(g,w);wildlife(g,w);
  drawDuck(g,b,w.clock);
  for(const p of w.bits)g.point(p.x,p.y,p.z,p.kind==='water'?'+':'.',p.kind==='water'?'water':'gold',.83);
  const calls=[];
  if(w.call){const q=w.call;calls.push({p:g.project([q.x,q.y+q.age*.85,q.z]),txt:q.age<.62?'quack':') ) )'});}
  const f=w.frog;if(f.croak>0)calls.push({p:g.project([f.x,f.y+.82+(1.25-f.croak)*.3,f.z]),txt:f.croak>.56?'ribbit':'( )'});
  if(b.state==='NAP'){for(let j=0;j<2;j++){const u=(w.clock*.48+j*.5)%1;calls.push({p:g.project([b.x+.27*u,b.y+1.23+u*.70,b.z]),txt:u>.5?'Z':'z'});}}
  return calls.filter(q=>q.p);
}
