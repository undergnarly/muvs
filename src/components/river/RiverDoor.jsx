import { useCallback, useEffect, useRef, useState } from 'react';
import './river.css';

const chapterById = {
    'veiled-shanti-roko': 'koto',
    'veiled-title-track': 'grove',
    'veiled-mantras': 'duel',
    'veiled-javanese-dub': 'dub',
};
const chapterByTitle = {
    'Shanti Koto': 'koto', Veiled: 'grove', 'Oud 2810': 'duel', 'Javanese Dub': 'dub',
};
function chapterModule(kind) {
    if (kind === 'duel') return import('./duel');
    if (kind === 'grove') return import('./grove');
    return import('./voyage');
}

function Waves() {
    return <svg viewBox="0 0 26 22" aria-hidden="true">
        <path d="M2 13q3-2 6 0t6 0t6 0t4 0M4 17q3-2 6 0t6 0t6 0M7 10a6 6 0 0 1 12 0" />
    </svg>;
}

// Keep the same album transport through the dissolve and on return.
export default function RiverDoor(props) {
    const kind = chapterById[props.id] || chapterByTitle[props.title];
    return kind ? <Chapter {...props} kind={kind} /> : null;
}

function Chapter({ journey, transport, playing, ru, url, kind, title }) {
    const canvas = useRef(null);
    const entry = useRef(null);
    const [opened, show] = useState(false);
    const [failed, fail] = useState(false);
    const [panel, expand] = useState(null);
    const [loaded, markReady] = useState(null);
    const first = useRef(true);
    const full = panel === url;
    const ready = loaded === url;
    const battle = kind === 'duel';
    const grove = kind === 'grove';
    const enter = useCallback(() => {
        if (opened) return;
        if (!transport.snapshot().playing) transport.toggle();
        first.current = true;
        fail(false);
        show(true);
    }, [opened, transport]);
    const close = useCallback(() => {
        show(false);
        expand(null);
        markReady(null);
        requestAnimationFrame(() => entry.current?.focus({ preventScroll: true }));
    }, []);
    useEffect(() => journey.subscribe(enter), [journey, enter]);

    useEffect(() => {
        if (!opened) return;
        let dead = false, release;
        const surface = canvas.current;
        const onError = () => {
            if (dead) return;
            fail(true);
            close();
        };
        surface.addEventListener('webglcontextlost', onError);
        journey.setImmersed(true);
        surface.focus({ preventScroll: true });
        chapterModule(kind).then(async ({ prepare }) => {
            if (dead) return;
            const assets = await prepare(url, kind);
            if (dead) return;
            release = assets.mount(surface, first.current ? journey.source : {}, transport, ru);
            first.current = false;
            markReady(url);
        }).catch(onError);
        return () => {
            dead = true;
            surface.removeEventListener('webglcontextlost', onError);
            release?.();
            journey.setImmersed(false);
        };
    }, [opened, url, journey, transport, close, kind, ru]);

    useEffect(() => {
        if (!opened) return;
        const onKey = event => {
            if (event.defaultPrevented || event.key !== 'Escape') return;
            if (full) expand(null);
            else close();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [opened, full, close]);

    const controls = battle
        ? (ru ? 'Бей в такт слева или справа касанием или стрелками' : 'Tap left or right on the beat, or use the arrow keys')
        : grove
            ? (ru ? 'Веди самурая пальцем или стрелками' : 'Guide the swordsman by dragging or with the arrow keys')
            : (ru ? 'Веди лодку пальцем или стрелками влево и вправо' : 'Steer by dragging or with the left and right arrows');
    const label = battle ? (ru ? 'Войти в бой' : 'Enter the duel') : (ru ? 'Войти в пейзаж' : 'Enter the landscape');
    if (!opened) return <button className="river-entry" type="button" ref={entry} onClick={enter}>
        {battle ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-4m-3-3 6 6m-1-4 10-12Q12 9 8 13" /></svg> : <Waves />}
        {failed ? (ru ? 'Повторить' : 'Try again') : label}
    </button>;
    return <section className={'river-view' + (full ? ' with-player' : '') + (ready ? ' ready' : '')}
        aria-label={title} data-chapter={kind} data-continuing={loaded ? true : undefined}>
        <canvas key={url} ref={canvas} tabIndex={0} aria-label={controls} />
        <button type="button" className="river-exit" onClick={close}
            aria-label={ru ? 'Вернуться к обложке' : 'Return to cover'}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg> Veiled
        </button>
        {!ready && <div role="status" className="river-loading"><Waves /></div>}
        <div className="river-controls">
            {!full && <button type="button" className="river-play" onClick={transport.toggle}
                aria-label={playing ? (ru ? 'Пауза' : 'Pause') : (ru ? 'Слушать' : 'Play')}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d={playing ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M6 3l14 9-14 9z'} fill="currentColor" stroke="none" />
                </svg>
            </button>}
            <button type="button" className="river-expand" aria-expanded={full} onClick={() => expand(full ? null : url)}
                aria-label={full ? (ru ? 'Свернуть плеер' : 'Hide player') : (ru ? 'Открыть плеер' : 'Show player')}>
                {!full && title}
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d={full ? 'M5 9l7 7 7-7' : 'M5 15l7-7 7 7'} /></svg>
            </button>
            {!full && <button type="button" className="river-next" onClick={() => transport.step(1)}
                aria-label={ru ? 'Следующий трек' : 'Next track'}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5v14l11-7z" stroke="none" fill="currentColor" /><path d="M18 5v14" /></svg>
            </button>}
        </div>
    </section>;
}
