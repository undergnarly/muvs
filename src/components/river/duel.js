import cast from './duel.webp';
import hills from './sumi.webp';
import walkUrl from './approach.webp';
import { ranking } from './ranking';
import { clamp, ease, random } from './current';
import { beat, drop, encounter, finale, lensTarget, levelFor, promotes } from './rhythm';
import { impactFrame } from './impact';
import { brush, canvasScene, cut, errorEdges, figure, ivory, layer, red, slash, soot, stamp } from './paper';
import { honing } from './honing';
import { forge } from './forge';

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
function stage({canvas,sprites,back,sun,ru,transport,walk}) {
    const game=encounter(transport.audioTime());
    const preparation=honing(),panel=forge(),damage=errorEdges();
    const hud=ranking(canvas,game,ru,'duel',transport.tracks);
    const mountain=cut(back,Math.ceil(back.width/2),0,Math.floor(back.width/2),Math.floor(back.height/2));
    // Keep the soles planted across the four different walking poses.
    const stride=cut(walk,0,0,752,752);
    const steps=[192,561,196,563].map((x,i)=>[
        i%2*376,(i>>1)*376,376,376,x,i<2?338:714,321
    ]);
    let size,floor,reach,ridge,ground,lens=1;
    function resize(w,h) {
        size=Math.min(w*.211,h*.195,161);
        floor=h*(w>h?.65:.608);
        reach=size*.85;
        const resolution=Math.min(1.75,Math.sqrt(1400000/(w*h)));
        const g=layer(Math.ceil(w*1.3*resolution),Math.ceil(h*resolution));
        g.scale(resolution,resolution);
        g.translate(w*.15,0);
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
        g.fillRect(-.15*w,0,w*1.3,h);
        ridge=g.canvas;
        const fg=layer(w*resolution,Math.ceil(size*.6*resolution));
        fg.scale(resolution,resolution);
        ledge(fg,w,.3*size,size);
        ground=fg.canvas;
    }
    function approach(g,cx,t,zoom,span) {
        const step=Math.min(t/beat,60);
        const x=cx-size*.8*(1-step/60)/zoom;
        // The camera tracks the walk. Grass and flecks underfoot slide past
        // at roughly one outstretched leg length per quarter note.
        const rand=random(125);
        for(let i=0;i<75;i++) {
            const d=i*.288-step*.287-5;
            const length=.02+rand()*.127;
            const px=cx+d*size;
            const alpha=(1-ease(57,60,step))*(1-ease(.87,1,Math.abs(d)*size/(span*.94)));
            if(!alpha)continue;
            brush(g,px,floor,px+size*.049,floor-size*length,1.4,soot,alpha*.67);
            brush(g,px,floor,px-size*.044,floor-size*length*.64,1.2,soot,alpha*.54);
        }
        const lift=.018*Math.sin(step*Math.PI/2)**2;
        figure(g,stride,steps[Math.floor(step+.5)%4],x,floor-lift*size,size,1);
    }
    function camera(g,cx,scale) {
        g.translate(cx,floor);
        g.scale(scale,scale);
        g.translate(-cx,-floor);
    }
    let learned=false;
    function attack(side,second) {
        const now=transport.audioTime(), cue=game.next, previous=game.action;
        if(now<drop){
            if(!second)preparation.tap(now);
            return false;
        }
        const hit=second?game.follow(now,side):game.strike(now,side);
        const action=game.action;
        if(action && action!==previous && !action.miss){
            transport.foley.fire('duel',hit?cue.tick*beat:now,action);
        }
        return hit && (second || action.pair);
    }
    const strike=side=>attack(side,false);
    const follow=side=>attack(side,true);
    function draw({g,w,h,t,dt,bass,notes,still}) {
        game.advance(t);
        hud.update(t);
        const cx=w/2, cue=game.next, remaining=cue?cue.tick*beat-t:Infinity;
        const action=game.action, elapsed=action?t-action.at:Infinity;
        const tier=levelFor(game.paceHits);
        const impact=action?.promoted?impactFrame(elapsed,still):null;
        const focus=impact?impact.weight*ease(0,.2,finale-t):0, age=impact?.age??elapsed;
        if(action?.hit && action.follow)learned=true;
        const tick=Math.floor(t*8);
        const pulse=still?0:Math.exp(-7*(t/beat%1));
        const intro=t<drop;
        preparation.advance(t);
        const outro=t>=finale;
        const target=lensTarget(game.combo);
        lens=intro||still?1:lens+(target-lens)*(1-Math.exp(-dt*(target<lens?4.8:10)));
        const push=1.04*ease(0,drop*.72,t)*(1-ease(drop-4,drop,t));
        const base=still?1:(.44+.56*ease(0,drop,t)+push)*lens*(1-.56*ease(finale,finale+1.6,t));
        // Keep the horizon distant while the camera closes on the contact.
        // Peak at 3× the opening fight framing. Stacking another 3× on
        // the streak lens would crop the opponent on portrait screens.
        const zoom=base+(3-base)*focus;
        const distance=base-1+.47*focus;
        g.save();
        camera(g,cx,1+.22*distance);
        g.drawImage(ridge,-.15*w,0,1.3*w,h);
        g.restore();
        const radius=Math.min(.13*w,.105*h)*(1+.036*bass+.014*pulse)*(1+.09*distance);
        g.globalCompositeOperation='multiply';
        stamp(g,sun,cx,h*(.276-.021*distance),radius*2,radius*2,.94);
        g.globalCompositeOperation='source-over';

        // Sumi dust drifts horizontally. Animation cels hold for 125 ms
        // but both the approaching feet and input use unrounded audio time.
        if(!still)for(let i=0;i<23;i++){
            const x=((i*.339+t*.035)%1)*w;
            const y=h*(.35+.16*Math.sin(i*31.42+i*1.1+t*.28));
            brush(g,x,y,x+2+i%6,y+Math.sin(t+i)*3,1+notes,i%4?soot:red,.31);
        }
        g.save();
        if(focus){
            const contact=action.side*size*(.54+.54*age);
            const lift=Math.max(0,.134*h+size*zoom-floor);
            g.translate(-contact*zoom*focus,lift);
        }
        if(intro && w<=h)g.translate(0,-h*.052*(1-ease(drop-.8,drop,t)));
        camera(g,cx,zoom);
        const span=cx*(1+1.6*(1-ease(0,drop,t)));
        g.drawImage(ground,cx-span,floor-size*.3,span*2,size*.6);
        if(intro||outro) {
            if(!still && t<60*beat)approach(g,cx,t,zoom,span);
            else figure(g,sprites,poses[0],cx,floor,size,1);
            g.restore();
            if(intro){
                panel(g,w,h,t,preparation,ru,still);
                damage(g,w,h,t,preparation.missed,still);
                if(canvas.dataset.sharpened!==String(preparation.hits))
                    canvas.dataset.sharpened=String(preparation.hits);
            }
            return;
        }
        const mark=cue && remaining<=cue.lead;
        const recovery=!impact && cue?.level>=2 ? .18 : .32;
        const side=(age<recovery || focus>0)?action.side:cue?.side??1;
        if(mark) {
            const x=cx+cue.side*reach;
            const close=remaining<=cue.window;
            const dist=clamp(remaining/cue.lead);
            const strength=1-dist*.75;
            const dx=size*(.21+dist*.32);
            brush(g,x-dx,floor+4,x+dx,floor+3,close?9:4,red,strength);
            brush(g,x-dx*.8,floor+6,x+dx*.5,floor+7,2,red,strength);
            if(close) {
                const length=size*.18;
                brush(g,x-length,floor-size*1.13,x+length,floor-size*1.15,6,red);
            }
        }
        let incomingPair;
        for(let i=Math.min(game.notes.length-1,game.index+6);i>=game.index;i--){
            const n=game.notes[i], left=n.tick*beat-t;
            if(left>n.lead)continue;
            if(n.pair && !promotes(game.paceHits+i-game.index))incomingPair=n;
            const u=clamp(left/n.lead);
            const x=cx+n.side*(reach+(w*.53/zoom-reach)*u);
            const frame=left<.018?13:left<Math.min(.29,n.lead*.21)?12:8+(tick+i)%4;
            g.save();
            const depth=i-game.index;
            const ink=depth===0 ? 1 : n.follow && depth===1 ? .72 : .47/(1+.64*(depth-1));
            g.globalAlpha=(1-ease(.8,1,u))*ink;
            figure(g,sprites,poses[frame],x,floor,size*.93,-n.side);
            g.restore();
        }
        if(incomingPair){
            // Preview the first-to-second direction while the pair is still
            // approaching. The cue darkens when that pair takes the lead.
            const left=incomingPair.tick*beat-t;
            const dir=incomingPair.side, y=floor-size*1.32;
            const start=cx+dir*reach*.53, end=cx-dir*reach*.53;
            const ink=cue===incomingPair ? 1 : .52*(1-ease(.58,.83,left));
            brush(g,start,y,end,y-1,5,red,ink);
            brush(g,start,y-4,start+1,y+4,7,red,ink);
            for(const sign of [-1,1])
                brush(g,end+dir*size*.17,y+sign*size*.095,end-dir*2,y-1,6,red,ink);
        }
        if(age<.56 && (action.hit||action.miss)){
            const x=cx+action.side*reach;
            g.save();
            g.globalAlpha=1-ease(.11,recovery+.18,age);
            const pose=action.hit?(age<.145?14:15):13;
            figure(g,sprites,poses[pose],x+action.side*size*age*(action.hit?1.38:.28),
                floor,size*.93,-action.side);
            g.restore();
            if(action.hit) drops(g,x,floor-size*.56,action.side,size,age);
        }
        const ready=remaining<.63;
        let pose=ready?(remaining<.16?[2,6,4][game.index%3]:1):0;
        if(age<recovery)pose=age<recovery*.55?action.pose:action.miss?1:6;
        const dx=age<recovery?(action.miss?-.11:.11)*side*size*(1-age/recovery):0;
        figure(g,sprites,poses[pose],cx+dx,floor,size,side);
        if(age<.285 && !action.miss) {
            if(action.follow && action.hit)
                slash(g,cx,floor-size*.51,size,-action.side,age+.06,.32,true);
            slash(g,cx,floor-size*(action.pose===4?.26:.6),size,action.side,age,
                action.pose===3?.28:action.pose===4?.03:-.47,action.perfect);
        }
        if(age<.32 && action.miss) {
            brush(g,cx-size*.3,floor-size*.28,cx+size*.34,floor-size*.8,3,red,1-age/.32);
        }

        g.restore();
        // On landscape screens the enlarged ledge crosses the combo line.
        // Fade the caption out and bring it back with the wider framing.
        const caption=w>h?1-ease(.12,.64,focus):1;
        g.globalAlpha=caption;
        const y=floor+Math.min(h*.108,83);
        g.textAlign='center';
        g.fillStyle=soot;
        if(!cue && game.hits+game.missed) {
            g.font='500 17px system-ui, sans-serif';
            g.fillText(ru?`Попадания  ${game.hits} / ${game.hits+game.missed}`:
                `Hits  ${game.hits} / ${game.hits+game.missed}`,cx,y);
        }else if(game.combo>0){
            g.font='600 26px system-ui, sans-serif';
            g.fillText('× '+game.combo,cx,y);
        }else if(t-drop<9 || (game.hits===0 && t-drop<21)){
            g.font='500 14px system-ui, sans-serif';
            g.fillText(ru?'Бей в такт со стороны врага':'Tap the enemy’s side on the beat',cx,y,Math.min(.9*w,360));
        }
        const boost=impact?elapsed-(still?0:beat):Infinity;
        const perfect=!impact && age<.49 && action.perfect && game.combo;
        const showPair=!learned && incomingPair;
        const showBoost=boost>=0 && boost<1.4;
        if(showPair || showBoost || perfect) {
            g.font='600 12px system-ui, sans-serif';
            g.fillStyle=red;
            let text;
            if(showPair){
                text=ru?'Двойной удар · свайп по стрелке':'Double strike · swipe along the arrow';
            }else if(showBoost){
                text=(ru?'Темп ↑  ':'Pace ↑  ')+(tier+1)+' / 6';
                g.globalAlpha*=1-ease(1.05,1.4,boost);
            }else{
                text=ru?'В бит':'On beat';
                g.globalAlpha=1-ease(.28,.49,age);
            }
            g.fillText(text,cx,y+19,Math.min(.92*w,320));
        }
        damage(g,w,h,t,action && !action.hit?action.at:null,still);
        if(canvas.dataset.tier!==String(tier+1))canvas.dataset.tier=String(tier+1);
        if(canvas.dataset.hits!==String(game.hits))canvas.dataset.hits=String(game.hits);
        if(canvas.dataset.combo!==String(game.combo))canvas.dataset.combo=String(game.combo);
    }
    return {resize,strike,follow,draw,dispose:hud.dispose};
}
export async function prepare(url) {
    const walk=new Image();
    walk.src=walkUrl;
    const [scene]=await Promise.all([
        canvasScene(url,cast,hills,options=>stage({...options,walk})),
        walk.decode(),
    ]);
    return scene;
}
