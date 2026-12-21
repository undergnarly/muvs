import * as T from 'three';
import { seeded, smooth } from './flight.js';
import { batch, textured } from './materials.js';
import { tree } from './habitat.js';

const fir = tree('pine');
const needles = fir.getAttribute('tint');
const green = new T.Color();
for (let i = 0; i < needles.count; i++) {
    green.fromBufferAttribute(needles, i).convertSRGBToLinear();
    needles.setXYZ(i, green.r, green.g, green.b);
}
fir.setAttribute('color', needles);
const foliage = textured(new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }), 'leaf');
export function eventTree() {
    return new T.Mesh(fir, foliage);
}

// A tapering snow bridge carved from the slope. The inner rim is a low
// arch and the outer skin runs into the valley walls on both sides.
function glacier() {
    const rng = seeded(493);
    const rows = [];
    const verts = [], colors = [];
    const triangle = (a,b,c,hex) => {
        const tint = new T.Color(hex).multiplyScalar(.72+.37*rng());
        verts.push(...a,...b,...c);
        for (let i=0;i<3;i++) colors.push(tint.r,tint.g,tint.b);
    };
    for (let j=-12;j<=12;j++) {
        const u = j / 12;
        const angle = u * Math.PI * .5;
        const drop = Math.max(0, Math.abs(u)-.74)*61;
        const x = Math.sin(angle) * (3.82+.49*rng());
        const y = Math.cos(angle)*4.26 + .46*rng() - drop;
        const h = 9.3 + 1.6*Math.sin(u*5.3+3.4)+rng()*1.7 - drop;
        const ridge = u*32 + rng()*1.65;
        const row = [
            [x, y+.35, -4.1], [x, y, 1.5+rng()],
            [x*1.45, y+1.4+rng(), 3.25+2*rng()],
            [ridge, h, 2+3*rng()], [ridge, h+1.6, .5],
            [ridge, h+.7, -6.4], [x,y+.35,-4.1],
        ];
        const prev = rows.at(-1);
        if (prev) {
            for (let k=0;k<row.length-1;k++) {
                const tone=[0x334154,0x728292,0xa3b0ba,0xfff9ed,0xf7f6eb,0x6d7886][k];
                triangle(row[k],prev[k],prev[k+1],tone);
                triangle(prev[k+1],row[k+1],row[k],tone);
            }
        }
        rows.push(row);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    return new T.Mesh(geometry,textured(new T.MeshStandardMaterial({
        vertexColors:true, flatShading:true, side:T.DoubleSide,
    }), 'stone'));
}

function chasm() {
    const group = new T.Group(), rng = seeded(77);
    const wall = new T.MeshStandardMaterial({color:0x673125,flatShading:true});
    const stones = new T.DodecahedronGeometry(1,0);
    for(const side of [-1,1]){
        const opening=1.08;
        for(let j=-4;j<=4;j++){
            const slab=new T.Mesh(stones,wall);
            slab.scale.set(8+rng()*2,5+rng()*3,3+rng()*4);
            slab.position.set(side*(slab.scale.x+opening-.32+rng()*.4),j*4.3,rng()*.6-1);
            slab.rotation.z=side*(rng()-.5)*.34;
            group.add(slab);
        }
        // Join the broken slabs with one continuous, faceted inner face.
        const surfaces = [];
        let previous;
        for(let i=0;i<=19;i++){
            const y=i*2.3-22;
            const x=side*(opening+.68*rng());
            const row=[[x,y,1.1+rng()],[x+side*(1+rng()),y,3.3+rng()],[x+side*6,y,3.25],[x,y,-2.87]];
            if(previous) {
                for(const [a,b] of [[0,1],[1,2],[3,0]]){
                    surfaces.push(previous[a],previous[b],row[a],row[a],previous[b],row[b]);
                }
            }
            previous=row;
        }
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(surfaces.flat(),3));
        geo.computeVertexNormals();
        const seam=new T.MeshStandardMaterial({color: 0xb34c20,side:T.DoubleSide,flatShading:true});
        group.add(new T.Mesh(geo,seam));
    }
    for (const mat of new Set(group.children.map(c => c.material))) textured(mat, 'stone');
    return batch(group);
}


// An old tree leaning across the channel, with the open line underneath.
function overhang() {
    const group = new T.Group();
    const rng = seeded(213);
    const bark = textured(new T.MeshStandardMaterial({color:0x503929,flatShading:true}), 'stone');
    const leaf = new T.MeshStandardMaterial({color:0x41793c,flatShading:true,side:T.DoubleSide});
    function limb(a, b, base, end, mat) {
        const from = new T.Vector3(...a), to = new T.Vector3(...b);
        const log = new T.Mesh(new T.CylinderGeometry(end,base,from.distanceTo(to),7), mat);
        log.quaternion.setFromUnitVectors(new T.Vector3(0,1,0), to.clone().sub(from).normalize());
        log.position.copy(from.lerp(to,.5));
        group.add(log);
    }
    limb([-22,-6,-1],[-10,6,0],2.2,1.16,bark);
    limb([-11,5.76,0],[5,6,.44],1.43,.73,bark);
    limb([4,6,.44],[19,12,-1],.91,.26,bark);
    limb([-7,5.8,0],[4,10,-1],.75,.18,bark);
    for(let j=0;j<29;j++){
        const x = -10+.58*j;
        const y = 6+Math.max(x-4,0)*.36;
        const bottom = Math.abs(x)<3.4 ? 3.9+rng()*1.7 : .6+rng()*4;
        limb([x,y,.5],[x+.25,bottom,.58],.084,.037,leaf);
        for(let i=0;i<4;i++){
            const petal = new T.Mesh(new T.OctahedronGeometry(1,0),leaf);
            petal.scale.set(.17,.48,.12);
            petal.rotation.z=(i%2?1:-1)*.74;
            petal.position.set(x+.18+(i%2?1:-1)*.24,bottom+i*.51,.52);
            group.add(petal);
        }
    }
    return batch(group);
}

export function passModels() {
    const branch = overhang();
    return { ice: glacier(), slot: chasm(), vines: branch, river: branch };
}

export function roll(run, gates) {
    const last = gates[run.next - 1];
    const gate = last?.kind === 'slot' && run.time - last.time < .9 ? last : gates[run.next];
    if (gate?.kind !== 'slot') return null;
    const dt = gate.time - run.time;
    const strength = (1 - smooth(.19,.96,dt)) * smooth(-.84,-.26,dt);
    const aligned = 1 - smooth(.05,.95,Math.hypot(gate.x - run.x, gate.y - run.y));
    return { strength, gate, aligned };
}
