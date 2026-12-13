import React,{useEffect,useState} from 'react';
import {ChevronDown, Moon, Pause, Play} from 'lucide-react';
import {clock,openNotes,pad,request} from './studio';

export default function Night({tracks,paused,setDb,show,fail,busy}) {
    const [saving,setSaving]=useState(false), [now,setNow]=useState(()=>Date.now());
    const [view,setView]=useState('all');
    useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(id);},[]);
    const stages={all:'Все',pending:'В очереди',working:'В работе',review:'Послушать',question:'Уточнить',later:'Отложено'};
    const items=tracks.flatMap(t=>openNotes(t).map(n=>({t,n,
        stage:n.review?'review':n.question?'question':n.deferred||t.status==='shelve'?'later':
            t.night?.until>now&&t.night.notes.includes(n.id)?'working':'pending'
    }))).sort((a,b)=>(b.t.rating||0)-(a.t.rating||0)||a.n.date.localeCompare(b.n.date)||a.n.id.localeCompare(b.n.id));
    const count=key=>key==='all'?items.length:items.filter(row=>row.stage===key).length;
    const toggle=async()=>{
        try{setSaving(true);setDb(await request('/night-settings','PATCH',{paused:!paused}));}
        catch(e){fail(e.message);}
        finally{setSaving(false);}
    };
    return <details className="s-night">
        <summary><Moon/><b>{paused?'Смена на паузе':'Ночная очередь'}</b><span>{count('pending')} в очереди · {count('review')} послушать</span><ChevronDown/></summary>
        <div className="s-between"><small>22:00–09:00 · Сингапур<br/>По рейтингу · один проект за раз</small>
            <button className="s-chip" disabled={busy||saving} onClick={toggle}>{paused?<><Play/>Возобновить</>:<><Pause/>Пауза</>}</button>
        </div>
        <p>{paused?'Доступ агента приостановлен. Новые заметки остаются в очереди.':'Сначала треки с высокой оценкой. При равной оценке первой идёт более ранняя заметка. После прослушивания можно принять или вернуть правку.'}</p>
        <div className="s-chips">{Object.entries(stages).map(([key,label])=>(key==='all'||count(key)>0||view===key)&&
            <button key={key} onClick={()=>setView(key)} className={view===key?'active':''}>{label} {count(key)}</button>)}</div>
        <div className="s-jobs">
            {items.filter(row=>view==='all'||row.stage===view).map(({t,n,stage})=>
                <button key={n.id} onClick={()=>show(t)}><span>{pad(t.number)}</span>
                    <div><b>{t.finalTitle||t.workingTitle||t.name}</b><p>{n.time!=null?clock(n.time)+' · ':''}{n.brief||n.text||'Голосовая заметка'}</p></div>
                    <small className={stage}>{stages[stage]}</small></button>)}
            {!count(view)&&<p>Здесь пока нет правок.</p>}
        </div>
    </details>;
}
