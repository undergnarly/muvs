'use strict'
const { test } = require('node:test')
const a = require('node:assert/strict')
const pause = () => new Promise(resolve=>setImmediate(resolve))
function fixture() {
  const locks=[],timers=new Set()
  const env={
    document:{visibilityState:'visible'},
    setTimeout(fn) { timers.add(fn); return fn },
    clearTimeout(fn) { timers.delete(fn) },
    run() { const [fn]=timers; a.ok(fn); timers.delete(fn); fn() },
    navigator:{wakeLock:{request:async kind=>{
      a.equal(kind,'screen')
      const lock=new EventTarget()
      lock.released=false
      lock.release=async()=>{ lock.released=true;lock.dispatchEvent(new Event('release')) }
      locks.push(lock)
      return lock
    }}}
  }
  return {env,locks,timers}
}
test('One lock across duplicate gestures, foregrounds, a revoked sentinel and exit',async()=>{
  const {ScreenGuard}=await import('../public/p/screen.js')
  const {env,locks,timers}=fixture()
  const states=[]
  const g=new ScreenGuard(state=>states.push(state),env)
  g.hold(true);g.refresh();g.hold(true)
  await pause()
  a.equal(locks.length,1)
  a.equal(g.state,'held')
  await locks[0].release()
  a.equal(g.state,'denied')
  a.equal(timers.size,1)
  env.run();await pause()
  a.equal(g.state,'held')
  env.document.visibilityState='hidden'
  g.refresh()
  a.equal(locks[1].released,true)
  a.equal(g.state,'hidden')
  a.equal(timers.size,0)
  env.document.visibilityState='visible'
  g.refresh();g.refresh()
  await pause()
  a.equal(locks.length,3)
  a.equal(g.state,'held')
  g.hold(false)
  a.equal(g.state,'idle')
  a.ok(locks.every(x=>x.released))
  a.equal(timers.size,0)
})
test('A delayed old lock is released without displacing a new one',async()=>{
  const {ScreenGuard}=await import('../public/p/screen.js')
  const {env,locks,timers}=fixture()
  const acquire=env.navigator.wakeLock.request
  let resolve
  env.navigator.wakeLock.request=()=>new Promise(fn=>{resolve=fn})
  const g=new ScreenGuard(()=>{},env)
  g.hold(true);env.run()
  a.equal(g.state,'denied')
  env.navigator.wakeLock.request=acquire
  g.refresh();await pause()
  resolve(await acquire('screen'));await pause()
  a.equal(g.lock,locks[0])
  a.equal(locks[1].released,true)
  a.equal(timers.size,0)
  g.hold(false)
})
test('Denied or unsupported locks give bounded visible warnings',async()=>{
  const {ScreenGuard}=await import('../public/p/screen.js')
  const {env,timers}=fixture()
  const old=env.navigator.wakeLock
  env.navigator.wakeLock=null
  const g=new ScreenGuard(()=>{},env)
  g.hold(true)
  a.equal(g.state,'unsupported')
  env.navigator.wakeLock={request:async()=>{throw Error('power saving')}}
  g.refresh();await pause()
  for(let i=0;i<3;i++) { a.equal(g.state,'denied');env.run();await pause() }
  a.equal(timers.size,0)
  env.navigator.wakeLock=old
  g.refresh();await pause()
  a.equal(g.state,'held')
  g.hold(false)
})
test('Phone trial measures a real gap, uninterrupted playback and missing signal separately',async()=>{
  const {ScreenTrial}=await import('../public/p/screen.js')
  const s=new ScreenTrial()
  a.match(s.summary(),/не обнаружил/)
  s.observe('held',.10)
  a.match(s.summary(),/до конца/)
  s.hide(3,1000);s.hide(4,2000);s.show(13,11000)
  a.equal(s.trips,1);a.equal(s.gap,0)
  a.match(s.summary(),/счётчик шёл/)
  s.hide(18,23000);s.show(18.2,33000)
  a.equal(s.trips,2);a.ok(s.gap>9.7)
  a.match(s.summary(),/прерывалось/)
})
test('Background scheduling is bounded, resumes at the audio clock and never duplicates a packet',async()=>{
  const {BufferDeck}=await import('../public/p/deck.js')
  const starts=[]
  const ctx={currentTime:0,
    createGain:()=>({connect(){},disconnect(){},gain:{setValueAtTime(){},cancelScheduledValues(){}}}),
    createBufferSource:()=>({connect(){},disconnect(){},stop(){},start(t,off){starts.push([t,off])}})}
  const d=new BufferDeck(ctx,{},()=>a.fail(),()=>a.fail())
  d.file={duration:200};d.ready=d.wanted=true
  d.audio={at:t=>Math.floor(t/12),step:12,length:17,
    decode:async(_,i)=>({buffer:{duration:12},at:i*12})}
  await d.play();await pause()
  a.equal(d.nodes.size,3)
  d.background(true);d.background(true);await pause()
  a.equal(d.nodes.size,7)
  a.equal(starts.length,7)
  a.deepEqual(starts.map(z=>+(z[0]-.015).toFixed(3)),[0,12,24,36,48,60,72])
  ctx.currentTime=12.015
  d.nodes.get(0).onended();await pause()
  a.equal(d.nodes.size,7);a.equal(starts.length,8)
  d.background(false)
  ctx.currentTime=15.765
  d.freeze()
  a.ok(Math.abs(d.position-15.75)<.00001)
  d.wanted=true
  await d.play();await pause()
  a.equal(d.nodes.size,3)
  a.ok(Math.abs(starts[8][1]-3.75)<.00001)
  d.close()
  a.equal(d.nodes.size,0)
})
test('A seek before the first play saves the chosen offset and stays silent',async()=>{
  const {SoundDesk}=await import('../public/p/engine.js')
  const {seek}=SoundDesk.prototype
  const marks=[]
  const desk={
    ready:true,playing:false,played:false,done:false,
    now:{position:0,seek(t){this.position=t}},
    change(){marks.push([this.played,this.now.position,this.playing,this.done])}
  }
  for (const guard of ['busy','starting','fading','cue']) {
    desk[guard]=true
    a.equal(seek.call(desk,90),false)
    desk[guard]=false
  }
  desk.ready=false
  a.equal(seek.call(desk,90),false)
  a.deepEqual(marks,[])
  a.equal(desk.played,false)
  desk.ready=true
  a.equal(seek.call(desk,812.8),true)
  a.deepEqual(marks,[[true,812.8,false,false]])
  desk.done=true
  a.equal(seek.call(desk,0),true)
  a.deepEqual(marks.at(-1),[true,0,false,false])
})
