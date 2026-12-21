import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { random } from './current';

function pigment(uniforms) {
    return new T.ShaderMaterial({
        uniforms, vertexColors:true, side:T.DoubleSide, transparent:true, forceSinglePass:true,
        vertexShader:`
            varying vec3 ink, normalV, local;
            void main(){
                local=position;
                ink=color;
                normalV=normalMatrix*normal;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }
        `,
        fragmentShader:`
            uniform sampler2D grain;
            uniform float boat,strings;
            varying vec3 ink,normalV,local;
            void main(){
                vec2 p=vec2(local.x+.42*local.z,local.y-.18*local.z);
                float light=.87+.29*dot(normalize(normalV),normalize(vec3(-.46,.86,.5)));
                float wash=texture2D(grain,p*vec2(.062,.154)).r;
                float grainy=texture2D(grain,p*.41).r;
                float mottle=texture2D(grain,p*vec2(.24,.67)+wash*.009).r;
                vec3 c=ink*(.85*light+.27*(wash-.5)+.28*(grainy-.5))+.052;
                c=mix(c,vec3(.63,.59,.57),.13*mottle+.033*wash);
                float value=dot(c,vec3(.28,.57,.15));
                c=vec3(value*(.96+.055*strings),value*.99,value);
                gl_FragColor=vec4(c,boat);
            }
        `,
    });
}

// The hull, woven canopy, steersman and oar are drawn from every angle,
// including from under the water in the reflection pass. Bow points to -Z.
export function skiff(uniforms) {
    const group=new T.Group();
    const mat=pigment(uniforms);
    let pieces=[];
    const rand=random(36);
    function add(geom,tint) {
        const g=geom.index ? geom.toNonIndexed() : geom;
        g.deleteAttribute('uv');
        if(!g.attributes.normal) g.computeVertexNormals();
        const rgb=new T.Color(tint).convertLinearToSRGB();
        const color=new Float32Array(g.attributes.position.count*3);
        for(let i=0;i<color.length;i+=3) rgb.toArray(color,i);
        g.setAttribute('color',new T.BufferAttribute(color,3));
        pieces.push(g);
    }
    function finish() {
        const mesh=new T.Mesh(mergeGeometries(pieces),mat);
        mesh.renderOrder=200;
        group.add(mesh);
        pieces=[];
        return mesh;
    }
    function panel(a,b,c,d,tint) {
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));
        add(g,tint);
    }
    function stick(p,q,r,tint,end=r) {
        const a=new T.Vector3(...p), b=new T.Vector3(...q);
        const mesh=new T.CylinderGeometry(end,r,a.distanceTo(b),7);
        const turn=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize());
        const mid=a.lerp(b,.5);
        add(mesh.applyQuaternion(turn).translate(mid.x,mid.y,mid.z),tint);
    }
    const dark=0x1b1b29, cord=0x946a4a;
    function rim(u,sign,h) {
        const curve=Math.pow(Math.abs(u),3);
        return [sign*(.557-.41*curve)*(.65+.35*h),(.39+.32*curve)*h-.012,u*(2.06+.38*h)];
    }
    for(let i=-12;i<12;i++) {
        const a=i/12,b=(i+1)/12;
        for(const side of [-1,1]) {
            for(let j=0;j<3;j++){
                const h=j/3;
                panel(rim(a,side,h),rim(b,side,h),rim(b,side,h+1/3),rim(a,side,h+1/3),
                    [0x1f2029,0x2d2e39,0x39343b][j]);
            }
            stick(rim(a,side,1),rim(b,side,1),.032,cord);
        }
        panel(rim(a,-1,.68),rim(a,1,.68),rim(b,1,.68),rim(b,-1,.68),0x4b3935);
    }
    for(const j of [-1,1]) {
        panel(rim(j,-1,0),rim(j,1,0),rim(j,1,1),rim(j,-1,1),0x201d25);
        stick(rim(j,-1,1),rim(j,1,1),.036,cord);
        stick(rim(j*.57,-1,.91),rim(j*.57,1,.91),.045,0x433432);
    }
    // A curved reed roof with a dark hollow underneath.
    const roof=(z,j)=>[.555*Math.cos(j*Math.PI/18),.39+.81*Math.sin(j*Math.PI/18),z];
    for(let j=0;j<18;j++) {
        for(let k=0;k<6;k++){
            const z=-1.29+k*.32;
            panel(roof(z,j),roof(z+.32,j),roof(z+.32,j+1),roof(z,j+1),
                [0x875942,0x765144,0x815546,0x835c45][Math.floor(rand()*4)]);
        }
        for (const z of [-1.29,-.84,.19,.63]) stick(roof(z,j),roof(z,j+1),.023,dark);
        stick(roof(.56,j),[0,.31,.56],.048,0x241d23,.16);
    }
    for (const x of [-.37,.37]) stick([x,.37,.64],[x,.95,.64],.031,dark);
    stick([-.36,.44,.66],[-.36,.78,.66],.076,0xe98649);
    // Bent knees, linen coat, tied sash and woven hat.
    stick([-.106,.32,1.27],[-.06,.79,1.35],.06,dark);
    stick([.145,.32,1.62],[.066,.79,1.36],.057,dark);
    finish();
    stick([0,.65,1.34],[-.08,1.29,1.28],.204,0x284044,.132);
    stick([-.03,.91,1.315],[-.039,.999,1.307],.187,0xaa3e31);
    for(let i=0;i<7;i++) {
        const z=1.438+.018*Math.sin(i);
        stick([-.16+.04*i,.675,z],[-.14+.032*i,.91,z+.03],.011,0x233133);
    }
    stick([-.082,1.2,1.29],[-.103,1.49,1.28],.105,0x5f443a);
    stick([-.09,1.48,1.29],[-.122,1.685,1.25],.331,0xaf855a,.033);
    stick([-.09,1.445,1.29],[-.09,1.48,1.29],.302,0x44352d,.335);
    for(let i=0;i<19;i++) {
        const a=Math.PI*2*i/19;
        stick([-.125,1.678,1.25],[-.09+.323*Math.cos(a),1.48,1.29+.323*Math.sin(a)],.006,0x6e5949);
    }
    // The legs stay planted as the shoulders lean into each pull.
    const torso=finish();
    torso.geometry.translate(0,-.74,-1.34);
    torso.position.set(0,.74,1.34);
    // Local -Y runs from the lower grip to the blade.
    stick([0,.65,0],[0,-1.60,0],.023,0x47332a);
    stick([0,-1.19,0],[0,-1.60,0],.049,0x513a2e,.069);
    const oar=finish();
    torso.add(oar);
    const up=new T.Vector3(0,1,0), grip=new T.Vector3();
    const arms=[-1,1].map(side=>{
        stick([0,0,0],[0,1,0],.09,0x314349,.073);
        const arm=finish();
        torso.add(arm);
        arm.position.set(side*.14-.05,.44,-.05);
        return {arm,side};
    });
    function row({hand,sweep,dip,lift}) {
        torso.rotation.set(.28*sweep,-.13*hand*sweep,-.12-.11*hand*dip,'YXZ');
        oar.position.set(.34*hand,.24+.18*lift,-.11+.4*lift);
        oar.rotation.set(-1.06+.29*dip-.4*lift,hand*(1.12-sweep),0,'YXZ');
        // Exchange the upper and lower grips without flipping the hull.
        for(const {arm,side} of arms){
            grip.set(0,.145*(1-side*hand)+side*.045*lift,0)
                .applyQuaternion(oar.quaternion).add(oar.position).sub(arm.position);
            arm.scale.y=grip.length();
            arm.quaternion.setFromUnitVectors(up,grip.normalize());
        }
    }
    return {group,row};
}

