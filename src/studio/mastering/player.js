// The same AudioContext clock drives both buffers. Only gain changes on A/B.
function integrated(energy){
    const powers=[];
    for(let i=0;i+20<=energy.length;i+=5){
        let sum=0;for(let j=i;j<i+20;j++)sum+=energy[j];
        if(sum/20>10**((-70+.691)/10))powers.push(sum/20);
    }
    if(!powers.length)return null;
    const mean=list=>list.reduce((a,b)=>a+b,0)/list.length;
    const gate=mean(powers)*.1;
    return -.691+10*Math.log10(mean(powers.filter(v=>v>gate)));
}
export function levels(stats,matched){
    if(!matched)return [1,1];
    const loudness=stats.map(s=>integrated(s.energy));
    if(!loudness.every(Number.isFinite))throw Error('Не удаётся измерить громкость пары');
    const target=Math.min(-16,...loudness);
    const gain=loudness.map(x=>10**((target-x)/20));
    const scale=1/Math.max(1,...gain.map((v,i)=>v*stats[i].rawPeak*1.025));
    return gain.map(x=>x*scale);
}
function paint(stats,delays,len){
    const bins=600;
    const envelope=Array.from({length:bins},(_,i)=>Math.max(...stats.map(({peak,duration},k)=>{
        const start=Math.floor(peak.length*(delays[k]+i*len/bins)/duration);
        const end=Math.ceil(peak.length*(delays[k]+(i+1)*len/bins)/duration);
        let level=0;
        for(let j=start;j<Math.min(end,peak.length);j++)level=Math.max(level,peak[j]);
        return level;
    })));
    const max=Math.max(.001,...envelope);
    return envelope.map(x=>Math.max(.012,(x/max)**.78));
}
export class PairPlayer {
    constructor(){
        this.buffers=[];this.side=0;this.position=0;this.range=[0,0];this.loop=false;
        this.stopper=new AbortController();this.alive=true;this.heard=[0,0];this.volume=.8;
    }
    setVolume(value){
        this.volume=value;
        if(this.master)this.master.gain.value=value;
    }
    async prepare(url,matched){
        this.context=new AudioContext({latencyHint:'playback'});
        this.master=this.context.createGain();this.master.gain.value=this.volume;
        this.master.connect(this.context.destination);
        const worker=this.worker=new Worker(new URL('./alignment.worker.js',import.meta.url),{type:'module'});
        const ask=(data,files=[])=>new Promise((resolve,reject)=>{
            worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data.data);
            worker.onerror=()=>reject(Error('Не загрузился анализатор'));
            worker.postMessage(data,files);
        });
        const stats=[];
        try{
            for(const key of [0,1]){
                const response=await fetch(url+'/'+key,{cache:'no-store',signal:this.stopper.signal});
                if(response.status===401)window.dispatchEvent(new Event('studio-expired'));
                if(!response.ok)throw Error('Пара изменилась или недоступна. Обнови страницу');
                const buffer=await this.context.decodeAudioData(await response.arrayBuffer());
                if(!this.alive)throw Error('Отменено');
                this.buffers.push(buffer);
                const channels=Array.from({length:Math.min(buffer.numberOfChannels,2)},(_,i)=>buffer.getChannelData(i).slice().buffer);
                stats.push(await ask({type:'analyse',key,channels,fs:buffer.sampleRate},channels));
            }
            const sync=await ask({type:'align',base:0,other:1});
            this.gain=levels(stats,matched);
            this.stats=stats;this.reliable=sync.reliable;
            this.auto=sync.reliable?sync.offset:0;
            this.offset(this.auto);
            return this;
        }finally{worker.terminate();this.worker=null;}
    }
    offset(value){
        this.pause();
        this.delay=[Math.max(0,-value),Math.max(0,value)];
        this.duration=Math.min(...this.buffers.map((b,i)=>b.duration-this.delay[i]));
        this.wave=paint(this.stats,this.delay,this.duration);
        this.range=[0,this.duration];this.position=0;this.heard=[0,0];
    }
    cursor(){
        if(!this.sources)return this.position;
        const [a,b]=this.range,dt=Math.max(0,this.context.currentTime-this.began);
        const pos=this.position+dt;
        return this.loop?a+(pos-a)%(b-a):Math.min(b,pos);
    }
    tally(){
        if(!this.sources||this.context.state!=='running')return;
        const end=this.loop?this.context.currentTime:Math.min(this.context.currentTime,this.began+this.range[1]-this.position);
        this.heard[this.side]+=Math.max(0,end-this.since);this.since=end;
    }
    pause(){
        this.requestId={};
        if(!this.sources)return;
        this.tally();this.position=this.cursor();
        for(const {node,gain} of this.sources){node.stop();node.disconnect();gain.disconnect();}
        this.sources=null;
    }
    async play(){
        this.pause();const request=this.requestId,ctx=this.context;
        await ctx.resume();
        if(!this.alive||request!==this.requestId)return;
        const [a,b]=this.range;
        if(this.position>=b-.01||this.position<a)this.position=a;
        const when=ctx.currentTime+.03;
        this.sources=this.buffers.map((buffer,i)=>{
            const node=ctx.createBufferSource(),gain=ctx.createGain(),delay=this.delay[i];
            node.buffer=buffer;node.loop=this.loop;node.loopStart=a+delay;node.loopEnd=b+delay;
            node.connect(gain);gain.connect(this.master);gain.gain.value=this.side===i?this.gain[i]:0;
            if(this.loop)node.start(when,this.position+delay);
            else node.start(when,this.position+delay,b-this.position);
            return {node,gain};
        });
        this.began=when;this.since=when;
    }
    monitor(side){
        if(this.side===side)return;
        this.tally();this.side=side;
        const now=this.context.currentTime;
        this.sources?.forEach(({gain},i)=>{
            const g=gain.gain;
            if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(now);
            else {const value=g.value;g.cancelScheduledValues(now);g.setValueAtTime(value,now);}
            g.linearRampToValueAtTime(i===side?this.gain[i]:0,now+.008);
        });
    }
    seek(where,range=this.range,loop=this.loop){
        const had=!!this.sources;
        this.pause();this.range=range;this.loop=loop;
        this.position=Math.min(range[1],Math.max(range[0],where));
        if(had)return this.play();
    }
    close(){
        this.alive=false;this.stopper.abort();this.worker?.terminate();
        this.pause();this.buffers=[];this.context?.close().catch(()=>{});
    }
}
