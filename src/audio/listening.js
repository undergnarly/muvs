import { measure } from '../utils/audience.js';

// Keep the same clock when Veiled transfers its audio element into the game.
const playing = new WeakMap();
export function observeTrack(audio, track, report = measure) {
    const previous = playing.get(audio);
    if (previous && previous.id === track?.id && !audio.ended) return;
    previous?.dispose(true);
    if (!track?.id) return;
    const id = track.id;
    let started = false, running = false, elapsed = 0, emitted = 0;
    let last = audio.currentTime, wall = Date.now();
    const sync = () => { last = audio.currentTime; wall = Date.now(); };
    const commit = () => {
        const seconds = Math.floor(elapsed);
        if (seconds > emitted) report('seconds', id, seconds - emitted);
        emitted = seconds;
    };
    const sample = () => {
        const delta = audio.currentTime - last;
        if (running && !audio.seeking && !audio.muted && audio.volume !== 0 && delta > 0
            && delta <= (Date.now() - wall) / 1000 * (audio.playbackRate || 1) + 0.6) {
            for (const limit of [10,30,60]) {
                if (elapsed < limit && elapsed + delta >= limit) report('listen' + limit, id);
            }
            elapsed += delta;
            if (elapsed - emitted >= 15) commit();
        }
        sync();
    };
    const pause = () => { sample(); running = false; commit(); };
    const onPlay = () => {
        if (!started) report('start', id);
        started = running = true;
        sync();
    };
    const handlers = {
        playing: onPlay, timeupdate: sample, pause, waiting: pause,
        seeking: sync, seeked: sync, volumechange: sync,
        ended() {
            pause();
            if (started) report('complete', id);
            started = false;
            elapsed = emitted = 0;
        },
    };
    function dispose(switched) {
        pause();
        if (started && switched && !audio.ended && !audio.error) {
            report('skip', id);
            report('skipTime', id, Math.round(elapsed));
            if (elapsed < 10) report('skip10', id);
            if (elapsed < 30) report('skip30', id);
        }
        for (const [event,handler] of Object.entries(handlers)) audio.removeEventListener(event,handler,{ capture:true });
        if (typeof window !== 'undefined') window.removeEventListener('pagehide',leave,true);
        playing.delete(audio);
    }
    function leave() { sample(); commit(); }
    for (const [event,handler] of Object.entries(handlers)) audio.addEventListener(event,handler,{ capture:true });
    if (typeof window !== 'undefined') window.addEventListener('pagehide',leave,true);
    playing.set(audio,{id,dispose});
}

export function endTrack(audio, switched = false) {
    playing.get(audio)?.dispose(switched);
}
