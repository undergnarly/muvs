import { ease, random } from './current';
import { stamp } from './paper';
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

export function ground(g,{w,h,x,u,line,zone},art){
    for(const deck of decks){
        const {kind,height,start,end}=deck;
        const left=x(start),right=x(end);
        if(!visible(left-u,right+u,w))continue;
        const y=line-height*u,d=line-y;
        if(kind==='roof' && end-start<2.3){
            lookout(g,art,left,right,y,d,u);
        }else if(kind==='roof'){
            const index=Math.round(start)%3;
            const {image,ridge}=art.roofs[index];
            const h=(d+.045*u)*image.height/(image.height-ridge);
            const overhang=Math.min(.29*u,(right-left)*.2);
            span(g,image,left-overhang,right+overhang,y-h*ridge/image.height,h,w,149,deck,x,3.25);
        }else if(kind==='ridge'){
            const lip=Math.min(u*.355,d);
            const edge=Math.min((right-left)*.25,lip*.75);
            const bottom=line+(h-line)*.29;
            const soil=g.createLinearGradient(0,y,0,bottom);
            soil.addColorStop(0,'#131b15');
            soil.addColorStop(.45,'#41473c');
            soil.addColorStop(1,'#939c85');
            g.save();
            g.beginPath();
            g.moveTo(left+edge*.5,y+lip*.24);g.lineTo(right-edge*.5,y+lip*.24);
            g.lineTo(right-edge*1.25,y+lip*.89);
            g.lineTo(right+edge*2,bottom);g.lineTo(left-edge*2,bottom);
            g.lineTo(left+edge,y+lip);g.closePath();
            g.fillStyle=soil;
            g.fill();
            g.clip();
            g.globalAlpha=.72;
            g.drawImage(art.bank,left-edge,y-lip*.26,right-left+edge*2,bottom-y+lip*.26);
            g.restore();
            span(g,art.bank,left,right,y-lip*.22,lip*1.24,w,91,deck,x,3.4);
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
        if(zone.land && kind!=='ridge'){
            const foot=(h-line)*.29;
            stamp(g,art.bank,(left+right)*.5,line+foot*.31,right-left+u*.48,foot,zone.land*.88);
        }
    }
    for(const item of hurdles){
        const cx=x(item.tick);
        if(!visible(cx-u,cx+u,w))continue;
        const h=u*item.height;
        stamp(g,art[item.move],cx,line-item.from.height*u-h*.47,
            h*(item.move==='vault'?1.38:2.1),h*1.09);
    }
}

export function gallery(g,{w,x,u,line},art){
    for(const deck of decks){
        if(deck.kind!=='hall')continue;
        const a=x(deck.start-.6),b=x(deck.end+.52);
        if(!visible(a,b,w))continue;
        const y=line-u*deck.height;
        const h=u*3.14;
        span(g,art.hall,a-u*.5,b+u*.5,y-h*.845,h,w,87,deck,x,7.6);
    }
}

export function screens(g,{w,x,u,line,tick,still},game,art){
    for(const j of jumps){
        if(j.screen===null)continue;
        const left=x(j.screen),elapsed=tick-j.screen+.18;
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
                stamp(g,art.ink[7],left+elapsed*u,y-u,2.25*u,1.93*u,hit?.64:.21);
                for(let i=0;i<(hit?28:10);i++){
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
