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
  var picked = [], anchor = null, win = null, told = 0, selecting = false;
  var PICK = '선택', DONE = '완료', COPY = '다른 워크스페이스로 복사';
  var CSS = '#drillFiles:not(#_):not(#__) .vx-items .vcard.ps-msel{background:color-mix(in srgb,var(--ps-navy,#14213D) 13%,transparent)!important;box-shadow:inset 0 0 0 2px var(--blue,var(--ps-navy,#14213D))!important}'
    + '#drillFiles .vcard,#drillFiles .vx-folder{-webkit-user-select:none;user-select:none}'
    + '#drillFiles:not(#_) #psVaultPick.on,#psVaultPick#psVaultPick.on{background:var(--blue,var(--ps-navy,#14213D))!important;color:#fff!important;border-color:transparent!important}'
    + 'body.ps-vault-picking #drillFiles:not(#_):not(#__) .vcard{position:relative!important;cursor:pointer}'
    + 'body.ps-vault-picking #drillFiles:not(#_):not(#__) .vx-list .vcard>.vc-badge,body.ps-vault-picking #drillFiles:not(#_):not(#__) .vx-list .vcard>.vc-pin{visibility:hidden!important}'
    + 'body.ps-vault-picking #drillFiles:not(#_):not(#__) .vcard::before{content:""!important;display:block!important;position:absolute!important;left:8px;top:50%;transform:translateY(-50%);box-sizing:border-box;width:20px!important;height:20px!important;min-width:20px;margin:0!important;border-radius:5px;border:2px solid var(--muted,#8a93a0)!important;background:var(--panel,#fff);opacity:1!important;z-index:2}'
    + 'body.ps-vault-picking #drillFiles:not(#_):not(#__) .vcard.ps-msel::before{border-color:var(--blue,var(--ps-navy,#14213D))!important;background:var(--blue,var(--ps-navy,#14213D)) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 16 16%27%3E%3Cpath d=%27M3.5 8.4l3 3 6-6.6%27 fill=%27none%27 stroke=%27%23fff%27 stroke-width=%272.2%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27/%3E%3C/svg%3E") center/14px no-repeat!important}'
    + 'body.ps-vault-picking #drillFiles:not(#_):not(#__) .vx-items:not(.vx-list) .vcard::before{left:8px;top:8px;transform:none}'
    + '#psVaultSelBar{position:fixed;left:50%;bottom:calc(120px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:9000;display:flex;align-items:center;gap:8px;max-width:calc(100vw - 24px);padding:8px 10px 8px 16px;border-radius:14px;background:var(--panel,#141a22);color:var(--txt,#fff);border:1px solid var(--line,#2a3442);box-shadow:0 10px 30px rgba(0,0,0,.35);font:600 14px/1.2 inherit}'
    + '#psVaultSelBar[hidden]{display:none}#psVaultSelBar b{white-space:nowrap;margin-right:4px}'
    + '#psVaultSelBar button{min-height:44px;padding:0 14px;border-radius:10px;border:1px solid var(--line,#2a3442);background:var(--panel2,#1b232e);color:inherit;font:inherit;cursor:pointer;white-space:nowrap}'
    + '#psVaultSelBar button[data-vp=copy]{background:var(--blue,var(--ps-navy,#14213D));color:#fff;border-color:transparent}#psVaultSelBar button[disabled]{opacity:.45;cursor:default}';   // 마우스로 바로 끌 때 글자가 긁히지 않게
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
  function clear() { if (!picked.length) return false; picked = []; anchor = null; paint(); bar(); return true; }
  /* 3.420 «선택» 단추 — 누르면 고르기 모드: 줄을 그냥 눌러(손가락도) 더하고 뺀다. 아래 띠에서 한꺼번에 복사 · «완료»/Esc 로 끝 */
  function count(n) { return n + '개 선택'; }
  function bar() {
    var d = win && win.document; if (!d || !d.body) return;
    var el = d.getElementById('psVaultSelBar');
    if (!selecting) { if (el) el.hidden = true; return; }
    if (!el) {
      el = d.createElement('div'); el.id = 'psVaultSelBar'; el.setAttribute('role', 'toolbar');
      var b = d.createElement('b'), c = d.createElement('button'), x = d.createElement('button');
      c.type = x.type = 'button'; c.textContent = COPY; c.setAttribute('data-vp', 'copy'); x.textContent = DONE; x.setAttribute('data-vp', 'done');
      c.onclick = function () {
        var ids = visible(), m = win.PSVaultImport && win.PSVaultImport.mounted;
        if (!ids.length || !m || !m.sendIds) return;
        m.sendIds(ids);
      };
      x.onclick = function () { setMode(false); };
      el.appendChild(b); el.appendChild(c); el.appendChild(x); d.body.appendChild(el);
    }
    var n = visible().length;
    el.hidden = false; el.firstChild.textContent = n ? count(n) : '자료를 눌러 고르세요';
    el.querySelector('[data-vp=copy]').disabled = !n;
  }
  function pickBtn() {
    var d = win && win.document; if (!d) return;
    var add = d.querySelector('#drillFiles .vchip.add') || d.querySelector('.vchip.add'), b = d.getElementById('psVaultPick');
    if (!add || !add.parentNode) return;
    if (!b || b.nextSibling !== add) {
      if (b) b.remove();
      b = d.createElement('button'); b.type = 'button'; b.id = 'psVaultPick'; b.className = 'vchip';
      b.onclick = function (e) { e.stopPropagation(); setMode(!selecting); };
      add.parentNode.insertBefore(b, add);
    }
    var t = selecting ? DONE : PICK;
    if (b.textContent !== t) b.textContent = t;
    if (b.classList.contains('on') !== selecting) b.classList.toggle('on', selecting);
    b.setAttribute('aria-pressed', selecting ? 'true' : 'false');
  }
  function setMode(on) { selecting = !!on; var bd = win && win.document && win.document.body; if (bd && bd.classList.contains('ps-vault-picking') !== selecting) bd.classList.toggle('ps-vault-picking', selecting); if (!selecting) { picked = []; anchor = null; paint(); } pickBtn(); bar(); }
  function rowOf(e) { var t = e.target, r = t && t.closest && t.closest('#drillFiles .vcard'); return (r && r.__libId && !t.closest('button,select,input,textarea,a')) ? r : null; }
  function onClick(e) {
    var r = rowOf(e); if (!r) return;
    var mod = e.metaKey || e.ctrlKey;
    if (!mod && !e.shiftKey) {
      if (!selecting) { clear(); return; }
      e.preventDefault(); e.stopPropagation();
      picked = toggle(visible(), r.__libId); anchor = r.__libId; paint(); bar(); return;
    }
    e.preventDefault(); e.stopPropagation();
    picked = visible();
    if (e.shiftKey) {
      var d = win.document, cur = d.querySelector('#drillFiles .vcard.selected');
      picked = range(order(), anchor || (cur && cur.__libId) || r.__libId, r.__libId, picked);
    } else { picked = toggle(picked, r.__libId); if (picked.indexOf(r.__libId) >= 0) anchor = r.__libId; }
    paint(); bar();
    if (!selecting && picked.length > 1 && Date.now() - told > 8000) { told = Date.now(); say(picked.length + '개 선택 · 끌어서 폴더에 놓으면 함께 옮겨집니다 · Esc 로 해제'); }
  }
  function mount(w) {
    if (!w || !w.document || w.__psVaultMulti) return; w.__psVaultMulti = 1; win = w;
    var d = w.document;
    d.addEventListener('click', onClick, true);
    d.addEventListener('mousedown', function (e) { if ((e.shiftKey || e.metaKey || e.ctrlKey) && rowOf(e)) e.preventDefault(); }, true);   // Shift+클릭이 글자를 긁지 않게
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (selecting) setMode(false); else clear(); } });
    d.addEventListener('DOMContentLoaded', function () {
      var st = d.createElement('style'); st.id = 'ps-vault-multi-css'; st.textContent = CSS; d.head.appendChild(st);
      var box = d.getElementById('drillFiles');
      if (box && w.MutationObserver) new w.MutationObserver(function () { if (picked.length) paint(); pickBtn(); if (selecting) bar(); }).observe(box, { childList: true, subtree: true });
      pickBtn();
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
    picked: function () { return visible(); },
    mode: function (on) { if (on !== undefined) setMode(on); return selecting; }, PICK: PICK, DONE: DONE, COPY: COPY
  };
  return api;
});
