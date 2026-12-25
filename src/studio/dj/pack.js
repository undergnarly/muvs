import {Zip,ZipPassThrough,strToU8} from 'fflate';
import {audioUrl,confirmedList,timeline} from './model.js';

export async function packConfirmed(mix,progress){
    const rows=timeline(mix).rows.filter(r=>r.s.locked);
    if(!rows.length)throw Error('Сначала подтверди трек');
    const missing=rows.find(r=>!r.c.media);
    if(missing)throw Error('Сначала прикрепи аудио к позиции '+(missing.i+1));
    const chunks=[],list=['#EXTM3U'];
    const archive=new Zip((err,bytes)=>{
        if(err)throw err;
        chunks.push(new Blob([bytes]));
    });
    function add(name,bytes){
        const entry=new ZipPassThrough(name);
        archive.add(entry);
        entry.push(bytes,true);
    }
    let size=0;
    for(const [n,{i,c}] of rows.entries()){
        progress('Добавляю аудио · '+(n+1)+' / '+rows.length);
        const res=await fetch(audioUrl(c),{mode:'same-origin',redirect:'error'});
        const ext={'audio/mpeg':'mp3','audio/wav':'wav','audio/flac':'flac','audio/x-wav':'wav'}[res.headers.get('content-type')?.split(';')[0]];
        if(!res.ok||!ext)throw Error('Не удалось получить аудио · '+c.title);
        const bytes=new Uint8Array(await res.arrayBuffer());
        size+=bytes.length;
        if(size>1024**3)throw Error('Архив больше 1 ГБ. Сохрани список в TXT.');
        const label=(c.artist+' - '+c.title).replace(/[\r\n]/g,' ');
        const safe=Array.from(label.replace(/[\\/:*?"<>|]/g,'_')).slice(0,60).join('');
        const path=String(i+1).padStart(2,'0')+' '+safe+'.'+ext;
        add(path,bytes);
        list.push('#EXTINF:'+(Math.round(c.duration)||-1)+','+label,path);
    }
    add('Playlist.m3u8',strToU8(list.join('\r\n')+'\r\n'));
    add('Tracklist.txt',strToU8(confirmedList(mix)));
    archive.end();
    return new Blob(chunks,{type:'application/zip'});
}
