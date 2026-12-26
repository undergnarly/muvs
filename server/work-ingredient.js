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
// Only the two-route show gets the retimed 05/09 and the guide's action line.
// Each insert has its own clock. A prompt never starts a recording by itself.
const walkNotes = (id, base = []) => {
  const plus = (...items) => [...base, ...items].sort((a, b) => a.from - b.from);
  switch (id) {
    case '00': return [note(0, 905.69, 'Раздайте наушники. Когда все слышат музыку, нажмите «Дальше».')];
    case '01': return plus(
      note(0, 107, 'Соберите гостей в зале. Проверьте, что каждый слышит голос.'),
      note(138, 337, 'Подготовьте каждому гостю плитку и две конфеты.'),
      note(389.2, 445, 'Дайте время попробовать конфету. Плитка остаётся закрытой.'),
      note(486.6, 491.6, 'Сейчас прозвучит напоминание об одежде.'));
    case '02': return [
      ...base.filter(x => x.from !== 300),
      note(0, 12, 'Соберите группу на пороге.'),
      note(57.4, 300, 'У парапета покажите набережную и фасад фабрики.'),
      note(300, 340.95, 'Подготовьте ароматическую свечу. Передайте её после слов «на шесть километров».'),
      note(340.95, 351, 'Передайте свечу по кругу, чтобы гости почувствовали аромат.', true),
      note(387.5, 436.95, 'Оставайтесь у воды. Дальше прозвучит история о сюрпризах в коробках.'),
      note(476.45, 549.6, 'Дождитесь приглашения зайти внутрь.'),
    ].sort((a, b) => a.from - b.from);
    case '3.1': case '3М': return plus(
      note(0, 72, 'Покажите плакат «А ну-ка, отними!».'),
      note(215, 255, 'Дайте напарникам показать друг другу обёртки.'),
      note(273.6, 285.6, id === '3.1' ? 'Идите к стеклянному переходу. Там понадобится реплика 3.2.' : 'После коридоров ведите гостей к входу в музей.'));
    case '3.2': return [note(0, 28.3, 'Покажите двор из окон перехода. Ведите группу к Бюро.'),
      note(28.3, 34.79, 'Подготовьте бахилы у двери Бюро.')];
    case '4.1': return plus(note(0, 22, 'Раздайте бахилы. Группа пока остаётся у двери.'),
      note(22, 37.45, 'Пока гости надевают бахилы, пройдите вперёд со шкатулкой.'),
      note(81.7, 88.25, 'Вернитесь к двери и пригласите гостей войти.'));
    case '4.2': return [note(0, 19.64, 'Раздайте бахилы у двери. Шкатулка уже на месте.'),
      note(19.64, 50.07, 'Когда все наденут бахилы, входите вместе. В холле нажмите «Дальше».')];
    case '4.3': return plus(note(0, 36.35, 'Соберите гостей в холле. Сейф пока не открывайте.'),
      note(51.7, 146, 'Оставайтесь в холле. Дальше понадобится сейф.'),
      note(174, 191.8, 'Предложите гостям подойти к шкатулке.'),
      note(285, 333, 'Подготовьте открытки для каждого гостя.'),
      note(381.1, 482.6, 'Подведите гостей с открытками к окну.'),
      note(671.25, 852, 'Закончили писать? Нажмите «Заседание окончено».'));
    case '4.4': return [note(0, 14.95, 'Пусть гости заберут открытки и снимут бахилы на выходе.'),
      note(14.95, 25.93, 'Возьмите камеру и пройдите вперёд к лестнице.')];
    case '4.5': return [
      note(0, 23.8, 'Спуститесь впереди группы. Приготовьтесь снимать снизу вверх.'),
      note(23.8, 46.7, 'Возьмите группу в кадр и дождитесь счёта «три».'),
      note(46.7, 51.7, 'Снимите группу снизу вверх.', true),
      note(51.7, 71.6, 'Ведите гостей вниз к выходу.'),
      ...base.filter(x => x.from >= 71.6),
    ];
    case '05': return [note(0, 40, 'Проведите группу через двор к старому шоколадному цеху.'),
      note(40, 75.9, 'На проходку есть ещё время. Соберите группу у стены цеха.'),
      note(75.9, 80, 'У стены цеха нажмите «Дальше».')];
    case '06': return plus(note(0, 110.895, 'У стены цеха покажите низкие окна у самой земли.'),
      note(118.895, 133.54, 'Дождитесь слов «Пойдём к реке».'));
    case '07': return [note(0, 51.3, 'По пути покажите гостям граффити и галереи.'),
      note(51.3, 156.29, 'Выходите из дворов на набережную. Ведите группу к ёлке.'),
      note(156.29, 171.28, 'Соберите всех у ёлки и нажмите «Дальше».')];
    case '08': return plus(note(0, 10, 'Подойдите к ёлке.'),
      note(30.66, 213.097, 'Пусть гости останутся в полукруге и возьмутся за руки.'),
      note(246.472, 289.125, 'Дождитесь слов «За напарника держись!».'));
    case '09': return [
      note(0, 123.22, 'Соберите группу у моста. Дальше гости будут отбивать ритм.'),
      ...base.slice(0, 3),
      note(147.845, 174.12, 'Дождитесь следующей догадки.'),
      note(182.94, 195.67, 'Приготовьте камеру для общего фото.'),
      note(195.67, 200.67, 'Встаньте так, чтобы в кадр попал фасад фабрики.', true),
      note(200.67, 211.96, 'Соберите группу в кадре на фоне фабрики.'),
      note(211.96, 225.992, 'Пусть пары покажут плитки «Алёнки». Проверьте кадр.'),
      note(225.992, 231.402, 'Дождитесь «Чик!».'),
      note(231.402, 239.402, 'Сделайте общее фото.', true),
      note(239.402, 279.52, 'Гости убирают плитку и достают вторую конфету.'),
      note(279.52, 313.202, 'Участники до 14 лет идут на задание только с напарником.'),
      note(313.202, 323.442, 'Проверьте, что у каждого ребёнка есть напарник.', true),
      note(323.442, 338.142, 'Дождитесь команды «Поехали! Время пошло!».'),
      note(338.142, 518.142, 'Миссия идёт. Когда все вернутся, нажмите «Возвращение с миссии».', true),
      note(518.142, 698.142, 'Запасные 3 минуты. Группа вернулась? Включите 09.1. Если пропустили задание — «Дальше».', true),
    ].sort((a, b) => a.from - b.from);
    case '09.1': return [note(0, 10.45, 'Соберите всех вместе. После реплики можно запускать паровозик.')];
    case '10': return plus(note(0, 19.21, 'Освободите место для паровозика.'),
      note(42.835, 49.013, 'Встаньте впереди группы и дождитесь гудков.'),
      note(125.105, 217.28, 'Остановитесь вместе с группой. Дождитесь конца анекдота.'),
      note(217.28, 398.318, 'У двери нажмите «Заходим внутрь».'));
    case '10.1': return [note(0, 12.43, 'Ведите гостей в зал. Дайте всем время раздеться.')];
    case '4Б': return plus(note(465.25, 647.62, 'Когда откроете шкатулку, нажмите «Нашли?!».'));
    case '5Б': return plus(note(110.7, 141.74, 'Соберите всех у стены старого цеха. Нажмите «Дальше».'));
    default: return base;
  }
};

