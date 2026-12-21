import { eventNames } from './passes.js';
import { createView } from './view.js';
import { skies } from './terrain.js';
import { advance, newRun, move, gatesFor, obstaclesFor, clamp, section, beat, landingTime, smooth } from './flight.js';

const $ = id => document.getElementById(id);
const ru = navigator.language.startsWith('ru');
const say = (en, russian) => ru ? russian : en;
document.documentElement.lang = ru ? 'ru' : 'en';
const pads = [], progress = [...$('progress').children];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tip = say('Swipe to steer. Fly through the rings.', 'Меняй курс свайпом. Пролетай сквозь кольца.');
const begin = say('Start flight', 'Начать полёт');
const retry = say('Try again', 'Попробовать снова');
const loading = say('Loading audio…', 'Загружаю звук…');
const failed = say('Audio unavailable. Check your connection.', 'Звук не загрузился. Проверь соединение.');
const resume = say('Resume', 'Продолжить');
const replay = say('Fly again', 'Ещё раз');
const idleTitle = 'Slipstream';
const tag = say('Wingsuit flight', 'Полёт в вингсьюте');
const action = $('action');
const actionLabel = action.querySelector('span');
$('tag').textContent = tag;
$('message').textContent = tip;
$('reset').textContent = say('Back to start', 'К началу');
$('pause').ariaLabel = say('Pause', 'Пауза');
$('prev').ariaLabel = say('Previous track', 'Предыдущий трек');
$('next').ariaLabel = say('Next track', 'Следующий трек');
$('pad').ariaLabel = say('Flight position', 'Позиция в полёте');

let all, tracks, gates, draw, audio, createTransport, output;
let run = newRun(), mode = 'boot', first = 0, chapter = 0, elapsed = 0;
let muted = false, resumeAfter = false, active, lastFrame, frame, lastChapter = -1;
let queued = -1, difficulty = 1, dangers = [];
const habitats = ru ? ['Вершина','Лес','Пещеры','Джунгли'] : ['Summit','Forest','Caves','Jungle'];
const modes = [...$('difficulty').children];
$('difficulty').ariaLabel = say('Difficulty', 'Сложность');
modes.forEach((button, index) => {
    if (ru) button.textContent = ['Легко', 'Средне', 'Сложно'][index];
    button.onclick = () => {
        difficulty = index;
        modes.forEach((el, i) => { el.ariaPressed = String(i === index); });
    };
});
const padLabels = ru
    ? ['Вверх влево', 'Вверх', 'Вверх вправо', 'Влево', 'Центр', 'Вправо', 'Вниз влево', 'Вниз', 'Вниз вправо']
    : ['Upper left', 'Up', 'Upper right', 'Left', 'Centre', 'Right', 'Lower left', 'Down', 'Lower right'];

function setMode(value) {
    mode = value;
    $('app').dataset.mode = value;
    $('menu').hidden = $('title').hidden = value === 'fly';
    $('flight').hidden = $('pause').hidden = value !== 'fly';
    $('selector').hidden = !['ready', 'boot'].includes(value);
    $('reset').hidden = !['paused', 'end', 'error'].includes(value);
    $('difficulty').hidden = value !== 'ready';
    $('summary').hidden = !['paused', 'end'].includes(value);
    action.disabled = value === 'busy' || value === 'boot';
    $('prev').disabled = $('next').disabled = value !== 'ready';
    active = null;
    updateFrame();
}
function menu(value, label, message, title = idleTitle) {
    $('message').textContent = message;
    $('title').querySelector('h1').textContent = title;
    actionLabel.textContent = label;
    setMode(value);
}
function color(index) {
    $('app').style.setProperty('--signal', skies[index][3]);
}
function choose(index) {
    if (!all) return;
    first = (index + 4) % 4;
    audio?.stop();
    tracks = all.slice(first);
    gates = [];
    dangers = [];
    $('app').dataset.stage = first;
    $('app').classList.remove('landing', 'collision');
    progress.forEach((el, i) => { el.hidden = i >= tracks.length; });
    run = newRun();
    chapter = 0;
    lastChapter = -1;
    resumeAfter = false;
    queued = -1;
    $('song').textContent = tracks[0].title;
    $('part').textContent = '0' + (first + 1) + ' / 04　' + habitats[first];
    color(first);
    menu('ready', begin, tip);
}
function connect(source, context) {
    if (!output) {
        output = context.createGain();
        output.gain.value = muted ? 0 : 1;
        output.connect(context.destination);
    }
    source.connect(output);
}
function volume() {
    $('sound').classList.toggle('muted', muted);
    $('sound').ariaLabel = muted ? say('Unmute', 'Включить звук') : say('Mute', 'Выключить звук');
    if (output) output.gain.setTargetAtTime(muted ? 0 : 1, output.context.currentTime, .018);
}
$('sound').onclick = () => { muted = !muted; volume(); };
volume();

