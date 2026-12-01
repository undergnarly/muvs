const status = document.querySelector('#status');
const stopButton = document.querySelector('#stop');
const stems = [...document.querySelectorAll('.stem')].map(button => ({
    button,
    type: button.dataset.stemType,
    label: button.getAttribute('aria-label'),
    buffer: null,
    request: null,
    voice: null,
    error: false,
}));

const loopSeconds = 32 * 4 * 60 / 140;
const fadeSeconds = 0.035;
const releaseEndByType = new Map();
const stemDirectory = '/uploads/game2/auto-v1';
const AudioContextClass = window.AudioContext || window.webkitAudioContext;
let context;
let master;
let loopStart;

function openAudioContext() {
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
    return context.state === 'running' ? Promise.resolve() : context.resume();
}

function showStatus() {
    const playing = stems.filter(stem => stem.voice).length;
    const loading = stems.filter(stem => stem.request).length;
    const failed = stems.find(stem => stem.error);
    stopButton.disabled = playing + loading === 0;

    if (failed) status.textContent = `Couldn't play ${failed.label}. Tap it to retry.`;
    else if (loading) status.textContent = `Loading ${loading === 1 ? 'one part' : loading + ' parts'}…`;
    else if (playing) status.textContent = `${playing} ${playing === 1 ? 'part' : 'parts'} playing`;
    else status.textContent = 'Tap a part to start mixing.';
}

function renderStem(stem) {
    stem.button.setAttribute('aria-pressed', String(Boolean(stem.request || stem.voice)));
    stem.button.setAttribute('aria-busy', String(Boolean(stem.request)));
    stem.button.dataset.state = stem.request ? 'loading' : stem.error ? 'error' : stem.voice ? 'playing' : 'off';
    showStatus();
}

async function loadStem(stem, signal) {
    if (stem.buffer) return stem.buffer;

    const response = await fetch(`${stemDirectory}/${stem.button.dataset.file}`, { signal });
    if (!response.ok) throw new Error(`Audio request failed (${response.status})`);
    const decoded = await context.decodeAudioData(await response.arrayBuffer());
    const frameCount = Math.round(context.sampleRate * loopSeconds);

    // Keep every loop on the same beat grid, including when the device resamples the MP3.
    if (Math.abs(decoded.length - frameCount) > context.sampleRate * 0.05) {
        throw new Error('Unexpected stem duration');
    }
    if (decoded.length === frameCount) {
        stem.buffer = decoded;
    } else {
        stem.buffer = context.createBuffer(decoded.numberOfChannels, frameCount, context.sampleRate);
        for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
            stem.buffer.copyToChannel(decoded.getChannelData(channel).subarray(0, frameCount), channel);
        }
    }
    return stem.buffer;
}

function rebalance(when) {
    const playing = stems.filter(stem => stem.voice);
    const level = 0.82 / Math.sqrt(Math.max(1, playing.length));
    for (const { voice } of playing) {
        voice.gain.gain.setTargetAtTime(level, when, fadeSeconds / 3);
    }
}

function playStem(stem, buffer) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    // Let the previous voice of this type finish its fade before starting the next.
    const when = Math.max(context.currentTime + 0.025, releaseEndByType.get(stem.type) ?? 0);
    loopStart ??= when;

    source.buffer = buffer;
    source.loop = true;
    source.loopEnd = buffer.duration;
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(master);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    const offsetFrames = Math.round((when - loopStart) * context.sampleRate) % buffer.length;
    source.start(when, offsetFrames / context.sampleRate);
    stem.voice = { source, gain };
    rebalance(when);
}

function turnOff(stem) {
    stem.request?.abort();
    stem.request = null;
    stem.error = false;

    if (stem.voice) {
        const { gain, source } = stem.voice;
        stem.voice = null;
        const when = context.currentTime;
        gain.gain.cancelScheduledValues(when);
        gain.gain.setTargetAtTime(0, when, fadeSeconds / 4);
        const releaseEnd = when + fadeSeconds;
        source.stop(releaseEnd);
        releaseEndByType.set(stem.type, releaseEnd);
        rebalance(when);
    }

    renderStem(stem);
}

async function toggleStem(stem) {
    if (stem.request || stem.voice) {
        turnOff(stem);
        return;
    }

    for (const other of stems) {
        if (other !== stem && other.type === stem.type && (other.request || other.voice || other.error)) {
            turnOff(other);
        }
    }

    const request = new AbortController();
    const timeout = setTimeout(() => request.abort(), 25000);
    stem.error = false;
    stem.request = request;
    renderStem(stem);
    try {
        await openAudioContext();
        if (stem.request !== request) return;
        const buffer = await loadStem(stem, request.signal);
        if (stem.request !== request) return;
        playStem(stem, buffer);
    } catch (error) {
        if (stem.request === request) {
            console.error(error);
            stem.error = true;
        }
    } finally {
        clearTimeout(timeout);
        if (stem.request === request) {
            stem.request = null;
            renderStem(stem);
        }
    }
}

if (AudioContextClass) {
    for (const stem of stems) {
        stem.button.disabled = false;
        stem.button.addEventListener('click', () => { void toggleStem(stem); });
    }

    stopButton.addEventListener('click', () => {
        for (const stem of stems) turnOff(stem);
        loopStart = undefined;
    });
} else {
    status.textContent = 'Audio mixing is unavailable in this browser.';
}
