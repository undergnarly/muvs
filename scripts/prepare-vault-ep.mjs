// Scoped one-off update. Run without --apply to inspect the result first.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const RELEASE_ID = '1780980196268';
export const vaultCopy = Object.freeze({
    description: [
        'Four dubstep-trap cuts.',
        'Bamboo & American flutes.',
        'Oud and deep bass.',
        'Bali jungle mysticism.',
        'Made for sound systems.',
    ].join('\n'),
    descriptionRu: [
        'Четыре дабстеп-трэп-трека.',
        'Бамбуковая и американская',
        'флейты, уд и глубокий бас.',
        'Мистика джунглей Бали.',
        'С любовью. Для саунд-систем.',
    ].join('\n'),
});

const codeCopy = {
    1783951691037: ['ИИ-АГЕНТЫ', 'ИИ-СИСТЕМЫ',
        'Создаю сложные системы ИИ-агентов для бизнеса: связываю модели, инструменты, данные и процессы в один рабочий контур.',
        'Моя работа не ограничивается чат-ботами. Я проектирую системы с несколькими агентами, автоматизирую процессы, подключаю память, базы знаний, Telegram и те инструменты, которыми команда уже пользуется.\n\nЯ создавал ИИ-системы для Nuanu на Бали, развиваю свои продукты и работаю с Fable Labs. Цель простая: меньше рутины, лучше решения и надёжные инструменты, которыми команда может управлять сама.'],
    1770869932578: ['ВЕБ-САЙТЫ', 'РАЗРАБОТКА',
        'Больше 10 лет разрабатываю сайты, продукты с ИИ и веб-системы под конкретные задачи.',
        'Делаю сайты, интерфейсы, лендинги, портфолио и сложные веб-системы. Совмещаю аккуратную инженерию, выразительный дизайн и разработку с помощью ИИ.\n\nСреди недавних работ — pacha-alpaca.com, bimxdv.com, bubble-screen.com, caffitaly.ru и muvs.dev. Работаю напрямую с клиентами, помогаю как с реализацией, так и с творческими решениями.'],
    1786600000002: ['VIBE PRODUCTION', 'МУЗЫКАЛЬНЫЕ ТЕХНОЛОГИИ',
        'Локальная система, которая связывает Codex с Ableton Live и помогает доводить идеи до релизов.',
        'Vibe Production OS — моя локальная система для работы над музыкой в Ableton Live с помощью ИИ. Codex подключается через защищённый MCP-мост: может управлять Live, проверять результат, вести журнал сессий, работать с плагинами, рендерить и оценивать звук.\n\nДанные остаются локально. Изменения требуют подтверждения, а журнал и точки отката дают контроль. Я хочу сделать музыкального помощника, который помнит, как я работаю, и понимает, на каком этапе трек.'],
    1783953605006: ['ADSUP.PRO', 'МАРКЕТИНГОВЫЕ ТЕХНОЛОГИИ',
        'ИИ для маркетинга: реклама, контент, общение с лидами и связь кампаний с выручкой в одном чате.',
        'Я участвую в разработке ADS UP — ИИ-платформы для маркетинга малого и среднего бизнеса. Из одного чата можно запускать и оптимизировать Google Ads и Meta Ads, создавать и публиковать контент, работать с лидами в Messenger и WhatsApp, анализировать аудиторию и связывать рекламу с выручкой.\n\nПлатформа работает через официальные API и собирает разрозненные маркетинговые задачи в одном рабочем пространстве.'],
    1786600000004: ['FABLE LABS', 'ИИ-АГЕНТСТВО',
        'Агентство проектирует ИИ-системы, автоматизацию и цифровые команды для основателей и растущего бизнеса.',
        'Я работаю с Fable Labs. Мы создаём ИИ-процессы, интеграции, автоматизацию, базы знаний и виртуальные команды под реальные задачи бизнеса.\n\nОт обследования и внедрения до обучения и поддержки: делаем системы, которыми можно пользоваться каждый день, с контролем над данными и без привязки к одной платформе.'],
};

