// Curated radio identities. Streams are deliberately unconfigured until launch.
// One switch restores the public menu, direct links and search entries together.
export const RADIO_PUBLIC = false;
export const RADIO_MENU_CAPTION = 'Three eras. One frequency.<br />Coming soon.';

const station = (value) => Object.freeze({
    ...value,
    genres: Object.freeze(value.genres),
    active: true,
    status: 'coming-soon',
    streamUrl: null,
    tracks: Object.freeze([]),
});

export const RADIO_STATIONS = Object.freeze([
    station({
        id: 'radio-roots', slug: 'roots', title: 'ROOTS',
        artists: '1970s–1980s', era: '1970s–1980s',
        artistsRu: '1970–1980-е', eraRu: '1970–1980-е',
        genres: ['Roots reggae', 'Dub'],
        description: 'Roots reggae and dub from the foundations of sound-system culture.<br />Coming soon.',
        descriptionRu: 'Рутс-регги и даб у истоков культуры саунд-систем.<br />Скоро.',
        coverImage: '/images/radio/radio-oldschool-v2.webp', order: 0,
    }),
    station({
        id: 'radio-y2k', slug: 'y2k', title: 'Y2K RADIO',
        artists: '1990s–2000s', era: '1990s–2000s',
        artistsRu: '1990–2000-е', eraRu: '1990–2000-е',
        genres: ['Dancehall', 'Old-school jungle'],
        description: 'Dancehall pressure and old-school jungle from the 1990s–2000s.<br />Coming soon.',
        descriptionRu: 'Дэнсхолл и олдскульный джангл 90-х и нулевых.<br />Скоро.',
        coverImage: '/images/radio/radio-y2k-v2.webp', order: 1,
    }),
    station({
        id: 'radio-new-era', slug: 'new-era', title: 'NEW ERA',
        artists: '2015–NOW', era: '2015–NOW',
        artistsRu: 'С 2015 ГОДА', eraRu: 'С 2015 года',
        genres: ['Modern bass', 'Future dub', 'Fresh releases'],
        description: 'Modern bass, future dub and fresh releases. Music from 2015 to now.<br />Coming soon.',
        descriptionRu: 'Современный бас, будущий даб и свежие релизы. С 2015 года.<br />Скоро.',
        coverImage: '/images/radio/radio-modern-v3.webp', order: 2,
    }),
]);
