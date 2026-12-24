// Same-origin, short-lived browser counts. Do not send URLs, referrers,
// form content, song filenames, user agents or other free-form event fields.
const optOut = 'muvs:audience:off';
const browserKey = 'muvs:audience:browser';
const sessionKey = 'muvs:audience:session';
const lifetime = 30 * 86400000;
let queue = [];
let timer;
let lastPage = '';
let active;
let installed = false;

export function audienceOff() {
    try { return localStorage.getItem(optOut) === '1' || navigator.doNotTrack === '1' || !!navigator.globalPrivacyControl; }
    catch { return true; }
}
function send(body) {
    return fetch('/api/audience', { method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true, priority: 'low' })
        .then(response => response.ok).catch(() => false);
}
export async function excludeBrowser(exclude = true) {
    try {
        if (!exclude) { localStorage.removeItem(optOut); return true; }
        localStorage.setItem(optOut,'1');
        clearTimeout(timer);
        queue = [];
        active = null;
        sessionStorage.removeItem(sessionKey);
        const id = localStorage.getItem(browserKey)?.split(':')[0];
        if (id && !await send({id, forget:true})) return false;
        localStorage.removeItem(browserKey);
        return true;
    } catch { return false; }
}
function acquisition() {
    const params = new URLSearchParams(location.search);
    const host = document.referrer ? new URL(document.referrer).hostname : '';
    const raw = (params.get('utm_source') || host).toLowerCase();
    const source = ['instagram','facebook','telegram','google','youtube','soundcloud','bandcamp'].find(name =>
        raw === name || raw.startsWith(name + '.') || raw.includes('.' + name + '.'))
        || new Map([['ig','instagram'],['fb','facebook'],['tg','telegram'],['t.me','telegram']]).get(raw)
        || (raw && raw !== location.hostname ? 'referral' : 'direct');
    const campaign = params.get('utm_campaign') || '';
    return { source, campaign: /^[a-z0-9_-]{1,36}$/i.test(campaign) ? campaign : '' };
}

function flush() {
    clearTimeout(timer);
    if (!active || !queue.length || audienceOff()) { queue = []; return; }
    send({id: active.id, source: active.source, campaign: active.campaign,
        lang: document.documentElement.lang, events: queue.splice(0,20)});
}
const publicRoute = () => /^\/(?:[a-z0-9-]*)\/?$/i.test(location.pathname)
    && !/^\/(?:admin|work|dubplates|login|projects|cv|reels|test|game\d*)\/?$/i.test(location.pathname);
export function measure(event, subject = 'site', value) {
    if (typeof window === 'undefined' || audienceOff() || !publicRoute()) return;
    try {
        const now = Date.now();
        if (!active || now - active.last > 1800000) {
            const old = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
            let [id, created] = (localStorage.getItem(browserKey) || '').split(':');
            if (!id || !(now - Number(created) < lifetime)) {
                id = crypto.randomUUID().replaceAll('-','');
                localStorage.setItem(browserKey,id + ':' + now);
            }
            const resume = old && old.id === id && now - old.last < 1800000;
            active = resume ? old : { id, ...acquisition() };
            if (!resume) queue.push({ event:'visit',subject:'site' },{event:'arrival',subject:String(subject)});
        }
        active.last = now;
        sessionStorage.setItem(sessionKey, JSON.stringify(active));
        queue.push({event, subject:String(subject), value});
        if (queue.length >= 18 || ['telegram','external','social'].includes(event)) flush();
        else if (queue.length <= 3) { clearTimeout(timer); timer = setTimeout(flush, 650); }
    } catch { /* Storage and telemetry are optional. */ }
}
export function watchPublicPages() {
    const view = () => {
        if (!publicRoute() || document.visibilityState !== 'visible') return;
        const route = location.pathname.split('/')[1] || 'home';
        const section = ['mixes','code'].includes(route) ? new URLSearchParams(location.search).get('item') : '';
        const page = section || route;
        if (page === lastPage) return;
        lastPage = page;
        measure('view',page);
    };
    if (!installed) {
        installed = true;
        for (const name of ['popstate','muvs:permalink-change','pageshow']) window.addEventListener(name, view);
        window.addEventListener('pagehide',flush);
        document.addEventListener('visibilitychange',()=>document.hidden ? flush() : view());
    }
    view();
}