function results() {
    $('summary').textContent = run.hits + ' / ' + gates.length + say(' rings', ' колец')
        + '　' + run.score + say(' pts', ' очк.') + '\n' + say('Best streak ', 'Лучшая серия ') + run.best;
}
function pause() {
    if (mode !== 'fly') return;
    resumeAfter = true;
    void audio.pause();
    results();
    menu('paused', resume, tracks[chapter].title, 'Paused');
}
function finish() {
    audio.stop();
    resumeAfter = false;
    results();
    let note = first ? say('Beach landing', 'Посадка на пляже') : say('All four tracks complete', 'Все четыре трека пройдены');
    try {
        const key = 'slipstream:best:' + first + ':' + difficulty;
        const best = Math.max(Number(localStorage.getItem(key)) || 0, run.score);
        localStorage.setItem(key, String(best));
        note = modes[difficulty].textContent + say(' · Best score ', ' · Рекорд ') + best;
    } catch {
        // Storage can be disabled in a private browser.
    }
    menu('end', replay, note, 'Finish');
}
function releaseAudio() {
    audio?.stop();
    audio?.dispose();
    audio = null;
    output?.disconnect();
    output = null;
}
async function play() {
    if (!all) { location.reload(); return; }
    const continuing = resumeAfter;
    menu('busy', loading, tip);
    try {
        if (!continuing) {
            if (!audio) audio = createTransport(tracks, connect);
            const seed = Math.floor(Math.random() * 4294967296);
            gates = gatesFor(tracks, difficulty, seed);
            dangers = obstaclesFor(gates, difficulty, seed);
            $('app').classList.remove('landing', 'collision');
            run = newRun();
            lastChapter = -1;
            queued = -1;
            chapter = 0;
        }
        await audio.resume();
        if (!continuing) {
            await audio.load(0);
            audio.start();
        } else if (queued >= 0) {
            await audio.load(queued);
            queued = -1;
        }
        resumeAfter = false;
        setMode('fly');
        if (document.hidden) pause();
    } catch {
        if (audio) void audio.pause()?.catch(() => {});
        menu('error', retry, failed);
    }
}
async function waitForAudio() {
    resumeAfter = true;
    queued = chapter + 1;
    menu('busy', loading, tracks[queued].title);
    try {
        await audio.load(queued);
        queued = -1;
        resumeAfter = false;
        setMode('fly');
        if (document.hidden) pause();
    } catch {
        void audio.pause();
        menu('error', retry, failed);
    }
}
function hud() {
    if (lastChapter !== chapter) {
        color((first + chapter) % 4);
        $('track').textContent = habitats[first + chapter];
        $('app').dataset.stage = first + chapter;
        $('horizon').textContent = tracks[chapter].title;
        $('number').textContent = '0' + (chapter + first + 1) + ' / 04';
        lastChapter = chapter;
    }
    progress.forEach((el, i) => el.style.setProperty('--pct', clamp(run.time / section - i, 0, 1) * 100 + '%'));
    const next = gates[run.next];
    const target = next?.cell;
    const hazard = dangers[run.obstacle];
    const warn = hazard && hazard.time < next?.time && hazard.time - run.time < 2.9;
    const now = run.time + first * section;
    const landing = now >= landingTime;
    $('app').classList.toggle('landing', landing);
    const since = run.time - chapter * section;
    $('horizon').style.opacity = (.78 - .34 * smooth(1, 6, since)) * (1 - smooth(landingTime - beat, landingTime + beat, now));
    if (!reduced) $('horizon').style.setProperty('--float', -run.x * 2.1 + 'vw');
    pads.forEach((pad, i) => {
        pad.classList.toggle('wanted', i === target);
        pad.classList.toggle('blocked', Boolean(warn && hazard.cells.includes(i)));
        pad.disabled = landing;
        if (pad.ariaPressed !== String(i === run.target)) pad.ariaPressed = String(i === run.target);
    });
    $('score').textContent = run.score;
    $('chain').textContent = run.streak > 1 ? run.streak + say(' in a row', ' подряд') : '';
    const v = run.verdict;
    $('app').classList.toggle('collision', Boolean(v?.crash && run.time - v.time < .33));
    $('verdict').textContent = v && run.time - v.time < .62
        ? (v.hit ? '+' + v.value : v.crash ? (v.value || say('Hit', 'Удар')) : say('Miss', 'Мимо')) : '';
    const threat = warn && hazard.cells.includes(run.target);
    const cue = next?.kind && next.time - run.time < 3.25 ? eventNames[next.kind][ru ? 1 : 0] : '';
    $('pad').classList.toggle('special', Boolean(cue));
    $('hint').textContent = threat ? (hazard.kind === 'rock' ? say('Dodge the rock', 'Облети скалу') : say('Dodge the birds', 'Облети птиц'))
        : cue || (run.time < 6 ? say('Swipe or tap the marked dot', 'Свайп или тап по точке в кольце') : '');
}

