import React,{useState} from 'react';
import {ArrowUpRight, CalendarPlus, Check, ChevronLeft, ChevronRight, Circle, CircleCheck, Clock3, Dot, Pencil, Plus, SlidersHorizontal} from 'lucide-react';
import {calendarUrl,complete,contentUrl,format,localDay,monthGrid,refKey,shiftMonth,sourceHash,trackName} from './model';
import {statuses} from '../studio';

const tone=e=>e.ok===null?'neutral':e.ok?'done':'pending';
const when=d=>format(d,{day:'numeric',month:'long'});
function Entry({event:e,model,open,toggle,busy,today}){
    const group=e.groups.map(id=>model.groups.get(id)?.name).filter(Boolean).join(' · ');
    const icon=e.ok?<CircleCheck/>:<Circle/>;
    const t=e.track&&model.db.tracks.find(t=>t.id===e.track);
    return <article className={'p-entry '+tone(e)}>
        <div className="s-between">
            {e.manual?<button className="p-toggle" aria-pressed={e.ok} title={e.ok?'Вернуть в работу':'Отметить готовым'} disabled={busy}
                onClick={()=>toggle(e)}>{icon}{e.ok?'Готово':'В работе'}</button>:
                <span className="p-state">{e.ok===null?<Dot/>:icon}{e.ok===null?'Этап':e.ok?'Готово':'В работе'}</span>}
            {e.time&&<small><Clock3/>{e.time}</small>}
            {e.ok===false&&e.day<today&&<small className="p-overdue">Просрочено</small>}
            {e.manual&&<button className="s-icon" onClick={()=>open(e.manual)} title="Изменить событие" aria-label={'Изменить '+e.title}><Pencil/></button>}
        </div>
        <small>{e.label}{group&&group!==e.title?' · '+group:''}</small>
        {e.href?<a href={e.href}>{e.title}<ArrowUpRight/></a>:<strong>{e.title}</strong>}
        {e.detail&&<p>{e.detail}</p>}
        {t&&<div className="p-links"><a href={'/admin/studio#'+t.id}>{trackName(t)}</a><a href={'/admin/studio/mastering#'+t.id}>Мастеринг ↗</a></div>}
    </article>;
}

