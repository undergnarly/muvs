// Only the retired collage files are replaced. Preserve later uploads from the CMS.
const collage = /^\/uploads\/(?:1766551883070-sites|1766551720313-sites2|1766555029166-sites3|1766555468864-sites4)\.webp$/;
const sites = [
    ['site-pacha.jpg', 'Pacha Alpaca', 'https://www.pacha-alpaca.com/', 'Explore the park and choose a visit in Bali.', 'Знакомство с парком на Бали и выбор программы посещения.'],
    ['site-bimx.jpg', 'BIMX Development', 'https://bimxdv.com/', 'Browse construction projects and request a consultation.', 'Портфолио строительной компании и заявка на консультацию.'],
    ['site-bubble.jpg', 'Bubble Screen', 'https://bubble-screen.com/', 'See the spherical LED display in use and book a slot.', 'Демонстрация сферического LED-экрана и бронирование рекламы.'],
];
const captions = {
    'shanti-koto.jpg': ['Shanti Koto · Veiled', 'Shanti Koto · Veiled'],
    'studio-release.jpg': ['Tracks and release notes', 'Треки и заметки к релизу'],
    'studio-deck.jpg': ['Review edits on the waveform', 'Правки на волне трека'],
    'studio-mastering.jpg': ['Compare masters blind', 'Слепое сравнение мастеров'],
    'studio-calendar.jpg': ['Plan a release', 'Планирование релиза'],
    'adsup-agency.jpg': ['AdsUp · Digital agency', 'AdsUp · Диджитал-агентство'],
    'aurora-listen.webp': ['Listening to a visitor', 'Слушает вопрос гостя'],
    'aurora-voice.webp': ['Answering in real time', 'Отвечает в реальном времени'],
    'aurora-media.webp': ['Showing places', 'Показывает места'],
    'aurora-guide.webp': ['Guide at Nuanu', 'Гид в Nuanu'],
};

export function visibleProject(item) {
    return !!item && item.active !== false && ![item.slug, item.title].some(value =>
        /^(fablelabs|vibeproduction)$/.test(String(value).replace(/[^a-z]/gi, '').toLowerCase()));
}

export function visibleMix(item) {
    return !!item && item.active !== false && String(item.id) !== '8087216343558';
}

export function portfolioSlides(project, language) {
    const ru = language === 'ru';
    const websites = String(project.id) === '1770869932578';
    const images = Array.isArray(project.gallery) ? project.gallery : [];
    const slides = images.flatMap(item => {
        const image = typeof item === 'string' ? item : item?.image;
        if (!image || typeof image !== 'string' || (websites && collage.test(image))) return [];
        const name = image.split('/').pop();
        const game = name === 'shanti-koto.jpg';
        return [{ image, title: (ru && item.titleRu) || item.title || captions[name]?.[Number(ru)] || '',
            url: item.url || ((!websites || game) && project.liveUrl) || '',
            caption: game ? (ru ? 'Ритм-игра внутри музыкального релиза.' : 'A rhythm game inside a record.') : '' }];
    });
    if (websites) for (const [file, title, url, en, translation] of sites) {
        if (!slides.some(s => s.url === url)) slides.push({ image: '/images/code/' + file, title, url, caption: ru ? translation : en });
    }
    return slides;
}
