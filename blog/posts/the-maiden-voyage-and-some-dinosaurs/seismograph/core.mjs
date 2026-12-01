import { decompress } from './vendor/seedcodec-3.2.7.mjs';

export function roundPosition({latitude,longitude}) {
  if (!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180) throw new Error('Invalid coordinates');
  return {latitude:Math.round(latitude*10)/10,longitude:Math.round(longitude*10)/10};
}

export function nearestStations(stations, position) {
  const {latitude,longitude}=roundPosition(position);
  const rad = n => n*Math.PI/180;
  return stations.map(station => {
    const a = Math.sin(rad(station.lat-latitude)/2)**2 + Math.cos(rad(latitude))*Math.cos(rad(station.lat))*Math.sin(rad(station.lon-longitude)/2)**2;
    return {station,distance:6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(Math.max(0,1-a)))};
  }).sort((a,b)=>a.distance-b.distance);
}

export function parseSeedLinkPacket(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength<72 || buffer.byteLength>65544) throw new Error('Invalid packet size');
  const b=new Uint8Array(buffer); const v=new DataView(buffer,8); const str=(offset,length)=>new TextDecoder('ascii').decode(new Uint8Array(buffer,8+offset,length)).trim();
  if (b[0]!==83||b[1]!==76||!/^[0-9A-Fa-f]{6}$/.test(new TextDecoder().decode(b.subarray(2,8)))||!['D','R','Q','M'].includes(str(6,1))) throw new Error('Invalid SeedLink/MiniSEED header');
  const year=v.getUint16(20),day=v.getUint16(22),hour=v.getUint8(24),minute=v.getUint8(25),second=v.getUint8(26),fraction=v.getUint16(28);
  if (year<1900||year>2100||day<1||day>(new Date(Date.UTC(year,1,29)).getUTCMonth()===1?366:365)||hour>23||minute>59||second>59||fraction>9999) throw new Error('Invalid packet timestamp');
  let start=Date.UTC(year,0,day,hour,minute,second)+fraction/10;
  if (!(v.getUint8(36)&2)) start+=v.getInt32(40)/10;
  const count=v.getUint16(30),factor=v.getInt16(32),multiplier=v.getInt16(34);
  let rate=(factor>0?factor:factor<0?-1/factor:0)*(multiplier>0?multiplier:multiplier<0?-1/multiplier:0);
  const dataOffset=v.getUint16(44); let block=v.getUint16(46); let encoding, littleEndian, exponent;
  const visited=new Set();
  while(block) {
    if(block<48||block+8>v.byteLength||block+8>dataOffset||visited.has(block)||visited.size>=32) throw new Error('Invalid blockette chain');
    visited.add(block);
    const type=v.getUint16(block);
    if(type===1000) {encoding=v.getUint8(block+4);const byteOrder=v.getUint8(block+5);if(byteOrder>1)throw new Error('Invalid byte order');littleEndian=byteOrder===0;exponent=v.getUint8(block+6);}
    if(type===100) rate=v.getFloat32(block+4);
    if(type===1001) start+=v.getInt8(block+5)/1000;
    block=v.getUint16(block+2);
  }
  if(![1,3,4,5,10,11].includes(encoding)) throw new Error('Unsupported encoding');
  if(exponent<8||exponent>16||2**exponent!==v.byteLength||dataOffset<56||dataOffset>=v.byteLength||!count||count>20000||!Number.isFinite(rate)||rate<=0||rate>1000) throw new Error('Invalid record bounds');
  const samples=Array.from(decompress(encoding,new DataView(buffer,8+dataOffset,v.byteLength-dataOffset),count,littleEndian));
  if(samples.length!==count||samples.some(n=>!Number.isFinite(n)||Math.abs(n)>1e12)) throw new Error('Invalid amplitude');
  const net=str(18,2),sta=str(8,5),loc=str(13,2),cha=str(15,3);
  if(!/^[A-Z0-9]{1,2}$/.test(net)||!/^[A-Z0-9]{1,5}$/.test(sta)||!/^[A-Z0-9]{0,2}$/.test(loc)||!/^[A-Z0-9]{3}$/.test(cha)) throw new Error('Invalid station code');
  return {id:`${net}.${sta}.${loc}.${cha}`,start,rate,samples,encoding};
}

export class WaveBuffer {
  constructor(windowMs=120000,maxPoints=24000) {this.windowMs=windowMs;this.maxPoints=maxPoints;this.points=[];this.rate=0;}
  add(record) {
    if(!Number.isFinite(record.start)||!Number.isFinite(record.rate)||record.rate<=0||!Array.isArray(record.samples)||record.samples.length>20000||record.samples.some(n=>!Number.isFinite(n)||Math.abs(n)>1e12)) throw new Error('Invalid samples');
    const points=new Map(this.points.map(p=>[p.time,p.value]));
    record.samples.forEach((value,i)=>points.set(record.start+i*1000/record.rate,value));
    this.points=Array.from(points,([time,value])=>({time,value})).sort((a,b)=>a.time-b.time);
    const latest=this.points.at(-1)?.time;
    this.points=this.points.filter(p=>p.time>=latest-this.windowMs).slice(-this.maxPoints);
    this.rate=record.rate;
  }
}

export function chartGeometry(points,{start,end,width,height,interval}) {
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||width<=0||height<=0||points.length>24000) throw new Error('Invalid chart bounds');
  const selected=points.filter(p=>p.time>=start&&p.time<=end);
  if(!selected.length)return {paths:[],min:0,max:1,gaps:0};
  let min=Infinity,max=-Infinity;
  selected.forEach(p=>{if(!Number.isFinite(p.value)||!Number.isFinite(p.time))throw new Error('Invalid chart point');min=Math.min(min,p.value);max=Math.max(max,p.value);});
  if(min===max){min-=1;max+=1;}
  const paths=[];let path='';let previous;
  for(const p of selected){
    const x=+(width*(p.time-start)/(end-start)).toFixed(2),y=+(height*(max-p.value)/(max-min)).toFixed(2);
    if(previous!==undefined&&p.time-previous>interval*1.6){paths.push(path);path='';}
    path+=(path?' L':'M')+x+','+y;previous=p.time;
  }
  if(path)paths.push(path);
  return {paths,min,max,gaps:Math.max(0,paths.length-1)};
}
