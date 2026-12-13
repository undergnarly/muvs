import React, {useEffect,useMemo,useRef,useState} from 'react';
import {AlertCircle, CalendarDays, Check, Trash2, X} from 'lucide-react';
import {request} from '../studio';
import {calendarUrl,isDay,localDay,refKey,trackName,types,workspace} from './model';
import Calendar from './Calendar';
import './planner.css';

const Content=React.lazy(()=>import('./Content.jsx'));
const initial=new URLSearchParams(location.search);

async function content(path) {
    const res=await fetch('/content/api/'+path,{cache:'no-store',credentials:'same-origin'});
    if(res.status===401)window.dispatchEvent(new Event('studio-expired'));
    if(!res.ok)throw Error('Контент недоступен');
    return res.json();
}
const apis={plan:()=>request('/planning'),studio:()=>content('studio'),media:()=>content('state'),masters:()=>request('/mastering')};
const areas={plan:'план',studio:'съёмки и сценарии',media:'ролики и публикации',masters:'итоги мастеринга'};
function EventForm({draft,model,save,close}){
    const [e,set]=useState(draft);
    const [error,fail]=useState(''),[busy,wait]=useState(false);
    const dialog=useRef();
    useEffect(()=>{
        const d=dialog.current;d.showModal();return()=>d.close();
    },[]);
    const bind=k=>({value:e[k]||'',onChange:ev=>set({...e,[k]:ev.target.value})});
    const source=model.findSource(e.source);
    const options=model.choices.filter(o=>!e.collection||!model.scopes(o).length||model.scopes(o).includes(e.collection)||refKey(o)===refKey(e.source));
    async function apply(remove){
        if(busy||remove&&!window.confirm('Удалить только это событие из календаря? Трек и материалы сохранятся.'))return;
        wait(true);fail('');
        try{
            await save({op:remove?'remove':e.id?'edit':'add',id:e.id,item:e,revision:e.revisionAtOpen});
            close(remove?null:e);
        }catch(err){fail(err.message);wait(false);}
    }
    return <dialog ref={dialog} aria-label={e.id?'Изменить событие':'Новое событие'} className="p-editor"
        onCancel={ev=>{ev.preventDefault();if(!busy)close();}}>
        <form onSubmit={ev=>{ev.preventDefault();apply(false);}}>
            <div className="s-between"><h2>{e.id?'Изменить событие':'Новое событие'}</h2>
                <button type="button" className="s-icon" disabled={busy} onClick={()=>close()} aria-label="Закрыть"><X/></button></div>
            <label>Название<input required maxLength={220} placeholder="Например, снять тизер дропа" {...bind('title')}/></label>
            <div className="p-two"><label>Дата<input required type="date" {...bind('day')}/></label>
                <label>Время · Бали<input type="time" {...bind('time')}/></label></div>
            <div className="p-two"><label>Тип<select {...bind('kind')}>{Object.entries(types).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
                <label>Готовность<select {...bind('status')}>
                    <option value="auto">По данным студии</option><option value="todo">В работе</option><option value="done">Готово</option>
                </select></label></div>
            <label>Релиз<select value={e.collection} onChange={ev=>set({...e,collection:ev.target.value,track:'',source:null})}>
                <option value="">Без привязки</option>
                {model.db.collections.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select></label>
            <label>Трек<select {...bind('track')} required={['track','master'].includes(e.kind)} onChange={ev=>{
                const track=model.db.tracks.find(t=>t.id===ev.target.value);
                set({...e,track:track?.id||'',collection:track?.collection||e.collection});
            }}><option value="">Выбрать трек</option>{model.db.tracks.filter(t=>!e.collection||t.collection===e.collection).map(t=>
                <option key={t.id} value={t.id}>{trackName(t)}{!e.collection?' · '+model.groups.get(t.collection)?.name:''}</option>)}</select></label>
            <label>Карточка контента<select value={refKey(e.source)||''} onChange={ev=>{
                const o=options.find(o=>refKey(o)===ev.target.value);
                const t=model.musicFor(o);
                set({...e,source:o?{kind:o.kind,id:o.id}:null,collection:e.collection||t?.collection||model.scopes(o)[0]||'',
                    track:e.track||(!e.collection||t?.collection===e.collection?t?.id:'')||''});
            }}>
                <option value="">Без привязки</option>
                {e.source&&!source&&<option value={refKey(e.source)}>Карточка временно недоступна</option>}
                {options.map(o=><option key={refKey(o)} value={refKey(o)}>{({idea:'Идея',reel:'Ролик',shoot:'Съёмка',release:'Релиз',track:'Трек'})[o.kind]} · {o.title}</option>)}
            </select></label>
            <label>Заметка<textarea rows={2} maxLength={6000} {...bind('note')}/></label>
            {error&&<p className="p-error" role="alert">{error}</p>}
            <div className="s-between"><button type="button" className="s-chip" disabled={busy} onClick={()=>close()}>Отмена</button>
                {e.id&&<button className="s-icon" type="button" aria-label="Удалить событие" title="Удалить событие" disabled={busy} onClick={()=>apply(true)}><Trash2/></button>}
                <button className="s-lime" disabled={busy||!e.title.trim()}><Check/>Сохранить</button></div>
        </form>
    </dialog>;
}

export default function Planner({db,collection,section,lock}){
    const [data,setData]=useState(null),[errors,setErrors]=useState([]);
    const [draft,edit]=useState(null),[notice,notify]=useState(null);
    const [day,setDay]=useState(()=>{
        const date=new URLSearchParams(location.search).get('day');
        if(isDay(date))return date;
        const today=localDay();
        if(collection&&(today<collection.start||today>collection.end))return collection.start;
        return today;
    });
    const [retry,reload]=useState(0);
    const activeTrack=db.tracks.find(t=>t.id===initial.get('track')&&t.collection===collection?.id);
    const calendar=section==='calendar';
    useEffect(()=>{
        let alive=true,pending=false;
        async function load(){
            if(pending)return;
            pending=true;
            const values=await Promise.allSettled(Object.values(apis).map(fn=>fn()));
            if(!alive)return;
            const result={},missed=[];
            Object.keys(apis).forEach((key,i)=>{
                if(values[i].status==='fulfilled')result[key]=values[i].value;
                else missed.push(key);
            });
            setErrors(missed);
            setData(prev=>{
                if(prev?.plan&&(!result.plan||result.plan.revision<prev.plan.revision))result.plan=prev.plan;
                return result;
            });
            pending=false;
        }
        load();
        function refresh(){if(!document.hidden)load();}
        if(calendar)window.addEventListener('focus',refresh);
        const timer=calendar?setInterval(refresh,60000):null;
        return()=>{alive=false;clearInterval(timer);window.removeEventListener('focus',refresh);};
    },[calendar,retry]);
    const model=useMemo(()=>data?workspace({db,...data,plan:data.plan||{links:[],events:[]}}):null,[db,data]);
    async function save(change){
        if(data?.plan==null)throw Error('Не удалось загрузить план. Обнови страницу.');
        const plan=await request('/planning','PATCH',{revision:data.plan.revision,...change});
        setData(prev=>({...prev,plan}));return plan;
    }
    function open(fields={}){
        if(!data.plan){reload(x=>x+1);return;}
        const t=activeTrack;
        edit({day,time:'',kind:t?'track':'task',collection:collection?.id||'',track:t?.id||'',source:null,
            status:'auto',note:'',title:t?trackName(t):'',...fields,revisionAtOpen:data.plan.revision});
    }
    const choose=value=>{
        setDay(value);const url=new URL(location.href);
        url.searchParams.set('day',value);history.replaceState(null,'',url);
    };
    function finish(e){
        edit(null);
        if(e){
            if(calendar)choose(e.day);
            notify(e);
        }
    }
    if(!model)return <p className="s-empty">Загружаю расписание и контент…</p>;
    const props={model,collection,save,open,day,choose,activeTrack,lock,update:fields=>setData(prev=>({...prev,...fields}))};
    return <main className="p-area">
        {errors.length>0&&<div role="alert" className="p-alert"><AlertCircle/>Не загрузились {errors.map(k=>areas[k]).join(', ')}.
            <button className="s-chip" onClick={()=>reload(x=>x+1)}>Повторить</button></div>}
        {notice&&<div role="status" className="p-saved"><Check/>Событие сохранено
            <a href={calendarUrl(notice.day,notice.collection)}><CalendarDays/>К дате</a>
            <button className="s-icon" onClick={()=>notify(null)} aria-label="Закрыть"><X/></button></div>}
        {calendar?<Calendar {...props}/>:data.studio&&data.media?
            <React.Suspense fallback={<p className="s-empty">Загружаю контент…</p>}><Content {...props}/></React.Suspense>:
            <p className="s-empty">Карточки пока недоступны. <a href="/content/">Открыть прежнюю страницу</a></p>}
        {draft&&<EventForm {...{model,draft,save}} close={finish}/>}
    </main>;
}
