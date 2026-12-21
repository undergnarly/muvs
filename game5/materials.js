import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from './flight.js';

// One mipmapped noise tile. Model coordinates keep the pattern attached
// to the panels on a roll and keep fine detail from crawling at a distance.
const rng = seeded(470);
const grain = new T.DataTexture(Uint8Array.from({ length: 65536 }, () => rng() * 256), 256, 256, T.RedFormat);
grain.wrapS = grain.wrapT = T.RepeatWrapping;
grain.generateMipmaps = true;
grain.minFilter = T.LinearMipmapLinearFilter;
grain.magFilter = T.LinearFilter;
grain.needsUpdate = true;

const finish = {
    stone: `
        vec2 p=vec2(local.x+.59*local.z,local.y-.27*local.x+.46*local.z);
        float fold=noiseAt(p*vec2(2.,5.));
        float vein=noiseAt(p*vec2(7.,29.)+fold*4.);
        float chips=noiseAt(p*81.);
        float band=smoothstep(.78,.86,vein)*smoothstep(.24,.67,fold);
        diffuseColor.rgb*=.61+.48*fold+.29*chips+.34*(vein-.5);
        diffuseColor.rgb+=vec3(.09,.085,.07)*band;
    `,
    leaf: `
        vec2 p=vec2(local.x+.71*local.z,local.y-.33*local.x+.2*local.z);
        float clump=noiseAt(p*vec2(24.,48.));
        float tips=noiseAt(p*vec2(158.,263.)+clump*2.);
        diffuseColor.rgb*=.60+.46*clump+.34*tips;
        diffuseColor.rgb+=vec3(.06,.083,.028)*smoothstep(.65,.86,tips)*clump;
    `,
    cloth: `
        vec2 p=local.xz+local.y*vec2(.47,1.33);
        vec2 seam=abs(fract(p*21.)-.5);
        float threads=noiseAt(p*213.);
        float weave=(1.-smoothstep(.03,.12,min(seam.x,seam.y)))*(1.-smoothstep(.15,.62,fwidth(p.x)*21.));
        diffuseColor.rgb*=.93+.3*(threads-.5)+.15*(noiseAt(p*42.)-.5)+.14*weave;
    `,
};
export function textured(material, type) {
    material.customProgramCacheKey = () => type;
    material.onBeforeCompile = shader => {
        shader.uniforms.tileNoise = { value: grain };
        shader.vertexShader = 'varying vec3 local;\n' + shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\nlocal=position;');
        shader.fragmentShader = `varying vec3 local;
            uniform sampler2D tileNoise;
            float noiseAt(vec2 p){return texture2D(tileNoise,p/256.).r;}
        ` + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + finish[type])
            .replace('#include <fog_fragment>', `
                #include <fog_fragment>
                #ifdef USE_FOG
                    if(smoothstep(208.,339.,vFogDepth)>noiseAt(gl_FragCoord.xy)) discard;
                #endif
            `);
    };
    return material;
}

// Bake each static cluster once per material. All copies share the buffers.
export function batch(group) {
    const parts = new Map();
    group.updateMatrixWorld(true);
    group.traverse(mesh => {
        if (!mesh.isMesh) return;
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        g.deleteAttribute('uv');
        g.applyMatrix4(mesh.matrixWorld);
        if (!parts.has(mesh.material)) parts.set(mesh.material, []);
        parts.get(mesh.material).push(g);
    });
    const result = new T.Group();
    for (const [mat, geometries] of parts) result.add(new T.Mesh(mergeGeometries(geometries), mat));
    return result;
}
