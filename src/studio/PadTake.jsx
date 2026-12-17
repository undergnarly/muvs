import React,{useCallback,useEffect,useRef,useState} from 'react';
import {AudioLines,Check,Copy,Download,KeyRound,Laptop,RefreshCw,Smartphone,Upload,X} from 'lucide-react';
import {clock,request,stamp,versionName} from './studio';
import './pad-take.css';

const api='/padtake';
const url='/api/studio'+api;
const name=t=>t.finalTitle||t.workingTitle||t.name;
const fileSize=bytes=>bytes<1048576?Math.ceil(bytes/1024)+' КиБ':
    (bytes/1048576).toLocaleString('ru-RU',{maximumFractionDigits:1})+' МиБ';

async function send(file,track,version,progress) {
    const path=api+'/uploads/'+crypto.randomUUID();
    const {offsets}=await request(path,'POST',{track,version,files:{archive:file.size}});
    let offset=offsets.archive;
    while(offset<file.size){
        const end=Math.min(offset+4194304,file.size);
        const response=await fetch('/api/studio'+path+'/archive/'+offset,{
            method:'PUT',body:file.slice(offset,end),headers:{'X-Muvs-Studio':'1','Content-Type':'application/octet-stream'}
        });
        if(response.status===401)window.dispatchEvent(new Event('studio-expired'));
        const result=await response.json().catch(()=>null);
        if(!response.ok||result?.offset!==end)throw Error(result?.error||'Проверь соединение и выбери файл ещё раз');
        offset=end;
        progress(Math.floor(offset*100/file.size));
    }
    await request(path+'/finish','POST');
}

function Keys({keys,reload,close}) {
    const dialog=useRef(null);
    const [secret,setSecret]=useState(null),[busy,setBusy]=useState(false);
    const [confirm,setConfirm]=useState(''),[message,setMessage]=useState('');
    useEffect(()=>{dialog.current.showModal();},[]);
    async function change(role,remove) {
        setBusy(true);setMessage('');setConfirm('');
        try{
            const {token}=await request(api+'/keys/'+role,remove?'DELETE':'POST');
            setSecret(token?{role,token}:null);
            await reload();
        }catch(e){setMessage(e.message);}
        finally{setBusy(false);}
    }
    return <dialog className="pt-keys" ref={dialog} onClose={close} aria-label="Устройства Pad Take">
        <div className="s-between"><h2>Устройства Pad Take</h2><button className="s-icon" aria-label="Закрыть" onClick={close}><X/></button></div>
        {Object.entries({phone:'Телефон',agent:'Ноутбук с Ableton'}).map(([role,label])=>
            <section key={role}>
                <h3>{role==='phone'?<Smartphone/>:<Laptop/>} {label}</h3>
                <p>{role==='phone'?'Скачивает проекты и отправляет записи.':'Видит список треков и загружает проекты .padtake.'}</p>
                {keys[role]&&<small>Ключ создан {stamp(keys[role])}</small>}
                {secret?.role===role?<div className="pt-code">
                    <code>{secret.token}</code>
                    <p>{role==='phone'?'Вставь ключ в Pad Take → Проекты → Подключить Studio.':'Сохрани ключ в MUVS_PADTAKE_AGENT на ноутбуке.'} После закрытия ключ скрывается.</p>
                    <button className="s-lime" onClick={async()=>{
                        try{await navigator.clipboard.writeText(secret.token);setMessage('Ключ скопирован');}
                        catch{setMessage('Выдели и скопируй ключ вручную');}
                    }}><Copy/> Скопировать</button>
                </div>:confirm===role?<div>
                    <p>Текущий ключ перестанет работать. Записи останутся в Studio.</p>
                    <div className="pt-actions">
                        <button className="s-secondary" disabled={busy} onClick={()=>setConfirm('')}>Отмена</button>
                        <button className="s-secondary" disabled={busy} onClick={()=>change(role,true)}>Отозвать</button>
                        <button className="s-lime" disabled={busy} onClick={()=>change(role,false)}>Заменить</button>
                    </div>
                </div>:<button className="s-secondary" disabled={busy||!!secret}
                    onClick={()=>keys[role]?setConfirm(role):change(role,false)}>{keys[role]?'Управлять ключом':'Создать ключ'}</button>}
            </section>)}
        <div role="status">{message}</div>
    </dialog>;
}

function Take({take:t}) {
    const path=url+'/takes/'+t.id, stats=t.timing;
    return <article className="pt-take">
        <div className="s-between">
            <div><h3>{t.name}</h3><small>{stamp(t.date)} · {clock(t.durationMs/1000)} {t.bpm?' · '+t.bpm+' BPM':''}</small></div>
            {stats&&<strong>{stats.score}%</strong>}
        </div>
        {stats&&<p>Вовремя {stats.inTime} из {stats.total} · Раньше {stats.early} · Позже {stats.late} · Пропуски {stats.missed} · Лишние {stats.extra}</p>}
        <div className="pt-actions">
            <audio controls preload="none" src={path+'/wav?play=1'} aria-label={'Воспроизвести '+t.name}
                onPlay={e=>document.querySelectorAll('.pt-take audio').forEach(a=>{if(a!==e.target)a.pause();})}/>
            <a className="s-chip" href={path+'/midi'}><Download/> MIDI</a>
            <a className="s-chip" href={path+'/wav'}><Download/> WAV</a>
        </div>
    </article>;
}

