const {test} = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const studio = require('./studio');

async function fixture(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-lyrics-'));
  const root = path.join(dataDir, 'studio');
  const data = path.join(root, 'lyrics', 'data');
  const app = express();
  app.use(express.json({limit: '2mb'}));
  app.use('/api/studio', studio({dataDir, requireAdmin(req,res,next) {
    if (req.headers.cookie === 'admin=test') next();
    else res.sendStatus(401);
  }}));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
    server.closeAllConnections();
    fs.rmSync(dataDir, {recursive:true, force:true});
  });
  await new Promise(resolve => server.once('listening', resolve));
  const api = 'http://127.0.0.1:' + server.address().port + '/api/studio/lyrics';
  function call(sub = '', method = 'GET', body, headers = {}) {
    return fetch(api + sub, {method, body: JSON.stringify(body), headers:{
      cookie:'admin=test', 'x-muvs-studio':'1', 'content-type':'application/json', ...headers
    }});
  }
  return {call, root, data};
}

function expectedScore(score,revision=1) {
  return {...score,revision,lines:score.lines.map(line=>({...line,index:null}))};
}

test('Studio protects the whole lyrics section, including sidecars and media ranges', async t => {
  const {call} = await fixture(t);
  const item = {title:'Draft', text:'Test'};
  const id = randomUUID();
  for (const [url,method] of [['','GET'],['','POST'],['/'+id,'PUT'],['/'+id+'/line','PUT'],['/'+id+'/rehearsal','GET'],
    ['/'+id+'/rhythm','GET'],['/'+id+'/rhythm','PUT'],
    ['/projects','POST'],['/projects/'+id,'PUT'],['/projects/'+id+'/versions','PUT'],['/projects/'+id+'/duplicate','POST'],
    ['/'+id+'/audio','GET'],['/'+id+'/audio','HEAD'],['/'+id+'/audio/quiet','GET'],['/'+id+'/audio/quiet','HEAD']]) {
    const res = await call(url,method,['PUT','POST'].includes(method) ? item : undefined,{cookie:'',range:'bytes=1-4'});
    assert.equal(res.status,401);
    assert.match(res.headers.get('cache-control'),/private, no-store/);
    assert.match(res.headers.get('vary'),/Cookie/);
    assert.match(res.headers.get('x-robots-tag'),/noindex/);
    assert.equal(res.headers.get('cross-origin-resource-policy'),'same-origin');
  }
  assert.equal((await call('','POST',item,{'x-muvs-studio':''})).status,403);
  assert.equal((await call('','POST',item,{'sec-fetch-site':'cross-site'})).status,403);
  assert.equal((await call('','GET',undefined,{'sec-fetch-site':'cross-site'})).status,403);
  assert.deepEqual(await (await call()).json(),{items:[]});
});

test('newest first, plain text round trip, concurrent saves and previous version', async t => {
  const {call, root, data} = await fixture(t);
  const draft = {title:'   Начало  ',text:'  First\r\n\r\nВторой\n\n  '};
  const {item} = await (await call('','POST',draft)).json();
  assert.deepEqual(item,{...draft,title:'Начало',id:item.id,updatedAt:item.updatedAt,revision:1,rehearsal:false});
  assert.equal(new Date(item.updatedAt).toISOString(),item.updatedAt);
  const saved = fs.readFileSync(path.join(data,item.id+'.json'),'utf8');
  const {item: other} = await (await call('','POST',{...draft,text:'Another'})).json();
  assert.notEqual(item.id,other.id);
  assert.deepEqual((await (await call()).json()).items,[other,item]);
  const results = await Promise.all(['one','two'].map(text =>
    call('/'+item.id,'PUT',{title:'Edited',text,revision:1})));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const {item: edited} = await results.find(r=>r.ok).json();
  assert.equal(edited.revision,2);
  assert.equal(edited.title,'Edited');
  assert.ok(['one','two'].includes(edited.text));
  assert.equal(fs.readFileSync(path.join(data,item.id+'.json.prev'),'utf8'),saved);
  assert.deepEqual((await (await call()).json()).items,[edited,other]);
  assert.equal(fs.existsSync(path.join(root,'library.json')),false);
});

