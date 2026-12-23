import {useEffect,useMemo,useRef,useState} from 'react';
import {Check,ChevronLeft,ChevronRight,Download,FileAudio,Headphones,Pause,Play,Repeat1,Save,Search,Square,Undo2,Volume2,VolumeX,X} from 'lucide-react';
import {request,clock} from '../studio';
import {Instrument} from './audio';
import {lanes,exercises,demo,download,midi} from './pattern';
import Recorder from './Recorder';
import {Layers,LayerSetup} from './Layers';
import Profile from './Profile';
import './beatmaker.css';

const api='/beatmaker';
const span=n=>Array.from({length:n},(_,i)=>i);
const two=n=>String(n).padStart(2,'0');
const defaults=()=>({bank:[],projects:[]});

function Timeline({take,bar,step,jump,sourceTime,disabled}){
  const {peaks,pattern:p}=take;
  const total=p.bars*16;
  const gridTempo=p.sourceBpm??p.bpm;
  const cursor=sourceTime!=null?(sourceTime-p.origin)*gridTempo/15:step;
  const size=320;
  const scale=peaks?Math.max(1,...peaks):1;
  const path=span(size).map(i=>{
    const slice=(p.origin+i*total/size*15/gridTempo)*100;
    const end=slice+total/size*1500/gridTempo;
    const v=peaks?Math.max(0,...peaks.slice(Math.floor(slice),Math.ceil(end)))/scale:
      Math.max(0,...p.notes.filter(n=>!p.mute.includes(n.lane)).map(n=>
        Math.max(0,1-Math.abs(i/size*total-n.step)*1.8)*n.velocity/128));
    const h=1+Math.sqrt(v)*23;
    return 'M'+(i*3+1)+' '+(25-h)+'v'+(h*2);
  }).join('');
  return <div className="bm-timeline">
    <svg viewBox="0 0 960 50" preserveAspectRatio="none" aria-hidden="true"><path d={path} stroke="currentColor" strokeWidth="1.9"/></svg>
    <div className="bm-bars">{span(p.bars).map(i=><button key={i} aria-pressed={bar===i} disabled={disabled} onClick={()=>jump(i)} aria-label={'Перейти к такту '+(i+1)}/>)}</div>
    {cursor!=null&&cursor>=0&&cursor<total&&<i style={{left:cursor/total*100+'%'}}/>}
  </div>;
}

function Mix({value,move}){
  const text='Бит '+(100-value)+'%, исходник '+value+'%';
  return <div className="bm-mix" role="group" aria-label="Сравнение с исходником">
    <button type="button" className="bm-center" onClick={()=>move(50)} title="Поровну" aria-label="Mix 50 на 50" aria-pressed={value===50}>
      Mix <span>50/50</span>
    </button>
    <button type="button" className="bm-left" aria-pressed={value===0} onClick={()=>move(0)}>Бит <b>{100-value}%</b></button>
    <div className="bm-fader">
      <input type="range" aria-label="Mix" aria-valuetext={text} min="0" max="100" step="1" value={value}
        onChange={e=>move(Number(e.target.value))} onDoubleClick={()=>move(50)}/>
    </div>
    <button type="button" className="bm-right" aria-pressed={value===100} onClick={()=>move(100)}><b>{value}%</b> Исходник</button>
  </div>;
}

