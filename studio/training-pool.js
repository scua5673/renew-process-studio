(() => {
  'use strict';
  const panel=document.getElementById('editorPanel');
  if(!panel)return;
  const root=document.createElement('section');
  root.id='training-pool';
  root.innerHTML=`
    <style>
    #training-pool{color:var(--lk-ink);font:500 13px/1.5 var(--nx-font,system-ui);padding:12px 0 30px}
    #training-pool [hidden]{display:none!important}
    #training-pool :is(button,input[type=search]){background:var(--lk-light);color:inherit;border:1px solid transparent;border-radius:9px;padding:8px 5px;font:600 12px/1.4 var(--nx-font,system-ui);cursor:pointer;min-width:0}
    #training-pool button:hover{border-color:var(--lk-accent)}
    #training-pool button:disabled{opacity:.46;cursor:default}
    #training-pool button[aria-pressed=true],#training-pool .batch{background:#08785e;color:white}
    #training-pool header{font-size:15px;font-weight:750}
    #training-pool small{display:block;color:var(--lk-muted);margin:6px 0 10px;font-size:12px;white-space:pre-line;word-break:keep-all}
    #training-pool nav,#training-pool .row{display:flex;gap:4px;margin:9px 0;align-items:center}
    #training-pool nav button{flex:1}
    #training-pool input[type=search]{width:100%;padding:10px;box-sizing:border-box}
    #training-pool .row strong{flex:1}
    #training-pool .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:6px}
    #training-pool .pool-group{margin-bottom:16px}
    #training-pool .pool-group .row{position:sticky;top:44px;z-index:1;background:var(--lk-bg);padding:5px 0;margin:0 0 4px}
    #training-pool .pool-group .cards{grid-template-columns:minmax(0,1fr)}
    #training-pool .pool-group .cards button{scroll-margin-top:48px}
    #training-pool .position-row{display:grid;grid-template-columns:40px minmax(0,1fr);gap:6px}
    #training-pool .position-row+.position-row{border-top:1px solid var(--lk-edge);padding-top:6px}
    #training-pool .position-label{text-align:center;overflow-wrap:anywhere;padding-top:5px;font-size:12px;line-height:1.45;font-weight:750}
    #training-pool .position-label span{display:block;color:var(--lk-muted);font-size:11px;font-weight:500}
    #training-pool .position-players{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,108px),1fr));gap:6px}
    #training-pool .cards button{display:flex;align-items:center;gap:6px;text-align:left;overflow-wrap:anywhere;touch-action:pan-y;cursor:grab;user-select:none;scroll-margin-bottom:62px}
    #training-pool .cards button[aria-pressed=true] b{background:white;color:#08785e}
    #training-pool:has(.pool-selection:not([hidden])){padding-bottom:0}
    #training-pool .pool-selection{position:sticky;bottom:0;z-index:3;display:flex;align-items:center;gap:6px;padding:5px 6px;border-radius:12px;background:#192946;color:#fff;box-shadow:inset 0 0 0 1px #ffffff30,0 0 0 7px var(--lk-bg),0 12px 0 7px var(--lk-bg);margin-top:8px}
    #training-pool .pool-grip{display:flex;align-items:center;gap:7px;flex:1;min-height:38px;padding-left:7px;cursor:grab;touch-action:none;user-select:none}
    #training-pool .pool-grip svg{width:12px;fill:currentColor;opacity:.75}
    #training-pool .pool-grip span{font-size:var(--t-3);opacity:.84}
    #training-pool .pool-selection button{background:#ffffff20;color:white;padding:7px 10px}
    #training-pool .pool-selection button:hover{border-color:#ffffff80}
    #training-pool b{display:grid;place-items:center;border-radius:50%;background:#192946;color:white;min-width:29px;height:29px}
    </style>
    <header></header><small></small>
    <nav class="board-teams" aria-label="배치할 팀" hidden></nav>
    <nav><button data-grids="1">4v4+3 한 그룹</button><button data-grids="2">두 그리드 배치</button></nav>
    <div class="summary" aria-live="polite"></div>
    <nav><button data-by="">전체</button><button data-by="pos">포지션별</button><button data-by="year">학년별</button><button data-by="club">조별</button></nav>
    <div class="grades" style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px"></div>
    <input type="search" placeholder="이름 · 등번호 검색" aria-label="선수 검색">
    <div class="row"><label><input type="checkbox"> 미배치만 보기</label><select aria-label="빈자리 채울 그리드" style="margin-left:auto;color:inherit;background:var(--lk-light);padding:5px;border-radius:6px"><option value="">양쪽 전체</option><option value="1">왼쪽</option><option value="2">오른쪽</option></select></div>
    <div class="list"></div>
    <div class="pool-selection" hidden>
      <div class="pool-grip">
        <svg aria-hidden="true" viewBox="0 0 12 18"><circle cx="3" cy="3" r="1.6"/><circle cx="9" cy="3" r="1.6"/><circle cx="3" cy="9" r="1.6"/><circle cx="9" cy="9" r="1.6"/><circle cx="3" cy="15" r="1.6"/><circle cx="9" cy="15" r="1.6"/></svg>
        <strong aria-live="polite"></strong><span>끌어놓기</span>
      </div>
      <button type="button">선택 해제</button>
    </div>`;
  panel.append(root);
  const q=s=>root.querySelector(s),list=q('.list'),search=q('[type=search]'),only=q('[type=checkbox]');
  const teams=q('.board-teams'),gridsNav=q('[data-grids]').parentElement;
  const selected=new Set(),tray=q('.pool-selection'),grip=q('.pool-grip');
  let data,by='',grade='',version=0,watch,signature,boardMode=false,sideTeam='blue',cancelDrag;
  const field=()=>state.players.filter(t=>!t.coach);
  const key=p=>String(p.id);
  function showSelection(){
    tray.hidden=!selected.size;
    grip.querySelector('strong').textContent=selected.size+'명 선택';
    grip.title=Array.from(selected,p=>p.name).join(', ');
  }
  function clearSelection(){
    cancelDrag?.();
    selected.clear();
    for(const b of list.querySelectorAll('button[aria-pressed=true]'))b.setAttribute('aria-pressed','false');
    showSelection();
  }
  grip.onpointerdown=e=>drag(e);
  tray.querySelector('button').onclick=clearSelection;
  window.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.isComposing||(!selected.size&&!cancelDrag)||!root.getClientRects().length)return;
    e.preventDefault();e.stopImmediatePropagation();
    const dragging=!!cancelDrag;
    clearSelection();
    if(dragging)paint(); // Discard the captured card before the browser can click it on release.
  },true);
  function invalidate(){
    clearInterval(watch);clearSelection();data=null;list.replaceChildren();grade='';q('.grades').replaceChildren();
    root.classList.remove('ready');search.value='';
    teams.replaceChildren();teams.hidden=true;
    q('header').textContent=q('small').textContent=q('.summary').textContent='';
    root.querySelectorAll('[data-grids]').forEach(b=>b.disabled=true);
  }
  function valid(){
    try{data.check();return true;}catch{
      invalidate();q('header').textContent='가용인원 탭을 다시 열어 주세요.';return false;
    }
  }
  // Only the visible editor owns the roster, selection and verification timer.
  window.trainingPool=async (open,host=panel)=>{
    if(!open&&root.parentElement!==host)return;
    const v=++version;
    invalidate();q('select').value='';only.checked=false;
    if(!open){
      if(root.parentElement!==panel)panel.append(root);
      return;
    }
    boardMode=host!==panel;
    if(root.parentElement!==host)host.append(root);
    gridsNav.hidden=boardMode;
    q('select').hidden=true;
    root.scrollTop=0;
    q('header').textContent='명단 확인 중…';
    try{
      const roster=await window.trainingAvailability(!boardMode);
      if(v!==version)return;
      data=roster;
      if(!valid())return;
      root.classList.add('ready');
      paint();
      watch=setInterval(()=>{
        if(!valid())return;
        if(signature!==stamp()){clearSelection();paint();}
      },550);
    }catch{if(v===version){invalidate();q('header').textContent='팀 선수단과 편집 권한을 확인해 주세요.';}}
  };
  const pool=()=>data.players.filter(p=>p.availability==='ok'&&p.id!=null);
  const match=(t,p)=>t.poolId!=null?String(t.poolId)===key(p):t.name===p.name&&String(t.num??'')===p.no;
  const used=p=>field().some(t=>match(t,p));
  const teamOptions=()=>Array.from(document.querySelectorAll('#benchCat .tpill[data-cat]'),el=>{
    const team=el.dataset.cat;
    return [team,teamHex(team)];
  });
  const stamp=()=>JSON.stringify([field().map(t=>[t.id,t.team,t.poolId,t.name,t.num,!!t.img]),
    boardMode&&[window.__psPages?.book.idx(),teamOptions()]]);
  function drawTeams(){
    const options=teamOptions();
    if(!options.some(([team])=>team===sideTeam))sideTeam='blue';
    teams.hidden=false;
    teams.replaceChildren();
    for(const [team,color] of options){
      const b=document.createElement('button');
      b.type='button';b.dataset.side=team;b.textContent=window.PSTeams.name(team);
      b.style.setProperty('--kit',color);
      b.setAttribute('aria-pressed',String(team===sideTeam));
      b.onclick=()=>{sideTeam=team;paint();};
      teams.append(b);
    }
  }
  function playerCard(p,grouped){
    const b=document.createElement('button'),placed=used(p);
    b.innerHTML='<b></b><span></span>';b.firstChild.textContent=p.no||'–';
    b.lastChild.textContent=p.name+(grouped?'':' '+p.pos)+(placed?' ✓':'');
    b.disabled=placed;b.setAttribute('aria-pressed',String(selected.has(p)));
    b.onclick=()=>{
      if(!valid()||used(p))return;
      if(selected.has(p))selected.delete(p);else selected.add(p);
      b.setAttribute('aria-pressed',String(selected.has(p)));
      showSelection();
      if(selected.has(p)&&b.getBoundingClientRect().bottom>tray.getBoundingClientRect().top-7)
        b.scrollIntoView({block:'nearest'});
    };
    b.onpointerdown=e=>drag(e,p);
    return b;
  }
  function renderPositions(cards,label,rows){
    // Group only the visible cards. Keep the original squad order for batch placement.
    const positions=new Map();
    for(const p of rows){
      const pos=p.pos||'미지정';
      if(!positions.has(pos))positions.set(pos,[]);
      positions.get(pos).push(p);
    }
    const rank=pos=>{
      const i=SQ_POS.indexOf(pos);
      return i>=0?i:SQ_POS.length+(pos==='미지정'?1:0);
    };
    for(const [pos,players] of [...positions].sort(([a],[b])=>rank(a)-rank(b)||a.localeCompare(b,'ko',{numeric:true}))){
      const row=document.createElement('div');
      row.className='position-row';
      row.setAttribute('role','group');
      row.setAttribute('aria-label',label+' · '+pos+' · '+players.length+'명');
      row.innerHTML='<div class="position-label"></div><div class="position-players"></div>';
      const count=document.createElement('span');
      count.textContent=players.length+'명';
      row.firstChild.append(pos,count);
      for(const p of players)row.lastChild.append(playerCard(p,true));
      cards.append(row);
    }
  }
  function paint(){
    if(!data)return;
    signature=stamp();
    const all=pool(),count=all.filter(used).length,n=field().length;
    q('header').textContent=data.day+' '+data.slot+' · 가용 '+all.length+'명';
    if(boardMode)drawTeams();
    q('small').textContent='여러 명을 선택해 함께 끌어놓으세요.\n한 명을 기존 선수 위에 놓으면 교체됩니다.';
    q('.summary').textContent='배치 '+count+'명 · 미배치 '+(all.length-count)+'명 · 제외 '+(data.players.length-all.length)+'명';
    const multi=!boardMode&&(editorScenes?.length>1||anim.frames?.length>1);
    if(multi)q('small').append(document.createElement('br'),'그리드 복제는 단일 장면에서 가능합니다.');
    for(const b of root.querySelectorAll('[data-grids]')){
      b.disabled=!!(n!==0&&(n!==11||b.dataset.grids==='1')||multi);
    }
    for(const b of root.querySelectorAll('[data-by]'))b.setAttribute('aria-pressed',String(b.dataset.by===by));
    const side=q('select');
    side.hidden=boardMode||!field().some(t=>t.poolGrid===2);
    const slots=field().filter(t=>vacant(t)&&(boardMode?t.team===sideTeam:side.hidden||!side.value||t.poolGrid===Number(side.value)));
    const grades=q('.grades');
    grades.replaceChildren();
    if(by==='year'){
      for(const y of ['',...data.years]){
        const chip=document.createElement('button');
        chip.type='button';chip.dataset.grade=y;
        chip.textContent=y==='0'?'신입생':y?y+'학년':'전체 학년';
        chip.setAttribute('aria-pressed',String(y===grade));
        chip.onclick=()=>{grade=y;paint();};
        grades.append(chip);
      }
    }
    const groups=new Map();
    for(const p of all){
      if(by==='year'&&grade&&p.year!==grade)continue;
      if(only.checked&&used(p)||!(p.name+' '+p.no).toLowerCase().includes(search.value.trim().toLowerCase()))continue;
      let label=by?p[by]||'미지정':'전체';
      if(by==='year'){
        if(!p.year)label='학년 미지정';
        else if(/^\d+$/.test(p.year))label=p.year==='0'?'신입생':p.year+'학년';
      }
      if(!groups.has(label))groups.set(label,[]);
      groups.get(label).push(p);
    }
    list.replaceChildren();
    if(!groups.size)list.textContent='표시할 선수가 없습니다.';
    for(const [label,rows] of [...groups].sort(([a],[b])=>a.localeCompare(b,'ko',{numeric:true}))){
      const row=document.createElement('div'),cards=document.createElement('div');
      row.className='row';cards.className='cards';
      row.innerHTML='<strong></strong><button class="batch">빈자리 채우기</button>';
      row.firstChild.textContent=label+' · '+rows.length+'명';
      const batch=row.lastChild;
      if(boardMode)batch.textContent=window.PSTeams.name(sideTeam)+' 빈자리 채우기';
      batch.disabled=!rows.some(p=>!used(p))||!slots.length;
      batch.onclick=()=>assign(rows.filter(p=>!used(p)),slots);
      if(by==='club'||by==='year'){
        const group=document.createElement('div');
        group.className='pool-group pool-'+by;
        renderPositions(cards,label,rows);
        group.append(row,cards);
        list.append(group);
      }else{
        for(const p of rows)cards.append(playerCard(p,false));
        list.append(row,cards);
      }
    }
  }
  const vacant=t=>!t.poolId&&!t.name&&!t.img;
  search.oninput=only.onchange=q('select').onchange=paint;
  root.addEventListener('click',e=>{
    const d=e.target.dataset;
    if(d.by!==undefined){by=d.by;grade='';paint();}
    if(!boardMode&&d.grids&&valid())grids(+d.grids);
  });
  function commit(){
    clearSelection();sel=null;multiSel=[];
    renderTokens();renderDrawings();updateDelUI();autoSaveAnimFrame();
    if(boardMode)window.boardSaveLive?.();
    else{captureActiveTraining();renderSceneStrip();}
    paint();
  }
  function assign(rows,slots,point){
    if(!valid())return;
    if(signature!==stamp()){clearSelection();paint();return;}
    const free=rows.filter(p=>!used(p));
    if(!free.length||(point&&free.length!==rows.length)||slots.some(t=>!state.players.includes(t)))return;
    // Match the existing formation without moving tokens or adding a bench.
    let pairs=point?free:free.slice(0,slots.length);
    if(boardMode&&!point&&(slots.length>1||free.length>1)){
      const flip=_sqTokFlip(field().filter(t=>t.team===sideTeam));
      const {pick}=PSTeamLoad.match(_sqTokSlots(slots,flip),free,{code:posCode,base:posBase,group:posGroup});
      pairs=pick.map(j=>free[j]);
    }
    const changes=new Map();
    const added=[];
    function dress(t,p){
      delete t.motionBody;
      // Board imports use name + number. Training grid identities disable the board's GK kit.
      if(boardMode)delete t.poolId;
      else t.poolId=key(p);
      t.name=p.name;t.num=p.no;t.pos=p.pos;
      delete t.img;delete t.imgTeam;delete t.hideLabel;
      return t;
    }
    if(point){
      const team=boardMode?sideTeam:'blue';
      for(const p of pairs)added.push(dress({team},p));
      if(added.length===1)Object.assign(added[0],point);
      else{
        const a=PR(),bounds=worldBounds();
        const pitch={L:Math.max(a.L,bounds.minX),R:Math.min(a.R,bounds.maxX),
          T:Math.max(a.T,bounds.minY),B:Math.min(a.B,bounds.maxY)};
        const points=PSTrainingLayout.groupAt(added,point,{
          pitch,vertical:state.orientation==='v',flip:state.spFlip,ball:state.ball,
          above:window.__namePos==='above',nameSize:_nameK(),scale:p=>_normTokS(p)
        },[...state.players,...state.equipment]);
        if(!points)return toast('한 번에 놓을 공간이 부족합니다. 선수를 나누어 배치해 주세요.');
        added.forEach((p,i)=>Object.assign(p,points[i]));
      }
    }
    // Create the whole group in one history entry, with the same IDs in every scene.
    pushUndo();
    for(const p of added){p.id=uid++;state.players.push(p);}
    pairs.forEach((p,i)=>{
      if(!p||point)return;
      const t=slots[i];
      dress(t,p);changes.set(t.id,p);
    });
    // Undo entries retain the old snapshots. Never mutate their player arrays.
    for(const frame of anim.frames||[]){
      if(!frame.snap?.players)continue;
      const players=frame.snap.players.map(t=>changes.has(t.id)?dress({...t},changes.get(t.id)):t);
      for(const p of added)players.push({...p});
      frame.snap={...frame.snap,players};delete frame.thumb;
    }
    commit();
  }
  function drop(e,players){
    const el=document.elementFromPoint(e.clientX,e.clientY);
    if(!svg.contains(el)||!players.length)return;
    const id=el.closest('.token')?.dataset.id,t=field().find(x=>String(x.id)===id);
    if(players.length>1||!id)assign(players,[],clientToUnit(e.clientX,e.clientY));
    else if(t)assign(players,[t]);
  }
  window.addEventListener('pointerdown',e=>{
    if(selected.size&&!cancelDrag&&e.isPrimary&&e.button===0&&svg?.contains(e.target)&&root.getClientRects().length){
      e.preventDefault();e.stopImmediatePropagation();drop(e,[...selected]);
    }
  },true);
  function drag(e,p){
    if(e.button!==0||!e.isPrimary||cancelDrag||!valid()||(p&&used(p)))return;
    const players=p&&!selected.has(p)?[p]:[...selected];
    if(!players.length)return;
    const b=e.currentTarget;b.setPointerCapture(e.pointerId);
    let ghost;
    cancelDrag=b.onpointercancel=b.onlostpointercapture=()=>{
      ghost?.remove();
      b.onpointermove=b.onpointerup=b.onpointercancel=b.onlostpointercapture=cancelDrag=null;
    };
    b.onpointermove=m=>{
      if(!ghost&&Math.hypot(m.clientX-e.clientX,m.clientY-e.clientY)<6)return;
      if(!ghost){
        ghost=document.createElement('div');ghost.className='pool-drag';
        ghost.textContent=players.length===1?players[0].no+' '+players[0].name:
          (boardMode?PSTeams.name(sideTeam)+' · ':'')+players.length+'명 함께 배치';
        ghost.style.cssText='position:fixed;pointer-events:none;z-index:2147483647;background:#08785e;color:white;padding:7px 12px;border-radius:24px';
        document.body.append(ghost);
      }
      ghost.style.left=m.clientX+10+'px';ghost.style.top=m.clientY+10+'px';
    };
    b.onpointerup=m=>{
      cancelDrag();
      if(!ghost||!data||!b.isConnected)return;
      b.onclick=null;
      drop(m,players);
      if(data&&b.isConnected&&b!==grip)paint();
    };
  }
  function grids(count){
    const source=field(),fresh=!source.length;
    if(editorScenes?.length>1||anim.frames?.length>1)return;
    if(!fresh&&(source.length!==11||count!==2))return;
    if(fresh&&(state.equipment.length||state.drawings.length||state.players.length))return toast('새 훈련의 빈 운동장에서 시작해 주세요.');
    const pitch=PR();
    const pts=[[.19,.22],[.36,.38],[.19,.64],[.36,.81],[.81,.22],[.64,.38],[.81,.64],[.64,.81],[.5,.09],[.5,.51],[.5,.91]];
    const tokens=fresh?pts.map(([x,y],i)=>({id:uid++,...n2u(x,y),team:colorsFor(i),num:roleFor(i)})):state.players;
    function colorsFor(i){return i<4?'red':i<8?'blue':'yellow';}
    function roleFor(i){return i<4?'A'+(i+1):i<8?'B'+(i-3):'N'+(i-7);}
    const kit=state.equipment,lines=state.drawings;
    const points=[...tokens,...kit,...lines.flatMap(d=>d.pts||[])];
    const xs=points.map(t=>t.x),ys=points.map(t=>t.y);
    const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
    if(!Number.isFinite(w+h)||!w||!h)return toast('훈련 배치를 확인해 주세요.');
    const scale=Math.min(pitch.PW*(count===2 ? .37:.60)/w,pitch.PH*.69/h);
    pushUndo();
    state.players=[];state.equipment=[];state.drawings=[];
    for(let g=0;g<count;g++){
      const center=n2u(count===1 ? .5 : g ? .74 : .26,.5);
      const move=t=>({...t,x:center.x+(t.x-x-w/2)*scale,y:center.y+(t.y-y-h/2)*scale});
      const ids=new Map([...tokens,...kit].map(t=>[t.id,g?uid++:t.id]));
      if(g)ids.set('ball',uid++);
      for(const [i,t] of tokens.entries()){
        const a=move(t);a.id=ids.get(t.id);a.poolGrid=g+1;
        if(g&&!a.coach){
          for(const k of ['name','img','poolId','pos','hideLabel','linkSlot','linkCode','motionBody'])delete a[k];
          if(t.name||t.img)a.num=String(i+1);
        }
        state.players.push(a);
      }
      for(const t of kit)state.equipment.push({...move(t),id:ids.get(t.id)});
      if(!g)state.ball=fresh?{...state.ball,x:center.x+38,y:center.y}:move(state.ball);
      else state.equipment.push({...state.ball,id:ids.get('ball'),team:'ball',x:state.ball.x+pitch.PW*.48});
      if(!lines.some(d=>/^rect/.test(d.type)))state.drawings.push({type:'rectdash',color:'#24836d',pts:[
        {x:center.x-w*scale/2-30,y:center.y-h*scale/2-30},
        {x:center.x+w*scale/2+30,y:center.y+h*scale/2+30}]});
      for(const d of lines){
        const a=JSON.parse(JSON.stringify(d));
        if(a.pts)a.pts=a.pts.map(move);
        if(a.tk)a.tk=a.tk.map(id=>ids.get(id)??id);
        state.drawings.push(a);
      }
    }
    state.tokenScale=Math.min(state.tokenScale||1,count===2 ? .68:.85);
    commit();
  }
})();
