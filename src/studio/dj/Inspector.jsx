import React,{useState} from 'react';
import {ArrowDown,ArrowUp,Check,ExternalLink,GripVertical,LockKeyhole,Pencil,Plus,Search,Settings2,Trash2,X} from 'lucide-react';
import {pad} from '../studio';
import {identity,matches,safeUrl,stamp,transition} from './model';
import {Energy} from './Order';
import {Listen,Player} from './Audition';

function Track({c,deck,children,active=false,result=false,labels=[]}){
    const pitch=c.bpm?c.bpm+' BPM':'';
    const [open,expand]=useState(false);
    return <article className={'dj-choice'+(active?' picked':'')} draggable={result}
        onDragStart={e=>{e.dataTransfer.setData('application/x-muvs-track',identity(c));e.dataTransfer.effectAllowed='copy';}}>
        <div className="dj-flex">
            {result&&<GripVertical/>}
            <Listen c={c} deck={deck}/>
            <div className="dj-grow"><strong title={c.title}>{c.title}</strong><small>{c.artist}{c.duration?' · '+stamp(c.duration):''}</small></div>
            {active&&<span className="dj-mark">Выбран</span>}
        </div>
        <div className="dj-meta">
            <Energy c={c}/>{pitch&&<span>{pitch}</span>}{c.key&&<span>{c.key}</span>}
            {c.seek>0&&c.media&&<button onClick={()=>deck.play(c,c.seek)} title="Включить фрагмент">Cue {stamp(c.seek)}</button>}
            {safeUrl(c.url)&&<a target="_blank" rel="noopener noreferrer" href={c.url}>Источник <ExternalLink/></a>}
            {safeUrl(c.reference)&&<a target="_blank" rel="noopener noreferrer" href={c.reference}>{c.reference.includes('.bandcamp.com/')?'Ещё на Bandcamp':'Данные'} <ExternalLink/></a>}
        </div>
        {result&&labels.length>0&&<small>Совпадает {labels.join(' · ')}</small>}
        {c.note&&<button className={'dj-note'+(open?' open':'')} onClick={()=>expand(!open)} title={c.note}>{c.note}</button>}
        <div className="dj-actions">{children}</div>
    </article>;
}

function SearchPanel({row,deck,library,rows,mix,append,edit,busy}){
    const [query,search]=useState('');
    const [group,filter]=useState('all');
    const [max,limit]=useState(24);
    const taken=new Set(row?.s.choices.map(identity)||[]);
    const used=new Set(rows.map(r=>identity(r.c)));
    const terms=query.toLowerCase().trim().split(/\s+/);
    const results=library.filter(c=>!taken.has(identity(c)) && (group==='all'||group==='studio'&&c.source==='studio'||
        group==='guests'&&c.artist.toLowerCase()!=='muvs'||group==='fresh'&&!used.has(identity(c))) &&
        terms.every(w=>[c.artist,c.title,c.key,c.bpm,c.note].join(' ').toLowerCase().includes(w)))
        .map(c=>({c,...matches(c,row?.c,row?.tempo||mix.bpm)}))
        .sort((a,b)=>Number(used.has(identity(a.c)))-Number(used.has(identity(b.c)))||b.score-a.score);
    const term=query.trim()||row?.c.artist||'';
    return <div className="dj-find">
        <div className="dj-search"><Search/><input type="search" aria-label="Поиск треков" placeholder="Артист, трек, BPM или тональность"
            value={query} onChange={e=>{search(e.target.value);limit(24);}}/></div>
        <div className="dj-presets">{[['all','Все'],['studio','Из Studio'],['guests','Гости'],['fresh','Вне сета']].map(([v,label])=>
            <button key={v} aria-pressed={group===v} onClick={()=>{filter(v);limit(24);}}>{label}</button>)}</div>
        <div className="dj-flex dj-sub"><small>{results.length} · {row?'по сходству с выбором':'в библиотеке'}</small>
            {term&&<a href={'https://bandcamp.com/search?item_type=t&q='+encodeURIComponent(term)} target="_blank" rel="noopener noreferrer">Bandcamp <ExternalLink/></a>}</div>
        <div className="dj-flex dj-additions">
            <button className="dj-btn" onClick={()=>edit({kind:'track'})}><Plus/>Новый трек</button>
            {row&&<button className="dj-btn" onClick={()=>edit({kind:'alt',slot:row.s})}><Plus/>Свой вариант</button>}
        </div>
        {results.slice(0,max).map(({c,labels})=><Track key={identity(c)} c={c} labels={labels} deck={deck} result>
            {used.has(identity(c))&&<small>Уже в сете</small>}
            <button className="dj-btn" disabled={busy} onClick={()=>append(c)}><Plus/>В сет</button>
            {row&&<button className="dj-btn dj-accent" disabled={busy} onClick={()=>append(c,row.s.id)}>Вариант {pad(row.i+1)}</button>}
        </Track>)}
        {!results.length&&<p className="dj-muted">Других совпадений нет. Попробуй имя артиста или добавь трек по ссылке.</p>}
        {results.length>max&&<button className="dj-tail" onClick={()=>limit(max+24)}>Показать ещё</button>}
    </div>;
}

