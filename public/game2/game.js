import { audioSupported, barSeconds, heardTime, loopDuration, pauseAudio, prepareAudio, queueStem, resumeAudio, startMix, stopMix } from './mixer.js?v=5';

const fallTime = 1.65 * barSeconds;
const lingerTime = 0.33 * barSeconds;
const padButtons = [...document.querySelectorAll('.track-pad')];
const stemLabels = ['Instruments', 'Drums', 'Bass'];
const trackStems = padButtons.map((pad, lane) => {
    const title = document.getElementById(pad.getAttribute('aria-labelledby')).textContent;
    return [...pad.querySelectorAll('.stem')].map((element, row) => ({
        pad,
        element,
        lane,
        name: `${title} · ${stemLabels[row]}`,
        type: element.dataset.stemType,
        file: element.dataset.file,
    }));
});
const stems = trackStems.flat();
const [instruments, drums, bass] = [0, 1, 2];
const chart = [
    [3, bass, 1], [5, drums, 2], [7, instruments, 3], [9, bass, 2],
    [11, drums, 0], [13, instruments, 1], [15, bass, 3], [17, drums, 3],
    [19, instruments, 0], [21, bass, 0], [23, drums, 1], [25, instruments, 2],
    [27, bass, 1], [29, instruments, 3],
].map(([beat, type, lane]) => ({ time: beat * barSeconds, stem: trackStems[lane][type] }));

const stage = document.querySelector('.stage');
const lanes = [...document.querySelectorAll('.lane')];
const hitLine = document.querySelector('.hit-line');
const queueZone = document.querySelector('.queue-zone');
const zoneColumns = [...queueZone.children];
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
const queued = new Map();
let mode = 'idle';
let frame = 0;
let cursor = 0;
let hits = 0;
let falling;
let cue;
let feedbackUntil = 0;
let instrumentsEnd = 0;
let stageTop = 0;
let hitY = 0;
let zoneY = 0;

function measure() {
    const origin = effects.getBoundingClientRect();
    const field = stage.getBoundingClientRect();
    const line = hitLine.getBoundingClientRect();
    stageTop = field.top - origin.top;
    hitY = line.top + line.height / 2 - field.top;
    zoneY = queueZone.getBoundingClientRect().top - field.top;
    for (const stem of stems) {
        const rect = stem.element.getBoundingClientRect();
        stem.x = rect.left + rect.width / 2 - origin.left;
        stem.y = rect.top + rect.height / 2 - origin.top;
    }
}
const resizeObserver = new ResizeObserver(measure);
resizeObserver.observe(document.querySelector('.mixer'));
resizeObserver.observe(stage);

function setControls(playing) {
    for (const pad of padButtons) pad.disabled = !playing;
    stage.toggleAttribute('data-playing', playing);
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
    selected.get(stem.type)?.element.removeAttribute('data-playing');
    stem.element.setAttribute('data-playing', '');
    selected.set(stem.type, stem);
}

function showJudgment(text, result, until = 0) {
    judgment.textContent = text;
    judgment.dataset.result = result;
    feedbackUntil = until;
}

function setCue(stem) {
    if (cue === stem) return;
    if (cue) {
        cue.pad.removeAttribute('data-cue');
        cue.element.removeAttribute('data-cue');
        zoneColumns[cue.lane].removeAttribute('data-cue');
    }
    cue = stem;
    if (stem) {
        stem.pad.setAttribute('data-cue', '');
        stem.element.setAttribute('data-cue', '');
        zoneColumns[stem.lane].setAttribute('data-cue', '');
        showJudgment(`Tap ${stem.name}`, 'cue');
    } else if (judgment.dataset.result === 'cue') {
        judgment.textContent = '';
    }
}

