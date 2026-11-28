import { createScopeSampler, POINT_COUNT } from './waveform.js';

const TAU = 2 * Math.PI;
const STEP = TAU / POINT_COUNT;
const TOP = -Math.PI / 2;
const BOTTOM = Math.PI / 2;
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const demo = Float32Array.from({ length: POINT_COUNT }, (_, i) => {
    const angle = i * TAU / POINT_COUNT;
    return (.15 * Math.sin(angle * 6) + .058 * Math.sin(angle * 17)) * (.65 + .35 * Math.cos(angle * 3));
});

export function ringGeometry(width, height, size, placement) {
    const centerY = height * placement / 100;
    const span = Math.min(width, height, centerY * 2, (height - centerY) * 2);
    return { x: width / 2, y: centerY, radius: span * size / 220 };
}

function lettering(ctx, value, fontFamily, radius, size, lower, arc, strokeWidth) {
    const text = value.trim();
    if (!text) return null;
    const glyphs = segmenter ? [...segmenter.segment(text)].map(entry => entry.segment) : Array.from(text);
    const maximum = radius * (arc ? 1.88 : 1.47);
    let fontSize = Math.max(6, radius * .21 * size / 100);
    const font = () => `600 ${fontSize}px "${fontFamily}", Arial, sans-serif`;
    ctx.font = font();
    let widths = glyphs.map(glyph => ctx.measureText(glyph).width);
    const spacing = () => fontSize * (arc ? .08 : .048);
    const total = () => widths.reduce((sum, n) => sum + n + spacing(), -spacing());
    if (total() > maximum) {
        fontSize *= maximum / total();
        ctx.font = font();
        widths = glyphs.map(glyph => ctx.measureText(glyph).width);
    }
    const chosenFont = font();
    const centerAngle = lower ? BOTTOM : TOP;
    const { actualBoundingBoxAscent = fontSize * .7, actualBoundingBoxDescent = 0 } = ctx.measureText('H');
    const baseline = (actualBoundingBoxAscent - actualBoundingBoxDescent) / 2;
    const gap = arc ? (total() / 2 + fontSize * .15 + strokeWidth) / radius : 0;
    let cursor = -(total() + spacing()) / 2;
    const points = widths.map(w => {
        const start = cursor + (w + spacing()) / 2;
        cursor += w + spacing();
        return { start, offset: (lower ? -1 : 1) * start / radius };
    });
    return { gap, draw(textTurn) {
        ctx.font = chosenFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = arc ? 'alphabetic' : 'middle';
        for (let i = 0; i < glyphs.length; i++) {
            const { start, offset } = points[i];
            ctx.save();
            if (arc) {
                const angle = centerAngle + offset + textTurn;
                ctx.translate(radius * Math.cos(angle), radius * Math.sin(angle));
                ctx.rotate(offset + textTurn);
                ctx.fillText(glyphs[i], 0, baseline);
            } else {
                ctx.rotate(textTurn);
                ctx.fillText(glyphs[i], start, radius * (lower ? .42 : -.42));
            }
            ctx.restore();
        }
    } };
}

function traceWave(ctx, scope, phase, radius, amplitude, level, start, end) {
    const open = start !== undefined;
    const first = open ? Math.floor((start - phase) / STEP) + 1 : 0;
    const limit = open ? Math.ceil((end - phase) / STEP) : POINT_COUNT;
    if (open) ctx.moveTo(radius * Math.cos(start), radius * Math.sin(start));
    for (let i = first; i < limit; i++) {
        const angle = phase + i * STEP;
        const edge = open ? Math.max(0, Math.min(1, Math.min(angle - start, end - angle) / .19)) : 1;
        const index = ((i % POINT_COUNT) + POINT_COUNT) % POINT_COUNT;
        const r = radius + Math.max(-1, Math.min(1, scope[index] * level)) * amplitude * edge * edge * (3 - 2 * edge);
        const x = r * Math.cos(angle), y = r * Math.sin(angle);
        if (!open && i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    if (open) ctx.lineTo(radius * Math.cos(end), radius * Math.sin(end));
    else ctx.closePath();
}

export function reelPainter(canvas, settings, samples, fontFamily) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Не удалось открыть холст.');
    const { width, height } = canvas;
    const { x, y, radius } = ringGeometry(width, height, settings.size, settings.centerY);
    const readScope = createScopeSampler(samples);
    const widthOfStroke = Math.max(.85, settings.lineWidth * Math.min(width, height) / 1080);
    const arc = settings.textLayout === 'arc';
    const upper = lettering(ctx, settings.top, fontFamily, radius, settings.textSize, false, arc, widthOfStroke);
    const lower = lettering(ctx, settings.bottom, fontFamily, radius, settings.textSize, true, arc, widthOfStroke);
    const zoom = Math.max(1, settings.size / 100);
    const baseRadius = radius / zoom;
    const amplitude = zoom * Math.min(baseRadius * .245, Math.max(0, Math.min(x, y, height - y) - baseRadius) * .8);
    const level = settings.intensity / 100;
    return (sourceTime, clipTime, monochrome = false) => {
        const background = monochrome ? '#252b2b' : settings.background;
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, width, height);
        const scope = samples ? readScope(sourceTime) : demo;
        const rotation = clipTime * settings.rotation * Math.PI / 180;
        const textTurn = settings.rotateText ? rotation : 0;
        ctx.save();
        ctx.translate(x, y);
        ctx.strokeStyle = ctx.fillStyle = settings.stroke;
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.lineWidth = widthOfStroke;
        ctx.beginPath();
        const phase = TOP + rotation;
        const top = TOP + textTurn, bottom = BOTTOM + textTurn;
        if (upper?.gap && lower?.gap) {
            traceWave(ctx, scope, phase, radius, amplitude, level, top + upper.gap, bottom - lower.gap);
            traceWave(ctx, scope, phase, radius, amplitude, level, bottom + lower.gap, top + TAU - upper.gap);
        } else if (upper?.gap || lower?.gap) {
            const center = upper?.gap ? top : bottom;
            const gap = upper?.gap || lower.gap;
            traceWave(ctx, scope, phase, radius, amplitude, level, center + gap, center + TAU - gap);
        } else {
            traceWave(ctx, scope, phase, radius, amplitude, level);
        }
        ctx.stroke();
        upper?.draw(textTurn);
        lower?.draw(textTurn);
        ctx.restore();
    };
}
