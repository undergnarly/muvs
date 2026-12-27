import {ScreenGuard,ScreenTrial} from './screen.js?b=13'
import {clock, totalBytes, mb, route, track, entry, restore, stageNote, comingUp, positionKey, carryPositions, archiveQuery, soundCheckClip} from './program.js?b=13'
import {audioUrl,checkRecording,getPref,savePref,storedKeys,readSaved,extractKey,fetchProgram,installProgram,shell,checkShell,withTimeout,uiBuild} from './storage.js?b=13'
import {SoundDesk} from './engine.js?b=13'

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
let toastTimer, dialogCleanup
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
const screenLabels = { idle:'Экран', hidden:'Пульт свёрнут', pending:'Проверяем экран', held:'Экран не гаснет', denied:'Проверьте блокировку', unsupported:'Не гасите экран' }
const screenGuard = new ScreenGuard(state=>{
  for (const el of [$('screenState'),$('testHold')]) {
    if (!el) continue
    el.dataset.screen=state
    el.textContent=screenLabels[state]
    if (el.id==='screenState') el.setAttribute('aria-label',screenLabels[state]+'. Настройки и помощь')
  }
  if (station && ['denied','unsupported'].includes(state) && !warnedScreen) {
    warnedScreen=true
    notice('Автоблокировка возможна. Проверьте настройку экрана.')
  }
})
let warnedScreen=false, screenTrial=null
const hold = value => screenGuard.hold(value)
function screenHelp() {
  const locked=screenGuard.state==='held'
  panel('Экран во время прогулки',
    '<p>'+(locked?'Телефон разрешил пульту удерживать экран включённым.':'Телефон пока не разрешил удерживать экран включённым. Увеличьте время до автоблокировки в настройках экрана.')+'</p>'+
    '<p>Держите пульт открытым. Экономия заряда, звонок или блокировка кнопкой могут прервать звук.</p>'+
    '<p>Если звук остановился, нажмите «Продолжить». Если пульт открылся заново, нажмите «Вернуться» под обложкой, затем «Продолжить».</p>'+
    '<button id="backScreen" class="cta primary">'+(locked?'К пульту':'Проверить ещё раз')+'</button>')
  $('backScreen').onclick=()=>{closeSheet();screenGuard.refresh()}
}
$('screenState').onclick=screenHelp
// System pause/play only controls the current desk. Do not skip scenes
// or reset a finished scene on an accidental Bluetooth button press.
function mediaState(m) {
  const session=navigator.mediaSession
  if (!session) return
  try {
    session.playbackState=!m?'none':m.audible?'playing':'paused'
    if (m && window.MediaMetadata && session.metadata?.title!==m.current.title)
      session.metadata=new MediaMetadata({title:m.current.title,album:'Секретный ингредиент'})
    if (!m) session.metadata=null
    session.setActionHandler('pause',m?()=>{if (!sheet.open || !$('spare')) m.pause()}:null)
    session.setActionHandler('play',m?()=>{
      if (station!==m || $('spare') || !m.ready || m.busy || m.starting || m.audible || m.done && !m.cue) return
      screenGuard.refresh()
      m.play()
    }:null)
  } catch { /* The visible transport remains available. */ }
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
  const href='/api/work/conductor/backup/'+bundle.version+'/'+encodeURIComponent(walk.id)+'/'+(tents?'tents':'open')+'.zip'+
    archiveQuery(bundle,walk,door)
  return '<h3>Запасные файлы</h3><p>'+clean(walk.title)+' · '+(walk.entrances?clean(track(bundle,door).title)+' · ':'')+(tents?'с шатрами':'без шатров')+' · финал '+clean(list.at(-1).id)+'</p>'+
    '<a href="'+href+'" download>Скачать маршрут · ZIP, около '+mb(totalBytes({files}))+'</a>'+
    '<p class="meta">Для второго телефона. Распакуйте архив до выхода. Внутри полные записи, реплики и порядок ручного запуска.</p>'
}
// The reserve uses the phone's native media controls, outside Web Audio.
// Only one local URL is held at a time. No server or network is required.
function sparePlayer(id) {
  if (!saved || job || tester) return
  const m=station
  if (m) { m.pause(); checkpoint(true) }
  const seq=listFor().flatMap(x=>x.cue?[x,track(saved,x.cue)]:[x])
  let url='', generation=0, player, dirty=false
  const reset=()=>{
    ++generation
    if (player) {player.pause(); player.removeAttribute('src'); player.load()}
    if (url) {URL.revokeObjectURL(url);url=''}
  }
  panel('Запасной проигрыватель',
    '<p>Полные записи на телефоне. Выберите файл и нажмите ▶. Реплики здесь играют отдельно. Переходы и громкость — вручную.</p>'+
    '<select id="sparePick" aria-label="Запись">'+seq.map(f=>'<option value="'+clean(f.id)+'">'+clean(f.id)+' · '+(f.insert?'Реплика · ':'')+clean(f.title)+'</option>').join('')+'</select>'+
    '<audio id="spare" controls playsinline preload="metadata"></audio><p class="meta" role="status" id="spareStatus"></p>'+
    '<a class="spareLink" id="spareFile" hidden>Сохранить MP3</a>'+
    '<button id="spareEnd" class="cta secondary">'+(m?'Вернуться к пульту':'К настройкам')+'</button>',reset)
  player=$('spare')
  const select=$('sparePick'), link=$('spareFile'), hint=$('spareStatus')
  if (seq.some(f=>f.id===id)) select.value=id
  const start=async()=>{
    reset()
    const f=track(saved,select.value), ticket=generation
    hint.textContent='Открываем запись…'
    show(link,false)
    link.removeAttribute('href')
    try {
      const u=await audioUrl(f)
      if (ticket!==generation) {URL.revokeObjectURL(u);return}
      url=u
      player.onloadedmetadata=()=>{
        if (ticket!==generation) return
        if (!dirty && f===m?.current && !m.done && m.at>0) player.currentTime=m.at
        hint.textContent='Сохранённая позиция прогулки не изменится.'
      }
      player.onerror=()=>{if(ticket===generation && player.hasAttribute('src')) hint.textContent='Сохраните MP3 и откройте его в «Файлах».'}
      player.src=u
      link.href=u
      link.download=f.id+' · '+f.title+'.mp3'
      link.textContent='Сохранить MP3 · '+mb(f.bytes)
      show(link,true)
    } catch(e) { if(ticket===generation) hint.textContent=errText(e) }
  }
  select.onchange=()=>{dirty=true;start()}
  $('spareEnd').onclick=closeSheet
  start()
}
$('fallback').onclick=()=>sparePlayer(station?.current?.id)
function help() {
  panel('Как вести прогулку',
    '<h3>Тема экрана</h3><div class="segments" role="group" aria-label="Тема">'+
    Object.keys(labels).map(k=>'<button id="theme-'+k+'" aria-pressed="'+(k===themeName())+'">'+(k==='auto'?'Авто':labels[k])+'</button>').join('')+'</div>'+
    '<p class="meta">В режиме «Авто» тема меняется вместе с телефоном.</p>'+
    '<h3>1. Сначала ярлык</h3><p>На iPhone откройте ссылку в Safari. Нажмите «Поделиться», затем «На экран „Домой“». Если есть переключатель «Открывать как веб-приложение», включите его. Откройте «Проводник» с экрана телефона.</p>'+
    '<p class="meta">Если появится запрос доступа, скопируйте ссылку из чата и вставьте её в пульт. При работе без ярлыка возвращайтесь в тот же браузер.</p>'+
    '<h3>2. До выхода</h3><p>По Wi-Fi загрузите звук. Дождитесь отметки «Готово без сети». Выключите Wi-Fi и мобильные данные, оставив Bluetooth. Откройте пульт заново и подключите передатчик. Наденьте наушники группы. Нажмите «Проверить звук», затем «Проверить реплику и переход». Эта проба не сдвинет место прогулки.</p>'+
    '<p class="meta"><b>Видите «Звук сохранён»?</b> Сцены уже можно слушать в этом окне. С интернетом нажмите «Проверить офлайн». Если вы в Telegram, добавьте ярлык через Safari. В отдельном ярлыке записи может потребоваться загрузить один раз.</p>'+
    '<p>Выберите маршрут и финал. На пути через Бюро укажите, спрятана ли шкатулка. Рыжая кнопка с галочкой показывает ваш выбор. У каждого варианта своя сохранённая позиция.</p>'+
    '<p>Сверьте порядок сцен. Отключите лишние уведомления. Нажмите «Проверить экран». Во время прогулки держите пульт открытым. Если защита от сна недоступна, увеличьте время до автоблокировки. После звонка проверьте наушники и нажмите «Продолжить».</p>'+
    '<h3>3. В пути</h3><p>«Старт» запускает сцену. На следующей точке нажмите «Дальше». Музыка сменится плавно. Чтобы сохранить весь проигрыш, откройте «Управление» до перехода. В остальных случаях голос вступит вскоре после нажатия.</p>'+
    '<p>Во время заданий под звуковой волной видно, когда снова зазвучит голос. У ёлки дайте записи доиграть. Колумб по умолчанию начнётся сам. В других сценах по окончании музыки пульт ждёт вас.</p>'+
    '<p><b>Голос поверх музыки.</b> Не ставьте музыку на паузу. Нажмите зелёную кнопку, когда придёт время для реплики. Фон станет тише и вернётся сам. На паузе и после конца музыки голос звучит отдельно.</p>'+
    (selection()?.id==='museum'&&track(bundle,'4Б')?.cue?'<p>В музее по знаку группы нажмите «Нашли?!» на фоне музыки. Сами достаньте шкатулку и откройте её. Реплика содержит паузу для записок и приглашение выйти во двор.</p>':'')+
    (selection()?.entrances?'<p>В коридорах нажмите 3.2 на стеклянном переходе. В Главной конторе нажмите 4.4, когда все закончат писать. Пролог для сбора гостей можно пропустить.</p>':selection()?.opening?'<p>Ведите группу из коридоров в музей. Письмо уже есть в финале. На него отведено 90 секунд.</p>':'')+
    '<p>После миссии в 09 включите «Возвращение», если группа раздавала конфеты. В 10 у двери нажмите «Заходим внутрь».</p>'+
    '<h3>Если звук прервался</h3><p>Проверьте наушники и нажмите «Продолжить». После перезапуска выберите прежний маршрут, вход и финал. Под обложкой нажмите «Вернуться» с номером сцены и временем. Сначала откроется пауза.</p>'+
    '<p>Для перемотки ведите пальцем по волне и отпустите. В «Управлении» есть шаг 10 секунд и запасной проигрыватель. Сменить сцену можно через название маршрута вверху.</p>'+
    (saved ? '<p class="meta">На телефоне · '+clean(saved.release)+' · пульт '+clean(uiBuild)+'</p>' : '')+
    '<p class="meta">Звук хранится на этом устройстве. Перед каждым выходом проверяйте, что все записи на месте. После очистки данных браузера их нужно загрузить заново.</p>'+
    (bundle && navOnline() && !station && !needsKey ? '<a href="/api/work/conductor/guide.pdf" target="_blank" rel="noopener noreferrer">Памятка для печати · PDF</a>':'')+
    (saved && !job?'<button class="cta secondary" id="spareHelp">Запасной проигрыватель · MP3</button>':'')+
    backupLink()+
    '<button class="cta secondary" id="ok">Понятно</button>')
  $('ok').onclick = closeSheet
  if ($('spareHelp')) $('spareHelp').onclick=()=>sparePlayer(station?.current?.id || '09')
  for (const [mode] of Object.entries(labels)) $('theme-'+mode).onclick=()=>{
    setTheme(mode)
    for (const key of Object.keys(labels)) pressed($('theme-'+key),mode===key)
  }
}
$('guide').onclick = help

