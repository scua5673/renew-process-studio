/* 경기 한 건의 시계와 교체. 화면 갱신은 읽기만 한다. 득실의 원본은 리뷰와 같은 m.goals. */
(function (root, factory) {
  const api = factory(root ? root.PSMatchPitch : require('./match-live-pitch.js'));
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSMatchLive = api;
})(typeof window === 'undefined' ? null : window, function (pitch) {
  'use strict';
  // 대회 규정에 맞게 바꿀 수 있는 구간당 시간
  const ages = { U8:15, U10:20, U12:25, U15:35, U18:40, adult:45 };
  function create(fmt) {
    const age = fmt === '8' ? 'U12' : 'adult';
    return { age, minutes:fmt === 'futsal' ? 20 : ages[age], count:2, period:1, status:'ready',
      elapsed:0, since:0, cards:[], changes:[], shapes:[] };
  }
  function label(l, i = l.period) {
    return l.count === 2 ? (i === 1 ? '전반' : '후반') : Number(i) + 'Q';
  }
  function elapsed(l, now) {
    return l.elapsed + (l.status === 'running' ? Math.max(0, now - l.since) : 0);
  }
  function time(sec) {
    return [Math.floor(sec / 60), sec % 60].map(n => String(n).padStart(2, '0')).join(':');
  }
  function stamp(l, now) {
    const seconds = Math.floor(elapsed(l, now) / 1000);
    return { at:now, period:l.period, seconds, min:String((l.period - 1) * l.minutes + Math.floor(seconds / 60) + 1) };
  }
  function active(l) { return l.status === 'running' || l.status === 'paused'; }
  function clock(l, action, now) {
    if (action === 'start' && ['ready','break','paused'].includes(l.status)) {
      l.since = now;
      l.status = 'running';
    } else if (action === 'pause' && l.status === 'running') {
      l.elapsed = elapsed(l, now);
      l.since = 0;
      l.status = 'paused';
    } else if (action === 'end' && active(l)) {
      l.elapsed = elapsed(l, now);
      l.since = 0;
      if (l.period === l.count) {
        l.status = 'finished';
      } else {
        l.previous = l.elapsed;
        l.period++;
        l.elapsed = 0;
        l.status = 'break';
      }
    } else if (action === 'reopen' && ['break','finished'].includes(l.status)) {
      if (l.status === 'break') {
        l.elapsed = l.previous;
        l.period--;
      }
      l.status = 'paused';
    } else return false;
    return true;
  }
  // 기존에 총점이나 구간 점수만 기록했다면 명시적으로 확인한 후 시간 미상 장면으로 옮긴다.
  function carry(m) {
    if (m.goals && m.goals.length) return [];
    const rows = [];
    for (const side of ['us','them']) {
      const n = Number(m[side === 'us' ? 'scoreUs' : 'scoreThem'] || 0);
      if (!Number.isInteger(n) || n < 0 || n > 99) return null;
      for (let i = 0; i < n; i++) rows.push({side, min:'', who:'', note:''});
    }
    return rows;
  }
  function shirt(value) {
    const n=String(value ?? '').trim();
    return /^\d{1,3}$/.test(n) ? String(Number(n)) : '';
  }
  function opponentNumbers(tokens) {
    return [...new Set((tokens || []).map(t=>shirt(t?.num)).filter(Boolean))].sort((a,b)=>a-b);
  }
  function goal(m, l, side, now, id, opponents=l?.opp) {
    if (!active(l) || !['us','them'].includes(side)) return false;
    const live = stamp(l, now);
    if (side==='us' && l.starters) live.on=lineup(l,l.starters).filter(Boolean);
    if (side==='them') live.numbers=opponentNumbers(opponents);
    m.goals.push({id, side, min:live.min, who:'', note:'', live});
    return true;
  }
  // 예전 기록은 이름만 있고 새 기록은 동명이인을 구분할 선수 ID도 갖는다.
  function credited(g,key,p) {
    const id=g[key+'Id'];
    return id ? id===p.id : !!g[key] && g[key]===String(p.name).trim();
  }
  function credit(g,key,p,unassisted=false) {
    if (!g || !['who','assist'].includes(key)) return false;
    const other=key==='who' ? 'assist' : 'who';
    const away=g.side==='them';
    if (away) {
      const num=shirt(p?.num);
      // 이전 경기 리뷰처럼 상대 득점자를 이름으로 직접 적은 경우도 유지한다.
      const text=key==='who' && p?.scorerText?.trim();
      if (p && (text ? !/\p{L}/u.test(text) : !num || num===shirt(g[other]))) return false;
      g[key]=text || num;
    } else {
      if (p && (!String(p.name || '').trim() || credited(g,other,p))) return false;
      g[key]=p ? String(p.name).trim() : '';
    }
    if (!away && p && p.id) g[key+'Id']=p.id;
    else delete g[key+'Id'];
    if (key==='assist') {
      if (unassisted && !p) g.assistNone=true;
      else delete g.assistNone;
    }
    return true;
  }
  function lineup(l, starters) {
    const ids = starters.slice();
    for (const c of l.changes) {
      const i = ids.indexOf(c.out);
      if (i >= 0) ids[i] = c.in;
    }
    return ids;
  }
  function valid(l, card, players) {
    const on = lineup(l, l.starters || []);
    return !!card.out && !!card.in && on.includes(card.out) && !on.includes(card.in) &&
      players.includes(card.in) && players.includes(card.out);
  }
  function prepare(l, card, players) {
    if (l.status === 'finished' || !valid(l, card, players) ||
        l.cards.some(c => c.out === card.out || c.in === card.in)) return false;
    l.cards.push(card);
    return true;
  }
  function execute(l, id, players, now) {
    const card = l.cards.find(c => c.id === id);
    if (!card || (!active(l) && l.status !== 'break') || !valid(l, card, players)) return false;
    l.changes.push({...card, ...stamp(l, now)});
    l.cards = l.cards.filter(c => c !== card);
    return true;
  }
  function layout(form, forms, slots, opp, numbers) {
    return forms[form].map(([x,y], i) => {
      const [pos, num] = slots[form][i];
      const depth = Math.round((2 + x * 0.64) * 10) / 10;
      return { x:opp ? 100 - depth : depth, y:opp ? 100 - y : y, pos,
        num:String(numbers && numbers[i] || num) };
    });
  }
  function point(x,y) {
    const clamp = (n,min) => Math.round(Math.max(min, Math.min(100 - min, n)) * 10) / 10;
    return { x:clamp(x,5), y:clamp(y,7) };
  }
  const phases = {
    attack:'공격 시', defense:'수비 시',
    attackLeft:'공격 왼쪽', attackRight:'공격 오른쪽', defenseLeft:'수비 왼쪽', defenseRight:'수비 오른쪽'
  };
  const setPiece = key => Object.hasOwn(phases,key) && key !== 'attack' && key !== 'defense';
  const halfCourt = l=>setPiece(l.phase) && !l.fullCourt;
  function livePoint(key,x,y) {
    if (!setPiece(key)) return point(x,y);
    const bound=(v,pad)=>Math.round(Math.max(-pad,Math.min(100+pad,v))*100)/100;
    return {x:bound(x,4),y:bound(y,6)};
  }
  const targets = {near:'니어 포스트',center:'중앙',far:'파 포스트',edge:'박스 밖'};
  function cornerPoint(key,x,y) {
    return {x:key.startsWith('defense') ? 100-x : x, y:key.endsWith('Right') ? 100-y : y};
  }
  function cornerTarget(key,aim) {
    const spot = {near:[91,40],center:[90,54],far:[90,61],edge:[80,55]}[aim];
    return cornerPoint(key,...spot);
  }
  function delivery(l) {
    const k = l.corner;
    if (!setPiece(l.phase) || !l.ball || !k || !['in','out'].includes(k.swing)) return null;
    const inward = k.swing === 'in', defend = l.phase.startsWith('defense');
    const rightFoot = (l.phase.endsWith('Left') !== defend) === inward;
    const end = k.target || cornerTarget(l.phase,k.aim || 'center'), start = l.ball;
    const bend = Math.min(5,Math.max(1,+k.bend || 3));
    // 인스윙은 공이 안쪽 필드를 거쳐 골라인 쪽으로 돌아온다. 양쪽 골문은 x축으로 대칭이다.
    const dir = inward === defend ? 1 : -1;
    const mid = (start.x + end.x)/2;
    const distance = Math.hypot((end.x-start.x)*1.55,end.y-start.y);
    const max = Math.min(22,distance*.39);
    // 제어점이 라인 밖이어도 실제 궤적은 경기장 안에 머문다.
    const room = x=>dir > 0 ? 100-x : x;
    const limit = room(mid) + Math.sqrt(room(start.x)*room(end.x));
    const control = k.control || {x:mid+dir*Math.min(max,limit*.94)*(.35+.13*bend),y:(start.y+end.y)/2};
    return {start,control,end,bend,rightFoot,inward};
  }
  // 왼쪽·오른쪽은 우리 골대에서 상대 골대를 보는 기준. 처음엔 코너 근처에 놓고 공과 두 팀 모두 옮길 수 있다.
  function setPlay(key,home,opp) {
    const defend = key.startsWith('defense');
    const place = (x,y)=>cornerPoint(key,x,y);
    function arrange(team,attacking) {
      const kick = attacking && team.length>1;
      // 가까운 포스트·먼 포스트, 박스 바깥과 역습 대비 위치를 먼저 채운다.
      const spots = attacking ?
        [[70,46],[85,66],[79,32],[78,85],[57,18],[57,72],[80,52],[68,73],[76,12]] :
        [defend ? [81,20] : [85,20],[91,76],defend ? [79,42] : [84,44],[62,34],[71,61],[88,88],[56,51],[68,22],[90,32],[58,88]];
      const rows = Math.ceil((team.length-(kick?2:1))/5);
      return team.map((p,i)=>{
        // 새 수비 배치에서 이름표까지 골라인 안에 둔다. 옮긴 선수와 저장된 배치는 건드리지 않는다.
        if (!i) {
          const keeper=team.length<=5 ? 90 : team.length<=8 ? 92 : 93;
          return {...p,...place(attacking ? 12 : defend ? keeper : 95,50)};
        }
        if (kick && i===team.length-1) return {...p,...place(team.length<=5 ? 92 : 95,-5)};
        if (team.length <= 5) {
          const small=attacking ? [[86,32],[86,69],[69,48]] : [[91,19],[77,80],[80,53],[65,28]];
          return {...p,...place(...small[i-1])};
        }
        if (team.length <= 11) return {...p,...place(...spots[i-1])};
        const row = Math.floor((i-1)/5);
        const width = Math.min(5,team.length-(kick?2:1)-row*5);
        const x = (attacking ? 79 : 87)-15*row;
        const y = 50 + ((i-1)%5-(width-1)/2)*(rows > 1 ? 18 : 15);
        return {...p,...place(x,y)};
      });
    }
    return {home:arrange(home,!defend),opp:arrange(opp,defend),form:'',ball:place(99,1.5),corner:{swing:'in',bend:3,aim:'center'}};
  }
  function switchPhase(l,key,pos) {
    const from = l.phase || 'attack';
    if (from === key || !Object.hasOwn(phases,key)) return false;
    const saved = l.boards || (l.boards = {});
    saved[from] = {home:l.home,homeForm:l.homeForm,opp:pos.opp,form:pos.form,ball:l.ball,corner:l.corner,fullCourt:l.fullCourt,process:l.process};
    const base = saved.attack || saved[from];
    const next = saved[key] || (setPiece(key) ? setPlay(key,pos.coords,pos.opp) : base);
    for (const k of ['home','homeForm','opp','form','ball','corner','fullCourt','process']) {
      if (next[k] == null) delete l[k];
      else l[k] = next[k];
    }
    // 등번호는 모든 상황에서 공유한다. 좌표는 현재 상황을 바꿀 때마다 새 배열로 쓴다.
    if (l.opp) l.opp = l.opp.map((t,i)=>({...t,num:pos.opp[i].num}));
    delete saved[key];
    if (setPiece(key)) l.lastSet = key;
    l.phase = key;
    return true;
  }
  // 폰보드와 같은 5단계 배율. 좌표는 세로 운동장의 미터 단위로 넘긴다.
  const scales = [0.72,0.86,1,1.15,1.3];
  function scale(l) { return scales[l.tokenSize-1] || 1; }
  function vaultItem(api,scene) {
    const n = scene.fmt === 'futsal' ? '5' : scene.fmt === '8' ? '8' : '11';
    const sp = api.SPECS[n], doc = api.docNew(n,'',false);
    doc.tok = scene.size || 3;
    doc.players = scene.players.map((p,i)=>({
      id:i+1,team:p.team,name:p.name,num:p.num,x:p.y*sp.w/100,y:(100-p.x)*sp.h/100
    }));
    const local = t=>[t.y*sp.w/100,(100-t.x)*sp.h/100];
    function line(start,end,control) {
      const [x1,y1] = local(start), [x2,y2] = local(end);
      const entry = {kind:'pass',x1,y1,x2,y2};
      if (control) [entry.cx,entry.cy] = local(control);
      doc.lines.push(entry);
    }
    const kick = scene.kick;
    if (kick) line(kick.start,kick.end,kick.control);
    const item = api.itemFor(doc,scene.name,scene.at);
    // 폰보드 한도(양 팀 합계 40명)를 넘으면 큰 작전판으로 저장해 끝 선수까지 보존한다.
    if (item.snap.players.length < doc.players.length) {
      delete item.phone;
      for (const p of doc.players.slice(item.snap.players.length)) {
        item.snap.players.push({id:p.id,team:p.team==='us'?'blue':'red',name:p.name,num:p.num,...api.world(n,p.x,p.y)});
      }
    }
    item.snap.players.forEach((p,i)=>{
      const src = scene.players[i];
      p.num = String(src.num || '').slice(0,3);
      p.name = String(src.name || '').slice(0,40);
      p.pos = src.gk ? 'GK' : '';
    });
    item.snap.orientation = scene.portrait ? 'v' : 'h';
    if (scene.ball) item.snap.ball = api.world(n,scene.ball.y*sp.w/100,(100-scene.ball.x)*sp.h/100);
    item.matchRef = scene.ref;
    item.tags = ['실시간 기록',scene.format];
    if (kick) {
      item.tags.push(kick.inward ? '인스윙' : '아웃스윙');
      item.snap.drawings[0].color = kick.inward ? '#ffd648' : '#63ecff';
      item.snap.drawings[0].liveCorner = true;
    }
    if (scene.process) {
      const base = item.snap, saved = scene.process;
      const roster = new Map(base.players.map(p=>[p.id,p]));
      const players = saved.players.map(p=>{
        const slot = roster.get(p.id);
        if (!slot) return {...p};
        roster.delete(p.id);
        return {...p,...slot,color:p.color};
      });
      item.snap = {...saved,players:players.concat([...roster.values()]),ball:base.ball,
        tokenScale:base.tokenScale,pitchSpec:base.pitchSpec,
        drawings:base.drawings.concat(saved.drawings || [])};
      if (!api.editable(item)) delete item.phone;
    }
    const s=item.snap;
    pitch.homeOnTop(s.players);
    s.livePitch=setPiece(scene.phase) ? 'set' : 'match';
    if (s.livePitch==='set') {
      s.area=s.pitchView=scene.fullCourt ? 'full' : 'half';
      s.pvSide=scene.phase.startsWith('attack') ? 'opp' : 'own';
      s.orientation=!scene.fullCourt || scene.portrait ? 'v' : 'h';
      s.halfSide='L';
      s.spFlip=false;
      item.snap=pitch.setPieceNames(s);
    }
    return item;
  }
  return { halfCourt, livePoint, cornerPoint, cornerTarget, targets, delivery, phases, setPiece, switchPhase, scale, vaultItem, ages, create, label, elapsed, time, stamp, active, clock, carry, goal, shirt, opponentNumbers, credit, credited, lineup, valid, prepare, execute, layout, point };
});