const pattern = {revision:0,bpm:85,origin:2.04,hits:[[0,1],[6,2],[8,3],[9,4],[12,2],[48,1]]};

test('a text without a recording has its own rhythm revision and survives simultaneous edits',async t=>{
  const {call,data}=await fixture(t);
  const {item}=await (await call('','POST',{title:'Flow',text:'First'})).json();
  const url='/'+item.id+'/rhythm';
  const get=async()=> (await call(url)).json();
  assert.deepEqual(await get(),{revision:0});
  const saved=await (await call(url,'PUT',pattern)).json();
  assert.deepEqual(saved,{...pattern,revision:1,updatedAt:new Date(saved.updatedAt).toISOString()});
  assert.deepEqual(await get(),saved);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(data,item.id+'.rhythm.json'))),saved);
  assert.deepEqual(await (await call()).json(),{items:[item]});
  const results=await Promise.all([80,120].map(bpm=>call(url,'PUT',{...pattern,bpm,revision:1})));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const winner=await results.find(r=>r.ok).json();
  assert.equal(winner.revision,2);
  assert.equal((await call('/'+item.id+'/line','PUT',{revision:1,index:0,text:'Next'})).status,200);
  assert.deepEqual(await get(),winner);
  const cleared=await (await call(url,'PUT',{revision:2,bpm:85.5,origin:0,hits:[]})).json();
  assert.deepEqual(cleared,{revision:3,bpm:85.5,origin:0,hits:[],updatedAt:cleared.updatedAt});
  assert.deepEqual(await get(),cleared);
});

test('rhythm writes enforce document scope, beat grid, timing boundaries and hit limits',async t=>{
  const {call}=await fixture(t);
  const {item}=await (await call('','POST',{title:'Test',text:'Test'})).json();
  const url='/'+item.id+'/rhythm';
  for (const id of [randomUUID(),'%2E%2E%2Fother','bad.json']) {
    assert.equal((await call('/'+id+'/rhythm')).status,404);
    assert.equal((await call('/'+id+'/rhythm','PUT',pattern)).status,404);
  }
  assert.equal((await call(url,'PUT',pattern,{'x-muvs-studio':''})).status,403);
  assert.equal((await call(url,'PUT',pattern,{'sec-fetch-site':'cross-site'})).status,403);
  for (const revision of [undefined,null,'0',-1,1]) {
    assert.equal((await call(url,'PUT',{...pattern,revision})).status,409);
  }
  const hits=Array.from({length:8192},(_,i)=>[i*3,4]);
  const badHits=[null,{},[null],[[]],[[0]],[[0,1,2]],[[0,'1']],[['0',1]],[[0,0]],[[0,5]],
    [[0,1.5]],[[-6,2]],[[3.1,4]],[[3,1]],[[3,2]],[[3,3]],[[4,4]],[[12,1],[12,2]],
    [[12,1],[3,4]],[[99999999,4]],hits.concat([[8192*3,4]])];
  for (const invalid of [{origin:-1},{origin:14401},{origin:'0'},{origin:null},{bpm:'85'},{bpm:19.9},
    {bpm:400.01},{origin:14400,hits:[[3,4]]},{id:item.id},{updatedAt:'today'},...badHits.map(hits=>({hits}))]) {
    assert.equal((await call(url,'PUT',{...pattern,...invalid})).status,400);
  }
  assert.deepEqual(await (await call(url)).json(),{revision:0});
  assert.equal((await call(url,'PUT',{...pattern,bpm:20,origin:14400,hits:[[0,1]]})).status,200);
  assert.equal((await call(url,'PUT',{...pattern,bpm:400,revision:1,hits})).status,200);
  assert.deepEqual((await (await call(url)).json()).hits,hits);
});

