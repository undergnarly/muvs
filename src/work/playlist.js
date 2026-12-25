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

// Use only the labels already visible to each listener. Require the complete set
// so that a custom playlist or changed manual cue can never silently start playing.
export function listeningRoutes(slug, latest) {
  if (slug !== 'ingredient-sound' || ![9, 10, 12, 14].includes(latest.length)) return [];
  const byCode = new Map(latest.map((t) => [t.title?.split(' · ')[0], t]));
  // Only the bureau needs the walk to the workshop. The museum ends at the courtyard.
  const alternateFinals = latest.length === 14;
  const separateWalk = latest.length >= 12;
  const renumbered = separateWalk && byCode.has('10Б');
  const entranceCue = renumbered && !!byCode.get('10Б').manualOnly;
  if (alternateFinals && (!entranceCue || !byCode.has('05'))) return [];
  const cues = entranceCue ? ['09Б', '10Б', '11Б'] : renumbered ? ['09Б', '11Б'] : ['07Б', '09Б'];
  const ending = renumbered ? '11' : '09';
  const walk = renumbered && byCode.has('05') ? '05' : '04Б';
  const stops = renumbered ? ['06', '07', '08', '09', '10'] :
    separateWalk ? ['06', '07А', '05', '07', '08'] : ['05', '06', '07', '08'];
  // In the continuous review the arrival plays straight after the train.
  // They remain two files for the facilitator on the ground.
  if (latest.length >= 10 && !entranceCue) stops.push(renumbered ? '10Б' : '08Б');
  const paths = [
    { id: 'bureau', title: 'После бюро', order: separateWalk ? [walk, ...stops, ending] : [...stops, ending] },
    { id: 'museum', title: 'Через музей', order: ['Музей', ...stops, ending + 'М'] },
  ];
  const all = [...paths[0].order, 'Музей', ending + 'М', ...cues];
  // Standby endings replace exactly one stop. They never follow the regular finale.
  if (alternateFinals) {
    all.push('11А', '11МА');
    for (const path of paths.slice()) {
      paths.push({
        id: path.id + '-open',
        title: path.title + ' без шатров',
        order: [...path.order.slice(0, -1), path.order.at(-1) + 'А'],
      });
    }
  }
  if (all.length !== latest.length || all.some((key) => !byCode.has(key) ||
    !!byCode.get(key).manualOnly !== !paths[0].order.includes(key))) return [];
  return paths.map(({ id, title, order }) => {
    const play = order.map((key) => ({ ...byCode.get(key), manualOnly: false }));
    const rest = [...cues, ...all.filter((key) => !order.includes(key) && !cues.includes(key))];
    return {
      id, title, order, cues, separateWalk,
      entranceCue,
      arrival: !entranceCue && latest.length >= 10 ? stops.at(-1) : null,
      query: id === 'bureau' ? '?listen=1' : '?listen=1&route=' + id,
      duration: play.reduce((sum, t) => sum + t.duration, 0),
      tracks: [...play, ...rest.map((key) => ({ ...byCode.get(key), manualOnly: true }))],
    };
  });
}

// Deliberate deep links start on a scene, while the usual route keeps its own resume point.
export function startAtScene(pass, from) {
  if (!from || !pass.id || (!pass.arrival && !pass.entranceCue)) return null;
  if (from !== '07' && !pass.separateWalk) return null;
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
