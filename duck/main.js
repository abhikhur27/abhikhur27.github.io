import {Grid,daylight} from './renderer.js';
import {clamp,makeWorld} from './world.js';
import {spawnDuck,advance} from './brain.js';
import {drawScene} from './duck.js';
import {attachInput} from './input.js';
import {PondAudio} from './audio.js';

const canvas=document.querySelector('canvas'),spoken=document.getElementById('announce');
const g=new Grid(canvas),w=makeWorld(),b=spawnDuck();
const touch=matchMedia('(pointer:coarse)').matches;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');w.reduced=reduced.matches;
const audio=new PondAudio();w.sound=(kind,level)=>audio.event(kind,level);
const ui={help:true,speed:0,started:false,say:s=>{spoken.textContent=s;},
 dismiss(key){this.help=false;if(!this.started){this.started=true;audio.enable(key!=='m');}else if(key==='m')this.mute();if(key==='v')this.detail();},
 resumeSound(){if(audio.enabled&&audio.ctx?.state==='suspended')audio.enable(true);},
 mute(){audio.enable(!audio.enabled);this.say(audio.enabled?'Sound on':'Sound off');},
 music(){audio.toggleMusic();this.say(audio.music?'Music on':'Music off');},
 detail(){g.density=g.density==='high'?'classic':'high';g.resize();this.say('Density '+g.density);}
};
const input=attachInput(canvas,g,w,b,ui);
const clean=new AbortController(),opt={signal:clean.signal};
let sunTime=1.88,frame=0,last=0,acc=0,frames=0,span=0,fps=60,gone=false,resized=false;
const step=1/90,speeds=[.032,.29,0];
function overlay(){
 const width=g.cols,height=g.rows;
 if(ui.help){
   const items=['duck pond','','duck     tap to quack · drag to toss','frog     tap to croak · drag to move','shore    drop grain','water    poke · flick to skip a stone','',
     touch?'two fingers     orbit + pinch':'right drag or arrows    orbit',
     touch?'R rain   P stone   S sky   H help':'wheel  zoom     F  feed     C  croak',
     ...(touch?[]:['R  rain   P  stone   S  sky speed','space  quack         H  help']),'M  sound   V  density   B  music','',touch?'[ tap to start ]':'[ click or press any key ]'];
   let lines=items;if(height<items.length+4||width<40)lines=['duck pond','duck / frog: tap or drag','shore: grain · water: ripple','flick water: skip a stone',touch?'two fingers: orbit + zoom':'right drag: orbit · wheel: zoom','R rain · P stone · S sky · H help','M sound · V density · B music','[ tap or press any key ]'];
   const W=Math.min(width,Math.max(...lines.map(s=>s.length))+4),H=lines.length+2;
   const col=width>96?3:Math.max(0,(width-W)>>1),row=height>34?Math.min(height-H-2,Math.ceil(height*.11)):Math.max(0,(height-H)>>1);
   const ctx=g.ctx;ctx.fillStyle='#000';ctx.fillRect(col*g.cw,row*g.ch,W*g.cw,H*g.ch);
   g.text(col,row,'┌'+'─'.repeat(Math.max(0,W-2))+'┐','#777e72');
   lines.forEach((s,i)=>{g.text(col,row+i+1,'│','#777e72');g.text(col+W-1,row+i+1,'│','#777e72');g.text(col+2,row+i+1,s.slice(0,Math.max(0,W-4)),i===0?'#e0d8bb':i===lines.length-1?'#e3c785':'#bbc1af');});
   g.text(col,row+H-1,'└'+'─'.repeat(Math.max(0,W-2))+'┘','#777e72');return;
 }
 const status=b.state.toLowerCase().replace('_',' ')+' | hunger '+Math.round(b.hunger*100)+' | thirst '+Math.round(b.thirst*100)+' | food '+w.food.length+' | '+fps+' fps';
 const mini=b.state.toLowerCase()+' | h:'+Math.round(b.hunger*100)+' t:'+Math.round(b.thirst*100)+' f:'+w.food.length+' | '+fps+'fps';
 const room=width-(touch?26:1),sound='sound '+(audio.enabled&&audio.ctx?.state==='running'?'on':'off');
 const txt=(sound+' · '+(status.length+sound.length+4<=room?status:mini)).slice(0,room);
 g.ctx.fillStyle='#000';g.ctx.fillRect(0,(height-1)*g.ch,(txt.length+2)*g.cw,g.ch);
 g.text(1,height-1,txt,'#818979');
 if(touch)g.text(width-24,height-1,'[M] [V] [R] [P] [S] [H]','#a6a998');
}
function render(){
 const sun=daylight(sunTime);w.night=sun.night;g.begin(w,b,sun);const calls=drawScene(g,w,b);
 g.outline();g.flush();
 for(const call of calls){const [c,r,z]=call.p,idx=g.idx(c,r);if(idx>=0&&g.depth[idx]>=z-.1)g.text(Math.floor(c)-(call.txt.length>>1),Math.floor(r),call.txt,'#bfccab');}
 overlay();
}
function loop(now){
 if(gone||document.hidden){frame=0;return;}
 if(resized){g.resize();resized=false;}
 const elapsed=last?(now-last)/1000:0;last=now;
 const dt=clamp(elapsed,0,.075);span+=elapsed;frames++;
 if(span>=.8){fps=Math.round(frames/span);frames=0;span=0;}
 w.reduced=reduced.matches;input.tick(dt);sunTime+=dt*speeds[ui.speed]*(w.reduced&&ui.speed===0?.45:1);
 if(!ui.help){acc+=dt;while(acc>=step){advance(w,b,step);acc-=step;}}
 if(!ui.help&&b.state!=='GRABBED'&&b.state!=='AIRBORNE'){
   const dx=b.x-g.focus[0],dz=b.z-g.focus[2],d=Math.hypot(dx,dz);
   const leash=Math.min(2.15,g.camera.dist*.17);
   if(d>leash+.06){const k=(d-leash)/d;g.focus[0]+=dx*k;g.focus[2]+=dz*k;}
 }
 audio.tick(w.night,w.rain);render();frame=requestAnimationFrame(loop);
}
const resize=new ResizeObserver(()=>{resized=true;});resize.observe(canvas);
const stop=()=>{cancelAnimationFrame(frame);frame=0;last=0;acc=0;input.clear();audio.visibility(true);};
const start=()=>{if(!gone&&!document.hidden&&!frame){audio.visibility(false);last=0;frame=requestAnimationFrame(loop);}};
document.addEventListener('visibilitychange',()=>document.hidden?stop():start(),opt);
window.addEventListener('pagehide',e=>{stop();if(!e.persisted){gone=true;audio.close();input.dispose();resize.disconnect();clean.abort();}},opt);
window.addEventListener('pageshow',start,opt);
start();
