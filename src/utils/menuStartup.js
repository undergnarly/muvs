import { MENU_ARTWORK, getObjectFallbackSrc } from '../data/menuArtwork';
import { preloadTexture } from '../hooks/useProgressiveTexture';
import { createStartupGate } from './menuStartupGate';
import { updateSplashProgress } from './splashProgress';
import { prepareMenuDecorationAssets } from './menuDecorations';

let resolveRendered;
let rendered = false;
let revealed = false;
const renderReady = new Promise((resolve) => { resolveRendered = resolve; });

export const markMenuArtworkRendered = () => {
    if (rendered) return;
    rendered = true;
    resolveRendered();
};
export const hasMenuBeenRevealed = () => revealed;
export const markMenuRevealed = () => { revealed = true; };

const startsOnMenu = window.location.pathname === '/';
const startup = createStartupGate({
    waitForRender: () => startsOnMenu ? Promise.all([renderReady, prepareMenuDecorationAssets(preloadTexture)]) : renderReady,
    prepare: async () => {
        // Inline fallbacks cost no requests. The visible mesh acquires its own
        // video through useObjectVideoTexture when it enters the frustum.
        updateSplashProgress(25);
        if (startsOnMenu) await Promise.all(MENU_ARTWORK.map(src => preloadTexture(getObjectFallbackSrc(src))));
        updateSplashProgress(65);
        await renderReady;
        updateSplashProgress(90);
    },
});
export const prepareMenuArtwork = startup.prepare;
export const waitForMenuArtwork = startup.start;
