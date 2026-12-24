import { observeTrack, endTrack } from './listening.js';

export const getTrackUrl = (track) => track?.audioFile || track?.audioUrl || track?.audio || track?.url || '';

const EMPTY = { release: null, tracks: [], index: 0, current: 0, duration: 0, playing: false, muted: false, retained: false };

export function createAlbumTransport({ createAudio = () => new Audio(), acquireFocus = () => {} } = {}) {
    let state = EMPTY;
    let audio;
    let url = '';
    let rememberedScene;
    let attempt = 0;
    const listeners = new Set();
    const set = (patch) => {
        if (!Object.keys(patch).some(key => patch[key] !== state[key])) return;
        state = { ...state, ...patch };
        listeners.forEach(listener => listener());
    };

    const events = {
        timeupdate: () => set({ current: audio.currentTime }),
        durationchange: () => set({ duration: Number.isFinite(audio.duration) ? audio.duration : 0 }),
        play: () => { if (!audio.paused && url) set({ playing: true, retained: true }); },
        pause: () => { if (audio.paused) set({ playing: false }); },
        playing: () => { if (!audio.paused && url) set({ playing: true, retained: true }); },
        ended: () => {
            if (!audio.ended) return;
            if (state.tracks.length > 1) select((state.index + 1) % state.tracks.length, true);
            else set({ playing: false });
        },
        error: () => set({ playing: false }),
        volumechange: () => set({ muted: audio.muted }),
    };

    function getAudio() {
        if (audio) return audio;
        audio = createAudio();
        // Some mobile browsers buffer the entire first song for "metadata".
        audio.preload = 'none';
        Object.entries(events).forEach(([name, handler]) => audio.addEventListener(name, handler));
        return audio;
    }

    function pause() {
        ++attempt;
        audio?.pause();
        set({ playing: false });
    }

    function play() {
        if (!audio || !url) return;
        const version = ++attempt;
        observeTrack(audio, state.tracks[state.index]);
        acquireFocus();
        Promise.resolve(audio.play()).catch(() => {
            if (version === attempt && audio?.paused) set({ playing: false });
        });
    }

    function setSource(source) {
        if (source === url) return;
        endTrack(audio, !!source);
        pause();
        url = source;
        set({ current: 0, duration: 0 });
        if (source) getAudio().src = source;
        else if (audio) {
            audio.removeAttribute('src');
            audio.load();
        }
    }

    function select(index, autoplay) {
        const track = state.tracks[index];
        if (!track) return;
        set({ index });
        setSource(getTrackUrl(track));
        if (autoplay) play();
    }

    function adopt(release) {
        if (release === state.release) return;
        const tracks = (release?.tracks || []).filter(track => Boolean(getTrackUrl(track)));
        set({ release, tracks, index: 0, retained: false });
        setSource(getTrackUrl(tracks[0]));
    }

    return {
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        snapshot: () => state,
        audioTime: () => audio?.currentTime ?? 0,
        takePlayingAudio(index) {
            if (!audio || audio.paused || audio.ended || index !== state.index) return null;
            ++attempt;
            const element = audio;
            Object.entries(events).forEach(([name, handler]) => element.removeEventListener(name, handler));
            audio = undefined;
            return element;
        },
        followScene(release) {
            rememberedScene = release;
            if (!state.retained) adopt(release);
        },
        chooseRelease(release) {
            if (state.release === release) return;
            pause();
            adopt(release);
        },
        toggle() { if (audio?.paused) play(); else pause(); },
        pick(index) {
            if (state.index === index && !audio?.paused) pause();
            else select(index, true);
        },
        step(delta) {
            const count = state.tracks.length;
            if (count > 1) select((state.index + delta + count) % count, Boolean(audio && !audio.paused));
        },
        pause,
        dismiss() {
            pause();
            set({ retained: false });
            adopt(rememberedScene ?? null);
        },
        seek(fraction) {
            if (!audio || !Number.isFinite(audio.duration) || !Number.isFinite(fraction) || audio.duration <= 0) return;
            audio.currentTime = Math.max(0, Math.min(1, fraction)) * audio.duration;
            set({ current: audio.currentTime });
        },
        toggleMute() {
            if (!audio) return;
            audio.muted = !audio.muted;
            set({ muted: audio.muted });
        },
        dispose() {
            if (!audio) return;
            endTrack(audio);
            Object.entries(events).forEach(([name, handler]) => audio.removeEventListener(name, handler));
            this.followScene(null);
            this.dismiss();
            audio = undefined;
        },
    };
}
