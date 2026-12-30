/* PROCESS STUDIO — 작전판 부드럽게(3.434, 사용자 12/12 «텍스트 칠때나 보드 움직임이나 페이지 전환될 때 완전 부드럽게»).
   4배 느리게 돌린 크로미움에서 잰 것(합성 팀 · 선수 22명):
   ① 재생 — 장면 사이 그리기(renderInterp)가 매 프레임 운동장 맞춤(applyView: 무대 크기 재기 · 사진 피치 · 워터마크 · 훈련 격자 · 잔디 · 3D 골대)을
      다시 했다(프레임마다 약 9ms · 4배 느린 기기). 그 프레임의 보기(방향 · 범위 · 토큰 크기 · body 상태 · 창 크기)가 바로 앞 프레임과 같으면 건너뛴다.
      재생 밖 · 영상 · GIF 내보내기(__animExport) · 다른 길의 applyView 는 그대로 — 그 사이 한 번이라도 다른 길이 부르면 다음 프레임은 다시 맞춘다.
   ② 워터마크 자리(__psWmPlace — applyView 가 부를 때마다): 글자 위치를 판 경계(__exportVB — 선수 · 그림 층마다 getBBox 로 배치를 강제로 잰다)로 묶는다.
      운동장 경계(BASEVB)로 먼저 놓아 보고, 어느 글자도 그 경계에 닿지 않았으면 결과가 같다(판 경계는 운동장 경계를 늘 품는다) — 그때는 층을 재지 않는다.
      하나라도 닿았으면 예전대로 진짜 판 경계로 다시 놓는다. 페이지 한 번 넘길 때 4~5번 돌던 층 재기가 빠진다.
   3.435(사용자 «남은 끊김도 전부») — 같은 방법으로 셋 더:
   ③ 페이지 전환의 무대 아래 여백 — psSelBarLayout · _animFitPad 가 쓴 값을 본문 2.607 감시자가 곧바로 되돌려 맞춤이 두 번씩 돌았다 → 감시자가 쓸 값을 처음부터.
   ④ 선수를 그릴 때마다 묻던 «장면 줄이 보이나»(_animLive — 문서 스타일 강제 계산)를 깜박임 · 강조가 없으면 묻지 않는다.
   ⑤ 재생 프레임 — 평면에서 같은 선수 · 같은 겉모습이면 토큰을 새로 만들지 않고 자리(transform)만 옮긴다(공은 늘 새로). 멈추면 0.25초 뒤 한 번 온전히.
   ⑥ 같은 동기 차례 안에서 바로 앞과 똑같은 판을 또 그리라 하면(페이지 넘기기 — loadSnap 뒤 페이지 묶음이 다시) 토큰 만들기만 건너뛴다.
   ⑦ 재생 중 장면이 바뀔 때 장면 칩 스크롤은 다음 프레임 첫머리로(그 프레임 한가운데의 강제 배치를 뺀다).
   저장하는 것 없음. board.html 은 <script> 한 줄(board-flat-turf.js 앞 — 워터마크 감싸기가 잔디 · 격자 감싸기보다 안쪽이어야 한다).
   실패는 PSBoardSmooth.diag 에. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) {
    root.PSBoardSmooth = api;
    api.early(root);
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', function () { api.install(root); });
    else api.install(root);
  }
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  var diag = { skipped: 0, applied: 0, wmCheap: 0, wmFull: 0, padSub: 0, padBack: 0, fitPad: 0, decorSkip: 0, fast: 0, full: 0, settle: 0, repeat: 0, scrollLater: 0, errors: [] };
  function note(e) { if (diag.errors.length < 8) diag.errors.push(String(e && e.message || e)); }
  // 작전판 본문의 let 전역은 window 속성이 아니다 — 이름으로 읽는다(같은 창의 스크립트끼리는 보인다)
  function baseVB() { return typeof BASEVB !== 'undefined' ? BASEVB : null; }   /* global BASEVB */
  function playing() { return typeof animPlaying !== 'undefined' && animPlaying === true; }   /* global animPlaying */
  function boardState() { return typeof state !== 'undefined' ? state : null; }   /* global state */

  // 재생 중 한 프레임의 «보기» — renderInterp 가 바꾸는 칸 + 맞춤이 읽는 바깥 것(body 상태 · 창 크기 · 커뮤니티 보기 방향)
  function viewKey(state, body, win) {
    if (!state) return null;
    var img = typeof state.pitchImg === 'string' ? state.pitchImg.length + ':' + state.pitchImg.slice(0, 48) : '';
    return [state.orientation, state.area, state.pitchView, state.pvSide, state.spFlip ? 1 : 0, state.tokenScale, state.pitchN || 1, state.fieldMode || '', img,
      body ? body.className : '', win ? win.innerWidth + 'x' + win.innerHeight : '', (win && win.__commWantOrient) || ''].join('|');
  }

  // 워터마크 글자가 vb 의 묶음 경계에 닿았나(board.html appendBoardExportWatermarks 의 clamp 와 같은 수 — 화면 배치는 wk 1 · 글자 9)
  function touches(svg, vb) {
    var g = svg && svg.querySelector && svg.querySelector('#boardWatermarks');
    if (!g) return false;
    var ts = g.querySelectorAll('text'), lo = [vb[0] + 2, vb[1] + 9], hi = [vb[0] + vb[2] - 2, vb[1] + vb[3] - 2], E = 1e-6;
    for (var i = 0; i < ts.length; i++) {
      var x = +ts[i].getAttribute('x'), y = +ts[i].getAttribute('y');
      if (!isFinite(x) || !isFinite(y)) return true;
      if (x <= lo[0] + E || x >= hi[0] - E || y <= lo[1] + E || y >= hi[1] - E) return true;
    }
    return false;
  }

  // 본문보다 먼저(읽히자마자): 워터마크 자리 함수를 안쪽에서 감싼다 — 잔디 · 격자 모듈은 DOMContentLoaded 에 이것을 다시 감싼다
  var cheapVB = null;
  function early(win) {
    if (!win || win.__psSmoothEarly) return false;
    win.__psSmoothEarly = true;
    var orig = win.__psWmPlace;
    if (typeof orig !== 'function') return false;
    var wm = function () {
      var base = baseVB();
      if (win.__psExportFit || !base || base.length !== 4 || !base.every(isFinite)) { diag.wmFull++; return orig.apply(this, arguments); }
      var r;
      cheapVB = base.slice();
      try { r = orig.apply(this, arguments); } finally { cheapVB = null; }
      var svg = win.document.getElementById('board');
      if (touches(svg, base)) { diag.wmFull++; return orig.apply(this, arguments); }
      diag.wmCheap++;
      return r;
    };
    wm.__psSmooth = 1;
    win.__psWmPlace = wm;
    return true;
  }

  function install(win) {
    if (!win || !win.document || win.__psSmooth) return false;
    win.__psSmooth = true;
    // ② 워터마크가 부르는 동안만 운동장 경계 — 다른 곳(내보내기 · 썸네일)은 언제나 진짜 판 경계
    var ev = win.__exportVB;
    if (typeof ev === 'function' && !ev.__psSmooth) {
      var vbw = function () { if (cheapVB) return cheapVB.slice(); return ev.apply(this, arguments); };
      vbw.__psSmooth = 1; win.__exportVB = vbw;
    }
    // ③ 무대 아래 여백 · ④ 깜박임 장식
    try { installPad(win); } catch (e) { note(e); }
    var bd = win._blinkDecor;
    if (typeof bd === 'function' && !bd.__psSmooth) {
      var bdw = function () {
        try { if (!playing() && decorIdle(activeFrame(), layer())) { diag.decorSkip++; return undefined; } } catch (e) { note(e); }
        return bd.apply(this, arguments);
      };
      bdw.__psSmooth = 1; win._blinkDecor = bdw;
    }
    // ⑦ 재생 중 장면이 바뀔 때 장면 칩 스크롤(scrollIntoView)은 다음 프레임 첫머리로 — 선수를 막 옮긴 프레임 한가운데서 배치를 강제로 재지 않게
    var hf = win.highlightFrame;
    if (typeof hf === 'function' && !hf.__psSmooth) {
      var hfw = function (i) {
        var el = null;
        try { if (playing() && typeof win.requestAnimationFrame === 'function') { var box = win.document.getElementById('animFrames'); el = (box && box.children[i]) || null; } } catch (e) { note(e); el = null; }
        if (!el || typeof el.scrollIntoView !== 'function') return hf.apply(this, arguments);
        var own = Object.prototype.hasOwnProperty.call(el, 'scrollIntoView'), sv = el.scrollIntoView;
        el.scrollIntoView = function () { var a = arguments; diag.scrollLater++; win.requestAnimationFrame(function () { try { sv.apply(el, a); } catch (e) { note(e); } }); };
        try { return hf.apply(this, arguments); } finally { if (own) el.scrollIntoView = sv; else delete el.scrollIntoView; }
      };
      hfw.__psSmooth = 1; win.highlightFrame = hfw;
    }
    // ① 재생 프레임의 맞춤 건너뛰기
    var ri = win.renderInterp, av = win.applyView, depth = 0, last = null;
    if (typeof ri !== 'function' || typeof av !== 'function') return true;
    var riw = function () { depth++; try { return ri.apply(this, arguments); } finally { depth--; } };
    riw.__psSmooth = 1; win.renderInterp = riw;
    // ⑤ 재생 중 선수 토큰 — 자리만 옮기기
    var rt = win.renderTokens, cache = null, settleT = 0, fresh = null, freshQ = 0;
    function settleLater() {
      if (settleT) win.clearTimeout(settleT);
      settleT = win.setTimeout(function () {
        settleT = 0;
        if (!cache || !cache.dirty || depth) return;
        var tl = layer(), stale = !!tl && cache.els.every(function (g, i) { return tl.childNodes[i] === g; });
        cache = null;
        if (!stale) return;
        diag.settle++;
        try { win.renderTokens(); } catch (e) { note(e); }
      }, 250);
    }
    if (typeof rt === 'function' && !rt.__psSmooth) {
      var rtw = function () {
        var cand = false;
        try { cand = depth > 0 && playing() && !win.__animExport && !win.document.body.classList.contains('bc-tilt3d') && typeof win.makeToken === 'function' && typeof win.tokenTransform === 'function' && typeof win.tokenItems === 'function'; } catch (e) { note(e); cand = false; }
        if (!cand) {
          cache = null;
          var three = false;
          try { three = win.document.body.classList.contains('bc-tilt3d') || !!win.__animExport || !!win.__psThumbCapturing; } catch (e) { note(e); three = true; }
          if (fresh && !three) {
            var same = false, tl0 = layer();
            try { same = sameFresh(win, fresh, tl0); } catch (e) { note(e); same = false; }
            if (same) {
              try { win._tokHitPx = 0; call(win, 'ensureTeamPatterns'); call(win, 'renderVision'); postBody(win, tl0); call(win, '_blinkDecor'); call(win, '__syncTagSizeSeg'); diag.repeat++; return undefined; } catch (e) { note(e); }
            }
          }
          var r0 = rt.apply(this, arguments);
          if (three) { fresh = null; return r0; }
          try { fresh = freshOf(win, layer()); } catch (e) { note(e); fresh = null; }
          if (fresh && !freshQ) { freshQ = 1; (win.queueMicrotask || function (f) { win.Promise.resolve().then(f); })(function () { freshQ = 0; fresh = null; }); }
          return r0;
        }
        fresh = null;
        var tl = layer(), plan = null;
        try { plan = planFast(win, cache, tl); } catch (e) { note(e); plan = null; }
        if (plan && plan.ok) {
          try { fastBody(win, plan, cache, tl); diag.fast++; settleLater(); return undefined; } catch (e) { note(e); cache = null; }
        }
        var r = rt.apply(this, arguments);
        diag.full++;
        try { cache = snapshot(plan, layer()); } catch (e) { note(e); cache = null; }
        return r;
      };
      rtw.__psSmooth = 1; win.renderTokens = rtw;
    }
    var avw = function () {
      var k = null;
      try { if (depth && playing() && !win.__animExport) k = viewKey(boardState(), win.document.body, win); } catch (e) { note(e); k = null; }
      if (k !== null && k === last) { diag.skipped++; return undefined; }
      last = null;
      var r = av.apply(this, arguments);
      last = k; diag.applied++;
      return r;
    };
    avw.__psSmooth = 1; win.applyView = avw;
    return true;
  }

  // ─── 3.435 ③ 무대 아래 여백(페이지 전환 · 장면 목록) ───────────────────────────────────────────
  // 데스크톱의 무대 아래 여백은 본문 2.607 감시자(board.html «fix»)가 늘 «도크가 먹는 만큼 + 12»로 되돌린다. psSelBarLayout · _animFitPad 가
  // 다른 값을 쓰면 운동장 맞춤(applyView)이 한 번 더 돌고(그 값으로) 감시자가 또 한 번(되돌린 값으로) — 페이지 한 번 넘길 때 두 번씩 헛돈다.
  // 감시자가 결국 쓸 값을 처음부터 쓴다. 감시자가 그 순간 손대지 않을 화면(폰 도크 · 폰 저장 띠 · 폰 선택 메뉴 · 숨은 판)이면 원래 값 그대로.
  function fixWant(win) {
    var doc = win.document, body = doc.body, st = doc.getElementById('boardStage');
    if (!st || !body) return null;
    if (win.__psSelectionMenu && win.__psSelectionMenu.mobileOpen && win.__psSelectionMenu.mobileOpen()) return null;
    if (body.classList.contains('ps-dock')) return null;
    if (body.classList.contains('ps-savebar') && win.matchMedia && win.matchMedia('(max-width:639px)').matches) return null;
    var sr = st.getBoundingClientRect(); if (!(sr.width > 0 && sr.height > 0)) return null;
    var below = 0, fb = doc.getElementById('ps-command-dock') || doc.getElementById('floatBar');
    if (fb && win.getComputedStyle(fb).display !== 'none') { var fr = fb.getBoundingClientRect(); if (fr.width > 0 && fr.height > 0) below = Math.max(0, Math.round(sr.bottom - fr.top)); }
    var kb = doc.getElementById('ksBot');
    if (kb && win.getComputedStyle(kb).display !== 'none') { var kr = kb.getBoundingClientRect(); if (kr.width > 0 && kr.height > 0) below = Math.max(below, Math.round(sr.bottom - kr.top)); }
    return (below + 12) + 'px';
  }
  function installPad(win) {
    var doc = win.document, st = doc.getElementById('boardStage');
    if (!st || !st.style || st.__psSmoothPad) return;
    var cs = st.style, sp = cs.setProperty, sub = 0;
    function want() { try { return fixWant(win); } catch (e) { note(e); return null; } }
    function view() { try { if (typeof win.applyView === 'function') win.applyView(); } catch (e) { note(e); } }
    // 감시자보다 뒤에(같은 마이크로태스크 줄) 한 번 더 본다 — 그 사이 조건이 바뀌어 감시자가 건너뛰면 원래 값으로, 다른 값을 원하면 그 값으로
    function settle(intended) {
      var q = win.queueMicrotask || function (f) { win.Promise.resolve().then(f); };
      q(function () {
        try {
          var w = want(), cur = cs.getPropertyValue('padding-bottom');
          if (w === null) { if (cur !== intended) { if (intended) sp.call(cs, 'padding-bottom', intended, 'important'); else cs.removeProperty('padding-bottom'); diag.padBack++; view(); } }
          else {
            if (cur !== w) { sp.call(cs, 'padding-bottom', w, 'important'); view(); }
            // 감시자가 돌았다면 했을 일(선택 띠의 인라인 자리 지우기) — 여백이 그대로라 감시자가 깨지 않았을 수 있다
            var c = doc.querySelector('.sel-ctl');
            if (c && (c.style.top || c.style.bottom || c.style.maxHeight)) { c.style.top = ''; c.style.bottom = ''; c.style.maxHeight = ''; }
          }
        } catch (e) { note(e); }
      });
    }
    var setp = function (name, value, prio) {
      if (sub && name === 'padding-bottom') {
        var w = want();
        if (w !== null && String(value) !== w) { diag.padSub++; settle(String(value)); return sp.call(cs, name, w, 'important'); }
      }
      return sp.apply(cs, arguments);
    };
    setp.__psSmooth = 1; cs.setProperty = setp; st.__psSmoothPad = 1;
    var sl = win.psSelBarLayout;
    if (typeof sl === 'function' && !sl.__psSmooth) {
      var slw = function () { sub++; try { return sl.apply(this, arguments); } finally { sub--; } };
      slw.__psSmooth = 1; win.psSelBarLayout = slw;
    }
    var fp = win._animFitPad;
    if (typeof fp === 'function' && !fp.__psSmooth) {
      var fpw = function () {
        var w = null;
        try { if (!doc.body.classList.contains('comm-viewing')) w = want(); } catch (e) { note(e); w = null; }
        if (w === null) return fp.apply(this, arguments);
        // 원래: 여백을 지운다(감시자가 곧 w 로 되돌린다) → 맞춤. 지우지 않고 w 를 쓴 뒤 맞춤 한 번.
        diag.fitPad++;
        if (cs.getPropertyValue('padding-bottom') !== w) sp.call(cs, 'padding-bottom', w, 'important');
        settle('');
        try { if (typeof win.fitBoardAspect === 'function') win.fitBoardAspect(); } catch (e) { note(e); }
        return undefined;
      };
      fpw.__psSmooth = 1; win._animFitPad = fpw; if (win.__animFitPad === fp) win.__animFitPad = fpw;
    }
  }

  // ─── 3.435 ④ 장면 깜박임 · 강조 장식 ─────────────────────────────────────────────────────────
  // _blinkDecor 는 선수를 다시 그릴 때마다 «장면 줄이 보이나»(_animLive — 막 다시 만든 토큰 위에서 문서 스타일을 그 자리에서 계산)를 묻는다.
  // 지금 장면에 깜박임 · 강조가 없고 판에 남은 장식도 없으면 할 일이 없다 — 묻지 않는다(결과는 같다).
  function decorIdle(fr, tl) {
    if (fr) {
      if (fr.blink && !(Array.isArray(fr.blink) && fr.blink.length === 0)) return false;
      if (fr.hl && !(Array.isArray(fr.hl) && fr.hl.length === 0)) return false;
    }
    if (!tl || typeof tl.querySelector !== 'function') return false;
    return !tl.querySelector('.tok-blink,.tok-hl-halo');
  }
  function activeFrame() {
    if (typeof anim === 'undefined' || !anim || !Array.isArray(anim.frames)) return null;   /* global anim */
    if (typeof animActive === 'undefined' || !(animActive >= 0)) return null;   /* global animActive */
    return anim.frames[animActive] || null;
  }
  function layer() { return typeof tokenLayer !== 'undefined' ? tokenLayer : null; }   /* global tokenLayer */

  // ─── 3.435 ⑤ 재생 중 선수 토큰 ──────────────────────────────────────────────────────────────
  // 재생 프레임마다 renderTokens 가 선수 22명을 통째로 지우고 새로 만든다(4배 느린 기기에서 프레임마다 스타일 · 배치 · 그리기의 대부분).
  // 평면(2D) 재생에서 바로 앞 프레임과 같은 토큰 · 같은 차례 · 같은 겉모습(자리 x · y 말고 모든 칸 + 판 설정)이면 자리(transform)만 옮긴다.
  // 공은 구르기 · 공중볼 그림이 프레임마다 바뀌므로 늘 새로 만든다. 다른 처리(시야 · 선택 링 · 분석 · 대기 줄 · 저장)는 원래 차례 그대로 부른다.
  // 3D · 영상 · GIF 내보내기 · 재생 밖은 원래 길. 멈추면(다음 프레임이 0.25초 안 오면) 한 번 온전히 다시 그린다(토큰 누름이 지금 칸을 잡게).
  function itemKey(o) {
    return JSON.stringify(o, function (k, v) { if (this === o && (k === 'x' || k === 'y')) return undefined; return v; });
  }
  function stateKey(st) {
    return JSON.stringify(st, function (k, v) {
      if (this === st && (k === 'players' || k === 'equipment' || k === 'ball' || k === 'drawings')) return undefined;
      if (typeof v === 'string' && v.length > 256) return v.length + ':' + v.slice(0, 64) + v.slice(-32);
      return v;
    });
  }
  function globalKey(win, st) {
    var d = win.document, sh = typeof tokShape !== 'undefined' ? tokShape : '';   /* global tokShape */
    var look = ''; try { look = typeof win.lookNow === 'function' ? JSON.stringify(win.lookNow()) : ''; } catch (e) { note(e); look = '?' + Math.random(); }
    var ball = typeof curBallStyle !== 'undefined' ? curBallStyle : '';   /* global curBallStyle */
    return [stateKey(st), look, sh, ball, win.PSBoardMotion?.runners?.active, d.body ? d.body.className : '', d.documentElement.getAttribute('data-pitch') || '', win.__nameStyle, win.__namePos, win.__nameSize,
      win.__nameFF, win.__nameFont, win.__tagSize, win.__tagName ? 1 : 0, win.__chip3d, typeof win.__flatK === 'function' ? 1 : 0, win.innerWidth + 'x' + win.innerHeight, win.__commWantOrient || ''].join('\u0001');
  }
  function isBall(o) { return !!o && o.team === 'ball'; }
  function sortedItems(win) {
    var far = typeof win._tokFarKey === 'function' ? win._tokFarKey() : null;
    if (far) return null;   // 3D 사람 모양 — 자리가 차례를 바꾼다
    var it = win.tokenItems();
    it.sort(function (a, b) { var az = Number.isFinite(+a.o.z) ? +a.o.z : 1e9, bz = Number.isFinite(+b.o.z) ? +b.o.z : 1e9; return az - bz; });
    return it;
  }
  function planFast(win, cache, tl) {
    if (typeof win.applyLookAt === 'function') win.applyLookAt();
    var items = sortedItems(win); if (!items) return null;
    var st = boardState(); if (!st) return null;
    var plan = { items: items, ids: items.map(function (it) { return String(it.o.id); }), keys: items.map(function (it) { return isBall(it.o) ? '' : itemKey(it.o) + '\u0001' + it.kind; }), gkey: globalKey(win, st), ok: false };
    if (!cache || !tl || cache.gkey !== plan.gkey || cache.ids.length !== items.length || tl.childNodes.length !== items.length) return plan;
    for (var i = 0; i < items.length; i++) {
      if (cache.ids[i] !== plan.ids[i] || tl.childNodes[i] !== cache.els[i] || cache.keys[i] !== plan.keys[i]) return plan;
    }
    plan.ok = true;
    return plan;
  }
  function snapshot(plan, tl) {
    if (!plan || !tl || tl.childNodes.length !== plan.items.length) return null;
    var els = [];
    for (var i = 0; i < plan.items.length; i++) {
      var g = tl.childNodes[i];
      if (!g || !g.getAttribute || g.getAttribute('data-id') !== plan.ids[i]) return null;
      els.push(g);
    }
    return { gkey: plan.gkey, ids: plan.ids, keys: plan.keys, els: els, dirty: false };
  }
  function call(win, name) { var f = win[name]; if (typeof f === 'function') { try { f(); } catch (e) { note(e); } } }
  // board.html renderTokens 의 «지우고 새로 만드는» 두 줄 뒤 차례 그대로 — tests/board-smooth-3435 가 본문 차례를 지킨다
  function postBody(win, tl) {
    call(win, '_setSelRings');
    call(win, 'renderAnalysis');
    try {
      if (typeof rosterOpen !== 'undefined' && rosterOpen) {   /* global rosterOpen */
        var ae = win.document.activeElement;
        if (!(ae && ae.classList && (ae.classList.contains('rs-name') || ae.classList.contains('rs-num')))) call(win, 'renderRoster');
      }
    } catch (e) { note(e); }
    call(win, 'updateEmptyHint');
    call(win, '_tokHitLater');
    var par = tl.parentNode;
    if (par && !(par.lastChild === tl && !par.querySelector('#rotHandle'))) { par.appendChild(tl); call(win, '_rotHandleOnTop'); }
    call(win, 'updateMotionPaths');
    call(win, 'boardSaveLive');
    try { if (win.__tvOn && win.__tvOn()) win.__tvCam(false); } catch (e) { note(e); }
  }
  function fastBody(win, plan, cache, tl) {
    win._tokHitPx = 0;
    call(win, 'ensureTeamPatterns');
    call(win, 'renderVision');
    for (var i = 0; i < plan.items.length; i++) {
      var it = plan.items[i], g = cache.els[i];
      if (isBall(it.o)) { var ng = win.makeToken(it.o, it.kind); tl.replaceChild(ng, g); cache.els[i] = ng; continue; }
      var tf = win.tokenTransform(it.o);
      if (g.getAttribute('transform') !== tf) g.setAttribute('transform', tf);
      if (it.kind === 'player' && win.PSBoardMotion?.runners?.active) win.PSBoardMotion.runners.token(g, it.o, it.kind);
    }
    postBody(win, tl);
    cache.dirty = true;
  }

  // ─── 3.435 ⑥ 한 차례 안에서 같은 판을 두 번 그리기 ────────────────────────────────────────────
  // 페이지를 넘기면 loadSnap 이 선수를 다 그린 바로 뒤에 페이지 묶음이 또 renderTokens 를 부른다(같은 판 · 같은 선수 · 같은 자리).
  // 같은 동기 차례(마이크로태스크 전)에 바로 앞 그림과 선수 객체 · 모든 칸(자리 포함) · 판 설정 · 토큰 줄이 그대로면
  // 다시 만들지 않고 나머지(시야 · 링 · 분석 · 저장 …)만 원래 차례로 부른다. 3D · 내보내기는 원래 길.
  function fullKey(o) { return JSON.stringify(o); }
  function freshOf(win, tl) {
    var items = sortedItems(win), st = boardState();
    if (!items || !st || !tl || tl.childNodes.length !== items.length) return null;
    var els = [];
    for (var i = 0; i < items.length; i++) { var g = tl.childNodes[i]; if (!g || !g.getAttribute || g.getAttribute('data-id') !== String(items[i].o.id)) return null; els.push(g); }
    return { objs: items.map(function (it) { return it.o; }), kinds: items.map(function (it) { return it.kind; }), keys: items.map(function (it) { return fullKey(it.o); }), gkey: globalKey(win, st), els: els };
  }
  function sameFresh(win, fresh, tl) {
    if (!fresh || !tl) return false;
    if (typeof win.applyLookAt === 'function') win.applyLookAt();
    var items = sortedItems(win), st = boardState();
    if (!items || !st || items.length !== fresh.objs.length || tl.childNodes.length !== items.length) return false;
    for (var i = 0; i < items.length; i++) {
      if (items[i].o !== fresh.objs[i] || items[i].kind !== fresh.kinds[i] || tl.childNodes[i] !== fresh.els[i] || fullKey(items[i].o) !== fresh.keys[i]) return false;
    }
    return globalKey(win, st) === fresh.gkey;
  }

  return { early: early, install: install, viewKey: viewKey, touches: touches, fixWant: fixWant, decorIdle: decorIdle, itemKey: itemKey, stateKey: stateKey, planFast: planFast, snapshot: snapshot, diag: diag };
});
