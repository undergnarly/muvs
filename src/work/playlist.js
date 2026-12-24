// A rehearsal can be inserted before older shared tracks or appended by a later upload.
// Keep route order while choosing the highest version number of each recording.
export function currentVersions(tracks) {
  const heads = new Map();
  for (const t of tracks) {
    const old = heads.get(t.series);
    if (!old || old.number < t.number) heads.set(t.series, t);
  }
  return [...heads.values()];
}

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

const cues = ['07Б', '09Б'];

// Use only the labels already visible to each listener. Require the complete set
// so that a custom playlist or changed manual cue can never silently start playing.
export function listeningRoutes(slug, latest) {
  if (slug !== 'ingredient-sound' || ![9, 10, 12].includes(latest.length)) return [];
  const byCode = new Map(latest.map((t) => [t.title?.split(' · ')[0], t]));
  // Only the bureau needs the walk to the workshop. The museum ends at the courtyard.
  const separateWalk = latest.length === 12;
  const stops = separateWalk ? ['06', '07А', '05', '07', '08'] : ['05', '06', '07', '08'];
  // The continuous review simulates the operator starting the arrival recording.
  // A download of 08 must still end with the train journey.
  if (latest.length >= 10) stops.push('08Б');
  const paths = [
    { id: 'bureau', title: 'После бюро', order: separateWalk ? ['04Б', ...stops, '09'] : [...stops, '09'] },
    { id: 'museum', title: 'Через музей', order: ['Музей', ...stops, '09М'] },
  ];
  const all = [...paths[0].order, 'Музей', '09М', ...cues];
  if (all.length !== latest.length || all.some((key) => !byCode.has(key) ||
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

// Deliberate deep links start on a scene, while the usual route keeps its own resume point.
export function startAtScene(pass, from) {
  if (!from || !pass.id || !pass.order?.includes('08Б')) return null;
  if (from !== '07' && !pass.order.includes('07А')) return null;
  const i = from === 'start' ? 0 : pass.order.indexOf(from);
  if (i < 0) return null;
  const track = pass.tracks[i];
  return track && !track.manualOnly ? { track: track.id, at: 0 } : null;
}

export function listeningPass(slug, latest, requested) {
  const routes = listeningRoutes(slug, latest);
  return routes.find((r) => r.id === requested) || routes[0] ||
    { id: '', tracks: latest, query: '?listen=1' };
}
