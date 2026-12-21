import { beat, section, clamp } from './flight.js';

// Use the audible beat as the clock. One tick covers one or two route
// quarters, while the recorded drop always plays at its native sample rate.
export function routeClock(count, start) {
    const ticks = [];
    const fast = new Set();
    let at = start, travelled = 0, chapterStart = start;
    const limit = count * 128;
    function plan(until, held, transition, finish) {
        while (at <= until && travelled < limit) {
            const local = travelled % 128;
            if (local === 0) {
                if (!transition(travelled / 128, at)) return;
                chapterStart = at;
            }
            const rate = held && local < 127 ? 2 : 1;
            ticks.push({ at, travelled, rate, chapterStart });
            if (rate === 2) {
                fast.add(travelled + 1);
                fast.add(travelled + 2);
            }
            at += beat;
            travelled += rate;
            if (travelled === limit) finish?.(at);
        }
    }
    function read(now) {
        let i = ticks.length - 1;
        while (i > 0 && ticks[i].at > now) i--;
        const tick = ticks[i];
        const index = Math.floor(tick.travelled / 128);
        const u = clamp((now - tick.at) / beat, 0, 1);
        const done = now >= at && travelled % 128 === 0;
        return {
            time: (tick.travelled + u * tick.rate) * beat,
            music: index * section + clamp(now - tick.chapterStart, 0, section),
            index, boost: tick.rate === 2,
            waiting: done && travelled < limit, ended: done && travelled === limit,
        };
    }
    return { plan, read, boostedAt: time => fast.has(Math.round(time / beat)),
        restartAt: next => { at = Math.max(at, next); } };
}

export function createTransport(tracks, connect) {
    const Context = window.AudioContext || window.webkitAudioContext;
    let context, clock, last, waiting = false;
    const buffers = new Map(), requests = new Map(), playing = new Set();
    async function resume() {
        if (!context) {
            try { context = new Context({ sampleRate: 44100 }); }
            catch { context = new Context(); }
        }
        await context.resume();
    }
    async function decode(index) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 28000);
        try {
            const response = await fetch('/uploads/game3/veiled-v1/' + tracks[index].slug + '.mp3', { signal: controller.signal });
            if (!response.ok) throw new Error('Audio download failed');
            const buffer = await context.decodeAudioData(await response.arrayBuffer());
            if (Math.abs(buffer.duration - section) > .075) throw new Error('Unexpected drop duration');
            buffers.set(index, buffer);
        } finally {
            clearTimeout(timer);
        }
    }
    function load(index) {
        if (buffers.has(index)) return Promise.resolve();
        if (!requests.has(index)) requests.set(index, decode(index).finally(() => requests.delete(index)));
        return requests.get(index);
    }
    function stop() {
        for (const source of playing) source.stop();
        playing.clear();
        clock = last = null;
        waiting = false;
    }
    function fadeOut(when, seconds = .014) {
        if (last) {
            last.fade.gain.setValueAtTime(1, when - seconds);
            last.fade.gain.linearRampToValueAtTime(0, when);
            last.source.stop(when);
            last = null;
        }
    }
    function transition(index, when) {
        fadeOut(when);
        if (!buffers.has(index)) return false;
        const source = context.createBufferSource();
        const fade = context.createGain();
        source.buffer = buffers.get(index);
        source.connect(fade);
        connect(fade, context);
        playing.add(source);
        source.onended = () => {
            playing.delete(source);
            source.disconnect();
            fade.disconnect();
        };
        source.start(when);
        last = { source, fade };
        return true;
    }
    function start() {
        stop();
        const at = context.currentTime + .055;
        clock = routeClock(tracks.length, at);
        clock.plan(at, false, transition);
        for (let i = 1; i < tracks.length; i++) void load(i).catch(() => {});
    }
    function position(held) {
        const time = context.currentTime;
        const stamp = context.getOutputTimestamp?.();
        const heard = stamp?.performanceTime > 0
            ? Math.min(time, stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000)
            : time - (context.outputLatency || context.baseLatency || 0);
        if (waiting) clock.restartAt(time + .055);
        clock.plan(time + .085, held, transition, at => fadeOut(at, .32));
        const state = clock.read(heard);
        waiting = state.waiting;
        return state;
    }
    return { resume, load, start, stop, position, boostedAt: time => clock.boostedAt(time),
        pause: () => context?.suspend(), dispose: () => context?.close() };
}
