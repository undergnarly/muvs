import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, ChartNoAxesCombined, UsersRound, RotateCcw, FileDown, BriefcaseBusiness, CalendarDays, Globe2, Clock3, GraduationCap, ShoppingBag, Plane, Music2, ShieldCheck, PencilRuler, Store } from 'lucide-react'
import { displayDate, editionLabel } from './ledger'
import { stepsSince, weeklyHours } from './society'
import { Sources, Flag } from './Evidence'
import './society.css'

const num=(v,places=1)=>v.toLocaleString('ru-RU',{maximumFractionDigits:places}).replace('-','−')
const pct=v=>num(v)+'%'
const pretty=m=>{
  const label=displayDate(m)
  return label.charAt(0).toLocaleUpperCase('ru-RU')+label.slice(1)
}
const symbols={
  'Собеседование':<BriefcaseBusiness/>, 'Карьера':<UsersRound/>,'Рабочий день':<Clock3/>,
  'Покупки':<ShoppingBag/>,'Фриланс':<PencilRuler/>,'Малый бизнес':<Store/>,'Разные страны':<Globe2/>,
  'Отпуск':<Plane/>,'Музыка':<Music2/>,'Учёба':<GraduationCap/>,'Доверие':<ShieldCheck/>,
  'Распродажи':<ShoppingBag/>,'Итоги года':<CalendarDays/>
}

export function Story({story,seeChart}) {
  if(!story) return null
  return <article className="life" aria-labelledby="life-title" key={story.id}>
    <div className="life-grid">
      <div>
        <div className="life-tag">{symbols[story.topic]||<UsersRound/>} <span>{story.topic}</span><i/>{story.id==='2026-12'?'Чем запомнился месяц':'Чем может запомниться месяц'}</div>
        <h3 id="life-title">{story.title}</h3>
        <p>{story.scene}</p>
      </div>
      <div className="life-number">
        <span>{story.kind==='Прогноз'?'Моя оценка':story.kind==='Расчёт'?'Расчёт по прогнозу':story.kind==='Пример'?'Пример расчёта':'Опубликованный замер'}</span>
        <strong>{story.value}</strong><p>{story.label}</p>
      </div>
    </div>
    {story.changes.map((item,i)=><div key={i} className="life-check">
      <b>{editionLabel(item)}</b> {item.status&&<Flag type={item.status}/>}<p>{item.note}</p><Sources ids={item.refs}/>
    </div>)}
    <div className="life-foot">
      <details>
        <summary><span>{story.id==='2026-12'?'Что это значит для меня':'Откуда оценка и как проверить'}</span><ChevronDown/></summary>
        <div><p>{story.why}</p><p>{story.check}</p><Sources ids={story.refs}/></div>
      </details>
      <button className="text-link" onClick={()=>seeChart(story.metric,story.id)}><ChartNoAxesCombined/>График на год</button>
    </div>
  </article>
}

