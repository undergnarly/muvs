import {activeNotes,position,layerNotes} from './pattern';
import {crossfade,referenceSource} from './mix';
import {kitRate,wave24} from './wave';
const url='/api/studio/beatmaker/samples/';
function strike(ctx,output,buffer,velocity,time) {
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  source.buffer=buffer;
  gain.gain.value=velocity/127*.69;
  source.connect(gain).connect(output);
  // Avoid fractional-frame interpolation, which filters high hats differently
  // on alternate hits even at the kit's native sample rate.
  source.start(Math.round(time*ctx.sampleRate)/ctx.sampleRate);
  return source;
}
function master(ctx) {
  // Linear through normal peaks. Only catch excessively loud live overlaps.
  const guard=ctx.createWaveShaper();
  guard.curve=Float32Array.from({length:8193},(_,i)=>{
    const x=i/4096-1;
    return Math.abs(x)<=.9?x:Math.sign(x)*(.9+.1*Math.tanh((Math.abs(x)-.9)*10));
  });
  guard.connect(ctx.destination);
  return guard;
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

// Start a full phrase or an isolated bar. All layers share the drum clock.
function layerSource(ctx,output,layer,buffer,bpm,at,offset,length){
  const mix=ctx.createGain();
  mix.gain.value=layer.muted?0:layer.gain/100;
  mix.connect(output);
  const sources=[];
  if(layer.sound==='voice'){
    const rate=bpm/layer.bpm, skip=offset*rate-layer.shift/1000;
    const begin=Math.max(0,-skip/rate);
    if(begin<length&&skip<buffer.duration){
      const node=ctx.createBufferSource();
      node.buffer=buffer;
      node.playbackRate.value=rate;
      node.connect(mix);
      node.start(at+begin,Math.max(0,skip));
      node.stop(at+length);
      sources.push(node);
    }
  }else{
    for(const n of layerNotes(layer,bpm)){
      const begin=at+Math.max(0,n.start-offset);
      const end=at+Math.min(length,n.end-offset);
      if(end-begin<.012)continue;
      const node=ctx.createOscillator(),amp=ctx.createGain();
      node.type=layer.kind==='bass'?'triangle':'sine';
      node.frequency.value=440*2**((n.key-69)/12);
      amp.gain.setValueAtTime(0,begin);
      amp.gain.linearRampToValueAtTime(.36,begin+.005);
      amp.gain.setValueAtTime(.36,end-.006);
      amp.gain.linearRampToValueAtTime(0,end);
      node.connect(amp).connect(mix);
      node.start(begin);node.stop(end);sources.push(node);
    }
  }
  return {id:layer.id,mix,sources};
}
export class Instrument {
  buffers=new Map();
  clips=new Set();
  loads=new Map();
  voices=new Set();
  async ready(){
    if(!this.ctx || this.ctx.state==='closed'){
      this.ctx=new AudioContext();
      this.output=master(this.ctx);
      this.beatBus=this.ctx.createGain();
      this.sourceBus=this.ctx.createGain();
      this.beatBus.connect(this.output);
      this.sourceBus.connect(this.output);
    }
    if(this.ctx.state!=='running')await this.ctx.resume();
    return this.ctx;
  }
  async sample(id,path=url+id){
    if(this.buffers.has(id))return this.buffers.get(id);
    if(!this.loads.has(id)){
      this.loads.set(id,(async()=>{
        const memo=path.startsWith('/api/studio/beatmaker/takes/');
        const decode=async target=>{
          const res=await fetch(target,{cache:'no-store'});
          if(res.status===401)window.dispatchEvent(new Event('studio-expired'));
          if(!res.ok)throw Error('Звук недоступен. Повтори загрузку.');
          this.decoder??=new OfflineAudioContext(2,1,kitRate);
          return this.decoder.decodeAudioData(await res.arrayBuffer());
        };
        let buffer;
        try{buffer=await decode(memo?path+'?native=1':path);}
        catch(error){
          if(!memo||!['NotSupportedError','EncodingError'].includes(error.name))throw error;
          buffer=await decode(path);
        }
        this.buffers.set(id,buffer);
        return buffer;
      })().finally(()=>this.loads.delete(id)));
    }
    return this.loads.get(id);
  }
  async prepare(pattern,takeId){
    await this.ready();
    await this.loadBuffers(pattern,takeId);
  }
  async loadBuffers(pattern,takeId){
    await Promise.all([...Object.values(pattern.samples).map(id=>this.sample(id)),
      ...(pattern.layers||[]).map(l=>this.sample(l.id,'/api/studio/beatmaker/takes/'+takeId+'/layers/'+l.id))]);
  }
  async reference(takeId){
    await this.ready();
    const id='source-'+takeId;
    // Only cache the selected memo, which can be up to a minute long.
    for(const key of this.buffers.keys())if(key.startsWith('source-')&&key!==id)this.buffers.delete(key);
    return this.sample(id,'/api/studio/beatmaker/takes/'+takeId+'/audio');
  }
  setMix(percent,instant=false){
    if(!this.ctx)return;
    const levels=crossfade(percent);
    const now=this.ctx.currentTime;
    [this.beatBus,this.sourceBus].forEach((bus,i)=>{
      if(instant){
        bus.gain.cancelScheduledValues(now);
        bus.gain.setValueAtTime(levels[i],now);
      }else bus.gain.setTargetAtTime(levels[i],now,.007);
    });
  }
  play(id,v=98,when=this.ctx.currentTime,output=this.output){
    const buffer=this.buffers.get(id);
    if(!buffer)return;
    const voice=strike(this.ctx,output,buffer,v,when);
    this.voices.add(voice);
    voice.onended=()=>this.voices.delete(voice);
  }
  stop(){
    clearInterval(this.timer);
    cancelAnimationFrame(this.animation);
    this.voices.forEach(v=>v.stop());
    this.voices.clear();
    for(const clip of this.clips)for(const node of clip.sources)node.stop();
    this.clips.clear();
  }
  // Schedule by the audio clock. Read the pattern on each pass, so the next
  // unscheduled hit uses the latest sample, mute, velocity and timing.
  updateMix(layer){
    for(const clip of this.clips)if(clip.id===layer.id)
      clip.mix.gain.setTargetAtTime(layer.muted?0:layer.gain/100,this.ctx.currentTime,.008);
  }
  start(read,onStep,firstBar,soloBar,{lead=.055,reference,mix=0}={}) {
    this.stop();
    this.setMix(reference?mix:0,true);
    const ctx=this.ctx;
    const pattern=read();
    const stepTime=15/pattern.bpm;
    const start=ctx.currentTime+lead;
    const low=soloBar?firstBar*16:0;
    const size=soloBar?16:pattern.bars*16;
    const absolute=t=>firstBar*16+(t-start)/stepTime;
    const loop=t=>low+((t-low)%size+size)%size;
    let scheduled=firstBar*16;
    let nextClip=scheduled;
    const schedule=()=>{
      const current=read();
      const end=absolute(ctx.currentTime+.095);
      const from=Math.max(scheduled,absolute(ctx.currentTime-.02));
      if(end<=from)return;
      if(nextClip<end){
        const offset=loop(nextClip);
        const clipLength=low+size-offset;
        const at=start+(nextClip-firstBar*16)*stepTime;
        for(const clip of this.clips)if(clip.end<=ctx.currentTime)this.clips.delete(clip);
        if(reference){
          const voice=referenceSource(ctx,this.sourceBus,reference,current,at,offset,clipLength);
          if(voice){
            this.voices.add(voice);
            voice.onended=()=>this.voices.delete(voice);
          }
        }
        for(const layer of current.layers||[]){
          const clip=layerSource(ctx,this.beatBus,layer,this.buffers.get(layer.id),current.bpm,
            at,offset*stepTime,clipLength*stepTime);
          clip.end=at+clipLength*stepTime;
          this.clips.add(clip);
        }
        nextClip+=clipLength;
      }
      for(const note of activeNotes(current)){
        if(note.step<low||note.step>=low+size)continue;
        const local=Math.max(low,Math.min(low+size-.001,position(note,current)));
        const next=local+Math.ceil((from-local)/size)*size;
        if(next<end)this.play(current.samples[note.lane],note.velocity,start+(next-firstBar*16)*stepTime,this.beatBus);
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
  async render(pattern,takeId){
    await this.loadBuffers(pattern,takeId);
    const unit=15/pattern.bpm,seconds=pattern.bars*16*unit;
    const ctx=new OfflineAudioContext(2,Math.round(kitRate*seconds),kitRate);
    const output=ctx.destination;
    for(const note of activeNotes(pattern)){
      strike(ctx,output,this.buffers.get(pattern.samples[note.lane]),note.velocity,position(note,pattern)*unit);
    }
    for(const layer of pattern.layers||[])layerSource(ctx,output,layer,this.buffers.get(layer.id),pattern.bpm,0,0,seconds);
    return wave24(await ctx.startRendering());
  }
}
