/* ===== 시작 포메이션 팝업 (우리 + 상대) ===== */
(function(){
  if(window.__startFormInit)return; window.__startFormInit=1;
  var FOPTS=[["","빈 페이지"],["442","4-4-2"],["433","4-3-3"],["4231","4-2-3-1"],["352","3-5-2"],["343","3-4-3"],["4321","4-3-2-1"],["232","8인제 2-3-2"],["331","8인제 3-3-1"],["322","8인제 3-2-2"],["241","8인제 2-4-1"],["f121","풋살 1-2-1"],["f22","풋살 2-2"],["f31","풋살 3-1"]];
  var ourKey="433", oppKey="442";
  var st=document.createElement("style");
  st.textContent=
   "#startForm{position:fixed;inset:0;z-index:300;display:none;align-items:center;justify-content:center;background:rgba(8,12,18,.62);}"
  +"#startForm.on{display:flex;}"
  +"#startForm .sf-card{width:min(94vw,440px);max-height:92vh;overflow:auto;background:var(--panel,#141a22);border:1px solid var(--line,#26303c);border-radius:18px;box-shadow:0 22px 64px rgba(0,0,0,.42);padding:22px 22px 18px;}"
  +"#startForm h3{font-size:20px;font-weight:800;margin:0 0 3px;color:var(--txt,#e7ebf1);}"
  +"#startForm p.sf-sub{font-size:12px;color:var(--txt-dim,#9aa4b3);margin:0 0 8px;}"
  +"#startForm .sf-lab{font-size:12px;font-weight:800;letter-spacing:.03em;margin:16px 0 9px;display:flex;align-items:center;gap:8px;color:var(--txt,#e7ebf1);}"
  +"#startForm .sf-lab i{width:10px;height:10px;border-radius:50%;display:inline-block;}"
  +"#startForm .sf-grid{display:flex;flex-wrap:wrap;gap:7px;}"
  +"#startForm .sf-opt{font-family:inherit;font-size:12px;font-weight:600;padding:8px 12px;border-radius:10px;border:1px solid var(--line,#26303c);background:var(--panel2,#1b232e);color:var(--txt,#e7ebf1);cursor:pointer;}"
  +"#startForm .sf-opt.on{background:var(--blue,var(--ps-navy,#14213D));border-color:var(--blue,var(--ps-navy,#14213D));color:#fff;}"
  +"#startForm .sf-go{margin-top:22px;width:100%;height:46px;border:none;border-radius:12px;background:var(--blue,var(--ps-navy,#14213D));color:#fff;font-family:inherit;font-weight:800;font-size:14px;cursor:pointer;}";
  document.head.appendChild(st);

  /* ══ 2.518 · 보관함을 파인더처럼 ══════════════════════════════════════════════
     사용자: "맥 파인더처럼 만들고 싶어" + 목업 승인(기본 목록 · 분류/주제는 태그 · 아이패드는 글자를 줄여 세 칸 유지).
     기존 거대 스타일 문자열은 건드리지 않고 뒤에 얹는다 — 특이도는 #drillFiles:not(#_) 로 확실히 이긴다. */
  (function(){
    var st2=document.createElement("style"); st2.id="vaultFinderCss";
    st2.textContent=
    /* ── 사이드바: 즐겨찾기 · 위치(트리) · 태그 ── */
     "#drillFiles:not(#_) .vx-tree .vx-tw{flex:0 0 13px;width:13px;height:13px;display:inline-flex;align-items:center;justify-content:center;"
    +"border:0;background:transparent;color:var(--txt-dim,#8a9099);font-size:10px;line-height:1;cursor:pointer;padding:0;border-radius:4px;transition:transform .12s;}"
    +"#drillFiles:not(#_) .vx-tree .vx-tw:hover{background:rgba(128,128,138,.2);color:var(--txt,#14161A);}"
    +"#drillFiles:not(#_) .vx-tree .vx-tw.open{transform:rotate(90deg);}"
    +"#drillFiles:not(#_) .vx-tree .vx-tw.leaf{visibility:hidden;cursor:default;}"
    /* 폴더 줄의 ☁ 는 표시가 아니라 **스위치**다(2.518 — 공유가 메뉴 깊은 곳에 숨어 있었다) */
    +"#drillFiles:not(#_) .vx-share{flex:0 0 auto;border:0;background:transparent;padding:0 3px;margin:0;line-height:1;"
    +"font-size:12px;cursor:pointer;border-radius:6px;color:var(--txt-dim,#8a9099);opacity:.42;}"
    +"#drillFiles:not(#_) .vx-share.on{color:#25855A;opacity:1;}"
    +"#drillFiles:not(#_) .vx-share.inherited{color:#25855A;opacity:.5;cursor:default;}"
    +"#drillFiles:not(#_) .vx-share:hover{opacity:1;background:rgba(37,133,90,.14);}"
    +"#drillFiles:not(#_) .vx-folder:hover .vx-share{opacity:1;}"
    /* ── 툴바: 뒤로·앞으로 · 제목 · 보기 4종 ── */
    +"#drillFiles:not(#_) .vx-toolbar{display:flex;align-items:center;gap:8px;padding:0 0 9px;flex-wrap:wrap;}"
    +"#drillFiles:not(#_) .vx-nav2{display:flex;gap:2px;}"
    +"#drillFiles:not(#_) .vx-navb{width:27px;height:26px;display:inline-flex;align-items:center;justify-content:center;border:0;background:transparent;"
    +"color:var(--txt-dim,#8a9099);border-radius:7px;cursor:pointer;font-family:inherit;}"
    +"#drillFiles:not(#_) .vx-navb:hover:not(:disabled){background:rgba(128,128,138,.16);color:var(--txt,#14161A);}"
    +"#drillFiles:not(#_) .vx-navb:disabled{opacity:.3;cursor:default;}"
    +"#drillFiles:not(#_) .vx-vseg{display:inline-flex;background:var(--panel2,#F1F2F4);border:1px solid var(--line,#E3E6EA);border-radius:9px;padding:2px;gap:2px;}"
    +"#drillFiles:not(#_) .vx-vseg button{border:0;background:transparent;color:var(--txt-dim,#8a9099);cursor:pointer;font-family:inherit;"
    +"width:30px;height:28px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;}"
    +"#drillFiles:not(#_) .vx-vseg button.on{background:var(--panel,#fff);color:var(--txt,#14161A);box-shadow:0 1px 2px var(--sh14,rgba(16,24,40,.14));}"
    +"#drillFiles:not(#_) .vx-vseg button:hover:not(.on){color:var(--txt,#14161A);}"
    /* ── 경로 표시줄 ── */
    +"#drillFiles:not(#_) .vx-path{grid-column:1/-1;display:flex;align-items:center;gap:6px;padding:6px 12px;border-top:1px solid var(--line,#E3E6EA);"
    +"background:var(--panel2,#F1F2F4);font-size:11px;color:var(--txt-dim,#8a9099);overflow-x:auto;white-space:nowrap;}"
    +"#drillFiles:not(#_) .vx-path .p{display:inline-flex;align-items:center;gap:4px;font-weight:600;color:var(--txt,#14161A);border:0;background:transparent;"
    +"font-family:inherit;font-size:11px;cursor:pointer;padding:2px 5px;border-radius:6px;}"
    +"#drillFiles:not(#_) .vx-path .p:hover{background:rgba(128,128,138,.18);}"
    +"#drillFiles:not(#_) .vx-path .sep{color:var(--txt-dim,#8a9099);opacity:.7;}"
    +"#drillFiles:not(#_) .vx-path .st{margin-left:auto;padding-left:12px;opacity:.85;font-variant-numeric:tabular-nums;}"
    /* ── 목록에서 썸네일을 걷는다(2.521, 사용자 "썸네일은 안 보이게 해도 돼 — 미리보기에 나오니까")
          그림은 오른쪽 미리보기와 갤러리 보기가 맡는다. 목록은 이름·분류·시간으로 빠르게 훑는 자리. ── */
    +"#drillFiles:not(#_) .vx-items.vx-list .vcard .vc-th{display:none!important;}"
    /* ⚠ 2.523 — 여기서 3열로 바꾸면 안 된다. 목록 행의 원래 구조는 **2열**이고 본문(.vc-bd)이
       `grid-column:2` 로 못 박혀 있다(12351·12362). 3열을 얹으면 본문이 가운데 20px 칸에 들어가
       **이름이 한 글자씩 세로로 쪼개진다** — 2.521 에서 실제로 그렇게 나갔다(사용자 "목록보기가 이상하게 떠").
       열 개수는 건드리지 않고, 폭만 줄이는 아래 한 줄로 충분하다. */
    +"#drillFiles:not(#_) .vx-items.vx-list .vcard:has(.vc-th) .vc-badge{position:static!important;margin:0!important;width:auto!important;height:auto!important;}"
    +"#drillFiles:not(#_) .vx-items.vx-list .vcard::before,#drillFiles:not(#_) .vx-items.vx-list .vcard.no-th::before{content:none!important;display:none!important;width:0!important;height:0!important;margin:0!important;border:0!important;}"
    /* 썸네일이 사라졌으니 그 자리를 **비워 두지도 않는다** — 옛 층이 썸네일 열 112px 를 잡고 있어
       이름 앞이 텅 비어 보였다(2.522 실측: 112px 544px).
       ⚠ 열 **개수**는 건드리지 않는다: 목록에서 즐겨찾기(.vc-pin)가 숨겨져 있어, 세 열로 바꾸면
         본문이 20px 열에 들어가 이름이 한 글자씩 세로로 쪼개진다(실측에서 그렇게 깨졌다).
         두 열 구조를 그대로 두고 **첫 열 폭만** 분류 점 크기로 줄인다. */
    +"#drillFiles:not(#_) .vx-items.vx-list .vcard{grid-template-columns:28px minmax(0,1fr)!important;column-gap:8px!important;}"
    /* 두 줄 행(2.524) — 각 줄은 한 줄로 자르고(말줄임), 행 높이는 그만큼 낮아진다 */
    /* 두 줄을 **넘지 못하게** 천장을 둔다 — 폭이 좁아 한 줄이 접히면 행 키가 48/64 로 들쭉날쭉해진다(실측) */
    +"#drillFiles:not(#_) .vx-items.vx-list .vcard .vc-txt.two{display:block!important;min-width:0;max-height:38px;overflow:hidden;}"
    +"#drillFiles:not(#_) .vx-items.vx-list .vcard .vc-txt.two .vc-nm{display:block!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.35;margin:0!important;}"
    +"#drillFiles:not(#_) .vx-items.vx-list .vcard .vc-txt.two .vc-mt{display:block!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.3;margin:2px 0 0!important;}"
    /* 행 높이는 **본문(.vc-bd)의 min-height 76px** 이 잡고 있었다(12362) — 썸네일 시절의 키다.
       두 줄이 됐으니 그 키도 같이 내린다(사용자 "세로 더 얇게"). 실측 93px → 50px 안팎. */
    +"#drillFiles:not(#_) .vx-items.vx-list .vcard{min-height:0!important;padding:5px 6px!important;align-items:center!important;}"
    +"#drillFiles:not(#_) .vx-items.vx-list .vcard .vc-bd{min-height:0!important;padding-left:10px!important;}"
    +"#drillFiles:not(#_) .vx-items.vx-list .vcard .vc-acts{gap:4px!important;flex-wrap:nowrap!important;}"   /* 좁은 폭에서 단추가 두 줄로 접히면 행만 높아진다 */
    +"#drillFiles:not(#_) .vx-items.vx-list .vcard .vc-acts .vc-act,#drillFiles:not(#_) .vx-items.vx-list .vcard .vc-more{min-height:26px!important;height:26px!important;padding:0 9px!important;}"
    +"#drillFiles:not(#_) .vx-items.vx-list .vcard .vc-pin{min-height:0!important;height:20px!important;}"
    /* ── 미리보기의 공유 스위치 ── */
    +"#drillFiles:not(#_) .vx-sharerow{display:flex;align-items:center;gap:9px;margin:10px 0 2px;padding:9px 11px;border:1px solid var(--line,#E3E6EA);"
    +"border-radius:11px;background:var(--panel2,#F1F2F4);}"
    +"#drillFiles:not(#_) .vx-sharerow.on{border-color:rgba(37,133,90,.4);background:rgba(37,133,90,.09);}"
    +"#drillFiles:not(#_) .vx-sharerow .t{flex:1 1 auto;min-width:0;font-size:12px;font-weight:600;color:var(--txt,#14161A);}"
    +"#drillFiles:not(#_) .vx-sharerow .t small{display:block;font-weight:600;font-size:11px;color:var(--txt-dim,#8a9099);margin-top:1px;white-space:normal;}"
    +"#drillFiles:not(#_) .vx-sw{flex:0 0 auto;width:40px;height:23px;border-radius:999px;border:1px solid var(--line2,#D3D7DD);background:var(--panel,#fff);"
    +"position:relative;cursor:pointer;padding:0;transition:background .14s,border-color .14s;}"
    +"#drillFiles:not(#_) .vx-sw::after{content:'';position:absolute;top:2px;left:2px;width:17px;height:17px;border-radius:50%;background:var(--txt-dim,#8a9099);transition:transform .14s,background .14s;}"
    +"#drillFiles:not(#_) .vx-sw.on{background:#25855A;border-color:#25855A;}"
    +"#drillFiles:not(#_) .vx-sw.on::after{transform:translateX(17px);background:#fff;}"
    /* ── 아이패드: 세 칸을 지키고 **글자를 줄인다**(사용자) ── */
    /* ── 폰: 트리는 가로 줄로 눕는다. 삼각형·⋯ 이 붙으면서 줄이 화면 밖으로 밀렸다(2.518 실측) ── */
    +"@media (max-width:700px){"
    +"#drillFiles:not(#_) .vx-tree .vx-folder,#drillFiles:not(#_) .vx-tree .vx-nav button{max-width:100%!important;min-width:0!important;}"
    +"#drillFiles:not(#_) .vx-tree .vx-folder-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}"
    +"#drillFiles:not(#_) .vx-tree .vx-tw{display:none!important;}"
    +"#drillFiles:not(#_) .vx-path{font-size:11px;padding:6px 10px;}"
    +"}"
    +"@media (min-width:821px) and (max-width:1180px){"
    +"#drillFiles:not(#_) .vault-explorer{grid-template-columns:164px minmax(0,1fr) 280px!important;}"
    +"#drillFiles:not(#_) .vx-tree,#drillFiles:not(#_) .vx-preview{padding:10px 8px!important;}"
    +"#drillFiles:not(#_) .vx-tree .vx-nav button,#drillFiles:not(#_) .vx-tree .vx-folder,#drillFiles:not(#_) .vx-tree .vx-cat{font-size:11px!important;min-height:28px!important;}"
    +"#drillFiles:not(#_) .vx-tree .vx-count{font-size:10px!important;}"
    +"#drillFiles:not(#_) .vx-tree .vx-title{font-size:10px!important;}"
    +"#drillFiles:not(#_) .vx-preview-name{font-size:13px!important;}"
    +"#drillFiles:not(#_) .vx-chip{font-size:10px!important;}"
    +"}";
    document.head.appendChild(st2);
  })();

  function grid(team,sel){
    return '<div class="sf-grid" data-team="'+team+'">'+FOPTS.map(function(o){
      return '<button class="sf-opt'+(o[0]===sel?' on':'')+'" data-k="'+o[0]+'">'+o[1]+'</button>';}).join('')+'</div>';
  }
  var ov=document.createElement("div");ov.id="startForm";
  ov.innerHTML='<div class="sf-card">'
   +'<h3>포메이션으로 시작</h3><p class="sf-sub">우리 팀과 상대 팀 포메이션을 골라 바로 배치합니다. 비워두려면 ‘빈 페이지’.</p>'
   +'<div class="sf-lab"><i style="background:#4d7dff"></i>우리 팀</div>'+grid("blue",ourKey)
   +'<div class="sf-lab"><i style="background:#C24A46"></i>상대 팀</div>'+grid("red",oppKey)
   +'<button class="sf-go" id="sfGo">시작</button>'
   +'</div>';
  function mount(){if(!document.getElementById("startForm"))document.body.appendChild(ov);}

  ov.addEventListener("click",function(e){
    var b=e.target.closest(".sf-opt");
    if(b){var g=b.parentNode,team=g.getAttribute("data-team");
      var ks=g.querySelectorAll(".sf-opt");for(var i=0;i<ks.length;i++)ks[i].classList.remove("on");
      b.classList.add("on");
      if(team==="blue")ourKey=b.getAttribute("data-k");else oppKey=b.getAttribute("data-k");
      return;}
    if(e.target.id==="sfGo"){applyStart();}
  });
  function applyStart(){
    try{state.players=[];}catch(error){console.warn('Formation setup',error.name)}
    try{if(ourKey)applyFormationTo("blue",ourKey);}catch(error){console.warn('Formation setup',error.name)}
    try{if(oppKey)applyFormationTo("red",oppKey);}catch(error){console.warn('Formation setup',error.name)}
    try{renderTokens();}catch(error){console.warn('Formation setup',error.name)}
    ov.classList.remove("on");
  }
  window.showStartFormation=function(){mount();ov.classList.add("on");};

  /* 시작 시 자동 표시 제거 — 빈 보드로 조용히 시작(사용자 요청: 처음에 묻지 않기) */
})();
