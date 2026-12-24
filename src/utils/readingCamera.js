// Troika measures the wrapped text in floor units. Keep the reading plane
// nearly perpendicular to the lens; exact vertical makes lookAt singular.
export function readingStops({ width, height, length, start }) {
    const scale = Math.max(24, Math.min(65, (width - 80) / 6.5, height / 7));
    const top = Math.min(148, Math.max(120, height * .19));
    const bottom = 107;
    const room = Math.max(60, height - top - bottom);
    const travel = Math.max(0, length * scale - room);
    const steps = Math.ceil(travel / (room * .79));
    const inset = top + Math.max(0, (room - length * scale) / 2);
    const fov = 2 * Math.atan(height / (16 * scale)) * 180 / Math.PI;
    return Array.from({ length: steps + 1 }, (_, i) => {
        const z = start + (height / 2 - inset + travel * i / (steps || 1)) / scale;
        return { pos: { x: 0, y: 8.01, z: z + .004 }, look: { x: 0, y: -.22, z }, fov };
    });
}
