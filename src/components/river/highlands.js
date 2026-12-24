import { brush, ivory, layer, soot, stamp } from './paper';
import { random } from './current';
import { pathArt } from './landscape';
import { decks } from './trail';

// A small cluster, not a full-height screen. Paint once in local coordinates.
function bamboo(seed){
    const g=layer(320,270),rand=random(seed);
    for(let i=0;i<6;i++){
        const base=77+rand()*152,lean=rand()*96-48;
        const length=98+rand()*138;
        const ink=i<3?'#646465':soot;
        const stem=y=>base+lean*y/length;
        for(let j=0;j<5;j++){
            const y=length*j/5,x=stem(y),v=260-y;
            const r=7-j*.68;
            g.lineWidth=r;
            g.strokeStyle=ink;
            g.beginPath();g.moveTo(x,v);g.lineTo(stem(y+length/5),v-length/5+1.2);g.stroke();
            brush(g,x-r,v,x+r,v-1,3.5,ink);
            if(!j || rand()<.3)continue;
            const side=rand()>.5?1:-1;
            const b=32+rand()*35;
            brush(g,x,v,x+side*b,v-29,2,ink);
            for(let k=1;k<=5;k++){
                const a=k/5;
                const ax=x+side*b*a,ay=v-29*a;
                brush(g,ax,ay,ax+side*(7+rand()*33),ay+rand()*43-26,7+rand()*8,ink);
            }
        }
    }
    return g.canvas;
}

// A single continuous ink contour underneath the cuts. Tile a pre-painted
// wash at a slower speed than the ledges, with both ends meeting in mist.
function hillside(grass){
    const g=layer(1024,280),rand=random(301);
    const bank=x=>74+28*Math.cos(x*Math.PI/512)+14*Math.sin(x*Math.PI/256);
    const wash=g.createLinearGradient(0,30,0,245);
    wash.addColorStop(0,'#484747');wash.addColorStop(.5,'#adaaa5');wash.addColorStop(1,ivory);
    g.fillStyle=wash;
    g.beginPath();
    for(let x=0;x<=1024;x+=2)g.lineTo(x,bank(x)+rand()*5);
    g.lineTo(1024,280);g.lineTo(0,280);g.fill();
    for(let x=0;x<1024;x+=2){
        const y=bank(x);
        brush(g,x,y+3,x+4+rand()*7,y-2-rand()*11,1+rand()*4,soot,.72);
        brush(g,x,y+6,x-21,y+12+rand()*50,rand()*9,ivory,.25);
    }
    for(let i=0;i<9;i++){
        const x=68+i*107+rand()*31;
        stamp(g,grass[i%3],x,bank(x)-7,92,22+rand()*39,.7);
    }
    return g.canvas;
}

// Keep the terraces and the road separated by an unpainted band of mist.
export function highlands(art){
    const prints=pathArt();
    const slope=hillside(art.grass);
    const canes=[bamboo(21),bamboo(53)];
    function backdrop(g,{w,h,zone,travel,still,line}){
        const q=Math.min(w*1.4,h),t=still?0:travel;
        const {fields,village,forest,summit}=zone;
        const light=fields+forest+summit;
        const step=q*1.34,shift=t*q*.004;
        if(prints.volcano){
            for(let i=Math.floor(shift/step)-1;i<(w+shift)/step+1;i++){
                const x=(i+.48)*step-shift;
                stamp(g,prints.volcano,x,line-q*(.28+.038*summit),step*(i%2?1:-1),q*(.68+.19*summit),light*(.37+.17*summit));
            }
        }
        if(fields && prints.terraces){
            const gap=q*1.06,scroll=t*q*.018;
            for(let i=Math.floor(scroll/gap)-1;i<(scroll+w)/gap+1;i++){
                const cx=(i+.54)*gap-scroll;
                stamp(g,prints.terraces,cx,line-q*.235,q*1.12,q*.60,fields*(.56-.18*village));
                if(village && i%2){
                    const img=art.roofs[Math.abs(i)%3].image;
                    stamp(g,img,cx-q*.15,line-q*.31,q*.24,q*.1,.65*village);
                }
            }
        }
    }
    // Root the fine strokes in the same world coordinates as the runner.
    function verge(g,{zone,x,line,u,w}){
        if(!zone.forest && !zone.fields)return;
        for(const deck of decks){
            if(deck.kind!=='ridge')continue;
            const a=x(deck.start),b=x(deck.end);
            if(a>w+u || b<-u)continue;
            const y=line-deck.height*u;
            const count=Math.max(1,Math.round((deck.end-deck.start)/1.45));
            const rand=random(Math.floor(deck.start*10));
            for(let i=0;i<count;i++){
                const cx=a+(b-a)*(i+.32+rand()*.35)/count;
                const size=u*(.61+.39*rand());
                const side=rand()>.5?1:-1;
                if(zone.forest){
                    stamp(g,canes[i%2],cx,y-size*.45,side*size*1.22,size,.59*zone.forest);
                }else if(zone.fields){
                    stamp(g,art.grass[i%3],cx,y-size*.17,side*size*.86,size*.44,.54*zone.fields);
                }
            }
        }
    }
    function ground(g,{w,h,line,travel,zone,still,u}){
        const t=still?0:travel,depth=h-line;
        const {fields,forest,summit}=zone;
        const fade=g.createLinearGradient(0,line-u*.14,0,line+depth*.56);
        fade.addColorStop(0,'#fcf8f100');fade.addColorStop(.53,'#fcf8f1ee');fade.addColorStop(1,ivory);
        g.save();g.globalAlpha=zone.land;g.fillStyle=fade;
        g.fillRect(0,line-u*.14,w,depth+u*.14);g.restore();
        if(summit && prints.volcano){
            stamp(g,prints.volcano,w*.5+Math.sin(t*.027)*u,line+depth*.43,-w*1.6,depth*1.3,summit*.31);
        }
        if(!fields && !forest)return;
        const width=Math.min(w*1.48,h);
        g.save();g.globalAlpha=(fields+forest)*.41;
        for(let x=-(t*.038%1)*width;x<w;x+=width){
            g.drawImage(slope,x,line-depth*.04,width+.5,depth*.88);
        }
        g.restore();
        const gap=u*1.1,scroll=t*u*.83;
        for(let i=Math.floor(scroll/gap)-1;i<(scroll+w)/gap+1;i++){
            const x=(i+.5)*gap-scroll;
            const size=u*(1.43+.42*Math.sin(i*3.7));
            const y=h-size*.37+.14*u*Math.cos(i*.84);
            if(fields)stamp(g,art.grass[Math.abs(i%3)],x,y,size*1.85,size,.46*fields);
            if(forest)stamp(g,canes[Math.abs(i%2)],x,y,size*1.36,size,.29*forest);
        }
    }
    return {backdrop,ground,verge};
}
