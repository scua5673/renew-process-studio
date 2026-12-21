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
  function pitch(layout, ids, people) {
    const field=el('div','mpr-pitch');
    field.setAttribute('aria-label','우리 팀 배치');
    const depth=Math.max(50,...layout.coords.map(p=>p.x));
    layout.coords.forEach(({x,y},i)=>{
      const id=ids[i], person=people.get(id);
      if (!id) return;
      const marker=el('span','mpr-player');
      marker.style.bottom=(9+82*x/depth)+'%';
      marker.style.left=(8+84*y/100)+'%';
      marker.append(el('b','',person?.num || '–'),el('small','',person?.name || '명단 외'));
      field.append(marker);
    });
    return field;
  }
  function paint(body, m, period, positions, select) {
    const day=sameDay(m,matchLoad().matches), l=m.live;
    const times=el('div','mpr-times'), periods=el('div','mpr-periods');
    if (day.length>1) day.forEach((other,i)=>{
      const title=(i+1)+'경기 · '+kickoff(other).label+' · '+(other.opponent || '상대 미정');
      times.append(choice(title,other.id===m.id,()=>{ if (other.id!==m.id) matchOpen(other.id); }));
    });
    periods.append(choice('전체 명단',!period,()=>select(0)));
    labels(m).forEach((label,i)=>periods.append(choice(label,period===i+1,()=>select(i+1))));
    const view=el('div','mpr-view'), list=el('div','mpr-squad');
    view.append(list);
    const people=new Map(tmOurs().map(p=>[p.id,p]));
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
      if (!l) list.append(el('p','','실시간 기록에서 경기 방식과 선발을 설정하면 구간별 배치를 볼 수 있어요.'));
    } else {
      const data=periodView(l,period,period===l?.period ? capture(l,positions) : null);
      if (!data) list.append(el('p','',l?'아직 시작하지 않은 구간입니다.':'이 구간에는 실시간 배치 기록이 없습니다.'));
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
  function render(m, player, positions) {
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
      });
    }
    panel.ontoggle=refresh;
    if (panel.open) refresh();
    else panel.lastElementChild.replaceChildren();
  }
  return {kickoff,sameDay,labels,capture,periodView,render};
});
