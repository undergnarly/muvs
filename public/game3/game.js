import { chapterSeconds, clamp, makeCourse, palettes } from './course.js?v=1';
import { createTransport, supportsAudio } from './audio.js?v=1';
import { createView } from './view.js?v=1';

const ride = document.querySelector('#ride');
const canvas = document.querySelector('#course');
const title = document.querySelector('#track-title');
const indexLabel = document.querySelector('#track-index');
const chapterProgress = [...document.querySelectorAll('.chapter-progress i')];
const scoreLabel = document.querySelector('#score');
const energyLabel = document.querySelector('#energy-number');
const energyFill = document.querySelector('#energy-fill');
const feedback = document.querySelector('#feedback');
const pauseButton = document.querySelector('#pause');
const leftButton = document.querySelector('#left');
const rightButton = document.querySelector('#right');
const overlay = document.querySelector('#overlay');
const overlayTitle = document.querySelector('#overlay-title');
const message = document.querySelector('#message');
const action = document.querySelector('#action');

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const scene = { time: 0, chapter: 0, offset: 0, first: 0, pulse: 0, damaged: false };

let mode = 'boot';
let course;
let view;
let transport;
let frame;
let lastFrame;
let target = 0;
let energy = 100;
let score = 0;
let feedbackUntil = 0;
let chapter = -1;
let missingIndex;
let pointerId = null;
let dragCenter = 0;
let dragScale = 1;

function setControls(playing) {
    pauseButton.disabled = !playing;
    leftButton.disabled = !playing;
    rightButton.disabled = !playing;
    overlay.hidden = playing;
}

function show(nextMode, heading, detail, verb, disabled = false) {
    mode = nextMode;
    setControls(false);
    overlayTitle.textContent = heading;
    message.textContent = detail;
    action.textContent = verb;
    action.disabled = disabled;
}

function showScore() {
    scoreLabel.textContent = score;
    energyLabel.textContent = energy;
    energyFill.style.transform = `scaleX(${energy / 100})`;
    ride.toggleAttribute('data-low-energy', energy <= 28);
}

function changeChapter(index) {
    if (chapter === index) return;
    chapter = index;
    title.textContent = course.tracks[index].title;
    indexLabel.textContent = `${String(index + 1).padStart(2, '0')} / 04`;
    indexLabel.setAttribute('aria-label', `Track ${index + 1} of ${course.tracks.length}`);
    ride.style.setProperty('--accent', palettes[index].accent);
}

function showProgress() {
    for (let i = 0; i < chapterProgress.length; i++) {
        const progress = clamp(scene.time / chapterSeconds - i, 0, 1);
        chapterProgress[i].style.transform = `scaleX(${progress})`;
    }
}

function announce(text, damaged) {
    feedback.textContent = text;
    feedbackUntil = scene.time + 0.8;
    scene.damaged = damaged;
    scene.pulse = 1;
    ride.toggleAttribute('data-rift', damaged);
}

function processEvent(event) {
    const touching = Math.abs(scene.offset - event.offset) <= (event.rift ? 0.34 : 0.46);
    if (event.rift) {
        if (!touching) return;
        energy = Math.max(0, energy - 23);
        announce('Rift · −23', true);
    } else if (touching) {
        score += 100;
        energy = Math.min(100, energy + 6);
        announce('Gate · +100', false);
    } else {
        energy = Math.max(0, energy - 6);
        announce('Missed gate · −6', true);
    }
    showScore();
}

function finish(won) {
    transport.stop();
    pointerId = null;
    show('result', won ? 'Ride complete' : 'Out of energy',
        won ? `${score} points · All four drops cleared` : `${score} points · Reached ${course.tracks[chapter].title}`,
        'Ride again');
    action.focus({ preventScroll: true });
}

function render(now) {
    if (mode !== 'playing') return;
    const dt = Math.min(0.06, (now - lastFrame) / 1000);
    lastFrame = now;
    const position = transport.position();
    scene.chapter = position.index;
    scene.time = position.time;
    scene.offset += (target - scene.offset) * (1 - Math.exp(-15 * dt));
    scene.pulse = Math.max(0, scene.pulse - dt * 3.2);
    changeChapter(position.index);

    while (scene.first < course.events.length && course.events[scene.first].time <= scene.time && energy > 0) {
        processEvent(course.events[scene.first++]);
    }
    if (feedbackUntil && scene.time > feedbackUntil) {
        feedback.textContent = '';
        feedbackUntil = 0;
    }
    showProgress();
    view.draw(scene);

    if (!energy || position.ended) {
        finish(energy > 0);
    } else if (position.waiting) {
        void recover(position.index + 1);
    } else {
        frame = requestAnimationFrame(render);
    }
}

