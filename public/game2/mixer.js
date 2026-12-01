const AudioContextClass = window.AudioContext || window.webkitAudioContext;
const stemDirectory = '/uploads/game2/auto-v1';
const fadeSeconds = 0.035;
const instrumentTail = 0.16;
const stemLevel = 0.82 / Math.sqrt(3);
const buffers = new Map();
const voices = new Map();

export const audioSupported = Boolean(AudioContextClass);
export const barSeconds = 4 * 60 / 140;
export const loopDuration = 32 * barSeconds;

let context;
let master;
let epoch = 0;

export async function resumeAudio() {
    if (!context) {
        try {
            context = new AudioContextClass({ sampleRate: 32000 });
        } catch {
            context = new AudioContextClass();
        }
        master = context.createDynamicsCompressor();
        master.threshold.value = -9;
        master.knee.value = 10;
        master.ratio.value = 8;
        master.attack.value = 0.003;
        master.release.value = 0.12;
        master.connect(context.destination);
    }
    await context.resume();
}

export function pauseAudio() {
    return context.suspend();
}

async function loadStem(stem, signal) {
    if (buffers.has(stem.file)) return;

    const response = await fetch(`${stemDirectory}/${stem.file}`, { signal });
    if (!response.ok) throw new Error(`Audio request failed (${response.status})`);
    const decoded = await context.decodeAudioData(await response.arrayBuffer());
    const frameCount = Math.round(context.sampleRate * loopDuration);

    if (Math.abs(decoded.length - frameCount) > context.sampleRate * 0.05) {
        throw new Error('Unexpected stem duration');
    }
    if (decoded.length === frameCount) {
        buffers.set(stem.file, decoded);
        return;
    }

    const buffer = context.createBuffer(decoded.numberOfChannels, frameCount, context.sampleRate);
    for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
        buffer.copyToChannel(decoded.getChannelData(channel).subarray(0, frameCount), channel);
    }
    buffers.set(stem.file, buffer);
}

export async function prepareAudio(stems, onProgress) {
    await resumeAudio();

    const pending = stems.filter(stem => !buffers.has(stem.file));
    let loaded = stems.length - pending.length;
    let cursor = 0;
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 55000);
    onProgress(loaded, stems.length);
    try {
        await Promise.all(Array.from({ length: Math.min(4, pending.length) }, async () => {
            while (cursor < pending.length && !controller.signal.aborted) {
                await loadStem(pending[cursor++], controller.signal);
                if (!controller.signal.aborted) onProgress(++loaded, stems.length);
            }
        }));
        if (controller.signal.aborted) throw new Error('Audio loading timed out');
    } finally {
        clearTimeout(deadline);
        controller.abort();
    }
}

export function heardTime() {
    const timestamp = context.getOutputTimestamp?.();
    const audibleTime = timestamp?.performanceTime > 0
        ? timestamp.contextTime + (performance.now() - timestamp.performanceTime) / 1000
        : context.currentTime - (context.outputLatency || context.baseLatency || 0);
    return Math.min(audibleTime, context.currentTime) - epoch;
}

function startStem(stem, when) {
    const buffer = buffers.get(stem.file);
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.loopEnd = buffer.duration;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(stemLevel, when, fadeSeconds / 3);
    source.connect(gain);
    gain.connect(master);

    const end = stem.type === 'instruments' ? when + barSeconds + instrumentTail : Infinity;
    const voice = { stem, source, gain, end };
    source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (voices.get(stem.type) === voice) voices.delete(stem.type);
    };

    const offsetFrames = Math.round((when - epoch) * context.sampleRate) % buffer.length;
    source.start(when, offsetFrames / context.sampleRate);
    if (end < Infinity) {
        gain.gain.setTargetAtTime(0, when + barSeconds, instrumentTail / 5);
        source.stop(end);
    }
    voices.set(stem.type, voice);
    return end;
}

function releaseVoice({ source, gain }, when) {
    const fadeStart = when - fadeSeconds;
    gain.gain.cancelScheduledValues(fadeStart);
    gain.gain.setTargetAtTime(0, fadeStart, fadeSeconds / 4);
    source.stop(when);
}

export function startMix(stems) {
    epoch = context.currentTime + 0.12;
    for (const stem of stems) startStem(stem, epoch);
}

export function queueStem(stem) {
    const previous = voices.get(stem.type);
    if (previous?.stem === stem && stem.type !== 'instruments') return null;

    // Leave enough time for the outgoing fade and schedule on a musical bar.
    const ready = context.currentTime + fadeSeconds + 0.01 - epoch;
    const start = (Math.floor(ready / barSeconds) + 1) * barSeconds;
    const when = epoch + start;
    if (previous && previous.end > when) releaseVoice(previous, when);
    return { start, end: startStem(stem, when) - epoch };
}

export function stopMix() {
    const when = context.currentTime + fadeSeconds;
    for (const voice of voices.values()) {
        if (voice.end > when) releaseVoice(voice, when);
    }
    voices.clear();
}
