/* PROCESS STUDIO — 위쪽 막대 정리(3.078, 레이아웃 1단계). 사용자 «레이아웃도 잘 설계하고 싶어» → 목업 «네 1단계부터».
   떠 있는 하단 도크(body.ps-dock-float)일 때 페이지 띠(#boardPageStrip)를 세 덩어리(왼쪽 «어디 › 몇 쪽» · 탭 · 가운데 보기 · 오른쪽 내보내기 · 저장)로 바꾼다.
   3.309 — 띠는 경기장 위에 뜬 겹이 아니라 **무대 위 제 줄(헤더 52px)** 이다(사용자 11/17 «도구들을 운동장과 겹치지 않게»): 운동장 SVG 는 그 아래부터 시작하고(실측 1280×800 에서 위 46px 가 단추 밑에 들어갔다),
   «도구 접기»(3.306)로 띠를 걷으면 그 줄이 사라져 운동장이 그만큼 커진다. 왼쪽 «어디»는 보관함 연결(#bpLinkChip) · 훈련 · 미팅 · 보관함 편집 · 작업 보드, «몇 쪽»은 __psPages.book.
   - 왼쪽: «보드 ▾»(미팅 세트 · 보드 가져오기 · 새 보드를 이 메뉴로) + 페이지 탭 + ＋
   - 가운데: 없음(3.309 — 평면 · 3D · 선수 모양은 보드 설정에)
   - 오른쪽: 보관함 연결 · 내보내기 · 보드 저장 · 보드 설정(3.309 글자) · 보관함 저장 — «배치 도구»(board-training-edit.js)는 3.309 부터 «보드 ▾» 메뉴 안
   띠는 그릴 때마다 비우고 새로 채우므로(board.html render) 다 그린 뒤 원래 단추를 그대로 옮겨 담는다 — 누르는 동작 · 권한은 단추에 붙은 그대로다.
   경기장은 위 흰 띠 없이 화면 끝까지 채운다. 모양은 도크 스타일(board-dock-skin.js: 글래스 · 베벨 · 기본, 다크 모드)을 따른다. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSTopBar = api;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  // 띠의 단추를 어느 덩어리로 보낼지 — 첫 «＋ 페이지»만 탭 옆, 나머지 .bp-add 는 «보드 ▾» 메뉴
  function sortStrip(children) {
    var out = { head: null, tabs: [], add: null, menu: [], right: [], other: [] }, firstAdd = true;
    children.forEach(function (n) {
      var c = n.classList || { contains: function () { return false; } };
      if (c.contains('bp-head')) out.head = n;
      else if (c.contains('bp-tab')) out.tabs.push(n);
      else if (c.contains('bp-add')) { if (firstAdd && /^＋/.test(n.textContent || '')) { out.add = n; firstAdd = false; } else out.menu.push(n); }
      else if (n.id === 'bpLinkChip' || n.id === 'boardDraftToggle' || n.id === 'boardManualSave' || n.id === 'bpBoardSettings' || n.id === 'vaultSave') out.right.push(n);
      else out.other.push(n);
    });
    var R = ['bpLinkChip', 'boardDraftToggle', 'boardManualSave', 'bpBoardSettings', 'vaultSave'];
    out.right.sort(function (a, b) { return R.indexOf(a.id) - R.indexOf(b.id); });
    return out;
  }
  // 보이는 선수 모양: «사람»은 3D 에서만, 평면에서는 유니폼(3.079)
  function shapeShown(shape, tilt) { return shape === 'person' && !tilt ? 'shirt' : (shape || 'circle'); }
  // 지금 보기: 평면 · 3D (3.096 — 중계는 뺐다. 옛 tv 값도 3D)
  function viewOf(tilt) { return !tilt ? 'flat' : '3d'; }

  // 3.309 — 띠는 무대 위 제 줄이라 운동장과 겹치지 않는다: 띠 몫의 예약은 없다(3.078 은 세로 판의 위쪽 골대가 떠 있는 단추 밑에 들어가 그만큼 잔디 여백으로 예약했다).
  // 빈 판의 «포메이션으로 시작» 문(#ehDoor)도 헤더로 올렸다(사용자 11/17 «포메이션으로 시작도 헤더로 올리면 되지 않을까» — 아래 adoptDoor): 떠 있는 도크에선 예약이 늘 0.
  // 문이 아직 무대 안 위 가운데에 서 있을 때만(옮기기 전 · 좁은 창에서 되돌린 뒤) 세로 판의 위쪽 골대를 덮으니 그 높이만 예약한다(선수가 놓이면 문이 숨고 예약도 0).
  // 함수 이름 · 인자는 applyView(board.html 4900)가 그대로 부르므로 지킨다.
  function topInset(svg, orientation) {
    if (!svg || orientation !== 'v') return 0;
    var doc = svg.ownerDocument, body = doc && doc.body, win = doc && doc.defaultView;
    if (!body || !win || !body.classList.contains('ps-dock-float') || body.classList.contains('bc-tilt3d') || body.classList.contains('editing')) return 0;
    var stage = svg.parentElement, door = doc.getElementById('ehDoor');
    if (!stage || !door || !stage.contains(door)) return 0;
    var r = stage.getBoundingClientRect(), cs = win.getComputedStyle(stage), top = r.top + (parseFloat(cs.paddingTop) || 0), b = door.getBoundingClientRect();
    if (!(b.width && b.height && b.right > r.left && b.left < r.right)) return 0;
    return Math.max(0, Math.ceil(b.bottom + 8 - top));
  }

  var N = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (i) { return ':not(#tb' + i + ')'; }).join('');
  var S = 'html.ps-page-board body.ps-dock-float #boardPageStrip.ps-tb' + N;
  function css() {
    var Bk = function (k) { return 'html.ps-page-board body.ps-dock-float' + k + ' #boardPageStrip.ps-tb' + N; };
    var glass = 'background:linear-gradient(180deg,rgba(46,54,74,.86),rgba(20,24,36,.9) 55%,rgba(12,15,24,.94))!important;border:1px solid rgba(255,255,255,.08)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.18),inset 0 -1px 0 rgba(0,0,0,.5),0 1px 2px rgba(0,0,0,.3),0 6px 16px rgba(0,0,0,.35)!important;color:#E8ECF4!important;';
    var bevel = 'background:linear-gradient(180deg,rgba(255,255,255,.98),rgba(244,246,250,.95) 60%,rgba(232,236,243,.95))!important;border:1px solid rgba(255,255,255,.9)!important;box-shadow:inset 0 1px 0 #fff,inset 0 -2px 0 rgba(20,33,61,.06),0 1px 2px rgba(15,23,42,.10),0 4px 12px rgba(15,23,42,.12)!important;color:#1A2233!important;';
    var bevelD = 'background:linear-gradient(180deg,#3A414E,#2A303B 55%,#20252E)!important;border:1px solid rgba(255,255,255,.06)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 -2px 0 rgba(0,0,0,.35),0 6px 16px rgba(0,0,0,.35)!important;color:#E6E9EF!important;';
    var flat = 'background:rgba(255,255,255,.96)!important;border:1px solid rgba(20,22,26,.07)!important;box-shadow:0 3px 12px rgba(8,12,24,.14)!important;color:#14161A!important;';
    var flatD = 'background:rgba(28,32,42,.95)!important;border:1px solid rgba(255,255,255,.07)!important;box-shadow:0 6px 18px rgba(0,0,0,.38)!important;color:#E6E9EF!important;';
    var onB = 'background:linear-gradient(180deg,#2A3D6E,#14213D 60%,#0D1630)!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -1px 0 rgba(0,0,0,.3),0 2px 5px rgba(20,33,61,.3)!important;';
    var onG = 'background:linear-gradient(180deg,#3E6BFF,#2448D8 55%,#1B37B0)!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.45),inset 0 -1px 0 rgba(0,0,0,.25),0 2px 6px rgba(36,72,216,.4)!important;';
    var onW = 'background:linear-gradient(180deg,#fff,#E4E8EF 60%,#CDD3DD)!important;color:#14161A!important;box-shadow:inset 0 1px 0 #fff,0 4px 10px rgba(0,0,0,.45)!important;';
    var tabOnL = 'background:linear-gradient(180deg,#fff,#F1F3F7)!important;color:#14161A!important;box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(15,23,42,.1),0 2px 4px rgba(15,23,42,.08)!important;';
    var tabOnD = 'background:linear-gradient(180deg,rgba(255,255,255,.18),rgba(255,255,255,.08))!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 2px 6px rgba(0,0,0,.4)!important;';
    // [덩어리 판, 고른 탭, 주 단추, 흐린 글자, 오목한 홈]
    var themes = [
      ['.ps-skin-glass', glass, tabOnD, onG, 'rgba(232,236,244,.6)', 'rgba(0,0,0,.35)'],
      ['.ps-skin-bevel:not(.fmdark)', bevel, tabOnL, onB, '#5E6675', 'rgba(20,33,61,.07)'],
      ['.ps-skin-bevel.fmdark', bevelD, tabOnD, onW, 'rgba(230,233,239,.6)', 'rgba(0,0,0,.3)'],
      ['.ps-skin-flat:not(.fmdark)', flat, tabOnL, onB, '#646A73', 'rgba(20,33,61,.06)'],
      ['.ps-skin-flat.fmdark', flatD, tabOnD, onW, 'rgba(230,233,239,.6)', 'rgba(0,0,0,.3)']
    ];
    // 3.083 — 사용자 «클로드처럼 작게»(B안): 덩어리 높이 50 → 36, 단추 · 글자 · 그림자를 줄였다
    var out = [
      // 3.309 — 띠는 무대 위 제 줄(헤더): 바탕이 있고(스킨 · 다크는 아래), 운동장 SVG 는 그 아래부터. 보관함 편집(vcreating)은 #boardView 의 padding-top 56 이 고정 막대 아래로 내려 준다 — 3.083 의 top:56px 규칙은 걷었다
      'html.ps-page-board body.ps-dock-float #boardStage' + N + '{}',
      S + '{display:flex!important;position:relative!important;left:auto!important;right:auto!important;top:auto!important;z-index:60!important;flex:0 0 auto!important;width:100%!important;height:52px!important;box-sizing:border-box!important;padding:8px 10px!important;gap:8px!important;background:var(--panel,#fff)!important;border:0!important;border-bottom:1px solid var(--line,#E3E6EA)!important;box-shadow:none!important;overflow:visible!important;pointer-events:auto!important;justify-content:space-between!important;align-items:center!important}',
      // 빈 판의 «포메이션으로 시작» 문(#ehDoor)은 헤더 왼쪽 «어디» 옆의 주 단추(adoptDoor 가 옮긴다). display 에 !important 를 두지 않는다 — board.html updateEmptyHint 의 인라인 display:none(선수가 놓이면)이 이기게
      S + ' #ehDoor{position:static!important;top:auto!important;left:auto!important;transform:none!important;z-index:auto!important;height:28px!important;min-height:0!important;padding:0 11px!important;margin:0 0 0 2px!important;border:0!important;border-radius:8px!important;font:700 12px/1 Pretendard,-apple-system,sans-serif!important;letter-spacing:0!important;display:inline-flex;align-items:center;white-space:nowrap;flex:none;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;cursor:pointer}',
      S + ' .tb-where{max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      S + ' .tb-page{font-weight:600;opacity:.6;margin-left:2px;font-variant-numeric:tabular-nums}',
      S + '>.tb-g{pointer-events:auto;display:flex;align-items:center;gap:2px;height:36px;padding:0 4px;border-radius:12px;-webkit-backdrop-filter:blur(20px) saturate(1.5);backdrop-filter:blur(20px) saturate(1.5);flex:0 1 auto;min-width:0;font-family:Pretendard,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif}',
      S + '>.tb-l{overflow:hidden}',
      // 3.309 — 가운데 덩어리(.tb-c: 평면 · 3D · 선수 모양 · 실제 크기 · 선수 시점 · 끌기 손잡이)는 걷었다(사용자 11/17 «평면과 3d 설정이 밖에 나올 필요 있을까? 우측에 보드 설정 있잖아»).
      // 같은 설정은 보드 설정(평면/3D `#tiltSeg` · 선수 모양 `#shapeSeg` · 실제 크기 줄 · 3D 묶음의 «선수 시점»)과 선택 패널(«N번 시점으로 보기»)에 있다.
      S + '>.bp-head{display:none!important}',
      // 3.079 — 패턴북(book-mode)은 왼쪽 기둥이 시퀀스 목록이라 띠를 접는다(board.html 의 접기 규칙과 같은 조건) — 막대가 그 규칙을 덮지 않게
      'html.ps-page-board body.book-mode:not(.focus-board):not(.vault-full):not(.ps-phone-work):not(.ps-dock) #boardPageStrip.ps-tb' + N + N + '{display:none!important}',
      // 3.130 — 미팅 발표(슬라이드쇼, body.focus-board)에서는 띠를 걷는다: 가운데 «평면 · 3D»가 슬라이드 제목 띠(#ksHead)를,
      // 왼쪽 «보드 ▾»가 메모 첫 줄(#ksOv)을 덮었다. 발표에서 띠의 단추(페이지 · 보기 · 내보내기)는 쓰지 않는다 — 나가면 그대로.
      'html.ps-page-board body.focus-board #boardPageStrip' + N + N + '{display:none!important}',
      // 3.304 — 보관함 «전체화면»(body.vault-full)은 보여 주는 화면(TV 연결): 띠(페이지 탭 · 보기 옵션 · 오른쪽 도구)를 걷는다
      // (사용자 «보드를 tv로 연결했을 때 페이지나 옵션들 고르는 거 안 보이게»). board.html 의 `body.vault-full #boardPageStrip{display:none}` 이 원래 뜻인데
      // 이 막대의 display:flex!important 가 덮어 전체화면에서도 띠가 남아 있었다. 페이지 넘김은 전체화면의 ‹ n / m ›(#vvPg) · ←→ 키.
      'html.ps-page-board body.vault-full #boardPageStrip' + N + N + '{display:none!important}',
      // Community viewers supply their own header even if page tools mount late.
      'html.ps-page-board.cd-player body #boardPageStrip' + N + N + '{display:none!important}',
      // 3.306 — 아래 도크의 «도구 접기»(body.cmd-dock-folded · ⌘.)는 위쪽 띠도 같이 접는다(사용자 11/16 «하단도구 접기 누르면 상단에 있는 것도 같이 접히는걸로»).
      // 띠는 판 위에 떠 있는 겹(position:absolute)이라 걷어도 판 자리는 그대로다. 펴는 길은 원래의 «도구 펼치기» 알약 · ⌘. 하나 — 새 단추 없음.
      // 폰 띠(ps-dock · ps-phone-work — «페이지가 늘어도 운동장이 안 움직인다»)는 그대로. 열려 있던 «보드 ▾» 메뉴(#ps-tb-menu)도 같이 걷는다.
      'html.ps-page-board body.cmd-dock-folded:not(.ps-dock):not(.ps-phone-work) #boardPageStrip.ps-tb' + N + N + '{display:none!important}',
      'html.ps-page-board body.cmd-dock-folded:not(.ps-dock):not(.ps-phone-work) #ps-tb-menu.on{display:none}',
      // 만들기 · 편집 중 전체화면은 아래에 도크가 남는다(1.992) — 가운데 아래의 ‹ n / m › 가 도구 줄을 덮었다. 왼쪽 위(닫기 묶음 #vvBar 의 맞은편)로
      'html body.vault-full.vcreating #vvPg{left:12px!important;right:auto!important;top:12px!important;bottom:auto!important;transform:none!important}',
      S + ' .tb-tabs{display:flex;align-items:center;gap:2px;min-width:0;overflow-x:auto;scrollbar-width:none}',
      S + ' .tb-tabs::-webkit-scrollbar{display:none}',
      S + ' .tb-sep{width:1px;height:16px;margin:0 3px;flex:none}',
      // «보드 ▾»
      S + ' .tb-brand{display:flex;align-items:center;gap:6px;height:28px;padding:0 6px 0 3px;border:0;border-radius:9px;background:transparent;color:inherit;font:800 12.5px/1 Pretendard,-apple-system,sans-serif;cursor:pointer;flex:none}',
      S + ' .tb-logo{width:22px;height:22px;border-radius:6px;display:flex;align-items:center;justify-content:center;font:900 9px/1 Pretendard,-apple-system,sans-serif;letter-spacing:-.04em}',
      S + ' .tb-brand svg{opacity:.6}',
      // 페이지 탭
      S + ' .bp-tab{height:26px!important;padding:0 8px!important;border-radius:7px!important;border:0!important;background:transparent!important;font:700 12px/1 Pretendard,-apple-system,sans-serif!important;display:inline-flex!important;align-items:center!important;gap:4px!important;white-space:nowrap!important;flex:none!important}',
      S + ' .bp-tab .bpx{opacity:.55;display:inline-flex;align-items:center}',
      S + ' .bp-tab:not(.on) .bpx{display:none!important}',
      S + ' .tb-add{width:26px!important;min-width:26px!important;height:26px!important;padding:0!important;border:0!important;border-radius:7px!important;background:transparent!important;font:700 0/0 a!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:none!important;cursor:pointer}',
      S + ' .tb-add:before{content:"＋";font:800 14px/1 Pretendard,-apple-system,sans-serif}',
      '@media(min-width:780px){'+
        S+' .tb-tabs{gap:3px;padding:3px;scroll-padding-inline:4px}'+
        S+' .tb-tabs .bp-tab{height:28px!important;padding:0 10px!important;gap:6px!important;font-weight:600!important}'+
        S+' .tb-tabs .bp-tab.on{font-weight:750!important}'+
        S+' .tb-tabs .bp-tab>span:first-child{max-width:clamp(76px,12vw,192px);overflow:hidden;text-overflow:ellipsis}'+
        S+' .tb-tabs .bp-tab .bpx:hover{opacity:1}'+
        S+' #bpAddPage.tb-add{width:auto!important;padding:0 9px!important;font:650 12px/1 Pretendard,-apple-system,sans-serif!important;white-space:nowrap}'+
        S+' #bpAddPage.tb-add:before{content:none}'+
        S+' .tb-tabs .bp-tab:focus-visible,'+S+' #bpAddPage:focus-visible{outline:2px solid currentColor;outline-offset:-2px}}',
      // 오른쪽
      S + '>.tb-r>*{flex:none}',
      S + '>.tb-r button:not(#vaultSave){height:28px!important;min-height:0!important;border-radius:8px!important;font:700 12px/1 Pretendard,-apple-system,sans-serif!important;border:0!important;align-items:center!important;gap:5px!important;padding:0 10px!important;white-space:nowrap!important;vertical-align:middle!important}',   // display 은 두지 않는다 — 첨부 · 편집 · 미팅 모드의 숨김 규칙이 이기게
      // 3.309 — «보드 설정»은 글자 단추(사용자 11/17 «우측에 보드설정은 텍스트로»): 톱니를 숨기고 board.html 의 <span>보드 설정</span> 을 보인다 — «저장» · «배치 도구»와 같은 글자 줄
      S + ' #bpBoardSettings svg{display:none!important}',
      S + ' #bpBoardSettings>span{display:inline!important}',
      S + ' #bpLinkChip{height:26px!important}',
      S + ' #vaultSave{position:static!important;right:auto!important;bottom:auto!important;top:auto!important;left:auto!important;transform:none!important;margin:0 0 0 2px!important}',
      // Fit touch targets inside the existing 52px header. The tabs keep their own scroll area.
      '@media (any-pointer:coarse){' + S + '>.tb-g{height:44px}' +
        S + ' #ehDoor,' + S + ' .bp-tab,' + S + ' .tb-add,' + S + '>.tb-r button:not(#vaultSave){min-height:44px!important;min-width:44px!important;touch-action:manipulation}' +
        S + '>.tb-r{flex-shrink:0}' + S + '>.tb-l{overflow-x:auto;scrollbar-width:none}}',
      // 선수 모양: «사람»은 3D 에서만(평면은 유니폼으로 그린다)
      'html body:not(.bc-tilt3d) #shapeSeg button[data-s="person"]{display:none!important}',
      // 메뉴
      '#ps-tb-menu{position:fixed;z-index:430;display:none;min-width:200px;padding:6px;border-radius:14px;background:rgba(255,255,255,.98);box-shadow:0 14px 34px rgba(8,12,24,.28);border:1px solid rgba(20,22,26,.07);font-family:Pretendard,-apple-system,sans-serif;color:#14161A}',
      '#ps-tb-menu.on{display:block}',
      '#ps-tb-menu>button{display:flex!important;width:100%!important;align-items:center;height:38px!important;padding:0 12px!important;border:0!important;border-radius:9px!important;background:transparent!important;color:inherit!important;font:700 13px/1 Pretendard,-apple-system,sans-serif!important;text-align:left;cursor:pointer;box-shadow:none!important}',
      '#ps-tb-menu>button:hover{background:rgba(20,33,61,.07)!important}',
      '#ps-tb-menu>button[hidden]{display:none!important}',   // 3.309 — «배치 도구»(board-training-edit.js 가 메뉴에 둔다)는 편집할 수 없을 때 hidden — 위 display:flex!important 가 이기지 않게
      'body.fmdark #ps-tb-menu,body.ps-skin-glass #ps-tb-menu{background:rgba(28,32,42,.97);color:#E8ECF4;border-color:rgba(255,255,255,.08)}',
      'body.fmdark #ps-tb-menu>button:hover,body.ps-skin-glass #ps-tb-menu>button:hover{background:rgba(255,255,255,.08)!important}'
    ];
    themes.forEach(function (t) {
      var X = Bk(t[0]), dark = /fmdark|glass/.test(t[0]) && !/:not\(\.fmdark\)/.test(t[0]);
      var ink = dark ? '#E8ECF4' : '#1A2233';
      out.push(
        X + '>.tb-g{' + t[1] + '}',
        X + ' .bp-tab,' + X + ' .tb-add,' + X + '>.tb-r button:not(#vaultSave):not(#boardManualSave){color:' + t[4] + '!important;background:transparent!important;box-shadow:none!important}',
        X + ' .bp-tab.on{' + t[2] + '}',
        X + ' .tb-tabs .bp-tab.on{background:'+(dark?'#414754':'#fff')+'!important;color:'+ink+'!important;box-shadow:0 1px 4px #12274a20!important}',
        X + ' .tb-tabs .bp-tab.bp-over{box-shadow:inset 3px 0 var(--blue)!important}',
        X + ' .bp-tab:hover:not(.on),' + X + ' .tb-add:hover,' + X + '>.tb-r button:not(#vaultSave):not(#boardManualSave):hover{color:' + ink + '!important;background:' + (dark ? 'rgba(255,255,255,.08)' : 'rgba(20,33,61,.06)') + '!important}',
        X + ' #bpBoardSettings{color:' + ink + '!important}',
        X + ' #bpBoardSettings[aria-expanded="true"]{background:' + t[5] + '!important}',
        // 3.115 — «내보내기»는 글자까지 진하게(사용자 «잘 보이게»). 위 흐린 단추 규칙(:not(#…) 둘)을 이기려고 id 를 하나 더
        X + '>.tb-r button#tbExport:not(#vaultSave):not(#boardManualSave){color:' + ink + '!important}',
        X + '>.tb-r button#tbExport:not(#vaultSave):not(#boardManualSave):hover,' + X + '>.tb-r button#tbExport:not(#vaultSave):not(#boardManualSave)[aria-expanded="true"]{background:' + t[5] + '!important}',
        X + ' #vaultSave,' + X + ' #boardManualSave{' + t[3] + '}',   // 3.083 — 저장 단추는 «저장» 하나(staging 3.077) — 주 단추로
        X + ' .tb-logo{' + t[3] + '}',
        X + ' #ehDoor{' + t[3] + '}',   // 3.309 — 빈 판의 «포메이션으로 시작» 문은 주 단추
        X + ' #ehDoor:hover{filter:brightness(1.07)}',
        X + ' .tb-sep{background:' + (dark ? 'rgba(255,255,255,.12)' : 'rgba(20,33,61,.12)') + '}',
        X + ' .tb-brand{color:' + ink + '}'
      );
    });
    // 3.309 — 제 줄(헤더)에서는 덩어리의 유리 · 그림자 · 테두리를 걷고 띠 바탕이 스킨을 따른다(유리 · 다크 = 어두운 띠, 그 외 = 흰 띠). 글자 · 단추 색은 스킨 규칙 그대로(어두운 스킨은 밝은 글자)
    out.push(
      S + '>.tb-g{background:transparent!important;border:0!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}',
      Bk('.ps-skin-glass') + '{background:rgba(24,28,38,.98)!important;border-bottom-color:rgba(255,255,255,.08)!important}',
      Bk('.ps-skin-bevel.fmdark') + ',' + Bk('.ps-skin-flat.fmdark') + '{background:#1B1E23!important;border-bottom-color:#2E333A!important}'
    );
    return out.join('\n');
  }

  function install(win) {
    var doc = win.document, body = doc.body;
    if (!body || body.__psTopBar) return null;
    body.__psTopBar = true;
    var st = doc.createElement('style'); st.id = 'ps-topbar-css'; st.textContent = css(); doc.head.appendChild(st);
    var menu = doc.createElement('div'); menu.id = 'ps-tb-menu'; menu.setAttribute('role', 'menu'); doc.body.appendChild(menu);
    var obs = null, busy = false, saved = null, lastInset = -1;
    function refit() {
      var svg = doc.getElementById('board');
      if (!svg || typeof win.__getBoardOrient !== 'function') return;
      var inset = topInset(svg, win.__getBoardOrient());
      if (inset === lastInset) return;
      lastInset = inset;
      if (typeof win.applyView === 'function') win.applyView();
    }
    function on() { return body.classList.contains('ps-dock-float'); }
    function strip() { return doc.getElementById('boardPageStrip'); }
    function curView() { return viewOf(body.classList.contains('bc-tilt3d')); }
    function curShape() { var t = ''; try { t = typeof tokShape !== 'undefined' ? tokShape : ''; } catch (_) {}   /* global tokShape */ return shapeShown(t, body.classList.contains('bc-tilt3d')); }
    // 3.309 — 왼쪽 «어디»: 훈련 편집 · 미팅 · 보관함 편집(위 막대가 이름을 말하니 «편집»만) · 보관함 연결(#bpLinkChip 의 aria-label «보관함 연결: 이름») · 그 밖엔 작업 보드. «몇 쪽»은 페이지가 둘 이상일 때 n / m
    function whereLabel() {
      try {
        if (body.classList.contains('editing')) return '훈련';
        if (body.classList.contains('meet-mode')) return '미팅';
        if (body.classList.contains('vcreating')) return '보관함 편집';
        var lk = doc.getElementById('bpLinkChip'), lt = lk ? String(lk.getAttribute('aria-label') || '').replace(/^보관함 연결:\s*/, '').trim() : '';
        if (lt) return '보관함 › ' + lt;
      } catch (_) {}
      if (win.__matchSurface) return '실시간 기록';
      return '작업 보드';
    }
    function pageLabel() { try { var P = win.__psPages, bk = P && P.book; if (!bk || body.classList.contains('meet-mode')) return ''; var n = bk.count(), i = bk.idx(); return n > 1 ? (i + 1) + ' / ' + n : ''; } catch (_) { return ''; } }
    function paintBrand() { var b = doc.getElementById('tbBrand'); if (!b) return; var w = b.querySelector('.tb-where'), p = b.querySelector('.tb-page'); var wl = whereLabel(), pl = pageLabel(); if (w && w.textContent !== wl) w.textContent = wl; if (p && p.textContent !== pl) p.textContent = pl; }   // 3.434 — 같은 글이면 쓰지 않는다(쓸 때마다 스타일이 다시 계산된다)
    win.__psTopBarPaintBrand = paintBrand;
    function paintView() {
      paintBrand();
      var sh = curShape(); if (!strip()) return;   // 3.309 — 띠에 보기 · 모양 단추는 없다(보드 설정의 «선수 모양» 동기화만 남는다)
      // 보드 설정의 «선수 모양»도 평면에서는 «사람» 보드를 유니폼으로 보이게
      try { var seg = doc.getElementById('shapeSeg'); if (seg && !body.classList.contains('bc-tilt3d')) seg.querySelectorAll('button[data-s]').forEach(function (b) { if (b.getAttribute('data-s') === 'shirt' && sh === 'shirt') b.classList.add('on'); }); } catch (_) {}
      refit();
    }
    function mk(tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
    // 3.309 — 빈 판의 «포메이션으로 시작» 문(#ehDoor — board.html 은 무대 안 위 가운데에 세운다)을 헤더 «어디» 옆(구분선 앞)으로(사용자 11/17). 단추 · 클릭(__psOpenFormation) · 보임(updateEmptyHint 의 인라인 display)은 board.html 그대로 — 자리만 옮긴다. 되돌릴 자리는 doorHome(unbuild → restoreDoor).
    // ⚠ 띠는 board.html 이 페이지를 그릴 때마다 innerHTML 로 다시 그린다(그래서 build 가 childList 감시자에 매달려 있다) — 띠 안의 덩어리와 함께 문도 버려지므로 노드를 doorNode 에 붙들어 두고 세울 때마다 다시 넣는다(클릭 처리기 · 글은 그 노드에 있다). 떨어져 있던 사이 놓친 보임 · 숨김은 updateEmptyHint 를 한 번 불러 맞춘다
    var doorHome = null, doorNode = null;
    function adoptDoor(L) {
      var d = doc.getElementById('ehDoor') || doorNode; if (!d || !L || d.parentNode === L) return;
      doorNode = d;
      if (!doorHome && d.parentNode) doorHome = { parent: d.parentNode, next: d.nextSibling };
      L.insertBefore(d, L.querySelector(':scope>.tb-sep'));
      try { if (typeof win.updateEmptyHint === 'function') win.updateEmptyHint(); } catch (_) {}
    }
    function restoreDoor() {
      var d = doc.getElementById('ehDoor') || doorNode, h = doorHome; doorHome = null;
      if (!d || !h || !h.parent || d.parentNode === h.parent) return;
      try { h.parent.insertBefore(d, h.next && h.next.parentNode === h.parent ? h.next : null); } catch (_) {}
    }
    function build() {
      var s = strip(); if (!s || busy) return;
      if (!on()) { unbuild(); return; }
      if (s.querySelector(':scope>.tb-g')) { adoptStrays(s); adoptDoor(s.querySelector(':scope>.tb-l')); paintView(); return; }   // 이미 정리됨 — 늦게 들어온 단추만 제자리로
      var kids = Array.prototype.slice.call(s.children); if (!kids.length) return;
      busy = true;
      try {
        var g = sortStrip(kids); saved = g;
        var L = mk('div', 'tb-g tb-l'), R = mk('div', 'tb-g tb-r');   // 3.309 — 가운데 덩어리(.tb-c)는 없다
        var brand = mk('button', 'tb-brand', '<span class="tb-logo">PS</span><span class="tb-where"></span><span class="tb-page"></span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>');   // 3.309 — 글은 paintBrand 가 textContent 로(자료 이름은 사용자 글)
        brand.type = 'button'; brand.id = 'tbBrand'; brand.title = '보드 메뉴 — 미팅 세트 · 보드 가져오기 · 새 보드'; brand.setAttribute('aria-haspopup', 'menu');
        if (win.__matchSurface) brand.title = '팀 유니폼';
        L.appendChild(brand); adoptDoor(L);
        var tabs = mk('div', 'tb-tabs');
        if (g.tabs.length) { L.appendChild(mk('span', 'tb-sep')); g.tabs.forEach(function (t) { t.setAttribute('aria-current',t.classList.contains('on')?'page':'false'); tabs.appendChild(t); }); L.appendChild(tabs); }
        if (g.add) { g.add.classList.add('tb-add'); g.add.setAttribute('aria-label', g.add.title || '페이지 추가'); L.appendChild(g.add); }
        // 메뉴에 들어갈 단추는 메뉴 창으로(누르면 메뉴를 닫고 원래 동작)
        menu.innerHTML = ''; g.menu.forEach(function (b) { if (win.__matchSurface) b.hidden = true; menu.appendChild(b); });
        // 3.083 — «팀 유니폼»(board-kit.js 가 연다 — 사용자 «유니폼 설정을 더 쉽게 찾고»)
        var kit = doc.createElement('button'); kit.type = 'button'; kit.className = 'tb-kit'; kit.setAttribute('data-ps-kit-open', 'menu'); kit.setAttribute('role', 'menuitem'); kit.textContent = '팀 유니폼'; menu.appendChild(kit);
        brand.style.display = '';
        g.other.forEach(function (n) { L.appendChild(n); });
        g.right.forEach(function (n) { R.appendChild(n); });
        exportBtn(R);
        s.appendChild(L); s.appendChild(R);
        s.classList.add('ps-tb');
        paintView();
        var selected=tabs.querySelector('.bp-tab.on'), priorLeft=s._pageScrollLeft;
        delete s._pageScrollLeft;
        if(selected&&tabs.scrollWidth>tabs.clientWidth){
          var left=selected.getBoundingClientRect().left-tabs.getBoundingClientRect().left;
          // 선택한 탭의 편집 단추가 잘릴 때만 필요한 거리만큼 옮긴다.
          tabs.scrollLeft=priorLeft==null ? left+(selected.offsetWidth-tabs.clientWidth)/2 :
            Math.min(left,Math.max(priorLeft,left+selected.offsetWidth-tabs.clientWidth));
        }
        win.setTimeout(clearSelCtl, 0); win.setTimeout(function () { try { center(); } catch (_) {} }, 0);
      } finally { busy = false; }
    }
    // 떠 있는 도크가 꺼지면(좁은 창) 띠를 원래 차례로 되돌린다
    function unbuild() {
      var s = strip(); if (!s) return;
      s.classList.remove('ps-tb'); menu.classList.remove('on'); restoreDoor();
      if (!saved || !s.querySelector(':scope>.tb-g')) return;
      busy = true;
      try {
        var g = saved, order = [].concat(g.head ? [g.head] : [], g.tabs, g.add ? [g.add] : [], g.menu, g.other, g.right);
        if (g.add) g.add.classList.remove('tb-add');
        Array.prototype.slice.call(s.querySelectorAll(':scope>.tb-g')).forEach(function (x) { x.remove(); });
        order.forEach(function (n) { s.appendChild(n); });
      } finally { busy = false; saved = null; }
    }
    // 띠를 다 그린 뒤 따로 끼워 넣는 단추(보드 저장 · 보관함 저장 등)도 덩어리 안으로
    function adoptStrays(s) {
      var strays = Array.prototype.slice.call(s.children).filter(function (n) { return !n.classList.contains('tb-g') && !n.classList.contains('bp-head'); });
      if (!strays.length) return;
      busy = true;
      try {
        var g = sortStrip(strays), L = s.querySelector(':scope>.tb-l'), R = s.querySelector(':scope>.tb-r'), tabs = L && L.querySelector('.tb-tabs');
        if (tabs) g.tabs.forEach(function (t) { tabs.appendChild(t); });
        if (g.add && L) { g.add.classList.add('tb-add'); L.appendChild(g.add); }
        g.menu.forEach(function (b) { if (win.__matchSurface) b.hidden = true; menu.appendChild(b); });
        g.other.forEach(function (n) { if (L) L.appendChild(n); });
        if (R) { g.right.forEach(function (n) { R.appendChild(n); }); var R0 = ['bpLinkChip', 'boardDraftToggle', 'tbExport', 'boardManualSave', 'bpBoardSettings', 'vaultSave']; Array.prototype.slice.call(R.children).sort(function (a, b) { return R0.indexOf(a.id) - R0.indexOf(b.id); }).forEach(function (n) { R.appendChild(n); }); }
        if (saved) { saved.tabs = saved.tabs.concat(g.tabs); saved.menu = saved.menu.concat(g.menu); saved.other = saved.other.concat(g.other); saved.right = saved.right.concat(g.right); if (g.add) saved.add = g.add; }
      } finally { busy = false; }
    }
    // 3.115 — «내보내기»(PNG · PDF, board-quick-export.js) — 보관함 연결 다음, «저장» 앞(오류 제보 0077af18 «화면 캡쳐했을때 걸리적»)
    function exportBtn(R) {
      var q = win.PSQuickExport, b = q && q.button ? q.button(doc) : null; if (!b) return;
      var lk = R.querySelector(':scope>#boardDraftToggle') || R.querySelector(':scope>#bpLinkChip'); R.insertBefore(b, lk ? lk.nextSibling : R.firstChild);
    }
    function placeMenu() { var b = doc.getElementById('tbBrand'); if (!b) return; var r = b.getBoundingClientRect(); menu.style.left = Math.max(8, r.left) + 'px'; menu.style.top = (r.bottom + 10) + 'px'; }
    doc.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('#tbBrand'); if (b) { e.stopPropagation(); if (!menu.children.length) return; menu.classList.toggle('on'); placeMenu(); return; }
      if (menu.classList.contains('on') && !menu.contains(e.target)) menu.classList.remove('on');
    }, true);
    menu.addEventListener('click', function () { win.setTimeout(function () { menu.classList.remove('on'); }, 0); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') menu.classList.remove('on'); });
    function watch() {
      var s = strip(); if (!s || s.__psTbObs) return !!s;
      s.__psTbObs = true;
      try { obs = new win.MutationObserver(function () { if (!busy) build(); }); obs.observe(s, { childList: true }); } catch (_) {}
      try { new win.MutationObserver(function () { paintBrand(); }).observe(s, { attributes: true, subtree: true, attributeFilter: ['class', 'aria-label'] }); } catch (_) {}   /* 3.309 — 페이지를 옮기면(탭 .on) · 연결이 바뀌면 «몇 쪽 · 어디» */
      try { new win.MutationObserver(function () { paintBrand(); }).observe(body, { attributes: true, attributeFilter: ['class'] }); } catch (_) {}
      return true;
    }
    // 띠가 다시 그려질 때 · 떠 있는 도크가 켜지고 꺼질 때 · 3D/카메라가 바뀔 때
    try { new win.MutationObserver(function () { var s = strip(); if (s && on() !== s.classList.contains('ps-tb')) { var was = s.classList.contains('ps-tb'); if (on()) build(); else unbuild(); if (s.classList.contains('ps-tb') !== was) win.setTimeout(function () { try { win.dispatchEvent(new win.Event('resize')); } catch (_) {} }, 0); }   /* 3.083 — 바뀐 때만 · 다음 차례에(커뮤니티 보기에서 세우지 못하면 resize → 도크 mount → class 가 끝없이 돌았다) */ later(); }).observe(body, { attributes: true, attributeFilter: ['class'] }); } catch (_) {}
    /* 3.434 — body class 는 누를 때마다 바뀐다(token-drag · 도구 · 선택). 그 자리에서 «어디» 글 · 무대 맞춤 · 선택 패널 자리를 재면 문서 전체의 스타일 · 배치를
       눌린 그 순간 강제로 다시 계산했다(4배 느린 기기에서 누름 · 뗌마다 10~37ms). 다음 그림 직전(requestAnimationFrame)에 한 번만 — 그리기 전이라 보이는 결과는 같다 */
    var laterF = 0;
    function later() { if (laterF) return; laterF = win.requestAnimationFrame(function () { laterF = 0; paintView(); try { clearSelCtl(); } catch (_) {} if (menu.classList.contains('on') && body.classList.contains('cmd-dock-folded')) menu.classList.remove('on');   /* 3.306 — 띠가 같이 접히면 열려 있던 «보드 ▾» 메뉴도 닫는다(펼쳤을 때 다시 뜨지 않게) */ }); }
    win.addEventListener('resize', function () { win.setTimeout(clearSelCtl, 50); win.setTimeout(center, 60); });
    // 3.309 — 가운데 덩어리가 없으니 «가운데 맞추기»(3.083 tb-mid)는 할 일이 없다: 덩어리 · 문의 크기 변화를 지켜보고 refit 만
    function center() {
      var s = strip(); if (!s || !s.classList.contains('ps-tb')) return;
      var L = s.querySelector(':scope>.tb-l'), R = s.querySelector(':scope>.tb-r'); if (!L) return;
      if (ro) [L, R, doc.getElementById('ehDoor')].forEach(function (g) { if (g && !g.__tbRO) { g.__tbRO = 1; ro.observe(g); } });   // 탭이나 빈 보드의 시작 단추가 바뀌어도 다시 잰다
      if (s.classList.contains('tb-mid')) s.classList.remove('tb-mid');
      refit();
    }
    win.__psTopBarCenter = center;
    var ro = null; try { if (win.ResizeObserver) ro = new win.ResizeObserver(function () { win.requestAnimationFrame(center); }); } catch (_) {}   // 3.309 — RO 콜백 안에서 바로 레이아웃을 바꾸지 않는다(다음 프레임에): 띠가 제 줄이 되어 무대와 크기를 주고받으니 웹킷 «ResizeObserver loop …» 알림을 덜 만든다
    // 선택 패널(.sel-ctl)이 위쪽 막대와 겹치면 막대 아래로 내린다 — 예전에는 띠 아래 무대 안이라 겹칠 일이 없었다
    function clearSelCtl() {
      var s = strip(), c = doc.querySelector('.sel-ctl'); if (!c) return;
      if (c.__psTbM) { c.style.removeProperty('margin-top'); c.__psTbM = false; }
      if (!on() || !s || c.offsetParent === null) return;
      var cr = c.getBoundingClientRect(), bottom = 0;
      s.querySelectorAll(':scope>.tb-g').forEach(function (g) { var r = g.getBoundingClientRect(); if (r.width && r.left < cr.right && r.right > cr.left) bottom = Math.max(bottom, r.bottom); });
      if (bottom && cr.top < bottom + 8) { c.style.setProperty('margin-top', Math.ceil(bottom + 8 - cr.top) + 'px', 'important'); c.__psTbM = true; }
    }
    function wrapShapeSync() { var f = win.__syncShapeSeg; if (typeof f !== 'function' || f.__psTb) return; var w = function () { var r = f.apply(this, arguments); try { paintView(); } catch (_) {} return r; }; w.__psTb = true; win.__syncShapeSeg = w; }
    function wrapSel() { try { wrapShapeSync(); } catch (_) {}
      var orig = win.positionSelCtl; if (typeof orig !== 'function' || orig.__psTb) return typeof orig === 'function';
      var w = function () { var r = orig.apply(this, arguments); try { clearSelCtl(); } catch (_) {} return r; }; w.__psTb = true; win.positionSelCtl = w; return true;
    }
    var n = 0; (function tryIt() { var ok = watch(); wrapSel(); if (ok) { build(); if (!wrapSel()) win.setTimeout(wrapSel, 1500); return; } if (++n < 80) win.setTimeout(tryIt, 250); })();
    return { build: build, unbuild: unbuild, view: curView };
  }
  if (typeof window !== 'undefined' && window.document) {
    var go = function () { window.__psTopBar = install(window); };
    if (window.document.readyState === 'loading') window.document.addEventListener('DOMContentLoaded', go); else go();
  }
  return { sortStrip: sortStrip, viewOf: viewOf, shapeShown: shapeShown, topInset: topInset, css: css, install: install };
});
