import * as T from 'three';
import { eventTree, shard } from './passes.js';
import { center, level, step, speed, position, smooth, sand, shore, stretch } from './flight.js';

function surface(points, mat) {
    const geom = new T.BufferGeometry();
    geom.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
    geom.computeVertexNormals();
    return new T.Mesh(geom, mat);
}

export function obstacles(scene) {
    const hazard = new T.Group(), flock = new T.Group();
    const warning = new T.MeshBasicMaterial({ color: 0xff3b24, side: T.DoubleSide });
    const peak = shard(93,true);
    const pine = eventTree('pine');
    pine.scale.set(8.75,22,8.75);
    pine.position.y = -20.4;
    hazard.add(peak,pine);
    const raven = new T.MeshBasicMaterial({ color: 0x101625, side: T.DoubleSide });
    const birds = Array.from({length: 6}, () => {
        const body = new T.Group();
        const torso = new T.Mesh(new T.OctahedronGeometry(.21), raven);
        torso.scale.set(.84,.93,2.6);
        body.add(torso);
        const wings = [-1,1].map(side => {
            const wing = new T.Group();
            wing.scale.x = side;
            wing.add(surface([[0,0,.28],[.48,.13,-.28],[1.21,.09,-.37],[0,0,.28],[1.21,.09,-.37],[.63,.17,.29]], raven));
            wing.add(surface([[.63,.17,.29],[1.21,.09,-.37],[1.47,.013,-.29]], warning));
            body.add(wing);
            return wing;
        });
        flock.add(body);
        return {body, wings};
    });
    scene.add(hazard, flock);
    return function draw(danger, seconds, offset, reduced) {
        const dt = (danger?.time ?? Infinity) - seconds;
        hazard.visible = danger?.kind === 'rock' && dt < 2.58;
        flock.visible = danger?.kind === 'birds' && dt < 2.58;
        if (!hazard.visible && !flock.visible) return;
        const s = offset + danger.time * speed;
        if (hazard.visible) {
            pine.visible = s >= stretch && s < 2 * stretch;
            peak.visible = !pine.visible;
            const rise = reduced ? 0 : smooth(1.46,2.54,dt);
            hazard.position.set(center(s) + step * danger.x, level(s) + danger.y * step - 22 * rise, -s);
        } else {
            const slide = reduced ? 0 : Math.sin(dt * 2.1) * 1.5;
            for (const [i, item] of birds.entries()) {
                const cell = danger.cells[Math.floor(i / 3)];
                item.body.visible = cell !== undefined;
                if (!item.body.visible) continue;
                const p = position(cell);
                const dx = (i % 3) - 1;
                item.body.position.set(center(s) + p.x * step + dx * 1.38 + slide,
                    level(s) + p.y * step + Math.abs(dx) * .4, -s - Math.abs(dx) * 1.25);
                item.body.scale.setScalar(dx ? .63 : .81);
                for (const wing of item.wings) wing.rotation.z = reduced ? .28 : .46 * Math.sin(seconds * 12 + i * 1.9);
            }
        }
    };
}

export function flightGear(scene, signal) {
    const cliff = new T.Group();
    const shale = new T.MeshStandardMaterial({ color: 0x353640, flatShading: true });
    const snow = new T.MeshStandardMaterial({ color: 0xe7eee8, flatShading: true, side: T.DoubleSide });
    const ledge = new T.Mesh(new T.CylinderGeometry(1.45,8,31,8),shale);
    ledge.position.y = -15.56;
    const lip = new T.Mesh(new T.CylinderGeometry(1.41,1.68,.35,8),snow);
    lip.position.y = -.175;
    cliff.add(ledge,lip);
    scene.add(cliff);

    const canopy = new T.Group();
    const line = new T.LineBasicMaterial({ color: 0x27202b });
    const dark = new T.MeshStandardMaterial({ color: 0x342534, side:T.DoubleSide });
    const arch = x => 4.26 - .116 * x * x;
    for (let i = 0; i < 14; i++) {
        const x = (i - 7) * .52, y = x + .52;
        const hi = [x,arch(x),.59], end = [y,arch(y),.59], bulge = [x+.26,arch(x+.26)+.13,-.11];
        const back = [x,arch(x)-.16,-1.32], back2 = [y,arch(y)-.16,-1.32];
        const material = i === 1 || i === 12 ? snow : i < 3 || i > 10 || i === 6 || i === 7 ? dark : signal;
        const fabric = surface([hi,end,bulge,hi,bulge,back,back,bulge,back2,end,back2,bulge,
            hi,[x,arch(x)-.29,.57],end,end,[x,arch(x)-.29,.57],[y,arch(y)-.29,.57]], material);
        canopy.add(fabric);
        if (i % 2 === 0) {
            const wire = new T.BufferGeometry().setFromPoints([
                new T.Vector3(x,arch(x),.54), new T.Vector3(Math.sign(x)*.27,.38,0),
                new T.Vector3(x,arch(x)-.16,-1.3),
            ]);
            canopy.add(new T.Line(wire,line));
        }
    }
    const shadow = new T.Mesh(new T.CircleGeometry(1,22),new T.MeshBasicMaterial({color:0x431d23,opacity:.58,transparent:true,depthWrite:false}));
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1.19,.53,1);
    shadow.position.set(center(shore),sand+.088,-shore+.22);
    scene.add(canopy,shadow);
    return (pilot, height, t, launch, landing, reduced) => {
        cliff.visible = launch && t < 1.4;
        if (cliff.visible) cliff.position.set(center(0),height,.97);
        const inflated = smooth(.012,.21,landing) * (1-smooth(.88,1,landing));
        canopy.visible = inflated > .01;
        if (canopy.visible) {
            canopy.position.copy(pilot.position);
            canopy.rotation.z = reduced ? 0 : .064 * Math.sin(t*2.2);
            canopy.scale.set(inflated * .79, Math.sqrt(inflated), inflated);
        }
        shadow.visible = landing > .88;
    };
}
