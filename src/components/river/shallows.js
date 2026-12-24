// A real canvas river for devices without WebGL, using the same ink
// washes, audio playhead and steering. No second audio or 3D context.
import koto from './sumi.webp';
import dub from './jungle.webp';
import { brush, cut, ivory, layer, red, soot, stamp, sunDisc } from './paper';
import { clamp, dynamics, ease, helm, random, steer } from './current';
import { profile } from './sound';
import { skyWave } from './skyWave';
import { pulse } from './pulse';
import { monument, approach } from './monument';
import { passages } from './passages';

export async function prepare(url,kind) {
    const wave=skyWave(url);
    const jungle=kind==='dub', img=new Image();
    img.src=jungle?dub:koto;
    const [,data]=await Promise.all([img.decode(),profile(url)]);
    const size=Math.floor(img.width/2);
    const tiles=[0,1,2,3].map(i=>cut(img,i%2*size,(i>>1)*size,size,size));
    const sun=sunDisc();
    return {mount(canvas,_,transport,ru){
        canvas.dataset.mode='2d';
        const g=canvas.getContext('2d',{alpha:false});
        const landmark=monument();
        let distant;
        const reduce=matchMedia('(prefers-reduced-motion: reduce)');
        const controls=new AbortController();
        const rhythm=pulse(canvas,transport,kind,ru);
        const landmarks=passages(rhythm.game,jungle);
        const on=(name,fn)=>canvas.addEventListener(name,fn,{signal:controls.signal});
        let frame,prev,old,w,h,pan=0,rudder=0,target=0,drag,t=transport.audioTime();
        const rand=random(37);
        const ripples=Array.from({length:196},()=>[rand(),rand(),rand()]);
        on('pointerdown',e=>{
            if(!e.isPrimary)return;
            canvas.setPointerCapture(e.pointerId);
            drag=e.clientX;
        });
        on('pointermove',e=>{
            if(drag==null||!e.isPrimary)return;
            target=steer(target,1.35*(e.clientX-drag)/w);
            drag=e.clientX;
        });
        on('lostpointercapture',()=>{drag=null;});
        on('keydown',e=>{
            if(['ArrowLeft','ArrowRight'].includes(e.key))target=steer(target,e.key==='ArrowLeft'?-.24:.24);
        });
        const boat=layer(120,105);
        boat.fillStyle=soot;
        boat.beginPath();
        boat.moveTo(32,48);boat.lineTo(91,46);boat.quadraticCurveTo(83,75,60,89);
        boat.lineTo(32,48);boat.fill();
        boat.beginPath();boat.arc(62,42,25,Math.PI,2*Math.PI);boat.fill();
        boat.fillStyle='#645f5a';boat.beginPath();boat.arc(61,43,20,Math.PI,2*Math.PI);boat.fill();

        function draw(now){
            frame=requestAnimationFrame(draw);
            if(document.hidden||now-prev<32)return;
            const audio=transport.audioTime();
            const row=rhythm.update(audio,reduce.matches,target);
            const changed=w!==canvas.clientWidth||h!==canvas.clientHeight;
            if(!changed && audio===old && Math.abs(target-pan)<.003 && Math.abs(rudder)<.001)return;
            const dt=clamp((now-(prev||now))*.001,0,.1);
            prev=now;
            if(!reduce.matches)t+=clamp(audio-(old??audio),0,.14)*rhythm.game.speed;
            old=audio;
            if(changed){
                w=canvas.clientWidth;h=canvas.clientHeight;
                const ratio=Math.min(devicePixelRatio,1.4);
                canvas.width=w*ratio;canvas.height=h*ratio;
                g.setTransform(ratio,0,0,ratio,0,0);
            }
            const before=pan;
            pan=rhythm.game.pan;
            rudder=reduce.matches?0:helm(rudder,dt?(pan-before)/dt:0,dt);
            const bass=reduce.matches?0:dynamics(data,audio,0);
            const land=reduce.matches?1:ease(2,10,t);
            g.fillStyle=ivory;g.fillRect(0,0,w,h);
            wave.paint(g,w,h,audio,reduce.matches);
            const diameter=Math.min(w*.215,h*.13)*(1+.05*bass);
            stamp(g,sun,w*(.48-.19*land),h*.257,diameter,diameter,.87);
            const stone=landmark(jungle,w/h,t,rhythm.game.distance,pan,0,land,reduce.matches);
            if(stone){
                const {figure,x,height,alpha}=stone;
                // Feather the marble into the ridge once, before painting
                // the translucent peaks and palms in front of it.
                if(!distant){
                    const paint=layer(figure.width,figure.height);
                    paint.drawImage(figure,0,0);
                    const haze=paint.createLinearGradient(0,0,0,figure.height);
                    haze.addColorStop(0,'#000');
                    haze.addColorStop(.39,'#000');
                    haze.addColorStop(jungle?.69:.83,'#0000');
                    paint.globalCompositeOperation='destination-in';
                    paint.fillStyle=haze;
                    paint.fillRect(0,0,figure.width,figure.height);
                    distant=paint.canvas;
                }
                const size=h*height;
                stamp(g,distant,w*x,h*.455-size*.5,size*figure.width/figure.height,size,alpha);
            }
            const near=jungle?1+.18*approach(rhythm.game.distance):1;
            stamp(g,tiles[jungle?0:1],w*(.52-.026*pan),h*.445,near*Math.max(w,.52*h),h*.345*near,.66*land);
            if(!jungle)stamp(g,tiles[0],w*(.31-.041*pan),h*.527,h*.23,h*.24,.88*land);
            for(let i=0;i<10;i++){
                const side=i%2?-1:1, z=(i*.101+t*.032)%1;
                const d=.14+.51*z*z;
                stamp(g,tiles[jungle?1:3],w*(.5+side*(.23+.51*z*z)-pan*.1*z),h*(.495+.23*z*z-d*.25),
                    side*Math.max(h*.87,w*.75)*d,h*d*.64,land*ease(0,.21,z)*(1-ease(.83,1,z)));
            }
            landmarks.flat(g,w,h,pan,land);
            for(const [x,y,r] of ripples){
                const py=h*(.603+.39*y*y), px=w*x+13*Math.sin(r*20+t*.7);
                brush(g,px,py,px+r*51,py-1,1+3*r,r<.16?red:soot,.032+.109*r);
            }
            const bx=w*.5+Math.min(w*.175,h*.18)*pan+Math.sin(t*.28)*4;
            const by=h*(.673-row.power*.008)+Math.sin(t)*1.2, bw=Math.min(h*.097,w*.164);
            for(const [i,rock] of rhythm.game.course.entries()){
                const ahead=rock.at-rhythm.game.distance;
                if(ahead>26 || ahead< -8)continue;
                const z=1+ahead/13, x=w*.5+Math.min(w*.175,h*.18)*rock.lane/z;
                const y=by+bw*.28-(.19*h)*(1-1/z);
                const size=rock.radius*bw*.42/z;
                g.save();
                g.translate(x,y);
                g.globalAlpha=ease(-8,-4,ahead)*(1-ease(9,26,ahead));
                for(let j=0;j<3;j++){
                    const d=j===1?size:size*.53;
                    const left=(j-1)*size*.65;
                    for(let k=0;k<29;k++){
                        const u=k/28;
                        const height=Math.sin(Math.PI*u)*d*rock.height*(.94+.17*Math.sin(k+i));
                        brush(g,left+d*(u*2-1),2,left+d*(u*1.6-.79),-height,d*.49,k%4?'#504f52':soot,.9);
                    }
                }
                brush(g,-size*1.25,0,size*1.2,1,3,ivory);
                g.restore();
            }
            const angle=.63*rudder+.03*Math.sin(t);
            function vessel(y,mirror) {
                g.save();
                g.translate(bx,y);
                if(mirror){g.scale(1,-.74);g.globalAlpha=.22;}
                g.rotate(angle);
                stamp(g,boat.canvas,0,0,bw,bw*.88);
                g.scale(bw/120,bw/120);
                const lean=14*row.hand;
                brush(g,lean,-36,0,5,29,soot);
                brush(g,lean-26,-29,lean+27,-36,16,soot);
                brush(g,-23,-4,21,-3,2,ivory);
                const x=(54-11*row.sweep)*row.hand, end=10+29*row.sweep+15*row.dip+12*row.lift;
                brush(g,9*row.hand,-17-6*row.lift,x,end,4,soot);
                brush(g,x-12*row.hand,end-7,x+3*row.hand,end+1,8,soot);
                if(row.ripple && !mirror){
                    const contact=48*row.side;
                    for(let i=0;i<3;i++)brush(g,contact-16-i*3,27+6*i,contact+15+i*3,27+5*i,3,ivory,row.ripple);
                }
                g.restore();
            }
            vessel(by+bw*.64,true);
            vessel(by,false);
            for(const side of [-1,1])
                stamp(g,tiles[2],w*(.5+side*.432-pan*.07),h*.068,(jungle?-side:side)*w*.68,
                    h*.373,.98*land,.05*Math.sin(t*.4+side));
        }
        frame=requestAnimationFrame(draw);
        return ()=>{cancelAnimationFrame(frame);controls.abort();rhythm.dispose();};
    }};
}
