import { audioSupported, heardTime, loopDuration, pauseAudio, prepareAudio, resumeAudio, selectStem, startMix, stopMix } from './mixer.js?v=4';

const secondsPerBeat = 60 / 70;
const fallTime = 2.5 * secondsPerBeat;
const hitWindow = 0.165;
const perfectWindow = 0.07;
const keys = ['qwer', 'asdf', 'zxcv'];
const trackStems = [...document.querySelectorAll('.track')].map((track, lane) =>
    [...track.querySelectorAll('.stem')].map((button, row) => ({
        button,
        lane,
        key: keys[row][lane],
        type: button.dataset.stemType,
        file: button.dataset.file,
    }))
);
const stems = trackStems.flat();
const keysToStems = new Map(stems.map(stem => [stem.key, stem]));
const [instruments, drums, bass] = [0, 1, 2];
const chart = [
    [3, bass, 1], [5, drums, 2], [7, instruments, 3],
    [9, bass, 2], [11, drums, 0], [13, instruments, 1], [15, bass, 3],
    [16, drums, 3], [18, instruments, 0], [19, bass, 0], [21, drums, 1],
    [22, instruments, 2], [24, bass, 1], [25, drums, 2], [27, instruments, 3],
    [28, bass, 3], [30, drums, 0], [31, instruments, 0], [32, bass, 2],
    [34, drums, 3], [35, instruments, 1], [36, bass, 0], [38, drums, 1],
    [39, instruments, 2], [40, bass, 3], [42, drums, 2], [43, instruments, 3],
    [44, bass, 1], [45, drums, 0], [47, instruments, 0], [48, bass, 2],
    [49, drums, 3], [50, instruments, 2], [52, bass, 0], [53, drums, 1],
    [54, instruments, 1], [56, bass, 3], [57, drums, 2], [58, instruments, 3],
    [60, bass, 1], [61, instruments, 2], [62, drums, 0],
].map(([beat, type, lane]) => ({ time: beat * secondsPerBeat, stem: trackStems[lane][type] }));

const stage = document.querySelector('.stage');
const lanes = [...document.querySelectorAll('.lane')];
const hitLine = document.querySelector('.hit-line');
const effects = document.querySelector('#effects');
const judgment = document.querySelector('#judgment');
const scoreDisplay = document.querySelector('#score');
const progress = document.querySelector('#progress-fill');
const setup = document.querySelector('#setup');
const message = document.querySelector('#message');
const start = document.querySelector('#start');
const pause = document.querySelector('#pause');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const selected = new Map();
let mode = 'idle';
let frame = 0;
let cursor = 0;
let score = 0;
let hits = 0;
let liveNotes = [];
let cue;
let feedbackUntil = 0;
let instrumentsEnd = 0;
let stageTop = 0;
let hitY = 0;

function measure() {
    const origin = effects.getBoundingClientRect();
    const field = stage.getBoundingClientRect();
    stageTop = field.top - origin.top;
    const line = hitLine.getBoundingClientRect();
    hitY = line.top + line.height / 2 - field.top;
    for (const stem of stems) {
        const rect = stem.button.getBoundingClientRect();
        stem.x = rect.left + rect.width / 2 - origin.left;
        stem.y = rect.top + rect.height / 2 - origin.top;
    }
}
const resizeObserver = new ResizeObserver(measure);
resizeObserver.observe(document.querySelector('.mixer'));
resizeObserver.observe(stage);

function setControls(playing) {
    for (const { button } of stems) button.disabled = !playing;
    pause.disabled = !playing;
    setup.hidden = playing;
}

function showSetup(text, label) {
    setControls(false);
    message.textContent = text;
    start.textContent = label;
    start.disabled = false;
}

function setSelected(stem) {
    const previous = selected.get(stem.type);
    previous?.button.setAttribute('aria-pressed', 'false');
    stem.button.setAttribute('aria-pressed', 'true');
    selected.set(stem.type, stem);
}

function setCue(stem) {
    if (cue === stem) return;
    cue?.button.removeAttribute('data-cue');
    stem?.button.setAttribute('data-cue', '');
    cue = stem;
}

function showJudgment(text, result, time) {
    judgment.textContent = text;
    judgment.dataset.result = result;
    feedbackUntil = time + 0.55;
}

function addNote({ stem: target, time }) {
    // A missed cue can leave the next charted part playing. Offer a different mix in that case.
    const stem = selected.get(target.type) === target
        ? trackStems[(target.lane + 1) % trackStems.length].find(candidate => candidate.type === target.type)
        : target;
    const element = document.createElement('div');
    element.className = 'note';
    element.dataset.stemType = stem.type;
    const glyph = document.createElement('span');
    glyph.className = 'note-glyph';
    glyph.append(stem.button.querySelector('svg').cloneNode(true));
    element.append(glyph);
    lanes[stem.lane].append(element);
    liveNotes.push({ stem, time, element });
}

function noteY(note, now) {
    const position = 1 - (note.time - now) / fallTime;
    return Math.min(hitY + 8, -25 + (hitY + 25) * Math.max(0, position));
}

function moveNote(note, now) {
    const y = noteY(note, now);
    note.element.style.transform = `translate3d(-50%, ${y}px, 0) translateY(-50%)`;
    return y;
}

