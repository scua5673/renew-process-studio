/* 실시간 기록 화면. 기존 경기의 권한, 선수단, 포메이션, 저장 경로를 그대로 사용한다. */
window.PSMatchLiveUI = (function (L) {
  'use strict';
  const $ = id => document.getElementById(id);
  const states = {ready:'시작 전', running:'경기 중', paused:'일시 정지', break:'휴식', finished:'경기 종료'};
  const adult = '성인';
  const fmtOf = m => PSMatchFormats.fmtOf(m, matchLoad().matches);
  const name = p => p ? [p.num, p.name].filter(Boolean).join(' ') : '명단 외';
  const shape = key => String(key).split('').join('-');
  const option = (value, text, chosen) => `<option value="${esc(value)}"${value === chosen ? ' selected' : ''}>${esc(text)}</option>`;
  const button = (act,text,cls='',disabled=false) =>
    `<button type="button" class="${cls}" data-lm="${act}"${disabled ? ' disabled' : ''}>${esc(text)}</button>`;
  const score = (m,k) => esc(String(m[k] || 0));
  let timer, current;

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
  function positions(m, fmt, l) {
    const keys = Object.keys(MB2_FORMS).filter(k => MB2_FORMS[k].length === +fmt);
    const ourKey = String(m.formation || '').replace(/[^0-9]/g, '');
    const us = keys.includes(ourKey) ? ourKey : fmt === '8' ? '232' : '4231';
    const their = keys.includes(l.form) ? l.form : fmt === '8' ? '232' : '442';
    const coords = L.layout(us,MB2_FORMS,MB2_SLOTS,false);
    const squad = matchReviewSquad(m);
    let starters = l.starters;
    if (!Array.isArray(starters) || starters.length !== +fmt ||
        (l.status === 'ready' && (starters.filter(Boolean).length !== squad.start.length ||
          squad.start.some(id => !starters.includes(id))))) {
      const placed = matchStartersToSlots(m);
      starters = coords.map((t,i) => placed.formKey === us && placed.picked[i] ? placed.picked[i].id : '');
      const rest = squad.start.filter(id => !starters.includes(id));
      starters = starters.map(id => id || rest.shift() || '');
    }
    const analysis = source(m,+fmt);
    const saved = Array.isArray(l.opp) && l.opp.length === +fmt;
    const opp = saved ? l.opp : (analysis || L.layout(their,MB2_FORMS,MB2_SLOTS,true));
    return {keys, us, coords, starters, opp, analysis, form:saved ? l.form : analysis ? '' : their};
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
  function board(c, open) {
    const {l, fmt, pos, on, people, byId} = c;
    const slots = pos.coords.map((t,i) => {
      const p = byId.get(on[i]);
      return `<button type="button" class="lm-dot home${p ? '' : ' vacant'}" style="left:${t.x}%;top:${t.y}%" data-slot="${i}" aria-label="${esc(t.pos+' · '+(p ? name(p) : '선발 설정'))}">${esc(p ? p.num || p.name.slice(0,2) : t.pos)}${p ? '<span>'+esc(p.name)+'</span>' : ''}</button>`;
    }).join('');
    const opponents = pos.opp.map((t,i) =>
      `<button type="button" class="lm-dot away" style="left:${+t.x}%;top:${+t.y}%" data-opp="${i}" aria-label="상대 ${esc(t.num)}" title="${esc(t.pos)}">${esc(t.num || t.pos)}</button>`).join('');
    const lineup = !l.changes.length && people.length ? `<details id="liveLineup"${open ? ' open' : ''}>
      <summary>선발 설정 <b>${on.filter(Boolean).length} / ${fmt}</b></summary>
      <div class="lm-slots">${pos.coords.map((t,i) =>
        `<label>${esc(t.pos)}<select data-starter="${i}">${option('','선택',on[i])}${people.map(p=>option(p.id,name(p),on[i])).join('')}</select></label>`).join('')}</div>
    </details>` : '';
    return `<section class="lm-box lm-board">
      <div class="lm-head"><h3>전술 보드</h3><label>상대 대형<select id="liveForm">
      ${!pos.form ? option('','직접 배치','') : ''}${pos.keys.map(k=>option(k,shape(k),pos.form)).join('')}</select></label>
      ${pos.analysis ? button('import','상대 분석에서 가져오기') : ''}</div>
      <div id="livePitch" aria-label="실시간 전술 보드">${slots}${opponents}</div>
      <div class="lm-key"><span>우리 팀 · ${shape(pos.us)}</span><span>상대 팀</span><small>상대 선수를 끌어 이동 · 눌러서 등번호 수정</small></div>
      ${lineup}</section>`;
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
    const title = `<div class="lm-head"><h3>교체 카드</h3><small>대기 ${l.cards.length} · 완료 ${l.changes.length}</small></div>`;
    const fields = !people.length ? '<p>선수단에 선수를 등록하면 교체 카드를 준비할 수 있어요.</p>' :
      `<div class="lm-pair"><label class="lm-out">↓ 나가는 선수<select id="liveOut">${option('','선택')}${list(out.map(id=>byId.get(id)))}</select></label>
      <label class="lm-in">↑ 들어가는 선수<select id="liveIn">${option('','선택')}${choices}</select></label></div>
      ${!on.some(Boolean) ? button('lineup','선발 설정','wide') : button('prepare','＋ 교체 준비','wide',true)}`;
    return `<section class="lm-box lm-subs">${title}${fields}${waiting}</section>`;
  }

  function timeline(m,l,edit) {
    const events = [];
    (m.goals || []).forEach((g,i) => {
      if (!g) return;
      const exact = g.live && g.min === g.live.min;
      const heading = g.side === 'them' ? '실점' : '득점';
      events.push({ at:g.live && g.live.at || 0, cls:g.side === 'them' ? 'lm-out' : 'lm-in',
        when:exact ? L.label(l,g.live.period)+' '+L.time(g.live.seconds) : g.min ? g.min+'′' : '시간 미상',
        text:[heading,g.who].filter(Boolean).join(' · '), action:g.live ? 'undoGoal-'+i : '' });
    });
    l.changes.forEach((s,i) => events.push({at:s.at, when:L.label(l,s.period)+' '+L.time(s.seconds),
      text:'교체 · '+s.outName+' → '+s.inName, action:i === l.changes.length-1 ? 'undoSub' : ''}));
    l.shapes.forEach(s => events.push({at:s.at, when:L.label(l,s.period)+' '+L.time(s.seconds),
      text:'상대 대형 · '+(s.form ? shape(s.form) : '상대 분석')}));
    events.sort((a,b)=>b.at-a.at);
    return `<div class="lm-log">${events.length ? events.map(e =>
      `<div class="lm-event"><time>${esc(e.when)}</time><b class="${e.cls || ''}">${esc(e.text)}</b>
      ${edit && e.action ? button(e.action,'취소') : ''}</div>`).join('') : '<p>득실과 교체를 기록하면 여기에 시간순으로 표시돼요.</p>'}</div>`;
  }
  function recap(m) {
    const root = $('matchLiveRecap');
    const log = m && m.live && m.live.status !== 'ready' && matchRole() !== 'player' && matchTab === 'review';
    const open = root.querySelector('details[open]');
    root.hidden = !log;
    root.innerHTML = log ? `<details class="lm-box"${open ? ' open' : ''}><summary>실시간 기록 · ${states[m.live.status]} · ${+m.live.minutes}분 × ${+m.live.count}</summary>${timeline(m,m.live,false)}</details>` : '';
  }
  function render(m, visible, player, readonly) {
    clearInterval(timer);
    const host = $('matchLivePanel');
    const previous = current;
    current = null;
    host.classList.toggle('on', !!m && visible && !player);
    document.querySelector('[data-match-step="review"] > span').textContent = player ? '03' : '04';
    recap(m);
    if (!host.classList.contains('on')) { host.replaceChildren(); return; }
    const fmt = fmtOf(m), l = m.live || L.create(fmt), pos = positions(m,fmt,l);
    const people = tmOurs().filter(p => p.id && String(p.name || '').trim());
    const byId = new Map(people.map(p=>[p.id,p]));
    const done = l.status === 'finished';
    host.classList.toggle('lm-playing', !done && l.status !== 'ready');
    const same = previous && previous.m.id === m.id && previous.owner === scoutStore.owner();
    const open = same && $('liveLineup') && $('liveLineup').open;
    const draft = same && ['liveOut','liveIn'].map(id => $(id) && $(id).value);
    const c = current = {m,l,fmt,pos,people,byId,owner:scoutStore.owner(),on:L.lineup(l,pos.starters)};
    host.innerHTML = `<div class="lm-top">${controls(m,l)}</div>
      <div class="lm-columns">${board(c,open)}<div class="lm-side">
      ${done ? '' : subs(c)}
      <section class="lm-box"><div class="lm-head"><h3>경기 기록</h3><small>${L.label(l)} · ${+l.minutes}분</small></div>
      ${timeline(m,l,!readonly && !done)}</section></div></div>`;
    $('livePitch').prepend(document.querySelector('#obPitch svg.mlb-lines').cloneNode(true));
    if (draft) ['liveOut','liveIn'].forEach((id,i)=>{
      if ($(id) && draft[i] && Array.from($(id).options).some(o=>o.value === draft[i])) $(id).value = draft[i];
    });
    updatePair();
    if (readonly || done) {
      const scope = readonly ? host : host.querySelector('.lm-board');
      scope.querySelectorAll('button,select,input').forEach(el=>{ if(el.dataset.lm !== 'review') el.disabled=true; });
    }
    host.onclick = click;
    host.onchange = change;
    host.onpointerdown = drag;
    host.onkeydown = nudge;
    tick();
    if (l.status === 'running') timer = setInterval(tick, 500);
  }
  function updatePair() {
    const b = $('matchLivePanel').querySelector('[data-lm="prepare"]');
    if (b) b.disabled = !$('liveIn').value || !$('liveOut').value;
  }
  function editable(c) {
    return !!c && current === c && c.owner === scoutStore.owner() && matchGet() === c.m && matchCanEditOne(c.m.id);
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
  function move(c,i,xy) {
    c.l.opp = c.pos.opp.slice();
    c.l.opp[i] = {...c.l.opp[i],...xy};
    c.l.form = '';
    save(c);
  }
  function nudge(e) {
    const i = e.target.dataset.opp, c = current;
    if (i == null || !editable(c) || c.l.status === 'finished') return;
    const delta = { ArrowUp:[0,-2], ArrowDown:[0,2], ArrowLeft:[-2,0], ArrowRight:[2,0] }[e.key];
    if (!delta) return;
    e.preventDefault();
    const t = c.pos.opp[i];
    move(c,i,L.point(t.x+delta[0],t.y+delta[1]));
    $('livePitch').querySelector('[data-opp="'+i+'"]').focus({preventScroll:true});
  }
  function drag(e) {
    const token = e.target.closest('[data-opp]'), c = current;
    if (!token || !editable(c) || c.l.status === 'finished') return;
    const pitch = $('livePitch'), ctx = matchBoardBegin(c.m,pitch,e);
    if (!ctx) return;
    const rect = pitch.getBoundingClientRect(), i = +token.dataset.opp, t = c.pos.opp[i];
    let xy;
    function finish(ev) {
      if (ev.pointerId !== e.pointerId) return;
      token.onpointermove = token.onpointerup = token.onpointercancel = token.onlostpointercapture = null;
      const ok = xy && ev.type === 'pointerup' && matchBoardCurrent(ctx) && editable(c);
      matchBoardEnd(ctx);
      if (ok) move(c,i,xy);
      else { token.style.left = t.x+'%'; token.style.top = t.y+'%'; }
    }
    token.onpointermove = ev => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - e.clientX, dy = ev.clientY - e.clientY;
      if (!xy && Math.hypot(dx,dy) < 3) return;
      xy = L.point(t.x + 100*dx/rect.width,t.y + 100*dy/rect.height);
      token.style.left = xy.x+'%'; token.style.top = xy.y+'%';
    };
    token.onpointerup = token.onpointercancel = token.onlostpointercapture = finish;
    try { token.setPointerCapture(e.pointerId); } catch (error) { finish(e); }
  }
  function change(e) {
    const c = current, el = e.target, v = el.value;
    if (!editable(c) || c.l.status === 'finished') return;
    const {l,m,pos} = c;
    if (el.id === 'liveIn' || el.id === 'liveOut') return updatePair();
    if (el.id === 'liveForm' && pos.keys.includes(v)) return setShape(c,v);
    if (el.dataset.starter != null && !l.changes.length) {
      if (v && !c.byId.has(v)) return;
      const i = +el.dataset.starter, starts = pos.starters.slice(), old = starts.indexOf(v);
      if (v && old >= 0) starts[old] = starts[i];
      starts[i] = v;
      l.starters = starts;
      const sq = matchReviewSquad(m);
      sq.start.forEach(id=>{ if (!starts.includes(id)) sq.res.push(id); });
      m.squad = {...m.squad, start:starts.filter(Boolean),res:sq.res.filter(id=>!starts.includes(id))};
      matchSquadMirrorLegacy(m);
      l.cards = l.cards.filter(card=>L.valid(l,card,c.people.map(p=>p.id)));
    } else if (l.status !== 'ready') return;
    else if (el.id === 'liveAge' && Object.hasOwn(L.ages,v)) { l.age = v; l.minutes = L.ages[v]; }
    else if (el.id === 'liveCount') l.count = +v;
    else if (el.id === 'liveMinutes') {
      if (!Number.isInteger(+v) || +v < 1 || +v > 90) {
        el.value = l.minutes;
        return toast('구간당 시간을 1~90분으로 입력해 주세요.');
      }
      l.minutes = +v;
      m.live = l;
      matchQueueSave();
      $('liveTotal').textContent = '총 '+(l.count*l.minutes)+'분';
      return;
    } else return;
    save(c);
  }
  function showLineup(slot) {
    const d = $('liveLineup');
    if (!d) return;
    d.open = true;
    const el = d.querySelector('[data-starter="'+slot+'"]') || d.querySelector('select');
    el.focus({preventScroll:true});
    el.scrollIntoView({block:'nearest'});
  }
  function click(e) {
    const b = e.target.closest('button'), c = current;
    if (!b || b.disabled || !c) return;
    const act = b.dataset.lm;
    if (act === 'review') return document.querySelector('[data-match-step="review"]').click();
    if (!editable(c)) return toast('경기 자료를 확인한 뒤 다시 시도해 주세요.');
    const {l,m,pos,byId,people} = c;
    if (l.status === 'finished' && act !== 'reopen') return;
    const now = Date.now(), ids = people.map(p=>p.id);
    function confirm(text, fn) {
      psConfirm(text,()=>{
        if (editable(c)) fn();
        else toast('경기 자료를 확인한 뒤 다시 시도해 주세요.');
      });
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
        L.goal(m,l,key,now,uid('gl'));
        matchScoreSync(m);
        save(c);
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
        if (!L.clock(l,'end',now)) return;
        if (last && !matchGoalSum(m).any) {
          if (m.scoreUs === '' || m.scoreUs == null) m.scoreUs = '0';
          if (m.scoreThem === '' || m.scoreThem == null) m.scoreThem = '0';
        }
        save(c);
      });
    } else if (['start','pause','reopen'].includes(key)) {
      if (l.status === 'ready') {
        m.fmt = c.fmt;
        l.starters = pos.starters.slice();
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
  return {render,badge,recap};
})(window.PSMatchLive);
