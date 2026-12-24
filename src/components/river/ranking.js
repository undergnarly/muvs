import {drop, finale} from './rhythm.js';
import './ranking.css';

async function request(path, body) {
    const response=await fetch('/api/oud'+path, {
        cache:'no-store',
        signal:AbortSignal.timeout?.(6000),
        ...(body && {
            method:'POST', headers:{'Content-Type':'application/json'},
            body:JSON.stringify(body), keepalive:true,
        }),
    });
    if(!response.ok)throw new Error('Oud ranking '+response.status);
    return response.json();
}

function element(parent,tag,cls,content) {
    const node=document.createElement(tag);
    node.className=cls;
    if(content!=null)node.textContent=content;
    parent.append(node);
    return node;
}

// Serialize player changes so even very fast track switches share the
// first cookie, and an open menu sees the record from the previous song.
let pending=Promise.resolve(), active, nickname='';
function enqueue(task){
    const result=pending.then(task);
    pending=result.catch(()=>{});
    return result;
}
async function start(kind){
    const result=await request('/start',{kind});
    nickname=result.name||'';
    return result;
}

function nameForm(parent,ru,onSave) {
    const form=element(parent,'form','oud-name');
    const input=element(form,'input','');
    input.placeholder=ru?'Имя в рейтинге':'Leaderboard name';
    input.setAttribute('aria-label',input.placeholder);
    input.autocomplete='nickname';
    input.enterKeyHint='done';
    input.maxLength=18;
    input.spellcheck=false;
    input.value=nickname;
    const button=element(form,'button','', '✓');
    button.setAttribute('aria-label',ru?'Сохранить имя':'Save name');
    const notice=element(parent,'small','name-notice');
    notice.setAttribute('role','status');
    let dirty=false;
    input.oninput=()=>{dirty=true;notice.textContent='';};
    function save(){
        if(!dirty)return;
        const name=input.value.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} ._'’-]/gu,'').trim().replace(/ +/g,' ');
        input.value=name;
        dirty=false;
        if(name===nickname)return;
        enqueue(async()=>{
            const data=await request('/name',{name});
            nickname=data.name;
            if(!dirty){
                notice.textContent=ru?'Сохранено':'Saved';
                setTimeout(()=>{if(!dirty)notice.textContent='';},1250);
                onSave?.();
            }
        }).catch(()=>{
            dirty=true;
            notice.textContent=ru?'Не удалось сохранить имя':'Could not save name';
        });
    }
    input.onblur=save;
    form.onsubmit=e=>{
        e.preventDefault();
        save();
        input.blur();
    };
    return {form,input,setName(){if(!dirty)input.value=nickname;}};
}

const water=kind=>kind==='koto' || kind==='dub';
const format=(kind,n,ru)=>water(kind)?n+(ru?' м':' m'):'× '+n;

function standings(parent,results,ru,kind,failed=false) {
    const list=element(parent,'ol','places');
    function row(entry){
        const line=element(list,'li','oud-row'+(entry.mine?' oud-me':''));
        if(entry.mine)line.setAttribute('aria-current','true');
        element(line,'span','place','#'+entry.rank);
        const name=element(line,'span','runner',entry.name||(entry.mine?(ru?'Ты':'You'):(ru?'Гость':'Guest')));
        name.dir='auto';
        element(line,'b','',format(kind,entry.best,ru));
    }
    if(!results?.top?.length){
        element(list,'li','no-scores',failed?(ru?'Рейтинг недоступен':'Ranking unavailable'):
            results?(ru?'Пока нет результатов':'No scores yet'):(ru?'Загрузка…':'Loading…'));
        return;
    }
    results.top.forEach(row);
    if(results.me && !results.top.some(entry=>entry.mine)){
        element(list,'li','more-places','•••').setAttribute('aria-hidden','true');
        row({...results.me,mine:true});
    }
}

function prize(parent,unlocked,ru){
    if(!unlocked){
        element(parent,'p','gift-hint',ru?'Войди в топ-3 любого трека и скачай Veiled EP':'Reach the top 3 on any track to download Veiled EP');
        return;
    }
    const link=element(parent,'a','release-gift');
    link.href='/api/oud/veiled.zip';
    link.download='MUVS - Veiled EP.zip';
    const words=element(link,'span','');
    element(words,'b','',ru?'Скачать Veiled EP':'Download Veiled EP');
    element(words,'small','',ru?'Подарок за топ-3 · ZIP, 4 MP3':'Top 3 reward · ZIP, 4 MP3s');
    const icon=element(link,'span','gift-icon');
    icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>';
}