test('duplicated rhythms are independent and corrupt or linked sidecars are never overwritten',async t=>{
  const {call,data}=await fixture(t);
  const {project}=await (await call('/projects','POST',{title:'Group'})).json();
  const {item}=await (await call('','POST',{title:'First',text:'Start',projectId:project.id})).json();
  const url='/'+item.id+'/rhythm', file=path.join(data,item.id+'.rhythm.json');
  await call(url,'PUT',pattern);
  const saved=await (await call(url,'PUT',{...pattern,bpm:90,revision:1})).json();
  const duplicate=revision=>call('/projects/'+project.id+'/duplicate','POST',{revision,title:'Next',versionId:item.id});
  const {item:copy}=await (await duplicate(2)).json();
  const copied='/'+copy.id+'/rhythm';
  const initial=await (await call(copied)).json();
  assert.deepEqual(initial,{...saved,revision:1,updatedAt:copy.updatedAt});
  assert.equal((await call(copied,'PUT',{...pattern,hits:[],revision:1})).status,200);
  assert.deepEqual(await (await call(url)).json(),saved);
  fs.writeFileSync(file,JSON.stringify({...saved,hits:[[1,1]]}));
  assert.equal((await call(url)).status,500);
  assert.equal((await call(url,'PUT',pattern)).status,500);
  assert.equal((await duplicate(3)).status,500);
  fs.unlinkSync(file);
  fs.symlinkSync(fs.mkdtempSync(path.join(data,'target-')),file,'junction');
  assert.equal((await call(url)).status,500);
  assert.equal((await call(url,'PUT',pattern)).status,500);
  assert.equal((await duplicate(3)).status,500);
  assert.equal((await (await call()).json()).items.length,2);
});

test('limits input, cannot choose an id, and avoids following unrecognized filenames',async t=>{
  const {call,data} = await fixture(t);
  const draft={title:'Book',text:'Example'};
  for (const body of [undefined,[],{},{...draft,title:''},{...draft,title:'word\nword'},
    {...draft,title:'0'.repeat(181)},{...draft,text:' '},{...draft,text:[]},
    {...draft,text:'x'.repeat(80001)},{...draft,id:randomUUID()}]) {
    assert.equal((await call('','POST',body)).status,400);
  }
  const {item} = await (await call('','POST',{title:'1'.repeat(180),text:'ю'.repeat(80000)})).json();
  assert.equal(item.text.length,80000);
  for (const revision of [undefined,0,'1',1.5]) {
    assert.equal((await call('/'+item.id,'PUT',{...draft,revision})).status,409);
  }
  for (const id of [randomUUID(),'hello','%2E%2E%2Fother','bad.json']) {
    assert.equal((await call('/'+id,'PUT',{...draft,revision:1})).status,404);
    assert.equal((await call('/'+id+'/audio')).status,404);
  }
  fs.writeFileSync(path.join(data,'random.json'),'other');
  fs.writeFileSync(path.join(data,item.id+'.json.'+randomUUID()),'incomplete');
  assert.deepEqual((await (await call()).json()).items,[item]);
});

test('rehearsal is an immutable snapshot, available only alongside its document and MP3', async t => {
  const {call,data} = await fixture(t);
  const {item} = await (await call('','POST',{title:'Voice',text:'Draft'})).json();
  const base = path.join(data,item.id);
  const url = '/'+item.id;
  const timing = {bpm:90,duration:3,parts:[{t:0,first:0,ru:'Часть',name:'Part'}],lines:[{t:1,end:2,text:'Test',c:0}]};
  fs.writeFileSync(base+'.rehearsal.json',JSON.stringify(timing));
  assert.equal((await call(url+'/rehearsal')).status,404);
  assert.equal((await call(url+'/audio')).status,404);
  fs.writeFileSync(base+'.mp3','fixture-bytes');
  const {item: changed} = await (await call(url,'PUT',{text:'Changed',title:'Still linked',revision:1})).json();
  assert.equal(changed.rehearsal,true);
  assert.deepEqual((await (await call()).json()).items,[changed]);
  assert.deepEqual(await (await call(url+'/rehearsal')).json(),expectedScore(timing,2));
  assert.equal((await call(url+'/audio/quiet')).status,404);
  const res = await call(url+'/audio','GET',undefined,{range:'bytes=0-3'});
  assert.equal(res.status,206);
  assert.equal(res.headers.get('content-type'),'audio/mpeg');
  assert.equal(res.headers.get('content-range'),'bytes 0-3/13');
  assert.match(res.headers.get('cache-control'),/private, no-store/);
  assert.equal(await res.text(),'fixt');
  assert.equal((await call(url+'/audio','HEAD')).status,200);
  assert.equal((await call(url+'/audio','GET',undefined,{range:'bytes=100-200'})).status,416);
  fs.writeFileSync(base+'.rehearsal.json',JSON.stringify({...timing, lines:[]}));
  assert.equal((await call(url+'/rehearsal')).status,500);
  fs.renameSync(base+'.json',base+'.json.hidden');
  assert.equal((await call(url+'/audio')).status,404);
  assert.equal((await call(url+'/rehearsal')).status,404);
});