const sampleGroups={frequent:'Частые',library:'Библиотека',design:'Дизайн',breaks:'Брейки',base:'Базовые'};
const batch=24;
function SampleSearch({label,choices,sample,audition,choose,close}){
  const dialog=useRef(null);
  const [query,setQuery]=useState(''),[source,setSource]=useState('all'),[limit,setLimit]=useState(batch);
  useEffect(()=>{
    const el=dialog.current;
    el.showModal();
    return ()=>el.close();
  },[]);
  const available=new Set(choices.map(s=>s.group||'base'));
  const results=useMemo(()=>{
    const words=query.toLowerCase().trim().split(/\s+/);
    return choices.filter(s=>{
      if(source!=='all'&&(s.group||'base')!==source)return false;
      const text=[s.name,s.label,s.id].join(' ').toLowerCase();
      return words.every(word=>text.includes(word));
    });
  },[choices,query,source]);
  return <dialog className="bm-search" ref={dialog} aria-label={'Muvs Samples · '+label}
    onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===dialog.current)close();}}>
    <div>
      <header>
        <h2>Muvs Samples <span>· {label}</span></h2>
        <button type="button" onClick={close} aria-label="Закрыть поиск"><X/></button>
      </header>
      <input type="search" aria-label="Поиск сэмплов" placeholder="Название или пак" value={query}
        onChange={e=>{setQuery(e.target.value);setLimit(batch);}}/>
      <div className="bm-filter">
        <select value={source} aria-label="Группа сэмплов" onChange={e=>{setSource(e.target.value);setLimit(batch);}}>
          <option value="all">Все группы</option>
          {Object.entries(sampleGroups).filter(([key])=>available.has(key)).map(([key,name])=>
            <option value={key} key={key}>{name}</option>)}
        </select>
        <small role="status">{results.length} из {choices.length}</small>
      </div>
      <div className="bm-results" key={source+' '+query}>
        {results.slice(0,limit).map(s=><div key={s.id} className="bm-result">
          <button type="button" className="bm-preview" aria-label={'Послушать '+(s.label||s.name)} onClick={()=>audition(s.id)}><Play/></button>
          <button type="button" className="bm-pick" aria-pressed={s.id===sample} onClick={()=>{choose(s.id);close();}}>
            <span>{s.label||s.name}<small>{sampleGroups[s.group||'base']}{s.uses>0?' · папок проектов '+s.uses:''}</small></span>
            {s.id===sample&&<Check/>}
          </button>
        </div>)}
        {results.length>limit&&<button type="button" className="bm-more" onClick={()=>setLimit(limit+batch)}>Ещё {Math.min(batch,results.length-limit)}</button>}
        {!results.length&&<p>Попробуй другое название или группу.</p>}
      </div>
    </div>
  </dialog>;
}

