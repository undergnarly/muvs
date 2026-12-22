'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const rehearsal = require('./work-rehearsal');

test('The studio guide follows the chosen take without modifying source or decisions', () => {
  const p = {
    slug: 'ingredient-sound', soundV9: true, state: { 'r.choice2': '{"v":"B"}' },
    questions: [
      { id: 'choice2', clip: '06-005', inMix: 'B' },
      { id: 'choice3', clip: 'М-086', a: ['dry', 0, 2.1], b: ['original', 0, 1.2] },
      { id: 'choice4', clip: 'М-121', a: ['take', 0, 4.112] },
    ],
    tasks: [{ id: 63, text: 'В «Все сеты» открывай 05 и 06 версии 05, 07 и 08 версии 03.', done: true }],
  };
  const old = structuredClone(p);
  const v = rehearsal.owner(p);
  assert.equal(v.questions[1].sceneAt, 205.647);
  assert.equal(v.questions[2].sceneAt, 325.125);
  assert.deepEqual(v.questions[1].a, old.questions[1].a);
  assert.deepEqual(v.questions[2].a, old.questions[2].a);
  assert.deepEqual(v.state, old.state);
  assert.equal(v.tasks[0].done, true);
  assert.match(v.tasks[0].text, /06 версия 06/);
  assert.deepEqual(p, old);
  for (const other of [{ ...p, slug: 'other' }, { ...p, soundV9: false }, { ...p, questions: [] }])
    assert.equal(rehearsal.owner(other), other);
  const data = { slug: p.slug, tasks: [p.tasks[0].text], questions: p.questions, other: '</script><b>' };
  const tag = '<script id="data" type="application/json">';
  const raw = tag + JSON.stringify(data).replaceAll('<', '\\u003c') + '</script>';
  const patched = rehearsal.plan(raw);
  assert.equal(patched.split('</script>').length, 2);
  assert.deepEqual(JSON.parse(patched.slice(tag.length, -9)), {
    ...data, tasks: [v.tasks[0].text], questions: v.questions,
  });
});

test('The comparison controls label B as current, including when a vote is cleared', () => {
  const js = rehearsal.player("const label=v==='A'?'Оставить A':'Выбрать B',hint='В монтаже звучит A',at=time(q.a[1])");
  assert.match(js, /Вернуть A/);
  assert.match(js, /Оставить B/);
  assert.match(js, /time\(q\.sceneAt/);
  assert.doesNotMatch(js, /В монтаже звучит A/);
});