test('word cues may coexist with untimed words and must match every whitespace token',async t=>{
  const {call,data} = await fixture(t);
  const {item} = await (await call('','POST',{title:'Timing',text:'Draft'})).json();
  const base=path.join(data,item.id), url='/'+item.id+'/rehearsal';
  const score = {
    bpm:100,duration:9,parts:[{t:0,first:0,ru:'Часть',name:'Part'}],
    lines:[{t:1,end:2,c:0,text:'Intro'}, {t:4,end:8,c:0,text:'  two-words,\t on\n  time! ',words:[4,4.125,7.999]}]
  };
  fs.writeFileSync(base+'.mp3','fixture-bytes');
  fs.writeFileSync(base+'.rehearsal.json',JSON.stringify({...score,quiet:true}));
  assert.deepEqual(await (await call(url)).json(),expectedScore(score));
  for (const words of [null,{},'4 5 6',[],[4,5],[4,5,6,7],[4,'5',6],[4,null,7],
    [0,1,2],[3.999,5,6],[4,5,8],[4,5,9],[4,4,6],[5,4,6]]) {
    score.lines[1].words = words;
    fs.writeFileSync(base+'.rehearsal.json',JSON.stringify(score));
    assert.equal((await call(url)).status,500,JSON.stringify(words));
  }
});

test('quiet take requires original pair, streams its own bytes and respects ranges and privacy',async t=>{
  const {call,data} = await fixture(t);
  const {item} = await (await call('','POST',{title:'Rehearse',text:'Text'})).json();
  const base=path.join(data,item.id), url='/'+item.id;
  const quiet=url+'/audio/quiet';
  const score={bpm:90,duration:3,parts:[{t:0,first:0,ru:'Часть',name:'Part'}],lines:[{t:1,end:2,text:'Test',c:0,words:[1.1]}]};
  fs.writeFileSync(base+'.quiet.mp3','soft-voice');
  fs.writeFileSync(base+'.rehearsal.json',JSON.stringify(score));
  assert.equal((await call(quiet)).status,404);
  fs.writeFileSync(base+'.mp3','original-voice');
  assert.deepEqual(await (await call(url+'/rehearsal')).json(),{...expectedScore(score),quiet:true});
  assert.equal(await (await call(url+'/audio')).text(),'original-voice');
  assert.equal((await call(quiet,'HEAD')).status,200);
  assert.equal((await call(quiet,'GET',undefined,{'sec-fetch-site':'cross-site'})).status,403);
  const range=await call(quiet,'GET',undefined,{range:'bytes=1-3'});
  assert.equal(range.status,206);
  assert.equal(range.headers.get('content-type'),'audio/mpeg');
  assert.equal(range.headers.get('content-range'),'bytes 1-3/10');
  assert.match(range.headers.get('cache-control'),/private, no-store/);
  assert.equal(await range.text(),'oft');
  const outside=await call(quiet,'GET',undefined,{range:'bytes=100-200'});
  assert.equal(outside.status,416);
  assert.equal(outside.headers.get('content-range'),'bytes */10');
  fs.renameSync(base+'.json',base+'.json.hidden');
  assert.equal((await call(quiet)).status,404);
});

