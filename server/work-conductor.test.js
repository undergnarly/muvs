'use strict'
const { test } = require('node:test')
const a = require('node:assert/strict')
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const crypto = require('node:crypto')
const express = require('express')
const work = require('./work')
const desk = require('./work-conductor')
const yauzl = require('yauzl')
function inspectZip(data) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(data, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err);
      const files = [];
      zip.on('error', reject);
      zip.on('end', () => resolve(files));
      zip.on('entry', (entry) => {
        zip.openReadStream(entry, (err, stream) => {
          if (err) return reject(err);
          const bytes = [];
          stream.on('data', (b) => bytes.push(b));
          stream.on('error', reject);
          stream.on('end', () => {
            files.push([entry.fileName, Buffer.concat(bytes).toString()]);
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}
const plan = require('./work-ingredient')
const makeKey = () => crypto.randomBytes(24).toString('hex')
const digest = text => crypto.createHash('sha256').update(text).digest('hex')
const check = value => { if (!value) throw Error('no material') }
function example(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'muvs-test-guide-'))
  const media = path.join(dir,'work','media')
  const file = path.join(dir,'work','projects','ingredient-sound.json')
  fs.mkdirSync(media,{recursive:true})
  fs.mkdirSync(path.dirname(file))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const data={
    slug:'ingredient-sound', share:makeKey(), rev:10, state:{}, comments:[{text:'PRIVATE'}],
    tracks:Object.entries(plan.review).map(([scene,f])=>({scene,id:makeKey(),title:'PRIVATE',
      duration:({'4b':40,'7a':171.288,'8':398.318})[scene]??Math.max(30,(f.tail || f.first)+5),peaks:[13,80,23],shared:true,file:digest(scene),mime:'audio/mpeg'}))
  }
  data.tracks.push({scene:'letter',shared:true,file:digest('letter'),id:makeKey()})
  data.tracks.push({...data.tracks[0],file:digest('raw'),shared:false})
  for(const x of data.tracks) fs.writeFileSync(path.join(media,x.file),'demo-'+x.scene)
  for(const x of [...plan.guide,...plan.first.guide,...plan.pair.guide]) fs.writeFileSync(path.join(media,x.media.file),'demo-extra-'+x.id)
  const commit=()=>fs.writeFileSync(file,JSON.stringify(data))
  commit()
  return {dir,data,media,commit}
}
test('Revocable invitation does not grant a review session or access to drafts', async t=>{
  const {dir,data,commit}=example(t)
  const app=express()
  app.use(express.json())
  app.use('/api/work',work({dataDir:dir,requireAdmin:(req,res,next)=>req.headers['x-test-admin']==='yes'?next():res.status(401).end()}))
  const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s))})
  t.after(()=>{server.closeAllConnections();server.close()})
  const request=(url,config={})=>fetch('http://127.0.0.1:'+server.address().port+'/api/work'+url,{redirect:'manual',...config})
  const link='/admin/ingredient-sound/conductor/link'
  a.equal((await request(link)).status,401)
  const lr=await request(link,{headers:{'x-test-admin':'yes'}})
  a.equal(lr.status,302)
  const target=lr.headers.get('location')
  a.match(target,/^\/p\/go\.html#[a-z0-9_-]{24}$/i)
  const key=target.split('#')[1]
  a.notEqual(key,data.share)
  const open=(value)=>request('/conductor/open',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:value})})
  for (const x of [null,[],data.share,data.share.slice(0,24),key+'-']) a.equal((await open(x)).status,403)
  const r=await open(key)
  a.equal(r.status,200)
  const raw=r.headers.get('set-cookie')
  for(const flag of ['HttpOnly','Secure','SameSite=Strict','Path=/api/work/conductor']) a.ok(raw.includes(flag))
  a.match(r.headers.get('cache-control'),/no-store/)
  const cfg={headers:{cookie:raw.split(';')[0]}}
  const p=await r.json()
  a.equal(JSON.stringify(p).includes('PRIVATE'),false)
  a.equal(JSON.stringify(p).includes(data.share),false)
  a.equal((await request('/review/'+data.slug,cfg)).status,403)
  a.equal((await request(link,cfg)).status,401)
  a.equal((await request('/conductor/program')).status,403)
  a.equal((await request('/conductor/guide.pdf')).status,403)
  const pdf=await request('/conductor/guide.pdf',cfg)
  a.equal(pdf.status,200)
  a.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,4).toString(),'%PDF')
  a.equal((await request('/conductor/program',cfg)).status,200)
  const url='/conductor/audio/'+p.files[0].sha
  a.equal((await request(url)).status,403)
  for(const bad of [digest('raw'),digest('letter'),digest('missing'),'other']) a.equal((await request('/conductor/audio/'+bad,cfg)).status,404)
  const range=await request(url,{headers:{...cfg.headers,range:'bytes=1-3'}})
  a.equal(range.status,206)
  a.equal(await range.text(),'emo')
  const backup='/conductor/backup/'+p.version+'/'
  const sid=backup+'office/tents.zip'
  a.equal((await request(sid)).status,403)
  a.equal((await request(backup+'unknown/tents.zip',cfg)).status,404)
  a.equal((await request(backup+'office/all.zip',cfg)).status,404)
  a.equal((await request(sid.replace(p.version,'oldversion'),cfg)).status,409)
  for(const route of p.routes)for(const [i,mode] of ['tents.zip','open.zip'].entries()){
    const link=backup+route.id+'/'+mode
    const zip=await request(link,cfg)
    a.equal(zip.status,200)
    a.equal(zip.headers.get('content-type'),'application/zip')
    const entries=await inspectZip(Buffer.from(await zip.arrayBuffer()))
    const files=new Map(entries)
    const keys=route.steps.concat(route.finals[i])
    const seq=files.get('Прослушать подряд.m3u8').trim().split(/\r?\n/).slice(1)
    a.equal(seq.length,keys.length)
    a.ok(seq.every((path,k)=>path.startsWith('Сцены/') && path.endsWith('('+keys[k]+').mp3') && files.has(path)))
    a.equal(files.get('Памятка по пульту.pdf').slice(0,4),'%PDF')
    a.ok(files.get('00 · Порядок запуска.txt').includes(route.title))
    const cues=[...new Set(keys.map(k=>p.files.find(x=>x.id===k).cue).filter(Boolean))]
    a.equal(entries.length,3+keys.length+cues.length)
    a.equal(entries.filter(([n])=>n.startsWith('Реплики/')).length,cues.length)
    a.ok(cues.every(id=>entries.some(([n])=>n.startsWith('Реплики/'+id+' · '))))
    a.ok(entries.every(([n,x])=>!n.includes('..') && !n.includes('PRIVATE') && !x.includes(data.share) &&
      x!=='demo-letter' && !x.includes('PRIVATE')))
  }
  // The same invitation and install can update from a rehearsal to route 1.
  const full=await request('/conductor/program?v=2',cfg)
  a.equal(full.status,200)
  const first=await full.json(), api=await import('../public/p/program.js')
  api.checkProgram(first)
  a.notEqual(first.version,p.version)
  a.equal(first.complete,true)
  a.equal(first.routes.length,1)
  a.equal(first.files.length,20)
  a.ok(!JSON.stringify(first).includes('PRIVATE'))
  const walk=first.routes[0]
  // Even when the current scene is common to every variant, resuming it must
  // never replace the selected door or ending with a different saved choice.
  const slots = {}
  for (const door of walk.entrances) for(const tents of [true,false]){
    const mark={version:first.version,route:walk.id,tents,door,id:'09',time:218+Object.keys(slots).length,pausedCue:{at:3.05,bed:true}}
    const key=api.positionKey(first,mark.route,tents,door)
    a.ok(key&&!slots[key])
    slots[key]=mark
    a.deepEqual(api.carryPositions(first,first,[mark]),{[key]:mark})
  }
  a.equal(Object.keys(slots).length,4)
  a.deepEqual(api.carryPositions(first,first,slots),slots)
  const changedDoor=structuredClone(first)
  changedDoor.version='00000000000000000001'
  api.track(changedDoor,walk.entrances[1]).sha='0'.repeat(64)
  const matches=api.carryPositions(first,changedDoor,slots)
  a.equal(Object.keys(matches).length,2)
  for (const m of Object.values(matches)){
    a.equal(m.door,walk.entrances[0])
    a.equal(m.version,changedDoor.version)
    a.deepEqual(m.pausedCue,{at:3.05,bed:true})
  }
  api.track(changedDoor,'09.1').sha='0'.repeat(64)
  a.deepEqual(api.carryPositions(first,changedDoor,slots),{})
  a.deepEqual(api.carryPositions(null,first,slots),{})
  const spot=(id,t,done=false)=>api.stageNote(api.track(first,id),t,done)
  a.match(spot('3.1',302).text,/стеклянном/)
  a.match(spot('3.1',302,true).text,/двери/)
  a.equal(spot('4.3',581.25).seconds,90)
  a.match(spot('4.3',604,true).text,/лестнице/)
  a.equal(spot('09',127.845).seconds,20)
  a.equal(api.track(first,'09').first,5)
  a.equal(api.entry(api.track(first,'09')),0)
  a.equal((await request('/conductor/audio/'+api.track(first,'01').sha,cfg)).status,404)
  a.equal((await request('/conductor/audio/'+api.track(first,'01').sha+'?v=2',cfg)).status,200)
  const root='/conductor/backup/'+first.version+'/office/'
  a.equal((await request(root+'tents.zip?v=2&door=anything',cfg)).status,400)
  for (const [j,door] of walk.entrances.entries()) for(const tents of [true,false]){
    const list=api.route(first,walk.id,tents,door)
    const ids=list.map(f=>f.id)
    a.deepEqual(ids,['00','01','02','3.1',door,'4.3','4.5','05','06','07','08','09','10',tents?'11':'11.1'])
    a.deepEqual(list.filter(f=>f.cue).map(f=>f.cue),['3.2','4.4','09.1','10.1'])
    const mark={route:walk.id,version:first.version,tents,door,id:door,time:12.4}
    a.equal(api.restore(first,mark).index,4)
    a.equal(api.restore(first,{...mark,door:walk.entrances[1-j]}),null)
    a.equal(api.restore(first,{...mark,door:'3.2'}),null)
    const url=root+(tents?'tents':'open')+'.zip?v=2&door='+(j?'ready':'hide')
    const zip=await request(url,cfg)
    a.equal(zip.status,200)
    const entries=await inspectZip(Buffer.from(await zip.arrayBuffer()))
    const seq=new Map(entries).get('Прослушать подряд.m3u8').trim().split(/\r?\n/).slice(1)
    a.equal(seq.length,14)
    a.ok(seq.every((path,k)=>path.endsWith('('+ids[k]+').mp3')))
    a.equal(entries.filter(([n])=>n.startsWith('Реплики/')).length,4)
    a.equal(entries.length,21)
  }
  // Verify a safe upgrade, independent checkpoints and exact reserve archives.
  const res3=await request('/conductor/program?v=3',cfg)
  a.equal(res3.status,200)
  const both=api.checkProgram(await res3.json())
  a.equal(both.edition,3)
  a.equal(both.complete,true)
  a.equal(both.routes.length,2)
  const rose=api.track(both,'4Б')
  a.equal(rose.cue,'4Б.1')
  a.equal(both.files.length,26)
  const walk05=api.track(both,'05'), mission=api.track(both,'09')
  a.equal(walk05.duration,80)
  a.equal(mission.duration,698.142)
  a.equal(mission.tail,338.15)
  a.equal(api.stageNote(mission,195.67).seconds,5)
  a.equal(api.stageNote(mission,200.67).seconds,null)
  a.equal(api.stageNote(mission,231.402).seconds,8)
  a.equal(api.stageNote(mission,338.142).seconds,180)
  a.equal(api.stageNote(mission,518.142).seconds,180)
  a.match(api.stageNote(mission,519).text,/Запасные/)
  a.match(api.stageNote(mission,520,true).text,/паровозик/)
  a.equal(api.comingUp(mission,416,true),null)
  a.equal(api.comingUp(mission,517.45).seconds,1)
  a.match(api.comingUp(api.track(both,'4.1'),17).text,/вперёд/)
  a.match(api.stageNote(api.track(both,'4.2'),7).text,/бахилы/)
  a.equal(api.stageNote(api.track(both,'02'),341).seconds,10)
  a.match(api.stageNote(api.track(both,'4.4'),15).text,/камеру/)
  a.match(api.stageNote(api.track(both,'4.5'),47).text,/Снимите/)
  a.ok(both.files.every(f=>f.prompts?.length>0))
  // Word comments follow the spoken phrases. Each route has its own inserts.
  // Rehearsal releases keep their earlier prompt lists.
  const reminders = [
    ['01', 188.96, 'чан с конфетами'],
    ['01', 465.12, 'гардероб'],
    ['02', 39.36, 'другую сторону'],
    ['02', 107.88, 'Христа Спасителя'],
    ['02', 144.32, 'второму балкончику'],
    ['02', 241.64, 'балкончик'],
    ['02', 263.08, 'свеч'],
    ['02', 299.4, 'концу здания'],
    ['02', 307.36, 'аромат'],
    ['02', 407.76, 'турникет'],
    ['02', 540.56, 'Роза Эйнема'],
    ['3.1 3М', 10.52, 'плакат'],
    ['3.1 3М', 49.04, 'Маяковского'],
    ['3.1 3М', 65, 'палец к губам'],
    ['3.1 3М', 79.16, 'облизнитесь'],
    ['3.1 3М', 124.6, 'витринам'],
    ['3.1 3М', 151.52, 'Лены'],
    ['3.1 3М', 211.76, 'любимую конфету'],
    ['3.2', 3.88, 'окну'],
    ['3.2', 26.12, 'Архбюро'],
    ['4Б', 21.08, 'плаката'],
    ['4Б', 53.76, 'розу'],
    ['4Б', 65.12, 'фигура'],
    ['4Б', 86.92, 'портреты'],
    ['4Б', 120.48, 'железной дорогой'],
    ['4Б', 174.72, 'справа от граммофона'],
    ['4Б', 186.04, 'Раздайте гостям'],
    ['4Б', 267.24, 'на макете'],
    ['4Б.1', 0, 'откройте'],
    ['5Б', 20.48, 'арку с деревом'],
    ['5Б', 78.52, 'оглянитесь'],
    ['5Б', 105.68, 'направо под навесным переходом'],
    ['5Б', 16.64, 'окна'],
    ['5Б', 85.12, 'железные кресты'],
    ['5Б', 110.7, 'Наводнение'],
  ]
  for (const [ids, at, phrase] of reminders) {
    for (const id of ids.split(' ')) {
      const f=api.track(both,id)
      const message=api.stageNote(f,at).text
      a.ok(message.includes(phrase),id+' / '+at+' / '+message)
      if (at>0) {
        const next=api.comingUp(f,at-.08)
        a.equal(next?.seconds,1)
        a.equal(next.text,message)
        a.equal(next.from,at)
      }
    }
  }
  for (const f of both.files) {
    let prior
    for (const task of f.prompts) {
      // Don't flash the default advice for a fraction of a second.
      if (prior) a.ok(task.from===prior.until || task.from-prior.until>=1.5,f.id)
      if (task.count) a.equal(api.stageNote(f,task.until-.05).seconds,1)
      prior=task
    }
  }
  a.match(api.stageNote(api.track(both,'3.1'),278).text,/стеклянному/)
  a.match(api.stageNote(api.track(both,'3М'),278).text,/музей/)
  a.ok(!api.stageNote(api.track(first,'01'),190).text.includes('чан с конфетами'))
  for (const f of [walk05,mission]) {
    a.equal((await request('/conductor/audio/'+f.sha+'?v=2',cfg)).status,404)
    a.equal((await request('/conductor/audio/'+f.sha+'?v=3',cfg)).status,200)
  }
  const ends = [['11',757.031,660.814,546.934],['11.1',734.191,637.974,524.094],
    ['11М',805.031,786.364,672.477],['11МА',782.191,763.524,649.637]]
  for (const [id,length,tail,hug] of ends) {
    const f = api.track(both,id)
    a.equal(f.duration,length)
    a.equal(f.tail,tail)
    a.equal(api.stageNote(f,hug).seconds,8)
    a.match(api.stageNote(f,hug+.5).text,/объятие/)
    a.equal(api.stageNote(f,hug+7.99).seconds,1)
    a.equal(api.stageNote(f,hug+8).seconds,null)
    a.equal((await request('/conductor/audio/'+f.sha+'?v=2',cfg)).status,404)
    a.equal((await request('/conductor/audio/'+f.sha+'?v=3',cfg)).status,200)
  }
  a.notEqual(rose.sha,api.track(p,'М').sha)
  a.equal((await request('/conductor/audio/'+rose.sha+'?v=2',cfg)).status,404)
  a.equal((await request('/conductor/audio/'+api.track(p,'М').sha+'?v=3',cfg)).status,404)
  a.equal((await request('/conductor/audio/'+rose.sha+'?v=3',cfg)).status,200)
  a.equal(api.track(both,'3.1').sha,api.track(both,'3М').sha)
  a.equal(new Set(both.files.map(x=>x.sha)).size,25)
  a.ok(!JSON.stringify(both).includes('PRIVATE'))
  const museum=both.routes.find(r=>r.id==='museum')
  a.equal(api.archiveQuery(first,walk,'4.1'),'?v=2&door=hide')
  a.equal(api.archiveQuery(p,p.routes[0]),'')
  a.equal(api.archiveQuery(both,museum,'4.1'),'?v=3')
  a.equal((await request('/conductor/audio/'+api.track(both,'5Б').sha+'?v=2',cfg)).status,404)
  a.equal((await request('/conductor/audio/'+api.track(both,'5Б').sha+'?v=3',cfg)).status,200)
  const positions={}
  let filesCount=0
  for(const r of both.routes)for(const opt of r.entrances||[''])for(const tents of [true,false]){
    const office=r.id==='office'
    const path=api.route(both,r.id,tents,opt)
    a.equal(api.soundCheckClip(path).id,r.id==='office'?'05':'5Б')
    a.ok(api.soundCheckClip(path).first>0)
    const ids=path.map(f=>f.id)
    const cues=path.filter(f=>f.cue).map(f=>f.cue)
    if(office){
      const original=api.route(first,'office',tents,opt)
      const comparable=({prompts,...rest})=>rest
      a.deepEqual(path.slice(0,-1).map(f=>f.id),original.slice(0,-1).map(f=>f.id))
      for (const [i,f] of path.slice(0,-1).entries()) {
        if (['05','09'].includes(f.id)) {
          a.notEqual(f.sha,original[i].sha)
          a.equal((await request('/conductor/audio/'+original[i].sha+'?v=3',cfg)).status,404)
        } else a.deepEqual(comparable(f),comparable(original[i]))
      }
      a.equal(path.at(-1).id,original.at(-1).id)
      a.notEqual(path.at(-1).sha,original.at(-1).sha)
      a.deepEqual(path.at(-1).prompts.slice(0,-1),original.at(-1).prompts)
      a.equal((await request('/conductor/audio/'+original.at(-1).sha+'?v=3',cfg)).status,404)
      a.deepEqual(cues,['3.2','4.4','09.1','10.1'])
    }else {
      a.deepEqual(ids,['00','01','02','3М','4Б','5Б','06','07','08','09','10',tents?'11М':'11МА'])
      a.deepEqual(cues,[rose.cue,'09.1','10.1'])
      {
        const call=api.track(both,rose.cue)
        a.ok(call.insert)
        a.equal(api.entry(rose),0)
        a.equal(api.stageNote(rose,452.25).seconds,13)
        a.equal(api.stageNote(call,21.2).seconds,15)
        a.match(api.stageNote(call,36.1).text,/во двор/)
        a.equal(api.cueBed(call,0).level,call.mix.bed)
        a.equal(api.cueBed(call,28).level,call.mix.breaks[0].level)
        a.equal(api.cueBed(call,35.5).level,call.mix.bed)
        a.equal(api.cueBed(call,28).changes.length,2)
        a.ok(api.cueBed(call,22).level>call.mix.bed)
        a.ok(api.cueBed(call,35).level<call.mix.breaks[0].level)
        a.deepEqual(api.cueBed(api.track(both,'4.4'),12),{level:api.track(both,'4.4').mix.bed,changes:[]})
        const bad={...call,mix:{...call.mix,breaks:[{start:30,end:55,ramp:2,level:.9}]}}
        a.throws(()=>api.checkProgram({...both,files:both.files.map(f=>f===call?bad:f)}))
        a.notEqual(call.sha,rose.sha)
        a.match(api.stageNote(rose,rose.tail+.03,true).text,/во двор/)
        a.ok(!api.stageNote(rose,rose.tail+.03,false).text.includes('Бюро'))
        const cueMark={version:both.version,route:r.id,tents,door:opt,id:rose.id,time:rose.tail+19,
          pausedCue:{at:4.3,bed:true},full:true,auto:true,done:false}
        a.equal(api.restore(both,cueMark).pausedCue.at,4.3)
      }
      a.ok(!path.some(f=>String(f.hint).toLowerCase().includes('бюро')))
      a.ok(!api.stageNote(path[3],310).text.includes('стеклянном'))
      a.equal(api.stageNote(path.at(-1),tents?420.324:397.484).seconds,90)
    }
    const suffix=api.archiveQuery(both,r,opt)
    const url='/conductor/backup/'+both.version+'/'+r.id+'/'+(tents?'tents':'open')+'.zip'+suffix
    const response=await request(url,cfg)
    a.equal(response.status,200)
    const entries=await inspectZip(Buffer.from(await response.arrayBuffer()))
    const map=new Map(entries)
    const playlist=map.get('Прослушать подряд.m3u8').trim().split(/\r?\n/).slice(1)
    a.equal(playlist.length,path.length)
    a.ok(playlist.every((name,i)=>name.endsWith('('+ids[i]+').mp3')&&map.has(name)))
    a.equal(entries.filter(([n])=>n.startsWith('Реплики/')).length,cues.length)
    a.equal(map.size,path.length+cues.length+3)
    a.ok(cues.every(id=>entries.some(([n])=>n.startsWith('Реплики/'+id+' · '))))
    const mark={version:both.version,route:r.id,tents,door:opt,id:'09',time:267.125+filesCount,
      pausedCue:{at:4.3,bed:true},full:false,auto:true,done:false}
    const slot=api.positionKey(both,r.id,tents,opt)
    a.ok(slot&&!positions[slot])
    positions[slot]=mark
    if(office) {
      const prior={...mark,version:first.version}
      // The Work fixture uses a dummy digest for 05. Only an exact pair
      // of source hashes qualifies for automatic retiming.
      const deployed=structuredClone(first)
      Object.assign(api.track(deployed,'05'),{sha:'0e6c7fde4c555cc08489a771ff5aba2afecc649d226492853b7fc82c82caffc4',duration:40})
      Object.assign(api.track(deployed,'09'),{sha:'e86b01728ec8026ae1d8d995e50b4e8d7c0e88bd1837ff8547bfa588b6c87fa5',duration:533.142})
      a.deepEqual(api.carryPositions(deployed,both,[prior]),{[slot]:{...mark,time:mark.time-15}})
      for (const [id,t,expected] of [['05',16,16],['09',161,161],['09',205.67,198.17],['09',429,414],['4.3',90,90]]) {
        const out=api.carryPositions(deployed,both,[{...prior,id,time:t}])
        a.equal(out[slot].time,expected)
      }
      api.track(deployed,'05').sha=digest('unknown change')
      a.deepEqual(api.carryPositions(deployed,both,[prior]),{})
    }
    a.equal(api.restore(both,mark).index,ids.indexOf('09'))
    filesCount++
  }
  a.equal(filesCount,6)
  a.equal((await request('/conductor/backup/'+both.version+'/museum/open.zip?v=3&door=hide',cfg)).status,400)
  a.equal(api.positionKey(both,'museum',false,'4.1'),api.positionKey(both,'museum',false,'4.2'))
  a.equal(api.positionKey(both,'office',false,'3.2'),'')
  a.deepEqual(api.carryPositions(both,both,positions),positions)
  // All four new endings can be installed between rehearsals. A saved
  // cue in 09 survives, a timestamp inside the replaced recording cannot.
  const endings=structuredClone(both)
  endings.version='b'.repeat(20)
  const inFinal={}
  for(const [key,m] of Object.entries(positions)) {
    const final=api.route(both,m.route,m.tents,m.door).at(-1)
    const revised=api.track(endings,final.id)
    revised.sha=digest('revised-'+final.id)
    revised.duration=final.duration+68.5
    inFinal[key]={...m,id:final.id,time:66.4,pausedCue:null}
  }
  a.deepEqual(api.carryPositions(both,endings,positions),Object.fromEntries(
    Object.entries(positions).map(([key,m])=>[key,{...m,version:endings.version}])))
  a.deepEqual(api.carryPositions(both,endings,inFinal),{})
  const reroute=structuredClone(endings)
  for (const r of reroute.routes) r.finals.reverse()
  a.deepEqual(api.carryPositions(both,reroute,positions),{})
  api.track(endings,'10').sha=digest('changed-penultimate')
  a.deepEqual(api.carryPositions(both,endings,positions),{})
  const changed=structuredClone(both)
  changed.version='f'.repeat(20)
  api.track(changed,'4.2').sha=digest('different-door')
  const kept=api.carryPositions(both,changed,positions)
  a.equal(Object.keys(kept).length,4)
  a.ok(Object.values(kept).every(m=>m.door!=='4.2'&&m.version===changed.version))
  api.track(changed,'09.1').sha=digest('different-cue')
  a.deepEqual(api.carryPositions(both,changed,positions),{})
  a.deepEqual(api.carryPositions(first,both,[null,{},false]),{})
  a.deepEqual(api.carryPositions(null,both,[]),{})
  a.deepEqual(api.carryPositions(both,first,positions),{})
  // Adding a route must not invalidate the v2 fallback or its archive.
  a.deepEqual(await (await request('/conductor/program?v=2',cfg)).json(),first)
  a.equal((await request(root+'open.zip?v=2&door=ready',{...cfg,method:'HEAD'})).status,200)
  data.share=makeKey();commit()
  a.equal((await request(sid,cfg)).status,403)
  a.equal((await request(url,cfg)).status,403)
  a.equal((await open(key)).status,403)
  data.share=null;commit()
  a.equal((await request(link,{headers:{'x-test-admin':'yes'}})).status,409)
})

