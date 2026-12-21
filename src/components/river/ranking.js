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

export function ranking(canvas,game,ru) {
    const say=(a,b)=>ru?a:b;
    const hud=element(canvas.parentElement,'div','oud');
    const high=element(hud,'div','oud-best',say('Рекорд ','Best '));
    const record=element(high,'b','', '× 0');
    const intro=element(hud,'div','oud-intro');
    const countdown=element(intro,'div','oud-count');
    countdown.setAttribute('role','timer');
    element(countdown,'span','',say('До дропа','Drop in'));
    const time=element(countdown,'time','');
    const form=element(intro,'form','oud-name');
    const name=element(form,'input','');
    name.placeholder=say('Имя в рейтинге','Leaderboard name');
    name.setAttribute('aria-label',name.placeholder);
    name.autocomplete='nickname';
    name.enterKeyHint='done';
    name.maxLength=18;
    name.spellcheck=false;
    const submit=element(form,'button','', '✓');
    submit.setAttribute('aria-label',say('Готово','Done'));
    const board=element(hud,'section','oud-results');
    board.setAttribute('aria-live','polite');
    board.hidden=true;

    let changed=false, results, failed=false, saved=0, phase, combo=0, best=-1;
    function nickname(){
        return name.value.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} ._'’-]/gu,'').trim().replace(/ +/g,' ');
    }
    function keepVisible(){
        if(document.activeElement!==name)return;
        const viewport=window.visualViewport;
        const bottom=viewport?viewport.height+viewport.offsetTop:innerHeight;
        const naturalY=innerHeight*(innerHeight<=540?.3:.65);
        const y=Math.min(naturalY,bottom-intro.offsetHeight-18);
        intro.style.top=Math.max(0,y)+'px';
    }
    name.onfocus=keepVisible;
    name.oninput=()=>{changed=true;};
    name.onblur=()=>{
        name.value=nickname();
        intro.style.top='';
    };
    form.onsubmit=e=>{
        e.preventDefault();
        name.blur();
        canvas.focus({preventScroll:true});
    };
    window.visualViewport?.addEventListener('resize',keepVisible);

    function render() {
        board.replaceChildren();
        element(board,'h2','',say('Лучшие серии','Best streaks'));
        function row(entry,own=false) {
            const line=element(board,'div','oud-row'+(own?' oud-me':''));
            element(line,'span','',entry?.rank?'#'+entry.rank:'–');
            element(line,'span','',own?say('Ты','You'):entry.name||say('Гость','Guest'));
            element(line,'b','', '× '+(entry?.best||game.best.length));
        }
        if(results?.top?.length)results.top.forEach(entry=>row(entry));
        else element(board,'p','',failed?say('Рейтинг недоступен','Ranking unavailable'):
            results?say('Пока нет серий','No streaks yet'):say('Загрузка…','Loading…'));
        row(results?.me,true);
        element(board,'p','',say('За этот трек  × ','This run  × ')+game.best.length);
        if(failed && game.best.length>saved)
            element(board,'p','',say('Не удалось сохранить серию','Could not save streak'));
    }

    function received(data) {
        results=data;
        saved=data.me?.best||0;
        best=Math.max(saved,game.best.length);
        record.textContent='× '+best;
        if(!changed && data.me)name.value=data.me.name;
        failed=false;
        if(!board.hidden)render();
    }
    function offline(){
        failed=true;
        if(!board.hidden)render();
    }
    // Never block playback or accept a local total as a server result.
    // Save on streak breaks, periodically during a long run and on exit.
    let pending=request('/start',{}).then(received,offline);
    function sync(refresh=false){
        const taps=game.best.slice(),start=game.bestStart;
        if(!refresh && taps.length<=saved && !(changed && taps.length && results?.me?.name!==nickname()))return;
        pending=pending.then(async()=>{
            if(!results)received(await request('/start',{}));
            if(taps.length>saved || (changed && taps.length && results.me?.name!==nickname())){
                received(await request('/best',{name:nickname(),taps,start}));
            }else if(refresh){
                received(await request(''));
            }
        }).catch(offline);
    }
    const flush=()=>sync();
    window.addEventListener('pagehide',flush);
    function update(t){
        const next=t<drop?'intro':t<finale?'fight':'results';
        if(next!==phase){
            phase=next;
            if(phase!=='intro')name.blur();
            intro.hidden=phase!=='intro';
            board.hidden=phase!=='results';
            high.hidden=!board.hidden;
            if(!board.hidden){
                render();
                sync(true);
            }
        }
        if(phase==='intro'){
            const remaining='0:'+String(Math.ceil(drop-t)).padStart(2,'0');
            if(time.textContent!==remaining)time.textContent=remaining;
        }
        const maximum=Math.max(saved,game.best.length);
        if(best!==maximum){
            best=maximum;
            record.textContent='× '+best;
        }
        if(combo!==game.combo) {
            combo=game.combo;
            if(combo%8===0)sync();
        }
    }
    return {
        update,
        dispose(){
            flush();
            window.removeEventListener('pagehide',flush);
            window.visualViewport?.removeEventListener('resize',keepVisible);
            hud.remove();
        },
    };
}