test('edits a single raw line, keeps newlines, supports revision conflicts and removable notes', async t=>{
  const {call,data}=await fixture(t);
  const draft={title:'Draft',text:'[Part]\r\n  One\n\nTwo\r\n'};
  const {item}=await (await call('','POST',draft)).json();
  const url='/'+item.id+'/line', file=path.join(data,item.id+'.json');
  const original=fs.readFileSync(file,'utf8');
  const body={revision:1,index:3,text:'Two more',ru:'Ещё два',note:'Проверить\nснова',needsEdit:true};
  const result=await (await call(url,'PUT',body)).json();
  assert.deepEqual(result,{item:{...item,revision:2,updatedAt:result.item.updatedAt,text:'[Part]\r\n  One\n\nTwo more\r\n',
    annotations:{3:{ru:body.ru,note:body.note,needsEdit:true}}}});
  assert.equal((await call(url,'PUT',body)).status,409);
  assert.deepEqual((await (await call()).json()).items,[result.item]);
  assert.equal(fs.readFileSync(file+'.prev','utf8'),original);
  const {item:second}=await (await call(url,'PUT',{revision:2,index:3,text:body.text,needsEdit:false})).json();
  assert.deepEqual(second.annotations,{3:{ru:body.ru,note:body.note,needsEdit:false}});
  const {item:third}=await (await call(url,'PUT',{revision:3,index:3,text:body.text,ru:'',note:''})).json();
  assert.deepEqual(third.annotations,{3:{needsEdit:false}});
  assert.deepEqual((await (await call()).json()).items,[third]);
  const {item:fourth}=await (await call(url,'PUT',{revision:4,index:3,text:body.text,needsEdit:null})).json();
  assert.equal(fourth.annotations,undefined);
  assert.deepEqual((await (await call()).json()).items,[fourth]);
});

test('bad line edits never change the draft or its backup',async t=>{
  const {call,data}=await fixture(t);
  const {item}=await (await call('','POST',{title:'Draft',text:' [Part] \nOne\n\n  \nTwo'})).json();
  const url='/'+item.id+'/line', body={revision:1,index:1,text:'Test'};
  for (const invalid of [{index:0},{index:-1},{index:2},{index:3},{index:'1'},{index:1.1},{index:5},
    {text:[]},{text:''},{text:'   '},{text:'\r'},{text:'A\nB'},{text:'A\u2028B'},{text:' [Part] '},
    {text:'T'.repeat(80000)},{ru:null},{note:99},{needsEdit:'yes'},{needsEdit:0},{ru:'Ё'.repeat(2001)},
    {note:'n'.repeat(2001)},{note:'\0'},{takeEdits:{}},{annotations:{}},{title:'no'}]) {
    assert.equal((await call(url,'PUT',{...body,...invalid})).status,400);
  }
  assert.equal((await call(url,'PUT',body,{'x-muvs-studio':''})).status,403);
  assert.equal((await call('/'+randomUUID()+'/line','PUT',body)).status,404);
  assert.deepEqual((await (await call()).json()).items,[item]);
  assert.equal(fs.existsSync(path.join(data,item.id+'.json.prev')),false);
});

test('rehearsal corrections preserve original word cues or interpolate inside the line and restore exactly',async t=>{
  const {call,data}=await fixture(t);
  const {item}=await (await call('','POST',{title:'Test',text:'[Part]\nHere\n\nOne two\nHere'})).json();
  const base=path.join(data,item.id),url='/'+item.id;
  const original={duration:10,bpm:80,parts:[{t:0,name:'Part',ru:'Часть',first:0}],
    lines:[{t:1,end:2,text:'Here',c:0},{t:3,end:7,text:'One two',c:0,words:[3.25,4.25]},{t:8,end:9,text:'Here',c:0}]};
  fs.writeFileSync(base+'.mp3','fixture');
  fs.writeFileSync(base+'.rehearsal.json',JSON.stringify(original));
  const getScore=async()=> (await call(url+'/rehearsal')).json();
  const edit=async(revision,index,text)=> (await call(url+'/line','PUT',{revision,index,text,ru:'Тест'})).json();
  assert.deepEqual((await getScore()).lines.map(line=>line.index),[1,3,4]);
  const first=await edit(1,3,'A long new line');
  assert.equal(first.score.revision,2);
  assert.deepEqual(first.score.lines[1],{...original.lines[1],index:3,text:'A long new line',
    approximate:true,words:[3.25,3.75,4.25,5.625]});
  assert.deepEqual(await getScore(),first.score);
  assert.equal(first.item.takeEdits,undefined);
  const second=await edit(2,3,'Another two');
  assert.deepEqual(second.score.lines[1],{...original.lines[1],index:3,text:'Another two'});
  const third=await edit(3,4,'Only this repeat');
  assert.deepEqual(third.score.lines[0],{...original.lines[0],index:1});
  assert.deepEqual(third.score.lines[2],{...original.lines[2],index:4,text:'Only this repeat'});
  assert.deepEqual((await (await call()).json()).items,[third.item]);
  const changed=await (await call(url,'PUT',{revision:4,title:'Draft',text:'Intro\nHere\n\nOnly this repeat\nEnd'})).json();
  assert.deepEqual(changed.item.annotations,{3:{ru:'Тест'}});
  const after=await getScore();
  assert.deepEqual(after.lines.map(line=>line.index),[1,null,3]);
  assert.deepEqual(after.lines.map(line=>line.text),['Here','Another two','Only this repeat']);
  assert.deepEqual(JSON.parse(fs.readFileSync(base+'.rehearsal.json','utf8')),original);
});

