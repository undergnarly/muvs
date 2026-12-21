import * as T from 'three';
import { level, clearance, riverStart, shore } from './flight.js';

export const waterUniforms = () => ({
    reflection: { value: null }, resolution: { value: new T.Vector2() },
    flyer: { value: new T.Vector3() },
    casters: { value: Array.from({length: 6}, () => new T.Vector3(1e5,1e5,1)) },
    rocks: { value: Array.from({length: 6}, () => new T.Vector2(1e5,1e5)) },
});

// Reflect just the four suit meshes in the local tangent plane of the
// stream. The main terrain pass clips the result to water and refracts it.
export function mirrorPilot(pilot, lights, uniforms) {
    const reflected = new T.Scene();
    const copy = pilot.clone();
    copy.matrixAutoUpdate = false;
    reflected.add(copy, ...lights.map(light => light.clone()));
    const target = new T.WebGLRenderTarget(1,1);
    const mirror = new T.Matrix4();
    uniforms.reflection.value = target.texture;
    return (renderer, camera, s) => {
        if (s < riverStart - 180 || s >= shore - 36) return;
        const size = renderer.getDrawingBufferSize(uniforms.resolution.value);
        const scale = Math.min(.75, 768 / Math.max(size.x,size.y));
        target.setSize(Math.ceil(size.x*scale),Math.ceil(size.y*scale));
        const slope = (level(s-4)-level(s+4))/8;
        const k = 2 / (1 + slope * slope);
        const d = k * (level(s) - clearance(s) + slope * s);
        mirror.set(
            1,0,0,0,
            0,1-k,k*slope,d,
            0,k*slope,1-k*slope*slope,-d*slope,
            0,0,0,1
        );
        copy.matrix.multiplyMatrices(mirror, pilot.matrixWorld);
        copy.matrixWorldNeedsUpdate = true;
        renderer.setRenderTarget(target);
        renderer.setClearColor(0x000000,0);
        renderer.render(reflected,camera);
        renderer.setRenderTarget(null);
    };
}

// Cross-currents travel at different speeds. A dark bank reflection breaks
// into sky and sun streaks at grazing angles. Wakes widen downstream.
export const waterShader = `
    uniform sampler2D reflection;
    uniform vec2 resolution,rocks[6];
    uniform vec3 casters[6],flyer;
    varying vec2 stream;

    vec3 water(vec3 world, float bank, float depth, float ocean) {
        vec2 p=world.xz;
        float t=time*(1.-.87*ocean);
        vec2 flow=vec2(p.x,p.y+t*3.85);
        float drift=n(flow*vec2(.28,.15));
        flow.x+=.74*drift+.28*sin(p.y*.64+t*2.);
        vec2 uv=flow*vec2(1.16,3.2);
        float ridge=n(uv+drift*3.);
        float soft=n(uv*vec2(.43,.74)+vec2(-t*.37,t*.84));
        float fine=n(uv*vec2(2.7,2.6)-t*vec2(.7,3.3)+soft*1.63);
        float detail=1.-smoothstep(15.,80.,depth);
        float wave=.43*(ridge-.5)+.38*(soft-.5)+.32*(fine-.5)*detail;
        float wake=0.;
        for(int i=0;i<6;i++){
            vec2 v=p-rocks[i];
            float edge=length(v*vec2(.56,.32));
            float tail=abs(abs(v.x)-1.57+.078*min(0.,v.y)+wave);
            wake+=1.-smoothstep(.11,.46,abs(edge-.89+.19*wave));
            wake+=(1.-smoothstep(.06,.54,tail))*smoothstep(-12.,-2.,v.y)*(1.-smoothstep(-1.,1.,v.y));
        }
        float streak=n(flow*vec2(3.64,.65)+wave*.95);
        vec3 eye=normalize(cameraPosition-world);
        float facing=clamp(dot(eye,normalize(vec3(.19*(soft-.5),1.,-.195+wave))),0.,1.);
        float reflectionWeight=pow(1.-facing,2.);
        float edgeLight=1.-smoothstep(0.,1.9,bank);
        float shade=smoothstep(.27,.78,drift*.52+ridge*.21+.31*edgeLight+abs(eye.x)*.54);
        vec3 deep=mix(vec3(.045,.235,.222),vec3(.145,.41,.37),soft+wave);
        vec3 sky=mix(vec3(.76,.845,.75),vec3(.056,.162,.109),shade);
        vec3 river=mix(deep,sky,clamp(.18+.92*reflectionWeight+wave,0.,1.));
        vec3 sea=mix(vec3(.169,.109,.23),vec3(.97,.441,.206),.39+.41*reflectionWeight+wave);
        vec3 col=mix(river,sea,ocean);
        float shine=abs(eye.x+.095-.082*ocean+wave*.39);
        float glint=(1.-smoothstep(.012,.17,shine))*smoothstep(.34,.76,ridge+.27*wave);
        col=mix(col,vec3(1.,.849,.545),glint*(.61+.33*ocean));
        if (ocean<.99 && depth<36. && -world.z > ${(riverStart-125).toFixed(1)}) {
            vec2 jitter=vec2(.018*(soft-.5)+.021*wave, .046*wave+.006*(streak-.5));
            vec4 suit=texture2D(reflection,gl_FragCoord.xy/resolution+jitter);
            vec3 dyed=pow(max(suit.rgb,vec3(0.)),vec3(.4545))*.86+vec3(.018,.052,.047);
            col=mix(col,dyed,suit.a*.87*(1.-ocean)*(1.-smoothstep(17.,36.,depth)));
        }
        float bubbles=smoothstep(.64,.899,.64*streak+.29*drift+.22*fine);
        float foam=smoothstep(.41,.78,streak+wave)*clamp(wake*.93+edgeLight*.97,0.,1.);
        return mix(col,vec3(.901,.953,.815),clamp(foam*.86+bubbles*.51,0.,1.)*(1.-.8*ocean));
    }
`;
