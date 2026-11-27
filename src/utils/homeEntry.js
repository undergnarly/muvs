import { normalizePublicSlug, releaseEntries } from './publicSeo.js';

export const HOME_MENU_PATH = '/?menu=1';
const DEFAULTS = Object.freeze({ enabled: false, releaseId: '' });
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const safeId = value => value === '' || /^[a-z0-9][a-z0-9._:-]{0,127}$/i.test(value);

/** Public reads are fail-closed; invalid old data must never redirect to another page. */
export function normalizeHomeEntry(value) {
    if (!object(value) || (own(value, 'enabled') && typeof value.enabled !== 'boolean')
        || (own(value, 'releaseId') && typeof value.releaseId !== 'string')) return { ...DEFAULTS };
    const releaseId = (value.releaseId || '').trim();
    return safeId(releaseId) ? { enabled: value.enabled === true, releaseId } : { ...DEFAULTS };
}

/** Match the site's active, ordered, unique and non-reserved release permalinks. */
export const getHomeEntryReleases = releases => releaseEntries({ releases });

/** Only a fresh root entry is eligible; menu links and every deep link remain independent. */
export function resolveHomeEntryTarget(homeEntry, releases, { pathname = '/', search = '' } = {}) {
    if (pathname !== '/') return null;
    const settings = normalizeHomeEntry(homeEntry);
    if (!settings.enabled) return null;
    const query = new URLSearchParams(typeof search === 'string' ? search : '');
    if (query.get('menu') === '1') return null;
    const available = getHomeEntryReleases(releases);
    const release = settings.releaseId
        ? available.find(item => item.id != null && String(item.id) === settings.releaseId)
        : available[0];
    if (!release) return null;
    query.delete('item');
    const slug = normalizePublicSlug(release.slug || release.title);
    return `/${slug}${query.size ? `?${query}` : ''}`;
}

/** Owner saves replace this small branch atomically and never accept arbitrary redirect URLs. */
export function validateHomeEntrySettings(value, releases) {
    if (!object(value) || !own(value, 'enabled') || !own(value, 'releaseId')
        || Object.keys(value).some(key => key !== 'enabled' && key !== 'releaseId')
        || typeof value.enabled !== 'boolean' || typeof value.releaseId !== 'string'
        || !safeId(value.releaseId.trim())) throw new TypeError('Home entry must contain a boolean enabled flag and a safe release ID.');
    const normalized = normalizeHomeEntry(value);
    if (normalized.enabled && !resolveHomeEntryTarget(normalized, releases)) {
        throw new TypeError('Choose an available published release before enabling home entry.');
    }
    return normalized;
}
