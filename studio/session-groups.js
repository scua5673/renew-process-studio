(()=>{
  'use strict';
const recentTrainingImports=new Map();
window.psTrainingSearch=function(sh,list,items){
  const owner=_boardPrivateOwner;
  const recentKey=d=>JSON.stringify([owner?.uid,parent.PSSync?.activeWsObj?.()?.id,d.libId]);
  const used=d=>recentTrainingImports.get(recentKey(d))||d.lastUsedAt||d.editedAt||d.savedAt||0;
  var search=document.createElement("input"),none=document.createElement("p");
  search.type="search";search.placeholder="카드 또는 훈련 제목 검색";search.setAttribute("aria-label",search.placeholder);
  search.style.cssText="position:sticky;top:-18px;width:100%;padding:12px;border:1px solid var(--line,#ccd5e2);border-radius:10px;background:var(--panel,#fff);color:inherit;margin-bottom:12px";
  none.textContent="일치하는 훈련이 없습니다.";none.hidden=true;none.setAttribute("role","status");
  sh.append(search,none);
  var norm=v=>String(v||"").normalize("NFC").toLowerCase().replace(/\s+/g,"");
  search.oninput=function(){
    var visible=0;
    for(var row of list.children)if(row.dataset.title!=null){
      var found=row.dataset.title.includes(norm(search.value));
      row.style.display=found?"flex":"none";if(found)visible++;
    }
    none.hidden=!items.length||visible>0;
  };
  items.sort((a,b)=>used(b)-used(a));
  return {norm:(name,d)=>[name,...(Array.isArray(d.trainings)?d.trainings:[]).map(t=>t?.name)].map(norm).join("|"),remember:d=>recentTrainingImports.set(recentKey(d),Date.now())};
};

  const today=()=>{const d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
  // Only workspace-specific fingerprints travel with a drill. Resolve names locally.
  async function key(...parts){
    const bytes=new TextEncoder().encode(JSON.stringify(parts));
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
  }
  function arrange(players,count,size,previous=[]){
    const teams=Array.from({length:count},()=>[]),bench=[];
    const active=Math.min(players.size,size?size*count:players.size);
    const limits=teams.map((_,i)=>Math.floor(active/count)+(i<active%count?1:0));
    const left=new Set(players.keys());
    teams.forEach((team,i)=>{
      for(const id of previous[i]||[])if(team.length<limits[i]&&left.delete(id))team.push(id);
    });
    const lines=['GK','DF','MF','FW','ETC'];
    const rank=id=>lines.indexOf(players.get(id).line);
    for(const id of [...left].sort((a,b)=>rank(a)-rank(b))){
      const score=i=>teams[i].filter(x=>rank(x)===rank(id)).length*1000+teams[i].length;
      const i=teams.map((_,j)=>j).filter(j=>teams[j].length<limits[j]).sort((a,b)=>score(a)-score(b))[0];
      (i==null?bench:teams[i]).push(id);
    }
    return [...teams,bench];
  }
  // Resolve name tags only in the active workspace. Snapshots carry opaque references.
  let cache;
  window.psGroupLabel=p=>({...p,name:groupName(p)});
  function groupName(p){
    if(!p.pgId)return p.name;
    const sync=parent.PSSync,ws=sync?.activeWsObj?.()?.id;
    if(!ws||!sync.dataUnlocked()||localStorage.ps_active_ws!==ws||localStorage.ps_ws_switch_guard_v1)return '';
    if(cache?.ws!==ws){
      const next=cache={ws,names:new Map()};
      Promise.resolve().then(async()=>{
        const raw=JSON.parse(localStorage.getItem('scout_tool_v1')||'{}');
        const entries=await Promise.all((raw.players||[]).filter(x=>x.id&&!x.grad&&x.type!=='target')
          .map(async x=>[await key(ws,String(x.id)),x.name]));
        if(cache===next){next.names=new Map(entries);renderTokens()}
      }).catch(()=>{if(cache===next)console.warn('Lineup labels unavailable')});
    }
    return cache.names.get(p.pgId)||'';
  };
  function place(plan,people,palette,ws){
    const slots=state.players.filter(p=>!p.coach&&(PSTeams.has(p.team)||['home','away'].includes(p.team)));
    const active=plan.groups.slice(0,-1),bench=plan.groups.at(-1);
    const used=new Set(slots.map(p=>String(p.id)));
    const partial=pitchViewKey()!=='full'&&(state.pitchN||1)===1;
    const span=partial?pitchViewSpan(pitchViewKey()):W;
    const start=partial&&pvWorldRight()?W-span:0;
    const bounds=worldBounds();
    const left=Math.max(start,L,bounds.minX),right=Math.min(start+span,R,bounds.maxX);
    const top=Math.max(T,bounds.minY),bottom=Math.min(B,bounds.maxY);
    const width=right-left,height=bottom-top;
    const assigned=[],free=new Set(slots.filter(p=>!p.pgBench));
    const cols=Math.min(active.length,Math.ceil(Math.sqrt(active.length*width/height)));
    const rows=Math.ceil(active.length/cols);
    const taken=[...state.equipment,...state.players.filter(p=>!slots.includes(p)),state.ball].filter(Boolean);
    const newId=()=>{while(used.has(String(uid)))uid++;return uid++};
    const teamKeys=[...new Set(slots.filter(p=>!p.pgBench).map(p=>p.team).concat(PSTeams.KEYS))];
    active.forEach((ids,i)=>{
      const team=teamKeys[i%teamKeys.length],col=i%cols,row=Math.floor(i/cols);
      const cx=left+width*(col+.5)/Math.min(cols,active.length-row*cols);
      const cy=top+height*(row+.5)/rows;
      ids.forEach((id,j)=>{
        const theta=-Math.PI/2+j*2*Math.PI/ids.length;
        assigned.push({id,i,team,x:cx+(ids.length>1?Math.cos(theta)*width*.32/cols:0),
          y:cy+(ids.length>1?Math.sin(theta)*height*.29/rows:0)});
      });
    });
    for(const match of [(p,a)=>p.pgId===a.id,(p,a)=>p.team===a.team,()=>true]){
      for(const a of assigned)if(!a.slot){
        const slot=[...free].find(p=>match(p,a));
        if(slot){free.delete(slot);a.slot=slot;taken.push(slot)}
      }
    }
    const gap=Math.max(72,110*(state.tokenScale||1));
    for(const a of assigned)if(!a.slot){
      const x=a.x,y=a.y;
      for(let k=0;k<180;k++){
        const r=gap*.55*Math.sqrt(k),px=x+r*Math.cos(k*2.4),py=y+r*Math.sin(k*2.4);
        if(px>left+22&&px<right-22&&py>top+22&&py<bottom-35&&taken.every(p=>Math.hypot(px-p.x,py-p.y)>gap)){
          a.x=px;a.y=py;break;
        }
      }
      taken.push(a);
    }
    bench.forEach((id,j)=>assigned.push({id,i:-1,team:'black',slot:slots.find(p=>p.pgBench&&p.pgId===id),
      x:left+width*(j+1)/(bench.length+1),y:Math.max(bounds.minY+12,T-23)}));
    const fieldScale=Math.min(1.8,Math.max(1,.63/(state.tokenScale||1)));
    const firstField=assigned.find(a=>a.i>=0);
    const benchScale=firstField?.slot ? firstField.slot.scale||1 : fieldScale;
    const next=assigned.map(a=>{
      const p=people.get(a.id),base=a.slot||{id:newId(),x:a.x,y:a.y,scale:fieldScale};
      const token={...base,team:a.team,num:p.no,pos:p.code,color:a.i<0?'#52647e':palette[plan.colors[a.i]][1],
        pgId:a.id,pgBench:a.i<0};
      if(token.pgBench)token.scale=benchScale;
      for(const k of ['name','img','poolId','pid','playerId','shaper'])delete token[k];
      return token;
    });
    cache={ws,names:new Map([...people].map(([id,p])=>[id,p.name]))};
    pushUndo();sel=null;multiSel=[];
    state.players=state.players.filter(p=>!slots.includes(p)).concat(next);
    renderTokens();updateDelUI();editorCaptureScene();
  }
  window.PSOpenGroups=async function(){
    const sync=parent.PSSync,workspace=sync.activeWsObj()?.id;
    const owner=_boardPrivateOwner,draft=editorDraft,index=editorTrainIdx;
    const valid=()=>!!owner&&boardPrivateCurrent(owner)&&workspace&&sync.dataUnlocked()&&sync.activeWsObj()?.id===workspace&&workspace===localStorage.getItem('ps_active_ws')
      &&!localStorage.getItem('ps_ws_switch_guard_v1')&&!editorReadOnly&&editorDraft===draft&&editorTrainIdx===index
      &&document.body.classList.contains('editing');
    if(!valid())return toast('팀을 다시 확인해 주세요.');
    const scope=await key(workspace),meta=window.__trainingSessionMeta||{};
    const current=draft.sessionGroups,prior=editorTrainings[index-1]?.draft.sessionGroups;
    const saved=current?.scope===scope?current:null;
    const dialog=document.createElement('dialog');
    dialog.className='ps-groups';dialog.setAttribute('aria-label','명단 구성');
    dialog.innerHTML=`<header><div><small></small><h2>명단 구성</h2></div><button data-close>취소</button></header>
      <div class="pg-tools"><label>훈련일<input type="date"></label><label>시간대<select><option>새벽</option><option>오전</option><option>오후</option><option>저녁</option></select></label>
      <label>조 수<input type="number" min="1" max="26"></label><label>조별 최대 인원<input type="number" min="1" max="999" placeholder="균등 배분"></label></div>
      <div class="pg-tools"><button data-auto>자동 조 편성</button><button data-prev>이전 훈련 명단 사용</button><button data-keep>기존 조 유지하며 재배정</button></div>
      <p role="status"></p><div class="pg-grid"></div>
      <footer><span>현재 장면의 선수 자리를 먼저 사용합니다.</span><div><button data-apply>명단 적용</button> <button data-pg-place>보드에 바로 배치</button></div></footer>`;
    const el=s=>dialog.querySelector(s),[date,count,size]=dialog.querySelectorAll('input'),slot=el('select');
    el('small').textContent=(index+1)+'번째 훈련 · '+draft.name;
    date.value=saved?.date||meta.date||today();
    slot.value=saved?.slot||meta.availSlot||(['새벽','오전','오후','저녁'][Math.min(3,Math.floor(Number((meta.time||'17:00').split(':')[0])/6))]||'오후');
    let groups=[],people=new Map(),selected=null,revision=0,signature='';
    const palette=[['블루','#2059c7'],['오렌지','#c64910'],['그린','#008261'],['퍼플','#7543c2'],['레드','#c12449'],['옐로','#f8cf36'],['블랙','#232e43'],['핑크','#bc2780']];
    let colors=[];
    function settings(plan){
      colors=Array.from({length:26},(_,i)=>Number.isInteger(plan?.colors?.[i])&&palette[plan.colors[i]]?plan.colors[i]:i%palette.length);
      count.value=plan?.count||2;size.value=plan?.size||''}
    settings(saved);
    const raw=()=>localStorage.getItem('scout_tool_v1');
    function paint(){
      const grid=el('.pg-grid');grid.replaceChildren();
      el('p').textContent='가용 '+people.size+'명 · 배치 '+(people.size-groups.at(-1).length)+'명 · 교대 '+groups.at(-1).length+'명';
      groups.forEach((team,i)=>{
        const box=document.createElement('section'),title=document.createElement('button');
        const bench=i===groups.length-1,label=bench?'교대 · 대기':String.fromCharCode(65+i)+'조';
        const head=document.createElement('div');head.className='pg-head';head.append(title);box.append(head);
        title.innerHTML=bench?'<span aria-hidden="true">⇄</span>':'<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 2Q12 7 16 2L22 5 20 11 18 10V22H6V10L4 11 2 5Z"/></svg>';
        title.append(label);
        const total=document.createElement('span');total.textContent=team.length+'명';title.append(total);
        if(!bench){
          const pick=document.createElement('select');pick.setAttribute('aria-label',label+' 조끼 색상');
          palette.forEach(([name],n)=>pick.add(new Option(name,n)));
          pick.value=String(colors[i]);
          pick.onchange=()=>{
            colors[i]=+pick.value;
            box.style.setProperty('--bib',palette[colors[i]][1]);
            box.style.setProperty('--ink',colors[i]===5?'#362a00':'white');
          };
          pick.onchange();head.append(pick);
        }else if(!team.length){
          const hint=document.createElement('span');hint.textContent='교대할 선수를 이곳으로 끌어 놓으세요';box.append(hint);
        }
        function move(target){
          if(!selected)return;
          const src=groups.find(g=>g.includes(selected)),j=src.indexOf(selected);
          if(target){const k=team.indexOf(target);src[j]=target;team[k]=selected}
          else if(src!==team){
            if(i<groups.length-1&&+size.value&&team.length>=+size.value){el('p').textContent='정원이 찼습니다. 교체할 선수를 선택하세요.';return}
            src.splice(j,1);team.push(selected);
          }
          selected=null;paint();
        }
        title.onclick=()=>move();grid.append(box);
        box.ondragover=e=>e.preventDefault();
        box.ondrop=e=>{e.preventDefault();move(e.target.closest('[data-player]')?.dataset.player)};
        for(const id of team){
          const p=people.get(id),btn=document.createElement('button');
          for(const [tag,value] of [['b',p.no],['span',p.name],['small',p.code||'미정']]){
            const part=document.createElement(tag);part.textContent=value;btn.append(part);
          }
          btn.dataset.player=id;btn.draggable=true;btn.setAttribute('aria-pressed',selected===id);
          btn.ondragstart=e=>{selected=id;e.dataTransfer.setData('text/plain','player')};
          btn.ondragend=()=>{selected=null;paint()};
          btn.onclick=()=>{if(selected)move(id);else{selected=id;paint()}};
          box.append(btn);
        }
      });
    }
    async function refresh(old,exact=false){
      const seq=++revision;
      el('[data-pg-place]').disabled=el('[data-apply]').disabled=true;
      if(!date.value||!count.value||!count.checkValidity()||!size.checkValidity()){
        el('p').textContent='훈련일과 조 수(1~26), 조별 인원(1~999)을 확인하세요.';return;
      }
      const data=raw();
      const roster=PSSessionPlayers.roster(JSON.parse(data||'{}'),date.value,slot.value,{},PSParticipation).filter(p=>p.status==='ok');
      const entries=await Promise.all(roster.map(async p=>[await key(workspace,p.id),p]));
      if(seq!==revision||!valid())return;
      signature=data;people=new Map(entries);selected=null;
      const ids=old.flat();
      groups=exact&&old.length===+count.value+1&&ids.length===people.size&&new Set(ids).size===ids.length&&ids.every(id=>people.has(id))
        ?old.map(g=>g.slice()):arrange(people,+count.value,+size.value,old.slice(0,-1));
      paint();el('[data-pg-place]').disabled=el('[data-apply]').disabled=!people.size;
      if(!people.size)el('p').textContent='해당 날짜와 시간대에 가용 선수가 없습니다.';
    }
    const update=(...args)=>refresh(...args).catch(()=>{el('p').textContent='명단을 읽지 못했습니다. 다시 열어 주세요.'});
    for(const field of [date,slot,count,size])field.oninput=()=>update(groups);
    el('[data-auto]').onclick=()=>update([]);
    el('[data-keep]').onclick=()=>update(groups);
    el('[data-prev]').disabled=prior?.scope!==scope;
    el('[data-prev]').onclick=()=>{settings(prior);update(prior.groups,true)};
    el('[data-close]').onclick=()=>dialog.close();
    el('[data-pg-place]').onclick=el('[data-apply]').onclick=e=>{
      const board=e.currentTarget===el('[data-pg-place]');
      if(!valid())return dialog.close();
      if(signature!==raw()){update(groups);return toast('선수 상태가 변경됐습니다. 다시 확인하세요.')}
      if(board&&typeof animPlaying!=='undefined'&&animPlaying){el('p').textContent='재생을 멈추고 다시 시도하세요.';return}
      const plan={scope,date:date.value,slot:slot.value,count:+count.value,size:+size.value,colors:colors.slice(0,+count.value),groups};
      if(board){
        const existing=state.players.filter(p=>!p.coach&&(PSTeams.has(p.team)||['home','away'].includes(p.team)));
        const surplus=existing.filter(p=>!p.pgBench).length-(people.size-groups.at(-1).length);
        if(surplus>0&&!confirm('기존 선수 자리 '+surplus+'개가 줄어듭니다. 현재 장면에 적용할까요?'))return;
        if(!valid())return dialog.close();
        place(plan,people,palette,workspace);
      }
      draft.sessionGroups=plan;
      saveEditorDraft();dialog.close();toast(board?'현재 장면에 배치했습니다. 훈련을 저장해 주세요.':'명단을 적용했습니다. 훈련을 저장해 주세요.');
    };
    if(!valid())return;
    document.body.append(dialog);dialog.showModal();
    const guard=setInterval(()=>{if(!valid())dialog.close()},250);
    dialog.onclose=()=>{clearInterval(guard);dialog.remove()};
    await update(saved?.groups||[],true);
  };
})();
