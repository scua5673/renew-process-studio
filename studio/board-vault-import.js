/* PROCESS STUDIO — 보관함 «＋ 만들기» 창의 «파일에서 가져오기»(3.114).
   사용자 «여기에 있는 훈련들 프로세스 스튜디오로 만들고 싶어» → 만든 훈련 파일(드릴 팩 JSON)을 보관함에 넣을 길이 화면에 없었다.
   카드 메뉴에 «파일 내보내기(JSON)»는 있는데, 받는 쪽(board.html importDrillPack)은 숨은 옛 라이브러리 창(#drillLib)에만 남아 있었다.
   ＋ 만들기 창(#vCreateChooser)이 열리면 «예시 담기» 줄과 같은 모양의 줄을 하나 더 단다. 고른 파일은 걸러서(cleanPack) importDrillPack 에 넘긴다:
   · 밖에서 온 그림(thumb)은 모두 버린다 — 보관함은 그림 없는 카드를 장면(snap)에서 그 자리에서 그린다.
   · 선수 사진 · 장비 그림 · 운동장 사진은 data:image(png · jpeg · webp · gif)만 받는다. 다른 주소는 지운다.
   · 남의 도장(createdBy …) · 표식(fav · tpl · pin · matchRef · _team…) · 번호(libId · id) · 날짜는 지운다 — 넣는 사람의 새 자료가 된다(«복사»와 같은 규칙).
   · 폴더 · 이름 · 훈련 · 장면 · 설명은 그대로. 넣은 자료가 한 폴더에 모이면 그 폴더를 연다.
   보기 전용(body.ps-viewonly)이면 줄을 두지 않는다. board.html 은 크기 예산이 다 차 있어 <script> 한 줄만 더했다.
   시험: tests/vault-import-3114.test.cjs(걸러내기) · tests/browser/vault-file-import.mjs(창 → 파일 고르기 → 보관함). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSVaultImport = api;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  var MAX = 40 * 1024 * 1024;   /* 보관함 한 묶음(카드 스무 장 ≈ 3MB)보다 넉넉히 — 그보다 크면 읽지 않는다 */
  // A duplicate is a new local item, never a cached copy owned by another coach.
  function copyItem(item){var copy=JSON.parse(JSON.stringify(item));Object.keys(copy).forEach(function(k){if(k.indexOf('_team')===0)delete copy[k];});return copy;}
  var TOP_DROP = ['libId', 'id', 'tpl', 'fav', 'pin', 'savedAt', 'editedAt', 'createdBy', 'createdByEmail', 'createdByName', 'matchRef', 'ex'];
  var IMG_RE = /^data:image\/(png|jpe?g|webp|gif);base64,/i;

  function okImg(v) { return typeof v === 'string' && IMG_RE.test(v); }
  function cleanSnap(sn) {
    if (!sn || typeof sn !== 'object' || Array.isArray(sn)) return;
    (Array.isArray(sn.players) ? sn.players : []).forEach(function (p) {
      if (!p || typeof p !== 'object') return;
      if ('img' in p && !okImg(p.img)) delete p.img;
      if ('imgBg' in p && !okImg(p.imgBg)) delete p.imgBg;
    });
    (Array.isArray(sn.equipment) ? sn.equipment : []).forEach(function (q) { if (q && typeof q === 'object' && q.src != null && !okImg(q.src)) q.src = null; });
    if (sn.pitchImg != null && !okImg(sn.pitchImg)) sn.pitchImg = null;
  }
  /* 깊이 내려가며: 그림(thumb)과 팀 표식(_team…)은 어디서든 지우고, 장면(snap)은 걸러 낸다 */
  function walk(o, depth) {
    if (!o || typeof o !== 'object' || depth > 12) return;
    if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) walk(o[i], depth + 1); return; }
    Object.keys(o).forEach(function (k) {
      if (k === 'thumb' || k.indexOf('_team') === 0) { delete o[k]; return; }
      var v = o[k];
      if (k === 'snap') cleanSnap(v);
      if (v && typeof v === 'object') walk(v, depth + 1);
    });
  }
  /* 드릴 팩 → 보관함에 넣을 깨끗한 사본. 모양이 다르면 null */
  function cleanPack(pack) {
    if (!pack || typeof pack !== 'object' || pack.type !== 'process-studio-drillpack' || !Array.isArray(pack.drills)) return null;
    var drills = [];
    pack.drills.forEach(function (raw) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
      var d = JSON.parse(JSON.stringify(raw));
      TOP_DROP.forEach(function (k) { delete d[k]; });
      walk(d, 0);
      if (typeof d.folder !== 'string' || d.folder.indexOf('__') === 0) d.folder = '';   /* 빠른 보기 키(__mine …)는 폴더가 아니다 */
      drills.push(d);
    });
    return drills.length ? {type: 'process-studio-drillpack', version: 1, date: String(pack.date || ''), drills: drills} : null;
  }
  function foldersOf(pack) {
    var seen = {};
    ((pack && pack.drills) || []).forEach(function (d) { seen[String((d && d.folder) || '')] = 1; });
    return Object.keys(seen);
  }

  /* ── 3.420 «다른 워크스페이스로 복사»(카톡 «훈련 저장 후 워크스페이스 간 이동은 안되나요?» → 사용자 «앱 내에서 옮기게 하고 싶어») ──
     카드 ⋯ 메뉴에 한 줄. 고른 자료를 걸러(cleanPack) 이 기기의 대기 칸(IndexedDB `ps_vault_send_v1:<uid>` — 동기화 키 아님 ·
     워크스페이스 전환에 안 지워진다)에 «받을 워크스페이스»와 함께 두고, 그 워크스페이스의 작전판이 열리면 원래 길(importDrillPack)로
     보관함에 넣은 뒤 칸에서 뺀다. 원본은 그대로(복사). 다른 워크스페이스의 서버 자료에 직접 쓰지 않는다 — 받는 쪽 권한 · 동기화는
     그 워크스페이스의 보통 저장 길이 맡는다. 7일 지난 대기 · 다른 계정의 칸은 지운다. */
  var SEND_KEY = 'ps_vault_send_v1:', SEND_KEEP = 7 * 24 * 3600 * 1000, SEND_MAX = 20;
  var SEND_LABEL = '다른 워크스페이스로 복사…', EXPORT_LABEL = '파일 내보내기(JSON)';
  function sendList(raw) {
    var v = null;
    try { v = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { v = null; }
    return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object' && x.to && x.pack && Array.isArray(x.pack.drills); }) : [];
  }
  /* 대기 칸에 하나 더: 오래된 것 · 넘치는 것은 버린다 */
  function sendAdd(list, entry, now) {
    var out = sendList(list).filter(function (x) { return now - (+x.at || 0) < SEND_KEEP; });
    out.push({to: String(entry.to), from: String(entry.from || ''), name: String(entry.name || ''), at: now, pack: entry.pack});
    return out.slice(-SEND_MAX);
  }
  /* 이 워크스페이스가 받을 것과 남길 것 */
  function sendTake(list, wid, now) {
    var take = [], rest = [];
    sendList(list).forEach(function (x) {
      if (now - (+x.at || 0) >= SEND_KEEP) return;
      (String(x.to) === String(wid) ? take : rest).push(x);
    });
    return {take: take, rest: rest};
  }
  /* 여러 개(3.420 · 같은 판 — 3.404 다중 선택과 잇기): 보관함에서 고른 id 차례대로 한 묶음 */
  function sendPick(lib, ids) {
    var by = {}, drills = [];
    (Array.isArray(lib) ? lib : []).forEach(function (d) { if (d && d.libId != null) by[String(d.libId)] = d; });
    (Array.isArray(ids) ? ids : []).forEach(function (id) { var d = by[String(id)]; if (d) drills.push(d); });
    return drills.length ? {type: 'process-studio-drillpack', version: 1, date: '', drills: drills} : null;
  }
  function sendName(pack) {
    var ds = (pack && pack.drills) || [], n = String((ds[0] && ds[0].name) || '자료');
    return ds.length > 1 ? n + ' 외 ' + (ds.length - 1) + '개' : n;
  }
  function sendManyLabel(n) { return '고른 ' + n + '개를 다른 워크스페이스로 복사…'; }
  function wsLabel(w) { return w && w.kind === 'team' ? String(w.name || '팀') : '개인 공간'; }
  /* 보낼 수 있는 곳 — 지금 워크스페이스 말고 */
  function sendTargets(list, cur) {
    return (Array.isArray(list) ? list : []).filter(function (w) { return w && w.id && String(w.id) !== String(cur || ''); })
      .map(function (w) { return {id: String(w.id), label: wsLabel(w)}; });
  }

  function mount(win) {
    var doc = win.document;
    function toast(s) { try { if (typeof win.toast === 'function') win.toast(s); } catch (_) {} }
    function canWrite() { try { return !doc.body.classList.contains('ps-viewonly'); } catch (_) { return true; } }
    function run(file) {
      if (!file) return Promise.resolve(false);
      if (file.size > MAX) { toast('파일이 너무 큽니다'); return Promise.resolve(false); }
      return Promise.resolve().then(function () { return file.text(); }).then(function (text) {
        var pack = null;
        try { pack = cleanPack(JSON.parse(text)); } catch (_) { pack = null; }
        if (!pack) { toast('보관함에서 내보낸 파일(.json)이 아닙니다'); return false; }
        if (typeof win.importDrillPack !== 'function') { toast('지금은 가져올 수 없습니다'); return false; }
        var fs = foldersOf(pack);
        var f = new win.File([JSON.stringify(pack)], file.name || 'drillpack.json', {type: 'application/json'});
        return Promise.resolve(win.importDrillPack(f)).then(function () {
          /* 넣은 자료가 한 폴더면 그 폴더로 — 보관함 목록(libFilter)은 board.html 의 let 전역이라 이름으로 읽는다 */
          try { if (fs.length === 1 && fs[0] && typeof libFilter !== 'undefined') libFilter.folder = fs[0]; } catch (_) {}
          try { if (typeof win.renderDrillFiles === 'function') win.renderDrillFiles(); } catch (_) {}
          return true;
        });
      }, function () { toast('파일을 읽을 수 없습니다'); return false; });
    }
    function pick() {
      var inp = doc.createElement('input');
      inp.type = 'file'; inp.accept = '.json,application/json'; inp.id = 'vccImportFile'; inp.style.display = 'none';
      inp.onchange = function () { var f = inp.files && inp.files[0]; try { inp.remove(); } catch (_) {} if (f) run(f); };
      doc.body.appendChild(inp);
      inp.click();
    }
    function addRow(ov) {
      if (!ov || ov.querySelector('#vccImportRow') || !canWrite()) return;
      var grid = ov.querySelector('#vccGrid'); if (!grid || !grid.parentNode) return;
      var row = doc.createElement('div'); row.className = 'vcc-ex'; row.id = 'vccImportRow';
      row.innerHTML = '<span><b>파일에서 가져오기</b> 보관함에서 내보낸 파일(.json)을 넣습니다. 훈련 · 장면 · 설명 · 폴더가 그대로 들어옵니다.</span>'
        + '<button type="button" class="vcc-ex-go" id="vccImport">파일 고르기</button>';
      row.querySelector('button').onclick = function (e) {
        e.stopPropagation();
        var x = ov.querySelector('.vcc-x');   /* 창은 board.html 의 close() 로 닫는다(Esc 리스너도 같이 걷힌다) */
        if (x) x.click(); else { try { ov.remove(); } catch (_) {} }
        pick();   /* 누른 그 순간(사용자 동작) 안에서 파일 창을 연다 */
      };
      var ex = ov.querySelector('.vcc-ex');
      var after = ex || grid;
      after.parentNode.insertBefore(row, after.nextSibling);
    }

    /* ── 3.420 다른 워크스페이스로 복사 ── */
    var sendDiag = [];
    function note(e) { sendDiag.push(String(e && e.message || e)); if (sendDiag.length > 20) sendDiag.shift(); }
    function sync() { try { return win.parent && win.parent.PSSync || null; } catch (e) { note(e); return null; } }
    function me() { try { return typeof win.vaultBoardOwner === 'function' ? win.vaultBoardOwner() : null; } catch (e) { note(e); return null; } }
    function unlocked() { try { return typeof win.psVaultUnlocked === 'function' ? !!win.psVaultUnlocked() : true; } catch (e) { note(e); return false; } }
    function store() { return win.storage && win.storage.get && win.storage.set ? win.storage : null; }
    function readQ(uid) { var st = store(); return st ? Promise.resolve(st.get(SEND_KEY + uid)).then(function (r) { return sendList(r && r.value); }) : Promise.resolve([]); }
    function writeQ(uid, list) { var st = store(); return list.length ? st.set(SEND_KEY + uid, JSON.stringify(list)) : st.del(SEND_KEY + uid); }
    function targets() {
      var ps = sync(), o = me();
      if (!ps || !o || !ps.workspaces) return [];
      try { return sendTargets(ps.workspaces(), o.wid); } catch (e) { note(e); return []; }
    }
    /* ⋯ 메뉴의 «파일 내보내기(JSON)»가 만드는 그 묶음을 파일로 받지 않고 쥔다(자료 d 는 메뉴 안에만 있다 · board.html 그대로) */
    function grab(btn) {
      var U = win.URL, A = win.HTMLAnchorElement && win.HTMLAnchorElement.prototype, blob = null;
      var u0 = U.createObjectURL, c0 = A && A.click, t0 = win.toast;
      U.createObjectURL = function (b) { blob = b; return 'blob:ps-vault-send'; };
      if (A) A.click = function () { return undefined; };
      win.toast = function () { return undefined; };
      try { btn.click(); } catch (e) { note(e); }
      U.createObjectURL = u0; if (A) A.click = c0; win.toast = t0;
      if (!blob || !blob.text) return Promise.resolve(null);
      return blob.text().then(function (t) { return cleanPack(JSON.parse(t)); }).then(null, function (e) { note(e); return null; });
    }
    function sheet(pack, list) {
      var old = doc.getElementById('psVaultSend'); if (old) old.remove();
      var name = sendName(pack);
      var ov = doc.createElement('div'); ov.id = 'psVaultSend';
      ov.style.cssText = 'position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:rgba(8,12,16,.55);padding:16px';
      var card = doc.createElement('div');
      card.style.cssText = 'width:min(360px,100%);max-height:80vh;overflow:auto;background:var(--panel,#141a22);color:var(--txt,#fff);border:1px solid var(--line,#2a3442);border-radius:14px;padding:18px;box-shadow:0 16px 40px rgba(0,0,0,.5);font-family:inherit';
      function line(tag, text, css) { var el = doc.createElement(tag); el.textContent = text; el.style.cssText = css; card.appendChild(el); return el; }
      function button(text, primary, fn) {
        var b = doc.createElement('button'); b.type = 'button'; b.textContent = text;
        b.style.cssText = 'display:block;width:100%;min-height:44px;margin-top:8px;padding:10px 12px;border-radius:10px;font:600 14px/1.3 inherit;cursor:pointer;text-align:left;border:1px solid var(--line,#2a3442);'
          + (primary ? 'background:var(--blue,var(--ps-navy,#14213D));color:#fff;text-align:center' : 'background:var(--panel2,#1b232e);color:var(--txt,#fff)');
        b.onclick = fn; card.appendChild(b); return b;
      }
      function close() { ov.remove(); }
      line('div', '어디로 복사할까요?', 'font-size:15px;font-weight:800');
      line('div', '«' + name + '»', 'font-size:13px;opacity:.75;margin:4px 0 6px');
      list.forEach(function (t) {
        button(t.label, false, function () { put(pack, t, name).then(function (ok) { if (ok) done(t); else { close(); toast('복사하지 못했습니다 · 잠시 뒤 다시 해 주세요'); } }); }).setAttribute('data-vs-to', t.id);
      });
      button('취소', false, close).style.textAlign = 'center';
      function done(t) {
        card.textContent = '';
        line('div', '복사할 준비가 됐습니다', 'font-size:15px;font-weight:800');
        line('div', '«' + t.label + '»의 보관함을 이 기기에서 열면 들어옵니다. 원본은 그대로 남습니다.', 'font-size:13px;line-height:1.5;opacity:.8;margin:6px 0 4px');
        button('지금 그 워크스페이스로 가기', true, function () { close(); var ps = sync(); try { if (ps && ps.switchWorkspace) ps.switchWorkspace(t.id); } catch (e) { note(e); } }).setAttribute('data-vs-go', t.id);
        button('나중에', false, close).style.textAlign = 'center';
      }
      ov.onclick = function (e) { if (e.target === ov) close(); };
      ov.appendChild(card); doc.body.appendChild(ov);
    }
    function put(pack, t, name) {
      var o = me(), ps = sync(), from = '';
      if (!o || !store()) return Promise.resolve(false);
      try { from = wsLabel(ps && ps.activeWsObj && ps.activeWsObj()); } catch (e) { note(e); }
      return readQ(o.uid).then(function (q) { return writeQ(o.uid, sendAdd(q, {to: t.id, from: from, name: name, pack: pack}, Date.now())); })
        .then(function () { return readQ(o.uid); })
        .then(function (q) { return q.some(function (x) { return String(x.to) === t.id && x.name === name; }); }, function (e) { note(e); return false; });
    }
    /* ⋯ 를 누른 줄이 고른 것(둘 이상) 안에 있으면 고른 것 전부 */
    var menuId = null;
    doc.addEventListener('click', function (e) {
      var r = e.target && e.target.closest && e.target.closest('#drillFiles .vcard');
      menuId = r && r.__libId != null ? r.__libId : null;
    }, true);
    function many() {
      var M = win.PSVaultMulti, ids = [];
      try { ids = M && M.picked ? M.picked() : []; } catch (e) { note(e); }
      return (ids.length > 1 && menuId != null && ids.indexOf(menuId) >= 0) ? ids : null;
    }
    function grabMany(ids) {
      if (typeof win.libGet !== 'function') return Promise.resolve(null);
      return Promise.resolve().then(function () { return win.libGet(); })
        .then(function (lib) { return cleanPack(sendPick(lib, ids)); }).then(null, function (e) { note(e); return null; });
    }
    function addSend(menu) {
      if (!menu || menu.querySelector('[data-vs-send]')) return;
      var list = targets(); if (!list.length) return;
      var ids = many();
      var exp = null, bs = menu.querySelectorAll('button');
      for (var i = 0; i < bs.length; i++) if (bs[i].textContent === EXPORT_LABEL) exp = bs[i];
      if (!exp) return;
      var b = doc.createElement('button'); b.type = 'button'; b.textContent = ids ? sendManyLabel(ids.length) : SEND_LABEL; b.setAttribute('data-vs-send', ids ? String(ids.length) : '1');
      b.onclick = function (e) {
        e.stopPropagation();
        if (ids) { menu.remove(); grabMany(ids).then(function (pack) { if (pack) sheet(pack, list); else toast('고른 자료를 복사할 수 없습니다'); }); return; }
        grab(exp).then(function (pack) { if (pack) sheet(pack, list); else toast('이 자료는 복사할 수 없습니다'); });
      };
      menu.insertBefore(b, exp);
    }
    /* 받는 쪽 — 이 워크스페이스로 보낸 것이 있으면 보관함에 넣는다 */
    var arriving = false;
    function arrive() {
      var o = me();
      if (arriving || !o || !store() || !unlocked() || !canWrite() || typeof win.importDrillPack !== 'function') return Promise.resolve(0);
      arriving = true;
      return readQ(o.uid).then(function (q) {
        var r = sendTake(q, o.wid, Date.now());
        if (!r.take.length) return q.length !== r.rest.length ? writeQ(o.uid, r.rest).then(function () { return 0; }) : 0;
        var n = 0, from = r.take[0].from, chain = Promise.resolve();
        r.take.forEach(function (x) {
          chain = chain.then(function () {
            var again = me(); if (!again || again.uid !== o.uid || again.wid !== o.wid) throw new Error('owner changed');
            n += x.pack.drills.length;
            return win.importDrillPack(new win.File([JSON.stringify(x.pack)], 'vault-send.json', {type: 'application/json'}));
          });
        });
        return chain.then(function () { return writeQ(o.uid, r.rest); }).then(function () {
          try { if (typeof win.renderDrillFiles === 'function') win.renderDrillFiles(); } catch (e) { note(e); }
          toast((from ? '«' + from + '»에서 ' : '') + '복사한 자료 ' + n + '개가 보관함에 들어왔습니다');
          return n;
        });
      }).then(function (n) { arriving = false; return n; }, function (e) { arriving = false; note(e); return 0; });
    }
    /* 다른 계정이 이 기기에 남긴 대기 칸은 지운다 */
    function sweep() {
      var o = me(), st = store();
      if (!o || !st || !st.keys) return;
      Promise.resolve(st.keys(SEND_KEY)).then(function (ks) {
        (Array.isArray(ks) ? ks : []).forEach(function (k) { if (k.indexOf(SEND_KEY) === 0 && k !== SEND_KEY + o.uid) st.del(k); });
      }).then(null, note);
    }
    var tries = 0;
    function boot() {
      if (me() && unlocked()) { sweep(); arrive(); return; }
      if (tries++ < 60) win.setTimeout(boot, 1000);
    }
    /* 창은 body 의 자식으로 붙는다 — body 의 자식만 본다(줄은 창 안에 붙으니 이 감시를 다시 부르지 않는다) */
    var mo = new win.MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) {
        var add = recs[i].addedNodes;
        for (var j = 0; j < add.length; j++) { if (add[j] && add[j].id === 'vCreateChooser') addRow(add[j]); if (add[j] && add[j].id === 'vMenu') addSend(add[j]); }
      }
    });
    function start() { if (doc.body) mo.observe(doc.body, {childList: true}); win.setTimeout(boot, 1500); }
    if (doc.body) start(); else doc.addEventListener('DOMContentLoaded', start);
    /* 3.420 «선택» 단추(board-vault-multi.js)의 아래 띠가 부른다 — 고른 id 들을 한 묶음으로 */
    function sendIds(ids) {
      var list = targets();
      if (!list.length) { toast('복사할 다른 워크스페이스가 없습니다'); return Promise.resolve(false); }
      return grabMany(ids).then(function (pack) { if (pack) sheet(pack, list); else toast('고른 자료를 복사할 수 없습니다'); return !!pack; });
    }
    return {run: run, pick: pick, arrive: arrive, sendDiag: sendDiag, sendIds: sendIds};
  }

  var api = {copyItem:copyItem,cleanPack: cleanPack, foldersOf: foldersOf, MAX: MAX, sendAdd: sendAdd, sendTake: sendTake, sendTargets: sendTargets, sendList: sendList, sendPick: sendPick, sendName: sendName, sendManyLabel: sendManyLabel, SEND_KEY: SEND_KEY, SEND_LABEL: SEND_LABEL, EXPORT_LABEL: EXPORT_LABEL};
  if (typeof window !== 'undefined' && window.document) { try { api.mounted = mount(window); } catch (_) {} }
  return api;
});
