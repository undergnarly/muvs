import { clamp, palettes } from './course.js?v=1';

const roadWidth = 1.52;
const rows = 70;
const behind = 4;
const roadStep = 0.12;

function noise(seed) {
    const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return value - Math.floor(value);
}

export function createView(canvas, course, reduceMotion) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas is unavailable');

    const camera = {};
    const point = {};
    const slices = Array.from({ length: rows }, () => ({}));
    let w, h, dpr, focal, depth, eye, horizon, sky, halo, palette;
    let themeIndex = -1;

    function resize() {
        w = canvas.clientWidth;
        h = canvas.clientHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 1.8);
        canvas.width = Math.max(1, Math.round(w * dpr));
        canvas.height = Math.max(1, Math.round(h * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        eye = 2.4;
        horizon = h * 0.41;
        focal = Math.min(0.95 * w, 0.88 * h);
        depth = focal * eye / (h * 0.36);
        themeIndex = -1;
    }

    function applyPalette(index) {
        if (themeIndex === index) return;
        themeIndex = index;
        palette = palettes[index];
        sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, palette.zenith);
        sky.addColorStop(0.46, palette.horizon);
        sky.addColorStop(1, palette.floor);
        halo = ctx.createRadialGradient(w * 0.54, horizon * 0.88, 5, w * 0.54, horizon * 0.88, Math.min(w, h) * 0.37);
        halo.addColorStop(0, palette.haze + '75');
        halo.addColorStop(1, palette.haze + '00');
    }

    function polygon(color, ax, ay, bx, by, cx, cy, dx, dy) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.lineTo(cx, cy);
        if (dx !== undefined) ctx.lineTo(dx, dy);
        ctx.closePath();
        ctx.fill();
    }

    function project(item, out) {
        out.scale = focal / Math.max(depth * 0.34, item.z - camera.z + depth);
        out.x = w / 2 + (item.x - camera.x) * out.scale;
        out.y = horizon + (camera.y + eye - item.y) * out.scale;
    }

    function ridge(seed, height, color, shift) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, h);
        const spacing = Math.max(19, w / 28);
        for (let i = -2; i <= 31; i++) {
            const x = i * spacing + shift;
            const y = horizon + 8 - height * (0.22 + noise(seed + i) * 0.78);
            ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
    }

    function drawBackground() {
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, w, h * 0.74);
        ctx.fillStyle = '#c6d3f885';
        for (let i = 0; i < 41; i++) {
            const s = i + 141;
            const x = noise(s * 2) * w;
            const y = noise(s) * horizon * 0.93;
            const size = 0.45 + noise(s * 3) * 1.2;
            ctx.fillRect(x, y, size, size);
        }
        const shift = reduceMotion ? 0 : -2.8 * camera.x;
        ridge(19, h * 0.12, palette.haze + '27', shift);
        ridge(117, h * 0.071, palette.floor + 'cd', shift * 1.6);
    }

    function strip(a, b, left, right, color) {
        polygon(color, a.x + left * a.scale, a.y, a.x + right * a.scale, a.y,
            b.x + right * b.scale, b.y, b.x + left * b.scale, b.y);
    }

    function drawRoad(time) {
        for (let i = 0; i < slices.length; i++) {
            const sampleTime = time + (i - behind) * roadStep;
            course.sample(sampleTime, point);
            if (sampleTime < 0) point.z += sampleTime * 5.4;
            project(point, slices[i]);
            slices[i].z = point.z;
        }

        for (let i = slices.length - 1; i > 0; i--) {
            const far = slices[i];
            const near = slices[i - 1];
            const tile = Math.floor(near.z / 1.1);
            if (far.z - near.z < 0.001) continue;
            strip(far, near, -1.8, 1.8, palette.ground);
            strip(far, near, -roadWidth, roadWidth, tile % 2 ? '#101728' : '#151d2f');
            strip(far, near, -roadWidth, -roadWidth + 0.035, palette.accent + 'dc');
            strip(far, near, roadWidth - 0.035, roadWidth, palette.accent + 'dc');
            if (tile % 3 === 0) {
                for (const mark of [-0.49, 0.49]) strip(far, near, mark - 0.01, mark + 0.01, '#d8eafd49');
            }
            if (tile !== Math.floor(far.z / 1.1)) {
                ctx.strokeStyle = palette.haze + '39';
                ctx.lineWidth = 0.7;
                ctx.beginPath();
                ctx.moveTo(near.x - roadWidth * near.scale, near.y);
                ctx.lineTo(near.x + roadWidth * near.scale, near.y);
                ctx.stroke();
            }
            if (tile !== Math.floor(far.z / 1.1) && tile % 5 === 0) {
                for (const side of [-1, 1]) {
                    const x = near.x + side * (1.95 + noise(tile + side) * 1.25) * near.scale;
                    const spire = (0.35 + noise(tile * 3 + side) * 1.9) * near.scale;
                    polygon(palette.haze + '53', x - near.scale * 0.36, near.y, x, near.y - spire,
                        x + near.scale * 0.45, near.y);
                }
            }
        }
    }

    const eventPoint = {};
    const eventScreen = {};

    function drawGate(x, y, scale, rift) {
        const r = scale * 0.39;
        if (rift) {
            polygon('#461e38', x - r, y, x - r * 0.68, y - r * 1.4,
                x + r * 0.66, y - r * 1.4, x + r, y);
            ctx.strokeStyle = '#ff867c';
            ctx.lineWidth = Math.max(1, scale * 0.033);
            ctx.beginPath();
            ctx.moveTo(x - r, y);
            ctx.lineTo(x - r * 0.46, y - r * 1.49);
            ctx.lineTo(x - r * 0.09, y - r * 0.66);
            ctx.lineTo(x + r * 0.33, y - r * 1.56);
            ctx.lineTo(x + r, y);
            ctx.stroke();
            return;
        }
        const lift = y - r * 0.84;
        polygon(palette.accent + '2d', x - r, lift, x, lift - r, x + r, lift, x, lift + r);
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = Math.max(1, scale * 0.034);
        ctx.beginPath();
        ctx.moveTo(x - r, lift);
        ctx.lineTo(x, lift - r);
        ctx.lineTo(x + r, lift);
        ctx.lineTo(x, lift + r);
        ctx.closePath();
        ctx.stroke();
        polygon('#f3ffff', x - r * 0.16, lift, x, lift - r * 0.25, x + r * 0.16, lift, x, lift + r * 0.25);
    }

    function drawEvents(time, first) {
        const events = course.events;
        let end = first;
        while (end < events.length && events[end].time < time + roadStep * (rows - behind - 1)) end++;
        for (let i = end - 1; i >= first; i--) {
            const event = events[i];
            if (event.time < time) continue;
            course.sample(event.time, eventPoint);
            project(eventPoint, eventScreen);
            drawGate(eventScreen.x + event.offset * eventScreen.scale, eventScreen.y, eventScreen.scale, event.rift);
        }
    }

    function drawRider(offset, pulse, damaged) {
        const x = w / 2 + offset * focal / depth;
        const y = h * 0.77;
        const size = clamp(w * 0.06, 17, 40);
        const color = damaged ? '#ff9f91' : palette.accent;
        const trail = (0.8 + camera.energy * 0.7) * size;
        polygon(color + '45', x - size * 0.54, y + size * 0.2, x + size * 0.52, y + size * 0.2,
            x + size * 0.21, y + trail, x - size * 0.19, y + trail);
        polygon('#10182e', x - size * 1.05, y + size * 0.47, x, y - size * 1.13,
            x + size * 1.05, y + size * 0.47, x, y + size * 0.12);
        polygon(color, x - size * 1.05, y + size * 0.47, x, y - size * 1.13, x - size * 0.13, y + size * 0.04);
        polygon(color + 'df', x, y - size * 1.13, x + size * 1.05, y + size * 0.47, x + size * 0.13, y + size * 0.04);
        polygon('#effaff', x - size * 0.11, y - size * 0.25, x, y - size * 0.61, x + size * 0.11, y - size * 0.25, x, y - size * 0.11);
        if (!reduceMotion && pulse > 0) {
            ctx.strokeStyle = color;
            ctx.globalAlpha = pulse * 0.57;
            ctx.beginPath();
            ctx.ellipse(x, y + size * 0.24, size * (1.2 + 1 - pulse), size * 0.6, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
        }
    }

    function draw({ time, chapter, offset, first, pulse, damaged }) {
        applyPalette(chapter);
        course.sample(time, camera);
        drawBackground();
        drawRoad(time);
        drawEvents(time, first);
        drawRider(offset, pulse, damaged);
    }

    resize();
    return { resize, draw };
}
