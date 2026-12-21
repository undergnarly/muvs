import {activeNotes,position} from './pattern';
const url='/api/studio/beatmaker/samples/';
function strike(ctx,output,buffer,velocity,time) {
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  source.buffer=buffer;
  gain.gain.value=velocity/127*.69;
  source.connect(gain).connect(output);
  source.start(time);
  return source;
}
function master(ctx) {
  const comp=ctx.createDynamicsCompressor();
  comp.threshold.value=-8;
  comp.ratio.value=8;
  comp.attack.value=.002;
  comp.release.value=.12;
  comp.connect(ctx.destination);
  return comp;
}
export function click(ctx,time,strong) {
  const signal=ctx.createOscillator(), volume=ctx.createGain();
  signal.frequency.value=strong?1450:960;
  volume.gain.setValueAtTime(.13,time);
  volume.gain.exponentialRampToValueAtTime(.0001,time+.038);
  signal.connect(volume).connect(ctx.destination);
  signal.start(time);
  signal.stop(time+.04);
  return signal;
}

export class Instrument {
  buffers=new Map();
  loads=new Map();
  voices=new Set();
  async ready(){
    if(!this.ctx || this.ctx.state==='closed'){
      this.ctx=new AudioContext();
      this.output=master(this.ctx);
    }
    if(this.ctx.state!=='running')await this.ctx.resume();
    return this.ctx;
  }
  async sample(id){
    if(this.buffers.has(id))return this.buffers.get(id);
    if(!this.loads.has(id)){
      this.loads.set(id,(async()=>{
        const res=await fetch(url+id,{cache:'no-store'});
        if(res.status===401)window.dispatchEvent(new Event('studio-expired'));
        if(!res.ok)throw Error('Сэмпл недоступен. Повтори загрузку.');
        const buffer=await this.ctx.decodeAudioData(await res.arrayBuffer());
        this.buffers.set(id,buffer);
        return buffer;
      })().finally(()=>this.loads.delete(id)));
    }
    return this.loads.get(id);
  }
  async prepare(pattern){
    await this.ready();
    await Promise.all(Object.values(pattern.samples).map(id=>this.sample(id)));
  }
  play(id,v=98,when=this.ctx.currentTime){
    const buffer=this.buffers.get(id);
    if(!buffer)return;
    const voice=strike(this.ctx,this.output,buffer,v,when);
    this.voices.add(voice);
    voice.onended=()=>this.voices.delete(voice);
  }
  stop(){
    clearInterval(this.timer);
    cancelAnimationFrame(this.animation);
    this.voices.forEach(v=>v.stop());
    this.voices.clear();
  }
  // Schedule by the audio clock. Read the pattern on each pass, so the next
  // unscheduled hit uses the latest sample, mute, velocity and timing.
  start(read,onStep,firstBar,soloBar) {
    this.stop();
    const ctx=this.ctx;
    const pattern=read();
    const stepTime=15/pattern.bpm;
    const start=ctx.currentTime+.055;
    const low=soloBar?firstBar*16:0;
    const size=soloBar?16:pattern.bars*16;
    const absolute=t=>firstBar*16+(t-start)/stepTime;
    const loop=t=>low+((t-low)%size+size)%size;
    let scheduled=firstBar*16;
    const schedule=()=>{
      const current=read();
      const end=absolute(ctx.currentTime+.095);
      const from=Math.max(scheduled,absolute(ctx.currentTime-.02));
      if(end<=from)return;
      for(const note of activeNotes(current)){
        if(note.step<low||note.step>=low+size)continue;
        const local=Math.max(low,Math.min(low+size-.001,position(note,current)));
        const next=local+Math.ceil((from-local)/size)*size;
        if(next<end)this.play(current.samples[note.lane],note.velocity,start+(next-firstBar*16)*stepTime);
      }
      scheduled=end;
    };
    const frame=()=>{
      onStep(Math.floor(loop(Math.max(firstBar*16,absolute(ctx.currentTime)))));
      this.animation=requestAnimationFrame(frame);
    };
    schedule();
    this.timer=setInterval(schedule,25);
    frame();
  }
  close(){this.stop();this.ctx?.close();}
  async render(pattern){
    await this.prepare(pattern);
    const rate=44100,unit=15/pattern.bpm,seconds=pattern.bars*16*unit;
    const ctx=new OfflineAudioContext(2,Math.round(rate*seconds),rate);
    const output=master(ctx);
    for(const note of activeNotes(pattern)){
      strike(ctx,output,this.buffers.get(pattern.samples[note.lane]),note.velocity,position(note,pattern)*unit);
    }
    const audio=await ctx.startRendering();
    const view=new DataView(new ArrayBuffer(44+audio.length*4));
    const label=(at,str)=>[...str].forEach((c,i)=>view.setUint8(at+i,c.charCodeAt(0)));
    label(0,'RIFF');view.setUint32(4,view.byteLength-8,true);label(8,'WAVEfmt ');
    view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,2,true);
    view.setUint32(24,rate,true);view.setUint32(28,rate*4,true);
    view.setUint16(32,4,true);view.setUint16(34,16,true);label(36,'data');
    view.setUint32(40,audio.length*4,true);
    for(let channel=0;channel<2;channel++){
      const pcm=audio.getChannelData(channel);
      for(let i=0;i<audio.length;i++)view.setInt16(44+i*4+channel*2,32767*Math.max(-1,Math.min(1,pcm[i])),true);
    }
    return new Blob([view.buffer],{type:'audio/wav'});
  }
}
