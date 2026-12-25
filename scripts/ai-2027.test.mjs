import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validate, loadData, draft } from './ai-2027.mjs'
import { socialView, weeklyHours } from '../src/ai2027/society.js'
import { atEdition, dateAfter, nextMonth, lastDay, displayDate, monthStatus, editionId } from '../src/ai2027/ledger.js'

function initial() {
  const db=loadData()
  db.archive=db.archive.slice(0,2)
  return db
}

function addWeek(db,day,updates=[]) {
  const item=draft(db,day)
  item.title='Проверка'
  item.summary='Новых результатов нет.'
  item.events=[{date:day,title:'Рейтинг',text:'Проверена актуальная таблица.',refs:['rl']}]
  item.updates=updates
  item.additions=item.additions.map(({id})=>({...db.baseline.months[0],id}))
  if(item.society){
    item.society.additions=item.additions.map(({id})=>({...db.society.stories[0],id}))
    for(const revision of item.society.revisions) {
      const m=db.society.metrics[revision.metric]
      revision.path[0][1]=m.path.at(-1)[1]
      Object.assign(revision,{lo:m.lo,hi:m.hi,refs:m.refs,note:'Новый месяц'})
    }
  }
  db.archive.push(item)
  return item
}

const patch=delta=>({id:'2027-01',reason:'Проверены опубликованные данные.',refs:['rl'],...delta})

test('every published month and source resolves and every edition can be replayed',()=>{
  const db=loadData()
  validate(db)
  const indicators=JSON.parse(readFileSync(new URL('../src/ai2027/data/indicators.json',import.meta.url),'utf8'))
  assert.deepEqual(Object.keys(indicators),db.baseline.months.map(m=>m.id))
  for(const [i,entry] of db.archive.entries()){
    const view=atEdition(db.baseline,db.archive,i)
    assert.equal(view.current,entry)
    assert.equal(view.entries.length,i+1)
    assert.equal(view.branches.reduce((p,b)=>p+b.weight,0),100)
  }
})

test('original and within-day revision remain individually addressable and immutable',()=>{
  const db=initial()
  const before=structuredClone(db)
  const revised=validate(db)
  const first=atEdition(db.baseline,db.archive,0)
  assert.equal(editionId(first.current),'2026-12-26')
  assert.equal(editionId(revised.current),'2026-12-26T02:10')
  assert.equal(first.months[4].probability,55)
  assert.equal(revised.months[4].probability,30)
  assert.equal(revised.months[4].first.probability,55)
  assert.equal(first.months[4].test,revised.months[4].test)
  assert.equal(first.months[4].changes.length,0)
  assert.equal(revised.months[4].changes.length,1)
  assert.equal(revised.score,null)
  assert.deepEqual(db,before)
})

test('month arithmetic and labels do not depend on local UTC offset',()=>{
  assert.equal(nextMonth('2027-12'),'2028-01')
  assert.equal(lastDay('2028-02'),'2028-02-29')
  assert.equal(lastDay('2027-02'),'2027-02-28')
  assert.equal(dateAfter('2026-12-26',7),'2027-01-02')
  assert.match(displayDate('2027-01'),/январь 2027/)
  assert.match(displayDate('2027-01-01'),/1 января 2027/)
  assert.equal(monthStatus({id:'2027-01'},'2027-02-01'),'pending')
})

test('review carries the forecast forward, keeps past versions and separates outcomes',()=>{
  const db=initial()
  const item=addWeek(db,'2027-01-02',[patch({probability:80,verdict:'part'})])
  item.lead='Вывод первой недели'
  item.thesis='Прогноз первой недели'
  item.scenarios={weights:[20,55,25],reason:'Обновили оценку',refs:['eci']}
  item.readings={eci:['2027-01-01','Тест',178]}
  const view=validate(db)
  assert.equal(view.months.at(-1).id,'2028-01')
  assert.equal(view.branches[0].weight,20)
  assert.equal(view.series.at(-1)[2],178)
  assert.equal(view.months[0].verdict,'part')
  assert.equal(view.score,null)
  const first=atEdition(db.baseline,db.archive,0)
  assert.equal(first.branches[0].weight,25)
  assert.equal(first.series.at(-1)[2],177.4)
  addWeek(db,'2027-02-02',[patch({result:'open'})])
  assert.equal(validate(db).score,null)
  addWeek(db,'2027-02-08',[patch({result:'yes'})])
  assert.ok(Math.abs(validate(db).score-(1-.45)**2)<1e-10)
  addWeek(db,'2027-03-02',[patch({id:'2027-02',result:'no'})])
  const final=validate(db)
  assert.equal(final.months.at(-1).id,'2028-03')
  assert.equal(final.lead,item.lead)
  assert.equal(final.thesis,item.thesis)
  assert.equal(first.lead,db.baseline.message)
  assert.ok(Math.abs(final.score-((1-.45)**2+.60**2)/2)<1e-10)
  addWeek(db,'2027-03-09',[patch({result:'no'})])
  assert.throws(()=>validate(db),/locked/)
})

