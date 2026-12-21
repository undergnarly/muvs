import * as T from 'three';
import { center, level, speed, envelope, mix, clamp, coast, sand, stretch, shore, smooth, riverAxis, riverWidth, riverMix, clearance } from './flight.js';
import { waterUniforms, waterShader } from './water.js';
import { createWoods, createCaves } from './habitat.js';

// Paper, atmospheric haze, ink, sun / pilot. Shader colors are display RGB.
export const skies = [
    ['#fff9ed', '#c6d2d5', '#121b25', '#ff5320'],
    ['#faf8e7', '#acbeab', '#172c25', '#ff5c29'],
    ['#fff2dc', '#c48153', '#27172c', '#ffb31f'],
    ['#fbf8e8', '#9ab9a7', '#102723', '#ff5a23'],
];
const profiles = skies.map(p => p.map(hex => new T.Color(hex).convertLinearToSRGB()));
const rand = (x, z) => {
    let n = Math.imul(92083, x) ^ Math.imul(97387, z);
    n = Math.imul(n ^ (n >>> 13), 0x85ebca6b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
function noise(x, z) {
    const i = Math.floor(x), j = Math.floor(z);
    const u = x - i, v = z - j;
    return mix(mix(rand(i, j), rand(i + 1, j), u), mix(rand(i, j + 1), rand(i + 1, j + 1), u), v);
}
const ridge = (x, z) => 1 - Math.abs(2 * noise(x, z) - 1);

// A strip runs forward along -Z. Irregular sampling keeps the lip of the
// canyon detailed and leaves fewer vertices at the outer, hazy peaks.
const span = 144;
const sides = 53;
const rows = 72;
const width = sides * 2 + 1;
const indices = [];
for (let j = 0; j < rows; j++) {
    for (let i = 0; i < width - 1; i++) {
        const a = j * width + i;
        indices.push(a, a + 1, a + width, a + width, a + 1, a + width + 1);
    }
}
function sculpt(geometry, tracks, id) {
    const attr = geometry.attributes.position;
    const channel = geometry.attributes.channel;
    for (let j = 0; j <= rows; j++) {
        const s = (id + j / rows) * span;
        const y0 = level(s), x0 = center(s);
        const axis = riverAxis(s), size = riverWidth(s), water = riverMix(s);
        const meadow = smooth(stretch - 180, stretch + 52, s) * (1 - smooth(2 * stretch - 165, 2 * stretch, s));
        const t = s / speed;
        const a = envelope(tracks, t, 'bass');
        const b = envelope(tracks, t, 'mid');
        const high = envelope(tracks, t, 'air');
        for (let i = -sides; i <= sides; i++) {
            const k = Math.abs(i);
            const dx = Math.sign(i) * (k * 1.16 + .0026 * k ** 3);
            const x = x0 + dx, r = Math.abs(dx);
            const f = noise(x * .015, s * .012);
            const u = x + f * 33;
            const v = s + noise(x * .021, s * .015) * 41;
            const crags = ridge(u * .014, v * .012) * .54 + ridge(u * .033, v * .026) * .27
                + ridge(u * .068, v * .073) * .13 + ridge(u * .16, v * .155) * .06;
            const wall = Math.max(0, r - (10 + 12 * f));
            const relief = Math.min(wall, 90) * (.07 + crags * .78 + .38 * f);
            const peaks = Math.min(Math.max(0, r - 52), 210)
                * (.14 + .63 * ridge(u * .005, v * .005) + .43 * crags);
            const waveform = (i < 0 ? a : b) * 22 + 5 * high;
            const g = ridge(x * .045, s * .025) * .73 + ridge(x * .135, s * .086) * .27;
            const rough = noise(x * .13, s * .22);
            const floor = -30 + g * 11 + a * 4 + rough * 2.7 + 3 * crags;
            const teeth = Math.min(1, wall / 16) * (10 * g + 5 * rough + 18 * crags);
            const spine = Math.min(wall, 75) * (crags - .58) * .72;
            const mountain = floor + teeth + spine + relief * .79 + peaks * .74 + clamp(wall / 55, 0, 1) * waveform;
            const verge = smooth(6, 22, r);
            const turf = .31 * (rough - .5) + (.46 + 3 * verge) * (g - .5) + verge * (crags*6.3 + 1.6*f);
            const bank = Math.abs(dx-axis)-size;
            const banks = smooth(0, 6, bank) * (1.6 + rough * 1.32 + g * 2.74 + crags * 1.5);
            const trail = mix(turf, banks, water);
            const hills = smooth(9, 28 + 41*meadow, r) * mix(1, smooth(3, 19, bank), water);
            const lowland = 1 - meadow*.36 - water*.53;
            const terrain = y0 - clearance(s) + mix(trail, Math.max(1.4, mountain + 7) * lowland, hills);
            const foreshore = sand + (rough - .5) * .087 + Math.max(0, 1 - (s - shore + 90) / 101) * Math.max(0, r - 8) * .21
                - clamp((s - shore - 3 + 1.7 * Math.sin(.36 * dx)) * .084, 0, 2);
            const y = mix(terrain, foreshore, smooth(shore - 121, shore - 22, s));
            channel.setXY(j * width + i + sides, -bank, water);
            attr.setXYZ(j * width + i + sides, x, y, -s);
        }
    }
    attr.needsUpdate = channel.needsUpdate = true;
}

const common = `
    uniform vec3 paper, haze, ink, accent;
    uniform float time, bass, treble, aspect, intro, beach, kick, trees, cave;
    uniform sampler2D grain;
    float n(vec2 p){return texture2D(grain,(p+.5)/256.).r;}
    float grit(){ return n(floor(gl_FragCoord.xy))-.5; }
    float cloud(vec2 p){
        return .55*n(p)+.29*n(p*2.16)+.11*n(p*4.4)+.05*n(p*9.7);
    }
`;
const skyFragment = common + `
    varying vec2 st;
    void main() {
        vec2 p=vec2((st.x-.5)*aspect,st.y);
        float h = smoothstep(.5,1.15,p.y);
        vec3 color = mix(paper,haze,h*.82);
        float r = min(.116,aspect*.182)*(1.+.139*kick);
        vec3 sunset=mix(vec3(1.,.41,.15),vec3(.38,.17,.38),smoothstep(.55,1.12,p.y));
        sunset+=vec3(.17,.135,.02)*exp(-abs(p.y-.62)*10.);
        color=mix(color,sunset,beach);
        vec2 sun=p-vec2(mix(min(.087,aspect*.16),.015,beach),
            mix(.635+.022*intro-.048*smoothstep(.65,1.4,aspect),.644,beach)+kick*.006);
        float d = length(sun);
        float glow = max(0.,1.-d/(r*1.45));
        vec3 disc=mix(vec3(1.,.31,.095),vec3(1.,.77,.31),beach);
        float halo=abs(d-r*(1.11+.13*kick));
        color=mix(color,disc,.21*glow+kick*.37*(1.-smoothstep(.0004,.0026,halo)));
        color = mix(color,mix(disc,paper,.09),1.-smoothstep(r-.001,r+.001,d));
        float mist = cloud(p*vec2(5.,93.)+vec2(time*.025,5.));
        color = mix(color,mix(paper,vec3(1.,.72,.42),beach),smoothstep(.55,.83,mist)*.72*(1.-h));
        // Successive, fractured distant ridgelines, fading into the sky
        for(int i=0;i<4;i++){
            float j=float(i);
            float x=p.x*4.+j*16.+time*.005;
            float edge=.524-j*.034 + .12*abs(n(vec2(x*2.,j))*2.-1.)
                +.055*n(vec2(x*5.,j))+.018*n(vec2(x*19.,j))+.013*n(vec2(x*73.,j));
            edge=mix(edge,.51+.07*n(vec2(x*1.9,j))-.021*j+.15*smoothstep(.18,.7,abs(p.x)),beach);
            if(p.y<edge){
                float snow=cloud(vec2(x*13.+p.y*44.,p.y*26.));
                color=mix(paper,ink,(.12+.09*j)*(.48+.58*step(.52,snow)));
                color=mix(color,paper,smoothstep(0.,.072,edge-p.y)*.67);
                color=mix(color,vec3(.51,.21,.24),beach*.85);
            }
        }
        gl_FragColor=vec4(color+grit()*.049,1.);
    }
`;
const rockFragment = common + waterShader + `
    varying vec3 world;
    varying float depth;
    void main() {
        vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
        vec2 q=vec2(world.x*.105+world.z*.143+world.y*.049,world.y*.16-world.x*.05);
        float fold=cloud(q*.43);
        float cut=cloud(q*vec2(4.1,1.3)+fold*7.);
        float fleck=n(q*22.);
        float light=dot(normal,normalize(vec3(-.72,.74,-.28)));
        float slope = .67*light+.56*normal.y+.48*(cut-.5)+.53*(fold-.5)+.1*(fleck-.5);
        // A hard lithographic snow line, with narrow mineral veins on the dark faces.
        float snow=smoothstep(.72,.765,slope + (cut-.5)*.4);
        float vein=smoothstep(.666,.718,cut)*step(.12,normal.y);
        float shade=clamp(.05+light*.13+(fold-.5)*.19,0.,.27);
        vec3 stone=mix(ink,paper,shade+vein*.58);
        vec3 ice=mix(haze,paper,clamp(.12+light*.95+(cut-.5)*.51,0.,1.));
        vec3 col=mix(stone,ice,snow);
        float stratum=.5+.5*sin(world.y*1.9+world.x*.53+fold*16.+cut*4.);
        col=mix(col,ice, .45*smoothstep(.89,.99,stratum)*smoothstep(.44,.75,fold));
        vec3 moss=mix(ink,vec3(.32,.51,.285),clamp(.22+.54*light+.33*fold,0.,1.));
        moss=mix(moss,vec3(.78,.804,.42),.46*snow*smoothstep(.37,.7,cut));
        // Finer grass is aligned to the field, not the cliff strata.
        vec2 field=world.xz*vec2(.29,.19);
        float grass=cloud(field+.7*fold);
        float blades=n(field*vec2(36.,14.)+grass*2.);
        float ground=clamp(.23+.33*light+.18*fold+.26*grass+.07*blades,0.,1.);
        vec3 pasture=mix(vec3(.102,.231,.154),vec3(.735,.792,.382),ground*ground);
        pasture+=vec3(.101,.106,.031)*smoothstep(.56,.8,grass);
        moss=mix(moss,pasture,smoothstep(.69,.94,normal.y));
        col=mix(col,moss,trees);
        col=mix(col,mix(ink,vec3(.73,.32,.155),clamp(.09+.49*light+.24*fold+.15*stratum,0.,1.)),cave);
        float h=world.y-world.z*.195;
        float fog=smoothstep(16.,690.,depth);
        float low=1.-smoothstep(-18.,16.,h);
        col=mix(col,haze,clamp(fog*.92+low*(.12+fold*.12),0.,1.));
        col=mix(col,paper,smoothstep(340.,780.,depth)*.87);
        float edge = -world.z - ${shore.toFixed(2)};
        if(stream.y>.001) {
            float surf=edge-9.+1.8*sin(.36*(world.x - ${center(shore).toFixed(2)}))+sin(time*1.23+world.x*.4);
            float bank=stream.x+.55*(cut-.5)+.23*(fleck-.5);
            float wet=max(bank,surf);
            float ocean=max(smoothstep(-120.,-38.,edge),beach);
            vec3 sand=mix(vec3(.7,.34,.18),vec3(1.,.777,.48),.37+.37*fold+.13*fleck);
            sand*=.78+.22*smoothstep(0.,2.,-wet);
            col=mix(col,sand,smoothstep(-122.,-41.,edge));
            if(wet>-.2){
                vec3 streamCol=water(world,wet,depth,ocean);
                streamCol=mix(streamCol,haze,smoothstep(65.,370.,depth)*.78*(1.-ocean));
                col=mix(col,streamCol,stream.y*smoothstep(-.18,.12,wet));
            }
            float foam=(1.-smoothstep(.14,.9,abs(wet+.5*(fleck-.5))))*(.6+.36*cut);
            col=mix(col,vec3(.975,.88,.702),foam*ocean);
        }
        if(depth<88. && stream.y<.98){
            float shade=0.;
            for (int i=0;i<6;i++) {
                vec2 v=world.xz-casters[i].xy;
                float len=casters[i].z*.52;
                float u=clamp(v.y/len,0.,1.);
                float r=length(vec2(v.x+v.y*.36,v.y-u*len));
                shade=max(shade,(1.-smoothstep(.54,1.91,r+u*.83+.28*blades))*(.54-.24*u));
            }
            vec2 v=world.xz-flyer.xy-vec2(-.45,1.27);
            shade=max(shade,flyer.z*(1.-smoothstep(.22,1.51,length(v*vec2(.94,1.51))))*.36);
            col*=1.-shade*(1.-smoothstep(43.,88.,depth))*(1.-stream.y);
        }
        gl_FragColor=vec4(col+grit()*.061,1.);
    }
`;

export function createValley(scene, water = waterUniforms()) {
    const pixels = Uint8Array.from({ length: 256 * 256 }, (_, i) => rand(i, 387) * 255);
    const map = new T.DataTexture(pixels, 256, 256, T.RedFormat);
    map.magFilter = map.minFilter = T.LinearFilter;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.needsUpdate = true;
    const palette = ['paper', 'haze', 'ink', 'accent'];
    const uniforms = {
        ...water,
        grain: { value: map }, time: { value: 0 }, bass: { value: 0 }, treble: { value: 0 },
        aspect: { value: 1 }, intro: { value: 1 }, kick: { value: 0 }, beach: { value: 0 }, trees: { value: 0 }, cave: { value: 0 },
    };
    for (const key of palette) uniforms[key] = { value: new T.Color() };
    const sky = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
        uniforms,
        vertexShader: 'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}',
        fragmentShader: skyFragment, depthWrite: false, depthTest: false,
    }));
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    scene.add(sky);
    const material = new T.ShaderMaterial({
        uniforms,
        vertexShader: `
            attribute vec2 channel;
            varying vec2 stream;
            varying vec3 world;
            varying float depth;
            void main(){
                world=position;
                vec4 v=viewMatrix*vec4(world,1.);
                depth=-v.z;
                stream=channel;
                gl_Position=projectionMatrix*v;
            }
        `,
        fragmentShader: rockFragment,
        side: T.DoubleSide,
    });
    const forest = createWoods(scene, uniforms);
    const caverns = createCaves(scene, uniforms);
    const tiles = Array.from({ length: 7 }, () => {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(new Float32Array((rows + 1) * width * 3), 3));
        g.setAttribute('channel', new T.BufferAttribute(new Float32Array((rows + 1) * width * 2), 2));
        g.setIndex(indices);
        const tile = new T.Mesh(g, material);
        tile.frustumCulled = false;
        scene.add(tile);
        return tile;
    });
    return function paint(tracks, s, time, aspect, intro, current, next, blend, bass, air, pulse) {
        caverns(s);
        uniforms.kick.value = pulse;
        uniforms.beach.value = coast(s);
        uniforms.trees.value = smooth(stretch - 105, stretch + 55, s) * (1 - smooth(2 * stretch - 82, 2 * stretch, s))
            + smooth(3 * stretch - 190, 3 * stretch, s);
        uniforms.cave.value = smooth(2 * stretch - 136, 2 * stretch, s) * (1 - smooth(3 * stretch - 140, 3 * stretch, s));
        palette.forEach((k, i) => uniforms[k].value.lerpColors(profiles[current][i], profiles[next][i], blend));
        uniforms.aspect.value = aspect;
        uniforms.time.value = time;
        uniforms.intro.value = intro;
        uniforms.bass.value = bass;
        uniforms.treble.value = air;
        const first = Math.floor((s - 28) / span);
        for (let k = first; k < first + tiles.length; k++) {
            const tile = tiles[(k + tiles.length) % tiles.length];
            if (tile.userData.index !== k || tile.userData.tracks !== tracks) {
                sculpt(tile.geometry, tracks, k);
                tile.userData.index = k;
                const attr = tile.geometry.attributes.position;
                const base = k * span;
                const altitude = (z, dx) => {
                    const j = Math.round((z - base) * rows / span);
                    let i = 0;
                    while (i * 1.16 + .0026 * i ** 3 < Math.abs(dx)) i++;
                    const offset = j * width + sides + Math.sign(dx) * i;
                    const delta = Math.sign(dx);
                    return (attr.getY(offset) + attr.getY(offset - delta)) * .5;
                };
                forest(tile, base, altitude);
                tile.userData.tracks = tracks;
            }
            for (const plants of tile.userData.grove) plants.visible = plants.count > 0 && k * span < s + 380;
        }
    };
}
