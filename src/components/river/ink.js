import * as T from 'three';
import { random } from './current';

export function ricePaper() {
    const rand = random(428);
    const fibers = Uint8Array.from({length:256*256},()=>rand()*256);
    const texture = new T.DataTexture(fibers,256,256,T.RedFormat);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.minFilter=texture.magFilter=T.LinearFilter;
    texture.needsUpdate=true;
    return texture;
}

// All paints are mixed in the atlas' display colour space.
const paper = `
    uniform sampler2D grain;
    uniform float time,aspect,day,land,bass,strings,line,jungle;
    float n(vec2 p){return texture2D(grain,p/256.).r;}
    float wash(vec2 p){return .54*n(p)+.29*n(p*2.31)+.12*n(p*5.01)+.05*n(p*13.7);}
    float grainAt(vec2 p){
        return (n(p)-.5)*.036+(n(p*vec2(.22,.61))-.5)*.013;
    }
    vec3 sheet(vec2 uv) {
        float v=wash(uv*vec2(4.,6.));
        return vec3(.994,.969,.941) + vec3(.013,.025,.022)*(v-.5)
            -land*mix(vec3(.005,.045,.042),vec3(.054,.038,.036),jungle)*smoothstep(.18,.91,uv.y);
    }
    vec2 sun(){return vec2(.47-.21*land,.765-.056*land+.003*bass);}
`;
const sky = paper + `
    varying vec2 st;
    uniform sampler2D pitch;
    uniform vec2 waveSize;
    void main(){
        vec3 col=sheet(st);
        vec2 p = (st-sun())*vec2(aspect,1.);
        float radius=min(.084,aspect*.092)*(1.+land*.24+.036*bass);
        vec2 q=p/radius;
        float bloom=wash(q*6.+1.);
        float ragged=n(q*vec2(33.,60.));
        float r=length(q)+.048*(bloom-.5)+.028*(ragged-.5);
        float disk=1.-smoothstep(.91,1.06,r);
        float brush=wash(q*vec2(13.,44.)+vec2(0.,.22*time));
        float dry=smoothstep(-.99,-.12,q.y+1.76*(brush-.5)+.24*(ragged-.5));
        vec3 pigment=mix(vec3(.918,.318,.258),vec3(.902,.373,.411),land);
        float density=(.22+.78*dry)*(.81+.19*bloom)*mix(1.,.7,land);
        col=mix(col,pigment,day*disk*density);
        col-=day*vec3(.001,.053,.038)*exp(-r*r*.46);
        float cloud=wash(st*vec2(6.,52.)+vec2(.033*time,0.));
        col=mix(col,vec3(1.,.977,.927),land*.36*smoothstep(.44,.88,cloud));
        // In sky space, under the full disc (including its dry-brush gaps).
        float height=waveSize.y;
        float x=(st.x*(waveSize.x-1.)+.5)/128.;
        float row=texture2D(pitch,vec2(x,.5)).r*255.-128.;
        float dy=(st.y-.8)*height-row*.235*min(58.,height*.09)/64.;
        float distanceToLine=abs(dy)/max(1.,length(vec2(dFdx(dy),dFdy(dy))));
        float stroke=1.-smoothstep(.35,1.25,distanceToLine);
        col*=1.-.33*smoothstep(.4,1.,st.y);
        col=mix(col,vec3(1.),stroke*(1.-day*disk));
        gl_FragColor=vec4(col+grainAt(gl_FragCoord.xy),1.);
    }
`;
const river = paper + `
    varying vec2 st;
    uniform sampler2D mirror;
    uniform vec3 eye;
    uniform vec2 skiff;
    uniform float lens, boat, angle, hullScale, heading, pull, splash, oarSide;
    void main(){
        float y=line-st.y;
        if(y<=0.) discard;
        vec2 offset=vec2((st.x-.5)*aspect, y);
        float z=eye.y*lens/max(.0001,y);
        float c=cos(heading),sn=sin(heading);
        vec2 point=eye.xz+mat2(c,sn,-sn,c)*vec2(offset.x*z/lens,-z);
        vec2 rel=point-skiff;
        vec2 d=vec2(cos(angle)*rel.x-sin(angle)*rel.y,sin(angle)*rel.x+cos(angle)*rel.y)/hullScale;
        vec2 q=point*vec2(.68,3.7);
        vec2 flow=vec2(.21*time,.41*time);
        float drift=n(q*.21+flow*.35);
        float ridges=wash(q+vec2(drift,drift*3.)+flow);
        float scratch=n(q*vec2(2.1,4.)-flow*2.8);
        float wave=(ridges-.5)*.87+(scratch-.5)*.16;
        float detail=smoothstep(.003,.088,y);
        float wake=abs(d.x)-.44-.22*max(0.,d.y);
        float foam=(1.-smoothstep(.03,.32,abs(wake+wave*.31)))*
            (1.-smoothstep(1.,8.,d.y))*smoothstep(-2.,.3,d.y);
        float reach=length(d-vec2(oarSide*1.28,1.3+pull*.62));
        float ripple=sin(reach*15.-time*7.)*(1.-smoothstep(.45,2.4,reach))*splash;
        foam=foam*(1.+pull*.65)+max(0.,ripple)*.78;
        wave=wave*(.55+.46*detail+.29*bass)+boat*(.15*ripple+.073*foam);
        vec2 uv=vec2(st.x,2.*line-st.y)+vec2(.011*wave+.0018*(scratch-.5),.058*wave)*detail;
        vec3 reflected=texture2D(mirror,clamp(uv,.002,.998)).rgb;
        float vermilion=smoothstep(.06,.28,reflected.r-reflected.g);
        reflected=mix(reflected,vec3(.895,.871,.836),vermilion*(1.-land));
        vec3 base=sheet(st);
        float cloud=wash(q*vec2(.18,.55)+.87*flow);
        vec3 lake=mix(vec3(.64,.666,.676),vec3(.991,.937,.894),clamp(.71+.49*wave+.4*(cloud-.5),0.,1.));
        lake=mix(lake,lake*vec3(.865,.94,.925),jungle*(.68+.29*cloud));
        float shadow=exp(-dot(d*vec2(1.57,.51),d*vec2(1.57,.51)));
        float under=1.-smoothstep(.3,1.1,length(d*vec2(.69,.34)));
        float silver=1.-smoothstep(.008,.058,abs(st.x-sun().x+wave*.19));
        vec3 color=mix(lake,reflected,clamp(.52+.19*wave+.46*boat*under,0.,1.));
        color-=vec3(.4,.4,.38)*shadow*boat;
        float film=(1.-smoothstep(.0,.49,abs(abs(d.x)-.43)))*(1.-smoothstep(.26,2.8,abs(d.y)));
        color=mix(color,vec3(.16,.13,.17),film*boat*(.5+.4*wave));
        float flicker=smoothstep(.64,.72,ridges+.1*scratch);
        color=mix(color,vec3(1.,.985,.937),clamp(.62*flicker+.22*silver+.29*foam*boat+.14*strings*flicker,0.,.86)*detail);
        float ink=length((st-vec2(.55,.326))*vec2(aspect*2.6,5.25))+.7*(cloud-.5)+.37*wave;
        float pool=(1.-smoothstep(.21,.79,ink))*boat;
        float veil=mix(.04,1.,smoothstep(0.,.027,y));
        color=mix(base,color,mix(pool,veil,land));
        gl_FragColor=vec4(color+grainAt(gl_FragCoord.xy),1.);
    }
`;