function withWalk(plan, clips) {
  const review = { ...plan.review };
  const courtyard = review['4b'];
  const show = [...plan.guide, courtyard];
  delete review['4b'];
  if (clips.length !== 2 || clips[0].id !== '05' || clips[1].id !== '09' ||
      clips[0].media.duration !== 80 || clips[1].media.duration !== 698.142 ||
      clips[0].tail !== 7.05 || clips[1].tail !== 338.15 ||
      !clips.every(x => x.media.mime === 'audio/mpeg' && x.media.peaks.length === 384 &&
        /^[a-f0-9]{64}$/.test(x.media.file) && show.some(f => f.id === x.id)))
    throw new Error('Проверьте новые записи 05 и 09');
  const update = track => {
    const change = clips.find(c => c.id === track.id);
    const prompts = walkNotes(track.id, track.prompts);
    return { ...track, ...change, ...(prompts.length ? { prompts } : {}) };
  };
  return { ...plan, release:'Два маршрута · проходка и миссия',
    review:Object.fromEntries(Object.entries(review).map(([k, v]) => [k, update(v)])),
    guide:show.map(update) };
}
const endings = withFinals(pairPlan(require('./work-ingredient-bridge.json')), require('./work-ingredient-finals.json'));
const pair = withWalk(endings, require('./work-ingredient-walk.json'));
module.exports = { pair, release: 'Репетиция второй части', complete: false, routes, review, guide: [], first };