const start='2026-02'
function PathChart({metric,month,select}) {
  const ref=useRef(null)
  const [width,setWidth]=useState(950)
  useEffect(()=>{
    const observer=new ResizeObserver(([box])=>setWidth(Math.max(220,box.contentRect.width)))
    observer.observe(ref.current)
    return ()=>observer.disconnect()
  },[])
  const left=width<500?35:49, right=width-17, bottom=216, top=17
  const end=metric.points.at(-1).month
  const span=stepsSince(start,end)
  const x=m=>left+(right-left)*stepsSince(start,m)/span
  const values=metric.facts.map(r=>r[1]).concat(metric.points.flatMap(p=>[p.low,p.high]))
  const min=Math.min(metric.domain[0],...values), max=Math.max(metric.domain[1],...values)
  const y=v=>bottom-(bottom-top)*(v-min)/(max-min)
  const coords=(m,v)=>x(m)+','+y(v)
  const anchor=coords(...metric.start)
  const forecast=anchor+' '+metric.points.map(p=>coords(p.month,p.value)).join(' ')
  const shadow=anchor+' '+metric.points.map(p=>coords(p.month,p.high)).join(' ')+' '+[...metric.points].reverse().map(p=>coords(p.month,p.low)).join(' ')
  const marker=metric.points.find(p=>p.month===month)
  const months=metric.points.filter(p=>p.month>='2026-12')
  const first=metric.first.find(p=>p.month===month)
  const facts=metric.facts.slice().sort(([a],[b])=>a.localeCompare(b))
  const latest=[...facts].reverse().find(([m])=>m<=month)
  const isActual=latest && latest[0]===month
  const altered=metric.changes.some(c=>c.path)
  const stamps=width<470?['2026-05','2026-11','2027-05',end]:['2026-03','2026-06','2026-09','2026-12','2027-03','2027-06','2027-09',end]
  const divisions=[6,12,40].includes(max-min)?4:5
  const grid=Array.from({length:divisions+1},(_,i)=>min+(max-min)*i/divisions)
  if(min<0&&!grid.includes(0)) grid.push(0)
  const jump=e=>{
    const pos=e.clientX-e.currentTarget.getBoundingClientRect().left
    const nearest=months.reduce((a,b)=>Math.abs(x(a.month)-pos)<Math.abs(x(b.month)-pos)?a:b)
    select(nearest.month)
  }
  const index=months.findIndex(p=>p.month===month)
  return <div ref={ref} className="social-plot">
    <div className="social-key">
      <span>Замеры</span><span>Мой прогноз</span><span>Диапазон сценариев</span>
      {altered&&<span>Первая версия</span>}
    </div>
    <svg width="100%" height="253" viewBox={'0 0 '+width+' 253'} role="img" aria-label={metric.title+'. Реальные замеры показаны точками, прогноз пунктиром.'}
        onPointerDown={jump} onPointerMove={e=>{ if(e.buttons===1) jump(e) }}>
      <defs><linearGradient id="fan"><stop offset="0%" stopColor="#ab99ff" stopOpacity=".05"/><stop offset="100%" stopColor="#ad95ff" stopOpacity=".28"/></linearGradient></defs>
      {grid.map(v=><g key={v}>
        <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke={v===0?'#47535e':'#28323e'}/>
        <text x={left-8} textAnchor="end" y={y(v)+4}>{num(v,2)}</text>
      </g>)}
      {stamps.map((m,i)=><g key={m}>
        <line x1={x(m)} x2={x(m)} y1={top} y2={bottom} stroke="#3a4653" strokeDasharray="2 5"/>
        <text textAnchor={i===stamps.length-1?'end':'middle'} x={x(m)} y={bottom+24}>{width<600?m.slice(5)+'.'+m.slice(2,4):displayDate(m,'short').replace(' 20',' ’')}</text>
      </g>)}
      <polygon points={shadow} fill="url(#fan)"/>
      {altered&&<polyline points={anchor+' '+metric.first.map(p=>coords(p.month,p.value)).join(' ')} fill="none" stroke="#b4bccb" strokeWidth="1.6" strokeDasharray="2 5"/>}
      <polyline points={forecast} fill="none" stroke="#c1b2ff" strokeWidth="2.6" strokeDasharray="6 5"/>
      <polyline points={facts.map(([m,v])=>coords(m,v)).join(' ')} fill="none" stroke="#80eacb" strokeLinejoin="round" strokeWidth="2.5"/>
      {facts.map(([m,v])=><circle key={m} cx={x(m)} cy={y(v)} r="4.2" fill="#84efd4" stroke="#10272a" strokeWidth="1.4"/>)}
      <line x1={x(month)} x2={x(month)} y1={top} y2={bottom} stroke="#d1c3ff" strokeOpacity=".65"/>
      <circle cx={x(month)} cy={y(marker.value)} r="11" fill="#c1b2ff" opacity=".16"/>
      <circle cx={x(month)} cy={y(marker.value)} r="5.5" fill="#100d22" stroke="#cfbfff" strokeWidth="3"/>
    </svg>
    <div className="social-slider">
      <button className="icon" aria-label="На графике на месяц назад" disabled={index<=0} onClick={()=>select(months[index-1].month)}><ChevronLeft/></button>
      <div>
        <span>{pretty(month)}</span><strong>{pct(marker.value)}</strong>
        {isActual&&<b>Факт {pct(latest[1])}</b>}
        {first&&first.value!==marker.value&&<small>Было {pct(first.value)}</small>}
      </div>
      <input type="range" aria-label="Месяц на графике" min="0" max={months.length-1} value={index} onChange={e=>select(months[Number(e.target.value)].month)} aria-valuetext={pretty(month)+' · '+pct(marker.value)}/>
      <button className="icon" aria-label="На графике на месяц вперёд" disabled={index===months.length-1} onClick={()=>select(months[index+1].month)}><ChevronRight/></button>
    </div>
  </div>
}

