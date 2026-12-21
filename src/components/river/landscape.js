import sheet from './terraces.webp';
import { random } from './current';
import { brush, cut, soot, stamp } from './paper';

// Decode the two distant washes independently of the first walking frame.
export function pathArt() {
    const art={};
    const extra=new Image();
    extra.src=sheet;
    extra.decode().then(()=>{
        art.terraces=cut(extra,0,0,625,620);
        art.volcano=cut(extra,629,0,625,620);
    }).catch(()=>{}); // Bamboo and sky still render if the network drops.
    return art;
}

function flock({g,w,h,travel,notes}) {
    for(let i=0;i<14;i++) {
        const u=(i*.024+travel*.073)%1;
        const x=w*(u*1.4-.2), y=h*(.169+.064*Math.sin(i*.54+travel*.6)+.023*Math.cos(i*8));
        const wing=h*(.005+.005*(i%3))*(1+notes*.14);
        const height=wing*(.22+.58*Math.sin(travel*19+i));
        for(const side of [-1,1])brush(g,x,y,x+side*wing,y-height,wing*.186,soot,.6);
    }
}

export function scenery(v,art) {
    const {g,w,h,unit,travel,cx,ground,horizon}=v;
    const diameter=Math.min(w*.205,h*.124)*(1+v.bass*.028);
    const drift=Math.sin(travel*.17);
    stamp(g,v.sun,cx-w*.065+unit*.043*drift,h*.189,diameter,diameter,.79);
    if(art.volcano){
        stamp(g,art.volcano,cx+unit*.055*drift,h*.304,
            Math.max(h*.58,Math.min(w*.91,h*.9)),h*.327,.79);
        stamp(g,art.terraces,cx+unit*.14*Math.sin(travel*.24),h*.438,h*.724,h*.225,.68);
    }
    flock(v);
    // Dots of ink move down the path at walking speed.
    const r=random(403);
    for(let i=0;i<97;i++){
        const z=.36+((r()*4-travel)%4+4)%4;
        const y=horizon+(ground-horizon)/z;
        const x=cx+(r()-.5)*unit/z;
        brush(g,x,y,x+6/z,y-2,1.7/z,soot,.16);
    }
}
