import React, { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { albumSession, claimAudioFocus, onAudioFocus } from '../../audio/albumSession';
import { createAlbumTransport, getTrackUrl } from '../../audio/albumTransport';
import AlbumPitchWave from './AlbumPitchWave';
import { keyboardSeek } from '../../utils/playerSeek';
import { AlbumGlassRefraction } from './AlbumGlassRefraction';
import { useAlbumGlassRefraction } from './useAlbumGlassRefraction';
import { albumGlassStyle } from '../../utils/albumGlassOptics';
import './AlbumPlayer.css';
import { useSiteLanguage } from '../../utils/useSiteLanguage';

const RiverDoor = React.lazy(() => import('../river/RiverDoor'));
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

const AlbumPlayer = ({ releases = [], disabled = false }) => {
    const ru = useSiteLanguage() === 'ru';
    const navigate = useNavigate();
    const location = useLocation();
    const [transport] = useState(() => createAlbumTransport({ acquireFocus: () => claimAudioFocus('album') }));
    const { scene, revision } = useSyncExternalStore(albumSession.subscribe, albumSession.view);
    const { release, tracks, index, playing, retained, current, duration, muted } =
        useSyncExternalStore(transport.subscribe, transport.snapshot);

    const panelRef = useRef(null);
    const wrapRef = useRef(null);
    const drawerRef = useRef(null);
    const playlistRef = useRef(null);
    const browseRef = useRef(null);
    const detailsId = `${useId()}-playlist`;
    const panelId = `${detailsId}-panel`;
    const viewKey = `${location.key}:${revision}`;
    const [popup, setPopup] = useState(null);
    const [drawerState, setDrawerState] = useState(null);
    const drawer = drawerState?.key === viewKey ? drawerState.kind : null;
    const setDrawer = (kind) => setDrawerState(kind ? { kind, key: viewKey } : null);
    const floating = !scene && retained;
    const mini = floating && popup !== viewKey;
    const visible = !disabled && (scene || retained) && tracks.length > 0;
    const count = tracks.length;
    const track = tracks[index];
    const url = getTrackUrl(track);
    const progress = duration > 0 ? Math.min(1, current / duration) : 0;
    const cover = release?.albumCoverImage || release?.coverImage || release?.cover || '';
    const browseReleases = scene?.releases || releases.filter(item => item.active !== false).sort((a, b) => (a.order || 0) - (b.order || 0));
    const optics = useAlbumGlassRefraction(panelRef, Boolean(visible), mini ? 'mini' : 'full');

    useLayoutEffect(() => {
        transport.followScene(disabled ? null : scene?.release ?? null);
        if (disabled) transport.dismiss();
    }, [transport, disabled, scene]);
    useEffect(() => onAudioFocus(source => {
        if (source !== 'album') transport.pause();
    }), [transport]);
    useEffect(() => () => transport.dispose(), [transport]);

    useEffect(() => {
        if (!drawer) return undefined;
        (drawerRef.current?.querySelector('[aria-current="true"]') || drawerRef.current?.querySelector('button'))?.focus();
        const onOutside = (event) => {
            if (!wrapRef.current?.contains(event.target)) setDrawerState(null);
        };
        document.addEventListener('pointerdown', onOutside);
        return () => document.removeEventListener('pointerdown', onOutside);
    }, [drawer]);

    const seek = (event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        transport.seek((event.clientX - rect.left) / rect.width);
        event.currentTarget.focus({ preventScroll: true });
    };
    const seekKey = (event) => {
        const position = keyboardSeek(event.key, progress, duration);
        if (position === null) return;
        event.preventDefault();
        event.stopPropagation();
        transport.seek(position);
    };

    const popPlayer = (open) => {
        setPopup(open ? viewKey : null);
        setDrawer(null);
        requestAnimationFrame(() => wrapRef.current?.querySelector(open ? '.ap-play' : '.ap-speaker')?.focus({ preventScroll: true }));
    };

    const closeDrawer = () => {
        setDrawer(null);
        (drawer === 'releases' ? browseRef : playlistRef).current?.focus({ preventScroll: true });
    };
    const toggleDrawer = (kind) => {
        if (drawer === kind) closeDrawer();
        else setDrawer(kind);
    };

    if (!visible) return null;

    const chooseRelease = (item, i) => {
        closeDrawer();
        transport.chooseRelease(item);
        if (scene) scene.select(i);
        else {
            const slug = String(item.slug || item.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            if (slug) navigate(`/${slug}`);
        }
    };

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
        <>
        {scene?.journey && scene.release === release && (track?.id === 'veiled-shanti-roko' || liveTitle === 'Shanti Koto') && (
            <React.Suspense fallback={null}>
                <RiverDoor journey={scene.journey} playing={playing} transport={transport} ru={ru} url={url} />
            </React.Suspense>
        )}
        <AlbumPitchWave url={url} playing={playing} readTime={transport.audioTime} />
        <div ref={wrapRef}
            className={`ap-wrap${floating ? ' ap-wrap--floating' : ''}${mini ? ' ap-wrap--mini' : ''}`}
            style={albumGlassStyle} onKeyDown={(event) => {
            if (event.key === 'Escape' && (drawer || (floating && !mini))) {
                event.preventDefault();
                event.stopPropagation();
                if (drawer) closeDrawer();
                else popPlayer(false);
            }
        }}>
            <div className="ap-sheen" aria-hidden="true" />
            <div ref={panelRef} id={panelId}
                className={`ap${optics ? ' ap--refractive' : ''}${mini ? ' ap--mini' : ''}`}
                style={optics ? { '--ap-glass-filter': `url("#${optics.id}")` } : undefined}>
                {optics && <AlbumGlassRefraction map={optics} />}
                {mini ? <button type="button" className="ap-btn ap-speaker" onClick={() => popPlayer(true)}
                    aria-label={ru ? 'Открыть плеер' : 'Open player'} aria-expanded="false" aria-controls={panelId}>
                    <VolIcon muted={muted || !playing} />
                </button> : <>
                <div className="ap-top">
                    <div className="ap-cover" aria-hidden="true">
                        {cover && <img src={cover} alt="" decoding="async" />}
                    </div>
                    <div className="ap-meta">
                        <div className="ap-track-title" title={liveTitle} aria-live="polite">{liveTitle}</div>
                        <div className="ap-release-title" title={trackContext}>{trackContext}</div>
                    </div>
                    <div className="ap-tools">
                        {drawerTrigger('tracks', playlistRef, ru ? 'Треки релиза' : 'Tracklist', <PlaylistIcon />)}
                        {floating && <button type="button" className="ap-btn" onClick={() => popPlayer(false)}
                            aria-label={ru ? 'Свернуть плеер' : 'Minimize player'} aria-expanded="true" aria-controls={panelId}>
                            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                                <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />
                            </svg>
                        </button>}
                    </div>
                </div>
                <div className="ap-timeline">
                    <span className="ap-time" aria-hidden="true">{fmt(current)}</span>
                    {seekBar}
                    <span className="ap-time" aria-hidden="true">{fmt(duration)}</span>
                </div>
                <div className="ap-controls">
                    {drawerTrigger('releases', browseRef, ru ? 'Все релизы' : 'All releases', <BurgerIcon />)}
                    <div className="ap-transport">
                        <button type="button" className="ap-btn" onClick={() => transport.step(-1)} disabled={count < 2}
                            aria-label={ru ? 'Предыдущий трек' : 'Previous track'}><PrevIcon /></button>
                        <button type="button" className={`ap-btn ap-play${playing ? '' : ' ap-play--paused'}`} onClick={transport.toggle} disabled={!url}
                            aria-label={playing ? (ru ? 'Пауза' : 'Pause') : (ru ? 'Воспроизвести' : 'Play')}>
                            {playing ? <PauseIcon /> : <PlayIcon />}
                        </button>
                        <button type="button" className="ap-btn" onClick={() => transport.step(1)} disabled={count < 2}
                            aria-label={ru ? 'Следующий трек' : 'Next track'}><NextIcon /></button>
                    </div>
                    {floating && !playing ? (
                        <button type="button" className="ap-btn" onClick={() => { setPopup(null); transport.dismiss(); }}
                            aria-label={ru ? 'Закрыть плеер' : 'Close player'}><CloseIcon /></button>
                    ) : (
                        <button type="button" className="ap-btn ap-volume" onClick={transport.toggleMute}
                            aria-label={muted ? (ru ? 'Включить звук' : 'Unmute') : (ru ? 'Выключить звук' : 'Mute')}><VolIcon muted={muted} /></button>
                    )}
                </div>
                </>}
            </div>

            <section ref={drawerRef} id={detailsId} className="ap-drawer" hidden={!drawer || mini} aria-label={drawerTitle}>
                {drawer && !mini && <>
                    <div className="ap-drawer-top">
                        <h2>{drawerTitle}</h2>
                        <button type="button" className="ap-btn" onClick={closeDrawer}
                            aria-label={ru ? 'Закрыть список' : 'Close list'}><CloseIcon /></button>
                    </div>
                    <ul className="ap-list">
                        {drawer === 'releases' ? browseReleases.map((r, i) => (
                            <li key={r.id ?? i}>
                                <button
                                    type="button"
                                    className="ap-row"
                                    onClick={() => chooseRelease(r, i)}
                                    aria-current={r === release ? 'true' : undefined}
                                >
                                    <span className="ap-row-title">{(ru ? r.titleRu : '') || r.title}</span>
                                    {r === release && <span className="ap-row-mark" aria-hidden="true" />}
                                </button>
                            </li>
                        )) : tracks.map((t, i) => {
                            const active = i === index;
                            return (
                                <li key={t.id ?? i}>
                                    <button
                                        type="button"
                                        className="ap-row"
                                        onClick={() => transport.pick(i)}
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
        </>
    );
};

export default AlbumPlayer;