function readout(key,value) {
  const number=Math.round(value*10)/10
  if(key==='time') return num(Math.round(24*number))+' мин в неделю при 40 часах работы'
  if(key==='young') return number<0?'Занятых в этой группе на '+pct(-number)+' меньше, чем год назад':'Изменение численности за год'
  if(key==='jobs') return 'Около '+num(Math.round(number*10))+' из 1 000 участников рынка труда'
  return 'Около '+num(Math.round(number))+' из 100 '+(key==='world'?'человек 15–64 лет':'занятых в США')
}

function Capacity({baseRate}) {
  const [saving,change]=useState(baseRate)
  const [share,setShare]=useState(100/3)
  const derived=weeklyHours(saving,share)
  const reset=()=>{change(baseRate);setShare(100/3)}
  return <section id="capacity" aria-label="Что означают сэкономленные часы" className="panel capacity">
    <div className="capacity-top">
      <div className="eyebrow"><UsersRound/>Мысленный эксперимент</div>
      <button className="ghost" onClick={reset}><RotateCcw/>Сбросить</button>
    </div>
    <h3>Сколько людей можно будет не нанимать?</h3>
    <p>В команде 100 человек, у каждого 40 часов в неделю. Часть экономии уходит на новые заказы и качество, остаток позволяет не расширять штат. Проверь, как меняется результат при других условиях.</p>
    <div className="what-if">
      <div>
        <label><span>Время, которое экономит ИИ <b>{pct(saving)}</b></span>
          <input aria-label="Процент сэкономленного рабочего времени" type="range" min="0" max="20" step="0.1" value={saving} onChange={e=>change(Number(e.target.value))}/>
        </label>
        <div className="presets">
          {[[1.5,'Замер 1,5%'],[baseRate,'Мой прогноз '+pct(baseRate)],[20,'А если 20%?']].map(([value,label])=>
            <button key={label} aria-pressed={saving===value} onClick={()=>change(value)}>{label}</button>)}
        </div>
        <label><span>Доля экономии, которая сократит найм <b>{share===100/3?'⅓':pct(share)}</b></span>
          <input aria-label="Доля сэкономленных часов, уменьшающая потребность в найме" type="range" min="0" max="100" step="1" value={Math.round(share)} onChange={e=>setShare(Number(e.target.value))}/>
        </label>
        <div className="presets">
          {[[0,'Все часы в новые задачи'],[100/3,'Треть'],[100,'Вся экономия']].map(([value,label])=>
            <button key={label} aria-pressed={share===value} onClick={()=>setShare(value)}>{label}</button>)}
        </div>
      </div>
      <div className="answer">
        <span>Снижение потребности в найме</span>
        <div className="answer-number"><strong>{num(derived.positions,2)}</strong><span>из 100 ставок</span></div>
        <div className="hundred" aria-hidden>{Array.from({length:100},(_,i)=><i key={i}
          style={{'--saved':Math.min(100,Math.max(0,(derived.capacity-i)*100))+'%','--positions':Math.min(100,Math.max(0,(derived.positions-i)*100))+'%'}}/>)}</div>
        <div className="answer-row"><span>Меньше найма</span><b>{num(derived.forHiring)} ч</b></div>
        <div className="answer-row"><span>На другие задачи</span><b>{num(derived.forOther)} ч</b></div>
        <div className="answer-row total"><span>Экономия за неделю</span><b>{num(derived.hours)} ч</b></div>
      </div>
    </div>
    <p className="hint">Один квадрат равен 40 часам. Доля в треть — моё допущение. При 3% экономии высвобождаются 120 часов. Если 40 из них заменят будущий найм, команда сможет обойтись без одной новой ставки. При исходных 1,5% этот расчёт уже давал полставки. Фактических увольнений он не предсказывает.</p>
    <details className="plain-detail">
      <summary>Что на самом деле сообщали компании?<ChevronDown/></summary>
      <p>В опросе Бюро переписи США за ноябрь 2025-го — январь 2026-го около 2% компаний, которые использовали ИИ, сообщили об уменьшении штата из-за него. У 2,3% численность выросла. Одна компания может нанять одного человека или целую команду. Из этих долей нельзя получить число потерянных рабочих мест.</p>
      <Sources ids={['census','mit','rpsts']}/>
    </details>
  </section>
}

