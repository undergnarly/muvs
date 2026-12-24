const scenes = new Map([
    ['veiled-shanti-roko', 'koto'],
    ['veiled-title-track', 'grove'],
    ['veiled-mantras', 'duel'],
    ['veiled-javanese-dub', 'dub'],
]);

export const trackScene = (id, index) => scenes.get(id) || [...scenes.values()][index];

export function gameEntry(release, index) {
    if (release?.slug !== 'veiled') return null;
    const track = release.tracks?.[index];
    const kind = track && trackScene(track.id, index);
    return kind ? { kind, href: '/veiled-game?track=' + kind + '&from=release' } : null;
}
