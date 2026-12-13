// Mono energy distribution. Use the same 24 kHz rate, 2048-sample Hann windows
// and band edges as the offline inventory. Never send the reference to the API.
export function energyBands(channels) {
    const n=2048, blocks=Math.floor(channels[0].length/n);
    const totals=[0,0,0,0,0];
    if (!blocks)return totals;
    const real=new Float64Array(n),imag=new Float64Array(n);
    const hann=Float64Array.from(real,(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1)));
    const rev=Uint16Array.from(real,(_,i)=>{
        let k=0;for(let m=1;m<n;m*=2){k=k*2+(i&1);i>>=1;}return k;
    });
    for(let frame=0;frame<blocks;frame+=Math.max(1,Math.ceil(blocks/512))){
        imag.fill(0);
        for(let j=0;j<n;j++){
            const at=frame*n+j;
            real[rev[j]]=hann[j]*(channels.length===1?channels[0][at]:(channels[0][at]+channels[1][at])*.5);
        }
        for(let len=2;len<=n;len*=2){
            const half=len/2,cs=Math.cos(-2*Math.PI/len),sn=Math.sin(-2*Math.PI/len);
            for(let i=0;i<n;i+=len){
                let x=1,y=0;
                for(let k=i;k<i+half;k++){
                    const b=k+half,r=real[b]*x-imag[b]*y,q=real[b]*y+imag[b]*x;
                    real[b]=real[k]-r;imag[b]=imag[k]-q;
                    real[k]+=r;imag[k]+=q;
                    const tmp=x; x=x*cs-y*sn; y=tmp*sn+y*cs;
                }
            }
        }
        for(let j=3;j<n/2;j++){
            const hz=j*24000/n;
            totals[hz<80?0:hz<250?1:hz<1000?2:hz<4500?3:4]+=real[j]**2+imag[j]**2;
        }
    }
    const sum=totals.reduce((a,b)=>a+b,0);
    return totals.map(x=>sum?Math.round(x/sum*1000)/10:0);
}
export async function analyzeBlob(blob){
    if(blob.size>130*1024*1024)throw new Error('Файл слишком большой');
    const ctx=new OfflineAudioContext(1,1,24000);
    const buf=await ctx.decodeAudioData(await blob.arrayBuffer());
    const channels=Array.from({length:Math.min(2,buf.numberOfChannels)},(_,i)=>buf.getChannelData(i));
    const samples=channels[0],stride=Math.max(1,Math.floor(samples.length/480));
    const peaks=Array.from({length:480},(_,i)=>{
        let p=0;
        for(let j=i*stride;j<Math.min((i+1)*stride,samples.length);j+=3)p=Math.max(p,Math.abs(samples[j]));
        return p;
    });
    const peak=Math.max(.001,...peaks);
    return {duration:buf.duration,wave:peaks.map(n=>Math.round(100*(n/peak)**.64)),spectrum:energyBands(channels)};
}
