'use strict';

// A read-only view over the December rehearsal. Keep the release, review
// history and saved answers intact, including the original A/B audio offsets.
function active(p) {
  return p.slug === 'ingredient-sound' && p.soundV9 === true &&
    p.questions?.some((q) => q.id === 'choice2' && q.clip === '06-005' && q.inMix === 'B');
}

function task(s) {
  if (s.startsWith('06 · Река появляется около 00:07.'))
    return '06 · Вариант B уже в миксе. С 01:12 до 01:37 вёсла тише на 5,9 дБ. Голос, река и паузы остались прежними.';
  if (s.startsWith('Загляни в метки и сравни два последних фрагмента'))
    return 'Сравнения по желанию. В 09М на 11:14 можно послушать «Спрячь эту открытку к себе». В обоих финалах на 07:05 звучит «ингредиентом». Обе склейки A уже в миксе.';
  return s.replace('В «Все сеты» открывай 05 и 06 версии 05,', 'В папке «Прогон» у 05 версия 05, у 06 версия 06,');
}

function question(q) {
  // Short dry takes play at zero. "В сцене" needs the actual dialogue cue.
  if (q.clip === 'М-086' && q.id === 'choice3')
    return { ...q, scene: 'Музей', sceneAt: 205.647, page: 61,
      tip: 'Вопрос про вырванную страницу есть в сценарии. В A он звучит в исполнении того же ребёнка. В B только исходный дубль музея.' };
  if (q.clip === 'М-121' && q.id === 'choice4')
    return { ...q, scene: 'Музей', sceneAt: 325.125, page: 62,
      tip: 'Вопрос для Иры. Сейчас звучит A — «Пойдём во двор». В B ребёнок сразу говорит про ёлку. Можно пропустить.' };
  return q;
}

function owner(p) {
  if (!active(p)) return p;
  return { ...p, tasks: p.tasks.map((t) => ({ ...t, text: task(t.text) })), questions: p.questions.map(question) };
}

function plan(html) {
  const tag = '<script id="data" type="application/json">';
  const start = html.indexOf(tag) + tag.length;
  const stop = html.indexOf('</script>', start);
  if (start < tag.length || stop < start) return html;
  const data = JSON.parse(html.slice(start, stop));
  if (data.slug !== 'ingredient-sound' || !Array.isArray(data.tasks) || !Array.isArray(data.questions)) return html;
  data.tasks = data.tasks.map(task);
  data.questions = data.questions.map(question);
  const head = html.slice(0, start)
    .replace('Сцены 05–08. Музей и 07Б включаются отдельно. Один проход за <b>22 мин 29 с</b>.',
      'После бюро · <b>34:08</b>. Через музей · <b>41:48</b>. Здесь подряд звучат 05–09 после бюро.')
    .replace('A уже стоит в сете. Выбирай B, только если хочешь заменить фрагмент. Решения сохраняются, звук в проекте меняется после монтажа.',
      'Сравнения по желанию. В 06 уже звучит B, в остальных сценах A. Выбор сохранится для монтажа в Live.')
    .replace('Что осталось тебе', 'Подсказки к прослушиванию');
  return head + JSON.stringify(data).replaceAll('<', '\\u003c') + html.slice(stop);
}

// The archived board loads this script separately from its embedded data.
function player(source) {
  return source
    .replace('time(q.a[1])', 'time(q.sceneAt ?? q.a[1])')
    .replace("'В монтаже звучит A'", "('В монтаже звучит '+(q.inMix||'A'))")
    .replace("v==='A'?'Оставить A':'Выбрать B'",
      "q.inMix==='B'?(v==='A'?'Вернуть A':'Оставить B'):(v==='A'?'Оставить A':'Выбрать B')");
}

module.exports = { active, owner, plan, player };
