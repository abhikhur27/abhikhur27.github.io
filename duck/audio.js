// All sound is synthesized here. No downloads and no audio device before a gesture.
const notes=[[50,57,64,69],[45,52,59,62],[48,55,62,69],[43,50,57,64]];
const hz=n=>440*2**((n-69)/12);
const connect=(...nodes)=>{for(let i=1;i<nodes.length;i++)nodes[i-1].connect(nodes[i]);return nodes[0];};
export class PondAudio {
  constructor(){this.enabled=false;this.music=true;this.hidden=false;this.voices=0;this.chord=0;}
  open(){
    const AC=globalThis.AudioContext||globalThis.webkitAudioContext;if(!AC)return false;
    const c=this.ctx=new AC(),master=this.master=c.createGain();master.gain.value=0;
    const limiter=c.createDynamicsCompressor();limiter.threshold.value=-16;limiter.ratio.value=5;
    connect(master,limiter,c.destination);
    this.keys=c.createGain();this.keys.gain.value=1;this.keys.connect(master);
    const size=Math.round(c.sampleRate*2),buf=this.buffer=c.createBuffer(1,size,c.sampleRate),data=buf.getChannelData(0);
    let pink=0;for(let i=0;i<size;i++){const white=Math.random()*2-1;pink=.96*pink+.16*white;data[i]=.65*pink+.35*white;}
    this.wind=this.bed('lowpass',780);this.rain=this.bed('bandpass',1860);
    this.nextChord=.4;this.nextCricket=.8;this.nextMix=0;return true;
  }
  bed(type,hz){
    const c=this.ctx,n=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
    n.buffer=this.buffer;n.loop=true;f.type=type;f.frequency.value=hz;f.Q.value=.55;g.gain.value=0;
    connect(n,f,g,this.master);n.start(0,Math.random()*.8);return g;
  }
  enable(on){
    try{if(!this.ctx&&(!on||!this.open()))return;this.enabled=on;
      if(on&&!this.hidden&&this.ctx.state!=='running')this.ctx.resume().catch(()=>{});
      this.master.gain.setTargetAtTime(on&&!this.hidden?.30:0,this.ctx.currentTime,on?.24:.035);
    }catch{this.enabled=false;}
  }
  visibility(hidden){
    this.hidden=hidden;if(!this.ctx)return;
    if(hidden){this.ctx.suspend().catch(()=>{});}else if(this.enabled)this.enable(true);
  }
  toggleMusic(){this.music=!this.music;if(this.keys)this.keys.gain.setTargetAtTime(this.music?1:0,this.ctx.currentTime,.09);}
  voice({type='sine',at,from=350,to=from,duration=.17,attack=.012,level=.12,filter='lowpass',cut=2400,endCut=cut,midCut=0,q=.7,bus=this.master,detune=0}){
    if(!this.enabled||this.hidden||this.voices>=40)return;
    const c=this.ctx,t=at??c.currentTime,f=c.createBiquadFilter(),a=c.createGain(),noisy=type==='noise';
    const n=noisy?c.createBufferSource():c.createOscillator();
    if(noisy){n.buffer=this.buffer;n.loop=true;}else{n.type=type;n.detune.value=detune;n.frequency.setValueAtTime(from,t);n.frequency.exponentialRampToValueAtTime(to,t+duration);}
    f.type=filter;f.Q.value=q;f.frequency.setValueAtTime(cut,t);
    if(midCut)f.frequency.exponentialRampToValueAtTime(midCut,t+duration*.36);
    f.frequency.exponentialRampToValueAtTime(endCut,t+duration);
    a.gain.setValueAtTime(.00001,t);a.gain.linearRampToValueAtTime(level,t+attack);a.gain.exponentialRampToValueAtTime(.00001,t+duration);
    connect(n,f,a,bus);this.voices++;
    n.onended=()=>{n.disconnect();f.disconnect();a.disconnect();this.voices--;};
    n.start(t);n.stop(t+duration+.01);
  }
  event(kind,power=1){
    if(!this.enabled||this.hidden||this.ctx?.state!=='running')return;
    const t=this.ctx.currentTime,p=Math.min(1.4,Math.max(.12,power)),vary=.92+.16*Math.random();
    if(kind==='quack'){for(const [cut,q,amp] of [[950,3,.21],[1720,5,.11]])this.voice({type:'sawtooth',from:236*vary,to:109*vary,filter:'bandpass',cut,midCut:cut*1.18,endCut:cut*.65,q,level:amp*p,duration:.235});}
    if(kind==='croak'){for(let j=0;j<2;j++)this.voice({type:'sawtooth',at:t+j*.14,from:99*vary,to:69*vary,filter:'bandpass',cut:390,midCut:960,endCut:302,q:3.1,level:.24*p,duration:.14});}
    if(kind==='water'){this.voice({type:'noise',filter:'bandpass',cut:2200,endCut:530,q:.78,level:.27*p,duration:.09+.23*p});this.voice({from:480-90*p,to:104,level:.22*p,duration:.105+.085*p});}
    if(kind==='tap'||kind==='peck'){for(let j=0;j<(kind==='peck'?2:1);j++)this.voice({type:'triangle',at:t+j*.095,from:510*vary,to:140,cut:1130,endCut:390,attack:.003,level:.13*p,duration:.07});}
  }
  tick(night,raining){
    const c=this.ctx;if(!this.enabled||this.hidden||c?.state!=='running'||c.currentTime<this.nextMix)return;
    const t=c.currentTime;this.nextMix=t+.11;
    this.wind.gain.setTargetAtTime(.085-.052*night+.011*Math.sin(t*.33),t,.45);
    this.rain.gain.setTargetAtTime(raining?.22:0,t,.32);
    if(t>=this.nextCricket){this.nextCricket=t+1.3+Math.random()*1.8;
      if(night>.12)for(let j=0;j<3;j++)this.voice({type:'triangle',at:t+j*.105,from:3180,to:3420,filter:'bandpass',cut:3270,q:4,level:.038*night,duration:.065});}
    if(t>=this.nextChord){this.nextChord=t+6.7;const voicing=notes[this.chord++%notes.length];
      if(this.music)voicing.forEach((n,i)=>{const f=hz(n);for(const [type,detune,amp] of [['triangle',-3,.055],['sine',3,.03]])
        this.voice({type,detune,at:t+i*.071,from:f,to:f*.999,cut:1350,endCut:420,duration:4.8,attack:.14,level:amp,bus:this.keys});});}
  }
  close(){this.enabled=false;if(this.ctx&&this.ctx.state!=='closed')this.ctx.close().catch(()=>{});}
}
