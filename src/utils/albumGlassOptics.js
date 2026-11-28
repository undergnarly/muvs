// Veiled's material preset from the Liquid Glass playground. The SVG renderer
// maps its unitless optical controls to CSS pixels instead of sampling WebGL.
export const ALBUM_GLASS_PRESET = Object.freeze({
    blurAmount: 0.04,
    refraction: 1.38,
    chromAberration: 0.165,
    edgeHighlight: 0.05,
    specular: 0,
    fresnel: 1.59,
    distortion: 0.21,
    cornerRadius: 35,
    zRadius: 48,
    opacity: 1,
    saturation: 1,
    brightness: -0.02,
    shadowOpacity: 0.69,
    shadowSpread: 5,
    bevelMode: 0,
});

export const albumGlassStyle = Object.freeze({
    '--ap-radius': `${ALBUM_GLASS_PRESET.cornerRadius}px`,
    '--ap-glass-edge': ALBUM_GLASS_PRESET.edgeHighlight,
    '--ap-glass-fresnel': ALBUM_GLASS_PRESET.fresnel,
    '--ap-glass-specular': ALBUM_GLASS_PRESET.specular,
    '--ap-glass-opacity': ALBUM_GLASS_PRESET.opacity,
    '--ap-glass-saturation': ALBUM_GLASS_PRESET.saturation,
    '--ap-glass-brightness': ALBUM_GLASS_PRESET.brightness,
    '--ap-glass-shadow': ALBUM_GLASS_PRESET.shadowOpacity,
    '--ap-glass-shadow-spread': `${ALBUM_GLASS_PRESET.shadowSpread}px`,
});

export const GLASS_CHANNEL_SCALES = Object.freeze([-1, 0, 1].map(channel => {
    const { zRadius, refraction, chromAberration } = ALBUM_GLASS_PRESET;
    return Math.round(zRadius * refraction * 0.78 * (1 - channel * chromAberration * 2.65) * 100) / 100;
}));

export function glassDisplacement(width, height, radius, x, y) {
    const halfWidth = width / 2;
    const halfHeight = height / 2;
    const corner = Math.max(1, Math.min(radius, halfWidth, halfHeight));
    const { zRadius, distortion, bevelMode } = ALBUM_GLASS_PRESET;
    const edge = Math.min(corner * 0.94, zRadius * 0.74, halfHeight * 0.72);
    const dx = x - halfWidth;
    const dy = y - halfHeight;
    const qx = Math.abs(dx) - halfWidth + corner;
    const qy = Math.abs(dy) - halfHeight + corner;
    const nx = Math.max(qx, 0);
    const ny = Math.max(qy, 0);
    const length = Math.hypot(nx, ny);
    const distance = corner - length - Math.min(Math.max(qx, qy), 0);
    if (distance <= 0 || distance >= edge) return [0, 0];

    const t = distance / edge;
    const profile = bevelMode === 0 ? Math.sin(Math.PI * t) : Math.sin(Math.PI * t / 2) * (1 - t);
    const texture = Math.cos(Math.abs(dx) * 0.36 + Math.abs(dy) * 0.29);
    const bend = Math.min(0.49, 0.46 * profile * (1 + distortion * 0.22 * texture));
    if (length > 0) return [
        nx ? -Math.sign(dx) * nx / length * bend : 0,
        ny ? -Math.sign(dy) * ny / length * bend : 0,
    ];
    return qx > qy ? [-Math.sign(dx) * bend, 0] : [0, -Math.sign(dy) * bend];
}

export function drawGlassDisplacement(context, surfaceWidth, surfaceHeight, radius) {
    const { width, height } = context.canvas;
    const image = context.createImageData(width, height);
    for (let y = 0, i = 0; y < height; y++) {
        for (let x = 0; x < width; x++, i += 4) {
            const [u, v] = glassDisplacement(surfaceWidth, surfaceHeight, radius,
                (x + 0.5) * surfaceWidth / width, (y + 0.5) * surfaceHeight / height);
            image.data[i] = Math.round((0.5 + u) * 255);
            image.data[i + 1] = Math.round((0.5 + v) * 255);
            image.data[i + 2] = 128;
            image.data[i + 3] = 255;
        }
    }
    context.putImageData(image, 0, 0);
}
