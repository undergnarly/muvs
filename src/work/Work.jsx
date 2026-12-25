import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  AudioLines,
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  Plus,
  Play,
  Pause,
  Check,
  CheckCheck,
  LockKeyhole,
  LogOut,
  Headphones,
  ListChecks,
  Copy,
  Link2,
  Unlink,
  RotateCcw,
  Send,
  Upload,
  MessageSquare,
  SkipBack,
  SkipForward,
  Download,
  Timer,
  Circle,
  FolderOpen,
  Eye,
  EyeOff,
  Pencil,
  RefreshCw,
  X,
} from 'lucide-react';
import './work.css';
import Listening from './Listening';
import OwnerBrief, { currentBrief } from './OwnerBrief';
import { currentVersions, listeningRoutes } from './playlist';

const pathParts = location.pathname.split('/').filter(Boolean);
const admin = pathParts[0] === 'admin';
const slug = pathParts[admin ? 2 : 1] || '';
const api = '/api/work/' + (admin ? 'admin' : 'review') + (slug ? '/' + slug : '');
const href = (s) => '/admin/work/' + s;
const ruAmount = new Intl.PluralRules('ru');
const amount = (n, one, few, many) => n + ' ' + ({ one, few, many }[ruAmount.select(n)] || many);
const recordings = (n) => amount(n, 'запись', 'записи', 'записей');
const pad = (n) => String(n).padStart(2, '0');
const clock = (n) =>
  !Number.isFinite(n) ? '00:00' : pad(Math.floor(n / 60)) + ':' + pad(Math.floor(n % 60));
const precise = (n) => clock(n) + ',' + Math.floor((n * 10 + 0.0001) % 10);
const date = (t) =>
  new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const rid = () => crypto.randomUUID();