export function paintSheet(uniforms, water) {
    const plane = new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
        uniforms,
        vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}',
        fragmentShader: water ? river : sky, depthTest:false, depthWrite:false,
    }));
    plane.renderOrder=water ? -4 : -5;
    plane.frustumCulled=false;
    return plane;
}

const inkWash = paper + `
    uniform sampler2D sheetArt;
    uniform vec4 tile;
    uniform float density,kind,mirrorView,fade;
    varying vec2 v;
    varying vec2 screen;
    varying float altitude;
    void main(){
        vec2 pos=tile.xy + (v-.5)*tile.zw;
        vec3 paint=texture2D(sheetArt,pos).rgb;
        float dark=1.-min(min(paint.r,paint.g),paint.b);
        float cover=smoothstep(.024,.49,dark);
        paint=clamp((paint-1.)/max(.19,cover)+1.,0.,1.);
        if(cover<.01) discard;
        if (jungle>.5) {
            // Narrow vertical strokes of spray break up the two white falls.
            if (kind<.5) {
                float stream=smoothstep(.026,.045,v.y)*(1.-smoothstep(.66,.71,v.y));
                float falls=(1.-smoothstep(.009,.026,abs(abs(v.x-.544)-.025)))*stream;
                float water=n(v*vec2(142.,16.)+vec2(0.,time*5.4));
                float spray=(1.-smoothstep(.04,.24,length((v-vec2(.54,.16))*vec2(.8,1.8))));
                cover=max(cover,falls*.56);
                paint=mix(paint,vec3(.99),falls*(.42+.56*water)+.42*spray);
                paint-=.14*falls*(1.-water);
            }
            paint*=vec3(.88,.97,.94);
        }else if(kind!=2.) {
            paint=mix(paint,vec3(dot(paint,vec3(.27,.6,.13))),.72);
        }
        // The nearest strokes must dissolve into the reach, including
        // in the reflected pass, before they can obscure the little skiff.
        if (jungle<.5 && kind!=2.) {
            cover*=smoothstep(-.08,.34,altitude);
        }
        if (jungle>.5 && kind!=2.) {
            float nearWater=smoothstep(.06,.235,abs(line-screen.y));
            float channel=1.-smoothstep(.07,.4,abs(screen.x-.5));
            cover*=1.-nearWater*channel;
        }
        float paperEdge=wash(pos*89.);
        float fog=wash(vec2(v.x*3.8-.055*time,v.y*31.3+.16*paperEdge));
        float bottom=smoothstep(.012,.25,v.y+(fog-.5)*.13);
        if(kind<1.5 && (jungle<.5 || kind<.5)) cover*=bottom;
        if(jungle>.5 && kind==1.) cover*=smoothstep(.064,.087,v.y);
        if(kind>2.5) cover*=smoothstep(.086,.113,v.y);
        float bleed=n(pos*1024.);
        paint += (.038*(bleed-.5)+.017*(paperEdge-.5));
        vec3 mist=mix(vec3(.986,.949,.929),vec3(.93,.90,.88),mirrorView);
        vec3 color=mix(mist,paint,density);
        color=mix(color,mist,(1.-bottom)*.25*step(kind,1.5));
        gl_FragColor=vec4(color+grainAt(gl_FragCoord.xy)*.72,cover*fade);
    }
`;
// The sprite sheet has white gutters. Separate UV rectangles allow
// translucency without a fringe and keep all layers on one GPU texture.
export function washModel(uniforms, kind) {
    const box = [[.25,.75],[.75,.75],[.25,.25],[.75,.25]][kind];
    const mat = new T.ShaderMaterial({
        uniforms:{...uniforms,kind:{value:kind}, tile:{value:new T.Vector4(...box,.496,.496)},
            density:{value:1},fade:{value:1}},
        vertexShader:`
            varying vec2 v;
            varying vec2 screen;
    varying float altitude;
            void main(){
                v=uv;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
                screen=.5+.5*gl_Position.xy/gl_Position.w;
                altitude=(modelMatrix*vec4(position,1.)).y;
            }
        `,
        fragmentShader:inkWash,transparent:true,depthWrite:false,side:T.DoubleSide,
        forceSinglePass:true,
    });
    return new T.Mesh(new T.PlaneGeometry(1,1),mat);
}

