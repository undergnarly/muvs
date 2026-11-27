import { useEffect, useId, useRef, useState } from 'react';
import { useData } from '../../context/DataContext';
import { getHomeEntryReleases, HOME_MENU_PATH, normalizeHomeEntry, resolveHomeEntryTarget } from '../../utils/homeEntry';
import Button from '../ui/Button';
import { buildHomeEntryPatch, homeEntryDraftEqual, validateHomeEntryDraft } from './homeEntryAdminHelpers';
import './VisualEffectsSettings.css';
import './HomeEntrySettings.css';

function HomeEntryEditor({ initialValue, releases, updateSiteSettings }) {
    const [draft, setDraft] = useState(() => normalizeHomeEntry(initialValue));
    const [saved, setSaved] = useState(() => normalizeHomeEntry(initialValue));
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const prefix = useId();
    const selectedRef = useRef(null);
    const mounted = useRef(false);
    const inFlight = useRef(false);
    const available = getHomeEntryReleases(releases);
    const selectable = available.filter(release => release.id != null && String(release.id)
        && normalizeHomeEntry({ enabled: false, releaseId: String(release.id) }).releaseId === String(release.id));
    const missingSelection = Boolean(draft.releaseId) && !selectable.some(release => String(release.id) === draft.releaseId);
    const selectedRelease = draft.releaseId ? selectable.find(release => String(release.id) === draft.releaseId) : available[0];
    const previewTarget = resolveHomeEntryTarget({ ...draft, enabled: true }, releases);
    const dirty = !homeEntryDraftEqual(draft, saved);
    const error = validateHomeEntryDraft(draft, releases);

    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    const change = (field, value) => {
        setDraft(current => ({ ...current, [field]: value }));
        setFeedback(null);
    };
    const cancel = () => {
        setDraft(normalizeHomeEntry(saved));
        setFeedback({ kind: 'note', text: 'Несохранённые изменения отменены.' });
    };
    const save = async event => {
        event.preventDefault();
        if (inFlight.current || !dirty) return;
        if (error) {
            setFeedback({ kind: 'error', text: 'Настройка не сохранена. Выберите доступный релиз или выключите открытие на релизе.' });
            selectedRef.current?.focus();
            return;
        }
        const patch = buildHomeEntryPatch(draft, releases);
        inFlight.current = true;
        setSaving(true);
        setFeedback(null);
        try {
            const result = await updateSiteSettings(patch);
            if (!mounted.current) return;
            const confirmed = normalizeHomeEntry(result.homeEntry || patch.homeEntry);
            setSaved(confirmed);
            setDraft(confirmed);
            setFeedback({ kind: 'success', text: confirmed.enabled
                ? 'Сохранено. Новые посетители главной страницы будут попадать на релиз.'
                : 'Сохранено. Главная страница снова открывает меню.' });
        } catch {
            if (mounted.current) setFeedback({ kind: 'error', text: 'Не удалось сохранить настройку. Ваш выбор остался в форме; попробуйте ещё раз.' });
        } finally {
            inFlight.current = false;
            if (mounted.current) setSaving(false);
        }
    };

    return <section className="visual-effects-settings home-entry-settings" lang="ru" aria-labelledby={`${prefix}-title`} data-dirty={dirty}>
        <header className="ves-header">
            <div><h2 id={`${prefix}-title`}>Стартовая страница</h2><p>Выберите, что посетитель увидит при открытии muvs.dev: меню или страницу релиза.</p></div>
        </header>
        <form onSubmit={save} noValidate aria-busy={saving} aria-describedby={`${prefix}-status`}>
            <fieldset className="ves-editor" disabled={saving}>
                <legend className="he-visually-hidden">Вход на сайт</legend>
                <label className="ves-toggle he-enabled-toggle" htmlFor={`${prefix}-enabled`}>
                    <input id={`${prefix}-enabled`} type="checkbox" checked={draft.enabled}
                        aria-describedby={`${prefix}-entry-help`} onChange={event => change('enabled', event.target.checked)} />
                    <span>Открывать главную на релизе</span>
                </label>
                <p id={`${prefix}-entry-help`} className="ves-caption-help">Меняется только вход через главную. Прямые ссылки на другие страницы и возврат в меню остаются доступны.</p>
                <div className="ves-field he-release-field">
                    <label htmlFor={`${prefix}-release`}>Релиз на главной</label>
                    <select ref={selectedRef} id={`${prefix}-release`} value={draft.releaseId}
                        aria-invalid={Boolean(error)} aria-describedby={`${prefix}-release-help${error ? ` ${prefix}-release-error` : ''}`}
                        onChange={event => change('releaseId', event.target.value)}>
                        <option value="">Первый релиз в Music</option>
                        {missingSelection && <option value={draft.releaseId} disabled>Выбранный релиз недоступен</option>}
                        {selectable.map(release => <option key={release.id} value={String(release.id)}>{release.title || 'Без названия'}</option>)}
                    </select>
                    <small id={`${prefix}-release-help`} className="ves-hint">«Первый релиз в Music» следует порядку активных релизов в Music. Для постоянной ссылки выберите конкретный релиз.</small>
                    {error && <p id={`${prefix}-release-error`} className="ves-field-error">{error}</p>}
                    {!draft.enabled && (missingSelection || available.length === 0) && <p className="he-note">{missingSelection
                        ? 'Ранее выбранный релиз больше недоступен. Пока открытие на релизе выключено, главная показывает меню.'
                        : 'Пока нет доступных релизов. Главная будет открывать меню.'}</p>}
                </div>
            </fieldset>
            <div className="he-preview">
                <p>{draft.enabled
                    ? previewTarget ? `Главная будет открывать: ${selectedRelease?.title || 'выбранный релиз'}.` : 'Пока выбранный вход недоступен — выберите другой релиз.'
                    : 'После сохранения главная будет открывать меню.'}</p>
                <div className="ves-actions">
                    {previewTarget && <Button href={previewTarget} variant="outline" aria-label="Предпросмотр выбранного релиза в новой вкладке">Посмотреть релиз</Button>}
                    <Button href={HOME_MENU_PATH} variant="outline" aria-label="Открыть меню сайта в новой вкладке">Открыть меню</Button>
                </div>
            </div>
            <div className="ves-save-area">
                <div id={`${prefix}-status`} className={`ves-save-status${feedback ? ` is-${feedback.kind}` : ''}`}
                    role={feedback?.kind === 'error' ? 'alert' : 'status'} aria-atomic="true">
                    {saving ? 'Сохраняем настройку…' : feedback?.text || (error ? 'Исправьте выбор релиза перед сохранением.' : dirty ? 'Есть несохранённые изменения.' : 'Все изменения сохранены.')}
                </div>
                <div className="ves-actions">
                    <Button type="submit" variant="accent" disabled={saving || !dirty} aria-describedby={`${prefix}-status`}>{saving ? 'Сохраняем…' : 'Сохранить стартовую страницу'}</Button>
                    <Button variant="outline" onClick={cancel} disabled={saving || !dirty}>Отменить изменения</Button>
                </div>
            </div>
        </form>
    </section>;
}

export default function HomeEntrySettings() {
    const { siteSettings, releases, isLoaded, siteSettingsReady, updateSiteSettings } = useData();
    if (!isLoaded) return <section className="visual-effects-settings" lang="ru" aria-busy="true"><h2>Стартовая страница</h2><p role="status">Загружаем сохранённую настройку…</p></section>;
    if (!siteSettingsReady) return <section className="visual-effects-settings" lang="ru"><h2>Стартовая страница</h2><p role="alert">Не удалось загрузить сохранённую настройку. Обновите страницу перед изменениями.</p><Button variant="outline" onClick={() => window.location.reload()}>Загрузить настройки заново</Button></section>;
    return <HomeEntryEditor initialValue={siteSettings?.homeEntry} releases={releases} updateSiteSettings={updateSiteSettings} />;
}
