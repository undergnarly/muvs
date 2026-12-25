import {clock, totalBytes, mb, route, track, entry, restore, stageNote} from './program.js?b=05'
import {getPref,savePref,readSaved,extractKey,fetchProgram,installProgram,shell,checkShell,withTimeout,uiBuild} from './storage.js?b=05'
import {SoundDesk} from './engine.js?b=05'

const $ = id => document.getElementById(id)
const icon = name => '<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>'
const clean = data => String(data ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const pressed = (button, value) => button.setAttribute('aria-pressed', String(!!value))
const setText = (el, value) => { if (el.textContent !== value) el.textContent = value }
const show = (node,yes) => { node.hidden = !yes }
const labels = {auto:'Как на телефоне',light:'Светлая',dark:'Тёмная'}
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches
const apple = /iPhone|iPod|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const dark = matchMedia('(prefers-color-scheme: dark)')
const navOnline = () => navigator.onLine !== false
const themeName = () => getPref('theme','auto')
let toastTimer, wakeLock, keeping, keepPending, dialogCleanup
function notice(text) {
  clearTimeout(toastTimer)
  $('toast').textContent = text
  show($('toast'), true)
  toastTimer = setTimeout(()=>show($('toast'),false),2600)
}
function resolveTheme(mode = themeName()) {
  const which = mode === 'auto' ? dark.matches ? 'dark' : 'light' : mode
  document.documentElement.dataset.theme = mode
  document.documentElement.dataset.resolved = which
  document.querySelector('meta[name="theme-color"]').content = which === 'dark' ? '#1c1b1b' : '#f6f3eb'
  $('theme').innerHTML = icon(which === 'dark' ? 'day' : 'night')
  $('theme').title = 'Тема · '+labels[mode]
}
function setTheme(name) {
  savePref('theme',name); resolveTheme(name)
}
resolveTheme()
if (dark.addEventListener) dark.addEventListener('change', () => resolveTheme())
else dark.addListener(()=>resolveTheme())
$('theme').onclick = () => {
  const next = document.documentElement.dataset.resolved === 'dark' ? 'light' : 'dark'
  setTheme(next)
  notice(labels[next]+' тема · «Как на телефоне» в помощи')
}
async function hold(value) {
  keeping = value
  if (!value) {
    const lock = wakeLock
    wakeLock = null
    if (lock) await lock.release().catch(()=>{})
    return
  }
  if (wakeLock || keepPending || !navigator.wakeLock || document.visibilityState !== 'visible') return
  keepPending = true
  try {
    const lock = await navigator.wakeLock.request('screen')
    if (!keeping) { lock.release().catch(()=>{}); return }
    wakeLock = lock
    lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null })
  } catch { /* A denied wake lock only requires keeping the screen on by hand. */ }
  finally { keepPending = false }
}
const sheet = $('sheet')
function cleanup() { const fn = dialogCleanup; dialogCleanup = null; fn?.() }
function closeSheet() { cleanup(); sheet.close() }
function panel(title,html,fn) {
  cleanup()
  $('sheetTitle').textContent = title
  $('panel').innerHTML = html
  if (!sheet.open) sheet.showModal()
  sheet.scrollTop = 0
  dialogCleanup = fn
}
$('hide').onclick = closeSheet
sheet.addEventListener('cancel',cleanup)
sheet.addEventListener('click',e => {
  if (e.target !== sheet) return
  const rect = sheet.getBoundingClientRect()
  if (e.clientY < rect.top || e.clientY > rect.bottom || e.clientX < rect.left || e.clientX > rect.right) closeSheet()
})
function question(title,body,yes,callback,alternative) {
  panel(title,'<p>'+clean(body)+'</p><button class="cta primary" id="confirm">'+clean(yes)+'</button>'+
    (alternative ? '<button class="cta secondary" id="instead">'+clean(alternative.text)+'</button>' : '')+
    '<button class="plain" id="cancel">Отмена</button>')
  $('cancel').onclick=closeSheet
  $('confirm').onclick=()=>{closeSheet(); callback()}
  if (alternative) $('instead').onclick=()=>{closeSheet(); alternative.run()}
}
function backupLink() {
  if (!bundle || !navOnline() || station || job || needsKey || available?.version!==bundle.version) return ''
  const walk=selection()
  const list=listFor()
  const files=list.flatMap(f=>f.cue?[f,track(bundle,f.cue)]:[f])
  const href='/api/work/conductor/backup/'+bundle.version+'/'+encodeURIComponent(walk.id)+'/'+(tents?'tents':'open')+'.zip'
  return '<h3>Запасные файлы</h3><p>'+clean(walk.title)+' · '+(tents?'с шатрами':'без шатров')+' · финал '+clean(list.at(-1).id)+'</p>'+
    '<a href="'+href+'" download>Скачать маршрут · ZIP, около '+mb(totalBytes({files}))+'</a>'+
    '<p class="meta">Для второго телефона. Распакуйте архив до выхода. Внутри полные записи, реплики и порядок ручного запуска.</p>'
}
function help() {
  panel('Как вести прогулку',
    '<h3>Тема экрана</h3><div class="segments" role="group" aria-label="Тема">'+
    Object.keys(labels).map(k=>'<button id="theme-'+k+'" aria-pressed="'+(k===themeName())+'">'+(k==='auto'?'Авто':labels[k])+'</button>').join('')+'</div>'+
    '<p class="meta">В режиме «Авто» тема меняется вместе с телефоном.</p>'+
    '<h3>1. Сначала ярлык</h3><p>На iPhone откройте ссылку в Safari. Нажмите «Поделиться», затем «На экран „Домой“». Если есть переключатель «Открывать как веб-приложение», включите его. Откройте «Проводник» с экрана телефона.</p>'+
    '<p class="meta">Если появится запрос доступа, скопируйте ссылку из чата и вставьте её в пульт. При работе без ярлыка возвращайтесь в тот же браузер.</p>'+
    '<h3>2. До выхода</h3><p>По Wi-Fi загрузите звук. Дождитесь отметки «Готово без сети». Выключите Wi-Fi и мобильные данные, оставив Bluetooth. Откройте пульт заново и подключите передатчик. Наденьте наушники группы. Нажмите «Проверить звук», затем «Проверить реплику и переход». Эта проба не сдвинет место прогулки.</p>'+
    '<p>Выберите маршрут и вариант финала. Откройте список сцен и сверьте порядок. Отключите лишние уведомления. Держите пульт открытым, экран включённым, а обычные файлы под рукой.</p>'+
    '<h3>3. В пути</h3><p>«Старт» запускает сцену. На следующей точке нажмите «Дальше». Музыка сменится плавно. Чтобы сохранить весь проигрыш, откройте «Управление» до перехода. В остальных случаях голос вступит вскоре после нажатия.</p>'+
    '<p>Во время заданий под звуковой волной видно, когда снова зазвучит голос. У ёлки дайте записи доиграть. Колумб по умолчанию начнётся сам. В других сценах по окончании музыки пульт ждёт вас.</p>'+
    '<p>В сцене 09 нажмите «Возвращаемся», если группа раздала конфеты. В 10 у двери нажмите «Заходим внутрь». Фон станет тише и вернётся сам. Если музыка уже закончилась, реплика прозвучит отдельно.</p>'+
    '<h3>Если звук прервался</h3><p>Поставьте на паузу, проверьте вывод звука и нажмите «Продолжить». Чтобы найти нужный момент, откройте «Управление». Коснитесь названия маршрута вверху, чтобы выбрать другую сцену.</p>'+
    '<p class="meta">Звук хранится на этом устройстве. Перед каждым выходом проверяйте, что все записи на месте. После очистки данных браузера их нужно загрузить заново.</p>'+
    (bundle && navOnline() && !station && !needsKey ? '<a href="/api/work/conductor/guide.pdf" target="_blank" rel="noopener noreferrer">Памятка для печати · PDF</a>':'')+
    backupLink()+
    '<button class="cta secondary" id="ok">Понятно</button>')
  $('ok').onclick = closeSheet
  for (const [mode] of Object.entries(labels)) $('theme-'+mode).onclick=()=>{
    setTheme(mode)
    for (const key of Object.keys(labels)) pressed($('theme-'+key),mode===key)
  }
}
$('guide').onclick = help

