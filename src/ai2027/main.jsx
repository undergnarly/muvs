import { createRoot } from 'react-dom/client'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, BookOpen,
  Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Download,
  Files, History, Link2, Menu, Search, Target, X, BriefcaseBusiness, Compass, Radar,
} from 'lucide-react'
import baseline from './data/baseline.json'
import archive from './data/archive.json'
import december from './data/december.json'
import research from './data/research.json'
import sources from './data/sources.json'
import indicators from './data/indicators.json'
import { atEdition, displayDate, dateAfter, monthStatus, statuses, editionId, editionLabel } from './ledger'
import Orbit from './Orbit'
import Trajectory from './Trajectory'
import './forecast.css'
import { Sources, Flag } from './Evidence'
import society from './data/society.json'
import { socialView } from './society'
import { Story, SocialTrends, ReportLink } from './Society.jsx'

const firstMonth = { ...december, id: '2026-12', result: 'part', changes: [] }
const abbreviations = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек']
const newest = archive.length - 1
const cap = text => text[0].toLocaleUpperCase('ru-RU') + text.slice(1)
const num = n => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
const navigation = [['calendar','Календарь'],['society','Жизнь'],['models','Модели'],['analysis','Сверка'],['scenarios','Сценарии'],['journal','Журнал']]
function CopyButton({ value, label }) {
  const [state,setState]=useState('')
  const timeout=useRef(null)
  useEffect(()=>()=>clearTimeout(timeout.current),[])
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setState('Скопировано')
    } catch {
      window.prompt('Скопируйте текст', value)
      return
    }
    clearTimeout(timeout.current)
    timeout.current=setTimeout(()=>setState(''),2400)
  }
  return <button type="button" className="ghost" onClick={copy} aria-live="polite">{state ? <Check/> : <Link2/>}{state || label}</button>
}

function Top({ open,hasSociety }) {
  const [menu,setMenu]=useState(false)
  useEffect(()=>{
    const esc = e => { if (e.key==='Escape') setMenu(false) }
    document.addEventListener('keydown',esc)
    return ()=>document.removeEventListener('keydown',esc)
  },[])
  return <header id="top">
    <div className="wrap topbar">
      <a className="brand" href="/" aria-label="Главная MUVS"><img alt="MUVS" src="/images/logo.png" width="90" height="48"/></a>
      <nav className={menu?'nav open':'nav'} aria-label="Основные разделы" id="nav">
        {navigation.filter(([id])=>hasSociety||id!=='society').map(([id,label])=><a onClick={()=>setMenu(false)} key={id} href={'#'+id}>{label}</a>)}
      </nav>
      <div className="tools">
        <button className="outline" onClick={()=>{ setMenu(false); open('sources') }}><BookOpen/>Источники</button>
        <button className="icon menu" aria-label={menu?'Закрыть меню':'Открыть меню'} aria-expanded={menu} aria-controls="nav" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
      </div>
    </div>
  </header>
}

function YearList({view,showMonth,social}) {
  const [people,select]=useState(!!social)
  return <div className="year-list">
    {social&&<div className="filters" role="group" aria-label="Режим обзора">
      <button aria-pressed={people} onClick={()=>select(true)}>В жизни</button>
      <button aria-pressed={!people} onClick={()=>select(false)}>Технологии</button>
    </div>}
    {people?<><p>Сцены из жизни и оценки масштаба. Выбери месяц, чтобы увидеть расчёт, прогноз моделей и источники.</p>
      {view.months.map(item=>{
        const scene=social.stories[item.id]
        if(!scene) return null
        return <button key={item.id} onClick={()=>showMonth(item.id)} className="story-option">
          <span><small>{cap(displayDate(item.id))} · {scene.topic}</small>
            <b>{scene.title}</b><span><em>{scene.value}</em> {scene.label}</span></span><ChevronRight/>
        </button>
      })}</> : <><p>Выбери месяц, чтобы сравнить мой критерий с главой AI 2027. Число справа — вероятность по выбранной версии.</p>
    {view.months.map(item=><button key={item.id} onClick={()=>showMonth(item.id)}>
      <span><small>{cap(displayDate(item.id))}</small><b>{item.title}</b>
      <span>{indicators[item.id]?.label || item.indicator || item.test}</span></span>
      <span className="year-value">{item.probability}%
        {item.probability!==item.first.probability&&<small>было {item.first.probability}%</small>}
        {item.result&&<small>{statuses[item.result]}</small>}
      </span><ChevronRight/>
    </button>)}</>}
  </div>
}

