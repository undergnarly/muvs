import { useSyncExternalStore } from 'react';
import { defaultSiteLanguage, languagePreferenceKey, supportedLanguage } from './siteLanguage';

const subscribers = new Set();
let current;

function readLanguage() {
    if (current) return current;
    try {
        current = supportedLanguage(window.localStorage.getItem(languagePreferenceKey));
    } catch { /* Preference storage may be blocked. */ }
    current ||= supportedLanguage(document.documentElement.dataset.siteLanguage)
        || defaultSiteLanguage(null, navigator.language);
    return current;
}

export function initializeSiteLanguage() {
    document.documentElement.lang = readLanguage();
}

export function setSiteLanguage(value) {
    if (!supportedLanguage(value)) return;
    current = value;
    try { window.localStorage.setItem(languagePreferenceKey, value); } catch { /* Use this session. */ }
    initializeSiteLanguage();
    subscribers.forEach(listener => listener());
}

function subscribe(listener) {
    subscribers.add(listener);
    return () => subscribers.delete(listener);
}

export function useSiteLanguage() {
    return useSyncExternalStore(subscribe, readLanguage, () => 'en');
}
