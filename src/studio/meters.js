// Measure the unmodified deck output in parallel. Never feed the meter path to the speakers.
const size=8192,graphs=new WeakMap();
let engine;
export function listen(players){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)throw Error('Web Audio недоступен');
    if(!engine||engine.state==='closed')engine=new Context();
    const ctx=engine;
    const ready=ctx.resume();
    players.forEach(audio=>{
        if(graphs.has(audio))return;
        const input=ctx.createMediaElementSource(audio);
        input.connect(ctx.destination);
        const split=ctx.createChannelSplitter(2);
        const meter=()=>{
            const m=ctx.createAnalyser();
            m.fftSize=size;m.minDecibels=-130;m.maxDecibels=8;m.smoothingTimeConstant=0;
            return m;
        };
        const l=meter(),r=meter(),wave=meter();
        input.connect(split);split.connect(l,0);split.connect(r,1);input.connect(wave);
        const filters=Array.from({length:2},()=>{
            const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=122;f.Q.value=-3;return f;
        });
        const sub=meter();
        input.connect(filters[0]);filters[0].connect(filters[1]);filters[1].connect(sub);
        graphs.set(audio,{l,r,wave,sub,ctx,input});
    });
    return ready;
}
export function forget(players){
    for(const el of players){
        const g=graphs.get(el);
        if(g){g.input.disconnect();graphs.delete(el);}
    }
}
export function resumeMeters(el){
    const ctx=graphs.get(el)?.ctx;
    if(ctx&&ctx.state!=='running')ctx.resume().catch(()=>{});
}
// Find ascending bass crossings, check consistency, then draw unfiltered PCM at the same times.
export function pitchWindow(data,rate){
    let peak=0;
    for(let i=data.length-1;i>=data.length-Math.min(data.length,Math.ceil(rate*.12));i--)peak=Math.max(peak,Math.abs(data[i]));
    if(peak<.00008)return null;
    const crosses=[];
    let armed=false;
    for(let i=1;i<data.length;i++){
        if(data[i]<-peak*.13)armed=true;
        if(armed&&data[i-1]<=0&&data[i]>0){
            crosses.push(i-data[i]/(data[i]-data[i-1]));armed=false;
        }
    }
    const [a,b,c]=crosses.slice(-3);
    if(!Number.isFinite(c)||c<data.length-rate/22)return null;
    const hz=2*rate/(c-a);
    if(hz<24||hz>132||Math.abs((b-a)-(c-b))>.22*(c-a))return null;
    return {from:Math.round(a),to:Math.round(c),hz};
}
const floor=-39,ceiling=12;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const frequencies=Array.from({length:29},(_,i)=>1000*2**((i-16)/3));
function fit(canvas){
    const d=Math.min(window.devicePixelRatio||1,2);
    const w=Math.round(canvas.clientWidth),h=Math.round(canvas.clientHeight);
    if(!w||!h)return null;
    if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
        canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
    }
    const p=canvas.getContext('2d');p.setTransform(d,0,0,d,0,0);
    p.lineJoin='round';p.font='10px system-ui';p.lineWidth=1;
    return {p,w,h};
}
const stroke=(p,coords,color,width=1)=>{
    p.beginPath();coords.forEach(([x,y],i)=>i?p.lineTo(x,y):p.moveTo(x,y));
    p.lineWidth=width;p.strokeStyle=color;p.stroke();
};
const ink='#cfff52',lav='#b29afb',grid='#393b45',muted='#b9bbcd';
function range(values,f0,f1,step){
    let sum=0;
    for(let j=Math.ceil(f0/step);j<Math.min(values.length,Math.ceil(f1/step));j++)sum+=values[j];
    return sum;
}
export function display({spec,scope,history,pitch,player,curve}){
    const levels=new Float32Array(29),peaks=new Float32Array(29).fill(floor);
    const a=new Float32Array(size/2),b=new Float32Array(size/2),sub=new Float32Array(size),raw=new Float32Array(size);
    const trail=document.createElement('canvas');trail.width=29;trail.height=120;
    const strip=trail.getContext('2d');
    let next=0,base=0,prior,t0=-1,frame=0,previous='',lineAt=0;
    function tick(ms){
        frame=requestAnimationFrame(tick);
        if(ms<next||document.hidden)return;
        next=ms+40;
        const el=player.current,g=graphs.get(el);
        if(!g||!el)return;
        const {l,r,wave,sub:bass,ctx}=g;
        const s=fit(spec),o=fit(scope),h=fit(history);
        if(!s||!o||!h)return;
        const changed=prior!==el||previous!==el.src||Math.abs(el.currentTime-t0)>.6;
        if(changed){
            base=0;peaks.fill(floor);levels.fill(0);strip.clearRect(0,0,29,120);prior=el;previous=el.src;
        }
        if(!changed&&el.paused&&t0===el.currentTime&&t0>0)return;
        t0=el.currentTime;
        const rate=ctx.sampleRate,step=rate/size;
        l.getFloatFrequencyData(a);r.getFloatFrequencyData(b);
        for(let i=0;i<a.length;i++)a[i]=(10**(a[i]/10)+10**(b[i]/10))*.5;
        const mid=range(a,250,2000,step),active=!el.paused&&mid>1e-12;
        if(active)base=base ? .965*base+.035*mid:mid;
        const db=frequencies.map((f,i)=>{
            const amp=range(a,f/2**(1/6),f*2**(1/6),step);
            levels[i]=active ? .76*levels[i]+.24*amp:0;
            const n=active?10*Math.log10(Math.max(1e-10,levels[i]/base)):floor;
            peaks[i]=Math.max(floor,n,peaks[i]-.26);
            return n;
        });
        const {p,w,h:height}=s, inner=w-39;
        const x=i=>30+(i+.5)*inner/29, y=v=>4+(height-24)*(ceiling-clamp(v,floor,ceiling))/(ceiling-floor);
        p.clearRect(0,0,w,height);
        for(const level of [10,0,-10,-20,-30]){
            stroke(p,[[29,y(level)],[w-5,y(level)]],grid);
            p.fillStyle=muted;p.fillText(String(level),3,y(level)+3);
        }
        for(const i of [1,4,7,10,13,16,19,22,25,28]){
            if(w<430&&i%2===0)continue;
            const f=frequencies[i],label=f<1000?String(Math.round(f)):Math.round(f/1000)+'k';
            p.fillStyle=muted;p.fillText(label,x(i)-p.measureText(label).width/2,height-4);
        }
        const trace=(v,color,width)=>stroke(p,Array.from(v,(lev,i)=>[x(i),y(lev)]),color,width);
        if(curve)trace(curve,lav,1.8);
        if(active){
            trace(db,ink,2);
            peaks.forEach((db,i)=>{p.fillStyle='#fff';p.fillRect(x(i)-1.7,y(db)-1,3.4,1.5);});
        }
        if(ms-lineAt>=70&&!el.paused){
            lineAt=ms;strip.drawImage(trail,0,1,29,119,0,0,29,119);
            db.forEach((v,i)=>{
                const t=clamp((v-floor)/(ceiling-floor),0,1);
                strip.fillStyle='hsl('+(270-196*t)+' 68% '+(7+t*62)+'%)';strip.fillRect(i,119,1,1);
            });
        }
        h.p.clearRect(0,0,h.w,h.h);h.p.drawImage(trail,30,0,h.w-39,h.h);
        bass.getFloatTimeDomainData(sub);wave.getFloatTimeDomainData(raw);
        const windowed=el.paused?null:pitchWindow(sub,rate);
        const c=o.p;
        c.clearRect(0,0,o.w,o.h);
        stroke(c,[[0,o.h/2],[o.w,o.h/2]],grid);stroke(c,[[o.w/2,0],[o.w/2,o.h]],grid);
        if(!windowed){
            pitch.textContent=el.paused?'Пауза':'Нет устойчивого саба';
            return;
        }
        const {from,to,hz}=windowed;
        pitch.textContent=hz.toFixed(1).replace('.',',')+' Гц · 2 периода';
        let peak=.00001;
        for(let j=from;j<=to;j++)peak=Math.max(peak,Math.abs(raw[j]));
        const points=[];
        for(let j=from;j<=to;j++)points.push([(j-from)*o.w/(to-from),o.h*(.5-.46*raw[j]/peak)]);
        stroke(c,points,ink,1.2);
    }
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
}