function observation(item,view){
  if(item.observation) return item.observation
  const ref=indicators[item.id]?.observed
  if(!ref) return null
  if(!Object.hasOwn(view.readings,ref)) return ref
  const [date,name,score]=view.readings[ref]
  if(ref==='rli') return name+' · '+num(score)+'% в RLI по таблице на '+displayDate(date)+'.'
  if(ref==='eci') return name+' · '+num(score)+' ECI в таблице от '+displayDate(date)+'.'
  if(ref==='decide') return cap(displayDate(date.slice(0,7)))+' · '+name+' зафиксировала '+num(score)+'% в категории выбора решения.'
  return null
}

function visibleSources(view){
  return Object.fromEntries(Object.entries(sources).filter(([,s])=>!s.since || s.since<=editionId(view.current)))
}

function Dialog({ type, close, view, showMonth, social }) {
  const ref=useRef(null)
  const [search,setSearch]=useState('')
  const isLibrary=type==='sources'
  const list=Object.entries(visibleSources(view)).filter(([,s])=>[s.by,s.name,s.date,new URL(s.url).hostname].join(' ').toLowerCase().includes(search.toLowerCase().trim()))
  useEffect(()=>{
    const dialog=ref.current
    const restore=document.body.style.overflow
    document.body.style.overflow='hidden'
    dialog.showModal()
    return ()=>{ dialog.close(); document.body.style.overflow=restore }
  },[])
  return <dialog ref={ref} aria-labelledby="modal-title" onCancel={close} onClick={e=>{ if (e.target === ref.current) close() }}>
    <div className="dialog-box">
      <div className="modal-top"><h2 id="modal-title">{isLibrary?'Источники':type==='year'?'Прогноз на год':'Как читать прогноз'}</h2><button className="icon" autoFocus aria-label="Закрыть" onClick={close}><X/></button></div>
      {type==='year'?<YearList view={view} showMonth={showMonth} social={social}/>:isLibrary ? <>
        <label className="search"><Search/><input type="search" aria-label="Поиск по источникам" value={search} placeholder="Автор, тема или организация" onChange={e=>setSearch(e.target.value)} /><span>{list.length}</span></label>
        <div className="library">
          {list.map(([id,item])=><a key={id} href={item.url} target="_blank" rel="noreferrer">
            <span><small>{item.by} · {item.date}</small>{item.name}</span><ArrowUpRight/></a>)}
          {!list.length&&<p>Ничего не найдено. Попробуйте «METR» или «найм».</p>}
        </div></> :
        <div className="prose">
          <h3>Сперва разделяю три вопроса</h3>
          <p>Что умеет модель на тесте? Что она без помощи доводит до конца в реальной работе? Решил ли заказчик за это платить? Проверяю каждый вопрос отдельно.</p>
          <h3>Что именно сравнивается</h3>
          <p>В апреле 2025 года авторы AI 2027 описали один возможный ход событий. Название указывает на вероятный в их глазах год. Это не обещание и не медиана всех авторов. Вымышленная OpenBrain не тождественна OpenAI или Anthropic.</p>
          <p>Для 2026-го в тексте есть периоды. Помесячные главы начинаются с января 2027-го. Когда в декабре я ссылаюсь на ориентир 2×, я опираюсь и на ноябрьское пояснение авторов.</p>
          {social&&<><h3>Что значат истории из жизни</h3>
          <p>Сцены 2027 года — мои предположения. Месяц выбираю как срок для сверки или характерный момент года. Условия у отраслей и стран разные. У статистики подписаны аудитория и территория. В примерах со студией и командой из ста человек можно проверить арифметику, но нельзя узнать судьбу отдельного сотрудника.</p>
          <p>Пять рядов в графике измеряют разные вещи. На каждой линии заполняю пропуски только для отображения траектории. Для сверки беру опубликованные точки, а диапазон сценариев задаю сам. Это не статистический доверительный интервал. Апрельский пример расчёта и бытовые истории не входят в оценку Брайера.</p></>}
          <h3>Откуда взялись проценты</h3>
          <p>Вероятность рядом с месяцем относится только к указанному критерию. Это моя субъективная оценка, сделанная с помощью ИИ. Выше всего я ставлю сопоставимые независимые замеры, затем данные лабораторий и только потом экспертные прогнозы. Повторение одного и того же исследования в нескольких прогнозах не добавляет независимых наблюдений.</p>
          <h3>Когда засчитываю результат</h3>
          <p>Короткий критерий под прогнозом проверяет только один его аспект. Например, результат на проектах с фриланса ничего не говорит о самообучении Agent-2. Совпадение с оригинальным сюжетом отмечаю отдельно.</p>
          <p>Для порогов «к концу месяца» учитываю данные, доступные до 23:59 последнего дня по Сингапуру. Для отложенной статистики беру указанный в прогнозе период измерения. Решение можно вынести позже. Изменившаяся методика и отсутствие сведений получают отдельную отметку.</p>
          <p>Epoch заново оценивает баллы старых моделей по мере поступления результатов. История до 21 декабря 2026-го взята из одного пересчёта. Для будущих сверок сохраняю дату и версию таблицы. При пересмотре шкалы отдельно проверяю, как изменилась оценка одной и той же модели.</p>
          <p>Проверяю исходные вероятности по оценке Брайера. Для каждого решённого вопроса беру квадрат разницы между вероятностью от 0 до 1 и исходом (1 или 0), затем усредняю. Чем ближе к нулю, тем лучше. Сюжетные совпадения и неразрешённые вопросы в расчёт не входят.</p>
          <h3>История вместо перезаписи</h3>
          <p>Журнал сохраняет факты, источники и изменения оценок по датам. Обзор обновляется при выпуске новой сверки. Если её ещё нет, на странице видна дата последней проверки.</p>
          <Sources ids={['sc','nov','plan','fri','tr']} />
        </div>}
    </div>
  </dialog>
}

