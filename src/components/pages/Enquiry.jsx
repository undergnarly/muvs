import React, { useRef, useState } from 'react';
import { measure } from '../../utils/audience';
import './Enquiry.css';

export function Enquiry({ ru, subject, context, chat, brief, setBrief }) {
    const [site, setSite] = useState(!chat);
    const [email, setEmail] = useState('');
    const [state, setState] = useState('');
    const request = useRef({});
    const busy = state === 'busy';
    const t = (a,b) => ru ? a : b;
    const draft = chat && new URL(chat);
    if (draft) draft.searchParams.set('text', t(
        'Привет! Я с muvs.dev, посмотрел(а) «' + context + '». Хочу обсудить проект.',
        'Hi! I saw ' + context + ' on muvs.dev and would like to discuss a project.') +
        (brief.trim() ? '\n\n' + brief.trim() : ''));

    async function submit(e) {
        e.preventDefault();
        if (busy || !site) return;
        if (!brief.trim()) { e.currentTarget.elements.brief.focus(); setState('empty'); return; }
        const form = { project:context.slice(0,140), email:email.trim(), message:brief.trim(),
            company:e.currentTarget.elements.company.value };
        const body = JSON.stringify(form);
        setState('busy');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
            if (request.current.body !== body) request.current = { body, id:crypto.randomUUID() };
            const res = await fetch('/api/enquiries', {method:'POST',signal:controller.signal,
                headers:{'Content-Type':'application/json'},body:JSON.stringify({...form,id:request.current.id})});
            if (res.status === 429) { setState('limit'); return; }
            if (!res.ok || !(await res.json()).saved) throw Error('Not saved');
            measure('submitted', subject);
            setState('done');
            setBrief('');
            setEmail('');
            request.current = {};
        } catch { setState('error'); }
        finally { clearTimeout(timer); }
    }

    if (state === 'done') return <div role="status">
        <h2>{t('Заявка получена','Message received')}</h2>
        <p>{t('Спасибо! Отвечу на указанную почту.','Thanks! I’ll reply to the email you provided.')}</p>
        <button onClick={() => setState('')}>{t('Написать ещё','New message')}</button>
    </div>;
    return <form className="enquiry" onSubmit={submit}>
        <h2>{t('Что хочешь сделать?','What do you have in mind?')}</h2>
        <label>{t('О проекте','Your project')}
            <textarea name="brief" rows={3} required={site} maxLength={1000} value={brief} disabled={busy}
                onChange={e=>setBrief(e.target.value)}
                placeholder={t('Например, хочу сайт к выходу альбома…','I’m releasing an album and need a site…')} />
        </label>
        <input name="company" hidden autoComplete="off" tabIndex={-1} />
        {site && <>
            <label>{t('Email для ответа','Email for a reply')}
                <input required type="email" name="email" autoComplete="email" maxLength={254} value={email}
                    placeholder="you@example.com" disabled={busy} onChange={e=>setEmail(e.target.value)} />
            </label>
            <p>{t('Сохраню почту и сообщение, чтобы ответить на заявку.','I’ll keep your email and message to respond to this enquiry.')}</p>
            {state === 'empty' && <p role="alert">{t('Добавь описание задачи.','Please describe your project.')}</p>}
            {state === 'limit' && <p role="alert">{t('Слишком много попыток. Повтори через 10 минут.','Too many attempts. Try again in 10 minutes.')}</p>}
            {state === 'error' && <p role="alert">{t('Нет подтверждения. Проверь почту в форме и повтори отправку.','No confirmation. Check your email address and try again.')}</p>}
            <button className="project-primary" disabled={busy}>{busy ? '…' : t('Отправить заявку','Send enquiry')}</button>
        </>}
        {draft && !busy && <a className={site ? '' : 'project-primary'} href={draft.href} target="_blank"
            onClick={()=>measure('telegram',subject)} rel="noopener noreferrer">{t('Написать в Telegram','Continue in Telegram')} ↗</a>}
        {!site && <button type="button" className="enquiry-direct" onClick={()=>setSite(true)}>
            {t('Оставить заявку на сайте','Leave a message here')}
        </button>}
    </form>;
}
