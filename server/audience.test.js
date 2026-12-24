const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createAudienceStore, audienceRouter } = require('./audience');

test('audience: admin isolation, repeat visits, defensive input, device removal and expiry', async t => {
  const store = createAudienceStore(':memory:');
  const app = express();
  const ok = req => req.get('cookie') === 'admin=true';
  app.use('/api/audience', audienceRouter({ store, hasAdminSession: ok,
    requireAdmin: (req,res,next) => ok(req) ? next() : res.sendStatus(401),
    getPublicData: () => ({ projects: [{ title: 'Aurora AI' }] }) }));
  const server = app.listen(0,'127.0.0.1');
  await require('node:events').once(server,'listening');
  t.after(() => { server.close(); store.close(); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const url = origin + '/api/audience';
  const id = 'ab'.repeat(16);
  const post = (body, headers) => fetch(url,{ method:'POST', body:JSON.stringify({id,...body}),
    headers:{origin,'content-type':'application/json', ...headers} });
  const admin = {cookie:'admin=true'};
  const body = {source:'instagram',campaign:'code_jan',events:[
    {event:'view',subject:'aurora-ai',value:999},
    {event:'view',subject:'not-published'},
    {event:'brief',subject:'aurora-ai',text:'private'}]};
  assert.equal((await fetch(url)).status,401);
  assert.equal((await post(body, {origin:'https://bad.invalid'})).status,403);
  for (const h of [admin, {dnt:'1'}, {'user-agent':'ExampleBot'}]) await post(body,h);
  assert.equal(store.snapshot(1).totals.length,0);
  for (const row of [body,body,{...body,id:'cc'.repeat(16)}]) assert.equal((await post(row)).status,204);
  const report = await (await fetch(url,{headers:admin})).json();
  const views = report.totals.find(row=>row.event==='view');
  assert.equal(views.people,2);
  assert.equal(views.total,3);
  assert.doesNotMatch(JSON.stringify(report),/private|abababab|not-published/);
  assert.equal(report.acquisition[0].source,'instagram');
  assert.equal((await post({forget:true})).status,204);
  assert.equal(store.snapshot(7).totals[0].people,1);
  assert.equal(store.snapshot(30,Date.now()+31*86400000).totals.length,0);
});
