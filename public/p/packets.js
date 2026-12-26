// The supplied mixes are 44.1/48 kHz MPEG-1 Layer III. Split at frame boundaries,
// never in the middle of compressed data. Build independent, decodable MP3s
// with a silent reservoir frame and preroll. No new lossy encoding. The
// output clock only sees the usable PCM in the middle, and discards both pads.
const FRAME = 1152
const GUARD = 22
const rates = [44100,48000,32000]
const kbps = [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]
const tag = (a,i,n) => String.fromCharCode(...a.subarray(i,i+n))
const supported = x => { if(!x) throw new Error('Не удалось прочесть запись. Откройте запасной проигрыватель.') }

export class Recording {
  constructor(bytes, duration) {
    this.data = new Uint8Array(bytes)
    const a = this.data
    let offset = 0
    if (tag(a,0,3)==='ID3') offset=10+((a[6]<<21)|(a[7]<<14)|(a[8]<<7)|a[9]) + (a[5]&16?10:0)
    this.rate = rates[a[offset+2]>>2&3]
    this.duration = duration
    this.count = Math.round(this.rate*duration)
    const frames = []
    while (offset+4<=a.length && a[offset]===255 && a[offset+1]===251) {
      const h=a[offset+2], bitRate=kbps[h>>4]
      supported(rates[h>>2&3]===this.rate && bitRate)
      const size = Math.floor(144000*bitRate/this.rate) + (h>>1&1)
      supported(offset+size<=a.length)
      frames.push(offset)
      offset+=size
    }
    supported(this.rate && frames.length>2 && offset+256>=a.length)
    const xing=frames[0]+(a[frames[0]+3]>>6===3?21:36)
    const meta = ['Info','Xing'].includes(tag(a,xing,4))
    // LAME/Xing includes encoder delay plus an additional decoder delay.
    // The pre-assembled 44.1 kHz scenes have neither an Info frame nor a trim.
    this.skip=0
    if(meta) {
      frames.shift()
      const flags=a[xing+7]
      const writer=xing+8+(flags&1?4:0)+(flags&2?4:0)+(flags&4?100:0)+(flags&8?4:0)
      if(['LAME','Lavc','Lavf'].includes(tag(a,writer,4))) {
        const pad=a[writer+21]*16+(a[writer+22]>>4)
        if(pad<2200) this.skip=pad+529
      }
    }
    supported(this.count+this.skip<=frames.length*FRAME+3 &&
      this.count >= (frames.length-6)*FRAME)
    frames.push(offset)
    this.index=new Uint32Array(frames)
    // Exact integer packet lengths also at the alternate hardware rate.
    this.group=this.rate===44100?490:500
    this.step=this.group*FRAME/this.rate
    this.length=Math.ceil(this.count/(this.group*FRAME))
  }
  at(time) { return Math.min(this.length-1,Math.max(0,Math.floor(time/this.step))) }
  window(i) {
    supported(i>=0 && i<this.length && Number.isInteger(i))
    const start=i*this.group
    const lo=Math.max(0,start-GUARD)
    const hi=Math.min(this.index.length-1,start+this.group+GUARD)
    const a=this.data, at=this.index[lo], end=this.index[hi]
    const size=this.index[lo+1]-at
    // The first frame has empty side info. For a cut inside the file give
    // its unused payload to the next frame's backward bit reservoir.
    const packet=new Uint8Array(size*2+end-at)
    packet.set(a.subarray(at,at+4))
    const needed=(a[at+4]<<1)|(a[at+5]>>7)
    if (lo && needed) {
      // Main delivery uses 320 kbps, more than the reservoir's maximum.
      const side=(a[at+3]>>6===3?21:36)
      supported(size-side>=needed && at-this.index[lo-1]-side>=needed)
      packet.set(a.subarray(at-needed,at),size-needed)
    }
    packet.set(a.subarray(at,end),size)
    packet.set(a.subarray(at,at+4),packet.length-size)
    const skip=(start-lo+1)*FRAME+this.skip
    const samples=Math.min(this.group*FRAME,this.count-start*FRAME)
    return { bytes:packet.buffer, frames:hi-lo+2, skip, samples, at:start*FRAME/this.rate }
  }
  async decode(ctx,i) {
    const part=this.window(i)
    const pcm=await ctx.decodeAudioData(part.bytes)
    const ratio=pcm.sampleRate/this.rate
    const shift=Math.round(part.skip*ratio)
    const count=Math.round(part.samples*ratio)
    supported(pcm.numberOfChannels>=1 && pcm.numberOfChannels<=2 && count>0 &&
      Math.abs(pcm.length-ratio*part.frames*FRAME)<8 && pcm.length>=shift+count-1)
    const buffer=ctx.createBuffer(pcm.numberOfChannels,count,pcm.sampleRate)
    for(let ch=0;ch<pcm.numberOfChannels;ch++){
      buffer.getChannelData(ch).set(pcm.getChannelData(ch).subarray(shift,shift+count))
    }
    return {buffer,at:part.at}
  }
}
