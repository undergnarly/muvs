import * as T from 'three';
import { beat, clamp, mix, center, level, speed, section, envelope, step, smooth, duration, distanceAt, landingTime, stretch } from './flight.js';
import { createValley, skies } from './terrain.js';
import { createPilot } from './pilot.js';
import { createPasses } from './passes.js';
import { obstacles, flightGear } from './objects.js';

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
    return (tip, now, color, side, intro, show) => {
        mesh.visible = show;
        if (!show) { trail.length = 0; return; }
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
        wind.visible = s < distanceAt(landingTime) && s > 2;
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
    const hazards = obstacles(scene);
    const gear = flightGear(scene, fabric);
    const passes = createPasses(scene);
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
    return function draw({ run, tracks, gates, elapsed, preview, start, first, chapter, dangers }) {
        if (w !== canvas.clientWidth || h !== canvas.clientHeight) resize();
        const t = run.time;
        const now = first * section + t;
        const offset = first * stretch;
        const landing = smooth(landingTime, duration, now);
        const launch = first === 0;
        const jump = launch ? 1 - smooth(.36, 1.42, t) : 0;
        const s = distanceAt(now) * (launch ? smooth(.5, 1.92, t) : 1);
        const handling = 1 - smooth(landingTime, landingTime + beat * 4, now);
        const pulse = preview || reduced || now >= duration ? 0 : Math.pow(1 - (now / beat % 1), 3.8);
        const intro = preview ? 1 : reduced ? 0 : 1 - ease(clamp(t / 1.7, 0, 1));
        const lift = Math.sin(Math.PI * intro);
        const anim = reduced ? 0 : elapsed;
        const a = (first + chapter) % 4;
        const b = (a + 1) % 4;
        const blend = a === 3 ? 0 : ease(clamp((t - (chapter + 1) * section + 1.6) / 1.6, 0, 1));
        const bass = envelope(tracks, now, 'bass');
        const air = envelope(tracks, now, 'air');
        const impact = reduced || preview ? .28 : bass;
        const kick = pulse * (.69 + .41 * impact);
        paint(tracks, s, anim, camera.aspect, intro, a, b, blend, impact, reduced ? 0 : air, kick);
        hot.color.lerpColors(colors[a], colors[b], blend);
        far.color.copy(hot.color).lerp(ivory.color, .32);
        fabric.color.copy(hot.color);
        fabric.emissive.copy(hot.color);
        const x0 = center(s), y0 = level(s);
        const tx = (center(s + 15) - center(s - 5)) / 20;
        const drift = Math.sin(anim * .78);
        const event = passes(run, gates, offset, anim);
        const bank = event?.strength || 0;
        const blade = event?.gate.kind === 'slot';
        const steerX = run.x * step * handling;
        const steerY = run.y * step * handling;
        const d = mix(mix(9, 4.5, intro), 13, landing);
        const pitch = mix(.201 + .008 * impact, .096, landing);
        const follow = mix(clamp(1 - .185 * camera.aspect / .46, .31, .82),1,bank);
        const standing = .096 - .14 * (1 - smooth(545, 850, h));
        const height = d * (pitch + mix(mix(.105, camera.aspect > 1 ? .005 : standing, intro), .094, landing));
        const cx = x0 + steerX * follow + intro * .14 * drift;
        const takeoff = jump * (1.92 + .73 * Math.sin(Math.PI * jump));
        const cy = y0 + steerY * mix(.67, .9, bank) + takeoff;
        camera.position.set(cx - tx * d, cy + height, -s + d);
        camera.lookAt(cx + tx * 12, cy + height - (d + 12) * pitch, -s - 12);
        const delta = (run.target % 3 - 1) - run.x;
        const climb = (1 - Math.floor(run.target / 3)) - run.y;
        camera.rotateZ(reduced ? 0 : (-.024 * run.x - .028 * delta) * handling);
        const base = Math.min(1, Math.max(.55, camera.aspect * 1.15));
        const hero = Math.min(.79, .18 + .89 * camera.aspect, .79 * h / 798) * (launch ? .93 : 1);
        const scale = mix(mix(base * 1.1, hero, intro), .96, landing);
        const upright = Math.max(jump, smooth(.01, .29, landing));
        pilot.scale.set(scale * (1 - .126 * upright),scale,scale);
        pilot.position.set(x0 + steerX, y0 + steerY + takeoff + (1-upright) * (.045 * Math.sin(anim * 1.8) - lift * .62), -s);
        pilot.rotation.set(mix(.15 + intro * .18 + .26 * climb - lift * .42, 1.51, upright),
            -Math.atan(tx) - .19 * delta * handling - .12 * drift * intro,
            (1 - upright) * mix(-.165 * run.x - .54 * delta + drift * (.022 + .17 * intro) + lift * .32,
                blade ? event.gate.turn * event.aligned * Math.PI / 2 : 0, bank), 'YXZ');
        pilot.updateMatrixWorld();
        for (let i = 0; i < tails.length; i++) {
            const side = i ? 1 : -1;
            temp.set(side * 1.046, .097, -.34).applyMatrix4(pilot.matrixWorld);
            tails[i](temp, anim, hot.color, side, intro, upright < .35 && !landing);
        }
        wind(s, anim, reduced ? 0 : air);
        gear(pilot, level(0) + 1.92 - hero * 1.15, t, launch, landing, reduced);
        const previous = dangers[run.obstacle - 1];
        hazards(previous && t - previous.time < .21 && !run.verdict?.crash ? previous : dangers[run.obstacle], t, offset, reduced);
        const prev = gates[run.next - 1];
        exit.visible = !!prev && t - prev.time < .24 && !(prev.kind && run.verdict.crash);
        if (exit.visible) {
            const z = offset + prev.time * speed;
            exit.position.set(center(z) + prev.x * step, level(z) + prev.y * step, -z);
            exit.rotation.z = anim * .34;
            exit.scale.setScalar(1 + (run.verdict.hit && !reduced ? (t - prev.time) * 1.6 : 0));
            if (prev.kind === 'slot') { exit.scale.x *= .36; exit.rotation.z = 0; }
        }
        for (let i = 0; i < hoops.length; i++) {
            const gate = gates[run.next + i];
            const ring = hoops[i];
            ring.visible = Boolean(gate) && !preview && t > .45 && gate.time - t < 6.5;
            if (!ring.visible) continue;
            const z = offset + gate.time * speed;
            ring.position.set(center(z) + gate.x * step, level(z) + gate.y * step, -z);
            ring.rotation.z = anim * .34;
            ring.scale.setScalar((i === 0 ? 1 : .83) * (1 + .166 * kick + .021 * impact));
            if (gate.kind === 'slot') { ring.scale.x *= .36; ring.rotation.z = 0; }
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
