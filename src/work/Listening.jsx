import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Play,
  Pause,
  ArrowLeft,
  ChevronDown,
  Volume2,
  Scissors,
  Mic,
  AudioLines,
  Undo2,
  SkipBack,
  SkipForward,
  Download,
  Check,
  CheckCheck,
  X,
  MessageSquare,
  RotateCcw,
  Headphones,
} from 'lucide-react';
import './listening.css';
const keys = [
  ['small', '+0,3 с', 'Чуть дольше'],
  ['more', '+0,8 с', 'Дольше'],
  ['long', '+1,5 с', 'Длинная'],
  ['less', '−0,35 с', 'Сократить'],
  ['take', 'Другой дубль', 'Дикция', Mic],
  ['cut', 'Вырезать', 'Лишнее', Scissors],
  ['noise', 'Шум', 'Щелчок', AudioLines],
  ['level', 'Голос', 'Уровень', Volume2],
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
const ordered = (tracks) =>
  [...new Set(tracks.map((t) => t.series))].map(
    (s) => tracks.filter((t) => t.series === s).sort((a, b) => b.number - a.number)[0],
  );
function preview(base, queue) {
  const m = new Map((base.marks || []).map((a) => [a.id, a]));
  let finished = base.finished;
  for (const op of queue) {
    if (op.op === 'add' && !m.has(op.id)) {
      m.set(op.id, {
        ...op,
        start: Math.max(op.at - 5, 0),
        label: op.kind === 'note' ? 'Заметка' : keys.find((a) => a[0] === op.kind)?.[1],
        local: true,
      });
      finished = null;
    } else if (op.op === 'finish') finished = true;
    else if (m.has(op.id)) {
      const x = m.get(op.id);
      if (op.op === 'note') m.set(op.id, { ...x, note: op.value });
      else if (op.op === 'cancel' || op.op === 'restore')
        m.set(op.id, { ...x, cancelled: op.op === 'cancel' });
    }
  }
  return { marks: [...m.values()].filter((a) => !a.cancelled), finished };
}
export default function Listening({ p, api, back }) {
  const endpoint = api + '/listen',
    store = 'muvs.listen.' + p.slug + '.',
    tracks = useMemo(() => ordered(p.tracks), [p.tracks]);
  const [seed] = useState(() => {
    const remote = p.listen?.cursor,
      local = read(store + 'position');
    return (local?.when || 0) > (remote?.when || 0) ? local : remote;
  });
  const [idx, setIdx] = useState(() =>
      Math.max(
        0,
        tracks.findIndex((t) => t.id === seed?.track),
      ),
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
    [edit, editNote] = useState(''),
    [text, setText] = useState(''),
    [menu, setMenu] = useState(false),
    [end, ended] = useState(false);
  const audio = useRef(null),
    intent = useRef({ idx, at }),
    navigation = useRef({ idx, prev: null }),
    target = useRef(at),
    timer = useRef(),
    queue = useRef(null),
    sending = useRef(false),
    lastPost = useRef(0),
    nav = useRef(null);
  if (!queue.current) queue.current = read(store + 'queue') || [];
  const [remote, setRemote] = useState({ rev: p.rev, listen: p.listen || { marks: [] } }),
    [edits, project] = useState(() => queue.current.slice());
  const live = useMemo(
    () => (remote.rev >= p.rev ? remote.listen : p.listen || { marks: [] }),
    [remote, p.listen, p.rev],
  );
  const { marks, finished } = useMemo(() => preview(live, edits), [live, edits]);
  const last = marks.at(-1),
    timeNow = () => Math.max(0, Math.min(audio.current?.currentTime ?? at, track.duration));
  const total = tracks.reduce((acc, t) => acc + t.duration, 0);
  const prior = tracks.slice(0, idx).reduce((acc, t) => acc + t.duration, 0);
  const save = useCallback(async () => {
    if (sending.current || !queue.current.length) return;
    sending.current = true;
    let ok = false;
    const ops = queue.current.slice(0, 20);
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ops }),
        keepalive: true,
      });
      if (!r.ok) throw new Error(String(r.status));
      const data = await r.json();
      setRemote((before) => (data.rev >= before.rev ? data : before));
      const sent = new Set(ops.map((o) => o.request));
      queue.current = queue.current.filter((o) => !sent.has(o.request));
      write(store + 'queue', queue.current);
      project(queue.current.slice());
      status('');
      ok = true;
    } catch (e) {
      status(e.message === '401' ? 'Войди заново для синхронизации' : 'Нет связи · повторяю отправку');
    } finally {
      sending.current = false;
      if (ok && queue.current.length) queueMicrotask(save);
    }
  }, [endpoint, store]);
  function post(action) {
    const op = { ...action, request: makeId(), when: Date.now() };
    if (op.op === 'position' && queue.current.at(-1)?.op === 'position' && !sending.current)
      queue.current.pop();
    queue.current.push(op);
    if (!write(store + 'queue', queue.current)) status('Браузер не сохраняет офлайн');
    project(queue.current.slice());
    save();
  }
  const sync = useRef(null);
  sync.current = (force = false) => {
    const el = audio.current;
    if (!el || !el.getAttribute('src')) return;
    const k = navigation.current.idx,
      t = tracks[k];
    if (!t || el.getAttribute('src') !== api + '/audio/' + t.id || el.readyState < 1) return;
    const position = { track: t.id, at: Math.min(t.duration, el.currentTime || 0), when: Date.now() };
    write(store + 'position', position);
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
    write(store + 'position', { track: t.id, at: start, when: Date.now() });
    if (autoplay) play();
  }
  function seek(pos) {
    const a = audio.current;
    if (a) {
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
      jump(0);
      return;
    }
    if (a.paused) play();
    else a.pause();
  }
  function add(kind) {
    const trackAt = tracks[navigation.current.idx],
      a = audio.current;
    if (!a || a.getAttribute('src') !== api + '/audio/' + trackAt.id) return;
    const id = makeId(),
      pos = Math.min(trackAt.duration, Math.max(0, a.currentTime || 0));
    const m = {
      op: 'add',
      id,
      kind,
      track: trackAt.id,
      title: trackAt.title,
      at: Math.round(pos * 1000) / 1000,
      prev: pos < 5 ? navigation.current.prev : null,
    };
    post(m);
    undone('');
    activate(kind);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => activate(''), 450);
    if (kind === 'note') {
      editNote(id);
      setText('');
    }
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
    post({ op: 'finish', track: track.id, at: timeNow() });
    ended(true);
  }
  const hot = useRef(null);
  hot.current = (e) => {
    if (
      e.repeat ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.target?.closest?.('input,textarea,select,[contenteditable=true]')
    )
      return;
    const c = Number(e.key) - 1;
    if (keys[c]) {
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
    const k = tracks.findIndex((t) => t.id === m.track);
    if (k < 0) return;
    const j = m.prev?.track ? tracks.findIndex((t) => t.id === m.prev.track) : -1;
    if (j >= 0 && j + 1 === k) jump(j, m.prev.start);
    else jump(k, m.start);
    nav.current?.scrollIntoView({ block: 'start' });
  }
  const dirty = edits.some((x) => x.op !== 'position'),
    msg = synced || (dirty ? 'Сохраняю…' : 'Сохранено');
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
        onPlay={() => {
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
          if (idx + 1 < tracks.length) jump(idx + 1, 0, true, true);
          else finish();
        }}
      />
      <div className="lp-head">
        <a href={back} className="wk-row" onClick={() => sync.current(true)}>
          <ArrowLeft />
          Проект
        </a>
        <div className="lp-status" role="status" data-warn={!!synced}>
          <i />
          {msg}
        </div>
        <a className="wk-row" href="#lp-notes">
          <Headphones />
          {marks.length} меток
        </a>
      </div>
      <div className="lp-columns">
        <div className="lp-deck">
          <div className="lp-top">
            <div className="wk-row wk-between">
              <span>СКВОЗНОЕ ПРОСЛУШИВАНИЕ</span>
              <span>
                {format(prior + at)} / {format(total)}
              </span>
            </div>
            <div className="lp-progress">
              {tracks.map((t, n) => (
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
                    <span>{t.title}</span>
                    <small>{format(t.duration)}</small>
                  </button>
                ))}
              </div>
            )}
            <div className="lp-tiny">
              <span>
                Запись {idx + 1} / {tracks.length} · v{track.number}
                {track.wav ? ' PRE' : ''}
              </span>
              <span>
                {end
                  ? 'Прослушивание закончено'
                  : busy
                    ? 'Загружаю…'
                    : idx + 1 < tracks.length
                      ? 'Далее · ' + tracks[idx + 1].title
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
              <span>{format(track.duration)}</span>
            </div>
            <div className="lp-transport">
              <button aria-label="Предыдущая сцена" disabled={!idx} onClick={() => jump(idx - 1, 0, playing)}>
                <SkipBack />
              </button>
              <button aria-label="Назад на пять секунд" onClick={() => seek(timeNow() - 5)}>
                −5
              </button>
              <button
                className="wk-cta"
                aria-label={playing ? 'Пауза' : end ? 'Слушать заново' : 'Слушать подряд'}
                onClick={toggle}
              >
                {playing ? <Pause fill="currentColor" /> : end ? <RotateCcw /> : <Play fill="currentColor" />}
              </button>
              <button aria-label="Вперёд на пять секунд" onClick={() => seek(timeNow() + 5)}>
                +5
              </button>
              <button
                aria-label="Следующая сцена"
                disabled={idx === tracks.length - 1}
                onClick={() => jump(idx + 1, 0, playing)}
              >
                <SkipForward />
              </button>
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
            {error && <p role="alert">{error}</p>}
          </div>
          <section className="lp-buttons" aria-label="Быстрые метки">
            <div className="lp-label">
              <b>Пауза между репликами</b>
              <span>Жми на входе фразы</span>
            </div>
            <div className="lp-pads">
              {keys.slice(0, 4).map(([id, label, sub], i) => (
                <button key={id} data-now={active === id} onClick={() => add(id)}>
                  <kbd>{i + 1}</kbd>
                  <b>{label}</b>
                  <small>{sub}</small>
                </button>
              ))}
            </div>
            <div className="lp-label">
              <b>Фрагмент</b>
              <span>Последние 5 секунд</span>
            </div>
            <div className="lp-pads lp-fix">
              {keys.slice(4).map(([id, label, sub, Icon], i) => (
                <button key={id} data-now={active === id} onClick={() => add(id)}>
                  <kbd>{i + 5}</kbd>
                  {React.createElement(Icon)}
                  <b>{label}</b>
                  <small>{sub}</small>
                </button>
              ))}
            </div>
            <div className="lp-last" aria-live="polite">
              <div>
                {last ? (
                  <>
                    <b>
                      {format(last.at, true)} · {last.label}
                    </b>
                    <small>
                      {last.before
                        ? last.before + ' → ' + last.after
                        : (last.clip ? last.clip + ' · ' : '') + titleOf(last)}
                    </small>
                  </>
                ) : (
                  <>
                    <b>Метки не прерывают звук</b>
                    <small>Они видны только тебе и агенту.</small>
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
                Заметка
              </button>
              <button className="wk-ghost" onClick={() => jump(0, 0, false)}>
                <RotateCcw />С начала
              </button>
              <button className="wk-ghost" onClick={finish} disabled={end}>
                <CheckCheck />
                {finished ? 'Готово' : 'Завершить'}
              </button>
            </div>
            {finished && (
              <p className="lp-help">
                Проход отмечен как завершённый. Агент проверит метки при следующем запуске. Можно продолжать
                слушать и добавлять правки.
              </p>
            )}
            <p className="lp-help">
              Сцены идут подряд. Сокращение убирает до 0,35 с тишины. Для «Вырезать» агент проверит границы на
              слух. Повторные нажатия сохраняются отдельно.
            </p>
            <p className="lp-help lp-kbd">
              1–8 · кнопки слева направо &nbsp; / &nbsp; Пробел · пуск и пауза &nbsp; / &nbsp; ⌫ · отмена
            </p>
          </section>
        </div>
        <aside className="lp-list" id="lp-notes">
          <div className="wk-row wk-between">
            <h2>Метки · {marks.length}</h2>
            {!dirty ? (
              <a className="wk-link" download href={api + '/listen.json'} aria-label="Выгрузить метки">
                <Download /> JSON
              </a>
            ) : (
              <button onClick={save}>Сохранить</button>
            )}
          </div>
          {!marks.length && (
            <p>
              Нажми кнопку, как только услышишь проблему. Здесь можно переслушать место и добавить детали.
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
                      post({ op: 'note', id: m.id, value: text });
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
                    <button className="wk-cta">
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
    </div>
  );
}
