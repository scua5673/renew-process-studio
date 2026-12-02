/* 3.396 — 배치 줄(PSArrange · 사용자 12/2 «구역을 그리고 그 위 장비를 세우고 · 장비 간격이나 구역의 정가운데 · 다중 선택했을 때 한번에 돌릴 수 있게»).
   고르면 판 아래 가운데에 줄 하나(#psArrange)가 뜬다 — 훈련 만들기 화면에서도(예전엔 «배치 도구»가 숨어 정렬 · 회전 길이 없었다).
   · 정렬: 가로 줄 · 세로 줄 · 같은 간격 = 원래의 alignMulti(board-training-edit.js)
   · 간격: − N.Nm ＋ — 고른 것들을 긴 쪽 방향으로 가운데를 지킨 채 그 간격으로
   · 회전: 고른 장비를 한 번에 15°씩 = 원래의 rotateSel
   · 구역: 고른 구역(없으면 고른 것들을 모두 품은 가장 작은 구역)의 정가운데로 · 둘레에 같은 간격으로
   저장하는 것 없음(새 칸 · 새 키 없음). 순수 셈은 ringPlan · assign · gapPlan · zoneOf · bbox. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) { root.PSArrange = api; if (root.document) api.install(root); }
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  var ZONES = {rect:1, rectdash:1, rectline:1, ellipse:1};
  function isZone(d) { return !!d && ZONES[d.type] === 1 && Array.isArray(d.pts) && d.pts.length >= 2 && fin(d.pts[0]) && fin(d.pts[1]); }
  function fin(p) { return !!p && Number.isFinite(p.x) && Number.isFinite(p.y); }
  function bbox(d) {
    var a = d.pts[0], b = d.pts[1], x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    return {x0:x0, y0:y0, x1:x1, y1:y1, w:x1-x0, h:y1-y0, cx:(x0+x1)/2, cy:(y0+y1)/2, round:d.type === 'ellipse'};
  }
  function inside(b, p, pad) {
    pad = pad || 0;
    if (b.round) { var rx = b.w/2 + pad, ry = b.h/2 + pad; if (rx <= 0 || ry <= 0) return false; var u = (p.x-b.cx)/rx, v = (p.y-b.cy)/ry; return u*u + v*v <= 1; }
    return p.x >= b.x0-pad && p.x <= b.x1+pad && p.y >= b.y0-pad && p.y <= b.y1+pad;
  }
  /* 고른 점들을 모두 품은 가장 작은 구역 — 테두리에 걸친 것도 품은 것으로(pad) */
  function zoneOf(drawings, pts, pad) {
    var best = null, area = Infinity;
    (drawings || []).forEach(function (d) {
      if (!isZone(d)) return; var b = bbox(d); if (b.w < 1 || b.h < 1) return;
      if (!pts.length || !pts.every(function (p) { return inside(b, p, pad == null ? 12 : pad); })) return;
      var a = b.w * b.h; if (a < area) { area = a; best = d; }
    });
    return best;
  }
  /* 사각형 변 하나에 n칸을 고르게(양 끝 빼고 안쪽 k개) */
  function between(ax, ay, bx, by, k) { var out = []; for (var i = 1; i <= k; i++) out.push({x:ax+(bx-ax)*i/(k+1), y:ay+(by-ay)*i/(k+1)}); return out; }
  /* 구역 둘레의 n자리 — 사각형은 네 모서리를 꼭 쓰고 남은 수를 변 길이에 맞춰 나눈다(마주 보는 변은 같은 수 · 홀수 하나는 위 변),
     넷보다 적으면 둘레를 고르게, 원 · 타원은 각도를 고르게(맨 위부터) */
  function ringPlan(b, n) {
    var out = [], i;
    if (!(n > 0)) return out;
    if (b.round) { for (i = 0; i < n; i++) { var t = -Math.PI/2 + i*2*Math.PI/n; out.push({x:b.cx+Math.cos(t)*b.w/2, y:b.cy+Math.sin(t)*b.h/2}); } return out; }
    if (n < 4) {
      var per = 2*(b.w+b.h);
      for (i = 0; i < n; i++) {
        var s = per*i/n;
        if (s < b.w) out.push({x:b.x0+s, y:b.y0});
        else if (s < b.w+b.h) out.push({x:b.x1, y:b.y0+(s-b.w)});
        else if (s < 2*b.w+b.h) out.push({x:b.x1-(s-b.w-b.h), y:b.y1});
        else out.push({x:b.x0, y:b.y1-(s-2*b.w-b.h)});
      }
      return out;
    }
    var k = n-4, half = Math.floor(k/2), odd = k%2, bestA = 0, bestD = Infinity;
    for (var a = 0; a <= half; a++) { var d = Math.abs(b.w/(a+1) - b.h/(half-a+1)); if (d < bestD - 1e-9) { bestD = d; bestA = a; } }
    var hN = bestA, vN = half-bestA;
    out.push({x:b.x0,y:b.y0},{x:b.x1,y:b.y0},{x:b.x1,y:b.y1},{x:b.x0,y:b.y1});
    out = out.concat(between(b.x0,b.y0,b.x1,b.y0,hN+odd), between(b.x0,b.y1,b.x1,b.y1,hN), between(b.x0,b.y0,b.x0,b.y1,vN), between(b.x1,b.y0,b.x1,b.y1,vN));
    return out;
  }
  /* 가장 덜 움직이게 짝짓기 — 가까운 쌍부터 */
  function assign(points, targets) {
    var pairs = [], i, j;
    for (i = 0; i < points.length; i++) for (j = 0; j < targets.length; j++) { var dx = points[i].x-targets[j].x, dy = points[i].y-targets[j].y; pairs.push([dx*dx+dy*dy, i, j]); }
    pairs.sort(function (a, b) { return a[0]-b[0] || a[1]-b[1] || a[2]-b[2]; });
    var out = new Array(points.length), usedP = {}, usedT = {};
    pairs.forEach(function (p) { if (usedP[p[1]] || usedT[p[2]]) return; usedP[p[1]] = usedT[p[2]] = 1; out[p[1]] = targets[p[2]]; });
    return out;
  }
  /* 긴 쪽 방향 · 지금 평균 간격 */
  function spread(pts) {
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
    var rx = Math.max.apply(null, xs)-Math.min.apply(null, xs), ry = Math.max.apply(null, ys)-Math.min.apply(null, ys);
    var axis = rx >= ry ? 'x' : 'y';
    return {axis:axis, gap:pts.length > 1 ? (axis === 'x' ? rx : ry)/(pts.length-1) : 0};
  }
  /* 간격 맞추기 — 긴 쪽 방향 차례 그대로, 가운데를 지킨 채 gap 마다. 다른 쪽 좌표는 그대로 */
  function gapPlan(pts, gap) {
    if (pts.length < 2 || !(gap > 0)) return [];
    var sp = spread(pts), ax = sp.axis, order = pts.map(function (p, i) { return i; }).sort(function (a, b) { return pts[a][ax]-pts[b][ax] || a-b; });
    var mid = (pts[order[0]][ax]+pts[order[order.length-1]][ax])/2, first = mid-gap*(pts.length-1)/2, out = new Array(pts.length);
    order.forEach(function (idx, k) { var t = {x:pts[idx].x, y:pts[idx].y}; t[ax] = first+gap*k; out[idx] = t; });
    return out;
  }
  function stepGap(m, dir) { var v = Math.round(m*2)/2; if (Math.abs(v-m) < 0.01) v += dir*0.5; else v = dir > 0 ? Math.ceil(m*2)/2 : Math.floor(m*2)/2; return Math.max(0.5, Math.min(60, v)); }

  var CSS = '#psArrange{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:4px;max-width:calc(100% - 16px);padding:5px 6px;border-radius:14px;background:#111827;color:#fff;box-shadow:0 6px 22px rgba(0,0,0,.28);font:600 12.5px/1 Pretendard,system-ui,sans-serif;white-space:nowrap;overflow-x:auto;scrollbar-width:none;touch-action:pan-x}' +
    '#psArrange[hidden]{display:none}#psArrange::-webkit-scrollbar{display:none}' +
    '#psArrange .pa-g{display:flex;align-items:center;gap:2px;padding:0 4px}#psArrange .pa-g[hidden]{display:none}#psArrange .pa-g+.pa-g{border-left:1px solid rgba(255,255,255,.18);padding-left:8px}' +
    '#psArrange .pa-l{opacity:.62;font-weight:600;margin-right:4px}' +
    '#psArrange button{all:unset;box-sizing:border-box;min-width:34px;height:34px;padding:0 9px;border-radius:9px;text-align:center;cursor:pointer;color:#fff;font:inherit}' +
    '#psArrange button:hover{background:rgba(255,255,255,.14)}#psArrange button:active{background:rgba(255,255,255,.24)}#psArrange button:focus-visible{outline:2px solid #7dd3fc}' +
    '#psArrange button[disabled]{opacity:.35;cursor:default;background:none}' +
    '#psArrange .pa-v{min-width:46px;text-align:center;font-variant-numeric:tabular-nums}' +
    '@media(pointer:coarse){#psArrange button{min-width:44px;height:44px}}';

  function install(win) {
    var doc = win.document;
    if (!doc || win.__psArrangeOn) return; win.__psArrangeOn = true;
    function boot() {
      var stage = doc.getElementById('boardStage'); if (!stage || typeof win.updateDelUI !== 'function') return;
      var st = doc.createElement('style'); st.id = 'ps-arrange-css'; st.textContent = CSS; doc.head.appendChild(st);
      var bar = doc.createElement('div'); bar.id = 'psArrange'; bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', '배치');
      bar.innerHTML = '<div class="pa-g" data-g="align"><span class="pa-l">정렬</span><button type="button" data-a="rowY">가로 줄</button><button type="button" data-a="colX">세로 줄</button><button type="button" data-a="dist">같은 간격</button></div>' +
        '<div class="pa-g" data-g="gap"><span class="pa-l">간격</span><button type="button" data-a="gap-" aria-label="간격 좁게">−</button><span class="pa-v" data-gap aria-live="polite"></span><button type="button" data-a="gap+" aria-label="간격 넓게">＋</button></div>' +
        '<div class="pa-g" data-g="rot"><span class="pa-l">회전</span><button type="button" data-a="rot-" aria-label="왼쪽으로 15도">⟲</button><button type="button" data-a="rot+" aria-label="오른쪽으로 15도">⟳</button></div>' +
        '<div class="pa-g" data-g="zone"><span class="pa-l">구역</span><button type="button" data-a="zc">정가운데</button><button type="button" data-a="zr">둘레에 세우기</button></div>';
      stage.appendChild(bar);
      var body = doc.body;
      function S() { return typeof state !== 'undefined' ? state : null; }
      function picked() { return typeof multiSel !== 'undefined' && multiSel.length ? multiSel.slice() : (typeof sel !== 'undefined' && sel && sel.ref ? [sel.ref] : []); }
      function editable() { var s = S(); return !!s && !(win.psPhoneBoardReadOnly && win.psPhoneBoardReadOnly()) && !s.boardLocked && !win.__vaultReadOnly && !win.__animExport && !doc.getElementById('psRoHide') && !body.classList.contains('comm-viewing') && !body.classList.contains('focus-board') && !body.classList.contains('meet-mode') && !(win.communityBoardReadOnly && win.communityBoardReadOnly()) && !(typeof animPlaying !== 'undefined' && animPlaying); }
      function m2u() { return typeof win.M2U === 'function' ? win.M2U(1) : (typeof M2U === 'function' ? M2U(1) : 10); }
      /* 지금 고른 것에서: 옮길 토큰(선수 · 장비 · 공) · 장비 · 구역 */
      function read() {
        var s = S(), a = picked(), toks = a.filter(function (o) { return o && !o.locked && Number.isFinite(o.x) && Number.isFinite(o.y); });
        var eq = a.filter(function (o) { return s.equipment.indexOf(o) >= 0; });
        var zs = a.filter(function (o) { return s.drawings.indexOf(o) >= 0 && isZone(o); });
        var zone = zs.length === 1 ? zs[0] : null;
        if (!zone && !zs.length && eq.length && toks.length) zone = zoneOf(s.drawings, toks);
        return {all:a, toks:toks, eq:eq, zone:zone, movers:toks.filter(function (o) { return o !== zone; })};
      }
      function sync() {
        var ok = editable() && S().tool === 'move', r = ok ? read() : null;
        var g = {align:false, gap:false, rot:false, zone:false};
        if (r) {
          g.align = r.toks.length >= 2; g.gap = r.toks.length >= 2;
          g.rot = r.eq.length >= 1 && (r.all.length >= 2 || !!r.zone);
          g.zone = !!r.zone && r.movers.length >= 1 && (r.eq.length >= 1 || r.all.indexOf(r.zone) >= 0);
        }
        var any = g.align || g.gap || g.rot || g.zone;
        Object.keys(g).forEach(function (k) { bar.querySelector('[data-g="'+k+'"]').hidden = !g[k]; });
        if (any) {
          bar.querySelector('[data-a="dist"]').disabled = r.toks.length < 3;
          bar.querySelector('[data-a="zr"]').disabled = r.movers.length < 2;
          if (g.gap) bar.querySelector('[data-gap]').textContent = (spread(r.toks).gap/m2u()).toFixed(1)+'m';
        }
        if (bar.hidden !== !any) bar.hidden = !any;
        if (any) place();
      }
      /* 판 아래의 떠 있는 도구 줄(도크 · 옵션 띠)에 가리지 않게 그 위로 */
      function place() {
        var sr = stage.getBoundingClientRect(), top = sr.bottom;
        ['ps-command-dock', 'ps-dock', 'ps-df-opts', 'ps-df-tray'].forEach(function (id) { var e = doc.getElementById(id); if (!e) return; var q = e.getBoundingClientRect(); if (q.height > 0 && q.top < sr.bottom && q.bottom > sr.top + sr.height/2) top = Math.min(top, q.top); });
        var v = Math.round(sr.bottom - top + 10) + 'px'; if (bar.style.bottom !== v) bar.style.bottom = v;
      }
      function done(msg) {
        win.renderTokens(); if (typeof win.renderDrawings === 'function') win.renderDrawings(); win.updateDelUI();
        if (typeof win.autoSaveAnimFrame === 'function') win.autoSaveAnimFrame();
        win.boardSaveLive(); sync(); if (msg && typeof win.toast === 'function') win.toast(msg);
      }
      function moveTo(items, targets) {
        var moved = 0; items.forEach(function (o, i) { var t = targets[i]; if (!t) return; if (Math.abs(o.x-t.x)+Math.abs(o.y-t.y) > 1e-6) moved++; o.x = Math.round(t.x*100)/100; o.y = Math.round(t.y*100)/100; });
        return moved;
      }
      function act(a) {
        if (!editable()) return; var r = read();
        if (a === 'rowY' || a === 'colX') { if (r.toks.length >= 2) win.alignMulti(a); return; }
        if (a === 'dist') { if (r.toks.length < 3) return; var wa = spread(r.toks).axis, v = S().orientation === 'v'; win.alignMulti(((wa === 'x') !== v) ? 'distX' : 'distY'); return; }
        if (a === 'rot-' || a === 'rot+') { if (!r.eq.length) return;
          if (r.all.length === 1) { win.pushUndo(); win.rotateSel(a === 'rot+' ? 15 : -15); }
          else { var keep = multiSel, only = r.eq.filter(function (o) { return !o.locked; }); if (!only.length) return; multiSel = only; try { win.rotateSel(a === 'rot+' ? 15 : -15); } finally { multiSel = keep; } win.updateDelUI(); }
          if (typeof win.autoSaveAnimFrame === 'function') win.autoSaveAnimFrame(); return; }
        if (a === 'gap-' || a === 'gap+') { if (r.toks.length < 2) return;
          var u = m2u(), m = stepGap(spread(r.toks).gap/u, a === 'gap+' ? 1 : -1), plan = gapPlan(r.toks, m*u);
          win.pushUndo(); moveTo(r.toks, plan); done('간격 '+m.toFixed(1)+'m'); return; }
        if (!r.zone || !r.movers.length) return;
        var b = bbox(r.zone);
        if (a === 'zc') {
          var xs = r.movers.map(function (o) { return o.x; }), ys = r.movers.map(function (o) { return o.y; });
          var dx = b.cx-(Math.min.apply(null, xs)+Math.max.apply(null, xs))/2, dy = b.cy-(Math.min.apply(null, ys)+Math.max.apply(null, ys))/2;
          if (Math.abs(dx)+Math.abs(dy) < 1e-6) { if (typeof win.toast === 'function') win.toast('이미 구역 정가운데입니다'); return; }
          win.pushUndo(); r.movers.forEach(function (o) { o.x = Math.round((o.x+dx)*100)/100; o.y = Math.round((o.y+dy)*100)/100; }); done('구역 정가운데로 옮겼습니다'); return; }
        if (a === 'zr') { if (r.movers.length < 2) return;
          var targets = assign(r.movers, ringPlan(b, r.movers.length));
          win.pushUndo(); moveTo(r.movers, targets); done('구역 둘레에 '+r.movers.length+'개를 같은 간격으로 세웠습니다'); } }
      bar.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      bar.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('button[data-a]'); if (!b || b.disabled) return; e.preventDefault(); e.stopPropagation(); act(b.getAttribute('data-a')); });
      ['updateDelUI', 'loadSnap', 'setView'].forEach(function (name) { var old = win[name]; if (typeof old !== 'function') return; win[name] = function () { var out = old.apply(this, arguments); try { sync(); } catch (e) { api.fail = e; } return out; }; });
      new win.MutationObserver(function () { try { sync(); } catch (e) { api.fail = e; } }).observe(body, {attributes:true, attributeFilter:['class']});
      api.sync = sync; sync();
    }
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
  }
  var api = {isZone:isZone, bbox:bbox, inside:inside, zoneOf:zoneOf, ringPlan:ringPlan, assign:assign, spread:spread, gapPlan:gapPlan, stepGap:stepGap, install:install, fail:null};
  return api;
});
