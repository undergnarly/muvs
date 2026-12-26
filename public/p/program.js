// The complete running order and cue points are part of each saved edition.
// Keep this module DOM-free. The same checks are run on stage and during QA.
const safe = (ok) => { if (!ok) throw new Error('Проверьте версию программы у студии.') }
const validId = s => typeof s === 'string' && /^[\wА-ЯЁ-]{1,24}(?:\.[0-9]{1,3})?$/.test(s)
export function checkProgram(p) {
  safe(p?.schema === 1 && /^[a-f0-9]{20}$/.test(p.version) && typeof p.complete === 'boolean')
  safe(Array.isArray(p.files) && p.files.length > 0 && p.files.length < 80)
  safe(Array.isArray(p.routes) && p.routes.length > 0)
  const known = new Set()
  for (const f of p.files) {
    safe(validId(f.id) && !known.has(f.id) && typeof f.title === 'string')
    safe(/^[a-f0-9]{64}$/.test(f.sha) && Number.isSafeInteger(f.bytes) && f.bytes > 0 && f.bytes < 256*1024*1024)
    safe(Number.isFinite(f.duration) && f.duration > 0 && f.duration < 7200 &&
      Number.isFinite(f.first) && f.first >= 0 && f.first < f.duration)
    safe(Array.isArray(f.peaks) && f.peaks.length <= 600 && f.peaks.every(v => Number.isInteger(v) && v >= 0 && v <= 255))
    if (f.tail != null) safe(f.tail >= f.first && f.tail <= f.duration)
    if (f.mix != null) safe(f.insert && [f.mix.voice,f.mix.bed].every(g=>Number.isFinite(g) && g>0 && g<=1))
    if (f.releaseAt != null) safe(f.insert && Number.isFinite(f.releaseAt) && f.releaseAt>=f.first && f.releaseAt<=f.duration)
    if (f.mix?.breaks != null) {
      safe(Array.isArray(f.mix.breaks) && f.mix.breaks.length <= 16)
      let after = .2
      for (const b of f.mix.breaks) {
        safe(Number.isFinite(b?.start) && Number.isFinite(b.end) && Number.isFinite(b.ramp) &&
          Number.isFinite(b.level) && b.level > f.mix.bed && b.level <= 1 &&
          b.start >= after && b.ramp > 0 && b.start + b.ramp*2 < b.end && b.end <= f.releaseAt)
        after = b.end
      }
    }
    if (f.prompts != null) {
      safe(Array.isArray(f.prompts) && f.prompts.length <= 200)
      let end = 0
      for (const p of f.prompts) {
        safe(Number.isFinite(p.from) && Number.isFinite(p.until) && p.from >= end &&
          p.until > p.from && p.until <= f.duration && typeof p.count === 'boolean' &&
          typeof p.text === 'string' && p.text.trim().length > 0 && p.text.length <= 110)
        end = p.until
      }
    }
    known.add(f.id)
  }
  const seen = new Set()
  for (const item of p.routes) {
    safe(validId(item.id) && !seen.has(item.id) && Array.isArray(item.steps) && item.steps.length &&
      Array.isArray(item.finals) && item.finals.length === 2)
    seen.add(item.id)
    if (item.opening) safe(item.opening === item.steps[0] && item.steps.length > 1)
    if (item.entrances) safe(Array.isArray(item.entrances) && item.entrances.length === 2 &&
      item.steps.includes(item.entrances[0]) && !item.steps.includes(item.entrances[1]) && item.entrances.every(validId))
    for (const door of item.entrances || ['']) for (const tents of [true, false]) {
      const list = route(p, item.id, tents, door)
      safe(new Set(list).size === list.length)
      list.forEach((f, i) => {
        safe(f && !f.insert && (!f.cue || track(p, f.cue)?.insert))
        if (f.auto) safe(list[i + 1]?.id === f.auto)
      })
    }
  }
  return p
}
export function track(p, id) { return p.files.find(f => f.id === id) }
// The media clock is authoritative. Seeking, changing scenes or pausing
// never leaves a stale countdown or a reminder from another activity.
export function stageNote(f, t, cueDone = false) {
  const task = f.prompts?.find(x => t >= x.from && t < x.until)
  if (task && !(cueDone && t >= f.tail && f.cue)) return { text: task.text, seconds: task.count ? Math.max(1,Math.ceil(task.until - t - 1e-8)) : null }
  let text = f.hint || ''
  if (t >= f.tail && f.cue) {
    if (cueDone) text = ({
      '3.1': 'Подготовьте бахилы. У двери Бюро нажмите «Дальше».',
      '4.3': 'Пройдите вперёд с камерой. На лестнице нажмите «Дальше».',
      '4Б': 'Выходите во двор. Когда все соберутся, нажмите «Дальше» для проходки 5Б.',
      '09': 'Группа собралась? Нажмите «Дальше», чтобы запустить паровозик.',
      '10': 'Когда все войдут, нажмите «Дальше», чтобы начать финал.',
    })[f.id] || text
    else if (f.cue === '3.2') text = 'На стеклянном переходе включите 3.2. У двери приготовьте бахилы.'
    else if (f.cue === '4.4') text = 'Закончили писать? Нажмите «Голос поверх музыки».'
  }
  if (f.id === '09' && t < f.first) text = 'Переход от ёлки. Соберите группу у следующей точки.'
  if (t >= f.tail && !f.cue && f.id.startsWith('11')) text = 'Дайте музыке доиграть. После финала снимите наушники. Видео запускается отдельно.'
  return { text, seconds: null }
}

