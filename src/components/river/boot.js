import { startPlayer } from './player';

let tracks=JSON.parse(document.getElementById('playlist').textContent);
if(import.meta.env.DEV && !tracks.length) {
    const data=await fetch('/api/data').then(r=>r.json());
    tracks=data.releases.find(r=>r.slug==='veiled')?.tracks??[];
}
startPlayer(tracks);
