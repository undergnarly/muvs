const {test}=require('node:test');
const assert=require('node:assert/strict');
const {detect}=require('./analysis');
const {examples,identify}=require('./personal');
function example(freq){
  const pcm=new Float32Array(32000);
  for(let n=0;n<4;n++)for(let i=0;i<2000;i++)pcm[400+n*8000+i]=Math.sin(i*Math.PI*freq/8000)*Math.exp(-i/350);
  return pcm;
}
test('personal timbre wins over the generic label, unrelated sounds fall back',()=>{
  const profiles={clap:examples(example(4300)),bass:examples(example(120))};
  assert.equal(profiles.clap.length,4);
  assert.equal(identify(detect(example(4320))[0],profiles).lane,'clap');
  assert.equal(identify(detect(example(122))[0],profiles).lane,'bass');
  assert.equal(identify(detect(example(1120))[0],profiles),null);
});