// Countdown follows the actual deck (or insert), including after seeking.
// Never prompt another call after it has been played.
export function comingUp(f, t, cueDone = false) {
  if (!f || cueDone && f.cue && t >= f.tail) return null
  const next = f.prompts?.find(p => p.from > t && !(cueDone && f.cue && p.from >= f.tail))
  if (!next) return null
  const seconds = Math.max(1,Math.ceil(next.from - t - 1e-8))
  return { seconds, text:next.text, from:next.from }
}

// Exact cut pairs only. Unknown changes must never put a guide into the
// wrong part of a scene. A backwards change to an older edition is unsafe.
const revised = {
  '05': ['0e6c7fde4c555cc08489', 'e1ff2ef9778d07df39da'],
  '09': ['e86b01728ec8026ae1d8', 'a2212911f117cd6be2fd'],
}
function matchingCut(f, g) {
  const pair = revised[f.id]
  return pair && f.sha.slice(0,20) === pair[0] && g.sha.slice(0,20) === pair[1] &&
    (f.id === '05' ? f.duration === 40 && g.duration === 80 :
      f.duration === 533.142 && g.duration === 698.142)
}
export function mappedTime(id, time) {
  if (id !== '09' || time <= 195.67) return time
  return time < 215.67 ? 195.67 + (time - 195.67) / 4 : time - 15
}

