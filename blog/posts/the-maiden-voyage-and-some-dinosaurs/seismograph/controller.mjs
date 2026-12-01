import {SeedStream} from './stream.mjs';
import {nearestStations,parseSeedLinkPacket,WaveBuffer} from './core.mjs';
export class WaveController {
 constructor({stations,Transport=SeedStream,onUpdate=()=>{}}) {
  this.stations=stations;this.onUpdate=onUpdate;this.pending=[];this.state='stopped';this.message='';this.buffer=new WaveBuffer();this.station=null;this.lastFetch=null;this.distance=null;
  this.transport=new Transport({onPacket:(bytes,station)=>{
   const record=parseSeedLinkPacket(bytes);
   const latest=record.start+(record.samples.length-1)*1000/record.rate;
   if(record.id!==station.id)throw new Error('Provider sent an unexpected station. Connection stopped.');
   if(Date.now()-latest>300000||latest-Date.now()>30000)throw new Error('Station data is stale or future-dated. Connection stopped.');
   this.buffer.add(record);this.lastFetch=Date.now();this.pending=[];this.onUpdate(this);
  },onState:(state,message)=>{
   this.state=state;this.message=message;
   if(state==='offline'&&this.pending.length){const next=this.pending.shift();this.connect(next.station,next.distance);return;}
   this.onUpdate(this);
  }});
 }
 connect(station,distance=null){this.station=station;this.distance=distance;this.buffer=new WaveBuffer();this.lastFetch=null;this.transport.start(station);}
 start(station=this.station){this.pending=[];this.connect(station);}
 nearby(position){const ranked=nearestStations(this.stations,position).slice(0,3);const first=ranked.shift();this.pending=ranked;this.connect(first.station,first.distance);}
 stop(){this.pending=[];this.transport.stop();}
 pause(message='Paused. Start live view to reconnect.'){this.pending=[];this.transport.stop('paused',message);}
 hide(){if(['connecting','running'].includes(this.transport.state))this.pause('Paused while hidden or offscreen. Start live view to reconnect.');}
 show(){} // Deliberately never auto-resumes on visibility restoration.
 destroy(){this.pending=[];this.transport.destroy();}
}
