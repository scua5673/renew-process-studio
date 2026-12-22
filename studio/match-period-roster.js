/* 경기 명단 열람. 구간 종료 때 우리 팀 배치만 보존하고 실제 교체 기록으로 출전자를 계산한다. */
(function(root, factory) {
  const api = factory(root ? root.PSMatchLive : require('./match-live.js'));
  if (root) root.PSMatchPeriodRoster = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? null : window, function(L) {
  'use strict';
  function kickoff(m) {
    const t = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(m.time || '').trim());
    return t ? {minute:+t[1]*60 + +t[2], label:(+t[1]<12?'오전 ':'오후 ')+t[0]} :
      {minute:Infinity, label:'시간 미정'};
  }
  function sameDay(m, matches) {
    if (!m.date) return [m];
    return matches.filter(x=>x && x.date===m.date && x.id)
      .sort((a,b)=>kickoff(a).minute-kickoff(b).minute);
  }
  function labels(m) {
    const count = m.live?.count;
    if (count===2) return ['전반','후반'];
    if (count===3 || count===4) return Array.from({length:count},(_,i)=>(i+1)+'쿼터');
    return Array.isArray(m.periods) ? m.periods.map((p,i)=>
      String(p?.label || (i+1)+'구간').replace(/^(\d+)Q$/i,'$1쿼터')) : [];
  }
  function validLayout(layout) {
    const coords = layout?.coords;
    return Array.isArray(coords) && coords.length>0 && coords.length<=22 &&
      Array.isArray(layout.starters) && coords.length===layout.starters.length &&
      coords.every(p=>p && Number.isFinite(p.x) && Number.isFinite(p.y) &&
        p.x>=0 && p.x<=100 && p.y>=0 && p.y<=100);
  }
  // 코너킥 화면에서 종료해도 코너킥의 임시 배치를 기본 포메이션으로 남기지 않는다.
  function capture(l, positions) {
    const phase = l.phase || 'attack';
    const board = L.setPiece(phase) ? l.boards?.attack : l;
    if (!board) return null;
    const pos = positions({...l,home:board.home,homeForm:board.homeForm});
    if (!validLayout(pos)) return null;
    return {
      phase:phase==='defense'?'defense':'attack',
      form:board.home===pos.coords ? '' : pos.us,
      starters:pos.starters.slice(),
      coords:pos.coords.map(({x,y})=>({x,y}))
    };
  }
  function periodView(l, period, current) {
    if (!l || period>l.period || period<1) return null;
    const past = period<l.period || l.status==='finished';
    const stored = past && l.periodLayouts?.[period];
    const layout = validLayout(stored) ? stored : period===l.period && validLayout(current) ? current : null;
    const starters = layout?.starters || (Array.isArray(l.starters) ? l.starters : []);
    const changes = (Array.isArray(l.changes) ? l.changes : []).filter(s=>s && s.period>=1 && s.period<=period);
    return {
      state:past?'종료 시점':L.active(l)?'현재 배치':'시작 전 배치',
      layout, ids:L.lineup({changes},starters), changes:changes.filter(s=>s.period===period)
    };
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className=cls;
    if (text!=null) node.textContent=text;
    return node;
  }
  function choice(label, active, action) {
    const b=el('button','',label);
    b.type='button';
    b.setAttribute('aria-pressed',String(active));
    b.onclick=action;
    return b;
  }
  function pitch(layout, ids, people, bind) {
    const field=el('div','mpr-pitch');
    field.setAttribute('aria-label','우리 팀 배치');
    const depth=Math.max(50,...layout.coords.map(p=>p.x));
    layout.coords.forEach(({x,y},i)=>{
      const id=ids[i], person=people.get(id);
      if (!id && !bind) return;
      const marker=el(bind?'button':'span','mpr-player');
      if (bind) {
        marker.type='button';
        marker.dataset.slot=i;
        bind(marker,i,id);
      }
      marker.style.bottom=(9+82*x/depth)+'%';
      marker.style.left=(8+84*y/100)+'%';
      marker.append(el('b','',id?(person?.num || '–'):'＋'),el('small','',id?(person?.name || '명단 외'):(i?'선발':'GK')));
      marker.title=marker.textContent;
      field.append(marker);
    });
    return field;
  }
  // The first period uses the match starters. Later plans never write to the
  // event log, clock, score or substitutions, even after the match starts.
  function movePlayer(line, id, target) {
    const start=line.start.slice(), res=line.res.filter(p=>p!==id);
    const from=start.indexOf(id);
    if (from>=0) start[from]='';
    if (target==='bench') res.push(id);
    else if (target!=='remove') {
      if (!Number.isInteger(target) || target<0 || target>=start.length) return line;
      const displaced=start[target];
      if (displaced && from>=0) start[from]=displaced;
      else if (displaced && !res.includes(displaced)) res.push(displaced);
      start[target]=id;
    }
    return {start,res};
  }
  function lineupFor(line, n) {
    const pool=Array.isArray(line?.start)?line.start:[];
    const seen=new Set();
    function take(id) {
      if (!id || typeof id!=='string' || seen.has(id)) return '';
      seen.add(id);
      return id;
    }
    const start=Array.from({length:n},(_,i)=>take(pool[i]));
    const res=pool.slice(n).concat(Array.isArray(line?.res)?line.res:[]).map(take).filter(Boolean);
    return {start,res};
  }
  function planPositions(l,positions) {
    const base=L.setPiece(l.phase)?l.boards?.attack:l;
    return positions({...l,home:base?.home,homeForm:base?.homeForm});
  }
  function overview(m, positions, people, scope, options) {
    const l=m.live || L.create(options.fmt), ready=l.status==='ready';
    if (!m.live && [3,4].includes(m.periods?.length)) l.count=m.periods.length;
    const edit=!options.readonly && matchCanEditOne(m.id) && (!m.periods || !!m.live || m.periods.length<=4);
    const grid=el('div','mpr-grid'), panel=el('section','mpr-plan');
    const pos=planPositions(l,positions), n=pos.coords.length, squad=matchReviewSquad(m);
    const first=lineupFor({start:pos.starters,res:squad.start.concat(squad.res)},n);
    const canPlan=i=>edit && (ready || (l.status!=='finished' && (i>l.period || (i===l.period && l.status==='break'))));
    const canWrite=()=>panel.isConnected && scope===scoutStore.owner() && matchGet()===m &&
      matchNav==='one' && matchRole()!=='player' && edit && matchCanEditOne(m.id) && (!m.live || m.live===l);
    const names=labels(m);
    const titles=names.length?names:['전반','후반'];
    const name=id=>{
      const p=people.get(id);
      return p?[p.num,p.name].filter(Boolean).join(' '):'명단 외';
    };
    function save() {
      matchQueueSave();
      renderMatch();
    }
    function put(i,line) {
      if (!canWrite() || !canPlan(i)) return;
      if (i===1) {
        if (!ready || l.changes.length) return;
        if (l.cards.some(card=>!L.valid({...l,starters:line.start},card,[...people.keys()])))
          return toast('먼저 실시간 기록에서 교체 대기를 확인해 주세요.');
        l.starters=line.start.slice();
        m.squad={...m.squad,start:line.start.filter(Boolean),res:line.res};
        matchSquadMirrorLegacy(m);
      } else {
        m.periodPlans={...m.periodPlans,[i]:line};
      }
      if (!m.live) m.live=l;
      save();
    }
    const tools=el('div','mpr-tools');
    if (ready && edit) {
      const select=el('select');
      select.setAttribute('aria-label','경기 방식');
      ['전·후반','3쿼터','4쿼터'].forEach((label,i)=>{
        const opt=el('option','',label);
        opt.value=i+2;
        opt.selected=l.count===i+2;
        select.append(opt);
      });
      select.onchange=()=>{
        if (!canWrite() || l.status!=='ready' || ![2,3,4].includes(+select.value)) return;
        l.count=+select.value;
        m.live=l;
        save();
      };
      tools.append(select);
    }
    const hint=el('span','',ready?'첫 구간은 경기 선발과 후보에 반영됩니다. 이후 구간은 계획으로 저장됩니다.':
      '진행한 구간은 실제 배치입니다. 교체는 실시간 기록에서 입력하세요.');
    tools.append(hint);
    panel.append(tools);
    let picked='', dragged='';
    const roster=el('div','mpr-pool'), status=el('div','mpr-tip');
    status.setAttribute('role','status');
    function pick(id) {
      picked=id;
      panel.querySelectorAll('[data-mpr-id]').forEach(b=>{
        b.setAttribute('aria-pressed',String(!!id && b.dataset.mprId===id));
      });
      status.textContent=id ? name(id)+' · 선발 자리나 후보를 선택하세요.' :
        '선수를 끌어 놓거나 이름을 누른 뒤 자리를 선택하세요.';
    }
    function source(b,id) {
      b.dataset.mprId=id;
      b.draggable=true;
      b.ondragstart=e=>{
        dragged=id;
        e.dataTransfer.setData('text/plain',name(id));
        e.dataTransfer.effectAllowed='move';
        pick(id);
      };
      b.ondragend=()=>{ dragged=''; };
      b.onclick=()=>pick(picked===id?'':id);
    }
    function target(b,i,line,to) {
      function assign(id) {
        if (!id || (!people.has(id) && !line.start.includes(id) && !line.res.includes(id))) return;
        put(i,movePlayer(line,id,to));
      }
      b.ondragover=e=>{if(dragged){e.preventDefault();b.classList.add('mpr-over');}};
      b.ondragleave=()=>b.classList.remove('mpr-over');
      b.ondrop=e=>{
        e.preventDefault();
        b.classList.remove('mpr-over');
        const id=dragged;
        dragged='';
        assign(id);
      };
      b.onclick=()=>{
        if (picked) return picked===b.dataset.mprId?pick(''):assign(picked);
        if (b.dataset.mprId) pick(b.dataset.mprId);
        else status.textContent='먼저 선수 이름을 선택하세요.';
      };
    }
    if (titles.some((_,i)=>canPlan(i+1))) {
      people.forEach((p,id)=>{
        if (!id || !String(p.name||'').trim()) return;
        const b=choice(name(id),false);
        source(b,id);
        roster.append(b);
      });
      pick('');
      panel.append(status,roster);
    }
    titles.forEach((title,index)=>{
      const i=index+1, card=el('article','mpr-card');
      card.dataset.period=i;
      const planned=ready || i>l.period || (i===l.period && l.status==='break');
      const actual=!planned && periodView(l,i,i===l.period?capture(l,positions):null);
      const saved=m.periodPlans?.[i];
      const line=i===1?first:lineupFor(saved,n);
      const ids=actual?actual.ids:line.start;
      const layout=actual?actual.layout:pos;
      const form=actual?layout?.form:pos.us;
      const shape=form==='0'?'GK':form?String(form).split('').join('-'):'직접 배치';
      const head=el('header');
      head.append(el('b','',title),el('small','',[(actual?actual.state:'계획'),layout?shape:'',ids.filter(Boolean).length+'명'].filter(Boolean).join(' · ')));
      card.append(head);
      if (layout) {
        const field=pitch(layout,ids,people,canPlan(i)?(b,slot,id)=>{
          if (id) source(b,id);
          b.setAttribute('aria-label',title+' 선발 '+(slot===0?'GK':slot)+' · '+(id?name(id):'빈자리'));
          target(b,i,line,slot);
        }:null);
        card.append(field);
      }
      const starters=ids.filter(Boolean);
      const list=el('div','mpr-list');
      list.append(el('b','','선발'+(actual?'·교체 반영':'')+'　'),document.createTextNode(starters.map(name).join(' · ')||'미정'));
      card.append(list);
      const bench=el('div','mpr-bench');
      const reserves=actual?squad.start.concat(squad.res).filter(id=>!ids.includes(id)):line.res;
      bench.append(el('b','','후보'));
      reserves.forEach(id=>{
        const b=el(canPlan(i)?'button':'span','',name(id));
        if (canPlan(i)) {b.type='button';source(b,id);}
        bench.append(b);
      });
      if (canPlan(i)) {
        const add=choice('＋ 후보',false), remove=choice('명단에서 빼기',false);
        target(add,i,line,'bench');
        target(remove,i,line,'remove');
        bench.append(add,remove);
        if(i>1 && !starters.length && !reserves.length) {
          bench.append(choice('첫 구간 복사',false,()=>put(i,first)));
        }
      } else if(!reserves.length) bench.append(el('span','','없음'));
      card.append(bench);
      if (actual && saved) {
        const detail=el('details');
        const plan=el('div','mpr-list');
        plan.textContent='선발　'+(line.start.filter(Boolean).map(name).join(' · ')||'미정')+' / 후보　'+(line.res.map(name).join(' · ')||'없음');
        detail.append(el('summary','','준비한 명단'),plan);
        card.append(detail);
      }
      grid.append(card);
    });
    panel.append(grid);
    return panel;
  }
  function paint(body, m, period, positions, select, scope, options) {
    const day=sameDay(m,matchLoad().matches), l=m.live;
    const times=el('div','mpr-times'), periods=el('div','mpr-periods');
    if (day.length>1) day.forEach((other,i)=>{
      const title=(i+1)+'경기 · '+kickoff(other).label+' · '+(other.opponent || '상대 미정');
      times.append(choice(title,other.id===m.id,()=>{ if (other.id!==m.id) matchOpen(other.id); }));
    });
    periods.append(choice('전체 명단',!period,()=>select(0)));
    periods.append(choice('쿼터별 한눈에',period===-1,()=>select(-1)));
    labels(m).forEach((label,i)=>periods.append(choice(label,period===i+1,()=>select(i+1))));
    const view=el('div','mpr-view'), list=el('div','mpr-squad');
    view.append(list);
    const people=new Map(tmOurs().map(p=>[p.id,p]));
    if (period===-1) {
      body.replaceChildren(times,periods,overview(m,positions,people,scope,options));
      return;
    }
    const name=id=>{
      const p=people.get(id);
      return p ? [p.num,p.name].filter(Boolean).join(' ') : '명단 외';
    };
    function group(label, ids) {
      list.append(el('b','',label+' · '+ids.length+'명'));
      const row=el('div','mpr-names');
      ids.forEach(id=>row.append(el('span','',name(id))));
      list.append(row);
    }
    const sq=matchReviewSquad(m);
    if (!period) {
      group('선발',sq.start);
      group('후보',sq.res);
      if (!l) list.append(el('p','','쿼터별 한눈에에서 선발과 후보를 배치할 수 있어요.'));
    } else {
      const data=periodView(l,period,period===l?.period ? capture(l,positions) : null);
      const plan=m.periodPlans?.[period];
      if (plan && l && (period>l.period || (period===l.period && l.status==='break'))) {
        const pos=planPositions(l,positions), line=lineupFor(plan,pos.coords.length);
        list.append(el('h4','','출전 계획 · '+String(pos.us).split('').join('-')));
        view.prepend(pitch(pos,line.start,people));
        group('선발',line.start.filter(Boolean));
        group('후보',line.res);
      } else if (!data) list.append(el('p','',l?'아직 시작하지 않은 구간입니다.':'이 구간에는 실시간 배치 기록이 없습니다.'));
      else {
        const {layout,ids,changes,state}=data;
        const on=ids.filter(Boolean);
        if (layout && on.length) {
          const form=layout.form==='0' ? 'GK' : layout.form ? String(layout.form).split('').join('-') : '직접 배치';
          list.append(el('h4','',[state,L.phases[layout.phase],form].filter(Boolean).join(' · ')));
          view.prepend(pitch(layout,ids,people));
        } else list.append(el('p','',on.length?'이 구간은 배치 기록이 없어 명단만 표시합니다.':'이 구간에는 배정된 선수가 없습니다.'));
        group(state==='시작 전 배치'?'출전 예정':'출전',on);
        if (changes.length) {
          list.append(el('b','','구간 내 교체'));
          changes.forEach(s=>list.append(el('div','mpr-sub',L.time(s.seconds)+' · '+name(s.out)+' → '+name(s.in))));
        }
      }
    }
    body.replaceChildren(times,periods,view);
  }
  let owner, matchId, selected;
  function render(m, player, positions, options) {
    let panel=document.getElementById('matchPeriodRoster');
    const scope=scoutStore.owner();
    if (!m || player || matchNav!=='one' || owner!==scope) {
      panel?.remove();
      panel=null;
      matchId=null;
      owner=scope;
      if (!m || player || matchNav!=='one') return;
    }
    if (!panel) {
      panel=el('details','mpr');
      panel.id='matchPeriodRoster';
      panel.append(el('summary'),el('div','mpr-body'));
      document.querySelector('#matchWorkspace .match-workflow').after(panel);
    }
    if (matchId!==m.id || selected>labels(m).length) selected=null;
    matchId=m.id;
    panel.firstElementChild.textContent='경기 명단 · 포메이션　'+kickoff(m).label;
    function refresh() {
      if (!panel.open || !panel.isConnected) return;
      if (scope!==scoutStore.owner() || matchRole()==='player' || matchGet()!==m) return panel.remove();
      const index=selected ?? m.live?.period ?? 0;
      paint(panel.lastElementChild,m,index,positions,i=>{
        selected=i;
        refresh();
        panel.querySelector('.mpr-periods [aria-pressed=true]')?.focus({preventScroll:true});
      },scope,options);
    }
    panel.ontoggle=refresh;
    if (panel.open) refresh();
    else panel.lastElementChild.replaceChildren();
  }
  return {kickoff,sameDay,labels,capture,periodView,movePlayer,lineupFor,render};
});
