// One-time CMS edit. Never run at startup: subsequent edits belong to the artist.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const studio = {
    id: 1798156800000, title: 'MUVS STUDIO', titleRu: 'MUVS STUDIO', type: 'ARTIST TOOLS', typeRu: 'ДЛЯ МУЗЫКАНТОВ',
    active: true, date: '2026', order: 0, liveUrl: '', githubUrl: '', technologies: [], features: [],
    coverImage: '/images/code/studio-release.jpg', thumbnail: '',
    gallery: ['/images/code/studio-release.jpg', '/images/code/studio-deck.jpg'],
    description: 'I built a studio for comparing mixes and planning my releases.',
    descriptionRu: 'Сделал студию, где сравниваю миксы и собираю свои релизы.',
    fullDescription: 'Is the new mix better, or just louder? I built MUVS Studio to switch between two versions at the same point in a track, match their loudness and pin notes to the waveform.\n\nI keep the shortlist, mix notes and release calendar together. The screenshots show how I use it on a four-track EP.',
    fullDescriptionRu: 'Новый микс стал лучше или просто громче? В MUVS Studio я сравниваю две версии с одной и той же секунды, выравниваю громкость и ставлю пометки прямо на волне.\n\nЗдесь же отбираю треки, собираю правки и планирую релиз. На скриншотах — пример с EP из четырёх треков.',
};

const edits = {
    1783951691037: {
        description: 'I build AI agents that take routine work out of your team’s inbox.',
        descriptionRu: 'Создаю ИИ-агентов, которые берут на себя рутину в чатах.',
        fullDescription: 'A request lands in Telegram. One agent looks up the project, another checks the details against your documents and drafts a reply. You review it before it goes out.\n\nI connect these workflows to the tools your team already uses. My work includes AI systems for Nuanu in Bali and projects with Fable Labs.',
        fullDescriptionRu: 'Например, в Telegram приходит запрос. Один агент находит проект, другой сверяет детали с документами и готовит ответ. Перед отправкой вы проверяете черновик.\n\nЯ связываю агентов с чатами, базами знаний и сервисами команды. Работал над ИИ-системами для Nuanu на Бали, сейчас работаю с Fable Labs.',
    },
    1770869932578: {
        description: 'I make websites you can play. Try the river scene for Shanti Koto.',
        descriptionRu: 'Создаю сайты, в которые можно играть. Попробуй сцену Shanti Koto.',
        liveUrl: 'https://muvs.dev/veiled-game',
        fullDescription: 'What if a release page felt like stepping inside the track? For my EP Veiled I built an interactive river scene. Open it and follow the boat through Shanti Koto.\n\nI build artist sites, portfolios and custom players. Other web projects include Pacha Alpaca, Bubble Screen and Caffitaly.',
        fullDescriptionRu: 'Как звучал бы сайт, если бы можно было оказаться внутри трека? Для своего EP Veiled я собрал интерактивную сцену на реке. Открой её и пройди маршрут на лодке под Shanti Koto.\n\nДелаю сайты артистов, портфолио и авторские плееры. Среди других работ — Pacha Alpaca, Bubble Screen и Caffitaly.',
    },
    1786600000002: {
        description: 'An assistant that remembers where I left off in Ableton Live.',
        descriptionRu: 'Ассистент, который помнит, на чём я остановился в Ableton Live.',
        fullDescription: 'Coming back to an unfinished track used to mean reconstructing the last session. I connected Codex to Ableton Live so I can pick up from saved decisions, check the current set and compare renders.\n\nThe session history stays local. I approve changes and can go back to a saved version.',
        fullDescriptionRu: 'Возвращаясь к старому треку, я тратил время на то, чтобы вспомнить последнюю сессию. Связал Codex с Ableton Live: теперь можно поднять заметки, проверить открытый проект и сравнить рендеры.\n\nИстория хранится локально. Изменения подтверждаю сам, а если идея не сработала, возвращаюсь к сохранённой версии.',
    },
    1783953605006: {
        description: 'One chat for launching ads and following the leads they bring in.',
        descriptionRu: 'Один чат для запуска рекламы и работы с заявками.',
        fullDescription: 'Which ad brought in a paying customer? I work on AdsUp.pro, a tool that connects campaigns in Google and Meta with incoming conversations in Messenger and WhatsApp.\n\nA business owner can plan content, adjust campaigns and trace a sale back to an ad without jumping between dashboards.',
        fullDescriptionRu: 'Какая реклама привела покупателя? Я участвую в разработке AdsUp.pro. Сервис связывает кампании в Google и Meta с обращениями в Messenger и WhatsApp.\n\nПредприниматель может подготовить публикацию, изменить кампанию и проследить путь от объявления до продажи в одном чате.',
    },
    1786600000004: {
        description: 'At Fable Labs I turn repetitive team tasks into automated workflows.',
        descriptionRu: 'В Fable Labs я автоматизирую повторяющиеся задачи команд.',
        fullDescription: 'At Fable Labs we start with a task people repeat every week. We map where information gets copied, who makes a decision and what happens when something is missing.\n\nI help connect the team’s tools and knowledge base, build the automation and teach people how to run it themselves.',
        fullDescriptionRu: 'В Fable Labs мы начинаем с задачи, которую люди повторяют каждую неделю. Смотрим, где вручную переносят данные, кто принимает решение и что происходит, если информации не хватает.\n\nЯ помогаю связать сервисы и базу знаний, настроить автоматизацию и научить команду управлять ею самостоятельно.',
    },
};

export function portfolioProjects(projects) {
    const visible = projects.filter(p => p.active !== false);
    const digest = createHash('sha256').update(JSON.stringify(visible)).digest('hex');
    if (digest !== '0ca99328bd1703f1dcc150454a36925786f56e60b2568cfcdcd1045d87593cc7'
        || projects.some(p => p.id === studio.id)) throw Error('Project list changed. Review before applying.');
    return [studio, ...projects.map(p => {
        if (p.active === false) return p;
        const next = { ...p, ...edits[p.id], order: p.order + 1 };
        if (p.id === 1770869932578) next.gallery = ['/images/code/shanti-koto.jpg', ...p.gallery];
        return next;
    })];
}

export function portfolioSettings(settings) {
    const { codeNewConfig: config } = settings;
    if (config?.billboard?.titleY !== 1.8 || config.billboard.artistY !== 1.6) throw Error('Code camera changed');
    return { ...settings, codeNewConfig: { ...config, billboard: { ...config.billboard, titleY: 2.68, artistY: 2.52 } } };
}

export function editPortfolio(edit, snapshot) {
    const file = path.resolve(process.argv[2]);
    const before = fs.readFileSync(file);
    const db = JSON.parse(before);
    edit(db);
    console.log('Portfolio:', db.projects.filter(p => p.active !== false).map(p => p.title));
    if (process.argv[3] === '--apply') {
        const backup = path.join(path.dirname(file), 'backups', snapshot);
        fs.writeFileSync(backup, before, { flag: 'wx', mode: 0o600 });
        const tmp = file + '.portfolio';
        fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { flag: 'wx', mode: 0o600 });
        if (!before.equals(fs.readFileSync(file))) throw Error('Concurrent edit; aborting');
        fs.renameSync(tmp, file);
        console.log('CMS updated; backup saved.');
    }
}

if (typeof process !== 'undefined' && process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
    editPortfolio(db => {
        db.projects = portfolioProjects(db.projects);
        db.siteSettings = portfolioSettings(db.siteSettings);
    }, 'projects-before-20261225.json');
}
