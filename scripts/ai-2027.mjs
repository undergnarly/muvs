// Manual editing tools. No network, timers or publishing.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { atEdition, dateAfter, lastDay, nextMonth, editionId } from '../src/ai2027/ledger.js'

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const data=name=>path.join(root,'src','ai2027','data',name+'.json')
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
const encode=value=>JSON.stringify(value,null,2)+'\n'
const files=['baseline','archive','december','research','sources','society']
export const loadData=()=>Object.fromEntries(files.map(k=>[k,read(data(k))]))

function someText(text) {
  assert(typeof text==='string' && text.trim(), 'Expected nonempty text')
}
function date(day) {
  assert(/^\d{4}-\d{2}-\d{2}$/.test(day) && dateAfter(day,0)===day, 'Invalid date '+day)
}
function keys(record,allowed) {
  for (const key of Object.keys(record)) assert(allowed.includes(key), 'Unexpected key '+key)
}
function percent(value) {
  assert(Number.isFinite(value)&&value>=0&&value<=100, 'Expected a percentage between 0 and 100')
}
function weights(values) {
  assert.equal(values.length,3)
  values.forEach(percent)
  assert.equal(values.reduce((a,b)=>a+b,0),100,'Weights must add up to 100')
}
function reading(row,day) {
  assert(Array.isArray(row)&&row.length===3)
  date(row[0])
  assert(row[0]<=day,'Observation after publication')
  someText(row[1])
  assert(Number.isFinite(row[2])&&row[2]>=0,'Missing score')
}

