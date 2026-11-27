import { normalizeHomeEntry, resolveHomeEntryTarget } from '../../utils/homeEntry.js';

export function homeEntryDraftEqual(first, second) {
    const a = normalizeHomeEntry(first);
    const b = normalizeHomeEntry(second);
    return a.enabled === b.enabled && a.releaseId === b.releaseId;
}

export function validateHomeEntryDraft(draft, releases) {
    if (draft?.enabled !== true) return null;
    return resolveHomeEntryTarget(draft, releases)
        ? null
        : draft.releaseId
            ? 'Выбранный релиз недоступен. Выберите активный релиз или выключите открытие на релизе.'
            : 'Нет доступных релизов. Сначала добавьте и включите релиз в Music или выключите открытие на релизе.';
}

export function buildHomeEntryPatch(draft, releases) {
    if (validateHomeEntryDraft(draft, releases)) throw new TypeError('Invalid home entry selection.');
    return { homeEntry: normalizeHomeEntry(draft) };
}