function Lead({ view, open }) {
  return <section className="hero" aria-labelledby="heading">
    <div className="wrap hero-inner">
      <Orbit/>
      <div className="hero-text">
        <div className="overline"><span className="beacon"/> Срез на {displayDate(view.current.date)}</div>
        <h1 id="heading">AI <span>2027</span></h1>
        <p>{view.lead}</p>
        <div className="hero-actions">
          <a className="primary" href="#calendar">Смотреть прогноз <ArrowDown size={17}/></a>
          <button className="text-link" onClick={()=>open('method')}><CircleHelp size={17}/> Методика</button>
        </div>
      </div>
    </div>
  </section>
}

function MonthStrip({months, selected, move}) {
  const list=useRef(null)
  useEffect(()=>{
    const bar=list.current
    const active=bar.children[selected]
    if (!active) return
    bar.scrollLeft=active.offsetLeft+active.offsetWidth/2-bar.clientWidth/2
  },[selected])
  function keys(e){
    const next={ArrowLeft:selected-1, ArrowRight:selected+1, Home:0, End:months.length-1}[e.key]
    if (next==null) return
    e.preventDefault()
    if (list.current.children[next]) {
      move(next)
      list.current.children[next].focus({preventScroll:true})
    }
  }
  return <div className="month-strip" ref={list} onKeyDown={keys} role="tablist" aria-label="Выбор месяца">
    {months.map(({id},index)=><button key={id} id={'tab-'+id} type="button" role="tab" tabIndex={index===selected?0:-1}
      aria-label={displayDate(id)} aria-selected={index===selected} aria-controls="issue" onClick={()=>move(index)}>
      {abbreviations[Number(id.slice(5))-1]}{(index===0||id.endsWith('-01'))&&<sup>{id.slice(2,4)}</sup>}
    </button>)}
  </div>
}

