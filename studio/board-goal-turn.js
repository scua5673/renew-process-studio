/* PROCESS STUDIO — 3.399 골대 · 미니골은 «돌려 세운 보기»에서 운동장과 같이 돈다.
   폰의 커뮤니티 뷰어 · 보관함 보기는 가로로 만든 판을 세로로 돌려 보인다(그리는 방향만 — 저장본 그대로).
   선수 · 콘 · 공은 그때 글자가 바로 서게 반대로 돌려 세우는데(tokenTransform 의 바로 세우기), 골대까지 그렇게 세우면
   운동장만 90° 돌고 골대는 제자리 방향이라 골문이 옆을 본다(사용자 12/3 «모바일로 볼 때 카드 들어가면 골대가 이상해져»).
   규칙: 판을 만든 방향(스냅의 orientation · spFlip)과 지금 그리는 방향이 다를 때만, 방향 장비의 바로 세우기를 «만든 방향의 것»으로.
   같은 방향으로 볼 때 · 편집 화면은 글자 그대로(저장하는 것 없음). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) { root.PSGoalTurn = api; api.install(root); }
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  var TURN = /^(goal|goalH|goalV|minigoal|minigoalV)$/;   // 허들 · 사다리는 옆에서 본 그림이라 세워 둔다
  function up(o, f) { return o === 'v' ? (f ? -90 : 90) : 0; }
  // 스냅을 만든 방향 — 보관함 폰 보기는 세운 사본에 원래 방향(__ao)을 적어 넘긴다
  function authored(s) {
    if (!s || typeof s !== 'object') return null;
    if (Array.isArray(s.__ao)) return { o: s.__ao[0] === 'v' ? 'v' : 'h', f: !!s.__ao[1] };
    return { o: s.orientation === 'v' ? 'v' : 'h', f: !!s.spFlip };
  }
  // 본문이 만든 transform 글에서 바로 세우기 각만 바꾼다(자리 · 장비 회전 · 배율은 그대로)
  function retarget(text, cur, want) {
    if (cur === want || typeof text !== 'string') return text;
    var m = /^(translate\([^)]*\))( rotate\((-?90)\))?([\s\S]*)$/.exec(text);
    if (!m) return text;
    if (cur !== 0 && (!m[2] || +m[3] !== cur)) return text;   // 다른 길(공식 훈련 골문 등)이 만든 글은 그대로
    return m[1] + (want ? ' rotate(' + want + ')' : '') + (cur !== 0 ? m[4] : (m[2] || '') + m[4]);
  }
  function install(win) {
    if (!win || !win.document || win.__psGoalTurn) return;
    var st = win.__psGoalTurn = { auth: null, ao: false, fail: null };
    // 돌려 세운 보기일 때만 — 편집 화면에서 방향 단추로 돌린 판은 예전 그대로
    function forced() { return st.ao || !!(win.__commWantOrient && win.document.body && win.document.body.classList.contains('comm-viewing')); }
    function note(s) { var a = authored(s); if (a) { st.auth = a; st.ao = Array.isArray(s.__ao); } }
    function now() { try { return typeof state !== 'undefined' && state ? up(state.orientation, state.spFlip) : 0; } catch (e) { st.fail = e; return 0; } }
    function boot() {
      var ls = win.loadSnap, ri = win.renderInterp, tt = win.tokenTransform;
      if (typeof tt !== 'function') return;
      if (typeof ls === 'function') win.loadSnap = function (s) { note(s); return ls.apply(this, arguments); };
      if (typeof ri === 'function') win.renderInterp = function (a) { note(a); return ri.apply(this, arguments); };
      win.tokenTransform = function (p) {
        var text = tt.apply(this, arguments);
        if (!st.auth || !p || !TURN.test(p.team) || !forced()) return text;
        // goalTransform already places the mouth in world coordinates. Its
        // 90 degrees is the goal's own rotation, not the shirt correction.
        if (p.anchor === 'mouth' && +p.mouthWidth > 0) return text;
        return retarget(text, now(), up(st.auth.o, st.auth.f));
      };
    }
    if (win.document.readyState === 'loading') win.document.addEventListener('DOMContentLoaded', boot); else boot();
  }
  return { up: up, authored: authored, retarget: retarget, install: install, TURN: TURN };
});
