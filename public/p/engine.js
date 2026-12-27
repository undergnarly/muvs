import { audioData, withTimeout } from './storage.js?b=13'
import { BufferDeck } from './deck.js?b=13'
import { cueBed, entry, fadeTime, jump, track } from './program.js?b=13'

const WARN = 'Звук остановлен. Проверьте наушники и нажмите «Продолжить».'
const fail = e => e?.name === 'NotAllowedError' ? 'Коснитесь «Продолжить», чтобы включить звук.' :
  e?.message?.match(/[а-я]/i) ? e.message : WARN
const securePlay = (audio) => withTimeout(Promise.resolve(audio.play()), 10000, 'Повторите запуск. Если звука нет, проверьте вывод на передатчик.')
const ramp = (ctx, node, end, seconds, from = null) => {
  const at = ctx.currentTime
  const param = node.gain
  const v = from ?? param.value
  param.cancelScheduledValues(at)
  param.setValueAtTime(v,at)
  if (seconds > 0) param.linearRampToValueAtTime(end, at + seconds)
  else param.setValueAtTime(end, at)
}
function fadePair(ctx, incoming, outgoing, length) {
  // Approximate equal-power fades with simple ramps. They can be stopped
  // immediately without leaving any pending curve on a reused player.
  ramp(ctx,incoming,0,0)
  ramp(ctx,outgoing,1,0)
  const now = ctx.currentTime
  for (let i=1; i<=24; i++) {
    const at = now + length*i/24
    incoming.gain.linearRampToValueAtTime(Math.sin(Math.PI*i/48),at)
    outgoing.gain.linearRampToValueAtTime(Math.cos(Math.PI*i/48),at)
  }
}
// Keep the output graph from the sound check alive for the show. On iPhone
// a freshly created media-element graph could advance with no sound.
let output, idle
function context(AudioCtx) {
  clearTimeout(idle)
  if (!output || output.state==='closed') output=new AudioCtx({latencyHint:'playback'})
  return output
}
export class SoundDesk {
  constructor(program, list, options = {}) {
    this.program = program
    this.list = list
    this.options = options
    this.index = 0
    this.generation = 0
    this.turn = 0
    this.playing = this.done = this.fading = this.busy = this.starting = false
    this.ready = false
    this.closed = false
    this.cue = null
    this.cueDone = false
    this.auto = true
    this.full = false
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) throw new Error('Для пульта нужен Safari или Chrome с поддержкой звука.')
    if (navigator.audioSession) {
      try { navigator.audioSession.type = 'playback' } catch { /* Use the default media session. */ }
    }
    const c = this.ctx = context(AudioCtx)
    this.bed = c.createGain()
    this.master = c.createGain()
    this.master.gain.value = .91
    this.meter = c.createAnalyser()
    this.meter.fftSize = 512
    this.samples = new Float32Array(this.meter.fftSize)
    this.bed.connect(this.master)
    this.master.connect(this.meter).connect(c.destination)
    const create = () => new BufferDeck(c,this.bed,d=>this.ended(d),d=>this.interrupted(d))
    this.now = create()
    this.next = create()
    // Unlock this exact graph synchronously in the user's opening gesture.
    this.wake().catch(()=>{})
    const unlock=c.createBufferSource()
    unlock.buffer=c.createBuffer(1,256,c.sampleRate)
    unlock.connect(c.destination)
    unlock.onended=()=>unlock.disconnect()
    unlock.start()
    c.onstatechange = () => {
      if (!this.closed && ['interrupted','suspended'].includes(c.state) && this.audible && !this.starting)
        this.interrupted(this.now)
    }
  }
  wake() {
    if (this.ctx.state === 'running') return Promise.resolve()
    return withTimeout(this.ctx.resume(),5500,'Телефон прервал звук. Нажмите «Продолжить».')
  }
  get current() { return this.list[this.index] }
  get at() { return this.done ? this.current.duration : this.now.position }
  get audible() { return this.playing || !!this.cue?.node }
  get cueAt() {
    const a = this.cue
    return a ? Math.min(a.buffer.duration, a.offset + (a.node ? Math.max(0, this.ctx.currentTime - a.when) : 0)) : 0
  }
  get signal() {
    this.meter.getFloatTimeDomainData(this.samples)
    let peak = 0
    for (const v of this.samples) peak = Math.max(peak,Math.abs(v))
    return peak
  }
  change() { if (!this.closed) this.options.change?.(this) }
  warn(e) { if (!this.closed) this.options.warn?.(fail(e)) }
  async select(index, time = null, { done = false, cueDone = false, full = false, pausedCue = null } = {}) {
    if (this.closed || !this.list[index]) return
    this.pause(false)
    this.stopCue(false, false)
    this.next.clear()
    const seq = ++this.generation
    this.ready = false
    this.busy = true
    this.done = done
    this.restoring = pausedCue && this.list[index].cue ? pausedCue : null
    this.cueDone = cueDone
    this.played = !!(done || time > 0 || pausedCue)
    this.index = index
    this.buffer = null
    this.change()
    try {
      await this.now.load(this.current, time ?? entry(this.current,full))
      if (seq !== this.generation) return
      this.ready = !this.restoring
      this.prepare()
    } catch(e) { if (seq === this.generation) { this.restoring = null; this.warn(e) } }
    finally { if (seq === this.generation) { this.busy = false; this.change() } }
  }
  prepare() {
    if (this.closed) return
    const seq = this.generation
    const f = this.list[this.index+1]
    this.waitingForNext = this.next.load(f, f ? entry(f,this.full || this.current.auto === f.id) : 0)
      .catch(e => { if (seq === this.generation) this.warn(e) })
      .then(()=> { if (seq === this.generation) this.change() })
    const insert = track(this.program, this.current.cue)
    this.buffer = null
    this.cueFailed = false
    if (insert) {
      audioData(insert).then(bytes => this.ctx.decodeAudioData(bytes)).then(buffer => {
        if (seq === this.generation) {
          this.buffer = buffer
          if (this.restoring) {
            const saved = this.restoring
            if (Number.isFinite(saved.at) && saved.at >= 0 && saved.at < buffer.duration-.025) {
              this.cue = { buffer, offset:saved.at, node:null, withBed:!!saved.bed && !this.done }
            } else this.cueDone = true
            this.ready = true
            this.restoring = null
          }
          this.change()
        }
      }).catch(e => {
        if (seq === this.generation) { this.cueFailed = true; this.ready = true; this.restoring = null; this.warn(e); this.change() }
      })
    }
  }
  setFull(value) {
    this.full = !!value
    if (!this.fading && this.next.ready) this.next.seek(entry(this.next.file,this.full || this.current.auto === this.next.file.id))
    this.change()
  }
  async play() {
    if (this.busy || this.starting || this.closed || !this.ready || this.audible || this.now.seeking) return
    if (this.done && !this.cue) return
    const turn = ++this.turn
    this.starting = true
    try {
      const resumed = this.wake()
      const withBed = !this.done && (!this.cue || this.cue.withBed)
      const start = []
      if (withBed) {
        ramp(this.ctx,this.now.trim,0,0)
        this.now.wanted = true
        start.push(securePlay(this.now))
      }
      this.change()
      await Promise.all([resumed,...start])
      if (turn !== this.turn) return
      this.playing = withBed
      this.played = true
      if (this.cue) this.runCue()
      if (withBed) ramp(this.ctx,this.now.trim,1,this.at < this.current.first-.3 ? .16 : .025)
    } catch(e) {
      if (turn === this.turn) { this.pause(); this.warn(e) }
    } finally { if (turn === this.turn) { this.starting = false; this.change() } }
  }
  pause(notify = true) {
    if (this.closed) return
    this.turn++
    this.starting = false
    this.playing = false
    this.now.freeze()
    if (this.fading) this.endFade()
    if (this.cue?.node) {
      this.cue.offset = this.cueAt
      this.disconnectCue()
    }
    if (notify) this.change()
  }
  interrupted(deck) {
    if (deck !== this.now || this.closed || (!this.audible && !this.starting)) return
    this.pause()
    this.warn(new Error(WARN))
  }
  seek(time) {
    if (this.fading || this.busy || !this.ready || this.starting || this.cue) return false
    this.done = false
    // A deliberate seek is a checkpoint, even before the first play gesture.
    // A crash while waiting for the group's entrance must not lose it.
    this.played = true
    this.now.seek(time)
    this.change()
    return true
  }
  async insert() {
    if (this.closed || !this.buffer || this.cue || this.fading || this.busy || this.starting) return
    const turn = ++this.turn
    this.cue = { buffer:this.buffer, offset:0, node:null, withBed:this.playing }
    this.played = true
    try {
      const ready = this.wake()
      this.change()
      await ready
      if (turn === this.turn && this.cue) this.runCue()
    } catch(e) {
      if (turn === this.turn) { this.stopCue(false); this.warn(e) }
    }
  }
  runCue() {
    const a = this.cue
    if (!a || a.node) return
    if (a.offset >= a.buffer.duration - .02) { this.stopCue(true); return }
    const src = a.node = this.ctx.createBufferSource()
    src.buffer = a.buffer
    const voice = a.level = this.ctx.createGain()
    src.connect(voice).connect(this.master)
    const insert = track(this.program,this.current.cue)
    const bed = insert?.mix?.bed ?? .285
    ramp(this.ctx,voice,insert?.mix?.voice ?? 1,.012,0)
    src.onended = () => { if (this.cue?.node === src) this.stopCue(true) }
    a.when = this.ctx.currentTime + .055
    // Let the background return underneath each cue's reverberant tail.
    // All the words and the entire tail remain intact, even after a pause.
    const release = Math.min(insert?.releaseAt ?? a.buffer.duration, a.buffer.duration)
    const holdUntil = Math.max(0, release - a.offset)
    const recovery = Math.max(.4, Math.min(1.5, a.buffer.duration - release))
    if (release <= a.offset) {
      const spent = Math.min(1,(a.offset-release)/recovery)
      ramp(this.ctx,this.bed,1,recovery*(1-spent),bed+(1-bed)*spent)
    } else {
      const shape = cueBed(insert, a.offset)
      ramp(this.ctx,this.bed,shape.level,Math.min(a.offset ? .025 : .16,holdUntil))
      for (const [at,level] of shape.changes) this.bed.gain.linearRampToValueAtTime(level,a.when + at)
      this.bed.gain.setValueAtTime(bed,a.when + holdUntil)
      this.bed.gain.linearRampToValueAtTime(1,a.when + holdUntil + recovery)
    }
    src.start(a.when, a.offset)
    this.change()
  }
  disconnectCue(fade = false) {
    if (!this.cue?.node) return
    const s = this.cue.node
    const level = this.cue.level
    this.cue.node = null
    s.onended = null
    if (fade && level) {
      ramp(this.ctx, level, 0, .04)
      s.onended = () => { s.disconnect(); level.disconnect() }
      try { s.stop(this.ctx.currentTime+.045) } catch { s.disconnect(); level.disconnect() }
    } else {
      try { s.stop() } catch { /* It can already have reached its own end. */ }
      s.disconnect()
      level?.disconnect()
    }
  }
  stopCue(finished = false, notify = true) {
    if (!this.cue) return
    this.disconnectCue(!finished && notify)
    this.cue = null
    this.cueDone = finished
    ramp(this.ctx,this.bed,1,notify ? .55 : 0)
    if (notify) this.change()
  }
  ended(deck) {
    if (deck !== this.now || this.closed) return
    if (this.fading) this.endFade()
    this.playing = false
    this.starting = false
    this.done = true
    this.now.wanted = false
    if (this.cue) this.cue.withBed = false
    this.change()
    if (this.auto && this.current.auto && this.current.auto === this.list[this.index+1]?.id && !this.cue)
      this.advance(true)
  }
  async advance(automatic = false) {
    if (!this.ready || this.busy || this.fading || this.starting || this.cue || this.closed) return
    const target = jump(this.list,this.index,this.at,this.full)
    if (!target || (automatic && !target.auto)) return
    const turn = ++this.turn
    this.starting = true
    this.change()
    const d = this.next
    try {
      const resumed = this.wake()
      if (!d.ready) await this.waitingForNext
      if (turn !== this.turn) return
      if (!d.ready || d.file !== this.list[target.index]) {
        await this.next.load(this.list[target.index],target.start)
        if (turn !== this.turn) return
      }
      const old = this.now
      if (Math.abs(d.position - target.start) > .06) d.seek(target.start)
      ramp(this.ctx,d.trim,0,0)
      d.wanted = true
      await Promise.all([resumed,securePlay(d)])
      if (turn !== this.turn) { if (d !== this.now) d.freeze(); return }
      const mix = this.playing && !this.done && !old.paused
      this.now = d
      this.next = old
      this.generation++
      this.index = target.index
      this.playing = this.played = this.fading = true
      this.done = this.cueDone = this.full = false
      this.buffer = null
      this.cueFailed = false
      this.starting = false
      const t = mix ? Math.max(.035,target.fade) : Math.min(.20, fadeTime(d.file,target.start))
      const fadeOut = mix ? Math.min(Math.max(.035, old.file.duration-old.position), Math.max(t,1.1)) : 0
      ramp(this.ctx,this.bed,1,0)
      if (mix && Math.abs(t-fadeOut)<.02 && old.position >= (old.file.tail ?? 0)) {
        fadePair(this.ctx,d.trim,old.trim,t)
      } else {
        ramp(this.ctx,d.trim,1,t,0)
        // Short downbeat in 10. Duck the outgoing music under the first words.
        if (fadeOut > t+.05) {
          ramp(this.ctx,old.trim,.19,t)
          old.trim.gain.linearRampToValueAtTime(0,this.ctx.currentTime+fadeOut)
        } else ramp(this.ctx,old.trim,0,fadeOut)
      }
      this.fadeTimer = setTimeout(()=>this.endFade(),1000*Math.max(t,fadeOut,.65)+50)
      this.change()
    } catch(e) {
      if (turn !== this.turn) return
      this.starting = false
      this.next.freeze()
      if (this.next.file) this.next.seek(target.start)
      this.warn(automatic ? new Error('Автопереход остановился. Нажмите «Дальше».') : e)
      this.change()
    }
  }
  endFade() {
    if (!this.fading) return
    clearTimeout(this.fadeTimer)
    this.fading = false
    this.next.freeze()
    if (this.playing) ramp(this.ctx,this.now.trim,1,.025)
    this.prepare()
    this.change()
  }
  close() {
    if (this.closed) return
    this.closed = true
    this.turn++
    this.generation++
    clearTimeout(this.fadeTimer)
    this.disconnectCue()
    this.cue = this.buffer = null
    this.now.close()
    this.next.close()
    this.ctx.onstatechange = null
    this.bed.disconnect()
    this.master.disconnect()
    this.meter.disconnect()
    const c=this.ctx
    idle=setTimeout(()=>{
      if(c===output && !c.onstatechange && c.state==='running') c.suspend().catch(()=>{})
    },900)
  }
}
