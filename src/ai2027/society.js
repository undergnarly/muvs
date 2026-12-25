import { editionId, nextMonth } from './ledger.js'

export function sequence(start, end) {
  const list=[]
  for (let month=start;month<=end;month=nextMonth(month)) list.push(month)
  return list
}

export function stepsSince(start, end) {
  return (Number(end.slice(0,4))-Number(start.slice(0,4)))*12 + Number(end.slice(5))-Number(start.slice(5))
}

// Fill intervening months only on the illustrative path. Survey observations stay sparse.
export function pathPoints(anchor, path, low, high) {
  const [start,base]=anchor
  const end=path.at(-1)[0]
  const points=[]
  let prev=anchor
  for(const [id,value] of path) {
    const count=stepsSince(prev[0],id)
    if(count<=0) throw new Error('Projection months must increase')
    sequence(nextMonth(prev[0]),id).forEach((month,i)=>{
      const ratio=stepsSince(start,month)/stepsSince(start,end)
      const y=prev[1]+(value-prev[1])*(i+1)/count
      points.push({month,value:y, low:Math.min(y,base+(low-base)*ratio), high:Math.max(y,base+(high-base)*ratio), anchor:id===month})
    })
    prev=[id,value]
  }
  return points
}

export function socialView(base, entries) {
  if(editionId(entries.at(-1))<base.since) return null
  const stories=Object.fromEntries(base.stories.map(s=>[s.id,{...s,changes:[]}]))
  const metrics={}
  for(const [id,m] of Object.entries(base.metrics)) {
    const start=m.facts.at(-1)
    const first=pathPoints(start,m.path,m.lo,m.hi)
    metrics[id]={...m,start,first,points:first,facts:[...m.facts],changes:[]}
  }
  for(const entry of entries) {
    const review=entry.society
    if(!review) continue
    for(const s of review.additions??[]) stories[s.id]={...s,changes:[]}
    for(const check of review.checks??[]) {
      const story=stories[check.id]
      story.changes.push({...check,date:entry.date,time:entry.time})
      if(check.status) story.status=check.status
    }
    for(const record of review.facts??[]) {
      const m=metrics[record.metric]
      m.facts.push([record.month,record.value])
      m.changes.push({...record,date:entry.date,time:entry.time})
    }
    for(const change of review.revisions??[]) {
      const m=metrics[change.metric]
      const cutoff=entry.date.slice(0,7)
      const past=change.extend ? m.points : m.points.filter(p=>p.month<=cutoff)
      const prev=past.at(-1)
      const last=m.facts.at(-1)
      const anchor=prev&&prev.month>last[0]?[prev.month,prev.value]:last
      const extra=pathPoints(anchor,change.path,change.lo,change.hi)
      if(change.extend) m.first=m.first.concat(extra)
      m.points=past.concat(extra)
      m.changes.push({...change,date:entry.date,time:entry.time})
    }
  }
  return {metrics,stories}
}

// Capacity equivalents. This does not estimate laid-off workers.
export function weeklyHours(saving, hiringShare) {
  const hours=40*saving
  const forHiring=hours*hiringShare/100
  return {hours,capacity:saving,forHiring,forOther:hours-forHiring,positions:forHiring/40}
}
