import page from '../../../veiled-game.html?raw';
import css from './player.css?inline';
import { moduleFor, startPlayer } from './player';

// The game owns the document after handoff. Prepare everything while the
// current transport is still live; never reload or copy the media source.
export async function prepareTransfer({ kind, index, href }, tracks) {
    const template=document.createElement('template');
    template.innerHTML=page.slice(page.indexOf('<main'),page.indexOf('</main>')+7);
    const stage=template.content.querySelector('#stage');
    const slot=stage.querySelector('#audio');
    const style=document.createElement('style');
    style.textContent=css;
    const scene=await moduleFor(kind);
    const prepared=await scene.prepare(tracks[index].audioFile,kind);
    return audio=>{
        history.pushState(null,'',href);
        window.dispatchEvent(new Event('muvs:enter-game'));
        window.addEventListener('popstate',()=>{audio.pause();location.reload();},{once:true});
        document.head.append(style);
        audio.id='audio';
        slot.replaceWith(audio);
        document.body.append(stage);
        startPlayer(tracks,prepared);
    };
}
