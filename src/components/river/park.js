import { pace } from './road';
import { highlands } from './highlands';
import { launch } from './arrival';
import { clamp, ease, random } from './current';
import { cut, stamp, brush, layer, red, ivory, soot } from './paper';

function reedBed(grass){
    const g=layer(360,113);
    for(let i=0;i<5;i++){
        const h=[102,57,83,111,67][i];
        stamp(g,grass[i%3],36+i*70,114-h*.5,118,h,.87);
    }
    const b=layer(360,113);
    b.filter='blur(2px)';
    b.drawImage(g.canvas,0,0);
    return b.canvas;
}

// Pre-blur small copies once. Keep the passing silhouettes outside the
// play lane and use travelled distance so they never jump on a miss.
function foreground(art,canes){
    function soft(sprite,height=sprite.height,blur=1.2){
        const h=Math.round(400*height/sprite.width);
        const g=layer(420,h+20);
        g.filter=`blur(${blur}px)`;
        g.drawImage(sprite,0,0,sprite.width,height,10,10,400,h);
        g.filter='none';
        g.globalCompositeOperation='source-in';
        g.fillStyle='#060608';
        g.fillRect(0,0,420,h+20);
        return g.canvas;
    }
    const bough=soft(art.tree,art.tree.height,3.6);
    const eave=soft(art.roofs[0].image,136,3.8);
    const rushes=art.grass.map(img=>soft(img,img.height,5));
    const post=soft(art.pillar,art.pillar.height,5);
    const bamboo=soft(canes,canes.height,4);
    return (g,{w,h,tick,travel,still,city,line,velocity,zone})=>{
        if(still || tick<=launch)return;
        const strength=ease(launch,launch+6,tick);
        const scale=Math.min(h,w*1.6);
        const path=Math.min(w*.136,h*.106,112)*pace*travel;
        // Near reeds travel 3.25 times the course speed. Leave strips
        // of open reflection between clusters of different widths.
        const gap=scale*1.22,scroll=path*3.25;
        for(let i=Math.floor(scroll/gap)-1;i<=(scroll+w)/gap+1;i++){
            const rnd=random(107+i);
            const x=i*gap-scroll+rnd()*gap*.46;
            const d=(.49+.31*rnd())*(h-line);
            const alpha=strength*(.56+.19*rnd());
            stamp(g,rushes[Math.abs(i)%3],x,h-d*.33,d*(i%2?-1:1)*1.51,d,alpha);
            stamp(g,rushes[1],x+d*.44,h-d*.17,-d,d*.72,alpha*.75);
        }
        // The closest layer crosses in bursts, leaving long clear views
        // of the water. Keep even the tallest tips below the playing lane.
        const speed=path*4.5, space=scale*2.26;
        for(let i=Math.floor(speed/space);i<=(speed+w)/space+1;i++){
            const cx=i*space-speed, d=(h-line)*(.92+.13*Math.cos(i*2.4));
            if(cx < -d || cx > w+d)continue;
            if(zone.forest>.5){
                stamp(g,bamboo,cx,h-d*.3,d*.69,d*1.06,strength*.83);
            }else if(city>.5 && i%2){
                stamp(g,post,cx,h-d*.28,d*.82,d*1.12,strength*.94,-.08);
            }else{
                stamp(g,bough,cx,h-d*.35,d*1.67,d,strength*.91,.08);
            }
            stamp(g,rushes[Math.abs(i)%3],cx+d*.31,h-d*.37,d,d*1.1,strength*.96,-.14);
        }
        // Pine tips give way to passing tiled eaves in the city.
        const span=scale*1.69,overhead=path*2.62;
        for(let i=Math.floor(overhead/span)-1;i<=(overhead+w)/span+1;i++){
            const cx=i*span-overhead;
            const width=scale*(i%2?.93:1.25);
            if(cx< -width || cx>w+width)continue;
            const tip=Math.min(h*.28,width*.32);
            const built=city*(1-zone.fields-zone.forest)+zone.village;
            if(built<1)stamp(g,bough,cx,tip-width*.285,width,width*.57,
                strength*.82*(1-built),Math.PI+.06);
            if(built>0)stamp(g,eave,cx,h*.014,width*1.22,tip*1.28,strength*.8*built,Math.PI-.057);
        }
        const wind=clamp((velocity-1)*.92);
        if(!wind)return;
        const rnd=random(811);
        for(let i=0;i<13;i++){
            const x=(rnd()-travel*(.17+rnd()*.14)%1+1)%1*(w+scale*.27);
            const y=i%2?line+(h-line)*(.11+rnd()*.71):h*(.1+rnd()*.3);
            brush(g,x,y,x-scale*(.06+rnd()*.19),y+rnd()*3,1.15+rnd()*2.2,
                i%3?ivory:soot,wind*(i%3?.6:.24));
        }
    };
}

