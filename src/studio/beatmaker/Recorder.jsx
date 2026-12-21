import {useEffect,useRef,useState} from 'react';
import {AudioLines,FileAudio,Mic,Square} from 'lucide-react';
import {click} from './audio';
import {clock} from '../studio';

export default function Recorder({instrument,bpm,busy,personal,begin,recording,setRecording,processFile,fail,stopPlayback}){
  const file=useRef(),session=useRef(null),preview=useRef(null);
  const [metronome,setMetronome]=useState(!personal);
  const [pulse,setPulse]=useState(null),[elapsed,setElapsed]=useState(0);
  const [monitor,setMonitor]=useState(false);
  const input=useRef();
  function stopClick(){
    preview.current?.();
    preview.current=null;
    setMonitor(false);setPulse(null);
  }
  useEffect(()=>()=>{
    preview.current?.();
    session.current?.release();
  },[]);
  useEffect(()=>{if(busy||!metronome)stopClick();},[busy,metronome,bpm]);

  async function listen(){
    if(monitor)return stopClick();
    stopPlayback();
    try{
      const ctx=await instrument.ready();
      let at=ctx.currentTime+.02,beat=0;
      const tick=()=>{
        if(at<ctx.currentTime+.05){
          click(ctx,at,beat%4===0);
          setPulse(beat++%4);
          at=Math.max(at+60/bpm,ctx.currentTime);
        }
      };
      tick();
      const timer=setInterval(tick,25);
      preview.current=()=>clearInterval(timer);
      setMonitor(true);setMetronome(true);
    }catch{fail('Не удалось включить метроном. Проверь звук.');}
  }

  async function record(){
    if(session.current){
      const s=session.current;
      if(s.rec?.state==='recording')s.rec.stop();
      else{s.release();setRecording('');setPulse(null);}
      return;
    }
    if(!begin())return;
    stopClick();
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
      fail('Микрофон недоступен в этом браузере. Открой сайт по HTTPS или загрузи файл.');
      return;
    }
    setRecording('permission');setElapsed(0);
    const s={release(){
      clearInterval(s.timer);
      cancelAnimationFrame(s.frame);
      s.stream?.getTracks().forEach(t=>t.stop());
      s.click?.stop();
      if(session.current===s)session.current=null;
    }};
    session.current=s;
    try{
      const ctx=await instrument.ready();
      if(session.current!==s)return;
      const stream=await navigator.mediaDevices.getUserMedia({audio:{
        channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false
      }});
      if(session.current!==s){stream.getTracks().forEach(t=>t.stop());return;}
      s.stream=stream;
      const rec=new MediaRecorder(stream);
      s.rec=rec;
      const chunks=[];
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      rec.onerror=()=>{
        s.release();setPulse(null);setRecording('');
        fail('Запись прервалась. Проверь микрофон.');
      };
      rec.onstop=()=>{
        if(session.current!==s)return;
        s.release();setPulse(null);setRecording('');
        const audio=new Blob(chunks,{type:rec.mimeType||chunks[0]?.type});
        if(audio.size)processFile(audio,metronome);
        else fail('Запись пустая. Проверь микрофон и попробуй ещё раз.');
      };
      const analyser=ctx.createAnalyser();
      analyser.fftSize=512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const wave=new Uint8Array(512);
      const meter=()=>{
        analyser.getByteTimeDomainData(wave);
        if(input.current)input.current.style.transform='scaleX('+Math.min(1,Math.max(...wave.map(v=>Math.abs(v-128)))/84)+')';
        s.frame=requestAnimationFrame(meter);
      };
      meter();
      let count=metronome?-4:0,at=ctx.currentTime;
      const tick=()=>{
        if(ctx.currentTime>=at){
          if(count===0){
            rec.start();
            s.started=ctx.currentTime;
            setRecording('live');
          }
          if(metronome){
            s.click=click(ctx,ctx.currentTime,count%4===0);
            setPulse((count+4)%4);
            if(count<0)setRecording(String(-count));
          }
          count++;at+=60/bpm;
        }
        if(rec.state==='recording'){
          const sec=ctx.currentTime-s.started;
          setElapsed(Math.floor(sec));
          if(sec>=(personal?5:59))rec.stop();
        }
      };
      tick();s.timer=setInterval(tick,12);
    }catch(e){
      if(session.current!==s)return;
      s.release();setRecording('');setPulse(null);
      fail(e.name==='NotAllowedError'?'Разреши микрофон в настройках сайта или загрузи файл.':'Не удалось включить микрофон. Можно загрузить запись из диктофона.');
    }
  }
  const live=recording==='live';
  return <div className="bm-rec">
    <div className="bm-inputs">
      <button className={'bm-mic'+(recording?' active':'')} disabled={busy} onClick={record}>
        {recording?<Square fill="currentColor"/>:<Mic/>}
        {live?'Стоп '+clock(elapsed):recording?'Отмена':personal?'Пример':'Записать'}
      </button>
      <button disabled={busy||!!recording} onClick={()=>file.current.click()}><FileAudio/>Файл</button>
      <input ref={file} type="file" hidden accept="audio/*,.m4a,.wav,.mp3,.ogg,.webm" onChange={e=>{
        const item=e.target.files[0];e.target.value='';
        if(item&&begin()){stopClick();processFile(item,false);}
      }}/>
      <div className="bm-click">
        <button onClick={()=>setMetronome(!metronome)} disabled={busy||!!recording} aria-pressed={metronome} title="Метроном и четыре доли отсчёта">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M3 20h18L15 4H9zm9-4 9-13M5 16h14"/></svg>Метроном
        </button>
        <button onClick={listen} disabled={busy||!!recording} title="Послушать метроном" aria-label="Послушать метроном" aria-pressed={monitor}>
          {[0,1,2,3].map(n=><i className={pulse===n?'now':''} key={n}/>)}
        </button>
      </div>
    </div>
    <div className="bm-tip" aria-live="polite">
      {recording?<><AudioLines/>{live?'Идёт запись':recording==='permission'?'Разреши доступ к микрофону':'Вступай через '+recording}
        <span className="bm-level"><i ref={input}/></span></>:
        personal&&!metronome?'Начни сразу после нажатия «Пример».':metronome?'Вступай после четырёх кликов. В наушниках метроном не попадёт в запись.':'Без отсчёта. Темп определится по записи.'}
    </div>
  </div>;
}