test('preserves repeated lines at stable lyric positions when editing an unrelated verse',async t=>{
  const {call}=await fixture(t);
  const {item}=await (await call('','POST',{title:'Test',text:'Here\nVerse\nHere'})).json();
  const url='/'+item.id;
  await call(url+'/line','PUT',{revision:1,index:2,text:'Here',note:'Only the second repeat'});
  const result=await (await call(url,'PUT',{revision:2,title:'Test',text:'Here\n\nNew verse\nHere'})).json();
  assert.deepEqual(result.item.annotations,{3:{note:'Only the second repeat'}});
});

test('ambiguous repeated lines remain unlinked after a structural edit',async t=>{
  const {call,data}=await fixture(t);
  const {item}=await (await call('','POST',{title:'Test',text:'Here\nHere'})).json();
  const base=path.join(data,item.id),url='/'+item.id;
  const score={duration:10,bpm:80,parts:[{t:0,name:'Part',ru:'Часть',first:0}],
    lines:[{t:1,end:2,text:'Here',c:0},{t:8,end:9,text:'Here',c:0}]};
  fs.writeFileSync(base+'.mp3','fixture');
  fs.writeFileSync(base+'.rehearsal.json',JSON.stringify(score));
  await call(url+'/line','PUT',{revision:1,index:1,text:'Here',note:'Test'});
  const changed=await (await call(url,'PUT',{revision:2,title:'Draft',text:'Here'})).json();
  assert.equal(changed.item.annotations,undefined);
  const after=await (await call(url+'/rehearsal')).json();
  assert.deepEqual(after.lines.map(line=>line.index),[null,null]);
});

test('refuses a line edit that would make the stored document too large to read',async t=>{
  const {call,data}=await fixture(t);
  const {item}=await (await call('','POST',{title:'Test',text:'a\n'.repeat(100)})).json();
  const file=path.join(data,item.id+'.json'), doc=JSON.parse(fs.readFileSync(file,'utf8'));
  doc.annotations=Object.fromEntries(Array.from({length:86},(_,i)=>[i,{note:'あ'.repeat(2000)}]));
  fs.writeFileSync(file,JSON.stringify(doc));
  const res=await call('/'+item.id+'/line','PUT',{revision:1,index:99,text:'a',ru:'あ'.repeat(2000),note:'あ'.repeat(2000)});
  assert.equal(res.status,400);
  assert.equal((await (await call()).json()).items[0].revision,1);
});

