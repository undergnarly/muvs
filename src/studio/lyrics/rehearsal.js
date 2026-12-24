const at = (rows, time) => Math.max(0, rows.findLastIndex(row => row.t <= time));

export function cursor({parts, lines}, time) {
    const part = at(parts, time);
    const active = at(lines, time);
    // Keep the 100 ms line preview, but don't extinguish a final syllable early.
    const timed = lines[active].words && time < lines[active].end;
    const index = Math.max(parts[part].first, timed ? active : at(lines, time+.1));
    const line = lines[index];
    const word = line.words && time >= line.t && time < line.end ?
        line.words.findLastIndex(t => t <= time) : -1;
    return {part,index,word};
}

export function readOffset(raw, firstLine) {
    const value = raw.trim().replace(',', '.');
    if (!/^\d+(?:\.\d+)?$/.test(value)) return null;
    const offset = Number(value);
    return offset <= firstLine ? offset : null;
}

// Keep all lyric cues, section boundaries and the scrubber on the recording clock.
export const mediaTime = (clock, offset) => Math.max(0, clock-offset);
