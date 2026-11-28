import { useEffect, useRef } from 'react';
import { decodePitchWave, pitchWavePath, pitchWaveSource } from '../../utils/albumPitchWave';

const SMALL_SCREEN = '(max-width: 767px), (max-width: 1000px) and (pointer: coarse) and (hover: none)';
const cache = new Map();

function loadPitchWave(src) {
    if (!cache.has(src)) {
        const pending = fetch(src)
            .then(response => {
                if (!response.ok) throw new Error('Pitch wave unavailable');
                return response.arrayBuffer();
            })
            .then(decodePitchWave)
            .catch(() => { cache.delete(src); return null; });
        cache.set(src, pending);
    }
    return cache.get(src);
}

export default function AlbumPitchWave({ url, playing, readTime }) {
    const svg = useRef(null);
    const line = useRef(null);

    useEffect(() => {
        const src = playing && pitchWaveSource(url);
        if (!src) return undefined;
        const mobile = matchMedia(SMALL_SCREEN);
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        const surface = svg.current;
        const stroke = line.current;
        let frame = 0;
        let generation = 0;
        const sync = async () => {
            const version = ++generation;
            cancelAnimationFrame(frame);
            surface.hidden = true;
            if (!mobile.matches || document.hidden) return;
            const data = await loadPitchWave(src);
            if (version !== generation || !data) return;
            const paint = () => {
                stroke.setAttribute('d', pitchWavePath(data, readTime()));
                surface.hidden = false;
            };
            paint();
            if (motion.matches) return;
            let last = -Infinity;
            const draw = (now) => {
                if (now - last >= 31) {
                    paint();
                    last = now;
                }
                frame = requestAnimationFrame(draw);
            };
            frame = requestAnimationFrame(draw);
        };
        mobile.addEventListener('change', sync);
        motion.addEventListener('change', sync);
        document.addEventListener('visibilitychange', sync);
        sync();
        return () => {
            ++generation;
            cancelAnimationFrame(frame);
            surface.hidden = true;
            mobile.removeEventListener('change', sync);
            motion.removeEventListener('change', sync);
            document.removeEventListener('visibilitychange', sync);
        };
    }, [url, playing, readTime]);

    return (
        <div ref={svg} className="ap-pitch-wave" aria-hidden="true" hidden>
            <svg viewBox="0 0 360 64" preserveAspectRatio="none">
                <path ref={line} fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" />
            </svg>
        </div>
    );
}