function MonthPanel({ months, selected, move, view, open, social, seeChart }) {
  const item=months[selected]
  const past=selected===0
  const status=monthStatus(item,view.current.date)
  const eventRefs=item.changes.flatMap(entry=>entry.refs)
  const links=(past || item.id>'2027-12') ? item.refs : [item.id>='2027-11'?'race':'sc',...item.refs]
  const updated = item.changes.some(u=>u.outlook||u.probability!=null||u.work)
  const monthTitle=cap(displayDate(item.id))
  const sourceTitle=item.id>'2027-12'?'После сценария':'Сценарий AI 2027'
  function next(i) {
    move(i)
    const section=document.getElementById('calendar')
    if (section.getBoundingClientRect().top < -80) section.scrollIntoView({block:'start'})
  }
  return <section id="calendar" className="wrap calendar" aria-label="Календарь прогнозов">
    <div className="section-top">
      <h2>{monthTitle}</h2>
      <div className="period-controls">
        <button className="outline year" onClick={()=>open('year')}>Весь год</button>
        <button className="icon" aria-label="Предыдущий месяц" onClick={()=>move(selected-1)} disabled={selected===0}><ChevronLeft/></button>
        <button className="icon" aria-label="Следующий месяц" onClick={()=>move(selected+1)} disabled={selected===months.length-1}><ChevronRight/></button>
      </div>
    </div>
    <MonthStrip months={months} selected={selected} move={move}/>
    <div id="issue" role="tabpanel" aria-labelledby={'tab-'+item.id} tabIndex={0} key={item.id}>
      {social&&<Story story={social.stories[item.id]} seeChart={seeChart}/>}
      <article className="issue">
      {social?.stories[item.id]&&<div className="tech-tag">Модели и исследования</div>}
      <div className="issue-heading">
        <h3>{item.title}</h3>
        <Flag type={status}/>
      </div>
      <div className="compare">
        <div>
          <h4><BookOpen/>{sourceTitle}</h4>
          <p>{item.original}</p>
        </div>
        <div>
          <h4><Radar/>{past?'Что произошло':'Мой прогноз'}</h4>
          <p>{past?item.actual:item.outlook}</p>
        </div>
      </div>
      {past ? <div className="takeaway"><span>Мой вывод</span><p>{item.outlook}</p></div> :
        <div className="criterion">
          <div><h4><Target/>Критерий проверки</h4><p>{item.test}</p></div>
          <button className="odds" onClick={()=>open('method')} title="Как читать вероятность">
            <b>{item.probability}%</b><span>Моя оценка <CircleHelp size={12}/></span>
            {item.probability!==item.first.probability&&<small>Было {item.first.probability}%</small>}
          </button>
        </div>}
      {!past && observation(item,view) && <div className="measured"><span>{item.result?'Последний замер':'С чем сравнить'}</span>{observation(item,view)}</div>}
      {item.changes.length>0&&<div className="change-block">
        <h4><History/>Сверки по этому месяцу</h4>
        {item.changes.map(change=><div key={editionId(change)}><b>{editionLabel(change)}{change.probability!=null?' · '+change.probability+'%':''}</b>
          {change.verdict&&<span className="scenario-check">Сценарий AI 2027 <Flag type={change.verdict}/></span>}
          <p>{change.reason}</p>{change.outlook && change.outlook!==item.outlook && <p>{change.outlook}</p>}
          {change.work && change.work!==item.work && <p>{change.work}</p>}<Sources ids={change.refs}/></div>)}
        {updated&&<details><summary>Первая версия · {displayDate(item.created)}</summary>
          <p>{item.first.probability}% · {item.first.outlook}</p>{item.first.work!==item.work&&<p>{item.first.work}</p>}</details>}
        </div>}
      <details className="deep">
        <summary><span>{past?'Что можно проверить точнее':'Почему так и как подготовиться'}</span><ChevronDown/></summary>
        {updated&&<h4>Исходная логика</h4>}<p>{item.why} {past && item.test}</p>
        <h4><BriefcaseBusiness/>Для работы</h4><p>{item.work}</p>
      </details>
      <div className="issue-foot">
        <Sources ids={[...links,...eventRefs]}/>
        <CopyButton key={item.id} value={window.location.origin+'/ai-2027?month='+item.id + (view.entries.length!==archive.length?'&asof='+editionId(view.current):'')+'#calendar'} label="Ссылка на месяц"/>
      </div>
      </article>
    </div>
    <div className="change-month">
      {selected>0?<button onClick={()=>next(selected-1)}><ArrowLeft/>{cap(displayDate(months[selected-1].id))}</button>:<span/>}
      {selected<months.length-1&&<button onClick={()=>next(selected+1)}>{cap(displayDate(months[selected+1].id))}<ArrowRight/></button>}
    </div>
  </section>
}

function SectionTitle({ id, label, title, extra }) {
  return <div className="sec-title"><div className="overline"><span>{id}</span>{label}</div>
     <div className="section-top"><h2>{title}</h2>{extra}</div></div>
}

function Row({label,value,unit='%',tone=''}) {
  return <div className={'bar '+tone}><span>{label}</span>
    <div><i style={{width:value+'%'}}/></div><b>{num(value)}{unit}</b></div>
}


