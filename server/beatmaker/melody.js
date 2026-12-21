// A single hummed voice, evaluated every 20 ms. Normalize for the local level,
// reject unpitched frames, choose the first strong correlation peak and group notes.
function melody(pcm) {
  const input=new Float32Array(pcm.length>>1);
  for(let i=0;i<input.length;i++)input[i]=(pcm[2*i]+pcm[2*i+1])*.5;
  const pitches=[];
  for(let i=0;i+440<=input.length;i+=160){
    let sum=0;
    for(let j=0;j<300;j++)sum+=input[i+j]**2;
    let key=0;
    if(sum>.0008){
      const r=new Float32Array(141);
      for(let lag=1;lag<=140;lag++){
        let corr=0,energy=0;
        for(let j=0;j<300;j+=2){
          const a=input[i+j],b=input[i+j+lag];
          corr+=a*b;
          energy+=a*a+b*b;
        }
        r[lag]=2*corr/(energy+1e-12);
      }
      const threshold=Math.max(.71,Math.max(...r)*.89);
      for(let k=10;k<140;k++){
        if(r[k]<threshold||r[k]<r[k-1]||r[k]<r[k+1])continue;
        const lag=k+.5*(r[k-1]-r[k+1])/(r[k-1]-2*r[k]+r[k+1]||1);
        key=Math.round(69+12*Math.log2(8000/lag/440));break;
      }
    }
    pitches.push(key);
  }
  const notes=[];
  for(let i=0;i<pitches.length;i++){
    const key=pitches.slice(Math.max(0,i-1),i+2).sort((a,b)=>a-b)[1];
    if(!key)continue;
    const prev=notes.at(-1);
    if(prev&&prev.key===key&&prev.end>=i-1)prev.end=i+1;
    else notes.push({key,start:i,end:i+1});
  }
  return notes.filter(n=>n.end-n.start>=4).map(n=>({key:n.key,ms:n.start*20,duration:(n.end-n.start)*20}));
}
module.exports=melody;