test('projects persist metadata, append drafts in order and never change existing document responses',async t=>{
  const {call,data}=await fixture(t);
  const meta={title:'  Group  ',bpm:92.5,beat:'  Use a loop  '};
  const {project}=await (await call('/projects','POST',meta)).json();
  const url='/projects/'+project.id;
  assert.deepEqual(project,{...meta,title:'Group',beat:'Use a loop',id:project.id,updatedAt:project.updatedAt,versionIds:[],revision:1});
  assert.deepEqual(await (await call()).json(),{items:[],projects:[project]});
  const first=await (await call('','POST',{title:'First',text:'Start',projectId:project.id})).json();
  const second=await (await call('','POST',{title:'Next',text:'Again',projectId:project.id})).json();
  assert.deepEqual(first.project.versionIds,[first.item.id]);
  assert.deepEqual(second.project.versionIds,[first.item.id,second.item.id]);
  assert.equal(second.project.revision,3);
  assert.equal((await call(url,'PUT',{...meta,revision:1})).status,409);
  const {project:changed}=await (await call(url,'PUT',{title:'Renamed',beat:'',bpm:null,revision:3})).json();
  assert.deepEqual(changed,{...second.project,title:'Renamed',bpm:null,beat:'',revision:4,updatedAt:changed.updatedAt});
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(data,project.id+'.project.json'))),changed);
  const list=await (await call()).json();
  assert.deepEqual(list.projects,[changed]);
  assert.deepEqual(list.items.find(x=>x.id===first.item.id),first.item);
  assert.deepEqual(list.items.find(x=>x.id===second.item.id),second.item);
  assert.equal(list.items.length,2);
});

