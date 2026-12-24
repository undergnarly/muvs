import React, {useEffect,useRef,useState} from 'react';
import {AudioLines, Bookmark, CalendarDays, ChevronRight, CirclePlus, Clapperboard, Download, Drum, Headphones, Layers, ListChecks, ListFilter, ListMusic, LockKeyhole, LogOut, MessageSquare, Music2, NotebookText, Pause, Play, Plus, RefreshCw, Search, X} from 'lucide-react';
import {request,pad,clock,primary,openNotes,statuses} from './studio';
import Deck from './Deck';
import Night from './Night';
import Notifications from './Notifications';
import {localDay,monthlyCollection} from './planning/model';
import './studio.css';
import './monitor.css';
import './workspace.css';
const Mastering=React.lazy(()=>import('./mastering/Mastering.jsx'));
const Planner=React.lazy(()=>import('./planning/Planner.jsx'));
const PadTake=React.lazy(()=>import('./PadTake.jsx'));
const DJMixes=React.lazy(()=>import('./dj/DJMixes.jsx'));
const Beatmaker=React.lazy(()=>import('./beatmaker/Beatmaker.jsx'));
const Lyrics=React.lazy(()=>import('./lyrics/Lyrics.jsx'));
const pages=[['','Релизы',Headphones],['lyrics','Тексты',NotebookText],['beatmaker','Beatmaker',Drum],['dj','DJ-миксы',ListMusic],['mastering','Мастеринг',AudioLines],['padtake','Pad Take',Layers],['content','Контент',Clapperboard],['calendar','Календарь',CalendarDays]];
const section=location.pathname.replace(/\/$/,'').toLowerCase().split('/')[3]||'';
const initial=new URLSearchParams(location.search);
const planning=section==='content'||section==='calendar';
const notes=initial.get('view')==='notes';
function route(key,cid){
    const url=new URL('/admin/studio'+(key?'/'+key:''),location.origin);
    if(cid&&key!=='lyrics')url.searchParams.set('release',cid);
    return url.pathname+url.search;
}