let saved = null, available = null, readyOffline = false, needsKey = false, checking = false, bundle = null
let job = null, hasUpdate = null, station = null, tester = null, launchKey = ''
let rId = getPref('route',''), tents = getPref('tents',true) !== false
const selection = () => bundle?.routes.find(r=>r.id === rId) || bundle?.routes[0]
const listFor = () => route(bundle,selection().id,tents)
const markFor = () => restore(bundle,getPref('position'))
function status(text = '', live = false) {
  const el = $(live ? 'liveStatus':'setupStatus')
  el.textContent = text
  show(el,!!text)
}
function errText(e) {
  if (e?.name === 'QuotaExceededError') return 'Мало памяти на телефоне. Освободите место и продолжите загрузку.'
  if (/[а-я]/i.test(e?.message)) return e.message
  return 'Нет связи с сервером. Проверьте Wi-Fi и повторите.'
}
function fromKey() {
  const key = extractKey(location.hash.slice(1))
  if (location.hash) history.replaceState(null,'',location.pathname)
  return key
}
function askKey() {
  show($('access'),true); show($('connecting'),false)
  show($('choose'),!!saved)
}
function preview() {
  if (!bundle) return
  rId = selection().id
  show($('connecting'),false); show($('choose'),true)
  $('routes').innerHTML=bundle.routes.map((r,i)=>'<button class="choice" data-route="'+clean(r.id)+'" aria-pressed="'+(r.id===rId)+'">'+
    '<span class="split"><span class="over">Маршрут '+(i+1)+'</span><span class="radio">'+icon('check')+'</span></span>'+
    clean(r.title)+'<small>'+clean(r.note)+'</small></button>').join('')
  for (const el of $('routes').querySelectorAll('button')) el.onclick=()=>{
    if (job) return
    rId=el.dataset.route
    savePref('route',rId)
    preview()
  }
  pressed($('with'),tents)
  pressed($('without'),!tents)
  const list=listFor(), final=list.at(-1)
  $('orderInfo').textContent='Финал '+final.id+' · '+(tents?'с шатрами':'без шатров')+' · '+selection().note.toLowerCase()
  if (job) return
  const ready = !!(saved && saved.version === bundle.version && readyOffline)
  const update = !!(saved && available && saved.version !== available.version)
  const mark = ready && markFor()
  const advice=[]
  if (!bundle.complete) advice.push('<p><b>'+clean(bundle.release)+'.</b> Первая сцена в этом комплекте — «'+clean(list[0].title)+'».</p>')
  if (!standalone && apple && !saved)
    advice.push('<button id="installHow">Сначала добавьте пульт на экран «Домой» в Safari '+icon('open')+'</button>')
  if (hasUpdate) advice.push('<button id="refreshUI">Обновить интерфейс '+icon('retry')+'</button>')
  if (needsKey && saved && navOnline()) advice.push('<button id="freshKey">Открыть ссылку для обновлений '+icon('open')+'</button>')
  $('advice').innerHTML=advice.join(''); show($('advice'),advice.length>0)
  if ($('installHow')) $('installHow').onclick=help
  if ($('refreshUI')) $('refreshUI').onclick=activateUpdate
  if ($('freshKey')) $('freshKey').onclick=()=>{ askKey(); $('key').focus() }
  const count=available || bundle
  const existing = new Set(saved?.files.map(f => f.sha))
  const bytes = update ? totalBytes({files:count.files.filter(f=>!existing.has(f.sha))}) : totalBytes(count)
  const dl = '<button class="cta primary" id="download">'+icon('load')+
    (update?'Обновить программу':saved?'Проверить загрузку':'Загрузить звук')+(bytes?' · '+mb(bytes):'')+'</button>'
  const controls=[]
  if (ready) {
    controls.push('<span class="ready">'+icon('check')+' Готово без сети · оба маршрута</span>')
    if (update) controls.push('<span class="notice">Можно загрузить «'+clean(available.release)+'». На телефоне пока «'+clean(saved.release)+'».</span>'+dl)
    if (mark) {
      const sc=track(bundle,mark.id)
      const oldRoute=bundle.routes.find(r=>r.id===mark.route)
      controls.push('<button class="cta primary" id="resume">'+icon('play')+' Вернуться к '+clean(sc.id)+' на '+clock(mark.time)+'</button>'+
        '<span class="minor">'+clean(oldRoute.title)+' · '+(mark.tents?'с шатрами':'без шатров')+' · '+clean(sc.title)+'</span>')
    }
    controls.push('<button class="cta '+(mark?'secondary':'primary')+'" id="launch">'+(mark?'Новый прогон':'Открыть пульт')+icon('next')+'</button>'+
      '<button class="cta secondary" id="checkAudio">'+icon('sound')+' Проверить звук</button>')
  } else {
    controls.push(dl + '<p class="meta">Одной загрузкой для обоих маршрутов. Оставьте пульт открытым до конца проверки.</p>')
  }
  $('controls').innerHTML=controls.join('')
  $('tools').innerHTML='<button class="plain" id="sync" '+(checking?'disabled':'')+'>'+icon('retry')+(checking?'Сверяем…':'Проверить обновления')+'</button>'+
    (ready?'<button class="plain" id="preflight">'+icon('check')+' Сверить файлы</button>':'')
  if ($('download')) $('download').onclick=()=>download(count)
  if ($('checkAudio')) $('checkAudio').onclick=testAudio
  if ($('launch')) $('launch').onclick=()=> mark ?
    question('Начать сначала?', 'Новая прогулка заменит сохранённую позицию после запуска звука.', 'Открыть первую сцену',()=>openDesk()) :
    openDesk()
  if ($('resume')) $('resume').onclick=()=>openDesk(mark)
  $('sync').onclick=()=>sync('',true)
  if ($('preflight')) $('preflight').onclick=()=>download(saved)
}
for(const [key,val] of [['with',true],['without',false]]) $(key).onclick=()=>{
  if(!job) { tents=val; savePref('tents',tents); preview() }
}
$('order').onclick=()=>order(false)
$('enterLink').onsubmit=e=>{
  e.preventDefault()
  const key=extractKey($('key').value)
  if (!key) { status('Вставьте полную ссылку на пульт из чата.'); return }
  $('key').value=''
  sync(key,true)
}
let registration, offlineTask
function prepareShell(again = false, build = uiBuild) {
  if (offlineTask && !again) return offlineTask
  offlineTask = (async()=>{
    if (navigator.serviceWorker?.controller && !navOnline()) { await checkShell(); return true }
    try {
      registration=await shell(build)
      const prompt = () => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          hasUpdate=registration.waiting
          if (!station && !job) preview()
        }
      }
      prompt()
      registration.installing?.addEventListener('statechange',prompt)
      registration.addEventListener('updatefound',()=>{
        registration.installing?.addEventListener('statechange',prompt)
      })
    } catch(e) { if (!navigator.serviceWorker?.controller) throw e }
    await checkShell()
    return true
  })().catch(()=>false)
  return offlineTask
}
function activateUpdate() {
  if (station || job || !hasUpdate) return
  let started = false
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if (!station && !started) { started=true; location.reload() }
  },{once:true})
  hasUpdate.postMessage('apply-update')
}
async function sync(key='', manual=false) {
  if (checking || job || station) return
  if (!navOnline() && saved) { if (manual) status('Вы без сети. Сохранённый звук доступен.');return }
  checking=true
  if (manual) status()
  if (!bundle) { show($('connecting'),true); show($('access'),false) }
  if ($('sync')) $('sync').disabled=true
  if (manual) registration?.update().catch(()=>{})
  try {
    available=await fetchProgram(key)
    const build=available.uiBuild
    if (/^[0-9]{2,6}$/.test(build) && Number(build)>Number(uiBuild)) {
      // Never interrupt a live walk. The new shell remains on standby until
      // the guide accepts the UI update or relaunches with no open clients.
      Promise.resolve(offlineTask).then(()=>{
        if (!station && !job && !hasUpdate && navOnline()) prepareShell(true,build)
      })
    }
    needsKey=false
    launchKey=''
    show($('access'),false)
    if (!saved) bundle=available
    if (manual && saved?.version===available.version) notice('Записи уже обновлены')
  } catch(e) {
    needsKey=!!e.denied
    if (!saved && !bundle || manual && e.denied) askKey()
    if (manual || !saved && (!e.denied || key)) status(errText(e))
  } finally {
    checking=false
    if (bundle && !job && !station) preview()
  }
}
async function boot() {
  launchKey=fromKey()
  const offline=prepareShell()
  try {
    saved=await withTimeout(readSaved(),9000,'Не удалось открыть локальные файлы.')
    if (saved) {
      bundle=saved
      if (navigator.serviceWorker?.controller) {
        try { await checkShell(); readyOffline=true } catch { readyOffline=false }
      }
      preview()
    }
  } catch(e) { status(errText(e)) }
  sync(launchKey)
  const good=await offline
  if (good && saved && !readyOffline && !station && !job) { readyOffline=true; preview() }
  if (!good && !station && !job) {
    readyOffline=false
    if (saved) preview()
    status('Офлайн-пульт не подтверждён. Откройте ссылку в обычном Safari или Chrome и повторите проверку.')
  }
}
async function download(p) {
  if (job || station || !p) return
  closeSheet()
  status()
  const ctl = job = new AbortController()
  hold(true)
  try { navigator.storage?.persist?.().catch(()=>{}) } catch { /* Optional. The file checks below are mandatory. */ }
  $('controls').innerHTML='<div class="install"><div class="split"><b id="loadTitle">Готовим звук</b><span id="loadPercent" class="time">0%</span></div>'+
    '<progress max="100" value="0" id="bar" aria-label="Загрузка записей"></progress><span class="meta" id="loadStep">Оставьте пульт открытым</span></div>'+
    '<button class="plain" id="stopLoad">Приостановить</button>'
  $('tools').replaceChildren()
  $('stopLoad').onclick=()=>ctl.abort()
  const disabled=[$('order'),$('with'),$('without'),...$('routes').children]
  disabled.forEach(b=>b.disabled=true)
  try {
    const fresh=await installProgram(p,x=>{
      const percent=Math.floor(x.now/x.total*100)
      $('loadTitle').textContent=x.state+' · '+x.i+' из '+x.all
      $('loadPercent').textContent=percent+'%'
      $('bar').value=percent
      $('loadStep').textContent=x.track.title+' · '+mb(x.now)+' из '+mb(x.total)
    },ctl.signal,async()=>{
      $('loadTitle').textContent='Проверяем офлайн-режим'
      if(!await prepareShell() && !await prepareShell(true)) throw new Error('Проверьте подключение к сети и повторите проверку пульта.')
      await checkShell()
    })
    saved=bundle=fresh
    readyOffline=true
    notice('Записи проверены и сохранены')
  } catch(e) {
    status(errText(e))
    if (e.denied) { needsKey=true; askKey() }
    if (saved?.version === p.version && !ctl.signal.aborted) {
      try { readyOffline=!!(await readSaved()) && await prepareShell() } catch { readyOffline=false }
    }
  } finally {
    hold(false)
    job=null
    disabled.forEach(b=>b.disabled=false)
    preview()
  }
}

