import {WaveController} from './controller.mjs';
import {chartGeometry} from './core.mjs';
import {readBoundedText} from './network.mjs';
const $=id=>document.getElementById(id);
const controls=['start','pause','stop','locate','station'].map($);
let app,catalog,geoGeneration=0,paintTimer=null,latestPaint=0;
const stateLabels={stopped:'Stopped. Start live view to connect.',paused:'Paused. Start live view to reconnect.',connecting:'Connecting to a real public station…',running:'Connected',offline:'Offline. Choose a station and start again; no automatic retry loop.'};
const utc=n=>new Date(n).toISOString();
function update(model){
 const active=['running','connecting'].includes(model.state);
 $('start').disabled=active;$('pause').disabled=!active;$('stop').disabled=!active;
 $('state').textContent=model.message||stateLabels[model.state];
 if(model.station){
  $('station').value=model.station.id;
  $('station-meta').textContent=`${model.station.id} · ${model.station.lat.toFixed(4)}°, ${model.station.lon.toFixed(4)}° · ${model.station.instrument}`;
  $('map').href=`https://www.openstreetmap.org/?mlat=${model.station.lat}&mlon=${model.station.lon}#map=8/${model.station.lat}/${model.station.lon}`;
  $('selection-note').textContent=model.distance===null?'Manual selection · Bay Area starting point. No reader location used.':`${model.state==='running'?'Nearest available among the checked catalog candidates':'Nearby catalog candidate'} · approximately ${Math.round(model.distance)} km from the rounded location. Availability is confirmed only after a recent packet arrives.`;
 }
 const points=model.buffer.points;
 if(points.length){
  const last=points.at(-1).time,age=Math.max(0,Math.round((model.lastFetch-last)/1000));
  $('time-meta').textContent=`Samples ${utc(points[0].time)} — ${utc(last)} · latest packet received ${utc(model.lastFetch)} · sample age at receipt ${age}s · ${model.buffer.rate} samples/s`;
 }else $('time-meta').textContent='No samples received · units: uncalibrated instrument counts';
 const now=Date.now(),wait=matchMedia('(prefers-reduced-motion: reduce)').matches?1000:250;
 if(!paintTimer)paintTimer=setTimeout(()=>{paintTimer=null;latestPaint=Date.now();draw(model);},Math.max(0,wait-(now-latestPaint)));
}
function element(tag,attrs={},text){const node=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,value]of Object.entries(attrs))node.setAttribute(key,String(value));if(text!==undefined)node.textContent=text;return node;}
function draw(model){
 const svg=$('chart'),points=model.buffer.points;
 svg.replaceChildren();svg.append(element('title',{id:'chart-title'},points.length?`${model.station.id}: observed ground-motion waveform`:'No waveform loaded'));
 if(!points.length){svg.append(element('desc',{id:'chart-description'},'No observed data yet. No synthetic fallback is used.'),element('text',{x:360,y:125,'text-anchor':'middle'},model.state==='connecting'?'Waiting for an actual waveform packet…':'Start live view to listen.'));return;}
 const end=points.at(-1).time,start=end-120000;
 const chart=chartGeometry(points,{start,end,width:606,height:164,interval:1000/model.buffer.rate});
 svg.append(element('desc',{id:'chart-description'},`Two-minute window ending ${utc(end)}. Raw instrument counts range ${chart.min} to ${chart.max}; ${chart.gaps} internal data gaps. Vertical axis auto-fits; no calibrated ground displacement or magnitude is shown.`));
 svg.append(element('text',{x:96,y:22},'VERTICAL · UNCALIBRATED'),element('text',{x:14,y:122,transform:'rotate(-90 14 122)','text-anchor':'middle'},'Instrument counts'));
 const g=element('g',{transform:'translate(96 40)'});
 for(const [y,value]of [[0,chart.max],[82,(chart.min+chart.max)/2],[164,chart.min]])g.append(element('line',{x1:0,y1:y,x2:606,y2:y,stroke:'#343431'}),element('text',{x:-9,y:y+4,'text-anchor':'end'},Number(value.toFixed(2)).toLocaleString('en-US')));
 g.append(element('path',{class:'y-axis',d:'M0 0V164',fill:'none',stroke:'#a7a7a0','stroke-width':1}));
 for(const d of chart.paths)g.append(element('path',{d,fill:'none',stroke:'#a0c79a','stroke-width':1.2,'vector-effect':'non-scaling-stroke'}));
 g.append(element('text',{x:0,y:187},utc(start).slice(11,19)+' UTC'),element('text',{x:606,y:187,'text-anchor':'end'},utc(end).slice(11,19)+' UTC'));
 svg.append(g,element('text',{x:76,y:255},`2-minute window · ${chart.gaps} internal gap(s) · blank areas = no received data`));
}
try{
 const response=await fetch('./catalog.json',{credentials:'omit',signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error('Bundled catalog unavailable');
 const text=await readBoundedText(response,300000);catalog=JSON.parse(text);
 if(!Array.isArray(catalog.stations)||!catalog.stations.length||catalog.stations.length>2000)throw new Error('Invalid station catalog');
 for(const station of catalog.stations){
  if(!/^[A-Z0-9]{1,2}\.[A-Z0-9]{1,5}\.[A-Z0-9]{0,2}\.BHZ$/.test(station.id)||!Number.isFinite(station.lat)||Math.abs(station.lat)>90||!Number.isFinite(station.lon)||Math.abs(station.lon)>180||typeof station.instrument!=='string'||station.instrument.length>300)throw new Error('Invalid station metadata');
  const option=document.createElement('option');option.value=station.id;option.textContent=`${station.id} · ${station.lat.toFixed(2)}°, ${station.lon.toFixed(2)}°`;$('station').append(option);
 }
 const initial=catalog.stations.find(s=>s.id==='BK.CMB.00.BHZ')||catalog.stations[0];
 app=new WaveController({stations:catalog.stations,onUpdate:update});app.station=initial;
 controls.forEach(c=>c.disabled=false);$('pause').disabled=true;$('stop').disabled=true;
 $('catalog-note').textContent=`Bundled catalog: ${catalog.stations.length} public vertical BHZ stations from the BK, IU and II networks, captured ${catalog.retrievedAt}. It is not a comprehensive or continuously updated global station list. A listed stream may now be offline.`;
 update(app);
 $('start').addEventListener('click',()=>{geoGeneration++;app.start(catalog.stations.find(s=>s.id===$('station').value));});
 $('pause').addEventListener('click',()=>{geoGeneration++;app.pause();});
 $('stop').addEventListener('click',()=>{geoGeneration++;app.stop();});
 $('station').addEventListener('change',()=>{const selected=catalog.stations.find(s=>s.id===$('station').value);geoGeneration++;app.stop();app.station=selected;app.buffer.points=[];update(app);});
 $('locate').addEventListener('click',()=>{
  app.stop();const generation=++geoGeneration;
  if(!navigator.geolocation){$('state').textContent='Browser location is unavailable. Choose a public station manually.';return;}
  $('state').textContent='Waiting for the browser’s location permission. Nothing has been saved.';
  $('stop').disabled=false;
  navigator.geolocation.getCurrentPosition(position=>{
   if(generation!==geoGeneration||document.hidden)return;
   try{app.nearby({latitude:position.coords.latitude,longitude:position.coords.longitude});}catch{$('state').textContent='Location could not be used. Choose a station manually.';}
  },()=>{if(generation===geoGeneration)$('state').textContent='Location was denied, unavailable or timed out. Choose a station manually.';},{enableHighAccuracy:false,timeout:8000,maximumAge:60000});
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden){geoGeneration++;app.hide();}});
 const observer=new IntersectionObserver(entries=>{if(!entries[0].isIntersecting){geoGeneration++;app.hide();}},{threshold:0});observer.observe($('widget'));
 window.addEventListener('pagehide',()=>{geoGeneration++;clearTimeout(paintTimer);observer.disconnect();app.destroy();},{once:true});
 window.addEventListener('message',event=>{if(event.origin===location.origin&&event.source===parent&&event.data==='seismograph-stop'){geoGeneration++;app.pause('Paused by the containing page. Start to reconnect.');}});
}catch(error){$('state').textContent=`Live view unavailable: ${error.message}. No signal has been substituted.`;controls.forEach(c=>c.disabled=true);}
