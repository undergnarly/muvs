import { createScopeSampler, POINT_COUNT } from './waveform.js';

const TAU = 2 * Math.PI;
const TOP = -Math.PI / 2;
const BOTTOM = Math.PI / 2;
const wrapTurn = angle => ((angle % TAU) + TAU) % TAU;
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
    const halfAngle = arc ? total() / (2 * radius) : 0;
    let cursor = -(total() + spacing()) / 2;
    const points = widths.map(w => {
        const start = cursor + (w + spacing()) / 2;
        cursor += w + spacing();
        return { start, offset: (lower ? -1 : 1) * start / radius };
    });
    return { centerAngle, halfAngle, draw(contourX, contourY, rotation, textTurn, background, outline) {
        ctx.font = chosenFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = arc ? 'alphabetic' : 'middle';
        if (arc) {
            ctx.strokeStyle = background;
            ctx.lineWidth = Math.min(outline, fontSize * .065);
        }
        for (let i = 0; i < glyphs.length; i++) {
            const { start, offset } = points[i];
            ctx.save();
            if (arc) {
                const phase = wrapTurn(centerAngle + offset + textTurn - rotation - TOP) * POINT_COUNT / TAU;
                const low = Math.floor(phase) % POINT_COUNT;
                const high = (low + 1) % POINT_COUNT;
                const mix = phase - Math.floor(phase);
                ctx.translate(contourX[low] + (contourX[high] - contourX[low]) * mix,
                    contourY[low] + (contourY[high] - contourY[low]) * mix);
                ctx.rotate(offset + textTurn);
                if (glyphs[i].trim()) ctx.strokeText(glyphs[i], 0, baseline);
                ctx.fillText(glyphs[i], 0, baseline);
            } else {
                ctx.rotate(textTurn);
                ctx.fillText(glyphs[i], start, radius * (lower ? .42 : -.42));
            }
            ctx.restore();
        }
    } };
}

function letterDamping(angle, caption, textTurn) {
    if (!caption?.halfAngle) return 1;
    const distance = Math.abs(wrapTurn(angle - caption.centerAngle - textTurn + Math.PI) - Math.PI);
    const t = Math.max(0, Math.min(1, (distance - caption.halfAngle - .05) / .19));
    return .28 + .72 * t * t * (3 - 2 * t);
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
    const contourX = new Float64Array(POINT_COUNT);
    const contourY = new Float64Array(POINT_COUNT);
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
        for (let i = 0; i < POINT_COUNT; i++) {
            const angle = i * TAU / POINT_COUNT + rotation + TOP;
            const damping = Math.min(letterDamping(angle, upper, textTurn), letterDamping(angle, lower, textTurn));
            const r = radius + Math.max(-1, Math.min(1, scope[i] * settings.intensity / 100)) * amplitude * damping;
            contourX[i] = r * Math.cos(angle);
            contourY[i] = r * Math.sin(angle);
            if (i === 0) ctx.moveTo(contourX[i], contourY[i]);
            else ctx.lineTo(contourX[i], contourY[i]);
        }
        ctx.closePath();
        ctx.stroke();
        upper?.draw(contourX, contourY, rotation, textTurn, background, widthOfStroke * 1.15);
        lower?.draw(contourX, contourY, rotation, textTurn, background, widthOfStroke * 1.15);
        ctx.restore();
    };
}
