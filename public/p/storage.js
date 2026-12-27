import {checkProgram, totalBytes, mb} from './program.js?b=13'

const base = '/api/work/conductor/'
// The CDN may retain an unversioned worker for an hour. Register the exact
// build that owns the document, even on a phone using a different cache.
export const uiBuild = new URL(import.meta.url).searchParams.get('b')
const DATABASE = 'ingredient-guide'
const FILES = 'tracks'
let opened
export const getPref = (key, fallback = null) => {
  try { return JSON.parse(localStorage.getItem('guide.' + key)) ?? fallback } catch { return fallback }
}
export const savePref = (key, value) => {
  try { localStorage.setItem('guide.' + key, JSON.stringify(value)); return true } catch { return false }
}
export const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
export const withTimeout = (work, ms, message) => {
  let timer
  return Promise.race([work, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms)
  })]).finally(() => clearTimeout(timer))
}
async function open() {
  if (!opened) opened = new Promise((resolve, reject) => {
    const req = indexedDB.open(DATABASE, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore(FILES)
      req.result.createObjectStore('show')
    }
    req.onblocked = req.onerror = () => reject(new Error('Не открывается память. Закройте другие вкладки пульта и повторите.'))
    req.onsuccess = () => {
      const db = req.result
      db.onversionchange = () => { db.close(); opened = null }
      db.onclose = () => { opened = null }
      resolve(db)
    }
  }).catch(e => { opened = null; throw e })
  return opened
}
async function run(store, action, key, value) {
  const db = await open()
  return new Promise((resolve,reject) => {
    const tx = db.transaction(store, action === 'get' || action === 'getAllKeys' ? 'readonly' : 'readwrite')
    const table = tx.objectStore(store)
    const request = action === 'put' ? table.put(value, key) : action === 'getAllKeys' ? table.getAllKeys() : table[action](key)
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error || request.error || new Error('Телефон не сохранил звук. Повторите загрузку.'))
  })
}

export async function storedKeys() {
  return new Set(await run(FILES, 'getAllKeys'))
}
export async function readSaved() {
  const program = await run('show','get','active')
  if (!program) return null
  checkProgram(program)
  const keys = await storedKeys()
  return program.files.every(f => keys.has(f.sha)) ? program : null
}
const validSize = (b, ref) => b instanceof ArrayBuffer && b.byteLength === ref.bytes
export async function audioData(ref) {
  const data = await run(FILES, 'get', ref.sha)
  if (!validSize(data, ref)) throw new Error('Нет записи «' + ref.title + '». Вернитесь к загрузке и проверьте файлы.')
  return data
}
export async function audioUrl(ref) {
  const buf = await audioData(ref)
  return URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }))
}
export async function verified(data, ref) {
  if (!validSize(data, ref)) return false
  const hash = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,'0')).join('') === ref.sha
}
export function extractKey(value) {
  const s = (value || '').trim()
  const key = s.includes('#') ? s.split('#').at(-1) : s
  return /^[A-Za-z0-9_-]{24}$/.test(key) ? key : ''
}

