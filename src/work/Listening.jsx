import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Play,
  Pause,
  ArrowLeft,
  ChevronDown,
  Scissors,
  Mic,
  AudioLines,
  Volume2,
  Undo2,
  Download,
  Check,
  CheckCheck,
  X,
  MessageSquare,
  RotateCcw,
  Headphones,
} from 'lucide-react';
import './listening.css';
import { currentVersions, listeningPass, routeFor, startAtScene } from './playlist';
import { currentBrief } from './OwnerBrief';
const keys = [
  ['small', 'Пауза чуть', '+0,3 с'],
  ['more', 'Пауза больше', '+0,8 с'],
  ['less', 'Сократить паузу', '−0,35 с'],
  ['take', 'Другой дубль', 'Дикция', Mic],
  ['cut', 'Вырезать', 'Лишнее', Scissors],
  ['noise', 'Шум', 'Звук', AudioLines],
];
const pad = (n) => String(n).padStart(2, '0');
const format = (n, ten = false) => {
  const ticks = Math.floor(Math.max(n || 0, 0) * 10 + 0.00001);
  return (
    pad(Math.floor(ticks / 600)) + ':' + pad(Math.floor(ticks / 10) % 60) + (ten ? ',' + (ticks % 10) : '')
  );
};
function read(k) {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null');
  } catch {
    return null;
  }
}
function write(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}
const makeId = () => crypto.randomUUID();
function preview(base, queue, museum) {
  const m = new Map((base.marks || []).map((a) => [a.id, a]));
  let finished = (museum ? base.museum : base)?.finished;
  for (const op of queue) {
    if (op.op === 'add' && !m.has(op.id)) {
      m.set(op.id, {
        ...op,
        start: Math.max(op.at - 5, 0),
        label:
          op.kind === 'note'
            ? 'Комментарий'
            : op.kind === 'level'
              ? 'Громкость'
              : keys.find((a) => a[0] === op.kind)?.[1],
        note: op.value || '',
        local: true,
      });
      if ((op.route === 'museum') === museum) finished = null;
    } else if (op.op === 'finish' && (op.route === 'museum') === museum) finished = true;
    else if (m.has(op.id)) {
      const x = m.get(op.id);
      if (op.op === 'note') m.set(op.id, { ...x, note: op.value });
      else if (op.op === 'cancel' || op.op === 'restore')
        m.set(op.id, { ...x, cancelled: op.op === 'cancel' });
    }
  }
  return { marks: [...m.values()].filter((a) => !a.cancelled && !a.applied), finished };
}
export default function Listening({ p, api, back, reviewer = false, author = '' }) {
  const endpoint = api + '/listen',
    store = (reviewer ? 'muvs.review.listen.' : 'muvs.listen.') + p.slug + '.',
    [pass] = useState(() =>
      listeningPass(p.slug, currentVersions(p.tracks), new URLSearchParams(location.search).get('route')),
    ),
    { tracks } = pass,
    museum = pass.id === 'museum',
    positionKey = store + (museum ? 'position.museum' : 'position');
  const updated = useMemo(() => {
    const current = listeningPass(p.slug, currentVersions(p.tracks), pass.id);
    const latest = current.tracks;
    return current.id !== pass.id || latest.length !== tracks.length || latest.some(
      (t, i) => t.id !== tracks[i]?.id || !!t.manualOnly !== !!tracks[i]?.manualOnly,
    );
  }, [p.tracks, p.slug, pass.id, tracks]);
  const [seed] = useState(() => {
    const start = startAtScene(pass, new URLSearchParams(location.search).get('from'));
    if (start) return start;
    const remote = (museum ? p.listen?.museum : p.listen)?.cursor,
      local = read(positionKey);
    const point = (local?.when || 0) > (remote?.when || 0) ? local : remote;
    if (!point) return point;
    let id = point.track;
    for (let i = 0; i < p.tracks.length; i++) {
      const next = p.tracks.find((x) => x.alignedTo === id);
      if (!next) break;
      id = next.id;
    }
    return { ...point, track: id };
  });
  const [idx, setIdx] = useState(() =>
      tracks.some((t) => t.id === seed?.track && !t.manualOnly)
        ? tracks.findIndex((t) => t.id === seed.track)
        : routeFor(tracks, 0).first,
    ),
    track = tracks[idx] || tracks[0];
  const [at, setAt] = useState(() => (seed?.track === track?.id && seed.at < track.duration ? seed.at : 0)),
    [playing, playingNow] = useState(false),
    [busy, setBusy] = useState(false),
    [rate, setRate] = useState(() => Number(read(store + 'rate')) || 1),
    [error, say] = useState(''),
    [synced, status] = useState(''),
    [active, activate] = useState(''),
    [lastUndo, undone] = useState(''),
    [draft, setDraft] = useState(null),
    [edit, editNote] = useState(''),
    [text, setText] = useState(''),
    [menu, setMenu] = useState(false),
    [end, ended] = useState(false),
    [showNotes, setNotes] = useState(location.hash === '#lp-notes');
  const audio = useRef(null),
    intent = useRef({ idx, at }),
    navigation = useRef({ idx, prev: null }),
    target = useRef(at),
    timer = useRef(),
    queue = useRef(null),
    sending = useRef(false),
    isolate = useRef(false),
    lastPost = useRef(0),
    nav = useRef(null);
  if (!queue.current) queue.current = read(store + 'queue') || [];
  const [held, hold] = useState(() => read(store + 'unsent') || []);
  const unsent = useRef(held);
  const [remote, setRemote] = useState({ rev: p.rev, listen: p.listen || { marks: [] } }),
    [edits, project] = useState(() => queue.current.slice());
  const live = useMemo(
    () => (remote.rev >= p.rev ? remote.listen : p.listen || { marks: [] }),
    [remote, p.listen, p.rev],
  );
  const { marks, finished } = useMemo(() => preview(live, edits, museum), [live, edits, museum]);
  const archived = live.marks?.filter((m) => !m.cancelled && m.applied) || [];
  const last = marks.at(-1),
    timeNow = () => Math.max(0, Math.min(audio.current?.currentTime ?? at, track.duration));
  const { total, prior, manual, next, first } = routeFor(tracks, idx);
  const save = useCallback(async () => {
    if (sending.current || !queue.current.length) return;
    sending.current = true;
    let ok = false;
    const ops = queue.current.slice(0, isolate.current ? 1 : 20);
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reviewer ? { ops, author: author.trim().slice(0, 60) || 'Слушатель' } : { ops }),
        keepalive: true,
      });
      // A stale marker on a withdrawn version must not block later feedback.
      // Preserve it locally and keep the rest of the queue flowing.
      if ([400, 404, 409, 413].includes(r.status)) {
        if (ops.length > 1) {
          isolate.current = true;
          ok = true;
          return;
        }
        if (ops[0].op !== 'position') {
          const next = [...unsent.current, ops[0]];
          if (!write(store + 'unsent', next)) throw new Error(String(r.status));
          unsent.current = next;
          hold(next);
        }
        queue.current = queue.current.filter((x) => x.request !== ops[0].request);
        write(store + 'queue', queue.current);
        project(queue.current.slice());
        isolate.current = !!queue.current.length;
        status('');
        ok = true;
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      if (ops.length === queue.current.length) isolate.current = false;
      const data = await r.json();
      setRemote((before) => (data.rev >= before.rev ? data : before));
      const sent = new Set(ops.map((o) => o.request));
      queue.current = queue.current.filter((o) => !sent.has(o.request));
      write(store + 'queue', queue.current);
      project(queue.current.slice());
      status('');
      ok = true;
    } catch (e) {
      status(
        e.message === '401'
          ? 'Войди заново для синхронизации'
          : e.message === '403'
            ? 'Откройте ссылку ещё раз'
            : ['400', '404', '409', '413'].includes(e.message)
              ? 'Есть несохранённые метки'
              : 'Нет связи · повторяю отправку',
      );
    } finally {
      sending.current = false;
      if (ok && queue.current.length) queueMicrotask(save);
    }
  }, [endpoint, store, reviewer, author]);
  function post(action) {
    // Review playback is local. Finishing a pass never approves an audio file.
    if (reviewer && (action.op === 'position' || action.op === 'finish')) {
      write(positionKey, { track: action.track, at: action.at, when: Date.now() });
      return;
    }
    const op = { ...action, ...(museum ? { route: 'museum' } : {}), request: makeId(), when: Date.now() };
    if (op.op === 'position' && queue.current.at(-1)?.op === 'position' &&
        op.route === queue.current.at(-1).route && !sending.current)
      queue.current.pop();
    queue.current.push(op);
    if (!write(store + 'queue', queue.current)) status('Браузер не сохраняет офлайн');
    project(queue.current.slice());
    save();
  }
  const sync = useRef(null);
  const moving = useRef(false);
  sync.current = (force = false) => {
    const el = audio.current;
    if (!moving.current || !el || !el.getAttribute('src')) return;
    if (el.paused && force) moving.current = false;
    const k = navigation.current.idx,
      t = tracks[k];
    if (!t || t.manualOnly || el.getAttribute('src') !== api + '/audio/' + t.id || el.readyState < 1) return;
    const position = { track: t.id, at: Math.min(t.duration, el.currentTime || 0), when: Date.now() };
    write(positionKey, position);
    if (force || position.when - lastPost.current > 12000) {
      lastPost.current = position.when;
      post({ op: 'position', track: t.id, at: position.at });
    }
  };
  useEffect(() => {
    save();
    const every = setInterval(() => {
      save();
      if (audio.current && !audio.current.paused) sync.current();
    }, 3500);
    const hide = () => {
      if (document.hidden) sync.current(true);
      else save();
    };
    const leave = () => sync.current(true);
    window.addEventListener('online', save);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', leave);
    return () => {
      clearInterval(every);
      clearTimeout(timer.current);
      window.removeEventListener('online', save);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', leave);
    };
  }, [save]);
  const src = api + '/audio/' + track.id;
  useEffect(() => {
    const a = audio.current;
    if (a && a.getAttribute('src') !== src) {
      a.src = src;
      if (intent.current.at) a.currentTime = intent.current.at;
      a.playbackRate = rate;
    }
  }, [src, rate]);
  function play() {
    const a = audio.current;
    say('');
    ended(false);
    a.playbackRate = rate;
    a.play().catch((e) => {
      if (e.name !== 'AbortError') {
        say('Нажми ▶ для продолжения. Если звук не запускается, проверь соединение.');
        setBusy(false);
      }
    });
  }
  function jump(k, pos = 0, autoplay = true, continuation = false) {
    const a = audio.current,
      t = tracks[k];
    if (!t || !a) return;
    const start = Math.min(t.duration, Math.max(0, pos));
    const url = api + '/audio/' + t.id;
    navigation.current = { idx: k, prev: continuation ? track.id : null };
    intent.current = { idx: k, at: start };
    target.current = start;
    if (!autoplay) a.pause();
    if (a.getAttribute('src') !== url) {
      a.src = url;
      a.playbackRate = rate;
    }
    a.currentTime = start;
    setAt(start);
    setIdx(k);
    ended(false);
    say('');
    setMenu(false);
    if (!t.manualOnly) write(positionKey, { track: t.id, at: start, when: Date.now() });
    if (autoplay) play();
    else if (!t.manualOnly) post({ op: 'position', track: t.id, at: start });
  }
  function seek(pos) {
    const a = audio.current;
    if (a) {
      moving.current = true;
      const v = Math.min(track.duration, Math.max(0, pos));
      a.currentTime = v;
      setAt(v);
      target.current = v;
      intent.current = { idx, at: v };
      ended(false);
      if (v >= 5) navigation.current.prev = null;
    }
  }
  function toggle() {
    const a = audio.current;
    if (end) {
      jump(manual ? idx : first);
      return;
    }
    if (a.paused) play();
    else a.pause();
  }
  function markHere(kind) {
    const trackAt = tracks[navigation.current.idx],
      a = audio.current;
    if (!a || a.getAttribute('src') !== api + '/audio/' + trackAt.id) return;
    const id = makeId(),
      pos = Math.min(trackAt.duration, Math.max(0, a.currentTime || 0));
    return {
      op: 'add',
      id,
      kind,
      track: trackAt.id,
      title: trackAt.title,
      at: Math.round(pos * 1000) / 1000,
      prev: pos < 5 ? navigation.current.prev : null,
    };
  }
  function record(m) {
    if (!m) return;
    post(m);
    undone('');
    activate(m.kind);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => activate(''), 450);
  }
  function add(kind) {
    if (draft) return;
    const mark = markHere(kind);
    if (!mark) return;
    if (kind !== 'note') {
      record(mark);
      return;
    }
    const resume = !audio.current.paused;
    audio.current.pause();
    setDraft({ mark, resume, value: '' });
  }
  function closeDraft(commit) {
    if (!draft) return;
    if (commit) {
      const value = draft.value.trim();
      if (!value) return;
      record({ ...draft.mark, value });
    }
    setDraft(null);
    if (draft.resume) play();
  }
  function remove(id) {
    if (!id) return;
    post({ op: 'cancel', id });
    undone(id);
    if (edit === id) editNote('');
  }
  function restore() {
    if (lastUndo) post({ op: 'restore', id: lastUndo });
    undone('');
  }
  function finish() {
    audio.current.pause();
    if (!manual) post({ op: 'finish', track: track.id, at: timeNow() });
    ended(true);
  }
  const hot = useRef(null);
  hot.current = (e) => {
    if (draft) {
      if (e.key === 'Escape') closeDraft(false);
      return;
    }
    if (
      e.repeat ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.target?.closest?.('input,textarea,select,[contenteditable=true]')
    )
      return;
    const c = Number(e.key) - 1;
    if (c === 6 || c === 7) {
      e.preventDefault();
      add(c === 6 ? 'level' : 'note');
    } else if (keys[c]) {
      e.preventDefault();
      add(keys[c][0]);
    } else if (e.code === 'Space') {
      e.preventDefault();
      toggle();
    } else if (e.key === 'Backspace' && last) {
      e.preventDefault();
      remove(last.id);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      seek(timeNow() + (e.key === 'ArrowLeft' ? -5 : 5));
    }
  };
  useEffect(() => {
    const f = (e) => hot.current(e);
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
  function replay(m) {
    const k = tracks.findIndex((t) => t.id === m.track || t.alignedTo === m.track);
    if (k < 0) return;
    const j = m.prev?.track ? tracks.findIndex((t) => t.id === m.prev.track) : -1;
    if (j >= 0 && routeFor(tracks, j).next === k && k >= 0) jump(j, m.prev.start);
    else jump(k, m.start);
    nav.current?.scrollIntoView({ block: 'start' });
  }
  const dirty = edits.some((x) => x.op !== 'position'),
    msg = synced || (dirty ? 'Сохраняю…' : held.length ? 'Не отправлено · ' + held.length : 'Сохранено');
  const titleOf = (m) => tracks.find((t) => t.id === m.track)?.title || m.title;
  const bars = useMemo(() => {
    const values = track.peaks || [];
    const factor = Math.max(...values) <= 1 ? 94 : 1;
    return values.map((x) => Math.max(3, factor === 1 ? x : Math.sqrt(x) * factor));
  }, [track.peaks]);
  const percent = 100 * Math.min(1, at / track.duration);

  return (
    <div className="lp-shell" ref={nav}>
      <audio
        ref={audio}
        preload="auto"
        onPlay={(e) => {
          if (draft) {
            e.currentTarget.pause();
            return;
          }
          moving.current = true;
          playingNow(true);
          ended(false);
        }}
        onPlaying={() => {
          setBusy(false);
          say('');
        }}
        onWaiting={() => setBusy(true)}
        onCanPlay={() => setBusy(false)}
        onPause={(e) => {
          playingNow(false);
          if (!e.currentTarget.ended && !e.currentTarget.seeking) sync.current(true);
        }}
        onError={(e) => {
          if (e.currentTarget.getAttribute('src')) {
            setBusy(false);
            say('Не удалось открыть аудио. Обнови страницу или проверь вход.');
          }
        }}
        onLoadedMetadata={(e) => {
          const a = e.currentTarget;
          if (target.current > 0 && Math.abs(a.currentTime - target.current) > 0.25)
            a.currentTime = target.current;
          target.current = 0;
          a.playbackRate = rate;
        }}
        onTimeUpdate={(e) => {
          if (e.currentTarget.readyState > 0)
            setAt(Math.min(e.currentTarget.currentTime, tracks[navigation.current.idx].duration));
        }}
        onEnded={() => {
          if (next >= 0 && !updated) jump(next, 0, true, true);
          else if (updated && next >= 0) say('Список обновился. Перейдите к новой версии.');
          else finish();
        }}
      />
      {updated && (
        <a className="lp-update" href={back + pass.query}>
          Есть новая версия · перейти к ней
        </a>
      )}
      <div className="lp-head">
        <a href={back + (!reviewer && currentBrief(p) ? '#summary' : '')} className="wk-row" onClick={() => sync.current(true)}>
          <ArrowLeft />
          {!reviewer && currentBrief(p) ? 'Итоги' : 'Проект'}
        </a>
        <div className="lp-status" role="status" data-warn={!!synced || held.length > 0}>
          <i />
          {msg}
        </div>
        <a
          className="wk-row"
          href="#lp-notes"
          onClick={() => {
            setNotes(true);
            requestAnimationFrame(() =>
              document.getElementById('lp-notes')?.scrollIntoView({ block: 'start' }),
            );
          }}
        >
          <Headphones />
          Метки · {marks.length}
        </a>
      </div>
      <div className="lp-columns" data-notes={showNotes}>
        <div className="lp-deck">
          <div className="lp-top">
            <div className="wk-row wk-between">
              <span>
                {manual
                  ? 'ОТДЕЛЬНАЯ ЗАПИСЬ'
                  : pass.title
                  ? pass.title.toUpperCase()
                  : track.edition
                  ? 'ПРОСЛУШИВАНИЕ · ' + track.edition + (tracks.some((t) => t.alignedTo) ? '+' : '')
                  : 'СКВОЗНОЕ ПРОСЛУШИВАНИЕ'}
              </span>
              <span>
                {format(
                  end && next < 0 && at >= track.duration - 0.1
                    ? Math.round(total)
                    : prior + at,
                )}{' '}
                / {format(Math.round(total))}
              </span>
            </div>
            <div className="lp-progress">
              {tracks.map((t, n) => (manual ? n === idx : !t.manualOnly) && (
                <button
                  key={t.id}
                  style={{ flexGrow: Math.max(18, t.duration) }}
                  aria-label={'Перейти · ' + t.title}
                  title={t.title}
                  onClick={() => jump(n, 0, playing)}
                >
                  <i style={{ width: (n < idx ? 100 : n === idx ? percent : 0) + '%' }} />
                </button>
              ))}
            </div>
            <button className="lp-title" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <h1>{track.title}</h1>
              <ChevronDown />
            </button>
            {menu && (
              <div className="lp-menu">
                {tracks.map((t, n) => (
                  <button key={t.id} aria-current={idx === n} onClick={() => jump(n, 0, playing)}>
                    <span>{t.title}{t.manualOnly ? ' · вручную' : ''}</span>
                    <small>{format(Math.round(t.duration))}</small>
                  </button>
                ))}
              </div>
            )}
            <div className="lp-tiny">
              <span>
                {pass.order && !manual ? 'Сцена ' + (idx + 1) + ' / ' + pass.order.length : 'Запись ' + (idx + 1) + ' / ' + tracks.length} · v{track.number}
                {track.edition ? ' ' + track.edition : track.wav ? ' PRE' : ''}
              </span>
              <span>
                {end
                  ? 'Прослушивание закончено'
                  : busy
                    ? 'Загружаю…'
                    : manual
                      ? 'Отдельный запуск'
                      : next >= 0
                        ? 'Далее · ' + tracks[next].title
                        : 'Последняя запись'}
              </span>
            </div>
            <div className="lp-wave">
              <svg
                viewBox={'0 0 ' + (3 * bars.length || 1) + ' 100'}
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {bars.map((h, i) => (
                  <rect
                    key={i}
                    x={i * 3}
                    y={(100 - h) / 2}
                    rx={1}
                    width={2.05}
                    height={h}
                    fill={(i * 100) / bars.length < percent ? 'var(--accent)' : '#686f70'}
                  />
                ))}
              </svg>
              {marks
                .filter((x) => x.track === track.id)
                .map((x) => (
                  <i className="lp-pin" key={x.id} style={{ left: (100 * x.at) / track.duration + '%' }} />
                ))}
              <i className="lp-cursor" style={{ left: percent + '%' }} />
              <input
                type="range"
                min="0"
                max={track.duration}
                step=".01"
                aria-label="Позиция в сцене"
                value={at}
                onChange={(e) => seek(Number(e.target.value))}
              />
            </div>
            <div className="lp-time">
              <b>{format(at, true)}</b>
              <span>{format(Math.round(track.duration))}</span>
            </div>
            <div className="lp-transport">
              <button aria-label="Назад на пять секунд" onClick={() => seek(timeNow() - 5)}>
                −5
              </button>
              <button
                className="wk-cta"
                aria-label={playing ? 'Пауза' : end ? 'Слушать заново' : manual ? 'Слушать вставку' : 'Слушать подряд'}
                onClick={toggle}
              >
                {playing ? <Pause fill="currentColor" /> : end ? <RotateCcw /> : <Play fill="currentColor" />}
              </button>
              <button aria-label="Вперёд на пять секунд" onClick={() => seek(timeNow() + 5)}>
                +5
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
          </div>
          <section className="lp-buttons" aria-label="Быстрые метки">
            <div className="lp-pads lp-six">
              {keys.map(([id, label, sub, Icon], i) => (
                <button key={id} data-kind={id} data-now={active === id} onClick={() => add(id)}>
                  <kbd>{i + 1}</kbd>
                  {Icon ? React.createElement(Icon) : <span>{sub}</span>}
                  <b>{label}</b>
                </button>
              ))}
            </div>
            <div className="lp-extra">
              <button
                data-kind="level"
                data-now={active === 'level'}
                onClick={() => add('level')}
                title="7 · Сравнить громкость с соседними фразами"
              >
                <Volume2 />
                Громкость
              </button>
              <button
                data-kind="note"
                data-now={active === 'note'}
                onClick={() => add('note')}
                title="8 · Остановить и записать комментарий"
              >
                <MessageSquare />
                Комментарий
              </button>
            </div>
            <div className="lp-last" aria-live="polite">
              <div>
                {last ? (
                  <>
                    <b>
                      {format(last.at, true)} · {last.label}
                    </b>
                    <small>
                      {last.note
                        ? last.note
                        : last.kind === 'level'
                          ? 'Сверить с соседними фразами'
                          : last.before
                            ? last.before + ' → ' + last.after
                            : (last.clip ? last.clip + ' · ' : '') + titleOf(last)}
                    </small>
                  </>
                ) : (
                  <>
                    <b>{reviewer ? 'Метки видны студии' : 'Метки видны тебе и агенту'}</b>
                    <small>Комментарий ставит звук на паузу.</small>
                  </>
                )}
              </div>
              {lastUndo ? (
                <button onClick={restore} aria-label="Вернуть метку">
                  <RotateCcw />
                  Вернуть
                </button>
              ) : (
                <button
                  onClick={() => remove(last?.id)}
                  disabled={!last}
                  aria-label="Отменить последнюю метку"
                >
                  <Undo2 />
                  Отменить
                </button>
              )}
            </div>
            <p className="lp-caption">
              {manual
                ? end ? 'Вставка закончилась. Выберите следующую запись в меню.' : 'Отдельная запись. После неё плеер остановится.'
                : reviewer && end
                ? 'Прослушивание закончено. Согласовать запись можно в проекте.'
                : finished
                  ? 'Проход завершён. Метки для агента собраны.'
                  : 'Пауза — на входе реплики. Остальное — за последние 5 с.'}
            </p>
          </section>
        </div>
        <aside className="lp-list" id="lp-notes" hidden={!showNotes}>
          <div className="wk-row wk-between">
            <button
              className="wk-ghost"
              onClick={() => {
                setNotes(false);
                history.replaceState(null, '', location.pathname + location.search);
                nav.current?.scrollIntoView({ block: 'start' });
              }}
            >
              <ArrowLeft />К плееру
            </button>
            <div>
              <select
                aria-label="Скорость"
                value={rate}
                onChange={(e) => {
                  const r = Number(e.target.value);
                  write(store + 'rate', r);
                  setRate(r);
                  audio.current.playbackRate = r;
                }}
              >
                {[0.75, 1, 1.1, 1.25, 1.5, 1.75, 2].map((x) => (
                  <option key={x} value={x}>
                    {x}×
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="lp-foot">
            <button
              className="wk-ghost"
              onClick={() => {
                add('note');
                requestAnimationFrame(() =>
                  document.getElementById('lp-notes')?.scrollIntoView({ block: 'start' }),
                );
              }}
            >
              <MessageSquare />
              Комментарий
            </button>
            <button className="wk-ghost" onClick={() => jump(manual ? idx : first, 0, false)}>
              <RotateCcw />С начала
            </button>
            <button className="wk-ghost" onClick={finish} disabled={end}>
              <CheckCheck />
              {(reviewer || manual ? end : finished) ? 'Готово' : 'Завершить'}
            </button>
          </div>

          <div className="wk-row wk-between">
            <h2>Метки · {marks.length}</h2>
            {!dirty ? (
              !reviewer && (
                <a className="wk-link" download href={api + '/listen/export'} aria-label="Выгрузить метки">
                  <Download /> JSON
                </a>
              )
            ) : (
              <button onClick={save}>Сохранить</button>
            )}
          </div>
          {held.length > 0 && (
            <section className="lp-archive">
              <b>Не отправлено · {held.length}</b>
              <p>
                Сохранено на этом устройстве. Версия могла измениться. Проверьте текст перед повторной
                отправкой.
              </p>
              {held.map((x) => (
                <p key={x.request}>
                  {x.title || 'Метка'} {x.at != null && format(x.at, true)} ·{' '}
                  {keys.find((k) => k[0] === x.kind)?.[1] ||
                    { level: 'Громкость', note: 'Комментарий' }[x.kind] ||
                    { note: 'Уточнение', restore: 'Вернуть', cancel: 'Отменить', finish: 'Завершить' }[
                      x.op
                    ]}{' '}
                  {x.value || ''}
                </p>
              ))}
              <button
                onClick={() => {
                  if (sending.current) return;
                  const next = [...queue.current, ...held];
                  if (!write(store + 'queue', next)) return;
                  queue.current = next;
                  project(next.slice());
                  unsent.current = [];
                  hold([]);
                  write(store + 'unsent', []);
                  save();
                }}
              >
                Повторить отправку
              </button>
            </section>
          )}
          {archived.length > 0 && (
            <details className="lp-archive">
              <summary>
                {reviewer ? 'Выполнено' : 'Учтено в новой сборке'} · {archived.length}
              </summary>
              {archived.map((m) => (
                <p key={m.id}>
                  v{m.version} · {format(m.at, true)} · {m.label} · {m.applied}
                </p>
              ))}
            </details>
          )}
          {!marks.length && (
            <p>
              {reviewer
                ? 'Нажмите кнопку при прослушивании. Здесь можно уточнить или снять свою метку.'
                : 'Нажми кнопку, как только услышишь проблему. Здесь можно переслушать место и добавить детали.'}
            </p>
          )}
          {marks
            .slice()
            .reverse()
            .map((m) => (
              <div className="lp-row" key={m.id}>
                <div className="wk-row wk-between">
                  <button
                    className="lp-replay"
                    onClick={() => replay(m)}
                    aria-label={'Слушать перед ' + format(m.at, true)}
                  >
                    <Play />
                    {format(m.at, true)}
                  </button>
                  <b>{m.label}</b>
                  <button className="wk-ic wk-ghost" aria-label="Снять метку" onClick={() => remove(m.id)}>
                    <X />
                  </button>
                </div>
                <div className="lp-info">
                  {titleOf(m)}{' '}
                  {m.before
                    ? ' · ' + m.before + ' → ' + m.after + ' · ' + m.gap + ' с'
                    : m.clip
                      ? ' · ' + m.clip
                      : ''}
                </div>
                {m.text && <p>{m.text}</p>}
                {edit === m.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (m.kind === 'note' && !text.trim()) return;
                      post({ op: 'note', id: m.id, value: text.trim() });
                      editNote('');
                    }}
                  >
                    <textarea
                      autoFocus
                      aria-label="Уточнение метки"
                      placeholder="Что именно изменить?"
                      value={text}
                      maxLength={750}
                      onChange={(e) => setText(e.target.value)}
                    />
                    <button className="wk-cta" disabled={m.kind === 'note' && !text.trim()}>
                      <Check />
                      Сохранить
                    </button>{' '}
                    <button type="button" onClick={() => editNote('')}>
                      Закрыть
                    </button>
                  </form>
                ) : (
                  <button
                    className="lp-note"
                    onClick={() => {
                      editNote(m.id);
                      setText(m.note || '');
                    }}
                  >
                    <MessageSquare />
                    {m.note || 'Уточнить'}
                  </button>
                )}
              </div>
            ))}
        </aside>
      </div>
      {draft && (
        <dialog
          className="lp-dialog"
          ref={(el) => {
            if (el && !el.open) {
              el.showModal();
              el.querySelector('textarea')?.focus({ preventScroll: true });
            }
          }}
          aria-label="Комментарий к записи"
          onCancel={(e) => {
            e.preventDefault();
            closeDraft(false);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              closeDraft(true);
            }}
          >
            <div className="wk-row wk-between">
              <b>Комментарий · {format(draft.mark.at, true)}</b>
              <button
                type="button"
                aria-label="Закрыть комментарий"
                className="wk-ic wk-ghost"
                onClick={() => closeDraft(false)}
              >
                <X />
              </button>
            </div>
            <p>{draft.mark.title}</p>
            <textarea
              autoFocus
              aria-label="Текст комментария"
              placeholder="Что здесь изменить?"
              value={draft.value}
              maxLength={750}
              rows={4}
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  closeDraft(true);
                }
              }}
            />
            <div className="wk-row wk-between">
              <button className="wk-ghost" type="button" onClick={() => closeDraft(false)}>
                Отмена
              </button>
              <button type="submit" className="wk-cta" disabled={!draft.value.trim()}>
                <Check />
                {draft.resume ? 'Записать и слушать' : 'Сохранить'}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  );
}
