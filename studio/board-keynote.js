/* ===== 미팅 키노트 모드 ===== */
(function(){
  if(window.__ksInit)return; window.__ksInit=1;
  window.__ksTransition="slide";
  var built=false,strip,ov,ed,prog,zL,zR,trSel,hd,top,bot,edOpen=false;   /* 2.930 — top = 위 한 줄 도구줄 · 2.931 — bot = 폰 아래 줄(자주 쓰는 넷) */
  function ksPhone(){try{return window.matchMedia("(max-width:600px)").matches;}catch(_){return false;}}   /* 2.931 — 폰 판(가로 썸네일 줄·아래 줄)과 같은 경계 */
  function kAnim(f){var n=(f&&Array.isArray(f.frames))?f.frames.length:0;return n>=2?'<span class="kanim" title="장면 '+n+'개 — 발표에서 → 로 장면부터">▶ '+n+'</span>':'';}   /* 2.935 — 장면이 있는 슬라이드 표시 */
  function M(){return window.__meet;}
  function idx(){return M()?M().idx():-1;}
  function frames(){try{return anim.slides;}catch(e){return M()?M().frames():[];}}
  function inMeet(){return document.body.classList.contains("meet-mode")||document.body.classList.contains("focus-board");}
  function D(id){var e=document.createElement("div");e.id=id;return e;}

  var st=document.createElement("style");
  st.textContent=
   "#ksProg{position:absolute;left:0;top:0;height:3px;background:var(--blue,var(--ps-navy,#14213D));width:0;z-index:55;transition:width .25s;}"
  +"#ksHead{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:55;display:none;width:min(60%,700px);}"
  +"body.meet-mode #ksHead{display:block;}"
  +"#ksHead input{width:100%;box-sizing:border-box;background:rgba(10,14,22,.72);border:1px solid rgba(255,255,255,.16);border-radius:10px;color:#fff;font-family:inherit;font-weight:800;font-size:20px;text-align:center;padding:10px 14px;letter-spacing:-.01em;}"
  +"#ksHead input::placeholder{color:rgba(255,255,255,.38);font-weight:600;font-size:14px;}"
  +"#ksHead input:focus{border-color:var(--blue,var(--ps-navy,#14213D));outline:none;}"
  +"body.focus-board #ksHead input{background:rgba(10,14,22,.6);border-color:transparent;pointer-events:none;}"
  +"body.focus-board #ksHead.empty{display:none;}"
  +"#ksOv{position:absolute;left:18px;top:16px;z-index:54;max-width:48%;pointer-events:none;display:none;}"
  +"#ksOv.on{display:block;}"
  +"#ksOv .kt{font-size:23px;font-weight:800;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.65);letter-spacing:-.01em;}"
  +"#ksOv ul{margin:9px 0 0;padding:0;list-style:none;}"
  +"#ksOv li{font-size:14px;font-weight:600;color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.75);margin:6px 0;padding-left:17px;position:relative;}"
  +"#ksOv li:before{content:'';position:absolute;left:0;top:8px;width:7px;height:7px;border-radius:50%;background:var(--blue,var(--ps-navy,#14213D));}"
  /* 3.011 — 발표(슬라이드쇼)의 제목 띠·메모·장면 자막은 운동장과 같은 비율로(--ks-k, 아래 ksScale). 편집 화면 글자는 그대로 */
  +"body.focus-board #ksHead{transform:translateX(-50%) scale(var(--ks-k,1));transform-origin:50% 0;}"
  +"body.focus-board #ksOv{transform:scale(var(--ks-k,1));transform-origin:0 0;}"
  +"body.focus-board #animCapBar{transform:translateX(-50%) scale(var(--ks-k,1));transform-origin:50% 100%;}"
  +"#ksZoneL,#ksZoneR{position:absolute;top:0;bottom:60px;width:13%;z-index:53;display:none;}"
  +"#ksZoneL{left:0;}#ksZoneR{right:0;}"
  +"body.focus-board #ksZoneL,body.focus-board #ksZoneR{display:block;}"
  +"#ksStrip{position:absolute;left:0;top:0;bottom:0;width:154px;z-index:56;display:none;flex-direction:column;gap:9px;padding:11px 9px;overflow-y:auto;overflow-x:hidden;background:linear-gradient(90deg,rgba(8,12,16,.97),rgba(8,12,16,.6));scrollbar-width:thin;border-right:1px solid var(--line);}"
  +"body.meet-mode:not(.focus-board) #boardStage{padding-left:162px;}"
  +"body.meet-mode #ksStrip{display:flex;}body.focus-board #ksStrip{display:none;}"
  +"#ksStrip .ksc{flex:0 0 auto;width:100%;border:2px solid transparent;border-radius:10px;overflow:hidden;background:var(--panel,#141a22);cursor:pointer;position:relative;}"
  +"#ksStrip .ksc.on{border-color:var(--blue,var(--ps-navy,#14213D));}"
  +"#ksStrip .ksc .ktb{height:80px;background:#0c1a12;display:flex;align-items:center;justify-content:center;overflow:hidden;}"
  +"#ksStrip .ksc .ktb>svg{width:100%;height:100%;}"   /* 3.001 — 바로 아래 그림만. 썸네일 안의 공(1970 공은 안쪽 svg)까지 칸을 꽉 채워 슬라이드 줄에 커다란 공이 덮이던 것 */
  +"#ksStrip .ksc .kn{font-size:11px;font-weight:600;color:var(--txt,#e7ebf1);padding:4px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}"
  +"#ksStrip .ksc .ktb{position:relative;}#ksStrip .ksc .kanim{position:absolute;right:4px;bottom:4px;background:var(--blue,var(--ps-navy,#14213D));color:#fff;font-size:10px;font-weight:800;border-radius:5px;padding:0 6px;line-height:16px;pointer-events:none;}"
  +"#ksStrip .ksc .knum{position:absolute;left:4px;top:4px;background:rgba(0,0,0,.6);color:#fff;font-size:10px;font-weight:800;border-radius:5px;padding:1px 5px;}"
  +"#ksStrip .ksc .kx{position:absolute;right:3px;top:3px;background:rgba(0,0,0,.55);color:#fff;border:0;border-radius:5px;font-size:10px;cursor:pointer;width:18px;height:18px;line-height:1;}"
  +"#ksStrip .ksadd{flex:0 0 auto;width:56px;border:1px dashed var(--line);border-radius:10px;background:transparent;color:var(--txt-dim,#9aa4b3);font-size:22px;cursor:pointer;}"
  +"#ksEd{position:absolute;left:170px;bottom:58px;z-index:56;display:none;background:var(--panel,#141a22);border:1px solid var(--line);border-radius:12px;padding:10px 12px;width:min(420px,70vw);box-shadow:var(--shadow-md,0 16px 40px rgba(0,0,0,.5));}"
  +"body.meet-mode:not(.focus-board) #ksEd.on{display:block;}"
  +"#ksEd .kl{font-size:11px;font-weight:800;color:var(--txt-dim,#9aa4b3);margin-bottom:5px;letter-spacing:.04em;}"
  +"#ksEd input,#ksEd textarea{width:100%;box-sizing:border-box;background:var(--panel2,#1b232e);border:1px solid var(--line);border-radius:6px;color:var(--txt);font-family:inherit;padding:8px 10px;font-size:13px;}"
  +"#ksEd textarea{margin-top:7px;height:62px;resize:none;line-height:1.5;}"
  +"#ksTr{position:absolute;right:14px;bottom:58px;z-index:56;display:none;}"
  +"body.meet-mode:not(.focus-board) #ksTr{display:block;}"
  +"#ksTr select{background:var(--panel2,#1b232e);border:1px solid var(--line);border-radius:6px;color:var(--txt);font-family:inherit;font-size:12px;padding:7px 9px;font-weight:600;}"
  +"body.meet-mode #sitPanel{display:none!important;}body.meet-mode.kssit #sitPanel{display:flex!important;}"
  +"#ksSit{position:absolute;right:14px;top:12px;z-index:57;display:none;background:var(--panel2,#1b232e);border:1px solid var(--line);color:var(--txt);border-radius:10px;padding:8px 12px;font-weight:800;font-size:12px;cursor:pointer;}"
  +"body.meet-mode:not(.focus-board) #ksSit{display:block;}#ksSit.on{background:var(--blue,var(--ps-navy,#14213D));border-color:var(--blue,var(--ps-navy,#14213D));color:#fff;}"
  +".ksbar{display:flex;flex-direction:column;gap:6px;margin-bottom:4px;}"
  +".ksbar button{width:100%;border:1px solid var(--line);background:var(--panel2,#1b232e);color:var(--txt);border-radius:6px;padding:9px 6px;font-family:inherit;font-weight:800;font-size:12px;cursor:pointer;}"
  +".ksbar .ksshow{background:var(--blue,var(--ps-navy,#14213D));border-color:var(--blue,var(--ps-navy,#14213D));color:#fff;}"
  +".ksbar .kssave{background:var(--green,#22a06b);border-color:var(--green,#22a06b);color:#fff;}"
  +"body.meet-mode #vaultSave{display:none!important;}"
  +"body.editing #vaultSave,body.editing #boardManualSave,body.meet-mode #boardManualSave{display:none!important;}"
  +".ksbar .kstxt.on{background:var(--blue,var(--ps-navy,#14213D));border-color:var(--blue,var(--ps-navy,#14213D));color:#fff;}"
  +"#ksStrip .ksc .kdup{position:absolute;right:23px;top:3px;background:rgba(0,0,0,.55);color:#fff;border:0;border-radius:5px;font-size:10px;cursor:pointer;width:18px;height:18px;line-height:1;}"
  +".kspop{position:fixed;z-index:99999;background:var(--panel,#141a22);border:1px solid var(--line);border-radius:10px;box-shadow:0 16px 40px rgba(0,0,0,.5);padding:6px;min-width:160px;}"
  +".kspop button{display:block;width:100%;text-align:left;background:none;border:0;color:var(--txt);font-family:inherit;font-size:13px;font-weight:600;padding:8px 11px;border-radius:6px;cursor:pointer;}"
  +".kspop button:hover{background:var(--panel2,#1b232e);}";
  document.head.appendChild(st);

  function build(){
    if(built)return; var stg=document.getElementById("boardStage")||document.body;
    prog=D("ksProg"); ov=D("ksOv"); strip=D("ksStrip"); ed=D("ksEd"); zL=D("ksZoneL"); zR=D("ksZoneR"); trSel=D("ksTr"); hd=D("ksHead"); top=D("ksTop"); bot=D("ksBot");
    bot.setAttribute("role","toolbar"); bot.setAttribute("aria-label","미팅 — 자주 쓰는 것");
    top.setAttribute("role","toolbar"); top.setAttribute("aria-label","미팅 도구");
    hd.innerHTML='<input id="ksHeadIn" maxlength="80" placeholder="슬라이드 제목">';
    hd.querySelector("#ksHeadIn").addEventListener("input",function(e){var f=frames()[idx()];if(f){f.title=e.target.value;ovRender();stripRender();edSync();}});
    trSel.innerHTML='<select id="ksTrSel"><option value="slide">전환: 슬라이드</option><option value="fade">전환: 페이드</option><option value="none">전환: 없음</option></select>';
    /* 2.930 — 페이지 보기(넓은 화면)에서는 이 칸이 오른쪽에 늘 서는 «이 슬라이드» 칸이 된다(맨 위 문구·운동장 편집 줄은 그때만) */
    ed.innerHTML='<div class="kl">이 슬라이드</div><label class="ks-fl" for="ksTitle">제목</label><input id="ksTitle" placeholder="제목 (예: 후방 빌드업)"><label class="ks-fl" for="ksPoints">메모 <span>한 줄에 하나</span></label><textarea id="ksPoints" placeholder="포인트 — 한 줄에 하나"></textarea>'
      +'<div class="ks-pgonly"><label class="ks-fl" for="ksBrand">맨 위 문구</label><input id="ksBrand" maxlength="80" placeholder="PROCESS"><p class="ks-tip">모든 슬라이드에 같이 적용됩니다.</p><div class="ks-sep"></div><div class="ks-fl">운동장</div><button type="button" id="ksEditPitch">운동장 편집 ›</button><p class="ks-tip" id="ksOrientTip"></p></div>';
    [prog,ov,strip,ed,trSel,zL,zR,hd,top,bot].forEach(function(e){stg.appendChild(e);});
    ed.querySelector("#ksBrand").addEventListener("input",function(e){var f=frames()[idx()];if(f){var _bv=e.target.value;frames().forEach(function(s){s.pageBrand=_bv;});ovRender();}   /* 2.960 — 맨 위 문구는 미팅 전체의 머리글(사용자 «쓰면 다른 페이지도 전부 적용») */});
    ed.querySelector("#ksEditPitch").onclick=function(){try{window.__meetingPageEdit();}catch(_){}};
    zL.onclick=function(){if(window.__meetStep)window.__meetStep(-1);else if(M())M().go(idx()-1);};   /* 2.935 — 장면부터(키보드 ←→ 와 같은 길) */
    zR.onclick=function(){if(window.__meetStep)window.__meetStep(1);else if(M())M().go(idx()+1);};
    trSel.querySelector("#ksTrSel").onchange=function(e){window.__ksTransition=e.target.value;};
    ed.querySelector("#ksTitle").addEventListener("input",function(e){var f=frames()[idx()];if(f){f.title=e.target.value;ovRender();stripRender();}});
    ed.querySelector("#ksPoints").addEventListener("input",function(e){var f=frames()[idx()];if(f){f.points=e.target.value.split("\n").map(function(s){return s.trim();}).filter(Boolean);ovRender();}});
    built=true;
  }
  function ksPop(x,y,items,above){   /* 2.931 — above: 아래 줄에서 연 메뉴는 버튼 위로 */
    var ex=document.getElementById("ksPop");if(ex)ex.remove();var m=document.createElement("div");m.className="kspop";m.id="ksPop";items.forEach(function(it){var b=document.createElement("button");b.textContent=it[0];b.onclick=function(ev){ev.stopPropagation();try{it[1]();}catch(_){}m.remove();};m.appendChild(b);});document.body.appendChild(m);var w=m.offsetWidth,hh=m.offsetHeight;m.style.left=Math.max(8,Math.min(x,window.innerWidth-w-8))+"px";m.style.top=Math.max(8,Math.min(above?y-hh-4:y,window.innerHeight-hh-8))+"px";setTimeout(function(){document.addEventListener("click",function cl(){m.remove();document.removeEventListener("click",cl);},{once:true});},0);}
  var LAYOUTS=[["빈 작전판","",[]],["공격 국면","공격 국면",[]],["수비 국면","수비 국면",[]],["전환 (공↔수)","전환",[]],["세트피스","세트피스",[]],["상대 분석","상대 분석",["강점 — ","약점 — ","세트피스 — ","키 플레이어 — "]]];
  function ksLayoutMenu(a){var r=a.getBoundingClientRect();ksPop(r.left,r.bottom+4,[["표지·썸네일",function(){if(window.PSMeetCover)PSMeetCover.add();}]].concat(LAYOUTS.map(function(L){return [L[0],function(){if(M())M().newSlide(L[1],L[2]);}];})));}
  function ksShowMenu(a,above){var r=a.getBoundingClientRect();ksPop(r.left,above?r.top:r.bottom+4,[["처음부터",function(){if(M())M().show(true);}],["현재 슬라이드부터",function(){if(M())M().show(false);}]],above);}
  function ksCtxMenu(e,i){ksPop(e.clientX,e.clientY,[["새 슬라이드",function(){if(M()){M().go(i);M().newSlide("",[]);}}],["복제",function(){if(M())M().dup(i);}],["삭제",function(){if(M())M().del(i);}],[ksPhone()?"앞으로 이동":"위로 이동",function(){if(M())M().move(i,i-1);}],[ksPhone()?"뒤로 이동":"아래로 이동",function(){if(M())M().move(i,i+1);}]]);}
  function stripRender(){
    if(!strip)return; var fr=frames(),ci=idx(),_sl=strip.scrollLeft,_st=strip.scrollTop; strip.innerHTML="";   /* 2.931 — 다시 그려도 스크롤 자리 유지(폰 가로 줄은 넘길 때마다 맨 앞으로 튀었다) */
    var bar=document.createElement("div");bar.className="ksbar";
    var direction=document.createElement("div");direction.className="ks-direction";direction.setAttribute("role","group");direction.setAttribute("aria-label","미팅 페이지 방향");
    [["portrait","세로형"],["landscape","가로형"]].forEach(function(x){   /* 2.970 — 세로형 먼저(사용자) */var b=document.createElement("button");b.type="button";b.textContent=x[1];b.setAttribute("aria-pressed",String(meetingPdfOrientation(fr)===x[0]));b.onclick=function(){window.__meetingPageChoose(x[0]);};direction.appendChild(b);});bar.appendChild(direction);
    var editBoard=document.createElement("button");editBoard.className="ksmode";editBoard.textContent=window.__meetingPageActive?"운동장 편집":"페이지 보기";editBoard.onclick=function(){if(window.__meetingPageActive)window.__meetingPageEdit();else{window.__meetingPageActive=true;window.__ksRender();}};bar.appendChild(editBoard);
    var bn=document.createElement("button");bn.className="ksnew";bn.textContent="＋ 새 슬라이드";bn.onclick=function(e){ksLayoutMenu(e.currentTarget);};
    var bs=document.createElement("button");bs.className="ksshow";bs.innerHTML="<svg width='11' height='11' viewBox='0 0 24 24' fill='currentColor' style='vertical-align:-1px'><path d='M7 4l13 8-13 8z'/></svg> 슬라이드쇼";bs.onclick=function(e){ksShowMenu(e.currentTarget);};
    var bt=document.createElement("button");bt.className="kstxt"+(edOpen?" on":"");bt.innerHTML="<svg width='15' height='15' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' style='vertical-align:-2px'><path d='M4 20l1-4L16 5l3 3L8 19z'/><path d='M14 7l3 3'/></svg> 제목·메모";bt.onclick=function(){edOpen=!edOpen;edSync();stripRender();if(edOpen){try{var ti=ed.querySelector("#ksTitle");if(ti)setTimeout(function(){ti.focus();},0);}catch(_){}}};
    var bsave=document.createElement("button");bsave.className="kssave";bsave.textContent="보관함 저장";bsave.onclick=function(){try{if(window.__vaultSave)window.__vaultSave();}catch(_){}};
    /* 2.930 — PDF·PPT 두 버튼 → «내보내기 ⌄» 하나(위 한 줄에 들어가게) */
    var bexp=document.createElement("button");bexp.className="ksexp";bexp.setAttribute("aria-haspopup","menu");bexp.innerHTML="내보내기 <svg width='11' height='11' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round' style='vertical-align:-1px'><path d='M6 9l6 6 6-6'/></svg>";
    bexp.onclick=function(e){var r=e.currentTarget.getBoundingClientRect();ksPop(r.left,r.bottom+4,[["PDF로 내보내기",function(){exportMeetingPDF();}],["PPT로 내보내기",function(){try{exportPPTX();}catch(_){}}],["MP4 영상으로 내보내기",function(){exportVideoSheet("meeting");}]]);};   /* 2.970 — 슬라이드 영상 */
    var gap=document.createElement("span");gap.className="ks-gap";
    bar.appendChild(bn);bar.appendChild(bt);
    var bmm=null; try{ bmm=window.__meetMatchBtn&&window.__meetMatchBtn(); if(bmm)bar.appendChild(bmm); }catch(_){}   /* 2.928 — 경기 연결 */
    bar.appendChild(gap);bar.appendChild(bs);bar.appendChild(bexp);bar.appendChild(bsave);
    if(top){top.innerHTML="";top.appendChild(bar);}else strip.appendChild(bar);   /* 2.930 — 위 한 줄 */
    /* 2.931 — 폰 아래 줄(목업 안 A · 폰): 자주 쓰는 넷을 엄지 자리에. 같은 일을 하는 위 줄 버튼을 그대로 부른다(동작을 두 벌 두지 않는다).
       위 줄에서는 이 넷·새 슬라이드(썸네일 줄 끝 ＋)를 폰에서만 숨긴다 → 위에는 방향 · 보관함 저장만 */
    if(bot){ bot.innerHTML="";
      var kb=function(label,cls,fn,menu){var b=document.createElement("button");b.type="button";b.className=cls;b.textContent=label;if(menu)b.setAttribute("aria-haspopup","menu");b.onclick=fn;bot.appendChild(b);return b;};
      kb("제목·메모","kb-txt"+(edOpen?" on":""),function(){bt.onclick();}).setAttribute("aria-pressed",String(!!edOpen));
      kb(window.__meetingPageActive?"운동장 편집":"페이지 보기","kb-mode",function(){editBoard.onclick();});
      kb("슬라이드쇼","kb-show",function(e){ksShowMenu(e.currentTarget,true);},true);
      kb("더보기","kb-more",function(e){var r=e.currentTarget.getBoundingClientRect(),it=[];
        if(bmm)it.push([(bmm.textContent||"").trim()||"경기 연결",function(){bmm.click();}]);
        if(window.__meetImportLibrary&&__meetImportLibrary.can())it.push(["보관함에서 가져오기",__meetImportLibrary]);
        it.push(["PDF로 내보내기",function(){exportMeetingPDF();}],["PPT로 내보내기",function(){try{exportPPTX();}catch(_){}}],["MP4 영상으로 내보내기",function(){exportVideoSheet("meeting");}]);   /* 2.970 */
        /* 슬라이드 전환도 여기(폰에서 #ksTr 은 운동장 귀퉁이를 덮어 숨긴다) — 같은 값·같은 고르개 */
        [["slide","슬라이드"],["fade","페이드"],["none","없음"]].forEach(function(t){it.push(["전환: "+t[1]+(window.__ksTransition===t[0]?" ✓":""),function(){window.__ksTransition=t[0];try{var sel=document.getElementById("ksTrSel");if(sel)sel.value=t[0];}catch(_){}}]);});
        ksPop(Math.max(8,r.right-180),r.top,it,true);},true);
    }
    fr.forEach(function(f,i){
      var c=document.createElement("div");c.className="ksc"+(i===ci?" on":"");c.setAttribute("draggable","true");
      c.innerHTML='<div class="ktb">'+PSSafe.svg(f.thumb||'')+kAnim(f)+'</div><div class="kn">'+esc(f.title||("슬라이드 "+(i+1)))+'</div><span class="knum">'+(i+1)+'</span><button class="kx" title="삭제"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-1px"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg></button><button class="kdup" title="복제"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" style="vertical-align:-1px"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg></button>';
      c.onclick=function(e){ if(e.target.closest(".kx")){if(M())M().del(i);return;} if(e.target.closest(".kdup")){if(M())M().dup(i);return;} if(i===ci&&ksPhone()){ksCtxMenu(e,i);return;}   /* 2.931 — 폰: 지금 슬라이드를 한 번 더 누르면 복제·삭제·이동(2.458 팀 칩 재탭과 같은 문법) */ if(M())M().go(i); };
      c.oncontextmenu=function(e){e.preventDefault();ksCtxMenu(e,i);};
      c.addEventListener("dragstart",function(e){window.__ksDrag=i;try{e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain","x");}catch(_){}});
      c.addEventListener("dragover",function(e){e.preventDefault();});
      c.addEventListener("drop",function(e){e.preventDefault();var from=window.__ksDrag;window.__ksDrag=null;if(from!=null&&M())M().move(from,i);});
      strip.appendChild(c);
    });
    /* 2.931 — 폰 가로 줄 끝의 ＋(목업 안 A · 폰). 넓은 화면은 위 줄 «＋ 새 슬라이드»가 맡아 CSS 로 숨긴다 */
    var kadd=document.createElement("button");kadd.type="button";kadd.className="ksadd ksadd-ph";kadd.setAttribute("aria-label","새 슬라이드");kadd.textContent="＋";kadd.onclick=function(e){ksLayoutMenu(e.currentTarget);};strip.appendChild(kadd);
    strip.scrollLeft=_sl;strip.scrollTop=_st;
    try{ var _on=strip.querySelector(".ksc.on"); if(_on){ if(ksPhone()){var a0=_on.offsetLeft,a1=a0+_on.offsetWidth; if(a0<strip.scrollLeft+8)strip.scrollLeft=a0-12; else if(a1>strip.scrollLeft+strip.clientWidth-8)strip.scrollLeft=a1-strip.clientWidth+12;}
      else {var t0=_on.offsetTop,t1=t0+_on.offsetHeight; if(t0<strip.scrollTop)strip.scrollTop=t0-8; else if(t1>strip.scrollTop+strip.clientHeight)strip.scrollTop=t1-strip.clientHeight+8;} } }catch(_){}   /* 지금 슬라이드는 늘 보이게 — 줄만 움직인다(화면은 안 움직인다) */
    /* 1.541 — 손가락 순서 바꾸기(아이패드에서 장면이 안 끌리던 문제). 첫 줄의 도구 바(.ksbar)는 제외된다. */
    try{ PSTouchSort(strip,".ksc",function(a,b){ if(M())M().move(a,b); },{ctl:".kx,.kdup"}); }catch(_){}
  }
  function ovRender(){ if(window.__meetingPageRefresh)window.__meetingPageRefresh();if(!ov)return; var f=frames()[idx()];
    /* 제목은 운동장 위 헤더(#ksHead)로 — 오버레이에는 포인트만 */
    if(f&&f.points&&f.points.length){ ov.innerHTML='<ul>'+f.points.map(function(p){return '<li>'+esc(p)+'</li>';}).join('')+'</ul>'; ov.classList.add("on"); }
    else ov.classList.remove("on");
    headSync(f); ksScaleSoon(); }
  /* ══ 3.011 · 발표 글자는 운동장과 같은 비율 ══
     오류 제보 f9cff618 «PC 에서 경기 준비를 작성하고 아이패드로 보는데 글씨 크기나 애니메이션 크기가 맞지 않습니다».
     운동장(SVG)은 화면에 맞춰 늘고 주는데 제목 띠(20px)·메모(14px)·장면 자막은 px 고정이었다. 그래서 운동장이 작은 화면일수록
     글자가 상대적으로 커져 운동장을 더 덮고(아이패드 가로: 메모가 터치라인 안 선수 위로), 큰 화면에선 작아 보였다.
     기준: PC 무대 1600×840 에서 같은 판이 그려지는 크기 = 지금 글자 크기(k=1). 지금 화면의 운동장 한 단위 px ÷ 그 값 = k.
     읽을 수 있게 0.8~1.4 로 묶는다. 폰은 폰 판의 크기를 그대로 둔다(k=1). 편집 화면(focus-board 밖)은 바꾸지 않는다. */
  var KS_REF_W=1600,KS_REF_H=840,ksRaf=0;
  function ksScale(){ try{ var b=document.body; if(!b)return;
    var phone=false; try{ phone=(typeof window.psBoardDevice==="function")&&window.psBoardDevice()==="phone"; }catch(_){}
    if(!b.classList.contains("focus-board")||phone){ if(b.style.getPropertyValue("--ks-k"))b.style.removeProperty("--ks-k"); return; }
    var sv=document.getElementById("board"); if(!sv)return;
    var r={width:sv.clientWidth,height:sv.clientHeight}, vb=String(sv.getAttribute("viewBox")||"").split(/[\s,]+/).map(Number);   /* 변형 전 크기 — 3D 보기의 기울임은 넣지 않는다 */
    if(!(r.width>0&&r.height>0))r=sv.getBoundingClientRect();
    if(!(r.width>0&&r.height>0&&vb.length===4&&vb[2]>0&&vb[3]>0))return;
    var pb=window.__pvBox, bw=(pb&&pb[2]>0)?pb[2]:vb[2], bh=(pb&&pb[3]>0)?pb[3]:vb[3];   /* 보여 줄 운동장 범위(여백 확장 전) — 방향·하프 보기에 따라 */
    var s=Math.min(r.width/vb[2],r.height/vb[3]), ref=Math.min(KS_REF_W/bw,KS_REF_H/bh);
    if(!(s>0&&ref>0))return;
    var k=Math.max(.8,Math.min(1.4,s/ref)), v=String(Math.round(k*1000)/1000);
    if(b.style.getPropertyValue("--ks-k")!==v)b.style.setProperty("--ks-k",v);
  }catch(_){} }
  function ksScaleSoon(){ if(ksRaf)return; ksRaf=requestAnimationFrame(function(){ ksRaf=0; ksScale(); }); }   /* 장을 넘기면 viewBox(applyView)가 그 뒤에 바뀐다 — 한 프레임 뒤에 잰다 */
  window.__ksScale=ksScaleSoon;
  window.addEventListener("resize",ksScaleSoon);   /* 전체 화면 들어가기·나오기 · 아이패드 돌리기 */
  try{ var _ksb=document.getElementById("board"); if(_ksb){   /* 무대가 커지거나(발표 들어가며 도구줄이 빠짐) 판이 다시 맞춰지면(viewBox) 다시 잰다 — 발표 밖에선 바로 돌아간다 */
    if(window.ResizeObserver)new ResizeObserver(ksScaleSoon).observe(_ksb);
    if(window.MutationObserver)new MutationObserver(ksScaleSoon).observe(_ksb,{attributes:true,attributeFilter:["viewBox"]}); } }catch(_){}
  function headSync(f){ try{ if(!hd)return; if(f===undefined)f=frames()[idx()];
    var inp=hd.querySelector("#ksHeadIn"); if(!inp)return;
    if(document.activeElement!==inp) inp.value=(f&&f.title)||"";
    hd.classList.toggle("empty",!((f&&f.title)||"").trim());
  }catch(_){} }
  function progRender(){ if(!prog)return; var n=frames().length,ci=idx(); prog.style.width=(n?((ci+1)/n*100):0)+"%"; }
  function edSync(){ if(!ed)return; var f=frames()[idx()]; ed.classList.toggle("on",edOpen&&!!f); if(f){ var ti=ed.querySelector("#ksTitle"),pi=ed.querySelector("#ksPoints"),bi=ed.querySelector("#ksBrand"),ot=ed.querySelector("#ksOrientTip"); if(ti&&document.activeElement!==ti)ti.value=f.title||""; if(pi&&document.activeElement!==pi)pi.value=(f.points||[]).join("\n"); if(bi&&document.activeElement!==bi)bi.value=(f.pageBrand==null?"PROCESS":f.pageBrand); if(ot){var _land=meetingPdfOrientation(frames())==="landscape";ot.textContent=(_land?"가로형은 화면·발표에 맞는 모양입니다.":"세로형은 PDF·폰에서 읽기 좋은 모양입니다.")+" 방향은 모든 슬라이드에 같이 적용됩니다.";} } }
  document.addEventListener("keydown",function(e){ if(!document.body.classList.contains("meet-mode"))return; var t=e.target; if(t&&(t.tagName==="INPUT"||t.tagName==="TEXTAREA"||t.isContentEditable))return; var mk=e.metaKey||e.ctrlKey; if(mk&&(e.key==="m"||e.key==="M")){e.preventDefault();if(M())M().newSlide("",[]);} else if(mk&&(e.key==="d"||e.key==="D")){e.preventDefault();if(M())M().dup(M().idx());} });
  window.__ksRender=function(){ if(!inMeet())return; build(); stripRender(); ovRender(); progRender(); edSync(); };
  window.__ksThumb=function(i){ if(!strip)return; var c=strip.querySelectorAll(".ksc")[i]; if(c){var f=frames()[i];var t=c.querySelector(".ktb");if(t&&f)t.innerHTML=PSSafe.svg(f.thumb||"")+kAnim(f);} };
  window.__ksEnter=function(){ build(); try{ if(M()){ if(frames().length===0){ if(window.__meetBlank){var _mb={players:[],equipment:[],ball:{x:CX,y:CY},drawings:[],orientation:(meetingPdfOrientation(anim.slides)==="landscape"?"h":"v"),area:state.area,pitchView:pitchViewKey(),tokenScale:state.tokenScale,teamColors:dc(state.teamColors||{}),gkColors:dc(state.gkColors||{}),teamColor2:dc(state.teamColor2||{}),teamPattern:dc(state.teamPattern||{}),teamStrokeC:dc(state.teamStrokeC||{}),customImages:dc(state.customImages||[])}; window.__meetBlank=false; var _seeded=false; try{_seeded=!!(window.__meetSeed&&window.__meetSeed(_mb));}catch(_){}   /* 2.959 — 빈 새 미팅은 기본 9장(22명씩)으로 시작. 실패하면 예전처럼 빈 한 장 */ if(!_seeded){try{loadSnap(_mb);}catch(_){} M().add();} } else { M().add(); } } else { M().go(0); } } }catch(_){} window.__ksRender(); try{setTimeout(function(){window.dispatchEvent(new Event("resize"));},70);setTimeout(function(){window.dispatchEvent(new Event("resize"));},320);}catch(_){} };
  window.__ksExit=function(){ if(ov)ov.classList.remove("on"); try{if(!window.__ksQ)setTimeout(function(){window.dispatchEvent(new Event("resize"));},70);}catch(_){} };
})();
