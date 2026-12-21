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

function standings(parent,results,ru,kind,local,failed=false) {
    function row(entry,own=false){
        const line=element(parent,'div','oud-row'+(own?' oud-me':''));
        element(line,'span','',entry?.rank?'#'+entry.rank:'–');
        element(line,'span','',own?(ru?'Ты':'You'):entry.name||(ru?'Гость':'Guest'));
        element(line,'b','', format(kind,entry?.best||local||0,ru));
    }
    if(results?.top?.length)results.top.forEach(entry=>row(entry));
    else element(parent,'p','',failed?(ru?'Рейтинг недоступен':'Ranking unavailable'):
        results?(ru?'Пока нет результатов':'No scores yet'):(ru?'Загрузка…':'Loading…'));
    row(results?.me,true);
}

export async function showBoards(root,tracks,index,ru){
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
        function render(){
            panel.replaceChildren();
            tracks.forEach(({kind,title},i)=>{
                const stats=result.boards[kind];
                const item=element(panel,'details','chart');
                item.name='leaderboards';
                item.open=i===index;
                const label=element(item,'summary','',title);
                element(label,'small','',stats.me?'#'+stats.me.rank+'  ·  '+format(kind,stats.me.best,ru):'—');
                standings(item,stats,ru,kind);
            });
            nameForm(panel,ru,()=>showBoards(root,tracks,index,ru));
        }
        render();
    }catch{
        panel.textContent=ru?'Рейтинг недоступен':'Ranking unavailable';
    }
}

export function ranking(canvas,game,ru,kind='duel') {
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

    let results, failed=false, saved=0, phase, combo=0, best=-1;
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
        element(board,'h2','',rowing?say('Дальше всех','Longest journeys'):say('Лучшие серии','Best streaks'));
        standings(board,results,ru,kind,value(),failed);
        element(board,'p','',say('За этот трек  ','This run  ')+format(kind,value(),ru));
        if(kind==='grove')element(board,'p','',say('Всего срублено  ','Total cuts  ')+game.hits);
        if(failed && value()>saved)
            element(board,'p','',say('Не удалось сохранить результат','Could not save result'));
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
            }else if(refresh){
                received(await request('?kind='+kind));
            }
        }).catch(offline);
    }
    let checkpoint=0;
    const flush=()=>sync();
    active=flush;
    window.addEventListener('pagehide',flush);
    function update(t){
        // Grant the full name-entry time even on a slower first scene load.
        if(!phase && kind==='koto')introEnd=t+game.first-game.period;
        const editing=kind==='koto' && document.activeElement===input;
        const next=t>=resultsAt?'results':t<introEnd || editing?'intro':'fight';
        if(next!==phase){
            phase=next;
            if(phase!=='intro')input.blur();
            intro.hidden=phase!=='intro';
            board.hidden=phase!=='results';
            high.hidden=!board.hidden;
            if(!board.hidden){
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