function makeNote({ stem: target, time }) {
    // If a missed cue left this part playing, offer the same part on the next track.
    const stem = selected.get(target.type) === target
        ? trackStems[(target.lane + 1) % trackStems.length].find(candidate => candidate.type === target.type)
        : target;
    const element = document.createElement('div');
    element.className = 'note';
    element.dataset.stemType = stem.type;
    const glyph = document.createElement('span');
    glyph.className = 'note-glyph';
    glyph.append(stem.element.querySelector('svg').cloneNode(true));
    element.append(glyph);
    lanes[stem.lane].append(element);
    return { stem, time, element };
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

function isReady(note, now) {
    return now <= note.time + lingerTime && noteY(note, now) >= zoneY;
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

function queueColumn(lane) {
    if (mode !== 'playing' || falling?.stem.lane !== lane) return;
    const now = heardTime();
    if (!isReady(falling, now)) return;

    const { stem } = falling;
    const transition = queueStem(stem);
    if (!transition) return;

    scoreDisplay.textContent = String(++hits * 100);
    addHitEffect(falling, now);
    falling = undefined;
    setCue(undefined);
    stem.pad.setAttribute('data-queued', '');
    stem.element.setAttribute('data-queued', '');
    queued.set(stem.type, { stem, ...transition });
    showJudgment('Queued for the next bar · +100', 'queued', transition.start + 0.55);
}

function clearQueued(stem) {
    stem.element.removeAttribute('data-queued');
    stem.pad.toggleAttribute('data-queued', Boolean(stem.pad.querySelector('.stem[data-queued]')));
    queued.delete(stem.type);
}

function finishRound() {
    mode = 'finished';
    stopMix();
    setCue(undefined);
    if (falling) falling.element.remove();
    for (const { element } of selected.values()) element.removeAttribute('data-playing');
    for (const { stem } of queued.values()) clearQueued(stem);
    selected.clear();
    progress.style.transform = 'scaleX(1)';
    showSetup(`${hits * 100} points · ${hits} of ${chart.length} cues`, 'Play again');
}

function draw() {
    if (mode !== 'playing') return;
    const now = heardTime();
    if (now >= loopDuration) {
        finishRound();
        return;
    }
    if (instrumentsEnd && now >= instrumentsEnd) {
        selected.get('instruments')?.element.removeAttribute('data-playing');
        selected.delete('instruments');
        instrumentsEnd = 0;
    }
    for (const entry of queued.values()) {
        if (now >= entry.start) {
            setSelected(entry.stem);
            if (entry.stem.type === 'instruments') instrumentsEnd = entry.end;
            clearQueued(entry.stem);
        }
    }
    if (feedbackUntil && now > feedbackUntil) {
        judgment.textContent = '';
        feedbackUntil = 0;
    }

    if (falling && now > falling.time + lingerTime) {
        falling.element.remove();
        falling = undefined;
    }
    while (cursor < chart.length && chart[cursor].time + lingerTime < now) cursor++;
    if (!falling && cursor < chart.length && chart[cursor].time <= now + fallTime) {
        falling = makeNote(chart[cursor++]);
    }
    if (falling) moveNote(falling, now);
    setCue(falling && isReady(falling, now) ? falling.stem : undefined);
    progress.style.transform = `scaleX(${Math.max(0, now / loopDuration)})`;
    frame = requestAnimationFrame(draw);
}

function beginRound() {
    cursor = 0;
    hits = 0;
    feedbackUntil = 0;
    instrumentsEnd = 0;
    falling = undefined;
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
    for (const [lane, pad] of padButtons.entries()) {
        pad.setAttribute('aria-keyshortcuts', String(lane + 1));
        pad.addEventListener('click', () => queueColumn(lane));
    }
    queueZone.addEventListener('click', (event) => {
        if (event.target.dataset.lane !== undefined) queueColumn(Number(event.target.dataset.lane));
    });
    document.addEventListener('keydown', (event) => {
        if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
        const lane = Number(event.key) - 1;
        if (Number.isInteger(lane) && lane >= 0 && lane < padButtons.length) queueColumn(lane);
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) pauseRound();
    });
} else {
    message.textContent = 'This browser can’t play the mixer.';
}