const title = t => t.finalTitle || t.workingTitle || t.name;
const dateLabel = d => new Date(d+'T00:00:00').toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
function Brand(){return <div className="s-brand"><i/><b>MUVS</b><span>Studio</span></div>;}
function Etching({compact=false}) {
    return <svg className="s-art" viewBox="0 0 330 200" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
        {Array.from({length:48},(_,i)=><ellipse key={i} fill="none" stroke="currentColor" strokeWidth="1.05"
            rx={compact?80+i*1.38:114+i*.7} ry={compact?44+i*1.4:39+i*1.22}
            cx={173+Math.sin(i*.095)*23} cy={101+Math.cos(i*.073)*27}
            transform={`rotate(${(compact?-43:-30)+i*1.48} 174 100)`}/>)}
    </svg>;
}
function Login({reload}) {
    const [error,setError]=useState(''), [busy,setBusy]=useState(false);
    async function enter(e) {
        e.preventDefault();const form=e.currentTarget;setBusy(true);setError('');
        try {
            const resp=await fetch('/api/auth/validate-pin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:form.elements.pin.value})});
            form.reset();
            if(!resp.ok)throw new Error(resp.status===429?'Слишком много попыток. Попробуй позже.':resp.status===401?'Проверь PIN админки':'Вход временно недоступен');
            await reload();
        }catch(err){setError(err.message);}
        finally{setBusy(false);}
    }
    return <main className="s-login"><Brand/><div className="s-gate"><Etching/><form onSubmit={enter}>
        <span className="s-kicker"><LockKeyhole/> Закрытая студия</span>
        <h1>Твоя студия</h1><p>Релизы, тексты, мастеринг, контент и календарь.</p>
        <label>PIN админки MUVS<input autoFocus name="pin" type="password" required autoComplete="current-password" placeholder="Введите PIN"/></label>
        {error&&<p role="alert">{error}</p>}<button disabled={busy} className="s-lime">Войти в студию <ChevronRight/></button>
    </form></div></main>;
}
function Create({collection,onClose,onSuccess}) {
    const [error,setError]=useState('');
    const submit=async e=>{
        e.preventDefault();
        const fields=Object.fromEntries(new FormData(e.currentTarget));
        if(!collection)fields.target=Number(fields.target);
        try{onSuccess(await request(collection?'/collections/'+collection.id+'/tracks':'/collections','POST',fields));}
        catch(err){setError(err.message);}
    };
    return <div className="s-modal"><form className="s-card" onSubmit={submit}>
        <div className="s-between"><h2>{collection?'Новый трек':'Новый раздел'}</h2><button type="button" onClick={onClose} aria-label="Закрыть"><X/></button></div>
        <label>{collection?'Рабочее название':'Название'}<input name="name" maxLength={80} required autoFocus/></label>
        {collection?<label>BPM<input type="number" step="0.01" min="1" max="999" name="bpm"/></label>:<>
            <label>Формат<input name="kind" defaultValue="EP" maxLength={40} placeholder="EP, микстейп, бутлеги, дабплейты"/></label>
            <div className="s-row"><label>Начало<input type="date" name="start" required/></label><label>Окончание<input name="end" type="date" required/></label></div>
            <label>Сколько треков отобрать<input type="number" name="target" min="0" max="200" defaultValue="15"/></label></>}
        {error&&<p role="alert">{error}</p>}<button className="s-lime">Создать</button>
    </form></div>;
}
export default function Studio() {
    const [db,setDb]=useState(null),[expired,setExpired]=useState(false),[error,setError]=useState('');
    const [cid,setCid]=useState(initial.get('release')||(planning||section==='dj'?'all':'')),[id,setId]=useState(location.hash.slice(1)),[page,setPage]=useState(notes?'notes':'all');
    const [switchLocked,lock]=useState(false);
    const [query,setQuery]=useState(''), [sort,setSort]=useState('start'),[create,setCreate]=useState(null);
    const [open,setOpen]=useState(false),[play,setPlay]=useState(null),[busy,setBusy]=useState(false);
    const [fresh,setFresh]=useState(false);
    const deck=useRef(), toast=useRef();
    const receive=React.useCallback(next=>{
        setDb(prev=>prev&&(next.revision||0)>=(prev.revision||0)?next:prev);
        setFresh(false);
    },[]);
    const fail=msg=>{clearTimeout(toast.current);setError(msg);toast.current=setTimeout(()=>setError(''),8500);};
    const reload=React.useCallback(async()=>{
        try{
            const next=await request();setExpired(false);setError('');setFresh(false);setDb(next);
            const shared=!planning&&next.tracks.find(t=>t.id===location.hash.slice(1));
            if(shared){
                setCid(shared.collection);setOpen(!section);
                const version=initial.get('version');
                if(!section&&version&&shared.versions.some(v=>v.id===version))setPlay({id:shared.id,review:{version}});
            }
        }catch(err){setError(err.message);}
    },[]);
    useEffect(()=>{
        document.getElementById('splash-screen')?.remove();document.documentElement.classList.add('studio-page');
        document.title='MUVS Studio';
        const reset=()=>{setExpired(true);setDb(null);setPlay(null);setCreate(null);};
        window.addEventListener('studio-expired',reset);
        reload();
        return ()=>{clearTimeout(toast.current);window.removeEventListener('studio-expired',reset);};
    },[reload]);
    useEffect(()=>{
        if(!db)return;
        let pending=false,disposed=false;
        const probe=async()=>{
            if(document.hidden||pending)return;
            pending=true;
            try{
                const r=await request('/revision');
                if(!disposed&&(fresh||r.revision>(db.revision||0))){
                    const next=await request();
                    if(!disposed)receive(next);
                }
            }catch{/* Retry on the next foreground check. */}
            finally{pending=false;}
        };
        if(fresh)probe();
        const interval=setInterval(probe,15000);
        window.addEventListener('focus',probe);
        document.addEventListener('visibilitychange',probe);
        return()=>{disposed=true;clearInterval(interval);window.removeEventListener('focus',probe);document.removeEventListener('visibilitychange',probe);};
    },[db,fresh,receive]);
    const unread=React.useMemo(()=>db?.tracks.flatMap(t=>t.versions.filter(v=>v.uploadedAt&&!v.seenAt).map(()=>t.id))||[],[db]);
    useEffect(()=>{document.title=(unread.length?'('+unread.length+') ':'')+pages.find(p=>p[0]===section)[1]+' · MUVS Studio';},[unread.length]);
    // Anchor the month when the page opens. Never switch an active player at midnight.
    const [openedOn]=useState(localDay);
    const collection=section&&cid==='all'?null:db&&monthlyCollection(db,cid,openedOn);
    const scope=collection?.id||'all';
    const cycles=useRef(null),signedIn=!!db;
    useEffect(()=>{
        if(!signedIn)return;
        const current=document.querySelector('.s-unified nav [aria-current="page"]');
        const nav=current?.parentElement;
        if(nav&&current.getBoundingClientRect().right>nav.getBoundingClientRect().right){
            nav.scrollLeft+=current.getBoundingClientRect().right-nav.getBoundingClientRect().right+12;
        }
    },[signedIn]);
    useEffect(()=>{
        const row=cycles.current,active=row?.querySelector('[aria-pressed=true]');
        if(!active)return;
        const x=active.getBoundingClientRect().left-row.getBoundingClientRect().left;
        if(x<0||x+active.offsetWidth>row.clientWidth)row.scrollLeft+=x-8;
    },[scope,open,signedIn]);
    const tracks=(db?.tracks||[]).filter(t=>t.collection===collection?.id);
    const selected=tracks.filter(t=>t.selected).length;
    const playable=tracks.filter(t=>t.versions.length);
    const ready=tracks.filter(t=>t.versions.length>1);
    const issues=tracks.filter(t=>openNotes(t).length);
    const filters={all:['Все',tracks],yes:['Отбор',tracks.filter(t=>t.selected)],notes:['Правки',issues],audio:['С аудио',playable],ab:['A/B',ready],missing:['Без аудио',tracks.filter(t=>!t.versions.length)]};
    const include=t=>{
        const s=query.trim().toLowerCase();
        if(!s)return true;
        if(/^[№#]?\d+$/.test(s))return t.number===Number(s.replace(/[№#]/,''))||t.bpm===Number(s);
        return [t.name,t.workingTitle,t.finalTitle,t.hook,t.tags,t.key,t.group,t.structure,...(t.notes||[]).map(n=>n.text)].join(' ').toLowerCase().includes(s);
    };
    const order={start:(a,b)=>(a.id===collection?.focus?-1:b.id===collection?.focus?1:Number(!!b.versions.length)-Number(!!a.versions.length))||a.number-b.number,
        num:(a,b)=>a.number-b.number,priority:(a,b)=>['high','normal','low'].indexOf(a.priority||'normal')-['high','normal','low'].indexOf(b.priority||'normal')||(b.rating||0)-(a.rating||0),
        bpm:(a,b)=>(a.bpm||999)-(b.bpm||999),stars:(a,b)=>(b.rating||0)-(a.rating||0),new:(a,b)=>(b.updated||b.versions[0]?.date||'').localeCompare(a.updated||a.versions[0]?.date||'')};
    const visible=filters[page][1].filter(include).sort(order[sort]);
    const track=tracks.find(t=>t.id===id)||tracks.find(t=>t.id===collection?.focus)||tracks[0];
    function show(t,autoplay=false) {
        if(!t)return;
        setId(t.id);setOpen(true);history.replaceState(null,'','#'+t.id);
        if(autoplay && t.versions.length)setPlay({id:t.id,key:Date.now()});else if(t!==track)setPlay(null);
        if(matchMedia('(max-width: 900px)').matches)window.scrollTo(0,0);
    }
    function shift(step,automatic=false) {
        let idx=visible.findIndex(t=>t.id===track.id);
        if(idx===-1)return;
        while(visible[idx+=step])if(visible[idx].versions.length) {
            show(visible[idx],true);
            document.getElementById('row-'+visible[idx].id)?.scrollIntoView({block:'nearest'});
            return;
        }
        if(!automatic)fail('В этом направлении больше нет записей');
    }
    function openVersion(t,v) {
        if(section){
            if(!switchLocked)location.assign('/admin/studio?version='+encodeURIComponent(v.id)+'#'+t.id);
            return false;
        }
        if(t.id!==track?.id){
            if(document.querySelector('.s-deck [data-draft=true]')&&
               !window.confirm('В открытом треке есть несохранённые изменения. Перейти к другому треку без сохранения?'))return false;
        }
        setCid(t.collection);setPage('all');setQuery('');show(t);
        setPlay({id:t.id,review:{version:v.id}});
        return true;
    }
    const update=async(t,sub,method,body)=>{
        try {
            setBusy(true);
            const r=await request('/tracks/'+t.id+sub,method,body);
            setDb(prev=>{
                if(!prev)return prev;
                return {...prev,revision:Math.max(prev.revision||0,r.revision),tracks:prev.tracks.map(old=>old.id===r.track.id&&(old.revision||0)<r.track.revision?r.track:old)};
            });
            if(r.revision>(db.revision||0)+1)setFresh(true);
            return r.track;
        } catch(err){fail(err.message);return null;}
        finally{setBusy(false);}
    };
    const patch=(t,fields)=>update(t,'','PATCH',{revision:t.revision||0,patch:fields});
    const reset=(key=scope)=>{setQuery('');setPage('all');setOpen(false);setSort('start');setId('');setPlay(null);history.replaceState(null,'',route(section,key));};
    const changeCollection=k=>{
        if(switchLocked)return;
        if(document.querySelector('.s-deck [data-draft=true]')&&!window.confirm('Переключить релиз без сохранения черновика?'))return;
        if(section&&k===scope){location.assign(route(section,k));return;}
        reset(k);setCid(k);
    };
    const logout=async()=>{
        try{const res=await fetch('/api/auth/session',{method:'DELETE'});if(!res.ok)throw Error();location.replace('/admin/studio');}
        catch{fail('Не удалось завершить сессию. Повтори выход.');}
    };
    return <div className={'studio'+(open?' s-open':'')}>
        {expired?<Login reload={reload}/>:!db?<div className="s-wait"><Brand/><span>{error||'Загружаю студию…'}</span>{error&&<button onClick={reload}>Повторить</button>}</div>:<>
        <header className="s-header s-unified"><a href={route('',scope)} aria-label="Релизы MUVS Studio"><Brand/></a>
            <nav aria-label="Студия">{pages.map(([key,label,Icon])=>
                <a key={key} className={section===key?'s-current':''} aria-current={section===key?'page':undefined}
                    href={route(key,scope)+(!section&&['mastering','padtake'].includes(key)&&open&&track?'#'+track.id:'')}>
                    {React.createElement(Icon)}{label}</a>)}<a href="/admin/work"><ListChecks/>Work</a></nav>
            <div className="s-row"><a href="/admin" className="s-desktop s-quiet">Админка</a>
                <button className={'s-icon s-note-link'+(page==='notes'?' lit':'')} aria-label="Правки" title="Правки" disabled={switchLocked} onClick={()=>{
                    if(section){location.assign(route('',scope)+'&view=notes');return;}
                    setPage('notes');setQuery('');setOpen(false);if(issues[0])setId(issues[0].id);
                }}><ListChecks/>{issues.length>0&&<small>{issues.reduce((s,t)=>s+openNotes(t).length,0)}</small>}</button>
                <button title="Скачать список решений и заметок" className="s-icon" onClick={()=>location.assign('/api/studio/feedback')}><Download/></button>
                <Notifications tracks={db.tracks} {...{openVersion,receive,fail}}/>
                <button className="s-icon" disabled={switchLocked} title="Выйти" onClick={logout}><LogOut/></button></div>
        </header>
        <span className="s-announcement" role="status">{unread.length?'Непрочитанных версий · '+unread.length:''}</span>
        {fresh&&<button className="s-refresh" onClick={reload}><RefreshCw/> Есть изменения на другом устройстве. Обновить</button>}
        {section!=='beatmaker'&&section!=='lyrics'&&<section className="s-cycles" aria-label="Выбор релиза" ref={cycles}>
            {section&&<button className="s-create s-all" disabled={switchLocked} aria-pressed={scope==='all'} onClick={()=>changeCollection('all')}><Layers/>Все релизы</button>}
            {db.collections.map(c=>{
                const songs=db.tracks.filter(t=>t.collection===c.id),active=collection?.id===c.id;
                return <button key={c.id} disabled={switchLocked} aria-pressed={active} className={'s-release '+(active?'active ':'')+(c.id==='vault'?'vault':'')} onClick={()=>changeCollection(c.id)}>
                    <Etching compact={c.id==='vault'}/><span className="s-kicker">{active?<i/>:<Music2/>}{c.kind}</span>
                    <strong>{c.name}</strong><span>{dateLabel(c.start)} — {dateLabel(c.end)} {c.end.slice(0,4)}<b/> {songs.length} тр.</span></button>;
            })}
            <button className="s-create" disabled={switchLocked} onClick={()=>setCreate('section')}><CirclePlus/>Раздел</button>
        </section>}
        {section?<React.Suspense fallback={<p className="s-empty">Загружаю раздел…</p>}>
            {section==='lyrics'?<Lyrics lock={lock}/>:
                section==='beatmaker'?<Beatmaker lock={lock}/>:
                section==='dj'?<DJMixes key={scope} db={db} collection={collection} lock={lock}/>:
                section==='padtake'?<PadTake key={scope} db={db} collection={collection} lock={lock}/>:
                section==='mastering'?<Mastering key={scope} db={db} collection={collection} lock={lock}/>:
                <Planner key={scope} db={db} collection={collection} section={section} lock={lock}/>}
        </React.Suspense>:collection?<main className="s-grid">
            <section className="s-library">
                <div className="s-between s-listhead"><h2>Треки <span>{tracks.length}</span></h2>
                    <div className="s-row"><span className="s-quiet">{playable.length} с аудио</span><button className="s-icon" onClick={()=>setCreate('track')} title="Добавить трек"><Plus/></button></div></div>
                {collection.target>0&&<div className="s-progress"><div><i style={{width:Math.min(100,selected*100/collection.target)+'%'}}/></div><span>В отборе <b>{selected} / {collection.target}</b></span></div>}
                    {collection.id==='dec-26'&&<Night tracks={tracks} paused={!!db.nightPaused} setDb={setDb}
                        busy={busy} fail={fail} show={t=>{setPage('notes');setQuery('');show(t);}}/>}
                <div className="s-filters"><label className="s-find"><Search/><input type="search" placeholder="Трек, номер, BPM, тег" value={query} onChange={e=>setQuery(e.target.value)} aria-label="Поиск"/></label>
                    <label className="s-sort"><ListFilter/><select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Сортировка"><option value="start">С аудио</option><option value="num">Номер</option><option value="new">Новые</option><option value="stars">Оценка</option><option value="priority">Приоритет</option><option value="bpm">BPM</option></select></label></div>
                <div className="s-chips">{Object.entries(filters).map(([k,[label,items]])=><button key={k} className={page===k?'active':''} onClick={()=>setPage(k)}>{label}<small>{items.length}</small></button>)}</div>
                <div className="s-list">
                    {visible.map(t=>{
                        const v=primary(t),current=t===track,n=openNotes(t);
                        return <article key={t.id} id={'row-'+t.id} className={current?'active':''}>
                            <button className="s-listplay" disabled={!v} aria-label={'Воспроизвести '+title(t)} onClick={()=>current&&deck.current?deck.current.toggle():show(t,true)}>
                                {current&&play?.playing?<Pause fill="currentColor"/>:v?<Play fill="currentColor"/>:<Music2/>}</button>
                            <button className="s-song" onClick={()=>show(t)}>
                                <span className="s-trackname"><small>{pad(t.number)}</small> {title(t)} {t.priority==='high'&&<i/>}</span>
                                <span className="s-under">{unread.includes(t.id)&&<b className="lit">Новая версия · </b>}{page==='notes'&&n.length?n[0].text||'Голосовая заметка':t.hook||statuses[t.status||'listen']}</span>
                            </button>
                            <span className="s-tiny">{n.length>0?<span><MessageSquare/>{n.length}</span>:t.rating?<em>★ {t.rating}</em>:t.versions.length>1?<span>{t.versions.length} вер.</span>:null}</span>
                            <button className="s-stats" onClick={()=>show(t)}>{t.bpm||'—'}<small>{v?clock(v.duration):'Без MP3'}</small></button>
                            <button className={'s-icon s-save '+(t.selected?'active':'')} disabled={busy} title="В отбор" aria-label={'Отбор '+title(t)} aria-pressed={!!t.selected} onClick={()=>patch(t,{selected:!t.selected})}><Bookmark fill={t.selected?'currentColor':'none'}/></button>
                        </article>;
                    })}
                    {!visible.length&&<p className="s-empty">{page==='notes'?'Открытых правок нет.':collection.reserved?.find(item=>item.number===Number(query))?.label||'Нет треков по этим условиям.'}</p>}
                </div>
            </section>
            <section className="s-focus">
                {track?<Deck key={track.id} ref={deck} track={track} busy={busy} patch={data=>patch(track,data)} update={(...args)=>update(track,...args)}
                    onStep={shift} playRequest={play?.id===track.id?play.key:null} reviewRequest={play?.id===track.id?play.review:null}
                    onPlayback={yes=>setPlay(p=>({...p,playing:yes}))}
                    back={()=>setOpen(false)} fail={fail} notesMode={page==='notes'}/>:<button className="s-addempty" onClick={()=>setCreate('track')}><Plus/> Добавить первый трек</button>}
            </section>
        </main>:<div className="s-empty"><p>В студии ещё нет треков.</p><button onClick={reload}>Обновить</button></div>}
        {create&&<Create collection={create==='track'?collection:null} onClose={()=>setCreate(null)} onSuccess={next=>{setDb(next);if(create==='track'){setQuery('');setPage('all');show(next.tracks.at(-1));}else changeCollection(next.collections[0].id);setCreate(null);}}/>}
        {error&&<div className="s-toast" role="alert">{error}<button className="s-icon" onClick={()=>setError('')}><X/></button></div>}
        </>}
    </div>;
}
