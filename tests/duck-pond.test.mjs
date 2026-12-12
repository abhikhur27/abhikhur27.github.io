import test from 'node:test';
import assert from 'node:assert/strict';
import {makeWorld, land, pond, quack, island, wet, padY} from '../duck/world.js';
import {advance, spawnDuck} from '../duck/brain.js';
import {drop, toss, hop, croak, skipStone} from '../duck/physics.js';
import {daylight, Grid} from '../duck/renderer.js';
import {lightOn} from '../duck/sky.js';
import {lobe,field,smin} from '../duck/field.js';
import {PondAudio} from '../duck/audio.js';

const simulate=(w,b,t,visit=()=>{})=>{for(let n=0;n<Math.round(t*90);n++){advance(w,b,1/90);visit();}};
test('duck autonomy reaches forage, drink, swim and grooming without input',()=>{
  const w=makeWorld(),b=spawnDuck(),seen=new Set();
  simulate(w,b,380,()=>{
    seen.add(b.state);
    assert.ok(island(b.x,b.z)&&Number.isFinite(b.y));
    assert.ok(b.y>=land(b.x,b.z)+b.clearance-.002);
  });
  for(const state of ['REST','PREEN','WANDER','SEEK_FOOD','EAT','SEEK_WATER','DRINK','SWIM'])assert.ok(seen.has(state),state);
});
test('user grain takes precedence over a plant and disappears after pecking',()=>{
  const w=makeWorld(),b=spawnDuck();b.state='SEEK_FOOD';b.goal=w.plants[0];
  const grain=drop(w,b.x+.4,b.z);let pecked=false;
  simulate(w,b,3,()=>{if(b.state==='EAT'&&b.goal===grain)pecked=true;});
  assert.ok(pecked);assert.equal(w.food.length,0);assert.ok(b.hunger<.3);
});
test('toss enters water, splashes, floats, and damps its initial tilt',()=>{
  const w=makeWorld(),b=spawnDuck();b.x=pond.x;b.z=pond.z;b.y=3;b.pitch=.6;toss(b,.2,-1,.3);
  let splash=false,float=false;simulate(w,b,2.5,()=>{splash||=w.rings.length>0;float||=b.afloat;});
  assert.ok(splash&&float);assert.ok(Math.abs(b.pitch)<.2);
});
test('food regrows in stages; particles, calls and food have bounded lifetimes',()=>{
  const w=makeWorld(),b=spawnDuck();w.plants[0].growth=0;b.state='GRABBED';
  for(let i=0;i<70;i++)drop(w,pond.x,pond.z);
  assert.equal(w.food.length,48);quack(w,b);assert.ok(w.call);
  simulate(w,b,29);assert.equal(w.food.length,0);assert.equal(w.plants[0].growth,1);assert.equal(w.call,null);assert.equal(w.bits.length,0);
});
test('opposing unit orbits illuminate both noon and midnight and crossfade at twilight',()=>{
  for(let i=0;i<64;i++){const s=daylight(i*Math.PI/32);assert.ok(Math.abs(Math.hypot(...s.dir)-1)<1e-9);
    assert.deepEqual(s.moonDir,s.sunDir.map(x=>-x));assert.ok(s.dir[1]>=0);}
  const n=daylight(-Math.PI/2),d=daylight(Math.PI/2),tw=daylight(0);
  assert.equal(n.night,1);assert.equal(d.day,1);assert.ok(lightOn(n,...n.moonDir)>.99);
  assert.ok(tw.dusk>.99&&tw.solar>0&&tw.lunar>0);
  assert.ok(Math.abs(lightOn(daylight(-.0001),1,0,0)-lightOn(daylight(.0001),1,0,0))<.01);
});
test('field joins overlap smoothly and use the same weights for feather colour',()=>{
  const parts=[lobe(-.5,0,0,.6,.6,.6,0,1,0),lobe(.5,0,0,.6,.6,.6,.2,0,1)],col=[];
  assert.ok(field(parts,0,0,0,col)<-.1);assert.ok(Math.abs(col[0]-.5)<1e-9&&Math.abs(col[1]-.5)<1e-9);
  assert.ok(Math.abs(field(parts,.001,0,0)-field(parts,-.001,0,0))<1e-8);
  assert.equal(smin(1,2,.2),1);
});
test('foreground outline does not leak ID or ink into the black backdrop',()=>{
  const ids=Uint8Array.from([0,0,0,0,1,1,0,1,1]),depth=Float32Array.from(ids,x=>x?2:Infinity),
    glyphs=Uint16Array.from(ids,x=>x?67:0),styles=Uint16Array.from(ids,x=>x?6:0);
  Grid.prototype.outline.call({ids,depth,glyphs,styles,cols:3,rows:3});
  assert.equal(glyphs[4],47);assert.equal(styles[4],8);assert.equal(glyphs[0],0);assert.equal(ids[0],0);
});
test('frog arcs, lands, nudges its pad, and stays attached until the next hop',()=>{
  const w=makeWorld(),b=spawnDuck(),f=w.frog,p=w.pads[1];b.state='GRABBED';
  croak(w,true);assert.ok(f.croak>0);hop(w,p.x,p.z);simulate(w,b,f.duration*.5);assert.ok(f.y>.18);
  simulate(w,b,.9);assert.equal(f.state,'perched');assert.equal(f.pad,p);assert.ok(p.wobble>0&&w.rings.length>0);
  assert.equal(f.x,p.x);assert.ok(Math.abs(f.y-padY(p,w.clock))<.001);
});
test('rain speeds flower regrowth and skips make diminishing rings then disappear',()=>{
 const w=makeWorld(),b=spawnDuck();b.state='GRABBED';w.rain=true;w.plants[0].growth=0;
 simulate(w,b,1);assert.ok(w.rings.length>0&&w.plants[0].growth>2/27);
 w.rain=false;skipStone(w);const stone=w.pebbles[0];const bounce=[];
 simulate(w,b,2,()=>{if(stone.hits>bounce.length)bounce.push(stone.vy);});
 assert.equal(w.pebbles.length,0);assert.equal(stone.hits,4);assert.ok(bounce[0]>bounce[1]&&bounce[1]>bounce[2]);
});
test('satisfied duck sleeps on shore, and food or a quack wakes it',()=>{
 const w=makeWorld(),b=spawnDuck();w.night=1;b.hunger=.06;b.thirst=.06;
 simulate(w,b,3);assert.equal(b.state,'NAP');assert.equal(wet(b.x,b.z),false);
 quack(w,b);assert.equal(b.state,'REST');b.state='NAP';drop(w,b.x+.3,b.z);simulate(w,b,.4);assert.notEqual(b.state,'NAP');
});
test('nearby perched friends exchange one soft call and a delayed answer',()=>{
 const w=makeWorld(),b=spawnDuck(),heard=[];w.sound=(k,v)=>heard.push([k,v,w.clock]);
 w.nextHello=0;Object.assign(w.frog,{x:b.x+.8,z:b.z,pad:null,wait:12,cool:2});
 simulate(w,b,1);assert.deepEqual(heard.map(e=>e[0]),['quack','croak']);
 assert.ok(heard.every(e=>e[1]<1)&&heard[1][2]-heard[0][2]>.4&&w.nextHello>12);
});
test('sound follows actual landings rather than every fixed physics tick',()=>{
 const w=makeWorld(),b=spawnDuck(),heard=[];b.state='GRABBED';w.sound=(k,v)=>heard.push([k,v]);
 drop(w,-2,2.9);drop(w,pond.x,pond.z);simulate(w,b,2);
 assert.equal(heard.filter(e=>e[0]==='tap').length,1);assert.ok(heard.some(e=>e[0]==='water'&&e[1]<.4));
});
test('pre-gesture audio is inert without any device or browser globals',()=>{
 const a=new PondAudio();a.event('quack');a.tick(.5,true);a.visibility(true);a.enable(false);
 assert.equal(a.enabled,false);assert.equal(a.ctx,undefined);assert.equal(a.voices,0);
});
