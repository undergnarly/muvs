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
