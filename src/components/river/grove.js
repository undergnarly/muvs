import ronin from './ronin.webp';
import bamboo from './jungle.webp';
import { ease, random, steer } from './current';
import { beat } from './rhythm';
import { pulse } from './pulse';
import { route, stepPose } from './trail';
import { margins, pathArt, scenery } from './landscape';
import { brush, canvasScene, cut, figure, ivory, layer, red, slash, soot, stamp } from './paper';

const poses=[232,635,1059,224,633,1055,221,613,1048].map((x,i)=>{
    const row=Math.floor(i/3),col=i%3;
    const sx=[0,411,853][col],sy=[0,401,807][row];
    return [sx,sy,[408,439,400][col],[397,400,445][row],x,
        [366,358,362,783,779,779,1209,1207,1209][i],331];
});

// Each joint carries broken brush hairs and a narrow unpainted highlight.
// Paint these once. Near reeds and their cut sections share the same wash.
function culm(seed) {
    const g=layer(74,1800),r=random(seed);
    const ink=g.createLinearGradient(8,0,66,0);
    ink.addColorStop(0,'#161918');
    ink.addColorStop(.21,'#30342f');
    ink.addColorStop(.72,'#585c56');
    ink.addColorStop(.94,'#343933');
    ink.addColorStop(1,'#131617');
    const joints=7+seed%4;
    for(let i=0;i<joints;i++){
        const y=i*1800/joints,b=(i+1)*1800/joints;
        const left=8+r()*6,right=66-r()*4;
        g.fillStyle=ink;
        g.beginPath();
        g.moveTo(left,y);
        g.quadraticCurveTo(left+5,(y+b)/2,left-2,b);
        g.lineTo(right,b);
        g.quadraticCurveTo(right-4,(y+b)/2,right+1,y);
        g.fill();
        for(let j=0;j<93;j++) {
            const x=left+r()*(right-left);
            brush(g,x,y+r()*54,x+(r()-.5)*3,b-r()*23,r()*4,j%4?soot:ivory,r()*.32);
        }
        brush(g,1,y+6,74,y+2,15,soot);
        brush(g,4,y+10,72,y+6,4,ivory,.78);
        brush(g,6,y+3,0,y-15,4,soot);
    }
    return g.canvas;
}

