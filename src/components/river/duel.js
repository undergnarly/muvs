import cast from './duel.webp';
import hills from './sumi.webp';
import { clamp, ease, random } from './current';
import { beat, encounter, lead, score, windowSec } from './rhythm';
import { brush, canvasScene, cut, figure, ivory, layer, red, slash, soot, stamp } from './paper';

// Keep the planted foot level even in the crouch and overhead keyframes.
const feet=[159,452,770,1067,126,464,774,1095,143,439,765,1092,140,446,778,1099];
const poses=feet.map((x,i)=>{
    const row=i>>2, sx=Math.round((i%4)*313.5), sy=[0,320,636,942][row];
    return [sx,sy,313,[316,311,300,310][row],x,[303,616,914,1231][row],i<8?268:247];
});

function ledge(g,w,y,size) {
    const r=random(112), span=Math.min(.48*w,size*3.7);
    g.save();
    g.translate(w/2,y);
    for(let i=0;i<155;i++) {
        const x=(r()-.5)*2*span;
        const taper=1-(x/span)**2;
        const dy=r()**3*size*.166*taper;
        brush(g,x,dy,x+(r()-.5)*span*.77*taper,dy+(r()-.5)*5,
            (.7+r()*6)*taper,soot,.24+.63*r());
    }
    brush(g,-span,0,span,0,3.7,soot);
    brush(g,span,1,-span*.95,2,1.7,soot);
    for(const side of [-1,1]){
        for(let i=0;i<44;i++){
            const x=span*side*(.69+.3*r());
            brush(g,x,1,x+side*(r()-.29)*19,-size*r()**3*.25,.4+r()*1.8,soot,.64*r());
        }
    }
    g.restore();
}
function drops(g,x,y,side,size,age) {
    const rand=random(17);
    g.save();
    g.globalAlpha*=1-ease(.12,.53,age);
    for(let i=0;i<29;i++) {
        const v=rand()*1.34+.2, u=rand()-.83;
        const px=x+side*size*age*v*1.6, py=y+size*(age*u*2+age*age);
        brush(g,px,py,px+side*size*(.008+rand()*.094),py+u*7,
            size*(.011+rand()*.03),i%5?red:soot);
    }
    g.restore();
}
function stage({canvas,sprites,back,sun,ru,transport}) {
    const game=encounter(transport.audioTime());
    const mountain=cut(back,Math.ceil(back.width/2),0,Math.floor(back.width/2),Math.floor(back.height/2));
    let size,floor,reach;
    function resize(w,h) {
        size=Math.min(w*.211,h*.195,161);
        floor=h*(w>h?.65:.608);
        reach=size*.85;
        const g=layer(w*2,h*2);
        g.scale(2,2);
        g.fillStyle=ivory;
        g.fillRect(0,0,w,h);
        const rand=random(60);
        for(let i=0;i<8;i++){
            const width=Math.max(.28*h,.38*w);
            stamp(g,mountain,w*(i/7-.04),floor-h*(.1+rand()*.056),
                width*(i%2?-1:1),h*(.26+.18*rand()),.074+rand()*.064);
        }
        const mist=g.createLinearGradient(0,floor-size*1.76,0,floor+1);
        mist.addColorStop(0,'#fcf8f100');
        mist.addColorStop(.94,ivory);
        g.fillStyle=mist;
        g.fillRect(0,0,w,h);
        ledge(g,w,floor,size);
        return g.canvas;
    }
    function strike(side) {
        game.strike(transport.audioTime(),side);
    }
    function draw({g,w,h,t,elapsed,bass,notes,still}) {
        game.advance(t);
        const cx=w/2, cue=game.next, remaining=cue?cue.tick*beat-t:Infinity;
        const action=game.action, age=action?t-action.at:Infinity;
        const tick=Math.floor(t*8);
        const pulse=still?0:Math.exp(-7*(t/beat%1));
        const radius=Math.min(.13*w,.105*h)*(1+.036*bass+.014*pulse);
        g.globalCompositeOperation='multiply';
        stamp(g,sun,cx,h*.276,radius*2,radius*2,.94);
        g.globalCompositeOperation='source-over';

        // Sumi dust drifts horizontally. Animation cels hold for 125 ms
        // but both the approaching feet and input use unrounded audio time.
        if(!still)for(let i=0;i<23;i++){
            const x=((i*.339+t*.035)%1)*w;
            const y=h*(.35+.16*Math.sin(i*31.42+i*1.1+t*.28));
            brush(g,x,y,x+2+i%6,y+Math.sin(t+i)*3,1+notes,i%4?soot:red,.31);
        }
        const mark=cue && remaining<lead;
        const side=age<.34?action.side:cue?.side??1;
        if(mark) {
            const x=cx+cue.side*reach;
            const close=remaining<=windowSec;
            const dist=clamp(remaining/lead);
            const strength=1-dist*.75;
            const dx=size*(.21+dist*.32);
            brush(g,x-dx,floor+4,x+dx,floor+3,close?9:4,red,strength);
            brush(g,x-dx*.8,floor+6,x+dx*.5,floor+7,2,red,strength);
            if(close) {
                const length=size*.18;
                brush(g,x-length,floor-size*1.13,x+length,floor-size*1.15,6,red);
            }
        }
        for(let i=Math.min(score.length-1,game.index+3);i>=game.index;i--){
            const n=score[i], left=n.tick*beat-t;
            if(left>lead)continue;
            const u=clamp(left/lead);
            const x=cx+n.side*(reach+(w*.53-reach)*u);
            const frame=left<.018?13:left<.29?12:8+(tick+i)%4;
            g.save();
            g.globalAlpha=(1-ease(.8,1,u))*(i===game.index?1:.67);
            figure(g,sprites,poses[frame],x,floor,size*.93,-n.side);
            g.restore();
        }
        if(age<.56 && (action.hit||action.miss)){
            const x=cx+action.side*reach;
            g.save();
            g.globalAlpha=1-ease(.18,.55,age);
            const pose=action.hit?(age<.145?14:15):13;
            figure(g,sprites,poses[pose],x+action.side*size*age*(action.hit?1.38:.28),
                floor,size*.93,-action.side);
            g.restore();
            if(action.hit) drops(g,x,floor-size*.56,action.side,size,age);
        }
        const ready=remaining<.63;
        let pose=ready?(remaining<.16?[2,6,4][game.index%3]:1):0;
        if(age<.32)pose=age<.157?action.pose:action.miss?1:6;
        const dx=age<.32?(action.miss?-.11:.11)*side*size*(1-age/.32):0;
        figure(g,sprites,poses[pose],cx+dx,floor,size,side);
        if(age<.285 && !action.miss) {
            slash(g,cx,floor-size*(action.pose===4?.26:.6),size,side,age,
                action.pose===3?.28:action.pose===4?.03:-.47,action.perfect);
        }
        if(age<.32 && action.miss) {
            brush(g,cx-size*.3,floor-size*.28,cx+size*.34,floor-size*.8,3,red,1-age/.32);
        }

        const y=floor+Math.min(h*.113,83);
        g.textAlign='center';
        g.fillStyle=soot;
        if(!cue && game.hits+game.missed) {
            g.font='500 17px Urbanist, sans-serif';
            g.fillText(ru?`Попадания  ${game.hits} / ${game.hits+game.missed}`:
                `Hits  ${game.hits} / ${game.hits+game.missed}`,cx,y);
        }else if(game.combo>0){
            g.font='italic 28px Georgia, serif';
            g.fillText('× '+game.combo,cx,y);
            if(age<.49 && action.perfect) {
                g.globalAlpha=1-ease(.28,.49,age);
                g.font='600 12px Urbanist, sans-serif';
                g.fillStyle=red;
                g.fillText(ru?'В бит':'On beat',cx,y+19);
            }
        }else if(elapsed<9 || (game.hits===0 && elapsed<21)){
            g.font='500 14px Urbanist, sans-serif';
            g.fillText(ru?'Бей в такт со стороны врага':'Tap the enemy’s side on the beat',cx,y,Math.min(.9*w,360));
        }
        canvas.dataset.hits=String(game.hits);
    }
    return {resize,strike,draw};
}
export const prepare=url=>canvasScene(url,cast,hills,stage);