const join = (p) => location.origin + '/work/' + p.slug + '#review=' + p.share;
const projectKey = () => new URLSearchParams(location.hash.slice(1)).get('review');
function localRead(k) {
  try {
    return localStorage.getItem('muvsWork.' + k) || '';
  } catch {
    return '';
  }
}
function localWrite(k, v) {
  try {
    localStorage.setItem('muvsWork.' + k, v);
  } catch {
    /* optional local preference */
  }
}
async function req(url = api, body, method = body ? 'POST' : 'GET') {
  const form = body instanceof FormData;
  const r = await fetch(url, {
    method,
    cache: 'no-store',
    headers: body && !form ? { 'Content-Type': 'application/json' } : {},
    body: body ? (form ? body : JSON.stringify(body)) : undefined,
  });
  const value = await r.json().catch(() => null);
  if (!r.ok || !value)
    throw Object.assign(
      new Error(
        r.status === 429
          ? 'Повторите через минуту.'
          : r.status === 413
            ? 'Файл больше 94 МБ.'
            : value?.error || 'Не удалось загрузить данные.',
      ),
      { status: r.status },
    );
  return value;
}
function Mark() {
  return (
    <div className="wk-mark">
      <b>MUVS</b>
      <span>/</span> Work
    </div>
  );
}
function Cover({ name = '', big = false }) {
  const specific = name === 'secret-ingredient';
  return (
    <svg className={'wk-cover ' + (big ? 'wk-big' : '')} viewBox="0 0 144 144" aria-hidden="true">
      <rect width="144" height="144" rx="12" fill={specific ? '#8f2f20' : '#253f37'} />
      <circle cx="93" cy="55" r="41" fill={specific ? '#ffd18e' : '#cef878'} />
      {specific ? (
        <>
          <path fill="#55201b" d="M0 85h24L29 23h10l4 63h6l5-44h9l2 36h9l21-15 20 15h29v66H0Z" />
          <path fill="#c95d3b" d="M0 94h68V80l24-18 24 18v10h28v40H0Z" />
          <g fill="#44231f">
            {Array.from({ length: 24 }, (_, i) => (
              <rect
                key={i}
                x={5 + (i % 12) * 11.7}
                y={99 + Math.floor(i / 12) * 13}
                rx="1"
                width="6"
                height="9"
              />
            ))}
          </g>
          <path
            fill="#ffcc8c"
            d="M28 21h13v4H28zM52 41h12v3H52zM4 91h63v3H4zM66 78l26-19 26 19-2 3-24-17-24 17z"
          />
          <circle cx="92" cy="81" r="6" fill="#ffe0ae" />
          <path d="M83 130v-25a9 9 0 0 1 18 0v25" fill="#371e1c" />
          <path stroke="#af5333" strokeWidth="2" d="M0 134h78m-50 5h90" />
        </>
      ) : (
        <g transform="rotate(-25 72 72)">
          {[42, 64, 85, 40, 92, 116, 48, 74, 92, 38].map((h, i) => (
            <rect key={i} x={9 + i * 13} y={72 - h / 2} width="8" height={h} fill="#111517" rx="4" />
          ))}
        </g>
      )}
    </svg>
  );
}
function Pin({ onEnter }) {
  const [busy, b] = useState(false),
    [error, e] = useState('');
  async function submit(ev) {
    ev.preventDefault();
    b(true);
    e('');
    try {
      await req('/api/auth/validate-pin', { pin: ev.currentTarget.elements.pin.value });
      await onEnter();
    } catch (x) {
      e(x.status === 401 ? 'Проверь PIN.' : x.message);
    } finally {
      b(false);
    }
  }
  return (
    <section className="wk-gate">
      <form className="wk-panel" onSubmit={submit}>
        <LockKeyhole size={29} />
        <h1>Рабочая студия</h1>
        <p>Проекты, монтаж и отзывы заказчиков.</p>
        <label>
          Код MUVS Studio
          <input
            name="pin"
            type="password"
            autoFocus
            required
            autoComplete="current-password"
            placeholder="PIN администратора"
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="wk-cta">
          Войти <ArrowRight />
        </button>
      </form>
    </section>
  );
}
function Header({ project }) {
  async function logout() {
    try {
      await req('/api/auth/session', null, 'DELETE');
      location.replace('/admin/work');
    } catch {
      location.reload();
    }
  }
  return (
    <header className="wk-nav">
      <div className="wk-wrap wk-row">
        {admin ? (
          <a href="/admin/work">
            <Mark />
          </a>
        ) : (
          <Mark />
        )}
        <div className="wk-grow" />
        {admin ? (
          <>
            {project && (
              <a className="wk-link" href="/admin/work">
                <ArrowLeft /> Проекты
              </a>
            )}
            <a href="/admin/studio" className="wk-link wk-hide">
              Студия <ArrowUpRight />
            </a>
            <button className="wk-ghost wk-ic" aria-label="Выйти" title="Выйти" onClick={logout}>
              <LogOut />
            </button>
          </>
        ) : (
          <span className="wk-light">
            <Headphones /> Прослушивание
          </span>
        )}
      </div>
    </header>
  );
}
function ProjectList({ list }) {
  const [show, set] = useState(false),
    [problem, setProblem] = useState(''),
    [busy, pending] = useState(false);
  async function create(ev) {
    ev.preventDefault();
    pending(true);
    const form = Object.fromEntries(new FormData(ev.currentTarget));
    form.slug = form.slug.trim().toLowerCase() || 'project-' + rid().slice(0, 10);
    try {
      const item = await req(api, form);
      location.assign(href(item.slug));
    } catch (e) {
      pending(false);
      setProblem(e.message);
    }
  }
  return (
    <section className="wk-wrap wk-dashboard">
      <div className="wk-label">MUVS Studio &nbsp; / &nbsp; Рабочая станция</div>
      <div className="wk-row wk-between wk-wrapline">
        <h1>Мои проекты</h1>
        <button className="wk-cta" onClick={() => set(!show)}>
          {show ? <X /> : <Plus />}
          {show ? 'Закрыть' : 'Новый проект'}
        </button>
      </div>
      {show && (
        <form className="wk-panel wk-create" onSubmit={create}>
          <label>
            Название
            <input name="title" maxLength="120" placeholder="Название проекта" autoFocus required />
          </label>
          <label>
            Адрес после /work/
            <input name="slug" placeholder="project-name" pattern="[a-zA-Z0-9][a-zA-Z0-9\-]{1,65}" />
          </label>
          <label>
            Описание для заказчика
            <textarea maxLength="800" name="description" rows={2} />
          </label>
          <button className="wk-cta" disabled={busy}>
            Создать закрытый проект <ArrowRight />
          </button>
          {problem && <p role="alert">{problem}</p>}
        </form>
      )}
      <div className="wk-grid">
        {list.map((p) => (
          <a className="wk-panel wk-card" key={p.slug} href={href(p.slug)}>
            <div className="wk-row">
              <Cover name={p.slug} />
              <div className="wk-grow">
                <span className="wk-label">{p.shared ? 'Доступ по ссылке' : 'Только ты'}</span>
                <h2>{p.title}</h2>
              </div>
              <ArrowUpRight />
            </div>
            <div className="wk-row wk-wrapline">
              <span className="wk-tag">
                <AudioLines />
                {p.count} аудио
              </span>
              <span className={'wk-tag ' + (p.open ? 'is-bright' : '')}>
                <MessageSquare />
                {p.open} открыто
              </span>
              <span className="wk-tag">
                <ListChecks />
                {p.tasks - p.left} / {p.tasks}
              </span>
            </div>
            <div className="wk-progress">
              <i style={{ width: (p.tasks ? (100 * (p.tasks - p.left)) / p.tasks : 0) + '%' }} />
            </div>
            <small>Обновлено {date(p.updated)}</small>
          </a>
        ))}
        <button
          className="wk-add"
          onClick={() => {
            set(true);
            scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <Plus />
          <b>Добавить проект</b>
          <small>Задачи, версии и ссылка для заказчика</small>
        </button>
      </div>
    </section>
  );
}
function waveform(samples, n = 260) {
  const out = [];
  for (let i = 0; i < n; i++) {
    let start = Math.floor((i * samples.length) / n),
      end = Math.floor(((i + 1) * samples.length) / n),
      m = 0;
    for (let j = start; j < end; j += 4) m = Math.max(m, Math.abs(samples[j]));
    out.push(Math.round(Math.sqrt(m) * 96));
  }
  return out;
}
async function analyze(file, buckets = 260) {
  const media = new Audio(),
    url = URL.createObjectURL(file);
  let duration = 0,
    peaks = [];
  try {
    duration = await new Promise((res, rej) => {
      media.onloadedmetadata = () => res(media.duration);
      media.onerror = () => rej(Error('Не удалось прочитать аудио.'));
      media.src = url;
    });
    if (!Number.isFinite(duration) || duration < 0.05) throw Error('Проверь длительность файла.');
    if (duration < 1200 && file.size < 48000000) {
      try {
        const ctx = new OfflineAudioContext(1, 1, 12000);
        const buf = await ctx.decodeAudioData(await file.arrayBuffer());
        peaks = waveform(buf.getChannelData(0), buckets);
      } catch {
        /* metadata-only on low-memory phones */
      }
    }
    return { duration, peaks };
  } finally {
    media.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}
function Uploader({ p, receive, previous = '', after }) {
  const latest = currentVersions(p.tracks);
  const [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [parent, setParent] = useState(() => {
      const track = p.tracks.find((t) => t.id === previous);
      return track ? latest.find((t) => t.series === track.series).id : '';
    }),
    [aligned, setAligned] = useState(false);
  const selected = latest.find((t) => t.id === parent);
  const paired = !!(selected?.edition && selected.scene && selected.wav && p.plan);
  const stereo = p.slug === 'ingredient-sound';
  const picks = stereo && paired
    ? (p.questions || []).filter((q) => {
        const v = answer(p, q.id).v;
        return q.track === parent && ['A', 'B'].includes(v) && v !== (q.inMix || 'A');
      })
    : [];
  async function send(e) {
    e.preventDefault();
    const f = e.currentTarget,
      files = Array.from(f.elements.audio.files);
    setError('');
    try {
      if (parent && !selected) throw Error('Версия обновилась. Выбери запись ещё раз.');
      if (parent && files.length > 1) throw Error('Для новой версии выбери один файл.');
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.size > 94 * 1024 ** 2) throw Error('Файл больше 94 МБ. Выбери MP3 или короткий WAV.');
        setBusy('Загрузка ' + (i + 1) + ' / ' + files.length);
        const meta = await analyze(file, stereo && aligned && paired ? 384 : 260);
        const body = new FormData();
        body.append('file', file);
        body.append('previous', parent);
        body.append(
          'title',
          (files.length === 1 && !f.elements.title.disabled && f.elements.title.value.trim()) ||
            p.tracks.find((t) => t.id === parent)?.title ||
            file.name.replace(/\.[^.]+$/, '').slice(0, 120),
        );
        body.append('description', f.elements.description.value);
        body.append('duration', String(meta.duration));
        body.append('peaks', JSON.stringify(meta.peaks));
        if (aligned && paired) {
          const master = f.elements.master.files[0];
          if (
            !master ||
            !file.name.toLowerCase().endsWith('.mp3') ||
            !master.name.toLowerCase().endsWith('.wav')
          )
            throw Error('Выбери MP3 и соответствующий WAV.');
          if (file.size + master.size > 94 * 1024 ** 2) throw Error('На два файла доступно 94 МБ.');
          if (Math.abs(selected.duration - meta.duration) > 0.08)
            throw Error('Длина изменилась. Сними галочку для новой шкалы.');
          if (file.name.replace(/\.mp3$/i, '') !== master.name.replace(/\.wav$/i, ''))
            throw Error('Имена WAV и MP3 должны совпадать до расширения.');
          body.append('master', master);
          body.append('cues', f.elements.cues.value);
          if (stereo) {
            const applied = picks.filter((q) => f.elements.namedItem('mix-' + q.id)?.checked);
            body.append('applied', JSON.stringify(Object.fromEntries(applied.map((q) => [q.id, answer(p, q.id).v]))));
          }
        }
        const next = await req(api + (aligned && paired ? '/aligned' : '/tracks'), body);
        receive(next);
        if (i === files.length - 1) after(next.tracks.at(-1).id);
      }
      f.reset();
      setParent('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }
  return (
    <form onSubmit={send} className="wk-form">
      <p>Новые файлы доступны только тебе. Открой нужную версию заказчику после проверки.</p>
      <label>
        Куда добавить
        <select
          aria-label="Куда добавить"
          value={parent}
          onChange={(e) => {
            setParent(e.target.value);
            setAligned(false);
          }}
        >
          <option value="">Отдельная запись</option>
          {parent && !selected && <option value={parent} disabled>Выбери обновлённую запись</option>}
          {latest.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title} · версия {t.number}
            </option>
          ))}
        </select>
      </label>
      {paired && (
        <label className="wk-todo">
          <input type="checkbox" checked={aligned} onChange={(e) => setAligned(e.target.checked)} />
          Сохранить разметку и позиции фраз
        </label>
      )}
      {aligned && paired && (
        <p>
          Только для той же длительности и тех же точек входа. Загрузи WAV и MP3 под одним именем. Прежняя
          запись и её метки сохранятся.
        </p>
      )}
      <label>
        {paired && aligned ? 'MP3 для плеера' : 'MP3, WAV, FLAC, M4A или Ogg · до 94 МБ'}
        <input
          name="audio"
          type="file"
          accept={paired && aligned ? '.mp3,audio/mpeg' : 'audio/*'}
          multiple={!parent}
          required
        />
      </label>
      {paired && aligned && (
        <>
          <label>
            WAV · {stereo ? 'стерео' : 'моно'}, 48 кГц, 24 бита
            <input name="master" type="file" accept=".wav,audio/wav" required />
          </label>
          {picks.map((q) => (
            <label className="wk-todo" key={q.id + answer(p, q.id).v}>
              <input type="checkbox" name={'mix-' + q.id} />
              В новом миксе уже звучит {answer(p, q.id).v} · {q.clip}
            </label>
          ))}
          <label>
            Заметки к репликам · только для студии
            <textarea
              name="cues"
              maxLength={1800}
              rows={2}
              placeholder="По одной в строке, например «04-082 Уточнено произношение»"
            />
          </label>
        </>
      )}
      <label>
        Название
        <input
          name="title"
          maxLength={120}
          placeholder={stereo && paired && aligned ? selected.title : 'Из имени файла или прошлой версии'}
          disabled={stereo && paired && aligned}
        />
      </label>
      <label>
        Что изменилось
        <textarea name="description" maxLength="800" rows={2} />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="wk-cta" disabled={!!busy}>
        <Upload />
        {busy || 'Загрузить'}
      </button>
    </form>
  );
}
function Admin({ p, mutate, receive, mode, setMode, active, select }) {
  const [copied, setCopy] = useState(false),
    [input, setInput] = useState(false),
    [notice, say] = useState('');
  const pending = p.comments.filter((c) => !c.done);
  const toggle = (x) => setMode(mode === x ? '' : x);
  async function copy() {
    try {
      await navigator.clipboard.writeText(join(p));
      setCopy(true);
      setTimeout(() => setCopy(false), 2000);
    } catch {
      setInput(true);
    }
  }
  function updateLink(what) {
    if (what !== 'start' && !confirm('Старая ссылка перестанет работать. Продолжить?')) return;
    mutate({ action: 'link', mode: what }).then(() => setInput(false));
  }
  const shared = p.tracks.filter((t) => t.shared).length;
  const latest = currentVersions(p.tracks);
  const edition = latest[0]?.edition;
  const displayEdition = latest.some((t) => t.alignedTo) ? edition + '+' : edition;
  const ready =
    edition &&
    latest.every((t) => t.edition === edition) &&
    (latest.some((t) => !t.shared) || shared !== latest.length);
  async function releaseEdition() {
    if (!ready) return;
    if (
      !confirm(
        'Показать по клиентской ссылке «' +
          displayEdition +
          '» (' +
          recordings(latest.length) +
          ')? Все прежние версии станут скрыты от клиента. Файлы и комментарии сохранятся в студии.',
      )
    )
      return;
    if (await mutate({ action: 'useEdition', edition, ids: latest.map((t) => t.id) }))
      say('На клиентской странице выбрана версия ' + displayEdition + '.');
  }
  return (
    <section className="wk-admin">
      <div className="wk-row wk-tools wk-wrapline">
        {p.questions?.length > 0 && (
          <button
            className="wk-cta"
            onClick={() => {
              setMode('');
              const panel = document.getElementById('wk-choices');
              panel?.querySelector('button[aria-expanded="false"]')?.click();
              requestAnimationFrame(() => panel?.scrollIntoView({ block: 'start' }));
            }}
          >
            <Headphones />К вопросам · {p.questions.filter((q) => answer(p, q.id).v).length}/
            {p.questions.length}
          </button>
        )}
        {p.plan && (
          <a className="wk-button" href={api + '/plan'}>
            <ListChecks />
            {p.focus === '6-9' ? 'Дубли и архив' : 'Все дубли'} <ArrowUpRight />
          </a>
        )}
        <button onClick={() => toggle('tasks')} aria-expanded={mode === 'tasks'}>
          <CheckCheck />
          {currentBrief(p) && p.tasks.every(t => p.handoff.tasks?.includes(t.id))
            ? 'Подсказки'
            : 'Задачи ' + p.tasks.filter((t) => t.done).length + '/' + p.tasks.length}
        </button>
        <button onClick={() => toggle('allnotes')} aria-expanded={mode === 'allnotes'}>
          <MessageSquare />
          Правки {pending.length}
        </button>
        <button onClick={() => toggle('upload')} aria-expanded={mode === 'upload'}>
          <Upload />
          Загрузить
        </button>
        <button onClick={() => toggle('access')} aria-expanded={mode === 'access'}>
          <Link2 />
          Ссылка клиенту
        </button>
        {p.slug === 'ingredient-sound' && p.share && (
          <button onClick={() => window.open('/api/work/admin/ingredient-sound/conductor/link', '_blank', 'noopener,noreferrer')}>
            <Headphones /> Пульт проводника
          </button>
        )}
      </div>
      {mode && (
        <div className="wk-panel wk-slide">
          <div className="wk-row wk-between">
            <h2>
              {
                {
                  tasks: currentBrief(p) ? 'Чек-лист по желанию' : 'Чек-лист',
                  access: 'Доступ заказчика',
                  allnotes: 'Замечания по всем версиям',
                  upload: 'Добавить аудио',
                  version: 'Обновить версию',
                }[mode]
              }
            </h2>
            <button className="wk-ghost wk-ic" aria-label="Закрыть" onClick={() => setMode('')}>
              <X />
            </button>
          </div>
          {mode === 'tasks' && (
            <>
              <div>
                {p.tasks.map((x) => (
                  <label className={'wk-todo ' + (x.done ? 'wk-done' : '')} key={x.id}>
                    <input
                      type="checkbox"
                      checked={x.done}
                      onChange={() => mutate({ action: 'task', id: x.id, done: !x.done })}
                    />
                    <span>{x.text}</span>
                  </label>
                ))}
              </div>
              <form
                className="wk-row"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  if (await mutate({ action: 'newTask', text: f.elements.text.value })) f.reset();
                }}
              >
                <input
                  className="wk-grow"
                  name="text"
                  aria-label="Новая задача"
                  maxLength={500}
                  required
                  placeholder="Добавить задачу"
                />
                <button className="wk-cta" aria-label="Добавить">
                  <Plus />
                </button>
              </form>
            </>
          )}
          {mode === 'access' && (
            <>
              <p>
                По ссылке видны {shared} из {p.tracks.length} версий. Остальные версии, личные заметки и
                монтажный лист видны только тебе.
              </p>
              <div className="wk-row wk-wrapline">
                {p.share ? (
                  <>
                    <button className="wk-cta" onClick={copy}>
                      <Copy />
                      {copied ? 'Скопировано' : 'Скопировать ссылку'}
                    </button>
                    <a className="wk-button" rel="noopener noreferrer" target="_blank" href={join(p)}>
                      Как видит клиент <ArrowUpRight />
                    </a>
                    <button onClick={() => updateLink('rotate')}>
                      <RotateCcw />
                      Сменить
                    </button>
                    <button onClick={() => updateLink('stop')}>
                      <Unlink />
                      Закрыть доступ
                    </button>
                  </>
                ) : (
                  <button className="wk-cta" onClick={() => updateLink('start')}>
                    Создать ссылку
                  </button>
                )}
              </div>
              {input && p.share && (
                <input readOnly aria-label="Адрес" value={join(p)} onFocus={(e) => e.target.select()} />
              )}
              <div className="wk-feedback-tools">
                <label className="wk-todo">
                  <input
                    type="checkbox"
                    checked={!!p.downloads}
                    onChange={(e) => mutate({ action: 'downloads', value: e.target.checked })}
                  />
                  Скачивание для клиента
                </label>
                <p>
                  Те же файлы, что в плеере. В ZIP входит последняя открытая версия каждой записи. Личные
                  файлы остаются в студии.
                </p>
              </div>
              {p.focusAvailable && (
                <div className="wk-feedback-tools">
                  <label className="wk-todo">
                    <input
                      type="checkbox"
                      checked={p.focus === '6-9'}
                      onChange={async (e) => {
                        const focus = e.target.checked;
                        if (
                          !confirm(
                            focus
                              ? 'Оставить сцены 6–9 и две вставки? Сцены 1–5 уйдут в личный архив и закроются для клиента. Все файлы, метки и решения сохранятся.'
                              : 'Вернуть ранние сцены в студию? Они останутся закрытыми для клиента.',
                          )
                        )
                          return;
                        if (await mutate({ action: 'focus', focus })) location.assign(href(p.slug));
                      }}
                    />
                    В работе только сцены 6–9
                  </label>
                  <p>
                    Четыре сцены и два отдельных трека для ведущего. Ранние записи остаются у тебя в архиве.
                  </p>
                </div>
              )}
              <div className="wk-feedback-tools">
                {notice && <p role="status">{notice}</p>}
                <label className="wk-todo">
                  <input
                    type="checkbox"
                    checked={!!p.reviewButtons}
                    onChange={(e) => mutate({ action: 'reviewButtons', value: e.target.checked })}
                  />
                  Быстрые метки для клиента
                </label>
                <p>
                  Клиент сможет слушать подряд и отмечать правки на ходу. Они появятся в «Правках». Доступ к
                  записям меняется отдельно.
                </p>
                {ready && (
                  <details>
                    <summary>
                      Подготовить {displayEdition} для клиента · {recordings(latest.length)}
                    </summary>
                    <p>
                      Проверь состав. Предыдущие версии останутся у тебя вместе с комментариями. Ссылка
                      сохранится.
                    </p>
                    <ol>
                      {latest.map((t) => (
                        <li key={t.id}>
                          {t.title} · {clock(Math.round(t.duration))}
                        </li>
                      ))}
                    </ol>
                    <button className="wk-cta" type="button" onClick={releaseEdition}>
                      Показать клиенту только {displayEdition}
                    </button>
                  </details>
                )}
              </div>
              <details>
                <summary>Настроить видимость записей</summary>
                {p.tracks.map((t) => (
                  <label className="wk-todo" key={t.id}>
                    <input
                      type="checkbox"
                      checked={t.shared}
                      onChange={() => mutate({ action: 'visibility', id: t.id, value: !t.shared })}
                    />
                    {t.title} · v{t.number}
                  </label>
                ))}
              </details>
              <details>
                <summary>Название и описание</summary>
                <form
                  className="wk-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (
                      await mutate({
                        action: 'settings',
                        ...Object.fromEntries(new FormData(e.currentTarget)),
                      })
                    )
                      say('Сохранено');
                  }}
                >
                  <input name="title" aria-label="Название" maxLength="120" required defaultValue={p.title} />
                  <textarea
                    aria-label="Описание"
                    name="description"
                    maxLength={800}
                    defaultValue={p.description}
                  />
                  <button>Сохранить</button>
                </form>
              </details>
            </>
          )}
          {mode === 'allnotes' && (
            <>
              <p>Открыто {pending.length}. Нажми на время или запись, чтобы услышать нужное место.</p>
              <button
                className="wk-ghost"
                onClick={() => {
                  const b = new Blob(
                    [
                      JSON.stringify(
                        {
                          project: p.title,
                          notes: p.comments.map((c) => ({
                            ...c,
                            version: p.tracks.find((t) => t.id === c.track)?.number,
                            recording: p.tracks.find((t) => t.id === c.track)?.title,
                          })),
                        },
                        null,
                        2,
                      ),
                    ],
                    { type: 'application/json' },
                  );
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(b);
                  a.download = 'comments-' + p.slug + '.json';
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 2500);
                }}
              >
                <Download />
                Все комментарии · JSON
              </button>
              {[...p.comments]
                .sort((a, b) => Number(a.done) - Number(b.done) || b.created.localeCompare(a.created))
                .map((c) => {
                  const t = p.tracks.find((t) => t.id === c.track);
                  return (
                    <div className="wk-todo" key={c.id}>
                      <button className="wk-link" onClick={() => select(c.track, c.at ?? 0, true)}>
                        {t?.title} · v{t?.number} {c.at !== null ? precise(c.at) : ''}
                      </button>
                      <div className="wk-grow">
                        <b>{c.author}</b>
                        <p>{c.text}</p>
                      </div>
                      <button
                        title={c.done ? 'Вернуть' : 'Выполнено'}
                        onClick={() => mutate({ action: 'resolve', id: c.id, done: !c.done })}
                      >
                        {c.done ? <Check /> : <Circle />}
                      </button>
                    </div>
                  );
                })}
            </>
          )}
          {(mode === 'upload' || mode === 'version') && (
            <Uploader
              key={mode}
              p={p}
              previous={mode === 'version' ? active?.id : ''}
              receive={receive}
              after={(id) => {
                select(id, 0, false);
                setMode('');
              }}
            />
          )}
        </div>
      )}
    </section>
  );
}