function Models({view}) {
  const {eci,rli,build,decide}=view.readings
  const evidence=view.entries.flatMap(e=>e.events.filter(t=>t.refs.some(id=>['rl','an','front','eci'].includes(id))).flatMap(t=>t.refs))
  return <section className="wrap chapter" id="models">
    <SectionTitle id="01" label="Возможности моделей" title="Где мы сейчас"/>
    <p className="intro">Один график показывает рост результатов на тестах. Две проверки ниже показывают, как далеко этот рост переносится в работу.</p>
    <div className="panel graph">
      <div className="graph-top">
        <div><h3>Индекс возможностей Epoch AI</h3><p>Лучший опубликованный результат ECI</p></div>
        <div className="current-stat"><strong>{num(eci[2])}</strong><span>{eci[1]}<small>{displayDate(eci[0])}</small></span></div>
      </div>
      <Trajectory series={view.series} branches={view.branches}/>
      <div className="graph-notes"><p>По пересчёту от 21 декабря 2026-го за 2025 год максимум вырос на 16,1 пункта. С декабря 2025-го по 21 декабря 2026-го прибавилось ещё 20,2. В опросе LEAP медианы групп для закрытых моделей на конец 2027-го составили 190–192 балла. Мой ориентир при устойчивом росте — 195.</p>
      <p>ECI объединяет несколько тестов. Десять баллов здесь не означают десять процентов автоматизированной работы. Пунктир показывает три возможных исхода на конец года. Промежуточные значения не прогнозируются.</p></div>
      <Sources ids={['front','eci','wave',...evidence.filter(id=>!['rl','an'].includes(id))]}/>
    </div>
    <div className="twins">
      <div className="panel measure">
        <div className="eyebrow"><Files/>Заказы с фриланса</div>
        <h3>Сдать готовый проект</h3>
        <p>Доля проектов Remote Labor Index, на которых ИИ получил результат не хуже принятой работы человека.</p>
        <div className="stat"><strong>{num(rli[2])}%</strong><span>{rli[1]}</span></div>
        <div className="bars">
          <Row label={rli[1]} value={rli[2]}/><Row label="Claude Fable 5.2" value={41.25} tone="slate"/><Row label="Gemini 4 Neon" value={23.33} tone="slate"/>
        </div>
        <p className="hint">Рекорд на {displayDate(rli[0])}. Для сравнения взяты две модели из декабрьской таблицы 2026 года. Задания и файлы уже собраны. Общение с заказчиком и долгосрочное сопровождение в проверку не входят.</p>
        <Sources ids={['rl']}/>
      </div>
      <div className="panel measure lavender">
        <div className="eyebrow"><Compass/>Внутри {build[1]}</div>
        <h3>Выбрать следующий шаг</h3>
        <p>Доля задач, где ИИ выполняет основную работу под руководством человека или самостоятельнее. В исследовании это уровень AL4 и выше.</p>
        <div className="stat"><strong>{num(decide[2])}%</strong><span>выбор решения</span></div>
        <div className="bars">
          <Row label="Создание систем" value={build[2]} tone="slate"/>
          <Row label="Выбор решения" value={decide[2]}/>
        </div>
        <p className="hint">{cap(displayDate(build[0].slice(0,7)))}. В первом срезе изучили 5 597 рабочих процессов. Умение реализовать эксперимент сильно опережало умение выбрать, какой эксперимент нужен. Нельзя переносить эту долю на весь рынок.</p>
        <Sources ids={['an','oa']}/>
      </div>
    </div>
    <details className="callout">
      <summary><span><Clock3/>Сколько часов агент работает сам?</span><ChevronDown/></summary>
      <p>В октябре 2026-го у OpenAI доля исследовательских задач длиной 2–4 часа, которые ИИ завершил автономно, составила 46% против 23% в марте. Для задач на 4–8 часов рост был с 13% до 35%. Это оценки сотрудников для работы внутри компании.</p>
      <p>У METR «горизонт 50%» означает длительность задачи для человека, при которой у агента равные шансы справиться и ошибиться. В ноябрьской оценке этот горизонт удваивался примерно каждые 3,6 месяца. Это не длительность запуска агента. Для работы с дорогой ошибкой важнее надёжность выше 50%.</p>
      <Sources ids={['oa','an','pub']}/>
    </details>
  </section>
}

function Analysis() {
  const [filter,set]=useState(0)
  const list=research.audit.filter((_,i)=>!filter||(filter===1?[0,1,2,4,5].includes(i):![0,1,2,4,5].includes(i)))
  return <section className="wrap chapter" id="analysis">
    <SectionTitle id="02" label="Сверка с оригиналом" title="Что сбылось к декабрю 2026-го"/>
    <p className="intro">AI 2027 точно уловил сдвиг к управлению агентами. Проверить величину ускорения гораздо труднее. В политике и на рынке труда тоже есть и ранние совпадения, и промахи.</p>
    <div className="filters" role="group" aria-label="Какие предсказания показать">
      {['Все','Модели','Общество и рынок'].map((name,i)=><button key={name} aria-pressed={i===filter} onClick={()=>set(i)}>{name}</button>)}
    </div>
    <div className="audit">
      {list.map(a=><details key={a.title} className="audit-row">
        <summary><small>{a.period}</small><span>{a.title}</span><Flag type={a.status}/><ChevronDown/></summary>
        <div className="audit-body">
          <p><b>В сценарии</b>{a.original}</p>
          <p><b>На практике</b>{a.actual}</p>
          <Sources ids={a.refs}/>
        </div>
      </details>)}
    </div>
    <div className="panel timing">
      <h3>Опередили сценарий на пять месяцев?</h3>
      <div className="twins">
        <div><h4>Как считают авторы</h4>
        <p>В феврале 2026-го авторы оценивали темп части измеримых изменений в 65% от сценарного, в августе — в 70–90%. Это оценки скорости по выборке показателей. Процентом сбывшихся предсказаний эти цифры считать нельзя.</p>
        <p>В ноябре авторы предположили, что благодаря ИИ темп вырос в 1,7 раза, и восстановили траекторию своего сценария. По этому расчёту ноябрь 2026-го похож на апрель 2027-го в сценарии.</p>
        <Sources ids={['feb','aug','nov']}/></div>
        <div><h4>Почему я осторожнее</h4>
        <p>У METR темп роста внутреннего индекса Anthropic оказался в 1,9 раза выше прежнего, с 95%-м интервалом от 1,5 до 2,8. Источником изменений могли быть и другие факторы. На открытых моделях METR пока не видит такого же ясного общего ускорения.</p>
        <p>По использованию агентов мы близко к концу 2026-го в сюжете. Для независимого ИИ-исследователя уровня лучших людей открытых доказательств ещё мало.</p>
        <Sources ids={['met','saf','pub']}/></div>
      </div>
    </div>
  </section>
}


