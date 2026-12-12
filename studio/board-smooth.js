/* PROCESS STUDIO — 작전판 부드럽게(3.434, 사용자 12/12 «텍스트 칠때나 보드 움직임이나 페이지 전환될 때 완전 부드럽게»).
   4배 느리게 돌린 크로미움에서 잰 것(합성 팀 · 선수 22명):
   ① 재생 — 장면 사이 그리기(renderInterp)가 매 프레임 운동장 맞춤(applyView: 무대 크기 재기 · 사진 피치 · 워터마크 · 훈련 격자 · 잔디 · 3D 골대)을
      다시 했다(프레임마다 약 9ms · 4배 느린 기기). 그 프레임의 보기(방향 · 범위 · 토큰 크기 · body 상태 · 창 크기)가 바로 앞 프레임과 같으면 건너뛴다.
      재생 밖 · 영상 · GIF 내보내기(__animExport) · 다른 길의 applyView 는 그대로 — 그 사이 한 번이라도 다른 길이 부르면 다음 프레임은 다시 맞춘다.
   ② 워터마크 자리(__psWmPlace — applyView 가 부를 때마다): 글자 위치를 판 경계(__exportVB — 선수 · 그림 층마다 getBBox 로 배치를 강제로 잰다)로 묶는다.
      운동장 경계(BASEVB)로 먼저 놓아 보고, 어느 글자도 그 경계에 닿지 않았으면 결과가 같다(판 경계는 운동장 경계를 늘 품는다) — 그때는 층을 재지 않는다.
      하나라도 닿았으면 예전대로 진짜 판 경계로 다시 놓는다. 페이지 한 번 넘길 때 4~5번 돌던 층 재기가 빠진다.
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
  var diag = { skipped: 0, applied: 0, wmCheap: 0, wmFull: 0, errors: [] };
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
    // ① 재생 프레임의 맞춤 건너뛰기
    var ri = win.renderInterp, av = win.applyView, depth = 0, last = null;
    if (typeof ri !== 'function' || typeof av !== 'function') return true;
    var riw = function () { depth++; try { return ri.apply(this, arguments); } finally { depth--; } };
    riw.__psSmooth = 1; win.renderInterp = riw;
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
  return { early: early, install: install, viewKey: viewKey, touches: touches, diag: diag };
});
