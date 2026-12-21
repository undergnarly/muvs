import { chapterSeconds, clamp } from './course.js?v=1';

const AudioContextClass = window.AudioContext || window.webkitAudioContext;
const clipRoot = '/uploads/game3/veiled-v1';

export const supportsAudio = Boolean(AudioContextClass);

export function createTransport(tracks, connect = (source, ctx) => source.connect(ctx.destination)) {
    const buffers = new Map();
    const requests = new Map();
    let context;
    let journey = null;

    function outputTime() {
        const timestamp = context.getOutputTimestamp?.();
        return timestamp?.performanceTime > 0
            ? Math.min(context.currentTime, timestamp.contextTime + (performance.now() - timestamp.performanceTime) / 1000)
            : context.currentTime - (context.outputLatency || context.baseLatency || 0);
    }

    function scheduleReady() {
        if (!journey) return;
        while (buffers.has(journey.length)) {
            const index = journey.length;
            const previous = journey[index - 1];
            const earliest = context.currentTime + 0.055;
            const start = previous ? Math.max(earliest, previous.start + chapterSeconds) : earliest;
            const source = context.createBufferSource();
            const entry = { start, source };
            source.buffer = buffers.get(index);
            connect(source, context);
            source.onended = () => {
                source.disconnect();
                entry.source = null;
            };
            source.start(start);
            journey.push(entry);
        }
    }

    async function decode(index) {
        const controller = new AbortController();
        const deadline = setTimeout(() => controller.abort(), 28000);
        try {
            const response = await fetch(`${clipRoot}/${tracks[index].slug}.mp3`, { signal: controller.signal });
            if (!response.ok) throw new Error(`Audio download failed (${response.status})`);
            const decoded = await context.decodeAudioData(await response.arrayBuffer());
            const frames = Math.round(context.sampleRate * chapterSeconds);
            if (Math.abs(decoded.length - frames) > 0.075 * context.sampleRate) {
                throw new Error('Unexpected drop duration');
            }
            if (decoded.length === frames) return decoded;

            const aligned = context.createBuffer(decoded.numberOfChannels, frames, context.sampleRate);
            for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
                aligned.copyToChannel(decoded.getChannelData(channel).subarray(0, frames), channel);
            }
            return aligned;
        } finally {
            clearTimeout(deadline);
        }
    }

    async function load(index) {
        if (buffers.has(index)) return;
        if (requests.has(index)) return requests.get(index);
        const request = decode(index).then(buffer => {
            buffers.set(index, buffer);
            scheduleReady();
        }).finally(() => requests.delete(index));
        requests.set(index, request);
        return request;
    }

    async function resume() {
        if (!context) {
            try {
                context = new AudioContextClass({ sampleRate: 44100 });
            } catch {
                context = new AudioContextClass();
            }
        }
        await context.resume();
    }

    function stop() {
        if (!journey) return;
        for (const entry of journey) entry.source?.stop();
        journey = null;
    }

    function start() {
        stop();
        journey = [];
        scheduleReady();
        // Start the first drop as soon as it is ready. Load the other three ahead of time.
        for (let index = 1; index < tracks.length; index++) {
            void load(index).catch(() => {});
        }
    }

    function position() {
        const heard = outputTime();
        let index = journey.length - 1;
        while (index > 0 && heard < journey[index].start) index--;
        const local = clamp(heard - journey[index].start, 0, chapterSeconds);
        const done = local >= chapterSeconds;
        return {
            index,
            time: index * chapterSeconds + local,
            waiting: done && index + 1 < tracks.length && !journey[index + 1],
            ended: done && index === tracks.length - 1,
        };
    }

    return { load, pause: () => context?.suspend(), position, resume, start, stop, dispose: () => context?.close() };
}
