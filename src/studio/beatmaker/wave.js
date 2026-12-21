// Keep sample decoding and offline rendering on the native kit clock, even
// when a headset switches the hardware output to a low-rate call profile.
export const kitRate=44100;

export function wave24(audio){
  const bytes=audio.length*6;
  const view=new DataView(new ArrayBuffer(44+bytes));
  const label=(at,str)=>[...str].forEach((c,i)=>view.setUint8(at+i,c.charCodeAt(0)));
  label(0,'RIFF');view.setUint32(4,36+bytes,true);label(8,'WAVEfmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,2,true);
  view.setUint32(24,audio.sampleRate,true);view.setUint32(28,audio.sampleRate*6,true);
  view.setUint16(32,6,true);view.setUint16(34,24,true);label(36,'data');
  view.setUint32(40,bytes,true);

  // Never boost a quiet take. Reserve 1 dB of headroom with one constant
  // trim across both channels, without changing transients or relative levels.
  const channels=[audio.getChannelData(0),audio.getChannelData(1)];
  let peak=0;
  for(const pcm of channels)for(let i=0;i<pcm.length;i++)peak=Math.max(peak,Math.abs(pcm[i]));
  const scale=8388608*Math.min(1,10**(-1/20)/(peak||1));
  for(let ch=0;ch<2;ch++){
    const pcm=channels[ch];
    for(let i=0,at=44+3*ch;i<pcm.length;i++,at+=6){
      const s=Math.round(pcm[i]*scale);
      view.setUint16(at,s&65535,true);
      view.setUint8(at+2,s>>16);
    }
  }
  return new Blob([view.buffer],{type:'audio/wav'});
}