function addHitEffect(note, now) {
    const y = moveNote(note, now);
    note.element.classList.add('burned');
    setTimeout(() => note.element.remove(), 225);
    if (reducedMotion.matches) return;

    const beam = document.createElement('div');
    const top = stageTop + y;
    beam.className = 'beam';
    beam.dataset.stemType = note.stem.type;
    beam.style.left = `${note.stem.x}px`;
    beam.style.top = `${top}px`;
    beam.style.height = `${Math.max(4, note.stem.y - top)}px`;
    effects.append(beam);
    setTimeout(() => beam.remove(), 225);
}

function tryHit(stem) {
    if (mode !== 'playing') return;
    const now = heardTime();
    const index = liveNotes.findIndex(note => note.stem === stem && Math.abs(note.time - now) <= hitWindow);
    if (index === -1) {
        showJudgment('Off beat', 'miss', now);
        return;
    }

    const [note] = liveNotes.splice(index, 1);
    const perfect = Math.abs(note.time - now) <= perfectWindow;
    const points = perfect ? 150 : 100;
    score += points;
    hits++;
    scoreDisplay.textContent = String(score);
    showJudgment(perfect ? 'Perfect +150' : 'Hit +100', 'hit', now);
    addHitEffect(note, now);
    const end = selectStem(stem, note.time);
    if (stem.type === 'instruments') instrumentsEnd = end;
    setSelected(stem);
    setCue(undefined);
}

function finishRound() {
    mode = 'finished';
    stopMix();
    setCue(undefined);
    for (const { button } of selected.values()) button.setAttribute('aria-pressed', 'false');
    selected.clear();
    progress.style.transform = 'scaleX(1)';
    showSetup(`${score} points · ${hits} of ${chart.length} hits`, 'Play again');
}

function draw() {
    if (mode !== 'playing') return;
    const now = heardTime();
    if (now >= loopDuration) {
        finishRound();
        return;
    }
    if (instrumentsEnd && now >= instrumentsEnd) {
        selected.get('instruments')?.button.setAttribute('aria-pressed', 'false');
        selected.delete('instruments');
        instrumentsEnd = 0;
    }
    if (feedbackUntil && now > feedbackUntil) {
        judgment.textContent = '';
        feedbackUntil = 0;
    }

    while (cursor < chart.length && chart[cursor].time <= now + fallTime) {
        addNote(chart[cursor++]);
    }
    while (liveNotes.length && liveNotes[0].time + hitWindow < now) {
        liveNotes.shift().element.remove();
        showJudgment('Miss', 'miss', now);
    }
    let nextCue;
    for (const note of liveNotes) {
        moveNote(note, now);
        if (Math.abs(note.time - now) <= hitWindow) nextCue = note.stem;
    }
    setCue(nextCue);
    progress.style.transform = `scaleX(${Math.max(0, now / loopDuration)})`;
    frame = requestAnimationFrame(draw);
}

function beginRound() {
    cursor = 0;
    score = 0;
    hits = 0;
    feedbackUntil = 0;
    instrumentsEnd = 0;
    liveNotes = [];
    for (const lane of lanes) lane.replaceChildren();
    scoreDisplay.textContent = '0';
    judgment.textContent = '';
    progress.style.transform = 'scaleX(0)';
    const initialMix = trackStems[0].filter(stem => stem.type !== 'instruments');
    startMix(initialMix);
    for (const stem of initialMix) setSelected(stem);
    mode = 'playing';
    setControls(true);
    measure();
    frame = requestAnimationFrame(draw);
}

async function startOrResume() {
    if (mode === 'playing' || mode === 'loading') return;
    const previous = mode;
    start.disabled = true;
    mode = 'loading';
    try {
        if (previous === 'paused' || previous === 'ready') {
            await resumeAudio();
        } else {
            start.textContent = 'Loading…';
            await prepareAudio(stems, (count, total) => {
                message.textContent = `Loading audio · ${count}/${total}`;
            });
        }
        if (document.hidden) {
            await pauseAudio();
            mode = previous === 'paused' ? 'paused' : 'ready';
            showSetup('Ready when you are.', mode === 'paused' ? 'Resume' : 'Play');
            return;
        }
        if (previous === 'paused') {
            mode = 'playing';
            setControls(true);
            frame = requestAnimationFrame(draw);
        } else {
            beginRound();
        }
    } catch (error) {
        console.error(error);
        mode = previous === 'paused' ? 'paused' : 'idle';
        showSetup('Audio couldn’t load. Try again.', 'Retry');
    }
}

function pauseRound() {
    if (mode !== 'playing') return;
    mode = 'paused';
    cancelAnimationFrame(frame);
    setCue(undefined);
    void pauseAudio().catch(error => console.error(error));
    showSetup('Paused', 'Resume');
}

if (audioSupported) {
    start.disabled = false;
    start.addEventListener('click', () => { void startOrResume(); });
    pause.addEventListener('click', pauseRound);
    for (const stem of stems) {
        stem.button.setAttribute('aria-keyshortcuts', stem.key.toUpperCase());
        stem.button.addEventListener('click', () => tryHit(stem));
    }
    document.addEventListener('keydown', (event) => {
        if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
        const stem = keysToStems.get(event.key.toLowerCase());
        if (stem) tryHit(stem);
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) pauseRound();
    });
} else {
    message.textContent = 'This browser can’t play the mixer.';
}
