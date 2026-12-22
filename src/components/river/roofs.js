import { ease, random } from './current';
import { brush, ivory, red, soot } from './paper';
import { decks, hurdles, jumps } from './trail';

const beam='#30272a', charcoal='#4a4040', lacquer='#952d24';
const rect=(g,c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
const visible=(left,right,width)=>left<width && right>0;

function bank(g,width,depth,seed,min,max){
    const rnd=random(seed+173);
    // Vermilion pigment pools at the undercut edges of the shore.
    const wash=g.createLinearGradient(0,0,0,depth);
    wash.addColorStop(0,'#a12d24');wash.addColorStop(.32,'#d43d2a');wash.addColorStop(1,'#ba3026');
    g.beginPath();g.moveTo(0,0);g.lineTo(width,0);
    for(let j=1;j<=6;j++)g.lineTo(width-j*4+rnd()*8,j*depth/6);
    g.lineTo(24,depth);
    for(let j=5;j>=0;j--)g.lineTo(j*4-rnd()*6,j*depth/6);
    g.closePath();
    g.fillStyle=wash;g.fill();
    for(let x=Math.max(3,min);x<Math.min(width-4,max);x+=6){
        const rnd=random(seed+x*7831);
        const h=rnd()**3*11;
        brush(g,x,2,x-6*rnd(),-h,1.8,soot,.83);
        brush(g,x-1,3,x+4,-h*.65,2,red);
        if(x>25 && x<width-25){
            const y=rnd()*depth;
            brush(g,x-3,y,x+8*rnd(),y-rnd()*7,1.7,rnd()<.6?soot:ivory,.19);
        }
    }
    brush(g,-4,0,width+5,0,3,soot);
}
function pier(g,width,depth,hall){
    const n=Math.max(1,Math.round(width/(hall?135:94)));
    for(let i=0;i<=n;i++){
        const x=14+(width-28)*i/n;
        rect(g,soot,x-5,4,10,depth);
        if(hall){
            rect(g,lacquer,x-7,10,14,4);
            rect(g,beam,x-9,depth-13,18,15);
            brush(g,x,53,x+Math.min(40,width-x),4,11,beam);
            brush(g,x,53,x-Math.min(40,x),4,11,beam);
        }
        rect(g,hall?lacquer:charcoal,x-3,5,3,depth);
        rect(g,beam,x-7,0,14,12);
        if(i<n){
            const d=(width-28)/n;
            brush(g,x,depth,x+d,7,8,beam);
            brush(g,x,6,x+d,depth,6,beam);
        }
    }
    rect(g,soot,0,-1,width,7);
    rect(g,hall?lacquer:charcoal,0,3,width,2);
    brush(g,-4,-1,width+4,-1,1.7,soot);
    for(let i=0;i<width;i+=19)rect(g,'#f7d8b073',i,0,1.3,3);
}

function roof(g,width,depth,seed){
    // Window lights, exposed rafters and a lifted ceramic tile lip.
    const left=Math.min(25,width*.2),span=width-left*2;
    rect(g,beam,left,19,span,depth);
    const n=Math.max(1,Math.round(span/48)),d=span/n;
    for(let i=0;i<n;i++){
        const x=left+i*d;
        rect(g,lacquer,x+2,28,3,depth);
        rect(g,'#af8c79',x+9,39,d-13,34);
        for(let j=1;j<=3;j++)rect(g,beam,x+8+(d-12)*j/4,38,2.3,36);
        rect(g,beam,x+6,51,d-10,2);
        rect(g,beam,x+6,64,d-10,1.6);
    }
    // The lower storey falls into shadow, with a sliver of light on
    // the timber balcony and a second, upturned eave over the river.
    const rnd=random(seed*100);
    const shade=g.createLinearGradient(0,86,0,depth);
    shade.addColorStop(0,'#171418');shade.addColorStop(1,'#544547');
    rect(g,shade,left,87,span,depth-86);
    for(let i=0;i<n;i++){
        const x=left+i*d;
        rect(g,soot,x,90,6,depth-90);
        rect(g,lacquer,x+2,93,1.8,depth-93);
        if(rnd()<.4 || d<22)continue;
        rect(g,'#9e726158',x+10,103,d-14,depth-109);
        for(let j=1;j<4;j++)rect(g,beam,x+10+(d-14)*j/4,103,2,depth-107);
    }
    if(seed%3!==0){
        for(let x=left;x<width-left;x+=14)rect(g,soot,x,75,2,10);
        rect(g,beam,left-5,75,span+10,2);
        rect(g,soot,left-9,88,span+18,7);
        brush(g,width*.5,90,1,82,10,soot);
        brush(g,width*.5,90,width-1,82,10,soot);
        brush(g,width*.5,86,5,81,1.7,'#bd9585');
        brush(g,width*.5,86,width-5,81,1.7,'#bd9585');
    }
    rect(g,soot,left-6,25,span+12,7);
    rect(g,soot,left-6,82,span+12,6);
    rect(g,lacquer,left-6,84,span+12,2);
    g.beginPath();
    g.moveTo(-10,-5);g.quadraticCurveTo(0,1,26,0);
    g.lineTo(width-26,0);g.quadraticCurveTo(width,1,width+10,-5);
    g.quadraticCurveTo(width-12,12,width+16,15);
    g.quadraticCurveTo(width,29,width-36,29);
    g.lineTo(36,29);g.quadraticCurveTo(0,29,-16,15);
    g.quadraticCurveTo(12,12,-10,-5);
    g.fillStyle=soot;g.fill();
    for(let i=4;i<width-2;i+=7){
        const lift=Math.max(0,1-Math.min(width-i,i)/32)**2;
        const x=i+Math.sign(i-width/2)*10*lift;
        brush(g,i,2-lift*3,x,22-lift*6,4,'#887b75',.65);
        rect(g,charcoal,x,23-lift*5,3,2.7);
    }
    brush(g,-4,-2,width+4,-2,3.7,soot);
    brush(g,0,1,width,1,1.8,'#b3a28c',.85);
    for(const edge of [0,width]){
        const out=edge===0?-1:1;
        brush(g,edge-8*out,4,edge+12*out,-11,5,soot);
        brush(g,edge-14*out,25,edge+19*out,12,5,soot);
    }
}

export function ground(g,{w,x,u,line}){
    for(const {kind,height,start,end} of decks){
        const left=x(start),right=x(end);
        if(!visible(left-20,right+20,w))continue;
        const depth=height*100;
        g.save();
        g.translate(left,line-height*u);
        g.scale(u/100,u/100);
        const width=(right-left)*100/u;
        if(kind==='roof')roof(g,width,depth,Math.round(start));
        else if(kind==='bank')bank(g,width,depth,Math.floor(start),Math.floor(-left*100/u/6)*6-12,(w-left)*100/u+10);
        else pier(g,width,depth,kind==='hall');
        g.restore();
    }
    for(const item of hurdles){
        const left=x(item.tick);
        if(!visible(left-u,left+u,w))continue;
        g.save();
        g.translate(left,line-item.from.height*u);g.scale(u/100,u/100);
        if(item.move==='vault'){
            // A lashed wooden travelling chest.
            rect(g,beam,-25,-48,50,48);
            rect(g,'#76463a',-22,-44,44,39);
            for(let j=-40;j<0;j+=8)rect(g,beam,-23,j,46,1.5);
            for(const k of [-18,11]){
                rect(g,soot,k,-49,6,49);
                rect(g,'#d9b396',k+2,-41,1.8,2);
            }
            rect(g,soot,-27,-49,54,5);rect(g,red,-26,-34,52,4);
        }else{
            // Low stone ridge cap.
            rect(g,soot,-17,-20,34,20);
            rect(g,charcoal,-12,-16,24,9);
            rect(g,soot,-22,-6,44,6);
            brush(g,-23,-22,24,-23,12,soot);
            brush(g,-20,-21,21,-24,2,ivory,.52);
        }
        g.restore();
    }
}

// Run behind open shoji screens. The mountains remain visible between
// the posts, so the interior and exterior read as one continuous shot.
export function gallery(g,{w,x,u,line,tick,still}){
    for(const deck of decks){
        if(deck.kind!=='hall')continue;
        const a=x(deck.start-.6),b=x(deck.end+.52);
        if(!visible(a,b,w))continue;
        const y=line-u*deck.height;
        g.save();g.translate(a,y);g.scale(u/100,u/100);
        const span=(b-a)*100/u;
        rect(g,'#efc69a40',0,-273,span,273);
        const n=14,d=span/n;
        for(let i=0;i<n;i++){
            const k=i*d;
            if(!visible(a+k*u/100,a+(k+d)*u/100,w))continue;
            rect(g,'#3b2426ca',k,-270,14,270);
            rect(g,lacquer,k+2,-270,4,270);
            rect(g,beam,k-3,-250,21,12);
            rect(g,beam,k-1,-21,17,21);
            for(let j=0;j<6;j++){
                const left=k+14+j*(d-14)/6;
                rect(g,'#592726ad',left,-260,2.5,58);
                rect(g,'#8d453cbb',left,-40,3,40);
            }
            rect(g,beam,k,-220,d,3);
            rect(g,beam,k,-204,d,5);
            rect(g,'#7c4038',k,-40,d,5);
            if(i%2)continue;
            g.save();
            g.translate(k+d*.5,-210);
            g.rotate(still?0:.06*Math.sin(tick*.57+i));
            rect(g,soot,0,0,1.6,35);
            rect(g,soot,-7,32,14,36);
            g.fillStyle=red;
            g.beginPath();g.ellipse(0,50,14,16,0,0,2*Math.PI);g.fill();
            for(let j=0;j<5;j++)brush(g,-12,42+4*j,12,42+4*j,2,'#75211b');
            brush(g,0,66,-1,84,3,red);
            g.restore();
        }
        rect(g,soot,0,-298,span,46);
        rect(g,red,0,-260,span,4);
        rect(g,beam,0,-247,span,7);
        g.restore();
    }
}

export function screens(g,{w,x,u,line,tick,still},game){
    for(const j of jumps){
        if(j.screen===null)continue;
        const left=x(j.screen),elapsed=tick-j.screen+.14;
        if(!visible(left-u*3,left+u*3,w))continue;
        const hit=[game.action,game.previous].some(a=>a?.tick===j.tick && a.hit);
        g.save();
        g.translate(left,line-u*1.46);g.scale(u/100,u/100);
        const fracture=elapsed<0?0:ease(0,.125,elapsed);
        // A narrow paper panel across the passage. Keep the lintel and
        // torn fringe fixed as the fragments travel ahead of the runner.
        const top=-264,h=246-185*fracture;
        rect(g,beam,-19,top,38,h);
        rect(g,'#f4e4cd',-15,top,30,h-4);
        for(let k=top+6;k<top+h;k+=18)rect(g,'#735d52',-15,k,30,2.2);
        rect(g,beam,-1,top,2,h);
        rect(g,beam,-19,-18,38,18);
        if(elapsed>=0 && elapsed<1.65 && !still){
            const rnd=random(j.tick);
            g.globalAlpha=1-ease(.55,1.6,elapsed);
            for(let i=0;i<(hit?34:12);i++){
                const dx=(rnd()-.13)*(hit?244:119)*elapsed;
                const dy=-12-rnd()*177+(48-rnd()*120)*elapsed+67*elapsed*elapsed;
                g.save();
                g.translate(dx,dy);g.rotate(rnd()*5+elapsed*(rnd()-.5)*14);
                g.scale(.4+rnd(),.45+rnd());
                g.fillStyle=i%6===0?soot:i%5===0?red:'#fff9e7';
                g.strokeStyle='#746053ab';g.lineWidth=.8;
                g.beginPath();g.moveTo(-6,-8);g.lineTo(7,-10);g.lineTo(4,5);g.lineTo(-3,10);
                g.closePath();g.fill();g.stroke();g.restore();
            }
        }
        g.restore();
    }
}
