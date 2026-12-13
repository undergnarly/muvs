const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const express=require('express');
const create=require('./studio');

test('Private month plan resolves historic release names and keeps exact days, track names and notes',async()=>{
    const {workspace,releaseLabel,monthlyCollection}=await import('../src/studio/planning/model.js');
    const db={collections:[{id:'a',name:'Current',start:'2027-01-01',end:'2027-01-31'}],tracks:[],
      releasePlan:[{name:'Next',month:'2027-02'},{collection:'a',aliases:['Prior','Prior EP']}]};
    const studio={objects:[{id:'r',title:'Prior EP',month:'2026-11',kind:'release'},
      {id:'t',kind:'track',title:'Prior',releaseId:'r'}]};
    const event={id:'e',kind:'release',collection:'a',day:'2027-01-28',title:'Prior',note:'Prior'};
    const model=workspace({db,studio,plan:{links:[],events:[event]}});
    assert.deepEqual(model.months.map(m=>m.month),['2027-01','2027-02']);
    assert.equal(model.links.get('a'),'r');
    assert.equal(model.byId.get('r').title,'Current');
    assert.equal(model.byId.get('r').month,'2027-01');
    assert.equal(model.byId.get('t').title,'Prior');
    assert.equal(model.events.filter(e=>e.kind==='release').length,1);
    assert.equal(model.events.find(e=>e.id==='e').title,'Current');
    assert.equal(model.events.find(e=>e.id==='e').day,event.day);
    assert.equal(model.events.find(e=>e.id==='e').note,'Prior');
    assert.equal(studio.objects[0].title,'Prior EP');
    assert.equal(releaseLabel({...event,title:'Prior remix'},model.months).title,'Prior remix');
    db.collections.unshift({id:'b',start:'2026-12-01',end:'2026-12-31'});
    assert.equal(monthlyCollection(db,'','2026-12-31').id,'b');
    assert.equal(monthlyCollection(db,'','2027-01-01').id,'a');
    assert.equal(monthlyCollection(db,'b','2027-01-07').id,'b');
    assert.equal(monthlyCollection({...db,releasePlan:[]},'','2027-01-01').id,'b');
});

const collections=[{id:'a',name:'Garage',target:1,start:'2026-12-13',end:'2027-01-10'},{id:'b',name:'Vault',target:0,start:'2026-11-11',end:'2026-12-10'}];
const db={schema:1,revision:10,collections,tracks:[{id:'one',collection:'a',status:'ready',selected:true,notes:[],versions:[]},
    {id:'two',collection:'b',status:'mix',notes:[],versions:[]}]};
test('Private planning stores cross-app links, date, status and change history outside the audio library',async t=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-plan-'));
    const root=path.join(dir,'studio');
    fs.mkdirSync(root);fs.writeFileSync(path.join(root,'library.json'),JSON.stringify(db));
    const app=express();app.use(express.json());
    app.use('/api/studio',create({dataDir:dir,requireAdmin:(req,res,next)=>req.headers.cookie==='admin=test'?next():res.sendStatus(401)}));
    const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
    t.after(()=>{server.close();server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true});});
    const url='http://127.0.0.1:'+server.address().port+'/api/studio/planning';
    const run=(body,headers)=>fetch(url,{method:body?'PATCH':'GET',headers:{'content-type':'application/json','x-muvs-studio':'1',cookie:'admin=test',...headers},body:body?JSON.stringify(body):undefined});
    const item={title:'Teaser',kind:'shoot',day:'2026-12-23',time:'20:10',source:{kind:'shoot',id:'s1'},collection:'a',track:'one'};
    const add={op:'add',revision:0,item};
    const denied=await run(null,{cookie:''});assert.equal(denied.status,401);assert.match(denied.headers.get('cache-control'),/no-store/);
    assert.equal((await run(add,{cookie:''})).status,401);
    assert.equal((await run(add,{'x-muvs-studio':''})).status,403);
    assert.equal((await run(add,{'sec-fetch-site':'cross-site'})).status,403);
    assert.deepEqual(await (await run()).json(),{revision:0,links:[],events:[]});
    for(const patch of [{track:'two'},{collection:'invalid'},{source:{kind:'shoot',id:'../one'}},{status:'published'},
        {day:'2026-02-29'},{day:'2026-12'},{time:'25:42'},{title:'  '},{kind:'track',track:''},{kind:'publish'}])
        assert.equal((await run({...add,item:{...item,...patch}})).status,400);
    const saved=await (await run(add)).json(),id=saved.events[0].id;
    assert.ok(id);assert.equal(saved.revision,1);
    assert.equal((await run(add)).status,409);
    const moved=await (await run({op:'edit',id,revision:1,item:{...item,day:'2027-01-01',status:'done'}})).json();
    assert.equal(moved.events[0].day,'2027-01-01');assert.equal(moved.events[0].status,'done');
    assert.equal((await run({op:'link',revision:2,collection:'a',release:'release-7'})).status,200);
    assert.equal((await run({op:'link',revision:3,collection:'b',release:'release-7'})).status,409);
    assert.equal((await run({op:'remove',id,revision:3})).status,200);
    const link={op:'trackLink',collection:'a',release:'release-7',track:'one',card:'ct',revision:4};
    assert.equal((await run({...link,track:'two'})).status,400);
    assert.equal((await run(link)).status,200);
    const plan=await (await run()).json();
    assert.equal(plan.trackLinks[0].card,'ct');
    assert.deepEqual(plan.links,[{collection:'a',release:'release-7'}]);assert.deepEqual(plan.events,[]);
    assert.equal(JSON.parse(fs.readFileSync(path.join(root,'planning-history','3.json'))).events[0].id,id);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,'library.json'))),db);
});

