import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../../context/DataContext';
import { normalizePublicSlug } from '../../utils/publicSeo';
import { audienceOff, excludeBrowser } from '../../utils/audience';
import './Audience.css';

const metric = (rows,key,people=false)=>rows.find(row=>row.event===key)?.[people?'people':'total'] || 0;
const ratio = (num,den) => den ? Math.round(num/den*100)+'%' : '—';
const time = (seconds,n) => {
    if (!n) return '—';
    const s=Math.round(seconds/n);
    return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
};

function Breakdown({title, labels, rows, note}) {
    return <article>
        <h2>{title}</h2>
        <p>{note}</p>
        {rows.length ? <div className="aud-grid">
            <div className="aud-labels">{labels.map(label=><span key={label}>{label}</span>)}</div>
            {rows.map(([name,...values])=><div key={name} className="aud-item">
                <strong>{name}</strong>
                {values.map((value,i)=><span key={labels[i+1]}><small>{labels[i+1]}</small>{value}</span>)}
            </div>)}
        </div> : <p>За этот период данных пока нет.</p>}
    </article>;
}

function AudienceReport({report}) {
    const {projects,releases} = useData();
    const {totals,subjects,daily,acquisition,languages}=report;
    const stats = (event,people=false)=>metric(totals,event,people);
    const count = (subject) => (event,people=false)=>metric(subjects.filter(row=>row.subject===subject),event,people);
    const days = [];
    for(let t=Date.parse(report.since);t<=Date.parse(report.through);t+=86400000){
        const day=new Date(t).toISOString().slice(0,10);
        const rows=daily.filter(row=>row.day===day);
        days.push({day, views:metric(rows,'view',true),listeners:metric(rows,'start',true)});
    }
    const peak=Math.max(1,...days.map(d=>Math.max(d.views,d.listeners)));
    const catalog = releases.flatMap(r=>(r.tracks||[]).map(track=>[String(track.id),track.title]));
    const tracks = catalog.map(([id,name])=>{
        const n=count(id);
        return [name,n('start',true),n('start'),n('listen30'),n('listen60'),time(n('seconds'),n('start')),n('complete')];
    }).sort((a,b)=>b[1]-a[1] || b[2]-a[2]);
    const cases=projects.filter(p=>p.active!==false).map(p=>{
        const n=count(normalizePublicSlug(p.slug||p.title||p.id));
        return [p.title,n('view',true),n('detail'),n('screen'),n('external'),n('brief'),n('telegram'),n('submitted')];
    }).sort((a,b)=>b[1]-a[1]);
    const channels=[...new Set(acquisition.map(r=>[r.source,r.campaign].filter(Boolean).join(' / ')))].map(name=>{
        const n=(event,people=false)=>metric(acquisition.filter(r=>[r.source,r.campaign].filter(Boolean).join(' / ')===name),event,people);
        return [name,n('view',true),n('visit'),n('start',true),n('gamePlay',true),n('telegram'),n('submitted')];
    });
    return <>
        <div className="aud-total">
            {[['Посетители',stats('view',true),stats('visit')+' визитов'],['Слушатели',stats('start',true),stats('listen30',true)+' слушали 30 c'],
              ['Игроки',stats('gamePlay',true),stats('gameOpen',true)+' открыли игру'],['Заявки',stats('submitted'),stats('telegram')+' кликов в Telegram']].map(([k,v,s])=>
                <div key={k}><span>{k}</span><strong>{v}</strong><small>{s}</small></div>)}
        </div>
        <article>
            <header><h2>Аудитория по дням</h2><small>{report.since} — {report.through} · Бали</small></header>
            <p>Посетители · <b>слушатели</b> / Пик за день: {peak===1 && !stats('view')?0:peak}</p>
            <div className="aud-period">
                {days.map(d=><div key={d.day} title={d.day+': '+d.views+' / '+d.listeners}>
                    <i style={{height:d.views/peak*100+'%'}}/><i style={{height:d.listeners/peak*100+'%'}}/>
                </div>)}
            </div>
            <details><summary>Точные значения по дням</summary>{days.map(d=><p key={d.day}>{d.day} · {d.views} / {d.listeners}</p>)}</details>
        </article>
        <Breakdown title="Музыка" labels={['Трек','Людей','Стартов','30 с','60 с','Среднее','До конца']}
            rows={tracks} note="Время звучания без пауз и перемотки. Среднее на один старт. До конца — плеер дошёл до конца записи."/>
        <Breakdown title="Когда переключают" labels={['Трек','Скипы','До 10 с','До 30 с','Ср. до скипа','30 с / старты']}
            rows={catalog.map(([id,name])=>{const n=count(id);return [name,n('skip'),n('skip10'),n('skip30'),time(n('skipTime'),n('skip')),ratio(n('listen30'),n('start'))];})}
            note="Скип — смена трека до конца, не пауза и не закрытие вкладки. До 30 с включает первые 10 с."/>
        <Breakdown title="Veiled Game" labels={['Сцена','Увидели','Сыграли','Доля игроков']}
            rows={catalog.filter(([id])=>count(id)('gameReady')).map(([id,name])=>{const n=count(id);return [name,n('gameReady',true),n('gamePlay',true),ratio(n('gamePlay',true),n('gameReady',true))];})}
            note={'Сыграли — сделали действие в сцене во время музыки. Открыли финальный экран: '+stats('gameFinal',true)+'.'}/>
        <Breakdown title="Код · интерес к проектам" labels={['Кейс','Людей','Детали','Кадры','На сайт','Форма','TG','Заявки']}
            rows={cases} note="После «Людей» считаются действия, а не уникальные пользователи. TG — переход, не подтверждённое сообщение."/>
        <Breakdown title="Откуда приходят" labels={['Источник / кампания','Людей','Визиты','Слушали','Играли','TG','Заявки']}
            rows={channels} note="Источник первого входа в сессию. Для рекламы добавь utm_source=instagram и utm_campaign=code_jan."/>
        <Breakdown title="Страницы" labels={['Раздел','Входы','Просмотры','Людей']}
            rows={subjects.filter(r=>r.event==='view').map(r=>[r.subject,count(r.subject)('arrival'),r.total,r.people])}
            note={'Язык при просмотре · '+languages.filter(r=>r.event==='view').map(r=>r.lang.toUpperCase()+' '+r.total).join(' / ')}/>
        <Breakdown title="Внешние ссылки" labels={['Канал','Клики','Людей']}
            rows={subjects.filter(r=>r.event==='social').map(r=>[r.subject,r.total,r.people])}
            note={'Переходы из меню. Нажатия Play в Mixes: '+stats('mixVideo')+'.'}/>
    </>;
}
export default function Audience() {
    const [days,setDays] = useState(7);
    const [revision,refresh] = useState(0);
    const [result,setResult] = useState(null);
    useEffect(()=>{
        const abort = new AbortController();
        fetch('/api/audience?days='+days,{signal:abort.signal})
            .then(r=>r.ok ? r.json() : Promise.reject())
            .then(data=>setResult({days,revision,data}))
            .catch(()=>{if(!abort.signal.aborted)setResult({days,revision,error:true});});
        return ()=>abort.abort();
    },[days,revision]);
    const ready = result?.days===days && result.revision===revision;
    return <section className="aud">
        <header>
            <h1>Аудитория</h1>
            <div className="aud-switch">
                {[[1,'Сегодня'],[7,'7 дней'],[30,'30 дней']].map(([n,label])=>
                    <button key={n} aria-pressed={n===days} onClick={()=>setDays(n)}>{label}</button>)}
                <button onClick={()=>refresh(n=>n+1)}>Обновить</button>
            </div>
        </header>
        <header><p>{audienceOff()?'Этот браузер исключён.':<button className="aud-opt" onClick={async()=>{await excludeBrowser();refresh(n=>n+1);}}>Исключить мои заходы</button>}</p>
            <Link to="/admin/messages">Все заявки →</Link></header>
        <details>
            <summary>Как это считается</summary>
            <p>Люди — разные браузеры за период, а не идентифицированные пользователи. Визит — сессия во вкладке до 30 минут бездействия. Время и события считаются в день действия. Граница периода может разделить старт и завершение.</p>
            <p>Администратор не учитывается. Войди в админку на каждом своём устройстве один раз или отключи статистику в меню сайта. Инкогнито и другой браузер считаются отдельно.</p>
            <p>Хранение — 30 дней. Без статистики, при блокировке или обрыве соединения некоторые события не попадут в отчёт. Полный список полученных заявок смотри во входящих.</p>
        </details>
        {!ready ? <p role="status">Обновляю…</p> : result.error ? <p role="alert">Нет данных с сервера. Попробуй обновить.</p> :
            <AudienceReport report={result.data}/>}
    </section>;
}
