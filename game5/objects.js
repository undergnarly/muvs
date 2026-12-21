import * as T from 'three';
import { eventTree, passModels } from './passes.js';
import { batch, textured } from './materials.js';
import { center, level, step, speed, position, smooth, sand, shore, heightStep, clearance, seeded, stretch } from './flight.js';

function surface(points, mat) {
    const geom = new T.BufferGeometry();
    geom.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
    geom.computeVertexNormals();
    return new T.Mesh(geom, mat);
}


function eagle() {
    const bird = new T.Group();
    const dark = new T.MeshBasicMaterial({color: 0x10161d, side: T.DoubleSide});
    const buff = new T.MeshBasicMaterial({color: 0xff6c18, side: T.DoubleSide});
    const body = new T.Mesh(new T.OctahedronGeometry(1), dark);
    body.scale.set(.32,.44,.96);
    bird.add(body);
    const tail = surface([[0,0,.05],[-.62,.1,1.28],[.62,.1,1.28]],buff);
    bird.add(tail);
    for (const side of [-1,1]) {
        const wing = new T.Group();
        wing.scale.set(side,1.27,1);
        const root = [0,0,.48], elbow = [.83,.39,-.52], tip = [2.12,.06,-.38];
        wing.add(surface([[0,-.1,-.59],root,elbow,elbow,root,[.87,.56,.58],
            [.87,.56,.58],tip,elbow,tip,[.87,.56,.58],[1.77,.26,.49]], dark));
        wing.add(surface([[.68,.51,.65],[1.05,.5,.58],[1.52,.34,.54],
            [.68,.51,.65],[1.52,.34,.54],[1.03,.28,.8]], buff));
        for (let j=0;j<4;j++) {
            wing.add(surface([[1.36,.33,.48-j*.23],[2.16+.14*j,-.32+.086*j,.95-j*.47],
                [1.58,.23,.12-j*.23]], dark));
        }
        wing.add(surface([[.12,.08,.56],[.87,.55,.66],[1.7,.19,.6],
            [.12,.08,.56],[1.7,.19,.6],[.96,.1,.72]], buff));
        const folded = batch(wing);
        bird.add(folded);
    }
    return bird;
}

function crag(seed, snow) {
    const rng = seeded(seed);
    const group = new T.Group();
    const mat = textured(new T.MeshStandardMaterial({color: snow ? 0x505c69 : 0x434343, flatShading:true}), 'stone');
    const cap = textured(new T.MeshStandardMaterial({color:snow ? 0xedece3 : 0x8a9271,flatShading:true}), 'stone');
    for (let i=0;i<5;i++) {
        const rock = new T.Mesh(new T.DodecahedronGeometry(1),mat);
        const radius = i ? .51 + .34 * rng() : 1;
        rock.scale.set(radius, i ? .22 + rng() * .29 : .71, radius * 1.38);
        rock.position.set(i ? (i%2 ? 1 : -1)*.57 : 0, i ? .04 : .34, i ? rng()*1.7-.86 : 0);
        rock.rotation.set(0, rng()*6.28, rng()*.18);
        group.add(rock);
        const top = new T.Mesh(rock.geometry,cap);
        top.position.copy(rock.position);
        top.position.y += .64 * rock.scale.y;
        top.scale.set(.79 * radius, .385 * rock.scale.y, radius);
        top.rotation.copy(rock.rotation);
        group.add(top);
    }
    return batch(group);
}

