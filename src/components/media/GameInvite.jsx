import React, { useEffect, useState } from 'react';
import { gameEntry } from '../river/scenes';
import './GameInvite.css';

export function GameInvite({ release, tracks, index, ru, transport, active }) {
    const [destination, setDestination] = useState(null);
    const [failed, setFailed] = useState(false);
    const entry = destination || (active && gameEntry({ slug: release?.slug, tracks }, index));
    useEffect(() => {
        if (!destination) return;
        let cancelled = false;
        import('../river/transfer').then(async ({ prepareTransfer }) => {
            const launch = await prepareTransfer(destination, tracks);
            if (cancelled) return;
            const audio = transport.takePlayingAudio(destination.index);
            if (audio) launch(audio);
            else setDestination(null);
        }).catch(() => {
            if (!cancelled) { setDestination(null); setFailed(true); }
        });
        return () => { cancelled = true; };
    }, [destination, tracks, transport]);
    if (!entry) return null;
    const enter = event => {
        if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (failed) return;
        event.preventDefault();
        setDestination({ ...entry, index });
    };
    return <>
        {!destination && <a className="game-invite" href={entry.href} onClick={enter}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" aria-hidden="true">
                <path d="M8 6h8q4 0 5 8l.3 2q.4 5-4 2l-2-2H8.7l-2 2q-4.4 3-4-2L3 14q1-8 5-8Z" />
                <path d="M6.5 11H10M8.25 9.25v3.5M15 12h.15M17.2 10h.15" />
            </svg>
            {ru ? 'Играть в Veiled' : 'Play Veiled Game'}
            <span aria-hidden="true">↗</span>
        </a>}
        {destination && <div className="game-dissolve" role="status" aria-label={ru ? 'Загружаю игру…' : 'Loading game…'}>
            <button onClick={() => setDestination(null)}>{ru ? 'Отменить переход' : 'Cancel'}</button>
        </div>}
    </>;
}
