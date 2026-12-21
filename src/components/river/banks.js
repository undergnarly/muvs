import * as T from 'three';
import { shoreline, random } from './current';

// Build two continuous, irregular banks. The shallow lip, boulders and
// ridges share the same meander as the boat, including in the water pass.
export function banks(scene,u) {
    const positions=[],uv=[],indices=[],rand=random(58);
    const profile=[[-.2,-.16],[0,.04],[.36,.18],[.88,.32],[1.7,.58],[3,.92],[5,1.5],[8,2.1],[13,3.2],[20,4.2],[34,5]];
    for(const side of [-1,1]) {
        for(let z=-44;z<540;z+=.95) {
            const height=.65+.31*Math.sin(z*.23+side)+.14*Math.sin(.83*z);
            for(const [i,[x,y]] of profile.entries()) {
                const s=z+.42*(rand()-.5);
                const sx=shoreline(s,side)+side*(x+.14*(rand()-.5));
                positions.push(sx,y*height*(.68+rand()*.64),-s);
                uv.push(x,s);
                const n=positions.length/3-1, b=n-profile.length;
                if(z>-44 && i)indices.push(n,b,b-1,n,b-1,n-1);
            }
        }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat=new T.ShaderMaterial({
        uniforms:u,side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
        vertexShader:`
            varying vec2 along;
            varying float depth,shade;
            void main(){
                vec4 p=modelViewMatrix*vec4(position,1.);
                gl_Position=projectionMatrix*p;
                depth=-p.z;
                along=uv;
                shade=abs(dot(normal,normalize(vec3(.55,.91,.35))));
            }
        `,
        fragmentShader:`
            uniform float land,mirrorView;
            uniform sampler2D grain;
            varying vec2 along;
            varying float depth,shade;
            float n(vec2 p){return texture2D(grain,p/256.).r;}
            void main(){
                float b=n(along*vec2(.62,.94)), fine=n(along*vec2(6.,4.));
                float value=.42+.27*shade+.31*(b-.5)+.24*(fine-.5);
                value+=.14*(n(gl_FragCoord.xy)-.5);
                float ink=smoothstep(-.12,.46,along.x+.36*(fine-.5));
                float outer=1.-smoothstep(3.,15.,along.x+3.*(b-.5));
                float distanceFade=1.-smoothstep(12.,68.,depth);
                vec3 color=vec3(.94,.96,1.)*value+.065;
                color=mix(vec3(.975,.941,.92),color,.9*distanceFade);
                gl_FragColor=vec4(color,outer*ink*land*distanceFade*(.88-.28*mirrorView));
            }
        `});
    const mesh=new T.Mesh(geo,mat);
    mesh.renderOrder=4;
    scene.add(mesh);
    return mesh;
}