// The operator sees only actionable controls. Scene selection, seeking and
// changing route are separate, explicit operations.
let lastSaved = 0, lastName = '', liveLoop, lastTime = 0, guardTime = 0, lastButton = 0
function checkpoint(force = false) {
  const m=station
  if (!m || !m.ready || m.busy || (!m.played && !m.done && !m.cueDone)) return
  const now=Date.now()
  if (!force && (!m.audible || now - lastSaved < 2600)) return
  lastSaved=now
  if (m.done && !m.list[m.index+1] && !m.cue) savePref('position',null)
  else savePref('position',{version:bundle.version,route:rId,tents,id:m.current.id,time:m.at,done:m.done,
    cueDone:m.cueDone, full:m.full, auto:m.auto,
    pausedCue:m.cue?{at:m.cueAt,bed:m.cue.withBed}:null})
}
function playAlert(e) { status(typeof e==='string'?e:errText(e),true) }
function outline(f) {
  const bars=[]
  let high=1
  for (let i=0;i<88;i++) {
    const peaks=f.peaks.slice(Math.floor(i*f.peaks.length/88),Math.floor((i+1)*f.peaks.length/88))
    const n=Math.max(0,...peaks)
    bars.push(n)
    high=Math.max(high,n)
  }
  let d=''
  for(const [i,v] of bars.entries()){
    const y=1+Math.round(30*(v/high)**1.15)
    d+='M'+(i*4+2)+' '+(34-y)+'v'+(2*y)
  }
  $('envelope').setAttribute('d',d)
  $('mark').setAttribute('d',f.tail?'M'+(352*f.tail/f.duration)+' 0v68':'')
}
function liveTime() {
  const m=station
  if (!m || m.closed) return
  const f=m.current
  const t=m.busy ? 0 : Math.min(f.duration,m.at)
  if (sheet.open && $('seek') && $('seekSet')?.hidden && document.activeElement !== $('seek')) {
    $('seek').value=t
    setText($('atTime'),clock(t))
  }
  const x=Math.min(352,t/f.duration*352).toFixed(2)
  $('playedWidth').setAttribute('width',x)
  $('pointer').setAttribute('transform','translate('+x+' 0)')
  setText($('currentTime'), clock(m.done?Math.ceil(f.duration):t))
  setText($('remaining'),clock(m.done?0:Math.max(0,Math.ceil(f.duration)-Math.floor(t))))
  let sentence, ending=f.tail && t>=f.tail
  const note=stageNote(f,t,m.cueDone)
  const advice=$('explain')
  setText(advice,note.text)
  if(advice.hidden === !!note.text) show(advice,!!note.text)
  if (m.done) sentence=m.list[m.index+1]?'Ждём перехода':'Прогулка завершена'
  else if (note.seconds) sentence='До голоса '+clock(note.seconds)
  else if (t<f.first-.2) sentence='До голоса '+clock(Math.ceil(f.first-t))
  else if (ending && f.auto && m.auto && m.list[m.index+1]?.id === f.auto)
    sentence='До голоса '+clock(Math.ceil(f.duration-t+m.list[m.index+1].first))
  else if (ending) sentence=f.cue?'Музыка для реплики':'Музыка'
  else if (f.tail) sentence='До конца речи '+clock(Math.ceil(f.tail-t))
  else sentence='Сцена '+f.id
  setText($('timelineText'),sentence)
  if (m.cue && $('cueTime')) setText($('cueTime'),clock(Math.ceil(m.cue.buffer.duration-m.cueAt)))
  if (m.playing && m.auto && f.auto && f.duration - t <= 8) {
    setText($('after'),'Автопереход через '+clock(Math.ceil(f.duration - t)))
  }
  if (m.playing && !m.starting && !m.busy) {
    if (t !== lastTime) { lastTime=t; guardTime=Date.now() }
    else if (guardTime && !m.now.a.seeking && Date.now()-guardTime>6500) {
      m.pause()
      playAlert('Звук прервался. Проверьте передатчик и нажмите «Продолжить».')
    }
  } else { lastTime=t;guardTime=Date.now() }
  checkpoint()
}
function renderDesk(m) {
  if (!m || m!==station || m.closed) return
  const f=m.current, next=m.list[m.index+1], arm=!!m.cue, running=m.audible || m.starting
  if (f.id !== lastName) {
    lastName=f.id
    status('',true)
    $('strip').innerHTML=m.list.map((_,j)=>'<span class="'+(j===m.index?'current':j<m.index?'seen':'')+'"></span>').join('')
    $('sceneNumber').textContent='Сцена '+f.id+' · '+(m.index+1)+' из '+m.list.length
    $('name').textContent=f.title
    $('length').textContent='/ '+clock(Math.ceil(f.duration))
    outline(f)
    if (sheet.open && $('mixPane')) closeSheet()
    if (sheet.open && $('sceneList')) order(true)
  }
  const mode=m.busy?'Подготовка':m.starting?'Запуск':m.fading?'Переход':m.cue?.node?'Реплика':m.playing?'Идёт звук':m.done?'Конец сцены':m.played?'Пауза':'К старту'
  $('mode').classList.toggle('on',m.audible)
  $('mode').innerHTML='<i class="dot"></i>'+mode
  const speak=$('speak')
  show(speak,!!f.cue)
  if(f.cue){
    const voice=track(bundle,f.cue)
    speak.disabled=(!m.buffer && !m.cueFailed)||m.fading||m.busy||m.starting||!m.ready
    speak.classList.toggle('active',arm)
    const text=arm?'Остановить реплику':m.cueFailed?'Повторить загрузку':m.cueDone?'Повторить реплику':'Реплика'
    speak.innerHTML=icon(arm?'stop':'cue')+'<span><small>'+text+'</small>'+clean(voice.title)+'</span><b class="time" id="cueTime">'+clock(Math.ceil(voice.duration))+'</b>'
  }
  const toggle=$('toggle')
  toggle.disabled=m.busy || !!m.restoring
  const label=running?'Пауза':m.restoring?'Секунду':!m.ready?'Загрузить':m.done&&!arm?'Заново':m.played||arm?'Продолжить':'Старт'
  toggle.innerHTML=icon(running?'pause':!m.ready||m.done&&!arm?'retry':'play')+'<span>'+label+'</span>'
  const forward=$('forward')
  forward.disabled=m.busy||m.fading||arm||m.starting||!m.ready
  const labelNext=m.fading?'Переход…':next?'Дальше':'Завершить'
  forward.innerHTML='<span>'+labelNext+'<small>'+clean(m.fading?f.title:next ? next.id+' · '+next.title:'Вернуться к маршрутам')+'</small></span>'+icon(m.fading?'cue':next?'next':'check')
  $('adjust').disabled=m.busy||m.fading||m.starting||!m.ready
  $('openRoute').disabled=m.busy||m.fading||m.starting
  const info=$('after')
  if (m.cue) info.textContent=m.cue.node?(m.cue.withBed?'Реплика поверх музыки':'Реплика без музыки'):'Реплика на паузе'
  else if (m.fading) info.textContent='Музыка плавно меняется'
  else if (next && m.auto && f.auto) info.textContent='Автопереход в конце сцены'
  else if (next) {
    const intro=entry(next,m.full||!!f.auto)
    const delay=next.first-intro
    info.textContent='Вручную · '+(delay<.7?'следующий голос сразу':intro===0?'вступление целиком':'голос через '+delay.toLocaleString('ru-RU',{maximumFractionDigits:1})+' с')
  } else info.textContent=m.done?'Спасибо за прогулку!':'Последняя сцена · дайте музыке доиграть'
  if (!running) checkpoint(true)
  liveTime()
}
function openDesk(mark=null, pick=null) {
  if (!saved || !readyOffline || station || job) return
  bundle=saved
  status('',true)
  status()
  if(mark) { rId=mark.route; tents=mark.tents }
  savePref('route',rId); savePref('tents',tents)
  const list=listFor()
  try {
    station=new SoundDesk(bundle,list,{change:renderDesk,warn:playAlert})
    const m=station
    if (mark) { m.full=!!mark.full; m.auto=mark.auto!==false }
    hold(true)
    lastName=''
    lastSaved=0
    guardTime=Date.now()
    show($('setup'),false); show($('brand'),false)
    show($('live'),true); show($('openRoute'),true)
    $('headRouteText').textContent=selection().title+' · '+(tents?'шатры':'без шатров')
    window.scrollTo(0,0)
    liveLoop=setInterval(liveTime,130)
    const i=mark?.index ?? pick ?? 0
    m.select(i,mark?.time??null,{done:!!mark?.done,cueDone:!!mark?.cueDone,pausedCue:mark?.pausedCue, full:i===0 || !!list[i].keepIntro})
    if (mark) notice('Позиция восстановлена')
  } catch(e) { if(station) leave(); status(errText(e)) }
}
function leave(finished=false) {
  if (!station) return
  closeSheet()
  checkpoint(true)
  clearInterval(liveLoop)
  const m=station
  station=null
  m.close()
  hold(false)
  if (finished) savePref('position',null)
  show($('live'),false);show($('openRoute'),false);show($('setup'),true);show($('brand'),true)
  window.scrollTo(0,0)
  preview()
  if (finished) notice('Прогулка завершена')
}
function requestExit() {
  if (!station) return
  if (!station.audible && !station.starting) { leave(); return }
  question('Выйти из пульта?', 'Звук остановится. Позиция сохранится на этом телефоне.', 'Остановить и выйти',()=>leave())
}
function order(live) {
  const m=station
  const sequence = live ? m.list : listFor()
  const allowed=!!saved && readyOffline
  panel(selection().title,
    '<p class="meta">'+(tents?'С шатрами':'Без шатров')+' · '+clean(selection().note)+' · '+clean(bundle.release)+'</p>'+
    '<div id="sceneList">'+sequence.map((f,i)=>{
      const insert=track(bundle,f.cue)
      const extra=insert?'Реплика «'+insert.title+'»':f.auto?'Переход к '+f.auto:''
      const tag=allowed?'button':'div'
      return '<'+tag+' class="row '+(live && m.index===i?'current':'')+'" data-index="'+i+'"><span class="badge">'+clean(f.id)+'</span><span>'+clean(f.title)+
        (extra?'<small>'+clean(extra)+'</small>':'')+'</span><span class="time">'+clock(Math.ceil(f.duration))+'</span></'+tag+'>'
    }).join('')+'</div>'+
    (allowed?'<p class="meta">Выберите сцену. Звук начнётся только после нажатия «Старт».</p>':'')+
    (live?'<button id="out" class="cta secondary">'+icon('back')+' К маршрутам</button>':'')+
    '<button class="plain" id="backToDesk">'+(live?'Вернуться к пульту':'К выбору маршрута')+'</button>')
  for (const button of $('sceneList').querySelectorAll('button')) button.onclick=()=>{
    const i=Number(button.dataset.index)
    if (!live) {
      const act=()=>{closeSheet();openDesk(null,i)}
      if (markFor()) question('Открыть сцену '+sequence[i].id+'?', 'При запуске звука будет сохранена новая позиция.', 'Открыть',act)
      else act()
    } else if (m.index===i) closeSheet()
    else question('Перейти к '+sequence[i].id+'?', 'Текущий звук остановится. «'+sequence[i].title+'» откроется на паузе.',
      'Перейти',()=>{if(station===m){m.full=false;m.select(i,null,{full:i===0})}})
  }
  $('backToDesk').onclick=closeSheet
  if(live) $('out').onclick=requestExit
}
$('openRoute').onclick=()=>order(true)

