import { layer, brush, soot, red, ivory } from './paper';
import { crossings, crossingFade } from './chapters.js';
import { random } from './current.js';

// A single painted elevation per landmark, shared by the reflected 3D
// pass and the low-power river. Coordinates are in a 960 x 480 ink sheet.
function paint(kind){
    const g=layer(960,480),rand=random(47);
    function stroke(x,y,u,v,r,ink=soot){
        g.strokeStyle=ink;g.lineWidth=r;g.beginPath();
        g.moveTo(x,y);g.lineTo(u,v);g.stroke();
        brush(g,x,y-r*.46,u+2,v-r*.45,r*.42,ink,.74);
    }
    function lantern(x,y){
        stroke(x,y,x,y+86,2);
        g.fillStyle=red;
        g.beginPath();g.ellipse(x,y+46,15,20,0,0,Math.PI*2);g.fill();
        for(let i=-2;i<=2;i++)brush(g,x-13,y+46+i*6,x+13,y+46+i*6,2.5,ivory,.61);
        stroke(x-7,y+26,x+7,y+26,5);
        stroke(x-7,y+66,x+7,y+66,5);
    }
    const gate=kind==='gate',rope=kind==='rope',arch=kind==='bridge';
    for(const side of [-1,1]){
        const x=480+side*(gate?234:280);
        stroke(x,485,x+side*12,gate?57:104,gate?22:15,gate?red:soot);
        stroke(x,485,x+side*2,392,gate?29:20);
        if(gate){
            stroke(x-43,115,x+43,115,10,red);
            lantern(x-side*65,134);
        }else{
            stroke(x,370,x+side*107,218,12);
            stroke(x,388,x-side*48,227,7);
        }
        for(let i=0;i<50;i++){
            const dx=x+rand()*124-62;
            brush(g,dx,477,dx+rand()*59-29,479-rand()*6,rand()*9,soot,.65);
        }
    }
    if(gate){
        stroke(165,126,795,126,14,red);
        stroke(480,71,480,130,23,soot);
        g.beginPath();g.moveTo(132,28);g.quadraticCurveTo(480,79,828,28);
        g.lineTo(802,61);g.quadraticCurveTo(480,100,158,61);g.fillStyle=soot;g.fill();
        stroke(171,76,789,76,12,red);
    }else{
        const line=x=>arch?148+.00072*(x-480)**2:185-.0007*(x-480)**2;
        for(let x=0;x<960;x+=24){
            const y=line(x),end=line(x+24);
            stroke(x,y,x+25,end,arch?22:rope?9:3);
            if(arch || rope){
                stroke(x,y,x,y-57,arch?5:2);
                stroke(x,y-52,x+25,end-52,arch?7:4,arch?red:soot);
                if(arch)stroke(x,y-30,x+25,end-30,3);
            }else if(kind==='lights' && x%72===0){
                lantern(x,y);
            }else if(kind==='pennants'){
                g.fillStyle=x%72===0?red:x%48===0?'#c18d43':'#464737';
                g.beginPath();g.moveTo(x,y);g.lineTo(x+18,end);g.lineTo(x+4,y+26+rand()*26);g.fill();
            }
        }
        if(arch || rope)for(const x of [207,751])lantern(x,line(x)-122);
    }
    // Dry pigment and pinholes keep the hard edges on the same paper.
    g.globalCompositeOperation='source-atop';
    for(let i=0;i<3200;i++){
        g.fillStyle=i%2?'#fff9de66':'#19191977';
        g.fillRect(rand()*960,rand()*480,rand()*13,1+rand()*2);
    }
    return g.canvas;
}

export function passages(game,jungle){
    const places=crossings(game.course,jungle);
    const sheets=new Map();
    for(const {kind} of places)if(!sheets.has(kind))sheets.set(kind,paint(kind));
    function visit(distance,draw){
        for(const place of places){
            const ahead=place.at-distance,alpha=crossingFade(ahead);
            if(alpha>.002)draw(place,ahead,alpha);
        }
    }
    function flat(g,w,h,pan,land){
        visit(game.distance,({kind},ahead,alpha)=>{
            const depth=Math.max(6,17+ahead);
            const width=h*20/depth,x=w*.5-pan*width*.058;
            const base=h*(.566+1.97/depth);
            const img=sheets.get(kind);
            g.save();
            g.translate(x,base);
            g.globalAlpha=alpha*land*.88;
            g.drawImage(img,-width*.5,-width*.5,width,width*.5);
            g.scale(1,-.49);g.globalAlpha*=.19;
            g.drawImage(img,-width*.5,-width*.5,width,width*.5);
            g.restore();
        });
    }
    return {sheets,visit,flat};
}
