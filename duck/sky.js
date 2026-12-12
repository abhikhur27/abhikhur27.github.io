import {smooth,mix,clamp,rand32,TAU} from './world.js';
const rand=rand32(1997);
const stars=Array.from({length:970},()=>{const a=rand()*TAU,y=.022+rand()*.95,r=Math.sqrt(1-y*y);return [Math.cos(a)*r,y,Math.sin(a)*r,rand()*8,rand()];});
const clouds=Array.from({length:20},()=>[rand()*TAU,.03+rand()*.26,rand()*5,4+Math.floor(rand()*8)]);
export function daylight(t){
  const a=Math.cos(t),b=Math.sin(t),h=.175,flat=Math.sqrt(1-h*h),az=.31;
  const sunDir=[-Math.cos(az)*a-Math.sin(az)*flat*b,h*b,Math.sin(az)*a-Math.cos(az)*flat*b];
  const moonDir=sunDir.map(x=>-x),alt=sunDir[1],day=smooth(-.055,.055,alt),night=1-day;
  return {sunDir,moonDir,day,night,dir:alt>=0?sunDir:moonDir,noon:smooth(.005,.165,alt),dusk:1-smooth(.005,.15,Math.abs(alt)),
    solar:smooth(-.065,.06,alt),lunar:1-smooth(-.06,.065,alt)};
}
export const lightOn=(sun,x,y,z)=>{const d=sun.sunDir;x=x*d[0]+y*d[1]+z*d[2];return Math.max(x,0)*sun.solar+Math.max(-x,0)*sun.lunar;};
export function sky(g,w,sun){
  const t=w.clock,slow=w.reduced?0:t;
  function place(x,y,z,ch,mat,l){const p=g.project([g.eye[0]+x*80,g.eye[1]+y*80,g.eye[2]+z*80]);if(p&&y>0)g.write(g.idx(p[0],p[1]),p[2],ch,mat,l);}
  // The horizon gets a few rows of atmospheric ink, never a painted backdrop.
  for(const [i,h,k] of g.haze)g.write(i,105,k>.82?'_':'.',sun.night>.54?'moon':'haze',(.15+.35*sun.dusk)*(1-h));
  if(sun.night>.015){
    for(const [x,y,z,phase,k] of stars){const l=(.44+.4*k+.13*Math.sin(slow*1.8+phase))*sun.night;if(l>.16)place(x,y,z,k>.93?'*':k>.80?'+':k>.61?"'":'.','moon',l);}
    const u=(slow%27)-11;if(u>=0&&u<.85&&sun.night>.65){for(let i=0;i<5;i++)place(-.54+u*.57-i*.017,.21-u*.14+i*.005,-1,i?'-':'*','moon',.96-i*.14);}
  }
  for(const [a,h,phase,n] of clouds){const drift=a+slow*.009;for(let j=0;j<n;j++){
    const u=j/(n-1),ang=drift+j*.017,y=h+Math.sin(phase+u*4)*.014;
    place(Math.sin(ang),y,Math.cos(ang),' .-~=~-. '[Math.floor(u*8)],sun.night>.5?'mist':'haze',(.22+.30*Math.sin(u*Math.PI))*(w.rain?.67:1));
  }}
  for(const [dir,moon] of [[sun.sunDir,false],[sun.moonDir,true]]){
    if(dir[1]<-.035)continue;const p=g.project(g.eye.map((v,i)=>v+dir[i]*66));if(!p)continue;
    const rad=Math.max(1.7,g.f*(moon?.053:.047)),aspect=g.ch/g.cw;
    for(let y=Math.floor(p[1]-rad);y<=p[1]+rad;y++)for(let x=Math.floor(p[0]-rad*aspect);x<=p[0]+rad*aspect;x++){
      const u=(x+.5-p[0])/(rad*aspect),v=(y+.5-p[1])/rad,rr=u*u+v*v;if(rr>1)continue;
      const cr=(u-.16)**2+(v+.30)**2<.04||(u+.32)**2+(v-.24)**2<.026;
      const l=moon?clamp(.68+.3*Math.sqrt(1-rr)-.23*u-(cr?.29:0),.26,1):1-rr*.18;
      g.write(g.idx(x,y),p[2]-.1,moon?(cr?'o':u>.53?':':rr>.8?'o':'@'):(rr>.8?'0':'@'),moon?'moon':'gold',l);
    }
  }
}
