import { textured } from './materials.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Local -Z is the direction of travel. Build the suit once, then batch the
// panels by fabric so the seams, boot soles and harness cost four draw calls.
export function createPilot(scene, signal) {
    const pilot = new T.Group();
    const dark = new T.MeshStandardMaterial({ color: 0x151925, roughness: .76 });
    const trim = new T.MeshStandardMaterial({ color: 0xfff9eb, roughness: .51 });
    const seam = new T.MeshStandardMaterial({ color: 0x454454, roughness: .68 });
    const pieces = new Map([signal, dark, trim, seam].map(m => [m, []]));
    function add(g, mat) {
        const geo = g.index ? g.toNonIndexed() : g;
        geo.deleteAttribute('uv');
        if (!geo.attributes.normal) geo.computeVertexNormals();
        pieces.get(mat).push(geo);
    }
    function oval(m, x, y, z, w, h, l, angle = 0) {
        const g = new T.SphereGeometry(1, 20, 14);
        g.scale(w, h, l).rotateY(angle).translate(x, y, z);
        add(g, m);
    }
    function stripe(mat, a, b, size, tip = size) {
        const start = new T.Vector3(...a), end = new T.Vector3(...b);
        const g = new T.CylinderGeometry(tip, size, start.distanceTo(end), 9);
        const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), end.clone().sub(start).normalize());
        const mid = start.lerp(end, .5);
        add(g.applyQuaternion(q).translate(mid.x, mid.y, mid.z), mat);
    }
    function panel(m, points) {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
        g.setIndex([0, 1, 2, 2, 3, 0]);
        add(g, m);
    }
    for (const sign of [-1, 1]) {
        // Inflated cells stretch from the forearms to the outside of the legs.
        function wing(u, v) {
            const x = .075 + u * (.98 - v * .63);
            const y = .01 + u * .085 - v * .052 + Math.sin(v * Math.PI) * (.059 + .012 * Math.sin(9 * u * Math.PI));
            const z = -.61 + u * .22 + v * (1.32 - .07 * u);
            return [sign * x, y, z];
        }
        for (let i = 0; i < 20; i++) {
            for (let j = 0; j < 8; j++) {
                const u = i / 20, v = j / 8;
                const material = i === 19 || j === 7 ? dark : i === 17 ? trim : signal;
                panel(material, [wing(u, v), wing(u + .05, v), wing(u + .05, v + .125), wing(u, v + .125)]);
            }
        }
        // Elbows and hands extend past the forward edge of the web.
        const shoulder = [sign * .15, .025, -.55], elbow = [sign * .59, .077, -.515];
        stripe(signal, shoulder, elbow, .121, .093);
        stripe(signal, elbow, [sign * .96, .094, -.41], .095, .074);
        stripe(trim, [sign * .78, .089, -.463], [sign * .83, .09, -.447], .089, .087);
        stripe(dark, [sign * .93, .092, -.42], [sign * 1.023, .093, -.39], .08, .072);
        oval(dark, sign * 1.065, .095, -.38, .102, .051, .071, -.27 * sign);
        // Thighs, shins and two-tone footwear.
        const hip = [sign * .115, .01, .019], knee = [sign * .235, -.019, .51];
        stripe(signal, hip, knee, .14, .126);
        stripe(signal, knee, [sign * .334, -.018, .919], .126, .084);
        stripe(dark, [sign * .205, .106, .416], [sign * .33, .062, .89], .03);
        stripe(trim, [sign * .295, -.021, .752], [sign * .309, -.02, .806], .108, .102);
        oval(dark, sign * .35, .006, .989, .092, .114, .174, sign * .18);
        oval(seam, sign * .36, .037, 1.105, .076, .093, .067);
        panel(signal, [[0, .012, .135], hip, [sign * .32, 0, .914], [0, .006, .867]]);
        stripe(dark, [0, .01, .867], [sign * .32, 0, .914], .019);
        stripe(dark, [sign * .16, .155, -.53], [sign * .182, .115, .04], .039);
    }
    oval(dark, 0, .036, -.229, .238, .134, .51);
    oval(seam, 0, .122, -.214, .185, .118, .371);
    oval(dark, 0, .159, -.224, .164, .095, .346);
    for (const sign of [-1, 1]) {
        stripe(trim, [sign * .094, .249, -.265], [0, .258, -.15], .017);
        stripe(signal, [sign * .082, .236, -.176], [0, .241, -.087], .016);
    }
    oval(dark, 0, .088, -.67, .125, .117, .134);
    oval(dark, 0, .14, -.793, .151, .154, .184);
    oval(trim, 0, .182, -.792, .148, .132, .175);
    oval(signal, 0, .193, -.79, .042, .126, .18);
    oval(dark, 0, .137, -.883, .154, .091, .13);
    for (const [mat, parts] of pieces) {
        mat.side = T.DoubleSide;
        textured(mat, 'cloth');
        pilot.add(new T.Mesh(mergeGeometries(parts), mat));
    }
    scene.add(pilot);
    return pilot;
}