// A mountain-scale landmark on the far side of the valley. A veil of
// horizontal mist hides the base. The same plane is in the reflection pass.
export function monumentModel(u,scene){
    const texture=new T.Texture();
    const material=new T.ShaderMaterial({
        transparent:true,depthWrite:false,
        uniforms:{...u,marble:{value:texture},fade:{value:0}},
        vertexShader:`
            varying vec2 v;
            void main(){
                v=uv;
                gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
            }`,
        fragmentShader:paper+`
            uniform sampler2D marble;
            uniform float fade,mirrorView;
            varying vec2 v;
            void main(){
                vec4 stone=texture2D(marble,v);
                if(stone.a<.012)discard;
                float ink=dot(stone.rgb,vec3(.28,.59,.13));
                float vapor=wash(vec2(v.x*3.1-time*.036,v.y*26.));
                float rising=smoothstep(.08,.57,v.y+.21*(vapor-.5));
                float mask=stone.a*fade*rising*(.935+.115*vapor);
                vec3 shade=mix(vec3(.83,.84,.88),vec3(.71,.82,.77),jungle);
                vec3 color=mix(vec3(.97,.937,.904),shade*ink,.93);
                gl_FragColor=vec4(color+grainAt(gl_FragCoord.xy),mask*(1.-.47*mirrorView));
            }`,
    });
    const mesh=new T.Mesh(new T.PlaneGeometry(1,1),material);
    mesh.renderOrder=-2;
    mesh.visible=false;
    scene.add(mesh);
    return {
        draw(camera,landmark){
            mesh.visible=!!landmark && landmark.alpha>.002;
            if(!mesh.visible)return;
            const {figure,x,height,alpha}=landmark;
            if(!texture.image){
                texture.image=figure;
                texture.needsUpdate=true;
            }
            const depth=238, span=depth/u.lens.value;
            const across=span*u.aspect.value*(x-.5);
            const yaw=camera.rotation.y, sin=Math.sin(yaw), cos=Math.cos(yaw);
            mesh.position.set(camera.position.x+across*cos-depth*sin,
                span*height*.5,camera.position.z-depth*cos-across*sin);
            mesh.rotation.y=yaw;
            mesh.scale.set(height*span*figure.width/figure.height,height*span,1);
            material.uniforms.fade.value=alpha;
        },
        dispose(){texture.dispose();},
    };
}
