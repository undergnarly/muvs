import React, { useEffect, useState } from 'react';
import { gameEntry } from '../river/scenes';
import './GameInvite.css';

const posters = import.meta.glob('../river/covers/*.webp', { eager: true, query: '?url', import: 'default' });

export function GameInvite({ release, tracks, index, ru, pause, active }) {
    const [destination, setDestination] = useState(null);
    const entry = destination || (active && gameEntry({ slug: release?.slug, tracks }, index));
    useEffect(() => {
        if (!destination) return;
        // Back/forward cache can restore the page at the last frame of the dissolve.
        const reset = () => setDestination(null);
        window.addEventListener('pageshow', reset);
        const timer = setTimeout(() => {
            pause();
            window.location.assign(destination.href);
        }, 520);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('pageshow', reset);
        };
    }, [destination, pause]);
    if (!entry) return null;
    const enter = event => {
        if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
            pause();
            return;
        }
        event.preventDefault();
        setDestination(entry);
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
        <picture aria-hidden="true" hidden={!destination} className={destination ? 'game-dissolve' : undefined}>
            <source media="(min-aspect-ratio: 1/1)" srcSet={posters['../river/covers/wide-' + entry.kind + '.webp']} />
            <img alt="" fetchPriority="low" src={posters['../river/covers/portrait-' + entry.kind + '.webp']} />
        </picture>
    </>;
}
