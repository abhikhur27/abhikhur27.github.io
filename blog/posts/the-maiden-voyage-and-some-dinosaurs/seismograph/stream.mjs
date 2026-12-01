// One provider-supported live connection. Never polls the archive or auto-retries.
export const STREAM_URL='wss://rtserve.earthscope.org/seedlink';
export class SeedStream {
  constructor({WebSocketImpl=globalThis.WebSocket,onPacket=()=>{},onState=()=>{},timeoutMs=25000}={}) {
    Object.assign(this,{WebSocketImpl,onPacket,onState,timeoutMs});this.ws=null;this.timer=null;this.state='stopped';
  }
  start(station) {
    this.stop();
    if(!/^[A-Z0-9]{1,2}\.[A-Z0-9]{1,5}\.[A-Z0-9]{0,2}\.BHZ$/.test(station.id))throw new Error('Invalid station');
    this.setState('connecting');
    const [net,sta,loc,cha]=station.id.split('.');
    const since=new Date(Date.now()-120000).toISOString().slice(0,19).replace(/[-T:]/g,',');
    const commands=['HELLO',`STATION ${sta} ${net}`,`SELECT ${loc||'??'}${cha}.D`,`TIME ${since}`];
    let step=0,streaming=false;
    const ws=new this.WebSocketImpl(STREAM_URL,'SeedLink3.1');this.ws=ws;ws.binaryType='arraybuffer';
    const arm=()=>{clearTimeout(this.timer);this.timer=setTimeout(()=>this.stop('offline','No fresh packet within 25 seconds. Choose another station or start again.'),this.timeoutMs);};
    arm();
    ws.onopen=()=>{if(this.ws===ws)ws.send(commands[step++]+'\r\n');};
    ws.onmessage=event=>{
      if(this.ws!==ws)return;
      try {
        if(!(event.data instanceof ArrayBuffer)||event.data.byteLength>65544)throw new Error('Invalid stream payload size');
        if(!streaming){
          if(event.data.byteLength>4096)throw new Error('Invalid handshake size');
          const reply=new TextDecoder().decode(event.data).trim();
          if(step===1?!reply.startsWith('SeedLink'):reply!=='OK')throw new Error('Station unavailable or handshake rejected');
          if(step<commands.length)ws.send(commands[step++]+'\r\n');else{streaming=true;ws.send('END\r\n');}
        }else{this.onPacket(event.data,station);if(this.ws===ws){arm();if(this.state==='connecting')this.setState('running');}}
      }catch(error){this.stop('offline',error.message);}
    };
    ws.onerror=()=>{if(this.ws===ws)this.stop('offline','Secure stream unavailable. Network, provider or browser policy may be blocking it.');};
    ws.onclose=()=>{if(this.ws===ws)this.stop('offline','Provider disconnected. Start again to reconnect; no automatic retries.');};
  }
  setState(state,message=''){this.state=state;this.onState(state,message);}
  stop(state='stopped',message='') {
    clearTimeout(this.timer);this.timer=null;
    const ws=this.ws;this.ws=null;
    if(ws){ws.onopen=null;ws.onmessage=null;ws.onerror=null;ws.onclose=null;ws.close();}
    this.setState(state,message);
  }
  destroy(){this.stop();}
}