function Scenarios({view}) {
  const [focus,select]=useState('base')
  const scenario=view.branches.find(b=>b.id===focus)
  return <section className="wrap chapter" id="scenarios">
    <SectionTitle id="03" label="Прогноз на год" title="Три варианта декабря 2027-го"/>
    <p className="intro">{view.thesis}</p>
    <div className="scenario-cards" role="group" aria-label="Варианты роста ECI">
      {view.branches.map((b,i)=><button className={'scenario '+b.id} key={b.id} onClick={()=>select(b.id)}
        aria-controls="scenario-body" aria-pressed={focus===b.id}>
        <span className="scenario-name"><i/>{b.label}</span>
        <strong>{b.weight}%</strong>
        <span>{i===1?b.range:'ECI '+b.range}</span>
      </button>)}
    </div>
    <div id="scenario-body" aria-live="polite" className={'panel scenario-body '+focus}>
      <div><h3>{scenario.label}</h3><p>{scenario.why}</p></div>
      <div><h4>Что изменит оценку</h4><p>{scenario.change}</p></div>
      <div><h4>Как действовать</h4><p>{scenario.work}</p></div>
    </div>
    <p className="hint">Мои вероятности для лучшего результата ECI в таблице Epoch AI на конец 2027 года. {baseline.scenarioIntro} Порог 190 близок к нижней медиане групп LEAP для закрытых моделей, 207,4 означает прибавку в 30 пунктов за год. При смене шкалы потребуется отдельная сверка.</p>
    <Sources ids={['eci','front','wave']}/>
    <div className="panel timing">
      <h3>Когда ИИ сам будет создавать следующий ИИ?</h3>
      <div className="twins">
        <div><h4>Сильная версия AI 2027</h4>
          <p>У авторов есть две разные планки. Первая — ИИ, который пишет весь код исследовательского проекта и выбирает эксперименты на уровне лучших сотрудников лаборатории. У всех шести прогнозистов медиана приходится на 2027-й, если не вводить дополнительных ограничений.</p>
          <p>Вторая планка выше. ИИ превосходит лучших экспертов почти во всех интеллектуальных задачах. К концу 2027-го авторы дают этому от 35% до 65%. Эти оценки ничего не говорят о доле людей, которые лишатся работы.</p>
          <Sources ids={['nov','fore','note']}/></div>
        <div><h4>Моя оценка на 26 декабря 2026-го</h4>
          <p>Я бы дал около 35% первой планке к концу 2027-го и около 10% второй. Это личные ориентиры при реальных ограничениях. Им трудно присвоить однозначный результат по открытым данным, поэтому в оценку точности они не входят.</p>
          <p>Снижаю вес быстрого варианта из-за разрыва между исполнением и выбором решения, ограничений на использование внутренних моделей и трудности переноса навыка на незнакомые задачи. Подниму оценку, если разные лаборатории воспроизведут полезные открытия агентов, которые сами выбрали гипотезу и проверили её.</p>
          <Sources ids={['an','oa','ep','delay']}/></div>
      </div>
    </div>
    <h3 className="subheading">Почему прогнозы расходятся</h3>
    <p className="intro">В AI 2027 моделируют быстрый путь. AI 2040 описывает, как его можно замедлить. У текстов общие авторы, поэтому в прогнозе я учитываю их как один источник и сравниваю с независимыми оценками.</p>
    <div className="voices">
      {research.voices.map(v=><details key={v.by} className="voice">
        <summary><small>{v.by}</small><span>{v.title}</span><ChevronDown/></summary>
        <div className="voice-text"><p>{v.summary}</p><p><b>Как я это читаю. </b>{v.reading}</p><Sources ids={v.refs}/></div>
      </details>)}
    </div>
  </section>
}

