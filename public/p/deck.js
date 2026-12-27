import { Recording } from './packets.js?b=13'
import { audioData, withTimeout } from './storage.js?b=13'
import { located } from './program.js?b=13'

// The playback clock and the audio output both run inside the same context.
// In particular, neither the second scene nor a test creates a new iOS media
// element. Decode a rolling window instead of expanding 15 minutes into RAM.
export class BufferDeck {
  constructor(ctx,bus,ended,stopped) {
    this.ctx=ctx
    this.ended=ended
    this.stopped=stopped
    this.trim=ctx.createGain()
    this.trim.gain.value=0
    this.trim.connect(bus)
    this.ticket=0
    this.loadId=0
    this.nodes=new Map()
    this.packets=new Map()
    this.offset=0
    this.depth=3
    this.ready=false
    this.running=false
    this.wanted=false
  }
  get position() {
    if(!this.running) return this.offset
    return Math.min(this.file.duration,this.offset+Math.max(0,this.ctx.currentTime-this.started))
  }
  get paused() {return !this.running}
  get seeking() {return this.waiting}
  discard() {
    this.ticket++
    this.loading=null
    this.waiting=false
    this.running=false
    clearTimeout(this.timer)
    for (const node of this.nodes.values()) {
      node.onended=null
      try { node.stop() } catch { /* Already finished. */ }
      node.disconnect()
    }
    this.nodes.clear()
  }
  freeze() {
    this.wanted=false
    this.offset=this.position
    this.discard()
    this.trim.gain.cancelScheduledValues(this.ctx.currentTime)
    this.trim.gain.setValueAtTime(0,this.ctx.currentTime)
  }
  clear(){
    this.freeze()
    this.loadId++
    this.offset=0
    this.depth=3
    this.file=this.audio=null
    this.ready=false
    this.packets.clear()
  }
  close() {this.clear();this.trim.disconnect()}
  packet(i) {
    let chunk=this.packets.get(i)
    if(!chunk) {
      chunk=withTimeout(this.audio.decode(this.ctx,i),8500,'Телефон не смог открыть запись. Выберите запасной проигрыватель.')
      this.packets.set(i,chunk)
      chunk.catch(()=>{if(this.packets.get(i)===chunk)this.packets.delete(i)})
    }
    return chunk
  }
  trimPackets(at) {
    for (const i of this.packets.keys()) if(i<at || i>at+2)this.packets.delete(i)
  }
  async load(file,at) {
    this.clear()
    if(!file)return
    const version=this.loadId
    this.file=file
    this.offset=located(at,file)
    const data=await audioData(file)
    if(version!==this.loadId)return
    this.audio=new Recording(data,file.duration)
    await this.packet(this.audio.at(this.offset))
    if(version===this.loadId)this.ready=true
  }
  seek(t) {
    if(!this.file)return
    const running=this.running || this.waiting
    this.discard()
    this.offset=located(t,this.file)
    if(!this.audio)return
    this.trimPackets(this.audio.at(this.offset))
    if(running) {
      const result=this.play()
      const ticket=this.ticket
      result.catch(()=>{ if(this.ticket===ticket && this.wanted)this.stopped(this) })
    } else this.packet(this.audio.at(this.offset)).catch(()=>{})
  }
  async play() {
    if(!this.file || !this.audio || !this.ready)throw new Error('Подождите, запись ещё загружается.')
    this.discard()
    const ticket=this.ticket, index=this.audio.at(this.offset)
    this.waiting=true
    this.trimPackets(index)
    // A scrub can land milliseconds before a boundary. Ready that next
    // buffer before starting the clock so the short first slice cannot race it.
    const edge = index+1 < this.audio.length && (index+1)*this.audio.step-this.offset < 1.5
    const [first, second]=await Promise.all([this.packet(index), edge ? this.packet(index+1) : null])
    if(ticket!==this.ticket)return
    this.waiting=false
    this.started=this.ctx.currentTime+.015
    this.running=true
    this.place(index,first,ticket)
    if (second) this.place(index+1,second,ticket)
    this.lookAhead(index+(second ? 2 : 1),ticket)
  }
  place(index,chunk,ticket) {
    if(ticket!==this.ticket || this.nodes.has(index))return
    const node=this.ctx.createBufferSource()
    node.buffer=chunk.buffer
    node.connect(this.trim)
    const position=Math.max(this.offset,chunk.at)
    const when=this.started+position-this.offset
    const slip=Math.max(0,this.ctx.currentTime-when)
    // Never silently run the clock past audio that did not reach the graph.
    if(slip>.09) {
      node.disconnect()
      this.offset=position
      this.discard()
      this.stopped(this)
      return
    }
    const start=Math.max(0,position-chunk.at+slip)
    if(start>=chunk.buffer.duration) {
      node.disconnect()
      throw new Error('Выберите другую позицию в записи.')
    }
    this.nodes.set(index,node)
    node.onended=()=>{
      if(ticket!==this.ticket)return
      this.nodes.delete(index)
      this.packets.delete(index)
      node.disconnect()
      if(index+1>=this.audio.length) {
        this.offset=this.file.duration
        this.discard()
        this.ended(this)
      } else if(!this.nodes.has(index+1)) {
        this.offset=(index+1)*this.audio.step
        this.discard()
        this.stopped(this)
      } else this.fillAhead(ticket)
    }
    node.start(when+slip,start)
  }
  // Mobile systems can suspend JavaScript timers before pausing the
  // rendering thread. Top up only the active deck, with bounded memory.
  background(value) {
    this.depth=value?7:3
    if (this.running) this.fillAhead(this.ticket)
  }
  fillAhead(ticket) {
    if (ticket!==this.ticket || !this.running || !this.nodes.size || this.nodes.size>=this.depth) return
    this.lookAhead(Math.max(...this.nodes.keys())+1,ticket)
  }
  async lookAhead(i,ticket) {
    if(ticket!==this.ticket || i>=this.audio.length || this.loading===i)return
    this.loading=i
    try {
      // Schedule two complete packets in advance. The JS clock is never
      // responsible for the exact instant at which the boundary is played.
      const next=await this.packet(i)
      if(ticket!==this.ticket)return
      this.loading=null
      this.place(i,next,ticket)
      this.fillAhead(ticket)
    } catch {
      if(ticket===this.ticket) this.loading=null
      if(ticket===this.ticket && this.wanted)this.stopped(this)
    }
  }
}
