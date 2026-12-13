export const types={release:'Релиз',track:'Трек',master:'Мастеринг',shoot:'Съёмка',post:'Публикация',task:'Задача'};
export const display=t=>t?.finalTitle||t?.workingTitle||t?.name;
export const pad=n=>String(n).padStart(2,'0');
export const trackName=t=>pad(t.number)+' · '+display(t);
export const localDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Singapore'}).format(new Date());
export const format=(day,options={day:'numeric',month:'short'})=>new Date(day+'T12:00:00Z').toLocaleDateString('ru-RU',{...options,timeZone:'UTC'});
export const isDay=s=>typeof s==='string'&&/^[12]\d{3}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const iso=d=>d.toISOString().slice(0,10);
export function shiftDay(day,n) {
    const d=new Date(day+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+n);return iso(d);
}
export function shiftMonth(day,n){
    const d=new Date(day.slice(0,7)+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);
    return iso(d);
}
export function monthGrid(day){
    const start=day.slice(0,7)+'-01',offset=(new Date(start+'T12:00:00Z').getUTCDay()+6)%7;
    const length=Number(shiftDay(shiftMonth(day,1),-1).slice(-2));
    return Array.from({length:7*Math.ceil((offset+length)/7)},(_,i)=>shiftDay(start,i-offset));
}
const clean=s=>(s||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
export const contentUrl=(hash,scope)=>'/admin/studio/content?release='+(scope||'all')+'#'+hash;
export const calendarUrl=(day,scope)=>'/admin/studio/calendar?release='+(scope||'all')+'&day='+day;
export const refKey=o=>o&&o.kind+':'+o.id;
export const sourceHash=o=>o.kind==='reel'?'review:'+o.id:refKey(o);
export const complete=t=>t.status==='ready'&&!(t.notes||[]).some(n=>!n.done);

export function monthlyCollection(db,id,day){
    return db.collections.find(c=>c.id===id) ||
        db.collections.find(c=>c.start<=day && day<=c.end &&
            db.releasePlan?.some(m=>m.collection===c.id)) || db.collections[0];
}

// A monthly direction has no publication date. Keep it separate from events
// and resolve collection labels from the private library, including older names.
export function releaseMonths(db){
    return (db.releasePlan||[]).map(item=>{
        const group=db.collections.find(c=>c.id===item.collection);
        return {...item,name:group?.name||item.name,month:group?.start?.slice(0,7)||item.month};
    }).filter(item=>item.name&&isDay(item.month+'-01')).sort((a,b)=>a.month.localeCompare(b.month));
}
export function releaseLabel(row,months){
    if(row.kind!=='release'||!row.title)return row;
    const found=months.filter(m=>[m.name,...(m.aliases||[])].some(s=>clean(s)===clean(row.title)));
    if(found.length!==1)return row;
    const m=found[0];
    return {...row,title:m.name,month:m.month};
}

// A shared ID wins over names. Only infer a unique exact match, never a month,
// genre, partial title or position. An explicit unlink suppresses inference.
export function linksFor(collections,releases,links){
    const result=new Map(links.map(l=>[l.collection,l.release]));
    for(const c of collections){
        if(result.has(c.id))continue;
        const r=releases.filter(r=>clean(r.title)===clean(c.name));
        if(r.length===1 && collections.filter(x=>clean(x.name)===clean(c.name)).length===1 &&
           !links.some(l=>l.release===r[0].id))result.set(c.id,r[0].id);
    }
    return result;
}

export function workspace({db,plan,studio,media,masters}){
    const months=releaseMonths(db);
    const objects=(studio?.objects||[]).filter(o=>!o.archived).map(o=>releaseLabel(o,months));
    const releases=objects.filter(o=>o.kind==='release');
    const byId=new Map(objects.map(o=>[o.id,o]));
    const links=linksFor(db.collections,releases,plan.links);
    const linked=new Map([...links].filter(([,id])=>id).map(([c,r])=>[r,c]));
    const choices=[...objects.filter(o=>['idea','shoot','track','release'].includes(o.kind)),
        ...(media?.reels||[]).map(r=>({...r,kind:'reel'}))];
    const findSource=source=>source&&choices.find(o=>refKey(o)===refKey(source));
    const masterRows=new Map((masters?.rows||[]).map(r=>[r.track,r]));
    function parents(o){
        if(!o)return [];
        if(o.kind==='release')return [o.id];
        const refs=[o.trackId,...(o.trackIds||[]),...(o.ideaIds||[])].map(id=>byId.get(id));
        if(o.kind==='reel')refs.push(...objects.filter(i=>i.kind==='idea'&&i.reelId===o.id));
        return [...new Set([o.releaseId,...refs.map(i=>i?.releaseId)].filter(Boolean))];
    }
    const scopes=o=>parents(o).map(id=>linked.get(id)).filter(Boolean);
    const groups=new Map(db.collections.map(c=>{
        const tracks=db.tracks.filter(t=>t.collection===c.id),selected=tracks.filter(t=>t.selected);
        const pool=selected.length||c.target?selected:tracks.filter(t=>t.status!=='shelve');
        const total=Math.max(pool.length,c.target||0);
        const ready=pool.filter(complete).length,notes=pool.flatMap(t=>t.notes||[]).filter(n=>!n.done).length;
        const mastered=pool.filter(t=>masterRows.get(t.id)?.winner).length;
        const release=byId.get(links.get(c.id));
        const out=['released','complete'].includes(release?.phase);
        const detail=total?ready+' / '+total+' готовы'+(notes?' · правок '+notes:'')+(masters?' · мастеров выбрано '+mastered:''):'Состав не выбран';
        return [c.id,{...c,tracks,pool,ready,total,notes,mastered,release,out,detail,ok:out||!!total&&ready===total}];
    }));
    const cardsByTrack=new Map(),musicByCard=new Map();
    for(const c of groups.values()){
        if(!c.release)continue;
        const assigned=(plan.trackLinks||[]).filter(x=>x.collection===c.id&&x.release===c.release.id);
        const cards=objects.filter(o=>o.kind==='track'&&o.releaseId===c.release.id);
        const matches=(t,o)=>[t.finalTitle,t.workingTitle,t.name].some(name=>name&&clean(name)===clean(o.title));
        for(const t of c.tracks){
            const saved=assigned.find(x=>x.track===t.id);
            const options=saved?cards.filter(o=>o.id===saved.card):cards.filter(o=>matches(t,o)&&!assigned.some(x=>x.card===o.id));
            if(options.length!==1||(!saved&&c.tracks.filter(x=>matches(x,options[0])).length!==1))continue;
            cardsByTrack.set(t.id,options[0]);musicByCard.set(options[0].id,t);
        }
    }
    function musicFor(o){
        if(!o)return null;
        const refs=o.kind==='reel'?objects.filter(i=>i.kind==='idea'&&i.reelId===o.id).map(i=>i.trackId):
            o.kind==='track'?[o.id]:[o.trackId,...(o.trackIds||[]),...(o.ideaIds||[]).map(i=>byId.get(i)?.trackId)];
        const ids=[...new Set(refs.filter(Boolean))];
        return ids.length===1?musicByCard.get(ids[0]):null;
    }
    const events=[];
    function add(row){if(isDay(row.day))events.push(row);}
    for(const c of groups.values()){
        const base={groups:[c.id],title:c.name,href:'/admin/studio?release='+c.id,detail:c.detail,kind:'cycle'};
        add({...base,uid:'start-'+c.id,day:c.start,label:'Начало цикла',ok:null});
        add({...base,uid:'end-'+c.id,day:c.end,label:'Конец цикла',ok:c.ok});
    }
    function auto(e,o,t,c){
        if(e.kind==='master')return !!masterRows.get(t?.id)?.winner;
        if(e.kind==='track')return !!t&&complete(t);
        if(e.kind==='post'){
            const id=o?.kind==='reel'?o.id:o?.reelId;
            if(id&&media?.publications.some(p=>p.reel?.id===id&&p.date===e.day))return true;
            if(id)return media?.reels.find(r=>r.id===id)?.latest?.status==='approved';
        }
        if(o?.kind==='shoot')return o.stage==='filmed';
        if(o?.kind==='reel')return o.latest?.status==='approved';
        if(o?.kind==='release'&&['released','complete'].includes(o.phase))return true;
        if(o&&o.kind!=='release')return o.stage==='finished';
        if(e.kind==='release')return !!c?.ok;
        if(t)return complete(t);
        return false;
    }
    for(const entry of plan.events){
        const e=releaseLabel(entry,months);
        const o=findSource(e.source),t=db.tracks.find(t=>t.id===e.track),c=groups.get(e.collection),row=masterRows.get(t?.id);
        const ok=e.status==='auto'?!!auto(e,o,t,c):e.status==='done';
        const info=e.kind==='master'?(row?.winner?'Выбран мастер · '+row.winner:row?.active?'Тест идёт':'Победитель не выбран'):
            e.kind==='shoot'&&o?.kind==='shoot'?({filmed:'Снято',ready:'План готов',preparing:'Подготовка'})[o.stage]:
            t?(complete(t)?'Трек готов':'Трек в работе')+' · '+(t.notes||[]).filter(n=>!n.done).length+' открытых правок':
            e.kind==='release'?c?.detail:o?.kind==='shoot'?({filmed:'Снято',ready:'План готов',preparing:'Подготовка'})[o.stage]:null;
        const href=o?contentUrl(sourceHash(o),e.collection):t?'/admin/studio'+(e.kind==='master'?'/mastering':'')+'#'+t.id:
            c?'/admin/studio?release='+c.id:null;
        add({...e,uid:e.id,manual:e,groups:[...new Set([e.collection,...scopes(o)].filter(Boolean))],
            label:types[e.kind],ok,href,detail:[info,e.source&&!o?'Связанная карточка недоступна':'',e.note].filter(Boolean).join(' · ')});
    }
    for(const o of choices){
        const common={groups:scopes(o),title:o.title,href:contentUrl(sourceHash(o),scopes(o)[0])};
        if(o.kind==='reel'){
            add({...common,uid:'reel-'+o.id,day:o.date,label:'Материал снят',kind:'shoot',ok:true,
                detail:!o.latest?'Нет монтажа':o.latest.status==='approved'?'Монтаж одобрен':o.latest.status==='changes'?'Нужны правки монтажа':'Монтаж на проверке'});
        } else if(o.kind==='shoot'||o.kind==='release'){
            const day=o.kind==='shoot'?o.shootDate||o.date:o.releaseDate;
            if(!plan.events.some(e=>refKey(e.source)===refKey(o)&&e.day===day))
                add({...common,uid:refKey(o),day,kind:o.kind,label:types[o.kind],detail:o.location||'',ok:auto({kind:o.kind},o)});
        }
    }
    for(const p of media?.publications||[]){
        const o=findSource({kind:'reel',id:p.reel?.id});
        add({groups:scopes(o),uid:'pub-'+p.id,title:p.reel?.title||'Публикация',day:p.date,label:'Опубликовано',kind:'post',
            detail:[p.platform,p.goal].filter(Boolean).join(' · '),href:contentUrl('analytics',scopes(o)[0]),ok:true});
    }
    events.sort((a,b)=>a.day.localeCompare(b.day)||(a.time||'').localeCompare(b.time||'')||a.title.localeCompare(b.title,'ru'));
    return {db,plan,studio,media,months,objects,choices,links,linked,byId,parents,scopes,findSource,masterRows,groups,events,cardsByTrack,musicFor};
}
