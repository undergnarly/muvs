import { ease, random } from './current';
import { brush, ivory, soot, stamp } from './paper';
import { decks, hurdles, jumps } from './trail';

const visible=(left,right,w)=>left<w && right>0;

// Anchor the painted repeats to beats on the deck. Its projected width
// changes during a speed ramp, but the number of windows must stay fixed.
function span(g,img,left,right,y,height,w,edge,deck,x,beats){
    const width=right-left;
    const pad=Math.min(width*.32,height*edge/img.height);
    const length=deck.end-deck.start;
    const count=Math.max(1,Math.round(length/beats));
    if(visible(left,left+pad,w))
        g.drawImage(img,0,0,edge,img.height,left,y,pad+.5,height);
    let from=left+pad;
    for(let i=1;i<=count;i++){
        const to=i===count?right-pad:x(deck.start+length*i/count);
        if(visible(from,to,w))
            g.drawImage(img,edge,0,img.width-edge*2,img.height,from,y,to-from+.5,height);
        from=to;
    }
    if(visible(right-pad,right,w))
        g.drawImage(img,img.width-edge,0,edge,img.height,right-pad,y,pad,height);
}

// A tiny landing carries a timber post and a tiled cap. A whole
// two-storey building squeezed into a single step would read as a toy.
function lookout(g,art,left,right,y,d,u){
    const cx=(left+right)*.5;
    const width=right-left+.39*u;
    const {image,ridge}=art.roofs[0];
    const h=width*.172;
    stamp(g,art.pillar,cx,y+d*.54,Math.min(.9*u,width*.73),d);
    g.drawImage(image,0,0,image.width,130,cx-width*.5,y-h*ridge/130,width,h);
}

// A broken brush edge on top and a second, receding wash of stone.
function bank(g,art,deck,left,right,y,depth,u,w,x){
    const lip=Math.min(depth,.32*u);
    // Do not nine-slice a tall cliff: the end caps would compress
    // the entire middle of the painting into a few vertical streaks.
    if(depth>u){
        const width=right-left;
        const count=Math.max(1,Math.round((deck.end-deck.start)/3));
        for(let i=0;i<count;i++){
            const cx=left+width*(i+.5)/count;
            if(!visible(cx-width/count,cx+width/count,w))continue;
            stamp(g,art.earth,cx,y+depth*.49,(i%2?1:-1)*width/count,depth);
        }
        span(g,art.earth,left,right,y,Math.min(1.02*u,depth),w,74,deck,x,3.2);
    }else span(g,art.earth,left,right,y,depth*1.18,w,85,deck,x,3.8);
    span(g,art.bank,left,right,y-lip*.59,lip*1.48,w,82,deck,x,4.1);
}

