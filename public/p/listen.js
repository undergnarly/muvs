// Read-only listening companion. Stream the selected file only. Do not install,
// update or write playback checkpoints for the conductor's performance.
import {extractKey,fetchProgram} from './storage.js?b=12'
import {route,track,clock,located,archiveQuery,mb} from './program.js?b=12'

const by = id => document.getElementById(id)
const audio = by('take')
const theme = matchMedia('(prefers-color-scheme:dark)')
let override
function colors() {
  const night = override ?? theme.matches
  document.documentElement.dataset.resolved = night ? 'dark' : 'light'
  by('palette').textContent = night ? 'Светлая тема' : 'Тёмная тема'
  document.querySelector('meta[name=theme-color]').content = night ? '#1c1b1b' : '#f6f3eb'
}
by('palette').onclick = () => { override = document.documentElement.dataset.resolved !== 'dark'; colors() }
theme.addEventListener('change',colors)
colors()

let programme, walk, file, door, sequence, cueAt, pending, request=0, tents=true
const url = f => '/api/work/conductor/audio/'+f.sha+'?v=3'
const tell = text => {by('notice').textContent=text}
function button(name,act,at='') {
  const item=document.createElement('button')
  item.type='button'
  item.onclick=act
  const title=document.createElement('span')
  title.textContent=name
  item.append(title)
  if(at){
    const time=document.createElement('time')
    time.textContent=at
    item.append(time)
  }
  return item
}