function grove({canvas,sprites,back,sun,transport,ru}) {
    const art=pathArt(back);
    const leaves=cut(back,628,640,624,610);
    const stems=[culm(23),culm(84),culm(38)];
    const r=random(391);
    const wall=Array.from({length:178},(_,i)=>({
        depth:14.112*i/178, side:i%2?1:-1, x:1.03+r()**2.13*4.27,
        lean:(r()-.5)*.19, width:.074+r()*.129, seed:i%3,
        branch:r()>.25, height:.61+r()*2.16,
    }));
    let target=0,pan=0,gesture=-1,dir=1;
    const rhythm=pulse(canvas,transport,'grove',ru,(side,t,hit)=>{
        gesture=t;
        dir=hit?(Math.round(t/beat/8)%2?1:-1):side;
    });
    function resize(w,h) {
        const g=layer(w*1.5,h*1.5);
        g.scale(1.5,1.5);
        g.fillStyle=ivory;
        g.fillRect(0,0,w,h);
        const rand=random(310);
        for(let i=0;i<156;i++){
            const x=rand()*w;
            const gap=Math.abs(x/w-.5);
            const y=h*(.42+rand()*.12);
            const opacity=(.042+rand()*.17)*ease(.015,.3,gap);
            stamp(g,stems[i%3],x,y-.37*h,2+rand()*9,h*.75,opacity,(rand()-.5)*.18);
        }
        for(let i=0;i<300;i++){
            const x=rand()*w,y=(.43+rand()*.59)*h;
            const dist=Math.abs(x-w*.5);
            if(dist<(y-h*.4)*.33)continue;
            brush(g,x,y,x+(x-w*.5)*.12,y+(y-h*.4)*.17,rand()*6,soot,.085*rand());
        }
        return g.canvas;
    }
    function draw({g,w,h,t,dt,elapsed,bass,notes,still}) {
        const cut=rhythm.update(t,still);
        pan+=(target-pan)*(1-Math.exp(-dt*2.4));
        const stride=t/beat;
        const travel=still?0:stride*.082;
        const near=route(stride), far=route(stride+6);
        const unit=Math.min(h*.187,w*.403);
        const bob=still?0:Math.cos(Math.PI*stride)*unit*.008;
        const horizon=h*.405+bob, ground=h*.69;
        const cx=w*.5,hero=cx+pan*unit*.55+(still?0:unit*.022*Math.sin(stride*Math.PI*.5));
        const view={g,w,h,sun,travel,notes,bass,unit,cx,pan,horizon,ground};
        scenery(view,art,far,near);
        margins(view,art,near,false);
        const away=still?0:Math.sin(.55*travel)*.25;
        const plants=[];
        if(near.bamboo>0)for(const item of wall) {
            const depth=.31+((item.depth-travel)%14.112+14.112)%14.112;
            const zoom=unit/depth;
            const x=cx+(item.side*item.x+Math.sin(depth*.57+travel*.55)*.25-away-pan*.46)*zoom;
            const y=horizon+(ground-horizon)/depth;
            if(x< -2*zoom || x>w+2*zoom) continue;
            plants.push({...item,x,y,depth,zoom});
        }
        plants.sort((a,b)=>b.depth-a.depth);
        function paintReed(o) {
            const {x,y,zoom,seed,lean,side,width,depth}=o;
            const alpha=near.bamboo*(1-ease(4,14,depth))*(1-.8*ease(.85,5.7,depth));
            const height=zoom*5.45;
            // Extend distant trunks into the canopy, retaining the joint spacing.
            const sections=Math.ceil((y+h*.18)/height);
            g.save();
            g.translate(x,y);
            g.rotate(lean-.033*side+.006*Math.sin(seed*31+travel*.6));
            for(let j=0;j<sections;j++)
                stamp(g,stems[seed],0,-height*(.5+j),zoom*width,height+1,alpha);
            if(o.branch){
                stamp(g,leaves,-side*zoom*.394,-zoom*o.height,-side*zoom*1.24,zoom*.86,
                    .93*alpha,-side*(.15+.09*Math.sin(travel*.35+seed)));
            }
            brush(g,-zoom*.18,-1,zoom*.28,1,zoom*.052,soot,alpha*.33);
            stamp(g,leaves,side*zoom*.096,-zoom*.079,side*zoom*.59,zoom*.317,alpha*.78,-side*.28);
            if(o.branch)
                stamp(g,leaves,-side*.27*zoom,-2.5*zoom,-side*zoom*1.47,zoom*1.14,alpha,-side*.64);
            g.restore();
        }
        for(const p of plants)if(p.depth>1)paintReed(p);

        // Cut on alternating sides every two bars. The culm pivots about its
        // stump and falls outward, leaving the short end on the path.
        const swing=still?0:Math.floor((stride+4)/8);
        const since=(stride-swing*8)*beat;
        let attackSide=swing%2?1:-1;
        let phase=since;
        const manual=gesture>=0 && t-gesture>=0 && t-gesture<.37;
        if(manual){
            phase=t-gesture;
            attackSide=dir;
        }
        function stalk(i) {
            const delta=stride-8*i, side=i%2?1:-1;
            const z=1-delta*.082;
            const weight=route(8*i).bamboo*near.bamboo;
            if(z<.28||z>7.2||weight<.005)return;
            const scale=unit/z;
            const x=cx+side*.438*scale+pan*.55*unit;
            const y=horizon+(ground-horizon)/z;
            const a=weight*(1-ease(1.4,6.1,z))*ease(.28,.52,z);
            const cutY=y-scale*.555;
            const width=.093*scale;
            const age=delta*beat;
            const falling=age>0 && !still;
            g.save();
            g.globalAlpha=a;
            g.drawImage(stems[i%3],0,1540,74,260,x-width*.5,cutY,width,y-cutY+1);
            g.translate(x,cutY);
            if(falling) {
                g.translate(side*scale*age*.32,scale*(age*age*1.54-.23*age));
                g.rotate(side*(age*.66+age*age*2.65));
                g.globalAlpha*=1-ease(.35,.91,age);
            }
            const len=Math.max(scale*4.4,cutY+10);
            g.drawImage(stems[i%3],0,0,74,1540,-width*.5,-len,width,len+1);
            stamp(g,leaves,side*.35*scale,-scale*1.15,side*scale*1.02,.64*scale,.82);
            g.restore();
            if(falling){
                brush(g,x-width*.5,cutY+1,x+width*.65,cutY-2,4,ivory);
                if(age<.55)for(let j=0;j<11;j++) {
                    const dx=Math.sin(j*41), dy=Math.cos(j*19);
                    const px=x+age*scale*dx,py=cutY+age*scale*(dy+age);
                    brush(g,px,py,px+dx*13,py+dy*7,scale*.018,soot,1-age/.56);
                }
            }
        }
        for(let i=swing+7;i>=Math.max(1,swing);i--)stalk(i);
        for(let j=0;j<16;j++) {
            const y=ground+Math.cos(j*15)*unit*.022;
            brush(g,hero-unit*(.18+.18*Math.sin(43*j)),y,hero+unit*(.19+.21*Math.cos(j)),y+2,
                unit*(.014+j*.0009),soot,.13);
        }
        const walk=still?0:stepPose(stride);
        const automatic=swing>0 && (near.bamboo>.36 || (near.jungle>.3 && swing%2===1));
        const cutting=!still && (manual||automatic);
        let pose=walk;
        if(cutting && phase>=-.23 && phase<.36)
            pose=phase<0?6:phase<.137?7:8;
        figure(g,sprites,poses[pose],hero,ground+bob,unit,pose>=6?attackSide:1);
        if(cutting)
            slash(g,hero,ground-unit*.55,unit*.66,attackSide,phase,-.01,cut.ripple>0);
        margins(view,art,near,true);
        if(swing>1)stalk(swing-1);
        for(const p of plants)if(p.depth<=1)paintReed(p);
        if(near.bamboo>0)for(const side of [-1,1]) {
            const sway=still?0:.024*Math.sin(elapsed*.73+side);
            stamp(g,leaves,cx+side*w*.437-pan*.07*unit,.089*h,
                -side*Math.min(w*.717,h*.74),.42*h,.96*near.bamboo,side*.46+sway);
            stamp(g,leaves,cx+side*w*.589-pan*.13*unit,h*.916,
                -side*Math.min(w*.62,h*.61),h*.41,.91*near.bamboo,side*.37-sway);
        }
        if(cutting && phase>=0 && phase<.37) {
            for(let i=0;i<11;i++){
                const x=hero+attackSide*unit*(.32+phase*(1+Math.sin(i)));
                const y=ground-unit*(.6+phase*Math.cos(i)*.83);
                brush(g,x,y,x+Math.sin(i+phase*14)*16,y+6,2+notes,i%4?soot:red,1-phase/.38);
            }
        }
        if(!still)for(let i=0;i<19;i++){
            const x=w*((i*.717+elapsed*.025)%1)+Math.sin(i+elapsed)*27;
            const y=h*((i*.42+elapsed*(.042+i*.001))%1);
            brush(g,x,y,x+Math.cos(i+elapsed*2)*15,y+6,2+notes,i%6?soot:red,.47);
        }
    }
    return {resize,draw,
        move(dx){target=steer(target,dx*1.82);},
        moving(){return Math.abs(target-pan)>.002;},
        dispose:rhythm.dispose,
    };
}
export const prepare=url=>canvasScene(url,ronin,bamboo,grove);
