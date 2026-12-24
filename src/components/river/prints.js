import { load, characterSheet, layer } from './paper';
import jog from './run.webp';
import landing from './landing.webp';
import pine from './pine.webp';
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
    const [run,town,kit,swash,cast,shore]=await Promise.all([
        print(jog,solid),
        print(houses,wood),print(props,wood),print(strokes),
        print(landing,null,true),print(pine),
    ]);
    const boat=slice(cast,[40,1012,1174,242],'#08070942');
    const tree=slice(shore,[0,0,1254,680]);
    // The columns sit behind the running lane. Lift their ink once,
    // so the hat and legs remain visible when crossing a dark post.
    const hall=slice(town,[766,446,768,300]);
    const g=hall.getContext('2d');
    const mist=g.createLinearGradient(0,112,0,252);
    mist.addColorStop(0,'#fcf8f100');
    mist.addColorStop(.58,'#fcf8f179');
    mist.addColorStop(.96,'#fcf8f179');
    mist.addColorStop(1,'#fcf8f100');
    g.globalCompositeOperation='source-atop';
    g.fillStyle=mist;
    g.fillRect(0,112,hall.width,140);
    const ink=[
        [10,138,390,151],[425,130,391,177],[842,137,407,173],
        [18,418,381,379],[425,420,396,376],[842,423,409,373],
        [7,930,399,243],[428,806,390,400],[858,891,358,255],
    ].map(rect=>slice(swash,rect));
    return {
        boat,tree,
        jog:run,ink,
        roofs:[[8,15,759,323,28],[781,62,751,269,26],[20,391,719,363,26]]
            .map(([x,y,w,h,ridge])=>({image:slice(town,[x,y,w,h]),ridge})),
        hall, pier:slice(town,[7,864,729,141]),
        bank:slice(town,[777,806,746,202],'#0e0d0f'),
        // The earth starts 77px below the grass tips; the full cutout
        // belongs only on the lip, not stretched through the cliff.
        earth:slice(town,[777,883,746,125]),
        vault:slice(kit,[24,82,378,286]),hurdle:slice(kit,[447,183,361,175]),
        screen:slice(kit,[892,12,294,391]), pillar:slice(kit,[450,437,353,394]),
        grass:[[10,859,397,385],[423,906,392,334],[838,973,411,265]].map(rect=>slice(kit,rect)),
    };
}