function play() {
    mode = 'playing';
    setControls(true);
    lastFrame = performance.now();
    frame = requestAnimationFrame(render);
}

function resetRide() {
    Object.assign(scene, { time: 0, chapter: 0, offset: 0, first: 0, pulse: 0, damaged: false });
    target = 0;
    energy = 100;
    score = 0;
    feedbackUntil = 0;
    feedback.textContent = '';
    ride.removeAttribute('data-rift');
    showScore();
    showProgress();
    changeChapter(0);
}

async function recover(index) {
    missingIndex = index;
    show('buffering', course.tracks[index].title, 'Loading the next drop…', 'Loading…', true);
    try {
        await transport.load(index);
        if (document.hidden) {
            await transport.pause();
            show('paused', 'Paused', 'Resume to hear the next drop.', 'Resume');
            return;
        }
        play();
    } catch (error) {
        console.error(error);
        show('retry-drop', 'Drop unavailable', 'Try loading this drop again.', 'Retry');
    }
}

async function startRide() {
    show('loading', 'Ride the drops', 'Loading Shanti Koto…', 'Loading…', true);
    try {
        await transport.resume();
        await transport.load(0);
        if (document.hidden) {
            await transport.pause();
            show('ready', 'Ride the drops', 'Your first drop is ready.', 'Start ride');
            return;
        }
        resetRide();
        transport.start();
        play();
    } catch (error) {
        console.error(error);
        show('ready', 'Audio unavailable', 'Try loading the first drop again.', 'Retry');
    }
}

function pause() {
    if (mode !== 'playing') return;
    cancelAnimationFrame(frame);
    if (pointerId !== null && canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
    pointerId = null;
    void transport.pause().catch(error => console.error(error));
    show('paused', 'Paused', course.tracks[chapter].title, 'Resume');
    if (!document.hidden) action.focus({ preventScroll: true });
}

async function activate() {
    if (mode === 'boot-error') await boot();
    else if (mode === 'ready' || mode === 'result') await startRide();
    else if (mode === 'retry-drop') await recover(missingIndex);
    else if (mode === 'paused') {
        show('resuming', 'Paused', course.tracks[chapter].title, 'Resuming…', true);
        try {
            await transport.resume();
            if (document.hidden) {
                await transport.pause();
                show('paused', 'Paused', course.tracks[chapter].title, 'Resume');
            } else {
                play();
            }
        } catch (error) {
            console.error(error);
            show('paused', 'Paused', 'The sound is still paused. Try resuming again.', 'Resume');
        }
    }
}

function steer(input) {
    if (mode === 'playing') target = clamp(input, -1.12, 1.12);
}

canvas.addEventListener('pointerdown', (event) => {
    if (mode !== 'playing' || pointerId !== null || event.button !== 0) return;
    pointerId = event.pointerId;
    const rect = canvas.getBoundingClientRect();
    dragCenter = rect.left + rect.width / 2;
    dragScale = rect.height * 0.36 / 2.4;
    steer((event.clientX - dragCenter) / dragScale);
    canvas.setPointerCapture(pointerId);
});
canvas.addEventListener('pointermove', (event) => {
    if (pointerId === event.pointerId) steer((event.clientX - dragCenter) / dragScale);
});
canvas.addEventListener('lostpointercapture', (event) => {
    if (pointerId === event.pointerId) pointerId = null;
});

leftButton.addEventListener('click', () => steer(target - 0.91));
rightButton.addEventListener('click', () => steer(target + 0.91));
pauseButton.addEventListener('click', pause);
action.addEventListener('click', () => { void activate(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
document.addEventListener('keydown', (event) => {
    if (mode !== 'playing' || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape') pause();
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        steer(target + (event.key === 'ArrowLeft' ? -0.91 : 0.91));
    }
});

async function boot() {
    if (!supportsAudio) {
        show('unsupported', 'Audio unavailable', 'This browser does not support the ride.', 'Start ride', true);
        return;
    }
    show('boot', 'Ride the drops', 'Loading the route…', 'Loading…', true);
    try {
        const response = await fetch('/game3/course.json?v=1');
        if (!response.ok) throw new Error('Could not load the course');
        course = makeCourse((await response.json()).tracks);
        transport = createTransport(course.tracks);
        view = createView(canvas, course, reducedMotion.matches);
        new ResizeObserver(() => { view.resize(); view.draw(scene); }).observe(ride);
        resetRide();
        view.draw(scene);
        show('ready', 'Ride the drops', 'Drag or use the arrow keys. Catch light gates to keep your energy up. Dodge red rifts.', 'Start ride');
    } catch (error) {
        console.error(error);
        show('boot-error', 'Route unavailable', 'Try loading the route again.', 'Retry');
    }
}

void boot();