export function flock(uniforms) {
    const rand=random(15);
    const points=[], attrs=[];
    for(let i=0;i<29;i++) {
        const u=i/28;
        const x=u-.5;
        const y=.015*Math.sin(u*14)+.035*Math.abs(Math.sin(u*9))+(rand()-.5)*.029;
        const scale=.008+rand()*.009;
        const phase=rand()*6.28;
        for(const side of [-1,1]){
            const vertex=(a,b)=>{points.push(a*side,b,phase);attrs.push(x,y,scale);};
            vertex(0,-.11); vertex(.45,.16); vertex(.65,.05);
            vertex(0,-.11); vertex(.65,.05);vertex(.05,-.35);
            vertex(.45,.16); vertex(1.1,.21);vertex(.65,.05);
        }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('bird',new T.Float32BufferAttribute(attrs,3));
    const mesh=new T.Mesh(geo,new T.ShaderMaterial({
        uniforms,transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,depthTest:false,
        vertexShader:`
            attribute vec3 bird;
            uniform float time,aspect,land;
            varying float fade;
            void main(){
                float s=min(.89,.73/aspect);
                float phase=position.z;
                float flap=sin(time*3.3+phase)*.43;
                float t=mod(time+2.,47.);
                float drift=.014*(t-6.);
                vec2 p=vec2(.46+bird.x*s+drift,.774+bird.y+.005*sin(phase+time*.49));
                p.y-=land*.074;
                p+=vec2(position.x,position.y+abs(position.x)*flap)*vec2(s,s*aspect)*bird.z*(1.-land*.52);
                fade=smoothstep(.7,3.6,time)*(1.-smoothstep(9.,16.,t))*smoothstep(.2,2.6,t);
                gl_Position=vec4(p*2.-1.,.87,1.);
            }
        `,
        fragmentShader:`varying float fade;void main(){gl_FragColor=vec4(.134,.116,.129,fade*.86);}`,
    }));
    mesh.frustumCulled=false;
    mesh.renderOrder=-1;
    return mesh;
}
