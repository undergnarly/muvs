import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CheckCheck, ChevronDown, Pause, Play } from 'lucide-react';
import { currentVersions } from './playlist';
import './ownerBrief.css';

const clock = (s) => [Math.floor(s / 60), Math.floor(s % 60)].map(n => String(n).padStart(2, '0')).join(':');

// A listening guide belongs to one exact set of versions. Hide stale excerpts on a new upload.
export function currentBrief(p) {
  const b = p.handoff;
  if (!b?.items?.length || !b.tracks?.length || !b.seconds || !b.sample || !b.handled?.length) return null;
  const ids = new Set(currentVersions(p.tracks).map(t => t.id));
  if (ids.size !== b.tracks.length || !b.tracks.every(id => ids.has(id))) return null;
  if (b.items.some(v => !ids.has(v.track) || !(v.start >= 0 && v.start < b.seconds))) return null;
  return b;
}

export default function OwnerBrief({ p, api, select, stop }) {
  const [at, seek] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, warn] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const deck = ref.current;
    if (location.hash === '#summary') document.getElementById('summary')?.scrollIntoView({ block: 'start' });
    const release = (ev) => {
      if (ev.target !== deck && ev.target instanceof HTMLMediaElement) deck?.pause();
    };
    document.addEventListener('play', release, true);
    return () => {
      deck?.pause();
      document.removeEventListener('play', release, true);
    };
  }, []);
  const b = currentBrief(p);
  if (!b) return null;
  const current = b.items.filter(v => v.start <= at).at(-1) || b.items[0];
  const pending = p.comments.filter(v => !v.done && !v.approved && b.tracks.includes(v.track));
  const addressed = b.handled.filter(id => !p.comments.some(c => c.id === id && !c.done)).length;
  const custom = p.tasks?.some(t => !t.done && !b.tasks?.includes(t.id));
  const done = !custom && !pending.length && !p.questions?.length && addressed === b.handled.length;
  const play = (start) => {
    const audio = ref.current;
    warn(false);
    stop();
    if (Number.isFinite(start)) audio.currentTime = start;
    audio.play().catch(e => { if (e.name !== 'AbortError') warn(true); });
  };
  return (
    <section className="wk-brief" id="summary" aria-label="Итог правок">
      <audio ref={ref} src={api + '/resources/' + encodeURIComponent(b.sample)}
        preload="none" onPlaying={() => { warn(false); setPlaying(true); }} onPause={() => setPlaying(false)}
        onTimeUpdate={e => seek(Math.min(b.seconds, e.currentTarget.currentTime))}
        onEnded={() => { setPlaying(false); seek(0); }}
        onError={() => warn(true)} />
      <div>
        <div className="wk-label"><CheckCheck /> Правки · {addressed} из {b.handled.length}</div>
        <h2>{done ? 'От тебя решений не требуется' : 'Итоги последнего монтажа'}</h2>
        <p>{b.answered}</p>
        {!!pending.length && <p role="status">Новые замечания в разделе «Правки» · {pending.length}</p>}
        {custom && <p>Есть дополнительные задачи в чек-листе.</p>}
      </div>
      <div className="wk-brief-player">
        <button type="button" className="wk-cta" onClick={() => playing ? ref.current.pause() : play(at >= b.seconds ? 0 : at)}>
          {playing ? <Pause /> : <Play />}
          {playing ? 'Пауза' : at > 0 ? 'Продолжить' : 'Слушать только правки'} · {clock(b.seconds)}
        </button>
        <div className="wk-brief-line"><span>{current.label}</span><time>{clock(at)}</time></div>
        <input type="range" min="0" max={b.seconds} step=".1" aria-label="Позиция в подборке"
          aria-valuetext={clock(at)} value={at}
          onChange={e => { const v = Number(e.target.value); ref.current.currentTime = v; seek(v); }} />
        {error && <p role="alert">Подборка не загрузилась. Ниже можно открыть любой момент в сцене.</p>}
      </div>
      <details>
        <summary><ChevronDown />По желанию · выбрать фрагмент или оставить правку</summary>
        {b.items.map(v => (
          <div className="wk-clip" key={v.start} data-active={v === current && playing}>
            <button type="button" className="wk-ghost" onClick={() => playing && v === current ? ref.current.pause() : play(v.start)}>
              {playing && v === current ? <Pause /> : <Play />} <time>{clock(v.start)}</time> <span>{v.label}</span>
            </button>
            <button type="button" aria-label={v.label + ' в сцене с ' + clock(v.at)} onClick={() => {
              ref.current.pause();
              select(v.track, v.at, true);
            }}>В сцене <ArrowUpRight /></button>
          </div>
        ))}
        <p>«В сцене» открывает полную запись в нужном месте. Там можно поставить комментарий с точным временем.</p>
      </details>
    </section>
  );
}
