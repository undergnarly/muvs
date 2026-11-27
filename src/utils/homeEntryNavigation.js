import { resolveHomeEntryTarget } from './homeEntry.js';

/** Only the initial root entry may auto-open a release; returning to menu is intentional. */
export function resolveInitialHomeEntry({ initialLocation, location, isLoaded, siteSettingsReady, homeEntry, releases }) {
    const initialRoot = initialLocation?.pathname === '/' && !initialLocation.hash
        && location?.pathname === '/' && initialLocation.key === location.key;
    if (!initialRoot) return { pending: false, target: null };
    if (!isLoaded) return { pending: true, target: null };
    if (!siteSettingsReady) return { pending: false, target: null };
    return { pending: false, target: resolveHomeEntryTarget(homeEntry, releases, location) };
}
