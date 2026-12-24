import { clamp, dynamics, ease, random } from './current';
import { profile } from './sound';
import { skyWave } from './skyWave';
import { errorStrength } from './honing';

export const soot='#1d1b1d', red='#ba302b', ivory='#fcf8f1';

// Four edge washes, not a full-screen flash. Limit repeated feedback on
// quick pairs and discard old damage when seeking.
export function errorEdges(){
    let seen=-Infinity,at=-Infinity,previous=-Infinity;
    const ink=layer(256,256);
    for(let i=0;i<4;i++){
        const shade=ink.createLinearGradient(0,0,0,41);
        shade.addColorStop(0,'#bc150ee0');
        shade.addColorStop(.44,'#bc150e5a');
        shade.addColorStop(1,'#bc150e00');
        ink.fillStyle=shade;ink.fillRect(0,0,256,41);
        ink.translate(256,0);ink.rotate(Math.PI*.5);
    }
    return (g,w,h,t,event,still)=>{
        if(t<previous-.05 || t>previous+.8)at=-Infinity;
        previous=t;
        if(Number.isFinite(event) && event!==seen && event<=t){
            seen=event;
            if(event-at>.34)at=event;
        }
        const alpha=errorStrength(t-at);
        if(!alpha)return;
        g.save();g.globalAlpha=alpha*(still?.25:.74);
        g.drawImage(ink.canvas,0,0,w,h);
        g.restore();
    };
}
export function layer(w,h) {
    const canvas=document.createElement('canvas');
    canvas.width=w;
    canvas.height=h;
    return canvas.getContext('2d');
}
export function load(url) {
    const image=new Image();
    image.src=url;
    return image.decode().then(()=>image);
}

// The character sheets share a pure white gutter. Lift the paper
// once on load so that a blade can pass over a tree or another fighter.
// For white garments, retain paper enclosed by the brush outline.
// Flood only the gaps connected to the sheet edges. A six-pixel cell
// bridges the little breaks between individual bristle marks.
function enclosed(p,w,h){
    const cols=Math.ceil(w/6),rows=Math.ceil(h/6),map=new Uint8Array(cols*rows);
    const queue=new Uint32Array(map.length);
    for(let y=0;y<h;y+=2){
        const row=Math.floor(y/6)*cols;
        for(let x=0;x<w;x+=2)if(p[(y*w+x)*4]<174)map[row+Math.floor(x/6)]=1;
    }
    let head=0,tail=0;
    function add(i){
        if(map[i]===0){map[i]=2;queue[tail++]=i;}
    }
    for(let i=0;i<cols;i++){add(i);add(i+(rows-1)*cols);}
    for(let i=0;i<map.length;i+=cols){add(i);add(i+cols-1);}
    while(head<tail){
        const i=queue[head++];
        add(i-1);add(i+1);add(i-cols);add(i+cols);
    }
    return i=>map[Math.floor(i/w/6)*cols+Math.floor(i%w/6)]===0;
}

export function characterSheet(image,reserve=false) {
    const w=image.width,h=image.height;
    const g=layer(w,h);
    g.drawImage(image,0,0);
    const pixels=g.getImageData(0,0,w,h), p=pixels.data;
    const inside=reserve && enclosed(p,w,h);
    for(let i=0;i<p.length;i+=4) {
        if(reserve && p[i]<215){
            const value=Math.max(0,Math.round((p[i]-34)*1.12));
            p[i]=p[i+1]=p[i+2]=value;
        }
        const a=inside && p[i]>216 && inside(i/4)?1:clamp((251-p[i])/34);
        p[i+3]=255*a;
        if(a>0 && a<1)p[i]=p[i+1]=p[i+2]=255-(255-p[i])/a;
    }
    g.putImageData(pixels,0,0);
    return g.canvas;
}

export function stamp(g,img,x,y,w,h,alpha=1,angle=0) {
    g.save();
    g.translate(x,y);
    g.rotate(angle);
    g.scale(Math.sign(w)||1,1);
    g.globalAlpha*=alpha;
    g.drawImage(img,-Math.abs(w)/2,-h/2,Math.abs(w),h);
    g.restore();
}

export function cut(image,x,y,w,h) {
    const g=layer(w,h);
    g.drawImage(image,x,y,w,h,0,0,w,h);
    return characterSheet(g.canvas);
}

export function sunDisc() {
    const g=layer(384,384),rnd=random(71);
    const image=g.createImageData(384,384);
    for(let y=0;y<384;y++) {
        const dry=rnd()*.23;
        for(let x=0;x<384;x++){
            const i=(y*384+x)*4;
            const r=Math.hypot(x-192,y-192)+Math.sin(x*.27)*.6+rnd()*5;
            const grain=rnd();
            const wash=ease(190,370,y)*clamp(.45+.65*Math.sin(.022*x+y*2.13)+grain*.57+dry);
            image.data.set([205+34*grain,58+27*grain,52+19*grain,
                246*ease(185,175,r)*(.84+.16*rnd())*(1-.92*wash)],i);
        }
    }
    g.putImageData(image,0,0);
    return g.canvas;
}
function paper() {
    const g=layer(256,256),rnd=random(27);
    const pixels=g.createImageData(256,256);
    for(let i=0;i<pixels.data.length;i+=4) {
        const f=244+rnd()*11;
        pixels.data.set([f,f,f,154],i);
    }
    g.putImageData(pixels,0,0);
    return g.canvas;
}

