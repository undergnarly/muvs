import { useCallback, useEffect, useRef, useState } from 'react';
import './river.css';

function Waves() {
    return <svg viewBox="0 0 26 22" aria-hidden="true">
        <path d="M2 13q3-2 6 0t6 0t6 0t4 0M4 17q3-2 6 0t6 0t6 0M7 10a6 6 0 0 1 12 0" />
    </svg>;
}

// Keep the same album transport through the dissolve and on return.
export default function RiverDoor({ journey, transport, playing, ru, url }) {
    const canvas = useRef(null);
    const entry = useRef(null);
    const [opened, show] = useState(false);
    const [failed, fail] = useState(false);
    const [full, expand] = useState(false);
    const [ready, markReady] = useState(false);
    const enter = useCallback(() => {
        if (opened) return;
        if (!transport.snapshot().playing) transport.toggle();
        fail(false);
        show(true);
    }, [opened, transport]);
    const close = useCallback(() => {
        show(false);
        expand(false);
        markReady(false);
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
        import('./voyage').then(async ({ prepare }) => {
            const assets = await prepare(url);
            if (dead) return;
            release = assets.mount(surface, journey.source, transport);
            markReady(true);
        }).catch(onError);
        return () => {
            dead = true;
            surface.removeEventListener('webglcontextlost', onError);
            release?.();
            journey.setImmersed(false);
        };
    }, [opened, url, journey, transport, close]);

    useEffect(() => {
        if (!opened) return;
        const onKey = event => {
            if (event.defaultPrevented || event.key !== 'Escape') return;
            if (full) expand(false);
            else close();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [opened, full, close]);

    if (!opened) return <button className="river-entry" type="button" ref={entry} onClick={enter}>
        <Waves />
        {failed ? (ru ? 'Повторить' : 'Try again') : (ru ? 'Войти в пейзаж' : 'Enter the landscape')}
    </button>;
    return <section className={'river-view' + (full ? ' with-player' : '') + (ready ? ' ready' : '')}
        aria-label="Shanti Koto">
        <canvas ref={canvas} tabIndex={0}
            aria-label={ru ? 'Веди лодку пальцем или стрелками влево и вправо' : 'Steer by dragging or with the left and right arrows'} />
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
            <button type="button" className="river-expand" aria-expanded={full} onClick={() => expand(!full)}
                aria-label={full ? (ru ? 'Свернуть плеер' : 'Hide player') : (ru ? 'Открыть плеер' : 'Show player')}>
                {!full && 'Shanti Koto'}
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d={full ? 'M5 9l7 7 7-7' : 'M5 15l7-7 7 7'} /></svg>
            </button>
        </div>
    </section>;
}
