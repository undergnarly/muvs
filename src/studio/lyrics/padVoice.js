// A noise burst followed by a voiced /a/. Build one mono buffer per instrument.
function syllable(context) {
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, Math.round(rate * .095), rate);
    const samples = buffer.getChannelData(0);
    let peak = 0, phase = 0, previous = 0;
    for (let i = 0; i < samples.length; i++) {
        const t = i / rate;
        const noise = Math.random() - .5;
        const burst = (noise - previous * .55) * Math.min(t / .001, 1) * Math.exp(-t * 112);
        previous = noise;

        // A short pitch fall excites three resonances as the vowel opens.
        const age = Math.max(0, t - .008);
        phase += (128 - 20 * age / .087) / rate;
        const cycle = phase % 1, pulse = cycle / 124;
        const onset = Math.exp(-age * 145);
        const vowel = Math.sin(2 * Math.PI * (725 - 290 * onset) * pulse) * Math.exp(-355 * pulse)
            + .79 * Math.sin(2 * Math.PI * (1160 + 340 * onset) * pulse) * Math.exp(-475 * pulse)
            + .16 * Math.sin(2 * Math.PI * 2500 * pulse) * Math.exp(-540 * pulse);
        const envelope = Math.min(1, age / .008) * (1 - age / .087) ** 1.08;
        samples[i] = .75 * burst + envelope * (vowel * Math.min(1, (1 - cycle) * 4) + .115 * noise);
        peak = Math.max(peak, Math.abs(samples[i]));
    }
    for (let i = 0; i < samples.length; i++) samples[i] *= .58 / peak;
    return buffer;
}

const noop = () => {};

export function makePadVoice(context) {
    const buffer = syllable(context);
    const output = context.createGain();
    output.connect(context.destination);
    const active = new Map();
    let disposed = false;
    function hit(when, accent = false) {
        if (disposed || context.state === 'closed' || !Number.isFinite(when)) return noop;
        const at = Math.max(when, context.currentTime);
        const source = context.createBufferSource(), level = context.createGain();
        source.buffer = buffer;
        level.gain.value = accent ? 1 : .78;
        source.connect(level).connect(output);
        function stop() {
            if (!active.delete(stop)) return;
            const now = context.currentTime;
            if (at >= now) source.stop();
            else {
                level.gain.setValueAtTime(level.gain.value, now);
                level.gain.linearRampToValueAtTime(0, now + .003);
                source.stop(now + .003);
            }
        }
        source.onended = () => {
            active.delete(stop);
            source.disconnect();
            level.disconnect();
        };
        active.set(stop, at);
        source.start(at);
        return stop;
    }
    function cancel(after = 0) {
        for (const [stop, at] of active) if (at >= after) stop();
    }
    function setVolume(value) {
        if (!disposed && Number.isFinite(value)) output.gain.value = Math.max(0, Math.min(1, value));
    }
    function dispose() {
        disposed = true;
        cancel();
        output.disconnect();
    }
    return {hit, setVolume, cancel, dispose};
}
