// A facilitator cue can be opened and annotated, but only an explicit tap may start it.
export function routeFor(tracks, index) {
  const first = tracks.findIndex((t) => !t.manualOnly);
  const manual = !!tracks[index]?.manualOnly;
  const next = manual ? -1 : tracks.findIndex((t, i) => i > index && !t.manualOnly);
  const total = manual
    ? tracks[index].duration
    : tracks.reduce((sum, t) => sum + (t.manualOnly ? 0 : t.duration), 0);
  const prior = manual
    ? 0
    : tracks.slice(0, index).reduce((sum, t) => sum + (t.manualOnly ? 0 : t.duration), 0);
  return { manual, first: Math.max(0, first), next, total, prior };
}

const ingredientStops = ['05', '06', '07', '08'];
const paths = [
  { id: 'bureau', title: 'После бюро', order: [...ingredientStops, '09'] },
  { id: 'museum', title: 'Через музей', order: ['Музей', ...ingredientStops, '09М'] },
];
const cues = ['07Б', '09Б'];

// Use only the labels already visible to each listener. Require the complete set
// so that a custom playlist or changed manual cue can never silently start playing.
export function listeningRoutes(slug, latest) {
  if (slug !== 'ingredient-sound' || latest.length !== 9) return [];
  const byCode = new Map(latest.map((t) => [t.title?.split(' · ')[0], t]));
  const all = [...paths[0].order, 'Музей', '09М', ...cues];
  if (all.some((key) => !byCode.has(key) ||
    !!byCode.get(key).manualOnly !== !paths[0].order.includes(key))) return [];
  return paths.map(({ id, title, order }) => {
    const play = order.map((key) => ({ ...byCode.get(key), manualOnly: false }));
    const rest = [...cues, ...all.filter((key) => !order.includes(key) && !cues.includes(key))];
    return {
      id, title, order,
      query: id === 'museum' ? '?listen=1&route=museum' : '?listen=1',
      duration: play.reduce((sum, t) => sum + t.duration, 0),
      tracks: [...play, ...rest.map((key) => ({ ...byCode.get(key), manualOnly: true }))],
    };
  });
}

export function listeningPass(slug, latest, requested) {
  const routes = listeningRoutes(slug, latest);
  return routes.find((r) => r.id === requested) || routes[0] ||
    { id: '', tracks: latest, query: '?listen=1' };
}
