export const ANALYSIS_RATE = 8000;
export const POINT_COUNT = 160;
const TAU = 2 * Math.PI;
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));

function filter(signal, rate, hz, highpass, backward) {
    const omega = TAU * hz / rate;
    const cos = Math.cos(omega);
    const alpha = Math.sin(omega) / Math.SQRT2;
    const a0 = 1 + alpha;
    const b0 = (1 + (highpass ? cos : -cos)) / (2 * a0);
    const b1 = (highpass ? -2 : 2) * b0;
    const a1 = -2 * cos / a0;
    const a2 = (1 - alpha) / a0;
    let z1 = 0, z2 = 0;
    for (let step = 0; step < signal.length; step++) {
        const i = backward ? signal.length - 1 - step : step;
        const x = signal[i];
        const y = b0 * x + z1;
        z1 = b1 * x - a1 * y + z2;
        z2 = b0 * x - a2 * y;
        signal[i] = y;
    }
}

export function prepareScope(audio) {
    const stride = audio.sampleRate / ANALYSIS_RATE;
    const left = audio.getChannelData(0);
    const right = audio.numberOfChannels > 1 ? audio.getChannelData(1) : left;
    const data = new Float32Array(Math.ceil(left.length / stride));
    for (let i = 0; i < data.length; i++) {
        const from = Math.min(left.length - 1, Math.floor(i * stride));
        const to = Math.min(left.length, Math.max(from + 1, Math.floor((i + 1) * stride)));
        let sum = 0;
        for (let j = from; j < to; j++) sum += (left[j] + right[j]) * .5;
        data[i] = sum / (to - from);
    }
    for (const backwards of [false, true]) {
        filter(data, ANALYSIS_RATE, 32, true, backwards);
        filter(data, ANALYSIS_RATE, 900, false, backwards);
    }
    return data;
}

export function detectPeriod(window, rate = ANALYSIS_RATE, work = new Float32Array(Math.floor(rate / 20) + 1)) {
    const min = Math.max(2, Math.floor(rate / 1800));
    const max = Math.min(Math.floor(rate / 20), Math.floor(window.length / 2));
    if (max <= min) return 0;
    let energy = 0;
    for (let i = 0; i < window.length; i++) energy += window[i] ** 2;
    if (energy / window.length < 1e-8) return 0;
    let cumulative = 0, best = min;
    work[0] = 1;
    for (let lag = 1; lag <= max; lag++) {
        let difference = 0;
        const count = window.length - lag;
        for (let i = 0; i < count; i++) {
            const delta = window[i] - window[i + lag];
            difference += delta * delta;
        }
        difference /= count;
        cumulative += difference;
        work[lag] = cumulative > 1e-15 ? difference * lag / cumulative : 1;
        if (lag > min + 1 && work[lag - 1] < .18 && work[lag - 1] <= work[lag]) {
            best = lag - 1;
            break;
        }
        if (lag >= min && work[lag] < work[best]) best = lag;
    }
    if (work[best] > .30) return 0;
    if (best >= max || !work[best + 1]) return best;
    const a = work[best - 1], b = work[best], c = work[best + 1];
    const divisor = a - 2 * b + c;
    return best + (Math.abs(divisor) > 1e-8 ? clamp(.5 * (a - c) / divisor, -.5, .5) : 0);
}

export function createScopeSampler(samples) {
    const window = new Float32Array(Math.round(.14 * ANALYSIS_RATE));
    const reference = new Float32Array(window.length);
    const work = new Float32Array(Math.floor(ANALYSIS_RATE / 20) + 1);
    const points = new Float32Array(POINT_COUNT);
    const smooth = new Float32Array(POINT_COUNT);
    let last = -1;
    const at = (index) => samples?.[index] || 0;
    return (seconds) => {
        const center = Math.max(0, Math.round(seconds * ANALYSIS_RATE));
        if (center === last || !samples?.length) return smooth;
        last = center;
        const startWindow = center - window.length / 2;
        for (let i = 0; i < window.length; i++) window[i] = at(startWindow + i);
        const period = detectPeriod(window, ANALYSIS_RATE, work);
        const span = period ? 3 * period : .038 * ANALYSIS_RATE;
        let start = center - span / 2;
        if (period) {
            reference.set(window);
            const cutoff = Math.min(ANALYSIS_RATE * .4, 1.4 * ANALYSIS_RATE / period);
            filter(reference, ANALYSIS_RATE, cutoff, false, false);
            filter(reference, ANALYSIS_RATE, cutoff, false, true);
            let distance = Infinity;
            for (let i = 0; i < reference.length - 1; i++) {
                const a = reference[i], b = reference[i + 1];
                if (a > 0 || b <= 0) continue;
                const crossing = startWindow + i - a / (b - a);
                const difference = Math.abs(crossing - (center - span / 2));
                if (difference < distance) { start = crossing; distance = difference; }
            }
        }
        for (let i = 0; i < POINT_COUNT; i++) {
            const position = start + span * i / POINT_COUNT;
            const index = Math.floor(position), fraction = position - index;
            points[i] = at(index) * (1 - fraction) + at(index + 1) * fraction;
        }
        for (let i = 0; i < POINT_COUNT; i++) {
            const edge = Math.min(i, POINT_COUNT - 1 - i);
            const weight = Math.min(1, edge / 9);
            const value = .24 * points[(i + POINT_COUNT - 1) % POINT_COUNT] + .52 * points[i]
                + .24 * points[(i + 1) % POINT_COUNT];
            smooth[i] = edge ? clamp(value * weight * 1.12, -.94, .94) : 0;
        }
        return smooth;
    };
}
