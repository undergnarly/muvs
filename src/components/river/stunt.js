import { clamp, ease, mix } from './current';

// Use the stride sheet's own 154-pixel skeleton. All joints below are
// relative to the belt. Keep the same hat and jacket through every turn.
const black='#09090b', fold='#131316', seam='#1c1c1f';
function panel(g,color,...points){
    g.fillStyle=color;
    g.beginPath();
    for(let i=0;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    g.closePath();
    g.fill();
}
function limb(g,a,b,r,s,color){
    const [x,y]=a,[u,v]=b;
    const angle=Math.atan2(v-y,u-x),dx=Math.sin(angle),dy=-Math.cos(angle);
    panel(g,color,x-r*dx,y-r*dy,x+r*dx,y+r*dy,u+s*dx,v+s*dy,u-s*dx,v-s*dy);
    g.beginPath();
    g.arc(u,v,s,0,Math.PI*2);
    g.fill();
}
function leg(g,knee,ankle,front){
    const tone=front?fold:black;
    limb(g,knee,ankle,7,4,black);
    const [x,y]=ankle;
    const angle=Math.atan2(y-knee[1],x-knee[0])-Math.PI/2;
    g.save();
    g.translate(x,y);
    g.rotate(angle*.78);
    panel(g,black,-5,-5,4,-4,7,0,18,3,19,6,-5,6);
    g.restore();
    // Wide, pleated trousers overlap the knee even in a full tuck.
    g.save();
    g.rotate(Math.atan2(-knee[0],knee[1]));
    const h=Math.hypot(...knee)+10;
    panel(g,tone,-13,-7,12,-7,22,h-7,9,h,8,h-4,0,h+1,-3,h-2,-19,h-4);
    panel(g,front?seam:fold,-5,0,5,h-1,-6,h-3,-10,h-2);
    panel(g,black,4,1,16,h-5,9,h-2);
    g.restore();
}

export function stunt(g,cam,body,sheet,y,x=cam.anchor){
    const {move,progress:p,hit,hand}=body;
    const arc=Math.sin(Math.PI*p);
    const load=ease(0,.22,p)*(1-ease(.7,1,p));
    const slide=move==='slide' && hit ? ease(0,.18,p)*(1-ease(.69,1,p)):0;
    const attack=move==='strike' && hit ? ease(.03,.26,p)*(1-ease(.46,1,p)):0;
    const kick=body.extension||0;
    const turn=hit && move==='flip'?ease(.06,.94,p)*2*Math.PI:0;
    const trip=!hit?load:0;
    const crouch=body.land*.31+body.slip*.24+(body.kneel||0)*.74;
    const tuck=move==='flip' || move==='vault' || move==='hurdle' || move==='screen';
    const airborne=hit && !['run','strike','slide','rise'].includes(move)?load:0;
    const sink=Math.max(crouch,slide,trip*.64,attack*.24);
    const hip=76-59*sink-11*airborne;
    const lean=slide*-1.30+trip*.65+attack*.45+crouch*.56+(body.bow||0)*.68+
        airborne*(move==='kick'?-.54:tuck?.47:.06);
    const shoulder=[-5*Math.cos(lean)+40*Math.sin(lean),-40*Math.cos(lean)-5*Math.sin(lean)];
    const unit=cam.size/154;
    const at=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
    g.save();
    g.translate(x,y-hip*unit);
    g.scale(unit,unit);
    g.rotate(turn);
    const reach=airborne+slide;
    const rearKnee=at([-7,hip*.50],tuck?[26,13]:[-24,25],airborne);
    const rearFoot=at([-39,hip-9],tuck?[-12,30]:[-60,4],airborne);
    leg(g,at(rearKnee,[34,-13],slide),at(rearFoot,[53,10],slide),false);
    limb(g,shoulder,[-37, -16-13*arc],11,7,black);
    limb(g,[-37,-16-13*arc],[-48,3-26*arc],7,4,black);
    const knee=at([15+sink*20,hip*.48],tuck?[34,-15]:[38,-9],airborne);
    const foot=at([18+sink*30,hip-6],tuck?[4,15]:[30,26],airborne);
    leg(g,at(at(knee,[40,1],slide),[43,-4],kick),at(at(foot,[81,8],slide),[86,-12],kick),true);
    // The trailing cloth lags the torso. Keep it clear of the ground.
    g.save();
    g.rotate(lean);
    g.save();
    g.translate(0,-39);
    g.rotate(-lean*.72+Math.sin(p*6.28)*.17-.22*slide);
    panel(g,fold,7,-5,-35,1,-83,-1,-61,7,-71,13,-16,7,7,5);
    g.restore();
    panel(g,black,-15,4,-20,-41,16,-47,19,-7,12,6);
    g.drawImage(sheet,77,49,39,45,-21,-49,39,45);
    g.drawImage(sheet,75,20,78,29,-23,-78,78,29);
    panel(g,black,-17,-6,18,-8,18,0,-15,4);
    panel(g,black,12,-7,-56,22,-59,28,13,0);
    g.restore();
    let elbow=at([19,-17],[16,2],reach);
    let fist=at([43,-39],[48,-10],reach);
    if(hand){
        const scale=cam.u/(unit*100);
        fist=at(fist,[clamp(hand.x*scale,-49,55),clamp(hand.y*scale+hip,-83,60)],hand.weight);
        elbow=at(elbow,[fist[0]*.55+9,(fist[1]+shoulder[1])*.5],hand.weight);
    }
    elbow=at(elbow,[38,-32],attack);
    fist=at(fist,[67,-43],attack);
    if(body.bow){
        elbow=at(elbow,[31,8],body.bow);
        fist=at(fist,[54,22],body.bow);
    }
    limb(g,shoulder,elbow,14,10,fold);
    limb(g,elbow,fist,9,4,fold);
    if(attack)limb(g,fist,[107,-61+31*p],3,1,black);
    g.restore();
}

// The opposing silhouette has the same joint proportions but wears a
// short helmet and a red sash. Plant both feet until the actual impact.
export function sentry(g,x,y,size,age,down){
    const fall=down?ease(.08,.72,age):0;
    const brace=ease(-1,0,age);
    g.save();
    g.translate(x,y);
    g.scale(-size/154,size/154);
    g.rotate(-fall*1.55);
    g.translate(0,-69+fall*32);
    leg(g,[-18,35],[-44,63],false);
    leg(g,[36,24],[44,63],true);
    g.rotate(.18*brace);
    panel(g,black,-21,-52,17,-50,20,-18,16,7,-15,7);
    panel(g,fold,-20,-47,-7,-60,15,-55,5,-4,-7,-8);
    panel(g,black,-12,-70,6,-78,21,-69,25,-54,13,-42,-11,-49);
    panel(g,'#952f29',-16,-6,20,-10,20,-3,-26,4,-51,0);
    panel(g,'#f6e8ce',8,-62,23,-62,12,-59);
    const palm=[30+brace*13,-21+fall*22];
    limb(g,[-11,-42],[6,-20],14,10,fold);
    limb(g,[6,-20],palm,9,5,fold);
    limb(g,palm,[66+brace*22,-96+fall*33],3,1,black);
    g.restore();
}
