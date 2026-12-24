import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { editPortfolio } from './portfolio-2026.mjs';

const aurora = {
    id: 1798156800001, title: 'AURORA AI', titleRu: 'AURORA AI',
    type: 'INTERACTIVE AVATARS', typeRu: 'ИНТЕРАКТИВНЫЕ АВАТАРЫ',
    order: 2, active: true, date: '2026', thumbnail: '',
    coverImage: '/images/code/aurora-listen.webp',
    gallery: ['listen', 'voice', 'media', 'guide'].map(frame => '/images/code/aurora-' + frame + '.webp'),
    liveUrl: 'https://adsup.pro/cases/aurora', githubUrl: '', technologies: [], features: [],
    description: 'I built a voice guide for visitors to Nuanu in Bali.',
    descriptionRu: 'Голосовой аватар для гостей Nuanu на Бали.',
    fullDescription: '“Where can I find somewhere quiet?” Visitors at Nuanu can ask Aurora out loud. She answers in real time and shows them places around the park. No app or keyboard needed.\n\nI built the interactive avatar for an installation at Nuanu. A ring of light shows when Aurora is listening, speaking or showing a photo.',
    fullDescriptionRu: '«Куда пойти, если хочется тишины?» В Nuanu такой вопрос можно задать Авроре вслух. Она отвечает голосом и показывает места в парке. Не нужны ни приложение, ни клавиатура.\n\nЯ сделал цифрового аватара для инсталляции на Бали. По световому кольцу видно, когда Аврора слушает, отвечает или показывает фотографии.',
};

export function updateShowcase(projects) {
    const visible = projects.filter(p => p.active !== false);
    const digest = createHash('sha256').update(JSON.stringify(visible)).digest('hex');
    if (digest !== 'bb3b0f7684fffe89723afb939403c01368eb0c9fb917ed238c03a2d4a1716fe4'
        || projects.some(p => p.id === aurora.id)) throw Error('Project list changed. Check CMS edits first.');
    const [studio, agents, websites, vibe, adsup, fable] = visible;
    return [
        {
            ...studio,
            type: 'MUSIC STUDIO', typeRu: 'ДЛЯ МУЗЫКАНТОВ',
            gallery: [...studio.gallery, '/images/code/studio-mastering.jpg', '/images/code/studio-calendar.jpg'],
            description: 'My daily workspace for making music, planning content and releasing tracks.',
            descriptionRu: 'Моя студия на каждый день: от правок в треке до выхода релиза.',
            fullDescription: 'I built MUVS Studio for my own music and use it every day. I write lyrics, keep track of mix decisions, plan shoots and schedule posts alongside the release.\n\nI can switch between versions at the same second, leave notes on the waveform and compare masters blind at matched loudness. The names stay hidden until I pick a favourite.\n\nI can also connect an AI agent to help edit a track and listen back to changes. If you make music, I can build a studio around the way you work.',
            fullDescriptionRu: 'Я собрал MUVS Studio для своей музыки и пользуюсь ей каждый день. Здесь пишу тексты, веду треки и храню решения по каждому миксу. В одном календаре планирую съёмки, посты и выход релиза.\n\nСравниваю версии с одной и той же секунды и оставляю пометки на волне. Мастера слушаю вслепую с одинаковой громкостью. Названия вижу только после выбора.\n\nМожно подключить своего ИИ-агента: он помогает править трек и слушает, что изменилось. Если ты тоже пишешь музыку, могу собрать такую студию под твой процесс.',
        },
        {
            ...adsup, order: 1, type: 'DIGITAL AGENCY', typeRu: 'DIGITAL-АГЕНТСТВО',
            coverImage: '/images/code/adsup-agency.jpg', gallery: ['/images/code/adsup-agency.jpg'],
            description: 'We connect your website, ads and AI assistant to turn enquiries into bookings.',
            descriptionRu: 'Сайт, реклама и ИИ-бот, который помогает довести заявку до брони.',
            fullDescription: 'At AdsUp.pro we help businesses sell online. We design and build the site, create content, run ads and connect an AI assistant to answer customer questions.\n\nFor Circus Castle Bali we connected ad campaigns to bookings and payments. The team can see which ads bring in paying guests. We can build the whole system or work on one part.',
            fullDescriptionRu: 'В AdsUp.pro мы помогаем бизнесу продавать онлайн. Создаём сайт и контент, запускаем рекламу и подключаем ИИ-бота, который отвечает клиентам.\n\nДля Circus Castle Bali мы связали рекламу с бронированием и оплатой. Теперь команда видит, с каких объявлений приходят платящие гости. Можно заказать весь запуск или отдельную часть.',
        },
        aurora,
        {
            ...agents, order: 3,
            fullDescription: 'A request comes into Telegram. One agent finds the project, another checks the details against your documents and drafts a reply. You review it before it goes out.\n\nI build these workflows around your existing tools. At Nuanu in Bali my work included AI agents, searchable internal documents and business data connected to Odoo.',
            fullDescriptionRu: 'Например, в Telegram приходит запрос. Один агент находит проект, другой сверяет детали с документами и готовит ответ. Перед отправкой вы проверяете черновик.\n\nЯ связываю агентов с сервисами команды. В Nuanu на Бали работал с поиском по внутренним документам и ИИ-агентами, подключёнными к Odoo.',
        },
        { ...websites, order: 4 },
        { ...vibe, order: 5, active: false },
        { ...fable, order: 6, active: false },
        ...projects.filter(p => p.active === false),
    ];
}

if (typeof process !== 'undefined' && process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
    editPortfolio(db => { db.projects = updateShowcase(db.projects); }, 'projects-before-aurora-20261225.json');
}
