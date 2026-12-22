import { ease, random } from './current';
import { stamp } from './paper';
import { decks, hurdles, jumps } from './trail';

const visible=(left,right,w)=>left<w && right>0;

// Preserve the curls at the eaves. On long spans repeat only the hand-
// painted interior, using the same world positions on every frame.
function span(g,img,left,right,y,height,w,edge,period){
    const width=right-left;
    const pad=Math.min(width*.32,height*edge/img.height);
    const count=Math.max(1,Math.round((width-pad*2)/period));
    const step=(width-pad*2)/count;
    if(visible(left,left+pad,w))
        g.drawImage(img,0,0,edge,img.height,left,y,pad+.5,height);
    for(let i=0;i<count;i++){
        const x=left+pad+i*step;
        if(visible(x,x+step,w))
            g.drawImage(img,edge,0,img.width-edge*2,img.height,x,y,step+.5,height);
    }
    if(visible(right-pad,right,w))
        g.drawImage(img,img.width-edge,0,edge,img.height,right-pad,y,pad,height);
}

export function ground(g,{w,x,u,line},art){
    for(const {kind,height,start,end} of decks){
        const left=x(start),right=x(end);
        if(!visible(left-u,right+u,w))continue;
        const y=line-height*u,d=line-y;
        if(kind==='roof'){
            const index=Math.round(start)%3;
            const {image,ridge}=art.roofs[index];
            const h=(d+.045*u)*image.height/(image.height-ridge);
            const overhang=Math.min(.29*u,(right-left)*.2);
            span(g,image,left-overhang,right+overhang,y-h*ridge/image.height,h,w,149,u*2.56);
        }else if(kind==='bank'){
            span(g,art.bank,left,right,y-d*.66,d*1.81,w,91,u*2.27);
        }else if(kind==='pier'){
            span(g,art.pier,left,right,y-d*.07,d*1.16,w,89,u*2);
        }else{
            const count=Math.round((end-start)/1.95),step=(right-left)/count;
            for(let i=0;i<count;i++){
                const cx=left+step*(i+.5);
                if(visible(cx-u,cx+u,w))
                    stamp(g,art.pillar,cx,y+d*.52,u*1.66,d*1.09);
            }
            span(g,art.pier,left,right,y-u*.018,u*.24,w,86,2.2*u);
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
        span(g,art.hall,a-u*.5,b+u*.5,y-h*.845,h,w,87,u*6.8);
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