export default function Calendar({model,collection,open,day,choose,save,activeTrack}){
    const [filter,setFilter]=useState('all'),[error,fail]=useState(''),[busy,wait]=useState(false);
    const today=localDay(),month=day.slice(0,7);
    const focus=model.months.filter(m=>m.month===month&&(!collection||m.collection===collection.id));
    const scoped=model.events.filter(e=>!collection||e.groups.includes(collection.id));
    const visible=scoped.filter(e=>filter==='all'||(filter==='todo'?e.ok===false:e.ok===true));
    const monthRows=scoped.filter(e=>e.day.startsWith(month)&&e.ok!==null);
    const count=monthRows.filter(e=>e.ok).length;
    const rows=visible.filter(e=>e.day===day);
    const next=visible.filter(e=>e.day>day).slice(0,4);
    const groups=[...model.groups.values()].filter(c=>collection?c.id===collection.id:
        c.start.slice(0,7)<=month&&c.end.slice(0,7)>=month||scoped.some(e=>e.kind==='release'&&e.day.startsWith(month)&&e.groups.includes(c.id)));
    const awaiting=model.objects.filter(o=>(o.kind==='shoot'&&o.stage!=='filmed'&&!o.date&&!o.shootDate||
        o.kind==='release'&&o.month===month&&!o.releaseDate&&!['released','complete'].includes(o.phase))&&
        (!collection||model.scopes(o).includes(collection.id))&&
        !model.plan.events.some(e=>refKey(e.source)===refKey(o)||o.kind==='release'&&e.kind==='release'&&model.links.get(e.collection)===o.id));
    async function toggle(e){
        wait(true);fail('');
        try{await save({op:'edit',id:e.id,item:{...e.manual,status:e.ok?'todo':'done'}});}
        catch(err){fail(err.message);}
        finally{wait(false);}
    }
    const show=date=>{choose(date);if(matchMedia('(max-width: 840px)').matches)
        document.getElementById('day-plan')?.scrollIntoView({block:'nearest'});};
    const schedule=o=>open({title:o.title,kind:o.kind,collection:collection?.id||model.scopes(o)[0]||'',
        source:{kind:o.kind,id:o.id},track:''});
    return <>
        <div className="p-head">
            <div className="p-month"><h1>{format(day,{month:'long',year:'numeric'}).replace(/ г\.$/,'')}</h1>
                <button className="s-icon" onClick={()=>choose(shiftMonth(day,-1))} aria-label="Предыдущий месяц"><ChevronLeft/></button>
                <button className="s-icon" onClick={()=>choose(shiftMonth(day,1))} aria-label="Следующий месяц"><ChevronRight/></button>
                <button className="s-chip" onClick={()=>choose(today)}>Сегодня</button>
            </div>
            <button className="s-lime" onClick={()=>open()}><Plus/>{activeTrack?'План для трека':'Событие'}</button>
        </div>
        {!!model.months.length&&<section className="p-roadmap" aria-label="План релизов по месяцам">
            <nav aria-label="Перейти к месяцу">{model.months.map(m=>{
                const start=m.month+'-01',inside=!collection||collection.id===m.collection;
                const label=format(start,{month:'short',year:'numeric'}).replace(/ г\.$/,'');
                return <a key={m.month+m.name} href={calendarUrl(start,inside?collection?.id:'')}
                    aria-current={focus.includes(m)?'date':undefined}
                    onClick={e=>{if(inside&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();choose(start);}}}>
                    <small>{label}</small><b>{m.name}</b>
                </a>;
            })}</nav>
            {focus.map(m=><p key={m.name}><strong>{m.name}</strong> · {m.detail}</p>)}
        </section>}
        {activeTrack&&<p className="p-context">Новое событие для трека <b>{trackName(activeTrack)}</b></p>}
        <div className="p-layout">
            <div className="p-monthbox">
                <div className="p-meta">
                    <div className="p-tabs" aria-label="Готовность событий">
                        {[['all','Все',monthRows.length],['todo','В работе',monthRows.length-count],['done','Готово',count]].map(([key,name,n])=>
                            <button key={key} className={'p-'+key} onClick={()=>setFilter(key)} aria-pressed={filter===key}>{name}<small>{n}</small></button>)}
                    </div>
                    <small>Время Бали · UTC+8</small>
                </div>
                <div className="p-grid">
                    {['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(name=><span className="p-week" key={name}>{name}</span>)}
                    {monthGrid(day).map(date=>{
                        const items=visible.filter(e=>e.day===date);
                        const done=items.filter(e=>e.ok===true).length,pending=items.filter(e=>e.ok===false).length;
                        return <button key={date} className={'p-day'+(date.startsWith(month)?'':' p-out')+(today===date?' p-today':'')}
                            aria-label={when(date)+', готово '+done+', в работе '+pending} aria-pressed={date===day}
                            aria-current={date===today?'date':undefined} onClick={()=>show(date)}>
                            <b>{Number(date.slice(-2))}</b>
                            <span className="p-dots">{items.slice(0,4).map(e=><i key={e.uid} className={tone(e)}/>)}</span>
                            {items.slice(0,2).map(e=><span className={'p-tag '+tone(e)} key={e.uid} title={e.label+' · '+e.title}>
                                {e.kind==='cycle'?e.label:e.kind==='release'?'Релиз · '+e.title:(e.time?e.time+' ':'')+e.title}</span>)}
                            {items.length>2&&<small>+{items.length-2}</small>}
                        </button>;
                    })}
                </div>
                <div className="p-cycles">
                    {groups.map(c=>{
                        const planned=scoped.find(e=>e.kind==='release'&&e.groups.includes(c.id)&&e.day>=today)||
                            scoped.findLast(e=>e.kind==='release'&&e.groups.includes(c.id));
                        return <section key={c.id}>
                            <div className="s-between"><a href={'/admin/studio?release='+c.id}>{c.name}<ArrowUpRight/></a>
                                <button className="p-date" onClick={()=>choose(c.start)}>{format(c.start)} – {format(c.end)}</button></div>
                            <div className="p-line"><i style={{width:(c.total?c.ready*100/c.total:0)+'%'}}/></div>
                            <small>{c.detail}</small>
                            {!!c.pool.length&&<details className="p-tracklist"><summary>Готовность по трекам</summary>
                                {c.pool.map(t=>{
                                    const openNotes=(t.notes||[]).filter(n=>!n.done).length;
                                    const winner=model.masterRows.get(t.id)?.winner;
                                    return <div key={t.id}>
                                        <a href={'/admin/studio#'+t.id} className={complete(t)?'done':'pending'}>
                                            {complete(t)?<CircleCheck/>:<Circle/>}{trackName(t)}</a>
                                        <small>{openNotes?'Открытых правок · '+openNotes:statuses[t.status||'listen']}</small>
                                        <a href={'/admin/studio/mastering#'+t.id}>{winner?'Мастер · '+winner:'К мастерингу ↗'}</a>
                                    </div>;
                                })}
                            </details>}
                            <div className="p-links">
                                {planned?<button onClick={()=>{setFilter('all');choose(planned.day);}}>Релиз · {when(planned.day)}</button>:
                                    <button onClick={()=>open({kind:'release',title:c.name,collection:c.id,track:'',
                                        source:c.release?{kind:'release',id:c.release.id}:null})}><CalendarPlus/>Назначить выход</button>}
                                <a href={contentUrl('',c.id)}>Контент ↗</a>
                            </div>
                        </section>;
                    })}
                </div>
                <p className="p-key"><SlidersHorizontal/>В расчёте готовности учитываются отбор, статус «Готово» и открытые правки. Даты цикла и выхода задаются отдельно.</p>
            </div>
            <aside className="p-panel" id="day-plan">
                <div className="p-rail-head"><div><small>{format(day,{weekday:'long'})}{day===today?' · Сегодня':''}</small><h2>{when(day)}</h2></div>
                    <button className="s-icon" title="Добавить событие" aria-label="Добавить событие" onClick={()=>open()}><CalendarPlus/></button></div>
                {error&&<p role="alert" className="p-error">{error}</p>}
                {rows.length?rows.map(e=><Entry key={e.uid} {...{model,open,busy,toggle,today}} event={e}/>):<div className="p-blank">
                    <p>{filter==='all'?'На этот день планов пока нет.':'Нет событий с таким статусом.'}</p>
                    <button className="s-chip" onClick={()=>filter==='all'?open():setFilter('all')}>{filter==='all'?'Запланировать':'Показать всё'}</button>
                </div>}
                {next.length>0&&<section className="p-next"><h3>Дальше по плану</h3>
                    {next.map(e=><button key={e.uid} onClick={()=>choose(e.day)}>
                        <i className={tone(e)}/><span><b>{e.title}</b><small>{e.label}{e.time?' · '+e.time:''}</small></span><small>{format(e.day)}</small>
                    </button>)}</section>}
                {!!awaiting.length&&<section className="p-next"><h3>Без даты · {awaiting.length}</h3>
                    {awaiting.map(o=><div className="s-between" key={o.id}><a href={contentUrl(sourceHash(o),collection?.id)}>{o.title}</a>
                        <button className="s-icon" title="Назначить дату" onClick={()=>schedule(o)}><CalendarPlus/></button></div>)}</section>}
            </aside>
        </div>
    </>;
}
