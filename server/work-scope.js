'use strict';
// The producer's confirmed selection. All edits and source takes remain in the studio.
const main = ['6', '7', '7b', '8', '9', 'letter'];
const early = ['01', '02', '03', '03b', '04', '05'];
function available(p) {
  if (!p.plan || p.slug !== 'secret-ingredient') return false;
  const seen = new Set(p.tracks.map((t) => t.scene));
  return main.concat(early).every((k) => seen.has(k));
}
function active(p) {
  return p.focus === '6-9' && available(p);
}
function archived(p) {
  if (!active(p)) return new Set();
  return new Set(p.tracks.filter((t) => early.includes(t.scene)).map((t) => t.series));
}
function update(p, b, good) {
  good(available(p) && typeof b.focus === 'boolean');
  if (b.focus) {
    if (!active(p)) p.focusBefore = { description: p.description };
    p.focus = '6-9';
    const excluded = archived(p);
    for (const t of p.tracks) if (excluded.has(t.series)) t.shared = false;
    p.description =
      'Сцены 6–9 · Сухой голос. 07Б — возвращение с миссии. 09Б — письмо в шатре для альтернативного маршрута. Обе вставки идут отдельно.';
  } else if (active(p)) {
    p.description = p.focusBefore?.description || p.description;
    delete p.focusBefore;
    delete p.focus;
  }
}
function selection(p) {
  const archive = archived(p);
  if (!archive.size) return p;
  const tracks = p.tracks.filter((t) => !archive.has(t.series));
  const ids = new Set(tracks.map((t) => t.id));
  const taskText = [
    'Один раз прослушать 06–09, 07Б и 09Б. На ходу ставить метки. Полный проход занимает около 20 минут.',
    '06–07 · Проверить начало «полуподвальные», вставку о какао-бобах и правило до 14 лет. 07Б идёт отдельным файлом.',
    '08–09 · Проверить имя в анекдоте и переход к рассказчику. Письмо в шатре 09Б идёт отдельно.',
    'Обработать голос в новой копии Live. Сверить тихие окончания после гейта и отдельно проверить рассказчика.',
    'Сверить 4 основных WAV и 2 вставки для ведущего. Не добавлять музыку и длинное ожидание заданий.',
    'Проверить итоговые версии и видимость перед передачей заказчику.',
  ];
  const tasks = p.tasks.flatMap((t, i) =>
    i === 6 || i === 7 ? [] : [taskText[i] ? { ...t, text: taskText[i] } : t],
  );
  return {
    ...p,
    archiveCount: archive.size,
    tracks,
    comments: p.comments.filter((c) => ids.has(c.track)),
    questions: (p.questions || []).filter((q) => ids.has(q.track)),
    tasks,
  };
}
module.exports = { available, active, archived, update, selection };
