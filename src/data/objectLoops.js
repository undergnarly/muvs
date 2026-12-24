// Opt-in sidecars only. Keep CMS coverImage and original posters unchanged.
// Add an entry ONLY after visual/loop/alpha QA and deploying both files:
// '/images/menu/music2.webp': {
//   videoSrc: '/videos/objects/music.mp4',
//   alphaMaskSrc: '/videos/objects/music-alpha.png', width: 720, height: 720,
// }
export const OBJECT_LOOPS = Object.freeze({
    '/images/code/aurora-listen.webp': Object.freeze({
        posterSrc: '/images/code/aurora-poster.webp',
        videoSrc: '/images/code/aurora-dialogue.mp4', alphaMaskSrc: '/images/code/aurora-alpha.png', width: 576, height: 576,
    }),
    '/images/menu/music2.webp': Object.freeze({
        posterSrc: '/videos/objects/music-v3-poster-q90.webp',
        videoSrc: '/videos/objects/music-v3.mp4', alphaMaskSrc: '/videos/objects/music-alpha.png', width: 720, height: 720,
    }),
    '/images/menu/mixes-trans.webp': Object.freeze({
        posterSrc: '/videos/objects/mixes-v4-decoded-poster-q90.webp',
        videoSrc: '/videos/objects/mixes-v4.mp4', alphaMaskSrc: '/videos/objects/mixes-v4-alpha.png', width: 720, height: 720,
    }),
    '/images/menu/code2.webp': Object.freeze({
        posterSrc: '/videos/objects/code-v4-decoded-poster-q90.webp',
        videoSrc: '/videos/objects/code-v4.mp4', alphaMaskSrc: '/videos/objects/code-v4-alpha.png', width: 720, height: 720,
    }),
    '/uploads/1783951707737-ai-agents_trans.webp': Object.freeze({
        posterSrc: '/videos/objects/agents-v2-decoded-poster-q90.webp',
        videoSrc: '/videos/objects/agents-v2.mp4', alphaMaskSrc: '/videos/objects/agents-v2-alpha.png', width: 720, height: 720,
    }),
});

export const getObjectLoop = (poster) => (
    typeof poster === 'string' && Object.hasOwn(OBJECT_LOOPS, poster)
        ? OBJECT_LOOPS[poster]
        : null
);

export const getObjectPosterSrc = (poster) => getObjectLoop(poster)?.posterSrc || poster;

// Static menu artwork has no video sidecar and must not reach cache.preload.
export const getMenuObjectLoops = (posters) => posters.map(getObjectLoop).filter(Boolean);

export function isObjectPosterReady(texture, poster) {
    const source = texture?.image?.currentSrc || texture?.image?.src;
    if (!source || !poster) return false;
    const expected = getObjectPosterSrc(poster);
    try {
        const url = new URL(source, 'https://muvs.invalid');
        return url.pathname === expected || (url.pathname === '/api/image-preview' && url.searchParams.get('src') === expected);
    } catch { return false; }
}
