import ink from './sumi.webp';
import jog from './run.webp';
import { figure as statue } from './monument';
import { ease, random } from './current';
import { brush, characterSheet, cut, figure, ivory, load, soot, stamp, sunDisc } from './paper';
import { stunt } from './stunt';
import { showBoards } from './ranking';
import './finale.css';

// A silent coda, not another scored track. Reuse the runner and the actual
// monument from the two rivers. The last pose holds without a render loop.
export async function prepare(){
    const [hills,run]=await Promise.all([load(ink),load(jog),statue.decode()]);
    const sheet=characterSheet(run),sun=sunDisc();
    const mountain=cut(hills,Math.ceil(hills.width/2),0,Math.floor(hills.width/2),Math.floor(hills.height/2));
    const tree=cut(hills,0,Math.ceil(hills.height/2),Math.floor(hills.width/2),Math.floor(hills.height/2));
    function draw(g,w,h,t){
        const wide=w>h, seed=random(207);
        const ground=h*(wide?.86:.545);
        const size=(ground-Math.min(77,h*.115))*(1+.047*(1-ease(0,3,t)));
        const cx=w*(wide?.315:.57);
        const base=ground+size*.012;
        g.fillStyle=ivory;g.fillRect(0,0,w,h);
        stamp(g,sun,cx-size*.183,ground-size*.7,size*.41,size*.41,.82);
        for(let i=0;i<7;i++){
            const span=size*(.66+seed()*.74);
            stamp(g,mountain,w*i/6,ground-span*.14,span,span*.57,.13+.17*seed());
        }
        stamp(g,tree,-size*.07,ground-size*.50,size*.91,size*.94,.72);
        stamp(g,tree,w+size*.15,ground-size*.47,-size*.86,size*.84,.55);
        const sw=size*statue.naturalWidth/statue.naturalHeight;
        g.fillStyle=ivory;g.fillRect(0,ground,w,h-ground);
        g.save();g.translate(cx,ground);g.scale(1,-.16);
        stamp(g,statue,0,base-ground-size/2,sw,size,.095);
        g.restore();
        stamp(g,statue,cx,base-size/2,sw,size,.96);
        // Dry strokes and broken reflections at the water's edge.
        for(let i=0;i<200;i++){
            const v=seed()-.5, x=cx+v*size*1.65;
            const d=seed()**3*size*.09;
            brush(g,x,ground+d,x-size*(.04+seed()*.32),ground+d+seed()*1.7,
                .5+seed()*2,soot,(.8-Math.abs(v))*(1-d/(size*.09)));
        }
        const scale=size*.161, walk=Math.min(t/1.48,1);
        const x=cx-size*(.285+.24*(1-walk)),y=ground+scale*.045;
        if(walk<1){
            const n=Math.floor(walk*32), sx=n%8*192,sy=(n>>3)*192;
            figure(g,sheet,[sx,sy,192,192,sx+98,sy+176,154],x,y,scale,1);
        }else{
            stunt(g,{size:scale},{move:'rise',hit:true,progress:0,land:0,slip:0,
                kneel:ease(1.53,2.17,t),bow:ease(1.86,2.64,t)},sheet,y,x);
        }
    }
    function mount(root,_,transport,ru,replay){
        const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
        root.className='shrine';
        root.setAttribute('aria-label',ru?'Герой склоняется перед мраморной статуей со змеёй. Рекорды.':'The traveller bows before the marble statue and serpent. Rankings.');
        const end=document.createElement('div'),boards=document.createElement('div'),again=document.createElement('button');
        end.className='shrine-end';end.inert=true;
        again.textContent=ru?'Сыграть заново':'Play again';
        again.onclick=replay;
        end.append(boards,again);
        root.append(canvas,end);
        const tracks=transport.tracks;
        showBoards(boards,tracks,tracks.length-1,ru,true);
        const still=matchMedia('(prefers-reduced-motion: reduce)');
        const start=performance.now();
        let frame,last=-100,w,h;
        function paint(now){
            const t=still.matches?3:Math.min(3,(now-start)/1000);
            if(now-last>=32||t===3){draw(g,w,h,t);last=now;}
            if(t>=2.6)end.inert=false;
            if(t<3)frame=requestAnimationFrame(paint);
        }
        const resize=new ResizeObserver(([entry])=>{
            ({width:w,height:h}=entry.contentRect);
            const dpr=Math.min(1.75,devicePixelRatio);
            canvas.width=w*dpr;canvas.height=h*dpr;
            g.setTransform(dpr,0,0,dpr,0,0);
            cancelAnimationFrame(frame);last=-100;
            paint(performance.now());
        });
        resize.observe(root);
        return ()=>{cancelAnimationFrame(frame);resize.disconnect();};
    }
    return {mount};
}
