let view = { scene: null, revision: 0 };
let retained = false;
let owner;
const listeners = new Set();
const notify = () => listeners.forEach(listener => listener());

export const albumSession = {
    subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },
    view: () => view,
    retained: () => retained,
    show(scene) {
        const token = Symbol();
        owner = token;
        view = { scene, revision: view.revision + 1 };
        notify();
        return () => {
            if (owner !== token) return;
            owner = undefined;
            view = { scene: null, revision: view.revision + 1 };
            notify();
        };
    },
    setRetained(next) {
        if (next === retained) return;
        retained = next;
        notify();
    },
};

const EVENT = 'muvs:audio-focus';
export const claimAudioFocus = (source) => window.dispatchEvent(new CustomEvent(EVENT, { detail: source }));
export function onAudioFocus(callback) {
    const onFocus = event => callback(event.detail);
    window.addEventListener(EVENT, onFocus);
    return () => window.removeEventListener(EVENT, onFocus);
}