function Work({hasSociety}) {
  return <section id="work" className="wrap chapter">
    <SectionTitle id="04" label="Работа и доход" title="Что менять в ближайшие 90 дней"/>
    <p className="intro">У профессии нет обоснованной даты окончания. У конкретной услуги может быстро поменяться цена. Для веб-разработчика я бы в первую очередь проверял, за что ещё готовы платить отдельно.</p>
    <div className="twins work-grid">
      <div className="panel work-evidence">
        <h3>Сначала меняется найм</h3>
        <p>MIT и Microsoft Research изучили 5 414 международных компаний. В группе, где на внедрение GitHub Copilot повлиял график закупок, через год квартальный найм технических специалистов был на 29% ниже ожидаемого без внедрения. Сильнее всего это коснулось начинающих с большой долей программирования. Исследователи не обнаружили значимого эффекта на численность техперсонала и уходы.</p>
        <p>В ноябре 2026-го самый частый запрос в категории ИИ на Upwork — «AI developer». В числе быстро растущих навыков есть интеграция ИИ. Рынок США и одна платформа слабо предсказывают судьбу конкретного исполнителя.</p>
        <Sources ids={['mit','adp','work','yale']}/>
      </div>
      <div className="playbook">
        <div><span>01</span><div><h4>Январь · измерить</h4><p>Взять десять похожих задач. Считать время от запроса до приёмки, стоимость запусков и переделки в течение недели. Включить время на объяснения и проверку.</p></div></div>
        <div><span>02</span><div><h4>Февраль · сменить единицу продажи</h4><p>Предложить запуск процесса целиком. Например, провести заявку с сайта в CRM без дублей, с уведомлениями, журналом сбоев и проверкой потерь.</p></div></div>
        <div><span>03</span><div><h4>Март · проверить спрос</h4><p>Сопоставить прибыль за свой час, долю принятых предложений и возвраты клиентов. Если работа занимает меньше времени, а прибыль падает, проверить цену проекта и спрос на сопровождение.</p></div></div>
      </div>
    </div>
    <div className="standfirst"><strong>Когда ускорить перестройку?</strong> Мой сигнал — две серии по десять похожих задач, в каждой хотя бы восемь приняты без существенной ручной доработки, и одновременно падает цена этой услуги. Тогда я бы переносил усилия на поиск клиентов, постановку задачи и поддержку работающей системы. Это личное правило для эксперимента.</div>
    {hasSociety&&<ReportLink/>}
  </section>
}

function exportFile(view){
  const blob=new Blob([JSON.stringify({ edition:editionId(view.current), baseline, december, research, indicators, archive:view.entries, sources:visibleSources(view), ...(editionId(view.current)>=society.since && {society}) },null,2)],{type:'application/json'})
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.href=url
  link.download='muvs-ai-2027-'+editionId(view.current).replace(':','-')+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}

function Events({events}) {
  return <div className="timeline">{[...events].reverse().map((e,i)=><div key={i} className="event">
    <time dateTime={e.date}>{displayDate(e.date,'short')}</time><h4>{e.title}</h4><p>{e.text}</p><Sources ids={e.refs}/>
  </div>)}</div>
}

function Journal({view,index,choose,open,showMonth}){
  const {current,settled,score}=view
  const next=dateAfter(current.date,7)
  const isLatest=index===newest
  return <section id="journal" className="wrap chapter">
    <SectionTitle id="05" label="История версий" title="Журнал сверок" extra={<label className="picker">
      <History/><select value={index} aria-label="Версия прогноза" onChange={e=>choose(Number(e.target.value))}>
        {archive.map((entry,i)=><option key={editionId(entry)} value={i}>{editionLabel(entry,'short')}{i===newest?' · сейчас':''}</option>).reverse()}
      </select><ChevronDown/></label>}/>
    <p className="intro">Здесь остаются исходный прогноз и все последующие решения. При выборе выпуска календарь, измерения и оценки возвращаются к этой версии. Время указано по Сингапуру.</p>
    <div className="quarterly">
      <div><b>{settled.length} из {view.months.length}</b><span>Проверено прогнозов</span></div>
      <div><b>{score===null?'Пока рано':score.toFixed(3).replace('.',',')}</b><button className="text-link" onClick={()=>open('method')}>Оценка Брайера <CircleHelp size={15}/></button></div>
      <div><b>{displayDate(isLatest?next:archive[index+1].date,'short')}</b><span>{isLatest?'Ориентир для ручной сверки':'Следующий выпуск'}</span></div>
    </div>
    <div className="journal-body">
      <div>
        <div className="overline">{editionLabel(current)}{current.time?' SGT':''}</div>
        <h3>{current.title}</h3><p>{current.summary}</p>
        {index===0&&<p className="hint">Нулевая версия. Первая проверка месячного критерия возможна после окончания января.</p>}
        {current.scenarios&&<div className="revision"><b>Изменились веса сценариев</b><p>{current.scenarios.reason}</p><Sources ids={current.scenarios.refs}/></div>}
        {current.updates.map(u=><div key={u.id} className="revision">
          <button className="text-link" onClick={()=>showMonth(u.id)}>{cap(displayDate(u.id))}<ArrowUpRight/></button>
          <p>{u.reason}</p><Sources ids={u.refs}/></div>)}
        {index>0&&<button className="ghost" onClick={()=>choose(index-1)}><ArrowLeft/>Предыдущая сверка</button>}
        {!isLatest&&<button className="ghost" onClick={()=>choose(index+1)}>Следующая сверка<ArrowRight/></button>}
      </div>
      <Events events={current.events}/>
    </div>
    {index>0&&<details className="callout event-archive">
      <summary><span><History/>События предыдущей сверки · {editionLabel(archive[index-1],'short')}</span><ChevronDown/></summary>
      <Events events={archive[index-1].events}/>
    </details>}
    <div className="export">
      <p>Сверку проводим вручную. Новые выводы публикуются с датой и источниками.</p>
      <button className="outline" onClick={()=>exportFile(view)}><Download/>Скачать данные JSON</button>
    </div>
  </section>
}


