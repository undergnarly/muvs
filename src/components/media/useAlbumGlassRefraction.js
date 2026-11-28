import { useEffect, useId, useState } from 'react';
import { drawGlassDisplacement } from '../../utils/albumGlassOptics';

export function useAlbumGlassRefraction(panelRef, hasAudio, variant) {
    const reactId = useId();
    const id = `ap-glass-${reactId.replace(/[^a-z0-9_-]/gi, '')}`;
    const [map, setMap] = useState(null);

    useEffect(() => {
        const panel = panelRef.current;
        // Parsing an SVG URL is not evidence that the engine can composite it
        // as a backdrop filter. Safari and Firefox keep the CSS surface.
        const chromium = /\b(?:Chrome|HeadlessChrome|Chromium|Edg)\//.test(navigator.userAgent);
        if (!hasAudio || !panel || !chromium || typeof ResizeObserver !== 'function' || !CSS.supports('backdrop-filter', 'url("#ap-glass-test")')) return;
        const reduced = matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)');
        let timer;
        let measured;
        const bake = () => {
            if (reduced.matches) return;
            const width = Math.round(panel.offsetWidth);
            const height = Math.round(panel.offsetHeight);
            const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius);
            const key = `${width}:${height}:${radius}`;
            if (width < 40 || height < 40 || !Number.isFinite(radius) || measured === key) return;
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(width * 0.75);
            canvas.height = Math.round(height * 0.75);
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            drawGlassDisplacement(ctx, width, height, radius);
            measured = key;
            setMap({ width, height, variant, href: canvas.toDataURL('image/png') });
        };
        // No per-frame canvas capture. Rebuild the small normal map only after
        // a genuine resize or the expand/collapse animation has settled.
        const schedule = () => {
            clearTimeout(timer);
            timer = window.setTimeout(bake, 95);
        };
        const observer = new ResizeObserver(schedule);
        observer.observe(panel);
        reduced.addEventListener('change', schedule);
        schedule();
        return () => {
            clearTimeout(timer);
            observer.disconnect();
            reduced.removeEventListener('change', schedule);
        };
    }, [panelRef, hasAudio, variant]);

    return map?.variant === variant ? { ...map, id } : null;
}