// Every pass, tree, rock and ring is positioned once on replay. The
// visibility window extends past the end of the fog and behind the camera.
export function createCourse(scene, hoop, rocks, casters) {
    const shapes = passModels();
    const stones = [crag(132,true),crag(142,false)];
    const bird = eagle();
    const world = new T.Group();
    scene.add(world);
    let course;
    const items = [];
    function place(mesh,z,dx,dy) {
        mesh.position.set(center(z)+dx,level(z)+dy,-z);
        world.add(mesh);
        items.push({mesh,z});
        return items.at(-1);
    }
    function pine(z,x,h,angle,w) {
        const tree = eventTree();
        tree.scale.set(w,h+.16,w);
        tree.rotation.y = angle;
        place(tree,z,x,-clearance(z)-.16).shadow = h;
    }
    function build(gates,dangers,offset) {
        course = gates;
        world.clear();
        items.length = 0;
        for (const [i,g] of gates.entries()) {
            const z = offset + g.time * speed;
            const x = g.x * step, y = g.y * heightStep(z);
            const ring = place(hoop.clone(),z,x,y);
            ring.gate = g;
            ring.index = i;
            if (shapes[g.kind]) {
                const obj = shapes[g.kind].clone();
                if (g.kind === 'river' || g.kind === 'vines') obj.scale.x = g.x < 0 ? -1 : 1;
                place(obj,z,x,y);
            }
            if (g.kind === 'pines') {
                for (const side of [-1,1]) {
                    pine(z,x + side*5.28,11+side*2.13,i+side,9.4);
                }
            }
        }
        for (const h of dangers) {
            const z = offset + h.time * speed;
            if (h.kind === 'birds') {
                const p = position(h.cells[0]);
                const flock = new T.Group();
                for (let i=-1;i<=1;i++) {
                    const body = bird.clone();
                    body.position.set(i*1.68,.38+Math.abs(i)*1.24,Math.abs(i)*-3.7);
                    body.scale.setScalar(i ? .63 : 1.12);
                    flock.add(body);
                }
                place(flock,z,p.x*step,p.y*heightStep(z)).flock = true;
                continue;
            }
            for (const c of h.columns) {
                const height = clearance(z) + c.y * heightStep(z) + 1.2;
                const x = step * c.x;
                if (h.kind === 'trees') {
                    pine(z,x,height,z+x,6.65+.57*Math.sin(z+x));
                } else {
                    const stone = stones[h.kind === 'rock' && z < stretch ? 0 : 1].clone();
                    stone.scale.set(1.81,height,2.43);
                    stone.rotation.y = .31 * Math.sin(z+x);
                    const item = place(stone,z,x,-clearance(z)-.15);
                    item.wet = h.kind === 'boulder';
                    item.shadow = height;
                }
            }
        }
    }
    return (gates,dangers,offset,s,anim,kick,run,reduced) => {
        if (gates !== course) build(gates,dangers,offset);
        let wet = 0, shadows = 0;
        for (const {mesh,z,gate,index,flock,wet:water,shadow} of items) {
            const distance = z-s;
            mesh.visible = distance > -26 && distance < 420;
            if (!mesh.visible) continue;
            if (water && distance < 100 && wet < rocks.length) {
                rocks[wet++].set(mesh.position.x,-z);
            }
            if (shadow && distance < 90 && shadows < casters.length) {
                casters[shadows++].set(mesh.position.x,-z,shadow);
            }
            if (gate) {
                const squeeze = gate.kind === 'slot';
                const scale = (gate.y === -1 ? .752 : 1) * (1 + .12 * kick);
                mesh.scale.set(scale * (squeeze ? .36 : 1),scale,scale);
                mesh.rotation.z = squeeze ? 0 : anim * .29;
                if (index < run.next && distance < -20) mesh.visible = false;
            }
            if (flock) {
                for (const [i,body] of mesh.children.entries()) {
                    const flap = reduced ? .18 : Math.sin(anim * 7.4 + i*.87) * .54;
                    body.children[2].rotation.z = -flap;
                    body.children[3].rotation.z = flap;
                }
            }
        }
        while (shadows < casters.length) casters[shadows++].set(1e5,1e5,1);
        while (wet < rocks.length) rocks[wet++].set(1e5,1e5);
    };
}

export function flightGear(scene, signal) {
    const cliff = new T.Group();
    const shale = new T.MeshStandardMaterial({ color: 0x353640, flatShading: true });
    const snow = new T.MeshStandardMaterial({ color: 0xe7eee8, flatShading: true, side: T.DoubleSide });
    textured(shale,'stone');
    textured(snow,'stone');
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