let saved = null, available = null, readyOffline = false, needsKey = false, checking = false, bundle = null
let stored = new Set(), checkingOffline = false
let job = null, hasUpdate = null, station = null, tester = null, launchKey = ''
let rId = getPref('route',''), tents = getPref('tents',true) !== false
let door = getPref('door','4.1')
const selection = () => bundle?.routes.find(r=>r.id === rId) ?? bundle?.routes[0]
const listFor = () => route(bundle,selection().id,tents,door)
const marksFor = p => {
  const all = getPref('positions')
  if (all && typeof all === 'object') return all
  return carryPositions(p,p,[getPref('position')])
}
const slot = () => positionKey(bundle, rId, tents, door)
const markFor = () => {
  const key=slot()
  const mark=restore(bundle,marksFor(bundle)[key])
  return mark && positionKey(bundle,mark.route,mark.tents,mark.door)===key ? mark : null
}
function savePosition(mark) {
  const key = slot()
  if (!key) return
  // A paused older tab must not overwrite a newer view on pagehide.
  const signature = mark && JSON.stringify(mark)
  if (signature && priorCheckpoint === signature) return
  const all = marksFor(bundle)
  if (mark) all[key] = mark
  else delete all[key]
  if (savePref('positions',all)) priorCheckpoint=signature
  else if (!warnedSave) {
    warnedSave=true
    notice('Телефон не сохранил позицию. Запомните сцену и время.')
  }
}
function status(text = '', live = false) {
  const el = $(live ? 'liveStatus':'setupStatus')
  el.textContent = text
  show(el,!!text)
  if (live) show($('fallback'),!!text && !!saved)
}
function errText(e) {
  if (e?.name === 'UnknownError') return 'Не удалось открыть или сохранить запись. Проверьте свободное место и повторите.'
  if (e?.name === 'QuotaExceededError') return 'Мало памяти на телефоне. Освободите место и продолжите загрузку.'
  if (/[а-я]/i.test(e?.message)) return e.message
  return 'Нет связи с сервером. Проверьте Wi-Fi и повторите.'
}
function fromKey() {
  const key = extractKey(location.hash.slice(1))
  try { if (location.hash || phoneLink) history.replaceState(null,'',location.pathname) } catch { /* Embedded browser. */ }
  return key
}
function askKey() {
  show($('access'),true); show($('connecting'),false)
  show($('choose'),!!saved)
}
function preview() {
  if (!bundle) return
  const walk=selection()
  rId = walk.id
  if (walk.entrances && !walk.entrances.includes(door)) door=walk.entrances[0]
  const single=bundle.routes.length===1
  $('walkTitle').textContent=single?bundle.release:'Маршрут'
  show($('routes'),!single)
  show($('doors'),!!walk.entrances)
  pressed($('hideBox'),door===walk.entrances?.[0])
  pressed($('readyBox'),door===walk.entrances?.[1])
  show($('connecting'),false); show($('choose'),true)
  $('routes').innerHTML=bundle.routes.map((r,i)=>'<button class="choice" data-route="'+clean(r.id)+'" aria-pressed="'+(r.id===rId)+'">'+
    '<span class="split"><span class="over">Маршрут '+(i+1)+'</span><span class="radio">'+icon('check')+'</span></span>'+
    clean(r.title)+'<small>'+clean(r.note)+'</small></button>').join('')
  for (const el of $('routes').querySelectorAll('button')) el.onclick=()=>{
    if (job) return
    // Preserve the chosen ending when moving back and forth during a rehearsal.
    savePref('ending.'+rId,tents)
    rId=el.dataset.route
    tents=getPref('ending.'+rId,tents)!==false
    savePref('tents',tents)
    savePref('route',rId)
    preview()
  }
  pressed($('with'),tents)
  pressed($('without'),!tents)
  const list=listFor(), final=list.at(-1)
  $('orderInfo').textContent=walk.entrances ?
    'Вход '+door+' · финал '+final.id+' · 4 реплики поверх музыки' :
    'Финал '+final.id+' · '+(tents?'с шатрами':'без шатров')+' · '+(walk.opening ? list.filter(f=>f.cue).length+' реплики поверх музыки' : walk.note.toLowerCase())
  if (job) return
  const ready = !!(saved && saved.version === bundle.version)
  const update = !!(saved && available && saved.version !== available.version)
  const mark = ready && markFor()
  const advice=[]
  const resume=$('resume')
  show(resume,!!mark)
  resume.onclick=mark ? ()=>openDesk(mark) : null
  if (mark) {
    const sc=track(bundle,mark.id)
    const cue=mark.pausedCue && sc.cue ? track(bundle,sc.cue) : null
    const position=mark.done ? 'конец сцены' : clock(mark.time)
    setText($('resumeTitle'),'Вернуться к '+sc.id+' · '+position)
    setText($('resumeScene'),cue
      ? 'Реплика '+cue.id+' с '+clock(mark.pausedCue.at)+' · '+cue.title
      : walk.title+' · '+(mark.tents?'с шатрами':'без шатров')+' · '+sc.title)
  }
  if (!bundle.complete) advice.push('<p><b>'+clean(bundle.release)+'.</b> Первая сцена в этом комплекте — «'+clean(list[0].title)+'».</p>')
  if (!standalone && apple && (!saved || !readyOffline && !checkingOffline))
    advice.push('<button id="installHow">'+(saved?'Как добавить пульт на экран «Домой»':'Сначала добавьте пульт на экран «Домой» в Safari')+' '+icon('open')+'</button>')
  if (hasUpdate) advice.push('<button id="refreshUI">Обновить интерфейс '+icon('retry')+'</button>')
  if (needsKey && saved && navOnline()) advice.push('<button id="freshKey">Открыть ссылку для обновлений '+icon('open')+'</button>')
  $('advice').innerHTML=advice.join(''); show($('advice'),advice.length>0)
  if ($('installHow')) $('installHow').onclick=help
  if ($('refreshUI')) $('refreshUI').onclick=activateUpdate
  if ($('freshKey')) $('freshKey').onclick=()=>{ askKey(); $('key').focus() }
  const count=available || bundle
  const existing = new Set([...(saved?.files || []).map(f=>f.sha),...stored])
  const bytes = totalBytes({files:count.files.filter(f=>!existing.has(f.sha))})
  const partial = bytes>0 && bytes<totalBytes(count)
  const action = update ? 'Обновить программу' : !bytes ? 'Проверить сохранённый звук' :
    partial ? 'Продолжить загрузку' : 'Загрузить звук'
  const dl = '<button class="cta primary" id="download">'+icon('load')+action+(bytes?(update?' · до ':' · ')+mb(bytes):'')+'</button>'
  const controls=[]
  if (ready) {
    if (readyOffline) controls.push('<span class="ready">'+icon('check')+' Готово без сети · '+(single?bundle.files.length+' записей':'оба маршрута')+'</span>')
    else controls.push('<span class="notice" role="status"><b>Звук сохранён.</b> '+
      (checkingOffline ? 'Проверяем запуск без сети…' : 'Можно слушать. Пока не закрывайте пульт. Запуск без сети не подтверждён.'+
        (apple && !standalone?' Для офлайна откройте пульт с экрана «Домой».':''))+'</span>')
    if (update) {
      const title = !bytes && available.release !== saved.release
        ? 'Доступно обновление «'+clean(available.release)+'». Проверим записи на телефоне и загрузим только недостающее.'
        : available.release === saved.release ? 'Доступна новая версия программы.'
        : 'Можно загрузить «'+clean(available.release)+'». На телефоне пока «'+clean(saved.release)+'».'
      controls.push('<span class="notice">'+title+'</span>'+dl)
    }
    controls.push('<button class="cta '+(mark?'secondary':'primary')+'" id="launch">'+(mark?'Новый прогон':'Открыть пульт')+icon('next')+'</button>'+
      '<button class="cta secondary" id="checkAudio">'+icon('sound')+' Проверить звук</button>')
    if(walk.opening) controls.push('<button class="plain" id="prologue">'+icon('play')+' Пролог для сбора гостей</button>')
  } else {
    controls.push(dl + '<p class="meta">'+(partial?'Сохранённые записи проверим. Скачаем только недостающие.':'Все варианты сохранятся на телефоне.')+
      ' Держите пульт открытым до конца загрузки.</p>')
  }
  if (track(available || saved || bundle,'05'))
    controls.push('<button class="plain" id="screenCheck">Проверить экран</button>')
  $('controls').innerHTML=controls.join('')
  if ($('screenCheck')) $('screenCheck').onclick=checkPhone
  $('tools').innerHTML=(ready && !readyOffline && !checkingOffline ?
    '<button class="plain" id="repair">'+icon('retry')+' Проверить офлайн</button>':'')+'<button class="plain" id="sync" '+(checking?'disabled':'')+'>'+icon('retry')+(checking?'Сверяем…':'Проверить обновления')+'</button>'+
    (ready?'<button class="plain" id="preflight">'+icon('check')+' Сверить файлы</button>':'')
  if ($('repair')) $('repair').onclick=async()=>{
    const ok=await prepareShell(true)
    if (!station && !job && !tester && !ok)
      notice(apple && !standalone ? 'Откройте пульт с экрана «Домой»' : 'Подключитесь к Wi-Fi и повторите проверку')
  }
  if ($('download')) $('download').onclick=()=>{
    if (update) {
      const marks = carryPositions(saved,saved,marksFor(saved))
      const kept = carryPositions(saved,count,marks)
      const lost = Object.entries(marks).filter(([key])=>!kept[key]).map(([,m])=>m.id+' · '+clock(m.time))
      if (lost.length) {
        const message = (lost.length===1 ? 'После загрузки сбросится позиция ' : 'После загрузки сбросятся позиции ') +
          [...new Set(lost)].join(', ') + '. Если прогулка идёт, обновите записи после неё.'
        return question('Обновить записи?', message, 'Обновить сейчас', ()=>download(count))
      }
    }
    download(count)
  }
  if ($('checkAudio')) $('checkAudio').onclick=testAudio
  if ($('launch')) $('launch').onclick=()=> mark ?
    question('Начать сначала?', 'Позиция в этом варианте прогулки сменится при запуске звука или перемотке.', 'Открыть первую сцену',()=>openDesk()) :
    openDesk()
  if ($('prologue')) $('prologue').onclick=()=>mark?
    question('Открыть пролог?', 'Запуск пролога заменит сохранённую позицию.', 'Открыть пролог',()=>openDesk(null,0)) : openDesk(null,0)
  $('sync').onclick=()=>sync('',true)
  if ($('preflight')) $('preflight').onclick=() => download(saved)
}
for(const [key,val] of [['with',true],['without',false]]) $(key).onclick=()=>{
  if(!job) { tents=val; savePref('tents',tents); savePref('ending.'+rId,tents); preview() }
}
for(const [key,i] of [['hideBox',0],['readyBox',1]]) $(key).onclick=()=>{
  if (!job && selection().entrances) {door=selection().entrances[i]; savePref('door',door);preview()}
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
  if (offlineTask && (!again || checkingOffline)) return offlineTask
  checkingOffline=true
  if (saved && !station && !job && !tester) preview()
  const check = (async()=>{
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
  })()
  offlineTask = withTimeout(check,26000,'Не удалось проверить запуск.').catch(()=>false).then(good=>{
    readyOffline=good
    checkingOffline=false
    if (saved && !station && !job && !tester) preview()
    return good
  })
  return offlineTask
}
function activateUpdate() {
  if (station || tester || job || !hasUpdate) return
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
    available=await withTimeout(fetchProgram(key),19000,'Связь прервалась. Проверьте интернет и откройте ссылку ещё раз.')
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
    if (!saved) {
      stored=await withTimeout(storedKeys(),3000,'Память недоступна').catch(()=>new Set())
      bundle=available
      // Earlier installations could leave verified files without the index.
      // Recover in the same storage context, never fetching media automatically.
      if (available.files.every(f=>stored.has(f.sha))) {
        preview()
        await download(available,true)
      }
    }
    if (manual && saved?.version===available.version && !hasUpdate && Number(build)<=Number(uiBuild))
      notice('Программа и пульт обновлены')
  } catch(e) {
    needsKey=!!e.denied
    if (!saved && !bundle || manual && e.denied) askKey()
    if (manual || !saved && (!e.denied || key)) status(errText(e))
  } finally {
    checking=false
    if (bundle && !job && !station) preview()
  }
}
let phoneLink = new URLSearchParams(location.search).get('screen') === '1'
async function boot() {
  launchKey=fromKey()
  prepareShell()
  try {
    saved=await withTimeout(readSaved(),6000,'Не удалось открыть локальные файлы.')
    if (saved) {
      bundle=saved
      preview()
      if (!$('resume').hidden && !station) window.scrollTo(0,0)
    }
  } catch(e) { status(errText(e)) }
  await sync(launchKey)
  if (phoneLink && (saved || available)) {
    phoneLink=false
    checkPhone()
  }
}
async function download(p,localOnly=false) {
  if (job || station || !p) return
  closeSheet()
  status()
  const ctl = job = new AbortController()
  hold(true)
  show($('resume'),false)
  try { navigator.storage?.persist?.().catch(()=>{}) } catch { /* Optional. The file checks below are mandatory. */ }
  $('controls').innerHTML='<div class="install"><div class="split"><b id="loadTitle">Готовим звук</b><span id="loadPercent" class="time">0%</span></div>'+
    '<progress max="100" value="0" id="bar" aria-label="Загрузка записей"></progress><span class="meta" id="loadStep">Оставьте пульт открытым</span></div>'+
    '<button class="plain" id="stopLoad">Приостановить</button>'
  $('tools').replaceChildren()
  $('stopLoad').onclick=()=>ctl.abort()
  const disabled=[$('order'),$('with'),$('without'),$('hideBox'),$('readyBox'),...$('routes').children]
  disabled.forEach(b=>b.disabled=true)
  try {
    const fresh=await installProgram(p,x=>{
      const percent=Math.floor(x.now/x.total*100)
      $('loadTitle').textContent=x.state+' · '+x.i+' из '+x.all
      $('loadPercent').textContent=percent+'%'
      $('bar').value=percent
      $('loadStep').textContent=x.track.title+' · '+mb(x.now)+' из '+mb(x.total)
    },ctl.signal,{localOnly})
    const retained=carryPositions(saved,fresh,marksFor(saved))
    saved=bundle=fresh
    savePref('positions',retained)
    stored = new Set(fresh.files.map(f=>f.sha))
    if (!readyOffline && !checkingOffline) prepareShell(true)
    notice(localOnly?'Сохранённый звук восстановлен':'Записи проверены и сохранены')
  } catch(e) {
    status(errText(e))
    if (e.denied) { needsKey=true; askKey() }
    stored=await withTimeout(storedKeys(),3000,'Память недоступна').catch(()=>new Set())
    if (e.missing) stored.delete(e.missing)
    if (saved?.version === p.version && !ctl.signal.aborted) {
      const intact=await withTimeout(readSaved(),3000,'Память недоступна').catch(()=>null)
      if (!intact) saved=null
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
let priorCheckpoint='', warnedSave=false, lastSaved = 0, lastName = '', liveLoop, lastTime = 0, guardTime = 0, lastButton = 0
function checkpoint(force = false) {
  const m=station
  if (!m || !m.ready || m.busy || (!m.played && !m.done && !m.cueDone)) return
  const now=Date.now()
  if (!force && (!m.audible || now - lastSaved < 1000)) return
  lastSaved=now
  if (m.done && !m.list[m.index+1] && !m.cue) savePosition(null)
  else savePosition({version:bundle.version,route:rId,tents,door,id:m.current.id,time:m.at,done:m.done,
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
// Keep the running clock, checkpoints and interruption guard independent of
// the visual preview. Commit one seek only when the operator releases a drag.
let scrub=null, quietSince=0
const wave=$('waveSeek')
const cancelScrub=()=>{
  scrub=null
  $('wave').classList.remove('drag')
}
wave.oninput=()=>{
  const m=station
  if (!m || wave.disabled) return
  scrub={scene:m.current,position:Number(wave.value)}
  $('wave').classList.add('drag')
  liveTime()
}
wave.onchange=()=>{
  const pick=scrub
  cancelScrub()
  if (pick && !wave.disabled && station?.current===pick.scene && station.seek(pick.position)) {
    checkpoint(true)
    quietSince=0
  }
  liveTime()
}
wave.onpointercancel=cancelScrub
wave.onblur=cancelScrub
function liveTime() {
  const m=station
  if (!m || m.closed) return
  const f=m.current
  const actual=m.busy ? 0 : Math.min(f.duration,m.at)
  const t=scrub?.scene===f?scrub.position:actual
  if(!scrub) wave.value=actual
  wave.setAttribute('aria-valuetext',clock(t)+' из '+clock(f.duration))
  if (sheet.open && $('seek') && $('seekSet')?.hidden && document.activeElement !== $('seek')) {
    $('seek').value=t
    setText($('atTime'),clock(t))
  }
  const x=Math.min(352,t/f.duration*352).toFixed(2)
  $('playedWidth').setAttribute('width',x)
  $('pointer').setAttribute('transform','translate('+x+' 0)')
  setText($('currentTime'), clock(m.done&&!scrub?Math.ceil(f.duration):t))
  setText($('remaining'),clock(m.done&&!scrub?0:Math.max(0,Math.ceil(f.duration)-Math.floor(t))))
  let sentence, ending=f.tail && t>=f.tail
  const note=stageNote(f,t,m.cueDone)
  const cueNote=m.cue?.node && f.cue ? stageNote(track(saved,f.cue),m.cueAt) : null
  const advice=$('nowAction')
  const planned=m.cue && f.cue ? track(bundle,f.cue) : f
  const plannedTime=m.cue?m.cueAt:t
  const future=m.done && !m.cue && !scrub ? null : comingUp(planned,plannedTime,!m.cue && m.cueDone)
  let message=note.text
  if (cueNote?.text) message=cueNote.text
  else if (m.cue) message=!m.cue.node?'Продолжите с того же слова.':m.cue.withBed?'Голос звучит поверх музыки. Фон вернётся сам.':'Идёт реплика без фона.'
  else if (f.cue && !m.cueDone && ending && !m.playing && !m.starting && !scrub && !note.seconds)
    message=m.done?'Музыка закончилась. Реплику можно включить отдельно.':'Для голоса поверх музыки сначала включите воспроизведение. На паузе прозвучит только голос.'
  if (f.auto && !m.auto) message=message.replace('Колумб начнётся сам.', 'У моста нажмите «Дальше».')
  setText($('promptLabel'),scrub?'На '+clock(t):m.cue?'Реплика '+f.cue:m.done?'Дальше':'Сейчас')
  setText(advice,message || 'Следуйте за голосом.')
  // A single upcoming task is enough while walking. No animated text,
  // no moving buttons and no wall-clock timer while playback is paused.
  const visible=future && future.text!==message && !m.busy
  show($('nextAction'),!!visible)
  if (visible) {
    setText($('nextTime'),'Через '+clock(future.seconds))
    setText($('nextText'),future.text)
  }
  if (scrub) sentence='Перейти к '+clock(t)
  else if (cueNote?.seconds) sentence='До голоса '+clock(cueNote.seconds)
  else if (m.cue) sentence=m.cue.node?'Звучит реплика':'Реплика на паузе'
  else if (m.done) sentence=m.list[m.index+1]?'Ждём перехода':'Прогулка завершена'
  else if (note.seconds && f.id==='09' && t>=338.142 && f.duration>690)
    sentence=(t<518.142?'До резерва ':'Осталось на задание ')+clock(note.seconds)
  else if (note.seconds && ending && f.id==='4Б') sentence='На поиск '+clock(note.seconds)
  else if (note.seconds) sentence=(f.id==='4.3' && ending?'На открытку ':'До голоса ')+clock(note.seconds)
  else if (t<f.first-.2) sentence='До голоса '+clock(Math.ceil(f.first-t))
  else if (ending && f.auto && m.auto && m.list[m.index+1]?.id === f.auto)
    sentence='До голоса '+clock(Math.ceil(f.duration-t+m.list[m.index+1].first))
  else if (ending) sentence=f.cue && !m.cueDone?'Музыка для реплики':'Музыка'
  else if (f.tail) sentence='До конца речи '+clock(Math.ceil(f.tail-t))
  else sentence='Сцена '+f.id
  setText($('timelineText'),sentence)
  if (m.cue && $('cueTime')) setText($('cueTime'),clock(Math.ceil(m.cue.buffer.duration-m.cueAt)))
  if (m.playing && m.auto && f.auto && f.duration - actual <= 8) {
    setText($('after'), 'Автопереход через '+clock(Math.ceil(f.duration - actual)))
  }
  if (m.playing && !m.starting && !m.busy && !document.hidden) {
    // Only count silence where the measured envelope predicts a signal.
    // No monitoring of the microphone or of the Bluetooth output is involved.
    const bin=Math.min(f.peaks.length-1,Math.floor(actual/f.duration*f.peaks.length))
    if (!m.now.seeking && !m.fading && f.peaks[bin]>19 && m.signal<.00004) {
      if (!quietSince) quietSince=Date.now()
      if (Date.now()-quietSince>4800) {
        m.pause()
        playAlert('Нет сигнала. Нажмите «Продолжить» или откройте запасной проигрыватель.')
        return
      }
    } else quietSince=0
    if (actual !== lastTime) { lastTime=actual; guardTime=Date.now() }
    else if (guardTime && !m.now.seeking && Date.now()-guardTime>6500) {
      m.pause()
      playAlert('Звук прервался. Проверьте передатчик и нажмите «Продолжить».')
    }
  } else { lastTime=actual;guardTime=Date.now();quietSince=0 }
  checkpoint()
}
function renderDesk(m) {
  if (!m || m!==station || m.closed) return
  const f=m.current, next=m.list[m.index+1], arm=!!m.cue, running=m.audible || m.starting
  const sceneChanged=f.id !== lastName
  if (sceneChanged) {
    lastName=f.id
    cancelScrub()
    quietSince=0
    wave.max=Math.floor(10*(f.duration-.08))/10
    status('',true)
    $('strip').innerHTML=m.list.map((_,j)=>'<span class="'+(j===m.index?'current':j<m.index?'seen':'')+'"></span>').join('')
    const skip=selection().opening ? 1 : 0
    $('sceneNumber').textContent=f.id===selection().opening?'Пролог':'Сцена '+f.id+' · '+(m.index+1-skip)+' из '+(m.list.length-skip)
    $('name').textContent=f.title
    $('length').textContent='/ '+clock(Math.ceil(f.duration))
    outline(f)
    if (sheet.open && $('mixPane')) closeSheet()
    if (sheet.open && $('sceneList')) order(true)
  }
  const mode=m.busy?'Подготовка':m.starting?'Запуск':m.fading?'Переход':m.cue?.node?'Реплика':m.playing?'Идёт звук':m.done?'Конец сцены':m.played?'Пауза':'К старту'
  $('mode').classList.toggle('on',m.audible)
  $('mode').innerHTML='<i class="dot"></i>'+mode
  wave.disabled=m.busy || m.fading || m.starting || arm || !m.ready
  if (wave.disabled) cancelScrub()
  const speak=$('speak')
  show(speak,!!f.cue)
  if(f.cue){
    const voice=track(bundle,f.cue)
    speak.disabled=(!m.buffer && !m.cueFailed)||m.fading||m.busy||m.starting||!m.ready
    speak.classList.toggle('active',arm)
    const text=arm?'Остановить реплику':m.cueFailed?'Повторить загрузку':m.cueDone?'Повторить реплику':m.playing?'Голос поверх музыки':'Голос без музыки'
    speak.innerHTML=icon(arm?'stop':'cue')+'<span><small>'+clean(voice.id)+' · '+text+'</small>'+clean(voice.title)+'</span><b class="time" id="cueTime">'+clock(Math.ceil(voice.duration))+'</b>'
  }
  const toggle=$('toggle')
  toggle.disabled=m.busy || !!m.restoring
  const label=running?'Пауза':m.restoring?'Секунду':!m.ready?'Загрузить':m.done&&!arm?'Заново':m.played||arm?'Продолжить':'Старт'
  toggle.innerHTML=icon(running?'pause':!m.ready||m.done&&!arm?'retry':'play')+'<span>'+label+'</span>'
  const forward=$('forward')
  forward.disabled=m.busy||m.fading||arm||m.starting||!m.ready
  const labelNext=m.fading?'Переход…':next?'Дальше':'Завершить'
  forward.innerHTML='<span>'+labelNext+'<small>'+clean(m.fading?f.title:next ? next.id+' · '+next.title:'К настройкам')+'</small></span>'+icon(m.fading?'cue':next?'next':'check')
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
  mediaState(m)
  if (!running || m.playing && !m.starting && (sceneChanged || !lastSaved || m.at<.25)) checkpoint(true)
  liveTime()
}
function openDesk(mark=null, pick=null) {
  if (!saved || station || job) return
  bundle=saved
  status('',true)
  status()
  if(mark) { rId=mark.route; tents=mark.tents; door=mark.door || door }
  savePref('route',rId); savePref('tents',tents); savePref('door',door)
  const list=listFor()
  try {
    warnedScreen=false
    station=new SoundDesk(bundle,list,{change:renderDesk,warn:playAlert})
    const m=station
    if (mark) { m.full=!!mark.full; m.auto=mark.auto!==false }
    hold(true)
    lastName=''
    lastSaved=0
    priorCheckpoint=mark?JSON.stringify({...mark,index:undefined}):''
    guardTime=Date.now()
    show($('setup'),false); show($('brand'),false)
    show($('live'),true); show($('openRoute'),true)
    $('headRouteText').textContent=selection().title+' · '+(tents?'шатры':'без шатров')
    window.scrollTo(0,0)
    liveLoop=setInterval(liveTime,130)
    const i=mark?.index ?? pick ?? (selection().opening ? 1 : 0)
    m.select(i,mark?.time??null,{done:!!mark?.done,cueDone:!!mark?.cueDone,pausedCue:mark?.pausedCue, full:i===0 || list[i].id==='01' || !!list[i].keepIntro})
    if (mark) notice('Позиция восстановлена')
  } catch(e) { if(station) leave(); status(errText(e)) }
}
function leave(finished=false) {
  if (!station) return
  closeSheet()
  checkpoint(true)
  clearInterval(liveLoop)
  cancelScrub()
  const m=station
  station=null
  mediaState(null)
  m.close()
  hold(false)
  if (finished) savePosition(null)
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
  const allowed=!!saved
  panel(selection().title,
    '<p class="meta">'+(tents?'С шатрами':'Без шатров')+' · '+clean(selection().note)+' · '+clean(bundle.release)+'</p>'+
    '<div id="sceneList">'+sequence.map((f,i)=>{
      const insert=track(bundle,f.cue)
      const extra=insert?insert.id+' · '+insert.title+' поверх музыки':f.auto?'Переход к '+f.auto:f.id===selection().opening?'Пролог · по желанию':''
      const tag=allowed?'button':'div'
      return '<'+tag+' class="row '+(live && m.index===i?'current':'')+'"'+(live && m.index===i?' aria-current="step"':'')+' data-index="'+i+'"><span class="badge">'+clean(f.id)+'</span><span>'+clean(f.title)+
        (extra?'<small>'+clean(extra)+'</small>':'')+'</span><span class="time">'+clock(Math.ceil(f.duration))+'</span></'+tag+'>'
    }).join('')+'</div>'+
    (allowed?'<p class="meta">Выберите сцену. Звук начнётся только после нажатия «Старт».</p>':'')+
    (live?'<button id="out" class="cta secondary">'+icon('back')+' К настройкам</button>':'')+
    '<button class="plain" id="backToDesk">'+(live?'Вернуться к пульту':'К настройкам')+'</button>')
  for (const button of $('sceneList').querySelectorAll('button')) button.onclick=()=>{
    const i=Number(button.dataset.index)
    if (!live) {
      const act=()=>{closeSheet();openDesk(null,i)}
      if (markFor()) question('Открыть сцену '+sequence[i].id+'?', 'С началом воспроизведения изменится позиция только в выбранном варианте прогулки.', 'Открыть',act)
      else act()
    } else if (m.index===i) closeSheet()
    else question('Перейти к '+sequence[i].id+'?', 'Текущий звук остановится. «'+sequence[i].title+'» откроется на паузе.',
      'Перейти',()=>{if(station===m){m.full=false;m.select(i,null,{full:i===0 || sequence[i].id==='01'})}})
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
    '<div class="choices3"><button id="again">Сначала</button><button id="minus">−10 с</button><button id="plus">+10 с</button></div>'+
    '<div id="seekSet" hidden><button id="applySeek" style="margin-top:12px" class="cta primary">Перейти</button></div>')+'</div>'+
    (next && next.first>2.6 && entry(next)>0 && !next.keepIntro && !f.auto ?
      toggleRow('longIntro','Всё вступление в '+next.id,'До голоса '+next.first.toLocaleString('ru-RU')+' с вместо '+(next.first-entry(next)).toLocaleString('ru-RU')+' с. Только для следующего перехода.',m.full):'')+
    (f.auto?toggleRow('auto','Автопереход к '+f.auto,'В конце этой сцены. Полное вступление сохранится.',m.auto):'')+
    '<button id="scenes" class="cta secondary">'+icon('list')+' Выбор сцены</button>'+
    '<button id="spareHere" class="plain">Запасной проигрыватель · MP3</button>'+
    '<button id="out" class="plain">'+icon('back')+' К настройкам</button>')
  if (!haveCue) {
    const slider=$('seek')
    const changed=()=>{
      const label=clock(+slider.value)
      $('atTime').textContent=label
      $('applySeek').textContent='Перейти к '+label
      show($('seekSet'),true)
    }
    slider.oninput=changed
    for (const [id,delta] of [['minus',-10],['plus',10],['again',0]]) $(id).onclick=()=>{
      slider.value=delta ? (+slider.value+delta) : 0
      changed()
    }
    $('applySeek').onclick=()=>{const n=+slider.value;closeSheet()
      if (station===m && m.current===f && m.seek(n)) checkpoint(true)
    }
  }
  if($('longIntro')) $('longIntro').onclick=()=>{m.setFull(!m.full);pressed($('longIntro'),m.full);checkpoint(true)}
  if($('auto')) $('auto').onclick=()=>{m.auto=!m.auto; pressed($('auto'),m.auto);renderDesk(m);checkpoint(true)}
  $('spareHere').onclick=()=>sparePlayer(f.id)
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
  if (early || (!m.done && f.auto && m.auto) || f.cue && f.id!=='09' && !m.cueDone) {
    const body=early ? 'Основной текст ещё не закончился. Если группа готова, можно перейти сейчас.' :
      f.auto?'До Колумба ещё есть время. Можно дождаться автоматического перехода.':'Реплика «'+track(bundle,f.cue).title+'» ещё не прозвучала целиком. Пропустить её?'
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
    question(m.cueDone?'Повторить реплику?':'Запустить раньше?',m.cueDone?'Группа уже слышала эту запись.':m.playing?'Сейчас реплика может наложиться на основной голос.':'На паузе реплика прозвучит без фона. Для наложения сначала запустите музыку.','Включить реплику',act)
  else act()
}
// A short, optional check on the actual transmitter. Same two media decks
// and cue mixer as on the walk, without reading or writing its checkpoint.
async function tryButtons() {
  if (!saved || job || tester || station) return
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
      '<button id="doneTrial" class="cta primary">К настройкам</button>'+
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
      '<p id="trialMessage">Сейчас играет музыка из сцены 09. Нажмите зелёную кнопку, чтобы услышать голос поверх музыки.</p>'+
      '<button id="trialAction" class="cta cue" disabled>'+icon('cue')+'<span><small>Голос поверх музыки</small>Возвращение с миссии</span></button>'+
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
// One approved short recording, same Web Audio output and screen ownership
// as the live walk. The test never touches the operator's route checkpoints.
function checkPhone() {
  if (station || job || tester) return
  const program=available || saved
  if (!program) return
  const clip=track(program,'05') || soundCheckClip(route(program,program.routes[0].id,true,door))
  if (!clip) return
  const stale=getPref('screenRun')
  const intro=stale?.active?'Предыдущая проба прервалась на '+clock(stale.at)+'. Повторите её с открытым экраном.':
    'Подключите те же наушники или передатчик, что на прогулке.'
  panel('Проверка экрана','<p>'+clean(intro)+'</p>'+
    '<p><b>1. Без касаний.</b> Оставьте пульт открытым на '+clock(Math.floor(clip.duration))+'. Проверьте, не погас ли экран и не пропал ли звук.</p>'+
    '<p><b>2. Блокировка кнопкой.</b> Во второй пробе заблокируйте телефон на 10 секунд и вернитесь. Проверьте, с какого места продолжился звук.</p>'+
    '<p class="meta">Только одна запись · '+mb(clip.bytes)+'. Место в прогулке не изменится. Результат остаётся на телефоне.</p>'+
    '<button id="idleTrial" class="cta primary">'+icon('play')+' 1 · Проверить без касаний</button>'+
    '<button id="lockTrial" class="cta secondary">2 · Проверить блокировку</button>')
  $('idleTrial').onclick=()=>startPhone(program,clip,false)
  $('lockTrial').onclick=()=>startPhone(program,clip,true)
}
async function startPhone(program,clip,manual) {
  if (station || job || tester) return
  const report=new ScreenTrial(), ctl=new AbortController()
  let m, timer, interrupted=false, last=0, closed=false, guard=Date.now(), before=0
  const end=manual?Math.min(30,clip.duration):clip.duration
  const stop=()=>{
    if (closed) return
    closed=true
    ctl.abort()
    clearInterval(timer)
    screenTrial=null
    if (m && m===tester) {m.close();tester=null;hold(false)}
    savePref('screenRun',null)
  }
  const showResult=error=>{
    if (closed) return
    const at=Math.min(end,m?.at||0)
    const note=error || (interrupted?'Звук прерывался. Проверьте, с того ли места он продолжился.':
      manual && !report.trips?'Пульт оставался на экране. Для этой пробы заблокируйте телефон кнопкой и вернитесь.':report.summary())
    const facts=['Запись '+clock(at)+' из '+clock(Math.floor(end)),
      'Защита экрана '+(!report.wasHeld?'не включилась':report.lost?'снималась':'включалась'),
      'Уходов с экрана — '+report.trips,
      report.gap>1.5?'Перерыв около '+Math.round(report.gap)+' с':''].filter(Boolean).join('\n')
    stop()
    panel('Проверка экрана','<p>'+clean(note)+'</p><p id="testFacts">'+clean(facts)+'</p>'+
      '<p class="meta">Пульт видит сигнал внутри приложения. Звук в наушниках проверяет слушатель.</p>'+
      (!manual && !error?'<button class="cta primary" id="secondCheck">2 · Проверить блокировку</button>':'')+
      '<button id="repeatCheck" class="cta secondary">Повторить проверку</button>'+
      '<button id="leaveCheck" class="plain">К настройкам</button>')
    if ($('secondCheck')) $('secondCheck').onclick=()=>startPhone(program,clip,true)
    $('repeatCheck').onclick=checkPhone
    $('leaveCheck').onclick=closeSheet
  }
  const interruptedNow=()=>{
    if (closed || !m) return
    if (!m.ready) { showResult('Не удалось открыть запись. Проверьте доступ к файлам.'); return }
    interrupted=true
    setText($('testHelp'),'Звук прервался на '+clock(m.at)+'. Нажмите «Продолжить» и послушайте, сохранилось ли место.')
    show($('resumeTrial'),true)
  }
  const step=()=>{
    if (closed || !m) return
    report.observe(screenGuard.state,m.signal)
    if (document.hidden) return
    const pos=Math.min(end,m.at)
    setText($('testClock'),clock(pos))
    $('testBar').value=pos
    if (m.done || pos>=end) { showResult(); return }
    if (m.playing && !m.starting) {
      if (pos!==before) {before=pos;guard=Date.now()}
      else if (Date.now()-guard>5000) {m.pause();interruptedNow()}
    }
    if (pos-last>=1) {last=pos;savePref('screenRun',{active:true,at:pos})}
  }
  try {
    closeSheet()
    m=tester=new SoundDesk(program,[clip],{warn:interruptedNow})
    panel(manual?'2 · Блокировка кнопкой':'1 · Без касаний',
      '<div class="split"><b id="testClock">00:00</b><span id="testHold"></span></div>'+
      '<progress id="testBar" aria-label="Ход проверки" max="'+end+'" value="0"></progress>'+
      '<p role="status" id="testHelp">Открываем запись…</p>'+
      '<button id="resumeTrial" class="cta primary" hidden>Продолжить</button>'+
      '<button id="stopPhone" class="plain">Остановить проверку</button>',stop)
    $('stopPhone').onclick=closeSheet
    $('resumeTrial').onclick=()=>{
      guard=Date.now()
      show($('resumeTrial'),false)
      setText($('testHelp'),'Проверьте, слышно ли продолжение записи.')
      m.play()
    }
    screenTrial={
      hidden(){
        if (!m.playing) return
        report.hide(m.at)
        m.now.background(true)
        savePref('screenRun',{active:true,at:m.at})
      },
      visible(){
        if (closed || !m) return
        report.show(m.at)
        guard=Date.now()
        m.now.background(false)
        settlePlayer(m)
        if (m.ready) step()
      },
    }
    hold(true)
    await checkRecording(clip,ctl.signal)
    if (closed) return
    await m.select(0,0)
    if (closed || !m.ready) return
    savePref('screenRun',{active:true,at:0})
    setText($('testHelp'),manual?'Когда услышите звук, заблокируйте телефон кнопкой на 10 секунд. Затем вернитесь в пульт.':
      'Оставьте пульт на экране до конца записи. Не касайтесь телефона.')
    await m.play()
    if (closed) return
    guard=Date.now()
    timer=setInterval(step,250)
  } catch(e) { if (!closed) showResult(errText(e)) }
}
async function testAudio() {
  if (!saved || job || tester || station) return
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
    const clip=soundCheckClip(listFor())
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
function settlePlayer(m) {
  if (m?.audible && !m.starting && (m.ctx.state!=='running' || m.playing && m.now.paused))
    m.interrupted(m.now)
}
function recoverDesk() {
  if (document.hidden) return
  quietSince=0
  guardTime=Date.now()
  screenGuard.refresh()
  if (station) {
    station.now.background(false)
    settlePlayer(station)
    liveTime()
  }
  screenTrial?.visible()
}
function hideDesk() {
  cancelScrub()
  if (screenTrial) screenTrial.hidden()
  else if (tester) closeSheet()
  checkpoint(true)
  if (station?.playing) station.now.background(true)
  screenGuard.refresh()
}
document.addEventListener('visibilitychange',()=>document.hidden?hideDesk():recoverDesk())
document.addEventListener('freeze',()=>{checkpoint(true);screenTrial?.hidden()})
document.addEventListener('resume',recoverDesk)
window.addEventListener('focus',recoverDesk)
window.addEventListener('pageshow',recoverDesk)
document.addEventListener('pointerdown',()=>screenGuard.refresh(),{passive:true})
window.addEventListener('pagehide',()=>{
  // A discarded iPhone web app needs to report an interrupted screen test
  // on relaunch. Explicit «Остановить проверку» still clears the trial.
  if (screenTrial) {
    screenTrial.hidden()
    const interrupted=getPref('screenRun')
    closeSheet()
    if (interrupted?.active) savePref('screenRun',interrupted)
  } else if (tester || $('spare')) closeSheet()
  if (station) { station.pause();checkpoint(true) }
  screenGuard.drop()
})
window.addEventListener('hashchange',()=>{
  const key=fromKey()
  if (key && !station && !job) sync(key,true)
})
window.addEventListener('online',()=>{ if (!station && !job) sync(launchKey) })
window.addEventListener('offline',()=>{ if (!station && !job && saved) preview() })
boot().catch(e=>{askKey();status(errText(e))})