test('rejects invalid projects, missing versions, unauthorized associations and stale concurrent changes',async t=>{
  const {call}=await fixture(t);
  const meta={title:'Project',bpm:null,beat:''};
  for (const invalid of [{title:'\n'},{title:'x'.repeat(181)},{bpm:'80'},{bpm:0},{bpm:1000},{beat:3},
    {beat:'x'.repeat(1001)},{beat:'\0'},{versionIds:[]},{revision:1},{id:randomUUID()}]) {
    assert.equal((await call('/projects','POST',{...meta,...invalid})).status,400);
  }
  const {project}=await (await call('/projects','POST',meta)).json();
  const {project:other}=await (await call('/projects','POST',meta)).json();
  const url='/projects/'+project.id;
  for (const projectId of [null,'../x',randomUUID(),[project.id]]) {
    assert.equal((await call('','POST',{title:'New',text:'Text',projectId})).status,404);
  }
  assert.equal((await call(url,'PUT',{...meta,revision:1,versionIds:[]})).status,400);
  assert.equal((await call(url+'/versions','PUT',{revision:1,versionId:randomUUID()})).status,404);
  const {item}=await (await call('','POST',{title:'Existing',text:'First'})).json();
  const body={revision:1,versionId:item.id};
  assert.equal((await call(url+'/duplicate','POST',{...body,title:'Copy'})).status,409);
  const results=await Promise.all([call(url+'/versions','PUT',body),call(url+'/versions','PUT',body)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const {project:attached}=await results.find(r=>r.ok).json();
  assert.deepEqual(attached.versionIds,[item.id]);
  assert.equal((await call(url+'/versions','PUT',{...body,revision:2})).status,409);
  assert.equal((await call('/projects/'+other.id+'/versions','PUT',body)).status,409);
  assert.equal((await call(url+'/duplicate','POST',{...body,title:'Copy'})).status,409);
  assert.equal((await call(url+'/duplicate','POST',{...body,revision:2,title:''})).status,400);
  assert.deepEqual((await (await call()).json()).items,[item]);
  const result=await (await call(url+'/duplicate','POST',{...body,revision:2,title:'Copy'})).json();
  assert.equal(result.item.rehearsal,false);
  assert.deepEqual(result.project.versionIds,[item.id,result.item.id]);
});

test('duplicating a version preserves private recordings, corrections and notes without linking future edits',async t=>{
  const {call,data}=await fixture(t);
  const {project}=await (await call('/projects','POST',{title:'Group',bpm:85,beat:'Mix'})).json();
  const {item}=await (await call('','POST',{title:'Version',text:'Start',projectId:project.id})).json();
  const base=path.join(data,item.id),url='/projects/'+project.id+'/duplicate';
  const timing={duration:5,bpm:85,parts:[{t:0,first:0,ru:'Часть',name:'Part'}],
    lines:[{t:1,end:4,c:0,text:'Start',words:[1.1]}]};
  fs.writeFileSync(base+'.mp3','fixture');
  fs.writeFileSync(base+'.quiet.mp3','soft-voice');
  fs.writeFileSync(base+'.rehearsal.json',JSON.stringify(timing));
  const change={revision:1,index:0,text:'New start',ru:'Начало',note:'Test',needsEdit:false};
  const edited=await (await call('/'+item.id+'/line','PUT',change)).json();
  const {item:copy,project:updated}=await (await call(url,'POST',{versionId:item.id,title:'Another',revision:2})).json();
  assert.notEqual(copy.id,item.id);
  assert.deepEqual(copy,{...edited.item,id:copy.id,title:'Another',revision:1,updatedAt:copy.updatedAt});
  assert.deepEqual(updated.versionIds,[item.id,copy.id]);
  assert.equal(updated.revision,3);
  assert.deepEqual(await (await call('/'+copy.id+'/rehearsal')).json(),{...edited.score,revision:1});
  assert.equal(await (await call('/'+copy.id+'/audio')).text(),'fixture');
  assert.equal(await (await call('/'+copy.id+'/audio/quiet')).text(),'soft-voice');
  const next=await (await call('/'+copy.id+'/line','PUT',{...change,text:'New',needsEdit:true})).json();
  assert.equal(next.score.lines[0].text,'New');
  assert.deepEqual(await (await call('/'+item.id+'/rehearsal')).json(),edited.score);
  assert.deepEqual((await (await call()).json()).items.find(i=>i.id===item.id),edited.item);
});

test('failed duplicates leave the version list and data folder intact',async t=>{
  const {call,data}=await fixture(t);
  const {project}=await (await call('/projects','POST',{title:'Group',bpm:null,beat:''})).json();
  const {item,project:current}=await (await call('','POST',{title:'Test',text:'Test',projectId:project.id})).json();
  const base=path.join(data,item.id),url='/projects/'+project.id+'/duplicate';
  const body={versionId:item.id,title:'Another',revision:2};
  fs.writeFileSync(base+'.mp3','fixture');
  const before=fs.readdirSync(data).sort();
  assert.equal((await call(url,'POST',body)).status,409);
  assert.deepEqual(fs.readdirSync(data).sort(),before);
  fs.writeFileSync(base+'.rehearsal.json','{}');
  assert.equal((await call(url,'POST',body)).status,500);
  assert.deepEqual((await (await call()).json()).projects,[current]);
  assert.equal((await (await call()).json()).items.length,1);
});

test('rejects links and rolls back private copies if the project cannot be committed',async t=>{
  const {call,data}=await fixture(t);
  const {project}=await (await call('/projects','POST',{title:'Group',bpm:85,beat:''})).json();
  const {item,project:current}=await (await call('','POST',{title:'Test',text:'Test',projectId:project.id})).json();
  const url='/projects/'+project.id+'/duplicate', body={versionId:item.id,title:'Copy',revision:2};
  const base=path.join(data,item.id), projectFile=path.join(data,project.id+'.project.json');
  const timing={duration:2,bpm:85,parts:[{t:0,first:0,ru:'Часть',name:'Part'}],lines:[{t:0,end:2,text:'Test',c:0}]};
  fs.writeFileSync(base+'.mp3','fixture');
  fs.writeFileSync(base+'.rehearsal.json',JSON.stringify(timing));
  const linked=path.join(data,randomUUID()+'.project.json');
  const empty=fs.mkdtempSync(path.join(data,'link-target-'));
  fs.symlinkSync(empty,linked,'junction');
  fs.symlinkSync(empty,base+'.quiet.mp3','junction');
  assert.deepEqual((await (await call()).json()).projects,[current]);
  assert.equal((await call(url,'POST',body)).status,409);
  fs.unlinkSync(base+'.quiet.mp3');
  fs.writeFileSync(base+'.quiet.mp3','quiet');
  assert.equal((await call('/'+item.id+'/rhythm','PUT',pattern)).status,200);
  const before=fs.readdirSync(data).sort();
  const rename=fs.renameSync;
  t.mock.method(fs,'renameSync',(from,to)=>{
    if (to===projectFile) throw Error('write failed');
    return rename(from,to);
  });
  assert.equal((await call(url,'POST',body)).status,500);
  assert.equal((await call('','POST',{title:'New',text:'New',projectId:project.id})).status,500);
  assert.deepEqual(fs.readdirSync(data).sort(),before);
  assert.deepEqual((await (await call()).json()).projects,[current]);
  assert.equal(await (await call('/'+item.id+'/audio/quiet')).text(),'quiet');
});
