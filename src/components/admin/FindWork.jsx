import React, {useEffect,useState} from 'react';
import './FindWork.css';

const bali=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Makassar',dateStyle:'short'});
const time=new Intl.DateTimeFormat('ru-RU',{timeZone:'Asia/Makassar',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const source=(url,text)=>/^https:\/\//.test(url)?<a href={url} target="_blank" rel="noreferrer">{text} ↗</a>:null;

function Visit({row,history,stages,saved}) {
  const [stage,setStage]=useState(row.stage);
  const [day,setDay]=useState(row.day||'');
  const [note,setNote]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [done,setDone]=useState(false);
  async function save(event) {
    event.preventDefault();
    setBusy(true);setError('');setDone(false);
    try {
      const response=await fetch('/api/find-work/'+row.id,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({stage,day,note,version:history[0]?.seq||0})});
      if(response.status===409) return setError('Есть новая запись. Скопируй заметку и обнови страницу.');
      if(!response.ok) throw Error();
      saved(await response.json());setNote('');setDone(true);
    } catch {setError('Запись не сохранена. Проверь соединение и вход в админку.');}
    finally {setBusy(false);}
  }
  return <div className="fw-detail">
    <div><h3>С чего начать</h3><p>{row.ask}</p><p>{row.offer}</p>
      <h3>К кому обратиться</h3><p>{row.owner}</p><p>{row.contact}{row.phone && <><br/>{row.phone} · справочно</>}</p>
      <p className="fw-links">{source(row.url,'Источник')}{row.area!=='Bali' && source('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(row.name+' '+row.area+' Bali'),'Искать на карте')}</p>
      <small>Источник от {row.checked}. Для WhatsApp сначала получи согласие.</small>
    </div>
    <form onSubmit={save} onChange={()=>setDone(false)}>
      <label>Этап<select value={stage} onChange={e=>setStage(e.target.value)}>{stages.map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Следующий шаг по Бали<input type="date" value={day} onChange={e=>setDay(e.target.value)}/></label>
      <label>Новая заметка<textarea value={note} maxLength={600} rows="3" placeholder="Что обсудили и о чём договорились" onChange={e=>setNote(e.target.value)}/></label>
      <button disabled={busy}>{busy?'Сохраняю…':'Записать итог'}</button>
      {error&&<p role="alert">{error}</p>}{done&&<span role="status"> Сохранено</span>}
      {history.map(v=><p key={v.seq}><small>{time.format(new Date(v.logged))} · {v.stage} {v.day&&' · до '+v.day}</small><br/>{v.note}</p>)}
    </form>
  </div>;
}
export default function FindWork(){
  const [data,setData]=useState(null);
  const [tab,setTab]=useState(0);
  const [query,setQuery]=useState('');
  const [area,setArea]=useState('');
  const [stage,setStage]=useState('');
  const [failed,setFailed]=useState(false);
  const [version,refresh]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/find-work',{cache:'no-store',signal:controller.signal})
      .then(r=>r.ok?r.json():Promise.reject()).then(setData)
      .catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[version]);
  if(failed)return <div className="fw"><p>Не удалось загрузить журнал. Проверь вход в админку.</p><button onClick={()=>{setFailed(false);refresh(n=>n+1);}}>Повторить</button></div>;
  if(!data)return <p>Загружаю журнал…</p>;
  const {leads,visits,stages,jobs,stats}=data;
  const entries=leads.map(x=>{
    const history=visits.filter(v=>v.id===x.id);
    return {...x,history,stage:history[0]?.stage||x.stage,day:history[0]?.day};
  });
  const today=bali.format(new Date());
  const due=x=>x.day && x.day<=today && !['Не писать','Сделка'].includes(x.stage);
  const rows=entries.filter(x=>(!area||x.area===area)&&(!stage||(stage==='На сегодня'?due(x):stage===x.stage)));
  const match=(...items)=>items.join(' ').toLowerCase().includes(query.trim().toLowerCase());
  const list=rows.filter(x=>match(x.name,x.kind,x.area,x.contact,x.ask,x.history[0]?.note)).sort((a,b)=>Number(!!due(b))-Number(!!due(a)));
  const filtered=jobs.filter(x=>match(x.name,x.title,x.channel,x.status));
  const total=Object.values(stats).reduce((a,b)=>a+b,0);
  return <section className="fw" lang="ru">
    <header><h1>Поиск работы</h1><small>Синхронизация · {data.updated} Бали</small></header>
    <nav aria-label="Направления">{['Бали · '+leads.length,'Найм · '+jobs.length,'Фриланс'].map((x,i)=>
      <button key={i} aria-pressed={i===tab} onClick={()=>{setTab(i);setQuery('');}}>{x}</button>)}</nav>
    {tab===0&&<><div className="fw-line">{['Визит','Отправлено','Разговор','Встреча','Сделка','На сегодня'].map(s=>
      <button key={s} aria-pressed={s===stage} onClick={()=>{setStage(s===stage?'':s);setArea('');setQuery('');}}>{s} <b>{entries.filter(x=>s==='На сегодня'?due(x):x.stage===s).length}</b></button>)}</div>
      <div className="fw-filter"><input type="search" aria-label="Поиск по базе" placeholder="Название, ниша, заметка" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Район" value={area} onChange={e=>setArea(e.target.value)}><option value="">Все районы</option>{[...new Set(leads.map(x=>x.area))].sort().map(s=><option key={s}>{s}</option>)}</select>
      <select aria-label="Этап" value={stage} onChange={e=>setStage(e.target.value)}><option value="">Все этапы</option>{['На сегодня',...stages].map(s=><option key={s}>{s}</option>)}</select></div>
      <div className="fw-count"><small>Показано {list.length} из {leads.length}</small><button onClick={()=>{setQuery('');setArea('');setStage('');}}>Сбросить фильтры</button></div>
      {list.map(row=><details key={row.id}><summary><span><strong>{row.name}</strong><small>{row.area} · {row.kind}</small></span>
      <span className="fw-ask">{row.history[0]?.note || row.ask}</span>
      <span className={due(row)?'fw-due':'fw-stage'}>{row.stage}{row.day&&<small>{row.day}</small>}</span></summary>
      <Visit row={row} history={row.history} stages={stages} saved={v=>setData(d=>({...d,visits:[v,...d.visits]}))}/></details>)}
      {!list.length&&<p>По выбранным условиям записей нет.</p>}</>}
    {tab===1&&<><p>hh.ru · {data.jobTime} по Бали. {data.jobSummary}</p>
    <p>{jobs.filter(x=>!['Инициатива','Вопрос HR'].includes(x.status)).length} на вакансии · {jobs.filter(x=>x.status==='Инициатива').length} инициативных · {jobs.filter(x=>x.status==='Вопрос HR').length} вопросов HR</p>
    <input type="search" aria-label="Поиск по откликам" placeholder="Компания, роль или статус" value={query} onChange={e=>setQuery(e.target.value)}/>
    {!filtered.length&&<p>Совпадений нет.</p>}
    {filtered.map(x=><article key={x.url}><span>{source(x.url,x.name)}<small>{x.date} · {x.channel}</small></span><span>{x.title}<small>{x.pay}</small></span><span className="fw-stage">{x.status}</span></article>)}</>}
    {tab===2&&<><p>Последняя проверка · {data.freelanceTime} по Бали</p>
      {data.freelance.map(x=><div className="fw-money" key={x.name}>{x.name}<strong>{x.value}</strong></div>)}
      <h2>Проверка заказов</h2><p>В базе {total.toLocaleString('ru-RU')} ссылок. Разобрано {data.reviewed}, в резерве {stats.hold||0}. Один заказ может встречаться на нескольких площадках.</p>
      {data.reviews.map(x=><div className="fw-money" key={x.title}><small>{x.title}</small>{x.info}</div>)}</>}
  </section>;
}
