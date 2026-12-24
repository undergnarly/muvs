import { loadPitchWave, pitchFrame, pitchWaveSource } from '../../utils/albumPitchWave.js';

// A flat resting line until the visual track arrives. Never block the game
// on this request or start a second audio decoder / animation loop.
export function skyWave(url) {
    const pixels = new Uint8ClampedArray(128).fill(128);
    let data, previous, count = 2, wash, height;
    loadPitchWave(pitchWaveSource(url)).then(wave => { data = wave; });
    function update(seconds, still) {
        const t = still ? 0 : seconds;
        if (!data || previous === t) return false;
        previous = t;
        pitchFrame(data, t, pixels);
        count = data.points;
        return true;
    }
    function paint(g, w, h, seconds, still) {
        update(seconds, still);
        const amplitude = Math.min(58, h * .09) / 64 * .235;
        g.save();
        // The sky wash belongs below the white line, not on top of it.
        if (height !== h) {
            height = h;
            wash = g.createLinearGradient(0, 0, 0, h * .60);
            wash.addColorStop(0, 'rgba(0,0,0,.36)');
            wash.addColorStop(1/3, 'rgba(0,0,0,.235)');
            wash.addColorStop(2/3, 'rgba(0,0,0,.075)');
            wash.addColorStop(1, 'rgba(0,0,0,0)');
        }
        g.fillStyle = wash;
        g.fillRect(0, 0, w, h * .60);
        g.strokeStyle = '#fff';
        g.lineWidth = 1.6;
        g.lineJoin = 'round';
        g.beginPath();
        for (let i = 0; i < count; i++) {
            const y = h * .2 - (pixels[i] - 128) * amplitude;
            g.lineTo(w * i / (count - 1), y);
        }
        g.stroke();
        g.restore();
    }
    return { pixels: new Uint8Array(pixels.buffer), update, paint, get count() { return count; } };
}