export function SocialTrends({data,chart,plot,showMonth}) {
  const {metric:id,month}=chart
  const metric=data.metrics[id]
  const focus=metric.points.find(p=>p.month===month&&p.month>='2026-12') || metric.points.at(-1)
  const latest=metric.facts.at(-1)
  const end=metric.points.at(-1)
  function changeMetric(key) {
    const next=data.metrics[key]
    plot(key,next.points.some(p=>p.month===focus.month)?focus.month:next.points.at(-1).month)
  }
  return <section className="wrap chapter social-trends" id="society">
    <div className="sec-title"><div className="overline"><Globe2 size={16}/>Жизнь и работа</div>
      <h2>Как изменится мир за год</h2></div>
    <p className="intro">Сколько людей пользуются ИИ, сколько времени он им возвращает и как меняется занятость? Выбери показатель и передвинь месяц на графике.</p>
    <div className="metrics filters" role="group" aria-label="Показатель общественных изменений">
      {Object.entries(data.metrics).map(([key,m])=><button key={key} onClick={()=>changeMetric(key)} aria-pressed={key===id}>{m.label}</button>)}
    </div>
    <div className="panel trend-panel">
      <h3>{metric.title}</h3><p className="hint">{metric.scope}</p>
      <div className="movement">
        <div><span>Замер · {displayDate(latest[0],'short')}</span><strong>{pct(latest[1])}</strong></div>
        <ArrowRight/>
        <div><span>Прогноз · {displayDate(focus.month,'short')}</span><strong>{pct(focus.value)}</strong></div>
        <p>{readout(id,focus.value)}</p>
      </div>
      <PathChart metric={metric} month={focus.month} select={point=>plot(id,point)}/>
      <div className="jump-story">
        <span>{data.stories[focus.month]?.title}</span>
        <button className="text-link" onClick={()=>showMonth(focus.month)}>Открыть месяц <ArrowRight size={16}/></button>
      </div>
      <div className="graph-notes">
        <p>{metric.reason}</p>
        <p>Мой диапазон на {displayDate(end.month)} — от {pct(end.low)} до {pct(end.high)}. Полоса показывает возможные сценарии. Промежуточные месяцы рассчитаны по прямой между моими ориентирами. Отдельные точки на зелёной линии обозначают опубликованные замеры.</p>
      </div>
      {metric.changes.map((c,i)=><p key={i} className="hint">{editionLabel(c)} · {c.note}</p>)}
      <Sources ids={[...metric.refs,...metric.changes.flatMap(c=>c.refs)]}/>
      <details className="plain-detail">
        <summary>Замеры и опорные точки прогноза<ChevronDown/></summary>
        <div className="measurements">
          {metric.facts.map(([d,v])=><span key={d}>{pretty(d)}<b>{pct(v)} · факт</b></span>)}
          {metric.points.filter(p=>p.anchor).map(p=><span key={p.month}>{pretty(p.month)}<b>{pct(p.value)} · прогноз</b></span>)}
        </div>
      </details>
    </div>
    <Capacity baseRate={data.metrics.time.points.find(p=>p.month==='2027-12')?.value??3}/>
  </section>
}

export function ReportLink(){
  return <div className="export report-link">
    <div><h4>Личный трекер на год</h4>
    <p>Обзор на 26 декабря 2026-го и таблица для своих заказов на последней странице. Сохрани заполненный PDF у себя. Данные в нём остаются на твоём устройстве.</p></div>
    <a className="outline" download="AI-2027-2026-12-26.pdf" href="/reports/ai-2027-2026-12-26.pdf"><FileDown/>Скачать PDF</a>
  </div>
}
