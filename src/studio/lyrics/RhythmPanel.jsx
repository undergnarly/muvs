import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Check, Copy, Download, Eraser, RotateCcw, Save, SlidersHorizontal, Undo2, X} from 'lucide-react';
import {request} from '../studio.js';
import {BAR, PPQ, ticks, seconds, patternText, writeHits} from './rhythm.js';
import usePadEngine from './usePadEngine.js';
import './rhythm.css';

const pads=['1/4','1/8','Триоль','1/16'];
const names=['Четверти','Восьмые','Триоли','Шестнадцатые'];
const number=s=>s.trim()?Number(s.replace(',','.')):NaN;
const packet=({revision,bpm,origin,hits})=>({revision,bpm,origin,hits});
function draftFor(key) {
    try {
        const d=JSON.parse(localStorage.getItem(key));
        if (Number.isInteger(d?.revision) && d.bpm>=20 && d.bpm<=400 && d.origin>=0 && d.origin<14400 &&
            Array.isArray(d.hits) && d.hits.length<=8192 && d.hits.every(([t,v])=>
                Number.isSafeInteger(t) && t>=0 && [1,2,3,4].includes(v) && t%(PPQ/v)===0)) return d;
    } catch { /* Storage may be disabled. */ }
}

function Settings({grid,duration,position,volume,setVolume,commit,clear,close}) {
    const ref=useRef(null);
    const [tempo,setTempo]=useState(String(grid.bpm));
    const [start,setStart]=useState(String(grid.origin));
    const bpm=number(tempo),origin=number(start);
    const ok=bpm>=20 && bpm<=400 && origin>=0 && origin<Math.min(duration,14400);
    const exceeds=ok && grid.hits.length>0 && seconds({origin,bpm},grid.hits.at(-1)[0])>=duration;
    useLayoutEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close();},[]);
    return <dialog ref={ref} aria-label="Настройки ритма" className="lr-picker lr-settings"
        onCancel={e=>{e.preventDefault();e.stopPropagation();close();}}>
        <div><h3>Ритм</h3><button type="button" aria-label="Закрыть настройки" onClick={close}><X/></button></div>
        <label>Темп, BPM<input type="text" inputMode="decimal" value={tempo} onChange={e=>setTempo(e.target.value)}/></label>
        <label>Первая доля, с<input type="text" inputMode="decimal" value={start} onChange={e=>setStart(e.target.value)}/></label>
        <button type="button" className="lr-here" onClick={()=>setStart(String(+position.toFixed(3)))}>Поставить на текущей позиции</button>
        <label>Громкость слогов<input type="range" min="0" max="1" step=".01" value={volume} onChange={e=>setVolume(+e.target.value)}/></label>
        <p>Темп и первая доля двигают сетку вместе со слогами. Текст и аудио останутся на месте.</p>
        {!ok && <p role="alert">Укажи темп от 20 до 400 и первую долю внутри записи.</p>}
        {!!exceeds && <p role="alert">Часть слогов окажется за концом записи. Проверь темп и начало.</p>}
        <button type="button" className="s-lime" disabled={!ok||!!exceeds} onClick={()=>commit({bpm,origin})}>Применить</button>
        {grid.hits.length>0 && <button type="button" className="lr-erase" onClick={()=>{
            if (confirm('Очистить ритм во всех тактах этой версии?')) clear();
        }}>Очистить весь рисунок</button>}
    </dialog>;
}

function Strip({tick,bar,hits}) {
    const notes=hits.filter(([t])=>Math.floor(t/BAR)===bar);
    return <div className="lr-strip" aria-label={'Такт '+(bar+1)+', слогов '+notes.length}>
        {[0,1,2,3].map(beat=><i key={beat} className={Math.floor(tick/PPQ)===bar*4+beat?'on':''}/>)}
        {notes.map(([t,d])=><span key={t} data-division={d} style={{left:(t%BAR)/BAR*100+'%'}}/>)}
        {tick>=0 && <b style={{left:(tick%BAR)/BAR*100+'%'}}/>}
    </div>;
}