const aboutCopy = [
    'Я музыкант и диджей. Мой звук вырос из британской танцевальной сцены, ямайской культуры и Бристоля. Годами я копил незаконченные треки. Теперь довожу их до релизов: музыке место в саунд-системах, а не на жёстких дисках. С 2023 года живу на Бали, и энергия острова стала частью моего звука.',
    'Помимо музыки, я пишу код: делаю ИИ-системы, сайты и приложения, которые снимают рутину и освобождают время для важного.',
    'Здесь — релизы и коллаборации, миксы, живые сеты, мои проекты и мой путь. Если тебе близко то, что я делаю, напиши мне или приходи на сет.',
].map(paragraph => `<p>${paragraph}</p>`).join('\n');

function fill(target, fields) {
    for (const [key, value] of Object.entries(fields)) {
        if (!String(target[key] || '').trim()) target[key] = value;
    }
}

export function prepareVaultEp(source) {
    const db = structuredClone(source);
    const release = db.releases?.find(item => String(item.id) === RELEASE_ID);
    if (!release || !['Veiled', 'Vault EP'].includes(release.title) || release.slug !== 'veiled') {
        throw new Error('Expected the existing Veiled/Vault EP record at /veiled');
    }
    const shanti = release.tracks?.filter(track => ['Shanti Roko', 'Shanti Koto'].includes(track.title));
    if (release.tracks?.length !== 4 || shanti?.length !== 1) throw new Error('Unexpected track list; review manually');
    // On a rerun, keep any descriptions or dates added by the owner since preparation.
    if (release.title === 'Veiled') {
        if (!String(release.description).startsWith('Veiled is a four-track journey')) throw new Error('Release copy has changed; review before replacing it');
        Object.assign(release, vaultCopy, { title: 'Vault EP', releaseDate: '29/11/26' });
    }
    shanti[0].title = 'Shanti Koto';
    if (db.about?.title === 'ABOUT') fill(db.about, { titleRu: 'Обо мне', contentRu: aboutCopy });
    for (const project of db.projects || []) {
        if (!Object.hasOwn(codeCopy, String(project.id))) continue;
        const [titleRu, typeRu, descriptionRu, fullDescriptionRu] = codeCopy[project.id];
        fill(project, { titleRu, typeRu, descriptionRu, fullDescriptionRu });
    }
    return { db, release };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [database, ...args] = process.argv.slice(2);
    if (!path.isAbsolute(database || '') || args.length > 1 || (args.length && args[0] !== '--apply')) {
        throw new Error('Usage: node prepare-vault-ep.mjs /absolute/path/db.json [--apply]');
    }
    const before = fs.readFileSync(database);
    const source = JSON.parse(before);
    const { db, release } = prepareVaultEp(source);
    const changed = JSON.stringify(source) !== JSON.stringify(db);
    const apply = args.includes('--apply');
    let backup;
    if (apply && changed) {
        const directory = path.dirname(database);
        const suffix = randomUUID();
        backup = path.join(directory, 'backups', `vault-ep-${suffix}.json`);
        const staged = path.join(directory, `.vault-ep-${suffix}.tmp`);
        const stat = fs.statSync(database);
        fs.writeFileSync(backup, before, { mode: 0o600, flag: 'wx' });
        let ownsStagedFile = false;
        try {
            const fd = fs.openSync(staged, 'wx', stat.mode & 0o777);
            ownsStagedFile = true;
            try {
                if (process.platform !== 'win32') fs.fchownSync(fd, stat.uid, stat.gid);
                fs.writeFileSync(fd, JSON.stringify(db, null, 2), 'utf8');
                fs.fsyncSync(fd);
            } finally {
                fs.closeSync(fd);
            }
            if (!fs.readFileSync(database).equals(before)) throw new Error('Database changed during update; rerun the dry run');
            fs.renameSync(staged, database);
            ownsStagedFile = false;
        } finally {
            if (ownsStagedFile) fs.unlinkSync(staged);
        }
    }
    console.log(JSON.stringify({ apply, changed, backup, id: release.id, title: release.title, slug: release.slug,
        trackTitles: release.tracks.map(track => track.title), releaseDate: release.releaseDate,
        homeEntry: db.siteSettings?.homeEntry || null }, null, 2));
}
