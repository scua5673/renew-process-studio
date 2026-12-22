/* 실시간 기록 화면. 기존 경기의 권한, 선수단, 포메이션, 저장 경로를 그대로 사용한다. */
window.PSMatchLiveUI = (function (L) {
  'use strict';
  const $ = id => document.getElementById(id);
  const states = {ready:'시작 전', running:'경기 중', paused:'일시 정지', break:'휴식', finished:'경기 종료'};
  const adult = '성인';
  const fmtOf = m => PSMatchFormats.fmtOf(m, matchLoad().matches);
  const name = p => p ? [p.num, p.name].filter(Boolean).join(' ') : '명단 외';
  const shape = key => key === '0' ? 'GK' : String(key).split('').join('-');
  const option = (value, text, chosen) => `<option value="${esc(value)}"${value === chosen ? ' selected' : ''}>${esc(text)}</option>`;
  const button = (act,text,cls='',disabled=false) =>
    `<button type="button" class="${cls}" data-lm="${act}"${disabled ? ' disabled' : ''}>${esc(text)}</button>`;
  const score = (m,k) => esc(String(m[k] || 0));
  let timer, current, savingBoard = false, fastMode;
  const studio = window.PSMatchLiveBoard;
  function quick() {
    const phone = window.matchMedia('(max-width:640px)').matches;
    return fastMode == null ? phone : fastMode;
  }

  const landscape = matchMedia('(min-width:880px) and (min-height:540px) and (min-aspect-ratio:6/5)');
  const paths = {
    options:'M4 7h4m4 0h8M8 5h4v4H8zM4 17h9m4 0h3m-7-2h4v4h-4z',
    changes:'M3 8h17l-5-5M21 16H4l5 5',
    history:'M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
    corner:'M5 21V3l14 4-14 5M2 21h12M5 16a5 5 0 0 1 5 5'
  };
  function trayButton(id,label,count=0) {
    return `<button type="button" class="lm-wide-only" data-tray="${id}" aria-expanded="false">
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>
      ${label}${count ? '<b>'+count+'</b>':''}</button>`;
  }
  const closeTray='<button type="button" data-lm="closeTray" class="lm-wide-only">닫기</button>';
  function setTray(id) {
    const host=$('matchLivePanel');
    const target=id && host.querySelector('[data-tray="'+id+'"]');
    if (target && host.classList.contains('lm-wide')) host.dataset.open=id;
    else delete host.dataset.open;
    host.querySelectorAll('[data-tray]').forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.tray===host.dataset.open)));
  }
  // 알림 등으로 다른 팀 화면을 열면 앱 메뉴도 다시 노출한다.
  function syncShell() {
    const expanded=$('matchView').classList.contains('on') && $('matchLivePanel').classList.contains('lm-zoom');
    window.frameElement?.classList.toggle('lm-expanded',expanded);
  }
  document.addEventListener('DOMContentLoaded',()=>{
    new MutationObserver(syncShell).observe($('matchView'),{attributes:true,attributeFilter:['class']});
  });
  // 확대 중에도 프레임과 입력값은 유지한다. 회전하면 설정과 명단을 원래 위치로 돌린다.
  function layout() {
    const host=$('matchLivePanel'), zoomed=host.classList.contains('lm-zoom');
    const wide=zoomed && landscape.matches;
    host.classList.toggle('lm-wide',wide);
    syncShell();
    const options=host.querySelector('.lm-options'), settings=host.querySelector('.lm-settings');
    const bottom=host.querySelector('.lm-bottom');
    if (settings && wide!==options.contains(settings)) (wide ? options : host.querySelector('.lm-top')).append(settings);
    if (bottom && wide!==options.contains(bottom)) (wide ? options : $('liveAfter')).append(bottom);
    if (wide) host.scrollTop=0;
    setTray(host.dataset.open);
    studio.resize();
  }
  landscape.addEventListener('change',()=>{ if(current) layout(); });
  window.addEventListener('pagehide',()=>window.frameElement?.classList.remove('lm-expanded'));
  window.addEventListener('pageshow',()=>{ if(current) layout(); });

  function badge(m, b, el) {
    const l = m.live, st = l ? l.status : 'ready';
    el.textContent = st === 'ready' ? states.ready : states[st] + ' · ' + (m.scoreUs || 0) + '–' + (m.scoreThem || 0);
    b.classList.toggle('empty', st === 'ready');
    b.classList.toggle('done', st === 'finished');
    b.setAttribute('aria-label', b.querySelector('b').textContent + ' · ' + el.textContent);
  }
  function source(m, n) {
    const pb = m.oppPB, board = pb && pb.boards && pb.boards[pb.cur];
    const frame = board && board.frames && board.frames[board.cur || 0];
    const tokens = frame && frame.opp;
    return Array.isArray(tokens) && tokens.length === n && tokens.every(t => t && isFinite(t.x) && isFinite(t.y))
      ? tokens.map(t => ({...L.point(+t.x,+t.y), num:String(t.num || ''), pos:String(t.pos || '')})) : null;
  }
  // 0번 자리만 골키퍼다. 필드 선수의 순서는 선수단 포지션과 무관하다.
  function starting(m,l,n) {
    const start = matchReviewSquad(m).start, saved = l.starters;
    if (Array.isArray(saved) && saved.length === n && (l.status !== 'ready' ||
        (saved.filter(Boolean).length === Math.min(n,start.length) && saved.every(id=>!id || start.includes(id))))) return saved;
    const keeper = matchLineupStarters(m).find(p=>matchLineupIsGK(m,p));
    const gk = saved && start.includes(saved[0]) ? saved[0] : keeper ? keeper.id : start.length >= n ? start[0] : '';
    const field = start.filter(id=>id !== gk);
    return Array.from({length:n},(_,i)=>i ? field[i-1] || '' : gk);
  }
  function positions(m, fmt, l) {
    const size = PSMatchFormats.sizes(m,fmt);
    const keys = PSMatchFormats.formsFor(size.them,MB2_FORMS,MB2_SLOTS);
    const ours = PSMatchFormats.formsFor(size.us,MB2_FORMS,MB2_SLOTS);
    const ourKey = String(m.formation || '').replace(/[^0-9]/g, '');
    const us = ours.includes(l.homeForm) ? l.homeForm : ours.includes(ourKey) ? ourKey : size.us === 11 ? '4231' : ours[0];
    const their = keys.includes(l.form) ? l.form : keys[0];
    const coords = Array.isArray(l.home) && l.home.length === size.us ? l.home : L.layout(us,MB2_FORMS,MB2_SLOTS,false);
    const starters = starting(m,l,size.us);
    const analysis = source(m,size.them);
    const saved = Array.isArray(l.opp) && l.opp.length === size.them;
    const opp = saved ? l.opp : (analysis || L.layout(their,MB2_FORMS,MB2_SLOTS,true));
    return {size, keys, ours, us, coords, starters, opp, analysis, form:saved ? l.form : analysis ? '' : their};
  }
  function resize(m,was,prev) {
    const l = m.live, size = PSMatchFormats.sizes(m,m.fmt);
    if (l.status !== 'ready') return;
    if (m.fmt === 'futsal' && was !== 'futsal') {
      l.footballTime = {age:l.age,minutes:l.minutes,count:l.count};
      l.minutes = L.create('futsal').minutes;
      l.count = 2;
    } else if (was === 'futsal' && m.fmt !== was) {
      const prior = l.footballTime;
      l.minutes = prior && prior.age === l.age ? prior.minutes : L.ages[l.age];
      l.count = prior ? prior.count : 2;
      delete l.footballTime;
    }
    if (size.them !== prev.them || size.us !== prev.us) {
      const boards = l.boards || {};
      if (L.setPiece(l.phase)) {
        const base = boards.attack || {};
        l.home = base.home;
        l.homeForm = base.homeForm;
        if (base.opp) l.opp = base.opp.map((t,i)=>({...t,num:l.opp[i].num}));
        l.form = base.form;
        delete boards.attack;
        delete l.ball;
        delete l.corner;
        l.process = base.process;
        delete l.fullCourt;
        l.phase = 'attack';
      }
      delete l.process;
      for (const [key,board] of Object.entries(boards)) {
        delete board.process;
        if (L.setPiece(key)) delete boards[key];
        else {
          if (size.us !== prev.us) { delete board.home; delete board.homeForm; }
          if (size.them !== prev.them) { delete board.opp; delete board.form; }
        }
      }
    }
    if (size.them !== prev.them) { delete l.opp; delete l.form; }
    if (size.us !== prev.us) {
      delete l.home;
      delete l.homeForm;
      l.starters = starting(m,l,size.us);
      const ids = tmOurs().map(p=>p.id);
      l.cards = l.cards.filter(card=>L.valid(l,card,ids));
    }
  }
  // 인원 변경을 미리 볼 때는 명단을 그대로 두고, 선발 확정 시에만 남은 선수를 리저브로 옮긴다.
  function commitLineup(c,starts) {
    const {l,m} = c, sq = matchReviewSquad(m);
    l.starters = starts;
    const res = sq.res.concat(sq.start).filter(id=>!starts.includes(id));
    m.squad = {...m.squad,start:starts.filter(Boolean),res};
    matchSquadMirrorLegacy(m);
    const ids = c.people.map(p=>p.id);
    l.cards = l.cards.filter(card=>L.valid(l,card,ids));
  }
  function controls(m, l) {
    const ready = l.status === 'ready', done = l.status === 'finished';
    const age = l.age === 'adult' ? adult : l.age;
    const settings = ready ? `<div class="lm-settings">
      <label>연령대<select id="liveAge">${Object.keys(L.ages).map(k => option(k,k === 'adult' ? adult : k,l.age)).join('')}</select></label>
      <label>경기 방식<select id="liveCount">${['전·후반','3쿼터','4쿼터'].map((v,i)=>option(i+2,v,l.count)).join('')}</select></label>
      <label>구간당 시간<span><input id="liveMinutes" type="number" min="1" max="90" inputmode="numeric" value="${esc(l.minutes)}">분</span></label>
      <small id="liveTotal">총 ${l.count * l.minutes}분</small></div>` :
      `<small class="lm-format">${esc(age)} · ${+l.minutes}분 × ${+l.count}</small>`;
    const action = l.status === 'running' ? button('pause','일시 정지','primary') :
      done ? button('review','경기 리뷰 열기','primary') : button('start',l.status === 'paused' ? '재개' : L.label(l)+' 시작','primary');
    const end = L.active(l) ? button('end',l.period === l.count ? '경기 종료' : L.label(l)+' 종료') :
      ready ? '' : button('reopen','종료 취소');
    const edit = l.status === 'paused' ? button('adjust','시간 수정') : '';
    return `<div class="lm-strip">
      <div class="lm-team us"><span>우리 팀</span><b>${score(m,'scoreUs')}</b>${button('us','＋ 득점','goal',!L.active(l))}</div>
      <div class="lm-clock">
        <div class="lm-status" data-state="${esc(l.status)}"><i></i>${L.label(l)} · ${states[l.status]}<strong id="liveExtra"></strong></div>
        <div id="liveTime" role="timer"></div>${ready ? '' : settings}
        <div class="lm-clock-actions">${action}${edit}${end}</div>
      </div>
      <div class="lm-team them"><span>${esc(m.opponent || '상대 팀')}</span><b>${score(m,'scoreThem')}</b>${button('them','＋ 실점','goal',!L.active(l))}</div>
    </div>${ready ? settings : ''}`;
  }
  function tick() {
    const l = current.l;
    const sec = Math.floor(L.elapsed(l,Date.now()) / 1000);
    const extra = sec - l.minutes * 60;
    $('liveTime').textContent = L.time(sec);
    $('liveExtra').textContent = extra >= 0 ? ' +' + L.time(extra) : '';
  }
  const court = `<svg class="mlb-lines" viewBox="0 0 40 20" preserveAspectRatio="none" aria-hidden="true">
    <rect x=".4" y=".4" width="39.2" height="19.2"/><path d="M20 .4v19.2"/><circle cx="20" cy="10" r="3"/>
    <path d="M.4 2.5a6 6 0 0 1 6 6v3a6 6 0 0 1-6 6 M39.6 2.5a6 6 0 0 0-6 6v3a6 6 0 0 0 6 6"/>
    ${[6.4,10.4,20,29.6,33.6].map(x=>`<circle class="spot" cx="${x}" cy="10" r=".13"/>`).join('')}
    </svg>`;
  function lineup(c,open) {
    const {m,l,people,on} = c;
    if (l.changes.length || !people.length) return '';
    const keepers = people.slice().sort((a,b)=>Number(matchLineupIsGK(m,b))-Number(matchLineupIsGK(m,a)));
    const count = on.slice(1).filter(Boolean).length, full = count === on.length-1;
    const fields = people.filter(p=>p.id !== on[0]).map(p=>{
      const picked = on.includes(p.id);
      return `<button type="button" data-field="${esc(p.id)}" aria-pressed="${picked}"${!picked && full ? ' disabled' : ''}>${esc(name(p))}</button>`;
    }).join('');
    return `<details id="liveLineup"${open ? ' open' : ''}>
      <summary>선발 설정 <b>${on.filter(Boolean).length} / ${on.length}</b></summary>
      <label class="lm-keeper">골키퍼<select data-starter="0">${option('','선택',on[0])}${keepers.map(p=>option(p.id,name(p),on[0])).join('')}</select></label>
      ${on.length > 1 ? `<h4>필드 선수 <small>${count} / ${on.length-1}</small></h4><div class="lm-slots">${fields}</div>` : ''}
    </details>`;
  }
  function phaseTabs(l) {
    const phase = l.phase || 'attack', set = L.setPiece(phase);
    const tab = (key,label,active)=>`<button type="button" data-phase="${key}" aria-pressed="${active}">${label}</button>`;
    const choices = Object.keys(L.phases).filter(L.setPiece);
    return `<div class="lm-phases" role="group" aria-label="경기 상황">
      <div>${tab('attack','공격 시',phase==='attack')}${tab('defense','수비 시',phase==='defense')}${tab('set','세트피스',set)}</div>
      ${set ? `<div>${choices.map(k=>tab(k,L.phases[k],phase===k)).join('')}</div>` : ''}
    </div>`;
  }
  function cornerBar(l) {
    if (!L.setPiece(l.phase)) return '';
    const kick = L.delivery(l), k = l.corner || {};
    const pick = (v,text)=>`<button type="button" data-swing="${v}" aria-pressed="${(kick ? k.swing : 'off')===v}">${text}</button>`;
    return `<div class="lm-corner">
      <strong>코너킥</strong>${closeTray}
      <div class="lm-swing">${pick('in','인스윙')}${pick('out','아웃스윙')}${pick('off','끄기')}</div>
      ${kick ? `<small>${kick.rightFoot ? '오른발' : '왼발'} · ${kick.inward ? '골문 쪽으로' : '골문 바깥으로'}</small>
        <label>낙하 지점<select id="liveAim">${k.target ? option('custom','직접 배치','custom') : ''}${Object.entries(L.targets).map(([v,t])=>option(v,t,k.aim)).join('')}</select></label>
        <label>휘어짐<input id="liveBend" type="range" min="1" max="5" value="${kick.bend}"></label>` : ''}
      ${button('resetBall','코너로')}
      ${button('court',L.halfCourt(l)?'전체 코트':'반 코트','lm-court-toggle')}</div>`;
  }
  function curve(l) {
    const k = L.delivery(l);
    if (!k) return '';
    const {start:a,control:b,end:d}=k;
    const p=`M${+a.x},${+a.y} Q${+b.x},${+b.y} ${+d.x},${+d.y}`;
    return `<svg class="lm-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><marker id="lm-tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="2.6" markerHeight="3.6" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10L2 5Z" fill="currentColor"/></marker></defs>
      <path d="${p}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke" marker-end="url(#lm-tip)"/>
    </svg>`;
  }
  function goals(c) {
    const [depth,height]=c.fmt==='futsal' ? [100/40,300/20] : c.fmt==='8' ? [150/65,570/48] : [200/105,732/68];
    const line=c.fmt==='futsal' ? 1 : 100/105;
    return `<svg class="lm-goals" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><radialGradient id="phbGloss" cx="38%" cy="30%" r="70%"><stop stop-color="white" stop-opacity=".55"/><stop offset=".45" stop-color="white" stop-opacity=".08"/><stop offset="1" stop-opacity=".28"/></radialGradient></defs>
      ${[0,1].map(side=>`<g class="pitch-goal" transform="translate(${side*100} 0) scale(${side?-1:1} 1)">
       ${PSMatchPitch.goal(line,50,-1,depth,height)}
       <path d="M2.4 1 A1.4 2.1 0 0 1 1 3.1 M2.4 99 A1.4 2.1 0 0 0 1 96.9" fill="none" stroke="white" stroke-width="1" vector-effect="non-scaling-stroke"/></g>`).join('')}</svg>`;
  }
  function board(c,open,zoom) {
    const {l, fmt, pos, on, byId} = c;
    const half=L.halfCourt(l), defend=l.phase?.startsWith('defense');
    const view=L.setPiece(l.phase) ? 'lm-set'+(half ? ' lm-half'+(defend ? ' lm-own':'') : '') : '';
    const style = t => `--x:${+t.x}%;--y:${+t.y}%${half && (defend ? t.x>50 : t.x<50) ? ';display:none':''}`;
    const slots = pos.coords.map((t,i) => {
      const p = byId.get(on[i]);
      const role = i ? '필드 선수' : '골키퍼';
      return `<button type="button" class="lm-dot home${p ? '' : ' vacant'}" style="${style(t)}" data-slot="${i}" aria-label="${esc(role+' · '+(p ? name(p) : '선발 설정'))}">${esc(p ? p.num || p.name.slice(0,2) : i ? '+' : 'GK')}${p ? '<span>'+esc(p.name)+'</span>' : ''}</button>`;
    }).join('');
    const opponents = pos.opp.map((t,i) =>
      `<button type="button" class="lm-dot away" style="${style(t)}" data-opp="${i}" aria-label="상대 ${esc(t.num)}">${esc(t.num || t.pos)}</button>`).join('');
    const forms = (id,keys,val) => `<select id="${id}">${!val ? option('','직접 배치','') : ''}${keys.map(k=>option(k,shape(k),val)).join('')}</select>`;
    const kick = L.delivery(l);
    const before = `<div class="lm-tools">
      <div class="lm-head"><h3>전술 보드</h3>
        <div class="lm-options">
          <div class="lm-wide-only lm-title"><h3>경기 설정</h3>${closeTray}</div>
          ${button('mode',quick() ? '프로세스 보드' : '빠른 배치')}
          <label class="lm-scale">토큰 크기<input type="range" id="liveSize" min="1" max="5" step="1" value="${+l.tokenSize || 3}"><output for="liveSize">${Math.round(L.scale(l)*100)}%</output></label>
          <div class="lm-forms"><label>우리 팀${forms('liveHomeForm',pos.ours,l.home ? '' : pos.us)}</label>
          <label>상대 대형${forms('liveForm',pos.keys,pos.form)}</label></div>
          <div class="lm-wide-only lm-native">${button('native','보드 메뉴')}</div>
        </div>
        ${L.setPiece(l.phase) ? trayButton('corner',kick ? kick.inward ? '인스윙' : '아웃스윙' : '코너킥') : ''}
        ${l.status==='finished' ? '' : trayButton('changes','교체',l.cards.length)}
        ${trayButton('history','기록')}
        ${mmCanLib() ? button('vault',savingBoard ? '저장 중…' : '보관함에 담기','primary',savingBoard) : ''}
        ${trayButton('options','설정')}
        ${button('zoom',zoom ? '축소' : '크게 보기')}
        <button type="button" data-lm="draw" class="lm-wide-only" aria-pressed="false">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 16 16 4a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/></svg>그리기
        </button>
      </div>
      ${phaseTabs(l)}${cornerBar(l)}</div>
      <div class="lm-fast">
      <div id="livePitch" style="--size:${L.scale(l)};--kick:${kick && !kick.inward ? 'rgb(99 236 255)' : 'rgb(255 214 72)'}" class="${fmt === 'futsal' ? 'lm-court' : ''} ${view}" aria-label="실시간 전술 보드"><div id="liveField">${goals(c)}${fmt === 'futsal' ? court : ''}${slots}${opponents}<div id="liveCurve">${curve(l)}</div>
        ${kick ? `<button type="button" class="lm-dot lm-target" style="${style(kick.end)}" data-target="0" aria-label="낙하 지점"></button>` : ''}
        ${l.ball ? `<button type="button" class="lm-dot lm-ball" style="${style(l.ball)}" data-ball="0" aria-label="공">⚽</button>` : ''}
      </div></div></div>`;
    const after = `<div class="lm-bottom"><div class="lm-key"><span>우리 팀</span><span>상대 팀</span><small>끌어서 이동 · 우리 선수는 눌러서 교체 준비 · 상대는 등번호 수정</small>
      ${pos.analysis ? button('import','상대 분석에서 가져오기') : ''}</div>
      ${lineup(c,open)}</div>`;
    return {before,after};
  }
  function subs(c) {
    const {m,l,byId,people,on} = c;
    const reserved = matchReviewSquad(m).res;
    const bench = people.filter(p => !on.includes(p.id) && !l.cards.some(x => x.in === p.id));
    const out = on.filter(id => byId.has(id) && !l.cards.some(x => x.out === id));
    const list = players => players.map(p=>option(p.id,name(p))).join('');
    const first = bench.filter(p => reserved.includes(p.id));
    const choices = first.length ? '<optgroup label="리저브">'+list(first)+'</optgroup><optgroup label="선수단">'+list(bench.filter(p=>!reserved.includes(p.id)))+'</optgroup>' : list(bench);
    const waiting = l.cards.map((s,i)=>`<div class="lm-wait">
      <div><span class="lm-out">↓ ${esc(name(byId.get(s.out)))}</span><span class="lm-in">↑ ${esc(name(byId.get(s.in)))}</span></div>
      ${button('cancel-'+i,'취소')}${button('go-'+i,'교체 실행','primary',l.status === 'ready' || !L.valid({...l,starters:c.pos.starters},s,people.map(p=>p.id)))}
    </div>`).join('');
    const title = `<div class="lm-head"><h3>교체 카드</h3><small>대기 ${l.cards.length} · 완료 ${l.changes.length}</small>${closeTray}</div>`;
    const fields = !people.length ? '<p>선수단에 선수를 등록하면 교체 카드를 준비할 수 있어요.</p>' :
      `<div class="lm-pair"><label class="lm-out">↓ 나가는 선수<select id="liveOut">${option('','선택')}${list(out.map(id=>byId.get(id)))}</select></label>
      <label class="lm-in">↑ 들어가는 선수<select id="liveIn">${option('','선택')}${choices}</select></label></div>
      ${!on.some(Boolean) ? button('lineup','선발 설정','wide') : button('prepare','＋ 교체 준비','wide',true)}`;
    return `<section class="lm-box lm-subs">${title}${fields}${waiting}</section>`;
  }

  function goalLabel(g,key) {
    return g.side==='them' && L.shirt(g[key]) ? '#'+g[key] : g[key] || '';
  }
  function goalText(g) {
    const assist=g.assist ? '도움 '+goalLabel(g,'assist') : g.assistNone ? '도움 없음' : '';
    return [g.side==='them' ? '실점' : '득점',goalLabel(g,'who'),assist].filter(Boolean).join(' · ');
  }
  function opponentPicker(g,role,numbers,live) {
    const allowName=!live && role==='who';
    const other=role==='who' ? 'assist' : 'who';
    const buttons=numbers.map(n=>`<button type="button" data-shirt="${esc(n)}"
      aria-pressed="${L.shirt(g[role])===n}"${L.shirt(g[other])===n ? ' disabled' : ''}>${esc(n)}</button>`);
    return `<section>
      ${buttons.length ? `<h3>${g.live?.numbers ? '실점 당시 상대 등번호' : '상대 등번호'}</h3>
        <div class="lm-numbers">${buttons.join('')}</div>` : ''}
      <form class="lm-custom-number" novalidate>
        <input ${allowName ? 'aria-label="상대 득점자" placeholder="등번호 또는 이름 입력" maxlength="60"' :
          'aria-label="상대 등번호" placeholder="등번호 직접 입력" inputmode="numeric" maxlength="3"'} autocomplete="off" enterkeyhint="done">
        <button type="submit">입력</button>
      </form><p role="alert" class="lm-number-error"></p>
    </section>`;
  }
  // 점수와 시각은 선수 선택 전 이미 기록했다. 득점자와 도움만 같은 장면에 갱신한다.
  function goalPlayers(m,g,role='who') {
    if (!g || !matchCanEditOne(m.id) || $('lmGoalPlayers')?.open) return;
    const owner=scoutStore.owner(), live=matchTab==='live';
    const away=g.side==='them';
    const numbers=away ? g.live?.numbers || L.opponentNumbers(m.live?.opp) : [];
    const people=away ? [] : tmOurs().filter(p=>p.id && String(p.name||'').trim());
    const roster=new Map(people.map(p=>[p.id,p]));
    const atGoal=Array.isArray(g.live?.on) ? g.live.on : null;
    const playing=new Set((away ? [] : atGoal || matchReviewSquad(m).start).filter(id=>roster.has(id)));
    const first=playing.size ? people.filter(p=>playing.has(p.id)) : people;
    const others=playing.size ? people.filter(p=>!playing.has(p.id)) : [];
    const when=m.live && g.live && g.min===g.live.min ? L.label(m.live,g.live.period)+' '+L.time(g.live.seconds) : g.min ? g.min+'′' : '';
    const dialog=document.createElement('dialog');
    dialog.id='lmGoalPlayers';
    dialog.classList.toggle('lm-opponent',away);
    dialog.setAttribute('aria-labelledby','lmGoalTitle');
    function tab(key,label) {
      const text=roster.has(g[key+'Id']) ? name(roster.get(g[key+'Id'])) : goalLabel(g,key) || (key==='assist' && g.assistNone ? '도움 없음' : '선택');
      return `<button type="button" data-role="${key}" aria-pressed="${key===role}"><span>${label}</span><b>${esc(text)}</b></button>`;
    }
    function grid(players) {
      const other=role==='who' ? 'assist' : 'who';
      return `<div class="lm-players">${players.map(p=>`<button type="button" data-person="${esc(p.id)}"
        aria-pressed="${L.credited(g,role,p)}"${L.credited(g,other,p) ? ' disabled' : ''}>
        <b>${esc(p.num || '–')}</b><span>${esc(p.name)}</span></button>`).join('')}</div>`;
    }
    function paint() {
      dialog.innerHTML=`<header><h2 id="lmGoalTitle">${away ? '실점 기록' : '득점 기록'}</h2><time>${esc(when)}</time>
        <button type="button" data-close aria-label="닫기">×</button></header>
        <div class="lm-credit">${tab('who','득점자')}${tab('assist','어시스트')}</div>
        ${away ? opponentPicker(g,role,numbers,live) : `<section><h3>${playing.size ? atGoal ? '득점 당시 출전 선수' : '선발 선수' : '선수단'}</h3>
          ${people.length ? grid(first) : '<p>선수단에 선수를 등록하면 경기 리뷰에서 선택할 수 있어요.</p>'}
          ${others.length ? `<details><summary>다른 선수</summary>${grid(others)}</details>` : ''}
        </section>`}
        <footer>${role==='assist' ? '<button type="button" data-none>도움 없음</button>' : ''}
        ${g[role] || (role==='assist' && g.assistNone) ? '<button type="button" data-clear>선택 해제</button>' : ''}
        <button type="button" data-close>${g.who || g.assist || g.assistNone ? '완료' : '나중에'}</button></footer>`;
    }
    function select(p,none=false) {
      if (owner!==scoutStore.owner() || matchGet()!==m || !m.goals?.includes(g) || (g.side==='them')!==away ||
          !matchCanEditOne(m.id) || (live && (current?.m!==m || current.readonly || current.l.status==='finished'))) {
        dialog.close();
        return toast('경기 자료를 확인한 뒤 다시 시도해 주세요.');
      }
      if (!L.credit(g,role,p,none)) {
        if (away) {
          dialog.querySelector('.lm-number-error').textContent=L.shirt(p?.num) ? '득점자와 어시스트는 다른 번호를 선택해 주세요.' : '등번호를 확인해 주세요.';
          dialog.querySelector('input').select();
        }
        return;
      }
      matchQueueSave();
      if (live) render(m,true,false,false);
      else {matchRenderGoals(m,false);recap(m);}
      if (!p && !none) return paint();
      if (role==='who') {role='assist';paint();dialog.querySelector('[data-role="assist"]').focus({preventScroll:true});}
      else {dialog.close();toast(goalText(g));}
    }
    dialog.oninput=()=>{
      if (away) dialog.querySelector('.lm-number-error').textContent='';
    };
    dialog.onsubmit=e=>{
      e.preventDefault();
      if (!away) return;
      const num=e.target.querySelector('input').value.trim();
      select(!live && role==='who' && /\p{L}/u.test(num) ? {scorerText:num} : {num});
    };
    dialog.onclick=e=>{
      const b=e.target.closest('button');
      if (!b || b.disabled || b.type==='submit') return;
      if (b.hasAttribute('data-close')) {
        if (away && (g.who || g.assist || g.assistNone) && b.closest('footer') && dialog.querySelector('input').value.trim()) {
          return dialog.querySelector('form').requestSubmit();
        }
        return dialog.close();
      }
      if (b.dataset.role) {role=b.dataset.role;paint();return;}
      if (b.hasAttribute('data-none')) return select(null,true);
      if (b.hasAttribute('data-clear')) return select(null);
      if (away && b.dataset.shirt) select({num:b.dataset.shirt});
      else if (!away && roster.has(b.dataset.person)) select(roster.get(b.dataset.person));
    };
    dialog.onclose=()=>dialog.remove();
    paint();
    document.body.append(dialog);
    dialog.showModal();
  }
  function timeline(m,l,edit) {
    const events = [];
    (m.goals || []).forEach((g,i) => {
      if (!g) return;
      const exact = g.live && g.min === g.live.min;
      events.push({ at:g.live && g.live.at || 0, cls:g.side === 'them' ? 'lm-out' : 'lm-in',
        when:exact ? L.label(l,g.live.period)+' '+L.time(g.live.seconds) : g.min ? g.min+'′' : '시간 미상',
        text:goalText(g),
        players:g.live ? button('players-'+i,g.who || g.assist || g.assistNone ? '수정' : g.side==='them' ? '등번호 선택' : '선수 선택') : '', action:g.live ? 'undoGoal-'+i : '' });
    });
    l.changes.forEach((s,i) => events.push({at:s.at, when:L.label(l,s.period)+' '+L.time(s.seconds),
      text:'교체 · '+s.outName+' → '+s.inName, action:i === l.changes.length-1 ? 'undoSub' : ''}));
    l.shapes.forEach(s => events.push({at:s.at, when:L.label(l,s.period)+' '+L.time(s.seconds),
      text:'상대 대형 · '+(s.form ? shape(s.form) : '상대 분석')}));
    events.sort((a,b)=>b.at-a.at);
    return `<div class="lm-log">${events.length ? events.map(e =>
      `<div class="lm-event"><time>${esc(e.when)}</time><b class="${e.cls || ''}">${esc(e.text)}</b>
      ${edit && e.players || ''}${edit && e.action ? button(e.action,'취소') : ''}</div>`).join('') : '<p>득실과 교체를 기록하면 여기에 시간순으로 표시돼요.</p>'}</div>`;
  }
  function recap(m) {
    const root = $('matchLiveRecap');
    const log = m && m.live && m.live.status !== 'ready' && matchRole() !== 'player' && matchTab === 'review';
    const open = root.querySelector('details[open]');
    root.hidden = !log;
    root.innerHTML = log ? `<details class="lm-box"${open ? ' open' : ''}><summary>실시간 기록 · ${states[m.live.status]} · ${+m.live.minutes}분 × ${+m.live.count}</summary>${timeline(m,m.live,false)}</details>` : '';
  }
  function render(m, visible, player, readonly, preview) {
    clearInterval(timer);
    const host = $('matchLivePanel');
    const previous = current;
    current = null;
    const same = previous && m && previous.m.id === m.id && previous.owner === scoutStore.owner();
    if (!same || !visible || player) {
      host.classList.remove('lm-zoom','lm-wide','lm-draw','lm-menu');
      delete host.dataset.open;
      window.frameElement?.classList.remove('lm-expanded');
    }
    host.classList.toggle('on', !!m && visible && !player);
    document.querySelector('[data-match-step="review"] > span').textContent = player ? '03' : '04';
    recap(m);
    const showRoster=()=>window.PSMatchPeriodRoster?.render(m,player,l=>positions(m,fmtOf(m),l),{fmt:m&&fmtOf(m),readonly});
    showRoster();
    if (!host.classList.contains('on')) { studio.dispose(); host.replaceChildren(); return; }
    const fmt = fmtOf(m), l = preview || m.live || L.create(fmt), pos = positions(m,fmt,l);
    const people = tmOurs().filter(p => p.id && String(p.name || '').trim());
    const byId = new Map(people.map(p=>[p.id,p]));
    const done = l.status === 'finished';
    // 가로 태블릿에서는 킥오프와 진행 중인 경기 재진입 때만 자동 확대한다.
    if (landscape.matches && matchMedia('(pointer:coarse)').matches && L.active(l) &&
        (!same || !host.classList.contains('lm-playing'))) host.classList.add('lm-zoom');
    host.classList.toggle('lm-playing', !done && l.status !== 'ready');
    const open = same && $('liveLineup') && $('liveLineup').open;
    const optionsScroll = same && host.querySelector('.lm-options')?.scrollTop;
    const draft = same && ['liveOut','liveIn'].map(id => $(id) && $(id).value);
    const c = current = {m,l,fmt,pos,people,byId,readonly,owner:scoutStore.owner(),on:L.lineup(l,pos.starters)};
    // 시계·득실 갱신 때도 편집 프레임을 다시 만들지 않는다.
    if (!same || !$('liveStudio')) {
      studio.dispose();
      host.innerHTML = `<div class="lm-top"></div><div class="lm-columns"><section class="lm-box lm-board">
        <div id="liveBefore"></div><div id="liveStudio"></div><div id="liveAfter"></div></section><div class="lm-side"></div></div>`;
    }
    host.querySelector('.lm-top').innerHTML = controls(m,l);
    const parts=board(c,open,host.classList.contains('lm-zoom'));
    $('liveBefore').innerHTML=parts.before;
    $('liveAfter').innerHTML=parts.after;
    host.querySelector('.lm-side').innerHTML=`${done ? '' : subs(c)}
      <section class="lm-box lm-history"><div class="lm-head"><h3>경기 기록</h3><small>${L.label(l)} · ${+l.minutes}분</small>${closeTray}</div>
      ${timeline(m,l,!readonly && !done)}</section>`;
    if (fmt !== 'futsal') $('liveField').prepend(document.querySelector('#obPitch svg.mlb-lines').cloneNode(true));
    layout();
    if (optionsScroll) host.querySelector('.lm-options').scrollTop=optionsScroll;
    studio.show({c,quick:quick(),scene:capture(c),capture:()=>capture(c),
      dismiss:()=>{ if(host.dataset.open) setTray(); },
      canWrite:()=>editable(c) && !done,
      persist:()=>{
        m.live=l;
        matchQueueSave();
        showRoster();
        const manual=select=>{
          if (select.value) { select.add(new Option('직접 배치',''),0); select.value=''; }
        };
        if (l.home) manual($('liveHomeForm'));
        if (!pos.form) manual($('liveForm'));
        $('liveSize').value=l.tokenSize||3;
        $('liveSize').nextElementSibling.textContent=Math.round(L.scale(l)*100)+'%';
      },
      refresh:()=>render(m,true,false,readonly),
      pick:i=>{
        const out=$('liveOut');
        if (i>=0 && c.on[i] && out && !l.cards.some(card=>card.out===c.on[i])) {out.value=c.on[i];updatePair();setTray('changes');}
        else if (i>=0 && i<c.on.length && !c.on[i]) showLineup(i);
      }});
    if (draft) ['liveOut','liveIn'].forEach((id,i)=>{
      if ($(id) && draft[i] && Array.from($(id).options).some(o=>o.value === draft[i])) $(id).value = draft[i];
    });
    updatePair();
    if (readonly || done) {
      const scope = readonly ? host : host.querySelector('.lm-board');
      scope.querySelectorAll('button,select,input').forEach(el=>{
        if (el.dataset.phase || el.dataset.tray || ['review','zoom','mode','court','closeTray','native'].includes(el.dataset.lm)) return;
        if (!readonly && (el.dataset.lm === 'vault' || el.id === 'liveSize')) return;
        el.disabled=true;
      });
    }
    host.onclick = click;
    host.onchange = change;
    host.onpointerdown = e=>{
      if (host.dataset.open && e.target.closest('.lm-fast')) setTray();
      drag(e);
    };
    host.oninput = e=>{
      if (e.target.id !== 'liveSize' || !editable(c)) return;
      const value = L.scale({tokenSize:+e.target.value});
      $('livePitch').style.setProperty('--size',value);
      e.target.nextElementSibling.textContent = Math.round(value*100)+'%';
    };
    host.onkeydown = nudge;
    tick();
    if (l.status === 'running') timer = setInterval(tick, 500);
  }
  function updatePair() {
    const b = $('matchLivePanel').querySelector('[data-lm="prepare"]');
    if (b) b.disabled = !$('liveIn').value || !$('liveOut').value;
  }
  function editable(c) {
    return !!c && !c.readonly && current === c && c.owner === scoutStore.owner() && matchGet() === c.m && matchCanEditOne(c.m.id);
  }
  function save(c) {
    const {m,l} = c;
    m.live = l;
    matchQueueSave();
    matchReviewMetaPaint(m);
    render(m,true,false,false);
  }
  function setShape(c, form) {
    const {l,pos} = c;
    l.form = form;
    const numbers = pos.opp.map(p=>p.num);
    l.opp = form ? L.layout(form,MB2_FORMS,MB2_SLOTS,true,numbers) : pos.analysis;
    if (L.active(l) || l.status === 'break') l.shapes.push({...L.stamp(l,Date.now()),form});
    save(c);
  }
  function capture(c) {
    const {m,l,fmt,pos,on,byId} = c;
    const at = Date.now(), clock = L.time(Math.floor(L.elapsed(l,at)/1000));
    const when = l.status === 'ready' ? states.ready : L.label(l)+' '+clock;
    const format = fmt === 'futsal' ? '풋살' : pos.size.us+' 대 '+pos.size.them;
    const phase = L.phases[l.phase || 'attack'];
    const name = [String(m.opponent || '상대 팀').slice(0,10),when,(m.scoreUs || 0)+'–'+(m.scoreThem || 0),phase].join(' · ');
    const players = pos.coords.map((t,i)=>{
      const p = byId.get(on[i]);
      return {x:t.x,y:t.y,team:'us',num:p ? p.num : '',name:p ? p.name : '',gk:i===0};
    });
    pos.opp.forEach((t,i)=>players.push({x:t.x,y:t.y,team:'op',num:t.num,name:'',gk:t.pos==='GK' || (!t.pos && i===0)}));
    const portrait = getComputedStyle($('livePitch')).getPropertyValue('--portrait') === '1';
    return {at,name,format,fmt,players,portrait,phase:l.phase,fullCourt:l.fullCourt,size:l.tokenSize,ball:l.ball,kick:L.delivery(l),process:l.process,ref:mmRefOf(m)};
  }
  function boardReady() {
    return new Promise((resolve,reject)=>{
      if (typeof parent.psMatchBoardReady !== 'function') return reject(new Error('board'));
      const timeout = setTimeout(()=>reject(new Error('timeout')),12000);
      parent.psMatchBoardReady(w=>{ clearTimeout(timeout); resolve(w); });
    });
  }
  async function toVault(c,b) {
    if (savingBoard || !mmCanLib() || !editable(c)) return;
    const scene = capture(c), owner = c.owner, uid = mmMyUid();
    const epoch = localStorage.getItem('ps_ws_switch_epoch_v1');
    function guard(w) {
      if (!uid || uid !== mmMyUid() || owner !== scoutStore.owner() || epoch !== localStorage.getItem('ps_ws_switch_epoch_v1') ||
          !matchCanEditOne(c.m.id) || !mmCanLib() || !w.psVaultUnlocked() || w.document.body.classList.contains('ps-viewonly')) throw new Error('permission');
    }
    savingBoard = b.disabled = true;
    b.textContent = '저장 중…';
    try {
      const w = await boardReady();
      guard(w);
      await w.libTurn(async()=>{
        guard(w);
        const list = await w.libGet();
        guard(w);
        const item = L.vaultItem(w.PSPhoneBoard,scene);
        item.thumb = w.__snapToThumb(item.snap) || '';
        w.stampCreator(item);
        guard(w);
        await w.libWrite([item,...list]);
        guard(w);
        w.libTouch();
      });
      toast('보관함에 작전판을 담았어요.');
      mmLibStampAt = '';
      if (matchGet() === c.m) matchRenderMeetings(c.m);
    } catch (err) {
      toast(err.message === 'permission' ? '보관함 편집 권한을 확인해 주세요.' : '보관함에 담지 못했어요. 다시 시도해 주세요.');
    } finally {
      savingBoard = false;
      const btn = $('matchLivePanel').querySelector('[data-lm="vault"]');
      if (btn && current && editable(current) && mmCanLib()) {
        btn.disabled = false;
        btn.textContent = '보관함에 담기';
      }
    }
  }
  function zoom() {
    const host = $('matchLivePanel'), on = host.classList.toggle('lm-zoom');
    const b = host.querySelector('[data-lm="zoom"]');
    b.textContent = on ? '축소' : '크게 보기';
    host.scrollTop = 0;
    layout();
    b.focus({preventScroll:true});
    if (!on) b.scrollIntoView({block:'center'});
  }
  // 세로 화면은 우리 골대가 아래로 오도록 경기장만 돌리고, 저장 좌표는 가로 기준을 유지한다.
  function marker(token,c) {
    const home = token.dataset.slot != null, ball = token.dataset.ball != null, target=token.dataset.target!=null;
    const index = +(ball || target ? 0 : home ? token.dataset.slot : token.dataset.opp);
    const points = target ? [L.delivery(c.l).end] : ball ? [c.l.ball] : home ? c.pos.coords : c.pos.opp, t = points[index];
    const pitch = $('livePitch'), rect = $('liveField').getBoundingClientRect();
    const portrait = getComputedStyle(pitch).getPropertyValue('--portrait') === '1';
    const offset = (x,y)=>{
      const dx = t.x + (portrait ? -y : x), b = t.y + (portrait ? x : y);
      const a = !L.halfCourt(c.l) ? dx : c.l.phase.startsWith('defense') ? Math.min(50,dx) : Math.max(50,dx);
      if (ball || target) return {x:Math.min(100,Math.max(0,a)),y:Math.min(100,Math.max(0,b))};
      return L.livePoint(c.l.phase,a,b);
    };
    function paint(p) {
      token.style.setProperty('--x',p.x+'%');
      token.style.setProperty('--y',p.y+'%');
      if (ball || target) {
        const l = c.l, corner = {...l.corner,control:null};
        if (target) corner.target=p;
        $('liveCurve').innerHTML=curve({...l,ball:ball ? p : l.ball,corner});
      }
    }
    function commit(xy) {
      const next = points.slice();
      next[index] = {...t,...xy};
      if (target) c.l.corner={...c.l.corner,aim:'custom',target:xy,control:null};
      else if (ball) {c.l.ball = xy;if (c.l.corner) c.l.corner.control=null;}
      else if (home) c.l.home = next;
      else { c.l.opp = next; c.l.form = ''; }
      save(c);
    }
    return {rect,offset,paint,commit,t};
  }
  document.addEventListener('keydown',e=>{
    if (e.key !== 'Escape' || e.defaultPrevented || !current || $('lmGoalPlayers')?.open) return;
    const panel = $('matchLivePanel');
    if (panel.dataset.open) return setTray();
    if (panel.classList.contains('lm-zoom') && (panel.contains(e.target) || e.target === document.body)) zoom();
  });
  function nudge(e) {
    const token = e.target.closest('.lm-dot'), c = current;
    if (!token || !editable(c) || c.l.status === 'finished') return;
    const delta = { ArrowUp:[0,-2], ArrowDown:[0,2], ArrowLeft:[-2,0], ArrowRight:[2,0] }[e.key];
    if (!delta) return;
    e.preventDefault();
    const mark = marker(token,c);
    mark.commit(mark.offset(...delta));
    const attr = token.dataset.target!=null ? 'target' : token.dataset.ball != null ? 'ball' : token.dataset.slot != null ? 'slot' : 'opp';
    $('livePitch').querySelector(`[data-${attr}="${token.dataset[attr]}"]`).focus({preventScroll:true});
  }
  function drag(e) {
    const token = e.target.closest('.lm-dot'), c = current;
    if (!token || !editable(c) || c.l.status === 'finished') return;
    const ctx = matchBoardBegin(c.m,$('livePitch'),e);
    if (!ctx) return;
    const mark = marker(token,c);
    let xy;
    function finish(ev) {
      if (ev.pointerId !== e.pointerId) return;
      token.onpointermove = token.onpointerup = token.onpointercancel = token.onlostpointercapture = null;
      const ok = xy && ev.type === 'pointerup' && matchBoardCurrent(ctx) && editable(c);
      matchBoardEnd(ctx);
      if (ok) mark.commit(xy);
      else mark.paint(mark.t);
    }
    token.onpointermove = ev => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - e.clientX, dy = ev.clientY - e.clientY;
      if (!xy && Math.hypot(dx,dy) < 4) return;
      xy = mark.offset(100*dx/mark.rect.width,100*dy/mark.rect.height);
      mark.paint(xy);
    };
    token.onpointerup = token.onpointercancel = token.onlostpointercapture = finish;
    try { token.setPointerCapture(e.pointerId); } catch (error) { finish(e); }
  }
  function change(e) {
    const c = current, el = e.target, v = el.value;
    if (!editable(c)) return;
    if (el.id === 'liveSize') {
      c.l.tokenSize = +v;
      if (c.l.status === 'finished') c.m.live.tokenSize = +v;
      else c.m.live = c.l;
      matchQueueSave();
      if (!quick()) render(c.m,true,false,c.readonly,c.l);
      return;
    }
    if (c.l.status === 'finished') return;
    const {l,pos} = c;
    if (el.id === 'liveAim' && Object.hasOwn(L.targets,v)) {
      l.corner={...l.corner,aim:v,target:null,control:null};
      return save(c);
    }
    if (el.id === 'liveBend') {l.corner={...l.corner,bend:+v,control:null};return save(c);}
    if (el.id === 'liveIn' || el.id === 'liveOut') return updatePair();
    if (el.id === 'liveForm' && pos.keys.includes(v)) return setShape(c,v);
    if (el.id === 'liveHomeForm' && pos.ours.includes(v)) {
      l.homeForm = v;
      delete l.home;
    } else if (el.dataset.starter === '0' && !l.changes.length) {
      if (v && !c.byId.has(v)) return;
      const starts = pos.starters.slice(), old = starts.indexOf(v);
      if (v && old > 0) starts[old] = starts[0];
      starts[0] = v;
      commitLineup(c,starts);
    } else if (l.status !== 'ready') return;
    else if (el.id === 'liveAge' && Object.hasOwn(L.ages,v)) { l.age = v; l.minutes = L.ages[v]; }
    else if (el.id === 'liveCount') l.count = +v;
    else if (el.id === 'liveMinutes') {
      if (!Number.isInteger(+v) || +v < 1 || +v > 90) {
        el.value = l.minutes;
        return toast('구간당 시간을 1~90분으로 입력해 주세요.');
      }
      l.minutes = +v;
      c.m.live = l;
      matchQueueSave();
      $('liveTotal').textContent = '총 '+(l.count*l.minutes)+'분';
      return;
    } else return;
    save(c);
  }
  function showLineup(slot) {
    const d = $('liveLineup');
    if (!d) return;
    setTray('options');
    d.open = true;
    d.dataset.slot = slot;
    const el = (slot && d.querySelector('[data-field]:not(:disabled)')) || d.querySelector('select');
    el.focus({preventScroll:true});
    el.scrollIntoView({block:'nearest'});
  }
  function click(e) {
    const b = e.target.closest('button'), c = current;
    if (!b || b.disabled || !c) return;
    const act = b.dataset.lm, host=$('matchLivePanel');
    if (b.dataset.tray) return setTray(host.dataset.open===b.dataset.tray ? '' : b.dataset.tray);
    if (act==='closeTray') return setTray();
    if (act==='native' || act==='draw') {
      studio.toggleTools(act);
      return setTray();
    }
    if (host.dataset.open && !b.closest('.lm-options,.lm-corner,.lm-side')) setTray();
    if (act === 'mode') {fastMode=!quick();return render(c.m,true,false,c.readonly,c.l);}
    if (act === 'vault') return toVault(c,b);
    if (act === 'zoom') return zoom();
    if (act === 'review') return document.querySelector('[data-match-step="review"]').click();
    if (act==='court' && L.setPiece(c.l.phase)) {
      const fullCourt=!c.l.fullCourt;
      if (c.readonly || c.l.status==='finished') return render(c.m,true,false,c.readonly,{...c.l,fullCourt});
      if (editable(c)) {c.l.fullCourt=fullCourt;save(c);}
      return;
    }
    if (b.dataset.phase) {
      const key = b.dataset.phase === 'set' ? c.l.lastSet || 'attackLeft' : b.dataset.phase;
      if (c.readonly || c.l.status === 'finished') {
        const preview = {...c.l,boards:{...c.l.boards}};
        if (L.switchPhase(preview,key,c.pos)) render(c.m,true,false,c.readonly,preview);
      } else if (!editable(c)) toast('경기 자료를 확인한 뒤 다시 시도해 주세요.');
      else if (L.switchPhase(c.l,key,c.pos)) save(c);
      return;
    }
    if (!editable(c)) return toast('경기 자료를 확인한 뒤 다시 시도해 주세요.');
    const {l,m,pos,byId,people} = c;
    if (l.status === 'finished' && act !== 'reopen') return;
    if (L.setPiece(l.phase) && (b.dataset.swing || act==='resetBall')) {
      if (act==='resetBall' || !l.ball) l.ball=L.cornerPoint(l.phase,99,1.5);
      if (b.dataset.swing) l.corner={bend:3,aim:'center',...l.corner,swing:b.dataset.swing,control:null};
      else if (l.corner) l.corner.control=null;
      return save(c);
    }
    const now = Date.now(), ids = people.map(p=>p.id);
    function confirm(text, fn) {
      psConfirm(text,()=>{
        if (editable(c)) fn();
        else toast('경기 자료를 확인한 뒤 다시 시도해 주세요.');
      });
    }
    if (b.dataset.field && !l.changes.length) {
      const id = b.dataset.field, starts = pos.starters.slice(), target = +$('liveLineup').dataset.slot;
      if (!byId.has(id) || starts[0] === id) return;
      const old = starts.indexOf(id);
      const i = old > 0 ? old : target > 0 && !starts[target] ? target : starts.indexOf('',1);
      if (i <= 0) return;
      starts[i] = old > 0 ? '' : id;
      commitLineup(c,starts);
      return save(c);
    }
    if (b.dataset.opp != null) {
      const index = +b.dataset.opp;
      return psForm({title:'상대 등번호',ok:'적용',fields:[
        {key:'number',type:'number',label:'등번호',value:pos.opp[index].num,required:true}
      ],onOk:v=>{
        if (!editable(c)) return toast('경기 자료를 확인한 뒤 다시 시도해 주세요.');
        if (!/^\d{1,3}$/.test(v.number)) return toast('등번호를 확인해 주세요.');
        l.opp = pos.opp.slice();
        l.opp[index] = {...l.opp[index],num:v.number};
        l.form = pos.form;
        save(c);
      }});
    }
    if (b.dataset.slot != null) {
      const i = +b.dataset.slot, out = $('liveOut');
      if (!c.on[i] || !out || !byId.has(c.on[i])) return showLineup(i);
      if (l.cards.some(card => card.out === c.on[i])) return;
      out.value = c.on[i];
      updatePair();
      setTray('changes');
      out.scrollIntoView({block:'nearest'});
      return;
    }
    if (!act) return;
    const [key,index] = act.split('-');
    if (key === 'lineup') return showLineup(0);
    if (key === 'import' && pos.analysis) return setShape(c,'');
    if (key === 'prepare') {
      const out = $('liveOut').value, incoming = $('liveIn').value;
      const card = {id:uid('sub'),out,in:incoming,outName:name(byId.get(out)),inName:name(byId.get(incoming))};
      l.starters = pos.starters.slice();
      if (!L.prepare(l,card,ids)) return toast('출전 선수와 대기 선수를 다시 확인해 주세요.');
    } else if (key === 'cancel') {
      l.cards.splice(+index,1);
    } else if (key === 'go') {
      const card = l.cards[index];
      if (!card || !L.execute(l,card.id,ids,now)) return toast('출전 선수와 대기 선수를 다시 확인해 주세요.');
      const sq = matchReviewSquad(m);
      if (!sq.start.includes(card.in) && !sq.res.includes(card.in)) {
        sq.res.push(card.in);
        m.squad = {...m.squad,...sq};
        matchSquadMirrorLegacy(m);
      }
    } else if (key === 'undoSub') {
      return confirm('마지막 교체를 취소하고 출전 선수를 되돌릴까요?',()=>{
        l.changes.pop();
        l.cards = l.cards.filter(card=>L.valid(l,card,ids));
        save(c);
      });
    } else if (key === 'players') {
      return goalPlayers(m,m.goals[index]);
    } else if (key === 'undoGoal') {
      return confirm('이 득실 기록을 취소할까요?',()=>{
        m.goals.splice(+index,1);
        matchScoreSync(m);
        save(c);
      });
    } else if (key === 'us' || key === 'them') {
      if (!L.active(l)) return;
      const carry = L.carry(m);
      if (!carry) return toast('경기 리뷰에서 기존 점수를 확인해 주세요.');
      const add = () => {
        matchGoals(m).push(...carry.map(g=>({...g,id:uid('gl')})));
        if (!L.goal(m,l,key,now,uid('gl'),pos.opp)) return;
        const g=m.goals[m.goals.length-1];
        matchScoreSync(m);
        save(c);
        goalPlayers(m,g);
      };
      if (carry.length) return confirm('기존 점수는 시간 미상으로 남기고 새 득실 기록을 추가할까요?',add);
      return add();
    } else if (key === 'adjust' && l.status === 'paused') {
      const sec = Math.floor(l.elapsed/1000);
      return psForm({title:'경기 시간 수정',ok:'적용',fields:[
        {key:'min',type:'number',label:'분',value:Math.floor(sec/60),required:true},
        {key:'sec',type:'number',label:'초',value:sec%60,required:true}
      ],onOk:v=>{
        if (!editable(c)) return toast('경기 자료를 확인한 뒤 다시 시도해 주세요.');
        if (!/^\d{1,3}$/.test(v.min) || !/^\d{1,2}$/.test(v.sec) || +v.sec > 59) return toast('분과 초를 확인해 주세요.');
        l.elapsed = (+v.min*60 + +v.sec)*1000;
        save(c);
      }});
    } else if (key === 'end') {
      const last = l.period === l.count;
      return confirm(last ? '경기를 종료하고 최종 점수를 기록할까요?' : L.label(l)+'을 마치고 휴식할까요?',()=>{
        const period=l.period;
        const layout=window.PSMatchPeriodRoster?.capture(l,state=>positions(m,c.fmt,state));
        if (!L.clock(l,'end',now)) return;
        if (layout) l.periodLayouts={...l.periodLayouts,[period]:layout};
        if (last && !matchGoalSum(m).any) {
          if (m.scoreUs === '' || m.scoreUs == null) m.scoreUs = '0';
          if (m.scoreThem === '' || m.scoreThem == null) m.scoreThem = '0';
        }
        save(c);
      });
    } else if (['start','pause','reopen'].includes(key)) {
      if (l.status === 'ready') {
        m.fmt = c.fmt;
        commitLineup(c,pos.starters.slice());
        l.form = pos.form;
        l.opp = pos.opp;
      }
      if (!L.clock(l,key,now)) return;
      m.live = l;
      matchQueueSave();
      renderMatch();
      return;
    } else return;
    save(c);
  }
  return {render,badge,recap,resize,goalPlayers,goalLabel};
})(window.PSMatchLive);
