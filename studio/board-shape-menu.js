/* PROCESS STUDIO — 도형 오른쪽 클릭 메뉴 · «맨 뒤» 단추(3.141, 제보 0a1f6e9d 박수빈 «도형 우클릭 시 굵기 · 투명도 조절 및 맨 뒤 기능»).
   - 선 · 사각형 · 원 · 화살표 · 다각형 같은 그림을 마우스 오른쪽 클릭(맥은 ⌃클릭도)하면 그 자리에 작은 창:
     굵기 · 투명도 슬라이더(그 도형에만 — 새로 그릴 기본값은 안 바꾼다) · 맨 앞 · 맨 뒤 · 삭제 · (도구 막대의 «선 스타일»이 보이면) 더 보기.
     여럿을 골라 둔 채 그중 하나를 누르면 묶음 전체에. 글(텍스트)은 순서 · 삭제만.
   - 선택 패널(.sel-ctl)의 «맨 앞» 옆에 «맨 뒤»(#backSelBtn) — 터치 기기(아이패드)의 길. 보이고 숨는 건 «맨 앞»과 같이(updateDelUI 를 감싼다),
     도크 배치의 «더보기» 규칙도 «맨 앞»과 같은 선택자로 따라간다.
   - 그림 요소 ↔ 자료는 drawingEl 을 감싸 g.__psD 로 잇는다(drawLayer 의 자식 차례에 기대지 않는다).
   - 본문보다 먼저 읽히고 DOMContentLoaded 에 건다. renderTokens 는 부르지 않는다(3.120 함정). board.html 은 <script> 한 줄.
   - 3.311 — 그리기 도구 제보 묶음(같은 제보자 11/17): 끝 모양 기본값을 화살표 · 선 집안으로(headDefault …, b2007df6) · 토큰 안의 화살 머리는 가장자리에(trimTip, dd59a8b4)
     · «점선 · 선 스타일…»로 연 창은 고른 그림에만(__psLsSelOnly, f2b9c41a). 채움 «없음»(43d6b2af)은 board.html 의 그리기 · 창. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSShapeMenu = api;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  var NAMES = { pass: '패스', run: '달리기', dribble: '드리블', shot: '슛', line: '선', dashline: '점선', free: '자유 선', rect: '사각형', rectline: '사각형', rectdash: '사각형', ellipse: '원', poly: '다각형', link: '연결선', text: '글' };
  var LW = [0.5, 3, 0.1], OP = [0.2, 1, 0.05];
  function round(v, step) { return Math.round(v / step) / Math.round(1 / step); }
  function clamp(v, r, def) { v = +v; if (!isFinite(v)) return def; return round(Math.max(r[0], Math.min(r[1], v)), r[2]); }
  function clampLw(v) { return clamp(v, LW, 1); }
  function clampOp(v) { return clamp(v, OP, 1); }
  function name(d) { if (!d) return '도형'; if (d.grid) return '그리드'; return NAMES[d.type] || '도형'; }
  function isText(d) { return !!d && d.type === 'text'; }
  // 오른쪽 클릭 — 토큰 정보 창(2.975)과 같은 판정: 마우스 오른쪽 단추, 맥은 ⌃+왼쪽
  function isRightClick(e, mac) {
    if (!e || e.pointerType !== 'mouse') return false;
    return e.button === 2 || (e.button === 0 && !!e.ctrlKey && !e.metaKey && !!mac);
  }
  // 눌린 요소에서 그림 자료를 찾는다: drawingEl 이 붙인 __psD 를 위로 올라가며(지금 판에 있는 것만).
  // 표식이 없으면(본문이 부팅 중 그린 것 — 감싸기 전) drawLayer 바로 아래 g 의 차례로(renderDrawings 는 drawings 차례대로 붙인다).
  function findDrawing(target, drawings, layer) {
    var n = target, k = 0, top = null;
    while (n && k++ < 14) {
      if (n.__psD && drawings && drawings.indexOf(n.__psD) >= 0) return n.__psD;
      if (layer && n.parentNode === layer) top = n;
      n = n.parentNode;
    }
    if (top && layer && drawings && layer.children && layer.children.length === drawings.length) {
      var i = Array.prototype.indexOf.call(layer.children, top);
      if (i >= 0 && drawings[i]) return drawings[i];
    }
    return null;
  }
  // 메뉴가 다룰 그림들: 둘 이상 골라 둔 묶음 안의 것을 누르면 묶음의 그림 전부, 아니면 그것 하나
  function targets(d, multiSel, drawings) {
    if (!d) return [];
    if (multiSel && multiSel.length >= 2 && multiSel.indexOf(d) >= 0) {
      var a = multiSel.filter(function (o) { return drawings && drawings.indexOf(o) >= 0; });
      if (a.length) return a;
    }
    return [d];
  }
  // 3.254 — 선 모양(제보 2456db8e «연결선 · 다각형 · 원 도형도 점선 모드»). 실선 · 점선 · 둥근 점선을 모든 그림이 같은 말로 읽고 쓴다.
  // 점선 도구(dashline · rectdash)와 선수 이동(run)은 처음부터 점선이다 — 점선 도구를 실선으로 고르면 solid 표식(옛 판은 모르는 키라 그대로 점선).
  // 선수 이동(run)은 «점선 화살표»라는 뜻이라 실선으로 바꾸지 않는다. 글(text)은 선이 없다.
  var DASHED = /^(dashline|rectdash|run)$/;
  function lineStyleOf(d) { if (!d) return 'solid'; if (d.dot) return 'dot'; if (d.dash || (DASHED.test(d.type) && !d.solid)) return 'dash'; return 'solid'; }
  function setLineStyle(d, v) {
    if (!d || d.type === 'text' || !/^(solid|dash|dot)$/.test(v)) return false;
    var before = lineStyleOf(d);
    delete d.dot; delete d.dash; delete d.solid;
    if (v === 'dot') d.dot = true;
    else if (v === 'dash') { if (!DASHED.test(d.type)) d.dash = true; }
    else if (d.type === 'dashline' || d.type === 'rectdash') d.solid = true;
    return lineStyleOf(d) !== before;
  }
  // 그림에 쓸 stroke-dasharray(굵기 배수 lw) — 없으면 실선. 연결선 · 다각형이 2.681 부터 쓰던 값과 같다.
  function dashArray(style, lw) { lw = +lw || 1; return style === 'dot' ? '0.1 ' + (12 * lw).toFixed(1) : style === 'dash' ? (11 * lw) + ' ' + (8 * lw) : null; }
  // 3.311 — 끝 모양 기본값은 도구 집안마다(제보 b2007df6 «화살표에서 끝 모양을 고르면 직선 · 점선에도 화살표가 나온다»).
  // 화살표 집안(pass · run · dribble · shot)은 state.drawHead(예전 그대로 — 없으면 화살), 선 집안(line · dashline)은 state.drawHeadLine(없으면 없음).
  // 저장본에는 그림마다 d.head 로 적히므로(2.902) 옛 자료 · 다른 기기는 그대로 읽는다.
  var HEAD_LINE = /^(line|dashline)$/;
  function headFamily(tool) { return HEAD_LINE.test(String(tool || '')) ? 'line' : 'arrow'; }
  function headDefault(state, tool) { if (!state) return undefined; var v = headFamily(tool) === 'line' ? state.drawHeadLine : state.drawHead; return v || undefined; }
  function headShown(state, tool) { return headDefault(state, tool) || (headFamily(tool) === 'line' ? 'none' : 'arrow'); }
  function setHeadDefault(state, tool, v) { if (!state) return; if (headFamily(tool) === 'line') state.drawHeadLine = v; else state.drawHead = v; }
  // 3.311 — 토큰에 묶였거나 토큰 안에 든 끝의 화살 머리는 토큰 가장자리에(제보 dd59a8b4 «화살표로 토큰과 토큰을 이으면 머리가 가려진다»).
  // tip = 끝점, from = 그 끝으로 들어오는 쪽(곡선이면 제어점), center · radius = 토큰. 끝이 토큰 밖이면 그대로. 자료(d.pts)는 안 바꾼다 — 그릴 때만.
  function trimTip(tip, from, center, radius, gap) {
    if (!tip || !center || !(radius > 0)) return tip; gap = +gap || 0;
    var R = radius + gap, px = tip.x - center.x, py = tip.y - center.y, pl = Math.hypot(px, py);
    if (pl > R) return tip;
    var dx = from ? tip.x - from.x : 0, dy = from ? tip.y - from.y : 0, len = Math.hypot(dx, dy);
    if (!(len > 1e-6)) {                                     // 들어오는 쪽을 모르면 중심에서 끝 쪽으로 밀어낸다
      if (!(pl > 1e-6)) return { x: center.x + R, y: center.y };
      return { x: center.x + px / pl * R, y: center.y + py / pl * R };
    }
    var ux = dx / len, uy = dy / len;                        // 선이 들어오는 방향(단위)
    var b = px * ux + py * uy, c = pl * pl - R * R, disc = b * b - c;   // |tip − u·t − center| = R 의 t
    var t = disc >= 0 ? b + Math.sqrt(disc) : 0;
    if (!(t > 0)) return { x: center.x + ux * R, y: center.y + uy * R };
    return { x: tip.x - ux * t, y: tip.y - uy * t };
  }
  // 3.391 — 로빙 곡선은 토큰 위로(제보 2c7a6efe «로빙패스는 화살표가 토큰보다 앞에 그려져야»). 공은 떠서 선수 위를 지나간다.
  // 본문 drawingEl 이 로빙(d.front!==false)의 곡선 · 머리 · 선택 빛을 g.lob-air(누르기 없음)로 묶어 두면, 여기서 #lobFrontLayer
  // (tokenLayer 바로 위 · 앞 글 층 아래)로 옮긴다. 그림 g(누르는 선 · 바닥 그림자 · 손잡이)는 drawLayer 제자리라
  // 그림 차례(drawLayer 자식 = state.drawings) · 누르기 · 곡선 밑 선수 잡기 · 내보내기 경계는 그대로다.
  // g 를 끄는 동안의 transform 과 투명도(op · 장면 사이 _fade)는 옮긴 묶음이 따라간다. «맨 뒤»는 d.front=false → 토큰 아래(예전 그림).
  function lobFront(win) {
    var doc = win.document, NS = 'http://www.w3.org/2000/svg', seen = null, mo = null;
    function mirror(g, a) {
      ['transform', 'opacity'].forEach(function (k) { var v = g.getAttribute(k); if (v == null) { if (a.hasAttribute(k)) a.removeAttribute(k); } else if (a.getAttribute(k) !== v) a.setAttribute(k, v); });
      var st = g.style || {}, as = a.style; if (as) { if (as.display !== (st.display || '')) as.display = st.display || ''; if (as.visibility !== (st.visibility || '')) as.visibility = st.visibility || ''; }
    }
    function airOf(g) { for (var c = g.firstElementChild; c; c = c.nextElementSibling) if (c.classList && c.classList.contains('lob-air')) return c; return null; }
    function place() {
      var tl = doc.getElementById('tokenLayer'), P = tl && tl.parentNode; if (!P) return null;
      var L = doc.getElementById('lobFrontLayer');
      if (!L) { L = doc.createElementNS(NS, 'g'); L.setAttribute('id', 'lobFrontLayer'); L.setAttribute('pointer-events', 'none'); }
      if (L.parentNode !== P || L.previousElementSibling !== tl) P.insertBefore(L, tl.nextSibling);
      return L;
    }
    function watch(dl) {
      if (seen === dl || typeof win.MutationObserver !== 'function') return;
      if (!mo) mo = new win.MutationObserver(function (recs) {
        var again = false;
        recs.forEach(function (r) {
          if (r.type !== 'attributes') { again = true; return; }
          var a = r.target.__psLobAir; if (a && a.__psLobOf === r.target && a.parentNode && a.parentNode !== r.target) mirror(r.target, a);
        });
        if (again) sync();
      });
      mo.disconnect(); mo.observe(dl, { childList: true, subtree: true, attributes: true, attributeFilter: ['transform', 'opacity', 'style'] }); seen = dl;
    }
    function sync() {
      var dl = doc.getElementById('drawLayer'), L = place(); if (!dl || !L) return;
      watch(dl);
      Array.prototype.slice.call(L.children).forEach(function (a) { var g = a.__psLobOf; if (!g || g.parentNode !== dl || g.__psLobAir !== a) L.removeChild(a); });   // 지워졌거나 새로 그려진 그림의 옛 곡선
      var want = [];
      Array.prototype.forEach.call(dl.children, function (g) {
        var a = airOf(g); if (a) { a.__psLobOf = g; g.__psLobAir = a; }
        a = g.__psLobAir; if (a && a.__psLobOf === g) { mirror(g, a); want.push(a); }
      });
      var same = L.children.length === want.length;
      for (var i = 0; same && i < want.length; i++) if (L.children[i] !== want[i]) same = false;
      if (!same) want.forEach(function (a) { L.appendChild(a); });   // 그림 차례 그대로
    }
    return { sync: sync, place: place, fail: null };   // fail = 마지막으로 던진 것(감싼 자리의 catch 가 적는다 — 시험 · 진단용)
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // 창 자리: 누른 점 오른쪽 아래, 화면을 벗어나면 안쪽으로
  function place(x, y, w, h, vw, vh) {
    var left = x + 6, top = y + 6;
    if (left + w > vw - 8) left = Math.max(8, x - w - 6);
    if (top + h > vh - 8) top = Math.max(8, vh - h - 8);
    return { left: left, top: top };
  }

  function resetDrawings(frames,index,items){
    var result={frames:frames.slice(),changed:0,skipped:0};
    function copy(o){return JSON.parse(JSON.stringify(o));}
    function signature(o){return JSON.stringify([o.type,!!o.grid,!!o.closed,(o.pts||[]).length,o.type==='text'?o.text:null,o.ids||null]);}
    function same(a,b){var x=Object.assign({},a),y=Object.assign({},b);delete x._sceneId;delete y._sceneId;return JSON.stringify(x)===JSON.stringify(y);}
    for(var i=index+1;i<frames.length;i++){
      var ds=(frames[i].snap&&frames[i].snap.drawings||[]).slice(),changed=false;
      items.forEach(function(d){
        var at=ds.findIndex(function(q){return d._sceneId&&q._sceneId===d._sceneId;});
        if(at<0){var possible=[];ds.forEach(function(q,j){if(!q._sceneId&&signature(q)===signature(d))possible.push(j);});
          if(possible.length>1){var exact=possible.filter(function(j){return same(ds[j],d);});if(exact.length!==1){result.skipped++;return;}possible=exact;}
          if(possible.length===1)at=possible[0];
        }
        if(at<0)ds.push(copy(d));else ds[at]=copy(d);changed=true;result.changed++;
      });
      if(changed){result.frames[i]=Object.assign({},frames[i],{snap:Object.assign({},frames[i].snap,{drawings:ds})});delete result.frames[i].thumb;}
    }
    return result;
  }

  // 3.282 — 지운 그림은 이 장면부터 뒤로도 지운다(제보 74e59fd4 «장면마다 일일이 해당 도형을 삭제해야 하는 번거로움»).
  // 3.254 «계속 강조» · 3.271 «시야»와 같은 규칙: 장면 index 에서 지운 그림을 뒤 장면에서 찾아 지우고, 그 그림이 없는 장면(뒤에서 따로 지웠다 다시 둔 곳)을 만나면 거기서 멈춘다.
  // 같은 그림 = 같은 _sceneId(뒤 장면에서 옮겨 두었어도 같은 그림). 옛 자료(_sceneId 없음)는 모양이 하나로 가려질 때만 — 가릴 수 없으면 남긴다(skipped).
  // 고쳐 쓰지 않는다: 바뀐 장면만 새 객체(되돌리기 기록이 옛 장면을 들고 있다). 반환 last = 지운 마지막 장면 번호(0부터, 없으면 index).
  function removeDrawings(frames,index,items){
    var result={frames:frames.slice(),changed:0,skipped:0,last:index};
    function signature(o){return JSON.stringify([o.type,!!o.grid,!!o.closed,(o.pts||[]).length,o.type==='text'?o.text:null,o.ids||null]);}
    function same(a,b){var x=Object.assign({},a),y=Object.assign({},b);delete x._sceneId;delete y._sceneId;return JSON.stringify(x)===JSON.stringify(y);}
    function find(ds,d){
      var at=ds.findIndex(function(q){return d._sceneId&&q._sceneId===d._sceneId;});
      if(at>=0)return at;
      var possible=[];ds.forEach(function(q,j){if(!q._sceneId&&signature(q)===signature(d))possible.push(j);});
      if(possible.length>1){possible=possible.filter(function(j){return same(ds[j],d);});if(possible.length!==1)return -2;}
      return possible.length===1?possible[0]:-1;
    }
    var live=items.map(function(){return true;});
    for(var i=index+1;i<frames.length;i++){
      var f=frames[i];if(!f)break;
      var ds=(f.snap&&f.snap.drawings||[]).slice(),hit=false;
      items.forEach(function(d,n){
        if(!live[n]||!d)return;
        var at=find(ds,d);
        if(at<0){if(at===-2)result.skipped++;live[n]=false;return;}
        ds.splice(at,1);hit=true;result.changed++;
      });
      if(hit){result.frames[i]=Object.assign({},f,{snap:Object.assign({},f.snap,{drawings:ds})});delete result.frames[i].thumb;result.last=i;}
      if(!live.some(Boolean))break;
    }
    return result;
  }

  // Position only: preserve each scene's text, style, identity and intentional absence.
  function positionTexts(frames,index,items){
    var out={frames:frames.slice(),changed:0,skipped:0};
    items=items.filter(function(d){return isText(d)&&d.pts&&d.pts[0]&&Number.isFinite(d.pts[0].x)&&Number.isFinite(d.pts[0].y);});
    frames.forEach(function(f,i){
      if(i===index)return;
      var ds=(f.snap&&f.snap.drawings||[]).slice(),changed=false;
      items.forEach(function(d){
        var candidates=[];
        ds.forEach(function(q,j){if(isText(q)&&d._sceneId&&q._sceneId===d._sceneId)candidates.push(j);});
        if(!candidates.length)ds.forEach(function(q,j){if(isText(q)&&String(q.text||'')===String(d.text||''))candidates.push(j);});
        if(candidates.length!==1){if(candidates.length>1)out.skipped++;return;}
        var at=candidates[0],q=ds[at],p=q.pts&&q.pts[0];
        if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)){out.skipped++;return;}
        var dx=d.pts[0].x-p.x,dy=d.pts[0].y-p.y;if(!dx&&!dy)return;
        ds[at]=Object.assign({},q,{pts:q.pts.map(function(v){return Object.assign({},v,{x:v.x+dx,y:v.y+dy});})});
        changed=true;out.changed++;
      });
      if(changed){out.frames[i]=Object.assign({},f,{snap:Object.assign({},f.snap,{drawings:ds})});delete out.frames[i].thumb;}
    });
    return out;
  }

  var BACK_ICON = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2" fill="currentColor" fill-opacity=".22"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>';
  var N = ':not(#_):not(#__):not(#___)';
  function css() {
    return [
      // «맨 뒤»는 «맨 앞»(#frontSelBtn)과 같은 자리 규칙(board.html 2.980 · 도크 «더보기»)
      'html.ps-page-board body:not(.ps-dock) .sel-ctl > #backSelBtn' + N + ':not(#____):not(#_____){grid-column:auto!important;padding:0 2px!important;gap:3px!important;min-width:0!important;white-space:nowrap!important}',
      'html body.ps-dock .sel-ctl' + N + ' > #backSelBtn{order:20!important}',
      'html body.ps-dock .sel-ctl' + N + ':not(.sel-more) > #backSelBtn{display:none!important}',
      'html body.ps-dock .sel-ctl' + N + ':not(#____).sel-more > #backSelBtn{flex:1 1 calc(25% - 6px)!important;min-width:calc(25% - 6px)!important;padding:0 6px!important}',
      // 오른쪽 클릭 메뉴 — 뜨는 것들의 공통 카드(board-popups.js --pop-*; 없으면 «선 스타일» 팝오버 값)
      '#psShapeMenu{position:fixed;z-index:430;box-sizing:border-box;width:240px;padding:10px 12px 12px;border-radius:var(--pop-radius,14px);background:var(--pop-bg,var(--panel,#fff));border:1px solid var(--pop-border,var(--line,#E3E6EA));box-shadow:var(--pop-shadow,0 16px 42px rgba(12,20,32,.20));font-family:inherit;color:var(--pop-ink,var(--txt,#14161A));backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);max-height:calc(100dvh - 16px);overflow-y:auto;overscroll-behavior:contain}',
      '#psShapeMenu .sm-head{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:800;line-height:18px;margin:0 0 8px 2px;padding:0 2px 8px;border-bottom:1px solid var(--pop-line,rgba(20,33,61,.1));letter-spacing:-.01em}',
      '#psShapeMenu .sm-head i{display:inline-block;width:14px;height:14px;border-radius:4px;flex:0 0 14px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}',
      '#psShapeMenu .sm-row{display:grid;grid-template-columns:42px 1fr 34px;align-items:center;gap:8px;margin-bottom:6px}',
      '#psShapeMenu .sm-lb{font-size:12px;font-weight:600;color:var(--pop-dim,#646A73)}',
      '#psShapeMenu input[type=range]{display:block;width:100%;min-width:0;margin:0;accent-color:var(--pop-accent,var(--ps-navy,#14213D))}',
      '#psShapeMenu .sm-val{text-align:right;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}',
      '#psShapeMenu .sm-btns{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px}',
      '#psShapeMenu .sm-btns button{height:34px;border:0;border-radius:10px;background:var(--pop-well,rgba(20,33,61,.06));color:inherit;font-family:inherit;font-size:12.5px;font-weight:700;padding:0 8px;cursor:pointer;white-space:nowrap}',
      '#psShapeMenu .sm-btns button:hover{background:var(--pop-well2,rgba(20,33,61,.12))}',
      '#psShapeMenu .sm-btns button:active,#psShapeMenu .sm-btns button.on{background:var(--pop-accent,var(--ps-navy,#14213D));color:var(--pop-on-ink,#fff)}',
      '#psShapeMenu .sm-btns button.sm-del{color:var(--pop-danger,#d7263d);background:var(--pop-danger-bg,rgba(215,38,61,.08))}',
      '#psShapeMenu .sm-btns button.sm-del:hover{background:var(--pop-danger,#d7263d);color:#fff}',
      '#psShapeMenu .sm-btns button.sm-wide{grid-column:1/-1}',
      'html body .sel-ctl' + N + '>#textPositionAllBtn{order:12!important;white-space:nowrap!important;font-size:11px!important;grid-column:1/-1!important}'
    ].join('\n');
  }

  function install(win) {
    win = win || (typeof window !== 'undefined' ? window : null);
    if (!win || !win.document || win.__psShapeMenu) return null;
    var doc = win.document;
    var S = function () { return typeof state !== 'undefined' ? state : null; };
    var draws = function () { var s = S(); return (s && s.drawings) || []; };
    var SEL = function () { return typeof sel !== 'undefined' ? sel : null; };
    var MULTI = function () { return typeof multiSel !== 'undefined' ? multiSel : null; };
    var call = function (fn) { var f = win[fn]; if (typeof f !== 'function') return undefined; try { return f.apply(win, [].slice.call(arguments, 1)); } catch (_) { return undefined; } };
    var menu = null, openedAt = 0, undone = false;

    var st = doc.createElement('style'); st.id = 'psShapeMenuCss'; st.textContent = css();
    (doc.head || doc.documentElement).appendChild(st);

    var layer = function () { return doc.getElementById('drawLayer'); };
    function close() {
      if (!menu) return;
      try { menu.remove(); } catch (_) {}
      menu = null; undone = false;
      doc.removeEventListener('pointerdown', outside, true);
      doc.removeEventListener('keydown', onKey, true);
      win.removeEventListener('resize', close);
      win.removeEventListener('blur', close);
      // 메뉴가 닫히면 옆 패널(.sel-ctl.sel-near)이 다시 보인다 — 숨긴 채 잰 자리라 다시 놓는다
      try { if (doc.body.classList.contains('ps-shape-menu-on')) { doc.body.classList.remove('ps-shape-menu-on'); call('positionSelCtl'); } } catch (_) {}
    }
    function press(id) { var b = doc.getElementById(id); if (!b) return false; try { b.click(); } catch (_) { return false; } return true; }
    function outside(e) { if (menu && !menu.contains(e.target)) close(); }
    function onKey(e) { if (e.key === 'Escape' && menu) { e.stopPropagation(); close(); } }   // 첫 Esc 는 메뉴만 닫는다(고른 것은 그대로) — 한 번 더 누르면 본문이 선택을 푼다
    function once() { if (undone) return; undone = true; call('pushUndo'); }
    function repaint(save) {
      call('renderDrawings');
      if (save) { call('autoSaveAnimFrame'); call('boardSaveLive'); }
    }
    function lsVisible() {
      var b = doc.getElementById('lineStyleBtn');
      if (!b || !b.offsetParent) return false;
      try { var r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch (_) { return false; }
    }
    function editable(){return !(win.__vaultReadOnly||win.__animExport||doc.body.classList.contains('comm-viewing')||(S()&&S().boardLocked)||call('communityBoardReadOnly'));}
    function selection(){var m=MULTI(),s=SEL();return m&&m.length?m.slice():(s&&s.ref?[s.ref]:[]);}
    function resetSelection(items){
      close();if(!editable())return 0;
      items=items||selection();
      var ds=items.filter(function(q){return draws().indexOf(q)>=0;}),tokens=items.filter(function(q){return /^(player|equip|ball)$/.test(call('typeOfItem',q));});
      if(!ds.length&&!tokens.length){call('toast','먼저 토큰이나 도구를 선택해 주세요');return 0;}
      if(animActive<0||animActive>=anim.frames.length-1){call('toast','뒤에 장면이 있을 때 씁니다');return 0;}
      call('stopAnim');
      if(tokens.length)call('__resetTokensLaterFrames',tokens);else call('pushUndo');
      if(ds.length){
        var current=call('captureSnap'),plan=resetDrawings(anim.frames,animActive,ds);
        plan.frames[animActive]=Object.assign({},anim.frames[animActive],{snap:current});anim.frames=plan.frames;
        call('renderAnimFrames');call('renderOnion');call('boardSaveLive');
        call('toast',plan.changed+'개 반영'+(plan.skipped?' · 구분할 수 없는 '+plan.skipped+'개는 유지':''));
      }
      return ds.length+tokens.length;
    }
    function applyPositions(items){
      close();if(!editable())return 0;
      items=(items||selection()).filter(isText);
      if(!items.length||anim.frames.length<2||animActive<0){call('toast','텍스트와 두 개 이상의 장면이 있을 때 씁니다');return 0;}
      call('stopAnim');
      var plan=positionTexts(anim.frames,animActive,items);
      if(!plan.changed){call('toast',plan.skipped?'같은 글이 여럿 있어 구분할 수 없는 장면은 유지했습니다':'다른 장면에서 위치를 바꿀 같은 텍스트가 없습니다');return 0;}
      call('pushUndo');plan.frames[animActive]=Object.assign({},anim.frames[animActive],{snap:call('captureSnap')});anim.frames=plan.frames;
      call('renderAnimFrames');call('renderOnion');call('boardSaveLive');
      call('toast',plan.changed+'곳에 텍스트 위치를 적용했습니다'+(plan.skipped?' · 구분할 수 없는 '+plan.skipped+'곳은 유지':''));return plan.changed;
    }
    function open(d, x, y) {
      close();
      var ts = targets(d, MULTI(), draws());
      if (!ts.length) return null;
      var m = MULTI(), inMulti = m && m.length >= 2 && m.indexOf(d) >= 0, s = SEL();
      if (!inMulti && !(s && s.ref === d)) call('selectItem', 'drawing', d);
      var shapes = ts.filter(function (o) { return !isText(o); }), base = shapes[0] || ts[0];
      var lw = clampLw(base.lw == null ? 1 : base.lw), op = clampOp(base.op == null ? 1 : base.op);
      var el = doc.createElement('div'); el.id = 'psShapeMenu';
      var color = /^#[0-9a-f]{6}$/i.test(base.color || '') ? base.color : '#3a6df0';
      var locked = ts.every(function (o) { return !!o.locked; }), more = !!(shapes.length && lsVisible());
      el.innerHTML = '<div class="sm-head"><i style="background:' + esc(color) + '"></i><span>' + esc(name(base)) + (ts.length > 1 ? ' ' + ts.length + '개' : '') + '</span></div>'
        + (shapes.length ? '<div class="sm-row"><span class="sm-lb">굵기</span><input type="range" id="psSmW" min="' + LW[0] + '" max="' + LW[1] + '" step="' + LW[2] + '" value="' + lw + '"><span class="sm-val" id="psSmWv">' + lw.toFixed(1) + '</span></div>'
          + '<div class="sm-row"><span class="sm-lb">투명도</span><input type="range" id="psSmO" min="' + OP[0] + '" max="' + OP[1] + '" step="' + OP[2] + '" value="' + op + '"><span class="sm-val" id="psSmOv">' + Math.round(op * 100) + '%</span></div>' : '')
        + '<div class="sm-btns">'
        + (!shapes.length && ts.length === 1 && doc.getElementById('textEditBtn') ? '<button type="button" class="sm-wide" data-act="edit">내용 수정</button>' : '')
        + (ts.every(isText)?'<button type="button" class="sm-wide" data-act="position-all">모든 장면에 위치 적용</button>':'')
        + '<button type="button" class="sm-wide" data-act="reset" title="현재 모습을 이후 장면에 반영">↺ 이후 장면 리셋</button>'
        + '<button type="button" data-act="front" title="맨 앞으로 (⌘])">맨 앞</button><button type="button" data-act="back" title="맨 뒤로 (⌘[)">맨 뒤</button>'
        + (doc.getElementById('dupSelBtn') ? '<button type="button" data-act="dup">복제</button>' : '')
        + (doc.getElementById('lockSelBtn') ? '<button type="button" data-act="lock"' + (locked ? ' class="on"' : '') + ' title="위치 고정 — 끌어도 안 움직입니다">' + (locked ? '고정 해제' : '고정') + '</button>' : '')
        + (more ? '<button type="button" data-act="more" title="선 스타일 — 실선 · 점선 · 둥근 점선 · 끝 모양 · 채움">점선 · 선 스타일…</button>' : '')   /* 3.254 — 점선이 여기 있다는 것을 이름으로(제보 2456db8e) */
        + '<button type="button" class="sm-del' + (more ? '' : ' sm-wide') + '" data-act="del">삭제</button></div>';
      doc.body.appendChild(el);
      try { doc.body.classList.add('ps-shape-menu-on'); } catch (_) {}   // 옆 패널은 숨긴다(board-popups.js)
      var vw = doc.documentElement.clientWidth || win.innerWidth || 1024, vh = doc.documentElement.clientHeight || win.innerHeight || 768;
      var p = place(x, y, el.offsetWidth || 236, el.offsetHeight || 160, vw, vh);
      el.style.left = p.left + 'px'; el.style.top = p.top + 'px';
      el.addEventListener('contextmenu', function (e) { e.preventDefault(); e.stopPropagation(); });
      var wR = el.querySelector('#psSmW'), oR = el.querySelector('#psSmO');
      if (wR && oR) {
        var wV = el.querySelector('#psSmWv'), oV = el.querySelector('#psSmOv');
        var apply = function (save) {
          var w = clampLw(wR.value), o = clampOp(oR.value);
          wV.textContent = w.toFixed(1); oV.textContent = Math.round(o * 100) + '%';
          var ch = false;
          shapes.forEach(function (q) { if ((q.lw == null ? 1 : q.lw) !== w || (q.op == null ? 1 : q.op) !== o) ch = true; });
          if (!ch) return;
          once();
          shapes.forEach(function (q) { q.lw = w; q.op = o; });
          repaint(save);
        };
        wR.addEventListener('input', function () { apply(false); });
        oR.addEventListener('input', function () { apply(false); });
        wR.addEventListener('change', function () { apply(true); call('boardSaveLive'); call('autoSaveAnimFrame'); });
        oR.addEventListener('change', function () { apply(true); call('boardSaveLive'); call('autoSaveAnimFrame'); });
        [wR, oR].forEach(function (r) { r.addEventListener('keydown', function (e) { e.stopPropagation(); }); });
      }
      el.querySelectorAll('button[data-act]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          var act = b.dataset.act;
          if(act==='reset'){resetSelection(ts);return;}
          if(act==='position-all'){applyPositions(ts);return;}
          if (act === 'front' || act === 'back') { call('zOrderItems', ts.slice(), act === 'front'); call('updateDelUI'); close(); return; }
          if (act === 'more') { close(); var lb = doc.getElementById('lineStyleBtn'); if (lb) { win.__psLsSelOnly = 1; try { lb.click(); } finally { win.__psLsSelOnly = 0; } } return; }   // 3.311 — 이 길로 연 «선 스타일» 창은 고른 그림에만, 새로 그릴 기본값은 그대로(제보 f2b9c41a)
          if (act === 'dup' || act === 'lock' || act === 'edit') { close(); press(act === 'dup' ? 'dupSelBtn' : act === 'lock' ? 'lockSelBtn' : 'textEditBtn'); return; }   // 선택 패널의 단추를 대신 누른다 — 동작 · 되돌리기는 그대로
          if (act === 'del') {
            close();
            if (ts.length === 1) { call('removeDrawing', ts[0]); return; }
            call('pushUndo');
            var s2 = S(); if (!s2) return;
            var mark = carryMark();
            s2.drawings = s2.drawings.filter(function (o) { return ts.indexOf(o) < 0; });
            try { if (typeof sel !== 'undefined' && sel && ts.indexOf(sel.ref) >= 0) sel = null; } catch (_) {}
            try { if (typeof multiSel !== 'undefined') multiSel = (multiSel || []).filter(function (o) { return ts.indexOf(o) < 0; }); } catch (_) {}
            repaint(true); call('updateDelUI'); call('toast', '제거됨');
            carryDone(mark);
          }
        });
      });
      menu = el; openedAt = Date.now(); undone = false;
      doc.addEventListener('pointerdown', outside, true);
      doc.addEventListener('keydown', onKey, true);
      win.addEventListener('resize', close);
      win.addEventListener('blur', close);
      return el;
    }

    // 마우스 오른쪽 클릭 — 끌기 · 지우개 · 펜으로 넘어가기 전에(토큰 2.975 와 같은 자리)
    doc.addEventListener('pointerdown', function (e) {
      if (menu && menu.contains(e.target)) return;
      if (!isRightClick(e, !!win._PTR_MAC)) return;
      var d = findDrawing(e.target, draws(), layer());
      if (!d) return;
      e.stopPropagation();
      open(d, e.clientX, e.clientY);
    }, true);
    // 터치 기기의 길게 누르기(안드로이드) · 키보드 메뉴 키: 방금 연 것이 아니면 연다. 기본 메뉴는 늘 막는다.
    doc.addEventListener('contextmenu', function (e) {
      var d = findDrawing(e.target, draws(), layer());
      if (!d) return;
      e.preventDefault();
      if (menu && Date.now() - openedAt < 600) return;
      open(d, e.clientX || 0, e.clientY || 0);
    });

    // 선택 패널의 «맨 뒤»
    function mountBack() {
      var fb = doc.getElementById('frontSelBtn');
      if (!fb || doc.getElementById('backSelBtn')) return doc.getElementById('backSelBtn');
      var b = doc.createElement('button'); b.type = 'button'; b.id = 'backSelBtn'; b.className = 'dup-sel';
      b.title = '맨 뒤로 — 겹친 토큰 · 그림 아래로 내려 다른 것이 위에 보이게 (⌘[)';
      b.innerHTML = BACK_ICON + '맨 뒤';
      b.style.display = fb.style.display;
      fb.insertAdjacentElement('afterend', b);
      b.onclick = function (e) { e.stopPropagation(); call('zOrderSel', false); call('updateDelUI'); };
      return b;
    }
    function syncBack() {
      var fb=doc.getElementById('frontSelBtn'),b=mountBack();if(fb&&b&&b.style.display!==fb.style.display)b.style.display=fb.style.display;
      var edit=doc.getElementById('textEditBtn'),pos=doc.getElementById('textPositionAllBtn');
      if(edit&&!pos){pos=doc.createElement('button');pos.type='button';pos.id='textPositionAllBtn';pos.className='dup-sel';pos.textContent='모든 장면에 위치 적용';pos.title='같은 텍스트의 위치만 맞춥니다. 장면별 내용과 서식은 유지됩니다.';edit.insertAdjacentElement('afterend',pos);pos.onclick=function(e){e.stopPropagation();applyPositions();};}
      if(pos){var selected=selection();pos.style.display=selected.length&&selected.every(isText)?'inline-flex':'none';}
    }
    // 3.282 — 지운 그림을 뒤 장면에서도(제보 74e59fd4). 지우기 전 mark, 지운 뒤 done — 그 사이 판에서 빠진 그림만 본다.
    // 잘라내기(⌘X)는 옮기려는 것이라 이 장면만(tokClipCopy 가 돈 같은 틱). 재생 · 내보내기 · 보기 전용 · 썸네일 그리는 중엔 안 한다.
    var cutting = false;
    function carryMark() {
      try {
        if (cutting || win.__psThumbCapturing || !editable()) return null;
        if (typeof anim === 'undefined' || typeof animActive === 'undefined' || !anim || !Array.isArray(anim.frames)) return null;
        if (typeof animPlaying !== 'undefined' && animPlaying) return null;
        if (animActive < 0 || animActive >= anim.frames.length - 1) return null;
        return { k: animActive, frames: anim.frames, ds: draws().slice() };
      } catch (_) { return null; }
    }
    function carryDone(mark) {
      try {
        if (!mark || anim.frames !== mark.frames || animActive !== mark.k) return 0;
        var now = draws(), gone = mark.ds.filter(function (d) { return now.indexOf(d) < 0; });
        if (!gone.length) return 0;
        var old = anim.frames, plan = removeDrawings(old, mark.k, gone);
        if (!plan.changed) return 0;
        anim.frames = plan.frames;
        call('renderAnimFrames'); call('renderOnion'); call('boardSaveLive');
        var k = mark.k, range = '장면 ' + (k + 2) + (plan.last > k + 1 ? '~' + (plan.last + 1) : '');
        call('toast', '삭제됨 · ' + range + '에서도 지웠습니다');
        var t = doc.getElementById('cs-ftoast'); if (!t) return plan.changed;
        var b = doc.createElement('button'); b.type = 'button'; b.className = 'ftoast-act'; b.textContent = '이 장면만';
        b.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
        b.addEventListener('click', function (ev) {
          ev.stopPropagation(); try { b.remove(); } catch (_) {}
          if (anim.frames !== plan.frames || animActive !== k) { call('toast', '다른 장면으로 옮겨 되돌리지 않았어요 — 되돌리기(⌘Z)를 쓰세요'); return; }
          var back = plan.frames.slice();
          for (var i = k + 1; i < back.length; i++) if (back[i] !== old[i] && old[i]) back[i] = old[i];   // 바꿔 끼운 장면만 옛 장면으로(지금 장면의 삭제는 그대로)
          anim.frames = back;
          call('renderAnimFrames'); call('renderOnion'); call('boardSaveLive');
          call('toast', '이 장면에서만 지우고 뒤 장면은 되돌렸어요');
        });
        t.appendChild(b); t.style.pointerEvents = 'auto';
        clearTimeout(t._ft); t._ft = win.setTimeout(function () { t.style.opacity = '0'; t.style.transform = 'translateX(-50%) translateY(10px)'; t.style.pointerEvents = 'none'; win.setTimeout(function () { t.textContent = ''; t.setAttribute('aria-hidden', 'true'); }, 220); }, 6000);
        return plan.changed;
      } catch (_) { return 0; }
    }
    function carryWrap(name) {
      var fn = win[name];
      if (typeof fn !== 'function') return;
      win[name] = function () { var mark = carryMark(), r = fn.apply(this, arguments); carryDone(mark); return r; };
    }
    function go() {
      var capture=win.captureSnap;
      if(typeof capture==='function')win.captureSnap=function(){
        var seen={};draws().forEach(function(d){if(!d._sceneId||seen[d._sceneId])d._sceneId='d-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);seen[d._sceneId]=1;});
        return capture.apply(this,arguments);
      };
      // Lazy thumbnails temporarily load another snapshot. Keep the live selection
      // and drawing references used by the open editor/menu when restoring it.
      var thumb=win.__snapToThumb;
      if(typeof thumb==='function')win.__snapToThumb=function(){
        var single=SEL(),many=(MULTI()||[]).slice(),panel=typeof selPanelOpen!=='undefined'?selPanelOpen:false;
        var menuScroll=doc.querySelector('.ps-sm-body'),menuTop=menuScroll?menuScroll.scrollTop:0;
        function mark(o,type){return {ref:o,type:type||call('typeOfItem',o),index:draws().indexOf(o)};}
        var one=single&&mark(single.ref,single.type),marks=many.map(function(o){return mark(o);});
        function resolve(m){
          if(!m)return null;var st=S(),arr=m.type==='drawing'?draws():m.type==='player'?st.players:m.type==='equip'?st.equipment:null;
          if(m.type==='ball')return st.ball;
          if(!arr)return null;
          var at=arr.findIndex(function(q){return m.type==='drawing'?!!m.ref._sceneId&&q._sceneId===m.ref._sceneId:q.id===m.ref.id;});
          if(at<0&&m.type==='drawing'&&!m.ref._sceneId&&arr[m.index])at=m.index;
          if(at<0)return null;if(m.type==='drawing')arr[at]=m.ref;return arr[at];
        }
        try{return thumb.apply(this,arguments);}finally{
          if((one||marks.length)&&(SEL()!==single||marks.length&&(MULTI()||[]).length!==many.length)){
            var ref=resolve(one),restored=marks.map(resolve).filter(Boolean);
            sel=ref?{type:one.type,ref:ref}:null;multiSel=restored;
            if(typeof selPanelOpen!=='undefined')selPanelOpen=panel;
            call('_setSelRings');
            // Repaint the restored selection without recording a new edit.
            // The original thumbnail renderer has already restored this flag.
            var capturing=win.__psThumbCapturing;win.__psThumbCapturing=true;
            try{call('renderDrawings');}finally{win.__psThumbCapturing=capturing;}
            call('updateDelUI');call('updateAlignBar');call('renderMultiGuides');call('positionSelCtl');
            // WebKit clamps scroll while updateDelUI briefly hides the selection
            // menu. Restore only after the live selection and its controls return.
            if(menuScroll&&menuScroll.isConnected&&(ref||restored.length))menuScroll.scrollTop=menuTop;
          }
        }
      };
      // 본문 함수는 본문 스크립트가 돈 뒤(DOMContentLoaded)에야 있다 — 그림 요소 ↔ 자료(drawingEl) · «맨 뒤» 보임(updateDelUI)
      var _el = win.drawingEl;
      if (typeof _el === 'function') win.drawingEl = function (d) { var g = _el.apply(this, arguments); try { if (g) g.__psD = d; } catch (_) {} return g; };
      try { var L = layer(), ds = draws(); if (L && L.children && L.children.length === ds.length) Array.prototype.forEach.call(L.children, function (g, i) { g.__psD = ds[i]; }); } catch (_) {}   // 부팅 중 그린 것
      // 3.391 — 로빙 곡선을 토큰 위 층으로: 다 그린 뒤(renderDrawings · redrawOne) 곧바로 옮기고, 그리는 중 바뀐 그림은 drawLayer 지켜보기가.
      // 층 자리는 tokenLayer 를 맨 뒤로 보낸 직후 부르는 _rotHandleOnTop 에서(renderTokens · renderDrawings 둘 다).
      var lob = lobFront(win); win.__psLobFront = lob;
      ['renderDrawings', 'redrawOne'].forEach(function (fn) { var f = win[fn]; if (typeof f === 'function') win[fn] = function () { var r = f.apply(this, arguments); try { lob.sync(); } catch (e) { lob.fail = e; } return r; }; });
      var _top = win._rotHandleOnTop;
      if (typeof _top === 'function') win._rotHandleOnTop = function () { try { lob.place(); } catch (e) { lob.fail = e; } return _top.apply(this, arguments); };
      try { lob.sync(); } catch (e) { lob.fail = e; }
      carryWrap('removeDrawing'); carryWrap('deleteSelected');
      var _clip = win.tokClipCopy;
      if (typeof _clip === 'function') win.tokClipCopy = function () { cutting = true; try { Promise.resolve().then(function () { cutting = false; }); } catch (_) { cutting = false; } return _clip.apply(this, arguments); };
      mountBack();
      var _u = win.updateDelUI;
      if (typeof _u === 'function') win.updateDelUI = function () { var r = _u.apply(this, arguments); try { syncBack(); } catch (_) {} return r; };
      syncBack();
    }
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', go); else go();

    var api = { resetSelection:resetSelection,applyTextPositions:applyPositions,open: open, close: close, isOpen: function () { return !!menu; }, el: function () { return menu; }, back: mountBack };
    win.__psShapeMenu = api;
    return api;
  }

  var api = { lineStyleOf: lineStyleOf, setLineStyle: setLineStyle, dashArray: dashArray, headFamily: headFamily, headDefault: headDefault, headShown: headShown, setHeadDefault: setHeadDefault, trimTip: trimTip, lobFront: lobFront, positionTexts:positionTexts,resetDrawings: resetDrawings, removeDrawings: removeDrawings, name: name, clampLw: clampLw, clampOp: clampOp, isRightClick: isRightClick, findDrawing: findDrawing, targets: targets, place: place, css: css, install: install };
  if (typeof window !== 'undefined' && window.document) { try { install(window); } catch (_) {} }
  return api;
});
