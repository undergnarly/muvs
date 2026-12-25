import { useEffect, useRef, useState } from 'react'
import { displayDate } from './ledger'

const label = value => value.toLocaleString('ru-RU')
const start = Date.parse('2024-12-01')
const end = Date.parse('2027-12-31')
const left = 35
const top = 14
const bottom = 244
const colors = {slow:'#eabb83',base:'#73e6ce',fast:'#b3a2ff'}

export default function Trajectory({series, branches}) {
  const container=useRef(null)
  const [width,measure]=useState(900)
  const [active,select]=useState(null)
  useEffect(()=>{
    const observer=new ResizeObserver(([box])=>measure(Math.max(202, box.contentRect.width)))
    observer.observe(container.current)
    return ()=>observer.disconnect()
  },[])
  const history=series.filter(([date])=>Date.parse(date)<=end)
  const index=Math.min(active??history.length-1,history.length-1)
  const record=history[index]
  const anchor=history.find(r=>r[0]==='2026-12-21')
  const right=width-38
  const upper=Math.max(220,...history.map(([, ,v])=>Math.ceil(v/20)*20))
  const x=date=>left+(right-left)*(Date.parse(date)-start)/(end-start)
  const y=value=>bottom-(bottom-top)*(value-140)/(upper-140)
  const points=history.map(([day,,value])=>[x(day),y(value)])
  const [hx,hy]=points[index]
  const line=points.map(([px,py],i)=>i?'H'+px+'V'+py:'M'+px+','+py).join(' ')
  const initial=points[0][0]
  const last=points.at(-1)[0]
  function nearest(e) {
    const position=e.clientX - e.currentTarget.getBoundingClientRect().left
    if (position>last+18) {select(null);return}
    const closest=points.reduce((a,p,i)=>Math.abs(position-p[0])<Math.abs(position-points[a][0])?i:a,0)
    select(closest)
  }
  return <div className="trajectory" ref={container}>
    <div className="legend"><span><i/>Замеры ECI</span>
      {branches.map(b=><span key={b.id} style={{'--line':colors[b.id]}}><i/>{b.label}</span>)}
    </div>
    <svg width="100%" height="282" viewBox={'0 0 '+width+' 282'} role="img" aria-label="Рост рекорда Epoch AI с декабря 2024 года. Три пунктирных линии показывают примеры исходов на конец 2027 года."
        onPointerDown={nearest} onPointerMove={e=>{if (e.pointerType==='mouse') nearest(e)}} onPointerLeave={e=>{if(e.pointerType==='mouse') select(null)}}>
      <defs>
        <linearGradient id="past" x2="0" y2="1">
          <stop offset="0%" stopColor="#80d9f8" stopOpacity=".25" />
          <stop offset="100%" stopColor="#80d9f8" stopOpacity=".01" />
        </linearGradient>
      </defs>
      {Array.from({length:(upper-140)/20+1},(_,i)=>140+i*20).map(v=><g key={v}>
        <line x1={left} y1={y(v)} x2={right} y2={y(v)} stroke="#272e38"/>
        <text x={0} y={y(v)+4}>{v}</text>
      </g>)}
      {['2025-01-01','2026-01-01','2027-01-01','2027-12-31'].map((d,i)=><g key={d}>
        <line x1={x(d)} x2={x(d)} y1={top} y2={bottom} stroke="#383e49" strokeDasharray="2 5"/>
        <text x={x(d)} y={bottom+25} textAnchor="middle">{width<450?['01.25','01.26','01.27','12.27'][i]:['Янв 2025','Янв 2026','Янв 2027','Дек 2027'][i]}</text>
      </g>)}
      <path d={line+' V'+bottom+' H'+initial+'Z'} fill="url(#past)"/>
      <path d={line} fill="none" stroke="#89dafa" strokeWidth="2.4" strokeLinejoin="round"/>
      {branches.map(b=><g key={b.id} style={{color:colors[b.id]}}>
        <path d={'M'+x(anchor[0])+' '+y(anchor[2])+'L'+right+' '+y(b.target)} stroke="currentColor" fill="none" strokeWidth="2" strokeDasharray="5 5"/>
        <circle cx={right} cy={y(b.target)} r="3.4" fill="currentColor"/>
        <text x={right+8} y={y(b.target)+4} fill="currentColor" fontWeight="700">{label(b.target)}</text>
      </g>)}
      {points.map(([px,py],i)=><circle key={i} cx={px} cy={py} r={width<550?2.1:3} fill="#b4e8ff"/>)}
      <line x1={hx} x2={hx} y1={hy} y2={bottom} stroke="#89dafa" strokeDasharray="2 4"/>
      <circle cx={hx} cy={hy} r="11" fill="#89dafa" fillOpacity=".15"/>
      <circle cx={hx} cy={hy} r="5" fill="#0c111a" stroke="#b4eaff" strokeWidth="2.7"/>
      <text x={Math.max(46,hx-7)} y={hy-15} textAnchor={hx<75?'start':'end'} fill="#a1e6ff" fontWeight="700">{label(record[2])}</text>
    </svg>
    <div className="point-reader">
      <p><span>{displayDate(record[0],'short')}</span> · {record[1]} <b>{label(record[2])}</b></p>
      <input type="range" min="0" max={history.length-1} value={index}
        aria-valuetext={record[1]+' · '+label(record[2])+' · '+displayDate(record[0])}
        aria-label="Выбрать модель на графике" onChange={e=>select(Number(e.target.value))}/>
    </div>
  </div>
}