export function scenery(back,sun,art){
    const hills=cut(back,628,0,626,623);
    const temple=cut(back,0,0,625,620);
    const grove=cut(back,630,632,624,622);
    const sakura=cut(back,0,632,626,622);
    const reeds=reedBed(art.grass);
    const water=layer(1,1);
    const uplands=highlands(art,temple,hills);
    function mountain(g,cam){
        const {w,h,tick,travel,still,line,bass,notes,zoom,city,dusk,zone}=cam;
        const scale=Math.min(h,w*1.48);
        const time=still?0:travel;
        const radius=Math.min(h*.237,w*.323)*(1+(.072*bass+.021*notes)+.18*(zoom-1));
        const sunY=h*(.315-.058*city+.075*dusk);
        const sunX=w*(.646+.06*Math.sin(time*.023));
        if(zone.land || zone.evening){
            g.save();
            g.globalAlpha=.28*(zone.land+zone.evening);
            const tint=g.createLinearGradient(0,h*.24,0,h*.86);
            tint.addColorStop(0,'#f9f0d000');
            const {fields,forest,summit,evening,land}=zone;
            const channel=(a,b,c,d)=>(a*fields+b*forest+c*summit+d*evening)/(land+evening);
            tint.addColorStop(.54,'rgb('+channel(210,115,169,246)+','+channel(194,151,168,152)+','+channel(96,139,197,86)+')');
            tint.addColorStop(1,'#f4f0df');
            g.fillStyle=tint;g.fillRect(0,h*.24,w,h*.76);g.restore();
        }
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
            if(zone.land<1)stamp(g,tower?temple:grove,cx,line-s*.39,i%2?-s:s,s,(tower?.7:.78)*(1-zone.land));
        }
        if(zone.land)uplands.backdrop(g,cam);
        if(zone.evening){
            const rng=random(472);
            for(let i=0;i<21;i++){
                const f=(rng()+time*.0027)%1;
                const x=((rng()-time*.0014+4)%1)*w,y=line*(.9-.72*f);
                const size=scale*(.007+rng()*.018);
                g.save();
                g.globalAlpha=zone.evening*Math.sin(Math.PI*f)*.94;
                g.translate(x,y);
                g.rotate(Math.sin(i+time*.039)*.13);
                g.fillStyle=i%2?'#bd3925':'#df642c';
                g.fillRect(-size*.41,-size*.6,size*.82,size);
                g.fillStyle='#ffe6a9';
                g.fillRect(-size*.22,0,size*.44,size*.41);
                g.restore();
            }
        }
        const mist=g.createLinearGradient(0,line-scale*(.28-.115*zone.village),0,line);
        mist.addColorStop(0,'#fcf8f100');mist.addColorStop(.77,'#fcf8f18f');mist.addColorStop(1,'#f5ece0df');
        g.fillStyle=mist;g.fillRect(0,line-scale*.28,w,scale*.28);
        for(let i=0;i<7;i++){
            const x=(w*1.45+scale*.2-(time*scale*.006)% (w*1.55))-scale*i*.034;
            const y=sunY+scale*(.04+.048*Math.sin(i*.91+.2));
            const wing=scale*.013, flap=wing*(.43+.6*Math.sin((still?0:tick)*2.8+i));
            brush(g,x,y,x-wing,y-flap,wing*.33,soot,.82);
            brush(g,x,y,x+wing,y-flap,wing*.34,soot,.82);
        }
        const b=scale*(.65-.12*city);
        const drift=scale*.13*Math.sin(time*.057);
        if(zone.forest)stamp(g,uplands.canes,drift,h*.08,b*.76,b,zone.forest*.85,-.27);
        stamp(g,sakura,b*.12+drift,h*.098,-b,b,(.96-.58*city)*(1-zone.forest),-.12);
    }

    function river(g,cam){
        if(cam.zone.land<1)waterfront(g,cam);
        if(cam.zone.land)uplands.ground(g,cam);
    }
    function waterfront(g,{w,h,tick,travel,still,line,bass,city,zone}){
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
        g.globalAlpha=.64*(1-zone.land);
        for(let y=0;y<wh;){
            const f=y/wh;
            const strip=Math.min(wh-y,Math.ceil((1.6+f*7)*(1+.41*Math.cos(y*4))));
            const dx=(.35+f*6+bass*.75)*(Math.sin(1.13*y+now*1.74)+.67*Math.cos(.35*y-now));
            g.drawImage(water.canvas,0,wh-y-strip,ww,strip,dx-4,-y-strip-.45,w+8,strip+.9);
            y+=strip;
        }
        g.restore();
        g.save();
        g.globalAlpha=1-zone.land;
        const wash=g.createLinearGradient(0,line,0,h);
        wash.addColorStop(0,'#e1d5c622');wash.addColorStop(.62,'#fdf7eeaa');wash.addColorStop(1,ivory);
        g.fillStyle=wash;g.fillRect(0,line,w,depth);
        const rnd=random(56);
        for(let i=0;i<108;i++){
            const y=line+rnd()**2*depth*.88;
            const x=rnd()*w+Math.sin(now*.7+i)*7;
            brush(g,x,y,x+5+rnd()*w*.14,y,1+rnd()*2.1,i%5?ivory:soot,i%5?.87:.24);
        }
        const step=Math.min(h*1.16,w*1.23),shift=(still?0:travel)*step*.123;
        for(let i=Math.floor(shift/step)-1;i<=(shift+w)/step+1;i++){
            const x=i*step-shift;
            stamp(g,reeds,x,h-step*.069,step*1.05,step*.396,.63-.21*city);
        }
        for(const edge of [-1,1]){
            const q=edge===-1?0:w;
            const sway=still?0:Math.sin(now*.95+edge)*step*.024;
            stamp(g,reeds,q+sway,h-step*.035,step*edge*.47,step*.56,.86);
        }
        g.restore();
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
    return {mountain,river,petals,near:foreground(art,uplands.canes)};
}