test('Calendar dates stay in Bali calendar days and annotate real completion without inventing a release date',async()=>{
    const {monthGrid,shiftDay,shiftMonth,workspace,linksFor}=await import('../src/studio/planning/model.js');
    assert.equal(shiftDay('2026-12-31',1),'2027-01-01');assert.equal(shiftMonth('2026-12-31',1),'2027-01-01');
    assert.equal(monthGrid('2026-12-15')[0],'2026-11-30');
    assert.ok(monthGrid('2028-02-01').includes('2028-02-29'));
    assert.equal(monthGrid('2026-11-01').length,42);
    const release={id:'r',kind:'release',title:' garage ',month:'2026-12'};
    assert.equal(linksFor(collections,[release],[]).get('a'),'r');
    assert.ok(!linksFor(collections,[release,{...release,id:'other'}],[]).has('a'));
    assert.equal(linksFor(collections,[release],[{collection:'a',release:''}]).get('a'),'');
    const studio={objects:[release,{id:'s1',kind:'shoot',trackIds:['ct'],stage:'ready'},
        {id:'ct',kind:'track',releaseId:'r'},{id:'i1',kind:'idea',releaseId:'r',reelId:'v1'}]};
    const media={reels:[{id:'v1',title:'Reel',date:'2026-12-14'}],publications:[{id:'pub1',date:'2026-12-19',reel:{id:'v1'}}]};
    const base={status:'auto',title:'event',day:'2026-12-16'};
    const plan={links:[],events:[{...base,id:'e',kind:'shoot',source:{kind:'shoot',id:'s1'}},
        {...base,id:'m',kind:'master',collection:'a',track:'one'}]};
    const masters={rows:[{track:'one',winner:'mix A'}]};
    const make=()=>workspace({db,studio,media,plan,masters});
    const find=uid=>make().events.find(e=>e.uid===uid);
    assert.equal(make().events.some(e=>e.kind==='release'),false);
    assert.equal(find('end-a').ok,true); assert.equal(find('m').ok,true);
    assert.equal(find('e').ok,false);assert.deepEqual(find('e').groups,['a']);
    assert.deepEqual(find('pub-pub1').groups,['a']);assert.equal(find('reel-v1').day,'2026-12-14');
    plan.trackLinks=[{release:'r',collection:'a',card:'ct',track:'one'}];
    const linked=make();
    assert.equal(linked.musicFor(studio.objects[1]).id,'one');
    assert.equal(linked.musicFor(linked.findSource({kind:'reel',id:'v1'})),null);
    studio.objects.find(o=>o.id==='i1').trackId='ct';
    assert.equal(linked.musicFor(linked.findSource({kind:'reel',id:'v1'})).id,'one');
    assert.equal(linked.cardsByTrack.get('one').id,'ct');
    studio.objects[1].stage='filmed';assert.equal(find('e').ok,true);
    masters.rows[0].winner=null;assert.equal(find('m').ok,false);
    const changed=workspace({db:{...db,tracks:[{...db.tracks[0],notes:[{done:false}]}]},studio,media,plan,masters});
    assert.equal(changed.groups.get('a').ok,false);
});
