import { audioData, audioUrl, withTimeout } from './storage.js?b=03'
import { entry, fadeTime, jump, located, track } from './program.js?b=03'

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
const silent = () => {
  // A very short, silent local sound lets both reusable players receive the
  // operator's first touch. No microphone, requests or synthetic music.
  const a = new ArrayBuffer(44+2400)
  const view = new DataView(a)
  const text = (s,i) => [...s].forEach((c,n) => view.setUint8(i+n,c.charCodeAt(0)))
  text('RIFF',0); view.setUint32(4,a.byteLength-8,true); text('WAVEfmt ',8)
  view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,1,true)
  view.setUint32(24,24000,true); view.setUint32(28,48000,true)
  view.setUint16(32,2,true); view.setUint16(34,16,true)
  text('data',36); view.setUint32(40,2400,true)
  return URL.createObjectURL(new Blob([a],{type:'audio/wav'}))
}
class Deck {
  constructor(ctx, bus, ended, stopped) {
    this.ctx = ctx
    const a = this.a = new Audio()
    a.preload = 'auto'
    a.setAttribute('playsinline', '')
    this.input = ctx.createMediaElementSource(a)
    this.trim = ctx.createGain()
    this.trim.gain.value = 0
    this.input.connect(this.trim).connect(bus)
    a.onended = () => { if (a.ended && this.file) ended(this) }
    a.onpause = () => { if (a.paused && !a.ended && this.file && this.wanted) stopped(this) }
    a.onerror = () => { if (a.error && this.file && this.wanted) stopped(this) }
    this.seq = 0
  }
  prime() {
    this.url = this.a.src = silent()
    this.a.play()?.catch(() => {})
  }
  clear() {
    this.seq++
    this.wanted = false
    this.ready = false
    this.pending = null
    this.file = null
    this.a.pause()
    this.a.onloadedmetadata = null
    ramp(this.ctx, this.trim, 0, 0)
    if (this.url) {
      this.a.removeAttribute('src')
      this.a.load()
      URL.revokeObjectURL(this.url)
      this.url = null
    }
  }
  async load(f, sec) {
    this.clear()
    if (!f) return
    const ticket = this.seq
    this.file = f
    const url = await audioUrl(f)
    if (ticket !== this.seq) { URL.revokeObjectURL(url); return }
    this.url = this.a.src = url
    this.a.load()
    this.seek(sec)
    this.ready = true
  }
  seek(time) {
    const where = located(time,this.file)
    this.pending = where
    const set = () => {
      if (this.file && this.pending != null) {
        this.a.currentTime = this.pending
        this.pending = null
      }
    }
    if (this.a.readyState) set()
    else this.a.onloadedmetadata = set
  }
  get position() { return this.pending ?? this.a.currentTime ?? 0 }
  freeze() {
    this.wanted = false
    this.a.pause()
    ramp(this.ctx, this.trim, 0, 0)
  }
  close() {
    this.clear()
    this.input.disconnect()
    this.trim.disconnect()
    this.a.onended = this.a.onpause = this.a.onerror = null
  }
}

// Reuse two streaming media elements. Only a short spoken insert is decoded
// into memory. A local URL exists for the current and the next recording at most.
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
    const c = this.ctx = new AudioCtx({latencyHint:'playback'})
    this.bed = c.createGain()
    this.master = c.createGain()
    this.master.gain.value = .91
    this.meter = c.createAnalyser()
    this.meter.fftSize = 512
    this.samples = new Float32Array(this.meter.fftSize)
    this.bed.connect(this.master)
    this.master.connect(this.meter).connect(c.destination)
    const create = () => new Deck(c,this.bed,d=>this.ended(d),d=>this.interrupted(d))
    this.now = create()
    this.next = create()
    // Prime only in the guide's explicit open/test gesture.
    this.wake().catch(()=>{})
    this.now.prime()
    this.next.prime()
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
    this.played = !!(done || time > 0)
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
    if (this.busy || this.starting || this.closed || !this.ready || this.audible) return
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
        start.push(securePlay(this.now.a))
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
    ramp(this.ctx,voice,1,.012,0)
    src.onended = () => { if (this.cue?.node === src) this.stopCue(true) }
    a.when = this.ctx.currentTime + .055
    // Let the background recover underneath the reverberant tail of 10Б.
    // All the words and the entire tail remain intact, even after a pause.
    const release = Math.min(track(this.program,this.current.cue)?.releaseAt ?? a.buffer.duration, a.buffer.duration)
    const holdUntil = Math.max(0, release - a.offset)
    const recovery = Math.max(.4, Math.min(1.5, a.buffer.duration - release))
    if (release <= a.offset) {
      const spent = Math.min(1,(a.offset-release)/recovery)
      ramp(this.ctx,this.bed,1,recovery*(1-spent),.285+.715*spent)
    } else {
      ramp(this.ctx,this.bed,.285,Math.min(a.offset ? .025 : .16,holdUntil))
      this.bed.gain.setValueAtTime(.285,a.when + holdUntil)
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
      if (Math.abs(d.position - target.start) > .06 || d.a.ended) d.seek(target.start)
      ramp(this.ctx,d.trim,0,0)
      d.wanted = true
      await Promise.all([resumed,securePlay(d.a)])
      if (turn !== this.turn) { if (d !== this.now) d.freeze(); return }
      const mix = this.playing && !this.done && !old.a.paused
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
    this.ctx.close().catch(()=>{})
  }
}