const toggleRow = (id, label, note, on) => '<button id="'+id+'" class="controlrow" aria-pressed="'+on+'"><span>'+clean(label)+'<small>'+clean(note)+'</small></span><i class="switch" aria-hidden="true"></i></button>'
function adjust() {
  const m=station
  if (!m || m.fading || m.busy || m.starting) return
  const f=m.current, next=m.list[m.index+1], haveCue=!!m.cue
  const pos=Math.min(m.at, f.duration-.08)
  panel('Управление',
    '<div id="mixPane">'+
    '<div class="split"><b>'+clean(f.id)+' · '+clean(f.title)+'</b><span class="time" id="atTime">'+clock(pos)+'</span></div>'+
    (haveCue?'<p class="meta">Пока звучит реплика, перемотка недоступна.</p>':
    '<input aria-label="Новая позиция" class="range" type="range" id="seek" min="0" max="'+(f.duration-.08)+'" step=".1" value="'+pos+'">'+
    '<div class="choices3"><button id="again">Сначала</button><button id="minus">−5 с</button><button id="plus">+5 с</button></div>'+
    '<div id="seekSet" hidden><button id="applySeek" style="margin-top:12px" class="cta primary">Перейти</button></div>')+'</div>'+
    (next && next.first>2.6 && entry(next)>0 && !next.keepIntro && !f.auto ?
      toggleRow('longIntro','Всё вступление в '+next.id,'До голоса '+next.first.toLocaleString('ru-RU')+' с вместо '+(next.first-entry(next)).toLocaleString('ru-RU')+' с. Только для следующего перехода.',m.full):'')+
    (f.auto?toggleRow('auto','Автопереход к '+f.auto,'В конце этой сцены. Полное вступление сохранится.',m.auto):'')+
    '<button id="scenes" class="cta secondary">'+icon('list')+' Выбор сцены</button>'+
    '<button id="out" class="plain">'+icon('back')+' К маршрутам</button>')
  if (!haveCue) {
    const slider=$('seek')
    const changed=()=>{
      const label=clock(+slider.value)
      $('atTime').textContent=label
      $('applySeek').textContent='Перейти к '+label
      show($('seekSet'),true)
    }
    slider.oninput=changed
    for (const [id,delta] of [['minus',-5],['plus',5],['again',0]]) $(id).onclick=()=>{
      slider.value=delta ? (+slider.value+delta) : 0
      changed()
    }
    $('applySeek').onclick=()=>{const n=+slider.value;closeSheet()
      if (station===m && m.current===f && m.seek(n)) checkpoint(true)
    }
  }
  if($('longIntro')) $('longIntro').onclick=()=>{m.setFull(!m.full);pressed($('longIntro'),m.full);checkpoint(true)}
  if($('auto')) $('auto').onclick=()=>{m.auto=!m.auto; pressed($('auto'),m.auto);renderDesk(m);checkpoint(true)}
  $('scenes').onclick=()=>order(true)
  $('out').onclick=requestExit
}
$('adjust').onclick=adjust
$('toggle').onclick=()=>{
  const m=station
  if (!m || m.busy || m.restoring) return
  status('',true)
  if (!m.ready) m.select(m.index)
  else if (m.audible || m.starting) m.pause()
  else if (m.done && !m.cue) question('Снова запустить сцену '+m.current.id+'?',m.current.title,'Запустить',()=>{
    if(station===m) {m.cueDone=false;m.seek(0);m.play()}
  })
  else m.play()
}
$('forward').onclick=()=>{
  const m=station
  if(!m||m.busy||m.fading||m.starting||m.cue||Date.now()-lastButton<1100) return
  lastButton=Date.now()
  const f=m.current, next=m.list[m.index+1]
  status('',true)
  if (!next) {
    if(m.done) { leave(true);return }
    question('Завершить прогулку?', 'Звук остановится, сохранённая позиция сбросится.', 'Завершить',()=>leave(true))
    return
  }
  const go=()=>{ if(station===m && m.current===f) m.advance() }
  const early=!m.done && m.at < (f.tail??f.first)-.05
  if (early || (!m.done && f.auto && m.auto) || f.id==='10' && !m.cueDone) {
    const body=early ? 'Основной текст ещё не закончился. Если группа готова, можно перейти сейчас.' :
      f.auto?'До Колумба ещё есть время. Можно дождаться автоматического перехода.':'Реплика «Заходим внутрь» ещё не звучала. Начать финал без неё?'
    question('Перейти к '+next.id+'?',body,'Да, перейти',go)
  } else go()
}
$('speak').onclick=()=>{
  const m=station
  if (!m||!m.current.cue||m.fading||m.starting||m.busy) return
  const f=m.current
  status('',true)
  if (m.cueFailed) { m.prepare(); return }
  if (m.cue) { m.stopCue(); return }
  const act=()=>{ if(station===m && m.current===f) m.insert() }
  if (m.cueDone || !m.done && m.at < f.tail-.05)
    question(m.cueDone?'Повторить реплику?':'Запустить раньше?',m.cueDone?'Группа уже слышала эту запись.':'Сейчас реплика может наложиться на основной голос.','Включить реплику',act)
  else act()
}
// A short, optional check on the actual transmitter. Same two media decks
// and cue mixer as on the walk, without reading or writing its checkpoint.
async function tryButtons() {
  if (!readyOffline || job || tester || station) return
  const a=track(saved,'09'), b=track(saved,'10')
  if (!a?.cue || !b || !(a.duration>a.tail+20)) return
  let m, poll, guard, following=false, seen=false, before=false
  const finish=()=>{
    clearTimeout(guard)
    clearInterval(poll)
    if (tester===m) { m.close(); tester=null; hold(false) }
  }
  const result=(text)=>{
    if (m && tester!==m) return
    finish()
    panel('Проба кнопок','<p>'+clean(text)+'</p>'+
      '<p class="meta">Позиция прогулки не изменилась. Если звук пропадал, проверьте вывод на передатчик. Держите под рукой обычные записи.</p>'+
      '<button id="doneTrial" class="cta primary">К маршрутам</button>'+
      '<button id="repeatTrial" class="cta secondary">'+icon('retry')+' Повторить пробу</button>')
    $('doneTrial').onclick=closeSheet
    $('repeatTrial').onclick=()=>{closeSheet();tryButtons()}
  }
  const step=()=>{
    if (!m || tester!==m) return
    const action=$('trialAction'), msg=$('trialMessage')
    if (!action || !msg) return
    if (m.done || m.cueFailed) { result('Не удалось закончить пробу. Запустите её ещё раз.'); return }
    const speaking=!!m.cue
    action.disabled=!m.playing || m.starting || m.fading || speaking || following || !m.buffer
    if (m.current===b) {
      msg.textContent='Слышно начало сцены 10? Через несколько секунд звук остановится.'
      action.textContent='Идёт сцена 10'
      return
    }
    if (m.cueDone) {
      msg.textContent='Музыка вернулась? Нажмите «Дальше» для плавного перехода в сцену 10.'
      action.className='cta primary'
      action.innerHTML='Дальше '+icon('next')
    } else if (speaking) {
      msg.textContent='Слушайте, как фон становится тише под голосом и возвращается.'
      action.textContent='Звучит реплика'
    }
  }
  try {
    m=tester=new SoundDesk(saved,[a,b],{warn:result,change:step})
    hold(true)
    panel('Проба кнопок',
      '<p id="trialMessage">Сейчас играет музыка из сцены 09. Нажмите «Возвращаемся», чтобы проверить голос поверх музыки.</p>'+
      '<button id="trialAction" class="cta cue" disabled>'+icon('cue')+'<span><small>Реплика</small>Возвращаемся</span></button>'+
      '<button class="plain" id="trialStop">'+icon('stop')+' Остановить пробу</button>',finish)
    $('trialStop').onclick=closeSheet
    $('trialAction').onclick=()=>{
      if (tester!==m || following || !m.playing || m.cue) return
      if (m.cueDone) { following=true; m.advance() }
      else m.insert()
    }
    guard=setTimeout(()=>result('Проба остановлена через минуту.'),60000)
    const start=Math.min(a.tail+4,a.duration-20)
    await m.select(0,start)
    if (tester!==m) return
    await m.play()
    if (tester!==m) return
    poll=setInterval(()=>{
      const signal=m.signal>.001
      if (m.current===a && !m.cue && signal) before=true
      if (m.current===b && m.at>1.3 && signal) seen=true
      if (m.current===b && m.at>=5.5)
        result(before && seen ? 'Проба завершена. Если в наушниках были слышны музыка, реплика и начало сцены 10, можно готовиться к выходу.' :
          'В одной из сцен пульт не обнаружил сигнал. Проверьте звук перед выходом.')
    },80)
  } catch(e) { result(errText(e)) }
}
async function testAudio() {
  if (!readyOffline || job || tester || station) return
  let m, timer, interval, seen=false
  const finish=()=>{
    clearInterval(interval); clearTimeout(timer)
    if (tester===m && m) {m.close();tester=null;hold(false)}
  }
  const result=(text)=>{
    if (m && tester!==m) return
    finish()
    panel('Проверка звука','<p>'+clean(text)+'</p><p class="meta">Если в наушниках тихо, проверьте громкость телефона, подключение Bluetooth, передатчик и канал группы.</p>'+
      (seen?'<button class="cta primary" id="trial">Проверить реплику и переход '+icon('next')+'</button>':'')+
      '<button class="cta secondary" id="heard">Готово</button><button class="plain" id="retest">'+icon('retry')+' Повторить</button>')
    if ($('trial')) $('trial').onclick=()=>{closeSheet();tryButtons()}
    $('heard').onclick=closeSheet
    $('retest').onclick=()=>{closeSheet();testAudio()}
  }
  try {
    const clip=track(saved,'05') || listFor()[0]
    m=tester=new SoundDesk(saved,[clip],{warn:e=>result(e)})
    hold(true)
    panel('Проверка звука','<p>Слушайте в наушниках группы. Сейчас прозвучит несколько секунд записи.</p>'+
      '<progress aria-label="Уровень сигнала" id="meter" max="1" value="0"></progress>'+
      '<button class="cta contrast" id="testStop">'+icon('stop')+' Остановить</button>',finish)
    $('testStop').onclick=closeSheet
    await m.select(0,Math.max(0,clip.first-.45))
    if(tester!==m) return
    await m.play()
    if(tester!==m) return
    interval=setInterval(()=>{
      const peak=m.signal
      if (peak>.001) seen=true
      if($('meter')) $('meter').value=Math.min(1, Math.sqrt(peak)*1.3)
    },65)
    timer=setTimeout(()=>{
      if(tester!==m) return
      result(seen ? 'Запись проиграна. Убедитесь, что в наушниках группы слышны и голос, и музыка.' :
        'Сигнал не обнаружен. Откройте пульт в обычном браузере и повторите проверку.')
    },5500)
  } catch(e) {result(errText(e))}
}
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) {
    if (tester) closeSheet()
    checkpoint(true)
  } else if (keeping) {
    hold(true)
    if (station?.audible && (station.ctx.state!=='running' || station.playing && station.now.a.paused))
      station.interrupted(station.now)
  }
})
window.addEventListener('pagehide',()=>{
  if (tester) closeSheet()
  if (station) { station.pause();checkpoint(true) }
})
window.addEventListener('hashchange',()=>{
  const key=fromKey()
  if (key && !station && !job) sync(key,true)
})
window.addEventListener('online',()=>{ if (!station && !job) sync(launchKey) })
window.addEventListener('offline',()=>{ if (!station && !job && saved) preview() })
boot().catch(e=>{askKey();status(errText(e))})