export function brush(g,x,y,endX,endY,width,color,alpha=1) {
    g.save();
    g.translate(x,y);
    g.rotate(Math.atan2(endY-y,endX-x));
    const d=Math.hypot(endY-y,endX-x);
    g.fillStyle=color;
    g.globalAlpha*=alpha;
    g.beginPath();
    g.moveTo(0,0);
    g.quadraticCurveTo(.23*d,-width*.67,d,0);
    g.quadraticCurveTo(.45*d,width*.37,.18*d,width*.47);
    g.closePath();
    g.fill();
    g.restore();
}

export function slash(g,x,y,w,side,age,tilt,accent) {
    if(age<0 || age>.285)return;
    g.save();
    g.translate(x,y);
    g.scale(side*w,w);
    g.rotate(tilt);
    const f=1-ease(.04,.285,age);
    g.globalAlpha*=f;
    g.fillStyle=accent?red:soot;
    g.beginPath();
    g.moveTo(-.46,.32);
    g.bezierCurveTo(.15,.22,1.68,-.06,.86,-.36);
    g.bezierCurveTo(1.735,-.078,.355,.289,-.46,.32);
    g.fill();
    g.strokeStyle=soot;
    g.lineWidth=.008;
    g.beginPath();
    g.moveTo(.49,.26);
    g.quadraticCurveTo(1.61,-.01,1.06,-.27);
    g.stroke();
    g.restore();
}

export function figure(g,img,rect,x,y,size,side) {
    const [sx,sy,w,h,footX,footY,unit]=rect;
    g.save();
    g.translate(x,y);
    g.scale(side*size/unit,size/unit);
    g.drawImage(img,sx,sy,w,h,sx-footX,sy-footY,w,h);
    g.restore();
}

export async function canvasScene(url,cast,art,make) {
    const wave=skyWave(url);
    const [image,back,levels]=await Promise.all([cast?load(cast):null,load(art),profile(url)]);
    const sprites=image && characterSheet(image);
    const sun=sunDisc(), grain=paper();
    return {mount(canvas,source,transport,ru) {
        const g=canvas.getContext('2d',{alpha:false});
        const pattern=g.createPattern(grain,'repeat');
        const reduce=matchMedia('(prefers-reduced-motion: reduce)');
        const scene=make({canvas,transport,sprites,back,sun,ru});
        const controller=new AbortController();
        const listen=(type,fn)=>canvas.addEventListener(type,fn,{signal:controller.signal});
        let pointer,w,h,frame,old,base,elapsed=0,age=0;
        listen('pointerdown',e=>{
            if(e.button!==0)return;
            if(!e.isPrimary){
                if(e.pointerType==='touch' && transport.snapshot().playing)
                    scene.follow?.(e.clientX<canvas.clientWidth/2?-1:1);
                return;
            }
            canvas.focus({preventScroll:true});
            canvas.setPointerCapture(e.pointerId);
            const side=e.clientX<canvas.clientWidth/2?-1:1;
            pointer={id:e.pointerId,x:e.clientX,start:e.clientX,y:e.clientY,side};
            if(transport.snapshot().playing)pointer.pair=scene.strike?.(side);
        });
        function sweep(e){
            if(pointer?.id!==e.pointerId || !pointer.pair || !transport.snapshot().playing)return;
            const dx=e.clientX-pointer.start;
            if(-pointer.side*dx<Math.min(28,canvas.clientWidth*.05) || Math.abs(dx)<Math.abs(e.clientY-pointer.y))return;
            if(scene.follow?.(-pointer.side))pointer.pair=false;
        }
        listen('pointerup',sweep);
        listen('pointermove',e=>{
            if(pointer?.id!==e.pointerId)return;
            sweep(e);
            scene.move?.((e.clientX-pointer.x)/Math.min(760,canvas.clientWidth));
            pointer.x=e.clientX;
        });
        listen('lostpointercapture',e=>{if(pointer?.id===e.pointerId)pointer=null;});
        listen('keydown',e=>{
            const side=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
            if(!side)return;
            e.preventDefault();
            if(!e.repeat && transport.snapshot().playing)scene.strike?.(side);
            scene.move?.(side*.18);
        });
        function paint(now) {
            frame=requestAnimationFrame(paint);
            if(document.hidden||!canvas.clientWidth||!canvas.clientHeight)return;
            const t=transport.audioTime(), still=reduce.matches;
            const resized=w!==canvas.clientWidth || h!==canvas.clientHeight;
            if(resized) {
                w=canvas.clientWidth; h=canvas.clientHeight;
                const ratio=Math.min(devicePixelRatio,1.75,Math.sqrt(1320000/(w*h)));
                canvas.width=Math.round(w*ratio);
                canvas.height=Math.round(h*ratio);
                g.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
                base=scene.resize(w,h);
            }
            if(!resized && t===old && age>1.05 && !scene.moving?.())return;
            if(now-paint.prev<(scene.frameInterval??24) && !resized)return;
            const dt=clamp((now-(paint.prev??now))*.001,0,.085);
            paint.prev=now;
            age+=dt;
            elapsed+=clamp(t-(old??t),0,.14);
            old=t;
            const bass=still?0:dynamics(levels,t,0),notes=still?0:dynamics(levels,t,1);
            g.globalAlpha=1;
            g.fillStyle=ivory;
            g.fillRect(0,0,w,h);
            if(base)g.drawImage(base,0,0,w,h);
            wave.paint(g,w,h,t,still);
            g.save();
            scene.draw({g,w,h,t,dt,elapsed,bass,notes,still});
            g.restore();
            g.save();
            g.globalCompositeOperation='multiply';
            g.fillStyle=pattern;
            g.fillRect(0,0,w,h);
            g.restore();
            canvas.style.opacity=String(still?1:ease(0,.62,age));
        }
        frame=requestAnimationFrame(paint);
        return ()=>{
            cancelAnimationFrame(frame);
            scene.dispose?.();
            controller.abort();
        };
    }};
}
