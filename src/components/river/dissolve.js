import * as T from 'three';
import { random } from './current';

// Sample the actual sculpture in its projected position. Let the grains
// peel from top to bottom, twist in depth and settle into the river.
export function sculpture(scene,journey,u) {
    const {mesh,camera,texture}=journey;
    if(!mesh || !camera || !texture?.image) return;
    const poster=texture.clone();
    poster.colorSpace=T.NoColorSpace;
    poster.needsUpdate=true;
    const {width,height}=mesh.geometry.parameters;
    const clip=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    const grid=[], rand=random(5);
    for(let i=0;i<27000;i++)grid.push(rand(),rand(),rand());
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(grid,3));
    const points=new T.Points(geo,new T.ShaderMaterial({
        transparent:true,depthWrite:false,depthTest:false,
        uniforms:{...u,poster:{value:poster},clip:{value:clip},dimensions:{value:new T.Vector2(width,height)}},
        vertexShader:`
            uniform mat4 clip;
            uniform vec2 dimensions;
            uniform float time,pixel,aspect;
            varying vec2 st;
            varying float alpha;
            void main(){
                st=position.xy;
                vec4 p=clip*vec4((st-.5)*dimensions,0.,1.);
                vec2 from=p.xy/p.w;
                float f=position.z;
                float t=smoothstep(.15,2.72,time-.76*(1.-st.y)-f*.56);
                float angle=st.y*13.+time*1.34+f*1.46;
                vec3 helix=vec3(.22*cos(angle)/aspect,.55-.99*st.y,.56*sin(angle));
                vec2 to=helix.xy/(1.+helix.z*.58);
                vec2 dust=vec2(sin(f*242.),cos(f*137.));
                vec2 drift=vec2(dust.x/aspect, dust.y*.29-.44);
                vec2 pos=mix(from,to,smoothstep(0.,.73,t))+t*t*drift*.78;
                gl_Position=vec4(pos,0.,1.);
                gl_PointSize=pixel*(3.+1.3*f)*(1.-.66*t);
                alpha=1.-smoothstep(.28,.99,t);
            }
        `,
        fragmentShader:`
            uniform sampler2D poster;
            varying vec2 st;
            varying float alpha;
            void main(){
                vec4 c=texture2D(poster,st);
                float a=1.-smoothstep(.245,.5,length(gl_PointCoord-.5));
                gl_FragColor=vec4(mix(c.rgb,vec3(.285,.17,.21),.21),c.a*alpha*a);
            }
        `,
    }));
    points.frustumCulled=false;
    points.renderOrder=500;
    scene.add(points);
    return {points,poster};
}