// Pickup times come from the four delivered edits. Never point into a replacement file.
function markers(f) {
  if (f.id==='09' && f.sha.slice(0,16)==='a2212911f117cd6b') return [
    {title:'Пауза у моста',at:191.55}, {title:'Общее фото',at:226},
    {title:'Начало миссии',at:331.6}, {title:'Ещё 3 минуты',at:511.4}
  ]
  if (f.id==='05' && f.sha.slice(0,16)==='e1ff2ef9778d07df') return [
    {title:'Начало проходки',at:0}, {title:'Вторые 40 секунд',at:37},
    {title:'Подход к цеху',at:70}
  ]
  const start={
    'db731a743457479f':505.144, '73bcb5871112a413':482.304,
    '10199c0735365f23':630.687, '1cbddf87a865c2af':607.847
  }[f.sha.slice(0,16)]
  if(!start)return []
  return [
    ['Начало вставки',start-6],['Объятие',start+28.8],
    ['Я слышу тебя',start+49.4],['После «погулять»',start+83.45],
    ['Благодарность',start+99],['Возврат к тексту',start+109.5]
  ].map(([title,at])=>({title,at:Math.round(at*1000)/1000}))
}
function position(t) {
  cueAt=Math.max(0,Math.min(file.duration,t))
  by('now').textContent=clock(cueAt)
  by('at').value=String(cueAt)
  by('at').setAttribute('aria-valuetext',clock(cueAt)+' из '+clock(file.duration))
  const part=cueAt/file.duration
  by('reach').setAttribute('width',384*part)
  by('needle').style.left=100*part+'%'
  const section=[...by('marks').children].filter(b=>Number(b.dataset.at)<=cueAt+.04).at(-1)
  for(const b of by('marks').children){
    const hit=b===section && cueAt<Number(b.dataset.end)
    if(hit)b.setAttribute('aria-current','true')
    else b.removeAttribute('aria-current')
  }
}
function transport() {
  const playing=!audio.paused&&!audio.ended
  by('toggle').classList.toggle('playing',playing)
  by('command').textContent=playing?'Пауза':audio.ended?'Сначала':'Слушать'
}
function clearAudio() {
  ++request
  audio.pause()
  if(audio.hasAttribute('src')){
    audio.removeAttribute('src')
    audio.load()
  }
  pending=undefined
  tell('')
  transport()
}
function seek(at) {
  const when=located(at,file)
  position(when)
  if(!audio.hasAttribute('src'))return
  if(audio.readyState<1){pending=when;return}
  pending=undefined
  audio.currentTime=when
}
async function start(at){
  if(audio.error)clearAudio()
  const id=++request
  tell('')
  seek(at)
  if(!audio.hasAttribute('src')){
    pending=cueAt
    audio.src=url(file)+'#t='+cueAt.toFixed(3)
    tell('Открываем запись…')
  }
  try {await audio.play()}
  catch(e){
    if(id===request && e.name!=='AbortError'){
      transport()
      tell('Повторите запуск. Если звука нет, проверьте интернет и откройте полную ссылку.')
    }
  }
}
audio.onloadedmetadata=()=>{
  if(pending===undefined||!audio.src)return
  const dest=pending
  pending=undefined
  if(Math.abs(audio.currentTime-dest)>.1)audio.currentTime=dest
}
audio.ontimeupdate=()=>{
  if(file&&pending===undefined&&audio.hasAttribute('src')&&audio.readyState>0)position(audio.currentTime)
}
audio.onplay=audio.onpause=audio.onended=transport
audio.onplaying=()=>{
  tell('')
  transport()
  by('state').textContent='Выберите финал или сразу включите нужную фразу.'
}
audio.onwaiting=()=>{if(!audio.paused)tell('Загружаем звук…')}
audio.onerror=()=>{
  if(!audio.hasAttribute('src'))return
  transport()
  tell('Не удалось загрузить звук. Проверьте связь и повторите.')
}
by('at').oninput=e=>seek(Number(e.target.value))
by('back5').onclick=()=>seek(cueAt-5)
by('next5').onclick=()=>seek(cueAt+5)
by('toggle').onclick=()=>{
  if(audio.paused)start(audio.ended?0:cueAt)
  else {++request;audio.pause();tell('')}
}
by('stamp').onclick=async()=>{
  const stamp=walk.title+' · '+(tents?'с шатрами':'без шатров')+' · '+file.id+' · '+file.title+' · '+clock(cueAt)
  try{await navigator.clipboard.writeText(stamp);tell('Время и название скопированы. Вставьте в сообщение.')}
  catch{
    by('manual').hidden=false
    by('manual').value=stamp
    by('manual').select()
    tell('Скопируйте выделенное время для сообщения.')
  }
}
function select(f){
  clearAudio()
  file=f
  by('manual').hidden=true
  by('track-id').textContent=(f.insert?'Реплика ':'Сцена ')+f.id
  by('track-name').textContent=f===sequence.at(-1)
    ? (walk.id==='museum'?'Финал с письмом':'Финал с шоколадкой')
    : f.title
  by('to-final').hidden=f===sequence.at(-1)
  by('full').textContent=clock(f.duration)
  by('at').max=String(f.duration)
  by('shape').setAttribute('d',Array.from({length:128},(_,i)=>{
    const from=Math.floor(i*f.peaks.length/128),until=Math.ceil((i+1)*f.peaks.length/128)
    const bar=Math.max(0,...f.peaks.slice(from,until))/255
    const h=Math.max(1,22*bar**2.8)
    return 'M'+(1.5+3*i)+' '+(24-h)+'v'+(2*h)
  }).join(''))
  const marks=markers(f)
  const changed=f.id==='09'||f.id==='05'
  by('markTitle').textContent=changed?'К месту правки':'К нужной фразе'
  const other=changed && sequence.find(t=>t.id===(f.id==='09'?'05':'09'))
  by('otherCut').hidden=!other
  if (other) {
    by('otherCut').textContent=other.id==='05'?'05 · Проходка к цеху':'09 · Колумб и миссия'
    by('otherCut').onclick=()=>{select(other);start(other.id==='05'?0:markers(other)[0]?.at||0)}
  }
  by('points').hidden=!marks.length
  by('marks').replaceChildren(...marks.map(({title,at},i)=>{
    const b=button(title,()=>start(at),clock(at))
    b.dataset.at=at
    b.dataset.end=marks[i+1]?.at||at+13
    return b
  }))
  by('save').href=url(f)
  by('save').download=f.id+' · '+f.title+'.mp3'
  by('save').textContent='Скачать MP3'
  by('save').setAttribute('aria-label','Скачать MP3 · '+mb(f.bytes))
  for(const row of by('rows').children){
    if(row.dataset.file===f.id)row.setAttribute('aria-current','true')
    else row.removeAttribute('aria-current')
  }
  position(0)
}
function options(name,labels,active,choose){
  by(name).replaceChildren(...labels.map((title,i)=>{
    const b=button(title,()=>{ if(i!==active)choose(i) })
    b.setAttribute('aria-pressed',String(active===i))
    return b
  }))
}
function showRows(){
  const list=sequence.flatMap(f=>f.cue?[f,track(programme,f.cue)]:[f])
  by('rows').replaceChildren(...list.map(f=>{
    const b=button(f.id+' · '+(f.insert?'Реплика · ':'')+f.title,()=>{
      select(f)
      by('list').open=false
      by('toggle').focus({preventScroll:true})
      by('track-id').closest('section').scrollIntoView({block:'center'})
      start(0)
    },clock(f.duration))
    b.dataset.file=f.id
    return b
  }))
}
function choose(i=0,t=true,entry=0){
  // Compare the two versions at the same line even when the letter or intro differs.
  const before=file===sequence?.at(-1) && file && markers(file)[0]
  const offset=before && cueAt>=before.at && cueAt<=before.at+126 ? cueAt-before.at : null
  const previous=file?.sha
  walk=programme.routes[i]
  tents=t
  door=walk.entrances?.[entry]
  sequence=route(programme,walk.id,tents,door)
  options('path',programme.routes.map(r=>r.title),i,n=>choose(n,tents))
  options('tent',['С шатрами','Без шатров'],t?0:1,n=>choose(i,!n,entry))
  by('door-field').hidden=!walk.entrances
  if(walk.entrances)options('entrance',walk.entrances.map(id=>id+' · '+track(programme,id).title),entry,n=>choose(i,tents,n))
  by('archive').href='/api/work/conductor/backup/'+programme.version+'/'+walk.id+'/'+(tents?'tents':'open')+'.zip'+archiveQuery(programme,walk,door)
  showRows()
  select(sequence.at(-1))
  const after=markers(file)[0]
  if(offset!==null&&after){
    seek(after.at+offset)
    if(previous!==file.sha)tell('Тот же момент в другом финале. Нажмите «Слушать».')
  }
}
by('to-final').onclick=()=>select(sequence.at(-1))