function Row({item,p,bank,step,start,half,change,swap,audition}){
  const [lane,label,,color]=item;
  const [search,setSearch]=useState(false);
  const choices=useMemo(()=>bank.filter(s=>s.lane===lane),[bank,lane]);
  const sample=p.samples[lane], muted=p.mute.includes(lane);
  const frequent=choices.filter(s=>s.group==='frequent');
  const base=choices.filter(s=>!s.group);
  const selected=choices.find(s=>s.id===sample);
  const extra=selected?.group&&selected.group!=='frequent'?selected:null;
  const quick=[...frequent,...base,...(extra?[extra]:[])];
  const extended=choices.length>base.length;
  function cycle(shift){
    if(!quick.length)return;
    const index=quick.findIndex(s=>s.id===sample);
    swap(lane,quick[(index+shift+quick.length)%quick.length].id);
  }
  function toggle(n){
    const rest=p.notes.filter(h=>h.lane!==lane||h.step!==n);
    if(rest.length===p.notes.length){
      rest.push({lane,step:n,offset:0,velocity:100});
      if(!muted)audition(sample);
    }
    change({...p,notes:rest});
  }
  return <div className={'bm-row'+(muted?' muted':'')} style={{'--voice':color}}>
    <div className="bm-lane">
      <button className="bm-audition" onClick={()=>audition(sample)} aria-label={'Послушать '+label}>
        <i/>{label}
      </button>
      <div className="bm-bank">
        <button onClick={()=>cycle(-1)} aria-label={'Предыдущий сэмпл '+label}><ChevronLeft/></button>
        <select aria-label={'Сэмпл '+label} title={selected?.label||selected?.name} value={sample} onChange={e=>swap(lane,e.target.value)}>
          {!!frequent.length&&<optgroup label="Muvs · Частые">
            {frequent.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
          </optgroup>}
          {!!base.length&&<optgroup label="Базовые">
            {base.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
          </optgroup>}
          {extra&&<optgroup label="Выбрано"><option value={extra.id}>{extra.name}</option></optgroup>}
        </select>
        <button onClick={()=>cycle(1)} aria-label={'Следующий сэмпл '+label}><ChevronRight/></button>
      </div>
      {extended&&<button className="bm-find" aria-haspopup="dialog" title="Muvs Samples" aria-label={'Muvs Samples · '+label} onClick={()=>setSearch(true)}><Search/></button>}
      {search&&<SampleSearch {...{label,choices,sample,audition}} choose={id=>swap(lane,id)} close={()=>setSearch(false)}/>}
      <button className="bm-muted" aria-label={'Заглушить '+label} aria-pressed={muted} onClick={()=>change({...p,mute:muted?p.mute.filter(l=>l!==lane):[...p.mute,lane]})}>
        {muted?<VolumeX/>:<Volume2/>}
      </button>
    </div>
    <div className={'bm-steps half-'+half}>
      {span(16).map(i=>{
        const n=start+i;
        const hit=p.notes.find(h=>h.lane===lane&&h.step===n);
        const uncertain=hit?.confidence!=null&&hit.confidence<60;
        return <button key={i} aria-pressed={!!hit} aria-label={label+' · шаг '+(i+1)}
          title={uncertain?'Неточное распознавание':label+' · '+(i+1)} onClick={()=>toggle(n)}
          className={(step===n?'here ':'')+(uncertain?'check':'')}
          style={{'--loud':hit?.velocity/127||0}}/>;
      })}
    </div>
  </div>;
}

export default function Beatmaker({lock}) {
  const [instrument]=useState(()=>new Instrument());
  const [mode,setMode]=useState('beat'),[index,setIndex]=useState(0);
  const personal=mode==='profile',layer=mode==='layer';
  const [kind,setKind]=useState('bass');
  const [library,setLibrary]=useState(defaults),[take,setTake]=useState(null);
  const [busy,setBusy]=useState('Загружаю звуки…'),[error,fail]=useState('');
  const [retry,setRetry]=useState(null),[recording,setRecording]=useState('');
  const [past,history]=useState([]),[dirty,mark]=useState(false);
  const [step,setStep]=useState(null),[bar,setBar]=useState(0),[half,setHalf]=useState(0);
  const [mix,setMix]=useState(0);
  const [single,setSingle]=useState(false),[sourceTime,source]=useState(null);
  const original=useRef(null),live=useRef(null),ticket=useRef(0),swaps=useRef({});
  const {bank,projects}=library;
  const playing=step!=null;
  const blocked=!!recording||!!busy;
  const p=take?.pattern;
  const duration=p?p.bars*240/p.bpm:0;
  const current=playing?Math.floor(step/16):bar;
  const side=playing?Math.floor(step%16/8):half;
  const warn=(dirty&&!!take?.id)||!!recording||!!retry;
  useEffect(()=>{
    lock(blocked);
    return ()=>lock(false);
  },[lock,blocked]);
  useEffect(()=>{
    if(!warn)return;
    function before(e){e.preventDefault();e.returnValue=true;}
    window.addEventListener('beforeunload',before);
    return ()=>window.removeEventListener('beforeunload',before);
  },[warn]);

  function halt(){
    ticket.current++;
    instrument.stop();
    original.current?.pause();
    source(null);setStep(null);
  }
  function open(data){
    halt();
    swaps.current={};
    if(data.id!==take?.id)setMix(0);
    if(!data.id)setMode('beat');
    setTake(data);live.current=data.pattern;
    setBar(0);setHalf(0);mark(false);history([]);setRetry(null);fail('');
  }
  async function load(){
    const token=++ticket.current;
    try{
      const db=await request(api);
      if(!db.bank.length)throw Error('Банк ударных ещё не подключён.');
      const data=db.projects.length?await request(api+'/takes/'+db.projects[0].id):demo(db.bank);
      if(token===ticket.current){setLibrary(db);setBusy('');open(data);}
    }catch(e){if(ticket.current===token){fail(e.message);setBusy('');}}
  }
  useEffect(()=>{
    load();
    const guard=ticket;
    return ()=>{guard.current++;instrument.close();};
    // Only load the most recent sketch on entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[instrument]);

  function begin(){
    if(layer&&(!take.name.trim()||duration>60||p.layers?.length>=8)){
      fail('Нужен бит с названием, до минуты и менее восьми слоёв.');
      return false;
    }
    if(((mode==='beat'&&dirty&&take.id)||retry)&&!window.confirm('Оставить текущий черновик без сохранения?'))return false;
    halt();fail('');return true;
  }
  async function run(label,fn){
    setBusy(label);fail('');
    try{await fn();}catch(e){fail(e.message);}
    finally{setBusy('');}
  }
  function confirmSaved(data){
    setLibrary(db=>({...db,projects:[{id:data.id,name:data.name,bpm:data.pattern.bpm,
      updated:data.updated},...db.projects.filter(t=>t.id!==data.id)]}));
    open(data);
  }
  async function processFile(file,click,bars=0){
    if(personal){
      const lane=exercises[index][0];
      if(library.profile[lane]&&!window.confirm('Заменить прежний пример?'))return;
      const body=new FormData();
      body.append('audio',file,'example');
      return run('Запоминаю звучание…',async()=>{
        const profile=await request(api+'/profile/'+lane,'POST',body);
        setLibrary(db=>({...db,profile}));
        const next=exercises.findIndex(([id],i)=>i>index&&!profile[id]);
        if(next>=0)setIndex(next);
      });
    }
    if(file.size>24*1024*1024)return fail('Файл больше 24 МБ. Выбери отрывок до минуты.');
    if(layer){
      if(!take.name.trim())return fail('Дай биту название перед записью слоя.');
      const body=new FormData();
      body.append('kind',kind);body.append('audio',file,'layer');
      setRetry({file,click});
      return run('Добавляю слой…',async()=>{
        let revision=take.revision;
        if(dirty){
          const saved=await request(api+'/takes/'+take.id,'PUT',{name:take.name,revision,pattern:p});
          setTake(saved);mark(false);revision=saved.revision;
        }
        body.append('revision',revision);
        confirmSaved(await request(api+'/takes/'+take.id+'/layers','POST',body));
        setMix(0);
        play(0,false,0);
      });
    }
    const name=file.name?.replace(/\.[^.]+$/,'').trim().slice(0,80)||'Бит '+new Date().toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
    const body=new FormData();
    body.append('name',name);body.append('bpm',click?p.bpm:0);
    body.append('click',click?'1':'0');body.append('bars',bars);body.append('audio',file,'take');
    setRetry({file,click,bars});
    await run('Разбираю удары и подбираю сэмплы…',async()=>{
      confirmSaved(await request(api+'/takes','POST',body));
    });
  }
  function remove(lane,id){
    if(!window.confirm('Удалить этот пример из профиля?'))return;
    run('Удаляю…',async()=>{
      const profile=await request(api+'/profile/'+lane,'DELETE',{id});
      setLibrary(db=>({...db,profile}));
    });
  }
  function editLayer(item,patch){
    const result={...item,...patch};
    change({...p,layers:p.layers.map(l=>l===item?result:l)},false);
    instrument.updateMix(result);
    if(playing&&('sound' in patch||'shift' in patch))play(current);
  }
  function removeLayer(item){
    if(dirty)return fail('Сначала сохрани изменения бита.');
    if(!window.confirm('Удалить этот слой и его исходник?'))return;
    halt();
    run('Удаляю…',async()=>confirmSaved(await request(api+'/takes/'+take.id+'/layers/'+item.id,'DELETE',{revision:take.revision})));
  }
  function change(next,remember=true){
    const previous=live.current;
    if(remember)history(prev=>[...prev.slice(-31),previous]);
    live.current=next;
    setTake(t=>({...t,pattern:next}));mark(true);
  }
  async function audition(id){
    try{
      await instrument.ready();
      await instrument.sample(id);
      instrument.play(id);
    }catch(e){fail(e.message);}
  }
  async function swap(lane,id){
    swaps.current[lane]=id;
    try{
      await instrument.ready();
      await instrument.sample(id);
      if(swaps.current[lane]!==id)return;
      const next=live.current;
      change({...next,samples:{...next.samples,[lane]:id}});
      if(!playing)instrument.play(id);
    }catch(e){fail(e.message);}
  }
  function moveMix(percent){
    setMix(percent);
    if(playing)instrument.setMix(percent);
    else if(sourceTime!=null){
      const at=Math.floor((sourceTime-p.origin)*(p.sourceBpm??p.bpm)/240);
      play(Math.max(0,Math.min(p.bars-1,at)),single,percent);
    }
  }
  function play(first=bar,solo=single,balance=mix){
    halt();
    const token=ticket.current;
    run('Готовлю звук…',async()=>{
      const [reference]=await Promise.all([
        take.id?instrument.reference(take.id):null,
        instrument.prepare(live.current,take.id)
      ]);
      if(ticket.current===token)instrument.start(()=>live.current,setStep,first,solo,{reference,mix:balance});
    });
  }
  function jump(n){
    setBar(n);setHalf(0);
    if(playing)play(n);
    if(sourceTime!=null)original.current.currentTime=Math.min(take.duration,p.origin+n*240/(p.sourceBpm??p.bpm));
  }
  function setTempo(bpm){
    if(!Number.isInteger(bpm)||bpm<55||bpm>200||bpm===p.bpm)return;
    halt();
    change({...p,bpm,sourceBpm:p.sourceBpm??p.bpm});
  }
  function review(){
    const active=sourceTime!=null;
    halt();
    if(active)return;
    original.current.currentTime=0;
    original.current.play().catch(()=>fail('Не удалось включить исходник.'));
  }
  function select(id){
    if(mode!=='beat'&&dirty&&take.id&&!window.confirm('Перейти без сохранения правок?'))return;
    if(!begin())return;
    run('Открываю…',async()=>open(id?await request(api+'/takes/'+id):demo(bank)));
  }
  function save(){
    halt();
    run('Сохраняю…',async()=>confirmSaved(await request(api+'/takes/'+take.id,'PUT',{
      name:take.name,pattern:p,revision:take.revision
    })));
  }
  function grid(){
    if(!window.confirm('Расставить удары из исходника заново при '+p.bpm+' BPM? Правки сетки можно отменить.'))return;
    halt();
    run('Пересчитываю сетку…',async()=>{
      const grid=await request(api+'/takes/'+take.id+'/grid?bpm='+p.bpm);
      change({...p,...grid});setBar(0);setHalf(0);
    });
  }
  if(!take)return <main className="bm bm-wait">{busy||<><p role="alert">{error}</p><button onClick={load}>Повторить</button></>}</main>;
  const url='/api/studio/beatmaker/takes/'+take.id;
  const toggleSingle=()=>{setSingle(!single);setBar(current);if(playing)play(current,!single);};
  return <main className="bm">
    <header className="bm-head">
      <h1>Beatmaker</h1>
      <select aria-label="Мои биты" value={take.id||''} onChange={e=>select(e.target.value)} disabled={blocked}>
        <option value="">Garage · Демо</option>
        {projects.map(s=><option value={s.id} key={s.id}>{s.name} · {s.bpm} BPM</option>)}
      </select>
      <div className="bm-files" hidden={personal}>
        <button disabled={blocked} onClick={()=>download(take.name+'.mid',new Blob([midi(p)],{type:'audio/midi'}))}><Download/>MIDI</button>
        <button title="Стерео WAV · 44,1 кГц · 24 бит" disabled={blocked} onClick={()=>run('Собираю WAV…',async()=>download(take.name+'.wav',await instrument.render(p,take.id)))}><FileAudio/>WAV</button>
      </div>
    </header>
    <div className="bm-modes bm-pills">
      {[['beat','Новый бит'],['layer','+ Слой'],['profile','Мои звуки']].map(([key,label])=>
        <button key={key} aria-pressed={mode===key} disabled={blocked||!!retry} onClick={()=>{
          if(key==='layer'&&!take.id){fail('Сначала запиши или загрузи свой бит.');return;}
          if(key==='layer'&&p.layers?.length>=8){fail('Уже 8 слоёв. Удали ненужный слой.');return;}
          if(key==='layer'&&duration>60){fail('Для наложений нужен луп до одной минуты.');return;}
          halt();setMode(key);fail('');
        }}>
          {label}{key==='profile'&&<small>{Object.keys(library.profile).length}/{exercises.length}</small>}
        </button>)}
    </div>
    {personal&&<Profile {...{index,setIndex,remove,blocked}} profile={library.profile}/>}
    {layer&&<LayerSetup {...{kind,setKind,duration}} bars={p.bars} disabled={blocked}/>}
    <section className="bm-source" aria-label="Новая запись">
      <Recorder key={mode} {...{instrument,begin,recording,setRecording,processFile,fail,personal,layer,duration}}
        prepareLoop={()=>instrument.prepare(p,take.id)}
        startLoop={()=>{setBar(0);setSingle(false);instrument.start(()=>live.current,setStep,0,false,{lead:.005});}} bpm={p.bpm} busy={!!busy} stopPlayback={halt}/>
      <div className="bm-tempo">
        <button aria-label="Медленнее" disabled={blocked||p.bpm<=55} onClick={()=>setTempo(p.bpm-1)}>−</button>
        <label><input aria-label="Темп" type="number" min={55} max={200} key={p.bpm} defaultValue={p.bpm} disabled={blocked}
          onKeyDown={e=>{if(e.key==='Enter')e.target.blur();}} onBlur={e=>{
            const value=Number(e.target.value);
            if(value>=55&&value<=200)setTempo(Math.round(value));
            else e.target.value=p.bpm;
          }}/>BPM</label>
        <button aria-label="Быстрее" disabled={blocked||p.bpm>=200} onClick={()=>setTempo(p.bpm+1)}>+</button>
      </div>
      <div className="bm-limit">{personal?'Пример до 10 секунд':'До 1 минуты · 24 МБ'}<br/>M4A, MP3, WAV, OGG, WebM</div>
    </section>
    {busy&&<div className="bm-message" role="status">{busy}</div>}
    {error&&<div className="bm-message failure" role="alert">{error}
      {retry&&<><button onClick={()=>processFile(retry.file,retry.click,retry.bars)}>Повторить</button>
        <button onClick={()=>download(retry.file.name||('Запись.'+(retry.file.type.includes('mp4')?'m4a':'webm')),retry.file)}>Скачать запись</button>
        <button onClick={()=>{setRetry(null);fail('');}}>Закрыть</button></>}
    </div>}
    {!personal&&<>
    <fieldset disabled={blocked} className="bm-machine">
      <div className="bm-strip">
        <div className="bm-transport">
          <button className="bm-play" onClick={()=>playing?halt():play()}>
            {playing?<Square fill="currentColor"/>:<Play fill="currentColor"/>}{playing?'Стоп':take.id?'Пуск':'Бит'}
          </button>
          {take.id&&<><audio key={take.id} ref={original} preload="none"
            onTimeUpdate={e=>{if(!e.target.paused)source(e.target.currentTime);}}
            onPlay={()=>source(0)} onEnded={()=>source(null)}>
              <source src={url+'/audio?native=1'} type={take.type}/>
              <source src={url+'/audio'} type="audio/wav"/>
            </audio>
            <button onClick={review} aria-pressed={sourceTime!=null}>{sourceTime!=null?<Pause/>:<Headphones/>}Вся запись</button></>}
        </div>
        <Timeline {...{take,step,sourceTime,jump}} bar={current} disabled={blocked}/>
        <div className="bm-pages">
          <button aria-label="Предыдущий такт" onClick={()=>jump((current+p.bars-1)%p.bars)}><ChevronLeft/></button>
          <span>Такт {two(current+1)} <small>/ {two(p.bars)}</small></span>
          <button aria-label="Следующий такт" onClick={()=>jump((current+1)%p.bars)}><ChevronRight/></button>
          <button aria-pressed={single} title="Зациклить один такт" aria-label="Зациклить один такт" onClick={toggleSingle}><Repeat1/></button>
        </div>
      </div>
      {take.id&&<Mix value={mix} move={moveMix}/>}
      {!!p.layers?.length&&<Layers pattern={p} edit={editLayer} remove={removeLayer} url={url} disabled={blocked}/>}
      <div className="bm-ruler">
        <div className="bm-groove">
          <label>Сетка <input aria-label="Привязка к сетке" type="range" min={0} max={100} value={p.quantize}
            onChange={e=>change({...p,quantize:+e.target.value},false)}/><b>{p.quantize}%</b></label>
          <div>{[0,1].map(n=><button key={n} disabled={playing} onClick={()=>setHalf(n)} aria-pressed={side===n}>{n?'9–16':'1–8'}</button>)}</div>
        </div>
        <div className={'bm-steps half-'+side}>{span(16).map(i=><span key={i} className={step%16===i&&playing?'here':''}>{i%4===0?i/4+1:'·'}</span>)}</div>
      </div>
      {lanes.map(item=><Row key={item[0]} start={current*16} half={side} {...{p,bank,step,item,change,swap,audition}}/>)}
      <div className="bm-bottom">
        <button disabled={!past.length} onClick={()=>{
          halt();change(past.at(-1),false);history(past.slice(0,-1));setBar(0);setHalf(0);
        }}><Undo2/>Отменить</button>
        <p>{p.notes.length} ударов{take.detected?.some(h=>h.personal)&&' · Свои звуки'}{take.id?' · '+clock(take.duration):' · Демо'}
          {p.notes.some(n=>n.confidence<60)&&<span> · Точка на шаге — проверь звук</span>}</p>
        {take.id?<button onClick={grid}>Пересчитать по BPM</button>:<button onClick={()=>open(demo(bank))}>Сбросить демо</button>}
      </div>
    </fieldset>
    {take.id&&<div className="bm-project">
      <input aria-label="Название бита" disabled={blocked} value={take.name} maxLength={80} onChange={e=>{setTake({...take,name:e.target.value});mark(true);}}/>
      <button disabled={blocked||!dirty||!take.name.trim()} className="s-lime" onClick={save}><Save/>{dirty?'Сохранить':'Сохранено'}</button>
      <a href={url+'/original'} download><Download/>Исходник</a>
    </div>}
    <p className="bm-guide">Нажми на клетку, чтобы добавить или убрать удар. Стрелки меняют звук на ходу.{bank.some(s=>s.group)&&' Лупа открывает Muvs Samples. Слушай кнопкой ▶ и нажми на название, чтобы выбрать звук.'} Сетка на 0% сохраняет твой ритм.</p>
    </>}
  </main>;
}
