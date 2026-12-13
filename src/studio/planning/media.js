// MUVS Content media tools share the original API, upload parts and feedback drafts.
// The host owns routing and authentication. Keep selectors and listeners inside this instance.
import {renderStudio} from './cards';

export function mountContent(root,bridge) {
const controller=new AbortController(), signal=controller.signal;
const $ = (q, base = root) => base.querySelector(q);
const $$ = (q, base = root) => [...base.querySelectorAll(q)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const main = $('[data-content-view]'), modal = $('#modal');
const statusNames = { review: 'На проверке', approved: 'Одобрено', changes: 'Нужны правки' };
const platforms = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', other: 'Другая площадка' };
const fmt = n => n == null ? '—' : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(n);
const date = value => new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const stamp = value => new Date(value).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const clock = value => `${Math.floor((value || 0) / 60)}:${String(Math.floor((value || 0) % 60)).padStart(2, '0')}`;
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const badge = v => `<span class="badge ${esc(v?.status ?? '')}">${esc(statusNames[v?.status] ?? 'Без монтажа')}</span>`;
const archive = v => v?.drive?.verified ? '<span class="archive-ok">В архиве Drive ↗</span>' : '<span class="archive-pending">Ожидает копии в Drive</span>';
let state, activeDetail, activeVersion, renderToken = 0, noticeTimer, uploadBusy = false, pauseUpload = false;
function notify(text) { if(signal.aborted)return; $('#notice').textContent = text; $('#notice').hidden = false; clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { $('#notice').hidden = true; }, 5500); }
function localGet(key) { try { return localStorage.getItem(key); } catch { return null; } }
function localSet(key, value) { try { localStorage.setItem(key, value); } catch { /* Draft storage may be unavailable in private mode. */ } }
async function api(path, options = {}) {
  const response = await fetch(`/content/api${path}`, { credentials: 'same-origin', cache:'no-store', signal, ...options, headers: { ...(options.body && typeof options.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...options.headers } });
  if(response.status===401)window.dispatchEvent(new Event('studio-expired'));
  const body = await response.json().catch(()=>({error:'Нет ответа от сервиса контента'}));
  if (!response.ok) {
    const error = Object.assign(new Error(body.error ?? 'Не удалось выполнить действие'), { status: response.status });
    throw error;
  }
  return body;
}
const post = (path, value) => api(path, { method: 'POST', body: JSON.stringify(value) });
function errorBox(error) { return `<p class="error" role="alert">${esc(error.message)}</p>`; }
async function refresh() { state = await api('/state');bridge.updateMedia(state); }
function markdown(text) {
  return text.split(/\r?\n/).map(line => {
    const match = /^(#{1,3})\s+(.+)$/.exec(line);
    if (match) return `<h${Math.min(match[1].length + 1, 4)}>${esc(match[2])}</h${Math.min(match[1].length + 1, 4)}>`;
    if (/^[-*]\s/.test(line)) return `<p>• ${esc(line.slice(2).replace(/\*\*/g, ''))}</p>`;
    return line.trim() ? `<p>${esc(line.replace(/\*\*/g, ''))}</p>` : '';
  }).join('');
}
function reportView(report, full = false) {
  const summary = report.summary;
  return `${summary ? `<div class="report-summary">${(summary.conclusions ?? []).map(p => `<p>${esc(p)}</p>`).join('')}</div><div class="report-grid">${(summary.facts ?? []).map(f => `<div class="fact"><b>${esc(f.value)}</b><span>${esc(f.label)}</span></div>`).join('')}</div><h3>На следующую запись</h3>${(summary.exercises ?? []).map(p => `<p>${esc(p)}</p>`).join('')}<p class="hint">${esc(summary.limitations)}</p>` : ''}<${full ? 'section' : 'details'} class="prose">${full ? '<h2>Полный разбор</h2>' : '<summary>Полный разбор и метод измерений</summary>'}${markdown(report.markdown)}</${full ? 'section' : 'details'}>`;
}
async function render(restoreTime) {
  const token = ++renderToken, hash = location.hash.slice(1) || 'studio', [view, id] = hash.split(':');
  main.onclick=null;
  bridge.current(null);
  bridge.view(view);
  const valid=()=>!signal.aborted&&token===renderToken;
  try {
    if(['studio','release','track','idea','ideas','shoot','shoots','buffer'].includes(view)){
      await renderStudio({api,main,openDialog,notify,legacy:state,root,bridge,valid});return;
    }
    if (view === 'review' && id) {
      main.innerHTML = '<p class="loading">Открываем ролик…</p>';
      const detail = await api(`/reels/${encodeURIComponent(id)}`); if (token !== renderToken) return;
      const selected = detail.versions.find(v => v.id === activeVersion && activeDetail?.id === detail.id) ?? detail.versions[0];
      bridge.current({...detail,kind:'reel'}); activeDetail = detail; activeVersion = selected?.id; renderReview(detail, selected, restoreTime); return;
    }
    activeDetail = null; activeVersion = null;
    if (view === 'practice') renderPractice(); else if (view === 'analytics') renderAnalytics(); else renderLibrary();
  } catch (e) { if (valid()&&e.status !== 401) { main.innerHTML = `<a class="back" href="#library">К роликам</a><h1>Не удалось открыть</h1>${errorBox(e)}<button id="retry">Повторить</button>`; $('#retry').onclick = () => render(restoreTime); } }
}
function renderLibrary() {
  const reels=state.reels.filter(bridge.includeReel);
  const pending = state.uploads.filter(u => u.state !== 'complete');
  main.innerHTML = `<div class="page-top"><div><h1>Готовые ролики</h1><p>Смотри монтаж, оставляй заметки по времени и забирай финал в телефон.</p></div><span class="muted">${reels.length} ${reels.length === 1 ? 'съёмка' : 'съёмок'}</span></div><div class="library">${reels.map(r => `<article class="reel-card"><a href="#review:${r.id}"><div class="cover">${r.latest?.posterUrl ? `<img src="${esc(r.latest.posterUrl)}" alt="Кадр готового ролика «${esc(r.title)}»" loading="lazy">` : '<span>Монтаж ещё не загружен</span>'}${badge(r.latest)}${r.latest ? `<span class="duration">${clock(r.latest.duration)}</span>` : ''}</div><div class="card-info"><small>${date(r.date)}${r.bpm ? ` · ${fmt(r.bpm)} BPM` : ''}</small><h2>${esc(r.title)}</h2><p class="muted">${esc(r.instruments.join(' · '))}</p><div class="card-bottom">${r.latest ? archive(r.latest) : '<span>Готовим материалы</span>'}<span>Смотреть →</span></div></div></a></article>`).join('')}</div>${!reels.length ? '<section class="empty"><h2>Пока нет связанных роликов</h2><p>Свяжи ролик с идеей или открой все релизы, чтобы увидеть весь архив.</p><button id="first-upload" class="primary">Загрузить готовый ролик</button></section>' : ''}${pending.length ? `<section class="section"><h2>Незавершённые загрузки</h2><ul class="pending-list">${pending.map(u => `<li><p>${esc(u.name)} · ${u.state === 'processing' ? 'Обрабатываем видео' : `${Object.keys(u.parts).length} из ${u.chunks} частей`}</p>${u.error ? `<p class="hint">${esc(u.error)}</p>` : ''}<button data-resume="${u.id}" class="compact">${u.state === 'processing' ? 'Проверить' : 'Продолжить'}</button> <button data-cancel="${u.id}" class="quiet compact danger" ${u.state === 'processing' ? 'disabled' : ''}>Удалить незавершённую загрузку</button></li>`).join('')}</ul></section>` : ''}<div class="section"><div class="inline"><a href="/content/api/export" download>Скачать историю площадки</a><small>${state.backup?.verified ? `Последняя копия истории в Drive: ${stamp(state.backup.verified)}` : 'Копия истории в Drive ещё не создана'}</small></div></div>`;
  $('#first-upload')?.addEventListener('click', () => openUpload());
  $$('.reel-card').forEach((card, index) => { const v = reels[index]?.latest, duration = $('.duration', card); if (v && duration) duration.textContent = `${clock(v.duration)} · v${v.number}`; });
  $$('[data-resume]').forEach(b => b.onclick = () => openUpload(b.dataset.resume));
  $$('[data-cancel]').forEach(b => b.onclick = async () => { try { await api(`/uploads/${b.dataset.cancel}`, { method: 'DELETE' }); await refresh(); renderLibrary(); } catch (e) { notify(e.message); } });
}
function renderReview(r, v, restoreTime) {
  if (!v) { main.innerHTML = `<a href="#library" class="back">← Съёмки</a><h1>${esc(r.title)}</h1><p>Готовый монтаж ещё не загружен.</p><button id="new-version" class="primary">Загрузить готовый ролик</button>`; $('#new-version').onclick = () => openUpload(null, r.id); return; }
  const comments = r.comments.filter(c => c.versionId === v.id), draftKey = `muvs-content-note:${v.id}`;
  main.innerHTML = `<a class="back" href="#library">← Все съёмки</a><div class="review-heading"><div><p class="eyebrow">${date(r.date)}</p><h1>${esc(r.title)}</h1><p>${r.bpm ? `${fmt(r.bpm)} BPM · ` : ''}${esc(r.instruments.join(' · '))} · ${clock(v.duration)}</p></div><label class="field version-select">Версия<select id="version-select">${r.versions.map(version => `<option value="${version.id}" ${version.id === v.id ? 'selected' : ''}>v${version.number}${version.id === r.versions[0].id ? ' · новая' : ''}</option>`).join('')}</select></label></div><div class="review-layout"><div class="media-column"><div class="player-wrap"><video id="player" controls playsinline preload="metadata" poster="${esc(v.posterUrl)}" src="${esc(v.media)}" aria-label="Готовый ролик — версия ${v.number}"></video></div><div class="below-player"><a href="${esc(v.download)}" download>↓ Скачать финал · ${fmt(v.bytes / 1024 ** 2)} МБ</a>${v.drive?.master ? `<a href="${esc(v.drive.master)}" target="_blank" rel="noopener">Открыть в Drive ↗</a>` : ''}</div><p id="media-error" class="error" hidden>Не удалось воспроизвести видео. Обнови страницу или скачай финал.</p><div class="drive-note"><strong>${v.drive?.verified ? 'Проверенная копия в Google Drive' : 'Ожидает копии в Google Drive'}</strong>${v.drive?.verified ? 'Drive — основной архив. Здесь хранится готовая копия для просмотра и скачивания.' : 'Монтаж доступен здесь. Ежедневная обработка перенесёт его в основной архив Drive; пока это единственная загруженная копия.'}</div>${v.drive?.folder || v.drive?.archive ? `<details><summary>Файлы проекта</summary><div class="below-player">${v.drive.folder ? `<a href="${esc(v.drive.folder)}" target="_blank" rel="noopener">Папка финала в Drive ↗</a>` : ''}${v.drive.archive ? `<a href="${esc(v.drive.archive)}" target="_blank" rel="noopener">Редактируемый проект ↗</a>` : ''}</div></details>` : ''}<button id="new-version" class="quiet compact">Загрузить новую версию</button></div><div class="review-panel"><section class="section"><div class="review-status"><div class="inline">${badge(v)}<small>Версия ${v.number} · ${stamp(v.created)}</small></div><p>${v.status === 'approved' ? 'Эта версия одобрена. Решение сохранено в истории.' : v.status === 'changes' ? 'Замечания сохранены. Новая версия будет проверяться отдельно.' : 'Посмотри ролик и оставь замечание или одобри эту версию.'}</p></div><h2>Проверка монтажа</h2><form id="feedback"><label class="field">Заметка к версии ${v.number}<textarea id="note" name="body" maxlength="5000" placeholder="Например: начало чуть сократить…">${esc(localGet(draftKey) ?? '')}</textarea></label><div class="inline"><label class="check"><input id="with-time" type="checkbox" checked>Привязать к кадру</label><button class="time-link" id="capture-time" type="button">${clock(restoreTime)}</button><small>Метка ставится при сохранении</small></div><div id="feedback-error"></div><div class="actions"><button type="submit" name="kind" value="note">Сохранить заметку</button><button type="submit" name="kind" value="changes">Нужны правки</button><button type="submit" name="kind" value="approve" class="primary">Одобрить v${v.number}</button></div><p class="hint">Замечание можно оставить с таймкодом. Одобрение относится только к выбранной версии.</p></form></section><section class="section"><h2>История версии <small>· ${comments.length}</small></h2>${comments.length ? `<ul class="comment-list">${comments.map(c => `<li class="comment"><div class="comment-head"><span>${c.kind === 'approve' ? 'Одобрено' : c.kind === 'changes' ? 'Нужны правки' : 'Заметка'} · ${stamp(c.created)}</span>${c.time !== null ? `<button class="time-link" data-seek="${c.time}">${clock(c.time)} ↗</button>` : ''}</div>${c.body ? `<p>${esc(c.body)}</p>` : ''}</li>`).join('')}</ul>` : '<p class="muted">Пока без замечаний. Все сохранённые решения появятся здесь.</p>'}</section>${r.reports.length ? `<section class="section"><h2>Игра и следующая запись</h2>${reportView(r.reports[0])}<a href="#practice">Все разборы →</a></section>` : ''}${r.description ? `<section class="section"><h2>О монтаже</h2><p>${esc(r.description)}</p></section>` : ''}</div></div>`;
  const player = $('#player');
  if (v.label) $('.review-status').insertAdjacentHTML('beforeend', `<p>${esc(v.label)}</p>`);
  $('.below-player').insertAdjacentHTML('beforebegin', `<form id="seek-form" class="player-tools"><button id="play-toggle" type="button">Смотреть</button><label for="seek-time">К моменту</label><input id="seek-time" aria-label="Время в ролике, минуты и секунды" inputmode="numeric" placeholder="0:00" pattern="[0-9]{1,3}:[0-5][0-9]" required><button class="compact" type="submit">Перейти</button></form>`);
  $('.below-player').innerHTML = `<a href="${esc(v.media)}" download="${r.date}_MUVS_v${v.number}_phone.mp4">↓ Скачать в телефон · ${fmt(v.webBytes / 1024 ** 2)} МБ</a><a href="${esc(v.download)}" download>Полное качество · ${fmt(v.bytes / 1024 ** 2)} МБ</a>${v.drive?.master ? `<a href="${esc(v.drive.master)}" target="_blank" rel="noopener">В Drive ↗</a>` : ''}`;
  $('#play-toggle').onclick = () => { if (player.paused) player.play().catch(() => { $('#media-error').hidden = false; }); else player.pause(); };
  player.addEventListener('play', () => { $('#play-toggle').textContent = 'Пауза'; });
  player.addEventListener('pause', () => { $('#play-toggle').textContent = 'Смотреть'; });
  $('#seek-form').onsubmit = event => { event.preventDefault(); const [minutes, seconds] = $('#seek-time').value.split(':').map(Number), target = minutes * 60 + seconds; if (!Number.isFinite(target) || target > v.duration) return notify(`Время должно быть от 0:00 до ${clock(v.duration)}`); player.currentTime = target; player.focus(); };
  if (restoreTime) player.addEventListener('loadedmetadata', () => { player.currentTime = Math.min(restoreTime, v.duration); }, { once: true });
  player.addEventListener('timeupdate', () => { $('#capture-time').textContent = clock(player.currentTime); });
  player.addEventListener('error', () => { $('#media-error').hidden = false; });
  $('#capture-time').onclick = () => { player.pause(); $('#with-time').checked = true; $('#note').focus(); };
  $('#note').oninput = event => localSet(draftKey, event.target.value);
  $('#version-select').onchange = event => { activeVersion = event.target.value; render(); };
  $('#new-version').onclick = () => openUpload(null, r.id);
  $$('[data-seek]').forEach(b => b.onclick = () => { player.currentTime = Number(b.dataset.seek); player.focus(); player.scrollIntoView({ block: 'center', behavior: 'auto' }); });
  $('#feedback').onsubmit = async event => {
    event.preventDefault(); const kind = event.submitter?.value ?? 'note', body = $('#note').value;
    if (kind !== 'approve' && !body.trim()) { $('#feedback-error').innerHTML = '<p class="error" role="alert">Напиши, что сохранить или поправить.</p>'; $('#note').focus(); return; }
    const time = player.currentTime, playing = !player.paused;
    $$('button', event.target).forEach(b => b.disabled = true);
    try {
      await post(`/versions/${v.id}/feedback`, { kind, body, time: $('#with-time').checked && kind !== 'approve' ? Math.round(time * 100) / 100 : null, revision: v.revision });
      localSet(draftKey, ''); await refresh(); await render(time); notify(kind === 'approve' ? `Версия ${v.number} одобрена` : 'Сохранено в истории версии');
      if (playing) $('#player')?.play().catch(() => {});
    } catch (e) {
      if (e.status === 409) { await refresh(); await render(time); notify(e.message); }
      else if ($('#feedback-error')) { $('#feedback-error').innerHTML = errorBox(e); $$('button', $('#feedback')).forEach(b => b.disabled = false); }
    }
  };
}
function renderPractice() {
  const reports=state.reports.filter(report=>bridge.includeReel({id:report.reelId}));
  main.innerHTML = `<div class="page-top"><div><p class="eyebrow">Разбор исполнения</p><h1>Игра и прогресс</h1><p>Тайминг, устойчивость пульса и конкретные упражнения по каждой записи.</p></div></div><div class="help-box"><h3>${reports.length <= 1 ? 'Первая точка отсчёта' : 'История измерений'}</h3><p>${reports.length <= 1 ? 'Пока есть один проверенный разбор. Следующие сопоставимые записи покажут изменения; график прогресса появится, когда для него будут данные.' : 'Сравниваем одинаковый инструмент, темп, рисунок и метод анализа. Разные упражнения не складываются в общий балл.'}</p><p>Ежедневная проверка новых материалов — в 21:00 по Бали, когда рабочий компьютер и Codex запущены.</p></div>${reports.length ? reports.map(report => `<article class="report-head"><p class="eyebrow">${date(report.date)}${report.bpm ? ` · ${report.bpm} BPM` : ''}</p><h2>${esc(report.reelTitle)}</h2>${reportView(report)}<a href="#review:${report.reelId}">Открыть ролик →</a></article>`).join('') : '<section class="empty"><h2>Разборов пока нет</h2><p>Они появятся после обработки новой игры. Непроверенные оценки здесь не показываются.</p></section>'}`;
}
function rate(o) {
  if (!o || !(o.views > 0) || ['likes', 'comments', 'shares', 'saves'].some(k => o[k] == null)) return null;
  return (o.likes + o.comments + o.shares + o.saves) / o.views * 100;
}
function renderAnalytics() {
  const publications=state.publications.filter(p=>bridge.includeReel(p.reel));
  main.innerHTML = `<div class="page-top"><div><p class="eyebrow">Что откликается людям</p><h1>Публикации и результаты</h1><p>Связывай опубликованный пост с точной версией ролика и сохраняй статистику на выбранную дату.</p></div><button id="add-publication" class="primary" ${state.reels.some(r => r.latest) ? '' : 'disabled'}>Добавить публикацию</button></div><div class="help-box"><h3>Сначала факты, затем выводы</h3><p>Аккаунты пока не подключены. Сейчас статистика вводится вручную; история готова для будущего импорта.</p><p>Сравнивай похожие форматы через одинаковое время после публикации, например через 24 часа и 7 дней. Просмотры, удержание, сохранения и подписки отвечают на разные вопросы.</p></div>${publications.length ? publications.map(p => {
    const o = p.observations[0], engagement = rate(o);
    const age = o ? Math.max(0, (Date.parse(o.measuredAt) - Date.parse(`${p.date}T00:00:00`)) / 86400000) : null;
    return `<article class="publication"><div class="publication-top"><div><p class="eyebrow">${esc(platforms[p.platform])} · ${date(p.date)} · v${p.version.number}</p><h2>${esc(p.reel.title)}</h2><p class="muted">${esc(p.goal || 'Цель пока не указана')}</p><a href="${esc(p.url)}" target="_blank" rel="noopener">Открыть публикацию ↗</a></div><button data-observe="${p.id}">Добавить замер</button></div>${o ? `<div class="metrics"><div class="metric"><strong>${fmt(o.views)}</strong><span>просмотры</span></div><div class="metric"><strong>${fmt(o.reach)}</strong><span>охват</span></div><div class="metric"><strong>${fmt(o.saves)}</strong><span>сохранения</span></div><div class="metric"><strong>${fmt(o.averageWatch)}${o.averageWatch == null ? '' : ' с'}</strong><span>среднее время просмотра</span></div></div><p class="hint">Ручной замер: ${stamp(o.measuredAt)} · около ${fmt(age)} дн. после публикации (дата поста без точного времени).</p><p class="hint">${engagement === null ? 'Для доли взаимодействий нужны просмотры, лайки, комментарии, репосты и сохранения.' : `Взаимодействия / просмотры: ${fmt(engagement)}% · (лайки + комментарии + репосты + сохранения) / просмотры.`} Досмотры: ${o.completion == null ? 'нет данных' : `${fmt(o.completion)}%`}. Изменение подписчиков: ${fmt(o.followers)}.</p><details><summary>История замеров · ${p.observations.length}</summary><div class="table-wrap"><table><thead><tr><th>Когда</th><th>Просмотры</th><th>Охват</th><th>Лайки</th><th>Комментарии</th><th>Репосты</th><th>Сохранения</th><th>Среднее, с</th><th>Досмотры, %</th><th>Подписчики, Δ</th></tr></thead><tbody>${p.observations.map(m => `<tr><td>${stamp(m.measuredAt)}</td>${['views', 'reach', 'likes', 'comments', 'shares', 'saves', 'averageWatch', 'completion', 'followers'].map(k => `<td>${fmt(m[k])}</td>`).join('')}</tr>${m.note ? `<tr><td colspan="10">${esc(m.note)}</td></tr>` : ''}`).join('')}</tbody></table></div></details>` : '<p class="section muted">Статистики ещё нет. Добавь первый замер после публикации.</p>'}${p.context ? `<p class="hint">Контекст: ${esc(p.context)}</p>` : ''}</article>`;
  }).join('') : '<section class="empty"><h2>Публикации ещё не добавлены</h2><p>Когда выложишь ролик, добавь ссылку и цель. Первые замеры станут основой для сравнения — здесь появится реальная история, без придуманных показателей.</p></section>'}<details><summary>Как оценивать результат</summary><div class="prose"><p>Для знакомства с новой аудиторией смотри охват и просмотры. Для интереса к музыке — время просмотра, досмотры и сохранения. Для роста проекта — переходы и изменение подписчиков, если площадка даёт эти данные.</p><p>Укажи цель до сравнения и записывай контекст: формат, начало ролика, длительность, подпись, платное продвижение. Разница в просмотрах сама по себе не доказывает причину успеха. Пустое значение — отсутствие данных, а не ноль.</p></div></details>`;
  $('#add-publication').onclick = openPublication;
  $$('[data-observe]').forEach(b => b.onclick = () => openObservation(b.dataset.observe));
}
function openDialog(title, content) {
  $('#modal-body').innerHTML = `<div class="modal-head"><h2 id="modal-title">${esc(title)}</h2><button type="button" class="close" id="modal-close" aria-label="Закрыть">×</button></div>${content}`;
  $('#modal-close').onclick = () => modal.close(); if (!modal.open) modal.showModal();
}
function bindForm(id, action) {
  $(id).onsubmit = async event => {
    event.preventDefault(); const button = $('button[type=submit]', event.target); button.disabled = true;
    try { await action(Object.fromEntries(new FormData(event.target))); await refresh(); modal.close(); await render(); notify('Сохранено'); }
    catch (e) { $('#form-error').innerHTML = errorBox(e); button.disabled = false; }
  };
}
async function openPublication() {
  try {
    const details = await Promise.all(state.reels.filter(r => r.latest).map(r => api(`/reels/${r.id}`)));
    openDialog('Добавить публикацию', `<form id="publication-form"><label class="field">Ролик и версия<select name="versionId" required>${details.flatMap(r => r.versions.map(v => `<option value="${v.id}">${esc(r.title)} · v${v.number} · ${esc(statusNames[v.status])}</option>`)).join('')}</select></label><div class="form-grid"><label class="field">Площадка<select name="platform">${Object.entries(platforms).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><label class="field">Дата публикации<input type="date" name="date" value="${today()}" required></label></div><label class="field">Ссылка на пост<input type="url" name="url" required placeholder="https://…" maxlength="1000"></label><label class="field">Что хотим проверить<input name="goal" maxlength="300" placeholder="Например: сохраняют ли живой фристайл"></label><label class="field">Формат<input name="format" value="Вертикальный музыкальный ролик" maxlength="100"></label><label class="field">Контекст<textarea name="context" maxlength="2000" placeholder="Хук, подпись, продвижение — что важно для сравнения"></textarea></label><div id="form-error"></div><button class="primary" type="submit">Сохранить публикацию</button></form>`);
    bindForm('#publication-form', value => post('/publications', value));
  } catch (e) { notify(e.message); }
}
function openObservation(id) {
  const fields = { views: 'Просмотры', reach: 'Охват', likes: 'Лайки', comments: 'Комментарии', shares: 'Репосты', saves: 'Сохранения', averageWatch: 'Среднее время, секунды', completion: 'Досмотры, %', followers: 'Подписчики, изменение' };
  openDialog('Новый замер статистики', `<p class="hint">Заполни доступные показатели. Пустое поле означает «нет данных». Старые замеры сохраняются.</p><form id="observation-form"><label class="field">Когда снята статистика<input type="datetime-local" name="measuredAt" value="${new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)}" required></label><div class="form-grid">${Object.entries(fields).map(([key, label]) => `<label class="field">${label}<input type="number" name="${key}" ${key !== 'followers' ? 'min="0"' : ''} ${key === 'completion' ? 'max="100"' : ''} step="${['averageWatch', 'completion'].includes(key) ? '.1' : '1'}" inputmode="${['averageWatch', 'completion'].includes(key) ? 'decimal' : 'numeric'}" placeholder="Нет данных"></label>`).join('')}</div><label class="field">Примечание<textarea name="note" maxlength="2000" placeholder="Например: органический охват, без продвижения"></textarea></label><div id="form-error"></div><button type="submit" class="primary">Сохранить замер</button></form>`);
  bindForm('#observation-form', value => post(`/publications/${id}/observations`, { ...value, measuredAt: new Date(value.measuredAt).toISOString() }));
}
const hashBuffer = async buffer => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))].map(n => n.toString(16).padStart(2, '0')).join('');
async function fingerprint(file) {
  const first = await file.slice(0, 65536).arrayBuffer(), last = await file.slice(Math.max(0, file.size - 65536)).arrayBuffer();
  const meta = new TextEncoder().encode(`${file.name}:${file.size}:${file.lastModified}:`), result = new Uint8Array(meta.length + first.byteLength + last.byteLength);
  result.set(meta); result.set(new Uint8Array(first), meta.length); result.set(new Uint8Array(last), meta.length + first.byteLength); return hashBuffer(result);
}
function setUploadMessage(text, value, total, error = false) {
  const box = $('#upload-progress'); if (!box) return;
  box.innerHTML = `<div class="upload-state"><p class="${error ? 'error' : ''}">${esc(text)}</p>${total ? `<progress value="${value}" max="${total}" aria-label="Ход загрузки"></progress><small>${fmt(value / 1024 ** 2)} из ${fmt(total / 1024 ** 2)} МБ</small>` : ''}</div>`;
}
async function openUpload(uploadId = null, reelId = null) {
  if (uploadBusy) { notify('Загрузка продолжается. Дождись завершения или нажми «Приостановить».'); return; }
  let resume = uploadId ? state.uploads.find(u => u.id === uploadId) : null;
  if (resume?.state === 'processing') { await refresh(); resume = state.uploads.find(u => u.id === uploadId); if (resume?.state === 'complete') { notify('Ролик обработан'); await render(); return; } }
  openDialog(resume ? 'Продолжить загрузку' : 'Загрузить готовый ролик', `<p class="hint">Только готовые монтажи, до 5 ГБ. Исходники камеры и диктофона остаются в Drive. Копию финала в основной архив переносит ежедневная обработка.</p><form id="upload-form"><label class="field">Съёмка<select name="reelId" id="upload-reel" ${resume ? 'disabled' : ''}>${state.reels.map(r => `<option value="${r.id}" ${(resume?.reelId ?? reelId) === r.id ? 'selected' : ''}>${esc(r.title)} · ${date(r.date)}</option>`).join('')}<option value="new" ${!state.reels.length ? 'selected' : ''}>+ Новая съёмка</option></select></label><div id="new-shoot" ${state.reels.length ? 'hidden' : ''}><label class="field">Название<input name="title" maxlength="160" placeholder="Название съёмки"></label><div class="form-grid"><label class="field">Дата съёмки<input type="date" name="date" value="${today()}"></label><label class="field">Темп, BPM<input type="number" name="bpm" min="20" max="400" placeholder="Если известен"></label></div><label class="field">Инструменты<input name="instruments" maxlength="300" placeholder="Джембе, флейта…"></label></div>${resume ? `<p>Файл: <strong>${esc(resume.name)}</strong></p><p class="hint">Выбери тот же файл. Уже принятые части сохранятся.</p>` : ''}<label class="field">Готовый видеофайл<input id="upload-file" type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm" ${resume?.state === 'processing' ? 'disabled' : 'required'}></label><label class="check"><input type="checkbox" id="processed" required ${resume ? 'checked' : ''}>Это собранный готовый ролик, не сырой материал</label><div id="upload-progress"></div><div id="form-error"></div><div class="actions"><button type="submit" class="primary" id="upload-start" ${resume?.state === 'processing' ? 'disabled' : ''}>${resume ? 'Продолжить' : 'Загрузить ролик'}</button><button type="button" id="upload-pause" hidden>Приостановить</button></div><p class="hint">Держи страницу открытой во время загрузки. После паузы или перезапуска выбери тот же файл — загрузка продолжится.</p></form>`);
  $('#upload-reel').onchange = event => { $('#new-shoot').hidden = event.target.value !== 'new'; };
  if (resume?.state === 'processing') { setUploadMessage('Обрабатываем видео. Можно закрыть окно и проверить позже.'); pollUpload(resume.id).catch(e => setUploadMessage(e.message, 0, 0, true)); }
  $('#upload-pause').onclick = () => { pauseUpload = true; $('#upload-pause').disabled = true; setUploadMessage('Приостанавливаем после текущей части…'); };
  $('#upload-form').onsubmit = async event => {
    event.preventDefault(); const file = $('#upload-file').files[0]; if (!file || !$('#processed').checked) return;
    const form = new FormData(event.target); uploadBusy = true;bridge.lock(true); pauseUpload = false; $('#upload-start').disabled = true; $('#upload-pause').hidden = false; $('#upload-pause').disabled = false;
    try {
      setUploadMessage('Проверяем выбранный файл…');
      const fp = await fingerprint(file);
      if (resume && (fp !== resume.fingerprint || file.size !== resume.bytes)) throw new Error('Это другой файл. Выбери тот, с которого началась загрузка, или удали незавершённую загрузку.');
      if (!resume) {
        let selectedReel = form.get('reelId');
        if (selectedReel === 'new') selectedReel = (await post('/reels', { title: form.get('title'), date: form.get('date'), bpm: form.get('bpm'), instruments: form.get('instruments').split(',').map(s => s.trim()).filter(Boolean) })).id;
        resume = await post('/uploads', { reelId: selectedReel, name: file.name, bytes: file.size, fingerprint: fp, processed: true });
      } else resume = await api(`/uploads/${resume.id}`);
      let done = 0;
      for (let n = 0; n < resume.chunks; n++) {
        if (pauseUpload) break;
        const bytes = await file.slice(n * resume.chunkSize, Math.min(file.size, (n + 1) * resume.chunkSize)).arrayBuffer(), sha = await hashBuffer(bytes);
        if (resume.parts[n] && resume.parts[n] !== sha) throw new Error('Содержимое файла изменилось. Начни отдельную загрузку готовой версии.');
        if (!resume.parts[n]) resume = await api(`/uploads/${resume.id}/chunks/${n}`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'X-Content-Sha256': sha }, body: bytes });
        done += bytes.byteLength; setUploadMessage('Загружаем и проверяем части файла…', done, file.size);
      }
      if (pauseUpload) { setUploadMessage('Загрузка приостановлена. Выбери этот же файл, чтобы продолжить.', done, file.size); await refresh(); return; }
      await post(`/uploads/${resume.id}/finish`, {}); setUploadMessage('Файл принят. Готовим просмотр и обложку…', file.size, file.size); await pollUpload(resume.id);
    } catch (e) { setUploadMessage(e.message, 0, 0, true); }
    finally { uploadBusy = false;bridge.lock(false); if ($('#upload-start')) $('#upload-start').disabled = false; if ($('#upload-pause')) $('#upload-pause').hidden = true; await refresh().catch(() => {}); }
  };
}
async function pollUpload(id) {
  for (let n = 0; n < 1800; n++) {
    const value = await api(`/uploads/${id}`);
    if (value.state === 'complete') {
      setUploadMessage('Готово. Копия в Drive пока ожидает архивации.'); await refresh(); notify('Готовый ролик загружен'); modal.close(); activeVersion = value.versionId; location.hash = `review:${value.reelId}`; await render(); return;
    }
    if (value.state === 'failed') throw new Error(value.error ?? 'Не удалось обработать видео. Попробуй снова.');
    await new Promise(r => setTimeout(r, 2500));
    if (!modal.open && !uploadBusy) return;
  }
  setUploadMessage('Обработка ещё идёт. Проверь её из списка загрузок позже.');
}
state=bridge.media();
const change=()=>{render();};
window.addEventListener('hashchange',change,{signal});
window.addEventListener('offline',()=>notify('Связь пропала. Черновики сохранены на устройстве.'),{signal});
window.addEventListener('beforeunload',event=>{if(uploadBusy){event.preventDefault();event.returnValue='';}},{signal});
render();
return {
    upload:()=>openUpload(),
    redraw:change,
    dispose(){
        ++renderToken;controller.abort();clearTimeout(noticeTimer);
        main.onclick=null;modal.close();
        main.querySelectorAll('audio,video').forEach(el=>el.pause());
    }
};
}
