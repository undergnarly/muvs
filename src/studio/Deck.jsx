import React, {useState,useEffect,useRef,useImperativeHandle,forwardRef} from 'react';
import {ArrowLeft, Bookmark, FileMusic, Pause, Play, Plus, Repeat, SkipBack, SkipForward, Star, Volume2} from 'lucide-react';
import {clock,primary,stamp,pad,versionName,source,statuses,priorities,openNotes,reference} from './studio';
import {Details,Notes,Structure,Versions} from './Panels';
import MixReport from './MixReport';
import MeterBar from './MeterBar';
import {forget,resumeMeters} from './meters';

function resolved(v,masters){
    return v?.masterPreview&&masters[v.id]?{...v,...v.masterPreview,isMaster:true}:v;
}

let listeningVolume=.76, equalize=true;
function Wave({v,time,seek,track}) {
    const ratio=100*Math.max(0,Math.min(1,time/v.duration));
    const path=v.wave.map((h,i)=>`M${i*2+1} ${50-Math.max(h,3)/2}v${Math.max(h,3)}`).join('');
    const lanes=track.markers?.filter(m=>!v.local&&m.seconds>=0&&m.seconds<v.duration)||[];
    const cues=(track.notes||[]).filter(n=>n.time!=null&&n.version===v.id);
    return <div className="s-wave">
        <div className="s-ticks">{[0,.25,.5,.75,1].map(p=><span key={p}>{clock(v.duration*p)}</span>)}</div>
        <div className="s-shape">
            {[false,true].map(active=><svg key={String(active)} viewBox={`0 0 ${v.wave.length*2} 100`} preserveAspectRatio="none" className={active?'s-progresswave':''} style={active?{clipPath:`inset(0 ${100-ratio}% 0 0)`}:{}}>
                <path fill="none" strokeWidth={v.wave.length>320?'1.42':'1.5'} stroke="currentColor" d={path}/>
            </svg>)}
            <div className="s-linehead" style={{left:ratio+'%'}}/>
            <input type="range" min="0" max={v.duration} step=".02" value={Math.min(time,v.duration)} onChange={e=>seek(Number(e.target.value))} aria-label="Позиция в треке"/>
            {cues.map(n=><button key={n.id} title={clock(n.time)+' '+(n.text||'Голосовая заметка')} className={n.done?'done':''} style={{left:Math.min(99,n.time/v.duration*100)+'%'}} onClick={()=>seek(n.time)}/>)}
        </div>
        <div className="s-markers">{lanes.map((m,i)=><button key={i} title={'Ориентир из Live · '+m.name+' · '+clock(m.seconds)} style={{left:m.seconds/v.duration*100+'%'}} onClick={()=>seek(m.seconds)}>{m.name}</button>)}</div>
    </div>;
}
const Deck=forwardRef(function Deck({track:t,busy,patch,update,onStep,playRequest,reviewRequest,onPlayback,back,fail,notesMode},ref) {
    const audio=useRef(null), fileInput=useRef(null), last=useRef(null), command=useRef(0);
    const first=useRef(null),second=useRef(null),pendingSeek=useRef(null);
    const [a,setA]=useState(t.preferred),[b,setB]=useState(primary(t)?.basedOn||t.versions.find(v=>v.id!==t.preferred)?.id||''),[side,setSide]=useState('A');
    const [local,setLocal]=useState(null),[playing,setPlaying]=useState(false),[time,setTime]=useState(0);
    const [volume,setVolume]=useState(listeningVolume),[match,setMatch]=useState(equalize),[loop,setLoop]=useState(null);
    const [tab,setTab]=useState('notes');
    const va=t.versions.find(v=>v.id===a)||primary(t),vb=local?.id===b?local:t.versions.find(v=>v.id===b);
    const [masters,setMasters]=useState({});
    const mix=side==='B'&&vb?vb:va;
    const current=resolved(mix,masters);
    const positionNow=()=>pendingSeek.current?.time??audio.current?.currentTime??time;
    const level=React.useCallback(v=>volume*(match&&Number.isFinite(v?.lufs)?Math.min(1,10**((-16-v.lufs)/20)):1),[match,volume]);
    const jump=React.useCallback((v,where,start)=>{
        if(!v||!audio.current)return;
        const old=audio.current,spare=old===first.current?second.current:first.current;
        const url=source(v),k=++command.current;
        const el=spare.getAttribute('src')===url?spare:old;
        if(start)resumeMeters(el);
        if(old!==el){audio.current=el;old.pause();}
        if(el.getAttribute('src')!==url||el.error)el.src=url;
        el.volume=level(v);
        const sec=Math.max(0,Math.min(where,v.duration-.05));
        pendingSeek.current=el.readyState===0?{el,time:sec}:null;
        el.currentTime=sec;setTime(sec);
        if(start)el.play().catch(err=>{if(k===command.current&&err.name!=='AbortError')fail('Воспроизведение не началось. Проверь доступ и нажми ▶ ещё раз.');});
        else {el.pause();setPlaying(false);onPlayback(false);}
    },[fail,level,onPlayback]);
    function toggle() {
        if(!current)return;
        const el=audio.current;
        if(!el.paused){el.pause();return;}
        const at=positionNow();
        jump(current,el.ended||at>=current.duration-.12?0:at,true);
    }
    function seek(s){setLoop(null);jump(current,s,!audio.current.paused);}
    function pick(next,v,position,start=!audio.current.paused) {
        if(!v)return;
        const switching=position==null;
        if(switching){
            if(next===side&&v.id===current?.id)return;
            position=positionNow();
            if(position>=v.duration-.05){
                fail(next+' заканчивается на '+clock(v.duration)+'. Для сравнения выбери более раннее место.');
                return;
            }
        }
        if(next==='A'){setA(v.id);if(v.id===b)setB(va?.id!==v.id?va?.id:'');}
        else {setB(v.id);if(v.id===a&&vb&&!vb.local)setA(vb.id);}
        setSide(next);
        if(!switching||loop?.end>v.duration)setLoop(null);
        jump(resolved(v,masters),position,start);
    }
    function mastering(on){
        const prefs={...masters,[mix.id]:on};
        const v=resolved(mix,prefs);
        if(!v||!!v.isMaster!==on)return;
        const at=positionNow();
        if(at>=v.duration-.05)return fail('Для сравнения выбери более раннее место.');
        setMasters(prefs);jump(v,at,!audio.current.paused);
    }
    function compare(){if(vb)side==='A'?pick('B',vb):pick('A',va);}
    useImperativeHandle(ref,()=>({toggle}));
    useEffect(()=>{
        const players=[first.current,second.current];
        audio.current=players[0];
        return()=>{audio.current=null;forget(players);for(const el of players){el.pause();el.removeAttribute('src');el.load();}};
    },[]);
    useEffect(()=>{
        // Warm only the comparison source once playback starts. Never play two mixes.
        if(!playing||!vb||!va||!audio.current)return;
        const other=resolved(side==='A'?vb:va,masters);
        const spare=audio.current===first.current?second.current:first.current;
        if(spare.getAttribute('src')!==source(other)){
            spare.preload='auto';spare.src=source(other);
        }
    },[va,vb,side,playing,masters]);
    useEffect(()=>()=>{if(local)URL.revokeObjectURL(local.local);},[local]);
    useEffect(()=>{
        listeningVolume=volume;equalize=match;
        if(audio.current)audio.current.volume=level(current);
    },[level,current,volume,match]);
    useEffect(()=>{
        if(playRequest&&playRequest!==last.current&&current){
            last.current=playRequest;jump(current,0,true);
        }
    },[playRequest,current,jump]);
    useEffect(()=>{if(notesMode)setTab('notes');},[notesMode]);
    const opened=useRef(null);
    useEffect(()=>{
        if(!reviewRequest||opened.current===reviewRequest)return;
        const v=t.versions.find(row=>row.id===reviewRequest.version);
        if(!v)return;
        opened.current=reviewRequest;
        setMasters({});
        const base=t.versions.find(row=>row.id===v.basedOn)||t.versions.find(row=>row.id!==v.id);
        const note=t.notes?.find(n=>v.nightNotes?.includes(n.id));
        setSide('A');setA(v.id);setB(base?.id||'');setLoop(null);setTab(note?'notes':'versions');
        jump(v,0,false);
        requestAnimationFrame(()=>{
            const target=note?document.getElementById('reply-'+note.id+'-'+v.id):document.querySelector('.s-version.on');
            target?.scrollIntoView({block:'nearest'});
        });
    },[reviewRequest,t,jump]);
    useEffect(()=>{
        const keys=e=>{
            if(e.target.closest('input,select,textarea,[contenteditable]')||document.querySelector('dialog[open],.s-modal')||e.metaKey||e.ctrlKey||e.altKey)return;
            if(e.code==='KeyA'||e.code==='KeyB'||e.code==='KeyX'){
                if(!e.repeat){
                    if(e.code==='KeyX')compare();
                    else if(e.code==='KeyA')pick('A',va);
                    else pick('B',vb);
                }
                return;
            }
            if(e.target.closest('button'))return;
            if(e.code==='Space'){e.preventDefault();toggle();}
            if(e.code==='ArrowRight'||e.code==='ArrowLeft'){e.preventDefault();seek(time+(e.code==='ArrowRight'?5:-5));}
        };
        document.addEventListener('keydown',keys);return()=>document.removeEventListener('keydown',keys);
    });
    async function addRef(e) {
        const f=e.target.files[0];if(!f)return;e.target.value='';
        try{const v=await reference(f);setLocal(v);pick('B',v);}
        catch{fail('Не удалось прочитать референс. Выбери MP3 или WAV до 130 МБ.');}
    }
    const mainName=t.finalTitle||t.workingTitle||t.name;
    const pending=openNotes(t).length;
    const uncertain=['Сет новее','Имя отличается','Аудио новее','Архив Breaks 36'].includes(current?.check);
    return <div className="s-card s-deck">
        {[first,second].map((node,i)=><audio key={i} ref={node} preload="none"
            onLoadedMetadata={e=>{const target=pendingSeek.current;if(target?.el===e.currentTarget){pendingSeek.current=null;target.el.currentTime=target.time;}}}
            onPlay={e=>{if(audio.current===e.currentTarget){setPlaying(true);onPlayback(true);}}}
            onPause={e=>{if(audio.current===e.currentTarget&&audio.current.paused){setPlaying(false);onPlayback(false);}}}
            onTimeUpdate={e=>{if(audio.current!==e.currentTarget||pendingSeek.current)return;const s=e.currentTarget.currentTime;if(loop&&s>=loop.end)e.currentTarget.currentTime=loop.start;else setTime(s);}}
            onEnded={e=>{if(audio.current===e.currentTarget&&audio.current.ended)loop?jump(current,loop.start,true):onStep(1,true);}}
            onError={e=>{if(audio.current===e.currentTarget&&e.currentTarget.getAttribute('src'))fail('Аудио недоступно. Обнови страницу или проверь вход в админку.');}}/>)}
        <button className="s-mobileback" onClick={back}><ArrowLeft/> К списку треков</button>
        <div className="s-between">
            <span className="s-kicker">{pad(t.number)} / {t.group} {t.live&&<> · Live {t.live}</>}</span>
            <div className="s-row s-star">{[1,2,3,4,5].map(i=><button title={'Оценка '+i} key={i} disabled={busy} aria-pressed={i<=t.rating} onClick={()=>patch({rating:t.rating===i?0:i})}><Star fill={i<=t.rating?'currentColor':'none'}/></button>)}</div>
        </div>
        <div className="s-between s-name"><h1>{mainName}</h1><button className={t.selected?'s-lime':'s-secondary'} disabled={busy} onClick={()=>patch({selected:!t.selected})}><Bookmark fill={t.selected?'currentColor':'none'}/>{t.selected?'В отборе':'В отбор'}</button></div>
        <div className="s-meta">
            {t.bpm&&<span><b>{t.bpm}</b> BPM</span>}{t.key&&<span>{t.key}</span>}
            {Number.isFinite(current?.lufs)&&<span><b>{current.lufs}</b> LUFS-I</span>}
            {current?.bitrate&&<span>MP3 · {current.bitrate} кбит/с</span>}
            {current?.check&&<span className={uncertain?'s-warn':''}>{current.check}</span>}
        </div>
        {current?<div className={'s-player '+(side==='B'?'side-b':'')}>
            <div className="s-vers">
                {[['A',va],['B',vb]].map(([key,v])=><div key={key} className={'s-channel '+(key===side?'on':'')}>
                    <button aria-pressed={key===side} onClick={()=>v?pick(key,v):fileInput.current.click()} title={'Слушать '+key}>{key}</button>
                    {v?<select aria-label={'Версия '+key} value={v.id} onChange={e=>pick(key,e.target.value==='local'?local:t.versions.find(k=>k.id===e.target.value))}>
                        {(key==='A'?t.versions:[...t.versions.filter(k=>k.id!==va.id),...(local?[local]:[])]).map(k=><option key={k.id} value={k.id}>{versionName(t,k)} · {k.local?k.name:stamp(k.date)}</option>)}
                    </select>:<button className="s-ref" onClick={()=>fileInput.current.click()}>+ Референс</button>}
                </div>)}
                {vb&&<button className="s-compare-now" title="Переключить на той же секунде (X)" aria-label="Переключить A/B на той же секунде" onClick={compare}>A ⇄ B</button>}
                <input ref={fileInput} hidden type="file" accept="audio/*" onChange={addRef}/>
            </div>
            {mix.masterPreview&&<div className="s-master-switch">
                <button aria-pressed={!current.isMaster} onClick={()=>mastering(false)}>Микс</button>
                <button aria-pressed={!!current.isMaster} onClick={()=>mastering(true)}>Мастер</button>
                <small>{side} · {current.isMaster?'BandLab Universal':'Рендер Live'}</small>
            </div>}
            <Wave v={current} time={time} seek={seek} track={t}/>
            <div className="s-between s-controls">
                <div className="s-row">
                    <button title="Предыдущий трек" className="s-icon" onClick={()=>onStep(-1)}><SkipBack/></button>
                    <button className="s-play" onClick={toggle} aria-label={playing?'Пауза':'Слушать'}>{playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</button>
                    <button title="Следующий трек" className="s-icon" onClick={()=>onStep(1)}><SkipForward/></button>
                    <span className="s-counter">{clock(time)} <span>/ {clock(current.duration)}</span></span>
                </div>
                <div className="s-row s-rightctl">
                    {current.cue!=null&&<button className="s-chip" onClick={()=>{setLoop(null);jump(current,current.cue,true);}}>Хук {clock(current.cue)}</button>}
                    <button title="Повтор 8 тактов с позиции курсора" className={'s-icon '+(loop?'lit':'')} onClick={()=>setLoop(loop?null:{start:time,end:Math.min(current.duration,time+1920/(t.bpm||128))})}><Repeat/></button>
                    <Volume2/><input type="range" min="0" max="1" step=".01" value={volume} onChange={e=>setVolume(Number(e.target.value))} aria-label="Громкость"/>
                </div>
            </div>
            <div className="s-between s-foot">
                <label><input type="checkbox" checked={match} onChange={()=>setMatch(!match)}/> Выровнять по LUFS</label>
                {vb&&<button onClick={()=>fileInput.current.click()}>Референс с устройства</button>}
            </div>
        </div>:<div className="s-silent"><FileMusic/><b>Рендера пока нет</b>
            {t.bars>0&&<span>{t.bars} тактов в основном фрагменте · {clock(t.span)}</span>}
            <span>Для сравнения с референсами нужен рендер со звуком. Лучше взять дроп на 8–16 тактов или весь трек.</span>
            <button className="s-secondary" onClick={()=>setTab('versions')}>Добавить MP3</button></div>}
        {current&&<MeterBar {...{audio,first,second,fail}} report={mix.mixReport||t.versions.find(v=>v.mixReport?.curve)?.mixReport}
            label={side+' · '+(current.isMaster?'Мастер':current.local?'Референс':'Микс')}/>}
        {current&&!current.local&&<MixReport report={current.isMaster?mix.masterPreview.mixReport:mix.mixReport} original={current.isMaster?mix.mixReport:null}
            go={at=>{setLoop(null);jump(current,at,true);}}/>}
        <div className="s-status">
            <label>Решение<select aria-label="Решение" disabled={busy} value={t.status||'listen'} onChange={e=>patch({status:e.target.value})}>{Object.entries(statuses).map(([k,n])=><option value={k} key={k}>{n}</option>)}</select></label>
            <label>Приоритет<select aria-label="Приоритет" disabled={busy} value={t.priority||'normal'} onChange={e=>patch({priority:e.target.value})}>{Object.entries(priorities).map(([k,n])=><option value={k} key={k}>{n}</option>)}</select></label>
            <a className="s-master-track" href={'/admin/studio/mastering#'+t.id}>Мастеринг ↗</a>
            <a className="s-master-track" href={'/admin/studio/padtake#'+t.id}>Pad Take ↗</a>
            <a className="s-master-track" href={'/admin/studio/content?release='+t.collection+'&track='+t.id}>Контент ↗</a>
            <a className="s-master-track" href={'/admin/studio/calendar?release='+t.collection+'&track='+t.id}>Календарь ↗</a>
            <button className="s-secondary" onClick={()=>setTab('versions')}><Plus/> Версия</button>
        </div>
        <div className="s-tabs">{[['notes','Заметки',pending],['versions','Версии',t.versions.length],['structure','Структура'],['info','Трек']].map(([key,label,n])=><button className={key===tab?'active':''} key={key} onClick={()=>setTab(key)}>{label} {n>0&&<small>{n}</small>}</button>)}</div>
        <section hidden={tab!=='notes'}><Notes {...{t,current,time,update,busy,fail}} pause={()=>audio.current?.pause()} goto={(v,at)=>pick('A',v,at,true)}/></section>
        <section hidden={tab!=='versions'}><Versions {...{t,current,va,vb,update,busy,fail,patch,pick}}/></section>
        <section hidden={tab!=='structure'}><Structure {...{t,patch,busy}} seek={where=>{if(current&&!current.local)jump(current,where,true);}}/></section>
        <section hidden={tab!=='info'}><Details {...{t,current,busy,patch}}/></section>
    </div>;
});
export default Deck;
