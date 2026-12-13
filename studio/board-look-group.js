/* PROCESS STUDIO — «보드 가져오기»로 가져온 페이지는 보관함에서 보던 그대로: 한 작업물 안의 «설정 묶음»(3.440).
   사용자(12/13) «작업 보드에서 보드 가져오기 하면 토큰이 너무 크게 나와 — 보관함에서 볼 때와 똑같이 보이게».
   3.017 부터 한 작업물(작업 보드의 페이지들)은 보드 설정(토큰 크기 · 모양 · 표시 …)이 하나였고 «보드 가져오기»는 내용만 가져와
   지금 보드의 설정을 입혔다 — 토큰을 줄여 만든 자료(운동장 여럿에 선수 서른 명)를 가져오면 토큰이 서로 겹쳤다.
   이제 가져온 페이지는 그 자료의 설정 그대로다. 원래 있던 페이지는 바꾸지 않는다 — 그래서 한 작업물 안에 «설정 묶음»이 생긴다.
   · 묶음 = 페이지 객체의 lookG(글자). 표식이 없으면 바탕 묶음('0'). 한 번에 가져온 페이지들이 한 묶음이다.
   · 3.017 의 약속은 묶음 안에서 그대로 — 한 페이지에서 크기를 바꾸면 같은 묶음의 페이지가 함께 바뀌고, 묶음 안에서는 넘겨도 안 바뀐다.
   · 다른 묶음의 페이지로 넘기면 그 묶음의 설정이 올라온다.
   · 새 페이지(＋ · 복제 · 미팅 세트)는 보던 페이지의 묶음을 잇는다.
   · 가져온 적 없는 작업물 · 옛 저장분은 표식이 없다 — 예전과 똑같이 돈다(묶음 하나).
   board.html 은 크기 예산이 차서 네 군데만 잇는다: capture → on · loadIdx → keep · _lookStampPages → same · openBoardImport → load.
   여러 페이지 자료는 board-import-safe.js 가 own 으로 표식을 달아 book.append 에 넘긴다.
   보관함 자료에 되쓰기(boardLinkWriteBack)는 3.017 그대로 — 내용만, 그 자료의 설정은 그 자료 것. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSLookGroup = api;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  var BASE = '0', seq = 0;
  var cur = BASE;   // 지금 판에 올라온 페이지의 묶음 — capture(on)와 loadIdx(keep)가 적는다

  function marked(p) { return !!(p && typeof p === 'object' && typeof p.lookG === 'string' && p.lookG); }
  function gOf(p) { return marked(p) ? p.lookG : BASE; }
  function same(a, b) { return gOf(a) === gOf(b); }
  function active(pages) { return Array.isArray(pages) && pages.some(marked); }
  function fresh() { return 'g' + Date.now().toString(36) + (seq++).toString(36) + Math.floor(Math.random() * 46656).toString(36); }
  function on(p) { cur = gOf(p); return cur; }
  // 표식 없는 페이지를 바탕 묶음으로 못 박는다 — 묶음이 생긴 뒤로 «표식 없음»은 «방금 만든 페이지»라는 뜻이 된다
  function pin(pages) {
    if (Array.isArray(pages)) pages.forEach(function (p) { if (p && typeof p === 'object' && !marked(p)) p.lookG = BASE; });
    return pages;
  }
  /* loadIdx(i, k) — 지금 설정을 그대로 둘까(keepLook).
     k 가 없으면(작업물을 새로 연다) 그 페이지의 것. 묶음이 없는 작업물은 예전 그대로. 묶음이 있으면 같은 묶음일 때만 둔다.
     방금 만든 페이지(표식 없음)는 보던 묶음(cur)을 잇는다. 실패해도 페이지는 열려야 한다 — 예전 값(k)을 돌려준다. */
  function keep(pages, i, k) {
    try {
      var p = Array.isArray(pages) ? pages[i] : null;
      if (!k || !p) { cur = gOf(p); return false; }
      if (!active(pages)) { cur = BASE; return true; }
      pages.forEach(function (q) { if (q && typeof q === 'object' && !marked(q)) q.lookG = cur; });
      var s = gOf(p) === cur; cur = gOf(p);
      return s;
    } catch (_) { return !!k; }
  }
  /* 여러 페이지를 가져올 때 — 지금 있는 페이지는 못 박고, 가져올 페이지(사본)에 새 묶음을 단다.
     가져오는 자료가 이미 묶음을 가졌으면(가져온 페이지가 섞인 작업물을 보관함에 담은 것) 묶음마다 새 이름으로 — 그 안의 나뉨은 그대로. */
  function own(pages, list) {
    pin(pages);
    var map = {};
    return (Array.isArray(list) ? list : []).map(function (p) {
      if (!p || typeof p !== 'object') return p;
      var q = {}, g = gOf(p);
      for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) q[k] = p[k];
      q.lookG = map[g] || (map[g] = fresh());
      return q;
    });
  }

  function pagesOf(win) { try { var a = win.__psPages && win.__psPages.pg(); return Array.isArray(a) ? a : null; } catch (_) { return null; } }
  function pageNow(win) {
    try { var a = pagesOf(win), i = win.__psPages.book.idx(); return a && a[i] && typeof a[i] === 'object' ? a[i] : null; } catch (_) { return null; }
  }
  // 본문의 let 전역(undoStack · redoStack)은 window 속성이 아니다 — 이름으로 읽는다
  function stacks() { try { return [undoStack, redoStack]; } catch (_) { return null; } }   // eslint-disable-line no-undef
  /* 이 페이지에서 바꾼 설정이 아직 같은 묶음의 다른 페이지에 안 적혔을 수 있다(적는 때는 페이지를 옮기거나 저장할 때 — _lookStampPages).
     이 페이지가 묶음을 떠나기 전에 적어 둔다 — 안 그러면 방금 바꾼 크기가 남은 페이지들에서 사라진다. 사람(선수 · 장비 · 그림)은 건드리지 않는다. */
  function stamp(win, pages, pg) {
    var lk = null;
    try { lk = typeof win.__lookNow === 'function' ? win.__lookNow() : null; } catch (_) { lk = null; }
    if (!lk || typeof lk !== 'object' || !Array.isArray(pages)) return;
    var st = function (sn) { if (sn && typeof sn === 'object') for (var k in lk) sn[k] = lk[k]; };
    pages.forEach(function (p) {
      if (!p || p === pg || !same(p, pg)) return;
      st(p.snap);
      if (p.anim && Array.isArray(p.anim.frames)) p.anim.frames.forEach(function (f) { if (f) st(f.snap); });
    });
  }
  /* 지금 페이지에 가져오기(openBoardImport — 빈 페이지 · 첨부 판 · 방금 만든 새 페이지). 그 자료의 설정으로 올리고 이 페이지를 새 묶음으로.
     한 장짜리 보드(페이지 묶음이 아직 없다)는 표식 없이 — 보드 전체가 그 설정이 된다.
     바로 앞의 되돌리기 줄(pushUndo)에 묶음을 적어 둔다 — ⌘Z 하면 내용 · 설정과 함께 묶음도 돌아간다(wrapHistory). */
  function load(win, snap) {
    var pg = pageNow(win), was;
    if (pg) { pin(pagesOf(win)); was = pg.lookG; stamp(win, pagesOf(win), pg); }
    win.loadSnap(snap);
    if (!pg) return;
    pg.lookG = fresh(); cur = pg.lookG;
    var st = stacks(), e = st && st[0].length ? st[0][st[0].length - 1] : null;
    if (e && typeof e === 'object') e.__lookG = { undo: was, redo: pg.lookG };   // 글자 둘뿐 — 되돌리기 줄은 JSON 사본으로 오간다(보관함이 판을 빌릴 때 dc(undoStack))
  }
  function wrapHistory(win) {
    ['undoLast', 'redoLast'].forEach(function (name, redo) {
      var prev = win[name];
      if (typeof prev !== 'function' || prev.__psLookG) return;
      var w = function () {
        var st = stacks(), from = st && st[redo ? 1 : 0], to = st && st[redo ? 0 : 1];
        var e = from && from[from.length - 1], m = e && e.__lookG, top = to && to[to.length - 1];
        var r = prev.apply(this, arguments);
        if (m && typeof m === 'object' && from.indexOf(e) < 0) {   // 그 줄이 정말 되돌려졌을 때만(막힌 되돌리기는 줄이 남는다)
          // 그 줄은 지금 판에 올라온 페이지의 것이다 — board-page-history 가 먼저 그 페이지로 옮기고, 그 밖엔 페이지를 옮길 때 기록을 비운다
          var pg = pageNow(win), a = redo ? m.undo : m.redo, b = redo ? m.redo : m.undo;
          if (pg && pg.lookG === a && typeof b === 'string' && b) { pg.lookG = b; cur = b; }
          var now = to[to.length - 1];
          if (now && now !== top && typeof now === 'object') now.__lookG = { undo: m.undo, redo: m.redo };   // 반대쪽 줄에도 — 다시 실행 · 다시 되돌리기
        }
        return r;
      };
      w.__psLookG = true; win[name] = w;
    });
  }
  function install(win) {
    if (!win || win.__psLookGroup) return;
    win.__psLookGroup = true;
    var doc = win.document, go = function () { wrapHistory(win); };
    if (doc && doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', go); else go();
  }
  if (typeof window !== 'undefined' && window.document) install(window);
  return { BASE: BASE, marked: marked, gOf: gOf, same: same, active: active, fresh: fresh, on: on, pin: pin, keep: keep, own: own, load: load, wrapHistory: wrapHistory, install: install,
    _cur: function () { return cur; } };
});