export function validate({baseline,archive,december,research,sources,society}) {
  date(baseline.date)
  assert.equal(baseline.date,'2026-12-26')
  assert.equal(archive[0].date,baseline.date)
  assert.equal(baseline.months.length,12)
  assert.deepEqual(baseline.branches.map(b=>b.id),['slow','base','fast'])
  weights(baseline.branches.map(b=>b.weight))
  let previous
  for (const row of baseline.eci) {
    reading(row,baseline.date)
    if (previous) assert(previous[0]<row[0]&&previous[2]<row[2],'ECI series must contain dated records in order')
    previous=row
  }
  assert.deepEqual(previous,['2026-12-21','GPT-Ada',177.4])
  for (const [id,s] of Object.entries(sources)) {
    assert(/^[a-z][a-z0-9_-]*$/.test(id),'Invalid source ID '+id)
    ;[s.by,s.name,s.date,s.url].forEach(someText)
    const url=new URL(s.url)
    assert(url.protocol==='https:'&&!url.username&&!url.password,'Expected a public HTTPS link')
  }
  function refs(a,when=baseline.date) {
    assert(Array.isArray(a)&&a.length,'Please cite evidence')
    for (const ref of a) {
      assert(Object.hasOwn(sources,ref),'Missing source '+ref)
      assert((sources[ref].since??'')<=when,'Source added later than this edition')
    }
  }
  for(const item of [december,...research.audit,...research.voices]) refs(item.refs)
  const months=new Map()
  let last=baseline.date.slice(0,7)
  function register(m,day) {
    assert.equal(m.id,nextMonth(last),'Missing or duplicate month')
    assert(lastDay(m.id)>=day.slice(0,10),'Cannot add forecasts after month end')
    keys(m,['id','title','original','outlook','test','probability','why','work','refs','indicator','observation'])
    ;[m.title,m.original,m.outlook,m.test,m.why,m.work].forEach(someText)
    percent(m.probability)
    refs(m.refs,day)
    last=m.id
    months.set(m.id,{created:day,closed:false})
  }
  baseline.months.forEach(m=>register(m,baseline.date))
  const stories=new Set(society.stories.map(s=>s.id))
  const horizons={}
  const lastMeasure={}
  const validateStory=(story,when)=>{
    for(const field of ['topic','title','scene','value','label','kind','why','check']) someText(story[field])
    assert(Object.hasOwn(society.metrics,story.metric),'Unknown social metric')
    refs(story.refs,when)
  }
  for(const s of society.stories) validateStory(s,society.since)
  function points(rows,after=''){
    assert(rows.length>0,'At least one point required')
    for(const [month,value] of rows){
      date(month+'-01')
      assert(month>after&&Number.isFinite(value),'Expected a chronological series of numbers')
      after=month
    }
    return after
  }
  function interval(m){
    assert(m.lo<=m.path.at(-1)[1]&&m.hi>=m.path.at(-1)[1],'Scenario range must contain the central estimate')
  }
  for(const [key,m] of Object.entries(society.metrics)){
    refs(m.refs,society.since)
    lastMeasure[key]=points(m.facts)
    assert(lastMeasure[key]<=society.since.slice(0,7),'Observation postdates the initial release')
    horizons[key]=points(m.path,lastMeasure[key])
    interval(m)
  }
  function validateSociety(entry) {
    const when=editionId(entry)
    if (when<society.since) {
      assert(!entry.society,'Premature society entry')
      return
    }
    const social=entry.society??{}
    keys(social,['additions','checks','facts','revisions'])
    for(const s of social.additions??[]) {
      assert(months.has(s.id)&&!stories.has(s.id),'Unknown or duplicate story')
      validateStory(s,when)
      stories.add(s.id)
    }
    for(const id of months.keys()) assert(stories.has(id),'Missing story for '+id)
    for(const check of social.checks??[]) {
      keys(check,['id','note','refs','status'])
      assert(stories.has(check.id),'Unknown story')
      if (check.status) {
        assert(['yes','part','open','early','miss','no'].includes(check.status),'Unknown story verdict')
        assert(entry.date>lastDay(check.id),'Do not judge stories before the period closes')
      }
      someText(check.note)
      refs(check.refs,when)
    }
    for(const record of social.facts??[]) {
      keys(record,['metric','month','value','refs','note'])
      assert(Object.hasOwn(lastMeasure,record.metric),'Unknown social metric')
      lastMeasure[record.metric]=points([[record.month,record.value]],lastMeasure[record.metric])
      assert(record.month<=entry.date.slice(0,7),'Future social reading')
      refs(record.refs,when)
      someText(record.note)
    }
    for(const revision of social.revisions??[]) {
      keys(revision,['metric','path','lo','hi','refs','note','extend'])
      assert(Object.hasOwn(horizons,revision.metric),'Unknown social metric')
      const after=revision.extend?horizons[revision.metric]:entry.date.slice(0,7)
      horizons[revision.metric]=points(revision.path,after)
      interval(revision)
      refs(revision.refs,when)
      someText(revision.note)
    }
    for (const end of Object.values(horizons)) assert(end>=last,'Extend the social forecast through '+last)
  }
  let prevDate=''
  const lastReading={}
  for(const entry of archive) {
    keys(entry,['date','time','title','summary','events','updates','readings','additions','scenarios','lead','thesis','society'])
    date(entry.date)
    if ('time' in entry) assert(/^([01]\d|2[0-3]):[0-5]\d$/.test(entry.time),'Expected Singapore time HH:mm')
    const when=editionId(entry)
    assert(when>prevDate,'History must be strictly chronological')
    ;[entry.title,entry.summary].forEach(someText)
    for (const k of ['lead','thesis']) if(k in entry) someText(entry[k])
    assert(entry.events.length>0,'Document at least one check, even when nothing changed')
    for(const e of entry.events) {
      keys(e,['date','title','text','refs'])
      date(e.date)
      assert(e.date<=entry.date,'Event after publication')
      someText(e.title)
      someText(e.text)
      refs(e.refs,when)
    }
    for(const m of entry.additions??[]) register(m,when)
    const horizon=String(Number(entry.date.slice(0,4))+1)+entry.date.slice(4,7)
    assert(last>=horizon, 'Add an outlook through '+horizon)
    validateSociety(entry)
    const seen=new Set()
    for(const update of entry.updates){
      keys(update,['id','reason','refs','probability','outlook','work','verdict','result','observation'])
      const m=months.get(update.id)
      assert(m && m.created<when && !seen.has(update.id),'Unknown, new or duplicate target month')
      seen.add(update.id)
      someText(update.reason)
      refs(update.refs,when)
      if('observation' in update) someText(update.observation)
      const after=entry.date>lastDay(update.id)
      if('verdict' in update) {
        assert(['yes','part','open','early','miss','no'].includes(update.verdict),'Unknown original scenario verdict')
      }
      if('result' in update){
        assert(after,'Do not resolve before the end of the period')
        assert(!m.closed,'Resolved outcome is locked')
        assert(['yes','no','open'].includes(update.result),'Score only comparable yes/no outcomes')
        m.closed=update.result!=='open'
      }
      for (const k of ['probability','outlook','work']) {
        if(!(k in update)) continue
        assert(!after && !m.closed,'Do not revise a closed period')
        if (k==='probability') percent(update[k])
        else someText(update[k])
      }
    }
    if(entry.scenarios){
      keys(entry.scenarios,['weights','reason','refs'])
      weights(entry.scenarios.weights)
      someText(entry.scenarios.reason)
      refs(entry.scenarios.refs,when)
    }
    keys(entry.readings??{},['eci','rli','build','decide'])
    for(const [key,row] of Object.entries(entry.readings??{})){
      reading(row,entry.date)
      if(key!=='eci') percent(row[2])
      if(lastReading[key]) {
        assert(row[0]>lastReading[key][0], 'Do not overwrite a reading from an earlier date')
        if(key==='eci') assert(row[2]>lastReading[key][2],'ECI series is the running frontier')
      }
      lastReading[key]=row
    }
    for(const k of ['eci','rli','build','decide']) assert(lastReading[k],'Missing reading '+k)
    assert.deepEqual(lastReading.build.slice(0,2),lastReading.decide.slice(0,2),'Match organisation and period')
    prevDate=when
  }
  assert.deepEqual(baseline.eci.at(-1),archive[0].readings.eci)
  return atEdition(baseline,archive,archive.length-1)
}

