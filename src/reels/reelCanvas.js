import { createScopeSampler, POINT_COUNT } from './waveform.js';

const TAU = 2 * Math.PI;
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

function lettering(ctx, value, fontFamily, radius, size, lower, arc) {
    const text = value.trim();
    if (!text) return () => {};
    const glyphs = segmenter ? [...segmenter.segment(text)].map(entry => entry.segment) : Array.from(text);
    const distance = radius * .68;
    const maximum = arc ? distance * 1.75 : radius * 1.47;
    let fontSize = Math.max(6, radius * .21 * size / 100);
    const font = () => `600 ${fontSize}px "${fontFamily}", Arial, sans-serif`;
    ctx.font = font();
    let widths = glyphs.map(glyph => ctx.measureText(glyph).width);
    const spacing = () => fontSize * .048;
    const total = () => widths.reduce((sum, n) => sum + n + spacing(), 0);
    if (total() > maximum) {
        fontSize *= maximum / total();
        ctx.font = font();
        widths = glyphs.map(glyph => ctx.measureText(glyph).width);
    }
    const chosenFont = font();
    let cursor = -total() / 2;
    const points = widths.map(w => {
        const start = cursor + (w + spacing()) / 2;
        cursor += w + spacing();
        if (!arc) return [start, radius * (lower ? .42 : -.42), 0];
        const direction = lower ? -1 : 1;
        const offset = direction * start / distance;
        const angle = direction * -Math.PI / 2 + offset;
        return [Math.cos(angle) * distance, Math.sin(angle) * distance, offset];
    });
    return () => {
        ctx.font = chosenFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < glyphs.length; i++) {
            const [x, y, angle] = points[i];
            ctx.save();
            ctx.translate(x, y);
            if (angle) ctx.rotate(angle);
            ctx.fillText(glyphs[i], 0, 0);
            ctx.restore();
        }
    };
}

export function reelPainter(canvas, settings, samples, fontFamily) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Не удалось открыть холст.');
    const { width, height } = canvas;
    const { x, y, radius } = ringGeometry(width, height, settings.size, settings.centerY);
    const readScope = createScopeSampler(samples);
    const upper = lettering(ctx, settings.top, fontFamily, radius, settings.textSize, false, settings.textLayout === 'arc');
    const lower = lettering(ctx, settings.bottom, fontFamily, radius, settings.textSize, true, settings.textLayout === 'arc');
    const amplitude = Math.min(radius * .245, Math.max(0, Math.min(x, y, height - y) - radius) * .8);
    const widthOfStroke = Math.max(.85, settings.lineWidth * Math.min(width, height) / 1080);
    return (sourceTime, clipTime, monochrome = false) => {
        ctx.fillStyle = monochrome ? '#252b2b' : settings.background;
        ctx.fillRect(0, 0, width, height);
        const scope = samples ? readScope(sourceTime) : demo;
        const rotation = clipTime * settings.rotation * Math.PI / 180;
        ctx.save();
        ctx.translate(x, y);
        ctx.strokeStyle = ctx.fillStyle = settings.stroke;
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.lineWidth = widthOfStroke;
        ctx.beginPath();
        for (let i = 0; i < POINT_COUNT; i++) {
            const angle = i * TAU / POINT_COUNT + rotation - Math.PI / 2;
            const r = radius + Math.max(-1, Math.min(1, scope[i] * settings.intensity / 100)) * amplitude;
            if (i === 0) ctx.moveTo(r * Math.cos(angle), r * Math.sin(angle));
            else ctx.lineTo(r * Math.cos(angle), r * Math.sin(angle));
        }
        ctx.closePath();
        ctx.stroke();
        if (settings.rotateText) ctx.rotate(rotation);
        upper();
        lower();
        ctx.restore();
    };
}
