/* PROCESS STUDIO — 팀 운영 › 경기 › «상대 분석(01)»을 자료실 «상대 분석 양식»과 같은 차례로(3.408).
   사용자 12/5 «프로세스 스튜디오를 활용해서 만들수 있게 · 팀운영에 경기 그것도 업데이트» → 고른 것: 최근 경기 표 · 예상 선발 · 포메이션 · 국면 여덟 · 화면 차례.
   · 차례: 결론 → 장점 · 단점 → 최근 경기 → 예상 선발 · 포메이션 → 키 선수 → 국면 여덟 → 관찰 메모 → 장면(보드). «더 적기» 접힘은 걷는다(칸은 그대로 옮긴다).
   · 국면 여덟 = 예전 다섯 칸(oppAttack · oppDefense · oppAttackTransition · oppDefenseTransition · oppSetPlay — 저장 칸 · 적힌 글 그대로, 이름만 양식 말로)
     + 새 칸 셋(oppAttackFinal · oppDefenseBlock · oppSetPlayDef). «장면 ›»은 같은 국면 보드(다섯)로 간다.
   · 최근 경기 = oppRecent(줄 = 경기, 칸은 탭: 날짜 · 상대 · 결과 · 포메이션 · 메모) · 예상 선발 = oppLineup(줄 = 선수) · oppFormation(글).
     모두 경기 문서(cs_team_matches_v1)의 글자 칸 — 새 저장 키 없음, 옛 판 앱은 모르는 칸을 그대로 둔다.
   · 이 칸들은 «＋ 새 상대 분석» 미팅(match-meet-parts.js oppNotes → board-meet-form.js OPP_TPL 9장)의 장마다 메모 · 상대 선수 이름으로 들어간다.
   scout.html 은 크기 예산 때문에 <script> 한 줄만. matchSetFields · matchGet · matchCanEdit · matchQueueSave 는 function 선언(window 속성). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSMatchOppPlus = api;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  // 국면 여덟 — k 저장 칸 · t 이름 · ph «장면 ›»이 여는 국면 보드 · p 안내 · fresh 새 칸
  var PHASES = [
    { k: 'oppAttack', t: '빌드업', ph: 'atk', p: '상대가 뒤에서 풀어 나올 때 — 형태 · 주로 가는 길' },
    { k: 'oppAttackFinal', t: '전진 · 마무리', ph: 'atk', p: '우리 진영에서 — 누가 어디로 들어오나 · 마무리 방식', fresh: 1 },
    { k: 'oppDefense', t: '압박', ph: 'def', p: '상대가 앞에서 누를 때 — 형태 · 신호 · 비는 곳' },
    { k: 'oppDefenseBlock', t: '블록 · 골문 수비', ph: 'def', p: '상대가 내려섰을 때 — 블록 높이 · 약한 쪽 · 크로스 수비', fresh: 1 },
    { k: 'oppAttackTransition', t: '공격 전환', ph: 'ta', p: '상대가 공을 되찾은 순간 — 누가 어디로 뛰나' },
    { k: 'oppDefenseTransition', t: '수비 전환', ph: 'td', p: '상대가 공을 잃은 순간 — 바로 누르나 · 내려서나' },
    { k: 'oppSetPlay', t: '세트피스 공격', ph: 'set', p: '상대 코너킥 · 프리킥 — 키커 · 주 타깃 · 약속' },
    { k: 'oppSetPlayDef', t: '세트피스 수비', ph: 'set', p: '상대가 지킬 때 — 지역 · 대인 · 비는 곳', fresh: 1 }
  ];
  var RECENT_COLS = [['날짜', '11/30'], ['상대', '상대 팀'], ['결과', '2:1 승'], ['포메이션', '4-4-2'], ['메모', '눈에 띈 것']];
  var RECENT_MIN = 5, RECENT_MAX = 12, XI = 11, XI_MAX = 18;
  var XI_PH = ['1 이름 — GK', '2 이름 — RB', '4 이름 — CB', '5 이름 — CB', '3 이름 — LB', '6 이름 — DM', '8 이름 — CM', '10 이름 — AM', '7 이름 — RW', '9 이름 — ST', '11 이름 — LW'];

  function clean(v) { return String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' '); }
  // 최근 경기 — 글 ↔ 표
  function recentParse(v) {
    var s = String(v || '');
    if (!s.trim()) return [];
    return s.split('\n').map(function (ln) {
      var c = ln.split('\t'), out = [];
      for (var i = 0; i < RECENT_COLS.length; i++) out.push(String(c[i] == null ? '' : c[i]));
      return out;
    });
  }
  function recentJoin(rows) {
    var list = (rows || []).map(function (r) {
      var c = []; for (var i = 0; i < RECENT_COLS.length; i++) c.push(clean(r && r[i]).trim());
      return c;
    });
    while (list.length && !list[list.length - 1].join('')) list.pop();
    return list.map(function (c) { return c.join('\t'); }).join('\n');
  }
  // 미팅 메모 한 줄씩 — «11/30 상대 팀 · 2:1 승 · 4-4-2 · 메모»
  function recentLines(v) {
    return recentParse(v).map(function (c) {
      var head = [c[0], c[1]].map(function (x) { return String(x).trim(); }).filter(Boolean).join(' ');
      return [head, c[2], c[3], c[4]].map(function (x) { return String(x).trim(); }).filter(Boolean).join(' · ');
    }).filter(Boolean);
  }
  // 예상 선발 한 줄 «10 김민준 — AM» → {num, name, pos}
  function lineupParse(v) {
    return String(v || '').split('\n').map(function (ln) {
      var s = String(ln).trim(); if (!s) return null;
      var pos = '', m = s.match(/\s[—–\-·]\s*([A-Za-z]{1,4})\s*$/);
      if (m) { pos = m[1].toUpperCase(); s = s.slice(0, m.index).trim(); }
      var n = s.match(/^(\d{1,3})\s*(?:번\s*)?(.*)$/), num = '', name = s;
      if (n) { num = n[1]; name = String(n[2] || '').trim(); }
      return { num: num, name: name.slice(0, 24), pos: pos };
    });
  }
  function linesJoin(vals) {
    var list = (vals || []).map(function (x) { return clean(x).trim(); });
    while (list.length && !list[list.length - 1]) list.pop();
    return list.join('\n');
  }

  var CSS = '#matchOppPanel #obMore{display:none}'
    + '#matchOppPanel .match-fields.plan-lines{grid-template-columns:112px minmax(0,1fr)}'
    + '.mop-rec{display:grid;gap:6px;margin-bottom:8px}'
    + '.mop-rec-row{display:grid;grid-template-columns:72px minmax(0,1.1fr) 84px 92px minmax(0,1.6fr);gap:6px}'
    + '.mop-rec-row .inp{width:100%;min-width:0;box-sizing:border-box;height:38px}'
    + '.mop-rec-head{font-size:11px;font-weight:800;color:var(--muted)}.mop-rec-head span{padding-left:2px}'
    + '.mop-form{display:flex;align-items:center;gap:8px;margin-bottom:10px}.mop-form span{font-size:12px;font-weight:800;flex:none}.mop-form .inp{flex:1;min-width:0;height:38px;box-sizing:border-box}'
    + '.mop-xi{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-bottom:8px}.mop-xi .inp{width:100%;box-sizing:border-box;min-width:0}'
    + '.mop-hint{font-size:11px;color:var(--muted);margin:2px 0 0;line-height:1.5}'
    + '@media(max-width:700px){#matchOppPanel .match-fields.plan-lines{grid-template-columns:minmax(0,1fr);gap:2px 0}#matchOppPanel .plan-lines label>span{display:flex;align-items:center;justify-content:space-between;margin-top:6px}'
    + '.mop-rec-head{display:none}.mop-rec-row{grid-template-columns:repeat(4,minmax(0,1fr));padding-bottom:6px;border-bottom:1px solid var(--line)}'
    + '.mop-rec-row .inp:nth-child(2){grid-column:span 3}.mop-rec-row .inp:nth-child(3),.mop-rec-row .inp:nth-child(4){grid-column:span 2}.mop-rec-row .inp:nth-child(5){grid-column:1/-1}'
    + '.mop-xi{grid-template-columns:minmax(0,1fr)}}';

  function install(win) {
    if (!win || !win.document || win.__psMatchOppPlus) return null;
    win.__psMatchOppPlus = true;
    var doc = win.document, built = false, diag = { fail: null };
    function el(tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
    function canEdit() { try { return !!win.matchCanEdit(); } catch (e) { diag.fail = e; return false; } }
    function cur() { try { return win.matchGet(); } catch (e) { diag.fail = e; return null; } }
    function put(field, value) {
      var m = cur(); if (!m || !canEdit()) return false;
      m[field] = value; win.matchQueueSave(); return true;
    }
    // 줄 입력(최근 경기 · 예상 선발)은 동기화가 경기 문서를 확인하는 동안(matchCanEdit 거짓) 친 글을 쥐었다가 풀리면 적는다 — 그 사이엔 줄을 다시 그리지 않는다
    var held = {}, heldTimer = 0, heldMid = '';
    function midNow() { var m = cur(); return m ? String(m.id) : ''; }
    function heldRun() {
      heldTimer = 0;
      var keys = Object.keys(held); if (!keys.length) return;
      if (midNow() !== heldMid) { held = {}; return; }   // 다른 경기로 옮겼으면 버린다(남의 경기에 적지 않는다)
      keys.forEach(function (k) { var h = held[k]; if (put(k, h.read())) delete held[k]; else if (++h.n > 240) delete held[k]; });
      if (Object.keys(held).length) heldTimer = win.setTimeout(heldRun, 500);
    }
    function putRows(field, read) {
      if (put(field, read())) { delete held[field]; return; }
      if (!cur()) return;
      heldMid = midNow(); held[field] = { read: read, n: 0 };
      if (!heldTimer) heldTimer = win.setTimeout(heldRun, 500);
    }
    function head(card, n, b, s) {
      var h = card.querySelector('.match-card-head'); if (!h) return;
      var sp = h.querySelector(':scope>span'), hb = h.querySelector('b'), hs = h.querySelector('small');
      if (sp) sp.textContent = n; if (hb && b) hb.textContent = b; if (hs && s) hs.textContent = s;
    }
    function cardOf(node) { return node && node.closest ? node.closest('.match-card') : null; }
    function wireField(inp) {
      inp.addEventListener('input', function () { put(inp.getAttribute('data-match-field'), inp.value); });
    }

    function buildPhases(grid) {
      var box = grid.querySelector('.match-fields.plan-lines'); if (!box) return null;
      var byKey = {};
      [].forEach.call(box.querySelectorAll('label'), function (lb) {
        var t = lb.querySelector('[data-match-field]'); if (t) byKey[t.getAttribute('data-match-field')] = lb;
      });
      PHASES.forEach(function (p) {
        var lb = byKey[p.k], go = '<button type="button" class="plan-scene" data-obph-go="' + p.ph + '" title="아래 보드를 이 국면으로">장면 ›</button>';
        if (!lb) {
          lb = el('label', '', '<span></span><textarea class="inp" rows="1" data-match-field="' + p.k + '"></textarea>');
          wireField(lb.querySelector('textarea'));
        }
        var sp = lb.querySelector('span'), ta = lb.querySelector('textarea');
        if (sp) sp.innerHTML = p.t + go;
        if (ta) ta.placeholder = p.p;
        box.appendChild(lb);   // 양식 차례로 다시 세운다
      });
      return cardOf(box);
    }
    function buildRecent() {
      var c = el('section', 'match-card match-card-wide', '<div class="match-card-head"><span>03</span><div><b>최근 경기</b><small>상대의 최근 경기 — 한 줄에 한 경기 · 결과와 포메이션</small></div></div>'
        + '<div class="mop-rec-row mop-rec-head" aria-hidden="true">' + RECENT_COLS.map(function (x) { return '<span>' + x[0] + '</span>'; }).join('') + '</div>'
        + '<div class="mop-rec" id="mopRecRows"></div><button type="button" class="okp-add" id="mopRecAdd">＋ 경기 추가</button>');
      c.id = 'mopRecent';
      return c;
    }
    function buildLineup() {
      var c = el('section', 'match-card match-card-wide', '<div class="match-card-head"><span>04</span><div><b>예상 선발 · 포메이션</b><small>한 줄에 한 명 — 번호 · 이름 · 포지션 · 골키퍼부터 공격수 차례로</small></div></div>'
        + '<label class="mop-form"><span>포메이션</span><input class="inp" type="text" maxlength="24" data-match-field="oppFormation" placeholder="예) 4-4-2 · 수비 시 4-5-1"></label>'
        + '<div class="mop-xi" id="mopXiRows"></div><button type="button" class="okp-add" id="mopXiAdd">＋ 선수 추가</button>'
        + '<p class="mop-hint">«＋ 새 상대 분석»으로 미팅을 만들면 이 이름이 첫 장의 상대 선수에 들어갑니다.</p>');
      c.id = 'mopLineup';
      wireField(c.querySelector('[data-match-field]'));
      return c;
    }
    function build() {
      if (built) return true;
      var grid = doc.querySelector('#matchOppPanel .match-grid'); if (!grid) return false;
      var more = doc.getElementById('obMore'), ob = doc.getElementById('obCard');
      var concl = cardOf(grid.querySelector('[data-match-field="oppConclusion"]'));
      var sw = cardOf(doc.getElementById('oppStrRows')), kp = cardOf(doc.getElementById('okpRows'));
      var note = cardOf(grid.querySelector('[data-match-field="oppNote"]'));
      if (!concl || !sw || !kp || !note || !ob) return false;
      var phases = buildPhases(grid); if (!phases) return false;
      var rec = buildRecent(), xi = buildLineup();
      [sw, kp, note].forEach(function (c) { c.classList.add('match-card-wide'); });
      [concl, sw, rec, xi, kp, phases, note].forEach(function (c) { grid.insertBefore(c, ob); });
      head(concl, '01', '한 장 요약 — 결론', '');
      head(sw, '02', '장점 · 단점', '');
      head(kp, '05', '키 선수', '');
      head(phases, '06', '국면별 분석', '상대가 하는 것을 한 줄씩 — 여덟 국면 · «장면 ›»은 아래 보드를 그 국면으로');
      head(note, '07', '관찰 메모', '');
      if (more) more.open = false;
      built = true;
      return true;
    }

    // 줄 입력 — 입력 중에는 다시 그리지 않는다(okp 와 같은 규칙)
    function recRows() { return doc.getElementById('mopRecRows'); }
    function recRead(box) {
      return [].map.call(box.querySelectorAll('.mop-rec-row'), function (r) { return [].map.call(r.querySelectorAll('input'), function (i) { return i.value; }); });
    }
    function recRow(box, vals, ro) {
      var r = el('div', 'mop-rec-row');
      RECENT_COLS.forEach(function (c, i) {
        var inp = el('input', 'inp'); inp.type = 'text'; inp.maxLength = i === 4 ? 80 : 24; inp.placeholder = box.children.length ? c[0] : c[1]; inp.setAttribute('aria-label', c[0]);
        inp.value = (vals && vals[i]) || ''; inp.disabled = !!ro;
        inp.addEventListener('input', function () { putRows('oppRecent', function () { return recentJoin(recRead(box)); }); });
        r.appendChild(inp);
      });
      box.appendChild(r); return r;
    }
    function paintRecent(m, ro) {
      var box = recRows(); if (!box) return;
      var add = doc.getElementById('mopRecAdd');
      if (add && !add.__w) {
        add.__w = 1; add.onclick = function () {
          if (!cur() || !canEdit() || box.children.length >= RECENT_MAX) return;
          var r = recRow(box, null, false); r.querySelector('input').focus();
        };
      }
      if (add) add.disabled = !!ro;
      if (box.contains(doc.activeElement) || held.oppRecent) { [].forEach.call(box.querySelectorAll('input'), function (i) { i.disabled = !!ro && !held.oppRecent; }); return; }
      var rows = recentParse(m && m.oppRecent); while (rows.length < RECENT_MIN) rows.push(null);
      box.innerHTML = ''; rows.slice(0, RECENT_MAX).forEach(function (v) { recRow(box, v, ro); });
    }
    function xiRow(box, v, i, ro) {
      var inp = el('input', 'inp okp-row'); inp.type = 'text'; inp.maxLength = 40; inp.placeholder = XI_PH[i] || '번호 이름 — 포지션'; inp.value = v || ''; inp.disabled = !!ro;
      inp.addEventListener('input', function () { putRows('oppLineup', function () { return linesJoin([].map.call(box.querySelectorAll('input'), function (x) { return x.value; })); }); });
      box.appendChild(inp); return inp;
    }
    function paintLineup(m, ro) {
      var box = doc.getElementById('mopXiRows'); if (!box) return;
      var add = doc.getElementById('mopXiAdd');
      if (add && !add.__w) {
        add.__w = 1; add.onclick = function () {
          if (!cur() || !canEdit() || box.children.length >= XI_MAX) return;
          xiRow(box, '', box.children.length, false).focus();
        };
      }
      if (add) add.disabled = !!ro;
      if (box.contains(doc.activeElement) || held.oppLineup) { [].forEach.call(box.querySelectorAll('input'), function (i) { i.disabled = !!ro && !held.oppLineup; }); return; }
      var lines = String((m && m.oppLineup) || '').trim() ? String(m.oppLineup).split('\n') : [];
      while (lines.length < XI) lines.push('');
      box.innerHTML = ''; lines.slice(0, XI_MAX).forEach(function (v, i) { xiRow(box, v, i, ro); });
    }
    function paint(m, ro) { if (!m || !build()) return; paintRecent(m, ro); paintLineup(m, ro); }

    function wrapSet() {
      var f = win.matchSetFields; if (typeof f !== 'function') return false; if (f.__psOppPlus) return true;
      var g = function (m, readonly) {
        try { build(); } catch (e) { diag.fail = e; }
        var r = f.apply(this, arguments);
        try { paint(m, readonly); } catch (e2) { diag.fail = e2; }
        return r;
      };
      g.__psOppPlus = 1; win.matchSetFields = g; return true;
    }
    var css = doc.createElement('style'); css.id = 'ps-match-opp-plus'; css.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(css);
    var tries = 0;
    function hook() {
      var ok = wrapSet(); try { build(); } catch (e) { diag.fail = e; }
      if (!ok && ++tries < 40) { win.setTimeout(hook, 250); return; }
      // 부팅 때 경기 문서를 먼저 읽지 않는다(matchGet → matchLoad 는 일정 병합 · 저장을 한다 — 선수단 · 스카우팅 저장 확인과 겹쳤다).
      // 경기 화면이 이미 그려져 있을 때만(앱이 스스로 읽은 뒤) 다시 그려 새 칸을 채운다.
      try { var ws = doc.getElementById('matchWorkspace'); if (ws && !ws.hidden && built && typeof win.renderMatch === 'function') win.renderMatch(); } catch (e3) { diag.fail = e3; }
    }
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', hook); else hook();
    return { build: build, diag: diag };
  }
  if (typeof window !== 'undefined' && window.document && /\/studio\/scout\.html/.test(String(window.location && window.location.pathname))) install(window);
  return { PHASES: PHASES, RECENT_COLS: RECENT_COLS, recentParse: recentParse, recentJoin: recentJoin, recentLines: recentLines, lineupParse: lineupParse, linesJoin: linesJoin, install: install };
});
