import * as T from 'three';
import { beat, clamp, mix, center, level, speed, section, envelope, step } from './flight.js';
import { createValley, skies } from './terrain.js';
import { createPilot } from './pilot.js';

const ease = f => f * f * (3 - 2 * f);

function hoop(material, white, dark) {
    const group = new T.Group();
    const add = (r, w, thickness, m, angle = 0, arc = Math.PI * 2) => {
        const mesh = new T.Mesh(new T.TorusGeometry(r, w, 6, 64, arc), m);
        mesh.scale.z = thickness;
        mesh.rotation.z = angle;
        group.add(mesh);
    };
    add(2.53, .27, 1.5, material);
    add(2.84, .038, 1, dark);
    add(2.18, .06, 1, white);
    for (let j = 0; j < 4; j++) add(3.04, .079, 1, material, Math.PI * .5 * j - .32, .64);
    return group;
}

function plume(scene) {
    const length = 32;
    const geometry = new T.BufferGeometry();
    const pos = new T.BufferAttribute(new Float32Array(length * 2 * 3), 3);
    const tint = new T.BufferAttribute(new Float32Array(length * 2 * 4), 4);
    const index = [];
    for (let i = 0; i < length; i++) {
        for (let side = 0; side < 2; side++) tint.setXYZW(i * 2 + side, 1, 1, 1, .85 * (1 - i / length));
        const k = i * 2;
        if (i) index.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
    geometry.setAttribute('position', pos);
    geometry.setAttribute('color', tint);
    geometry.setIndex(index);
    const material = new T.MeshBasicMaterial({ transparent: true, vertexColors: true, side: T.DoubleSide, depthWrite: false });
    const mesh = new T.Mesh(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const trail = [];
    return (tip, now, color, side, intro) => {
        material.color.copy(color);
        if (now < trail[0]?.t || now - trail[0]?.t > .18) trail.length = 0;
        if (now !== trail[0]?.t) trail.unshift({ x: tip.x, y: tip.y, t: now });
        if (trail.length > length) trail.pop();
        for (let i = 0; i < length; i++) {
            const u = i / length;
            const v = Math.min(trail.length - 1, u * 6);
            const a = trail[Math.floor(v)], b = trail[Math.ceil(v)], f = v % 1;
            const sample = { x: mix(a.x, b.x, f), y: mix(a.y, b.y, f) };
            const x = sample.x + side * u * (.64 + intro * .25);
            const y = sample.y + u * .45 + .023 * Math.sin(now * 13 - i * .41);
            const z = tip.z + u * 8;
            pos.setXYZ(i * 2, x - .013, y, z);
            pos.setXYZ(i * 2 + 1, x + .013, y + .025, z);
        }
        pos.needsUpdate = true;
    };
}

function gusts(scene) {
    const strokes = new Float32Array(6 * 180);
    const geometry = new T.BufferGeometry();
    const p = new T.BufferAttribute(strokes, 3);
    geometry.setAttribute('position', p);
    const material = new T.LineBasicMaterial({ transparent: true, opacity: .39, color: 0xfffbf4 });
    const wind = new T.LineSegments(geometry, material);
    wind.frustumCulled = false;
    scene.add(wind);
    return (s, t, air) => {
        material.opacity = .22 + .38 * air;
        for (let i = 0; i < 180; i++) {
            const z = (i * 13.811 + t * 37) % 59;
            const a = s + 50 - z;
            const x = center(a) + Math.cos(i * 1.47) * (4 + i % 11);
            const y = level(a) + Math.sin(i * 1.47) * (4 + i % 11);
            p.setXYZ(i * 2, x, y, -a);
            p.setXYZ(i * 2 + 1, x, y + .18, -a + .51 + air * 1.36);
        }
        p.needsUpdate = true;
    };
}

// Short runs of tuned fins along the valley walls. Each pair samples a
// sixteenth note of the actual drop, and the two banks read different bands.
function spectrum(scene, signal) {
    const count = 32;
    const basalt = new T.MeshStandardMaterial({ color: 0x263346, roughness: .88 });
    const ribs = new T.InstancedMesh(new T.BoxGeometry(1.23, 1, 1.24), basalt, count * 2);
    const tips = new T.InstancedMesh(new T.BoxGeometry(1.28, .76, 1.27), signal, count * 2);
    const fin = new T.Object3D();
    ribs.frustumCulled = tips.frustumCulled = false;
    scene.add(ribs, tips);
    return (tracks, t, power) => {
        const bar = Math.floor((t / beat + 1) / 32) * 32;
        const when = (bar + 12) * beat;
        ribs.visible = tips.visible = t > 0 && t > when - 7 && t < when + 8 * beat + .5;
        if (!ribs.visible) return;
        for (let i = 0; i < count * 2; i++) {
            const side = i < count ? -1 : 1;
            const u = i % count;
            const at = when + u * beat * .25;
            const s = at * speed;
            const energy = envelope(tracks, at, side > 0 ? 'air' : 'bass');
            const fan = Math.sin(Math.PI * u / count);
            const top = level(s) - 6 + fan * (3 + energy * 14 + 3 * power);
            const x = center(s) + side * (11 + fan * 2.6);
            fin.rotation.z = -side * .21;
            fin.scale.set(1, 24, 1);
            fin.position.set(x - side * 2.5, top - 11.75, -s);
            fin.updateMatrix();
            ribs.setMatrixAt(i, fin.matrix);
            fin.scale.y = 1;
            fin.position.set(x, top, -s);
            fin.updateMatrix();
            tips.setMatrixAt(i, fin.matrix);
        }
        ribs.instanceMatrix.needsUpdate = tips.instanceMatrix.needsUpdate = true;
    };
}

export function createView(canvas, reduced) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(60, 1, .055, 1000);
    const paint = createValley(scene);
    const light = new T.DirectionalLight(0xfff7ee, 2.06);
    light.position.set(-4, 9, 3);
    scene.add(new T.HemisphereLight(0xfffaff, 0xa3abc6, 1.72), light);
    const fabric = new T.MeshStandardMaterial({ roughness: .86, emissiveIntensity: .23, flatShading: true });
    const pilot = createPilot(scene, fabric);
    const hot = new T.MeshBasicMaterial();
    const far = new T.MeshBasicMaterial();
    const ivory = new T.MeshBasicMaterial({ color: 0xfff8ef });
    const ink = new T.MeshBasicMaterial({ color: 0x17222c });
    const hoops = [hot, far, far].map(mat => hoop(mat, ivory, ink));
    scene.add(...hoops);
    const tails = [plume(scene), plume(scene)];
    const wind = gusts(scene);
    const fins = spectrum(scene, hot);
    const exit = hoop(hot, ivory, ink);
    scene.add(exit);
    const temp = new T.Vector3();
    const colors = skies.map(p => new T.Color(p[3]));
    const v = new T.Vector3();
    let w, h;
    function resize() {
        w = canvas.clientWidth;
        h = canvas.clientHeight;
        camera.aspect = w / h;
        camera.fov = 2 * Math.atan(Math.max(.535, .317 / camera.aspect)) * 180 / Math.PI;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(1740000 / (w * h))));
        renderer.setSize(w, h, false);
    }
    resize();
    return function draw({ run, tracks, gates, elapsed, preview, start, first, chapter }) {
        if (w !== canvas.clientWidth || h !== canvas.clientHeight) resize();
        const t = run.time, s = speed * t;
        const intro = preview ? 1 : reduced ? 0 : 1 - ease(clamp(t / 1.7, 0, 1));
        const lift = Math.sin(Math.PI * intro);
        const anim = reduced ? 0 : elapsed;
        const a = (first + chapter) % 4;
        const b = (a + 1) % 4;
        const blend = chapter === 3 ? 0 : ease(clamp((t - (chapter + 1) * section + 1.6) / 1.6, 0, 1));
        const bass = envelope(tracks, t, 'bass');
        const air = envelope(tracks, t, 'air');
        const impact = reduced || preview ? .28 : bass;
        paint(tracks, s, anim, camera.aspect, intro, a, b, blend, impact, reduced ? 0 : air);
        hot.color.lerpColors(colors[a], colors[b], blend);
        far.color.copy(hot.color).lerp(ivory.color, .32);
        fabric.color.copy(hot.color);
        fabric.emissive.copy(hot.color);
        const x0 = center(s), y0 = level(s);
        const tx = (center(s + 15) - center(s - 5)) / 20;
        const drift = Math.sin(anim * .78);
        const steerX = run.x * step;
        const steerY = run.y * step;
        const d = mix(9, 4.5, intro);
        const pitch = .201 + .008 * impact;
        const follow = clamp(1 - .185 * camera.aspect / .46, .31, .82);
        const height = d * (pitch + mix(.105, camera.aspect > 1 ? .043 : .108, intro));
        const cx = x0 + steerX * follow + intro * .14 * drift;
        const cy = y0 + steerY * .67;
        camera.position.set(cx - tx * d, cy + height, -s + d);
        camera.lookAt(cx + tx * 12, cy + height - (d + 12) * pitch, -s - 12);
        const delta = (run.target % 3 - 1) - run.x;
        const climb = (1 - Math.floor(run.target / 3)) - run.y;
        camera.rotateZ(reduced ? 0 : -.024 * run.x - .028 * delta);
        const base = Math.min(1, Math.max(.55, camera.aspect * 1.15));
        const hero = Math.min(.84, .19 + .9 * camera.aspect, .84 * h / 735);
        const scale = mix(base * 1.1, hero, intro);
        pilot.scale.setScalar(scale);
        pilot.position.set(x0 + steerX, y0 + steerY + .045 * Math.sin(anim * 1.8) - lift * .62, -s);
        pilot.rotation.set(.15 + intro * .18 + .26 * climb - lift * .42,
            -Math.atan(tx) - .19 * delta - .12 * drift * intro,
            -.165 * run.x - .54 * delta + drift * (.022 + .17 * intro) + lift * .32, 'YXZ');
        pilot.updateMatrixWorld();
        for (let i = 0; i < tails.length; i++) {
            const side = i ? 1 : -1;
            temp.set(side * 1.046, .097, -.34).applyMatrix4(pilot.matrixWorld);
            tails[i](temp, anim, hot.color, side, intro);
        }
        wind(s, anim, reduced ? 0 : air);
        fins(tracks, t, impact);
        const prev = gates[run.next - 1];
        exit.visible = !!prev && t - prev.time < .24;
        if (exit.visible) {
            const z = prev.time * speed;
            exit.position.set(center(z) + prev.x * step, level(z) + prev.y * step, -z);
            exit.rotation.z = anim * .34;
            exit.scale.setScalar(1 + (run.verdict.hit && !reduced ? (t - prev.time) * 1.6 : 0));
        }
        for (let i = 0; i < hoops.length; i++) {
            const gate = gates[run.next + i];
            const ring = hoops[i];
            ring.visible = Boolean(gate) && !preview && t > .45 && gate.time - t < 6.5;
            if (!ring.visible) continue;
            const z = gate.time * speed;
            ring.position.set(center(z) + gate.x * step, level(z) + gate.y * step, -z);
            ring.rotation.z = anim * .34;
            ring.scale.setScalar(i === 0 ? 1 + .045 * impact : .83);
        }
        if (start && !reduced) {
            const reaction = run.verdict;
            if (reaction?.hit && t - reaction.time < .38) {
                v.set(0, 0, .19 * Math.sin((t - reaction.time) * Math.PI / .38));
                camera.position.add(v);
            }
        }
        renderer.render(scene, camera);
    };
}
