'use strict';
// The public numbering of the walk differs from the editing session IDs.
// Times below always refer to the untrimmed recordings in seconds.
const review = {
  '4b': { id: '05', title: 'К шоколадному цеху', first: 2.48, tail: 7.05,
    hint: 'Идите во двор. Следующую сцену включите у цеха.' },
  '6': { id: '06', title: 'Наводнение 1908 года', first: 20, tail: 133.54,
    hint: 'После слов «Пойдём к реке» идите к набережной.' },
  '7a': { id: '07', title: 'Арт-кластер', first: 20, tail: 51.30,
    hint: 'На дорогу есть две минуты музыки. Следующая точка у ёлки.' },
  '5': { id: '08', title: 'Ёлка и детская мечта', first: 10, tail: 289.125,
    auto: '09', hint: 'После «За напарника держись!» дайте группе 30 секунд на переход.' },
  '7': { id: '09', title: 'Колумб и секретная миссия', first: 15.36, tail: 363.51,
    cue: '09Б', hint: 'Включите реплику, если группа раздала конфеты прохожим. Иначе переходите дальше.' },
  '7b': { id: '09Б', title: 'Возвращаемся', first: 0.26, insert: true, releaseAt: 9.82 },
  '8': { id: '10', title: 'Паровозик и анекдот', first: 0.30, tail: 217.28,
    cue: '10Б', hint: 'У двери включите реплику. Когда все войдут, запустите финал.' },
  '8b': { id: '10Б', title: 'Заходим внутрь', first: 0.2, insert: true, releaseAt: 7.3 },
  'M': { id: 'М', title: 'Музей. Роза Эйнема', first: 0.345, tail: 326.18,
    hint: 'Дайте время на записки. После «Пойдём во двор!» ведите группу к цеху.' },
  '9': { id: '11', title: 'Финал после Бюро', first: 5, tail: 586.2,
    hint: 'В шатрах. Без письма. Дайте музыке доиграть.' },
  '9m': { id: '11М', title: 'Финал с письмом', first: 5, tail: 711.75,
    hint: 'В шатрах. Письмо и 90 секунд на ответ уже в записи.' },
  '9open': { id: '11А', title: 'Финал после Бюро', first: 5, tail: 563.36,
    hint: 'Без шатров. В начале есть 15 секунд, чтобы сесть. Без письма.' },
  '9mopen': { id: '11МА', title: 'Финал с письмом', first: 5, tail: 688.91,
    hint: 'Без шатров. В начале есть 15 секунд, чтобы сесть. Письмо уже в записи.' },
};
// Each reminder replaces the normal line of advice. Times come from the
// delivered takes, including their untrimmed intros. No timer controls playback.
const note = (from, until, text, count = false) => ({ from, until, text, count });
review.M.prompts = [
  note(257.79, 274.268, 'Попросите показать шкатулку. Открывает только проводник.'),
  note(274.268, 288.268, 'Откройте шкатулку, когда её найдут.', true),
  note(290.71, 308.141, 'Каждый берёт одну записку. Пока не разворачиваем.'),
  note(308.141, 323.141, 'Убедитесь, что все убрали записки в карман.', true),
];
review['6'].prompts = [
  note(110.895, 118.895, 'Группа проверяет догадку шифром.', true),
];
review['5'].prompts = [
  note(10, 20.66, 'Соберите полукруг у ёлки.'),
  note(20.66, 30.66, 'Дайте группе встать полукругом.', true),
  note(213.097, 231.472, 'Сейчас каждый вспоминает детскую мечту.'),
  note(231.472, 246.472, 'Оставьте время на воспоминания.', true),
];
review['7'].prompts = [
  note(133.58, 138.205, 'Покажите группе общий ритм.'),
  note(138.205, 158.205, 'Отбивайте ритм вместе с группой.', true),
  note(184.48, 193.3, 'Группа проверяет догадку шифром.', true),
  note(206.03, 226.03, 'Приготовьтесь к фото на фоне фабрики.', true),
  note(226.03, 256.762, 'Соберите группу в кадре. Все в парах, с шоколадками.'),
  note(256.762, 264.762, 'Сделайте общее фото.', true),
  note(304.88, 363.51, 'Дети до 14 лет идут на задание только с напарником.'),
];
review['8'].prompts = [
  note(19.21, 32.835, 'Помогите группе построиться паровозиком.'),
  note(32.835, 42.835, 'Убедитесь, что все прицепились.', true),
  note(49.013, 125.105, 'Ведите паровозик до команды «Стоп!».', true),
];
for (const id of ['9', '9m', '9open', '9mopen']) {
  const open = id.endsWith('open'), letter = id.includes('m');
  // The cuts without tents share the same edits from the first seating pause.
  const at = t => Math.round((t - (open ? 22.84 : 0)) * 1000) / 1000;
  review[id].prompts = [
    note(at(29.68), at(44.68), open ? 'Дайте всем сесть поудобнее.' : 'Помогите всем устроиться в шатрах.', true),
    note(at(44.68), at(63.0), 'Плитку держим в ладонях. Пока не открываем.'),
    note(at(156.133), at(176.133), 'Дайте время попробовать шоколад.', true),
    note(at(255.753), at(265.753), 'Сейчас каждый читает свою записку.', true),
    ...(letter ? [
      note(at(371.031), at(391.031), 'Для письма понадобятся открытки и ручки.', true),
      note(at(391.031), at(420.324), 'Проверьте, что у каждого есть открытка и ручка.'),
      note(at(420.324), at(510.324), 'Время на письмо себе в будущее.', true),
      note(at(510.324), at(526.574), 'Открытку каждый забирает с собой.'),
    ] : []),
  ];
}
const common = ['06', '07', '08', '09', '10'];
const routes = [
  { id: 'office', title: 'Через Бюро', note: 'Без письма', steps: ['05', ...common], finals: ['11', '11А'] },
  { id: 'museum', title: 'Через музей', note: 'С письмом', steps: ['М', ...common], finals: ['11М', '11МА'] },
];
// Keep the rehearsal behind the old API until previously installed phones
// update their interface. Never feed its shorter scene list to a fresh install.
const first = {
  release: 'Маршрут 1 · Бюро', complete: true,
  routes: [{
    id: 'office', title: 'Через Бюро', note: 'Открытки в Главной конторе',
    steps: ['00', '01', '02', '3.1', '4.1', '4.3', '4.5', '05', ...common],
    opening: '00', entrances: ['4.1', '4.2'], finals: ['11', '11.1'],
  }],
  review: {
    '4b': { ...review['4b'], title: 'От Бюро к шоколадному цеху' },
    '6': review['6'], '7a': review['7a'],
    '5': { ...review['5'], hint: 'После слов «За напарника держись!» идите к мосту. Колумб начнётся сам.' },
    '7b': { ...review['7b'], id: '09.1', title: 'Возвращение с миссии' },
    '8': { ...review['8'], cue: '10.1' },
    '8b': { ...review['8b'], id: '10.1' },
    '9': { ...review['9'], title: 'Финал с шоколадкой с шатрами', hint: 'В шатрах. После финала снимите наушники. Видео и музыка на колонках запускаются отдельно.' },
    '9open': { ...review['9open'], id: '11.1', title: 'Финал с шоколадкой без шатров', hint: 'В начале 15 секунд, чтобы сесть. Видео и музыка на колонках запускаются отдельно.' },
  },
  guide: require('./work-ingredient-scenes.json'),
};
// Gains apply only to the external cue and the bed underneath it. The
// original performances and regular scene levels remain unchanged.
const cueMix = {
  '3.2': { bed: .18, voice: .94 },
  '4.4': { bed: .73, voice: .795 },
  '09.1': { bed: .285, voice: 1 },
  '10.1': { bed: .42, voice: 1 },
};
for (const f of [...first.guide, ...Object.values(first.review)]) {
  if (f.insert && cueMix[f.id]) f.mix = cueMix[f.id];
}
function pairPlan({ bridge, museum }) {
  const valid = f => Number.isFinite(f?.first) && f.first >= 0 &&
    f.media?.mime === 'audio/mpeg' && /^[a-f0-9]{64}$/.test(f.media.file) &&
    Number.isFinite(f.media.duration) && f.media.duration > f.first &&
    (f.insert || (Number.isFinite(f.tail) && f.tail > f.first && f.tail <= f.media.duration));
  if (bridge?.id !== '5Б' || bridge.insert || !valid(bridge))
    throw new Error('Не хватает проходки 5Б');
  // The older museum mix in Work contains the same dialogue as the new 5Б.
  // Never fall back to it. This route needs its own reviewed, matching version.
  if (!Array.isArray(museum) || !museum.every(valid) || museum[0]?.id !== '4Б' || museum[0].insert ||
      museum.length !== 2 || museum[0].cue !== '4Б.1' || museum[0].cue !== museum[1].id ||
      !museum[1].insert || new Set([...museum, bridge].map(x => x.media.file)).size !== museum.length + 1)
    throw new Error('Сверьте музей, отдельную реплику и проходку 5Б');
  const { cue, ...corridor } = first.guide.find(f=>f.id==='3.1');
  if (cue!=='3.2') throw new Error('Проверьте переход из коридоров');
  return {
    release:'Маршруты 1 и 2', edition:3, complete:true,
    routes: [first.routes[0],{
      id:'museum', title:'Через музей', note:'Письмо в финале',
      steps:['00','01','02','3М','4Б','5Б',...common], opening:'00', finals:['11М','11МА']
    }],
    review:{
      ...first.review,
      '9m':{ ...review['9m'], title:'Финал с письмом в шатрах' },
      '9mopen':{ ...review['9mopen'], title:'Финал с письмом без шатров' }
    },
    guide:[...first.guide,
      { ...corridor, id:'3М', hint:'После коридоров идите в музей. При входе нажмите «Дальше».' },
      ...museum, bridge]
  };
}
// These four renders replace only the endings of the current two-route show.
// Leave the original rehearsal and first-route downloads intact on older phones.
function withFinals(plan, endings) {
  const scenes = ['9', '9open', '9m', '9mopen'];
  if (!Array.isArray(endings) || endings.length !== scenes.length ||
      new Set(endings.map(e => e.media.file)).size !== scenes.length)
    throw new Error('Нужны четыре разные записи финала');
  const sources = { ...plan.review };
  const finals = scenes.map(scene => {
    const track = sources[scene];
    const file = endings.find(e => e.id === track.id);
    if (!file || !Number.isFinite(file.tail) || file.tail <= track.tail ||
        file.tail >= file.media.duration || file.media.mime !== 'audio/mpeg' ||
        file.media.peaks.length !== 384 || !/^[a-f0-9]{64}$/.test(file.media.file))
      throw new Error('Проверьте запись финала ' + track.id);
    const { from, until, text, count } = file.prompt;
    if (from < track.prompts.at(-1).until || until > file.tail ||
        until - from !== 8 || !count || !text)
      throw new Error('Проверьте время на объятие ' + track.id);
    delete sources[scene];
    return { ...track, media:file.media, tail:file.tail,
      prompts:[...track.prompts, note(from, until, text, true)] };
  });
  return { ...plan, release:'Два маршрута · паузы и музыка', review:sources, guide:[...plan.guide, ...finals] };
}
const pair = withFinals(pairPlan(require('./work-ingredient-bridge.json')), require('./work-ingredient-finals.json'));
module.exports = { pair, release: 'Репетиция второй части', complete: false, routes, review, guide: [], first };
