import {AudioLines,Download,Trash2,Volume2,VolumeX} from 'lucide-react';

import {layerNotes} from './pattern';

function PitchLine({layer,pattern}){
  const notes=layerNotes(layer,pattern.bpm);
  const lowest=Math.min(...notes.map(n=>n.key));
  const highest=Math.max(...notes.map(n=>n.key));
  const octave=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  const length=pattern.bars*240/pattern.bpm;
  return <div className="bm-pitches" role="img" aria-label="Распознанные ноты" style={{'--unit':100/pattern.bars+'%'}}>
    {notes.map(({key,start,end},i)=>{
      const pitch=octave[key%12]+(Math.floor(key/12)-1);
      const x=Math.max(0,start)/length*100;
      const width=Math.min(100,end/length*100)-x;
      if(width<=0)return null;
      return <span key={i} title={pitch} style={{left:x+'%',width:width+'%',top:4+30*(highest-key)/Math.max(1,highest-lowest)}}>
        {pitch}
      </span>;
    })}
  </div>;
}
const kinds={bass:'Бас',synth:'Синт',voice:'Голос / FX'};
export function LayerSetup({kind,setKind,duration,bars,disabled}){
  return <fieldset className="bm-additions" disabled={disabled}>
    <div className="bm-pills">{Object.entries(kinds).map(([id,title])=>
      <button key={id} aria-pressed={kind===id} onClick={()=>setKind(id)}>{title}</button>
    )}</div>
    <p>{kind==='voice'?'Запиши любую партию.':'Напой одну мелодию без аккордов. Потом можно включить ноты вместо голоса.'}
      {' '}Бит заиграет при старте записи.</p>
    <small>Один проход · {bars} {bars===1?'такт':bars>=2&&bars<=4?'такта':'тактов'} · {duration.toFixed(1)} с. Запись слоя сохранит изменения бита.</small>
  </fieldset>;
}
export function Layers({pattern,edit,remove,url,disabled}){
  return <fieldset className="bm-additions bm-layers" disabled={disabled}>
    {pattern.layers.map((l,i)=><div className="bm-layer" key={l.id}>
      <b><AudioLines/> {i+1}. {kinds[l.kind]}</b>
      <button aria-pressed={l.muted} onClick={()=>edit(l,{muted:!l.muted})} aria-label={'Заглушить слой '+(i+1)}>{l.muted?<VolumeX/>:<Volume2/>}</button>
      <select value={l.sound} aria-label={'Звук слоя '+(i+1)} onChange={e=>edit(l,{sound:e.target.value})}>
        <option value="voice">Голос</option>
        {!!l.notes.length&&<option value="notes">Ноты ({l.notes.length})</option>}
      </select>
      <label>Уровень <input type="range" min="0" max="150" value={l.gain} onChange={e=>edit(l,{gain:+e.target.value})}/>{l.gain}%</label>
      <label>Сдвиг <input type="range" min="-500" max="500" step="5" value={l.shift} onChange={e=>edit(l,{shift:+e.target.value})}/>{l.shift} мс</label>
      <a aria-label={'Скачать слой '+(i+1)} href={url+'/layers/'+l.id+'?raw=1'} download><Download/></a>
      <button aria-label={'Удалить слой '+(i+1)} onClick={()=>remove(l)}><Trash2/></button>
      {!!l.notes.length&&<PitchLine pattern={pattern} layer={l}/>}
      {l.kind!=='voice'&&!l.notes.length&&<small>Не нашлось устойчивых нот. Голос сохранён.</small>}
    </div>)}
  </fieldset>;
}