// Keep track navigation independent of the playing song. Native snap scrolling
// handles horizontal touch and trackpads, including vertical dialog scrolling.
function viewer(parent,tracks,index,ru,data,summary){
    const shell=element(parent,'div','score-viewer');
    const nav=element(shell,'div','score-nav');
    function arrow(dir,label){
        const button=element(nav,'button','score-arrow');
        button.type='button';
        button.setAttribute('aria-label',label);
        button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>';
        button.onclick=()=>move(dir);
    }
    arrow(-1,ru?'Предыдущий рейтинг':'Previous ranking');
    const heading=element(nav,'div','score-heading');
    const title=element(heading,'h2','');
    title.setAttribute('aria-live','polite');
    const dots=element(heading,'div','score-dots');
    dots.setAttribute('aria-hidden','true');
    arrow(1,ru?'Следующий рейтинг':'Next ranking');
    const pages=element(shell,'div','score-pages');
    pages.tabIndex=0;
    pages.setAttribute('role','group');
    pages.setAttribute('aria-label',ru?'Рейтинги треков':'Track rankings');
    let current=-1;
    tracks.forEach(({kind,title},i)=>{
        element(dots,'i','');
        const page=element(pages,'section','score-page');
        page.setAttribute('aria-label',title);
        standings(page,data.boards[kind],ru,kind);
        if(i===index && summary)element(page,'p','run-summary',summary);
    });
    function select(i){
        if(current===i)return;
        current=i;
        title.textContent=tracks[i].title;
        for(let n=0;n<tracks.length;n++){
            dots.children[n].classList.toggle('selected',n===i);
            pages.children[n].setAttribute('aria-hidden',String(n!==i));
        }
    }
    function move(dir){
        const i=(current+dir+tracks.length)%tracks.length;
        pages.scrollTo({left:i*pages.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ||
            Math.abs(current-i)>1?'instant':'smooth'});
    }
    shell.onkeydown=e=>{
        if(e.key!=='ArrowLeft' && e.key!=='ArrowRight')return;
        e.preventDefault();
        move(e.key==='ArrowRight'?1:-1);
    };
    pages.onscroll=()=>{
        if(pages.clientWidth)select(Math.max(0,Math.min(tracks.length-1,Math.round(pages.scrollLeft/pages.clientWidth))));
    };
    select(index);
    pages.scrollLeft=pages.clientWidth*index;
    prize(shell,data.gift,ru);
}

export async function showBoards(root,tracks,index,ru,ending=false){
    const panel=document.createElement('div');
    root.replaceChildren(panel);
    panel.textContent=ru?'Загрузка…':'Loading…';
    active?.();
    try{
        const result=await enqueue(async()=>{
            await start(tracks[index].kind);
            return request('/boards');
        });
        if(!panel.isConnected)return;
        panel.replaceChildren();
        viewer(panel,tracks,index,ru,result);
        if(ending)return;
        const edit=element(panel,'button','edit-profile',ru?'Изменить имя':'Edit name');
        const profile=nameForm(panel,ru,()=>{
            for(const name of panel.querySelectorAll('.oud-me .runner'))name.textContent=nickname||(ru?'Ты':'You');
            setEditing(!nickname);
        });
        function setEditing(open){
            edit.hidden=open;
            profile.form.hidden=!open;
        }
        setEditing(!nickname);
        edit.onclick=()=>{
            setEditing(true);
            profile.input.focus();
            profile.input.select();
        };
    }catch{
        panel.textContent=ru?'Рейтинг недоступен':'Ranking unavailable';
        if(ending)element(panel,'button','edit-profile',ru?'Повторить':'Retry').onclick=()=>showBoards(root,tracks,index,ru,true);
    }
}

