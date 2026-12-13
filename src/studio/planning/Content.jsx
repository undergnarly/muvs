import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowUpRight, CalendarPlus, CalendarDays, Link2, Upload} from 'lucide-react';
import {calendarUrl,contentUrl,format,refKey,releaseLabel,trackName} from './model';
import {primary,source} from '../studio';
import {mountContent} from './media';
import './content.css';

const pages=[['studio','Обзор'],['ideas','Идеи'],['shoots','Съёмки'],['library','Готовое'],['buffer','Запас'],['practice','Игра'],['analytics','Публикации']];
const active={release:'studio',track:'studio',idea:'ideas',shoot:'shoots',review:'library'};
const eventKind={idea:'post',reel:'post',release:'release',track:'task',shoot:'shoot'};

export default function Content(props){
    const {model,collection,save,open,activeTrack}=props;
    const [view,setView]=useState('studio'),[object,setObject]=useState(null);
    const [busy,wait]=useState(false),[error,fail]=useState('');
    const root=useRef(),controller=useRef(),live=useRef(props);
    useLayoutEffect(()=>{live.current=props;});
    const group=model.groups.get(collection?.id);
    const bound=group?.release;
    useEffect(()=>{
        const group=()=>live.current.model.groups.get(live.current.collection?.id);
        const bridge={
            group,track:()=>live.current.activeTrack,
            releaseLabel:o=>releaseLabel(o,live.current.model.months),
            card:()=>live.current.model.cardsByTrack.get(live.current.activeTrack?.id),
            updateStudio:studio=>live.current.update({studio}),
            updateMedia:media=>live.current.update({media}),
            media:()=>live.current.model.media,
            current:setObject,view:setView,
            lock:value=>{wait(value);live.current.lock(value);},
            includeReel:r=>!group()||live.current.model.scopes({kind:'reel',id:r?.id}).includes(group().id),
            bind:(collection,release)=>live.current.save({op:'link',collection,release})
        };
        controller.current=mountContent(root.current,bridge);
        return()=>{controller.current.dispose();live.current.lock(false);};
    },[]);
    async function bind(event){
        const release=event.target.value;
        wait(true);fail('');
        try{
            await save({op:'link',collection:collection.id,release});
            history.replaceState(null,'',contentUrl('studio',collection.id));
            location.reload();
        }catch(err){fail(err.message);wait(false);}
    }
    function dateFor(o){
        const kind=eventKind[o.kind];
        const ids=model.scopes(o),t=model.musicFor(o)||activeTrack;
        open({title:o.title,kind,source:{kind:o.kind,id:o.id},collection:t?.collection||ids[0]||collection?.id||'',track:t?.id||''});
    }
    async function bindTrack(event){
        const card=event.target.value;
        wait(true);fail('');
        try{
            await save({op:'trackLink',collection:group.id,release:bound.id,track:activeTrack.id,card});
            history.replaceState(null,'',location.pathname+location.search);
            location.reload();
        }catch(err){fail(err.message);wait(false);}
    }
    const current=object&&eventKind[object.kind]?object:null;
    const music=model.musicFor(current)||activeTrack;
    const version=music&&primary(music);
    const card=model.cardsByTrack.get(activeTrack?.id);
    const planned=current&&model.events.filter(e=>refKey(e.source)===refKey(current));
    const linked=model.objects.filter(o=>o.kind==='release');
    return <div className="c-shell">
        <div className="c-main-nav">
            <nav className="p-tabs" aria-label="Контент">
                {pages.map(([key,title])=><a key={key} href={'#'+key}
                    aria-current={(active[view]||view)===key?'page':undefined}>{key==='studio'&&bound?'Релиз':title}</a>)}
            </nav>
            <button className="s-lime" disabled={busy} onClick={()=>controller.current.upload()}><Upload/>Загрузить ролик</button>
        </div>
        {group&&<div className="c-linkbar">
            <details open={!bound||undefined}>
                <summary><Link2/>{bound?'Контент · '+bound.title:'Связать с карточкой контента'}</summary>
                <label>Карточка для «{group.name}»
                    <select aria-label="Карточка контента" disabled={busy} onChange={bind} value={bound?.id||''}>
                        <option value="">Без связи</option>
                        {linked.map(r=><option key={r.id} value={r.id} disabled={!!model.linked.get(r.id)&&model.linked.get(r.id)!==group.id}>
                            {r.title}{r.month?' · '+r.month:''}</option>)}
                    </select>
                </label>
                {!bound&&<p>Выбери карточку из архива или создай её в обзоре. Связь сохранится и в календаре.</p>}
            </details>
            <a href={contentUrl(view==='review'?'library':(active[view]||view),'all')}>Весь контент <ArrowUpRight/></a>
        </div>}
        {music&&<div className="c-music">
            <a href={'/admin/studio#'+music.id}>{trackName(music)}<ArrowUpRight/></a>
            {version&&<audio key={version.media} aria-label="Рендер из релиза" controls preload="none" src={source(version)}/>}
            <a href={'/admin/studio/mastering#'+music.id}>Мастеринг ↗</a>
            {activeTrack&&bound&&<select aria-label="Связать трек с карточкой контента" value={card?.id||''} disabled={busy} onChange={bindTrack}>
                <option value="">Связать трек с карточкой</option>
                {model.objects.filter(o=>o.kind==='track'&&o.releaseId===bound.id).map(o=>
                    <option key={o.id} disabled={!!model.musicFor(o)&&model.musicFor(o).id!==activeTrack.id} value={o.id}>{o.title}</option>)}
            </select>}
        </div>}
        {error&&<p role="alert" className="p-error">{error}</p>}
        {current&&<div className="c-schedule">
            <button className="s-chip" onClick={()=>dateFor(current)}><CalendarPlus/>{current.kind==='release'?'Запланировать релиз':'В календарь'}</button>
            {planned.map(e=><a key={e.uid} href={calendarUrl(e.day,e.collection)}><CalendarDays/>{format(e.day)} {e.time} · {e.label}</a>)}
        </div>}
        <div className="c-views" ref={root}>
            <section data-content-view="" aria-label="Рабочая область контента"/>
            <div id="notice" className="notice" role="status" aria-live="polite" hidden/>
            <dialog id="modal" aria-labelledby="modal-title"><div id="modal-body"/></dialog>
        </div>
    </div>;
}
