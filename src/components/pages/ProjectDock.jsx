import React, { useRef, useState } from 'react';
import { localizedField } from '../../utils/siteLanguage';
import './ProjectDock.css';

function projectLink(value) {
    if (!value) return null;
    try {
        const url = new URL(value, location.origin);
        if (url.origin === location.origin || url.protocol === 'https:') return url;
    } catch { /* Empty or incomplete CMS links aren't actions. */ }
    return null;
}

const Arrow = ({ back }) => (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d={back ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
    </svg>
);

export function ProjectDock({ project, language, telegram, index, count, detail, onPrev, onNext, onDetails }) {
    const ru = language === 'ru';
    const title = localizedField(project, 'title', language);
    const gallery = (Array.isArray(project.gallery) ? project.gallery : [])
        .map(item => projectLink(typeof item === 'string' ? item : item?.image)?.href).filter(Boolean);
    const site = projectLink(project.liveUrl);
    const chat = projectLink(telegram);
    const contact = chat?.hostname === 't.me' && chat.protocol === 'https:';
    const [brief, setBrief] = useState('');
    const [photo, setPhoto] = useState(0);
    const [showPhotos, setShowPhotos] = useState(false);
    const dialog = useRef(null);
    const touch = useRef(null);
    const draft = contact && new URL(chat.href);
    if (draft) draft.searchParams.set('text', (ru
        ? 'Привет! Я с muvs.dev, посмотрел(а) «' + title + '». Хочу обсудить проект.'
        : 'Hi! I saw ' + title + ' on muvs.dev and would like to discuss a project.') +
        (brief.trim() ? '\n\n' + brief.trim() : ''));
    const open = photos => {
        setShowPhotos(photos);
        dialog.current.showModal();
    };
    const changePhoto = delta => setPhoto(n => (n + delta + gallery.length) % gallery.length);
    const previous = ru ? 'Предыдущий проект' : 'Previous project';
    const next = ru ? 'Следующий проект' : 'Next project';
    const discuss = ru ? 'Обсудить проект' : 'Discuss a project';
    const screens = ru ? 'Скриншоты' : 'Screens';
    const game = site?.origin === 'https://muvs.dev' && site.pathname === '/veiled-game';
    return <>
        {!detail && <p className="project-summary" aria-live="polite">
            <span className="sr-only">{title}. </span>{localizedField(project, 'description', language)}
        </p>}
        <nav className="project-dock" aria-label={ru ? 'Проекты' : 'Projects'}>
            <div className="project-actions">
                {!detail ? <>
                    <button aria-label={previous} disabled={!index} onClick={onPrev}><Arrow back /></button>
                    <button className="project-primary" onClick={() => onDetails(1)}>
                        {ru ? 'О проекте' : 'View project'} <span aria-hidden="true">↓</span>
                    </button>
                    <button aria-label={next} disabled={index + 1 >= count} onClick={onNext}><Arrow /></button>
                </> : <>
                    <button onClick={() => onDetails(0)} aria-label={ru ? 'К обложке проекта' : 'Project overview'}>↑</button>
                    {gallery.length > 0 && <button className="project-primary" onClick={() => open(true)}>{screens} · {gallery.length}</button>}
                    {site && <a className={gallery.length ? '' : 'project-primary'} href={site.href} target="_blank" rel="noopener noreferrer">
                        {game ? (ru ? 'Играть' : 'Play') : (ru ? 'На сайт' : 'Visit site')} ↗</a>}
                    {!gallery.length && !site && contact && <button className="project-primary" onClick={() => open(false)}>{discuss} ↗</button>}
                </>}
            </div>
            {contact && (!detail || gallery.length > 0 || site) && <button className="project-contact" onClick={() => open(false)}>{discuss} ↗</button>}
        </nav>
        <dialog className={'project-dialog' + (showPhotos ? ' is-gallery' : '')} ref={dialog}
            aria-label={(showPhotos ? screens : discuss) + ' · ' + title}
            onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}
            onKeyDown={e => {
                if (showPhotos && e.key === 'ArrowLeft') changePhoto(-1);
                if (showPhotos && e.key === 'ArrowRight') changePhoto(1);
            }}>
            <div className="project-sheet">
                <div className="project-head">
                    <strong>{title}</strong>
                    <button aria-label={ru ? 'Закрыть' : 'Close'} onClick={() => dialog.current.close()}>×</button>
                </div>
                {showPhotos ? <>
                    <img src={gallery[photo]} alt={title + ' · ' + screens + ' ' + (photo + 1)}
                        onTouchStart={e => { touch.current = e.touches.length === 1 ? e.touches[0] : null; }}
                        onTouchEnd={e => {
                            const start = touch.current, end = e.changedTouches[0];
                            if (!start || !end) return;
                            const dx = end.clientX - start.clientX;
                            if (Math.abs(dx) > Math.max(40, Math.abs(end.clientY - start.clientY))) changePhoto(dx > 0 ? -1 : 1);
                        }} />
                    <div className="project-actions">
                        <button aria-label={ru ? 'Предыдущий экран' : 'Previous screen'} onClick={() => changePhoto(-1)}><Arrow back /></button>
                        <a href={gallery[photo]} target="_blank" rel="noopener noreferrer" aria-live="polite">{photo + 1} / {gallery.length} ↗</a>
                        <button aria-label={ru ? 'Следующий экран' : 'Next screen'} onClick={() => changePhoto(1)}><Arrow /></button>
                    </div>
                </> : contact && <>
                    <h2>{ru ? 'Что хочешь сделать?' : 'What do you have in mind?'}</h2>
                    <label>{ru ? 'Опиши задачу в двух словах (необязательно)' : 'Describe your project in a few words (optional)'}
                        <textarea rows={4} maxLength={500} value={brief} onChange={e => setBrief(e.target.value)}
                            placeholder={ru ? 'Например, хочу сделать сайт к выходу альбома…' : 'I’m releasing an album and need a site…'} />
                    </label>
                    <p>{ru ? 'Откроется черновик в Telegram. Отправляешь его ты.' : 'Review the draft in Telegram before sending it.'}</p>
                    <a className="project-primary" href={draft.href} target="_blank" rel="noopener noreferrer">{ru ? 'Продолжить в Telegram' : 'Continue in Telegram'} ↗</a>
                    <a href={chat.href} target="_blank" rel="noopener noreferrer">{ru ? 'Просто открыть чат' : 'Open chat without a draft'}</a>
                </>}
            </div>
        </dialog>
    </>;
}