const reviewQuote=new URLSearchParams(location.search).get('from')==='quote'
const reviewWalk=new URLSearchParams(location.search).get('from')==='walk'
let key=extractKey(location.hash)
if(location.hash)history.replaceState(null,'',location.pathname+(reviewQuote?'?from=quote':reviewWalk?'?from=walk':''))
async function connect(){
  by('state').textContent='Проверяем доступ…'
  by('access').hidden=by('retry').hidden=true
  try {
    programme=await fetchProgram(key)
    if(!programme.complete||programme.edition!==3)throw Error('programme')
    key=''
    choose()
    if(reviewWalk)select(track(programme,'09'))
    const requested=reviewWalk?markers(file)[0]:reviewQuote&&markers(file).find(mark=>mark.title==='Я слышу тебя')
    if(requested)seek(requested.at)
    by('state').textContent=reviewWalk && requested
      ? 'Нажмите «Слушать» для паузы у моста. Ниже можно перейти к запасным трём минутам и проходке 05.'
      : reviewWalk ? 'Выберите запись или откройте все сцены маршрута.' : requested
      ? 'Нажмите «Слушать». Запись начнётся перед фразой «Я слышу тебя».'
      : 'Выберите финал или сразу включите нужную фразу.'
    by('show').hidden=false
  } catch(e) {
    if(e.denied){
      by('state').textContent='Чтобы послушать, откройте полную ссылку от студии.'
      by('access').hidden=false
    } else {
      by('state').textContent='Не удалось открыть записи. Проверьте подключение к интернету.'
      by('retry').hidden=false
    }
  }
}
by('access').onsubmit=e=>{
  e.preventDefault()
  key=extractKey(by('invite').value)
  by('invite').value=''
  if(key)connect()
  else by('state').textContent='Нужна полная ссылка на пульт, включая часть после знака #.'
}
by('retry').onclick=connect
connect()
