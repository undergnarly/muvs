import { washModel } from './ink';
import { bend, ease, random } from './current';
import { approach } from './monument';

// The falls stay on the far shore. Near palms pass the camera at their
// actual depth and return to the far end only once fully out of sight.
export function lagoon(scene,u) {
    const rand=random(670);
    function make(kind) {
        const m=washModel(u,kind);
        scene.add(m);
        return m;
    }
    const falls=make(0);
    const islands=Array.from({length:20},(_,i)=>({
        mesh:make(1), x:i%2?1:-1, at:9*i+rand()*6,
        width:12+rand()*15, height:9+rand()*12, offset:rand()*2,
    }));
    const canopy=[make(2),make(2),make(2)];
    function place(m,x,y,z,w,h,alpha,density,order) {
        m.visible=alpha>.002;
        if(!m.visible)return;
        m.position.set(x,y,z);
        m.scale.set(w,h,1);
        m.material.uniforms.density.value=density;
        m.material.uniforms.fade.value=alpha;
        m.renderOrder=order;
    }
    return {draw(camera,t,s,stage,pan) {
        const a=u.aspect.value, lens=u.lens.value;
        const {x,y,z}=camera.position;
        const reach=141/lens;
        const near=1+.18*approach(s);
        const width=near*reach*Math.min(.99,.49+.31*a);
        place(falls,x*.28-width*.006,-reach*.063,z-141,
            width,reach*(.46*near+.006*Math.sin(s*.021)),stage.mist,.72,1);

        for(const bank of islands) {
            const at=bank.at+180*Math.ceil((s-30-bank.at)/180);
            const depth=z+at;
            const fade=ease(2,8,depth)*(1-ease(85,128,depth));
            const shore=bend(at)+bank.x*(bank.width*.385+5.6+bank.offset);
            place(bank.mesh,shore,-bank.height*.077,-at,bank.width*bank.x,
                bank.height,stage.banks*fade,1-.72*ease(17,109,depth),180-depth);
            bank.mesh.rotation.z=.009*Math.sin(t*.47+at);
        }

        function fronds(i,side,anchor,base,w,h,depth,angle) {
            const view=depth/lens;
            const sway=.013*Math.sin(t*.44+i)+.019*Math.sin(.19*s+i);
            const pos=anchor-.052*pan+sway;
            place(canopy[i],x+view*a*pos,y+view*(base-u.line.value+sway),
                z-depth,w*view*side,h*view,stage.flowers,i===2?.87:.99,305+i);
            canopy[i].rotation.z=angle+.022*Math.sin(t*.23+i);
        }
        const wide=Math.min(a,1.91);
        fronds(0,1,-.31,.888,.54*wide,.43,5.3,-.13);
        fronds(1,-1,.417,.804,.478*wide,.588,4.3,.13);
        fronds(2,1,-.525,.53,.39*wide,.42,3.4,-.31);
    }};
}
