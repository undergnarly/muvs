import React,{useEffect,useRef,useState} from 'react';
import {CheckCircle2,Circle,GripVertical,ListPlus,Plus,Search,TriangleAlert} from 'lucide-react';
import {stamp,tempoLabel} from './model';
import {Listen} from './Audition';
import {pad} from '../studio';

export function Energy({c}){
    return <span role="img" aria-label={c.energy?'Энергия '+c.energy+' из 5':'Энергия не указана'}
        title={c.energy?'Энергия '+c.energy+' / 5':'Энергия не указана'} className="dj-energy">
        {[1,2,3,4,5].map(n=><i key={n} style={{height:(3+n*2)+'px'}} className={c.energy>=n?'on':''}/>)}
    </span>;
}

export function Arc({summary,mix,current,focus}){
    const {rows,time,unknown}=summary;
    if(!rows.length)return null;
    const count=rows.filter(r=>r.s.locked).length;
    const pending=rows.filter(r=>r.s.needsMore);
    const diff=Math.round(time-mix.target*60);
    return <div className="dj-arc">
        <div className="dj-counters">
            <span><strong>{rows.length}</strong> треков</span>
            <span><CheckCircle2/><strong>{count}</strong> подтверждено</span>
            <span><strong>{tempoLabel(mix)}</strong> BPM</span>
            <span>{unknown?'≈ ':''}<strong>{stamp(time)}</strong> / {stamp(mix.target*60)}
                {unknown?<em>Уточни длину трека</em>:Math.abs(diff)>1&&<em>{diff>0?'+':'−'}{stamp(Math.abs(diff))}</em>}</span>
        </div>
        <div className="dj-steps" role="group" aria-label="Порядок и энергия треков">
            {rows.map(({s,c,i,time,length})=><button key={s.id} title={pad(i+1)+' · '+stamp(time)+' · '+c.artist+' — '+c.title}
                aria-label={'К позиции '+(i+1)} aria-current={current===s.id} onClick={()=>focus(s.id,true)}
                className={(s.locked?'yes ':s.needsMore?'pending ':'')+(c.artist.toLowerCase()==='muvs'?'own':'')}
                style={{flexGrow:Math.max(length,25)}}><i style={{height:c.energy?6+c.energy*4:5}}/></button>)}
        </div>
        {pending.length>0&&<div className="dj-pending" aria-label="Позиции для нового подбора">
            <span><Search/>Искать ещё · {pending.length}</span>
            {pending.map(({s,i})=><button key={s.id} onClick={()=>focus(s.id,true)} aria-label={'Пересмотреть позицию '+(i+1)}
                title={s.mood} aria-current={s.id===current}>{pad(i+1)}</button>)}
        </div>}
    </div>;
}

// Use the same handle with a mouse and a finger. Scroll the list while
// dragging near either edge, and commit exactly once on pointer release.
function useReorder(list,reorder){
    const active=useRef(null);
    const [drag,set]=useState(null);
    function finish(commit){
        const d=active.current;
        if(!d)return;
        cancelAnimationFrame(d.frame);
        active.current=null;
        set(null);
        if(commit&&d.from!==d.to)reorder(d.from,d.to);
    }
    useEffect(()=>()=>cancelAnimationFrame(active.current?.frame),[]);
    function start(e,from){
        if(e.button!==0||active.current)return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const root=list.current, row=e.currentTarget.closest('[data-pos]');
        const d=active.current={from,to:from,root,row,base:e.clientY,y:e.clientY,startScroll:root.scrollTop,height:row.offsetHeight};
        function tick(){
            if(d!==active.current)return;
            const box=root.getBoundingClientRect();
            const edge=Math.max(0,box.top)+38,end=Math.min(window.innerHeight,box.bottom)-38;
            if(d.y<edge)root.scrollTop-=Math.min(18,(edge-d.y)/2);
            if(d.y>end)root.scrollTop+=Math.min(18,(d.y-end)/2);
            const delta=d.y-d.base+root.scrollTop-d.startScroll;
            d.to=Math.max(0,Math.min(root.querySelectorAll('[data-pos]').length-1,d.from+Math.round(delta/d.height)));
            if(d.prev!==delta){set({from,to:d.to,height:d.height,delta});d.prev=delta;}
            d.frame=requestAnimationFrame(tick);
        }
        tick();
    }
    function handle(i){
        return {onPointerDown:e=>start(e,i),onPointerMove:e=>{if(active.current)active.current.y=e.clientY;},
            onPointerUp:()=>finish(true),onLostPointerCapture:()=>finish(false),onPointerCancel:()=>finish(false),
            onKeyDown:e=>{
                if(e.key==='Escape')finish(false);
                if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();reorder(i,i+(e.key==='ArrowUp'?-1:1));}
            }};
    }
    function offset(i){
        if(!drag)return;
        const {from,to,delta,height}=drag;
        const y=i===from?delta:i>from&&i<=to?-height:i<from&&i>=to?height:0;
        return {transform:'translateY('+y+'px)'};
    }
    return {drag,handle,offset};
}