function readLocation(){
  const query=new URLSearchParams(window.location.search)
  const found=archive.findIndex(a=>editionId(a)===query.get('asof'))
  const index=found<0?newest:found
  const metric=query.get('metric')
  const chart={metric:Object.hasOwn(society.metrics,metric)?metric:'time',month:query.get('point')||'2027-12'}
  return {index,month:query.get('month') || archive[index].date.slice(0,7),chart}
}

export default function App() {
  const [{index,month,chart},setPage]=useState(readLocation)
  const [modal,open]=useState(null)
  const view=useMemo(()=>atEdition(baseline,archive,index),[index])
  const social=useMemo(()=>socialView(society,view.entries),[view])
  function seeChart(metric,id){
    change(index,id,'society',{metric,month:id})
  }
  function plot(metric,point){
    const url=new URL(window.location)
    url.searchParams.set('metric',metric)
    url.searchParams.set('point',point)
    url.hash='society'
    window.history.replaceState(null,'',url)
    setPage({index,month,chart:{metric,month:point}})
  }
  const months=[firstMonth,...view.months]
  const found=months.findIndex(m=>m.id===month)
  const selected=found<0?Math.max(0,months.findIndex(m=>m.id===view.current.date.slice(0,7))):found
  useEffect(()=>{
    function pop(){ setPage(readLocation()) }
    window.addEventListener('popstate',pop)
    const frame=requestAnimationFrame(()=>document.getElementById(window.location.hash.slice(1))?.scrollIntoView({behavior:'instant'}))
    return ()=>{ window.removeEventListener('popstate',pop); cancelAnimationFrame(frame) }
  },[])
  function change(which,id,anchor,nextChart=chart) {
    const url=new URL(window.location)
    if (which!==newest) url.searchParams.set('asof',editionId(archive[which]))
    else url.searchParams.delete('asof')
    url.searchParams.set('month',id)
    if (anchor==='society') {
      url.searchParams.set('metric',nextChart.metric)
      url.searchParams.set('point',nextChart.month)
    }
    if (anchor) url.hash=anchor
    window.history[anchor?'pushState':'replaceState'](null,'',url)
    setPage({index:which,month:id,chart:nextChart})
    if (anchor) requestAnimationFrame(()=>document.getElementById(anchor)?.scrollIntoView({block:'start'}))
  }
  const choose=i=>change(i,months[selected].id,'journal')
  function showMonth(id) { open(null); change(index,id,'calendar') }
  return <>
    <a href="#calendar" className="skip">Перейти к календарю</a>
    <Top open={open} hasSociety={!!social}/>
    {index!==newest&&<div className="archive-bar"><span>Архив · {editionLabel(view.current,'short')}</span>
      <button className="text-link" onClick={()=>change(newest,archive.at(-1).date.slice(0,7),'calendar')}>К свежей версии<ArrowRight/></button></div>}
    <main>
      <Lead view={view} open={open}/>
      <MonthPanel months={months} selected={selected} view={view} open={open} move={i=>months[i]&&change(index,months[i].id)} social={social} seeChart={seeChart}/>
      {social&&<SocialTrends key={index} data={social} chart={chart} plot={plot} showMonth={showMonth}/>}
      <Models view={view}/>
      <Analysis/>
      <Scenarios view={view}/>
      <Work hasSociety={!!social}/>
      <Journal view={view} index={index} choose={choose} open={open} showMonth={showMonth}/>
    </main>
    <footer className="wrap bottom">
      <div><a href="/">MUVS</a> <span>·</span> Личный прогноз при участии ИИ</div>
      <button className="text-link" onClick={()=>open('method')}>Методика</button>
      <button className="text-link" onClick={()=>open('sources')}>Источники ({Object.keys(visibleSources(view)).length})</button>
      <a className="icon" href="#top" aria-label="В начало"><ArrowUp/></a>
    </footer>
    {modal&&<Dialog type={modal} close={()=>open(null)} view={view} showMonth={showMonth} social={social}/>}
  </>
}

createRoot(document.getElementById('ai-forecast')).render(<App/>)
