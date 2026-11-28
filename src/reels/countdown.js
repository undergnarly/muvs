import { framePlan } from './reelSettings.js';

export const COUNTDOWN_LIMITS = { bpmMin: 30, bpmMax: 300, barsMax: 64, durationMax: 120 };
export const COUNTDOWN_RING_WIDTH = { min: 1, max: 32 };
export const DEFAULT_COUNTDOWN = { bpm: 140, bars: 16, textSize: 100, centerY: 50, stroke: '#ffffff', background: '#7fff00', ring: true, ringWidth: 9 };

const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
const numeric = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;

export function countdownTiming(bpm, bars) {
    const tempo = clamp(Math.round(numeric(bpm, DEFAULT_COUNTDOWN.bpm) * 100) / 100,
        COUNTDOWN_LIMITS.bpmMin, COUNTDOWN_LIMITS.bpmMax);
    const count = clamp(Math.round(numeric(bars, DEFAULT_COUNTDOWN.bars)), 1, COUNTDOWN_LIMITS.barsMax);
    const duration = (count * 4 * 60) / tempo;
    return { bpm: tempo, bars: count, duration };
}

export function barsRemaining(timing, time) {
    if (time >= timing.duration) return 0;
    const elapsedBars = Math.floor(Math.max(0, time) * timing.bpm / 240 + 1e-10);
    return Math.max(1, timing.bars - elapsedBars);
}

export function countdownFrames(timing, requestedFps) {
    if (timing.duration > COUNTDOWN_LIMITS.durationMax) throw new RangeError('Для экспорта уменьшите длительность до 2 минут.');
    return framePlan(timing.duration, requestedFps, COUNTDOWN_LIMITS.durationMax);
}

export function countdownPainter(canvas, settings, timing, fontFamily) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Не удалось открыть холст.');
    const { width, height } = canvas;
    const y = height * settings.centerY / 100;
    let size = Math.min(width * .36, height * .6) * settings.textSize / 100;
    const digits = String(timing.bars).length;
    const availableHeight = 2 * Math.min(y, height - y);
    const radius = settings.ring ? Math.min(width * .45, availableHeight * .44, size * (digits > 1 ? .97 : .74)) : 0;
    const unit = Math.min(width, height) / 1080;
    const strokeWidth = clamp(numeric(settings.ringWidth, DEFAULT_COUNTDOWN.ringWidth), COUNTDOWN_RING_WIDTH.min, COUNTDOWN_RING_WIDTH.max) * unit;
    const innerRadius = radius - COUNTDOWN_RING_WIDTH.max * unit / 2;
    const font = () => `600 ${Number(size.toFixed(3))}px "${fontFamily}", Arial, sans-serif`;
    ctx.font = font();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const figures = Array.from('0123456789', digit => ctx.measureText(digit));
    const widest = Math.max(...figures.map(m => Math.max(m.width, (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0))));
    const tallest = Math.max(...figures.map(m => (m.actualBoundingBoxAscent || size * .72) + (m.actualBoundingBoxDescent || 0)));
    size *= Math.min(1, (radius ? innerRadius * 1.53 : width * .88) / (widest * digits),
        (radius ? innerRadius * 1.05 : availableHeight * .87) / tallest);
    ctx.font = font();
    const { actualBoundingBoxAscent, actualBoundingBoxDescent } = ctx.measureText('8');
    const baseline = y + ((actualBoundingBoxAscent || size * .72) - (actualBoundingBoxDescent || 0)) / 2;
    const offsets = Array.from({ length: timing.bars + 1 }, (_, number) => {
        const { actualBoundingBoxLeft = 0, actualBoundingBoxRight = 0 } = ctx.measureText(String(number));
        return (actualBoundingBoxLeft - actualBoundingBoxRight) / 2;
    });
    const top = -Math.PI / 2;
    const turn = 2 * Math.PI;
    let previous, previousBackground, previousTime;
    return (time, monochrome = false) => {
        const count = barsRemaining(timing, time);
        const background = monochrome ? '#252b2b' : settings.background;
        if (count === previous && background === previousBackground && (!radius || !count || previousTime === time)) return;
        previous = count;
        previousBackground = background;
        previousTime = time;
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, width, height);
        if (count) {
            ctx.fillStyle = settings.stroke;
            ctx.fillText(String(count), width / 2 + offsets[count], baseline);
            if (radius) {
                const elapsed = clamp(time / timing.duration, 0, 1);
                ctx.beginPath();
                ctx.arc(width / 2, y, radius, top + turn * elapsed, top + turn);
                ctx.strokeStyle = settings.stroke;
                ctx.lineCap = 'round';
                ctx.lineWidth = Math.min(strokeWidth, radius * turn * (1 - elapsed));
                ctx.stroke();
            }
        }
    };
}