export default function Inspector({row,rows,mix,library,waves,deck,busy,edit,reorder,update,append,take,requestMore,changeLock,mode,view,back}){
    const {s,c,i}=row||{};
    const listening=s?.choices.find(item=>item.media&&item.media===deck.track?.media);
    const working=c?.artist+' — '+c?.title;
    const seekPitch=c?.bpm?100*(row.tempo/c.bpm-1):0;
    return <aside className="dj-inspector">
        <header>
            <button className="dj-icon dj-back" title="Вернуться к сету" onClick={back}><X/></button>
            <h2>{s?'Позиция '+pad(i+1):'Библиотека'}</h2>
            {s&&<>
                <button title="Выше" className="dj-icon" disabled={!i||busy} onClick={()=>reorder(i,i-1)}><ArrowUp/></button>
                <button title="Ниже" className="dj-icon" disabled={i===rows.length-1||busy} onClick={()=>reorder(i,i+1)}><ArrowDown/></button>
                <button title="Такты и заметки" className="dj-icon" onClick={()=>edit({kind:'slot',slot:s})}><Settings2/></button>
                <button title="Убрать позицию" className="dj-icon" disabled={s.locked||busy} onClick={()=>edit({kind:'remove',slot:s})}><Trash2/></button>
            </>}
        </header>
        {s&&<div className="dj-context">
            <button className="dj-role" onClick={()=>edit({kind:'slot',slot:s})}>
                <strong>{s.mood||c.artist}</strong><span>{s.bars?s.bars+' т.':'Целиком'} · {row.length?stamp(row.length):'—'}</span><Pencil/>
            </button>
            {s.note&&<p>{s.note}</p>}
            <small>Цель {row.tempo} BPM{seekPitch?' · '+(seekPitch>0?'+':'')+seekPitch.toFixed(1)+'%':''}</small>
        </div>}
        <Player deck={deck} waves={waves}/>
        {s&&<div className="dj-tabs"><button aria-pressed={mode==='options'} onClick={()=>view('options')}>Варианты · {s.choices.length}</button>
            {s.choices.length>1&&s.choices.every(a=>a.media)&&
                <button className="dj-compare" onClick={()=>deck.comparing?deck.stop():deck.compare(s.choices)}
                    title="Слушать варианты по 15 секунд с Cue">{deck.comparing?'Стоп · '+deck.comparing:s.choices.length+' × 15 сек'}</button>}
            <button aria-pressed={mode==='find'} onClick={()=>view('find')}><Search/>Библиотека</button></div>}
        <div className="dj-detail" key={mode+(s?.id||'')}>
            {s&&mode==='options'?<>
                <div className="dj-choicebar" title={working}>
                    {listening&&!s.locked?<button className="dj-btn dj-accent" disabled={busy} onClick={()=>take(s,listening)}>
                        <Check/>Беру · {s.choices.indexOf(listening)+1} из {s.choices.length}</button>:
                    <button className={'dj-btn '+(s.locked?'dj-fixed':'dj-accent')} onClick={()=>changeLock(s)} disabled={busy}>
                        {s.locked?<><LockKeyhole/>Подтверждено</>:<><Check/>{s.needsMore?'Вернуть и подтвердить':'Подтвердить выбор'}</>}</button>}
                    <button className="dj-btn" onClick={()=>edit({kind:'alt',slot:s})}><Plus/>Вариант</button>
                </div>
                {!s.locked&&<button type="button" aria-pressed={!!s.needsMore} className="dj-request" disabled={busy}
                    onClick={()=>requestMore(s)} title="Отметить позицию для нового подбора и перейти дальше">
                    {s.needsMore?<><X/>Нужны ещё 3 · снять отметку</>:<><Search/>Ничего не подходит · найти ещё 3</>}
                </button>}
                {s.locked&&<small>Для замены нажми «Подтверждено». Слушать можно все варианты.</small>}
                {s.choices.map(a=>{
                    const active=!s.needsMore&&a.id===c.id,protectedChoice=active&&s.locked;
                    return <Track key={a.id} c={a} deck={deck} active={active}>
                        <button className="dj-icon" title="Правка варианта" disabled={busy||protectedChoice} onClick={()=>edit({kind:'alt',slot:s,choice:a})}><Pencil/></button>
                        <button className="dj-icon" title="Убрать вариант" disabled={busy||protectedChoice||s.choices.length===1} onClick={()=>edit({kind:'remove',slot:s,choice:a})}><Trash2/></button>
                        {!active&&!s.locked&&<button className="dj-btn" disabled={busy} onClick={()=>update({...s,pick:a.id,needsMore:false})}>Выбрать</button>}
                        <small className="dj-blend" title="Совместимость тональностей с соседями по Camelot">
                            {i>0&&'Вход · '+transition(rows[i-1].c,a)}
                            {i>0&&i<rows.length-1&&' / '}
                            {i<rows.length-1&&'Выход · '+transition(a,rows[i+1].c)}
                        </small>
                        {!s.locked&&<button className="dj-btn dj-accent" disabled={busy} onClick={()=>take(s,a)} title="Подтвердить трек и открыть следующую свободную позицию"><Check/>Беру</button>}
                        {active&&s.locked&&<small>Подтверждён</small>}
                    </Track>;
                })}
            </>:<SearchPanel {...{row,deck,library,rows,mix,append,edit,busy}}/>}
        </div>
    </aside>;
}
