// Calendar bridge for the local Studio build. The native editor owns the drawing,
// while each set assigns available players to the board's current player tokens.
(() => {
  'use strict';
  if (self.origin==='null' && new URLSearchParams(location.search).has('admin_preview')) return;
  const id=k=>document.getElementById(k);
  // Let the installed meeting and import plugins add their choices before selecting one.
  window.psStartCreation=function(kind){
    if(!psVaultUnlocked()||psPhoneBoardReadOnly()||document.body.classList.contains("ps-viewonly"))return;
    const extra={opp:".vcc-opp",examples:"#vccEx",import:"#vccImport"};
    if(!Object.hasOwn(extra,kind)&&!['board','train','book','meeting','setpiece'].includes(kind))return;
    const selector=extra[kind]||'[data-create-type="'+kind+'"]';
    window.__openCreateMenu();
    const chooser=id("vCreateChooser");
    queueMicrotask(()=>{
      if(!chooser?.isConnected||!psVaultUnlocked())return;
      const previous=window.__vaultPending;
      chooser.querySelector(selector)?.click();
      const pending=window.__vaultPending;
      if(pending!==previous&&pending?.type==='meeting'&&(kind==='meeting'||kind==='opp'))pending.fromHome=true;
    });
  };
  const copy=o=>JSON.parse(JSON.stringify(o));
  const node=(tag,key)=>Object.assign(document.createElement(tag),{id:key});
  const colors=['red','blue','yellow'];
  const templateCode=i=>i<4?'A'+(i+1):i<8?'B'+(i-3):'N'+(i-7);
  const tokenCode=i=>ctx.lineup.codes[i];
  const size=()=>tokenIDs.length;
  const role=i=>({A:0,B:1,N:2}[tokenCode(i)?.[0]]??(i>=0&&i<size()?4:3));
  const current=()=>ctx.lineup.sets[round];
  const field=s=>s.slice(0,size());
  const filled=s=>field(s).filter(v=>v!=null).length;
  const full=s=>size()>0&&filled(s)===size();
  const players=()=>state.players.filter(p=>!p.coach);
  const playerName=v=>ctx.roster[v][1];
  // Roster text is editable in Studio. Escape at HTML boundaries only.
  const text=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const grip='<svg viewBox="0 0 10 16" width="9" height="15" fill="currentColor" aria-hidden="true">'+[3,8,13].map(y=>'<circle cx="2" cy="'+y+'" r="1.25"/><circle cx="7" cy="'+y+'" r="1.25"/>').join('')+'</svg>';
  let ctx, restoreEditor, round, picked, history, panel, strip, observer, shellGuard, tokenIDs, caption, note;
  let bench, tab, previous, dragging, marked, tokenObserver, pendingSync, removed, bibGroup;
  const bibLabels=['A팀','B팀','중립','','기타'];
  const bibColor=p=>window.PSBoardEdit.bibColor(p);
  const slotColor=i=>bibColor(state.players.find(p=>p.id===tokenIDs[i]));
  const bibName=color=>ctx.bibs.find(b=>b[1]===color)?.[0]||'지정 색상';
  function bibIcon(color){
    return `<svg class="lk-bib" viewBox="-21 -21 42 42" aria-hidden="true"><path d="${ctx.bibShape}" fill="${color||'#fff'}" stroke="#36495c" stroke-linejoin="round" stroke-width="2"/>${color?'':'<path d="M-17 17L17 -17" stroke="#637184" stroke-width="4"/>'}</svg>`;
  }
  function dress(p,color){
    // linkBib distinguishes a deliberately un-bibbed token from a legacy template.
    if(color)p.bib=color;
    else delete p.bib;
    p.linkBib=color;
  }
  function groupColor(k){
    const values=new Set(players().filter(p=>role(p.linkSlot)===k).map(bibColor));
    return values.size===1?[...values][0]:null;
  }
  function newCode(p,used){
    const stamp=String(p.pos||p.num||'').toUpperCase();
    const prefix=/^[NTS]$/.test(stamp)?stamp:({red:'A',blue:'B',yellow:'N'}[p.team]||'C');
    let k=1;
    while(used.has(prefix+k))k++;
    return prefix+k;
  }
  // Copying a shirt in the native editor also copies its old linkSlot. Only the
  // native ID can distinguish an existing position from a newly created one.
  function reconcile(){
    const live=players(), ids=new Set(live.map(p=>p.id));
    if(ids.size===size()&&tokenIDs.every(id=>ids.has(id)))return false;
    const {lineup}=ctx, old=new Map(tokenIDs.map((id,i)=>[id,i]));
    const keep=tokenIDs.filter(id=>ids.has(id));
    const codes=keep.map(id=>tokenCode(old.get(id))), used=new Set(codes);
    for(const [id,i] of old)if(!ids.has(id)){
      removed.set(id,{code:tokenCode(i),values:lineup.sets.map(s=>s[i])});
    }
    for(const p of live)if(!old.has(p.id)){
      const prior=removed.get(p.id)?.code;
      const code=prior&&!used.has(prior)?prior:newCode(p,used);
      used.add(code);codes.push(code);keep.push(p.id);
    }
    lineup.sets=lineup.sets.map((s,r)=>{
      const slots=keep.map(id=>old.has(id)?s[old.get(id)]:null);
      // A board undo may bring a deleted player back. Never double-book a player.
      keep.forEach((id,i)=>{
        const v=removed.get(id)?.values[r];
        if(!old.has(id)&&v!=null&&!slots.includes(v))slots[i]=v;
      });
      return ctx.withBench(slots);
    });
    const inherited=bibLabels.map((_,k)=>groupColor(k));
    tokenIDs=keep;lineup.codes=codes;lineup.size=size();
    for(const p of live)if(!old.has(p.id)&&p.linkBib==null&&!p.bib){
      const color=inherited[role(keep.indexOf(p.id))];
      if(color!=null)dress(p,color);
    }
    history=[];picked=null;note='';
    plan();
    return true;
  }
  function assign(list,active){
    const set=current();
    for(const p of list||[]){
      const slot=tokenIDs.indexOf(p.id);
      if(slot<0)continue;
      const who=set[slot];
      const [number,name]=who==null?[tokenCode(slot),'']:ctx.roster[who];
      Object.assign(p,{num:String(number),name,linkSlot:slot,linkCode:tokenCode(slot)});
      const bib=active?.get(p.id)?.linkBib??(p.linkBib==null&&!p.bib?ctx.bibs[role(slot)][1]:bibColor(p));
      dress(p,bib);
      delete p.img;delete p.hideLabel;
    }
  }
  function base(){
    const d=ctx.drill, b=d.board;
    const point=([x,y])=>n2u(.175+.0065*x,.093+.00814*y);
    const positions=[[.26,.25],[.39,.365],[.245,.59],[.373,.745],[.74,.25],[.61,.365],[.755,.59],[.627,.745],[.5,.145],[.5,.485],[.5,.783]];
    state.players=colors.flatMap(team=>(b[team]||[]).map(pt=>({id:uid++,team,...point(pt)})));
    state.players.forEach((p,i)=>{
      if(ctx.special)Object.assign(p,n2u(...positions[i]));
      p.linkSlot=i;p.pos=b.keepers?.includes(i+1)?'GK':'';
    });
    const kit=[...(b.equipment||[]),...(b.markers||[]).map(([x,y])=>['cone',x,y])];
    state.equipment=kit.map(([team,x,y,rot=0])=>({id:uid++,team,rot,scale:team==='cone'?.52:1,...point([x,y])}));
    const ballAt=(list,key)=>{
      if(Array.isArray(key))return point(key);
      const target=list[key-1]||list[0];
      return {x:target.x+(target.x>555?-34:34),y:target.y-2};
    };
    const first=b.balls?.length?b.balls:[1];
    state.ball={id:'ball',team:'ball',...ballAt(state.players,first[0])};
    const extras=Math.max(first.length,...d.motion.map(m=>m.balls?.length||1))-1;
    for(let i=1;i<=extras;i++)state.equipment.push({id:uid++,team:'ball',...ballAt(state.players,first[i]||1)});
    const corners=[point([0,0]),point([100,100])];
    const zones=[{type:'rect',color:'#66c7ae',pts:corners},{type:'rectdash',color:'#30796b',pts:corners}];
    for(const line of b.lines||[]){
      if(line==='circle')zones.push({type:'ellipse',color:'#30796b',pts:corners});
      else zones.push({type:'line',color:'#30796b',pts:line.map(point)});
    }
    const route=ctx.special?[[.32,.23,.46,.16],[.467,.204,.412,.313],[.42,.399,.473,.462]].map(([x,y,X,Y])=>[n2u(x,y),n2u(X,Y)]):
      b.passes.slice(1).map((pt,i)=>[point(b.passes[i]),point(pt)]);
    state.drawings=[...zones,...route.map(pts=>({type:'pass',color:'#206652',pts}))];
    tokShape='circle';state.tokenScale=.84;state.label='num';window.__nameSize='m';
    tokenIDs=state.players.map(p=>p.id);
    assign(state.players);
    const frames=[{snap:captureSnap(),dur:1,matchPace:true}];
    for(const cue of d.motion){
      const snap=copy(frames.at(-1).snap);
      for(const [k,pt] of Object.entries(cue.moves||{})){
        if(snap.players[k-1])Object.assign(snap.players[k-1],point(pt));
      }
      const keys=(cue.balls||[cue.to]).map(k=>k??cue.to);
      Object.assign(snap.ball,ballAt(snap.players,cue.mark||keys[0]));
      snap.equipment?.filter(p=>p.team==='ball').forEach((ball,i)=>{
        if(keys[i+1])Object.assign(ball,ballAt(snap.players,keys[i+1]));
      });
      snap.drawings=snap.drawings.slice(0,zones.length);
      frames.push({snap,dur:1,matchPace:true});
    }
    window.__animRestore(frames,0);
    Object.assign(editorDraft,{name:d.title,overview:d.purpose,setup:d.space+' · '+d.setup,coaching:d.task||d.question,method:d.method,tags:d.tags||[],rpe:d.rpe||5});
  }
  function syncNames(){
    if(animPlaying)restoreAnimBeforeCapture();
    reconcile();
    assign(state.players);
    const active=new Map(players().map(p=>[p.id,p]));
    for(const s of [...(editorScenes||[]),...(anim.frames||[])]){
      if(!s.snap?.players)continue;
      // Share the new position across scenes without changing existing movement.
      // Native board undo keeps shallow copies of animation snapshots.
      const list=s.snap.players.filter(p=>p.coach||active.has(p.id)).map(p=>({...p}));
      const present=new Set(list.map(p=>p.id));
      for(const [id,p] of active)if(!present.has(id))list.push({...p});
      assign(list,active);s.snap={...s.snap,players:list,tokShape};delete s.thumb;
    }
    renderTokens();renderDrawings();updateDelUI();
    captureActiveTraining();
    if(anim.frames?.length)renderAnimFrames();
    renderSceneStrip();decorateSlots();
  }
  function slotFor(el){
    const t=el?.closest?.('.token[data-id]');
    return t?tokenIDs.findIndex(x=>String(x)===t.dataset.id):-1;
  }
  function decorateSlots(){
    if(!ctx)return;
    const set=current();
    const live=new Map(players().map(p=>[p.id,p]));
    for(const t of id('tokenLayer').querySelectorAll('.token')){
      const i=slotFor(t);if(i<0)continue;
      const p=live.get(tokenIDs[i]);if(!p)continue;
      t.dataset.linkRole=tokenCode(i);
      t.classList.toggle('lk-empty',set[i]===null);
      t.setAttribute('aria-label',tokenCode(i)+' · '+(set[i]===null?'빈 자리':playerName(set[i]))+' · 조끼 '+bibName(bibColor(p)));
      t.setAttribute('tabindex','0');
    }
  }
  // Undoing a native drawing change may restore a snapshot from a different set.
  function onTokens(changes){
    if(!ctx||pendingSync)return;
    if(!changes.some(m=>m.target.id==='board'||m.target.id==='tokenLayer'))return;
    decorateSlots();
    if(animPlaying)return;
    const live=players();
    if(live.length===size()&&!live.some(p=>{
      const i=tokenIDs.indexOf(p.id);
      return i<0||p.linkCode!==tokenCode(i)||p.linkBib!==bibColor(p)||(p.name||'')!==(current()[i]==null?'':playerName(current()[i]));
    }))return;
    pendingSync=requestAnimationFrame(()=>{
      pendingSync=null;
      if(ctx&&!animPlaying){syncNames();paint()}
    });
  }
  // Map the rotation template through the actual first set. A hand-picked neutral
  // stays neutral in fixed mode. An edited later set is protected from regeneration.
  const rotated=()=>ctx.rotation(ctx.lineup);
  function plan(){
    const lineup=ctx.lineup;
    if(!full(lineup.sets[0]))return;
    const next=rotated();
    for(let i=1;i<lineup.sets.length;i++)if(!(lineup.manual&(1<<(i-1))))lineup.sets[i]=next[i];
  }
  function snapshot(){
    history.push({lineup:copy(ctx.lineup),minutes:ctx.minutes,round});
    if(history.length>60)history.shift();
  }
  function change(slots,message){
    const before=current();
    if(slots.every((v,i)=>v===before[i])){picked=null;paint();return}
    snapshot();
    ctx.lineup.sets[round]=ctx.withBench(slots);
    if(round!==0)ctx.lineup.manual|=1<<(round-1);
    else plan();
    if(round===0&&full(current())&&!full(before)&&!ctx.lineup.manual)message=ctx.lineup.sets.length===1?'선수 배치를 완료했어요.':'1세트 완료 · 이후 세트의 교대도 편성했어요.';
    note=message;picked=null;syncNames();paint();
  }
  function place(v,i){
    if(!ctx||i<0||i>=size()||!ctx.roster[v])return;
    const slots=field(current()), from=slots.indexOf(v), was=slots[i];
    if(from!==-1)slots[from]=was;
    slots[i]=v;
    change(slots,was==null?playerName(v)+' → '+tokenCode(i)+' 배치':playerName(v)+' ↔ '+playerName(was)+' 교체');
  }
  function unassign(i){
    const slots=field(current());
    if(i<0||i>=size()||slots[i]==null)return;
    const v=slots[i];slots[i]=null;
    change(slots,playerName(v)+' 선수를 명단으로 돌려보냈어요.');
  }
  function fill(restore=false){
    const slots=field(current()), preferred=restore?ctx.lineup.codes.map(code=>previous.get(code)):rotated()[round];
    for(let i=0;i<size();i++){
      if(slots[i]==null&&preferred[i]!=null&&!slots.includes(preferred[i]))slots[i]=preferred[i];
    }
    if(!restore)for(let i=0;i<size();i++){
      if(slots[i]!=null)continue;
      const v=ctx.roster.findIndex((p,v)=>!slots.includes(v));
      if(v<0)break;
      slots[i]=v;
    }
    change(slots,restore?'이전 배치를 빈자리에 적용했어요.':'빈자리만 채웠어요.');
  }
  function chip(v){
    const [num,name]=ctx.roster[v];
    return `<button type="button" data-person="${v}" aria-pressed="${picked===v}" aria-label="대기 선수 ${text(num)}번 ${text(name)}"><b>${text(num)}</b>${text(name)}</button>`;
  }
  function person(v){
    const [num,name]=ctx.roster[v], slot=current().indexOf(v);
    const playing=slot>=0&&slot<size();
    const label=playing?tokenCode(slot):full(current())?'대기':'미배치';
    const color=playing?slotColor(slot):'';
    return `<div class="lk-card" data-role="${role(slot)}" style="--bib:${color||'#c3ced6'}">
      <button type="button" data-person="${v}" aria-pressed="${picked===v}" aria-label="${text(num)}번 ${text(name)} · ${label}${playing?' · 조끼 '+bibName(color):''}">${grip}<b>${color?bibIcon(color):''}<span>${text(num)}</span></b>${text(name)}${playing?`<small>${label}</small>`:''}</button>
      ${playing?`<button data-clear="${slot}" aria-label="${text(name)} 배치 해제" title="배치 해제">×</button>`:''}
    </div>`;
  }
  function hint(){
    if(picked!==null)return playerName(picked)+' 선택 · 운동장 토큰을 누르세요.';
    if(!size())return '선수 도구로 운동장에 토큰을 추가하세요.';
    if(size()>ctx.roster.length)return '가용 선수보다 자리가 '+(size()-ctx.roster.length)+'개 많아요. 빈자리도 저장할 수 있어요.';
    return note||(full(current())?'대기 선수를 토큰에 놓으면 조끼를 이어받습니다.':'선수를 토큰에 놓으면 그 자리의 조끼를 입어요.');
  }
  function actions(){
    return `<div class="lk-quick">
      <button data-cmd="undo" ${history.length?'':'disabled'}>↶ 실행 취소</button>
      <button data-cmd="clear" ${filled(current())?'':'disabled'}>${round+1}세트 비우기</button>
    </div>`;
  }
  function rosterPanel(){
    const n=ctx.roster.length, s=current(), ready=full(s);
    const lineup=Array.from({length:n},(_,i)=>person(i)).join('');
    const progress=bibLabels.map((label,k)=>{
      const a=field(s).filter((_,i)=>role(i)===k), c=a.filter(v=>v!==null).length;
      if(!a.length)return '';
      const color=groupColor(k);
      const title=label+' 조끼 변경 · '+(color===null?'여러 색':bibName(color));
      return `<button data-role="${k}" data-kit="${k}" aria-expanded="${bibGroup===k}" aria-label="${title}">${color===null?'<span class="lk-mixed">◐</span>':bibIcon(color)}${label} <strong>${c}/${a.length}</strong></button>`;
    }).join('');
    const chooser=bibGroup==null?'':`<div class="lk-bib-picker"><strong>${bibLabels[bibGroup]} 조끼</strong>
      ${ctx.bibs.map(([name,color],index)=>`<button data-wear="${index}" title="조끼 ${text(name)}" aria-label="${bibLabels[bibGroup]} 조끼 ${text(name)}" aria-pressed="${groupColor(bibGroup)===color}">${bibIcon(color)}<span>${text(name)}</span></button>`).join('')}</div>`;
    return `<div class="lk-counts">${progress}</div>${chooser}
      <div class="lk-head"><strong>가용 선수 ${n}명</strong><span>${ready?'대기':'미배치'} ${n-filled(s)}명</span></div>
      <div class="lk-help" aria-live="polite">${text(hint())}</div>
      <div class="lk-grid">${lineup}</div>
      <p class="lk-small">이번 세션 · 필드 ${ctx.counts.field}명 · 골키퍼 ${ctx.counts.gk}명</p>
      <div class="lk-cta">
        ${previous&&!ready&&ctx.lineup.codes.some((code,i)=>s[i]==null&&previous.has(code)&&!field(s).includes(previous.get(code)))?'<button data-cmd="previous" title="이전에 저장한 1세트를 빈자리에만 적용합니다">이전 배치</button>':''}
        <button class="lk-primary" data-cmd="${ready?'rotation':'fill'}" ${!ready&&(!size()||filled(s)===n)?'disabled':''}>${ready?'교대 계획 보기  ›':'남은 자리 자동 배치'}</button>
      </div>${actions()}`;
  }
  function rotationPanel(){
    const {sets,mode,manual}=ctx.lineup, n=ctx.roster.length;
    const start=full(sets[0]),complete=sets.every(full);
    const times=ctx.roster.map((_,i)=>sets.filter(s=>field(s).includes(i)).length*Math.round(ctx.minutes*60));
    const roleText=['A','B','중립','대기','기타'];
    const table=ctx.roster.map(([num,name],i)=>`<div data-time="${i}"><strong>${text(num)} · ${text(name)}</strong>${sets.map(s=>{
      const slot=s.indexOf(i),k=role(slot);
      return `<span data-role="${k}" style="--bib:${slotColor(slot)||'#c3ced6'}">${k===3&&!full(s)?'–':roleText[k]}</span>`
    }).join('')}<b>${ctx.format(times[i])}</b></div>`).join('');
    const index=Math.max(round,1),prev=sets[index-1],next=sets[index];
    const changes=(a,b)=>field(a).filter(i=>i!=null&&!field(b).includes(i)).map(playerName).join(' · ')||'없음';
    const neutrals=tokenIDs.filter((_,i)=>role(i)===2).length;
    return `<div class="lk-options" ${!neutrals||sets.length===1?'hidden':''}>
      <button data-mode="0" aria-pressed="${mode===0}">중립 고정</button>
      <button data-mode="1" aria-pressed="${mode===1}">중립 순환</button></div>
      <p>${sets.length===1?'한 세트 훈련입니다.':!start?'1세트를 먼저 채우면 이후 세트가 편성됩니다.':manual?'직접 바꾼 세트는 1세트를 수정해도 유지됩니다.':mode&&neutrals?'세트마다 중립 역할을 순환합니다.':(neutrals?'중립 '+neutrals+'명은 고정하고, ':'')+(n===size()?'전원이 참여합니다.':'세트마다 '+(n-size())+'명이 대기합니다.')}</p>
      ${start&&manual?'<button class="lk-replan" data-cmd="replan">1세트 기준으로 이후 세트 다시 편성</button>':''}
      ${next&&full(prev)&&full(next)?`<div class="lk-subs"><strong>${index} → ${index+1}세트 교대</strong><div><b>투입</b>${text(changes(next,prev))}</div><div><b>대기</b>${text(changes(prev,next))}</div></div>`:''}
      <div class="lk-table" style="--rounds:${sets.length}"><div><b>선수</b>${sets.map((_,i)=>`<button data-round="${i}" aria-pressed="${i===round}">${i+1}세트</button>`).join('')}<b>참여</b></div>${table}</div>
      ${complete&&times.includes(0)?'<p class="lk-warning">모든 세트 대기 · '+ctx.roster.filter((_,i)=>!times[i]).map(p=>text(p[1])).join(', ')+'</p>':''}
      <div class="lk-quick"><button data-cmd="undo" ${history.length?'':'disabled'}>↶ 실행 취소</button><button data-tab="roster">선수 배치로 돌아가기</button></div>`;
  }
  function syncTiming(){
    const count=ctx.lineup.sets.length;
    Object.assign(editorDraft,{minutes:ctx.minutes,sets:count});
    for(const k of ['lk-min','epMin'])id(k).value=+ctx.minutes.toFixed(2);
    for(const k of ['lk-sets','epSets'])id(k).value=count;
    id('lk-total').textContent='총 '+ctx.format(Math.round(ctx.minutes*60)*count);
  }
  function editTiming(e){
    const el=e.target,sets=el.id==='epSets'||el.id==='lk-sets';
    const m=el.valueAsNumber;
    if(!Number.isInteger(m)||m<(sets?1:0)||m>(sets?20:240)){
      syncTiming();toast(sets?'세트 수는 1~20으로 입력하세요.':'세트당 시간은 0~240분으로 입력하세요.');return;
    }
    if(sets&&m!==ctx.lineup.sets.length){
      snapshot();ctx.resizeSets(ctx.lineup,m);
      round=Math.min(m-1,round);picked=null;note='';
      // Keep seconds from the session sheet when only the set count changes.
      syncNames();
    }else if(!sets)ctx.minutes=m;
    paint();
  }
  function paint(){
    const {sets}=ctx.lineup, s=current(), ready=full(s), n=ctx.roster.length;
    showEditorTab(tab);
    syncTiming();
    const rounds=id('lk-rounds');
    rounds.innerHTML=sets.map((set,r)=>`<button data-round="${r}" aria-pressed="${r===round}">${r+1}세트<span>${full(set)?'배치 완료':filled(set)+' / '+size()}</span></button>`).join('');
    const selected=rounds.children[round];
    if(selected.offsetLeft<rounds.scrollLeft||selected.offsetLeft+selected.offsetWidth>rounds.scrollLeft+rounds.clientWidth)rounds.scrollLeft=selected.offsetLeft;
    panel.innerHTML=`<div class="lk-title"><strong></strong><span>${round+1}세트</span></div>`+(tab==='rotation'?rotationPanel():rosterPanel());
    panel.querySelector('.lk-title strong').textContent=ctx.drill.title;
    const table=panel.querySelector('.lk-table');
    if(table&&round>2)table.scrollLeft=(round-2)*42;
    const waiting=s.slice(size());
    const showBench=ready||waiting.length>0&&waiting.length<=4&&filled(s)>0;
    bench.classList.toggle('lk-waiting',showBench);
    bench.innerHTML=showBench?
      `<strong>${ready?'대기':'미배치'} ${waiting.length}명</strong><div>${waiting.map(chip).join('')}</div><small>${!ready?'빈 토큰에 끌어 배치':!waiting.length?'전원 참여':'토큰에 끌어 교체'}</small>`:
      `<strong>선수 배치 <b>${filled(s)} / ${size()}</b></strong><div class="lk-meter">${field(s).map((v,i)=>`<i style="--team:${slotColor(i)||'#8d9cab'}" class="${v===null?'':'on'}"></i>`).join('')}</div><small>${!size()?'선수 토큰을 추가하세요':size()>n?'가용 선수 '+(size()-n)+'명 부족':round===0?size()+'명 배치 후 2·3세트 자동 편성':'가용 선수를 토큰에 놓으세요'}</small>`;
    document.body.classList.toggle('lk-pick',picked!==null);
    id('editorDone').title=sets.every(full)?'선수 배치와 교대 계획 저장':'비어 있는 자리도 그대로 저장합니다.';
  }
  function changeRound(r){
    if(round===r)return;
    restoreAnimBeforeCapture();round=r;
    if(tab==='details')tab='roster';
    syncNames();
  }
  function action(e){
    const target=e.target.closest('button');
    if(!target||target.disabled)return;
    const d=target.dataset;
    if(d.kit!=null){
      picked=null;bibGroup=bibGroup===+d.kit?null:+d.kit;
      note='';paint();return;
    }
    if(d.wear!=null&&bibGroup!=null){
      const [name,color]=ctx.bibs[+d.wear];
      const targets=players().filter(p=>role(p.linkSlot)===bibGroup);
      if(targets.some(p=>bibColor(p)!==color)){
        pushUndo();
        for(const p of targets)dress(p,color);
        syncNames();
      }
      note=bibLabels[bibGroup]+' · '+(color?name+' 조끼를 입혔어요.':'조끼를 벗겼어요.');
      bibGroup=null;paint();return;
    }
    bibGroup=null;
    if(d.person!=null){
      const v=+d.person,slot=current().indexOf(v);
      if(picked!==null&&picked!==v){
        if(slot<size())return place(picked,slot);
        if(current().indexOf(picked)<size())return place(v,current().indexOf(picked));
      }
      picked=picked===v?null:v;note='';paint();return;
    }
    if(d.clear!=null)return unassign(+d.clear);
    picked=null;note='';
    if(d.tab||d.cmd==='rotation'){
      tab=d.tab||'rotation';
      id('editorPanel').scrollTop=0;
    }else if(d.round!=null)changeRound(+d.round);
    else if(d.cmd==='fill'||d.cmd==='previous')return fill(d.cmd==='previous');
    else if(d.cmd==='clear'){
      if(!filled(current()))return;
      snapshot();
      ctx.lineup.sets[round]=ctx.withBench(Array(size()).fill(null));
      if(round===0){
        for(let r=1;r<ctx.lineup.sets.length;r++)if(!(ctx.lineup.manual&(1<<(r-1))))ctx.lineup.sets[r]=ctx.withBench(Array(size()).fill(null));
      }else ctx.lineup.manual|=1<<(round-1);
      note='선수 배치를 비웠어요. 토큰과 동선은 그대로입니다.';
      syncNames();
    }else if(d.cmd==='undo'&&history.length){
      ({lineup:ctx.lineup,minutes:ctx.minutes,round}=history.pop());
      note='이전 배치로 되돌렸어요.';syncNames();
    }else if(d.mode!=null||d.cmd==='replan'){
      const mode=d.mode!=null?+d.mode:ctx.lineup.mode;
      if(d.mode!=null&&mode===ctx.lineup.mode)return paint();
      snapshot();ctx.lineup.mode=mode;
      if(d.cmd==='replan')ctx.lineup.manual=0;
      plan();syncNames();
    }
    paint();
  }
  // The editor uses SVG shapes and sometimes a transparent input plane. Snap to the
  // nearest shirt or name tag in frame-local CSS pixels, including on a rotated pitch.
  function atPoint(x,y){
    const hit=document.elementFromPoint(x,y);
    const direct=slotFor(hit);
    if(direct>=0)return direct;
    if(hit?.closest('#editorPanel,#lk-bench,#lk-strip'))return -1;
    let distance=Infinity,best=-1;
    for(const token of id('tokenLayer').querySelectorAll('.token')){
      const i=slotFor(token);
      if(i<0)continue;
      const box=token.getBoundingClientRect(), shirt=(token.querySelector('.tok-c')||token).getBoundingClientRect();
      if(!box.width||!box.height)continue;
      const dx=x-shirt.left-shirt.width/2,dy=y-shirt.top-shirt.height/2;
      const d=Math.hypot(dx,dy);
      if((d<Math.max(27,shirt.width*.94)||(x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom))&&d<distance){best=i;distance=d}
    }
    return best;
  }
  function pointTo(i){
    if(marked===i)return;
    marked=i;
    for(const token of id('tokenLayer').querySelectorAll('.token')){
      token.classList.toggle('lk-target',i>=0&&slotFor(token)===i);
    }
  }
  function endDrag(){
    if(!dragging)return;
    const d=dragging;
    dragging=null;
    if(d.src.hasPointerCapture(d.pid))d.src.releasePointerCapture(d.pid);
    d.ghost?.remove();d.src.classList.remove('lk-dragging');
    document.body.classList.remove('lk-drag');
    pointTo(-1);
  }
  function pointerStart(e){
    skipClick=false;
    if(!ctx||e.button!==0||!e.isPrimary||dragging)return;
    const src=e.target.closest('#lk-panel [data-person],#lk-bench [data-person]');
    if(src){
      e.stopImmediatePropagation();
      window.__psCancelTokenStamp?.();
      window.__psCancelEquipStamp?.();
      document.querySelector('#ps-df-tray.on [data-close-tray]')?.click();
      dragging={src,pid:e.pointerId,v:+src.dataset.person,x:e.clientX,y:e.clientY,ghost:null};
      src.setPointerCapture(e.pointerId);
      return;
    }
    if(picked===null)return;
    const i=atPoint(e.clientX,e.clientY);
    if(i!==-1){e.preventDefault();e.stopImmediatePropagation();skipClick=true;place(picked,i)}
  }
  function pointerMove(e){
    const d=dragging;
    if(!ctx||!d||d.pid!==e.pointerId)return;
    e.stopImmediatePropagation();
    const x=e.clientX,y=e.clientY;
    if(!d.ghost){
      if(Math.hypot(x-d.x,y-d.y)<5)return;
      const [num,name]=ctx.roster[d.v];
      d.ghost=node('div','lk-ghost');
      d.ghost.innerHTML=`<b>${text(num)}</b>${text(name)}<span></span>`;
      document.body.appendChild(d.ghost);d.src.classList.add('lk-dragging');
      document.body.classList.add('lk-drag');
    }
    e.preventDefault();
    const i=atPoint(x,y);pointTo(i);
    const zoom=document.body.classList.contains('lk-phone')?1120/window.top.innerWidth:1;
    d.ghost.style.transform='translate3d('+Math.min(innerWidth-165*zoom,x+13*zoom)+'px,'+Math.max(2,y-53*zoom)+'px,0)';
    d.ghost.lastElementChild.textContent=i<0?'':'→ '+tokenCode(i);
  }
  let skipClick=false;
  function pointerEnd(e){
    const d=dragging;
    if(!ctx||!d||d.pid!==e.pointerId)return;
    e.stopImmediatePropagation();
    const moved=!!d.ghost, target=atPoint(e.clientX,e.clientY);
    endDrag();
    if(!moved)return;
    e.preventDefault();skipClick=true;
    if(target>=0)place(d.v,target);
    else if(document.elementFromPoint(e.clientX,e.clientY)?.closest('#lk-bench'))unassign(current().indexOf(d.v));
  }
  window.addEventListener('pointerdown',pointerStart,true);
  window.addEventListener('pointermove',pointerMove,{capture:true,passive:false});
  window.addEventListener('pointerup',pointerEnd,true);
  window.addEventListener('pointercancel',endDrag,true);
  window.addEventListener('lostpointercapture',e=>{if(dragging?.pid===e.pointerId)endDrag()},true);
  window.addEventListener('blur',endDrag);
  window.addEventListener('keydown',e=>{
    if(!ctx)return;
    if(e.key==='Escape'&&(dragging||picked!==null)){
      e.preventDefault();e.stopImmediatePropagation();endDrag();picked=null;paint();
    }else if((e.key==='Enter'||e.key===' ')&&picked!==null&&slotFor(e.target)>=0){
      e.preventDefault();e.stopImmediatePropagation();place(picked,slotFor(e.target));
    }
  },true);
  let saving=false;
  async function done(save){
    if(saving||!ctx)return;
    if(save){
      saving=true;
      try{
        restoreAnimBeforeCapture();
        syncNames();
        if(!size())throw Error('운동장에 선수 토큰을 추가해 주세요.');
        const training=copy(editorTrainings[editorTrainIdx]);
        for(const scene of [...training.scenes,...(training.frames||[])]){
          const ids=new Set(scene.snap?.players?.filter(p=>!p.coach).map(p=>p.id));
          if(ids.size!==size()||tokenIDs.some(uid=>!ids.has(uid)))throw Error('장면별 선수 배치를 확인해 주세요.');
          delete scene.thumb;
        }
        await ctx.save(copy(ctx.lineup),training,ctx.minutes);
       }catch(e){toast(e.message);return}finally{saving=false}
    }
    const back=ctx.back;
    endDrag();tokenObserver.disconnect();cancelAnimationFrame(pendingSync);pendingSync=null;
    ctx=null;
    observer?.disconnect();
    parent.removeEventListener('click',shellGuard,true);
    showEditorTab('details');
    [panel,strip,caption,bench].forEach(el=>el?.remove());
    document.body.classList.remove('linked-training','lk-pick','lk-phone');
    parent.document.body.classList.remove('lk-mini-shell');
    window.top.removeEventListener('resize',fitMobile);
    id('editorPanel').classList.remove('lk-roster');
    window.__editorSchedLink=false;
    window.__psNoDraft=false;
    if(id('editorModal').classList.contains('on'))closeEditor(false);
    restoreEditor?.();restoreEditor=null;
    back();
  }
  function fitMobile(){
    if(!ctx)return;
    const width=window.top.innerWidth;
    const small=width<680;
    parent.document.body.classList.toggle('lk-mini-shell',small);
    document.body.classList.toggle('lk-phone',small);
    document.body.style.setProperty('--lk-zoom',String(Math.max(1,1120/width)));
    id('modalTitle').textContent=small?ctx.drill.title:'훈련 설계';
  }
  function start(data){
    ctx=data; round=0;picked=null;history=[];note='';tab='roster';previous=null;bibGroup=null;
    if(ctx.resume){
      const next=ctx.lineup.sets.findIndex(s=>s.includes(null));
      if(next<0)tab='rotation';
      else round=next;
    }
    removed=new Map();
    ctx.lineup.manual??=ctx.saved?3:0;
    try{
      const saved=ctx.previous;
      const numbers=Array.isArray(saved)?saved:saved?.numbers;
      const codes=Array.isArray(saved)?saved.map((_,i)=>templateCode(i)):saved?.codes;
      if(Array.isArray(numbers)&&Array.isArray(codes)&&numbers.length===codes.length){
        previous=new Map();
        numbers.forEach((no,i)=>{
          const v=ctx.roster.findIndex(([, ,key])=>key===no);
          if(v>=0)previous.set(codes[i],v);
        });
      }
    }catch{}
    tokenObserver=new MutationObserver(onTokens);
    // buildPitch() replaces the token layer on resize and scene changes.
    tokenObserver.observe(id('board'),{childList:true,subtree:true});
    document.body.classList.add('linked-training');
    if(!parent.document.getElementById('lk-resize-style')){
      const style=parent.document.createElement('style');
      style.id='lk-resize-style';
      style.textContent='@layer lkSmall {body.lk-mini-shell #fBoard{position:fixed!important;left:0!important;top:0!important;z-index:999999!important;width:100vw!important;height:100vh!important;max-width:100vw!important;margin:0!important}}';
      parent.document.head.appendChild(style);
    }
    fitMobile();
    window.top.addEventListener('resize',fitMobile);
    if(ctx.saved){
      const design=copy(ctx.saved);
      if(ctx.drill.alias&&design.draft?.name===ctx.drill.alias)design.draft.name=ctx.drill.title;
      for(const scene of [...design.scenes,...(design.frames||[])]){
        if(scene.snap?.tokShape==='shirt')scene.snap.tokShape='circle';
      }
      editorTrainings=[design];
      _activateTraining(0);
      const ordered=players().sort((a,b)=>a.linkSlot-b.linkSlot);
      tokenIDs=ordered.map(p=>p.id);
      ctx.lineup.codes=ordered.map((p,i)=>p.linkCode||templateCode(i));
    }else if(ctx.imported){
      const page=copy(ctx.imported);
      loadEditorTrainings(page,page.name,'train');
      _activateTraining(0);
      tokShape='circle';
      tokenIDs=players().map(p=>p.id);
      if(tokenIDs.length!==ctx.lineup.size)throw Error('보관함의 선수 구성이 달라졌어요.');
      assign(state.players);
    }else base();
    const counts={...ctx.counts};
    syncEpRosterUI({counts,syncInputs:true});
    Object.assign(editorDraft,{sets:ctx.lineup.sets.length,minutes:ctx.minutes,roster:counts});
    editorFileName=ctx.drill.title;
    fillEditorPanel();
    const fields=['epName','epMin','epSets'].map(id);
    const originalFields=fields.map(el=>({readOnly:el.readOnly,title:el.title}));
    const buttons=['editorDone','editorCancel'].map(id), labels=buttons.map(el=>({textContent:el.textContent,title:el.title}));
    const style=id('trainingStrip').style,display=style.display,priority=style.getPropertyPriority('display');
    restoreEditor=()=>{
      fields.forEach((el,i)=>{el.removeEventListener('change',editTiming);Object.assign(el,originalFields[i])});
      buttons.forEach((el,i)=>Object.assign(el,labels[i]));
      style.setProperty('display',display,priority);
    };
    id('epName').readOnly=true;
    id('epName').title='드릴 보관함에서 가져온 이름입니다.';
    for(const input of fields.slice(1)){input.readOnly=false;input.addEventListener('change',editTiming)}
    id('editorDone').textContent='일정에 저장';
    id('editorCancel').textContent='취소';
    caption=node('span','lk-caption');
    caption.textContent=ctx.date+'  '+ctx.stamp+'  /  '+ctx.title;
    id('modalTitle').after(caption);
    panel=node('div','lk-panel');
    editorTabs.after(panel);editor.scrollTop=0;
    strip=node('div','lk-strip');
    strip.innerHTML='<div id="lk-rounds"></div><div id="lk-timing"><label><input id="lk-min" aria-label="세트당 시간(분)" type="number" min="0" max="240" inputmode="numeric">분</label> × <label><input id="lk-sets" type="number" aria-label="세트 수" min="1" max="20" inputmode="numeric">세트</label><output id="lk-total"></output></div>';
    strip.addEventListener('change',editTiming);
    strip.addEventListener('focusin',e=>{if(e.target.tagName==='INPUT')e.target.select()});
    strip.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();e.target.blur()}});
    id('trainingStrip').style.setProperty('display','none','important');
    id('trainingStrip').after(strip);
    bench=node('div','lk-bench');
    strip.after(bench);
    [panel,strip,bench].forEach(el=>el.addEventListener('click',action));
    shellGuard=e=>{
      const btn=e.target.closest('button,a');
      if(!btn||!ctx||btn.closest('#themeSw,#pwMode'))return;
      e.preventDefault();e.stopImmediatePropagation();
      if(btn.closest('[data-next="schedule"]'))toast('일정에 저장하거나 취소하면 일정으로 돌아갑니다.');
      else toast('일정에 저장하거나 취소한 뒤 이동할 수 있어요.');
    };
    parent.addEventListener('click',shellGuard,true);
    observer=new MutationObserver(()=>{if(ctx&&!id('editorModal').classList.contains('on'))done(false)});
    observer.observe(id('editorModal'),{attributes:true,attributeFilter:['class']});
    syncNames();paint();
    undoStack.length=0;redoStack.length=0;
    requestAnimationFrame(()=>{
      const toggle=id('ps-df-anim');
      if(ctx&&(innerHeight<880||window.top.innerWidth<680)&&toggle?.getAttribute('aria-expanded')==='true')toggle.click();
    });
  }
  window.addEventListener('click',e=>{
    if(!ctx)return;
    if(e.detail&&skipClick){
      skipClick=false;e.stopImmediatePropagation();e.preventDefault();return;
    }
    const btn=e.target.closest('#editorDone,#editorCancel');
    if(!btn)return;
    e.preventDefault();e.stopImmediatePropagation();
    done(btn.id==='editorDone');
  },true);
  // On a planner launch the calling date already owns the roster.
  const originalAuto=epAutoRoster;
  epAutoRoster=function(...args){return window.__psNoDraft && window.__editorSchedLink==='edit'?false:originalAuto.apply(this,args)};
  // The calendar owns its own saved copies. Keep a standalone training draft
  // separate even when Studio starts a blank editor for a calendar entry.
  function prepare(){
    const prior=window.__editorDraft, priorGuard=window.__psNoDraft;
    window.__psNoDraft=true;
    return ()=>{
      if(!id('editorModal').classList.contains('on'))window.__psNoDraft=priorGuard;
      if(!prior||window.__editorDraft)return;
      window.__editorDraft=prior;
      boardStore.set(EDRAFT_KEY,prior);
    };
  }
  function leave(next){
    if(!id('editorModal').classList.contains('on'))return next();
    if(editorReadOnly){closeEditor(false);return next()}
    if(window.__exitAsking)return;
    window.__exitAsking=1;
    window.psChoice('편집 중인 훈련을 저장하고 나갈까요?',[
      {label:'저장하고 나가기',primary:true,value:'save'},
      {label:'저장 안 하고 나가기',danger:true,value:'discard'},
      {label:'계속 편집',value:null}
    ],choice=>{
      window.__exitAsking=0;
      if(!choice)return;
      if(choice==='discard'&&editorLibId==null)clearEditorDraft();
      closeEditor(choice==='save');
      next();
    });
  }
  // The native dock and this panel use the same tools, undo stack and board.
  const editor=id('editorPanel');
  const editorTabs=node('div','lk-tabs'),palette=node('div','lk-tools');
  const drawButton=key=>id('toolSeg')?.querySelector('button[data-tool="'+key+'"]');
  const stampButton=key=>id('cmd-stamp-group')?.querySelector('[data-stamp-kind="'+key+'"]');
  // Share the native cropper, undo stack and scene updates. The shortcut
  // works on a single selected token, never an entire multi-selection.
  function syncTokenPhoto(selection){
    const row=palette.querySelector('#lk-photo');
    if(!row)return;
    const players=selection||selectedPlayers(true);
    const p=players.length===1?players[0]:null;
    const preview=row.querySelector('img'),num=row.querySelector('b');
    const src=typeof p?.img==='string'&&p.img.startsWith('data:image/')?p.img:'';
    if(src){
      if(preview.getAttribute('src')!==src)preview.src=src;
      preview.style.backgroundColor=p.imgBg||'';
    }else if(preview.hasAttribute('src'))preview.removeAttribute('src');
    preview.hidden=!src;
    num.hidden=!!src||!p;
    if(!num.hidden)num.textContent=p.num??'';
    const label=row.querySelector('span');
    label.textContent=p?(p.name||'선수 사진'):(players.length?'한 명만 선택하세요':'선수 토큰을 선택하세요');
    label.title=label.textContent;
    const upload=row.querySelector('[data-upload]');
    upload.disabled=!p;
    upload.textContent=p?.img?'사진 바꾸기':'사진 올리기';
    row.querySelector('[data-remove-photo]').hidden=!p?.img;
  }
  function bindTokenPhoto(){
    palette.insertAdjacentHTML('afterbegin',`<div id="lk-photo">
      <img alt="" hidden><b hidden></b><span></span>
      <button type="button" data-upload></button>
      <button type="button" data-remove-photo aria-label="사진 빼기" title="사진 빼기" hidden>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>
      </button>
    </div>`);
    const run=key=>{if(selectedPlayers(true).length===1)id(key)?.click()};
    palette.querySelector('[data-upload]').onclick=()=>run('photoBtn');
    palette.querySelector('[data-remove-photo]').onclick=()=>run('photoDelBtn');
    syncTokenPhoto();
  }
  function renderPalette(){
    palette.innerHTML=`<div class="lk-tools-head"><strong>그리기</strong>
      <button type="button" data-dock="undoBtn" aria-label="실행 취소" title="실행 취소"></button>
      <button type="button" data-dock="redoBtn" aria-label="다시 실행" title="다시 실행"></button></div>
      <div class="lk-tools-grid" aria-label="그리기 도구" role="group"></div>
      <div class="lk-pen" role="group" aria-label="펜 색과 선 스타일">
        <button type="button" data-dock="lineStyleBtn" title="선 굵기와 모양">선 설정</button>
      </div>
      <div class="lk-tools-head lk-player-head"><strong>선수와 장비</strong></div>
      <p class="lk-drag-tip">운동장으로 끌어 놓거나 선택 후 운동장을 누르세요.</p><div class="lk-team-rows" aria-label="배치 도구" role="group"></div>`;
    bindTokenPhoto();
    const draw=palette.querySelector('.lk-tools-grid');
    const place=palette.querySelector('.lk-team-rows');
    const training=editor.contains(palette);
    const teamPills=()=>Array.from(document.querySelectorAll('#benchCat .tpill[data-cat]'));
    const teamName=el=>window.PSTeams?.name?.(el.dataset.cat)||el.dataset.dfLabel||el.textContent;
    for(const button of palette.querySelectorAll('[data-dock]')){
      const dock=id(button.dataset.dock);
      if(!dock){button.remove();continue}
      if(!button.textContent)button.append(dock.querySelector('svg')?.cloneNode(true)||button.title);
      button.onclick=()=>{
        dock.click();
        // The native line popover normally anchors to the bottom toolbar.
        const pop=id('lsPop');
        if(button.dataset.dock==='lineStyleBtn'&&pop&&!dock.getClientRects().length){
          pop.classList.add('lk-line-pop');
          const anchor=button.getBoundingClientRect();
          pop.style.left=Math.max(8,anchor.left-pop.offsetWidth-8)+'px';
          pop.style.top=Math.max(8,Math.min(anchor.top,innerHeight-pop.offsetHeight-8))+'px';
        }
      };
    }
    const pen=palette.querySelector('.lk-pen');
    for(const [color,label] of Object.entries({
      '#1c1c1e':'검정','#ffffff':'흰색','#ff453a':'빨강','#ff9f0a':'주황',
      '#ffd60a':'노랑','#30d158':'초록','#0a84ff':'파랑','#5e5ce6':'보라'
    })){
      const swatch=id('swatches')?.querySelector('[data-c="'+color+'"]');
      if(!swatch)continue;
      const b=document.createElement('button');
      b.type='button';b.dataset.ink=color;b.style.setProperty('--ink-color',color);
      b.setAttribute('aria-label',label+' 펜');b.title=label;
      b.onclick=()=>{swatch.click();syncPalette()};
      pen.insertBefore(b,pen.lastElementChild);
    }
    // Use the existing dock's gesture handler so a tap stamps repeatedly and
    // dragging onto the pitch keeps its coordinate conversion and undo history.
    function connectPlacement(b,source,keyPress){
      if(!b.dataset.team)b.insertAdjacentHTML('beforeend',grip.replace('<svg ','<svg class="lk-grip" '));
      b.title='운동장으로 끌어 놓기 · '+(b.getAttribute('aria-label')||b.textContent);
      const chooseTeam=()=>{
        // Switching teams cancels the old stamp. Keep the current one for repeat/toggle.
        if(b.dataset.team&&window.__getBenchCat2()!==b.dataset.team)window.__setBenchCat(b.dataset.team);
      };
      const end=()=>document.body.classList.remove('lk-placing');
      b.addEventListener('pointerdown',e=>{
        if(e.button!==0||!e.isPrimary)return;
        document.body.classList.add('lk-placing');
        const done=()=>{
          end();window.removeEventListener('pointerup',done,true);window.removeEventListener('pointercancel',done,true);window.removeEventListener('blur',done);
        };
        window.addEventListener('pointerup',done,true);window.addEventListener('pointercancel',done,true);window.addEventListener('blur',done);
      });

      b.onpointerdown=e=>{
        if(e.button!==0||!e.isPrimary)return;
        chooseTeam();
        const original=source();
        if(!original)return;
        original.dispatchEvent(new PointerEvent('pointerdown',{clientX:e.clientX,clientY:e.clientY,
          button:0,pointerId:e.pointerId,pointerType:e.pointerType,cancelable:true}));
      };
      b.onclick=e=>{
        if(!e.detail||!source()){chooseTeam();keyPress()}
        syncPalette();
      };
    }
    function tile(group,key,label,icon){
      const b=document.createElement('button');
      b.type='button';b.dataset.pick=key;
      b.append(icon);
      if(label){
        const name=document.createElement('span');name.textContent=label;b.append(name);
      }
      group.append(b);
      return b;
    }
    for(const [key,label] of Object.entries({
      move:'선택',pass:'패스',run:'이동',dribble:'드리블',free:'펜',
      line:'직선',dashline:'점선',link:'연결선',text:'글자',eraser:'지우개',
      rect:'구역',rectline:'사각형',rectdash:'점선 박스',ellipse:'원형',poly:'다각형'
    })){
      const original=drawButton(key);
      if(!original)continue;
      const b=tile(draw,key,label,original.querySelector('svg')?.cloneNode(true)||'');
      b.title=original.title||label;
      b.onclick=()=>{drawButton(key).click();syncPalette()};
    }
    const roles={player:'선수',GK:'골키퍼',N:'중립',T:'타깃',C:'코치'};
    const headings=document.createElement('div');
    headings.className='lk-role-labels';
    headings.setAttribute('aria-hidden','true');
    for(const label of ['',...Object.values(roles)]){
      const span=document.createElement('span');span.textContent=label;headings.append(span);
    }
    // Mirror the dock's visible teams, including extra teams added to this board.
    // Rebuild only when the list changes so token updates never move focus.
    place.refreshTeams=()=>{
      const pills=teamPills();
      const keys=pills.map(p=>p.dataset.cat).join(' ');
      if(place.dataset.teams===keys)return;
      place.dataset.teams=keys;
      place.replaceChildren(headings);
      for(const pill of pills){
        const row=document.createElement('div'),name=document.createElement('strong');
        row.className='lk-team-row lk-tools-grid';
        name.textContent=teamName(pill);
        row.setAttribute('role','group');row.setAttribute('aria-label',name.textContent);
        row.append(name);
        for(const [key,label] of Object.entries(roles)){
          const b=tile(row,key,null,document.createElement('b'));
          b.dataset.team=pill.dataset.cat;
          b.setAttribute('aria-label',name.textContent+' '+label);
          connectPlacement(b,()=>stampButton(key),()=>{
            stampButton(key)?.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',cancelable:true}));
          });
        }
        place.append(row);
      }
    };
    place.refreshTeams();
    if(training){
      const playerHead=palette.querySelector('.lk-player-head');
      playerHead.querySelector('strong').textContent='선수';
      const formation=document.createElement('button');
      formation.type='button';formation.className='lk-link';
      formation.textContent='포메이션 ›';
      formation.onclick=()=>{showEditorTab('settings');id('cmd-board-settings-form-tab')?.click()};
      playerHead.append(formation);
    }
    if(training&&id('railEquip')&&id('eqColCtl')){
      const head=document.createElement('div')
      head.className='lk-tools-head lk-equipment-head'
      head.innerHTML='<strong>훈련 장비</strong><button type="button" class="lk-link" data-add-gear>＋ 내 장비</button>'
      head.querySelector('button').onclick=()=>triggerEquipUpload()
      const gear=document.createElement('div')
      gear.className='lk-tools-grid lk-equipment'
      gear.setAttribute('role','group')
      gear.setAttribute('aria-label','훈련 장비')
      const colors=document.createElement('div')
      colors.className='gear-colors'
      colors.setAttribute('role','group')
      colors.setAttribute('aria-label','도구 색상 선택')
      colors.innerHTML='<strong>도구 색상</strong>'
      for(const dot of id('eqColCtl').querySelectorAll('.eqdot')){
        const b=document.createElement('button')
        b.type='button'
        b.title=dot.title;b.setAttribute('aria-label',dot.title)
        b.dataset.tone=dot.dataset.col
        if(dot.dataset.col)b.style.setProperty('--tone',dot.dataset.col)
        else b.textContent='기본'
        b.onclick=()=>{dot.click();syncPalette()}
        colors.append(b)
      }
      const wheel=document.createElement('input')
      wheel.type='color';wheel.value=equipColor||'#14213d'
      wheel.title='도구 색상 직접 선택';wheel.setAttribute('aria-label',wheel.title)
      wheel.oninput=()=>{
        equipColor=wheel.value
        id('eqColWheel').value=equipColor
        for(const dot of id('eqColCtl').querySelectorAll('.eqdot'))dot.classList.toggle('on',dot.dataset.col===equipColor)
        syncEqColorTrigger();syncPalette()
      }
      wheel.onchange=()=>{renderBench();renderRailEquipment();syncPalette()}
      colors.append(wheel)
      palette.append(head,gear,colors)
      const rail=id('railEquip')
      let last=''
      gear.refreshItems=()=>{
        const sources=Array.from(rail.querySelectorAll('.equip:not(.chip-upload)'))
        const signature=sources.map(el=>el.dataset.imageId||el.dataset.marker||el.dataset.equip).join('|')
        if(signature===last)return
        last=signature
        gear.replaceChildren()
        const marker=['#e23b3b','#d4a017','#34a56f']
        let custom=0
        for(const [idx,c] of sources.entries()){
          const isImage=c.classList.contains('chip-img')
          const n=marker.indexOf(c.dataset.marker)
          const val=c.dataset.equip
          if(!val)continue
          const key=n>=0?['marker-red','marker-yellow','marker-green'][n]:isImage?'img-'+(++custom):val
          const label=isImage?'내 장비 '+custom:c.title
          const src=()=>rail.children[idx]
          const pic=c.querySelector('svg,img').cloneNode(true)
          const b=tile(gear,key,label,pic)
          b.dataset.equip=val
          if(n>=0)b.dataset.marker=c.dataset.marker
          if(isImage)b.oncontextmenu=e=>{e.preventDefault();src()?.dispatchEvent(new MouseEvent('contextmenu',{cancelable:true}))}
          connectPlacement(b,src,()=>equipStampSelect(src(),'equip',val,b.dataset.marker||null,isImage?{src:pic.src}:null))
        }
      }
      gear.refreshItems()
    }else if(!training){
      const gear=document.createElement('div');
      gear.className='lk-tools-grid lk-board-gear';
      gear.setAttribute('aria-label','배치 도구');gear.setAttribute('role','group');
      palette.append(gear);
      for(const key of ['ball','cone','marker','goalH','minigoal','pole','dummy','ladder','hurdle','minihurdle']){
        if(!EQUIP_TYPES.includes(key))continue;
        const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
        icon.setAttribute('viewBox','-22 -22 44 44');icon.innerHTML=equipSVGInner(key);
        icon.style.color=EQUIP_COL_DEF[key]||'currentColor';
        const b=tile(gear,key,EQUIP_LABEL[key],icon);
        const source=()=>[...id('railEquip')?.querySelectorAll('.chip.equip')||[]]
          .find(el=>el.title===(key==='marker'?'빨강 마커':EQUIP_LABEL[key]));
        connectPlacement(b,source,()=>equipStampSelect(source()||b,'equip',key,key==='marker'?EQUIP_COL_DEF.marker:null));
      }
    }
    palette.querySelectorAll('svg').forEach(icon=>icon.setAttribute('aria-hidden','true'));
  }
  function syncPalette(){
    if(!editor.classList.contains('lk-tool-view')&&(!boardTools.contains(palette)||boardTools.hidden))return;
    palette.querySelector('.lk-team-rows')?.refreshTeams();
    const gear=palette.querySelector('.lk-equipment')
    if(gear){
      gear.refreshItems()
      for(const chip of palette.querySelectorAll('.gear-colors button')){
        chip.setAttribute('aria-pressed',String(chip.dataset.tone===(equipColor||'')))
      }
      const wheel=palette.querySelector('.gear-colors input')
      if(equipColor&&wheel.value!==equipColor)wheel.value=equipColor
      for(const b of gear.children){
        const type=b.dataset.equip
        const src=b.querySelector('svg')
        if(src&&type!=='marker')src.style.color=EQUIP_COL_DEF[type]?(equipColor||EQUIP_COL_DEF[type]):'currentColor'
      }
    }
    const selectedTeam=window.__getBenchCat2?.();
    const active=window.__psTokenStampActive?
      id('cmd-stamp-group')?.querySelector('[aria-pressed="true"][data-stamp-kind]')?.dataset.stampKind:
      window.__psEquipStampActive?equipStamp?.val:document.body.dataset.tool;
    for(const b of palette.querySelectorAll('[data-ink]'))b.setAttribute('aria-pressed',String(b.dataset.ink===state.color));
    for(const button of palette.querySelectorAll('[data-pick]')){
      const {pick:key,team}=button.dataset,badge=button.querySelector('b');
      if(badge){
        const src=stampButton(key);
        if(!src)continue;
        if(key==='player'||key==='GK'){
          const gk=key==='GK',color=gk?gkColFor(team):teamHex(team);
          badge.textContent=gk?'GK':String(window.__psNextAutoNumber(team));
          badge.style.background=gk?gkChipBG(team):color;
          badge.style.color=autoTxt(color);
        }else{
          badge.textContent=key;
          badge.style.background=src.style.background;badge.style.color=src.style.color;
        }
      }
      const on=button.dataset.marker ? active==='marker'&&button.dataset.marker===equipStamp?.color :
        button.dataset.equip==='img'?active==='img'&&button.querySelector('img')?.src===equipStamp?.extra?.src:key===active;
      button.setAttribute('aria-pressed',String(on&&(!team||team===selectedTeam)));
    }
  }
  // Move the live controls, preserving every handler and the original dock position.
  const settingsHome=document.createComment('training settings return point');
  let unmountTraining;
  function settingsPane(on){
    const box=id('cmd-board-settings-pop');
    if(!box)return;
    if(on&&!settingsHome.parentNode){
      window.__psToggleBoardSettings?.('force-close');
      box.before(settingsHome);
      editorTabs.after(box);
      box.setAttribute('aria-hidden','false');
      box.setAttribute('role','region');
      box.classList.add('bt-inline-settings');
      unmountTraining=mountSettings(box);
      box.__psSelectTab?.('pitch');
    }else if(!on&&settingsHome.parentNode){
      unmountTraining?.();unmountTraining=null;
      box.classList.remove('bt-inline-settings');
      settingsHome.replaceWith(box);
      box.setAttribute('aria-hidden','true');
      box.setAttribute('role','dialog');
    }
    editor.classList.toggle('lk-settings',on);
  }
  function showEditorTab(key){
    editor.scrollTop=0;
    settingsPane(key==='settings');
    const tools=key==='tools';
    editor.classList.toggle('lk-available',key==='available');
    window.trainingPool?.(key==='available');
    if(!tools&&editor.classList.contains('lk-tool-view'))drawButton('move')?.click();
    editor.classList.toggle('lk-tool-view',tools);
    editor.classList.toggle('lk-roster',key==='roster'||key==='rotation');
    for(const b of editorTabs.children)b.setAttribute('aria-pressed',String(b.dataset.tab===key));
    if(tools){
      if(!palette.childElementCount)renderPalette();
      else syncTokenPhoto();
      syncPalette();
    }
  }
  // Reuse Studio's dock, saved fold preference and keyboard shortcut.
  let restoreDockLabels;
  function trainingDock(editable){
    restoreDockLabels?.();restoreDockLabels=null;
    if(!editable)return;
    const dock=id('ps-command-dock'),fold=id('ps-df-fold');
    const open=dock?.querySelector('#cmd-dock-handle .open');
    if(!fold||!open)return;
    const previous=[fold,open].map(b=>[b,b.title,b.getAttribute('aria-label')]);
    const caption=open.textContent;
    fold.title='하단 툴바 접기';open.title='하단 툴바 펼치기';
    open.textContent='툴바 펼치기';
    for(const b of [fold,open])b.setAttribute('aria-label',b.title);
    function focusToggle(){
      const next=this===fold?open:fold;
      requestAnimationFrame(()=>{if(next.getClientRects().length)next.focus({preventScroll:true})});
    }
    fold.addEventListener('click',focusToggle);open.addEventListener('click',focusToggle);
    restoreDockLabels=()=>{
      open.textContent=caption;
      for(const [b,title,label] of previous){
        b.title=title;b.setAttribute('aria-label',label);
        b.removeEventListener('click',focusToggle);
      }
    };
  }
  // Both editors use one palette and the same native commands. Only move it
  // when switching workspaces, so folding never resets a tool or a drawing.
  const boardView=id('boardView'),stage=id('boardStage');
  const boardTools=node('aside','boardTools'),handle=node('button','boardToolsToggle');
  let sidePref=null;
  try{sidePref=localStorage.getItem('ps_board_side_tools_v1')}catch{}
  window.psAppendBoardExit=box=>{
    if(parent===window||typeof parent.psBoardHome!=='function')return;
    const exit=document.createElement('button');
    exit.type='button';exit.className='bp-set';exit.textContent='나가기';exit.title='보드 홈으로 나가기';
    exit.onclick=()=>parent.psBoardHome();box.append(exit);
  };
    // Reuse the board's live controls. Undo only the layout properties we own
    // when the same nodes return to the floating settings dialog.
  function mountSettings(panel){
      const content=panel.querySelector('.cmd-board-settings-content');
      const bar=panel.querySelector('.cmd-board-settings-tabs');
      const cleanup=[];
      function style(el,props){
        if(!el)return;
        for(const [key,value] of Object.entries(props)){
          const prev=el.style.getPropertyValue(key),priority=el.style.getPropertyPriority(key);
          el.style.setProperty(key,value,'important');
          cleanup.push(()=>el.style.setProperty(key,prev,priority));
        }
      }
      if(panel.parentElement===editor)style(editor,{display:'flex','flex-direction':'column',overflow:'hidden','min-height':'0'});
      const previousHidden=panel.getAttribute('aria-hidden');
      panel.removeAttribute('aria-hidden');
      cleanup.push(()=>{if(previousHidden!==null)panel.setAttribute('aria-hidden',previousHidden)});
      style(panel,{flex:'1 1 0','min-height':'0',overflow:'hidden'});
      style(content,{flex:'1 1 0','min-height':'0','overflow-y':'auto','overflow-x':'hidden',
        'overscroll-behavior':'contain','padding':'4px 5px 20px','scrollbar-width':'thin'});
      style(bar,{margin:'0 0 4px',padding:'0',gap:'0',background:'transparent',
        'border-radius':'0','border-bottom':'1px solid var(--lk-edge)',flex:'none'});
      const head=panel.querySelector('.cmd-board-settings-head');
      style(head,{order:'2',padding:'5px 0',border:'none','min-height':'0',flex:'none'});
      style(head.querySelector('.cmd-board-settings-title'),{display:'none'});
      const look=id('cmd-board-settings-look-tab'),oldLabel=look.textContent;
      if(oldLabel==='선수 표시')look.textContent='선수';
      cleanup.push(()=>{look.textContent=oldLabel});
      const styled=new WeakSet();
      function sync(){
        for(const b of bar.querySelectorAll('button')){
          if(styled.has(b))continue;
          styled.add(b);
          style(b,{margin:'0',padding:'0 1px',flex:'1 1 0','min-width':'0',height:'40px',
            'border-radius':'0',background:'transparent','box-shadow':'var(--bt-mark,none)',
            'font-size':'var(--t-3)',color:'var(--bt-label,var(--lk-muted))'});
        }
      }
      sync();
      const watch=new MutationObserver(sync);
      watch.observe(bar,{childList:true});
      const reset=()=>{content.scrollTop=0};
      function moveTab(e){
        if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
        const items=Array.from(bar.querySelectorAll('button'));
        const current=items.indexOf(e.target);
        if(current<0)return;
        e.preventDefault();e.stopImmediatePropagation();
        const next=items[(current+(e.key==='ArrowRight'?1:-1)+items.length)%items.length];
        next.click();next.focus();
      }
      bar.addEventListener('keydown',moveTab,true);
      cleanup.push(()=>bar.removeEventListener('keydown',moveTab,true));
      bar.addEventListener('click',reset);
      reset();
      for(const key of ['pitchSeg','cmdPitchViewSeg','shapeSeg']){
        const seg=id(key);
        if(!seg)continue;
        style(seg.closest('.menurow').querySelector('.menulbl'),{flex:'none',width:'auto','min-height':'0'});
        style(seg.closest('.menurow'),{'flex-direction':'column','align-items':'stretch',gap:'5px'});
        style(seg,{display:'grid','grid-template-columns':'repeat('+(key==='pitchSeg'?3:key==='shapeSeg'?'auto-fit':4)+',minmax('+(key==='shapeSeg'?'54px':'0')+',1fr))',
          width:'100%','max-width':'100%',gap:'5px',padding:'0',background:'transparent'});
        for(const b of seg.querySelectorAll('button')){
          style(b,{...(key==='shapeSeg'?{}:{display:'flex'}),height:'auto','min-height':'56px','justify-content':'center',padding:'4px',
            'flex-direction':'column',gap:'4px','border-radius':'9px',width:'100%',
            'box-shadow':'inset 0 0 0 1px var(--bt-border,var(--lk-edge))',
            background:'var(--bt-fill,var(--lk-bg))',color:'var(--bt-label,var(--lk-ink))'});
        }
      }
      const extra=[];
      function add(parent,html){
        const el=document.createElement('div');
        el.className='bt-extra';el.innerHTML=html;parent.prepend(el);extra.push(el);
        return el;
      }
      const presets=add(content,'<button data-tone="calm">경기 분석</button><button data-tone="train">훈련</button><button data-tone="navy">발표</button>');
      presets.classList.add('bt-presets');
      presets.setAttribute('aria-label','피치와 전술 구역 바로 선택');
      for(const b of presets.children)b.title={calm:'딥그린 · 구역 없음',train:'훈련 · 격자',navy:'네이비 · 3등분'}[b.dataset.tone];
      presets.onclick=e=>{
        const tone=e.target.dataset.tone;
        if(!tone)return;
        id('pitchSeg').querySelector('[data-p="'+tone+'"]')?.click();
        const zone={calm:'off',train:'grid',navy:'thirds'}[tone];
        id('zonePreset')?.querySelector('[data-ps="full|'+zone+'"]')?.click();
      };
      const colors=add(content,'');
      colors.classList.add('bt-colors');
      for(const key of ['blue','red']){
        const src=document.querySelector('.teamcol-sw input[data-team="'+key+'"]');
        if(!src)continue;
        const label=document.createElement('label'),picker=document.createElement('input');
        label.textContent=src.getAttribute('aria-label');
        picker.type='color';picker.value=src.value;
        label.append(picker);colors.append(label);
        for(const type of ['input','change'])picker.addEventListener(type,()=>{
          src.value=picker.value;src.dispatchEvent(new Event(type,{bubbles:true}));
        });
        const syncColor=()=>{picker.value=src.value};
        bar.addEventListener('click',syncColor);
        cleanup.push(()=>bar.removeEventListener('click',syncColor));
      }
      const form=add(content,'<button data-format="all">전체</button><button data-format="11">11인제</button><button data-format="8">8인제</button><button data-format="5">풋살</button>');
      form.classList.add('bt-format');
      function chooseFormat(value){
        for(const btn of form.children)btn.setAttribute('aria-pressed',String(btn.dataset.format===value));
        for(const el of document.querySelectorAll('#emptyHint .eh-forms [data-f],#emptyHint .eh-sub')){
          const code=el.dataset.f;
          const count=code?.startsWith('f')?5:code?.split('').reduce((n,x)=>n+Number(x),1);
          el.classList.toggle('bt-filtered',value!=='all'&&code!==''&&String(count)!==value);
        }
      }
      form.onclick=e=>{if(e.target.dataset.format)chooseFormat(e.target.dataset.format)};
      chooseFormat('all');
      cleanup.push(()=>chooseFormat('all'));
      const screen=add(content,'<button data-show>하단 도구 펼치기</button><button data-hide>접기</button>');
      screen.classList.add('bt-screen');
      const dockState=()=>{
        const folded=document.body.classList.contains('cmd-dock-folded');
        screen.firstChild.setAttribute('aria-pressed',String(!folded));
        screen.lastChild.setAttribute('aria-pressed',String(folded));
      };
      screen.firstChild.onclick=()=>window.__psDockFold?.('open');
      screen.lastChild.onclick=()=>window.__psDockFold?.('close');
      const dockWatch=new MutationObserver(dockState);
      dockWatch.observe(document.body,{attributes:true,attributeFilter:['class']});
      dockState();cleanup.push(()=>dockWatch.disconnect());
      for(const h of panel.querySelectorAll('#viewMenu>.bs-sec')){
        const rows=[];
        for(let r=h.nextElementSibling;r&&!r.classList.contains('bs-sec')&&r.dataset.bsTab===h.dataset.bsTab;r=r.nextElementSibling)rows.push(r);
        if(!rows.length)continue;
        const toggle=document.createElement('button');
        toggle.type='button';toggle.className='bt-section';
        toggle.textContent=h.textContent;
        const original=Array.from(h.childNodes);
        h.replaceChildren(toggle);
        toggle.setAttribute('aria-expanded','true');
        const collapsed=[];
        function expand(){
          collapsed.splice(0).forEach(restore=>restore());
          toggle.setAttribute('aria-expanded','true');
        }
        toggle.onclick=()=>{
          if(collapsed.length)return expand();
          toggle.setAttribute('aria-expanded','false');
          for(const r of rows){
            const value=r.style.display,priority=r.style.getPropertyPriority('display');
            r.style.setProperty('display','none','important');
            collapsed.push(()=>r.style.setProperty('display',value,priority));
          }
        };
        cleanup.push(()=>{expand();h.replaceChildren(...original)});
      }
      let themeSwitch;
      try{themeSwitch=window.parent.document.getElementById('themeSw')}catch{}
      if(themeSwitch){
        const theme=add(content,'<button data-mode="light">밝게</button><button data-mode="dark">어둡게</button><button data-mode="auto">자동</button>');
        theme.classList.add('bt-screen');
        theme.setAttribute('aria-label','앱 테마');
        const syncTheme=()=>{
          for(const b of theme.children){
            const src=themeSwitch.querySelector('[data-theme="'+b.dataset.mode+'"]');
            b.setAttribute('aria-pressed',String(!!src?.classList.contains('on')));
          }
        };
        theme.onclick=e=>{
          const src=themeSwitch.querySelector('[data-theme="'+e.target.dataset.mode+'"]');
          if(src){src.click();document.body.classList.toggle('fmdark',themeSwitch.ownerDocument.body.classList.contains('fmdark'));syncTheme()}
        };
        syncTheme();
      }
      const motion=add(content,'<button type="button" data-play>장면 재생</button><button type="button" data-loop>반복</button><select aria-label="장면 이동 속도"></select>');
      motion.classList.add('bt-playback');
      const speed=id('animSpeedSel'),play=id('animPlay'),loop=id('animLoopBtn');
      if(speed&&play&&loop){
        const sel=motion.querySelector('select'),go=motion.querySelector('[data-play]'),again=motion.querySelector('[data-loop]');
        sel.replaceChildren(...Array.from(speed.options,o=>o.cloneNode(true)));
        const refresh=()=>{
          sel.value=speed.value;sel.disabled=speed.disabled;
          go.disabled=play.disabled;again.disabled=loop.disabled;
          go.textContent=play.getAttribute('aria-pressed')==='true'?'일시 정지':'장면 재생';
          again.setAttribute('aria-pressed',String(loop.getAttribute('aria-pressed')==='true'));
        };
        go.onclick=()=>play.click();again.onclick=()=>loop.click();
        sel.onchange=()=>{speed.value=sel.value;speed.dispatchEvent(new Event('change',{bubbles:true}));refresh()};
        const observer=new MutationObserver(refresh);
        for(const el of [play,loop,speed])observer.observe(el,{attributes:true,attributeFilter:['disabled','aria-pressed']});
        speed.addEventListener('change',refresh);bar.addEventListener('click',refresh);refresh();
        cleanup.push(()=>{observer.disconnect();speed.removeEventListener('change',refresh);bar.removeEventListener('click',refresh)});
      }else motion.remove();
      return ()=>{
        watch.disconnect();bar.removeEventListener('click',reset);
        extra.forEach(el=>el.remove());
        cleanup.reverse().forEach(fn=>fn());
        reset();
      };
    }
  function setupBoardTools(){
    const sideIcon='<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M14 4v16"/></svg>';
    boardTools.setAttribute('aria-label','작전판 도구');
    boardTools.innerHTML='<header><strong>작전판 도구</strong><button type="button" aria-label="작전판 도구 접기">'+sideIcon+'<span>접기</span></button></header>';
    const fold=boardTools.querySelector('button');
    const tabs=document.createElement('div');
    tabs.className='bt-tabs';
    for(const [key,label] of Object.entries({tools:'작전판 도구',settings:'보드 설정',available:'가용인원'})){
      const button=document.createElement('button');
      button.type='button';button.dataset.btTab=key;button.textContent=label;
      button.onclick=()=>switchPanel(key);
      tabs.append(button);
    }
    boardTools.querySelector('strong').replaceWith(tabs);
    fold.title=fold.getAttribute('aria-label');
    let unmountSettings;
    let settingsHome=null,settingsStyle;
    function switchPanel(key){
      const settings=key==='settings',available=key==='available';
      const panel=id('cmd-board-settings-pop');
      if(settings&&!panel)return;
      if(settings&&!settingsHome){
        window.__psToggleBoardSettings?.('force-close');
        settingsHome=document.createComment('board settings');
        panel.before(settingsHome);
        boardTools.querySelector('header').after(panel);
        settingsStyle=panel.style.cssText;
        for(const [key,value] of Object.entries({position:'relative',inset:'auto','z-index':'0','box-shadow':'none',border:'0','padding-inline':'0',display:'flex',width:'100%',height:'auto','max-height':'none',transform:'none',visibility:'visible',opacity:'1','pointer-events':'auto'})){
          panel.style.setProperty(key,value,'important');
        }
        panel.classList.add('bt-inline-settings');
        unmountSettings=mountSettings(panel);
        panel.__psSelectTab?.(panel.__psSavedTab?.()||'view');
      }else if(!settings&&settingsHome){
        unmountSettings?.();unmountSettings=null;
        panel.classList.remove('bt-inline-settings');
        panel.style.cssText=settingsStyle;
        settingsHome.replaceWith(panel);
        settingsHome=null;
      }
      boardTools.scrollTop=0;
      boardTools.classList.toggle('bt-settings-selected',settings);
      if(available||boardTools.classList.contains('bt-available')){
        if(available&&(document.body.dataset.tool!=='move'||window.__psTokenStampActive||window.__psEquipStampActive))drawButton('move')?.click();
        boardTools.classList.toggle('bt-available',available);
        window.trainingPool?.(available,boardTools);
      }
      for(const button of tabs.children)button.setAttribute('aria-pressed',String(button.dataset.btTab===key));
    }
    switchPanel('tools');
    handle.type='button';handle.title='작전판 도구 펼치기';
    handle.setAttribute('aria-label',handle.title);
    handle.innerHTML=sideIcon+'<span>도구</span>';
    for(const b of [fold,handle])b.setAttribute('aria-controls',boardTools.id);
    boardTools.hidden=handle.hidden=true;
    boardView.append(boardTools,handle);
    const wide=matchMedia('(min-width:990px) and (min-height:600px)');
    function refresh(){
      const allowed=document.documentElement.classList.contains('ps-in-shell')&&
        document.body.matches('.board-view.ps-dock-float:not(.editing,.vault-full,.book-mode,.meet-mode,.comm-viewing,.ps-phone-work,.focus-board,.match-mode)')&&
        stage.parentElement===boardView&&!id('editorModal').classList.contains('on')&&!window.psPhoneBoardReadOnly?.();
      const open=allowed&&(sidePref===null?wide.matches:sidePref==='1');
      const opening=open&&boardTools.hidden;
      if(!opening&&open&&palette.childElementCount&&boardTools.contains(palette))return;
      if(!open&&(settingsHome||boardTools.classList.contains('bt-available')))switchPanel('tools');
      boardTools.hidden=!open;handle.hidden=!allowed||open;
      stage.classList.toggle('bt-split',open);
      for(const b of [fold,handle])b.setAttribute('aria-expanded',String(open));
      if(!allowed&&boardTools.contains(palette)){
        editorTabs.after(palette);
        palette.replaceChildren();
      }
      if(!open)return;
      if(!boardTools.contains(palette)){
        boardTools.append(palette);
        palette.replaceChildren();
      }
      if(!palette.childElementCount&&stampButton('player')&&drawButton('move')){
        renderPalette();
      }
      syncTokenPhoto();syncPalette();place();
    }
    function place(){
      if(boardTools.hidden)return;
      const box=stage.getBoundingClientRect(),dock=id('ps-command-dock')?.getBoundingClientRect();
      const top=Math.round(box.top)+6;
      const end=dock?.height&&dock.top>top?Math.min(box.bottom,dock.top):box.bottom;
      boardTools.style.top=top+'px';
      boardTools.style.bottom=Math.max(10,Math.round(innerHeight-end)+10)+'px';
    }
    function toggle(open){
      sidePref=open?'1':'0';
      try{localStorage.setItem('ps_board_side_tools_v1',sidePref)}catch{}
      refresh();
      (open?fold:handle).focus({preventScroll:true});
    }
    fold.onclick=()=>toggle(false);handle.onclick=()=>toggle(true);
    const observer=new MutationObserver(refresh);
    for(const el of [document.body,id('editorModal'),boardView])observer.observe(el,{attributes:true,attributeFilter:['class']});
    if(window.ResizeObserver){
      const resize=new ResizeObserver(place);
      resize.observe(stage);
      if(id('ps-command-dock'))resize.observe(id('ps-command-dock'));
    }
    window.addEventListener('resize',refresh);
    const stamps=id('cmd-stamp-group');
    if(stamps)observer.observe(stamps,{childList:true});
    window.addEventListener('load',refresh,{once:true});
    refresh();
  }

  function setupEditorTabs(){
    editorTabs.setAttribute('role','group');editorTabs.setAttribute('aria-label','훈련 설계');
    editorTabs.innerHTML=Object.entries({details:'훈련 정보',tools:'훈련 도구',settings:'보드 설정',available:'가용인원',roster:'선수 배치',rotation:'교대 계획'})
      .map(([key,label])=>`<button type="button" data-tab="${key}">${label}</button>`).join('');
    editorTabs.onclick=e=>{
      const key=e.target.closest('[data-tab]')?.dataset.tab;
      if(!key)return;
      if(ctx)return action(e);
      showEditorTab(key);
    };
    // The document's outside-click handler would close the line settings
    // before the panel's second click reached the toggle and reopen them.
    window.addEventListener('click',e=>{
      if(e.target.closest?.('#lk-tools [data-dock="lineStyleBtn"]')&&id('lsPop')){
        e.stopPropagation();
        id('lineStyleBtn').click();
      }
    },true);
    editor.prepend(editorTabs,palette);
    const modal=id('editorModal');
    function toggle(){
      const editable=modal.classList.contains('on')&&!editorReadOnly&&!modal.classList.contains('ep-ro')&&
        !document.body.classList.contains('comm-viewing')&&editorDraft?.type!=='setpiece';
      if(editor.classList.contains('lk-editable')===editable)return;
      editor.classList.toggle('lk-editable',editable);
      trainingDock(editable);
      if(!editable){
        if(editor.matches('.lk-tool-view,.lk-available,.lk-settings'))showEditorTab('details');
        palette.replaceChildren();
      }else showEditorTab(ctx?tab:'details');
    }
    const lifecycle=new MutationObserver(toggle);
    lifecycle.observe(modal,{attributes:true,attributeFilter:['class']});
    lifecycle.observe(id('epFields'),{childList:true});
    toggle();
    const changes=new MutationObserver(syncPalette);
    changes.observe(document.body,{attributes:true,attributeFilter:['data-tool','class']});
    if(id('colorBtn'))changes.observe(id('colorBtn'),{attributes:true,attributeFilter:['style']});
    for(const key of ['benchCat','cmd-stamp-group','railEquip']){
      const host=id(key);
      if(host)changes.observe(host,{attributes:true,subtree:true,childList:true,attributeFilter:['aria-pressed','class']});
    }
  }
  const panelStyles=node('style','lk-editor-styles');
  panelStyles.textContent=`
    @layer lkEditor {
      body.editing #boardPageStrip{display:none!important}
      body.ps-dock-float:has(#boardStage.bt-split,#editorPanel.lk-editable) #ps-command-dock{
        left:var(--lk-dock-center,50%)!important;right:auto!important;transform:translateX(-50%)!important
      }
      body.ps-dock-float:has(#editorPanel.lk-editable) #cmd-tool-row{align-self:center!important}
      @media (min-width:901px) and (max-width:1210px){
        body.ps-dock-float:has(#boardStage.bt-split,#editorPanel.lk-editable) #cmd-tool-row :is(.cmd-cluster+.cmd-cluster,#ps-df-toggles,#cmd-tool-end){
          margin-left:1px!important;padding-left:3px!important
        }
        body.ps-dock-float:has(#boardStage.bt-split,#editorPanel.lk-editable) :is(#cmd-tool-row,#toolSeg){
          gap:0!important
        }
      }
      /* Keep panel contents reachable above a full-width toolbar. */
      @media (min-width:1000px) and (max-width:1259px){
        body.ps-dock-float:not(.cf-panel-off) #editorModal #editorPanel.lk-editable{
          bottom:calc(var(--cf-dock-h,58px) + 26px)!important
        }
      }
      @media (max-width:999px){
        body.ps-dock-float:not(.cf-panel-off,.lk-phone) #editorModal #editorPanel.lk-editable{
          margin-bottom:calc(var(--cf-dock-h,58px) + 26px)!important
        }
      }
      body.ps-dock-float:has(#editorPanel.lk-editable) #ps-df-toggles{display:contents!important}
      body.ps-dock-float:has(#editorPanel.lk-editable) #ps-df-anim{order:4!important}
      body.ps-dock-float:has(#editorPanel.lk-editable) #cmd-tool-end{order:6!important}
      body.ps-dock-float:has(#editorPanel.lk-editable) #ps-df-fold{
        order:7!important;margin-left:6px!important;
        width:61px!important;min-width:61px!important;max-width:61px!important;flex:0 0 61px!important;
        gap:4px!important;align-items:center!important;justify-content:center!important;
        color:var(--nx-ink)!important;background:color-mix(in srgb,var(--nx-ink) 6%,transparent)!important
      }
      body.ps-dock-float:has(#editorPanel.lk-editable) #ps-df-fold:hover{
        background:color-mix(in srgb,var(--nx-ink) 12%,transparent)!important
      }
      body.ps-dock-float:has(#editorPanel.lk-editable) #ps-df-fold svg{width:16px!important;height:16px!important}
      body.ps-dock-float:has(#editorPanel.lk-editable) #ps-df-fold::after{
        content:"접기";font:650 12px/1.2 var(--nx-font,system-ui);white-space:nowrap
      }
      body.ps-dock-float.cmd-dock-folded:has(#editorPanel.lk-editable) #ps-command-dock{
        width:max-content!important;min-width:0!important;height:auto!important;min-height:0!important;
        padding:0!important;bottom:calc(5px + env(safe-area-inset-bottom))!important;border-radius:14px!important
      }
      body.ps-dock-float.cmd-dock-folded:has(#editorPanel.lk-editable) #cmd-dock-handle{
        width:auto!important;min-height:0!important;height:auto!important;padding:0!important;gap:0!important
      }
      body.ps-dock-float.cmd-dock-folded:has(#editorPanel.lk-editable) #cmd-dock-handle :is(.cur,.sc){
        position:absolute!important;width:1px!important;height:1px!important;clip-path:inset(50%)
      }
      body.ps-dock-float.cmd-dock-folded:has(#editorPanel.lk-editable) #cmd-dock-handle .open{
        display:flex!important;align-items:center;justify-content:center;gap:8px;
        color:var(--nx-ink)!important;font:650 12px/1.2 var(--nx-font,system-ui)!important;
        padding:0 15px!important;height:32px!important;min-width:110px;border-radius:13px
      }
      body.ps-dock-float.cmd-dock-folded:has(#editorPanel.lk-editable) #cmd-dock-handle .open::before{
        content:"";width:7px;height:7px;border:solid currentColor;border-width:1.6px 1.6px 0 0;
        transform:translateY(2px) rotate(-45deg)
      }
      @media (any-pointer:coarse){
        body.ps-dock-float.cmd-dock-folded:has(#editorPanel.lk-editable) #cmd-dock-handle .open{height:42px!important}
      }
    }
    #lsPop.lk-line-pop::after{display:none}
    html body #editorModal #editorPanel.lk-settings>:not(#cmd-board-settings-pop):not(#lk-tabs){display:none!important}
    html body #editorModal #editorPanel.lk-settings>#cmd-board-settings-pop#cmd-board-settings-pop#cmd-board-settings-pop#cmd-board-settings-pop#cmd-board-settings-pop{
      display:flex!important;flex-direction:column;position:relative!important;inset:auto!important;transform:none!important;
      width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box;flex:1 0 auto;height:auto!important;
      max-height:none!important;opacity:1!important;visibility:visible!important;pointer-events:auto!important;z-index:1!important;
      border:0!important;box-shadow:none!important;padding:0!important;background:transparent!important
    }
    html body #editorModal #editorPanel.lk-settings #cmd-board-settings-close{display:none!important}
    html body #editorModal #editorPanel.lk-settings #cmd-board-settings-pop .cmd-board-settings-content{max-height:none!important;}
    html body.linked-training #editorModal #editorPanel #lk-tabs [data-tab="available"],
    html body #editorModal #editorPanel:not(.lk-available)>#training-pool,
    html body #editorModal #editorPanel.lk-available>:not(#training-pool):not(#lk-tabs),
    html body #editorModal #editorPanel:not(.lk-editable)>#lk-tabs,
    html body:not(.linked-training) #editorModal #editorPanel #lk-tabs :is([data-tab="roster"],[data-tab="rotation"]),
    html body #editorModal #editorPanel:not(.lk-tool-view)>#lk-tools,
    html body #editorModal #editorPanel.lk-tool-view>:not(#lk-tools):not(#lk-tabs),
    html body #editorModal #editorPanel.lk-roster>:not(#lk-panel):not(#lk-tabs),
    html body #editorModal #editorPanel:not(.lk-roster)>#lk-panel{display:none!important}
    #boardTools,#editorModal #editorPanel.lk-editable{
      --lk-bg:var(--nx-panel,var(--panel));--lk-ink:var(--nx-ink,var(--txt));--lk-muted:var(--nx-mute,var(--txt-dim));
      --lk-edge:var(--nx-line,var(--line));--lk-accent:var(--nx-green,#0b765b);
      --lk-selected:color-mix(in srgb,var(--lk-accent) 10%,var(--lk-bg));
      --lk-light:color-mix(in srgb,var(--lk-ink) 5%,var(--lk-bg));
      scroll-padding-top:52px
    }
    html body #editorModal #editorPanel.lk-editable>#lk-tabs{
      position:sticky!important;top:0!important;z-index:15;order:-1000!important;
      display:flex!important;flex:0 0 auto;gap:2px;width:100%;padding:3px;box-sizing:border-box;
      background:var(--lk-light);box-shadow:0 -10px 0 6px var(--lk-bg),0 0 0 5px var(--lk-bg);
      border-radius:10px
    }
    html body #editorModal #editorPanel.lk-editable>#lk-tabs button{
      flex:1 1 0;min-width:0;min-height:33px;border-radius:8px;white-space:nowrap;
      font:600 12px/1.25 var(--nx-font,system-ui);letter-spacing:-.035em;color:var(--lk-muted);cursor:pointer;
      border:0;padding:3px 0;background:transparent
    }
    html body #editorModal #editorPanel.lk-editable>#lk-tabs button[aria-pressed="true"]{
      background:var(--lk-bg);color:var(--lk-ink);box-shadow:0 1px 3px #0001;font-weight:750
    }
    #editorModal #editorPanel.lk-editable>.ep-row:has(#epName){order:-900!important}
    #editorModal #editorPanel.lk-editable>.ep-training-meta{order:-890!important}
    #editorModal #editorPanel.lk-editable>#epFields{order:-880!important;flex-shrink:0}
    #editorModal #editorPanel.lk-editable>#epAddField{order:-870!important}
    #editorModal #editorPanel.lk-editable>#lk-classify{order:-860!important;margin-top:10px}
    #editorModal #editorPanel.lk-editable>#epFields .ep-memo-head{display:none!important}
    #editorModal #editorPanel.lk-editable>#epFields .ep-memo-pane.on{display:flex;flex-direction:column}
    #editorModal #editorPanel.lk-editable .ep-field:has(#ep_method){order:-2}
    #editorModal #editorPanel.lk-editable .ep-field:has(#ep_coaching){order:-1}
    #boardTools:not(.bt-settings-selected,.bt-available) #lk-tools,#editorModal #editorPanel.lk-tool-view #lk-tools{
      display:block!important;flex:0 0 auto;width:100%;color:var(--lk-ink);container-type:inline-size
    }
    #lk-tools .lk-tools-head{display:flex;gap:6px;align-items:center;min-height:30px;margin:0 0 6px}
    #lk-tools .lk-tools-head:first-child{margin-top:5px}
    #lk-tools .lk-pen{display:flex;align-items:center;justify-content:space-between;gap:2px;margin:8px 0 10px}
    :is(#editorPanel,#boardTools) #lk-tools .lk-pen button{height:28px;padding:0 8px}
    :is(#editorPanel,#boardTools) #lk-tools .lk-pen [data-ink]{flex:1;max-width:29px;padding:0;border:0;background:none}
    :is(#editorPanel,#boardTools) #lk-tools .lk-pen [data-ink]::before{
      content:"";width:17px;height:17px;border-radius:50%;background:var(--ink-color);
      box-shadow:inset 0 0 0 1px #858b9144
    }
    :is(#editorPanel,#boardTools) #lk-tools .lk-pen [aria-pressed=true]::before{
      box-shadow:inset 0 0 0 1px #858b9144,0 0 0 2px var(--lk-bg),0 0 0 3.5px var(--lk-ink)
    }
    :is(#editorPanel,#boardTools) #lk-tools .lk-tools-grid:last-child button{touch-action:none}
    #lk-tools .lk-tools-head strong{margin-right:auto;font-size:13px;letter-spacing:-.02em;font-weight:700}
    #lk-tools .lk-tools-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}
    :is(#editorPanel,#boardTools) #lk-tools :is(button,select){
      padding:0;min-width:0;box-sizing:border-box;border:1px solid var(--lk-edge);border-radius:8px;
      color:var(--lk-ink);background:var(--lk-bg);font:600 11px/1.2 var(--nx-font,system-ui);
      white-space:nowrap;letter-spacing:-.025em;cursor:pointer
    }
    :is(#editorPanel,#boardTools) #lk-tools button{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:4px;height:clamp(49px,7.3vh,62px)}
    :is(#editorPanel,#boardTools) #lk-tools .lk-tools-head button{width:33px;height:28px}
    #lk-tools .lk-tools-grid button svg{width:24px;height:20px;display:block}
    #lk-tools .lk-tools-grid button b{
      font:750 11px/20px var(--nx-font,system-ui);border-radius:50%;width:20px;height:20px;
      text-align:center;box-shadow:inset 0 0 0 1px #0002
    }
    :is(#editorPanel,#boardTools) #lk-tools button:hover{background:var(--lk-light)}
    :is(#editorPanel,#boardTools) #lk-tools button[aria-pressed="true"]{background:var(--lk-selected);border-color:var(--lk-accent);color:var(--lk-accent)}
    :is(#editorPanel,#boardTools) :is(#lk-tools,#lk-tabs) button:focus-visible{outline:2px solid var(--lk-accent);outline-offset:1px}
    body.lk-phone :is(#editorPanel,#boardTools) #lk-tools .lk-tools-grid button{height:45px;gap:2px}
    body.lk-phone #lk-tools .lk-tools-grid{gap:4px}
    body.lk-phone :is(#editorPanel,#boardTools) #lk-tools .lk-pen [data-ink]{height:32px}
    @container (max-width:271px){#lk-tools .lk-tools-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
  `;
  document.head.append(panelStyles);
  setupEditorTabs();
  // The live match and embedded previews also load board.html and need the full pitch.
  if(window.frameElement?.id==='fBoard')setupBoardTools();
  // Tags already travel with each training page through draft, vault and schedule saves.
  let classes;try{classes=parent.PWTraining;}catch(_){classes=null;}
  const phases=id('epPhases');
  if(classes&&phases){
    const btn=node('button','lk-classify');
    btn.type='button';btn.setAttribute('aria-haspopup','dialog');
    btn.innerHTML='<b>훈련 분류</b><span></span><i aria-hidden="true">›</i>';
    phases.before(btn);
    const sync=()=>{
      btn.hidden=!editorDraft||editorReadOnly;
      if(btn.hidden)return;
      const info=classes.info(editorDraft);
      btn.querySelector('span').textContent=[...info.moment,...info.form,...info.goal,...info.target,...info.age].join(' · ')||'형태 · 목적 · 대상 · 조건 · 연령';
    };
    new MutationObserver(sync).observe(phases,{childList:true});
    btn.onclick=()=>{
      if(!editorDraft||editorReadOnly)return;
      const draft=editorDraft;
      classes.edit(draft,syncEpRosterUI({}),()=>{
        if(editorDraft!==draft)return;
        if(id('epTags'))id('epTags').value=draft.tags.join(', ');
        paintRpe5();sync();
        if(typeof _schedEditorDraft==='function')_schedEditorDraft();
      });
    };
  }
  // Training collections are read-only views of Studio's vault. The original
  // explorer still handles editing, sharing, folders, ownership and deletion.
  function trainingVault(){
    const host=id('sessionView'),files=id('drillFiles');
    if(!classes?.vaultSource||!host||!files)return;
    const nav=node('nav','lk-collections'),body=node('section','lk-training-files');
    nav.setAttribute('aria-label','훈련 보관함');
    nav.innerHTML='<button data-library="all">전체 자료</button><button data-library="personal">개인 보관함</button><button data-library="team">팀 보관함</button>';
    body.innerHTML='<header><h2></h2><input type="search" aria-label="훈련 파일 검색" placeholder="이름 · 폴더 · 태그 검색"></header><div class="lk-files"></div>';
    files.before(nav,body);
    const search=body.querySelector('input'),list=body.querySelector('.lk-files');
    let scope='all',loaded=[],owner='',epoch=0;
    function display(){
      if(!owner||owner!==classes.vaultContext()||scope==='all')return;
      const text=search.value.trim().toLocaleLowerCase();
      const shown=loaded.filter(item=>[item.name,item.folder,...(item.tags||[]),...(item.trainings||[]).map(p=>p.name)]
        .join(' ').toLocaleLowerCase().includes(text));
      body.querySelector('h2').textContent=(scope==='team'?'팀 훈련':'개인 훈련')+' · '+shown.length;
      list.replaceChildren();
      if(!shown.length){
        const empty=document.createElement('p');
        empty.textContent=text?'검색 결과가 없어요.':scope==='team'?'팀에 공유한 훈련이 없어요. 전체 자료에서 훈련을 선택하고 팀 공유를 켜세요.':'내가 저장한 비공개 훈련과 세트피스가 여기에 표시돼요.';
        list.append(empty);
      }
      for(const file of shown){
        const row=document.createElement('article');
        row.innerHTML=`<button class="lk-open">${classes.vaultImage(file)}<b></b><small></small></button>
          <footer><button data-manage>원본 관리</button><button data-use>일정에 사용</button></footer>`;
        row.querySelector('b').textContent=file.name;
        row.querySelector('small').textContent=[file.folder,file.type==='setpiece'?'세트피스':'훈련',
          (file.trainings?.length||file.drills?.length||1)+'개',file.minutes&&file.minutes+'분'].filter(Boolean).join(' · ');
        row.onclick=async e=>{
          if(!e.target.closest('button')||owner!==classes.vaultContext())return;
          const current=scope;
          if(e.target.closest('[data-use]'))return classes.useFile(current,file.name);
          const item=(await libGet()).find(d=>d.libId===file.libId);
          if(current!==scope||owner!==classes.vaultContext()||classes.vaultSource(item,classes.folderScopes())!==scope)return;
          if(e.target.closest('[data-manage]')){
            select('all');
            Object.assign(libFilter,{q:'',cats:[],tag:'',type:'',folder:'__all'});
            if(id('dfSearch'))id('dfSearch').value='';
            window.__vaultPreviewId=item.libId;renderDrillFiles();
          }else window.__vaultOpenView(item);
        };
        list.append(row);
      }
    }
    async function select(next,refresh=false){
      const turn=++epoch;
      scope=next;owner=classes.vaultContext();loaded=[];
      for(const btn of nav.children)btn.setAttribute('aria-pressed',String(btn.dataset.library===scope));
      host.classList.toggle('lk-collection-open',scope!=='all');
      if(!refresh)search.value='';
      list.replaceChildren();
      if(next==='all')return;
      body.querySelector('h2').textContent=next==='personal'?'개인 훈련':'팀 훈련';
      try{
        const all=await libGet();
        if(turn!==epoch||!owner||owner!==classes.vaultContext())return;
        const folders=classes.folderScopes();
        loaded=all.filter(d=>classes.vaultSource(d,folders)===scope&&['train','setpiece'].includes(d.type||'train'));
        display();
      }catch{if(turn===epoch)list.textContent='보관함을 불러오지 못했어요. 다시 선택해 주세요.'}
    }
    nav.onclick=e=>{const b=e.target.closest('[data-library]');if(b)select(b.dataset.library)};
    search.oninput=display;
    parent.addEventListener('ps-auth-state',()=>{if(owner!==classes.vaultContext())select('all')});
    new MutationObserver(()=>{
      if(scope!=='all'&&host.getClientRects().length)select(scope,true);
    }).observe(files,{childList:true});
    select('all');
  }
  trainingVault();
  window.PSLinked={start,prepare,leave,syncTokenPhoto,cancel:()=>done(false)};
})();