export function ranking(canvas,game,ru,kind,tracks) {
    const say=(a,b)=>ru?a:b;
    const duel=kind==='duel', rowing=water(kind);
    const value=()=>rowing?game.score:game.best.length;
    const hud=element(canvas.parentElement,'div','oud');
    const high=element(hud,'div','oud-best',say('Рекорд ','Best '));
    const record=element(high,'b','', format(kind,0,ru));
    const intro=element(hud,'div','oud-intro');
    let introEnd=duel?drop:0;
    const resultsAt=duel?finale:game.finish;
    const countdown=element(intro,'div','oud-count');
    countdown.setAttribute('role','timer');
    element(countdown,'span','',say('До дропа','Drop in'));
    const time=element(countdown,'time','');
    countdown.hidden=!duel;
    const profile=nameForm(intro,ru,()=>{profile.form.hidden=true;});
    const {form,input}=profile;
    form.hidden=!!nickname;
    const board=element(hud,'section','oud-results');
    board.setAttribute('aria-live','polite');
    board.hidden=true;

    let collection, results, failed=false, saved=0, phase, combo=0, best=-1;
    function keepVisible(){
        if(document.activeElement!==input)return;
        const viewport=window.visualViewport;
        const bottom=viewport?viewport.height+viewport.offsetTop:innerHeight;
        intro.style.top='';
        const y=Math.min(intro.offsetTop,bottom-intro.offsetHeight-18);
        intro.style.top=Math.max(0,y)+'px';
    }
    input.onfocus=keepVisible;
    input.addEventListener('blur',()=>{intro.style.top='';});
    window.visualViewport?.addEventListener('resize',keepVisible);
    function render() {
        board.replaceChildren();
        const final=element(board,'div','score-card');
        const summary=[say('За этот трек  ','This run  ')+format(kind,value(),ru)];
        if(kind==='grove'){
            summary.push(say('Прыжков  ','Jumps  ')+game.hits);
            if(game.slides)summary.push(say('Подкатов  ','Slides  ')+game.slides);
            if(game.strikes)summary.push(say('Ударов  ','Strikes  ')+game.strikes);
            if(game.airHits)summary.push(say('В воздухе  ','In air  ')+game.airHits);
        }
        const line=summary.map(item=>item.replace(/ +/g,'\u00a0')).join('\u00a0· ');
        if(collection){
            viewer(final,tracks,tracks.findIndex(track=>track.kind===kind),ru,collection,line);
        }else{
            element(final,'h2','',tracks.find(track=>track.kind===kind).title);
            standings(final,results,ru,kind,failed);
            element(final,'p','run-summary',line);
            if(results?.gift)prize(final,true,ru);
        }
        if(failed && value()>saved)
            element(final,'p','run-summary',say('Не удалось сохранить результат','Could not save result'));
    }
    function received(data) {
        results=data;
        saved=data.me?.best||0;
        best=Math.max(saved,value());
        record.textContent=format(kind,best,ru);
        failed=false;
        if(!board.hidden)render();
    }
    function offline(){
        failed=true;
        if(!board.hidden)render();
    }
    enqueue(async()=>{
        received(await start(kind));
        profile.setName();
        if(document.activeElement!==input)form.hidden=!!nickname;
    }).catch(offline);

    function sync(refresh=false){
        const current=value();
        if(!refresh && current<=saved)return;
        const proof=rowing?{inputs:game.record()}:{taps:game.best.slice(),start:game.bestStart};
        enqueue(async()=>{
            if(!results || failed)received(await start(kind));
            if(current>saved) {
                received(await request('/best',{kind,...proof}));
            }
            if(refresh && !board.hidden){
                collection=await request('/boards');
                received(collection.boards[kind]);
            }
        }).catch(offline);
    }
    let checkpoint=0;
    const flush=()=>sync();
    active=flush;
    window.addEventListener('pagehide',flush);
    function update(t){
        // A listener arriving mid-song is already rowing; leave name editing
        // in the rankings menu rather than obscuring the river.
        if(!phase && kind==='koto' && t<game.first-game.period)introEnd=t+game.first-game.period;
        const editing=kind==='koto' && document.activeElement===input;
        const next=t>=resultsAt?'results':t<introEnd || editing?'intro':'fight';
        if(next!==phase){
            phase=next;
            if(phase!=='intro')input.blur();
            intro.hidden=phase!=='intro';
            board.hidden=phase!=='results'||kind==='dub';
            if(kind==='dub' && phase==='results')sync();
            high.hidden=!board.hidden;
            if(!board.hidden){
                collection=undefined;
                render();
                sync(true);
            }
        }
        if(phase==='intro' && nickname && !form.hidden && document.activeElement!==input)form.hidden=true;
        if(phase==='intro' && duel){
            const remaining='0:'+String(Math.ceil(drop-t)).padStart(2,'0');
            if(time.textContent!==remaining)time.textContent=remaining;
        }
        const maximum=Math.max(saved,value());
        if(best!==maximum){
            best=maximum;
            record.textContent=format(kind,best,ru);
        }
        if(rowing){
            const step=Math.floor(game.score/25);
            if(step>checkpoint){checkpoint=step;sync();}
        }else if(combo!==game.combo) {
            combo=game.combo;
            if(combo%8===0)sync();
        }
    }
    return {
        update,flush,
        dispose(){
            input.blur();
            flush();
            if(active===flush)active=undefined;
            window.removeEventListener('pagehide',flush);
            window.visualViewport?.removeEventListener('resize',keepVisible);
            hud.remove();
        },
    };
}