function answer(p, id) {
  try {
    return JSON.parse(p.state?.['r.' + id] || '{}') || {};
  } catch {
    return {};
  }
}
const choiceName = {
  A: 'Оставить A',
  B: 'Выбрать B',
  hold: 'Жду запись',
  fix: 'Исправить',
  pause: 'Позже',
  placed: 'Вставлено',
  agreed: 'Согласовано',
};
function savedChoice(q, v) {
  if (q.inMix && v === q.inMix) return v + ' уже в миксе';
  if (q.inMix === 'B' && v === 'A') return 'Вернуть A';
  return choiceName[v];
}
function Queue({ p, stopMain, refresh, onError, listenRef, select }) {
  const qs = p.questions;
  const [focus, setFocus] = useState(''),
    [pending, busy] = useState(false),
    [error, warn] = useState(''),
    [collapsed, fold] = useState(false),
    [playing, show] = useState(''),
    [msg, notify] = useState('');
  const audio = useRef(null),
    run = useRef({ count: 0 }),
    cursor = useRef(null),
    card = useRef(null);
  const findOpen = (x) => !answer(p, x.id).v;
  const first = qs.find(findOpen);
  const q = focus === 'done' ? null : qs.find((x) => x.id === focus) || first;
  const i = qs.indexOf(q);
  const record = q ? answer(p, q.id) : {};
  const left = qs.filter(findOpen).length,
    later = qs.filter((x) => {
      const v = answer(p, x.id).v;
      return ['pause', 'hold', 'fix'].includes(v) || (['A', 'B'].includes(v) && v !== (x.inMix || 'A'));
    });
  function halt() {
    run.current.count++;
    audio.current?.pause();
    if (cursor.current) clearInterval(cursor.current);
    show('');
  }
  useEffect(() => {
    const a = audio.current;
    const generation = run.current;
    listenRef.current = halt;
    return () => {
      listenRef.current = null;
      a?.pause();
      clearInterval(cursor.current);
      generation.count++;
    };
  }, [listenRef]);
  function move(id) {
    halt();
    warn('');
    setFocus(id);
    fold(false);
    requestAnimationFrame(() => {
      if (card.current?.getBoundingClientRect().top < 8) card.current.scrollIntoView({ block: 'start' });
    });
  }
  function hear(order) {
    halt();
    if (playing === order) return;
    stopMain();
    warn('');
    const stamp = run.current.count;
    const a = audio.current;
    function part(idx) {
      if (stamp !== run.current.count) return;
      if (idx >= order.length) {
        halt();
        return;
      }
      const key = order[idx].toLowerCase();
      const [asset, start, end] = q[key];
      show(order);
      a.src = api + '/resources/' + encodeURIComponent(asset);
      a.currentTime = start;
      a.onloadedmetadata = () => {
        if (stamp === run.current.count && Math.abs(a.currentTime - start) > 0.25) a.currentTime = start;
      };
      let finished = false;
      const finish = () => {
        if (finished || stamp !== run.current.count) return;
        finished = true;
        a.pause();
        clearInterval(cursor.current);
        if (idx + 1 === order.length) {
          halt();
          return;
        }
        setTimeout(() => part(idx + 1), 340);
      };
      a.onended = finish;
      a.play()
        .then(() => {
          if (stamp !== run.current.count || finished) return;
          cursor.current = setInterval(() => {
            if (a.currentTime >= end || a.ended) finish();
          }, 24);
        })
        .catch((e) => {
          if (e.name !== 'AbortError' && stamp === run.current.count) {
            halt();
            warn('Не удалось воспроизвести. Проверь соединение и повтори.');
          }
        });
    }
    part(0);
  }
  async function save(v) {
    if (pending) return;
    halt();
    busy(true);
    warn('');
    notify('');
    try {
      const item = { ...record, v };
      if (v === 'B') {
        item.alt = q.alt;
        delete item.source;
        delete item.a;
        delete item.b;
      }
      const patch = { ['r.' + q.id]: JSON.stringify(item) };
      if (q.special === 'hold') patch.gap7 = '';
      await req(api + '/state', { patch }, 'PATCH');
      const next = [...qs.slice(i + 1), ...qs.slice(0, i)].find(findOpen);
      await refresh();
      notify(q.clip + ' · ' + (savedChoice(q, v) || 'Сброшено'));
      move(v ? next?.id || 'done' : q.id);
    } catch (e) {
      onError(e);
      warn('Выбор не сохранён. Проверь соединение и повтори.');
    } finally {
      busy(false);
    }
  }
  function exportTasks() {
    const data = qs.map((x) => [
      x.scene,
      x.clip,
      precise(x.sceneAt ?? x.a[1]),
      x.prompt,
      savedChoice(x, answer(p, x.id).v) || 'Не решено',
      answer(p, x.id).n || '',
      x.tip,
    ]);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob(
        [
          '\ufeff',
          [['Сцена', 'Клип', 'Время', 'Вопрос', 'Выбор', 'Заметка', 'Контекст'], ...data]
            .map((row) =>
              row
                .map(
                  (v) =>
                    '"' +
                    String(v)
                      .replace(/^\s*[=+\-@]/, "'$&")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(';'),
            )
            .join('\r\n'),
        ],
        { type: 'text/csv;charset=utf-8' },
      ),
    );
    link.download = slug + '-решения.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <section id="wk-choices" className="wk-queue" ref={card}>
      <audio ref={audio} preload="none" />
      <div className="wk-row wk-between wk-wrapline">
        <button
          className="wk-ghost wk-qtitle"
          aria-expanded={!collapsed}
          onClick={() => {
            halt();
            fold(!collapsed);
          }}
        >
          <Headphones /> {collapsed ? 'Развернуть вопросы' : 'Быстрый выбор'}{' '}
          <span>
            {qs.length - left} из {qs.length}
          </span>
        </button>
        <div className="wk-row">
          <span aria-live="polite" className="wk-qmemo">
            {pending ? 'Сохраняю…' : msg}
          </span>
          <button
            className="wk-ic"
            onClick={() => {
              halt();
              fold(!collapsed);
            }}
            aria-label={collapsed ? 'Показать вопросы' : 'Свернуть вопросы'}
          >
            {collapsed ? <Plus /> : <X />}
          </button>
        </div>
      </div>
      <div className="wk-qmeter">
        {qs.map((x, n) => (
          <button
            key={x.id}
            onClick={() => move(x.id)}
            aria-label={x.clip + ' · ' + x.prompt}
            title={x.clip + ' · ' + x.prompt}
            aria-current={i === n}
            data-pick={answer(p, x.id).v || ''}
          >
            <i />
          </button>
        ))}
      </div>
      {!collapsed && (
        <>
          {q ? (
            <div key={q.id} className="wk-qgrid wk-slide">
              <div>
                <div className="wk-label">
                  {q.scene} · {precise(q.sceneAt ?? q.a[1])} {q.page ? ' · стр. ' + q.page : ''}
                </div>
                <h2>{q.prompt}</h2>
                <p>{q.tip}</p>
                <div className="wk-row wk-wrapline wk-qfoot">
                  <button
                    className="wk-ghost"
                    onClick={() => {
                      halt();
                      select(q.track, q.sceneAt ?? q.a[1], true);
                    }}
                  >
                    <AudioLines />В сцене
                  </button>
                  <a href={api + '/plan#' + encodeURIComponent(q.id)} className="wk-row">
                    {q.clip} · Все дубли <ArrowUpRight />
                  </a>
                </div>
              </div>
              <div className="wk-qright">
                <div className="wk-qplayer">
                  {['A', 'B']
                    .filter((v) => q[v.toLowerCase()])
                    .map((v) => (
                      <button key={v} aria-pressed={playing === v} onClick={() => hear(v)}>
                        {playing === v ? <Pause /> : <Play />}
                        <span>
                          {v} · {q[v.toLowerCase()][3]}
                        </span>
                      </button>
                    ))}
                  {q.b && (
                    <button
                      aria-label="Слушать подряд A и B"
                      aria-pressed={playing === 'AB'}
                      onClick={() => hear('AB')}
                    >
                      {playing === 'AB' ? <Pause /> : null}A → B
                    </button>
                  )}
                </div>
                <div className="wk-row wk-wrapline wk-qchoices">
                  {(q.special === 'hold'
                    ? ['hold', 'pause']
                    : q.b
                      ? ['A', 'B', 'fix', 'pause']
                      : ['A', 'fix', 'pause']
                  ).map((v, j) => (
                    <button
                      key={v}
                      disabled={pending}
                      className={(q.inMix ? v === q.inMix : !j) ? 'wk-cta' : ''}
                      aria-pressed={record.v === v}
                      onClick={() => save(v)}
                    >
                      {record.v === v && <Check />}
                      {v === 'A' && !q.b ? 'Оставить так' : savedChoice(q, v)}
                    </button>
                  ))}
                </div>
                <small>
                  {p.slug === 'ingredient-sound'
                    ? 'Можно пропускать. Сейчас звучит ' + (q.inMix || 'A') + '. Выбор сохранится для монтажа в Live.'
                    : 'Выбор сохранится и откроется следующий вопрос. Замена дублей выполняется в Live.'}
                </small>
              </div>
            </div>
          ) : (
            <div className="wk-qfinish">
              <h2>{left ? 'Можно продолжить с первого открытого вопроса' : 'Все вопросы просмотрены'}</h2>
              <p>
                {later.length
                  ? 'Сверь отмеченные места в Live перед экспортом.'
                  : 'Решения хранятся в студии. Теперь проверь полные записи.'}
              </p>
              {left > 0 && (
                <button className="wk-cta" onClick={() => move(first.id)}>
                  Продолжить
                </button>
              )}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="wk-qbottom">
            <button
              onClick={() => move(qs[(i < 0 ? qs.length : i) - 1]?.id || qs.at(-1).id)}
              className="wk-ic"
              disabled={pending}
              aria-label="Назад к вопросу"
            >
              <ArrowLeft />
            </button>
            <select
              aria-label="Все решения"
              disabled={pending}
              value={q?.id || 'done'}
              onChange={(e) => move(e.target.value)}
            >
              <option value="done">Итог · {later.length} к проверке</option>
              {qs.map((x, j) => (
                <option key={x.id} value={x.id}>
                  {j + 1}. {x.clip} · {savedChoice(x, answer(p, x.id).v) || 'Без решения'} · {x.prompt}
                </option>
              ))}
            </select>
            <button
              onClick={() => move(qs[i + 1]?.id || 'done')}
              className="wk-ic"
              disabled={pending}
              aria-label="Следующий вопрос"
            >
              <ArrowRight />
            </button>
            <button onClick={exportTasks} className="wk-ghost" aria-label="Скачать решения в CSV">
              <Download /> CSV
            </button>
          </div>
          {(!q || record.v) && (
            <div className="wk-row wk-wrapline wk-summary">
              {q ? (
                <button className="wk-ghost" onClick={() => save('')} disabled={pending}>
                  Сбросить ответ
                </button>
              ) : (
                later.map((x) => (
                  <button key={x.id} onClick={() => move(x.id)}>
                    {x.clip} · {savedChoice(x, answer(p, x.id).v)}
                  </button>
                ))
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Jump({ at, duration, stop, seek }) {
  const [open, setOpen] = useState(false);
  const [invalid, warn] = useState(false);
  if (!open)
    return (
      <button
        className="wk-ghost wk-to"
        onClick={() => {
          stop();
          warn(false);
          setOpen(true);
        }}
      >
        <Timer />
        Ко времени
      </button>
    );
  return (
    <form
      className="wk-jump-time"
      onSubmit={(e) => {
        e.preventDefault();
        const input = e.currentTarget.elements.time;
        const parts = input.value.trim().replace(',', '.').split(':');
        const sec = Number(parts.at(-1)),
          pos = parts.length === 1 ? sec : Number(parts[0]) * 60 + sec;
        if (
          !/^([0-9]+:)?[0-9]+([.,][0-9]+)?$/.test(input.value.trim()) ||
          pos > duration ||
          (parts.length > 1 && sec >= 60)
        ) {
          warn(true);
          input.focus();
          return;
        }
        setOpen(false);
        seek(pos);
      }}
    >
      <input
        name="time"
        aria-label="Минуты и секунды или секунды"
        autoFocus
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
        defaultValue={precise(at)}
        placeholder="01:25,5"
      />
      <button aria-label="Перейти ко времени" className="wk-ic wk-cta" type="submit">
        <Check />
      </button>
      <button aria-label="Отменить переход" type="button" className="wk-ic" onClick={() => setOpen(false)}>
        <X />
      </button>
      {invalid && <small role="alert">Введи время от 00:00 до {precise(duration)}</small>}
    </form>
  );
}
function DownloadTrack({ track, compact = false }) {
  const label = 'Скачать ' + track.title + ' · ' + track.format.toUpperCase();
  return (
    <a
      href={api + '/download/' + track.id}
      download
      aria-label={label}
      title={label}
      className={'wk-button ' + (compact ? 'wk-save-one' : 'wk-save-current')}
    >
      <Download aria-hidden="true" />
      {!compact && 'Скачать ' + track.format.toUpperCase()}
    </a>
  );
}

function Review({ p, receive, refresh, onError }) {
  const [mode, setMode] = useState(''),
    [active, setActive] = useState(() => {
      const saved = (admin && p.state?.lastTrack) || localRead(slug + '.track');
      const old = p.tracks.find((t) => t.id === saved);
      return (
        (old &&
          p.tracks
            .filter(
              (t) =>
                t.series === old.series &&
                t.number > old.number &&
                (t.edition || (!old.shared && old.number === 1 && t.wav && t.shared)),
            )
            .sort((a, b) => b.number - a.number)[0]?.id) ||
        (old ? saved : null)
      );
    }),
    [playing, setPlay] = useState(false),
    [at, setAt] = useState(0),
    [rate, setRate] = useState(1),
    [stamp, setStamp] = useState(null),
    [wholeTrack, setWholeTrack] = useState(false),
    [note, setNote] = useState(''),
    [name, setName] = useState(() => localRead('author')),
    [busy, pending] = useState(false),
    [privateNote, priv] = useState(admin),
    [status, tell] = useState(''),
    [edit, setEdit] = useState(false),
    [filter, setFilter] = useState('');
  const listenRef = useRef(null);
  const deck = useRef(null),
    box = useRef(null),
    author = useRef(null),
    field = useRef(null),
    memo = useRef({}),
    resume = useRef(0),
    requestId = useRef(null);
  const series = useMemo(
    () =>
      Array.from(new Set(p.tracks.map((t) => t.series))).map((s) =>
        p.tracks.filter((t) => t.series === s).sort((a, b) => b.number - a.number),
      ),
    [p.tracks],
  );
  const continuous = series.filter(([t]) => !t.manualOnly);
  const hasCues = continuous.length < series.length;
  const walks = useMemo(() => listeningRoutes(slug, series.map(([t]) => t)), [slug, series]);
  const [openAir, setOpenAir] = useState(false);
  const hasFinals = walks.length === 4;
  const routes = hasFinals && openAir ? walks.slice(2) : walks.slice(0, 2);
  const splitArrival = routes[0]?.arrival;
  const separateWalk = routes[0]?.separateWalk;
  const timeFeedback = p.slug === 'ingredient-sound' && !!p.reviewButtons;
  const canDownload = !admin && p.downloads && series.every(([t]) => t.format);
  const cloudPosition = admin && p.state?.['resume.' + active];
  const track = p.tracks.find((t) => t.id === active) || series[0]?.[0];
  const replace = admin && p.slug === 'ingredient-sound' && !track?.shared &&
    track?.alignedTo && p.tracks.some((t) => t.id === track.alignedTo && t.shared);
  const batch = series.find((g) => g[0].series === track?.series) || [];
  const index = series.indexOf(batch);
  const comments = useMemo(
    () =>
      p.comments
        .filter((c) => c.track === track?.id)
        .sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || a.created.localeCompare(b.created)),
    [p.comments, track?.id],
  );
  const [err, problem] = useState('');
  const bars = useMemo(() => {
    const peaks = track?.peaks || [];
    return peaks.length && Math.max(...peaks) <= 1 ? peaks.map((x) => 94 * Math.sqrt(x)) : peaks;
  }, [track?.peaks]);
  const mediaUrl = track ? api + '/audio/' + track.id : '';
  const duration = track?.duration || 1;
  const play = () => {
    problem('');
    deck.current?.play().catch((e) => {
      if (e.name !== 'AbortError') problem('Нажмите воспроизведение ещё раз или откройте ссылку заново.');
    });
  };
  const toggle = () => (deck.current?.paused ? play() : deck.current?.pause());
  const seek = (v, start = false) => {
    let t = Math.max(0, Math.min(v, duration));
    if (deck.current) {
      deck.current.currentTime = t;
      setAt(t);
      if (start) play();
    }
  };
  const stop = () => {
    deck.current?.pause();
  };
  function select(id, position = 0, start = false) {
    if (track) {
      memo.current[track.id] = { note, stamp, wholeTrack };
      const t = deck.current?.currentTime || 0;
      localWrite(slug + '.' + track.id, String(t));
    }
    const d = memo.current[id] || {};
    setNote(d.note || '');
    setStamp(d.stamp ?? null);
    setWholeTrack(!!d.wholeTrack);
    requestId.current = null;
    tell('');
    problem('');
    setEdit(false);
    if (track?.id === id) {
      seek(position, start);
      if (!start) stop();
    } else {
      stop();
      setActive(id);
      setAt(position);
      resume.current = position;
      if (deck.current) {
        deck.current.src = api + '/audio/' + id;
        deck.current.currentTime = position;
        deck.current.playbackRate = rate;
        if (start) play();
      }
    }
    localWrite(slug + '.track', id);
    if (window.innerWidth < 819) {
      const target =
        document.querySelectorAll('.wk-entries button')[series.findIndex((g) => g.some((t) => t.id === id))];
      if (target && !filter)
        target.parentElement.scrollLeft = Math.max(
          0,
          target.offsetLeft - target.parentElement.offsetLeft - 8,
        );
    }
    if (start || window.innerWidth < 819) {
      if (mode) setMode('');
      requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'start' }));
    }
  }
  useEffect(() => {
    if (!track?.id || !deck.current) return;
    const a = deck.current;
    if (a.getAttribute('src') !== mediaUrl) {
      a.src = mediaUrl;
      const saved = Number(cloudPosition || localRead(slug + '.' + track.id)) || 0;
      const pos = saved < duration - 1 ? saved : 0;
      if (pos > 0) a.currentTime = pos;
      resume.current = pos;
    }
    let last = -1;
    const save = () => {
      if (a.getAttribute('src') !== mediaUrl || !Number.isFinite(a.currentTime)) return;
      const value = a.ended ? 0 : Math.round(a.currentTime * 10) / 10;
      if (value === last || (last === -1 && value === 0)) return;
      last = value;
      localWrite(slug + '.' + track.id, String(value));
      localWrite(slug + '.track', track.id);
      if (admin)
        fetch(api + '/state', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          keepalive: true,
          body: JSON.stringify({ patch: { lastTrack: track.id, ['resume.' + track.id]: String(value) } }),
        }).catch(() => {});
    };
    const timer = setInterval(() => {
      if (!a.paused) save();
    }, 15000);
    a.addEventListener('pause', save);

    window.addEventListener('pagehide', save);
    return () => {
      clearInterval(timer);
      a.removeEventListener('pause', save);
      window.removeEventListener('pagehide', save);
    };
  }, [track?.id, mediaUrl, duration, cloudPosition]);
  async function mutate(body) {
    try {
      const result = await req(api + (admin ? '/actions' : '/comments'), body);
      receive(result);
      return true;
    } catch (e) {
      onError(e);
      problem('Не удалось сохранить. Проверьте соединение и повторите.');
      return false;
    }
  }
  function capture() {
    stop();
    setWholeTrack(false);
    setStamp(Number((deck.current?.currentTime || 0).toFixed(3)));
    tell('');
    field.current?.focus();
  }
  function markOnFocus() {
    const el = deck.current;
    if (!timeFeedback || !el || note || stamp !== null || wholeTrack) return;
    if (el.getAttribute('src') !== mediaUrl || !(el.currentTime > 0) || el.ended) return;
    stop();
    setStamp(Number(Math.min(el.currentTime, duration).toFixed(3)));
    tell('');
  }
  async function submit(approve = false) {
    if (busy) return;
    if (!admin && !name.trim()) {
      problem('Укажите имя, чтобы студия узнала ваш комментарий.');
      author.current?.focus();
      return;
    }
    if (!approve && !note.trim()) {
      field.current?.focus();
      return;
    }
    pending(true);
    problem('');
    stop();
    if (!requestId.current) requestId.current = rid();
    const obj = {
      action: 'comment',
      id: requestId.current,
      track: track.id,
      private: privateNote,
      author: name.trim(),
      approved: approve,
      at: approve ? null : stamp,
      text: approve ? 'Версия согласована' : note.trim(),
    };
    if (await mutate(obj)) {
      requestId.current = null;
      localWrite('author', name.trim());
      if (!approve) {
        setNote('');
        setStamp(null);
        setWholeTrack(false);
      }
      tell(
        approve
          ? 'Версия отмечена как согласованная.'
          : admin && privateNote
            ? 'Личная заметка сохранена.'
            : 'Комментарий отправлен.',
      );
    }
    pending(false);
  }
  const next = (delta, start) => {
    let t = series[index + delta]?.[0];
    if (t) select(t.id, 0, start);
  };
  const approved = comments.some((c) => c.approved && c.author === name.trim());
  return (
    <div className="wk-wrap">
      <section className={'wk-hero ' + (admin ? 'wk-internal' : '')}>
        <Cover name={p.slug} big />
        <div className="wk-grow">
          <div className="wk-label">
            {admin ? 'Проект · ' + (p.share ? 'доступ по ссылке' : 'закрытый') : 'Материалы на согласование'}{' '}
            &nbsp; / &nbsp; {series.length} аудио
          </div>
          <h1>{p.title}</h1>
          {(admin && p.previewDescription ? p.previewDescription : p.description) && (
            <p>{admin && p.previewDescription ? p.previewDescription : p.description}</p>
          )}
        </div>
      </section>
      {admin && currentBrief(p) && (
        <OwnerBrief key={p.handoff.sample} p={p} api={api} select={select} stop={() => {
          stop();
          listenRef.current?.();
        }} />
      )}
      {(admin || p.reviewButtons) && track && routes.length > 0 && (
        <nav className="lp-routes" aria-label="Слушать по маршруту">
          {hasFinals && (
            <div className="lp-final" role="group" aria-label="Какой финал включить">
              {[false, true].map((open) => (
                <button key={String(open)} type="button" aria-pressed={open === openAir}
                  onClick={() => setOpenAir(open)}>
                  {open ? 'Без шатров' : 'С шатрами'}
                </button>
              ))}
            </div>
          )}
          {routes.map((r) => (
            <a key={r.id} className="lp-launch" href={(admin ? href(slug) : '/work/' + slug) + r.query}>
              <div>
                <strong>{r.title} · {clock(Math.round(r.duration))}</strong>
                <small>
                  {separateWalk
                    ? r.order.slice(0, -1).join(' → ') + ' → '
                    : <>{r.id.startsWith('museum') ? 'Музей → ' : ''}05–08 → {splitArrival && '08Б → '}</>}
                  {r.order.at(-1)} {r.id.startsWith('museum') ? 'с письмом' : 'без письма'}
                </small>
              </div>
              <span className="wk-cta wk-button">
                <Play />
                Слушать
              </span>
            </a>
          ))}
          {splitArrival || routes[0].entranceCue ? (
            <small>
              <a href={(admin ? href(slug) : '/work/' + slug) + routes[0].query + '&from=' + (separateWalk ? 'start' : '07')}>
                {separateWalk ? 'С начала после бюро' : 'Слушать правки с 07'}
              </a>
              {separateWalk && <> · <a href={(admin ? href(slug) : '/work/' + slug) + routes[1].query + '&from=start'}>
                С начала через музей
              </a></>}
              <br />
              {routes[0].entranceCue
                ? 'Паровозик и анекдот идут одной записью. У двери ведущий включает 10Б «Заходим внутрь».'
                : <>В плеере {splitArrival} идёт сразу за {routes[0].order.at(-3)}. На прогулке включите её по прибытии.</>}
              {hasFinals
                ? ' 09Б включайте по сигналу. В музейном финале письмо уже звучит. 11Б — запасная запись, второй раз её включать не нужно.'
                : <> Вручную включаются {routes[0].cues.join(', ')}.</>}
            </small>
          ) : (
            <small>Метки можно ставить на ходу. 07Б и 09Б включаются только вручную.</small>
          )}
        </nav>
      )}
      {(admin || p.reviewButtons) && track && !routes.length && (
        <a className="lp-launch" href={(admin ? href(slug) : '/work/' + slug) + '?listen=1'}>
          <div>
            <strong>
              {hasCues
                ? continuous.length ? 'Слушать основные сцены' : 'Выбрать запись'
                : p.focus === '6-9' ? 'Слушать сцены 6–9' : 'Слушать всё подряд'}
            </strong>
            <small>
              {continuous.length > 0 && (
                <>{recordings(continuous.length)} · {clock(Math.round(continuous.reduce((n, g) => n + g[0].duration, 0)))} · </>
              )}
              {hasCues && 'Вставки включаются вручную · '}
              {admin
                ? amount(
                    p.listen?.marks?.filter((m) => !m.cancelled && !m.applied).length || 0,
                    'метка',
                    'метки',
                    'меток',
                  ) + ' для агента'
                : 'Ставьте метки во время прослушивания'}
            </small>
          </div>
          <span className="wk-cta wk-button">
            <Play />
            {!admin
              ? 'Слушать'
              : series.some((g) => g[0].id === p.listen?.cursor?.track)
                ? 'Продолжить'
                : 'Начать'}
          </span>
        </a>
      )}
      {admin && (
        <Admin
          p={p}
          mutate={mutate}
          receive={receive}
          mode={mode}
          setMode={setMode}
          active={track}
          select={select}
        />
      )}
      {admin && p.questions?.length > 0 && (
        <Queue
          p={p}
          stopMain={stop}
          refresh={refresh}
          select={select}
          onError={onError}
          listenRef={listenRef}
        />
      )}
      {!track ? (
        <div className="wk-empty">
          <AudioLines />
          <h2>{admin ? 'Загрузи первую запись' : 'Здесь пока нет записей'}</h2>
          <p>
            {admin
              ? 'Добавь аудио и выбери, какие версии увидит заказчик.'
              : 'Студия готовит материалы для прослушивания.'}
          </p>
          {admin && (
            <button className="wk-cta" onClick={() => setMode('upload')}>
              <Upload />
              Загрузить
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="wk-layout">
            <aside className="wk-list">
              <div className="wk-row wk-between">
                <h2>Записи</h2>
                <span className="wk-light">
                  {routes.length ? 'Все версии · ' : ''}{clock(Math.round(series.reduce((n, g) => n + g[0].duration, 0)))}
                </span>
              </div>
              {canDownload && series.length > 1 && (
                <a className="wk-button wk-cta wk-save-all" href={api + '/downloads.zip'} download>
                  <Download aria-hidden="true" />
                  Скачать всё
                  <span>ZIP · {recordings(series.length)}{hasFinals ? ' + 4 плейлиста' : separateWalk && ' + 2 плейлиста'}</span>
                </a>
              )}
              {series.length > 5 && (
                <input
                  type="search"
                  placeholder="Найти запись"
                  aria-label="Найти запись"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
              )}
              {series.length > 1 && (
                <select
                  aria-label="К записи"
                  className="wk-jump"
                  value={track.series}
                  onChange={(e) => {
                    const t = series.find((g) => g[0].series === e.target.value)?.[0];
                    if (t) {
                      setFilter('');
                      select(t.id, 0, false);
                    }
                  }}
                >
                  {series.map((g) => (
                    <option value={g[0].series} key={g[0].series}>
                      {p.comments.some((c) => c.track === g[0].id && c.approved) ? '✓ ' : ''}
                      {g[0].title}{g[0].manualOnly ? ' · вручную' : ''} · {clock(Math.round(g[0].duration))}
                    </option>
                  ))}
                </select>
              )}
              <div className="wk-entries">
                {series.map((g, i) => {
                  const current = track.series === g[0].series,
                    t = current ? track : g[0],
                    open = p.comments.filter((c) => c.track === t.id && !c.done).length;
                  if (filter && !t.title.toLowerCase().includes(filter.trim().toLowerCase())) return null;
                  const playButton = (
                    <button
                      key={t.series}
                      className={'wk-item ' + (current ? 'wk-current' : '')}
                      aria-current={current ? 'true' : undefined}
                      onClick={() =>
                        current
                          ? toggle()
                          : select(
                              t.id,
                              Number((admin && p.state?.['resume.' + t.id]) || localRead(slug + '.' + t.id)) <
                                t.duration - 1
                                ? Number(
                                    (admin && p.state?.['resume.' + t.id]) || localRead(slug + '.' + t.id),
                                  ) || 0
                                : 0,
                              true,
                            )
                      }
                    >
                      <span className="wk-num">
                        {current ? (
                          playing ? (
                            <Pause />
                          ) : (
                            <Play />
                          )
                        ) : (
                          (routes.length && t.title.startsWith('Музей · ')) ? 'М' :
                          t.title.match(/^\d+[А-Я]{0,2}(?=\s)/)?.[0] || pad(i + 1)
                        )}
                      </span>
                      <span className="wk-grow">
                        <b>{t.title.replace(/^\d+[А-Я]{0,2}\s+(?:·\s*)?/, '')}</b>
                        <small>
                          {t.title.match(/^\d+[А-Я]{0,2}\s+/)?.[0] || ''} {g.length > 1 ? ' · v' + t.number : ''}
                          {t.manualOnly ? ' · вручную' : ''}
                          {admin && !t.shared ? ' · личная' : ''}
                          {open
                            ? ' · ' + open + ' к проверке'
                            : p.comments.some((c) => c.track === t.id && c.approved)
                              ? ' · ✓ согласовано'
                              : ''}
                        </small>
                      </span>
                      <span>{clock(Math.round(t.duration))}</span>
                    </button>
                  );
                  return canDownload && t.format ? (
                    <div key={t.series} className="wk-download-row">
                      {playButton}
                      <DownloadTrack track={t} compact />
                    </div>
                  ) : (
                    playButton
                  );
                })}
              </div>
            </aside>
            <section className="wk-detail" ref={box}>
              <div className="wk-panel wk-player">
                <div className="wk-row wk-between">
                  <span className="wk-label">
                    <i className={playing ? 'wk-pulse' : ''} />
                    {playing ? 'Сейчас звучит' : track.manualOnly ? 'Запуск вручную' : 'На прослушивании'}
                  </span>
                  <div className="wk-row">
                    {batch.length > 1 ? (
                      <select
                        aria-label="Версии"
                        className="wk-mini"
                        value={track.id}
                        onChange={(e) =>
                          select(
                            e.target.value,
                            Math.min(at, batch.find((t) => t.id === e.target.value)?.duration || 0),
                            playing,
                          )
                        }
                      >
                        {batch.map((t) => (
                          <option key={t.id} value={t.id}>
                            v{t.number} ·{' '}
                            {t.edition ? t.edition + (t.alignedTo ? '+' : '') + ' · ' : t.wav ? 'PRE · ' : ''}
                            {date(t.created)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="wk-tag">v{track.number}</span>
                    )}
                    {admin && (
                      <button
                        className="wk-ghost wk-ic"
                        title="Изменить подпись"
                        aria-label="Изменить подпись"
                        onClick={() => setEdit(!edit)}
                      >
                        <Pencil />
                      </button>
                    )}
                  </div>
                </div>
                <h2>{track.title}</h2>
                {track.description && <p>{track.description}</p>}
                {admin && edit && (
                  <form
                    className="wk-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (
                        await mutate({
                          action: 'track',
                          id: track.id,
                          ...Object.fromEntries(new FormData(e.currentTarget)),
                          manualOnly: e.currentTarget.elements.manualOnly.checked,
                        })
                      )
                        setEdit(false);
                    }}
                  >
                    <input
                      name="title"
                      aria-label="Название записи"
                      defaultValue={track.title}
                      required
                      maxLength={120}
                    />
                    <textarea
                      name="description"
                      maxLength={800}
                      aria-label="Описание записи"
                      defaultValue={track.description}
                    />
                    <label className="wk-todo">
                      <input name="manualOnly" type="checkbox" defaultChecked={!!track.manualOnly} />
                      Только вручную · пропускать при прослушивании подряд
                    </label>
                    <button>Сохранить подпись</button>
                  </form>
                )}
                <audio
                  ref={deck}
                  preload="metadata"
                  onPlaying={() => {
                    listenRef.current?.();
                    setPlay(true);
                  }}
                  onPause={() => setPlay(false)}
                  onEnded={() => {
                    setPlay(false);
                    localWrite(slug + '.' + track.id, '0');
                  }}
                  onError={(e) => {
                    if (e.currentTarget.getAttribute('src'))
                      problem('Аудио недоступно. Обновите страницу или запросите актуальную ссылку.');
                  }}
                  onTimeUpdate={(e) => {
                    setAt(e.currentTarget.currentTime || 0);
                  }}
                  onLoadedMetadata={(e) => {
                    if (resume.current > 0 && Math.abs(e.currentTarget.currentTime - resume.current) > 0.4)
                      e.currentTarget.currentTime = resume.current;
                    resume.current = 0;
                    e.currentTarget.playbackRate = rate;
                  }}
                />
                <div className="wk-wave">
                  {track.peaks?.length ? (
                    <svg
                      viewBox={'0 0 ' + track.peaks.length * 3 + ' 110'}
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      {bars.map((h, i) => (
                        <rect
                          key={i}
                          x={i * 3}
                          y={(110 - Math.max(3, h)) / 2}
                          rx={1}
                          width={2.1}
                          height={Math.max(3, h)}
                          fill={i / track.peaks.length < at / duration ? 'var(--accent)' : '#777b80'}
                        />
                      ))}
                    </svg>
                  ) : (
                    <div className="wk-progress">
                      <i style={{ width: (100 * at) / duration + '%' }} />
                    </div>
                  )}
                  <div className="wk-head" style={{ left: (100 * at) / duration + '%' }} />
                  <input
                    type="range"
                    aria-label="Время записи"
                    min="0"
                    max={duration}
                    step=".01"
                    value={Math.min(at, duration)}
                    onChange={(e) => seek(Number(e.target.value))}
                  />
                  {comments
                    .filter((c) => c.at !== null)
                    .map((c) => (
                      <button
                        className={'wk-dot ' + (c.done ? 'wk-done' : '')}
                        style={{ left: Math.min(99, (100 * c.at) / duration) + '%' }}
                        key={c.id}
                        aria-label={'Перейти к ' + precise(c.at)}
                        title={c.author + ' · ' + precise(c.at)}
                        onClick={() => seek(c.at, true)}
                      />
                    ))}
                </div>
                <div className="wk-row wk-between wk-numbers">
                  <b>{precise(at)}</b>
                  <Jump key={track.id} at={at} duration={duration} stop={stop} seek={seek} />
                  <small>{clock(Math.round(duration))}</small>
                </div>
                <div className="wk-controls">
                  <button
                    disabled={index === 0}
                    aria-label="Предыдущая запись"
                    onClick={() => next(-1, playing)}
                  >
                    <SkipBack />
                  </button>
                  <button onClick={() => seek(at - 5)} aria-label="На пять секунд назад">
                    −5
                  </button>
                  <button className="wk-play" aria-label={playing ? 'Пауза' : 'Слушать'} onClick={toggle}>
                    {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
                  </button>
                  <button onClick={() => seek(at + 5)} aria-label="На пять секунд вперёд">
                    +5
                  </button>
                  <button
                    disabled={index === series.length - 1}
                    aria-label="Следующая запись"
                    onClick={() => next(1, playing)}
                  >
                    <SkipForward />
                  </button>
                  <select
                    aria-label="Скорость"
                    value={rate}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      deck.current.playbackRate = v;
                      setRate(v);
                    }}
                  >
                    {[0.75, 1, 1.25, 1.5, 2].map((v) => (
                      <option key={v} value={v}>
                        {v}×
                      </option>
                    ))}
                  </select>
                </div>
                {canDownload && track.format && <DownloadTrack track={track} />}
                {admin && (
                  <div className="wk-row wk-wrapline wk-adminline">
                    <button
                      className="wk-ghost"
                      onClick={() => mutate(replace
                        ? { action: 'replaceAligned', id: track.id, previous: track.alignedTo }
                        : { action: 'visibility', id: track.id, value: !track.shared })}
                    >
                      {track.shared ? <Eye /> : <EyeOff />}
                      {track.shared ? 'Скрыть от клиента' : replace ? 'Заменить у клиента' : 'Показать клиенту'}
                    </button>
                    <button
                      className="wk-ghost"
                      onClick={() => {
                        setMode('version');
                        scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <Plus />
                      Версия
                    </button>
                    {track.wav && (
                      <a className="wk-link" href={api + '/resources/' + track.wav} download>
                        <Download /> WAV 24 бит
                      </a>
                    )}
                    <a
                      href={mediaUrl}
                      download={
                        track.title +
                        '.' +
                        ({
                          'audio/mpeg': 'mp3',
                          'audio/mp4': 'm4a',
                          'audio/ogg': 'ogg',
                          'audio/flac': 'flac',
                        }[track.mime] || 'wav')
                      }
                      className="wk-link"
                      aria-label="Скачать"
                    >
                      <Download />
                    </a>
                  </div>
                )}
              </div>
              <div className="wk-panel wk-compose">
                <div className="wk-row wk-between wk-wrapline">
                  <h3>Комментарий</h3>
                  <button type="button" className="wk-stamp" onClick={capture}>
                    <Timer />
                    Отметить {precise(at)}
                  </button>
                </div>
                <p>
                  {timeFeedback
                    ? stamp !== null
                      ? 'Время сохранено. Чтобы выбрать другой момент, нажмите «Отметить» на нужной секунде.'
                      : wholeTrack || note
                        ? 'Комментарий ко всей записи. Для точной привязки нажмите «Отметить».'
                        : 'Нажмите на поле во время прослушивания. Запись остановится, а время добавится к комментарию.'
                    : 'Поставьте запись на нужный момент и нажмите «Отметить». Без отметки отзыв относится ко всей записи.'}
                </p>
                {!admin && (
                  <input
                    ref={author}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="given-name"
                    placeholder="Ваше имя"
                    maxLength={60}
                    aria-label="Ваше имя"
                  />
                )}
                {stamp !== null && (
                  <div className="wk-row">
                    <button className="wk-tag is-bright" onClick={() => seek(stamp, true)}>
                      <Play />
                      {precise(stamp)}
                    </button>
                    <button
                      className={timeFeedback ? 'wk-ghost' : 'wk-ghost wk-ic'}
                      aria-label={timeFeedback ? 'Ко всей записи' : 'Убрать привязку'}
                      onClick={() => {
                        setStamp(null);
                        setWholeTrack(true);
                      }}
                    >
                      <X />
                      {timeFeedback && 'Ко всей записи'}
                    </button>
                  </div>
                )}
                <textarea
                  ref={field}
                  rows={3}
                  maxLength={2400}
                  aria-label="Текст комментария"
                  onFocus={markOnFocus}
                  placeholder={
                    admin && privateNote ? 'Личная заметка по монтажу' : 'Что стоит изменить в этой записи?'
                  }
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    requestId.current = null;
                    tell('');
                  }}
                />
                <div className="wk-row wk-between wk-wrapline">
                  {admin ? (
                    <label className="wk-row">
                      <input checked={privateNote} type="checkbox" onChange={(e) => priv(e.target.checked)} />
                      <LockKeyhole />
                      Только мне
                    </label>
                  ) : (
                    <button className="wk-ghost" disabled={busy || approved} onClick={() => submit(true)}>
                      <CheckCheck />
                      {approved ? 'Согласовано' : 'Согласовать версию'}
                    </button>
                  )}
                  <button className="wk-cta" disabled={busy || !note.trim()} onClick={() => submit(false)}>
                    <Send />
                    {admin && privateNote ? 'Сохранить' : 'Отправить'}
                  </button>
                </div>
                {status && (
                  <span className="wk-success" role="status">
                    {status}
                  </span>
                )}
                {err && <p role="alert">{err}</p>}
              </div>
              <div className="wk-feed">
                <div className="wk-row wk-between">
                  <h3>
                    Обсуждение <small>· {comments.length}</small>
                  </h3>
                  <button
                    className="wk-ic wk-ghost"
                    title="Обновить"
                    aria-label="Обновить комментарии"
                    onClick={refresh}
                  >
                    <RefreshCw />
                  </button>
                </div>
                {!comments.length && <p>У этой версии пока нет комментариев.</p>}
                {comments.map((c) => (
                  <div key={c.id} className="wk-comment">
                    <div className="wk-row wk-wrapline">
                      <b>{c.author}</b>
                      {c.at !== null && (
                        <button className="wk-stamp" onClick={() => seek(c.at, true)}>
                          <Play />
                          {precise(c.at)}
                        </button>
                      )}
                      {c.private && <LockKeyhole />}
                      <small>{date(c.created)}</small>
                      {c.approved ? (
                        <span className="wk-tag is-bright">Согласовано</span>
                      ) : c.done && !c.staff ? (
                        <span className="wk-tag">Исправлено</span>
                      ) : null}
                    </div>
                    <p>{c.text}</p>
                    {admin && !c.approved && (!c.staff || c.private) && (
                      <button
                        className="wk-ghost"
                        onClick={() => mutate({ action: 'resolve', id: c.id, done: !c.done })}
                      >
                        <Check />
                        {c.done ? 'Вернуть в работу' : 'Выполнено'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
          {playing && (
            <div className="wk-floating">
              <div className="wk-wrap wk-row">
                <button className="wk-ic" onClick={toggle}>
                  <Pause />
                </button>
                <button
                  className="wk-jump wk-grow"
                  onClick={() => box.current.scrollIntoView({ block: 'start', behavior: 'smooth' })}
                >
                  {track.title}
                </button>
                <span>{clock(at)}</span>
                <button className="wk-stamp" onClick={capture}>
                  <Timer />
                  Отметить
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
export default function Work() {
  const [data, setData] = useState(null),
    [login, needLogin] = useState(false),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  const receive = useCallback((next) => {
    setData((prev) => (!prev || Array.isArray(next) || next.rev >= prev.rev ? next : prev));
    setError('');
    needLogin(false);
  }, []);
  const onError = useCallback((e) => {
    if (e.status === 401 && admin) {
      needLogin(true);
      setData(null);
    } else if (e.status === 403 || e.status === 404) {
      setData(null);
      setError(admin ? 'Такой проект не найден.' : 'Попросите у студии действующую ссылку на проект.');
    } else setError('Не удалось синхронизировать данные. Проверьте подключение.');
  }, []);
  const load = useCallback(async () => {
    if (!slug && !admin) {
      setLoading(false);
      return;
    }
    const key = admin ? null : projectKey();
    try {
      const p = key ? await req(api + '/open', { key }) : await req();
      receive(p);
      if (key) history.replaceState(null, '', location.pathname + location.search);
      document.title = (p.title || 'Проекты') + ' · MUVS Work';
    } catch (e) {
      onError(e);
    } finally {
      setLoading(false);
    }
  }, [onError, receive]);
  useEffect(() => {
    document.getElementById('splash-screen')?.remove();
    document.documentElement.classList.add('work-page');
    document.title = 'MUVS Work';
    const meta = document.createElement('meta');
    meta.name = 'referrer';
    meta.content = 'no-referrer';
    document.head.appendChild(meta);
    load();
    const interval = setInterval(() => {
      if (!document.hidden && !login) load();
    }, 20000);
    const check = () => {
      if (!document.hidden && !login) load();
    };
    window.addEventListener('focus', check);
    window.addEventListener('hashchange', load);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', check);
      window.removeEventListener('hashchange', load);
      meta.remove();
    };
  }, [load, login]);
  return (
    <main className="wk">
      <Header project={slug} />
      {login ? (
        <Pin onEnter={load} />
      ) : loading ? (
        <div className="wk-empty">Открываю студию…</div>
      ) : !data ? (
        <div className="wk-empty">
          <FolderOpen />
          <h2>{error ? 'Проект недоступен' : 'Прослушивание по ссылке'}</h2>
          <p>{error || 'Откройте ссылку, которую вам прислала студия.'}</p>
          {error && <button onClick={load}>Повторить</button>}
          {admin && <a href="/admin/work">К проектам</a>}
        </div>
      ) : (
        <>
          {error && (
            <div className="wk-wrap" role="alert">
              {error}
            </div>
          )}
          {slug ? (
            (admin || data.reviewButtons) &&
            new URLSearchParams(location.search).get('listen') === '1' &&
            data.tracks?.length ? (
              <Listening
                p={data}
                api={api}
                back={admin ? href(slug) : '/work/' + slug}
                reviewer={!admin}
                author={!admin ? localRead('author') : ''}
              />
            ) : (
              <Review p={data} receive={receive} refresh={load} onError={onError} />
            )
          ) : (
            <ProjectList list={data} />
          )}
        </>
      )}
    </main>
  );
}
