// Civil dates are stored as YYYY-MM-DD in Singapore time. Replay never reads the local clock.
export function dateAfter(day, offset) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function lastDay(month) {
  const [year, index] = month.split('-').map(Number)
  return new Date(Date.UTC(year, index, 0)).toISOString().slice(0, 10)
}

export function nextMonth(month) {
  return dateAfter(lastDay(month), 1).slice(0, 7)
}

export const editionId = entry => entry.date + (entry.time ? 'T' + entry.time : '')

export function editionLabel(entry,format='long') {
  return displayDate(entry.date,format) + (entry.time ? ' · ' + entry.time : '')
}

export function displayDate(value, format = 'long') {
  const month = value.length === 7
  return new Date(value + (month ? '-01' : '') + 'T00:00:00Z').toLocaleDateString('ru-RU', {
    timeZone: 'UTC', ...(!month && { day: 'numeric' }), month: format, year: 'numeric',
  }).replace(/ г\.$/, '')
}

export function atEdition(baseline, archive, index) {
  const entries = archive.slice(0, index + 1)
  const current = entries.at(-1)
  const series = [...baseline.eci]
  let lead = baseline.message
  let thesis = baseline.thesis
  let branches = baseline.branches
  let readings = {}
  const months = new Map()
  const add = (month, date) => months.set(month.id, {
    ...month, created: date, first: month, changes: [], result: null,
  })
  baseline.months.forEach(m => add(m, baseline.date))
  for (const entry of entries) {
    lead = entry.lead ?? lead
    thesis = entry.thesis ?? thesis
    for (const added of (entry.additions ?? [])) add(added, entry.date)
    for (const patch of entry.updates) {
      const month = months.get(patch.id)
      if (!month) throw new Error('Unknown month ' + patch.id)
      for (const key of ['outlook', 'probability', 'work', 'result', 'observation', 'verdict']) {
        if (patch[key] != null) month[key] = patch[key]
      }
      month.changes.push({ ...patch, date: entry.date, time: entry.time })
    }
    if (entry.scenarios) {
      branches = branches.map((item, n) => ({ ...item, weight: entry.scenarios.weights[n] }))
    }
    readings = { ...readings, ...entry.readings }
    const eci = entry.readings?.eci
    if (eci && eci[0] > series.at(-1)[0]) series.push(eci)
  }
  const list = [...months.values()]
  const settled = list.filter(m => m.result === 'yes' || m.result === 'no')
  const score = settled.length === 0 ? null : settled.reduce((sum, m) => {
    const delta = m.first.probability / 100 - Number(m.result === 'yes')
    return sum + delta * delta
  }, 0) / settled.length
  return { current, months: list, branches, readings, series, settled, score, entries, lead, thesis }
}

export const statuses = {
  yes: 'Сбылось', no: 'Не сбылось', pending: 'Ждём данные', future: 'Прогноз',
  open: 'Нет данных', part: 'Частично', early: 'Раньше срока', miss: 'Расхождение',
}

export function monthStatus(month, date) {
  if (month.result) return month.result
  return month.id < date.slice(0, 7) ? 'pending' : 'future'
}
