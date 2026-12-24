// Layout in projected screen heights, not world units. The title and subtitle
// sit on different depth planes; their visible ink changes with the locale
// and with the width fit applied to long titles.
export function projectLabels(title, subtitle, coverTop, camera) {
    if (!camera || !title.ready || !subtitle.ready) return;
    const a = title.object, b = subtitle.object;
    const ink = a.textRenderInfo?.visibleBounds, sub = b.textRenderInfo?.visibleBounds;
    if (!ink || !sub || !Number.isFinite(ink[1] + sub[1] + sub[3])) return;
    const eye = camera.pos.y - 2.6;
    const slope = (camera.look.y - camera.pos.y) / (camera.pos.z - camera.look.z);
    const view = 2 * Math.tan(camera.fov * Math.PI / 360);
    const point = (coverTop - eye) / camera.pos.z;
    const screen = (point - slope) / (1 + point * slope);
    const rise = y => (slope + y) / (1 - slope * y);
    const subBottom = eye + (camera.pos.z - b.position.z) * rise(screen + .031 * view);
    b.position.y = subBottom - sub[1] * b.scale.y;
    const top = (b.position.y + sub[3] * b.scale.y - eye) / (camera.pos.z - b.position.z);
    const baseline = (top - slope) / (1 + top * slope) + .014 * view;
    a.position.y = eye + (camera.pos.z - a.position.z) * rise(baseline) - ink[1] * a.scale.y;
}
