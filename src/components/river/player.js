import { createFoley } from './foley';
import { trackScene } from './scenes';
import { glass } from './glass';
import { measure, watchPublicPages } from '../../utils/audience.js';
import { endTrack, observeTrack } from '../../audio/listening.js';

export function moduleFor(kind) {
    if(kind==='finale')return import('./finale');
    if(kind==='duel')return import('./duel');
    if(kind==='grove')return import('./grove');
    return import('./voyage');
}

export function startPlayer(tracks, prepared) {
watchPublicPages();
measure('gameOpen','veiled-game');

// The opening document intentionally has no imports from the main website.
// Start music within the gesture and prepare only the selected visual.
const get=id=>document.getElementById(id);
const audio=get('audio'), stage=get('stage'), screen=get('scene');
const cover=get('cover'), poster=cover.querySelector('img'), menu=get('tracks');
const seek=get('seek'), toggle=get('toggle'), retry=get('retry'), notice=get('notice');
const covers=import.meta.glob('./covers/*.webp',{eager:true,query:'?url',import:'default'});
const wide=matchMedia('(min-aspect-ratio: 1/1)');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const number=n=>String(n).padStart(2,'0');
const shortcuts={shanti:'koto',veiled:'grove',oud:'duel',dub:'dub'};
const params=new URLSearchParams(location.search);
const query=params.get('track')?.toLowerCase();
if (params.get('from')==='release') stage.classList.add('from-release');
let lang;
try { lang=localStorage.getItem('muvs-language'); } catch { /* private browsing */ }
const ru=lang?lang==='ru':navigator.language?.startsWith('ru');
const say=(a,b)=>ru?a:b;
document.documentElement.lang=ru?'ru':'en';
const labels={
    toggle:say('Играть','Play'), prev:say('Предыдущий трек','Previous track'),
    next:say('Следующий трек','Next track'), seek:say('Позиция','Track position'),
    list:say('Треки','Tracks'), tracks:say('Треки','Tracks'), close:say('Закрыть','Close'),
};
for(const [id,text] of Object.entries(labels))get(id).setAttribute('aria-label',text);

tracks=tracks.map((track,i)=>({...track,kind:trackScene(track.id,i)}));
let index=Math.max(0,tracks.findIndex(t=>t.kind===(shortcuts[query]||query)));
let source=-1, revision=0, dispose, pending=false, buffering=false, failed='', slow;
const foley=createFoley(audio);
const transport={foley,tracks,audioTime:()=>audio.currentTime,snapshot:()=>({playing:!audio.paused&&!audio.ended})};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

function updateNotice() {
    retry.hidden=!failed;
    retry.textContent=failed==='audio'?say('Повторить запуск музыки','Retry audio'):say('Повторить загрузку сцены','Retry scene');
    notice.hidden=Boolean(failed)||!(pending||buffering);
    notice.textContent=buffering?say('Загружаю музыку…','Loading music…'):say('Загружаю сцену…','Loading scene…');
}
function updatePlay() {
    const play=transport.snapshot().playing;
    get('player').classList.toggle('playing',play);
    toggle.setAttribute('aria-label',play?say('Пауза','Pause'):labels.toggle);
}
function showCover(){
    const shape=wide.matches?'wide':'portrait';
    poster.src=covers['./covers/'+shape+'-'+tracks[index].kind+'.webp'];
}
function select(i) {
    index=(i+tracks.length)%tracks.length;
    const {kind,title}=tracks[index];
    stage.dataset.kind=kind;
    get('title').textContent=title;
    get('next').setAttribute('aria-label',labels.next);
    get('title').setAttribute('aria-label',title+' · '+labels.list);
    get('count').textContent=number(index+1)+' / '+number(tracks.length);
    cover.setAttribute('aria-label',labels.toggle+' · '+title);
    document.title=title+' · Veiled · Muvs';
    for(const [k,btn] of [...get('choices').children].entries())
        btn.setAttribute('aria-current',String(k===index));
    seek.disabled=true;
    seek.value=0;
    seek.style.removeProperty('--progress');
}
function progress() {
    const d=audio.duration;
    if(!Number.isFinite(d)||d<=0)return;
    seek.disabled=false;
    seek.value=1000*audio.currentTime/d;
    seek.style.setProperty('--progress',seek.value/10+'%');
    const time=n=>Math.floor(n/60)+':'+number(Math.floor(n%60));
    seek.setAttribute('aria-valuetext',time(audio.currentTime)+' / '+time(d));
}

function enterVisual(lite=false, ready=null) {
    const request=++revision;
    const ending=stage.dataset.kind==='finale';
    const track=ending?{kind:'finale'}:tracks[index];
    const last=dispose;
    dispose=undefined;
    const previous=screen.firstElementChild;
    stage.classList.remove('live');
    if(previous) {
        previous.style.opacity='0';
        previous.inert=true;
        previous.style.transition='opacity .25s';
    }

    cover.disabled=true;
    cover.style.opacity=previous?'0':'';
    pending=false;
    clearTimeout(slow);
    slow=setTimeout(()=>{
        if(request!==revision)return;
        pending=true;
        if(!ending && !ready){showCover();cover.style.opacity='';}
        updateNotice();
    },580);
    const delay=wait(reduced.matches?0:previous?270:0).then(()=>{
        last?.();
        previous?.remove();

    });
    const water=track.kind==='koto'||track.kind==='dub';
    const run=async()=>{
        const module=await (lite?import('./shallows'):moduleFor(track.kind));
        if(request!==revision)return;
        const assets=ready || await module.prepare(track.audioFile,track.kind);
        await delay;
        if(request!==revision)return;
        const canvas=document.createElement(ending?'section':'canvas');
        canvas.tabIndex=0;
        canvas.setAttribute('aria-label',track.kind==='duel'
            ?say('Точи катану в бит, после дропа бей слева или справа','Tap to sharpen on beat, then fight left or right after the drop')
            :water?say('Тап на первую долю для гребка, свайп для поворота','Tap on beat one to row, drag to steer')
            :say('Тап, когда красная метка под ногами','Tap when the red mark reaches your feet'));
        canvas.addEventListener('webglcontextlost',e=>{
            if(request!==revision)return;
            e.preventDefault();
            enterVisual(true);
        },{once:true});
        screen.append(canvas);
        dispose=assets.mount(canvas,{},transport,ru,()=>choose(0));
        if (!ending) {
            measure('gameReady',track.id);
            const firstInput = e => {
                if (audio.paused || (e.type === 'keydown' && e.key !== 'Enter')) return;
                measure('gamePlay',track.id);
                canvas.removeEventListener('pointerdown',firstInput);
                canvas.removeEventListener('keydown',firstInput);
            };
            canvas.addEventListener('pointerdown',firstInput);
            canvas.addEventListener('keydown',firstInput);
        } else measure('gameFinal','veiled-game');
        clearTimeout(slow);
        pending=false;
        updateNotice();
        stage.classList.add('live');
        if(!menu.open)canvas.focus({preventScroll:true});
    };
    run().catch(async()=>{
        await delay;
        if(request!==revision)return;
        if(water&&!lite){enterVisual(true);return;}
        clearTimeout(slow);
        pending=false;
        if(!ending && !ready){showCover();cover.style.opacity='';}
        failed='scene';
        updateNotice();
    });
}

function play() {
    if(failed==='audio') {
        failed='';
        audio.load();
    }
    const active=source;
    const playing=audio.play();
    foley.prepare(tracks[index].kind);
    updateNotice();
    updatePlay();
    playing?.catch(error=>{
        if(active!==source||error.name==='AbortError')return;
        failed='audio';
        buffering=false;
        updatePlay();
        updateNotice();
    });
}
function choose(i) {
    menu.close();
    if(source===i && dispose) {
        if(audio.paused)play();
        return;
    }
    select(i);
    failed='';
    buffering=false;
    source=index;
    if(tracks[index].kind==='dub')get('next').setAttribute('aria-label',say('Финал и рейтинги','Finale and rankings'));
    endTrack(audio,true);
    observeTrack(audio,tracks[index]);
    audio.src=tracks[index].stream || tracks[index].audioFile;
    play();
    enterVisual();
}
function togglePlay(){
    if(stage.dataset.kind==='finale')choose(0);
    else if(source===-1)choose(index);
    else if(audio.paused)play();
    else audio.pause();
}
function advance() {
    if(source<0)return;
    if(index!==tracks.length-1 || tracks[index].kind!=='dub'){
        choose((index+1)%tracks.length);
        return;
    }
    source=-1;
    endTrack(audio,true);
    audio.pause();
    foley.stop();
    failed='';
    buffering=false;
    stage.dataset.kind='finale';
    get('count').textContent=say('Финал','Finale');
    document.title=say('Рекорды','Rankings')+' · Veiled · Muvs';
    enterVisual();
}
function menuView(boards){
    get('choices').hidden=boards;
    get('boards').hidden=!boards;
    menu.scrollTop=0;
    get('songs').setAttribute('aria-pressed',String(!boards));
    get('leaders').setAttribute('aria-pressed',String(boards));
    if(boards){
        get('boards').textContent=say('Загрузка…','Loading…');
        import('./ranking').then(m=>m.showBoards(get('boards'),tracks,index,ru)).catch(()=>{
            get('boards').textContent=say('Рейтинг недоступен','Ranking unavailable');
        });
    }
}
function openMenu() {
    menuView(false);
    menu.showModal();
    get('choices').children[index].focus({preventScroll:true});
}

if(tracks.length) {
    glass(get('player'));
    tracks.forEach((track,i)=>{
        const button=document.createElement('button');
        const num=document.createElement('span');
        num.textContent=number(i+1);
        button.append(num,track.title);
        button.onclick=()=>choose(i);
        get('choices').append(button);
    });
    select(index);
    if(prepared){
        source=index;
        if(tracks[index].kind==='dub')get('next').setAttribute('aria-label',say('Финал и рейтинги','Finale and rankings'));
        updatePlay();
        progress();
        foley.prepare(tracks[index].kind);
        enterVisual(false,prepared);
    }else showCover();
    wide.addEventListener('change',()=>{if(source<0)showCover();});
    cover.onclick=togglePlay;
    toggle.onclick=togglePlay;
    get('prev').onclick=()=>choose((index+tracks.length-1)%tracks.length);
    get('next').onclick=()=>source<0?choose((index+1)%tracks.length):advance();
    get('title').onclick=get('list').onclick=openMenu;
    get('songs').textContent=labels.tracks;
    get('leaders').textContent=say('Рейтинги','Rankings');
    get('songs').onclick=()=>menuView(false);
    get('leaders').onclick=()=>menuView(true);
    get('close').onclick=()=>menu.close();
    menu.onclose=()=>{
        get('boards').replaceChildren();
        screen.firstElementChild?.focus({preventScroll:true});
    };
    menu.onclick=e=>{if(e.target===menu)menu.close();};
    audio.onended=advance;
    audio.onplay=updatePlay;
    audio.onpause=()=>{buffering=false;updatePlay();updateNotice();};
    audio.onplaying=()=>{buffering=false;updatePlay();updateNotice();};
    audio.onwaiting=()=>{buffering=!audio.paused;updateNotice();};
    audio.onerror=()=>{
        if(source<0)return;
        const track=tracks[index];
        if(track.stream && audio.getAttribute('src')===track.stream){
            audio.src=track.audioFile;
            play();
            return;
        }
        failed='audio';
        buffering=false;
        updatePlay();
        updateNotice();
    };
    audio.ontimeupdate=audio.ondurationchange=progress;
    seek.oninput=()=>{if(Number.isFinite(audio.duration))audio.currentTime=audio.duration*seek.value/1000;};
    retry.onclick=()=>{
        if(failed==='audio')play();
        else {failed='';enterVisual();}
        updateNotice();
    };
    window.addEventListener('keydown',e=>{
        if(menu.open||e.defaultPrevented||e.repeat||e.target.closest('input,button,a'))return;
        if(e.code==='Space'){e.preventDefault();togglePlay();}
        if(e.key==='Escape')openMenu();
    });
} else {
    if(location.pathname.endsWith('.html'))location.replace('/veiled-game'+location.search);
    notice.textContent=say('Релиз недоступен','Release unavailable');
    notice.hidden=false;
    cover.hidden=get('player').hidden=get('list').hidden=true;
}

get('back').onclick=e=>{
    if(e.ctrlKey||e.shiftKey||e.metaKey||e.altKey||reduced.matches)return;
    e.preventDefault();
    stage.classList.add('leaving');
    setTimeout(()=>location.assign('/veiled'),280);
};
window.addEventListener('pagehide',foley.stop);
window.addEventListener('pageshow',()=>stage.classList.remove('leaving'));
}
