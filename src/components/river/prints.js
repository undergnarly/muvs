import { load, characterSheet, layer } from './paper';
import jog from './run.webp';
import landing from './landing.webp';
import pine from './pine.webp';
import duel from './duel.webp';
import flight from './flight.webp';
import recover from './recover.webp';
import houses from './houses.webp';
import props from './props.webp';
import strokes from './strokes.webp';

function slice(img,[x,y,w,h],color){
    const g=layer(w,h);
    g.drawImage(img,x,y,w,h,0,0,w,h);
    if(color){
        g.globalCompositeOperation='source-atop';
        g.fillStyle=color;
        g.fillRect(0,0,w,h);
    }
    return g.canvas;
}

// Keep all drawings at their native resolution until the final draw.
// Lift the unpainted paper just once, as for the Oud cast.
async function print(url,tone,reserve=false){
    const canvas=characterSheet(await load(url),reserve);
    if(tone){
        const g=canvas.getContext('2d');
        g.globalCompositeOperation='source-atop';
        g.fillStyle=tone;
        g.fillRect(0,0,canvas.width,canvas.height);
    }
    return canvas;
}

export async function prints(){
    // Only the Veiled copies of the shared character sheets receive ink.
    const solid='#08080aec', wood='#0b0a0bae';
    const [run,air,fall,enemies,town,kit,swash,cast,shore]=await Promise.all([
        print(jog,solid),print(flight,solid,true),print(recover,solid,true),
        print(duel,solid,true),print(houses,wood),print(props,wood),print(strokes),
        print(landing,null,true),print(pine),
    ]);
    const passenger=slice(cast,[0,0,1254,1000],solid);
    const boat=slice(cast,[40,1012,1174,242],'#08070942');
    const tree=slice(shore,[0,0,1254,680]);
    const walk=slice(shore,[0,703,1254,551],solid);
    const ink=[
        [10,138,390,151],[425,130,391,177],[842,137,407,173],
        [18,418,381,379],[425,420,396,376],[842,423,409,373],
        [7,930,399,243],[428,806,390,400],[858,891,358,255],
    ].map(rect=>slice(swash,rect));
    const mist=layer(200,200);
    const halo=mist.createRadialGradient(100,100,6,100,100,100);
    halo.addColorStop(0,'#fffaf2d9');
    halo.addColorStop(.53,'#fffaf288');
    halo.addColorStop(1,'#fffaf200');
    mist.fillStyle=halo;mist.fillRect(0,0,200,200);
    return {
        mist:mist.canvas,passenger,boat,tree,walk,
        jog:run,duel:enemies,flight:air,recover:fall,ink,
        roofs:[[8,15,759,323,28],[781,62,751,269,26],[20,391,719,363,26]]
            .map(([x,y,w,h,ridge])=>({image:slice(town,[x,y,w,h]),ridge})),
        hall:slice(town,[766,446,768,300]), pier:slice(town,[7,864,729,141]),
        bank:slice(town,[777,806,746,202],'#0e0d0f'),
        vault:slice(kit,[24,82,378,286]),hurdle:slice(kit,[447,183,361,175]),
        screen:slice(kit,[892,12,294,391]), pillar:slice(kit,[450,437,353,394]),
        grass:[[10,859,397,385],[423,906,392,334],[838,973,411,265]].map(rect=>slice(kit,rect)),
    };
}
