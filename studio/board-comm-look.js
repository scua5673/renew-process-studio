/* PROCESS STUDIO — 커뮤니티 뷰어 «보기» 고르개(3.087). 사용자 «커뮤니티에 있는 것들 볼 때 … 원하는 형태로 볼 수 있게 해줘 ·
   3d나 평면이나 사람모향이나 원형이나 이런 것들 선택할수 있게». 3.067 의 «3D» 단추(판 오른쪽 위) 자리를 넓혔다.
   - 화면: 평면 · 3D. 폰은 3D 가 없다(3.069 — 3D 를 그리다 강제 종료).
   - 선수 모양: 올린 그대로 · 원형 · 유니폼 · 사람 · 쉐이퍼. «사람»은 3D 에서 서 있는 선수라(평면은 유니폼) 평면에서 고르면 3D 도 켠다. 폰에는 «사람»이 없다.
   - 보기만 바꾼다 — 글 · 보드 설정 값(ps_board_tilt3d · 기기 기본 모양 cs_board_lookdef_v1)은 그대로. 3D 는 __setTilt(…,{transient}), 모양은 tokShape 만.
   - 고른 것은 이 기기에 남아(ps_comm_look_v1) 다음 글도 그렇게 열린다(커뮤니티는 글마다 이 판을 새로 띄운다).
     터치 기기(아이패드)의 3D 는 남기지 않는다 — 3D 로 열다 멈추는 기기는 글을 열 때마다 같은 자리에서 멈춘다(3.033: 곁 보드는 터치 기기에서 평면으로 연다).
   - 3.093 글자: 올린 그대로 · 포지션 · 등번호 · 이름(사용자 «포지션으로 볼건지 등번호로 볼건지 이름으로 볼건지 선택하게»). 글에 없는 것은 못 고른다.
     보드의 칩 글자(state.label)를 장면마다 바꿔 싣고(loadSnap 을 감싼다), «이름»이면 사람 발밑 알약에 이름(board-token-depth.js 의 window.__tagName).
   보드 쪽은 세 군데만: 글을 싣기 전 prime(모양을 window.__commWantShape 에 — loadSnap 이 장면마다 지킨다), 글을 다 실은 뒤 mount, 닫을 때 고르개를 걷는다(__commTiltOff).
   보드의 함수 선언(window 속성)은 win 으로, let 전역(tokShape)은 이름으로 읽고 쓴다(eval 없이 — CSP). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSCommLook = api;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  var KEY = 'ps_comm_look_v1';
  var SHAPES = ['circle', 'shirt', 'person', 'shaper', 'open'];
  var NAME = { circle: '원형', shirt: '유니폼', person: '사람', shaper: '쉐이퍼', open:'C자' };
  var LABELS = ['pos', 'num', 'name'], LNAME = { pos: '포지션', num: '등번호', name: '이름' };

  // ── 기기에 남긴 보기 ── { shape: '' | 원형 … , tilt: '' | '3d' | 'flat', label: '' | 'pos' | 'num' | 'name' } — '' 는 «올린 그대로» · «정하지 않음»
  function read(ls) {
    var o = null; try { o = JSON.parse(ls.getItem(KEY) || 'null'); } catch (_) { o = null; }
    o = o && typeof o === 'object' ? o : {};
    return { shape: SHAPES.indexOf(o.shape) >= 0 ? o.shape : '', tilt: o.tilt === '3d' || o.tilt === 'flat' ? o.tilt : '', label: LABELS.indexOf(o.label) >= 0 ? o.label : '' };
  }
  function write(ls, o) { try { ls.setItem(KEY, JSON.stringify({ shape: o.shape || '', tilt: o.tilt || '', label: o.label || '' })); } catch (_) {} }

  // ── 기기 ── phone: 3D · «사람» 없음. touch: 3D 를 기기에 남기지 않는다(폰도 터치)
  function device(win) {
    var top = ''; try { top = win.top.document.documentElement.getAttribute('data-ps-device') || ''; } catch (_) { top = ''; }
    var phone = top === 'phone';
    if (!phone) { try { phone = typeof win.psBoardDevice === 'function' && win.psBoardDevice() === 'phone'; } catch (_) {} }
    var touch = top ? top !== 'desktop' : (((win.navigator && win.navigator.maxTouchPoints) || 0) > 0);
    return { phone: phone, touch: touch || phone };
  }
  function can3d(dev, win) { return !dev.phone && !!(win && win.__setTilt && win.PSBoardDepth); }
  function shapesFor(dev) { return SHAPES.filter(function (s) { return !(dev.phone && s === 'person'); }); }
  // 폰의 «사람»은 유니폼으로 그린다(평면에선 같은 그림) — 고른 값(기기에 남은 것)은 그대로 둔다
  function shown(shape, dev) { return dev.phone && shape === 'person' ? 'shirt' : (shape || ''); }

  // ── 누르면 무엇이 바뀌나 ── pick: { tilt: '3d' | 'flat' } 또는 { shape: '' | 원형 … }
  //   돌려주는 것: on(3D 를 켜고/끈다, null = 그대로) · shape(바꿀 모양, null = 그대로, '' = 올린 그대로) · pref(기기에 남길 것)
  //   3.093 — { label: '' | 'pos' | 'num' | 'name' } 은 글자만 바꾼다(pref.label)
  function choose(cur, pick, dev, threeD) {
    var pref = { shape: (cur.pref && cur.pref.shape) || '', tilt: (cur.pref && cur.pref.tilt) || '', label: (cur.pref && cur.pref.label) || '' }, on = null, shape = null;
    if (pick.label != null) { pref.label = LABELS.indexOf(pick.label) >= 0 ? pick.label : ''; return { on: null, shape: null, pref: pref }; }
    if (pick.tilt) {
      if (!threeD) return { on: null, shape: null, pref: pref };
      on = pick.tilt === '3d'; if (!dev.touch) pref.tilt = pick.tilt;
    } else if (pick.shape != null) {
      shape = SHAPES.indexOf(pick.shape) >= 0 ? pick.shape : ''; pref.shape = shape;
      if (shape === 'person' && threeD && !cur.is3d) { on = true; if (!dev.touch) pref.tilt = '3d'; }   // 사람은 3D 에서 선다
    }
    return { on: on, shape: shape, pref: pref };
  }
  // 단추 글: «3D · 사람» · 폰은 모양만
  function summary(dev, threeD, is3d, shape) { var s = shown(shape, dev); return (threeD ? (is3d ? '3D' : '평면') + ' · ' : '') + (s ? NAME[s] : '올린 그대로'); }
  function hint(dev, is3d, drawn) {
    var h = (!dev.phone && !is3d && drawn === 'person') ? '사람은 3D 에서 서 있는 선수로 보입니다 — 평면에서는 유니폼입니다. ' : '';
    h += dev.phone ? '고른 모양은 다음 글에도 그대로 열립니다.' : (dev.touch ? '고른 모양은 다음 글에도 그대로입니다 · 3D 는 글마다 켭니다.' : '고른 보기는 다음 글에도 그대로 열립니다.');
    return h + ' 글은 바뀌지 않습니다.';
  }

  // ── 모양 ── 판 위 어두운 유리(재생 단추 #commPlayControls 와 같은 결). 값은 tokens.css(--t-* · --sp-* · --r-* · --sh-*)
  function css() {
    var R = '#commLook';
    return [
      R + '{position:absolute;top:10px;right:max(10px,env(safe-area-inset-right));z-index:7;font-family:inherit}',
      R + ' #commLookBtn{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 13px 0 11px;border:0;border-radius:var(--r-pill,999px);background:rgba(10,16,28,.62);color:rgba(255,255,255,.98);font-family:inherit;font-weight:var(--fw-head,800);font-size:var(--t-5,14px);white-space:nowrap;cursor:pointer;box-shadow:0 6px 16px rgba(0,0,0,.28);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}',
      R + ' #commLookBtn svg{width:16px;height:16px;flex:none}',
      R + ' #commLookBtn .cl-now{font-size:var(--t-3,12px);font-weight:600;opacity:.78}',
      R + ' #commLookBtn[aria-expanded="true"]{background:var(--blue,var(--ps-navy,rgba(20,33,61,1)))}',
      R + ' #commLookPop{position:absolute;top:44px;right:0;width:min(300px,calc(100vw - 20px));box-sizing:border-box;padding:var(--sp-3,12px);border-radius:var(--r-card,12px);color:rgba(255,255,255,.98);background:rgba(14,20,32,.92);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);box-shadow:var(--sh-3,0 24px 48px rgba(16,24,40,.22)),0 0 0 1px rgba(255,255,255,.06)}',
      R + ' #commLookPop[hidden]{display:none}',
      R + ' .cl-h{margin:0 2px 6px;font-size:var(--t-2,11px);font-weight:700;color:rgba(255,255,255,.62)}',
      R + ' .cl-seg{display:grid;grid-template-columns:repeat(2,1fr);gap:var(--sp-1,4px);padding:3px;border-radius:var(--r-2,10px);background:rgba(255,255,255,.08)}',
      R + ' .cl-seg+.cl-h{margin-top:var(--sp-3,12px)}',
      R + ' .cl-o{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--sp-1,4px);min-width:0;min-height:54px;padding:6px 4px;border:0;border-radius:var(--r-1,6px);background:transparent;color:rgba(255,255,255,.86);font-family:inherit;font-size:var(--t-3,12px);font-weight:700;line-height:1.1;cursor:pointer}',
      R + ' .cl-tilt .cl-o,' + R + ' .cl-o.cl-orig{flex-direction:row;gap:6px;min-height:40px}',
      R + ' .cl-o.cl-orig{grid-column:1/-1}',
      R + ' .cl-o.cl-orig small{font-size:var(--t-2,11px);font-weight:600;opacity:.66}',
      R + ' .cl-o svg{width:20px;height:20px;flex:none}',
      R + ' .cl-o:hover{background:rgba(255,255,255,.1)}',
      R + ' .cl-o[aria-pressed="true"]{background:rgba(255,255,255,.95);color:rgba(14,20,32,.96)}',
      R + ' .cl-o:focus-visible{outline:2px solid rgba(255,255,255,.9);outline-offset:1px}',
      R + ' .cl-labels .cl-o{min-height:40px}',
      R + ' .cl-o:disabled{opacity:.35;cursor:default;background:transparent}',
      R + ' .cl-hint{margin:10px 2px 0;font-size:var(--t-2,11px);line-height:1.45;color:rgba(255,255,255,.62)}'
    ].join('\n');
  }
  var IC = {
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="2.6"/></svg>',
    flat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/><path d="M12 5.5v13" stroke-width="1.6"/></svg>',
    tilt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 6.5h11l3.5 12H3z"/><path d="M12 6.5v12" stroke-width="1.6"/></svg>',
    open: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M18 18 A8.5 8.5 0 1 1 18 6" fill="none" stroke="white" stroke-width="2"/></svg>',
    circle: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="currentColor"/></svg>',
    shirt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 3.5 3.8 6.2l1.9 4 2.3-1.1V20.5h8V9.1l2.3 1.1 1.9-4-4.7-2.7c-.6 1.6-1.9 2.6-3.5 2.6s-2.9-1-3.5-2.6z" fill="currentColor"/></svg>',
    person: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="4.4" r="2.6" fill="currentColor"/><path d="M8.7 8.2h6.6c.9 0 1.7.8 1.7 1.7v4.8h-2.1V21h-2.1v-5.6h-1.6V21H9.1v-6.3H7V9.9c0-.9.8-1.7 1.7-1.7z" fill="currentColor"/></svg>',
    shaper: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 13.5 6.2 3.6a11 11 0 0 1 11.6 0z" fill="currentColor" opacity=".45"/><circle cx="12" cy="14.5" r="6.5" fill="currentColor"/></svg>'
  };

  // ── 보드에 붙이기 ──
  function getShape() { try { return typeof tokShape !== 'undefined' ? tokShape : ''; } catch (_) { return ''; } }   /* global tokShape */
  function setShape(s) { try { tokShape = s; } catch (_) {} }   // eslint-disable-line no-global-assign
  function call(win, fn) { try { if (typeof win[fn] === 'function') win[fn](); } catch (_) {} }
  function is3d(win) { return win.document.body.classList.contains('bc-tilt3d'); }
  function tilt(win, on) {
    if (!win.__setTilt) return;
    win.__commTilt = true; win.__setTilt(!!on, { transient: true, quiet: true });   // 설정 값(ps_board_tilt3d)은 그대로 · 닫으면 __commTiltOff 가 끈다
    call(win, 'applyView'); call(win, 'renderTokens');
    win.setTimeout(function () { try { if (win.__tiltFit) win.__tiltFit(); } catch (_) {} }, 60);
  }
  // 3.093 — 글자. 칩 글자(state.label)는 글의 것을 장면마다 바꿔 싣는다: 포지션 = 'pos'(풋살 글은 'fpos'), 등번호 = 'num', 이름 = 글의 것 그대로(사람 알약만 이름).
  function getState() { try { return typeof state !== 'undefined' ? state : null; } catch (_) { return null; } }   /* global state */
  function labelFor(want, post) { return want === 'pos' ? (post === 'fpos' ? 'fpos' : 'pos') : want === 'num' ? 'num' : (post || 'num'); }
  // 지금 판에 있는 것만 고른다 — 포지션 · 등번호 · 이름이 하나라도 있는 선수
  function has(players) {
    var o = { pos: false, num: false, name: false };
    (players || []).forEach(function (p) { if (!p) return; if (String(p.pos || '').trim()) o.pos = true; if (String(p.num == null ? '' : p.num).trim()) o.num = true; if (String(p.name || '').trim()) o.name = true; });
    return o;
  }
  function hookLoad(win) {
    if (win.__commLabelHook || typeof win.loadSnap !== 'function') return; win.__commLabelHook = true;
    var orig = win.loadSnap;
    win.loadSnap = function (s, o) {
      if (s && typeof s === 'object' && win.document.body.classList.contains('comm-viewing')) {
        if (win.__commPostLabel == null && !(o && o.keepLook)) win.__commPostLabel = s.label || 'num';
        if (win.__commWantLabel) s = Object.assign({}, s, { label: labelFor(win.__commWantLabel, s.label) });
      }
      return orig.apply(this, [s].concat([].slice.call(arguments, 1)));
    };
    var off = win.__commTiltOff;   // 뷰어를 닫으면 글자 고르기도 걷는다
    if (typeof off === 'function') win.__commTiltOff = function () { win.__commWantLabel = null; win.__tagName = false; win.__commPostLabel = null; return off.apply(this, arguments); };
  }
  function applyLabel(win, want) {
    win.__commWantLabel = want || null; win.__tagName = want === 'name';
    var st = getState(); if (st) st.label = want ? labelFor(want, win.__commPostLabel || st.label) : (win.__commPostLabel || st.label);
    call(win, 'renderTokens');
  }
  function applyShape(win, s) { win.__commWantShape = s || null; setShape(s || win.__commPostShape || getShape()); call(win, 'renderTokens'); }
  // 글을 싣기 전에 — 고른 모양을 loadSnap 이 장면마다 지키게. 올린 사람의 모양은 글을 싣는 첫 loadSnap 이 한 번만 적는다(__commPostShape) —
  //   뒤의 loadSnap 은 보드가 지금 화면을 찍어 둔 것을 되살리기도 해(재생을 멈출 때 등) 고른 모양이 «올린 그대로» 자리에 앉았다
  function prime(win) {
    win.__commPostShape = null; win.__commPostLabel = null; hookLoad(win);
    var pr = { shape: '', label: '' }; try { pr = read(win.localStorage); } catch (_) {}
    win.__commWantShape = shown(pr.shape, device(win)) || null; win.__commWantLabel = pr.label || null; win.__tagName = pr.label === 'name';
  }

  let commTokenObserver=null;
  function watchCommunityBoard(post){
    if(commTokenObserver)commTokenObserver.disconnect();
    if(post.item?.type!=="board")return;
    const frames=post.item.frames;
    // buildPitch() keeps the SVG but replaces its token layer. Observe both
    // direct child lists, so animation changes elsewhere do not trigger repair.
    const board = document.getElementById("board");
    let observedLayer;
    function observeLayer(){
      commTokenObserver.disconnect();
      observedLayer = tokenLayer;
      commTokenObserver.observe(board, {childList:true});
      commTokenObserver.observe(observedLayer, {childList:true});
    }
    function repair(){
      if (observedLayer !== tokenLayer) observeLayer();
      if(__commPost!==post||!document.body.classList.contains("comm-viewing")||animPlaying||animPaused)return;
      const snap=frames?.length>1?frames[Math.max(0,animActive)]?.snap:post.item.snap;
      if(!snap?.players?.length)return;
      if(state.players.length && tokenLayer.childElementCount>=state.players.length)return;
      // Stop observing while rebuilding so a failed render cannot loop.
      commTokenObserver.disconnect();
      try{
        if(!state.players.length)loadSnap(snap,{skipPitch:true,keepLook:true});
        renderTokens();
        renderDrawings();
        applyView();
      }finally{
        observeLayer();
      }
    }
    commTokenObserver=new MutationObserver(repair);
    observeLayer();
    repair();
  }
  function mount(win) {
    var doc = win.document, wrap = doc.getElementById('editorBoardWrap'); if (!wrap) return null;
    if (!doc.getElementById('ps-comm-look-css')) { var st = doc.createElement('style'); st.id = 'ps-comm-look-css'; st.textContent = css(); doc.head.appendChild(st); }
    var old = doc.getElementById('commLook'); if (old) old.remove();
    var dev = device(win), threeD = can3d(dev, win), ls = win.localStorage;
    // 데스크톱은 고른 화면을 다시 세운다(이 판 안에서 이미 켜거나 끈 것이 먼저). 보드 설정이 3D 면 판이 3D 로 뜨므로 «평면»도 되돌린다
    try { var pr = read(ls); if (threeD && !dev.touch && !win.__commTilt && pr.tilt && (pr.tilt === '3d') !== is3d(win)) tilt(win, pr.tilt === '3d'); } catch (_) {}
    var shapes = shapesFor(dev), box = doc.createElement('div'); box.id = 'commLook';
    var h = '<button type="button" id="commLookBtn" aria-haspopup="dialog" aria-expanded="false" aria-controls="commLookPop" title="보기 방식 — ' + (threeD ? '평면 · 3D · ' : '') + '선수 모양">' + IC.eye + '<span>보기</span><span class="cl-now"></span></button>' +
      '<div id="commLookPop" role="dialog" aria-label="보기 방식" hidden>';
    if (threeD) h += '<div class="cl-h">화면</div><div class="cl-seg cl-tilt" role="group" aria-label="화면">' +
      '<button type="button" class="cl-o" data-cl-tilt="flat">' + IC.flat + '평면</button><button type="button" class="cl-o" data-cl-tilt="3d">' + IC.tilt + '3D</button></div>';
    h += '<div class="cl-h">선수 모양</div><div class="cl-seg cl-shapes" role="group" aria-label="선수 모양" style="grid-template-columns:repeat(' + shapes.length + ',1fr)">' +
      '<button type="button" class="cl-o cl-orig" data-cl-shape="">올린 그대로<small></small></button>' +
      shapes.map(function (s) { return '<button type="button" class="cl-o" data-cl-shape="' + s + '">' + IC[s] + NAME[s] + '</button>'; }).join('') +
      '</div><div class="cl-h">글자</div><div class="cl-seg cl-labels" role="group" aria-label="글자" style="grid-template-columns:repeat(3,1fr)">' +
      '<button type="button" class="cl-o cl-orig" data-cl-label="">올린 그대로</button>' +
      LABELS.map(function (k) { return '<button type="button" class="cl-o cl-lab" data-cl-label="' + k + '">' + LNAME[k] + '</button>'; }).join('') +
      '</div><p class="cl-hint"></p></div>';
    box.innerHTML = h; wrap.appendChild(box);
    var btn = box.querySelector('#commLookBtn'), pop = box.querySelector('#commLookPop');
    function paint() {
      var t = is3d(win), want = win.__commWantShape || '', post = win.__commPostShape || 'circle', on = shown(want, dev);
      [].forEach.call(box.querySelectorAll('[data-cl-tilt]'), function (b) { b.setAttribute('aria-pressed', (b.getAttribute('data-cl-tilt') === '3d') === t ? 'true' : 'false'); });
      [].forEach.call(box.querySelectorAll('[data-cl-shape]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-cl-shape') === on ? 'true' : 'false'); });
      box.querySelector('.cl-orig small').textContent = ' · ' + (NAME[shown(post, dev)] || '원형');
      var st = getState(), hv = has(st && st.players), lw = win.__commWantLabel || '';
      [].forEach.call(box.querySelectorAll('[data-cl-label]'), function (b) { var k = b.getAttribute('data-cl-label'), ok = !k || hv[k];
        b.disabled = !ok; b.title = ok ? '' : ('이 글에는 ' + LNAME[k] + (k === 'name' ? '이' : '가') + ' 없어요');
        b.setAttribute('aria-pressed', k === lw ? 'true' : 'false'); });
      box.querySelector('.cl-now').textContent = summary(dev, threeD, t, want) + (lw ? ' · ' + LNAME[lw] : '');
      box.querySelector('.cl-hint').textContent = hint(dev, t, getShape());
    }
    function open(on) { pop.hidden = !on; btn.setAttribute('aria-expanded', on ? 'true' : 'false'); if (on) paint(); }
    btn.addEventListener('click', function (e) { e.stopPropagation(); open(pop.hidden); });
    pop.addEventListener('click', function (e) {
      var tb = e.target.closest('[data-cl-tilt]'), sb = e.target.closest('[data-cl-shape]'), lb = e.target.closest('[data-cl-label]'); if (!tb && !sb && !lb) return;
      if (lb && lb.disabled) return;
      var r = choose({ is3d: is3d(win), pref: read(ls) }, lb ? { label: lb.getAttribute('data-cl-label') } : tb ? { tilt: tb.getAttribute('data-cl-tilt') } : { shape: sb.getAttribute('data-cl-shape') }, dev, threeD);
      if (lb) applyLabel(win, r.pref.label);
      if (r.shape !== null) applyShape(win, shown(r.shape, dev));
      if (r.on !== null && r.on !== is3d(win)) tilt(win, r.on);
      write(ls, r.pref); paint();
    });
    box.__open = open;
    // 바깥을 누르면 닫는다. 보기 전용 막이(board.html communityBoardReadOnly 의 guard)가 판을 누른 pointerdown · click 을 맨 앞에서 멈추므로 손을 뗄 때(pointerup) 본다.
    //   같은 판에서 페이지를 바꾸면 고르개를 다시 세우므로 문서 듣기는 한 번만(지금 고르개를 id 로 찾는다)
    if (!win.__commLookDoc) {
      win.__commLookDoc = true;
      win.addEventListener('pointerup', function (e) { var b = doc.getElementById('commLook'); if (b && b.__open && !b.contains(e.target)) b.__open(false); }, true);
      doc.addEventListener('keydown', function (e) { var b = doc.getElementById('commLook'); if (e.key === 'Escape' && b && b.__open) b.__open(false); });
    }
    paint();
    return box;
  }
  // The read-only course timeline uses the native player's frame timing and
  // pause state so seeking and playback always refer to the same snapshots.
  function transport(_ctl,_play,_pause,_stop,_pauseAtCurrent,_syncPlaybackButtons){
    var range=document.createElement("input"),clock=document.createElement("span");
    range.type="range";range.min="0";range.step="1";range.value="0";range.setAttribute("aria-label","작전판 재생 위치");
    var timeline=[],totalMs=0;
    anim.frames.forEach(function(f,i){
      var hold=Math.max(.1,animHold||.6)*1000;
      var move=i===anim.frames.length-1?0:Math.max(.3,f.dur||1)*1000/animMoveSpeed(f);
      timeline.push({start:totalMs,hold:hold,move:move});totalMs+=hold+move;
    });
    range.max=String(Math.floor(totalMs));
    function readTime(ms){var seconds=Math.floor(ms/1000);return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");}
    var shown=-1;
    var progress=function(){
      var state0=animPlaying?animPauseState:animPaused,seg=state0&&timeline[state0.s];
      var at=seg?seg.start+(state0.phase==="move"?seg.hold:0)+state0.elapsed:0;
      range.value=String(Math.min(totalMs,at));
      clock.textContent=readTime(+range.value)+" / "+readTime(totalMs);
      // The reader owns the captions. A replaced iframe cannot update its successor.
      var index=seg?state0.s:0;
      if(index!==shown){
        shown=index;
        var frame=window.frameElement;
        if(frame)frame.dispatchEvent(new CustomEvent("studio-scene",{detail:index}));
      }
    }
    range.oninput=function(){
      var at=Number(range.value),wasPlaying=animPlaying,i=0;
      if(wasPlaying)_pauseAtCurrent();
      while(i+1<timeline.length&&at>=timeline[i+1].start)i++;
      var seg=timeline[i],moving=seg.move>0&&at>=seg.start+seg.hold;
      if(!animRestore)animRestore=captureSnap();
      var elapsed=at-seg.start-(moving?seg.hold:0),f=anim.frames[i],g=moving?anim.frames[i+1]:f;
      animPaused=animPauseState={s:i,phase:moving?"move":"hold",elapsed:elapsed,restore:animRestore};
      trailReset();renderInterp(f.snap,g.snap,moving?easeInOut(elapsed/seg.move):0,f.curves);
      if(wasPlaying)_play.click();else _syncPlaybackButtons();
      progress();
    };
    _ctl.appendChild(range);_ctl.appendChild(clock);progress();
    _play.setAttribute("aria-label","작전판 재생");_pause.setAttribute("aria-label","일시정지");_stop.setAttribute("aria-label","정지");
    return progress;
  }
  return { watchCommunityBoard, transport: transport, KEY: KEY, SHAPES: SHAPES, NAME: NAME, LABELS: LABELS, LNAME: LNAME, labelFor: labelFor, has: has, read: read, write: write, device: device, can3d: can3d, shapesFor: shapesFor, shown: shown, choose: choose, summary: summary, hint: hint, css: css, prime: prime, mount: mount };
});
