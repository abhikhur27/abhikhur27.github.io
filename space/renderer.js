// Adapted from Abhi's duck and train: one visible sample per cell, with
// cached glyph coverage and a depth buffer shared by every object.
(() => {
'use strict';
const {bodies,position,orbit}=window.orrery;
const {max,min,sin,cos,sqrt,floor,abs}=Math;
const ramp='.,:;i1tfLCG08#@', chars=Array.from({length:95},(_,j)=>String.fromCharCode(j+32)).join('');
const near=1e-8,tiltS=.415,tiltC=sqrt(1-tiltS*tiltS);
const inRing=r2=>r2>1.43&&r2<3.55&&(r2<2.44||r2>2.65);
const tones=[0xffcf63,0xd2b8b4,0xffcf84,0x479aff,0xff855c,0xf4cfab,0xf7cf97,0x74e8ec,0x658cff,
  0xfff6ce,0xff932b,0xc4f4ff,0x66dea0,0xbe7048,0x95b4da,0x7083bc,0x89eaff,0xfeac74,0xe7bb73,0x2d6dcb,0x7accff];
const unit=Math.PI*2;
const zones=[0,.224,.35,.46,.58,.692,.79,.896,1];
const radii=[.107,.025,.037,.045,.031,.082,.066,.052,.05];
const clamp=x=>max(0,min(1,x));

let seed=271;
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const scatter=()=>rnd()+rnd()+rnd()-1.5;
// The Sun is always (0,0,0). Change the scale, never swap skies.
const core=[-7.2,-2.4,0];
const stars=Array.from({length:32000},(_,i)=>{
  const r=15.8*rnd()**1.32;
  const angle=i%4*unit/4+2.75*Math.log(1+r*.6);
  const spread=.36+r*.059;
  const x=core[0]+r*cos(angle)+scatter()*spread;
  const y=core[1]+r*sin(angle)+scatter()*spread;
  const z=scatter()*(.47+1.6*Math.exp(-r));
  const tone=r<2.8?[9,10,17]:[14,11,15,16,17];
  const sparkle=rnd();
  const glyph=r<2?(sparkle>.45?'@':'8'):sparkle>.95?'C':sparkle>.68?'*':sparkle>.31?'+':'.';
  return [x,y,z,tone[i%tone.length],(.87+.34*rnd())*(1-r/27),glyph];
});
for(let i=0;i<12000;i++){
  const a=rnd()*unit, z=rnd()*2-1, r=sqrt(1-z*z), d=28+140*rnd();
  stars.push([r*cos(a)*d,r*sin(a)*d,z*d,11+i%5,.34+.6*rnd(),i%17===0?'+':i%31===0?'*':'.']);
}
function world(i,p){
  const n=zones[i]/(bodies[i].a||1);
  return [p.x*n,p.y*n,p.z*n];
}
function target(i,date){return world(i,position(i,date))}
// A small, hand-drawn globe. Compose coasts, cloud bands and scattered
// night lights once; each Earth ray then only needs a texture lookup.
const W=512,H=256;
function globe(){
  const atlas=document.createElement('canvas');
  atlas.width=W;atlas.height=H;
  const ctx=atlas.getContext('2d');
  ctx.fillStyle='white';
  const coast=(...coords)=>{
    ctx.beginPath();
    for(let i=0;i<coords.length;i+=2)ctx.lineTo((coords[i]+180)*W/360,(90-coords[i+1])*H/180);
    ctx.closePath();ctx.fill();
  };
  coast(-169,65,-158,70,-102,73,-94,65,-83,67,-93,55,-78,52,-76,63,-57,51,-70,44,-81,32,-81,25,-87,31,-97,27,-94,18,-87,22,-83,10,-77,8,-83,8,-102,18,-117,31,-126,49,-138,59,-150,61,-164,55);
  coast(-72,77,-40,84,-15,78,-26,69,-44,59,-54,66);
  coast(-78,9,-70,12,-50,4,-35,-7,-41,-22,-53,-33,-68,-55,-75,-46,-71,-20,-82,-6);
  coast(-10,36,10,37,23,32,33,31,43,12,51,11,42,-3,40,-16,30,-34,19,-34,13,-20,10,4,-7,5,-17,16);
  coast(43,-14,50,-13,48,-25,44,-26);
  coast(-10,36,-9,43,0,44,-4,48,12,54,5,61,24,72,35,67,42,69,58,67,95,77,124,73,140,69,179,65,159,58,157,50,145,58,135,47,127,39,121,24,108,21,106,9,98,17,91,22,78,7,69,24,56,25,45,14,39,25,33,32,27,39,21,37,13,43,10,42,7,44,-3,37);
  coast(130,33,142,44,143,40,136,33);coast(-6,50,-5,59,0,57,2,51);
  coast(95,5,107,-5,118,-9,100,-5);coast(109,0,116,7,120,2,117,-4,110,-4);
  coast(131,-2,145,-4,151,-10,138,-7);
  coast(113,-22,125,-14,137,-17,143,-11,153,-27,148,-39,137,-34,124,-33,116,-35);
  coast(166,-47,177,-37,177,-42,170,-47);
  const img=ctx.getImageData(0,0,W,H).data, tex=new Uint8Array(W*H*3);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const k=(j*W+i)*3,lon=unit*i/W,lat=(.5-j/H)*Math.PI;
    const u=cos(lon)*cos(lat),v=sin(lon)*cos(lat),h=sin(lat);
    const ripple=sin(u*72+v*41)*cos(88*h+v*13)+.35*sin(120*v+h*103);
    const sx=(i+W+Math.round(2*ripple))%W;
    const sy=max(0,min(H-1,j+Math.round(1.35*sin(u*45+h*60)+ripple)));
    const land=img[(sy*W+sx)*4+3]>120;
    const drift=sin(17*h+5*u)+sin(v*21+u*3)+.45*ripple;
    const clouds=sin(28*h+4*drift)+cos(13*v+7*u+sin(24*h))+.5*ripple;
    const ice=abs(h)>.969+.008*ripple;
    let tone=ice?11:land?(abs(h)<.45&&drift>.65?18:12):drift>.7?19:3;
    const noise=rnd();
    if(clouds>1.12)tone=clouds>1.58?9:11;
    tex[k]=tone;
    tex[k+1]=floor(90+clamp(.38+.2*drift+.1*ripple+.18*noise)*120);
    tex[k+2]=land&&!ice&&noise>.93?1:0;
  }
  return tex;
}
let earthAtlas;
class Grid{
  constructor(ctx){this.ctx=ctx;this.paths=bodies.map(()=>[]);earthAtlas??=globe()}
  resize(w,h,dpr){
    this.w=w; this.h=h;
    const {canvas}=this.ctx;
    const cw=max(4,Math.round(max(w/249,h/170,w<650?3.6:4.6)*dpr));
    const ch=Math.round(cw*1.55);
    this.dx=cw/dpr;this.dy=ch/dpr;
    this.cols=floor(canvas.width/cw);this.rows=floor(canvas.height/ch);
    this.frame=this.ctx.createImageData(canvas.width,canvas.height);
    this.pixels=new Uint32Array(this.frame.data.buffer);
    const atlas=document.createElement('canvas');
    atlas.width=cw*chars.length;atlas.height=ch;
    const ac=atlas.getContext('2d',{willReadFrequently:true});
    ac.font='bold '+Math.round(cw*1.61)+'px Consolas,monospace';
    ac.textAlign='center';ac.textBaseline='middle';
    [...chars].forEach((ch,i)=>ac.fillText(ch,(i+.5)*cw,atlas.height*.51,cw));
    const data=ac.getImageData(0,0,atlas.width,ch).data;
    this.ink=[];
    [...chars].forEach((glyph,j)=>{
      const off=[],alpha=[];
      for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
        const a=Math.round(data[4*(y*atlas.width+j*cw+x)+3]/17);
        if(a){off.push(y*canvas.width+x);alpha.push(a)}
      }
      this.ink[glyph.charCodeAt(0)]={off,alpha};
    });
    this.rgb=new Uint32Array(tones.length*256);
    tones.forEach((c,j)=>{
      for(let l=0;l<16;l++)for(let a=0;a<16;a++){
        const k=min(1,l*a/145);
        this.rgb[j*256+l*16+a]=0xff000000|Math.round((c>>16)*k)|
          Math.round((c>>8&255)*k)<<8|Math.round((c&255)*k)<<16;
      }
    });
    const n=this.cols*this.rows;
    this.depth=new Float32Array(n);this.style=new Uint16Array(n);
    this.glyph=new Uint8Array(n);this.offset=new Uint32Array(n);
    for(let i=0;i<n;i++)this.offset[i]=floor(i/this.cols)*ch*canvas.width+(i%this.cols)*cw;
  }
  put(x,y,d,ch,color,light){
    if(x<0||y<0||x>=this.cols||y>=this.rows||d<=near||light<.03)return;
    const k=floor(y)*this.cols+floor(x);
    if(this.depth[k]<=d)return;
    this.depth[k]=d;this.glyph[k]=ch.charCodeAt(0);
    this.style[k]=color*256+Math.round(clamp(light)*15)*16;
  }
  display(){
    const {pixels,glyph,ink,style,offset,rgb}=this;
    pixels.fill(0xff000000);
    for(let i=0;i<glyph.length;i++){
      if(!glyph[i])continue;
      const {off,alpha}=ink[glyph[i]],a=offset[i],b=style[i];
      for(let j=0;j<off.length;j++)pixels[a+off[j]]=rgb[b+alpha[j]];
    }
    this.ctx.putImageData(this.frame,0,0);
  }
  // Project from the same camera used to generate primary rays. A custom basis
  // lets the spacecraft roll without rotating its planet or background.
  project(x,y,z,out){
    const {eye,right,up,forward}=this;
    x-=eye[0]; y-=eye[1]; z-=eye[2];
    const depth=x*forward[0]+y*forward[1]+z*forward[2];
    const scale=this.f/depth;
    out.x=this.cx+(x*right[0]+y*right[1]+z*right[2])*scale;
    out.y=this.cyScreen-(x*up[0]+y*up[1]+z*up[2])*scale;
    out.d=depth;
    return depth>near;
  }
  // Trace the segment from the sample to the light, not an infinite ray.
  // The Sun and planets use the same exaggerated display radii as the map.
  sunVisibility(x,y,z,skip=-1,ignoreRing=false){
    const {centers}=this;
    const lx=centers[0][0]-x,ly=centers[0][1]-y,lz=centers[0][2]-z;
    const len2=lx*lx+ly*ly+lz*lz;
    if(len2<1e-12)return 1;
    for(let i=1;i<centers.length;i++){
      if(i===skip)continue;
      const center=centers[i];
      const dx=center[0]-x,dy=center[1]-y,dz=center[2]-z;
      const dot=dx*lx+dy*ly+dz*lz;
      if(dot<=0||dot>=len2)continue;
      if(dx*dx+dy*dy+dz*dz-dot*dot/len2<radii[i]*radii[i])return 0;
    }
    if(!ignoreRing){
      const sx=x-centers[6][0],sy=y-centers[6][1],sz=z-centers[6][2];
      const t=(sx*tiltS-sz*tiltC)/(lz*tiltC-lx*tiltS);
      if(t>0 && t<1){
        const u=sx+lx*t,v=sy+ly*t,w=sz+lz*t;
        const ring=(u*u+v*v+w*w)/(radii[6]*radii[6]);
        if(inRing(ring))return .23;
      }
    }
    return 1;
  }
  draw(view,date,hot,offsets,paint){
    const {yaw,pitch,focus,zoom,panX=0,panY=0}=view;
    this.depth.fill(Infinity);this.glyph.fill(0);
    if(view.basis){
      this.right=view.basis.right;this.up=view.basis.up;this.forward=view.basis.forward;
    }else{
      const cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch);
      this.right=[cy,sy,0];this.up=[-sy*sp,cy*sp,cp];this.forward=[-sy*cp,cy*cp,-sp];
    }
    this.cx=this.w*.5+panX;this.cyScreen=this.h*(.5-.062*clamp(2-zoom))+panY;
    this.distance=3.6/zoom;
    this.eye=focus.map((v,j)=>v-this.distance*this.forward[j]);
    this.f=3.6*min(this.w*.423,this.h*.764)*(view.fovScale||1);
    const {dx,dy}=this;
    const point={};
    const disk=clamp((.72-zoom)/.54);
    for(let j=disk>0?0:32000;j<stars.length;j++){
      const a=stars[j];
      if(!this.project(a[0],a[1],a[2],point))continue;
      const scale=j<32000?disk:clamp((point.d-2)/7)*(1-.61*disk);
      this.put(point.x/dx,point.y/dy,point.d,a[5],a[3],a[4]*scale);
    }
    const visibility=clamp((zoom-.085)/.18);
    const trail=visibility*clamp((6-zoom)/2);
    if(trail>0){
      for(let i=1;i<bodies.length;i++){
        const count=Math.round(min(3000,380+zoom*640)*zones[i]);
        // Secular changes of a planet's path over a month are much smaller
        // than one cell. Cache orbit geometry, never the current position.
        const key=Math.floor(date/(28*86400000));
        const path=this.paths[i];
        if(path.length!==3*count||path.key!==key){
          path.key=key;
          path.length=3*count;
          for(let j=0;j<count;j++){
            const at=world(i,orbit(i,date,unit*j/count));
            path[3*j]=at[0];path[3*j+1]=at[1];path[3*j+2]=at[2];
          }
        }
        for(let j=0;j<path.length;j+=3){
          if(!this.project(path[j],path[j+1],path[j+2],point))continue;
          this.put(point.x/dx,point.y/dy,point.d,'.',i===hot?16:14,trail*(i===hot?.94:.48));
        }
      }
    }
    this.centers=bodies.map((_,i)=>{
      const center=target(i,date);
      const shift=offsets?.[i];
      if(shift&&(shift.x||shift.y)){
        this.project(...center,point);
        for(let j=0;j<3;j++)center[j]+=(shift.x*this.right[j]-shift.y*this.up[j])*point.d/this.f;
      }
      return center;
    });
    const points=this.centers.map((center,i)=>{
      const p={};
      const visible=this.project(...center,p);
      p.ox=p.x-(offsets?.[i]?.x||0);p.oy=p.y-(offsets?.[i]?.y||0);
      p.rad=max(i?dx:2*dx,this.f*radii[i]/p.d);
      if(i===0||visibility>0)this.sphere(i,p,center,i?visibility:1);
      if(!visible){p.x=p.y=-1e6}
      return p;
    });
    if(paint)paint(this);
    this.display();
    return points;
  }
  sphere(i,p,center,alpha){
    const {dx,dy,cols,rows,eye,forward,right,up,f}=this;
    const r=radii[i],rMax=r*(i===6?1.95:i?1:2.26);
    if(p.d+rMax<=near)return;
    // Expand the footprint toward the nearest tangent, not just by the
    // projected radius at the equator. In flight the center can be behind us.
    let top=0,bottom=rows,left=0,end=cols;
    if(p.d>rMax){
      const halfX=max(dx*2,rMax*(f+abs(p.x-this.cx))/(p.d-rMax));
      const halfY=max(dy*2,rMax*(f+abs(p.y-this.cyScreen))/(p.d-rMax));
      top=max(0,floor((p.y-halfY)/dy));bottom=min(rows,(p.y+halfY)/dy);
      left=max(0,floor((p.x-halfX)/dx));end=min(cols,(p.x+halfX)/dx);
    }
    if(left>=end||top>=bottom)return;
    const x=eye[0]-center[0],y=eye[1]-center[1],z=eye[2]-center[2];
    const c=x*x+y*y+z*z-r*r;
    const plane=x*tiltS-z*tiltC;
    const sun=this.centers[0];
    if(p.rad<dy&&p.d>near)this.put(p.x/dx,p.y/dy,p.d,i?'*':'@',i,alpha);
    for(let row=top;row<bottom;row++){
      const v=(this.cyScreen-(row+.5)*dy)/f;
      const ax=forward[0]+up[0]*v,ay=forward[1]+up[1]*v,az=forward[2]+up[2]*v;
      for(let col=left;col<end;col++){
        const u=((col+.5)*dx-this.cx)/f;
        const rx=ax+right[0]*u,ry=ay+right[1]*u,rz=az+right[2]*u;
        const a=1+u*u+v*v,b=x*rx+y*ry+z*rz;
        const det=b*b-a*c;
        const t=det>0?(-b-sqrt(det))/a:Infinity;
        if(i===6){
          const tr=plane/(rz*tiltC-rx*tiltS);
          if(tr>near&&tr<t){
            const qx=x+tr*rx,qy=y+tr*ry,qz=z+tr*rz;
            const band=(qx*qx+qy*qy+qz*qz)/(r*r);
            if(inRing(band)){
              const shadow=this.sunVisibility(eye[0]+tr*rx,eye[1]+tr*ry,eye[2]+tr*rz,-1,true);
              const k=(.38+.62*shadow)*(.85+.15*cos(19*band));
              this.put(col,row,tr,band>2.6?'=':'+',band>2.6?6:9,k*alpha);
              continue;
            }
          }
        }
        if(t===Infinity){
          if(!i&&p.d>near){
            const px=((col+.5)*dx-p.x)/p.rad,py=((row+.5)*dy-p.y)/p.rad;
            const range=sqrt(px*px+py*py);
            if(range<2.25){
              const angle=Math.atan2(py,px);
              const filament=.5+.5*sin(22*angle+2*sin(11*angle)+.7*range);
              const k=clamp(1.25-range*.87)+filament**8*clamp(1.38-range*.62);
              if(k>.18)this.put(col,row,p.d,k>.6?'*':k>.34?'+':'.',10,k*alpha);
            }
          }
          continue;
        }
        if(t<=near||t>=this.depth[row*cols+col])continue;
        // Surface normal at the nearest positive root and grazing angle.
        const nx=(x+t*rx)/r,ny=(y+t*ry)/r,nz=(z+t*rz)/r;
        const facing=sqrt(det/a)/r;
        const hash=(col*15731+row*789221)|0;
        const noise=((Math.imul(hash^(hash>>>13),1274126177)>>>16)/65536);
        if(!i){
          const granule=sin(19*nx+cos(31*nz))+sin(27*ny-3*sin(7*nx));
          const k=.63+.26*facing+.13*noise+.09*granule;
          this.put(col,row,t,ramp[floor(clamp(k)*14)],facing<.43?10:granule>.2?9:0,k*alpha);
          continue;
        }
        const X=eye[0]+t*rx,Y=eye[1]+t*ry,Z=eye[2]+t*rz;
        const sx=sun[0]-X,sy=sun[1]-Y,sz=sun[2]-Z;
        const ndl=(sx*nx+sy*ny+sz*nz)/sqrt(sx*sx+sy*sy+sz*sz);
        const lit=ndl<=0?0:sqrt(ndl)*this.sunVisibility(X,Y,Z,i);
        const rim=clamp(1-facing*3.8);
        let k=.28+.62*lit+.12*noise+.23*rim;
        let tone=i;
        if(i===3){
          const longitude=(floor(Math.atan2(ny,nx)*W/unit)+W/2)&(W-1);
          const latitude=min(H-1,floor((.5-Math.asin(max(-1,min(1,nz)))/Math.PI)*H));
          const at=(latitude*W+longitude)*3;
          tone=rim>.82?11:rim>.63?20:earthAtlas[at];
          k=.22+.21*rim+.06*noise+(.32+.54*lit)*(earthAtlas[at+1]/194);
          if(tone===11||tone===9)k+=.11;
          if(earthAtlas[at+2]&&lit<.04){tone=0;k=.89}
        }else if(i===5||i===6||i===2){
          const band=sin(nz*(i===5?19:28)+.45*nx+.35*noise);
          tone=band>.48?9:band<-.4?i===5?13:17:i;
        }
        this.put(col,row,t,ramp[floor(clamp(k)*14)],tone,k*alpha);
      }
    }
  }
}
window.spaceRenderer={Grid,core,target,radii,ramp,tones};
})();