test('A failed shell install can recover verified local recordings offline without replacing a good show on failure', async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'indexedDB')
  const tables={tracks:new Map(), show:new Map()}
  const db={
    transaction(store) {
      const table=tables[store], tx={objectStore:()=>({
        getAllKeys:()=>({result:[...table.keys()]}),
        get:k=>({result:table.get(k)}),
        put:(value,k)=>({result:table.set(k,value)})
      })}
      queueMicrotask(()=>tx.oncomplete())
      return tx
    }
  }
  Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{open(){
    const req={result:db}
    queueMicrotask(()=>req.onsuccess())
    return req
  }}})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'indexedDB',original)
    else delete globalThis.indexedDB
  })
  const calls=t.mock.method(globalThis,'fetch',()=>{throw new Error('Unexpected request')})
  const storage=await import('../public/p/storage.js?b=00')
  const files=['01','11','11.1'].map(id=>{
    const bytes=new TextEncoder().encode(id).buffer,sha=digest(id)
    tables.tracks.set(sha,bytes)
    return {id,sha,title:id,duration:30,first:1,peaks:[],bytes:bytes.byteLength}
  })
  const show={version:'a'.repeat(20),schema:1,complete:true,files,routes:[{id:'first',steps:['01'],finals:['11','11.1']}]}
  const recover=(p,ctl=new AbortController())=>storage.installProgram(p,()=>{},ctl.signal,{localOnly:true})
  a.equal(await storage.readSaved(),null)
  a.equal((await storage.storedKeys()).size,3)
  await recover(show)
  a.deepEqual(await storage.readSaved(),show)
  const next={...show,version:'b'.repeat(20)}
  const ctl=new AbortController()
  ctl.abort()
  await a.rejects(recover(next,ctl),/на паузе/)
  const changed={...files[1],sha:digest('ab')}
  const edit={...next,files:[files[0],changed,files[2]]}
  await a.rejects(recover(edit),e=>e.missing===changed.sha)
  tables.tracks.set(changed.sha,new TextEncoder().encode('cd').buffer)
  await a.rejects(recover(edit),e=>e.missing===changed.sha)
  a.deepEqual(await storage.readSaved(),show)
  a.equal(calls.mock.callCount(),0)
})
test('Four walks, correct letters, no double insert, checkpoint and timed entry rules',async t=>{
  const {data,media}=example(t)
  const api=await import('../public/p/program.js')
  const p=api.checkProgram(desk.edition(data,media,check))
  const read=name=>fs.readFileSync(path.join(__dirname,'../public/p',name),'utf8')
  a.match(p.uiBuild,/^[0-9]{2,6}$/)
  a.ok(read('sw.js').includes("const BUILD = '"+p.uiBuild+"'"))
  a.ok(read('go.html').includes('src="./app.js?b='+p.uiBuild+'"'))
  for (const name of ['go.html','app.js','engine.js','storage.js','deck.js']) {
    const refs=Array.from(read(name).matchAll(/\?b=([0-9]+)/g), m=>m[1])
    a.ok(refs.length>0 && refs.every(n=>n===p.uiBuild), name)
  }
  a.equal(p.routes.length,2)
  const endings=new Set()
  for(const r of p.routes) for(const tents of [true,false]){
    const list=api.route(p,r.id,tents)
    endings.add(list.at(-1).id)
    a.equal(list.at(-1).id.includes('М'),r.id==='museum')
    a.equal(list.at(-1).id.endsWith('А'),!tents)
    a.equal(list.some(f=>f.insert || f.id==='11Б'),false)
    const k=list.findIndex(f=>f.id==='08')
    const trans=api.jump(list,k,list[k].duration)
    a.equal(trans.auto,true)
    a.equal(trans.start,0)
    a.equal(list[k+1].id,'09')
    a.equal(api.track(p,list[k+1].cue).id,'09Б')
    a.equal(api.track(p,list[k+2].cue).id,'10Б')
    const mark={route:r.id,version:p.version,id:'09',time:14,tents}
    a.equal(api.restore(p,mark).index,k+1)
    a.equal(api.restore(p,{...mark,version:'other'}),null)
    a.equal(api.restore(p,{...mark,id:'09Б'}),null)
    a.equal(api.jump(list,list.length-1,0),null)
    for (const f of list) {
      const start=api.entry(f)
      a.ok(start <= f.first && start>=0)
      a.equal(api.entry(f,true),0)
      a.ok(api.fadeTime(f,start)<=Math.max(.04,f.first-start))
    }
  }
  a.equal(endings.size,4)
  a.equal(api.entry(api.track(p,'06')),17.5)
  const info=(id,at,played=false)=>api.stageNote(api.track(p,id),at,played)
  a.equal(info('08',232.7).seconds,14)
  a.equal(info('09',256.761).seconds,null)
  a.equal(info('09',256.762).seconds,8)
  a.match(info('09',256.762).text,/фото/)
  a.equal(info('09',264.762).seconds,null)
  a.equal(info('09',140).seconds,19)
  a.match(info('09',365,true).text,/паровозик/)
  a.match(info('10',225,true).text,/финал/)
  a.equal(info('10',49.013).seconds,77)
  for (const [key,at] of [['11М',420.324],['11МА',397.484]]) {
    a.equal(info(key,at).seconds,90)
    a.match(info(key,at).text,/письмо/)
    a.equal(info(key,at+89.95).seconds,1)
    a.equal(info(key,at+90.01).seconds,null)
  }
  for(const key of ['11','11А']) a.equal(info(key,420.324).seconds,null)
  for(const key of ['11А','11МА']) a.equal(info(key,6.84).seconds,15)
  const bad=JSON.parse(JSON.stringify(p))
  api.track(bad,'08').prompts[1].from=10.1
  a.throws(()=>api.checkProgram(bad))
  a.ok(api.totalBytes(p)>0)
  a.throws(()=>api.checkProgram({...p,files:p.files.filter(x=>x.id!=='10Б')}))
  data.rev++
  a.equal(p.version,desk.edition(data,media,check).version)
  data.tracks[0].shared=false
  a.throws(()=>desk.edition(data,media,check))
})
