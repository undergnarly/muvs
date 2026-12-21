const {execFile} = require('node:child_process');
const ffmpeg = require('ffmpeg-static');

const formats = {'audio/wav':'wav','audio/mpeg':'mp3','audio/mp4':'mov','audio/ogg':'ogg','audio/webm':'matroska'};
function decode(file, type, limit=60) {
  return new Promise((resolve,reject)=>{
    execFile(ffmpeg,['-nostdin','-v','error','-threads','1','-filter_threads','1',
      '-protocol_whitelist','file,pipe','-f',formats[type],'-i',file,'-map','0:a:0',
      '-t',String(limit+1),'-ac','1','-ar','16000','-f','f32le','pipe:1'],
    {encoding:'buffer',windowsHide:true,timeout:18000,maxBuffer:(limit+2)*64000},(err,buf)=>{
      if(err || buf.length<640) return reject(Object.assign(Error('Не удалось прочитать аудио. Проверь запись.'),{status:415}));
      if(buf.length>limit*64000)return reject(Object.assign(Error('Максимум '+limit+' секунд на запись'),{status:413}));
      resolve(new Float32Array(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length)));
    });
  });
}
// Portable, full-bandwidth PCM fallback for browsers without the source codec.
// Only detect() receives the 16 kHz analysis signal.
function monitor(file,type,limit=62) {
  return new Promise((resolve,reject)=>{
    execFile(ffmpeg,['-nostdin','-v','error','-threads','1','-filter_threads','1',
      '-protocol_whitelist','file,pipe','-f',formats[type],'-i',file,'-map','0:a:0',
      '-t',String(limit),'-ac','2','-ar','44100','-f','s24le','pipe:1'],
    {encoding:'buffer',windowsHide:true,timeout:18000,maxBuffer:(limit+1)*44100*6},(err,buf)=>{
      if(err||!buf.length)return reject(Object.assign(Error('Не удалось подготовить аудио.'),{status:415}));
      const head=Buffer.alloc(44);
      head.write('RIFF');head.writeUInt32LE(buf.length+36,4);head.write('WAVEfmt ',8);
      head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(2,22);
      head.writeUInt32LE(44100,24);head.writeUInt32LE(44100*6,28);
      head.writeUInt16LE(6,32);head.writeUInt16LE(24,34);head.write('data',36);
      head.writeUInt32LE(buf.length,40);
      resolve(Buffer.concat([head,buf]));
    });
  });
}
// Encode a mono fixture at the analysis rate.
function preview(pcm) {
  const wav=Buffer.alloc(44+pcm.length*2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(16000,24); wav.writeUInt32LE(32000,28);
  wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34); wav.write('data',36);
  wav.writeUInt32LE(wav.length-44,40);
  for(let i=0;i<pcm.length;i++)wav.writeInt16LE(Math.round(32767*Math.max(-1,Math.min(1,pcm[i]))),44+i*2);
  return wav;
}
module.exports={decode,preview,monitor};
