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
  var PICK = '선택', DONE = '완료', COPY = '다른 워크스페이스로 복사', MOVE = '폴더 이동', ROOT = '보관함 최상위', DEL = '삭제', TOMB = 'ps_tomb_v1';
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
    + '#psVaultSelBar button[data-vp=copy]{background:var(--blue,var(--ps-navy,#14213D));color:#fff;border-color:transparent}#psVaultSelBar button[disabled]{opacity:.45;cursor:default}'
    + '#psVaultSelBar{left:12px;right:12px;transform:none;margin:0 auto;width:fit-content;max-width:calc(100% - 24px);box-sizing:border-box;flex-wrap:wrap;justify-content:center}#psVaultSelBar button[data-vp=del]{color:#C24A46;border-color:color-mix(in srgb,#C24A46 45%,transparent)}'
    + '@media (max-width:600px){#psVaultSelBar{padding:8px 10px;gap:6px}#psVaultSelBar b{flex:1 0 100%;text-align:center;margin:0}#psVaultSelBar button{padding:0 11px}}';   // 마우스로 바로 끌 때 글자가 긁히지 않게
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
  /* 3.420 «폴더 이동» — 순수 셈. 보일 폴더는 board.html folderShownList 와 같은 규칙(자료가 든 폴더는 늘 · 숨긴 폴더 빼고 · 팀이면 공유했거나 내가 만든 폴더) */
  function shownFolders(list, lib, meta, me, team) {
    var has = {};
    (lib || []).forEach(function (it) { var f = String(it && it.folder || ''); if (!f || f.indexOf('__') === 0) return; var acc = ''; f.split('/').forEach(function (x) { acc = acc ? acc + '/' + x : x; has[acc] = 1; }); });
    function m(p) { return (meta && meta[p]) || {}; }
    function up(p, fn) { for (var cur = String(p); ;) { if (fn(m(cur))) return true; var i = cur.lastIndexOf('/'); if (i < 0) return false; cur = cur.slice(0, i); } }
    var out = {};
    Object.keys(has).forEach(function (p) { out[p] = 1; });
    (Array.isArray(list) ? list : []).forEach(function (p) {
      if (typeof p !== 'string' || !p || p.indexOf('__') === 0 || has[p]) return;
      if (me && up(p, function (x) { return !!(x.hid && x.hid[me]); })) return;
      if (team && !up(p, function (x) { return !!x.shared; })) { var by = m(p).by; if (by && by !== me) return; }
      out[p] = 1;
    });
    return Object.keys(out).sort();
  }
  function mineItem(d, me, team) {
    if (!d) return false;
    if (d._teamOwner) return !!me && String(d._teamOwner) === String(me);
    if (d._teamSource === 'team') return false;
    return !team || !d.createdBy || d.createdBy === me;
  }
  /* 고른 것 가운데 내 자료만 dest 로 — 바뀐 개수와 남의 것 개수 */
  function moveInto(lib, ids, dest, me, team, now) {
    var moved = 0, other = 0, same = 0;
    (Array.isArray(lib) ? lib : []).forEach(function (it) {
      if (!it || ids.indexOf(it.libId) < 0) return;
      if (!mineItem(it, me, team)) { other++; return; }
      if (String(it.folder || '') === dest) { same++; return; }
      it.folder = dest; it.editedAt = now; moved++;
    });
    return { moved: moved, other: other, same: same };
  }
  /* 3.425 «삭제» — 순수 셈. 고른 것 가운데 내 자료만 지운다(한 개 삭제 canEditItem + 폴더 이동 mineItem 과 같은 규칙) */
  function delPlan(lib, ids, me, team) {
    var mine = [], other = 0;
    (Array.isArray(lib) ? lib : []).forEach(function (it) {
      if (!it || ids.indexOf(it.libId) < 0) return;
      if (mineItem(it, me, team)) mine.push(it); else other++;
    });
    return { mine: mine, other: other };
  }
  function delFrom(lib, ids, me, team) {
    var p = delPlan(lib, ids, me, team), gone = p.mine.map(function (it) { return it.libId; });
    return { lib: (Array.isArray(lib) ? lib : []).filter(function (it) { return !it || gone.indexOf(it.libId) < 0; }), gone: gone, other: p.other };
  }
  /* 삭제 기록(90일) — board.html delFromLib 와 같은 칸 · 같은 모양. 다른 기기와 합쳐질 때 지운 자료가 되살아나지 않게 */
  function tombAdd(list, ids, now) {
    var cut = now - 7776e6, out = (Array.isArray(list) ? list : []).slice();
    ids.forEach(function (id) { out.push({ id: id, at: now }); });
    return out.filter(function (t) { return t && t.at > cut; });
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
      var mv = d.createElement('button'); mv.type = 'button'; mv.textContent = MOVE; mv.setAttribute('data-vp', 'move');
      mv.onclick = function () { var ids = visible(); if (ids.length) moveSheet(ids); };
      var dl = d.createElement('button'); dl.type = 'button'; dl.textContent = DEL; dl.setAttribute('data-vp', 'del');
      dl.onclick = function () { var ids = visible(); if (ids.length) delAsk(ids); };
      el.appendChild(b); el.appendChild(mv); el.appendChild(c); el.appendChild(dl); el.appendChild(x); d.body.appendChild(el);
    }
    var n = visible().length;
    el.hidden = false; var tx = n ? count(n) : '자료를 눌러 고르세요'; if (el.__psT !== tx) { el.__psT = tx; el.firstChild.textContent = tx; }
    el.querySelector('[data-vp=copy]').disabled = !n; el.querySelector('[data-vp=move]').disabled = !n; el.querySelector('[data-vp=del]').disabled = !n;
  }
  function gfn(n) { return win && typeof win[n] === 'function' ? win[n] : null; }
  function who() { var me = '', team = false; try { me = String((gfn('psMyUid') && win.psMyUid()) || ''); team = !!(gfn('psIsTeamWs') && win.psIsTeamWs()); } catch (e) { api.fail = e; } return { me: me, team: team }; }
  function moveNow(ids, dest) {
    var turn = gfn('libTurn'), get = gfn('libGet'), write = gfn('libWrite'), touch = gfn('libTouch');
    if (!turn || !get || !write) { say('지금은 옮길 수 없습니다'); return Promise.resolve(null); }
    var w = who(), res = null;
    return Promise.resolve(turn(function () {
      return Promise.resolve(get()).then(function (lib) {
        res = moveInto(lib, ids, dest, w.me, w.team, Date.now());
        if (!res.moved) return null;
        return Promise.resolve(write(lib)).then(function () { if (touch) touch(); });
      });
    })).then(function () {
      var d = win.document, at = d.getElementById('psVaultMoveMany'); if (at) at.remove();
      try { if (gfn('renderDrillFiles')) win.renderDrillFiles(); } catch (e) { api.fail = e; }
      var leaf = dest ? dest.slice(dest.lastIndexOf('/') + 1) : ROOT, msg = res.moved ? res.moved + '개를 «' + leaf + '»(으)로 옮겼습니다' : '옮길 자료가 없습니다';
      if (res.other) msg += ' · 다른 코치의 자료 ' + res.other + '개는 그대로';
      say(msg); picked = []; anchor = null; paint(); bar();
      return res;
    }, function (e) { api.fail = e; say('옮기지 못했습니다 · 잠시 뒤 다시 해 주세요'); return null; });
  }
  function moveSheet(ids) {
    var d = win.document, get = gfn('libGet'), bs = null; try { bs = typeof boardStore !== 'undefined' ? boardStore : null; } catch (e) { bs = null; }
    if (!get) { say('지금은 옮길 수 없습니다'); return; }
    var meta = {}; try { meta = JSON.parse(win.localStorage.getItem('cs_vault_folder_meta_v1') || '{}') || {}; } catch (e) { meta = {}; }
    Promise.all([get(), bs && bs.get ? bs.get('cs_vault_folders_v1') : []]).then(function (r) {
      var w = who(), list = shownFolders(r[1], r[0], meta, w.me, w.team);
      var old = d.getElementById('psVaultMoveMany'); if (old) old.remove();
      var ov = d.createElement('div'); ov.id = 'psVaultMoveMany';
      ov.style.cssText = 'position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:rgba(8,12,16,.55);padding:16px';
      var card = d.createElement('div');
      card.style.cssText = 'width:min(380px,100%);max-height:80vh;display:flex;flex-direction:column;background:var(--panel,#141a22);color:var(--txt,#fff);border:1px solid var(--line,#2a3442);border-radius:14px;padding:18px;box-shadow:0 16px 40px rgba(0,0,0,.5);font-family:inherit;box-sizing:border-box';
      var h = d.createElement('div'); h.textContent = '어느 폴더로 옮길까요?'; h.style.cssText = 'font-size:15px;font-weight:800';
      var s = d.createElement('div'); s.textContent = count(ids.length); s.style.cssText = 'font-size:13px;opacity:.75;margin:4px 0 10px';
      var box = d.createElement('div'); box.style.cssText = 'overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:6px';
      function row(path, label, depth) {
        var b = d.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('data-vm-to', path);
        b.style.cssText = 'display:block;width:100%;min-height:44px;padding:10px 12px;padding-left:' + (12 + depth * 16) + 'px;border-radius:10px;font:600 14px/1.3 inherit;cursor:pointer;text-align:left;border:1px solid var(--line,#2a3442);background:var(--panel2,#1b232e);color:inherit;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 0 auto';
        b.onclick = function () { moveNow(ids, path); };
        box.appendChild(b);
      }
      row('', ROOT, 0);
      list.forEach(function (p) { row(p, p.slice(p.lastIndexOf('/') + 1), p.split('/').length - 1); });
      var x = d.createElement('button'); x.type = 'button'; x.textContent = '취소';
      x.style.cssText = 'min-height:44px;margin-top:10px;border-radius:10px;border:1px solid var(--line,#2a3442);background:transparent;color:inherit;font:600 14px/1.3 inherit;cursor:pointer;flex:0 0 auto';
      x.onclick = function () { ov.remove(); };
      ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
      card.appendChild(h); card.appendChild(s); card.appendChild(box); card.appendChild(x); ov.appendChild(card); d.body.appendChild(ov);
    }).then(null, function (e) { api.fail = e; say('지금은 옮길 수 없습니다'); });
  }
  /* 3.425 «삭제» — 확인 창(개수 · 이름 여덟까지 · 남의 자료는 빼고 그 수) → 한 차례(libTurn)에 지우고 삭제 기록 · 다시 그리기. 되돌리기 없음(한 개 삭제와 같다) */
  function delClose() { var d = win && win.document, ov = d && d.getElementById('psVaultDelMany'); if (ov) { if (ov.__psKey) d.removeEventListener('keydown', ov.__psKey, true); ov.remove(); } }
  function delAsk(ids) {
    var d = win.document, get = gfn('libGet');
    if (gfn('psVaultRequireLogin') && !win.psVaultRequireLogin()) return Promise.resolve(null);
    if (!get || !gfn('libTurn') || !gfn('libWrite')) { say('지금은 삭제할 수 없습니다'); return Promise.resolve(null); }
    return Promise.resolve(get()).then(function (lib) {
      var w = who(), p = delPlan(lib, ids, w.me, w.team), n = p.mine.length;
      if (!n) { say('고른 자료는 다른 코치의 자료입니다 · 내 자료만 삭제합니다'); return null; }
      delClose();
      var ov = d.createElement('div'); ov.id = 'psVaultDelMany'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
      ov.style.cssText = 'position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:rgba(8,12,16,.55);padding:16px';
      var card = d.createElement('div');
      card.style.cssText = 'width:min(380px,100%);max-height:80vh;display:flex;flex-direction:column;background:var(--panel,#141a22);color:var(--txt,#fff);border:1px solid var(--line,#2a3442);border-radius:14px;padding:18px;box-shadow:0 16px 40px rgba(0,0,0,.5);font-family:inherit;box-sizing:border-box';
      var h = d.createElement('div'); h.textContent = '자료 ' + n + '개를 삭제할까요?'; h.setAttribute('data-vd', 'title'); h.style.cssText = 'font-size:15px;font-weight:800';
      var box = d.createElement('div'); box.style.cssText = 'overflow-y:auto;flex:1;margin:10px 0;display:flex;flex-direction:column;gap:4px';
      p.mine.slice(0, 8).forEach(function (it) {
        var r = d.createElement('div'); r.textContent = String(it.name || '이름 없는 자료'); r.setAttribute('data-vd', 'name'); r.setAttribute('translate', 'no');
        r.style.cssText = 'font-size:14px;font-weight:600;padding:8px 10px;border-radius:8px;background:var(--panel2,#1b232e);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 0 auto'; box.appendChild(r);
      });
      function note(t, k) { var s = d.createElement('div'); s.textContent = t; s.setAttribute('data-vd', k); s.style.cssText = 'font-size:13px;opacity:.75;line-height:1.5;flex:0 0 auto'; card.appendChild(s); }
      card.appendChild(h); card.appendChild(box);
      if (n > 8) note('외 ' + (n - 8) + '개', 'more');
      if (p.other) note('다른 코치의 자료 ' + p.other + '개는 그대로 둡니다', 'other');
      note('삭제하면 보관함에서 완전히 사라집니다', 'warn');
      var row = d.createElement('div'); row.style.cssText = 'display:flex;gap:8px;margin-top:12px;flex:0 0 auto';
      var x = d.createElement('button'), ok = d.createElement('button'); x.type = ok.type = 'button'; x.textContent = '취소'; ok.textContent = DEL; x.setAttribute('data-vd', 'cancel'); ok.setAttribute('data-vd', 'ok');
      x.style.cssText = 'flex:1;min-height:44px;border-radius:10px;border:1px solid var(--line,#2a3442);background:transparent;color:inherit;font:600 14px/1.3 inherit;cursor:pointer';
      ok.style.cssText = 'flex:1;min-height:44px;border-radius:10px;border:0;background:#C24A46;color:#fff;font:700 14px/1.3 inherit;cursor:pointer';
      x.onclick = delClose; ok.onclick = function () { if (ok.disabled) return; ok.disabled = x.disabled = true; delNow(ids); };
      ov.onclick = function (e) { if (e.target === ov) delClose(); };
      ov.__psKey = function (e) { if (e.key === 'Escape') { e.stopPropagation(); delClose(); } };   // Esc 는 창만 닫는다(고른 것은 그대로)
      d.addEventListener('keydown', ov.__psKey, true);
      row.appendChild(x); row.appendChild(ok); card.appendChild(row); ov.appendChild(card); d.body.appendChild(ov);
      return p;
    }).then(null, function (e) { api.fail = e; say('지금은 삭제할 수 없습니다'); return null; });
  }
  function delNow(ids) {
    var turn = gfn('libTurn'), get = gfn('libGet'), write = gfn('libWrite'), touch = gfn('libTouch');
    if (!turn || !get || !write) { delClose(); say('지금은 삭제할 수 없습니다'); return Promise.resolve(null); }
    var w = who(), res = null;
    return Promise.resolve(turn(function () {
      return Promise.resolve(get()).then(function (lib) {
        res = delFrom(lib, ids, w.me, w.team);
        if (!res.gone.length) return null;
        return Promise.resolve(write(res.lib)).then(function () { if (touch) touch(); });
      });
    })).then(function () {
      delClose();
      if (res.gone.length) try { var ls = win.localStorage; ls.setItem(TOMB, JSON.stringify(tombAdd(JSON.parse(ls.getItem(TOMB) || '[]'), res.gone, Date.now()))); } catch (e) { api.fail = e; }
      ['renderLib', 'renderLibDock', 'renderDrillFiles'].forEach(function (n) { try { if (gfn(n)) win[n](); } catch (e) { api.fail = e; } });
      var msg = res.gone.length ? res.gone.length + '개를 삭제했습니다' : '삭제할 자료가 없습니다';
      if (res.other) msg += ' · 다른 코치의 자료 ' + res.other + '개는 그대로';
      say(msg); picked = []; anchor = null; paint(); bar();
      return res;
    }, function (e) { api.fail = e; delClose(); say('삭제하지 못했습니다 · 잠시 뒤 다시 해 주세요'); return null; });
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
    /* 글자를 견주지 않는다 — 영어 화면은 번역이 글자를 바꿔 끼워, 견주면 서로 끝없이 다시 쓴다 */
    if (b.__psT !== t) { b.__psT = t; b.textContent = t; }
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
    toggle: toggle, range: range, moving: moving, mount: mount, clear: clear, shownFolders: shownFolders, moveInto: moveInto, mineItem: mineItem, delPlan: delPlan, delFrom: delFrom, tombAdd: tombAdd, delAsk: delAsk, delNow: delNow, DEL: DEL,
    ids: function (id) { var out = moving(order(), picked, id); if (out.length > 1) { picked = []; anchor = null; } return out.length > 1 ? out : id; },
    picked: function () { return visible(); },
    mode: function (on) { if (on !== undefined) setMode(on); return selecting; }, PICK: PICK, DONE: DONE, COPY: COPY
  };
  return api;
});
