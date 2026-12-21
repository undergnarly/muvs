import * as T from 'three';
import { center, level, seeded, stretch, shore, smooth, sand, riverAxis, riverWidth } from './flight.js';

// A handful of low-poly tree silhouettes, instanced along the music path.
// Store panel colours in display space like the lithographic rock shader.
export function tree(type) {
    const points = [], colors = [];
    const rng = seeded(44);
    const tri = (a, b, c, hex, shade) => {
        points.push(...a, ...b, ...c);
        const rgb = [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
        for (let i = 0; i < 3; i++) colors.push(...rgb.map(channel => channel * shade));
    };
    const tau = Math.PI * 2;
    const point = (x, y, z, r, a) => [x + r * Math.cos(a), y, z + r * Math.sin(a)];
    function branch(base, tip, r, w) {
        for (let i = 0; i < 5; i++) {
            const a = i * tau / 5, b = (i + 1) * tau / 5;
            const p = point(...base, r, a), q = point(...base, r, b);
            const u = point(...tip, w, a), v = point(...tip, w, b);
            const shade = .54 + .32 * Math.cos(a);
            tri(p, q, u, 0x574635, shade);
            tri(q, v, u, 0x675242, shade);
        }
    }
    function crown(x, y, z, radius, high, lower, color, sides) {
        const rim = [];
        for (let i = 0; i < sides; i++) {
            rim.push(point(x, y + rng() * .052, z, radius * (.79 + rng() * .31), i * tau / sides));
        }
        for (let i = 0; i < sides; i++) {
            const light = .74 + .35 * Math.cos(i * tau / sides) + .11 * rng();
            const a = rim[i], b = rim[(i + 1) % sides];
            tri(a, b, [x, y + high, z], color, light);
            tri(b, a, [x, y - lower, z], color, light * .42);
        }
    }

    if (type === 'pine') {
        branch([0,-.23,0], [.012,.94,0], .033, .007);
        // Alternating branch fans with broken, drooping silhouettes.
        for (let j=0;j<7;j++) {
            const y = .19+j*.106, radius = .251-j*.028;
            const hue = [0x173f35,0x205242,0x275f48,0x34684a,0x417851,0x568a60,0x79a56b][j];
            const tip = [.012*y,Math.min(1,y+.31),0];
            const root = [0,y-.026,0];
            const n = 8 - Math.floor(j*.43);
            for (let i=0;i<n;i++) {
                const a = i*tau/n + j*2.4;
                const edge = point(0,y-.045*rng(),0,radius*(.78+.35*rng()),a);
                const left = point(0,y+.04,0,radius*.61,a-tau/n*.53);
                const right = point(0,y+.04,0,radius*.61,a+tau/n*.53);
                const shade = .8+.28*Math.cos(a)+.16*rng();
                tri(tip,left,edge,hue,shade);
                tri(tip,edge,right,hue,shade*.76);
                tri(left,root,edge,hue,shade*.47);
                tri(right,edge,root,hue,shade*.51);
            }
        }
    } else if (type === 'palm') {
        branch([0,-.18,0], [.061,.44,0], .033, .022);
        branch([.061,.44,0], [.155,.84,0], .022, .015);
        const root = [.155,.84,0];
        for (let i = 0; i < 12; i++) {
            const a = i * 2.397;
            const len = .34 + rng() * .145;
            const height = .12 + .14 * (i % 3) / 2;
            const col = [0x287146,0x5f9e48,0x99bf55][i % 3];
            const p = (u, w) => [
                .155 + Math.cos(a) * u * len - Math.sin(a) * w,
                .84 + height * Math.sin(u * 2.9) - u * u * (.21 - (i % 3) * .082) - .52 * Math.abs(w),
                Math.sin(a) * u * len + Math.cos(a) * w,
            ];
            const mid = p(.37,0), end = p(.75,0);
            for (const side of [-1, 1]) {
                const l = p(.44,.076 * side), r = p(.8,.046 * side);
                const f = .85 + .19 * side;
                tri(root, mid, l, col, f);
                tri(l, mid, end, col, f);
                tri(l, end, r, col, f * .85);
                tri(r, end, p(1,0), col, f * .69);
            }
        }
    } else {
        branch([0,-.25,0],[0,.78,0], .064, .04);
        crown(.03,.76,.02,.39,.235,.24,0x438a44,8);
        crown(-.22,.61,-.08,.32,.215,.24,0x2e773b,7);
        crown(.24,.54,.09,.262,.191,.22,0x246746,7);
        crown(-.03,.75,.25,.206,.163,.2,0x79a547,6);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geo.setAttribute('tint', new T.Float32BufferAttribute(colors, 3));
    return geo;
}

export function createWoods(scene, uniforms) {
    const fabric = new T.ShaderMaterial({
        side: T.DoubleSide, uniforms,
        vertexShader: `
            uniform float time,treble;
            varying vec3 local;
            attribute vec3 tint;
            varying vec3 rgb;
            varying float depth;
            void main(){
                vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
                local=p;
                float sway=sin(time*1.6+p.z*.4+p.x);
                p.x+=position.y*position.y*(.21+.3*treble)*sway;
                vec4 view=viewMatrix*vec4(p,1.);
                depth=-view.z;
                rgb=tint*instanceColor;
                gl_Position=projectionMatrix*view;
            }
        `,
        fragmentShader: `
            uniform vec3 haze,paper;
            uniform sampler2D grain;
            varying vec3 local;
            uniform float beach;
            varying vec3 rgb;
            varying float depth;
            void main(){
                vec3 leaves=mix(rgb,rgb*vec3(.46,.28,.34),beach*.81);
                vec2 uv=vec2(local.x+.65*local.z,local.y-.36*local.x);
                float glints=texture2D(grain,uv*vec2(.042,.078)).r;
                float tonal=texture2D(grain,uv*vec2(.007,.013)+glints*.005).r;
                leaves*=.78+.26*tonal+.18*glints;
                leaves+=vec3(.048,.052,.014)*smoothstep(.67,.87,glints)*tonal;
                vec3 fog=mix(haze,paper,.35);
                float fade=smoothstep(163.,309.,depth);
                if(fade>texture2D(grain,gl_FragCoord.xy/256.).r) discard;
                gl_FragColor=vec4(mix(leaves,fog,.74*smoothstep(18.,315.,depth)),1.);
            }
        `,
    });
    const dummy = new T.Object3D();
    const color = new T.Color();
    const models = [tree('pine'), tree('canopy'), tree('palm')];
    const grove = () => models.map(geometry => {
        const batch = new T.InstancedMesh(geometry, fabric, 390);
        batch.frustumCulled = false;
        batch.count = 0;
        scene.add(batch);
        return batch;
    });
    return function fill(tile, base, altitude) {
        const batch = tile.userData.grove ??= grove();
        const rng = seeded(Math.floor(base) + 187);
        const room = base < shore + 18;
        for (const part of batch) part.count = 0;
        function place(type, x, y, z, h, angle, shade) {
            const part = batch[type];
            if (part.count >= part.instanceMatrix.count) return;
            dummy.position.set(x, y, -z);
            dummy.scale.set(h, h, h);
            dummy.rotation.set(0, angle, 0);
            dummy.updateMatrix();
            part.setMatrixAt(part.count, dummy.matrix);
            part.setColorAt(part.count++, color.setRGB(shade, shade, shade));
        }
        const forest = base >= stretch - 288 && base < 2 * stretch;
        const jungle = base >= 3 * stretch - 144;
        if (room && (forest || jungle)) {
            const count = jungle ? 273 : 27;
            for (let i = 0; i < count; i++) {
                const s = base + rng() * 144;
                const edge = smooth(stretch - 225, stretch + 50, s) * (1 - smooth(2 * stretch - 186, 2 * stretch, s))
                    + smooth(3 * stretch - 142, 3 * stretch + 68, s) * (1 - smooth(shore - 172, shore - 36, s));
                if (s > shore - 100 || rng() > edge) continue;
                const r = rng();
                const side = i % 2 ? -1 : 1;
                const dx = jungle ? riverAxis(s) + side * (riverWidth(s) + 1.2 + r*r*44)
                    : side * (10.4 + 68 * r * r);
                const x = center(s) + dx;
                const y = altitude(s, dx);
                const type = jungle ? (rng() < .48 ? 2 : 1) : 0;
                const desired = jungle ? 8 + rng()*14 : 4.5 + rng()*9;
                const clearance = level(s) - 8.2 - y;
                // Preserve a clear corridor for all nine lanes, including drooping fronds.
                const radius = [.27, .58, .69][type];
                const maxSpread = Math.max(0, Math.abs(dx) - 8.6) / radius;
                const height = Math.min(desired, Math.max(maxSpread, clearance * (.78 + .19 * rng())));
                if (height < 1) continue;
                place(type, x, y, s, height, rng() * 6.28, .61 + .52 * rng());
            }
        }
        // Open up the sightline between the last two palms for touchdown.
        for (const sign of [-1, 1]) {
            for (let i = 0; i < 16; i++) {
                const s = shore + 5 - i * 6.2 - (sign > 0 ? 3 : 0);
                if (s < base || s >= base + 144) continue;
                const dx = sign * (i === 0 ? 5.2 : 9 + rng() * 12);
                if (i && Math.abs(dx - riverAxis(s)) < riverWidth(s) + .75) continue;
                const h = i === 0 ? (sign < 0 ? 6.6 : 5.9) : 8 + rng() * 6;
                place(2, center(s) + dx, i === 0 ? sand : altitude(s, dx), s, h, sign < 0 ? .15 : 3, .92);
            }
        }
        for (const part of batch) {
            part.instanceMatrix.needsUpdate = true;
            if (part.instanceColor) part.instanceColor.needsUpdate = true;
        }
    };
}

// Irregular bores through the sandstone with short open cuts between them.
export function createCaves(scene, uniforms) {
    const material = new T.ShaderMaterial({
        uniforms, side: T.DoubleSide,
        vertexShader: `
            varying vec3 world;
            varying float depth;
            void main(){
                world=position;
                vec4 view=viewMatrix*vec4(position,1.);
                depth=-view.z;
                gl_Position=projectionMatrix*view;
            }
        `,
        fragmentShader: `
            uniform float bass, kick;
            uniform sampler2D grain;
            varying vec3 world;
            varying float depth;
            float n(vec2 p){return texture2D(grain, p/256.).r;}
            void main(){
                vec3 N=normalize(cross(dFdx(world),dFdy(world)));
                vec2 q=vec2((world.x+world.z)*.164,world.y*.33);
                float rough=n(q*.52)+.47*n(q*2.7)+.2*n(q*6.);
                float h=world.y-.195*world.z;
                float seam=sin(world.y*1.6+world.x*.33+world.z*.45+rough*3.9);
                float ember=smoothstep(.89,1.,seam)*smoothstep(.72,1.14,rough);
                float beam=.5+.5*cos(world.z*.124+1.4);
                float light=clamp(dot(N,normalize(vec3(.33,-.64,-.71)))*.67+.14*rough+.19,0.,1.);
                vec3 c=mix(vec3(.059,.047,.09),vec3(.64,.29,.13),light*(.3+.7*beam));
                c+=vec3(.99,.49,.11)*ember*(.4+.39*bass+.6*kick);
                c+=vec3(.29,.09,.03)*(1.-smoothstep(-16.,20.,h));
                c=mix(c,vec3(1.,.65,.26),smoothstep(20.,190.,depth)*.8);
                gl_FragColor=vec4(c,1.);
            }
        `,
    });
    const tunnels = [];
    for (const [start, end] of [[15, 472], [572, 1013], [1094, 1660], [1790, 2126]]) {
        const rng = seeded(start);
        const vertices = [];
        const add = (a, b, c) => vertices.push(...a, ...b, ...c);
        const count = Math.ceil((end - start) / 4.5);
        let prev;
        for (let i = 0; i <= count; i++) {
            const row = [];
            const s = 2 * stretch + start + (end - start) * i / count;
            const x0 = center(s), y0 = level(s);
            for (let j = 0; j <= 22; j++) {
                const a = (j / 22 - .5) * 4.6;
                const r = 14.2 + 2.1 * Math.sin(s * .11) + 2 * Math.cos(s * .052 + a) + rng() * 4.2;
                const x = Math.sin(a) * r;
                const y = Math.cos(a) * r * 1.23 - (j === 0 || j === 22 ? 19 : 0);
                row.push([x0 + x, y0 + y, -s]);
                if (prev && j > 0) {
                    add(prev[j - 1], row[j], row[j - 1]);
                    add(prev[j - 1], prev[j], row[j]);
                }
                if ((i === 0 || i === count) && j > 0) {
                    const outer = p => [x0 + (p[0] - x0) * 4, y0 + (p[1] - y0) * 3, p[2] + (i ? 1 : -1) * 7];
                    add(row[j - 1], row[j], outer(row[j]));
                    add(row[j - 1], outer(row[j]), outer(row[j - 1]));
                }
                if (Math.abs(a) < .95 && i > 0 && rng() < .26 && y > 11) {
                    const point = [x0 + x, y0 + Math.max(9.2, y - rng() * 11), -s];
                    for (let k = 0; k < 5; k++) {
                        const root = m => [x0 + x + Math.sin(m * 1.257) * 1.55, y0 + y + .85, -s + Math.cos(m * 1.257) * 1.75];
                        add(root(k), root(k + 1), point);
                    }
                }
            }
            prev = row;
        }
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
        const tunnel = new T.Mesh(geometry, material);
        scene.add(tunnel);
        tunnels.push({ start, end, tunnel });
    }
    return s => {
        const at = s - 2 * stretch;
        for (const { start, end, tunnel } of tunnels) tunnel.visible = at > start - 370 && at < end + 20;
    };
}