test('may revision cannot improve the score by changing the first probability',()=>{
  const db=initial()
  addWeek(db,'2027-06-01',[patch({id:'2027-05',result:'no'})])
  assert.ok(Math.abs(validate(db).score-.55**2)<1e-10)
})

test('reject premature, retroactive or unsupported calls',()=>{
  const invalid=[
    ['2027-01-31',patch({result:'yes'}),/before/],
    ['2027-02-01',patch({probability:10}),/closed period/],
    ['2027-01-12',patch({test:'Новое условие'}),/Unexpected/],
    ['2027-01-12',patch({probability:104}),/percentage/],
    ['2027-01-12',patch({verdict:'guessed'}),/verdict/],
    ['2027-01-12',patch({refs:['unknown']}),/source/],
    ['2027-01-12',patch({reason:''}),/nonempty/],
    ['2027-01-12',patch({id:'2050-01'}),/Unknown/],
  ]
  for (const [date,change,expected] of invalid){
    const db=initial()
    addWeek(db,date,[change])
    assert.throws(()=>validate(db),expected)
  }
})

test('missing horizon, future evidence, duplicate dates, arbitrary links and scale mismatches are rejected',()=>{
  const invalid=[
    [(db,entry)=>{entry.additions=[]},/outlook/],
    [(db,entry)=>{entry.events[0].date='2027-01-10'},/after publication/],
    [(db,entry)=>{entry.readings.build=['2027-01-01','Another',90]},/organisation/],
    [(db,entry)=>{entry.scenarios={weights:[10,60,10]}},/100/],
    [db=>{db.sources.rl.url='file:///private'},/HTTPS/],
    [db=>{db.archive[1].time='27:99'},/Singapore/],
    [db=>{db.archive[1].updates[0].refs=[]},/evidence/],
    [db=>{db.archive.push(db.archive.at(-1))},/chronological/],
  ]
  for(const [change,expected] of invalid){
    const db=initial()
    const week=addWeek(db,'2027-01-02')
    change(db,week)
    assert.throws(()=>validate(db),expected)
  }
})

test('social stories are replayed separately from the numerical forecast and nobody is counted as laid off',()=>{
  const db=loadData()
  assert.equal(socialView(db.society,db.archive.slice(0,2)),null)
  const live=socialView(db.society,db.archive.slice(0,3))
  assert.equal(Object.keys(live.stories).length,13)
  assert.equal(Object.keys(live.metrics).length,5)
  for(const m of Object.values(live.metrics)) {
    assert(m.points.every(p=>p.low<=p.value&&p.high>=p.value))
    assert.equal(m.points.filter(p=>p.month>='2026-12').length,13)
  }
  assert.equal(live.metrics.time.facts.at(-1)[1],1.5)
  assert.equal(live.metrics.time.points.find(p=>p.month==='2027-02').value,1.9)
  assert.equal(live.metrics.work.points.find(p=>p.month==='2027-05').value,44)
  assert.equal(live.metrics.jobs.points.at(-1).value,4.2)
  assert.equal(live.metrics.young.facts.at(-1)[1],-4.2)
  assert.equal(weeklyHours(3,100/3).hours,120)
  assert.ok(Math.abs(weeklyHours(3,100/3).positions-1)<1e-10)
  assert.ok(Math.abs(weeklyHours(3,100/3).forOther-80)<1e-10)
  assert.equal(weeklyHours(20,0).positions,0)
  assert.equal(weeklyHours(20,100).positions,20)
  assert.equal(weeklyHours(20,100/3).positions.toFixed(2),'6.67')
})

test('extend the year without changing the old curve, add an actual, then adjust only future months',()=>{
  const db=loadData()
  db.archive=db.archive.slice(0,3)
  const start=socialView(db.society,db.archive)
  const next=addWeek(db,'2027-01-02')
  next.society.facts.push({metric:'jobs',month:'2026-12',value:4.3,note:'Тест',refs:['bl']})
  next.society.checks.push({id:'2027-01',note:'Смотрим на данные',refs:['bl']})
  assert.equal(validate(db).score,null)
  const extended=socialView(db.society,db.archive)
  assert.equal(extended.stories['2027-01'].changes.length,1)
  assert.equal(extended.metrics.jobs.facts.at(-1)[1],4.3)
  assert.equal(extended.metrics.jobs.points.at(-1).month,'2028-01')
  assert.deepEqual(extended.metrics.jobs.points.slice(0,-1),start.metrics.jobs.points)
  const visit=addWeek(db,'2027-01-09')
  visit.society.revisions.push({metric:'jobs',note:'Сценарий',refs:['bl'],path:[['2028-01',4.7]],lo:4,hi:5})
  validate(db)
  const revised=socialView(db.society,db.archive)
  assert.equal(revised.metrics.jobs.first.at(-1).value,4.2)
  assert.equal(revised.metrics.jobs.points.at(-1).value,4.7)
  assert.equal(revised.metrics.jobs.points[0].value,4.1)
  visit.society.facts.push({metric:'jobs',month:'2027-03',value:4.3,note:'Тест',refs:['bl']})
  assert.throws(()=>validate(db),/Future social reading/)
})
