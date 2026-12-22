import { clamp, random } from './current';
import { cut, stamp, brush, layer, red, ivory, soot } from './paper';

function reedBed(){
    // Paint once at low resolution. Enlarging the softened silhouette
    // gives foreground defocus without applying a live filter to the game.
    const g=layer(360,113),rnd=random(82);
    for(let i=0;i<220;i++){
        const x=rnd()*360,top=103-rnd()**2*(58+42*Math.cos(x*.044));
        brush(g,x,117,x+34*rnd()-17,top,rnd()*6+1,soot,.58);
        if(i%14===0)brush(g,x,115,x-9,top-8,8,red,.9);
    }
    const b=layer(360,113);
    b.filter='blur(3px)';
    b.drawImage(g.canvas,0,0);
    return b.canvas;
}

export function scenery(back,sun){
    const hills=cut(back,628,0,626,623);
    const temple=cut(back,0,0,625,620);
    const grove=cut(back,630,632,624,622);
    const sakura=cut(back,0,632,626,622);
    const reeds=reedBed();
    const water=layer(1,1);
    function mountain(g,{w,h,tick,still,line,bass,notes,zoom,city,dusk}){
        const scale=Math.min(h,w*1.48);
        const time=still?0:tick;
        const radius=Math.min(h*.237,w*.323)*(1+(.072*bass+.021*notes)+.18*(zoom-1));
        const sunY=h*(.315-.058*city+.075*dusk);
        const sunX=w*(.646+.06*Math.sin(time*.023));
        if(dusk){
            const glow=g.createLinearGradient(0,h*.14,0,line);
            glow.addColorStop(0,'#faeee000');glow.addColorStop(.75,'#f3c7aa');glow.addColorStop(1,ivory);
            g.save();g.globalAlpha=dusk*.72;g.fillStyle=glow;g.fillRect(0,0,w,line);g.restore();
        }
        stamp(g,sun,sunX,sunY,radius,radius,.86);
        const hill=scale*(.77+city*.093)*(1+.19*(zoom-1));
        for(let l=0;l<2;l++){
            const space=hill*(l?.98:1.11);
            const shift=time*space*(l?.0106:.0033);
            for(let i=Math.floor(shift/space)-1;i<=(w+shift)/space+1;i++){
                const cx=i*space-shift+(l?.78:.18)*space;
                stamp(g,hills,cx,line-hill*(l?.2:.3+.056*city),
                    (i%2?-1:1)*space*1.34,hill*(l?.59:.88),l?.42:.29);
            }
        }
        // Drift successive headlands at a different rate from the ridges.
        const space=scale*1.04,shift=time*scale*.023;
        for(let i=Math.floor(shift/space)-1;i<=(w+shift)/space+1;i++){
            const cx=(i+.51)*space-shift;
            const tower=i%3!==1;
            const s=scale*(tower?.49+.12*city+.065*Math.sin(i*41.5):.4);
            stamp(g,tower?temple:grove,cx,line-s*.39,i%2?-s:s,s,tower?.7:.78);
        }
        const mist=g.createLinearGradient(0,line-scale*.28,0,line);
        mist.addColorStop(0,'#fcf8f100');mist.addColorStop(.77,'#fcf8f18f');mist.addColorStop(1,'#f5ece0df');
        g.fillStyle=mist;g.fillRect(0,line-scale*.28,w,scale*.28);
        for(let i=0;i<7;i++){
            const x=(w*1.45+scale*.2-(time*scale*.006)% (w*1.55))-scale*i*.034;
            const y=sunY+scale*(.04+.048*Math.sin(i*.91+.2));
            const wing=scale*.013, flap=wing*(.43+.6*Math.sin(time*2.8+i));
            brush(g,x,y,x-wing,y-flap,wing*.33,soot,.82);
            brush(g,x,y,x+wing,y-flap,wing*.34,soot,.82);
        }
        const b=scale*(.65-.12*city);
        const drift=scale*.13*Math.sin(time*.057);
        stamp(g,sakura,b*.12+drift,h*.098,-b,b,.96-.58*city,-.12);
    }

    function river(g,{w,h,tick,still,line,bass,city}){
        const depth=h-line,now=still?0:tick;
        const ratio=g.canvas.width/w,sy=Math.round(line*g.canvas.height/h);
        const sourceHeight=Math.min(sy,Math.round(depth*ratio*1.36));
        // Snapshot only the shore strip. Mirroring this same frame also
        // reflects the animated limbs, roof gaps and pieces of rice paper.
        const ww=Math.round(w),wh=Math.round(depth);
        if(water.canvas.width!==ww || water.canvas.height!==wh){
            water.canvas.width=ww;water.canvas.height=wh;
        }
        water.drawImage(g.canvas,0,sy-sourceHeight,g.canvas.width,sourceHeight,0,0,ww,wh);
        g.save();
        g.translate(0,line);
        g.scale(1,-1);
        g.globalAlpha=.64;
        for(let y=0;y<wh;){
            const f=y/wh;
            const strip=Math.min(wh-y,Math.ceil((1.6+f*7)*(1+.41*Math.cos(y*4))));
            const dx=(.35+f*6+bass*.75)*(Math.sin(1.13*y+now*1.74)+.67*Math.cos(.35*y-now));
            g.drawImage(water.canvas,0,wh-y-strip,ww,strip,dx-4,-y-strip-.45,w+8,strip+.9);
            y+=strip;
        }
        g.restore();
        const wash=g.createLinearGradient(0,line,0,h);
        wash.addColorStop(0,'#e1d5c622');wash.addColorStop(.62,'#fdf7eeaa');wash.addColorStop(1,ivory);
        g.fillStyle=wash;g.fillRect(0,line,w,depth);
        const rnd=random(56);
        for(let i=0;i<108;i++){
            const y=line+rnd()**2*depth*.88;
            const x=rnd()*w+Math.sin(now*.7+i)*7;
            brush(g,x,y,x+5+rnd()*w*.14,y,1+rnd()*2.1,i%5?ivory:soot,i%5?.87:.24);
        }
        const step=Math.min(h*1.16,w*1.23),shift=now*step*.232;
        for(let i=Math.floor(shift/step)-1;i<=(shift+w)/step+1;i++){
            const x=i*step-shift;
            stamp(g,reeds,x,h-step*.069,step*1.05,step*.396,.63-.21*city);
        }
        for(const edge of [-1,1]){
            const q=edge===-1?0:w;
            const sway=still?0:Math.sin(now*.95+edge)*step*.024;
            stamp(g,reeds,q+sway,h-step*.035,step*edge*.47,step*.56,.86);
        }
    }
    function petals(g,{w,h,tick,still,line,notes}){
        if(still)return;
        const rnd=random(834);
        for(let i=0;i<27;i++){
            const t=tick*(.025+rnd()*.045),f=(rnd()+t*.37)%1;
            const x=w*(1.1-1.2*((rnd()+t)%1));
            const y=f*line+Math.sin(tick*.61+i)*h*.011;
            const d=(2+rnd()*5)*(1+.25*notes);
            brush(g,x,y,x+d,y+d*Math.sin(tick*1.8+i),d*.74,red,.81*clamp(5-5*f));
        }
    }
    return {mountain,river,petals};
}
