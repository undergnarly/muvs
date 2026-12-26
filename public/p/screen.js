// A screen sentinel can be revoked by power saving, a background transition
// or a phone call. One controller owns it for all playback and install modes.
export class ScreenGuard {
  constructor(report, env = globalThis) {
    this.env = env
    this.report = report
    this.state = 'idle'
    this.active = false
    this.ticket = 0
    this.retries = 0
  }
  set(state) {
    if (this.state !== state) {
      this.state = state
      this.report(state)
    }
  }
  drop() {
    ++this.ticket
    this.env.clearTimeout(this.retry)
    this.env.clearTimeout(this.deadline)
    this.pending = false
    const previous = this.lock
    this.lock = null
    if (previous && !previous.released) previous.release().catch(()=>{})
  }
  hold(wanted) {
    this.active = wanted
    if (!wanted) {
      this.drop()
      this.retries = 0
      this.set('idle')
    } else this.refresh()
  }
  refresh() {
    if (!this.active) return
    if (this.env.document.visibilityState !== 'visible') {
      this.drop()
      this.set('hidden')
      return
    }
    if (this.lock && !this.lock.released || this.pending) return
    this.retries = 0
    this.request()
  }
  retryLater() {
    this.set('denied')
    if (this.retries >= 3 || !this.active) return
    this.env.clearTimeout(this.retry)
    this.retry = this.env.setTimeout(()=>this.request(), [1200,5000,20000][this.retries++])
  }
  async request() {
    if (!this.active || this.pending || this.lock && !this.lock.released ||
        this.env.document.visibilityState !== 'visible') return
    if (!this.env.navigator.wakeLock?.request) { this.set('unsupported'); return }
    this.env.clearTimeout(this.retry)
    const seq = ++this.ticket
    this.pending = true
    if (this.state !== 'denied') this.set('pending')
    this.deadline = this.env.setTimeout(()=>{
      if (seq !== this.ticket) return
      this.drop()
      this.retryLater()
    },4500)
    try {
      const lock = await this.env.navigator.wakeLock.request('screen')
      if (seq !== this.ticket || !this.active || this.env.document.visibilityState !== 'visible') {
        if (!lock.released) lock.release().catch(()=>{})
        return
      }
      if (lock.released) { this.retryLater(); return }
      this.lock = lock
      this.set('held')
      lock.addEventListener('release',()=>{
        if (this.lock !== lock || seq !== this.ticket) return
        this.lock = null
        if (this.env.document.visibilityState !== 'visible') this.set('hidden')
        else this.retryLater()
      },{once:true})
    } catch {
      if (seq === this.ticket) this.retryLater()
    } finally {
      if (seq === this.ticket) {
        this.pending = false
        this.env.clearTimeout(this.deadline)
      }
    }
  }
}

// Measure the audio clock instead of guessing that a tab stayed audible.
// This is a local diagnostic. Nothing about the phone is sent to the server.
export class ScreenTrial {
  constructor() {
    this.hidden = null
    this.trips = 0
    this.gap = 0
    this.wasHeld = false
    this.lost = false
    this.signal = false
  }
  observe(state, sound) {
    if (state === 'held') this.wasHeld = true
    if (state === 'unsupported' || state === 'denied') this.lost = true
    if (sound > .001) this.signal = true
  }
  hide(at, time = Date.now()) {
    if (!this.hidden) {
      this.trips++
      this.hidden = { at, time }
    }
  }
  show(at, time = Date.now()) {
    if (!this.hidden) return
    const elapsed = Math.max(0,(time - this.hidden.time)/1000)
    this.gap = Math.max(this.gap,elapsed - Math.max(0,at - this.hidden.at))
    this.hidden = null
  }
  summary() {
    if (!this.signal) return 'Проверьте звук. Пульт не обнаружил сигнал.'
    if (this.gap > 1.5) return 'После блокировки воспроизведение прерывалось. Оставляйте экран включённым.'
    if (this.trips) return 'Во время блокировки или сворачивания счётчик шёл. Проверьте в наушниках, не пропадал ли звук.'
    if (!this.wasHeld || this.lost) return 'Телефон не всё время удерживал экран. Проверьте автоблокировку до выхода.'
    return 'Пульт оставался на экране до конца записи. Проверьте, был ли слышен звук всё время.'
  }
}