export function draft(db, day) {
  date(day)
  assert(day>db.archive.at(-1).date,'Start after the latest edition')
  const months=validate(db).months
  const additions=[]
  const horizon=String(Number(day.slice(0,4))+1)+day.slice(4,7)
  for(let id=nextMonth(months.at(-1).id);id<=horizon;id=nextMonth(id)){
    additions.push({id,title:'',original:'',outlook:'',test:'',probability:null,why:'',work:'',refs:[]})
  }
  const entry={date:day,title:'',summary:'',events:[{date:day,title:'',text:'',refs:[]}],updates:[],additions,readings:{}}
  if(day>=db.society.since.slice(0,10)) {
    entry.society={additions:additions.map(({id})=>({id,topic:'',title:'',scene:'',value:'',label:'',kind:'Прогноз',why:'',check:'',refs:[],metric:''})),checks:[],facts:[],revisions:[]}
    if(additions.length){
      for(const metric of Object.keys(db.society.metrics)) {
        entry.society.revisions.push({metric,extend:true,path:[[horizon,null]],lo:null,hi:null,note:'',refs:[]})
      }
    }
  }
  return entry
}

function main([command,argument]) {
  const db=loadData()
  const current=validate(db)
  if(command==='draft') {
    const value=draft(db,argument)
    const dir=path.join(root,'output','ai-2027')
    fs.mkdirSync(dir,{recursive:true})
    const file=path.join(dir,value.date+'.json')
    fs.writeFileSync(file,encode(value),{flag:'wx'})
    console.log(file)
    return
  }
  if(command==='append') {
    const candidate=read(argument)
    const now=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Singapore',dateStyle:'short',timeStyle:'short'}).format(new Date()).replace(' ','T')
    assert(editionId(candidate)<=now, 'Do not publish an edition dated in the future')
    db.archive.push(candidate)
    validate(db)
    fs.writeFileSync(data('archive'),encode(db.archive))
    console.log('Appended locally. Review the Git diff and test the page before publishing.')
    return
  }
  assert(command==='check','Use check, draft YYYY-MM-DD, or append path/to/file.json')
  console.log(current.current.date, current.months.length,'forecasts,',current.settled.length,'resolved,',Object.keys(db.sources).length,'sources.')
  console.log('Suggested next review', dateAfter(current.current.date,7))
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) main(process.argv.slice(2))
