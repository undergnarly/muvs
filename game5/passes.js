import * as T from 'three';
import { center, level, seeded, speed, step, smooth, stretch } from './flight.js';
import { tree } from './habitat.js';

export const eventNames = {
    ice: ['Ice arch', 'Ледяная арка'],
    pines: ['Between the pines', 'Между соснами'],
    slot: ['Knife-edge turn', 'Боком в расщелину'],
    river: ['Dive over the river', 'Вниз к реке'],
    vines: ['Under the vines', 'Под лианами'],
};

export function eventTree(type) {
    const g = tree(type);
    g.setAttribute('color',g.getAttribute('tint'));
    return new T.Mesh(g, new T.ShaderMaterial({
        side:T.DoubleSide, vertexColors:true,
        vertexShader:`
            varying vec3 face;
            void main(){
                face=color;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader:'varying vec3 face; void main(){gl_FragColor=vec4(face,1.);}',
    }));
}

// A broken spine of stone. At lane height the shard fits in just one column.
// At the foot, several uneven facets flare out into the valley floor.
export function shard(seed, warning) {
    const rng = seeded(seed);
    const pts = [], colors = [];
    const facet = (a,b,c,hex,light) => {
        pts.push(...a,...b,...c);
        const color = new T.Color(hex).multiplyScalar(light);
        for(let j=0;j<3;j++) colors.push(color.r,color.g,color.b);
    };
    const profile = [[-36,6],[-9,2.64],[-3,2.02],[-1,1.38],[.15,.95],[1.27,.21]];
    let last;
    profile.forEach(([y,w],j)=>{
        const ring = [];
        for(let k=0;k<8;k++){
            const f=k*Math.PI/4 + .13*rng();
            const r = w*(.79+rng()*.28);
            ring.push([.36*Math.sin(j)+Math.cos(f)*r,y+rng()*.65, Math.sin(f)*r*1.47]);
        }
        if(last){
            for(let k=0;k<8;k++){
                const n=(k+1)%8;
                const color = j===5 ? (warning?0xff5734:0xf6f4ed) : j===4 ? 0xc3d3d2 : 0x455061;
                const shade=.35+.5*(1+Math.cos(k*.84));
                facet(last[k],ring[k],ring[n],color,shade);
                facet(last[k],ring[n],last[n],color,shade*(.47+.76*rng()));
            }
        }
        last=ring;
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    return new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
}

function chasm(ice) {
    const group = new T.Group(), rng = seeded(ice ? 493 : 77);
    const wall = new T.MeshStandardMaterial({color:ice?0x5b7185:0x673125,flatShading:true});
    const edge = new T.MeshStandardMaterial({color:ice?0xf3ffff:0xffaa38,emissive:ice?0x657684:0xb24108,flatShading:true});
    const stones = new T.DodecahedronGeometry(1,0);
    for(const side of [-1,1]){
        const opening=ice?3.29:1.08;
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
        const seam=new T.MeshStandardMaterial({color: ice?0x95a8b7:0xb34c20,side:T.DoubleSide,flatShading:true});
        group.add(new T.Mesh(geo,seam));
    }
    if(ice){
        const bridge = new T.Mesh(stones,wall);
        bridge.scale.set(13.6,3.1,4.9);
        bridge.position.y=6.86;
        group.add(bridge);
        const cap=new T.Mesh(stones,edge);
        cap.scale.set(13.9,2.6,5.05);
        cap.position.y=8.18;
        group.add(cap);
        for(let j=-8;j<=8;j++){
            const tooth=new T.Mesh(new T.ConeGeometry(.39,.8+rng()*1.8,5),edge);
            tooth.position.set(j*.78,4.53,1.6);
            tooth.rotation.z=Math.PI;
            group.add(tooth);
        }
    }
    return group;
}

function branches(pines) {
    const group = new T.Group();
    const rng = seeded(213);
    const bark = new T.MeshStandardMaterial({color:0x513a2c, flatShading:true});
    const trunk = (x,y,z,angle,w,h) => {
        const log = new T.Mesh(new T.CylinderGeometry(w*.76,w,h,7),bark);
        log.position.set(x,y,z);
        log.rotation.z=angle;
        group.add(log);
    };
    for(const side of [-1,1]){
        const plant=eventTree(pines?'pine':'canopy');
        if (pines) {
            plant.position.set(side*7.34,-8.5,side*1.5);
            plant.scale.set(19.5,side<0?24:28,19.5);
            trunk(side*7.34,-20,side*1.5,0,.91,27);
        } else {
            plant.position.set(side*6.2,-1.6,0);
            plant.scale.set(13,16,12);
            trunk(side*7.05,-12,0,side*.058,1.37,40);
            trunk(side*5.15,5.85,.36,-side*.92,.71,6.7);
        }
        group.add(plant);
    }
    if(pines) return group;
    const leaf = new T.MeshStandardMaterial({color:0x4e913a,flatShading:true,side:T.DoubleSide});
    trunk(0,6.3,0,Math.PI/2-.08,.82,13);
    for (let j=-3;j<=3;j++) {
        const frond=eventTree('palm');
        frond.position.set(j*1.9,5.68+j*.18,.19);
        frond.scale.set(6,1.68,4);
        frond.rotation.y=j;
        group.add(frond);
    }
    for(let j=0;j<25;j++){
        const x = -8+.65*j;
        const bottom = Math.abs(x)<3.3?3.3+rng()*1.15:-1+rng()*3;
        const vine = new T.Mesh(new T.CylinderGeometry(.054,.095,6-bottom,5),leaf);
        vine.position.set(x,3+bottom*.5,.5);
        group.add(vine);
        for(let i=0;i<3;i++){
            const petal = new T.Mesh(new T.OctahedronGeometry(1,0),leaf);
            petal.scale.set(.19,.62,.12);
            petal.rotation.z=(i%2?1:-1)*.62;
            petal.position.set(x+(i%2?1:-1)*.24,bottom+i*.66,.52);
            group.add(petal);
        }
    }
    return group;
}

function river(scene) {
    const geo = new T.PlaneGeometry(1,1,8,72);
    const material=new T.ShaderMaterial({
        uniforms:{clock:{value:0}},side:T.DoubleSide,
        vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:`
            varying vec2 v;uniform float clock;
            void main(){
                float x=abs(v.x-.5)*2.;
                float flow=sin(v.y*629.+clock*3.7+sin(34.*v.x+49.*v.y)*1.9);
                float glint=sin(v.x*116.+sin(46.*v.y)+clock*1.3)*.5+.5;
                float eddy=sin(v.x*37.+v.y*68.+sin(v.y*97.+v.x*13.));
                float foam=smoothstep(.88,1.,flow)*smoothstep(.21,.87,eddy)*glint;
                vec3 c=mix(vec3(.038,.35,.38),vec3(.19,.77,.74),v.x*.65+.12*flow+.22*eddy);
                c=mix(c,vec3(.87,1.,.94),.86*foam+.66*smoothstep(.86,1.,x));
                gl_FragColor=vec4(c,1.);
            }`,
    });
    const mesh=new T.Mesh(geo,material);
    mesh.frustumCulled=false;
    mesh.visible=false;
    scene.add(mesh);
    return (s,anim)=>{
        mesh.visible=!!s;
        if(!s)return;
        material.uniforms.clock.value=anim;
        if(mesh.userData.anchor===s)return;
        mesh.userData.anchor=s;
        const p=geo.attributes.position;
        for(let i=0;i<=72;i++){
            const z=s+(36-i)*3;
            const f=smooth(46,106,Math.abs(z-s));
            const x=center(z)+Math.sin((z-s)*.076)*2.28;
            for(let j=0;j<=8;j++){
                const d=(j-4)*2.35;
                p.setXYZ(i*9+j,x+d,level(z)-6.95-.006*d*d-.14*Math.sin(z*.32+j*.43)-18*f,-z);
            }
        }
        p.needsUpdate=true;
    };
}

export function createPasses(scene) {
    const shapes = { ice:chasm(true), slot:chasm(false), pines:branches(true), vines:branches(false) };
    const water=river(scene);
    let stream=0;
    const all=Object.values(shapes);
    scene.add(...all);
    return (run, gates, offset, anim) => {
        for(const mesh of all)mesh.visible=false;
        const last=gates[run.next-1];
        const coming = gates[run.next]?.kind ? gates[run.next] : gates[run.next + 1];
        const active=last?.kind && run.time-last.time<.95 ? last : coming;
        const dt = active ? active.time-run.time : Infinity;
        const z=active ? offset+speed*active.time : 0;
        const kind=active?.kind;
        if (z>=3*stretch && kind==='river' && dt<4.8) stream=z;
        const distance=stream-(offset+run.time*speed);
        if(distance < -123 || distance > 205 || run.time===0) stream=0;
        water(stream,anim);
        if (!kind || dt>3.8) return null;
        const obj=shapes[kind==='river'?'vines':kind];
        obj.visible=dt>0 || !run.verdict?.crash;
        obj.scale.setScalar(1 - smooth(3.23,3.83,dt));
        obj.position.set(center(z)+active.x*step,level(z)+active.y*step,-z);
        obj.rotation.y=-Math.atan((center(z+4)-center(z-4))/8);
        const strength=(1-smooth(.19,.94,dt))*smooth(-.84,-.26,dt);
        const aligned=1-smooth(.05,.95, Math.hypot(active.x-run.x, active.y-run.y));
        return { strength, gate:active, aligned };
    };
}