export default function RhythmPanel({item,audio,bpm,origin,time,offset,end,duration,playing,onGrid,seek}) {
    const path='/lyrics/'+item.id+'/rhythm', key='muvs.rhythm.'+item.id;
    const [grid,setGrid]=useState(null);
    const [saving,setSaving]=useState(false);
    const [error,setError]=useState('');
    const [conflict,setConflict]=useState(false);
    const [copied,setCopied]=useState(false);
    const [settings,setSettings]=useState(false);
    const [volume,setVolume]=useState(.9);
    const [attempt,setAttempt]=useState(0);
    const live=useRef(null), history=useRef([]), fresh=useRef(true), timer=useRef(null);
    const initial=useRef({bpm,origin});
    const barAt=(g,pos)=>Math.floor(Math.max(0,ticks(g,pos))/BAR);
    const bar=barAt(grid || initial.current,time);
    const tick=ticks(grid || initial.current,time);
    const dirty=grid?.dirty;
    const [canUndo,setCanUndo]=useState(false);
    function update(next) {
        live.current=next;
        setGrid(next);
    }
    function change(fields,push=true) {
        const before=live.current;
        if (push) history.current=[...history.current.slice(-31),before];
        setCanUndo(history.current.length>0);
        const next={...before,...fields,dirty:true};
        update(next);
        try {localStorage.setItem(key,JSON.stringify(packet(next)));}
        catch {setError('Черновик не помещается на устройстве. Сохрани в Studio.');}
    }
    const {active,bind,stop}=usePadEngine(audio,{
        volume,
        read:()=>({...(live.current || {...initial.current,hits:[]}),offset,end}),
        begin:()=>{fresh.current=true;},
        unavailable:()=>setError('Не удалось включить звук пэдов. Проверь разрешение на звук.'),
        record:rows=>{
            const g=live.current;
            if (!g) return;
            const hits=writeHits(g.hits,rows);
            if (hits.length>8192 || seconds(g,hits.at(-1)[0])>14400) {
                setError('Достигнут предел рисунка. Сохрани эту версию.');return;
            }
            change({hits},fresh.current);
            fresh.current=false;
        }
    });

    useEffect(()=>{
        let ignore=false;
        request(path).then(server=>{
            if (ignore) return;
            const draft=draftFor(key);
            const base=server.revision?packet(server):{revision:0,...initial.current,hits:[]};
            const different=draft && draft.revision!==server.revision;
            if (different && draft.bpm===base.bpm && draft.origin===base.origin &&
                JSON.stringify(draft.hits)===JSON.stringify(base.hits)) {
                update(base);
                try {localStorage.removeItem(key);} catch { /* private mode */ }
            } else {
                setConflict(!!different);
                update(draft?{...draft,dirty:true}:base);
            }
        }).catch(e=>{if (!ignore) setError(e.message);});
        return ()=>{ignore=true;clearTimeout(timer.current);};
    },[path,key,attempt]);
    const tempo=grid?.bpm, start=grid?.origin;
    useEffect(()=>{
        if (tempo) onGrid({bpm:tempo,origin:start});
    },[onGrid,tempo,start]);
    function reload() {
        if (dirty && !confirm('Отбросить этот черновик и открыть ритм из Studio?')) return;
        try {localStorage.removeItem(key);} catch { /* private mode */ }
        stop();history.current=[];setCanUndo(false);setConflict(false);setError('');update(null);setAttempt(n=>n+1);
    }
    async function save() {
        if (!dirty || saving || conflict) return;
        const current=live.current;
        setSaving(true);setError('');
        try {
            const saved=await request(path,'PUT',packet(current));
            const liveBeforeSave=live.current;
            const next={...liveBeforeSave,revision:saved.revision,dirty:current!==liveBeforeSave};
            update(next);
            try {
                // A different tab may have started another draft during this request.
                if (localStorage.getItem(key)===JSON.stringify(packet(liveBeforeSave))) {
                    if (next.dirty) localStorage.setItem(key,JSON.stringify(packet(next)));
                    else localStorage.removeItem(key);
                }
            } catch { /* The remote copy is available. */ }
        } catch(e) {if(e.status===409)setConflict(true);else setError(e.message);}
        finally {setSaving(false);}
    }
    async function copy() {
        const text=patternText(item.title,grid);
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);clearTimeout(timer.current);timer.current=setTimeout(()=>setCopied(false),2500);
        } catch {
            const el=document.createElement('a');
            el.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
            el.download=item.title.replace(/[\\/:*?"<>|]/g,'-')+' - rhythm.txt';
            el.click();setTimeout(()=>URL.revokeObjectURL(el.href),15000);
        }
    }
    if (!grid) return <div className="lr-rhythm">{error?<p role="alert">{error}
        <button type="button" onClick={reload}>Повторить</button></p>:'Загружаю ритм…'}</div>;
    const total=grid.hits.length, hasBar=grid.hits.some(([t])=>Math.floor(t/BAR)===bar);
    const hint=playing && tick<0?'До первой доли '+(grid.origin-time).toFixed(1)+' с':
        playing?'Касайся или удерживай пэд':'Включи бит для записи · Удерживай для серии';
    const replay=()=>{
        const first=Math.floor(grid.hits[0][0]/BAR)*BAR;
        stop();
        seek(seconds(grid,first),true);
    };
    return <section className="lr-rhythm" aria-label="Ритм текста">
        <div className="lr-rh-meta">
            <button type="button" className="lr-settings-btn" aria-label="Настройки ритма" onClick={()=>{
                audio.current.pause();stop();setSettings(true);
            }}><SlidersHorizontal/>{grid.bpm} BPM</button>
            <span>Такт {bar+1}</span>
            <button type="button" aria-label="Отменить ритм" title="Отменить последнее действие"
                disabled={!canUndo} onClick={()=>{
                    stop();const {bpm,origin,hits}=history.current.pop();change({bpm,origin,hits},false);
                }}><Undo2/></button>
            <button type="button" aria-label="Очистить такт" title="Очистить такт" disabled={!hasBar}
                onClick={()=>{stop();change({hits:grid.hits.filter(([t])=>Math.floor(t/BAR)!==bar)});}}><Eraser/></button>
        </div>
        <Strip {...{tick,bar,hits:grid.hits}}/>
        <div className="lr-pads">{pads.map((label,i)=><button type="button" key={label} {...bind(i+1)}
            aria-label={names[i]} data-pressed={active===i+1}>
            <span>{label}</span>
            <i aria-hidden="true">{Array.from({length:i+1},(_,n)=><b key={n}/>)}</i>
        </button>)}</div>
        <div className="lr-rh-actions">
            {total && !copied ? <button type="button" className="lr-rh-replay" onClick={replay}
                aria-label="Слушать рисунок" title="С первого записанного такта">
                <RotateCcw/>Слушать · {total}
            </button> : <small>{copied?'Ритм скопирован':hint}</small>}
            <button type="button" disabled={!total} title="Копировать ритм" aria-label="Копировать ритм" onClick={copy}>
                {copied?<Check/>:navigator.clipboard?.writeText?<Copy/>:<Download/>}
            </button>
            <button type="button" className="lr-rh-save" disabled={saving||!dirty||conflict} aria-label="Сохранить ритм" onClick={save}>
                {saving?'Сохраняю…':!dirty&&grid.revision?<><Check/>В Studio</>:<><Save/>Сохранить</>}
            </button>
        </div>
        {conflict && <p role="alert">В Studio уже другая версия. Скопируй свой рисунок перед обновлением.
            <button type="button" onClick={reload}>Открыть из Studio</button></p>}
        {error && <p role="alert">{error}</p>}
        {settings && <Settings {...{grid,duration,volume,setVolume}} position={time} close={()=>setSettings(false)}
            commit={values=>{change(values);setSettings(false);}} clear={()=>{change({hits:[]});setSettings(false);}}/>}
    </section>;
}