function render(now) {
    frame = 0;
    const flying = mode === 'fly';
    if (flying) {
        const state = audio.position();
        chapter = state.index;
        advance(run, gates, state.time, dangers);
        hud();
        if (state.ended) { finish(); return; }
        if (state.waiting) { void waitForAudio(); return; }
    }
    if (lastFrame && (flying || mode === 'ready' || mode === 'end')) elapsed += clamp((now - lastFrame) / 1000, 0, .08);
    lastFrame = now;
    const preview = !flying && run.time === 0;
    draw({ run, tracks: all, gates, elapsed, preview, start: flying, first, chapter, dangers });
    if (flying || ((mode === 'ready' || mode === 'end') && !reduced)) updateFrame();
}
function updateFrame() {
    if (draw && !frame) frame = requestAnimationFrame(render);
}
function steer(cell) {
    if (mode !== 'fly') return;
    // Settle old input before changing target so a last-millisecond tap
    // doesn't get applied to the entire preceding frame.
    if (run.time + first * section >= landingTime) return;
    advance(run, gates, audio.position().time, dangers);
    run.target = cell;
    hud();
}
for (const [cell, label] of padLabels.entries()) {
    const button = document.createElement('button');
    button.ariaLabel = label;
    button.dataset.cell = cell;
    button.onclick = () => steer(cell);
    $('pad').append(button);
    pads.push(button);
}
$('app').addEventListener('pointerdown', e => {
    if (mode !== 'fly' || !e.isPrimary || e.button !== 0 || e.target.closest('header')) return;
    const pad = e.target.closest('#pad');
    active = { id: e.pointerId, x: e.clientX, y: e.clientY, origin: run.target, pad };
    if (pad && e.target.dataset.cell != null) steer(Number(e.target.dataset.cell));
    $('app').setPointerCapture(e.pointerId);
});
$('app').addEventListener('pointermove', e => {
    if (!active || active.id !== e.pointerId) return;
    if (active.pad) {
        const rect = active.pad.getBoundingClientRect();
        const column = clamp(Math.floor((e.clientX - rect.left) / rect.width * 3), 0, 2);
        const row = clamp(Math.floor((e.clientY - rect.top) / rect.height * 3), 0, 2);
        return steer(column + row * 3);
    }
    const distance = Math.max(Math.abs(e.clientX - active.x), Math.abs(e.clientY - active.y));
    const offset = d => Math.abs(d) < Math.max(19, distance * .45) ? 0 : Math.sign(d);
    const cell = move(active.origin, offset(e.clientX - active.x), offset(active.y - e.clientY));
    if (cell !== run.target) steer(cell);
});
$('app').addEventListener('lostpointercapture', () => { active = null; });
const keys = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    w: [0, 1], s: [0, -1], a: [-1, 0], d: [1, 0] };
document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (mode === 'fly' && keys[e.key]) steer(move(run.target, ...keys[e.key]));
    else if (mode === 'fly' && /^[1-9]$/.test(e.key)) steer(Number(e.key) - 1);
    else if (e.key === 'Escape' && mode === 'fly') pause();
    else if (e.code === 'Space' && !e.target.closest('button,a')) mode === 'fly' ? pause() : action.click();
    else if (mode === 'ready' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) choose(first + keys[e.key][0]);
    else return;
    e.preventDefault();
});
$('prev').onclick = () => choose(first - 1);
$('next').onclick = () => choose(first + 1);
$('pause').onclick = pause;
$('reset').onclick = () => { releaseAudio(); choose(first); };
action.onclick = play;
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('resize', updateFrame);
$('sky').addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); });
$('sky').addEventListener('webglcontextrestored', updateFrame);

async function boot() {
    try {
        const url = new URL('/game3/audio.js?v=2', location.origin).href;
        const [player, response] = await Promise.all([
            import(/* @vite-ignore */ url), fetch('/game3/course.json?v=1'),
        ]);
        if (!player.supportsAudio || !response.ok) throw new Error('Audio unavailable');
        createTransport = player.createTransport;
        const course = await response.json();
        draw = createView($('sky'), reduced);
        all = course.tracks;
        choose(0);
    } catch (error) {
        console.error(error);
        menu('error', retry, say('Check the connection and WebGL support.', 'Проверь соединение и поддержку WebGL.'));
        $('reset').hidden = true;
    }
}
void boot();
