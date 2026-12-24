export function supportedLanguage(value) {
    return value === 'ru' || value === 'en' ? value : null;
}

export function defaultSiteLanguage(country, acceptLanguage = '') {
    const code = String(country || '').toUpperCase();
    if (/^[A-Z]{2}$/.test(code) && code !== 'XX') return code === 'RU' ? 'ru' : 'en';
    const first = String(acceptLanguage).split(/[;,]/, 1)[0].trim();
    return /^ru(?:-|$)/i.test(first) ? 'ru' : 'en';
}

export const languagePreferenceKey = 'muvs-language';
// Troika loads one static face per mesh. Include Latin for bilingual project names.
export const CYRILLIC_REGULAR = '/fonts/Manrope500-ru.woff';
export const CYRILLIC_DISPLAY = '/fonts/Manrope700-ru.woff';
export const CYRILLIC_MENU = '/fonts/BebasNeue-Bold-ru.woff';
export const sceneFont = (text, latin, cyrillic = CYRILLIC_REGULAR) => /\p{Script=Cyrillic}/u.test(text || '') ? cyrillic : latin;

export function localizedField(item, key, language) {
    const translation = language === 'ru' && item?.[`${key}Ru`];
    return typeof translation === 'string' && translation.trim() ? translation : item?.[key];
}

export const RUSSIAN_SECTIONS = Object.freeze({
    music: 'Музыка', mixes: 'Миксы', code: 'Код', about: 'Обо мне', radio: 'Радио',
});

export function sectionLabel(key, english, language) {
    return language === 'ru' ? RUSSIAN_SECTIONS[key] || english : english;
}

export const russianMenuCaptions = Object.freeze({
    music: 'Слушай, поддерживай<br />и делись музыкой.<br />До встречи у саунд-системы.',
    mixes: 'Любимые треки, эксклюзивные дабы<br />и моя музыка.<br />У каждого микса своя история.',
    code: 'Сайты, ИИ и открытый код.<br />Посмотри мои проекты<br />или давай сделаем что-то вместе.',
    about: 'Кто я и чем живу.<br />Рад знакомству.',
    radio: 'Три эпохи. Одна частота.<br />Скоро.',
});