// Follow the recording clock during a long pause inside an insert. Each
// breakpoint is relative to the voice recording, even after pause/resume.
export function cueBed(insert, offset = 0) {
  const bed = insert?.mix?.bed ?? .285
  const breaks = insert?.mix?.breaks || []
  let at = 0, level = bed
  const changes = []
  for (const b of breaks) {
    const mark = [[b.start,bed],[b.start+b.ramp,b.level],[b.end-b.ramp,b.level],[b.end,bed]]
    for (const [t,value] of mark) {
      if (t <= offset) {
        at = t
        level = value
      } else {
        if (!changes.length) level += (value-level)*(offset-at)/(t-at)
        changes.push([t-offset,value])
      }
    }
  }
  return { level, changes }
}
export function route(p, id, tents = true, door = '') {
  const current = p.routes.find(x => x.id === id) || p.routes[0]
  const alt = current.entrances
  return current.steps.concat(current.finals[tents ? 0 : 1]).map(key =>
    track(p, alt && key === alt[0] && door === alt[1] ? alt[1] : key))
}
export const totalBytes = p => [...new Map(p.files.map(f => [f.sha, f.bytes])).values()].reduce((a,b) => a+b,0)
export const mb = n => (n / 1000000).toFixed(n < 1e7 ? 1 : 0).replace('.', ',') + ' МБ'
export const clock = t => {
  const s = Math.floor(Math.max(0, Number(t) || 0))
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
}
export const located = (t, f) => Math.min(Math.max(0, Number(t) || 0), Math.max(0, f.duration - 0.08))
export function entry(f, full = false) {
  return full || f.keepIntro ? 0 : Math.max(0, Math.round(1000*(f.first - (f.lead ?? 2.5))) / 1000)
}
export function fadeTime(f, start = 0) {
  // Short downbeat when the narration begins immediately. Never fade away
  // a word to make a transition sound smoother.
  return Math.min(2.1, Math.max(0.035, (f.first - start) * 0.79))
}
export function jump(list, i, t, full = false) {
  const a = list[i], b = list[i+1]
  if (!b) return null
  const elapsed = Math.max(0, a.duration - t)
  // Keep the recorded gap at the tree. When the operator skips ahead
  // manually, retain up to the entire intro of the next scene.
  const auto = a.auto === b.id
  const start = entry(b, auto || full)
  const fade = Math.min(elapsed, fadeTime(b, start))
  return { index: i+1, start, fade, auto }
}
export function restore(p, mark) {
  if (!mark || mark.version !== p.version || !p.routes.some(r => r.id === mark.route) ||
      typeof mark.tents !== 'boolean' || !Number.isFinite(mark.time)) return null
  const choices = p.routes.find(r => r.id === mark.route).entrances
  if (choices && !choices.includes(mark.door)) return null
  const list = route(p, mark.route, mark.tents, mark.door)
  const index = list.findIndex(x => x.id === mark.id)
  if (index < 0) return null
  return { ...mark, index, time: located(mark.time, list[index]) }
}

// A guide can rehearse a different route, door or ending without losing
// the position of their current walk. Keep the full route identity. A new
// recording of the same finale is harmless until the guide reaches it.
export function positionKey(p, routeId, tents, door) {
  const path = p?.routes?.find(x => x.id === routeId)
  if (!path || typeof tents !== 'boolean' || (path.entrances && !path.entrances.includes(door))) return ''
  return [path.id, path.entrances ? door : '', tents ? 'tents' : 'open'].join('/')
}
export function carryPositions(before, after, marks) {
  const found = {}
  if (!before || !after || !marks || typeof marks !== 'object') return found
  for (const saved of Object.values(marks)) {
    const mark = restore(before, saved)
    if (!mark) continue
    const key = positionKey(after, mark.route, mark.tents, mark.door)
    if (!key) continue
    let moved = false
    if (before.version !== after.version) {
      const path = p => route(p, mark.route, mark.tents, mark.door)
      const old = path(before), next = path(after)
      if (old.length !== next.length || old.some((f,i) => {
        const g = next[i]
        if (f.id !== g.id || f.auto !== g.auto || f.cue !== g.cue ||
            (f.cue && track(before,f.cue)?.sha !== track(after,g.cue)?.sha)) return true
        if (matchingCut(f,g)) {
          if (i === mark.index) moved = true
          return false
        }
        const laterFinal = i === old.length - 1 && i > mark.index && !f.cue
        return !laterFinal && (f.sha !== g.sha || f.duration !== g.duration)
      })) continue
    }
    const copy = { ...saved, version: after.version }
    if (moved) {
      copy.time = mappedTime(mark.id,mark.time)
      if (mark.done) {
        copy.done = false
        // A finished standalone cue should not unexpectedly start the new bed.
        if (copy.pausedCue) copy.pausedCue = { ...copy.pausedCue, bed:false }
      }
    }
    if (restore(after,copy)) found[key] = copy
  }
  return found
}
// The optional gathering track can be music only. Use a short scene with
// an immediate voice and accompaniment, even when the museum is selected.
export function soundCheckClip(list) {
  return list.find(f=>f.id==='05' || f.id==='5Б') || list.find(f=>f.first>0) || list[0]
}
export function archiveQuery(program, walk, door) {
  if (!program.complete) return ''
  const version = program.edition === 3 ? '3' : '2'
  return '?v=' + version + (walk.entrances ? '&door=' + (door === walk.entrances[1] ? 'ready' : 'hide') : '')
}
