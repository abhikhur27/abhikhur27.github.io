(() => {
'use strict';
const $ = id => document.getElementById(id);
const canvas = $('map'), pen = canvas.getContext('2d', {alpha:false});
const {bodies, position} = window.orrery;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
const day = 86400000, first=Date.UTC(1800,0), last=Date.UTC(2051,0)-1;
const {Grid,core}=window.spaceRenderer;
const grid=new Grid(pen);
const sky='#000',gold='#ffbf60';
const timeInput=$('date'), keys=new Set();
// A phone tap can start and finish between two paints. Hold its leading
// edge until one physics tick has actually seen it.
const pressedSinceTick=new Set(), flightKeys=new Set();
function engage(code){
  if(!keys.has(code))pressedSinceTick.add(code);
  keys.add(code);
  flightPaused=false;
  wake();
}
const rates=[1,7,26,80,-7,-26];
let rate=2, paused=reduce.matches, sheet='', zen=false, flightPaused=false;
let compact=false, touch=false, line=44, left=0, right=0, top=0, bottom=0;
let lastMode='', mouseOver='', pressed='', tabStop='', latestDay='', clockVisible=true;
let width=0,height=0,dpr=1;
let date=Date.now(),selected=3,hover=-1,active=null,pinch=0;
let flight=null,lastFrame=0,raf=0;
const displacement=bodies.map(()=>({x:0,y:0,vx:0,vy:0}));
const pointers=new Map();
let points=[],rotate=false,move=null;
const origin=[0,0,0];
const mix=(a,b,k)=>a+(b-a)*k;
function smooth(a,b,t){
  const k=clamp((t-a)/(b-a),0,1);
  return k*k*(3-2*k);
}
function overview(galaxy=false){
  return {focus:galaxy?core:origin,zoom:galaxy?.058:1,panX:0,panY:height*.045,
    yaw:galaxy?-.23:.21,pitch:width<height?.94:galaxy?.52:.49};
}
let view=overview();
const galaxyMode=()=>view.zoom<.19;
function interpolate(from,to,t){
  return {
    zoom:from.zoom*(to.zoom/from.zoom)**t,
    panX:mix(from.panX,to.panX,t),panY:mix(from.panY,to.panY,t),
    yaw:mix(from.yaw,to.yaw,t),pitch:mix(from.pitch,to.pitch,t),
    focus:from.focus.map((a,i)=>mix(a,to.focus[i],t))
  };
}
function label(text,x,y,color){
  pen.lineWidth=4;pen.strokeStyle=sky;
  pen.strokeText(text,x,y);pen.fillStyle=color;pen.fillText(text,x,y);
}
function drawMap(camera=view,labels=1){
  const hot=hover<0?selected:hover;
  points=grid.draw(camera,date,hot,displacement);
  if(!labels||zen||sheet)return;
  pen.save();
  pen.globalAlpha=labels;
  pen.font=(width<610?'11':'13')+'px Plex,Consolas,monospace';
  pen.textAlign='center';pen.textBaseline='middle';
  const gal=camera.zoom<.19;
  const order=gal?[0]:[...points.keys()].sort((i,j)=>i===hot?-1:j===hot?1:points[j].d-points[i].d);
  const taken=order.map(i=>{
    const {x,y,rad}=points[i];return [x,y,rad*(i===6?1.9:1.1),rad*1.1];
  });
  taken.push([width/2,top,width/2,compact?85:45],[width/2,bottom,width/2,compact?95:68]);
  for(const i of order){
    const {x,y,rad}=points[i],name=bodies[i].name;
    if(x+rad<0||x-rad>width||y+rad<0||y-rad>height)continue;
    if(i===hot||gal){
      label('[',x-rad-6,y,gold);
      label(']',x+rad+6,y,gold);
    }
    const half=pen.measureText(name).width/2+4;
    const push=rad+17;
    for(const [tx,ty] of [[x,y+push],[x,y-push],[x+push+half,y],[x-push-half,y],[x+half,y+push],[x-half,y-push]]){
      if(tx<half||tx+half>width||ty<9||ty>height-24||taken.some(([a,b,w,h])=>Math.abs(a-tx)<w+half&&Math.abs(b-ty)<h+8))continue;
      label(name,tx,ty,i===hot||gal?gold:'#c1d6df');taken.push([tx,ty,half,10]);break;
    }
  }
  pen.restore();
}
function stretch(i,x,y){
  displacement[i]={x,y,vx:0,vy:0};
  if(reduce.matches&&active?.i!==i)displacement[i].x=displacement[i].y=0;
  wake();
}
function setZoom(v,x=width/2,y=height/2){
  if(flight){flight.zoom(v/view.zoom);wake();return}
  move=null;
  const z=clamp(v,.026,4.6),factor=z/view.zoom;
  // The stepped controls always fly toward our system. If the cursor
  // is steering a wheel or pinch, keep it anchored at solar distances.
  if(view.zoom<.19||z<.19){
    const k=smooth(.058,.19,z);
    view.focus=core.map(a=>a*(1-k));
    view.panX*=1-k;view.panY*=1-k;
  }else{
    const cx=width*.5+view.panX,cy=height*.5+view.panY;
    view.panX+=(x-cx)*(1-factor);view.panY+=(y-cy)*(1-factor);
  }
  hover=-1;view.zoom=z;wake();
}
function reset(galaxy=false){
  const to=overview(galaxy);
  // Shortest arc, even if the user has already spun around several times.
  to.yaw+=Math.round((view.yaw-to.yaw)/(2*Math.PI))*2*Math.PI;
  move={from:view,to,elapsed:0,duration:galaxyMode()!==galaxy?1.45:.54};
  hover=-1;lastFrame=0;wake();
}
function choose(i){
  selected=i;hover=-1;
  if(galaxyMode()||!points[i]||points[i].x<0||points[i].y<0||points[i].x>width||points[i].y>height)reset();
  wake();
}



// One type case, two sizes. The fat little five-row stencils use the train's
// cast-letter trick; gaps are sky, the two illuminated edges are hot metal.
const type={
  A:[14,17,31,17,17],B:[30,17,30,17,30],C:[15,16,16,16,15],
  D:[30,17,17,17,30],E:[31,16,30,16,31],F:[31,16,30,16,16],
  G:[15,16,23,17,14],H:[17,17,31,17,17],I:[14,4,4,4,14],
  J:[7,2,2,18,12],K:[17,18,28,18,17],L:[16,16,16,16,31],
  M:[17,27,21,17,17],N:[17,25,21,19,17],O:[14,17,17,17,14],
  P:[30,17,30,16,16],Q:[14,17,17,19,15],R:[30,17,30,18,17],
  S:[15,16,14,1,30],T:[31,4,4,4,4],U:[17,17,17,17,14],
  V:[17,17,17,10,4],W:[17,17,21,27,17],X:[17,10,4,10,17],
  Y:[17,10,4,4,4],Z:[31,2,4,8,31]
};
const ivory='#ffefd0',ice='#abdae6',faint='#95adba',mint='#8ee6bb';
const stencils=new Map();
function nameplate(word,x,y){
  if(!stencils.has(word)){
    const rows=Array.from({length:5},(_,r)=>[...word.toUpperCase()].map(ch=>{
      const bits=type[ch]?.[r]||0;
      return [16,8,4,2,1].map(mask=>bits&mask?(r===4?'+':'#'):' ').join('');
    }).join(' '));
    stencils.set(word,rows);
  }
  const px=width>1220?6:5;
  pen.font='bold '+(px+3)+'px Consolas,monospace';
  const rows=stencils.get(word);
  pen.strokeStyle=sky;pen.lineWidth=4;
  rows.forEach((s,r)=>pen.strokeText(s,x,y+(r-2)*px));
  rows.forEach((s,r)=>{
    pen.fillStyle=r<2?ivory:r===4?'#fa9142':gold;
    pen.fillText(s,x,y+(r-2)*px);
  });
}
const spots=new Map(), visible=new Set(), held=new Map();
function register(id,desc,fn,parent=$('keys')){
  let el=$(id);
  if(!el){el=document.createElement('button');el.id=id;parent.append(el)}
  el.hidden=true;el.setAttribute('aria-label',desc);
  if(fn)el.onclick=e=>{
    if(e.detail)canvas.focus({preventScroll:true});
    fn();wake();
  };
  el.onpointerenter=e=>{if(e.pointerType==='mouse'){mouseOver=id;wake()}};
  el.onpointerleave=()=>{if(mouseOver===id){mouseOver='';wake()}};
  el.onfocus=()=>{tabStop=id;wake()};
  el.onblur=()=>{tabStop='';wake()};
  spots.set(id,el);
  return el;
}
function locate(id,x,y,w,h){
  const el=spots.get(id);
  visible.add(id);
  const mark=[x,y,w,h].join(':');
  if(el._rect!==mark){
    el._rect=mark;
    Object.assign(el.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
  }
  if(el.hidden)el.hidden=false;
  return el;
}
function hot(id){return mouseOver===id||tabStop===id||held.has(id)}
function text(s,x,y,color=ivory,align='left',size=compact?12:14){
  pen.font='500 '+size+'px Plex,Consolas,monospace';
  pen.textAlign=align;
  label(s,Math.round(x),Math.round(y),color);
}
function button(id,s,x,y,w,c=ivory,h=line){
  const over=hot(id);
  const el=locate(id,x,y,w,h);
  const size=Math.max(10,Math.min(compact?12:14,Math.floor((w-1)/((s.length+2)*.61))));
  text((over?'>':'[')+s+(over?'<':']'),x+w*.5,y+h*.5,el.disabled?'#839099':over?gold:c,'center',size);
}
// Whole-number hit regions are shared by touch, focus and the painted labels.
function row(x,y,w,items){
  const total=items.reduce((n,[id,s,weight])=>n+weight,0);
  let a=x,k=0;
  for(const [id,s,weight,c] of items){
    const b=x+Math.round(w*(k+=weight)/total);
    button(id,s,a,y,b-a,c);a=b;
  }
}
function signature(x,y,name,unit){
  pen.textAlign='left';
  nameplate(name,x,y);
  text(unit,x,y+26,ice,'left',12);
}
function launchKey(x,y,w){
  const on=hot('launch');
  locate('launch',x,y,w,60);
  const origin=x+w-8;
  text(' /\\ ',origin-10,y+9,on?ivory:ice,'center',14);
  text(' || ',origin-10,y+21,ivory,'center',14);
  text('/##\\',origin-10,y+33,on?gold:ivory,'center',14);
  text(on?'*WW*':"'vv'",origin-10,y+46,on?ivory:gold,'center',14);
  text(on?'> LAUNCH <':'[ LAUNCH ]',origin-37,y+24,on?ivory:gold,'right',compact?13:16);
  if(!compact)text('from Earth',origin-37,y+43,faint,'right',12);
}
function mapHUD(){
  const gal=galaxyMode(),w=right-left, watch=hover<0?selected:hover;
  const narrow=w<720;
  const clockWidth=narrow?w:Math.min(486,w*.5);
  const d=timeInput.value||new Date(date).toISOString().slice(0,10);
  const timeItems=[['date',d,14,ice],['pause',paused?'Play':'Pause',8,paused?gold:ivory],
    ['speed',rates[rate]+'d/s',8],['now','Now',6]];
  row(left,top,clockWidth,timeItems);
  const toolsWidth=narrow?w:Math.min(462,w-clockWidth-5);
  row(right-toolsWidth,top+(narrow?line:0),toolsWidth,[
    ['minus','-',5],['plus','+',5],['rotate',rotate?'Pan':'Tilt',6],
    ['home','Reset',7],['galaxy',gal?'Sun':'Milky Way',10,ice],['help','?',5]]);
  const b=bodies[watch],p=position(watch,date);
  const info=gal?'Orion Spur':watch?p.r.toFixed(3)+' AU   '+p.longitude.toFixed(1)+' deg':'The system origin';
  const name=gal?'Milky Way':b.name;
  const plate=width>1220?330:277;
  if(!narrow){
    signature(left+8,bottom-49,name,info);
    if(w-plate-166>b.fact.length*7.25)text(gal?'Our place in the spiral.':b.fact,left+plate,bottom-57,faint,'left',12);
    else text(gal?'Tap the Sun to return':'Drag a planet, then let go.',left+plate,bottom-57,faint,'left',12);
  }else{
    text(name,left+4,bottom-68,gold,'left',15);
    text(info,left+4,bottom-50,ice,'left',11);
  }
  launchKey(right-(narrow?126:164),bottom-(narrow?87:64),narrow?126:164);
  const step=bodies[selected].yearDays*day;
  const dir=date+step>last?-1:1;
  const options=[['choose','Planets',10,ice]];
  if(!gal&&selected){
    options.push(['year',(dir===1?'+':'-')+'1 orbit',10]);
    $('year').disabled=date+dir*step<first;
    options.push(['tug','Tug',6]);
  }
  options.push(['zen','Hide',7]);
  row(narrow?left:left+plate-6,bottom-line,narrow?w:Math.min(w-plate-160,382),options);
}
function flightHUD(){
  // Keep the cockpit type readable even when the Sun is directly behind it.
  for(const [edge,inside] of [[0,top+84],[height,bottom-(touch||right-left<840?110:78)]]){
    const shade=pen.createLinearGradient(0,edge,0,inside);
    shade.addColorStop(0,'rgba(0,0,0,.95)');
    shade.addColorStop(.58,'rgba(0,0,0,.79)');
    shade.addColorStop(1,'rgba(0,0,0,0)');
    pen.fillStyle=shade;
    pen.fillRect(0,edge,width,inside-edge);
  }
  const s=flight.state,w=right-left;
  const small=w<780,ship=s.eva?'Board':'Spacewalk';
  const stateName={approach:'Earth',ascent:'Ascent',flight:'Flight',spacewalk:'EVA'}[s.phase];
  const info=s.eva?'Tether '+s.tether.toFixed(1)+' m  '+s.evaSpeed.toFixed(1)+' m/s':s.phase==='approach'?'Approaching Earth':s.altitude.toFixed(1)+' km   '+s.speed.toFixed(2)+' km/s';
  if(!small)signature(left+7,top+24,stateName,info);
  else{
    text(stateName.toUpperCase(),left+5,top+18,gold);
    text(info,left+5,top+50,ice,'left',11);
  }
  const sizes=small?Math.min(w*.66,244):390;
  row(right-sizes,top,sizes,[['back','Map',6,ice],['pause',flightPaused?'Play':'Pause',7],['home',small?'Home':'Recall',7],['help','?',5]]);
  if(s.phase!=='approach'&&w>1080){
    const heading=Math.round(s.yaw%360+360)%360;
    text('Pitch '+Math.round(s.pitch)+' deg    Heading '+String(heading).padStart(3,'0')+' deg',width/2,top+line/2,ice,'center',12);
  }
  const y=bottom-line;
  const pilot=touch||w<840;
  const x=pilot?right-Math.min(w-137,238):right-346;
  const controls=[['eva',s.canEva?ship:'Stand by',13,s.canEva?gold:faint],['zen','Hide',6]];
  $('eva').disabled=!s.canEva;
  row(x,y,right-x,controls);
  if(pilot){
    row(x,y-line,right-x,[['burn','Thrust',11,s.thrust?gold:ivory],['brake','Brake',9,s.braking?gold:ivory]]);
    const u=Math.min(48,Math.floor((x-left)/3));
    button('up','^',left+u,y-line,u);
    button('down','v',left+u,y,u);
    button('left','<',left,y,u);
    button('right','>',left+2*u,y,u);
  }else{
    const helm=left+8, baseline=y+line/2;
    text(s.eva?'WASD to move':'WASD to steer',helm,baseline,ivory);
    text(s.eva?'Space to jet':'Space for thrust',helm+143,baseline,s.thrust?gold:ivory);
    text('Shift to brake',helm+311,baseline,s.braking?gold:ivory);
    text(s.canEva?(s.eva?'E to board':'E to spacewalk'):'Drag to orbit the camera',right-8,y-13,ice,'right',12);
  }
}

function menuHUD(){
  pen.fillStyle='rgba(0,0,0,.88)';
  pen.fillRect(0,0,width,height);
  const planets=sheet==='planets';
  const w=Math.min(545,right-left),x=Math.floor((width-w)/2);
  const h=bottom-top;
  const lines=flight?[
    'W A S D       pitch and steer','Space         thrust','Shift         brake','E             spacewalk or board',
    'Home          recall ship','Drag          look around','Pinch, +/-    zoom','P             pause flight','Esc           back to map'
  ]:[
    'Pull a planet and let go.','Drag to pan. Shift-drag to tilt.',
    'Pinch, +/-    zoom','Space         pause time','0 to 8        pick a body',
    'Enter         launch from Earth','G             Milky Way','Z             hide controls',
    'Sizes exaggerated; orbits compressed.','Positions approximate, 1800 to 2050.'
  ];
  const u=Math.min(line,Math.floor(h/6));
  const gap=Math.min(26,Math.floor((h-2*u)/(lines.length+1)));
  let y=Math.round(top+h/2-(planets?5*u:(lines.length+1)*gap+(flight?1:2)*u)/2);
  text(planets?'CHOOSE A BODY':'FLIGHT MANUAL',width/2,y+12,gold,'center',15);
  if(planets){
    y+=u;
    for(let i=0;i<9;i++){
      const col=i%3,r=Math.floor(i/3);
      button('planet'+i,bodies[i].name,Math.round(x+w*col/3),y+r*u,Math.floor(w/3),i===selected?gold:ivory,u);
    }
    y+=3*u;
  }else{
    y+=gap*1.55;
    const font=Math.min(compact?12:15,gap-1);
    for(const message of lines){
      text(message,width/2-17*font*.6,y,ivory,'left',font);
      y+=gap;
    }
    y-=gap/2;
    if(!flight){
      const star=bodies[selected];
      if($('source').getAttribute('href')!==star.source)$('source').href=star.source;
      button('source','NASA: '+star.name,x,y,w/2,ice,u);
      button('jpl','JPL data',x+w/2,y,w/2,ice,u);
      y+=u;
    }
  }
  button('close','Back',x,y,w,gold,u);
}
function overlay(){
  pen.save();pen.textBaseline='middle';
  visible.clear();
  const mode=flight?flight.state.phase:galaxyMode()?'galaxy':'solar';
  if(mode!==lastMode){
    canvas.dataset.mode=mode;lastMode=mode;
    $('status').textContent=mode==='flight'?'Flight. Press E to take a spacewalk.':mode;
  }
  if(sheet)menuHUD();
  else if(zen)button('zen','+',right-44,bottom-line,44,faint);
  else if(flight)flightHUD();
  else mapHUD();
  for(const [key,el] of spots)if(!visible.has(key)&&!el.hidden)el.hidden=true;
  pen.restore();
}
function updateDate(){
  const next=new Date(date).toISOString().slice(0,10);
  if(latestDay!==next){latestDay=next;timeInput.value=next}
}
function resetInput(){
  keys.clear();pressedSinceTick.clear();pointers.clear();held.clear();
  active=null;hover=-1;mouseOver='';canvas.style.cursor='grab';
}
function panel(name=''){
  resetInput();
  sheet=name;lastFrame=0;
  canvas.focus({preventScroll:true});wake();
}
function fly(){
  resetInput();
  flight=window.createFlight({view:{...view,focus:[...view.focus]},date,grid,reduce:reduce.matches,
    offsets:displacement.map(item=>({...item}))});
  move=null;flightPaused=false;zen=false;lastFrame=0;
  canvas.focus({preventScroll:true});wake();
}
function leaveFlight(){
  resetInput();flight=null;zen=false;lastFrame=0;
  canvas.focus({preventScroll:true});wake();
}
function action(command){pressedSinceTick.clear();flight?.action(command);flightPaused=false;wake()}
function pause(){
  if(flight)flightPaused=!flightPaused;
  else paused=!paused;
  lastFrame=0;wake();
}
function wake(){if(!raf&&!document.hidden)raf=requestAnimationFrame(frame)}
function frame(ts){
  raf=0;
  const dt=lastFrame&&!sheet?Math.min(.06,(ts-lastFrame)/1000):0;
  lastFrame=ts;
  let moving=false;
  if(flight){
    if(pressedSinceTick.size && !flightPaused && dt>0){
      flightKeys.clear();
      for(const code of keys)flightKeys.add(code);
      for(const code of pressedSinceTick)flightKeys.add(code);
      flight.draw(dt,flightKeys);
      pressedSinceTick.clear();
    }else flight.draw(flightPaused?0:dt,keys);
    moving=!flightPaused;
  }else{

    if(move){
      move.elapsed+=dt;
      const k=reduce.matches?1:smooth(0,move.duration,move.elapsed);
      // Track the Sun before zooming away from the galactic center.
      view=interpolate(move.from,move.to,k);
      const s=clamp((view.zoom-.058)/.25,0,1);
      const offset=move.to.zoom>move.from.zoom?k+(1-k)*s:k*(1-s);
      if((move.to.zoom<.19)!==(move.from.zoom<.19))view.focus=move.from.focus.map((a,i)=>mix(a,move.to.focus[i],offset));
      if(k===1){view=move.to;move=null}else moving=true;
    }
    if(!paused&&!active&&!sheet){
      date=clamp(date+dt*day*rates[rate],first,last);
      if(date===first||date===last)paused=true;
      updateDate();moving=true;
    }
    for(const [i,s] of displacement.entries()){
      if(i===active?.i||!(s.x||s.y||s.vx||s.vy))continue;
      // Under-damped displacement from the moving reference point.
      for(const a of ['x','y']){
        const v='v'+a;
        if(reduce.matches||Math.abs(s[a])+Math.abs(s[v])<.1){s[a]=s[v]=0;continue}
        const k=Math.exp(-4.2*dt), co=Math.cos(10*dt), si=Math.sin(10*dt);
        const c=(s[v]+4.2*s[a])/10;
        const next=k*(s[a]*co+c*si);
        s[v]=10*k*(c*co-s[a]*si)-4.2*next;s[a]=next;
        moving=true;
      }
    }
    drawMap();
  }
  overlay();
  if(!sheet&&moving)wake();else lastFrame=0;
}
function resize(){
  const previous=overview(galaxyMode());
  width=canvas.clientWidth;height=canvas.clientHeight;
  if(!points.length)view=overview();
  else if(!move){
    const next=overview(galaxyMode());
    if(view.pitch===previous.pitch)view.pitch=next.pitch;
    if(view.panY===previous.panY)view.panY=next.panY;
  }
  compact=width<740||height<510;
  touch=matchMedia('(pointer: coarse)').matches;
  const inset=getComputedStyle(document.querySelector('main'));
  const gap=compact?5:Math.min(40,Math.floor(width*.018));
  left=gap+parseInt(inset.paddingLeft);right=width-gap-parseInt(inset.paddingRight);
  top=(compact?3:12)+parseInt(inset.paddingTop);bottom=height-(compact?3:16)-parseInt(inset.paddingBottom);
  line=height<440?34:44;
  dpr=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  pen.setTransform(dpr,0,0,dpr,0,0);grid.resize(width,height,dpr);wake();
}
function hit(x,y){
  let best=-1,d=Infinity;
  for(const [i,b] of points.entries()){
    if(galaxyMode()&&i>0)break;
    const dist=Math.hypot(x-b.x,y-b.y);
    if(dist<=Math.max(16,b.rad+5)&&dist<d){best=i;d=dist}
  }
  return best;
}
function local(e){
  const b=canvas.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top];
}
function span(){
  const [[x,y],[a,b]]=pointers.values();
  return Math.hypot(a-x,b-y)||1;
}
canvas.onpointerdown=e=>{
  if(sheet){panel();return}
  if(e.button!==0&&e.button!==2)return;
  const [x,y]=local(e);
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,[x,y]);
  if(pointers.size>=2){active=null;pinch=span();wake();return}
  if(flight){active={x,y,moved:false,i:-1};return}
  move=null;
  const turning=e.button===2||e.shiftKey||rotate;
  const i=turning?-1:hit(x,y);
  active={x,y,i,...view,turning,ox:points[i]?.x,oy:points[i]?.y,moved:false};
  if(i>=0&&!galaxyMode())choose(i);
  canvas.style.cursor='grabbing';
};
canvas.onpointermove=e=>{
  const [x,y]=local(e);
  if(pointers.has(e.pointerId))pointers.set(e.pointerId,[x,y]);
  if(pointers.size>=2){
    const [[a,b],[f,g]]=pointers.values(),dist=span();setZoom(view.zoom*dist/pinch,(a+f)/2,(b+g)/2);pinch=dist;return;
  }
  if(flight){if(active){flight.drag(x-active.x,y-active.y);active.x=x;active.y=y;wake()}return}
  if(!active){
    const i=hit(x,y);
    if(i!==hover){hover=i;canvas.style.cursor=i>=0?'pointer':'grab';wake()}
    return;
  }
  const dx=x-active.x,dy=y-active.y,i=active.i;
  if(Math.hypot(dx,dy)>4)active.moved=true;
  if(!active.moved)return;
  if(i>0)stretch(i,active.ox+dx-points[i].ox,active.oy+dy-points[i].oy);
  else if(active.turning){
    view.yaw=active.yaw-dx*.006;
    view.pitch=clamp(active.pitch+dy*.005,-1.48,1.48);wake();
  }else{view.panX=active.panX+dx;view.panY=active.panY+dy;wake()}
};
canvas.onpointerup=canvas.onpointercancel=e=>{
  pointers.delete(e.pointerId);
  const target=active;
  active=null;hover=-1;canvas.style.cursor='grab';wake();
  if(flight||!target||target.moved||e.type==='pointercancel')return;
  if(galaxyMode()&&target.i===0)reset();
  else if(target.i===3)fly();
};
canvas.onpointerleave=()=>{if(hover!==-1&&!active){hover=-1;wake()}};
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onwheel=e=>{
  if(sheet)return;
  e.preventDefault();setZoom(view.zoom*Math.exp(-clamp(e.deltaY,-160,160)*.0028),...local(e));
};



// The same key state drives full-size keyboards and simultaneous phone touches.
function hold(id,name,code){
  const el=register(id,name);
  el.onpointerdown=e=>{
    el.setPointerCapture(e.pointerId);held.set(id,code);engage(code);
  };
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=()=>{
    held.delete(id);keys.delete(code);wake();
  };
  el.onkeydown=e=>{
    if(e.key==='Enter'||e.key===' '){
      e.preventDefault();held.set(id,code);engage(code);
    }
  };
  el.onkeyup=el.onpointerup;
}
register('date','Orbital date UTC');
register('pause','Play or pause time',pause);
register('speed','Change days per second',()=>{rate=(rate+1)%rates.length;paused=false});
register('now','Show today',()=>{date=Date.now();paused=true;updateDate()});
register('minus','Zoom out',()=>setZoom(view.zoom/1.4));
register('plus','Zoom in',()=>setZoom(view.zoom*1.4));
register('rotate','Toggle tilt on drag',()=>{
  rotate=!rotate;$('rotate').setAttribute('aria-pressed',String(rotate));
});
register('home','Reset view or recall ship',()=>flight?action('home'):reset());
register('galaxy','Switch between Milky Way and solar system',()=>reset(!galaxyMode()));
register('help','Show controls',()=>panel('help'));
register('choose','Choose a planet',()=>panel('planets'));
bodies.forEach((b,i)=>{
  register('planet'+i,b.name,()=>{panel();choose(i)},$('bodies'));
});
register('year','Jump one orbit',()=>{
  const step=bodies[selected].yearDays*day;
  const next=date+(date+step>last?-step:step);
  if(next<first||next>last)return;
  date=next;paused=true;updateDate();
});
register('tug','Tug selected planet',()=>stretch(selected,Math.min(width*.19,130),height*.085));
register('zen','Toggle controls',()=>{zen=!zen});
register('source','NASA facts for the selected planet');
register('jpl','JPL orbital data');
register('launch','Launch from Earth',fly);
register('back','Return to map',leaveFlight);
register('eva','Spacewalk or board the ship',()=>action('eva'));
register('close','Close controls',()=>panel());
hold('burn','Thrust','Space');hold('brake','Brake','ShiftLeft');
hold('left','Turn left','KeyA');hold('right','Turn right','KeyD');
hold('up','Pitch up','KeyW');hold('down','Pitch down','KeyS');

timeInput.addEventListener('focus',()=>{paused=true;wake()});
timeInput.oninput=timeInput.onchange=()=>{
  paused=true;
  if(timeInput.validity.valid&&Number.isFinite(timeInput.valueAsNumber)){
    date=timeInput.valueAsNumber;latestDay=timeInput.value;
  }
  wake();
};
timeInput.addEventListener('blur',()=>{latestDay='';updateDate()});
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.altKey||e.ctrlKey||e.target===timeInput)return;
  if(e.key==='Tab')return;
  if(e.key==='Escape'){
    if(sheet)panel();else if(zen){zen=false;wake()}else if(flight)leaveFlight();
    return;
  }
  if(!e.repeat&&(e.key==='?'||e.code==='KeyH')){panel(sheet?'':'help');return}
  if(sheet)return;
  if(e.target.matches('button,a')&&(e.key==='Enter'||e.key===' '))return;
  if(e.code==='KeyZ'&&!e.repeat){zen=!zen;wake();return}
  const plus=e.key==='+'||e.key==='=',minus=e.key==='-';
  if(plus||minus)setZoom(view.zoom*(plus?1.3:1/1.3));
  else if(e.key==='Home')flight?action('home'):reset();
  else if(flight){
    if(e.code==='KeyE'&&!e.repeat&&flight.state.canEva)action('eva');
    else if(e.code==='KeyP'&&!e.repeat)pause();
    else if(/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space|ShiftLeft|ShiftRight)$/.test(e.code)){
      engage(e.code);
    }else return;
  }else if(/^[0-8]$/.test(e.key))choose(+e.key);
  else switch(e.key){
    case 'ArrowLeft':if(e.shiftKey)view.yaw+=.12;else view.panX+=35;break;
    case 'ArrowRight':if(e.shiftKey)view.yaw-=.12;else view.panX-=35;break;
    case 'ArrowUp':if(e.shiftKey)view.pitch=Math.min(1.48,view.pitch+.1);else view.panY+=35;break;
    case 'ArrowDown':if(e.shiftKey)view.pitch=Math.max(-1.48,view.pitch-.1);else view.panY-=35;break;
    case ' ':if(!e.repeat)pause();break;
    case 'G':case 'g':if(!e.repeat)reset(!galaxyMode());break;
    case 'Enter':if(!e.repeat)fly();break;
    default:return;
  }
  e.preventDefault();wake();
});
document.addEventListener('keyup',e=>{keys.delete(e.code);wake()});
window.addEventListener('blur',()=>{resetInput();wake()});
document.addEventListener('visibilitychange',()=>{lastFrame=0;resetInput();if(!document.hidden)wake()});
reduce.addEventListener('change',()=>{if(reduce.matches)paused=true;wake()});
updateDate();
new ResizeObserver(resize).observe(canvas);
document.fonts.ready.then(wake);
resize();
})();
