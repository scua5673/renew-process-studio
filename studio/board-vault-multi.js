/* PROCESS STUDIO — 보관함 자료 여러 개 고르기(3.404, 제보 e0a86af0 · 39db241b «보관함에서 컨트롤+클릭으로 다중 선택 · 끌어서 폴더로»).
   ⌘/Ctrl+클릭 = 하나씩 더하고 빼기 · Shift+클릭 = 사이를 한 번에 · 그냥 클릭 · Esc = 해제.
   고른 자료 가운데 하나를 끌어 폴더에 놓으면 고른 것이 함께 옮겨진다 — 옮기는 길은 board.html 의 vaultMoveItemTo(읽고-쓰기 한 차례 · 남의 자료는 빼고 알림)
   그대로이고 이 모듈은 «무엇을 옮길지»(ids)만 답한다. 저장하는 것 없음(고른 것은 창 메모리 — 화면에 보이는 줄만 센다).
   줄 ↔ 자료는 board.html 이 줄에 적는 row.__libId. 같은 판 — 마우스는 길게 누르지 않고 바로 끌고, 줄을 두 번 누르면 «제목 변경»(board.html). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) { root.PSVaultMulti = api; api.mount(root); }
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  var picked = [], anchor = null, win = null, told = 0;
  var CSS = '#drillFiles:not(#_):not(#__) .vx-items .vcard.ps-msel{background:color-mix(in srgb,var(--ps-navy,#14213D) 13%,transparent)!important;box-shadow:inset 0 0 0 2px var(--blue,var(--ps-navy,#14213D))!important}'
    + '#drillFiles .vcard,#drillFiles .vx-folder{-webkit-user-select:none;user-select:none}';   // 마우스로 바로 끌 때 글자가 긁히지 않게
  // 순수 셈 — order: 화면에 보이는 자료 id 차례
  function toggle(sel, id) { var i = sel.indexOf(id), out = sel.slice(); if (i >= 0) out.splice(i, 1); else out.push(id); return out; }
  function range(order, from, to, sel) {
    var a = order.indexOf(from), b = order.indexOf(to); if (b < 0) return sel.slice(); if (a < 0) a = b;
    var out = sel.slice(); order.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); });
    return out;
  }
  // 끌어 옮길 것 — 끈 줄이 고른 것(둘 이상) 안에 있으면 보이는 차례대로 전부, 아니면 그 줄 하나
  function moving(order, sel, id) {
    var vis = order.filter(function (x) { return sel.indexOf(x) >= 0; });
    return (vis.length > 1 && vis.indexOf(id) >= 0) ? vis : [id];
  }
  function rows() { var d = win && win.document; return d ? [].slice.call(d.querySelectorAll('#drillFiles .vcard')).filter(function (r) { return r.__libId; }) : []; }
  function order() { return rows().map(function (r) { return r.__libId; }); }
  function visible() { var o = order(); return picked.filter(function (id) { return o.indexOf(id) >= 0; }); }
  function paint() { rows().forEach(function (r) { var on = picked.indexOf(r.__libId) >= 0; if (r.classList.contains('ps-msel') !== on) r.classList.toggle('ps-msel', on); }); }
  function say(m) { try { if (win && typeof win.toast === 'function') win.toast(m); } catch (e) { api.fail = e; } }
  function clear() { if (!picked.length) return false; picked = []; anchor = null; paint(); return true; }
  function rowOf(e) { var t = e.target, r = t && t.closest && t.closest('#drillFiles .vcard'); return (r && r.__libId && !t.closest('button,select,input,textarea,a')) ? r : null; }
  function onClick(e) {
    var r = rowOf(e); if (!r) return;
    var mod = e.metaKey || e.ctrlKey;
    if (!mod && !e.shiftKey) { clear(); return; }
    e.preventDefault(); e.stopPropagation();
    picked = visible();
    if (e.shiftKey) {
      var d = win.document, cur = d.querySelector('#drillFiles .vcard.selected');
      picked = range(order(), anchor || (cur && cur.__libId) || r.__libId, r.__libId, picked);
    } else { picked = toggle(picked, r.__libId); if (picked.indexOf(r.__libId) >= 0) anchor = r.__libId; }
    paint();
    if (picked.length > 1 && Date.now() - told > 8000) { told = Date.now(); say(picked.length + '개 선택 · 끌어서 폴더에 놓으면 함께 옮겨집니다 · Esc 로 해제'); }
  }
  function mount(w) {
    if (!w || !w.document || w.__psVaultMulti) return; w.__psVaultMulti = 1; win = w;
    var d = w.document;
    d.addEventListener('click', onClick, true);
    d.addEventListener('mousedown', function (e) { if ((e.shiftKey || e.metaKey || e.ctrlKey) && rowOf(e)) e.preventDefault(); }, true);   // Shift+클릭이 글자를 긁지 않게
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') clear(); });
    d.addEventListener('DOMContentLoaded', function () {
      var st = d.createElement('style'); st.id = 'ps-vault-multi-css'; st.textContent = CSS; d.head.appendChild(st);
      var box = d.getElementById('drillFiles');
      if (box && w.MutationObserver) new w.MutationObserver(function () { if (picked.length) paint(); }).observe(box, { childList: true, subtree: true });
      // 끄는 동안의 꼬리표 — 여럿이면 개수로
      if (d.body && w.MutationObserver) new w.MutationObserver(function (list) {
        list.forEach(function (m) { [].forEach.call(m.addedNodes || [], function (n) {
          if (!n.classList || !n.classList.contains('vghost')) return;
          var src = d.querySelector('#drillFiles .vcard.vdragging'), k = src && src.__libId ? moving(order(), picked, src.__libId).length : 1;
          if (k > 1) n.textContent = '자료 ' + k + '개';
        }); });
      }).observe(d.body, { childList: true });
    });
  }
  var api = {
    toggle: toggle, range: range, moving: moving, mount: mount, clear: clear,
    ids: function (id) { var out = moving(order(), picked, id); if (out.length > 1) { picked = []; anchor = null; } return out.length > 1 ? out : id; },
    picked: function () { return visible(); }
  };
  return api;
});
