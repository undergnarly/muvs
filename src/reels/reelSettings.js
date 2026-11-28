export const MAX_AUDIO_BYTES = 96 * 1024 * 1024;
export const MAX_AUDIO_SECONDS = 600;
export const MAX_CLIP_SECONDS = 60;

export const OUTPUT_PRESETS = {
    vertical: [1080, 1920],
    verticalHD: [720, 1280],
    square: [1080, 1080],
    horizontal: [1920, 1080],
};

export const DEFAULT_REEL = {
    top: 'MUVS', bottom: 'SOUND SYSTEM', textLayout: 'arc', rotateText: false,
    stroke: '#ffffff', background: '#7fff00', lineWidth: 5, size: 72, intensity: 125,
    textSize: 85, rotation: 12, centerY: 50, start: 0, length: 12, fps: 30,
    preset: 'vertical', width: 1080, height: 1920,
};

const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

export function clipRange(start, length, duration) {
    const total = Number.isFinite(duration) && duration > 0 ? duration : 0;
    const minLength = Math.min(.1, total);
    const inPoint = clamp(Number(start) || 0, 0, Math.max(0, total - minLength));
    const seconds = clamp(Number(length) || minLength, minLength, Math.min(MAX_CLIP_SECONDS, total - inPoint));
    return { start: inPoint, length: seconds, end: inPoint + seconds };
}

export function outputSize(preset, width, height) {
    if (Object.hasOwn(OUTPUT_PRESETS, preset)) return OUTPUT_PRESETS[preset];
    const side = (value, fallback) => 2 * Math.round(clamp(Number(value) || fallback, 320, 1920) / 2);
    return [side(width, 1080), side(height, 1920)];
}

export function framePlan(length, requestedFps, maxDuration = MAX_CLIP_SECONDS) {
    const fps = [24, 25, 30].includes(Number(requestedFps)) ? Number(requestedFps) : 30;
    return { fps, count: Math.max(1, Math.round(Math.min(maxDuration, length) * fps)) };
}

export function fileStem(name) {
    return name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|\p{Cc}]/gu, '').replace(/\s+/g, '-').slice(0, 70) || 'reel';
}

export function formatSeconds(seconds) {
    const value = Math.max(0, Number(seconds) || 0);
    const tenths = Math.round(value * 10);
    const minute = Math.floor(tenths / 600);
    return `${minute}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
}
