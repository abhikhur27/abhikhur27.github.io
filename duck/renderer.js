import {clamp,mix,land,island,pd,pond,surface,smooth,TAU} from './world.js';
import {field} from './field.js';
import {sky,lightOn} from './sky.js';
export {daylight} from './sky.js';

const RAMP='.,:;i1tfLCG08#@';
const BASE={cream:[236,218,168],green:[37,150,115],wing:[141,116,85],breast:[144,78,52],teal:[48,130,151],ink:[28,26,32],gold:[255,171,51],foot:[236,110,37],reed:[139,154,76],grass:[75,111,67],stone:[135,137,132],water:[62,138,157],berry:[211,133,76],shadow:[82,91,81]};
Object.assign(BASE,{frog:[131,189,70],pad:[62,142,99],moon:[175,207,255],mist:[103,132,169],haze:[208,174,146],clover:[247,135,182],poppy:[246,99,87],petal:[255,234,178],fire:[255,220,74]});
const feathers=[];
for(let a=0;a<7;a++)for(let b=0;b<7;b++){
 const key='f'+a+'_'+b;feathers.push(key);BASE[key]=BASE.cream.map((x,i)=>x+(BASE.breast[i]-x)*a/6+(BASE.green[i]-x)*Math.min(b,6-a)/6);
}
const chars=[...new Set([...RAMP,...' ~≈-_"\'/\\|*+%=o:v>zZ()'])];
export const v=(x,y,z)=>[x,y,z];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function noise(x,z){const n=Math.sin(x*12.9898+z*78.233)*43758.5453;return n-Math.floor(n);}
export class Grid {
 constructor(canvas){
   this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.camera={yaw:.29,pitch:.15,dist:9.6};
   this.focus=[canvas.clientWidth<600?-1.8:-.95,.75,canvas.clientWidth<600?1.3:.65];
   this.atlas=document.createElement('canvas');this.cacheKey='';this.lightKey='';this.density='high';this.resize();
 }
 resize(){
   const box=this.canvas.getBoundingClientRect(),W=Math.max(1,box.width),H=Math.max(1,box.height);
   const high=this.density==='high',mobile=W<600;
   const width=Math.max(mobile?(high?6:7.5):(high?4.75:6),W/(high?215:168),H/(high?170:136));
   const dpr=Math.min(2,devicePixelRatio||1);
   this.cw=Math.max(5,Math.round(width*dpr));this.ch=Math.round(this.cw*(high?1.67:1.76));
   this.canvas.width=Math.round(W*dpr);this.canvas.height=Math.round(H*dpr);
   this.cols=Math.max(1,Math.floor(this.canvas.width/this.cw));this.rows=Math.max(1,Math.floor(this.canvas.height/this.ch));
   this.frame=this.ctx.createImageData(this.canvas.width,this.canvas.height);
   this.pixels=new Uint32Array(this.frame.data.buffer);this.ink={};
   const atlas=this.atlas;atlas.width=chars.length*this.cw;atlas.height=this.ch;
   const ac=atlas.getContext('2d',{willReadFrequently:true});ac.font=Math.round(this.cw*1.56)+'px Consolas, monospace';ac.textAlign='center';ac.textBaseline='middle';ac.fillStyle='#fff';ac.imageSmoothingEnabled=false;
   chars.forEach((ch,i)=>ac.fillText(ch,(i+.5)*this.cw,this.ch*.5));
   const rgba=ac.getImageData(0,0,atlas.width,atlas.height).data;
   chars.forEach((ch,j)=>{const offsets=[],alpha=[];for(let y=0;y<this.ch;y++)for(let x=0;x<this.cw;x++){
     const a=Math.round(rgba[(y*atlas.width+j*this.cw+x)*4+3]/17);if(a){offsets.push(y*this.canvas.width+x);alpha.push(a);}
   }this.ink[ch.charCodeAt(0)]={off:Uint32Array.from(offsets),alpha:Uint8Array.from(alpha)};});
   const n=this.cols*this.rows;this.depth=new Float32Array(n);this.ids=new Uint8Array(n);this.glyphs=new Uint16Array(n);this.styles=new Uint16Array(n);
   this.rx=new Float32Array(n);this.ry=new Float32Array(n);this.rz=new Float32Array(n);
   this.cacheKey='';this.lightKey='';this.ctx.imageSmoothingEnabled=false;this.cameraFrame();
 }
 cameraFrame(){
   const {yaw,pitch,dist}=this.camera,key=[yaw,pitch,dist,...this.focus,this.cols,this.rows].join(':');
   if(key===this.cacheKey)return;this.cacheKey=key;
   const cp=Math.cos(pitch),sp=Math.sin(pitch),sy=Math.sin(yaw),cy=Math.cos(yaw);
   this.eye=[this.focus[0]+sy*cp*dist,this.focus[1]+sp*dist,this.focus[2]+cy*cp*dist];this.fwd=[-sy*cp,-sp,-cy*cp];this.right=[cy,0,-sy];this.up=cross(this.right,this.fwd);
   // Vertical FOV on landscape; cap the horizontal crop on narrow phones.
   this.f=Math.min(this.rows*1.25,this.cols*.9);this.fx=this.f*this.ch/this.cw;
   this.ground=[];this.haze=[];
   for(let r=0,i=0;r<this.rows;r++)for(let c=0;c<this.cols;c++,i++){
     const u=(c+.5-this.cols/2)/this.fx,w=(this.rows*.585-r-.5)/this.f;
     const a=this.rx[i]=this.fwd[0]+u*this.right[0]+w*this.up[0], b=this.ry[i]=this.fwd[1]+w*this.up[1], d=this.rz[i]=this.fwd[2]+u*this.right[2]+w*this.up[2];
     const p=this.trace(a,b,d);if(!p){if(b>-.012&&b<.085){const k=noise(Math.floor(Math.atan2(a,d)*170),Math.floor(b*100));if(k>.92+b*.55)this.haze.push([i,Math.max(0,b)/.085,k]);}continue;}
     const [x,y,z,t]=p,water=land(x,z)<pond.level, grain=noise(Math.floor(x*7),Math.floor(z*7));
     const normal=water?[0,1,0]:unit([land(x-.08,z)-land(x+.08,z),.16,land(x,z-.08)-land(x,z+.08)]);
     this.ground.push({i,x,z,t,water,k:grain,n:normal,band:pd(x,z),y});
   }
 }
 trace(a,b,d){
   if(b>=-.015)return null;
   const [ex,ey,ez]=this.eye;let t=-ey/b;
   for(let j=0;j<4;j++){if(t<=.1||t>65)return null;t=(surface(ex+a*t,ez+d*t)-ey)/b;}
   const x=ex+a*t,z=ez+d*t;return island(x,z)?[x,ey+b*t,z,t]:null;
 }
 pickGround(c,r){
   const i=this.idx(c,r);if(i<0)return null;return this.trace(this.rx[i],this.ry[i],this.rz[i]);
 }
 idx(c,r){c=Math.floor(c);r=Math.floor(r);return c>=0&&r>=0&&c<this.cols&&r<this.rows?r*this.cols+c:-1;}
 project(p){
   const q=[p[0]-this.eye[0],p[1]-this.eye[1],p[2]-this.eye[2]],z=dot(q,this.fwd);
   if(z<.05)return null;return [this.cols*.5+this.fx*dot(q,this.right)/z,this.rows*.585-this.f*dot(q,this.up)/z,z];
 }
 palette(sun){
   const k=Math.round(sun.noon*12)+':'+Math.round(sun.dusk*6)+':'+Math.round(sun.night*12);
   if(k===this.lightKey)return;this.lightKey=k;
   this.mats={};let j=0;this.tones=new Uint32Array(Object.keys(BASE).length*256);
   for(const [name,base] of Object.entries(BASE)){
     this.mats[name]=j*16;
     for(let l=0;l<16;l++){
       const light=l/15,shine=smooth(.72,1,light),cool=(1-light)*(.4+sun.dusk*.6);
       const color=base.map((ch,i)=>{const day=mix(ch*(.21+light*.94)*[1,.84+.16*sun.noon,.66+.34*sun.noon][i]+[6,8,24][i]*cool,[255,239+16*sun.noon,200+55*sun.noon][i],shine);
         const moon=mix(ch*(.23+light*.81)*[.68,.83,1.05][i]+[2,5,16][i],[195,223,255][i],shine*.93);
         return Math.round(clamp(name==='fire'?ch*(.44+light*.56):mix(day,moon,sun.night),0,255));});
       for(let a=1;a<16;a++){const f=a/15;this.tones[(j*16+l)*16+a]=(255<<24)|(Math.round(color[2]*f)<<16)|(Math.round(color[1]*f)<<8)|Math.round(color[0]*f);}
     } j++;
   }
 }
 write(i,t,ch,mat,l,id=0){
   if(i<0||t<=.05||t>=this.depth[i])return;
   this.depth[i]=t;this.glyphs[i]=ch.charCodeAt(0);this.styles[i]=this.mats[mat]+clamp(Math.round(l*15),0,15);this.ids[i]=id;
 }
 point(x,y,z,ch,mat,l,id=0){const p=this.project([x,y,z]);if(p)this.write(this.idx(p[0],p[1]),p[2],ch,mat,l,id);}
 begin(w,b,sun){
   this.cameraFrame();this.sun=sun;this.palette(sun);this.depth.fill(Infinity);this.glyphs.fill(0);this.ids.fill(0);
   const t=w.clock,[sx,sy,sz]=sun.dir;
   sky(this,w,sun);
   for(const p of this.ground){
     const {i,x,z,k,n,band}=p;let ch,mat,l;
     if(p.water){
       const a=Math.sin(x*3+z*5+t*2.5),s=Math.cos(z*8-x*2-t*2.1);
       const nx=.12*a,nz=.11*s,rx=this.rx[i],ry=this.ry[i],rz=this.rz[i],len=Math.hypot(rx,ry,rz);
       const incident=(nx*sx+sy+nz*sz)/(1+nx*nx+nz*nz);
       const reflection=clamp(-((2*incident*nx-sx)*rx+(2*incident-sy)*ry+(2*incident*nz-sz)*rz)/len,0,1);
       const gloss=Math.pow(reflection,94)*(.40+.60*(.5+.5*Math.sin(z*14-x*3+t*2.5)));
       let swell=0;for(const ring of w.rings){const d=Math.hypot(x-ring.x,z-ring.z);if(Math.abs(d-ring.age*ring.size*1.85)<.09)swell=Math.max(swell,1-ring.age/1.65);}
       const key=Math.abs(sun.day*2-1);
       l=.26+k*.035+(a+s+2)*.058+gloss*.80*key+swell*.52;ch=swell>.22?'~':gloss*key>.77?'+':gloss*key>.44?'=':a+s>1?'~':a+s>.19?'-':k>.74?'.':' ';mat=gloss*key>.46?(sun.night>.5?'moon':'haze'):'water';
     }else{
       const light=lightOn(sun,...n);
       l=.10+.26*light+.105*k;mat=band<1.12?'reed':'grass';
       const contour=Math.abs(Math.sin(p.y*20+band*.6));ch=k>.972?'"':k>.91?"'":contour<.09&&k>.48?'_':k>.77?',':k>.62?'.':' ';
     }
     const bx=x-b.x,bz=z-b.z,alt=Math.max(.15,b.y-p.y),shx=bx+sx*alt/(sy+.2),shz=bz+sz*alt/(sy+.2);
     if(shx*shx+shz*shz<1.12){l*=1-.55*Math.abs(sun.day*2-1);ch=k>.5?'.':' ';}
     this.write(i,p.t,ch,mat,l);
   }
 }
 // Exact ray/rotated-ellipsoid intersection. Inverse-transpose gradient gives world normal.
 oval(center,radii,axes,mat,gloss=.15,id=0,facets=false){
   const p=this.project(center);if(!p)return;const radius=Math.max(...radii);
   const pad=radius/Math.max(.1,p[2]-radius)*1.16;
   const c0=Math.max(0,Math.floor(p[0]-pad*this.fx)),c1=Math.min(this.cols,Math.ceil(p[0]+pad*this.fx)+1);
   const r0=Math.max(0,Math.floor(p[1]-pad*this.f)),r1=Math.min(this.rows,Math.ceil(p[1]+pad*this.f)+1);
   const delta=this.eye.map((v,i)=>v-center[i]),M=axes.map((a,j)=>a.map(v=>v/radii[j])),o=M.map(a=>dot(a,delta)),C=dot(o,o)-1,[sx,sy,sz]=this.sun.dir;
   for(let r=r0;r<r1;r++)for(let c=c0,i=r*this.cols+c0;c<c1;c++,i++){
     const x=this.rx[i],y=this.ry[i],z=this.rz[i],u=M[0][0]*x+M[0][1]*y+M[0][2]*z,h=M[1][0]*x+M[1][1]*y+M[1][2]*z,w=M[2][0]*x+M[2][1]*y+M[2][2]*z;
     const A=u*u+h*h+w*w,B=o[0]*u+o[1]*h+o[2]*w,D=B*B-A*C;if(D<0)continue;
     let t=(-B-Math.sqrt(D))/A;if(t<=.05||t>=this.depth[i])continue;
     // Slice the crown off boulders. The planar hit replaces the near curved
     // hit only while the ray is still inside the original ellipsoid.
     let flat=false;if(facets&&o[1]+t*h>.61){if(h>=-1e-8)continue;t=(.61-o[1])/h;
       if(t>=this.depth[i]||t>(-B+Math.sqrt(D))/A)continue;flat=true;}
     const a=o[0]+t*u,b=o[1]+t*h,d=o[2]+t*w;
     let nx=a*M[0][0]+b*M[1][0]+d*M[2][0],ny=a*M[0][1]+b*M[1][1]+d*M[2][1],nz=a*M[0][2]+b*M[1][2]+d*M[2][2];
     const nl=Math.hypot(nx,ny,nz);nx/=nl;ny/=nl;nz/=nl;if(flat){[nx,ny,nz]=axes[1];}
     let diffuse=lightOn(this.sun,nx,ny,nz);if(facets)diffuse=Math.round(diffuse*4)/4;
     const vl=Math.hypot(x,y,z),view=-(nx*x+ny*y+nz*z)/vl;
     const spec=Math.pow(Math.max(0,2*diffuse*view+(sx*x+sy*y+sz*z)/vl),22)*gloss;
     const rim=(1-clamp(view,0,1))**2*(.16+.35*diffuse);
     const fill=id===1||id===2||id===5?.145*Math.max(0,view):0;
     const l=clamp(.29+.48*diffuse+.16*Math.max(0,ny)+rim+spec+fill+(flat?.12:0),0,1);
     const g=spec>.38&&(i%7===0)?'*':view<.22?(ny>.65?'_':nx*nz<0?'/':'\\'):RAMP[Math.round(l*(RAMP.length-1))];
     this.write(i,t,g,mat,l,id);
   }
 }
 // Clip every ray to the posed figure's local box before marching. No terrain,
 // sky or empty screen cell outside the projected box evaluates a feather.
 organic(center,axes,scale,box,parts,mat,id){
   const p=this.project(center);if(!p)return;const o=axes.map(a=>dot(a,this.eye.map((v,i)=>v-center[i]))/scale);
   let left=this.cols,right=0,top=this.rows,bottom=0;
   for(const x of [box[0],box[3]])for(const y of [box[1],box[4]])for(const z of [box[2],box[5]]){
     const q=this.project(center.map((v,i)=>v+scale*(axes[0][i]*x+axes[1][i]*y+axes[2][i]*z)));if(!q)continue;
     left=Math.min(left,q[0]);right=Math.max(right,q[0]);top=Math.min(top,q[1]);bottom=Math.max(bottom,q[1]);
   }
   const tint=[0,0],d=[0,0,0],e=.009,[sx,sy,sz]=this.sun.dir;
   for(let r=Math.max(0,Math.floor(top));r<Math.min(this.rows,Math.ceil(bottom));r++)for(let c=Math.max(0,Math.floor(left));c<Math.min(this.cols,Math.ceil(right));c++){
     const i=r*this.cols+c,rx=this.rx[i],ry=this.ry[i],rz=this.rz[i];let lo=.051,hi=this.depth[i];
     for(let j=0;j<3;j++){const a=axes[j],v=d[j]=(a[0]*rx+a[1]*ry+a[2]*rz)/scale;
       if(Math.abs(v)<1e-8){if(o[j]<box[j]||o[j]>box[j+3]){hi=-1;break;}continue;}
       const n=(box[j]-o[j])/v,f=(box[j+3]-o[j])/v;lo=Math.max(lo,Math.min(n,f));hi=Math.min(hi,Math.max(n,f));if(hi<=lo)break;}
     if(hi<=lo)continue;const len=Math.sqrt(rx*rx+ry*ry+rz*rz),step=scale/len;
     let t=lo,x,y,z,hit=false;
     for(let j=0;j<60&&t<hi;j++){x=o[0]+t*d[0];y=o[1]+t*d[1];z=o[2]+t*d[2];const dist=field(parts,x,y,z);if(dist<.0055){hit=true;break;}t+=dist*step;}
     if(!hit)continue;
     const dx=field(parts,x+e,y,z)-field(parts,x-e,y,z),dy=field(parts,x,y+e,z)-field(parts,x,y-e,z),dz=field(parts,x,y,z+e)-field(parts,x,y,z-e);
     const m=1/(Math.hypot(dx,dy,dz)||1),n=axes[0].map((v,k)=>(dx*v+dy*axes[1][k]+dz*axes[2][k])*m);
     const nd=lightOn(this.sun,...n),view=clamp(-(rx*n[0]+ry*n[1]+rz*n[2])/len,0,1);
     const spec=Math.pow(Math.max(0,2*Math.max(0,dot(n,this.sun.dir))*view+(sx*rx+sy*ry+sz*rz)/len),25)*Math.abs(this.sun.day*2-1);
     let material=mat;if(!material){field(parts,x,y,z,tint);material=feathers[Math.round(tint[0]*6)*7+Math.round(tint[1]*6)];}
     const rim=(1-view)**3*(.26+.36*this.sun.night),l=clamp(.41+.42*nd+.13*Math.max(0,n[1])+.12*view+rim+spec*.45,0,1);
     this.write(i,t,spec>.68?'*':RAMP[Math.round(l*(RAMP.length-1))],material,l,id);
   }
 }
 outline(){
   const {ids,depth,cols,rows,glyphs,styles}=this;
   for(let y=1;y<rows-1;y++)for(let x=1,i=y*cols+1;x<cols-1;x++,i++){
     const id=ids[i];if(!id)continue;
     const edge=j=>depth[j]-depth[i]>(ids[j]===id?.68:.035);
     const dx=+edge(i+1)-+edge(i-1),dy=+edge(i+cols)-+edge(i-cols);
     if(!dx&&!dy)continue;
     const tone=styles[i]%16;
     styles[i]+=Math.min(15-tone,id===2?3:2);
     // Keep small features (eyes, blossoms, grains, toes) intact.
     if((id===1||id===3)&&tone<12&&'itfLCG08#'.includes(String.fromCharCode(glyphs[i])))
       glyphs[i]=(dx&&dy?(dx===dy?'/':'\\'):dx?'|':dy>0?'_':'-').charCodeAt(0);
   }
 }
 flush(){
   const pixels=this.pixels,cw=this.cw,stride=this.ch*this.canvas.width,tones=this.tones;pixels.fill(0xff000000);
   for(let r=0,i=0;r<this.rows;r++)for(let c=0,base=r*stride;c<this.cols;c++,i++,base+=cw){
     const ink=this.ink[this.glyphs[i]];if(!ink)continue;const off=ink.off,alpha=ink.alpha,s=this.styles[i]*16;
     for(let p=0;p<off.length;p++)pixels[base+off[p]]=tones[s+alpha[p]];
   }this.ctx.putImageData(this.frame,0,0);
 }
 text(col,row,txt,color){const ctx=this.ctx;ctx.fillStyle=color;ctx.font=(this.cw/.602)+'px monospace';ctx.textAlign='center';ctx.textBaseline='middle';for(let j=0;j<txt.length;j++)ctx.fillText(txt[j],(col+j+.5)*this.cw,(row+.5)*this.ch);}
}
export const AXES=[[1,0,0],[0,1,0],[0,0,1]];