export function ground(g,{w,x,u,line,shore},art){
    for(const deck of decks){
        const {kind,height,start,end}=deck;
        const left=x(start),right=x(end);
        if(!visible(left-u,right+u,w))continue;
        const y=line-height*u,d=line-y;
        if(kind==='roof'||kind==='hall'){
            bank(g,art,deck,left-.21*u,right+.21*u,line-.035*u,shore-line+.18*u,u,w,x);
        }
        if(kind==='roof' && end-start<2.3){
            lookout(g,art,left,right,y,d,u);
        }else if(kind==='roof'){
            const index=Math.round(start)%3;
            const {image,ridge}=art.roofs[index];
            const h=(d+.045*u)*image.height/(image.height-ridge);
            const overhang=Math.min(.29*u,(right-left)*.2);
            span(g,image,left-overhang,right+overhang,y-h*ridge/image.height,h,w,149,deck,x,3.25);
        }else if(kind==='ridge'){
            bank(g,art,deck,left,right,y,d+1.42*u,u,w,x);
        }else if(kind==='bank'){
            // Ground the broken brush edge in the water. Leave the
            // grass and both tips of the cutout untouched.
            g.fillStyle='#100f11';
            g.beginPath();
            g.moveTo(left+d*.62,y+d*.3);
            g.lineTo(right-d*.6,y+d*.3);
            g.lineTo(right-d*1.55,line);
            g.lineTo(left+d*1.78,line);
            g.fill();
            span(g,art.bank,left,right,y-d*.66,d*1.81,w,91,deck,x,4.3);
        }else if(kind==='pier'){
            span(g,art.pier,left,right,y-d*.07,d*1.16,w,89,deck,x,2.85);
        }else{
            const count=Math.round((end-start)/1.95);
            for(let i=0;i<count;i++){
                const cx=x(start+(i+.5)*(end-start)/count);
                if(visible(cx-u,cx+u,w))
                    stamp(g,art.pillar,cx,y+d*.52,u*1.31,d*1.09);
            }
            span(g,art.pier,left,right,y-u*.018,u*.24,w,86,deck,x,4.1);
        }
    }
    for(const item of hurdles){
        const cx=x(item.tick);
        if(!visible(cx-u,cx+u,w))continue;
        const h=u*item.height,base=line-item.from.height*u;
        if(item.from.kind==='hall' && item.move==='vault'){
            // Low trestle: same height and hand contact as the charted vault.
            const y=base-h;
            for(const side of [-1,1]){
                const leg=cx+side*h*.85;
                brush(g,leg,y,leg+side*h*.19,base+h*.16,h*.38,soot);
            }
            g.fillStyle=soot;
            g.fillRect(cx-h*1.31,y,h*2.62,h*.26);
            brush(g,cx-h,y+h*.1,cx+h*.68,y+h*.12,1.25,ivory,.68);
        }else stamp(g,art[item.move],cx,base-h*.47,h*(item.move==='vault'?1.38:2.1),h*1.09);
    }
}

export function gallery(g,{w,x,u,line},art){
    for(const deck of decks){
        if(deck.kind!=='hall')continue;
        const a=x(deck.start)-(deck.openStart?0:u*.95);
        const b=x(deck.end)+(deck.openEnd?0:u*.95);
        if(!visible(a,b,w))continue;
        const y=line-u*deck.height;
        const h=u*3.14;
        span(g,art.hall,a,b,y-h*.845,h,w,87,deck,x,7.6);
    }
}

// Two breakable panels flank the open-air flip. Both use the same
// accepted beat, with the second shattering just before landing.
const panes=jumps.flatMap(jump=>{
    const times=jump.courtyard?[jump.from.end,jump.to.start]:jump.screen===null?[]:[jump.screen];
    return times.map(at=>({jump,at}));
});

export function screens(g,{w,x,u,line,tick,still},game,art){
    for(const {jump:j,at} of panes){
        const left=x(at),elapsed=tick-at+.18;
        if(!visible(left-u*3,left+u*3,w))continue;
        const hit=[game.action,game.previous].some(a=>a?.tick===j.tick && a.hit);
        const height=u*1.89,y=line-u*1.46;
        const {screen}=art;
        g.save();
        if(elapsed<0){
            stamp(g,screen,left,y-height*.5,u*.58,height);
        }else{
            // Leave only the upper and lower edge of the shoji. Break
            // the rest into pieces taken directly from the painted panel.
            g.drawImage(screen,0,0,294,37,left-u*.29,y-height,u*.58,height*.095);
            g.drawImage(screen,0,351,294,40,left-u*.29,y-height*.102,u*.58,height*.102);
            if(elapsed<1.5 && !still){
                const rnd=random(j.tick);
                g.globalAlpha=1-ease(.46,1.46,elapsed);
                stamp(g,art.ink[7],left+elapsed*u*.36,y-u,1.74*u,1.45*u,hit?.33:.18);
                for(let i=0;i<(hit?18:9);i++){
                    const dx=(rnd()-.15)*(hit?2.5:1.22)*elapsed;
                    const dy=-.19-rnd()*1.58+(.32-rnd()*1.12)*elapsed+.57*elapsed*elapsed;
                    g.save();
                    g.translate(left+dx*u,y+dy*u);
                    g.rotate(rnd()*5+elapsed*(rnd()-.5)*13);
                    g.drawImage(screen,Math.floor(rnd()*230),Math.floor(rnd()*321),
                        60,64,-u*.043,-u*.051,u*(.05+rnd()*.096),u*(.09+rnd()*.114));
                    g.restore();
                }
            }
        }
        g.restore();
    }
}
