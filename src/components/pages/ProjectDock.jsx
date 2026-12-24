import React, { useRef, useState } from 'react';
import { localizedField } from '../../utils/siteLanguage';
import { portfolioSlides } from '../../utils/portfolio';
import './ProjectDock.css';

function projectLink(value) {
    if (typeof value !== 'string' || !/^(?:https:\/\/|\/(?!\/))/i.test(value)) return null;
    try {
        const url = new URL(value, location.origin);
        if (!url.username && !url.password && (url.origin === location.origin || url.protocol === 'https:')) return url;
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
    const gallery = portfolioSlides(project, language).map(item => ({
        ...item, image: projectLink(item.image)?.href, url: projectLink(item.url)?.href,
    })).filter(item => item.image);
    const websites = String(project.id) === '1770869932578';
    const agent = String(project.id) === '1783951691037';
    const site = !websites && projectLink(project.liveUrl);
    const chat = projectLink(telegram);
    const contact = chat?.hostname === 't.me' && chat.protocol === 'https:';
    const [brief, setBrief] = useState('');
    const [photo, setPhoto] = useState(0);
    const [showPhotos, setShowPhotos] = useState(false);
    const [example, setExample] = useState('');
    const [failed, setFailed] = useState('');
    const slide = gallery[photo];
    const dialog = useRef(null);
    const touch = useRef(null);
    const swiped = useRef(false);
    const draft = contact && new URL(chat.href);
    const context = example ? title + ' · ' + example : title;
    const text = (ru
        ? 'Привет! Я с muvs.dev, посмотрел(а) «' + context + '». Хочу обсудить проект.'
        : 'Hi! I saw ' + context + ' on muvs.dev and would like to discuss a project.') +
        (brief.trim() ? '\n\n' + brief.trim() : '');
    if (draft) draft.searchParams.set('text', text);
    const open = (photos, fromSlide = false) => {
        setShowPhotos(photos);
        setExample(fromSlide ? slide?.title : '');
        if (!dialog.current.open) dialog.current.showModal();
        dialog.current.querySelector('.project-head button').focus({ preventScroll: true });
        dialog.current.scrollTop = 0;
    };
    const changePhoto = delta => setPhoto(n => (n + delta + gallery.length) % gallery.length);
    const previous = ru ? 'Предыдущий проект' : 'Previous project';
    const next = ru ? 'Следующий проект' : 'Next project';
    const discuss = ru ? 'Обсудить проект' : 'Discuss a project';
    const screens = websites ? (ru ? 'Сайты' : 'Sites') : (ru ? 'Скриншоты' : 'Screens');
    const visit = ru ? 'На сайт' : 'Visit site';
    const see = slide?.url ? visit : (ru ? 'Увеличить' : 'Enlarge');
    const preview = showPhotos && !!slide;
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
                        {visit} ↗</a>}
                    {agent && <button className="project-primary" onClick={() => open(true)}>{ru ? 'Пример' : 'Example'}</button>}
                    {!agent && !gallery.length && !site && contact && <button className="project-primary" onClick={() => open(false)}>{discuss} ↗</button>}
                </>}
            </div>
            {contact && (!detail || agent || gallery.length > 0 || site) && <button className="project-contact" onClick={() => open(false)}>{discuss} ↗</button>}
        </nav>
        <dialog className={'project-dialog' + (preview ? ' is-gallery' : '')} ref={dialog}
            aria-label={(showPhotos ? screens : discuss) + ' · ' + title}
            onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}
            onKeyDown={e => {
                e.stopPropagation();
                if (preview && e.key === 'ArrowLeft') changePhoto(-1);
                if (preview && e.key === 'ArrowRight') changePhoto(1);
            }}>
            <div className="project-sheet">
                <div className="project-head">
                    <strong>{preview ? title : context}</strong>
                    <button aria-label={ru ? 'Закрыть' : 'Close'} onClick={() => dialog.current.close()}>×</button>
                </div>
                {agent && showPhotos ? <>
                    <h2>{ru ? 'Пример работы агента' : 'Example workflow'}</h2>
                    <p>{ru ? 'Запрос в Telegram: «Клиент просит перенести съёмку на пятницу».' : 'Telegram request: “The client wants to move the shoot to Friday.”'}</p>
                    <p>{ru ? 'Агент сверяет календарь и условия договора, находит свободное время и готовит черновик.' : 'The agent checks the calendar and contract, finds a free slot and drafts a reply.'}</p>
                    <p>{ru ? '«Пятница, 15:00 свободна. Подтвердить перенос?» Без твоего одобрения агент не меняет бронь и не пишет клиенту.' : '“Friday at 3 pm is free. Confirm the change?” Nothing is booked or sent without your approval.'}</p>
                    {contact && <button className="project-primary" onClick={() => open(false)}>{discuss} ↗</button>}
                </> : preview ? <>
                    <a className="project-preview" key={slide.image} href={slide.url || slide.image}
                        target="_blank" rel="noopener noreferrer"
                        onTouchStart={e => {
                            swiped.current = false;
                            touch.current = e.touches.length === 1 ? e.touches[0] : null;
                        }}
                        onTouchCancel={() => { touch.current = null; }}
                        onTouchEnd={e => {
                            const start = touch.current, end = e.changedTouches[0];
                            touch.current = null;
                            if (!start || !end) return;
                            const dx = end.clientX - start.clientX;
                            if (Math.abs(dx) > Math.max(40, Math.abs(end.clientY - start.clientY))) {
                                swiped.current = true;
                                changePhoto(dx > 0 ? -1 : 1);
                            }
                        }}
                        onClick={e => { if (swiped.current && e.detail) e.preventDefault(); swiped.current = false; }}>
                        {failed === slide.image
                            ? (ru ? 'Превью недоступно' : 'Preview unavailable')
                            : <img src={slide.image} alt={slide.title || title} onError={() => setFailed(slide.image)} />}
                    </a>
                    <div className="project-legend" aria-live="polite" aria-atomic="true">
                        <span>{photo + 1} / {gallery.length}</span>
                        <strong>{slide.title || title}</strong>
                        {slide.caption && <p>{slide.caption}</p>}
                    </div>
                    <div className="project-actions">
                        {gallery.length > 1 && <button aria-label={ru ? 'Предыдущий экран' : 'Previous screen'} onClick={() => changePhoto(-1)}><Arrow back /></button>}
                        <a className="project-open" href={slide.url || slide.image} target="_blank" rel="noopener noreferrer">{see} ↗</a>
                        {gallery.length > 1 && <button aria-label={ru ? 'Следующий экран' : 'Next screen'} onClick={() => changePhoto(1)}><Arrow /></button>}
                    </div>
                    {contact && <button className="project-enquire" onClick={() => open(false, true)}>{ru ? 'Хочу похожий проект' : 'Discuss a similar project'} ↗</button>}
                </> : contact && <>
                    <h2>{ru ? 'Что хочешь сделать?' : 'What do you have in mind?'}</h2>
                    <label>{ru ? 'Опиши задачу в двух словах (необязательно)' : 'Describe your project in a few words (optional)'}
                        <textarea name="brief" rows={4} maxLength={500} value={brief} onChange={e => setBrief(e.target.value)}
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
