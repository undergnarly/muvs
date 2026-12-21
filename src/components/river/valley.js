import * as T from 'three';
import { washModel } from './ink';
import { bend, ease, mix, random } from './current';

function petals(u) {
    const points=[],rand=random(887);
    for (let i=0;i<115;i++) points.push(rand(),rand(),rand());
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    const p=new T.Points(geo,new T.ShaderMaterial({
        uniforms:u,transparent:true,depthTest:false,depthWrite:false,
        vertexShader:`
            uniform float time,land,strings,pixel;
            varying float roll,fade;
            void main() {
                float z=position.z;
                float fall=fract(position.y+time*(.024+.034*z));
                float x=fract(position.x+time*.014+.058*sin(time*.52+position.y*44.))-.5;
                gl_Position=vec4(x*2.,1.-1.18*fall,.48,1.);
                roll=position.x*33.+time*(.94+z);
                fade=land*land*smoothstep(0.,.12,fall)*(1.-smoothstep(.6,1.,fall))*(.38+.57*z);
                gl_PointSize=(2.+z*z*8.+strings*1.75)*pixel;
            }
        `,
        fragmentShader:`
            varying float roll,fade;
            void main(){
                vec2 a=gl_PointCoord-.5;
                vec2 q=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*a;
                q.y*=1.43+.81*abs(cos(roll*1.3));
                q.y+=q.x*q.x*.6;
                float f=1.-smoothstep(.27,.47,length(q));
                gl_FragColor=vec4(.82,.33+.15*sin(roll),.42+.12*sin(roll),f*fade);
            }
        `,
    }));
    p.frustumCulled=false; p.renderOrder=440;
    return p;
}

export function valley(scene,u) {
    const layers=[],rand=random(92);
    function layer(type,side,at,size,density) {
        const mesh=washModel(u,type);
        scene.add(mesh);
        const el={mesh,type,side,at,size,density};
        layers.push(el);
        return el;
    }
    const petalsMesh=petals(u);
    scene.add(petalsMesh);
    const horizon = [layer(1,-1,0,1,.42),layer(1,1,0,1,.56),layer(1,-1,0,1,.29)];
    for(let i=0;i<8;i++){
        layer(1,i%2?1:-1,26+i*24,24+rand()*17,.69);
        layer(3,i%2?-1:1,i*19+8,10+rand()*7,.94);
    }
    layer(0,-1,68,17.7,.98);
    layer(0,1,158,15.8,.93);
    const sprays=[layer(2,1,0,1,1),layer(2,-1,0,1,.87),layer(2,1,0,1,.89)];
    function place(el,x,y,z,w,h,alpha,order,shade=el.density){
        const {mesh}=el;
        mesh.visible=alpha>.002;
        if(!mesh.visible)return;
        mesh.position.set(x,y,-z);
        mesh.scale.set(w,h,1);
        mesh.renderOrder=order;
        mesh.material.uniforms.density.value=shade;
        mesh.material.uniforms.fade.value=alpha;
    }
    function draw(camera,t,s,stage,pan) {
        const a=u.aspect.value,f=u.lens.value;
        const cx=camera.position.x,cy=camera.position.y,cz=camera.position.z;
        for(const [i,m] of horizon.entries()){
            const depth=145+30*i, width=depth/f;
            const wide=Math.max(.84,a*.82);
            const x=(i===2 ? -.04 : m.side*.39)*wide;
            place(m,cx*.38+width*x,-.097*width,depth-cz,width*wide*(i%2?1:-1),
                width*(.689-.05*i),stage.mist,2-i);
        }
        for(const item of layers){
            if(!item.at) continue;
            const {at,side,size,type}=item;
            // Fixed points along a long, winding reach. Only recycle past
            // the camera, far beyond the far bank's mist.
            const z=at+188*Math.floor((s-at-30)/188+1);
            const depth=z+cz;
            const fade=ease(2,10,depth)*(1-ease(84,144,depth));
            const x=type===0 ? mix(bend(z),bend(s),ease(13,48,depth)) + side*(6.85+5*(1-ease(8,42,depth))) : bend(z)+side*(type===1 ? size*.415+7 : size*.34+6.3);
            const y=type===0 ? -size*.052 : type===1 ? -size*.105 : -size*.094;
            const alpha=fade*(type===3?stage.banks:stage.mist)*(type===1?ease(10,34,depth):1);
            const density=item.density*(1-.74*ease(38,125,depth));
            place(item,x,y,z,(type===0 ? -side : side)*size,size*(type===1?.95:1),alpha,170-depth,density);
        }
        // Branches lean over the camera from the banks. Three distinct
        // anchor depths create parallax and leave a clear channel below.
        const sway=.014*Math.sin(.39*t)+.011*Math.cos(.134*s);
        function bough(i,x,y,w,h,z,opacity,angle){
            const el=sprays[i];
            const width=z/f;
            const parallax=pan*.057+Math.sin(.081*s+i*2)*.054;
            place(el,cx+width*a*(x-.5+parallax+sway),cy+width*(y-u.line.value+sway),
                z-cz,el.side*width*w,width*h,opacity*stage.flowers,310+i);
            el.mesh.rotation.z=angle+.012*Math.cos(.68*t+i);
        }
        const wide=Math.min(1.92,a);
        bough(0,.91,.96,Math.min(.89,.97*wide),.52,4.9,.96,-.18);
        bough(1,.045,1.06,Math.min(.78,.79*wide),.46,6.2,.74,.12);
        bough(2,1.095,.66,Math.min(.61,.61*wide),.365,7.1,.97,.125);
        petalsMesh.visible=stage.flowers>.07;
    }
    return {draw,petalsMesh};
}