export default function Order({rows,current,focus,deck,changeLock,reorder,add,list,search,busy,drop}){
    const {drag,handle,offset}=useReorder(list,reorder);
    const [over,hover]=useState('');
    function target(id){
        return {onDragOver:e=>{
            if(!e.dataTransfer.types.includes('application/x-muvs-track'))return;
            e.preventDefault();e.dataTransfer.dropEffect='copy';hover(id);
        },onDragLeave:e=>{if(!e.currentTarget.contains(e.relatedTarget))hover('');},
        onDrop:e=>{e.preventDefault();hover('');drop(e.dataTransfer.getData('application/x-muvs-track'),id);}};
    }
    return <section className="dj-board">
        <header><h2>Порядок сета</h2><span className="dj-hint"><GripVertical/>Тяни за точки</span>
            <button className="dj-icon" title="Искать в библиотеке" onClick={search}><Search/></button>
            <button className="dj-btn" onClick={add}><Plus/>Трек</button></header>
        <div className="dj-cols"><span>№</span><span>Вход</span><span>Артист / трек</span><span>BPM</span><span>Тон.</span><span>Энергия</span></div>
        <div ref={list} className={'dj-list'+(drag?' dragging':'')}>
            {rows.map(({s,i,c,time,duplicate,unknown})=>{
                const lock=s.needsMore?'Пересмотреть':s.locked?'Снять подтверждение':'Подтвердить трек';
                return <div key={s.id} data-pos={s.id} {...target(s.id)} style={offset(i)} aria-current={s.id===current}
                    className={'dj-row'+(drag?.from===i?' lifted':'')+(over===s.id?' over':'')}>
                    <button className="dj-handle" aria-label={'Переместить '+pad(i+1)} title="Перетащи или нажми ↑ ↓" disabled={busy} {...handle(i)}><GripVertical/>{pad(i+1)}</button>
                    <button className="dj-time" onClick={()=>focus(s.id)}>{unknown?'~':''}{stamp(time)}</button>
                    <div className="dj-cell"><Listen c={c} deck={deck}/>
                        <button className="dj-song" onClick={()=>focus(s.id)} title={c.artist+' — '+c.title}>
                            <strong>{s.needsMore?'Искать ещё 3':c.title}</strong><small className={c.artist.toLowerCase()==='muvs'?'dj-own':''}>{s.needsMore?s.mood||c.artist:c.artist}</small>
                        </button>
                        {duplicate&&<span title="Этот гость уже звучал в сете" className="dj-warn"><TriangleAlert/></span>}
                        {s.choices.length>1&&<button className="dj-count" onClick={()=>focus(s.id)} title="Сравнить варианты">{s.choices.length}</button>}
                    </div>
                    <button className="dj-bpm" onClick={()=>focus(s.id)}>{c.bpm||'—'}</button>
                    <button className="dj-ton" title={c.key} onClick={()=>focus(s.id)}>{c.key.split(' · ')[0]||'—'}</button>
                    <button className="dj-nrg" onClick={()=>focus(s.id)}><Energy c={c}/></button>
                    <button className={'dj-status'+(s.needsMore?' pending':'')} aria-pressed={s.locked} aria-label={lock+' '+pad(i+1)} title={lock} disabled={busy} onClick={()=>s.needsMore?focus(s.id):changeLock(s)}>
                        {s.needsMore?<Search/>:s.locked?<CheckCircle2/>:<Circle/>}</button>
                    {over===s.id&&<span className="dj-drop">Добавить вариант в {pad(i+1)}</span>}
                </div>;
            })}
            <button className={'dj-tail'+(over==='end'?' over':'')} onClick={search} {...target('end')}><ListPlus/>Добавить из библиотеки</button>
        </div>
    </section>;
}
