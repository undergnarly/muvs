import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { createCachedStartupImport, startAfterLoaderPaint } from './utils/startupImports';
import { initializeSiteLanguage } from './utils/useSiteLanguage';
import { watchPublicPages } from './utils/audience';
import './styles/global.css';

initializeSiteLanguage();
watchPublicPages();

// The shared-link library does not load the site's 3D scene or public CMS data.
const loadApp = createCachedStartupImport(() => import('./AppRoot.jsx'));
const App = React.lazy(loadApp);
const SiteProvider = React.lazy(() => import('./context/DataContext').then((module) => ({ default: module.DataProvider })));
const DubplatesPage = React.lazy(() => import('./components/pages/DubplatesPage'));
const Work = React.lazy(() => import('./work/Work.jsx'));
const isWork = /^\/(?:admin\/)?work(?:\/[a-z0-9][a-z0-9-]{1,65})?\/?$/.test(window.location.pathname);
const Studio = React.lazy(() => import('./studio/Studio.jsx'));
const isStudio = /^\/admin\/studio(?:\/(?:mastering|content|calendar|padtake|dj|beatmaker|lyrics))?\/?$/i.test(window.location.pathname);
const isDubplates = /^\/dubplates\/?$/i.test(window.location.pathname);

const mount = () => {
    const root = ReactDOM.createRoot(document.getElementById('root'));
    window.addEventListener('muvs:enter-game', () => root.unmount(), { once: true });
    root.render(
    <React.StrictMode>
        <BrowserRouter>
            <React.Suspense fallback={null}>
                {isWork ? <Work /> : isStudio ? <Studio /> : isDubplates ? <DubplatesPage /> :
                    <SiteProvider><React.Suspense fallback={null}><App /></React.Suspense></SiteProvider>}
            </React.Suspense>
        </BrowserRouter>
    </React.StrictMode>,
    );
};

startAfterLoaderPaint(window.__muvsLoaderPainted, { isLibrary: isDubplates || isStudio || isWork, loadApp, mount });
