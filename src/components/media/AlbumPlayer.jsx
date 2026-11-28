import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { keyboardSeek } from '../../utils/playerSeek';
import { AlbumGlassRefraction } from './AlbumGlassRefraction';
import { useAlbumGlassRefraction } from './useAlbumGlassRefraction';
import { albumGlassStyle } from '../../utils/albumGlassOptics';
import './AlbumPlayer.css';
import { useSiteLanguage } from '../../utils/useSiteLanguage';

const getTrackUrl = (t) => t?.audioFile || t?.audioUrl || t?.audio || t?.url || '';
const getTrackTitle = (t, i) => t?.title || `TRACK ${String(i + 1).padStart(2, '0')}`;

const fmt = (s) => {
    if (!isFinite(s) || s < 0) return '0:00';
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
};

const PlayIcon = () => (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 5 L19 12 L8 19 Z" fill="currentColor" /></svg>
);
const PauseIcon = () => (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="7" y="5" width="3.5" height="14" rx="1" fill="currentColor" /><rect x="13.5" y="5" width="3.5" height="14" rx="1" fill="currentColor" /></svg>
);
const PrevIcon = () => (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 6 V18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><path d="M18 6 L9 12 L18 18 Z" fill="currentColor" /></svg>
);
const NextIcon = () => (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M17 6 V18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /><path d="M6 6 L15 12 L6 18 Z" fill="currentColor" /></svg>
);
const VolIcon = ({ muted }) => (
    muted ? (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9 H7 L11 5 V19 L7 15 H4 Z" fill="currentColor" /><path d="M15 9 L20 15 M20 9 L15 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
    ) : (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9 H7 L11 5 V19 L7 15 H4 Z" fill="currentColor" /><path d="M14.5 8.5 A5 5 0 0 1 14.5 15.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" /><path d="M17 6 A8.5 8.5 0 0 1 17 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" /></svg>
    )
);
const BurgerIcon = () => (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="M4 7 H20 M4 12 H20 M4 17 H20" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
);
const PlaylistIcon = () => (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path d="M3 11v2m4-6v10m5-14v18m5-14v10m4-6v2" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
);
const CloseIcon = () => (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="m7 7 10 10M17 7 7 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
);

