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
