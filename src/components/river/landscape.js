import sheet from './terraces.webp';
import { ease, random } from './current';
import { brush, cut, ivory, red, soot, stamp } from './paper';

// The distant views are independent of the bamboo entry. Decode them
// after mounting the first scene so they don't block the opening step.
export function pathArt(back) {
    const p={
        falls:cut(back,0,0,625,618),
        palms:cut(back,628,0,625,610),
        vines:cut(back,0,629,623,624),
    };
    // Feather the cut edge of the palms into the path.
    const g=p.palms.getContext('2d');
    const wash=g.createLinearGradient(0,456,0,589);
    wash.addColorStop(0,'#000');
    wash.addColorStop(1,'#0000');
    g.globalCompositeOperation='destination-in';
    g.fillStyle=wash;
    g.fillRect(0,0,625,610);
    const extra=new Image();
    extra.src=sheet;
    extra.decode().then(()=>{
        p.terraces=cut(extra,0,0,625,620);
        p.volcano=cut(extra,629,0,625,620);
        p.house=cut(extra,0,628,625,626);
        p.rice=cut(extra,629,628,625,626);
    }).catch(()=>{}); // The palms and distant falls still work offline.
    return p;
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

function crossing({g,w,h,travel,horizon,ground,unit,pan,cx},art) {
    const r=random(75);
    const eye=cx-pan*unit*.12;
    for(let i=0;i<270;i++){
        const y=horizon+(.99*h-horizon)*r()**1.5;
        const x=r()*w+Math.cos(y+travel*1.45)*11;
        brush(g,x,y,x+r()*w*.103,y,.8+r()*2.9,i%6?soot:red,.045+r()*.094);
    }
    stamp(g,art.palms,w*.89,horizon-h*.049,h*.332,h*.218,.33);
    stamp(g,art.palms,w*.053,horizon-h*.027,-h*.24,h*.185,.55);
    const near=1.07*h;
    const edge=(y,side)=>eye+side*(y-horizon)*.61;
    g.beginPath();
    g.moveTo(eye,horizon);
    g.lineTo(edge(near,1),near);
    g.lineTo(edge(near,-1),near);
    g.fillStyle='#ede6dd';
    g.fill();
    for(let i=0;i<65;i++){
        const z=.32+((i*.137-travel)%8.905+8.905)%8.905;
        const y=horizon+(ground-horizon)/z;
        if(y>near)continue;
        const left=edge(y,-1),right=edge(y,1);
        brush(g,left,y,right,y,2.4/z,soot,.62);
        brush(g,right,y+3/z,left,y+2/z,1.5/z,soot,.32);
        if(i%5===0)for(const side of [-1,1]){
            const x=edge(y,side);
            brush(g,x,y+3,x,y-unit*.276/z,unit*.086/z,soot,.97);
            brush(g,x-4/z,y-unit*.214/z,x+5/z,y-unit*.214/z,4/z,red,.76);
        }
    }
    for(const side of [-1,1]) {
        brush(g,eye,horizon,edge(near,side),near,11,soot,.85);
        brush(g,eye,horizon,edge(near,side),near-(near-horizon)*.127,6,soot,.84);
    }
}

function paddy({g,w,h,travel,cx,pan,horizon},art) {
    const swing=Math.sin(travel*.56);
    const far=art.terraces||art.palms;
    stamp(g,far,cx-.044*w*pan+w*.15*swing,h*.482,Math.max(h*.84,Math.min(h*1.24,w*1.12)),h*.36,.69);
    const side=Math.cos(travel*.09)>0?-1:1;
    const size=Math.min(w*.52,h*.29);
    stamp(g,art.house||art.palms,
        cx+side*w*(.304+.08*Math.cos(.74*travel))-.072*w*pan,horizon+h*.031,
        side*size,size,.95);
    for(const side of [-1,1]){
        stamp(g,far,cx+side*.48*w-pan*w*.095,h*.58,
            -side*Math.max(h*.53,Math.min(h*.99,w*.73)),h*.32,.59);
    }
}

export function scenery(v,art,far,near) {
    const {g,w,h,unit,travel,pan,cx,ground,horizon}=v;
    g.fillStyle=ivory;
    g.globalAlpha=1-far.bamboo;
    g.fillRect(0,0,w,h);
    g.globalAlpha=1;
    const diameter=Math.min(w*.235,h*.136)*(1+v.bass*.027);
    const open=far.rice+far.bridge;
    const position=.5-.18*open-.21*far.jungle+.061*Math.sin(travel*.27);
    stamp(g,v.sun,w*position-pan*unit*.083,(.268-.054*open-.091*far.jungle)*h,diameter,diameter,.78);
    if(open>0) {
        const peak=art.volcano||art.falls;
        if(w>h*.7)for(const side of [-1,1])
            stamp(g,peak,cx+side*w*.39,.389*h,-side*h*.93,h*.388,.46*open);
        stamp(g,peak,cx+.038*w*Math.sin(.33*travel)-pan*.04*w,
            .342*h,Math.max(h*.676,Math.min(w*1.08,h*.92)),h*.377,open*.69);
        g.globalAlpha=open;
        flock(v);
    }
    if(far.jungle>0){
        const x=cx+Math.sin(travel*.56)*w*.106-pan*unit*.095;
        stamp(g,art.falls,x,h*.383,h*.51,h*.437,far.jungle*.79);
        for(const d of [-1,1])
            stamp(g,art.palms,cx+d*w*.44-pan*.044*w,h*.479,d*Math.max(.42*h,w*.58),h*.395,far.jungle*.51);
    }
    if(far.rice>0) {
        g.globalAlpha=far.rice;
        paddy(v,art);
    }
    if(far.bridge>0) {
        g.globalAlpha=far.bridge;
        crossing(v,art);
    }
    g.globalAlpha=near.rice+near.jungle;
    // A narrow tapering earthen path, gradually revealed beneath the feet.
    const trail=cx-pan*unit*.073;
    const edge=unit*1.32;
    g.beginPath();
    g.moveTo(trail,horizon+.069*h);
    g.quadraticCurveTo(cx-unit*.23,ground,cx-edge,h*1.04);
    g.lineTo(cx+edge,h*1.04);
    g.quadraticCurveTo(cx+unit*.23,ground,trail,horizon+.069*h);
    g.fillStyle='#faf5eac2';
    g.fill();
    const r=random(403);
    for(let i=0;i<97;i++){
        const z=.36+((r()*4-travel)%4+4)%4;
        const y=horizon+(ground-horizon)/z;
        const x=cx+(r()-.5)*unit/z;
        brush(g,x,y,x+6/z,y-2,1.7/z,soot,.16);
    }
    g.globalAlpha=1;
}

export function margins(v,art,near,front) {
    const {g,w,h,cx,travel,unit,pan,horizon,ground}=v;
    if(near.jungle+near.rice<.001)return;
    const r=random(196);
    for(let i=0;i<30;i++){
        const side=i%2?1:-1;
        const z=.37+((i*.231-travel)%6.93+6.93)%6.93;
        const drift=r()*.48, size=.8+r()*.62;
        if(front!==(z<.96))continue;
        const scale=unit/z;
        const y=horizon+(ground-horizon)/z;
        const fade=ease(.37,.57,z)*(1-ease(3.2,6.93,z));
        const x=cx+side*(.848+drift)*scale-pan*scale*.133;
        if(near.rice>0) {
            const lean=.09*Math.sin(travel*2+i*.47)+.037*v.notes;
            stamp(g,art.rice||art.palms,x,y-scale*.36,side*scale*.808*size,scale*.84*size,
                fade*near.rice*.87,lean);
            if(w>h)stamp(g,art.rice||art.palms,x+side*scale,y-scale*.41,
                side*scale*1.76,scale,fade*near.rice*.75,-lean);
        }
        if(near.jungle>0) {
            const wide=scale*1.96*size;
            stamp(g,art.palms,x+side*scale*.858,y-wide*.387,side*wide,wide*.99,
                fade*near.jungle*(.94-.045*z));
        }
    }
    if(front && near.rice>0)for(const side of [-1,1]) {
        const sway=Math.sin(travel*1.3+side);
        stamp(g,art.rice||art.palms,cx+side*(w*.516+.04*unit*sway)-pan*unit*.067,h*.931,
            side*unit*1.43,unit*1.73,near.rice*.96,side*.13+sway*.06);
    }
    if(front && near.jungle>0)for(const side of [-1,1]) {
        stamp(g,art.vines,cx+side*w*.436-pan*unit*.117,h*.09,
            -side*Math.min(w*.717,h*.68),h*.595,near.jungle,
            side*.13+.024*Math.sin(travel*.8));
        stamp(g,art.vines,cx+side*w*.55-pan*unit*.107,h*.927,
            -side*Math.min(w*.57,h*.5),h*.35,.71*near.jungle,side*.21);
    }
}