const AlbumPlayer = ({ release, releases = [], currentReleaseIndex = 0, onReleaseSelect, suspendPlayback = false }) => {
    const ru = useSiteLanguage() === 'ru';
    const audioRef = useRef(null);
    const panelRef = useRef(null);
    const playOnLoadRef = useRef(false);
    const wrapRef = useRef(null);
    const drawerRef = useRef(null);
    const playlistRef = useRef(null);
    const browseRef = useRef(null);
    const detailsId = `${useId()}-playlist`;

    const tracks = (release?.tracks || []).filter((track) => Boolean(getTrackUrl(track)));
    const cover = release?.albumCoverImage || release?.coverImage || release?.cover || '';
    const releaseId = release?.id ?? release?.title ?? '';

    const [index, setIndex] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [progress, setProgress] = useState(0);
    const [current, setCurrent] = useState(0);
    const [duration, setDuration] = useState(0);
    const [muted, setMuted] = useState(false);
    const [drawer, setDrawer] = useState(null);

    useEffect(() => {
        if (!drawer) return undefined;
        (drawerRef.current?.querySelector('[aria-current="true"]') || drawerRef.current?.querySelector('button'))?.focus();
        const onOutside = (event) => {
            if (!wrapRef.current?.contains(event.target)) setDrawer(null);
        };
        document.addEventListener('pointerdown', onOutside);
        return () => document.removeEventListener('pointerdown', onOutside);
    }, [drawer]);

    useEffect(() => {
        if (!suspendPlayback) return;
        setDrawer(null);
        playOnLoadRef.current = false;
        audioRef.current?.pause();
    }, [suspendPlayback]);

    const count = tracks.length;
    const optics = useAlbumGlassRefraction(panelRef, count > 0);
    const track = count ? tracks[Math.min(index, count - 1)] : null;
    const url = getTrackUrl(track);

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const a = new Audio();
        a.preload = 'metadata';
        audioRef.current = a;
        return () => { try { a.pause(); a.src = ''; } catch { /* ignore */ } };
    }, []);

    useEffect(() => {
        playOnLoadRef.current = false;
        setIndex(0);
        setPlaying(false);
        setProgress(0);
        setCurrent(0);
        setDuration(0);
        setDrawer(null);
    }, [releaseId]);

    useEffect(() => {
        const a = audioRef.current;
        if (!a) return undefined;
        const onTime = () => {
            setCurrent(a.currentTime);
            setProgress(a.duration > 0 ? a.currentTime / a.duration : 0);
        };
        const onMeta = () => setDuration(a.duration || 0);
        const onPlay = () => setPlaying(true);
        const onPause = () => setPlaying(false);
        const onEnd = () => {
            if (count > 1) { playOnLoadRef.current = true; setIndex((i) => (i + 1) % count); }
            else { setPlaying(false); }
        };
        a.addEventListener('timeupdate', onTime);
        a.addEventListener('loadedmetadata', onMeta);
        a.addEventListener('play', onPlay);
        a.addEventListener('pause', onPause);
        a.addEventListener('ended', onEnd);
        return () => {
            a.removeEventListener('timeupdate', onTime);
            a.removeEventListener('loadedmetadata', onMeta);
            a.removeEventListener('play', onPlay);
            a.removeEventListener('pause', onPause);
            a.removeEventListener('ended', onEnd);
        };
    }, [count]);

    useEffect(() => {
        const a = audioRef.current;
        if (!a) return;
        setProgress(0);
        setCurrent(0);
        setDuration(0);
        if (!url) { try { a.pause(); a.removeAttribute('src'); a.load(); } catch { /* ignore */ } return; }
        try {
            a.src = url;
            a.load();
            if (playOnLoadRef.current) {
                playOnLoadRef.current = false;
                a.play().catch(() => setPlaying(false));
            }
        } catch { /* ignore */ }
    }, [url]);

    const toggle = useCallback(() => {
        const a = audioRef.current;
        if (!a || !url) return;
        if (a.paused) a.play().catch(() => setPlaying(false));
        else a.pause();
    }, [url]);

    const next = useCallback(() => {
        if (count < 2) return;
        playOnLoadRef.current = !audioRef.current?.paused;
        setIndex((i) => (i + 1) % count);
    }, [count]);

    const prev = useCallback(() => {
        if (count < 2) return;
        playOnLoadRef.current = !audioRef.current?.paused;
        setIndex((i) => (i - 1 + count) % count);
    }, [count]);

    const playIndex = useCallback((i) => {
        if (i === index) { toggle(); return; }
        playOnLoadRef.current = true;
        setIndex(i);
    }, [index, toggle]);

    const seek = useCallback((e) => {
        const a = audioRef.current;
        if (!a || !Number.isFinite(a.duration) || a.duration <= 0) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const rel = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        a.currentTime = rel * a.duration;
        setProgress(rel);
        setCurrent(a.currentTime);
        e.currentTarget.focus({ preventScroll: true });
    }, []);

    const seekKey = useCallback((event) => {
        const a = audioRef.current;
        if (!a) return;
        const position = keyboardSeek(event.key, a.duration > 0 ? a.currentTime / a.duration : 0, a.duration);
        if (position === null) return;
        event.preventDefault();
        event.stopPropagation();
        a.currentTime = position * a.duration;
        setProgress(position);
        setCurrent(a.currentTime);
    }, []);

    const toggleMute = useCallback(() => {
        const a = audioRef.current;
        if (!a) return;
        a.muted = !a.muted;
        setMuted(a.muted);
    }, []);

    const closeDrawer = () => {
        setDrawer(null);
        (drawer === 'releases' ? browseRef : playlistRef).current?.focus({ preventScroll: true });
    };
    const toggleDrawer = (kind) => {
        if (drawer === kind) closeDrawer();
        else setDrawer(kind);
    };

    if (!count) return null;

    const liveTitle = getTrackTitle(track, index);
    const releaseTitle = (ru ? release?.titleRu : '') || release?.title || '';
    const trackContext = liveTitle === releaseTitle
        ? (ru ? `Трек ${index + 1} из ${count}` : `Track ${index + 1} of ${count}`)
        : releaseTitle;
    const drawerTitle = drawer === 'releases'
        ? (ru ? 'Все релизы' : 'All releases')
        : (ru ? 'Треки релиза' : 'Tracklist');

    const seekBar = (
        <div
            className="ap-seek"
            role="slider"
            tabIndex={0}
            aria-label={ru ? 'Позиция в треке' : 'Track position'}
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            aria-valuetext={`${fmt(current)} ${ru ? 'из' : 'of'} ${fmt(duration)}`}
            aria-disabled={!Number.isFinite(duration) || duration <= 0}
            onClick={seek}
            onKeyDown={seekKey}
        >
            <div className="ap-seek-track">
                <div className="ap-seek-fill" style={{ width: `${progress * 100}%` }} />
                <div className="ap-seek-handle" style={{ left: `${progress * 100}%` }} />
            </div>
        </div>
    );

    const drawerTrigger = (kind, ref, label, icon) => (
        <button
            type="button"
            ref={ref}
            className={`ap-btn ap-${kind}-button${drawer === kind ? ' ap-btn--active' : ''}`}
            onClick={() => toggleDrawer(kind)}
            aria-label={label}
            title={label}
            aria-expanded={drawer === kind}
            aria-controls={detailsId}
        >
            {icon}
        </button>
    );

    return (
        <div ref={wrapRef} className="ap-wrap" style={albumGlassStyle} onKeyDown={(event) => {
            if (event.key === 'Escape' && drawer) {
                event.preventDefault();
                event.stopPropagation();
                closeDrawer();
            }
        }}>
            <div ref={panelRef}
                className={`ap${optics ? ' ap--refractive' : ''}`}
                style={optics ? { '--ap-glass-filter': `url("#${optics.id}")` } : undefined}>
                {optics && <AlbumGlassRefraction map={optics} />}
                <div className="ap-top">
                    <div className="ap-cover" aria-hidden="true">
                        {cover && <img src={cover} alt="" decoding="async" />}
                    </div>
                    <div className="ap-meta">
                        <div className="ap-track-title" title={liveTitle} aria-live="polite">{liveTitle}</div>
                        <div className="ap-release-title" title={trackContext}>{trackContext}</div>
                    </div>
                    {drawerTrigger('tracks', playlistRef, ru ? 'Треки релиза' : 'Tracklist', <PlaylistIcon />)}
                </div>
                <div className="ap-timeline">
                    <span className="ap-time" aria-hidden="true">{fmt(current)}</span>
                    {seekBar}
                    <span className="ap-time" aria-hidden="true">{fmt(duration)}</span>
                </div>
                <div className="ap-controls">
                    {drawerTrigger('releases', browseRef, ru ? 'Все релизы' : 'All releases', <BurgerIcon />)}
                    <div className="ap-transport">
                        <button type="button" className="ap-btn" onClick={prev} disabled={count < 2}
                            aria-label={ru ? 'Предыдущий трек' : 'Previous track'}><PrevIcon /></button>
                        <button type="button" className={`ap-btn ap-play${playing ? '' : ' ap-play--paused'}`} onClick={toggle} disabled={!url}
                            aria-label={playing ? (ru ? 'Пауза' : 'Pause') : (ru ? 'Воспроизвести' : 'Play')}>
                            {playing ? <PauseIcon /> : <PlayIcon />}
                        </button>
                        <button type="button" className="ap-btn" onClick={next} disabled={count < 2}
                            aria-label={ru ? 'Следующий трек' : 'Next track'}><NextIcon /></button>
                    </div>
                    <button type="button" className="ap-btn ap-volume" onClick={toggleMute}
                        aria-label={muted ? (ru ? 'Включить звук' : 'Unmute') : (ru ? 'Выключить звук' : 'Mute')}><VolIcon muted={muted} /></button>
                </div>
            </div>

            <section ref={drawerRef} id={detailsId} className="ap-drawer" hidden={!drawer} aria-label={drawerTitle}>
                {drawer && <>
                    <div className="ap-drawer-top">
                        <h2>{drawerTitle}</h2>
                        <button type="button" className="ap-btn" onClick={closeDrawer}
                            aria-label={ru ? 'Закрыть список' : 'Close list'}><CloseIcon /></button>
                    </div>
                    <ul className="ap-list">
                        {drawer === 'releases' ? releases.map((r, i) => (
                            <li key={r.id ?? i}>
                                <button
                                    type="button"
                                    className="ap-row"
                                    onClick={() => { closeDrawer(); onReleaseSelect?.(i); }}
                                    aria-current={i === currentReleaseIndex ? 'true' : undefined}
                                >
                                    <span className="ap-row-title">{(ru ? r.titleRu : '') || r.title}</span>
                                    {i === currentReleaseIndex && <span className="ap-row-mark" aria-hidden="true" />}
                                </button>
                            </li>
                        )) : tracks.map((t, i) => {
                            const active = i === index;
                            return (
                                <li key={t.id ?? i}>
                                    <button
                                        type="button"
                                        className="ap-row"
                                        onClick={() => playIndex(i)}
                                        aria-current={active ? 'true' : undefined}
                                        aria-pressed={active && playing}
                                    >
                                        <span className="ap-row-number" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                                        <span className="ap-row-title">{getTrackTitle(t, i)}</span>
                                        {active && (playing ? <PlaylistIcon /> : <span className="ap-row-mark" aria-hidden="true" />)}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </>}
            </section>
        </div>
    );
};

export default AlbumPlayer;