export async function fetchProgram(key = '') {
  const control = new AbortController()
  const timer = setTimeout(() => control.abort(), 18000)
  try {
    const response = await fetch(base + (key ? 'open' : 'program')+'?v=3', {
      cache: 'no-store', credentials: 'same-origin', signal: control.signal, redirect: 'error',
      ...(key ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({key}) } : {})
    })
    if (!response.ok) {
      const denied = [401,403].includes(response.status)
      throw Object.assign(new Error(denied ? 'Нужна ссылка на пульт.' : 'Не удалось открыть программу. Повторите позже.'), { denied })
    }
    return checkProgram(await response.json())
  } finally { clearTimeout(timer) }
}
async function download(f, progress, signal) {
  const controller = new AbortController()
  let timer
  const cancel = () => controller.abort()
  const refresh = () => { clearTimeout(timer); timer = setTimeout(cancel, 35000) }
  signal?.addEventListener('abort', cancel, {once:true})
  try {
    refresh()
    const response = await fetch(base+'audio/'+f.sha+'?v=3', { credentials:'same-origin', redirect:'error',
      cache:'no-store', signal:controller.signal })
    if (response.status === 403) throw Object.assign(new Error('Откройте ссылку на пульт ещё раз.'), {denied:true})
    if (!response.ok || !(response.headers.get('content-type') || '').startsWith('audio/mpeg'))
      throw new Error('Не удалось загрузить «' + f.title + '». Проверьте соединение.')
    if (!response.body?.getReader) return await response.arrayBuffer()
    const reader = response.body.getReader()
    const data = new Uint8Array(f.bytes)
    let n = 0, last = 0
    while (true) {
      const {done,value} = await reader.read()
      if (done) break
      refresh()
      if (n + value.length > f.bytes) {
        controller.abort()
        throw new Error('Размер записи изменился. Обновите программу.')
      }
      data.set(value, n)
      n += value.length
      if (performance.now() - last > 100) { last = performance.now(); progress(n) }
    }
    if (n !== f.bytes) throw new Error('Запись загрузилась не целиком.')
    return data.buffer
  } finally { signal?.removeEventListener('abort', cancel); clearTimeout(timer) }
}
// The short phone check reuses one verified recording without switching the installed show.
export async function checkRecording(f, signal) {
  const local = await run(FILES,'get',f.sha)
  if (await verified(local,f)) return
  if (signal.aborted) return
  const data = await download(f,()=>{},signal)
  if (signal.aborted) return
  if (!await verified(data,f)) throw new Error('Запись для проверки повреждена. Повторите загрузку.')
  await run(FILES,'put',f.sha,data)
}
const stopped = () => new Error('Загрузка на паузе. Уже сохранённые записи останутся на телефоне.')
export async function installProgram(program, progress, signal, { localOnly = false } = {}) {
  const p = checkProgram(program)
  const keys = await storedKeys()
  const files = [...new Map(p.files.map(f => [f.sha, f])).values()]
  const total = totalBytes(p)
  let loaded = 0
  let quota
  try { if (!localOnly) quota = await withTimeout(navigator.storage?.estimate?.(), 1800, 'Оценка недоступна') } catch { quota = null }
  const extra = files.reduce((sum, f) => sum + (keys.has(f.sha) ? 0 : f.bytes), 0)
  if (extra && quota && quota.quota - quota.usage < extra)
    throw new Error('Мало места. Для записей нужно ещё ' + mb(extra) + '. Освободите память и повторите.')
  for (const [i,f] of files.entries()) {
    if (signal?.aborted) throw stopped()
    const tell = (n, state) => progress({ i:i+1, all:files.length, track:f, total, now:loaded+n, state })
    tell(0, keys.has(f.sha) ? 'Проверка' : 'Загрузка')
    if (!keys.has(f.sha) || !await verified(await run(FILES,'get',f.sha), f)) {
      if (localOnly) throw Object.assign(new Error('Нужно восстановить «'+f.title+'». Нажмите «Продолжить загрузку».'),{ missing:f.sha })
      for (let retry = 0; ; retry++) {
        if (signal?.aborted) throw stopped()
        try {
          tell(0, retry ? 'Повторная загрузка' : 'Загрузка')
          const bytes = await download(f, n => tell(n, 'Загрузка'), signal)
          tell(f.bytes, 'Проверка')
          if (!await verified(bytes, f)) throw new Error('Не совпала контрольная сумма «' + f.title + '».')
          await run(FILES,'put',f.sha,bytes)
          if (!await verified(await run(FILES,'get',f.sha), f)) throw new Error('Не сохранилась запись «' + f.title + '».')
          break
        } catch(e) {
          if (signal?.aborted) throw stopped()
          if (retry >= 2 || e.denied || ['UnknownError','QuotaExceededError'].includes(e.name) || !navigator.onLine) throw e
          await delay(850 * (retry+1))
        }
      }
    }
    tell(f.bytes, 'Готово')
    loaded += f.bytes
  }
  if (signal?.aborted) throw stopped()
  // Only verified audio can replace the current programme. An unavailable
  // service worker must never orphan a complete set of stored recordings.
  await run('show','put','active',p)
  return p
}
export async function shell(build = uiBuild) {
  if (!('serviceWorker' in navigator) || !('caches' in window) || !crypto.subtle)
    throw new Error('Для офлайна откройте ссылку в Safari или Chrome через HTTPS.')
  if (!/^[0-9]{2,6}$/.test(build)) throw new Error('Проверьте обновления пульта.')
  const reg = await withTimeout(navigator.serviceWorker.register('./sw.js?b='+build,
    {scope:'./', updateViaCache:'none'}), 10000, 'Повторите проверку запуска.')
  const live = await withTimeout(navigator.serviceWorker.ready, 12000, 'Подключитесь к интернету и повторите установку пульта.')
  if (!live.active || live.scope !== new URL('./',location.href).href) throw new Error('Закройте и снова откройте пульт.')
  return reg
}
export async function checkShell() {
  const retry = 'Не удалось проверить запуск без сети.'
  const reg = await withTimeout(navigator.serviceWorker.ready, 6000, retry)
  const sw = reg.active
  const scope = new URL('./',location.href).href
  if (!sw || reg.scope !== scope || sw.scriptURL !== new URL('sw.js?b='+uiBuild,scope).href)
    throw new Error(retry)
  // WebKit can lose a MessageChannel reply while the tab is suspended.
  // Check the active build's cache directly before asking the worker to repair it.
  const local = async () => {
    const cache = await caches.open('ingredient-ui-'+uiBuild)
    const files = ['go.html', ...['ui.css','app.js','program.js','storage.js','engine.js','packets.js','deck.js','screen.js'].map(f=>f+'?b='+uiBuild)]
    const matches = await Promise.all(files.map(name=>cache.match(new URL(name,scope).href,{ignoreVary:true})))
    if (matches.some(r=>!r?.ok)) return false
    return (await matches[0].text()).includes('src="./app.js?b='+uiBuild+'"')
  }
  if (await withTimeout(local(),2500,retry).catch(()=>false)) return
  const ch = new MessageChannel()
  const ok = new Promise(r => { ch.port1.onmessage = e => r(e.data === 'cached') })
  try {
    sw.postMessage('check', [ch.port2])
    if (!await withTimeout(ok, 9000, retry)) throw new Error(retry)
  } finally { ch.port1.close() }
}