export default function PadTake({db,collection,lock}) {
    const [state,setState]=useState(null),[error,setError]=useState(''),[keys,setKeys]=useState(false);
    const [selected,select]=useState(location.hash.slice(1)),[version,setVersion]=useState('');
    const [progress,setProgress]=useState(null),[query,search]=useState('');
    const file=useRef(null), sequence=useRef(0);
    const busy=progress!==null;
    const reload=useCallback(async()=>{
        const token=++sequence.current;
        try{
            const [projects,takes,keys]=await Promise.all(['/projects','/takes','/keys'].map(path=>request(api+path)));
            if(token===sequence.current){setState({...projects,...takes,keys});setError('');}
        }catch(e){if(token===sequence.current)setError(e.message);}
    },[]);
    useEffect(()=>{
        reload();
        const refresh=()=>{if(!document.hidden)reload();};
        const timer=setInterval(refresh,30000);
        document.addEventListener('visibilitychange',refresh);
        return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};
    },[reload]);
    const tracks=db.tracks.filter(t=>!collection||t.collection===collection.id);
    const track=tracks.find(t=>t.id===selected)||tracks.find(t=>state?.projects.some(p=>p.track===t.id))||tracks[0];
    const projects=state?.projects.filter(p=>p.track===track?.id)||[];
    const release=t=>db.collections.find(c=>c.id===t.collection)?.name;
    const filtered=tracks.filter(t=>(name(t)+' '+release(t)).toLowerCase().includes(query.toLowerCase()));
    async function upload(e){
        const archive=e.target.files[0];
        e.target.value='';
        if(busy||!archive)return;
        if(!/\.padtake$/i.test(archive.name)||archive.size>600*1048576||!archive.size)return setError('Выбери .padtake до 600 МиБ');
        lock(true);setProgress(0);setError('');
        try{await send(archive,track.id,version,setProgress);await reload();}
        catch(e){setError(e.message);}
        finally{setProgress(null);lock(false);}
    }
    return <main className="pt-page">
        <div className="s-between pt-heading">
            <h1>Pad Take</h1>
            <div className="s-row"><button className="s-icon" title="Обновить" onClick={reload}><RefreshCw/></button>
                <button className="s-secondary" disabled={!state||busy} onClick={()=>setKeys(true)}><KeyRound/> Устройства</button></div>
        </div>
        {error&&<p className="pt-error" role="alert">{error}</p>}
        {keys&&<Keys keys={state.keys} close={()=>setKeys(false)} reload={reload}/>}
        {!state?<p>Загружаю проекты…</p>:!track?<p>Добавь трек в релиз, чтобы загрузить первый проект.</p>:
        <div className="pt-desk">
            <aside>
                <input type="search" aria-label="Поиск трека" placeholder="Найти трек" value={query} onChange={e=>search(e.target.value)}/>
                <div className="pt-list">
                    {filtered.map(t=>{
                        const count=state.projects.filter(p=>p.track===t.id).length;
                        return <button key={t.id} disabled={busy} aria-pressed={t===track} onClick={()=>{
                            select(t.id);setVersion('');history.replaceState(null,'','#'+t.id);
                        }}>
                            <span>{name(t)}<small>{release(t)}</small></span>
                            {count>0&&<b><AudioLines/> {count}</b>}
                        </button>;
                    })}
                    {!filtered.length&&<p>Треков не найдено</p>}
                </div>
            </aside>
            <section>
                <small>{release(track)}</small>
                <h2>{name(track)}</h2>
                <div className="pt-actions pt-transfer">
                    <select value={version} disabled={busy} onChange={e=>setVersion(e.target.value)} aria-label="Связать с рендером">
                        <option value="">Без привязки к рендеру</option>
                        {track.versions.map(v=><option key={v.id} value={v.id}>{versionName(track,v)} · {v.name||stamp(v.date)}</option>)}
                    </select>
                    <input ref={file} type="file" hidden accept=".padtake" onChange={upload}/>
                    <button className="s-lime" disabled={busy} onClick={()=>file.current.click()}><Upload/>
                        {busy?(progress===100?'Проверяю архив…':progress+'%'):'Загрузить .padtake'}</button>
                </div>
                {!projects.length&&<p className="pt-empty">Загрузи проект с сэмплами и подложкой. На телефоне открой «Проекты» и выбери его в Muvs Studio. Записанные дубли появятся здесь.</p>}
                {projects.map(p=>{
                    const takes=state.takes.filter(t=>t.project===p.id);
                    const v=track.versions.find(v=>v.id===p.version);
                    return <section key={p.id} className="pt-project">
                        <div className="s-between"><h3>{p.name}</h3>
                            <a className="s-chip" href={url+'/projects/'+p.id+'/archive'}><Download/> {fileSize(p.files.archive)}</a></div>
                        <p>{stamp(p.created)} {v&&' · '+versionName(track,v)} · {p.bpm} BPM · Пэды {p.pads}/8 {p.backing&&' · Фон'} {p.reference&&' · MIDI'}</p>
                        {takes.length?takes.map(t=><Take key={t.id} take={t}/>):<small className="s-row"><Check/> Доступен в приложении. Дублей пока нет.</small>}
                    </section>;
                })}
            </section>
        </div>}
    </main>;
}
