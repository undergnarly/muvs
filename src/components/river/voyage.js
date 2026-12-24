import * as T from 'three';
import atlasUrl from './sumi.webp';
import jungleUrl from './jungle.webp';
import { profile } from './sound';
import { skyWave } from './skyWave';
import { lagoon } from './lagoon';
import { bend, clamp, course, dynamics, headingAt, helm, ease, mix, stages, steer } from './current';
import { ricePaper, paintSheet, monumentModel } from './ink';
import { monument } from './monument';
import { valley } from './valley';
import { skiff, flock } from './boat';
import { shoals } from './shoals';
import { passages } from './passages';
import { pulse as rhythmPulse } from './pulse';

export async function prepare(url, kind) {
    const wave=skyWave(url);
    const jungle=kind==='dub';
    const image=new Image();
    image.src=jungle?jungleUrl:atlasUrl;
    const [,data]=await Promise.all([image.decode(),profile(url)]);
    return { mount: (canvas,journey,transport,ru)=>mount(canvas,transport,image,data,jungle,ru,wave) };
}

function mount(canvas,transport,image,data,jungle,ru,wave) {
    const mobile=matchMedia('(pointer: coarse)').matches;
    const context=canvas.getContext('webgl2',{antialias:!mobile,alpha:false});
    if(!context)throw new Error('No WebGL 2');
    const renderer=new T.WebGLRenderer({canvas,context,alpha:false});
    const camera=new T.PerspectiveCamera(50,1,.1,350);
    const scene=new T.Scene();
    const atlas=new T.Texture(image);
    atlas.needsUpdate=true;
    const mirror=new T.WebGLRenderTarget(1,1);
    const pitch=new T.DataTexture(wave.pixels,wave.pixels.length,1,T.RedFormat);
    pitch.magFilter=pitch.minFilter=T.LinearFilter;
    pitch.needsUpdate=true;
    const u={
        pitch:{value:pitch},waveSize:{value:new T.Vector2(wave.count,1)},
        jungle:{value:Number(jungle)},hullScale:{value:1},
        sheetArt:{value:atlas},grain:{value:ricePaper()},mirror:{value:mirror.texture},
        heading:{value:0},eye:{value:new T.Vector3()},skiff:{value:new T.Vector2()},angle:{value:0},
    };
    for(const key of ['time','pixel','aspect','line','lens','bass','strings','day','land','boat','mirrorView','pull','splash','oarSide'])u[key]={value:0};
    const sky=paintSheet(u,false), water=paintSheet(u,true);
    const birds=flock(u);
    const landmark=monument(), statue=monumentModel(u,scene);
    const path=jungle?bend:course;
    const river=jungle?lagoon(scene,u):valley(scene,u);
    const {group:hull,row:moveOar}=skiff(u);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    scene.add(sky,water,birds,hull);

    const rhythm=rhythmPulse(canvas,transport,jungle?'dub':'koto',ru);
    const rocks=shoals(scene,u,path,rhythm.game);
    const landmarks=passages(rhythm.game,jungle);
    const bridges=new Map();
    for(const [kind,sheet] of landmarks.sheets){
        const map=new T.CanvasTexture(sheet);
        map.colorSpace=T.SRGBColorSpace;
        const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
        const mesh=new T.Mesh(new T.PlaneGeometry(20,10),material);
        scene.add(mesh);
        bridges.set(kind,mesh);
    }
    let target=0,pan=0,rudder=0,pointer;
    const controls=new AbortController();
    const listen=(name,fn)=>canvas.addEventListener(name,fn,{signal:controls.signal});
    listen('pointerdown',e=>{
        if(!e.isPrimary || e.button!==0)return;
        pointer={x:e.clientX,id:e.pointerId};
        canvas.setPointerCapture(e.pointerId);
    });
    listen('pointermove',e=>{
        if(pointer?.id!==e.pointerId)return;
        target=steer(target,(e.clientX-pointer.x)*1.35/Math.min(900,canvas.clientWidth));
        pointer.x=e.clientX;
    });
    for(const event of ['lostpointercapture','pointerup','pointercancel'])listen(event,e=>{
        if(e.pointerId===pointer?.id)pointer=null;
    });
    listen('keydown',e=>{
        if(e.key==='ArrowLeft'||e.key==='ArrowRight') {
            e.preventDefault();
            target=steer(target,e.key==='ArrowLeft'?-.25:.25);
        }
    });

    let w,h;
    function resize(){
        w=canvas.clientWidth;h=canvas.clientHeight;
        const pixel=Math.min(devicePixelRatio,mobile?1.5:2,Math.sqrt((mobile?910000:1840000)/(w*h)));
        renderer.setPixelRatio(pixel);
        renderer.setSize(w,h,false);
        const reflection=mobile?.51:.67;
        mirror.setSize(Math.round(w*pixel*reflection),Math.round(h*pixel*reflection));
        u.pixel.value=pixel;
        u.waveSize.value.y=h;
        u.aspect.value=camera.aspect=w/h;
        u.lens.value=clamp(1.03+.09*(w/h-.48),.99,1.16);
        camera.fov=T.MathUtils.radToDeg(2*Math.atan(.5/u.lens.value));
    }

    // A handoff mid-song skips the empty sky, never the scored course.
    let frame,prev,clock=(jungle?1.2:2.6)+transport.audioTime(),previousAudio,previousPlaying;
    function paint(now){
        frame=requestAnimationFrame(paint);
        if (document.hidden || !canvas.clientWidth || !canvas.clientHeight) return;
        if(mobile && now-prev<30)return;
        const change=w!==canvas.clientWidth || h!==canvas.clientHeight;
        if(change)resize();
        const playing=transport.snapshot().playing;
        const audio=transport.audioTime();
        const still=reduced.matches;
        const row=rhythm.update(audio,still,target);
        if(!change && (clock>=3.9 || still) && (!playing && previousAudio===audio) &&
            Math.abs(target-pan)<.001 && Math.abs(rudder)<.001 && previousPlaying===playing) return;
        previousPlaying=playing;
        if(wave.update(audio,still)){
            u.waveSize.value.x=wave.count;
            pitch.needsUpdate=true;
        }
        const dt=clamp((now-(prev??now))*.001,0,.085);
        prev=now;
        const audioStep=audio-(previousAudio??audio);
        previousAudio=audio;
        // A seek should change light and dynamics immediately, never send
        // the camera through metres of scenery in one frame.
        if(clock<3.9) clock+=dt;
        else if(playing && audioStep>0) clock+=audioStep>.36?dt:audioStep;
        const t=still?25:clock;
        const stage=jungle ? {
            sun:ease(.8,4,t), boat:ease(1.2,4.2,t), turn:1, approach:1,
            mist:ease(.9,5.5,t), banks:ease(2.1,6.5,t), flowers:ease(3.2,8,t),
        } : stages(t);
        const a=u.aspect.value, lens=u.lens.value;
        const pulse=still ? 0 : dynamics(data,audio,0);
        const notes=still ? 0 : dynamics(data,audio,1);
        const approach=(v,x,rate)=>mix(v,x,1-Math.exp(-rate*dt));
        u.bass.value=approach(u.bass.value,pulse,5.3);
        u.strings.value=approach(u.strings.value,notes,7.3);
        u.land.value=stage.mist;
        u.boat.value=stage.boat;
        u.day.value=stage.sun;
        u.time.value=t;
        const motion=stage.approach;
        u.pull.value=row.power;
        u.splash.value=row.ripple;
        u.oarSide.value=row.side;
        const s=rhythm.game.distance;
        rocks(s,stage.banks);
        for(const mesh of bridges.values())mesh.visible=false;
        landmarks.visit(s,({at,kind},ahead,alpha)=>{
            const mesh=bridges.get(kind);
            mesh.visible=stage.banks>.01;
            mesh.position.set(path(at),5,-at);
            mesh.renderOrder=188;
            mesh.material.opacity=alpha*stage.banks*.95;
        });
        const before=pan;
        pan=rhythm.game.pan;
        rudder=still?0:helm(rudder,dt?(pan-before)/dt:0,dt);
        const steering=pan*mix(.64,2.45,motion);
        const boatX=path(s)+steering;
        const yaw=-1.44*(1-stage.turn) - stage.turn*Math.atan((path(s+2)-path(s-2))*.25)
            - rudder*mix(.32,1,stage.turn) + .046*Math.sin(.43*t);
        const waterline=mix(.52,.568,motion);
        const boatLine=mix(.326,.324,motion)+.008*row.power;
        const start=4.85*lens/Math.min(a*.159,.118);
        const d=mix(start,clamp(8.2*lens/a,13.6,20.5),motion);
        // Keep the apparent scale close to the opening silhouette while
        // revealing the banks. Give the wake the same world-space scale.
        const scale=d/start*mix(1,jungle?1.54:1.18,motion);
        u.hullScale.value=scale;
        hull.scale.setScalar(scale);
        const cm=1-.5*motion;
        const heading=jungle?0:motion*headingAt(s,d);
        u.heading.value=heading;
        camera.rotation.y=-heading;
        camera.position.set(path(s)+steering*cm-(1-motion)*.054*d*a/lens-d*Math.sin(heading),
            (waterline-boatLine)*d/lens,d*Math.cos(heading)-s);
        camera.updateProjectionMatrix();
        // Off-axis framing keeps a perfectly level horizon in both passes.
        camera.projectionMatrix.elements[9]=1-2*waterline;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        u.eye.value.copy(camera.position);
        u.line.value=waterline;
        u.skiff.value.set(boatX,-s);
        u.angle.value=yaw;
        hull.visible=stage.boat>.001;
        hull.position.set(boatX,scale*(-.042+.011*Math.sin(t*1.73)+.009*u.bass.value),-s);
        hull.rotation.set(.013*Math.cos(t*1.4)+row.power*.024,yaw,.027*Math.sin(t*1.2)-.099*rudder-.047*row.hand*row.dip,'YXZ');
        moveOar(row);
        statue.draw(camera,landmark(jungle,a,t,s,pan,heading,stage.mist,still));
        river.draw(camera,t,s,stage,pan);

        if(hull.visible){
            // Render the landscape from below the surface. The water pass
            // reflects it around the horizon and breaks it into brush strokes.
            water.visible=false;
            u.mirrorView.value=1;
            camera.position.y*=-1;
            renderer.setRenderTarget(mirror);
            renderer.render(scene,camera);
            renderer.setRenderTarget(null);
            camera.position.y*=-1;
            u.mirrorView.value=0;
            water.visible=true;
        }else water.visible=false;

        renderer.render(scene,camera);

    }
    frame=requestAnimationFrame(paint);
    return ()=>{
        controls.abort();
        rhythm.dispose();
        cancelAnimationFrame(frame);
        const materials=new Set();
        scene.traverse(o=>{o.geometry?.dispose();if(o.material)materials.add(o.material);});
        materials.forEach(m=>m.dispose());
        for(const mesh of bridges.values())mesh.material.map.dispose();
        u.grain.value.dispose();
        pitch.dispose();

        statue.dispose();
        atlas.dispose();
        mirror.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
    };
}
