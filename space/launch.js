// Earth and the ship inhabit the same frame. The vehicles are exaggerated
// like the planets, and our clock runs fast enough to fly an orbit in a minute.
(() => {
'use strict';
const {cos,sin,PI,sqrt,max,min,abs,exp}=Math;
const add=(a,b,k=1)=>[a[0]+k*b[0],a[1]+k*b[1],a[2]+k*b[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const mul=(a,s)=>[s*a[0],s*a[1],s*a[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>sqrt(dot(a,a));
const unit=a=>mul(a,1/(norm(a)||1));
const toward=(a,b,t)=>add(mul(a,1-t),b,t);
const lerp=(a,b,t)=>a+(b-a)*t;
const clamp=(x,a,b)=>max(a,min(b,x));
const ease=x=>(x=clamp(x,0,1),x*x*(3-2*x));
const turn=(a,b,t)=>add(mul(a,cos(t)),b,sin(t));
const Z=[0,0,1],ZERO=[0,0,0];
const ivory=11, steel=14, dark=15, band=4, brass=0, flame=10, hot=9;
const ramp='.,:;i1tfLCG08#@';
const mu=.047, surface=1.068, cruise=1.37;
const velocityScale=sqrt(398600/6371/mu);

// Transform camera rays into the local frame of each primitive. Only shoot
// rays inside its projected bounding box. Each hit writes to the same depth
// buffer as the continents, stars and rings, including the back of the ship.
function painter(g,sun){
  const {eye,forward,right,up,dx,dy,f,cx,cyScreen}=g;
  const uv=[right,up,forward];
  const projection={};
  function solid(center,axes,radii,color,shape='oval',shine=0){
    if(!g.project(...center,projection))return;
    const {x,y,d}=projection;
    const radius=max(...radii);
    if(d<=radius)return;
    const span=f*radius/(d-radius);
    const ax=max(0,Math.floor((x-span)/dx)),bx=min(g.cols,(x+span)/dx);
    const ay=max(0,Math.floor((y-span)/dy)),by=min(g.rows,(y+span)/dy);
    if(ax>=bx||ay>=by)return;
    const local=v=>axes.map((a,i)=>dot(a,v)/radii[i]);
    const [ox,oy,oz]=local(add(eye,center,-1));
    const [[rx,ry,rz],[ux,uy,uz],[fx,fy,fz]]=uv.map(local);
    const [lx,ly,lz]=axes.map(a=>dot(sun,a));
    const lit=g.sunVisibility?g.sunVisibility(...center):1;
    const [ra,rb,rc]=radii;
    const cylinder=shape==='tube', tip=shape==='cone', oval=shape==='oval';
    const radial=tip?(1-ox)*.5:1;
    const c=oy*oy+oz*oz+(oval?ox*ox:0)-radial*radial;
    const power=oval?1:tip?-.25:0;
    for(let j=ay;j<by;j++){
      const v=(cyScreen-(j+.5)*dy)/f;
      for(let i=ax;i<bx;i++){
        const u=((i+.5)*dx-cx)/f;
        const a=fx+u*rx+v*ux,b=fy+u*ry+v*uy,h=fz+u*rz+v*uz;
        const A=power*a*a+b*b+h*h;
        const B=oy*b+oz*h+(oval?ox*a:tip?radial*a*.5:0);
        const discr=B*B-A*c;
        if(discr<0)continue;
        let t=(-B-sqrt(discr))/A;
        let X=ox+t*a,Y=oy+t*b,H=oz+t*h;
        let nx=oval?X/ra:tip?(1-X)*.25/ra:0,ny=Y/rb,nz=H/rc;
        if(!oval&&abs(X)>1){
          // Front-facing end cap, including the bell and the nose base.
          const cap=a>0?-1:1;
          if(!cylinder&&cap>0)continue;
          t=(cap-ox)/a;
          Y=oy+t*b;H=oz+t*h;
          if(Y*Y+H*H>1)continue;
          nx=cap;ny=nz=0;
        }
        if(!(t>0)||t>=g.depth[j*g.cols+i])continue;
        const n=1/sqrt(nx*nx+ny*ny+nz*nz);
        const diffuse=(nx*lx+ny*ly+nz*lz)*n;
        const facing=clamp(-(nx*a*ra+ny*b*rb+nz*h*rc)*n,0,1);
        const rim=(1-facing)**3;
        const spec=shine*max(0,2*facing*diffuse+lx*a*ra+ly*b*rb+lz*h*rc)**12;
        let k=.55+.33*facing+.24*rim+lit*(.26*max(0,diffuse)+spec);
        let tone=color;
        if(color===ivory)k+=.065;
        if(color===dark)k*=.6;
        if(shine>.5){
          // The curved visor catches the planet and its thin blue horizon.
          const line=2*facing*nx*n+a*ra;
          tone=line<-.15?3:line<.04?ivory:line<.41?flame:brass;
          k+=line<-.15?-.22:.06;
        }
        g.put(i,j,t,ramp[clamp(Math.floor(k*14),1,14)],tone,k);
      }
    }
  }
  function dotAt(p,glyph,tone,brightness){
    if(g.project(...p,projection))g.put(projection.x/dx,projection.y/dy,projection.d,glyph,tone,brightness);
  }
  return {solid,dotAt};
}

// Local X runs along a vehicle's nose, Y across the wings, Z out of its belly.
function model(brush,position,axes,s){
  const [x,y,z]=axes;
  const at=(a,b,c)=>add(add(add(position,x,a*s),y,b*s),z,c*s);
  const piece=(p,r,color,shape='oval',shine=0,angle=0)=>
    brush.solid(at(...p),angle?[turn(x,y,angle),turn(y,x,-angle),z]:axes,mul(r,s),color,shape,shine);
  const pipe=(a,b,c,length,r,tone)=>piece([a,b,c],[length*.5,r,r],tone,'tube');
  return {at,piece,pipe};
}
function plume(brush,frame,t,power,r){
  if(power<=0)return;
  for(let i=0;i<380;i++){
    const age=(i*.61803398+t*(1.3+(i%7)*.04))%1;
    const phi=i*1.092+t*2;
    const spread=r*(.11+.9*(1-age))*sin(i*17.53);
    const p=frame.at(-4.07-age*power*(4+sin(i*34)),cos(phi)*spread,sin(phi)*spread);
    brush.dotAt(p,age<.2?'@':age<.5?'8':age<.7?'*':'.',age<.24?ivory:age<.5?hot:flame,1-age*.73);
  }
}
// Short, cold jets from the shoulders and tail. Their direction follows
// the impulse, so a burn is still readable while drifting sideways.
function jets(brush,pos,axes,scale,t,braking,pitch,yaw){
  const [nose,wing,belly]=axes;
  function vent(origin,direction,strength){
    if(strength<.025)return;
    const out=unit(direction);
    for(let i=0;i<55;i++){
      const u=(i*.61803+t*2.7)%1;
      const d=u*scale*strength;
      const point=add(add(add(origin,out,d*4.2),wing,d*.31*cos(i)),belly,d*.31*sin(i));
      brush.dotAt(point,u<.28?'#':u<.52?'8':u<.74?'+':'.',u<.28?hot:16,1-u*.58);
    }
  }
  for(const side of [-1,1]){
    const shoulder=add(add(pos,nose,scale*2.8),wing,scale*side*1.03);
    vent(shoulder,add(braking,wing,side*.22),norm(braking));
    // Opposed pairs turn the hull without pushing the center of mass.
    const turnJet=add(mul(wing,pitch),belly,yaw);
    if(norm(turnJet)>.02){
      const axis=mul(unit(turnJet),-side);
      const port=add(add(pos,nose,side*scale*2.3),axis,scale*1.04);
      vent(port,axis,.66*norm(turnJet));
    }
  }
}
function craft(brush,pos,axes,scale,t,power){
  const frame=model(brush,pos,axes,scale);
  const {piece,pipe,at}=frame;
  pipe(0,0,0,6.5,1.04,ivory);
  pipe(-2.82,0,0,.81,1.09,steel);
  pipe(-2.17,0,0,.48,1.065,band);
  pipe(1.2,0,0,.39,1.065,dark);
  pipe(2.96,0,0,.49,1.09,band);
  piece([4.3,0,0],[1.24,1.08,1.08],ivory,'cone');
  piece([5.34,0,0],[.35,.19,.19],band);
  pipe(-3.38,0,0,.56,.74,dark);
  piece([-3.82,0,0],[.85,1.03,1.03],steel,'cone');
  pipe(-4.6,0,0,.21,1.02,dark);
  for(const side of [-1,1]){
    piece([1.98,0,side*.905],[.59,.65,.29],dark);
    piece([1.98,0,side*1.01],[.46,.54,.25],brass,'oval',.85);
    piece([-2.15,side*1.13,0],[1.99,.56,.24],band,'oval',.1,-side*.46);
    piece([-3.01,side*1.88,0],[1.09,.32,.25],steel);
    piece([-.42,side*.92,0],[.48,.23,.52],steel);
    brush.dotAt(at(-3.16,side*2.15,0),'*',side>0?12:band,1);
  }
  plume(brush,frame,t,power,1);
}
function booster(brush,pos,axes,scale,t,power){
  const f=model(brush,pos,axes,scale),{piece,pipe}=f;
  pipe(-.92,0,0,5.72,.55,brass);
  pipe(-3.55,0,0,.56,.61,dark);
  pipe(.99,0,0,.39,.57,band);
  piece([2.51,0,0],[.62,.55,.55],ivory,'cone');
  plume(brush,f,t,power,.6);
}
function walker(brush,pos,axes,scale,t,power){
  const {piece,pipe,at}=model(brush,pos,axes,scale);
  piece([0,0,.43],[1.06,.85,.54],steel,'tube');
  piece([-.05,0,0],[1.08,.8,.56],ivory,'tube');
  pipe(.92,0,0,.31,.74,dark);
  piece([1.69,0,0],[.94,.97,.86],ivory);
  piece([1.67,0,-.41],[.75,.84,.59],dark);
  piece([1.67,0,-.49],[.66,.79,.58],brass,'oval',.96);
  piece([.2,0,-.55],[.43,.6,.14],steel,'tube');
  piece([.18,0,-.66],[.25,.42,.07],dark,'tube');
  brush.dotAt(at(.16,-.2,-.76),'*',12,1);
  brush.dotAt(at(.16,.17,-.76),'+',flame,1);
  pipe(-.9,0,0,.21,.8,band);
  for(const side of [-1,1]){
    const swing=sin(t*2+side)*.15;
    const tilt=side*(1.42+.22*side+swing);
    const elbow=[.49+cos(tilt)*1.1,side*.76+sin(tilt)*1.1,0];
    piece([.49,side*.79,0],[.4,.39,.44],ivory);
    piece([.49+cos(tilt)*.54,side*.76+sin(tilt)*.54,0],[.71,.32,.33],ivory,'tube',0,tilt);
    piece(elbow,[.36,.34,.36],steel);
    const bend=tilt-.47*side+.25*sin(t*1.3);
    piece([elbow[0]+cos(bend)*.48,elbow[1]+sin(bend)*.48,-.05],[.55,.27,.29],ivory,'tube',0,bend);
    piece([elbow[0]+cos(bend),elbow[1]+sin(bend),-.1],[.36,.28,.34],ivory);
    piece([-1.46,side*.51,0],[.72,.35,.39],ivory,'tube',0,-side*.25+swing);
    piece([-2.01,side*.65,0],[.31,.34,.36],steel);
    piece([-2.49,side*.71,0],[.46,.32,.33],ivory,'tube',0,-side*.14);
    piece([-2.96,side*.79,-.16],[.28,.37,.55],dark);
    if(power)for(let j=0;j<32;j++)brush.dotAt(at(-1-j*.06,side*(.72+.13*sin(j)),.58),'.',16,1-j/36);
  }
}
window.createFlight=function({view,date,grid,reduce,offsets}){
  const {target,radii}=window.spaceRenderer;
  const earth=target(3,date),R=radii[3];
  const world=p=>add(earth,p,R);
  const size=.0125*R;
  const quiet=()=>Boolean(reduce?.matches??reduce);
  const dive=quiet()?0:view.zoom<.19?3:2;
  const zeros=offsets.map(()=>({x:0,y:0}));
  // Set the initial flight plane so the Sun rises just beside the vehicle.
  const heading=Math.atan2(earth[0],-earth[1])-.46;
  let along=[cos(heading),sin(heading),0], normal=Z, across=cross(Z,along);
  let pos=mul(normal,surface),velocity=ZERO;
  let theta=PI/2, phi=0, pitchRate=0, yawRate=0;
  let camYaw=0,camPitch=0,camZoom=1, zoomTarget=1, bank=0;
  let clock=-dive, eva=false, power=0, boots=ZERO, jet=ZERO, di=0;
  let stage=null,arc=0, look=pos, orbitDistance=.39;
  let throttle=0,retro=0,burnDirection=ZERO;
  let bankRate=0,lag=ZERO,lagRate=ZERO;
  let pitchJet=0,yawJet=0;
  const buttons={};
  // A tap opens a valve for one minimum pulse. Reversing direction cancels
  // the previous pulse instead of making opposing controls fight each other.
  function pulse(id,press,seconds){
    if(press&&press!==buttons[id]?.press)buttons[id]={value:press,until:clock+seconds};
    const key=buttons[id];
    if(!key)return 0;
    key.press=press;
    return press||(clock<key.until?key.value:0);
  }
  function release(){
    for(const id in buttons)delete buttons[id];
    throttle=retro=power=pitchJet=yawJet=pitchRate=yawRate=bankRate=0;
    lag=lagRate=burnDirection=ZERO;
  }
  const dtRelease=1.62;
  const canWalk=()=>clock>=3.4;
  const phase=()=>clock<0?'approach':eva?'spacewalk':canWalk()?'flight':'ascent';
  const speed=()=>norm(velocity)*velocityScale;
  const state=()=>({
    phase:phase(), altitude:max(0,(norm(pos)-surface)*6371), speed:speed(),
    eva, canEva:canWalk(), thrust:power>.05, braking:retro>.05, tether:eva?norm(boots)*100:0,
    separated:stage!==null, pitch:theta*180/PI, yaw:phi*180/PI,
    evaSpeed:eva?norm(jet)*100:0, elapsed:clock
  });
  function orientation(){
    const axis=turn(along,across,phi);
    const right=turn(normal,axis,-theta);
    const belly=turn(across,along,-phi);
    return [turn(axis,normal,theta),turn(right,belly,bank),turn(belly,right,-bank)];
  }
  function reframe(){
    normal=unit(pos);
    along=unit(add(along,normal,-dot(along,normal)));
    across=cross(normal,along);
  }
  function detach(){
    const axes=orientation();
    stage=[-1,1].map(side=>({
      side,axes,p:add(pos,axes[1],.023*side),
      v:add(add(velocity,axes[1],side*.051),axes[0],-.08)
    }));
  }
  function step(dt,keys){
    const has=(...list)=>list.some(k=>keys.has(k));
    const up=pulse('pitch',Number(has('KeyW','ArrowUp'))-Number(has('KeyS','ArrowDown')),.056);
    const right=pulse('yaw',Number(has('KeyD','ArrowRight'))-Number(has('KeyA','ArrowLeft')),.056);
    const engine=pulse('drive',has('Shift','ShiftLeft','ShiftRight')?-1:has('Space')?1:0,.1);
    const boost=engine>0,brake=engine<0;
    // Angular momentum persists briefly after release. Opposite input fires
    // the counter-jet immediately, without waiting for the original turn to end.
    const response=(v,input)=>1-exp(-dt*(input*v<0?25:input?15:10));
    if(!eva){
      pitchJet=lerp(pitchJet,up-pitchRate/1.85,1-exp(-dt*18));
      yawJet=lerp(yawJet,right-yawRate/2.3,1-exp(-dt*18));
      pitchRate=lerp(pitchRate,up*1.85,response(pitchRate,up));
      yawRate=lerp(yawRate,right*2.3,response(yawRate,right));
      bankRate+=((right*(quiet()?.2:.48)-bank)*100-bankRate*(quiet()?20:10))*dt;
      bank+=bankRate*dt;
      theta=clamp(theta+pitchRate*dt,-PI*.5,PI*.5);
      phi+=yawRate*dt;
    }
    const climbing=clock<3.4;
    if(climbing){
      // Turn the nose and roll into a circular insertion. Steering and
      // manual thrust work as soon as Earth is in view.
      const burn=ease((clock-.5)/2.85);
      theta=lerp(theta,(1-burn)*PI*.5,1-exp(-dt*(up?.3:7)));
      const radial=dot(velocity,normal);
      const tangent2=max(0,dot(velocity,velocity)-radial*radial);
      const drive=mu/norm(pos)**2-tangent2/norm(pos)+5.5*(cruise-norm(pos))-4.2*radial;
      const targetSpeed=sqrt(mu/cruise)*burn;
      velocity=add(velocity,normal,drive*dt);
      velocity=add(velocity,along,(targetSpeed-dot(velocity,along))*(1-exp(-5*dt)));
    }
    let kick=ZERO;
    if(eva){
      power=!brake&&(boost||up||right)?1:0;
    }else{
      const nose=orientation()[0];
      // Ease off prograde thrust as the orbit grows (vis-viva). No speed
      // clamp or drag during coasting, and a retrograde burn always works.
      const margin=mu*(2/norm(pos)-1/3)-dot(velocity,velocity);
      const prograde=unit(velocity);
      const taper=max(0,dot(nose,prograde))*(1-clamp(margin/.019,0,1));
      const drive=add(nose,prograde,-taper);
      throttle=brake?0:lerp(throttle,Number(boost),1-exp(-dt*(boost?34:19)));
      retro=boost?0:lerp(retro,Number(brake),1-exp(-dt*(brake?31:21)));
      if(throttle<.001)throttle=0;
      if(retro<.001)retro=0;
      const braking=retro*min(1,norm(velocity)*9);
      burnDirection=mul(prograde,braking);
      // Preserve steering authority even at high energy. Braking always
      // opposes actual drift, independent of the direction the pilot faces.
      kick=add(mul(drive,throttle),burnDirection,-1.35);
      velocity=add(velocity,kick,.155*dt);
      power=max(climbing&&!brake?.88:0,throttle*(.42+norm(drive)));
    }
    // Kick-drift-kick keeps a released vehicle orbiting when no keys are held.
    const gravity=p=>-mu/(norm(p)**3);
    velocity=add(velocity,pos,.5*dt*gravity(pos));
    pos=add(pos,velocity,dt);
    velocity=add(velocity,pos,.5*dt*gravity(pos));
    reframe();
    if(norm(pos)<surface){
      const impact=max(0,-dot(velocity,normal));
      pos=mul(normal,surface);
      velocity=add(velocity,normal,1.45*impact);
      if(!quiet()&&impact>.015)lagRate=add(lagRate,normal,-min(impact,.14));
    }
    if(clock>=dtRelease&&!stage)detach();
    if(stage&&clock-dtRelease<4)for(const b of stage){
      b.v=add(b.v,b.p,gravity(b.p)*dt);
      b.p=add(b.p,b.v,dt);
    }
    if(eva){
      const forward=turn(across,along,-camYaw);
      const lateral=turn(along,across,camYaw);
      if(!brake){
        jet=add(jet,lateral,right*dt*.14);
        jet=add(jet,normal,up*dt*.14);
        jet=add(jet,forward,boost?dt*.14:0);
      }
      jet=mul(jet,exp(-dt*(brake?9:.54)));
      boots=add(boots,jet,dt);
      // A suit can float freely until it reaches the end of the line.
      const length=norm(boots);
      if(length>.164){
        const out=unit(boots);
        jet=add(jet,out,-max(0,dot(out,jet))*1.28);
        boots=mul(out,.164);
      }
      if(length<.048){
        const out=length?unit(boots):along;
        jet=add(jet,out,-min(0,dot(out,jet))*1.35);
        boots=mul(out,.048);
      }
      if(norm(add(pos,boots))<1.035)boots=add(mul(unit(add(pos,boots)),1.035),pos,-1);
    }
    const fade=1-exp(-dt*6);
    di=lerp(di,Number(eva),fade);
    camZoom=lerp(camZoom,zoomTarget,fade);
    const fraction=clamp(1-grid.w/grid.h,0,.7);
    look=add(pos,boots,di*(.71+.14*fraction));
    // Let the rocket pull ahead of its sprung camera during a burn. Only
    // the framing moves; there is no artificial shake or change in velocity.
    if(!quiet()&&!eva){
      const target=mul(kick,-.017*camZoom);
      const restoring=mul(add(target,lag,-1),100);
      lagRate=add(lagRate,add(restoring,lagRate,-10),dt);
      lag=add(lag,lagRate,dt);
      look=add(look,lag);
    }
    orbitDistance=lerp(.39,.204-fraction*.05,di)*camZoom;
    arc+=dt;
  }
  function camera(){
    const lateral=turn(along,across,camYaw);
    const tangent=turn(across,along,-camYaw);
    const range=orbitDistance;
    // Aim the lens a little above the true tangent so the curved horizon
    // stays below the spacecraft, even when it flies over the poles.
    const edge=lerp(.12,.17,di);
    const angle=Math.acos(clamp((1+range*sin(edge))/norm(look),0,1))-edge;
    const horizon=-Math.acos(clamp(1.018/norm(look),0,1));
    const pitch=clamp(angle+camPitch,horizon,1.48);
    const up=turn(normal,tangent,pitch),forward=turn(tangent,normal,-pitch);
    const focal=min(grid.h*1.18,grid.w*1.08);
    const fovScale=focal/(3.6*min(grid.w*.423,grid.h*.764));
    const focus=world(look),zoom=3.6/(R*range);
    if(clock>=0)return {basis:{right:lateral,up,forward},focus,zoom,panX:0,panY:0,fovScale};
    const u=1+clock/dive;
    const delta=Math.atan2(sin(heading-view.yaw),cos(heading-view.yaw));
    // Recenter before magnification, rather than cutting to a separate sky.
    const midpoint=view.zoom<.19?.32:0;
    const k=ease((u-midpoint)/(1-midpoint)), align=ease(u/.8);
    const center=midpoint?toward(view.focus,ZERO,ease(u/midpoint)):view.focus;
    return {
      yaw:view.yaw+delta*align,pitch:lerp(view.pitch,pitch,align),
      panX:view.panX*(1-align),panY:view.panY*(1-align),
      focus:toward(center,focus,ease(k*1.94)),
      zoom:view.zoom*(zoom/view.zoom)**ease(u),
      fovScale:lerp(1,fovScale,ease(k))
    };
  }
  function paint(g){
    const body=world(pos);
    const brush=painter(g,unit(mul(body,-1)));
    const axes=orientation();
    craft(brush,body,axes,size,clock,eva?0:power);
    if(!eva&&(retro>.01||abs(pitchJet)+abs(yawJet)>.02)){
      jets(brush,body,axes,size,clock,burnDirection,pitchJet,yawJet);
    }
    if(!stage){
      for(const side of [-1,1])booster(brush,add(body,axes[1],size*side*1.84),axes,size,clock,power);
    }else if(clock-dtRelease<4){
      for(const b of stage){
        const [x,y,z]=b.axes,angle=b.side*(clock-dtRelease)*.85;
        booster(brush,world(b.p),[turn(x,y,angle),turn(y,x,-angle),z],size,clock,0);
      }
    }
    if(eva){
      const suit=world(add(pos,boots));
      const port=add(add(body,axes[0],size*4.7),axes[2],-size*.51);
      const sway=quiet()?0:.11*sin(arc*1.7)+dot(jet,along)*2;
      const direction=turn(along,across,.12*sin(arc));
      const shoulder=turn(direction,normal,-sway);
      for(let i=0;i<=125;i++){
        const t=i/125;
        const p=toward(port,suit,t);
        const sag=sin(t*PI)*max(0,.164-norm(boots))*.33;
        brush.dotAt(add(p,normal,-sag*R),i%11===0?'+':'-',i%11===0?brass:ivory,1);
      }
      walker(brush,suit,[turn(normal,direction,sway),shoulder,cross(normal,direction)],size*.82,quiet()?0:arc,power);
    }
  }
  function action(kind){
    if(kind==='eva'&&canWalk()){
      release();
      eva=!eva;
      if(eva){
        boots=add(mul(along,.102),normal,.029);
        jet=add(mul(along,.015),across,-.013);
      }
      camYaw=camPitch=0;zoomTarget=1;
    }
    if(kind==='home'){
      release();
      clock=max(clock,3.4);
      pos=mul(normal,cruise);velocity=mul(along,sqrt(mu/cruise));
      theta=phi=camPitch=camYaw=bank=pitchRate=yawRate=0;
      zoomTarget=1;eva=false;stage=[];look=pos;
    }
    if(kind==='launch'&&clock<0)clock=0;
  }
  return {
    get state(){return state()},
    action,
    drag(dx,dy){
      camYaw-=dx*.006;camPitch=clamp(camPitch+dy*.004,-1.35,.84);
    },
    zoom(factor){zoomTarget=clamp(zoomTarget/factor,.58,3.2)},
    draw(dt,keys=new Set()){
      dt=clamp(dt,0,.1);
      if(clock<0&&quiet())clock=0;
      while(dt>0){
        const stepTime=min(dt,1/90);
        clock+=stepTime;
        if(clock>=0)step(stepTime,keys);
        dt-=stepTime;
      }
      const shifts=clock<0?offsets.map(v=>({x:v.x*(-clock/dive),y:v.y*(-clock/dive)})):zeros;
      grid.draw(camera(),date,3,shifts,paint);
    }
  };
};
})();
