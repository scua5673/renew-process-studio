/* ══ 2.985 · 패턴북 화면(#bkRail) ════════════════════════════════════════════
   사용자: «보관함에서 플레이북 만들고 싶어 — 시퀀스별로 애니메이션» · «기존 작전판을 가져올 수도 있게» · «기존 보드를 활용해 만들 수 있게».
   새 편집기를 만들지 않는다 — 판·도구·도크·장면 줄은 지금 보드 그대로이고, 여기서는 그 옆에 «시퀀스 목록 + 이 시퀀스(이름·묶음·단계)» 한 기둥만 세운다.
   · 시퀀스 = 페이지(window.__psPages.book) · 단계 = 장면에 붙는 이름표(window.__bkStage) · 저장은 작전판과 같은 길(저장 단추·⌘S).
   · 기둥은 #boardStage 밖(body, fixed)에 서고 무대는 margin-left 로 비킨다 — 무대 안의 겹침(선택 패널·힌트·자막)이 전부 운동장 쪽에 그대로 남는다.
     자리는 CSS 가 아니라 실측(place)으로 잡는다: 위 = 무대 위, 아래 = 도크 위.
   · 폰(≤767 · ps-phone-work)은 기둥이 없다 — 페이지 띠가 시퀀스 고르개다(편집 도구가 없는 화면, 2.086). */
(function(){
  if(window.__bkUiInit)return; window.__bkUiInit=1;
  function P(){ return (window.__psPages&&window.__psPages.book)||null; }
  function S(){ return window.__bkStage||null; }
  function $id(i){ return document.getElementById(i); }
  function mk(t,c,x){ var e=document.createElement(t); if(c)e.className=c; if(x!=null)e.textContent=x; return e; }
  function tell(m){ try{ window.toast&&window.toast(m); }catch(_){} }
  function on(){ try{ return !!(window.__vaultBook&&window.__vaultEdit&&(window.__csView||"board")==="board"); }catch(_){ return false; } }
  function wide(){ try{ var b=document.body.classList; return window.innerWidth>=768&&!b.contains("ps-phone-work")&&!b.contains("ps-dock"); }catch(_){ return false; } }
  function ro(){ return !!window.__vaultReadOnly; }
  var W=248,rail=null,was=false,inSync=false,listSig="",stgSig="",seqSig="",allRun=0,allSeq=0,busy=0,menu=null,obs=null,openG={},bookWas=false,mapWant=false,mapEl=null,mapSig="";

  function build(){
    rail=mk("aside"); rail.id="bkRail"; rail.setAttribute("aria-label","패턴북 시퀀스"); rail.hidden=true;
    rail.innerHTML='<div class="bk-h"><button type="button" class="bk-btn" id="bkMapBtn" title="국면 지도 — 국면마다 채운 시퀀스를 한눈에 봅니다">지도</button><span class="bk-n" id="bkN"></span><span class="bk-sp"></span>'
      +'<button type="button" class="bk-btn" id="bkImp" title="보관함의 작전판이나 보드에 그려 둔 판을 시퀀스로 가져옵니다 — 원본은 그대로 둡니다">가져오기</button>'
      +'<button type="button" class="bk-btn pri" id="bkAdd" aria-label="새 시퀀스" title="새 시퀀스 — 지금 국면에 만들고, 선수 배치는 지금 시퀀스의 첫 장면에서 이어받습니다">＋</button></div>'
      +'<div class="bk-list" id="bkList"></div>'
      +'<div class="bk-det" id="bkDet"><div class="bk-sec" id="bkSeqF"></div><div class="bk-sec" id="bkStg"></div><div class="bk-sec" id="bkSeqX"></div></div>';   /* 이름 → 단계(자주 만지는 것) → 설명(한 번 적는 것) */
    document.body.appendChild(rail);
    $id("bkAdd").onclick=function(){ stopAll(); var p=P(); if(p&&p.add()){ setTimeout(function(){ var n=$id("bkName"); if(n){ try{n.focus();}catch(_){} } },80); } };
    $id("bkImp").onclick=function(){ stopAll(); openImport(); };
    $id("bkMapBtn").onclick=function(){ stopAll(); if(mapEl)closeMap(); else openMap(); };
    document.addEventListener("pointerdown",function(e){ if(menu&&!menu.contains(e.target)&&!(e.target.closest&&e.target.closest(".bk-more")))closeMenu(); },true);
    try{ if(window.ResizeObserver){ obs=new ResizeObserver(function(){ place(); }); var st=$id("boardStage"),dk=$id("ps-command-dock"); if(st)obs.observe(st); if(dk)obs.observe(dk); } }catch(_){}
  }
  /* 자리 — 무대 왼쪽(무대가 비켜 준 만큼), 위는 무대 위, 아래는 도크 위 */
  function place(){
    if(!rail||rail.hidden)return;
    var st=$id("boardStage"); if(!st)return; var r=st.getBoundingClientRect(); if(!r.width||!r.height)return;
    var dk=$id("ps-command-dock"),dr=null; try{ if(dk&&getComputedStyle(dk).display!=="none")dr=dk.getBoundingClientRect(); }catch(_){}
    var vh=window.innerHeight,top=Math.max(0,Math.round(r.top+6)),bottom=(dr&&dr.height>0&&dr.top>top+120)?Math.round(vh-dr.top+8):12;
    if(obs&&dk&&!dk.__bkObs){ try{obs.observe(dk);dk.__bkObs=1;}catch(_){} }
    rail.style.left=Math.max(8,Math.round(r.left-(W+12)+12))+"px"; rail.style.top=top+"px"; rail.style.height=Math.max(180,vh-bottom-top)+"px";
  }
  function refit(){ [0,90,340].forEach(function(t){ setTimeout(function(){ try{ window.dispatchEvent(new Event("resize")); }catch(_){} place(); },t); }); }

  /* ── 시퀀스 목록 — 2.990: 국면 나무. 채운 국면만 머리가 서고(빈 국면은 지도가 보여 준다), 여섯 개까지는 다 펼친다 ── */
  function grpOpen(g,L){ if(openG[g.slot]!=null)return !!openG[g.slot]; if(L.length<=6)return true; return g.items.some(function(i){ return !!(L[i]&&L[i].cur); }); }
  function renderList(){
    var p=P(); if(!p)return; var L=p.list(),sig=JSON.stringify(L)+"|"+(ro()?1:0)+"|"+JSON.stringify(openG);
    if(sig===listSig)return; listSig=sig;
    var box=$id("bkList"),keep=box.scrollTop; box.textContent=""; $id("bkN").textContent="시퀀스 "+L.length;
    bkTree(L,bkMO()).forEach(function(g){
      if(!g.items.length)return;
      var open=grpOpen(g,L),h=mk("div","bk-gh"+(g.kind==="mo"?"":" etc")+((!ro()&&g.kind==="mo")?"":" noadd")); h.setAttribute("role","button"); h.tabIndex=0; h.setAttribute("aria-expanded",open?"true":"false"); h.setAttribute("data-slot",g.slot);
      h.appendChild(mk("span","car",open?"▾":"▸")); h.appendChild(mk("span","gn",g.kind==="grp"?("묶음 · "+g.name):g.name)); h.appendChild(mk("span","gc",String(g.items.length)));
      if(!ro()&&g.kind==="mo"){ var a=mk("button","bk-ic bk-gadd","＋"); a.type="button"; a.title=g.name+"에 새 시퀀스"; a.setAttribute("aria-label",g.name+"에 새 시퀀스"); a.onclick=function(e){ e.stopPropagation(); addTo(g.key,""); }; h.appendChild(a); }
      h.onclick=function(){ openG[g.slot]=!open; renderList(); };
      h.onkeydown=function(e){ if(e.target===h&&(e.key==="Enter"||e.key===" ")){ e.preventDefault(); h.click(); } };
      box.appendChild(h);
      if(!open)return;
      g.items.forEach(function(i,k){ var x=L[i];
        var b=mk("div","bk-row in"+(x.cur?" on":"")); b.setAttribute("role","button"); b.tabIndex=0; if(x.cur)b.setAttribute("aria-current","true");
        b.appendChild(mk("span","no",String(x.i+1)));
        var w=mk("span","tx"),mt=mk("span","mt"); w.appendChild(mk("span","nm",x.label));
        if(x.phName){ mt.appendChild(mk("u","",x.phName)); mt.appendChild(document.createTextNode(" · ")); }   /* 세부 국면 꼬리표 */
        mt.appendChild(document.createTextNode(x.stages+"단계 · "+x.scenes+"장면")); w.appendChild(mt); b.appendChild(w);
        if(!ro()){ var m=mk("button","bk-ic bk-more","⋯"); m.type="button"; m.title="시퀀스 메뉴"; m.setAttribute("aria-label",x.label+" 메뉴");
          m.onclick=function(e){ e.stopPropagation(); if(menu&&menu.__for===x.i){ closeMenu(); return; } openMenu(m,x,L.length,k>0?g.items[k-1]:-1,k<g.items.length-1?g.items[k+1]:-1); }; b.appendChild(m); }
        b.onclick=function(){ if(!x.cur){ stopAll(); try{ var s=S(); if(s)s.stop(); }catch(_){} p.go(x.i); } };
        b.onkeydown=function(e){ if(e.target===b&&(e.key==="Enter"||e.key===" ")){ e.preventDefault(); b.click(); } };
        box.appendChild(b);
      });
    });
    if(!ro()){ var more=mk("button","bk-gmore","＋ 다른 국면에 만들기"); more.type="button"; more.id="bkOther"; more.title="국면 지도에서 자리를 골라 시퀀스를 만듭니다"; more.onclick=function(){ stopAll(); openMap(); }; box.appendChild(more); }
    box.scrollTop=keep;
    $id("bkAdd").hidden=ro(); $id("bkImp").hidden=ro();
  }
  function closeMenu(){ if(menu){ try{menu.remove();}catch(_){} menu=null; } }
  function openMenu(anchor,x,n,up,down){   /* 2.990 — up·down = 같은 국면 안의 이웃 번호(없으면 -1) */
    closeMenu(); var p=P(); if(!p)return; menu=mk("div","bk-menu"); menu.__for=x.i; menu.setAttribute("role","menu");
    [["복제",function(){ p.dup(x.i); },true],["위로 옮기기",function(){ p.move(x.i,up); },up>=0],["아래로 옮기기",function(){ p.move(x.i,down); },down>=0],["삭제",function(){ p.del(x.i); },n>1,"del"]]
      .forEach(function(it){ if(!it[2])return; var b=mk("button",it[3]||"",it[0]); b.type="button"; b.setAttribute("role","menuitem"); b.onclick=function(e){ e.stopPropagation(); closeMenu(); stopAll(); it[1](); }; menu.appendChild(b); });
    rail.appendChild(menu);
    var rr=rail.getBoundingClientRect(),ar=anchor.getBoundingClientRect(),top=ar.bottom-rr.top+2; if(top+menu.offsetHeight>rr.height-6)top=Math.max(6,ar.top-rr.top-menu.offsetHeight-2);
    menu.style.top=top+"px";
  }

  /* ── 이 시퀀스: 이름 · 묶음 · 신호 · 언제 쓰나 ── */
  function fld(label,el){ var f=mk("label","bk-f"); f.appendChild(mk("span","",label)); f.appendChild(el); return f; }
  function inp(id,val,ph,max,fn,area){ var e=document.createElement(area?"textarea":"input"); if(!area)e.type="text"; e.id=id; e.className="bk-in"; e.value=val||""; e.placeholder=ph||""; e.maxLength=max; if(area)e.rows=2;
    e.autocomplete="off"; e.addEventListener("input",function(){ fn(e.value); }); return e; }
  function renderSeq(force){
    var p=P(); if(!p)return; var L=p.list(),x=L[p.idx()]||L[0],top=$id("bkSeqF"),host=$id("bkSeqX"); if(!x||!host||!top)return;
    var sig=x.i+"|"+L.length+"|"+(ro()?1:0),ae=document.activeElement;
    if(!force&&sig===seqSig&&top.firstChild&&(top.contains(ae)||host.contains(ae)))return;   /* 치는 중 — 건드리지 않는다 */
    seqSig=sig; top.textContent=""; host.textContent="";
    if(ro()){ top.appendChild(mk("div","bk-ttl",x.label));
      [[x.mo?"국면":"묶음",x.mo?(x.moName+(x.phName?(" › "+x.phName):"")):x.grp],["신호",x.call],["언제 쓰나",x.when]].forEach(function(r){ if(!r[1])return; var f=mk("div","bk-f"); f.appendChild(mk("span","",r[0])); f.appendChild(mk("div","bk-v",r[1])); host.appendChild(f); });
      return; }
    top.appendChild(fld("시퀀스 이름",inp("bkName",x.name,"시퀀스 "+(x.i+1),40,function(v){ p.set(x.i,"name",v); renderList(); })));
    /* 2.990 — 국면(고정 여섯) + 세부 국면 꼬리표. 옛 «묶음» 글자 칸을 대신한다(옛 글자는 고를 때까지 그대로 남는다) */
    var MO=bkMO(),sel=document.createElement("select"); sel.id="bkMo"; sel.className="bk-in"; sel.setAttribute("aria-label","국면");
    function opt(v,t){ var o=mk("option","",t); o.value=v; sel.appendChild(o); }
    opt("","국면 미정"); MO.forEach(function(m){ opt(m.key,m.name); });
    if(!x.mo&&x.grp){ opt("__g","묶음 · "+x.grp); sel.value="__g"; } else sel.value=x.mo||"";
    sel.addEventListener("change",function(){ if(sel.value==="__g")return; stopAll(); p.setSlot(x.i,sel.value,""); });
    host.appendChild(fld("국면",sel));
    var mm=bkMoFind(MO,x.mo);
    if(mm&&(mm.phases||[]).length>1){ var chips=mk("div","bk-chips"); chips.id="bkPh"; chips.setAttribute("role","group"); chips.setAttribute("aria-label","세부 국면");
      mm.phases.forEach(function(ph){ var c=mk("button","bk-chip"+(x.ph===ph.id?" on":""),ph.name); c.type="button"; c.setAttribute("data-ph",ph.id); c.setAttribute("aria-pressed",x.ph===ph.id?"true":"false");
        c.onclick=function(){ stopAll(); p.setSlot(x.i,x.mo,x.ph===ph.id?"":ph.id); }; chips.appendChild(c); });
      var pf=mk("div","bk-f"); pf.appendChild(mk("span","","세부 국면")); pf.appendChild(chips); host.appendChild(pf); }
    host.appendChild(fld("신호",inp("bkCall",x.call,"팀이 외치는 말",60,function(v){ p.set(x.i,"call",v); })));
    host.appendChild(fld("언제 쓰나",inp("bkWhen",x.when,"예: 상대가 4-4-2 미드블록으로 기다릴 때",200,function(v){ p.set(x.i,"when",v); },true)));
  }

  /* ── 단계 · 장면 자막 · 재생 ── */
  function stgSigOf(d){ return JSON.stringify(d)+"|"+(ro()?1:0)+"|"+(allRun?1:0); }
  function renderStg(force){
    var s=S(),host=$id("bkStg"); if(!s||!host)return; var d=s.list(),sig=stgSigOf(d);
    if(!force&&sig===stgSig)return;
    var ae=document.activeElement; if(!force&&ae&&host.contains(ae)&&/^(INPUT|TEXTAREA)$/.test(ae.tagName)){ return; }   /* 치는 중 */
    stgSig=sig; host.textContent="";
    var hd=mk("div","bk-sth"); hd.appendChild(mk("b","","단계")); hd.appendChild(mk("span","bk-sp"));
    if(!ro()&&d.n>1){ var sp=mk("button","bk-btn","여기서부터 새 단계"); sp.type="button"; sp.id="bkSplit"; sp.disabled=!d.canSplit;
      sp.title=d.canSplit?("장면 "+(d.active+1)+"부터 새 단계로 나눕니다"):"아래 장면 줄에서 단계가 시작할 장면(2번 이후)을 먼저 고르세요";
      sp.onclick=function(){ stopAll(); if(s.split()){ renderStg(true); var k=s.list().cur,el=host.querySelector('.bk-st[data-k="'+k+'"] .bk-sn'); if(el){ try{el.focus();}catch(_){} } } }; hd.appendChild(sp); }
    host.appendChild(hd);
    if(d.n<2){ host.appendChild(mk("div","bk-hint",ro()?"이 시퀀스는 장면이 하나입니다.":"아래 장면 줄의 ＋ 로 장면을 추가하세요.")); }
    else d.stages.forEach(function(st,k){
      var row=mk("div","bk-st"+(k===d.cur?" on":"")); row.setAttribute("data-k",String(k));
      row.appendChild(mk("span","k",String(k+1)));
      if(ro()) row.appendChild(mk("span","bk-sv",st.name));
      else { var nm=document.createElement("input"); nm.type="text"; nm.className="bk-sn"; nm.value=st.named?st.name:""; nm.placeholder="단계 "+(k+1); nm.maxLength=20; nm.autocomplete="off"; nm.setAttribute("aria-label","단계 "+(k+1)+" 이름");
        nm.addEventListener("input",function(){ s.rename(k,nm.value); stgSig=stgSigOf(s.list()); }); nm.addEventListener("click",function(e){ e.stopPropagation(); }); row.appendChild(nm); }
      row.appendChild(mk("span","rg",st.from===st.to?String(st.from+1):((st.from+1)+"–"+(st.to+1))));
      var pl=mk("button","bk-ic","▶"); pl.type="button"; pl.title="이 단계만 재생"; pl.setAttribute("aria-label",st.name+" 단계 재생"); pl.onclick=function(e){ e.stopPropagation(); stopAll(); s.play(k); renderStg(true); }; row.appendChild(pl);
      if(!ro()&&k>0){ var mg=mk("button","bk-tx","합치기"); mg.type="button"; mg.title="앞 단계와 합칩니다 — 이름표만 떼고 장면은 그대로 둡니다"; mg.onclick=function(e){ e.stopPropagation(); stopAll(); s.merge(k); renderStg(true); }; row.appendChild(mg); }
      else row.appendChild(mk("span",""));
      if(!ro()&&(k===d.cur||st.note)){ var nt=document.createElement("input"); nt.type="text"; nt.className="bk-in bk-note"; nt.value=st.note||""; nt.placeholder="이 단계의 핵심 한 줄"; nt.maxLength=140; nt.autocomplete="off";
        nt.addEventListener("input",function(){ s.note(k,nt.value); stgSig=stgSigOf(s.list()); }); nt.addEventListener("click",function(e){ e.stopPropagation(); }); row.appendChild(nt); }
      else if(ro()&&st.note) row.appendChild(mk("div","bk-v bk-note",st.note));
      row.onclick=function(){ stopAll(); s.go(k); };
      host.appendChild(row);
    });
    if(d.n>1&&d.active>=0){
      if(ro()){ if(d.cap){ var cf=mk("div","bk-f"); cf.appendChild(mk("span","","장면 "+(d.active+1)+" 자막")); cf.appendChild(mk("div","bk-v",d.cap)); host.appendChild(cf); } }
      else { var cp=inp("bkCap",d.cap,"재생·영상 아래에 뜨는 한 줄",80,function(v){ s.cap(v); stgSig=stgSigOf(s.list()); }); cp.addEventListener("change",function(){ s.refresh(); }); host.appendChild(fld("장면 "+(d.active+1)+" 자막",cp)); }
    }
    var pr=mk("div","bk-play"),playing=d.playing||!!allRun,p=P();
    if(d.n>1||playing){ var b1=mk("button","bk-btn",playing?"■ 멈춤":"▶ 시퀀스 전체"); b1.type="button"; b1.id="bkPlaySeq"; b1.onclick=function(){ if(s.playing()||allRun){ stopAll(); s.stop(); } else s.playSeq(); renderStg(true); }; pr.appendChild(b1); }
    if(p&&p.count()>1&&!playing){ var b2=mk("button","bk-btn","▶ 전체 재생"); b2.type="button"; b2.id="bkPlayAll"; b2.title="첫 시퀀스부터 차례로 재생합니다"; b2.onclick=function(){ playAll(); }; pr.appendChild(b2); }
    host.appendChild(pr);
  }

  /* ── 전체 재생: 시퀀스를 차례로. 사용자가 멈추면(정지 단추·장면 클릭·P) 거기서 끝낸다 ── */
  function stopAll(){ allRun=0; }
  function sleep(ms){ return new Promise(function(r){ setTimeout(r,ms); }); }
  async function playAll(){
    var p=P(),s=S(); if(!p||!s)return; if(allRun){ stopAll(); s.stop(); return; }
    var id=++allSeq; allRun=id; busy++; try{ s.stop(); }catch(_){} busy--;
    var n=p.count();
    for(var i=0;i<n&&allRun===id;i++){
      busy++; try{ if(p.idx()!==i)p.go(i); }catch(_){} busy--;
      await sleep(380); if(allRun!==id)break;
      var ok=false; busy++; try{ ok=!!(s.list().n>1&&s.playSeq()); }catch(_){} busy--;
      renderStg(true);
      if(!ok){ await sleep(1300); continue; }   /* 장면이 하나뿐인 시퀀스는 잠깐 보여 주고 넘어간다 */
      while(allRun===id&&s.playing())await sleep(120);
      if(allRun!==id)break; await sleep(520);
    }
    if(allRun===id)allRun=0; renderStg(true);
  }
  /* 사용자가 재생을 멈추면 전체 재생도 멈춘다(내가 건 정지 — busy — 는 세지 않는다). 재생 단추 상태도 따라간다 */
  try{ var _sa=window.stopAnim; if(typeof _sa==="function"){ window.stopAnim=function(){ if(allRun&&!busy)allRun=0; return _sa.apply(this,arguments); }; } }catch(_){}
  try{ var _up=window.updatePlayUI; if(typeof _up==="function"){ window.updatePlayUI=function(){ var r=_up.apply(this,arguments); try{ if(was&&!inSync)renderStg(); }catch(_){} try{ phoneSync(); }catch(_){} try{ if(mapEl&&S()&&S().playing())closeMap(); }catch(_){} return r; }; } }catch(_){}
  /* 폰 — 페이지 띠 머리의 재생 단추(#bkPhonePlay). 폰에는 장면 줄도 도크도 없어 이 단추가 재생의 유일한 문이다 */
  function phoneSync(){ var b=$id("bkPhonePlay"); if(!b)return; var s=S(),pl=!!(s&&s.playing())||!!allRun,d=null; try{ d=s?s.list():null; }catch(_){}
    b.textContent=pl?"■ 멈춤":"▶ 재생"; b.setAttribute("aria-pressed",pl?"true":"false"); b.disabled=!pl&&!(d&&d.n>1); b.title=b.disabled?"이 시퀀스에는 장면이 하나뿐입니다":"이 시퀀스를 처음부터 재생"; }
  window.__bkPhoneSync=phoneSync;
  window.__bkPhonePlay=function(){ var s=S(); if(!s)return; closeMap(); if(s.playing()||allRun){ stopAll(); s.stop(); } else s.playSeq(); phoneSync(); };

  /* ── 가져오기: 보관함 작전판 · 보드에 그려 둔 판 → 시퀀스(사본) ── */
  function hasStuff(seqs){ return (seqs||[]).some(function(q){ var s=(q&&q.snap)||{}; return (s.players&&s.players.length)||(s.equipment&&s.equipment.length)||(s.drawings&&s.drawings.length); }); }
  async function openImport(){
    var p=P(); if(!p)return; var lib=[]; try{ lib=await window.libGet(); }catch(_){ lib=[]; }
    var cur=window.__curVaultId||null;
    var items=(lib||[]).filter(function(d){ return d&&d.type==="board"&&d.snap&&d.libId!==cur; }).sort(function(a,b){ return (b.savedAt||0)-(a.savedAt||0); });
    var old=$id("bkImpOv"); if(old)old.remove();
    var ov=mk("div"); ov.id="bkImpOv"; var sh=mk("div","bk-sheet"); sh.setAttribute("role","dialog"); sh.setAttribute("aria-label","작전판에서 가져오기");
    var hd=mk("div","bk-ih"),tx=mk("div","bk-it"); tx.appendChild(mk("b","","작전판에서 가져오기")); tx.appendChild(mk("span","","고른 작전판의 페이지가 애니메이션째 시퀀스로 들어옵니다. 사본을 가져오므로 원본은 그대로입니다."));
    var cl=mk("button","bk-btn","닫기"); cl.type="button"; cl.onclick=function(){ ov.remove(); }; hd.appendChild(tx); hd.appendChild(cl); sh.appendChild(hd);
    var list=mk("div","bk-il");
    function row(d,name,note,live){
      var seqs=[]; try{ seqs=window.bkSeqsFromBoard(d); }catch(_){ seqs=[]; } if(!seqs.length||!hasStuff(seqs))return;
      var c=window.bkCounts(seqs),b=mk("button","bk-irow"); b.type="button";
      var th=mk("span","bk-ith"),t0=seqs[0].thumb||d.thumb||""; if(t0){ try{ th.innerHTML=(String(t0).indexOf("<svg")===0)?PSSafe.svg(t0):('<img src="'+String(t0).replace(/"/g,"&quot;")+'" alt="">'); }catch(_){} } b.appendChild(th);
      var w=mk("span","bk-ix"); w.appendChild(mk("b","",name)); w.appendChild(mk("small","",(note?note+" · ":"")+(c.seq>1?("페이지 "+c.seq+" · "):"")+"장면 "+c.scene)); b.appendChild(w);
      b.appendChild(mk("span","bk-igo","시퀀스 "+c.seq+"개 가져오기"));
      b.onclick=function(){ var n=0; try{ n=p.append(seqs); }catch(_){ n=0; } ov.remove(); if(n)tell("«"+name+"»에서 시퀀스 "+n+"개를 가져왔습니다 — 원본은 그대로입니다"); };
      list.appendChild(b);
    }
    var live=null; try{ live=window.__vaultLiveBoardDoc?window.__vaultLiveBoardDoc():null; }catch(_){}
    if(live)row(live,"지금 보드","보드 탭에 그려 둔 판",true);
    items.forEach(function(d){ row(d,d.name||(d.book?"패턴북":"작전판"),(d.book?"패턴북 · ":"")+(d.savedAt?new Date(d.savedAt).toLocaleDateString():"")+(d.folder?(" · "+d.folder):"")); });
    if(!list.firstChild)list.appendChild(mk("div","bk-hint bk-ie","가져올 작전판이 아직 없습니다 — 보드에서 그린 뒤 «보관함 저장»으로 넣어 두면 여기에 보입니다."));
    sh.appendChild(list); ov.appendChild(sh); ov.addEventListener("pointerdown",function(e){ if(e.target===ov)ov.remove(); });
    ov.addEventListener("keydown",function(e){ if(e.key==="Escape"){ e.stopPropagation(); ov.remove(); } });
    document.body.appendChild(ov); try{ cl.focus(); }catch(_){}
  }
  window.__bkImportOpen=openImport;

  /* ── 2.990 · 국면 지도(#bkMap) — 패턴북을 열면 먼저 뜨는 차례표. 국면 여섯 × 세부 국면 칸에 시퀀스가 선다.
     판 위를 덮는다(도크 포함) — 시퀀스를 고르거나 «보드로» 를 누르면 걷힌다. 만드는 손잡이(＋)는 넓은 화면의 편집에만, 폰·보기는 채운 국면만 읽는다 ── */
  function addTo(key,ph){ var p=P(); if(!p)return; stopAll(); closeMap(); if(p.add({mo:key,ph:ph||""})){ setTimeout(function(){ var n=$id("bkName"); if(n){ try{n.focus();}catch(_){} } },80); } }
  function closeMap(){ if(!mapEl)return; dragEnd(false); try{ mapEl.remove(); }catch(_){} mapEl=null; mapSig=""; document.body.classList.remove("bk-map-on"); }
  function placeMap(){
    if(!mapEl)return; var st=$id("boardStage"); if(!st)return; var r=st.getBoundingClientRect(); if(!r.height)return;
    var w=wide(),left=w?((rail&&!rail.hidden&&parseFloat(rail.style.left))||8):0;
    mapEl.style.left=left+"px"; mapEl.style.top=Math.max(0,Math.round(r.top+(w?6:0)))+"px"; mapEl.style.right=(w?12:0)+"px"; mapEl.style.bottom=(w?12:0)+"px";
  }
  function renderMap(){
    if(!mapEl)return; var p=P(); if(!p)return; var L=p.list(),edit=!ro()&&wide(),sig=JSON.stringify(L)+"|"+(edit?1:0);
    if(sig===mapSig)return; mapSig=sig; dragEnd(false);   /* 잡은 시퀀스의 칸이 다시 그려지면 끌기는 거둔다 */
    var old=mapEl.querySelector(".bkm-g"),keep=old?old.scrollTop:0; mapEl.textContent=""; mapEl.classList.toggle("bkm-edit",edit);
    var hd=mk("div","bkm-h"),tx=mk("div","bkm-t"); tx.appendChild(mk("b","","국면 지도")); tx.appendChild(mk("span","",edit?"칸의 ＋ 로 시퀀스를 만들고, 시퀀스를 끌어 다른 칸으로 옮깁니다. 누르면 그 판으로 갑니다":"시퀀스를 누르면 그 판으로 갑니다")); hd.appendChild(tx);
    var cl=mk("button","bk-btn","보드로"); cl.type="button"; cl.id="bkMapClose"; cl.title="지도를 걷고 지금 시퀀스로 돌아갑니다"; cl.onclick=function(){ closeMap(); }; hd.appendChild(cl); mapEl.appendChild(hd);
    var grid=mk("div","bkm-g"),fresh=(L.length===1&&!L[0].slot&&L[0].blank);   /* 새 패턴북의 빈 첫 칸 — ＋ 가 그 칸을 데려가므로 «국면 미정» 기둥으로 세우지 않는다 */
    function seqBtn(i){ var x=L[i],b=mk("button","bkm-s"+(x.cur?" on":"")); b.type="button"; b.setAttribute("data-i",String(x.i)); b.appendChild(mk("span","nm",x.label)); b.appendChild(mk("span","mt",x.stages+"단계 · "+x.scenes+"장면"));
      b.onclick=function(){ stopAll(); closeMap(); if(!x.cur){ try{ var s=S(); if(s)s.stop(); }catch(_){} p.go(x.i); } }; return b; }
    bkMapOf(L,bkMO()).forEach(function(c){
      if(c.kind!=="mo"&&fresh)return; if(!edit&&!c.n)return;
      var col=mk("div","bkm-c"+(c.kind==="mo"?"":" etc")),h=mk("h3","",c.kind==="grp"?("묶음 · "+c.name):c.name); col.setAttribute("data-slot",c.slot); h.appendChild(mk("em","",String(c.n))); col.appendChild(h);
      function cell(label,items,phId,canAdd){ if(!canAdd&&!items.length)return; var ce=mk("div","bkm-cell"); if(phId)ce.setAttribute("data-ph",phId); if(c.kind!=="grp")ce.setAttribute("data-drop","1");   /* 2.998 — 끌어 놓을 수 있는 칸(옛 묶음 기둥은 꺼내기만) */ if(label)ce.appendChild(mk("span","bkm-ph",label)); items.forEach(function(i){ ce.appendChild(seqBtn(i)); });
        if(canAdd){ var a=mk("button","bkm-add",items.length?"＋ 시퀀스":"＋ 첫 시퀀스"); a.type="button"; a.setAttribute("aria-label",c.name+(label?(" "+label):"")+"에 새 시퀀스"); a.onclick=function(){ addTo(c.key,phId); }; ce.appendChild(a); } col.appendChild(ce); }
      if(c.kind==="mo"){ c.cells.forEach(function(k){ cell(k.name,k.items,k.id,edit); }); if(c.rest.length)cell((edit||c.rest.length<c.n)?"세부 국면 미정":"",c.rest,"",false); }   /* 꼬리표를 하나도 안 단 국면(보기)은 이름표 없이 */
      else cell("",c.rest,"",false);
      grid.appendChild(col);
    });
    if(!grid.firstChild)grid.appendChild(mk("div","bkm-e","아직 국면에 선 시퀀스가 없습니다."));
    mapEl.appendChild(grid); grid.scrollTop=keep;
  }
  function openMap(){
    if(!on())return; closeMenu();
    if(!mapEl){ mapEl=mk("section"); mapEl.id="bkMap"; mapEl.setAttribute("role","region"); mapEl.setAttribute("aria-label","국면 지도"); mapEl.tabIndex=-1;
      mapEl.addEventListener("keydown",function(e){ if(e.key==="Escape"){ if(drag)dragEnd(false); else closeMap(); } e.stopPropagation(); });   /* 지도가 떠 있는 동안 판의 단축키는 쉰다 · 끄는 중의 Esc 는 끌기만 거둔다 */
      mapEl.addEventListener("pointerdown",dragDown); mapEl.addEventListener("contextmenu",function(e){ if(drag)e.preventDefault(); }); dragInit();
      document.body.appendChild(mapEl); document.body.classList.add("bk-map-on"); }
    mapSig=""; renderMap(); placeMap(); try{ mapEl.focus({preventScroll:true}); }catch(_){}
  }
  /* ── 2.998 · 지도에서 끌어 옮기기 — 사용자 «패턴북 지도에서 드래그로 이동할 수 있게».
     시퀀스를 끌어 다른 국면·세부 국면 칸에 놓으면 그 자리로 가고(book.place), 같은 칸 안에서는 차례가 바뀐다. 만드는 손잡이(＋)가 있는 화면(넓은 화면의 편집)에서만.
     마우스는 조금 움직이면 잡히고, 손가락·펜은 0.2초 꾹 눌러야 잡힌다 — 그 전에 움직이면 지도를 스크롤하려는 것(PSTouchSort 와 같은 약속).
     놓을 곳은 국면 기둥(«국면 미정» 포함)의 칸이다. 옛 «묶음» 기둥에서는 꺼내기만 한다. 기둥 머리 위면 그 기둥에서 가장 가까운 칸 ── */
  var drag=null;
  function dragDown(e){
    if(drag||!mapEl||!mapEl.classList.contains("bkm-edit")||(e.pointerType==="mouse"&&e.button!==0))return;
    var b=e.target&&e.target.closest?e.target.closest(".bkm-s[data-i]"):null; if(!b||!mapEl.contains(b))return;
    drag={el:b,i:+b.getAttribute("data-i"),id:e.pointerId,x:e.clientX,y:e.clientY,lx:e.clientX,ly:e.clientY,touch:e.pointerType!=="mouse",on:false,timer:null,raf:0,ghost:null,aim:null};
    if(drag.touch)drag.timer=setTimeout(function(){ if(drag&&!drag.on)dragLift(); },200);
  }
  function dragLift(){ var d=drag,r=d.el.getBoundingClientRect(),g=mk("div","bkm-s bkm-ghost"); d.on=true; if(d.timer){ clearTimeout(d.timer); d.timer=null; }
    d.dx=d.x-r.left; d.gh=r.height; [].forEach.call(d.el.childNodes,function(n){ g.appendChild(n.cloneNode(true)); }); g.setAttribute("aria-hidden","true"); g.style.width=r.width+"px"; d.ghost=g; mapEl.appendChild(g);
    d.el.classList.add("lift"); mapEl.classList.add("bkm-drag"); try{ if(d.touch&&navigator.vibrate)navigator.vibrate(8); }catch(_){}
    dragMove(d.lx,d.ly); d.raf=requestAnimationFrame(dragTick); }
  function dragAim(x,y){ var e=document.elementFromPoint(x,y),ce=e&&e.closest?e.closest(".bkm-cell[data-drop]"):null;
    if(!ce){ var col=e&&e.closest?e.closest(".bkm-c"):null,bd=1e9; if(col)[].forEach.call(col.querySelectorAll(".bkm-cell[data-drop]"),function(c){ var r=c.getBoundingClientRect(),dd=y<r.top?r.top-y:(y>r.bottom?y-r.bottom:0); if(dd<bd){ bd=dd; ce=c; } }); }
    if(!ce||!mapEl||!mapEl.contains(ce))return null;
    var bs=[].filter.call(ce.querySelectorAll(".bkm-s[data-i]"),function(b){ return b!==drag.el; }),before=null;
    for(var k=0;k<bs.length;k++){ var r=bs[k].getBoundingClientRect(); if(y<r.top+r.height/2){ before=bs[k]; break; } }
    return {cell:ce,before:before,after:before?null:(bs[bs.length-1]||null)}; }
  function dragMark(t){ if(!mapEl)return; [].forEach.call(mapEl.querySelectorAll(".bkm-cell.drop,.bkm-s.ins-b,.bkm-s.ins-a"),function(n){ n.classList.remove("drop","ins-b","ins-a"); });
    if(!t)return; t.cell.classList.add("drop"); if(t.before)t.before.classList.add("ins-b"); else if(t.after)t.after.classList.add("ins-a"); }
  /* 사본은 마우스 바로 아래, 손가락이면 손가락 위에 뜬다 — 놓일 자리(파랑 줄)를 가리지 않게 */
  function dragMove(x,y){ var d=drag; d.lx=x; d.ly=y; d.ghost.style.transform="translate("+Math.round(x-d.dx)+"px,"+Math.round(d.touch?y-d.gh-16:y+14)+"px)"; d.aim=dragAim(x,y); dragMark(d.aim); }
  /* 지도 위아래 끝 48px 에 닿으면 지도가 따라 스크롤한다 — 화면에 안 보이는 국면으로도 옮길 수 있게 */
  function dragTick(){ var d=drag; if(!d||!d.on||!mapEl)return; var g=mapEl.querySelector(".bkm-g");
    if(g){ var r=g.getBoundingClientRect(),v=0; if(d.ly<r.top+48)v=-Math.min(24,Math.ceil((r.top+48-d.ly)/4)); else if(d.ly>r.bottom-48)v=Math.min(24,Math.ceil((d.ly-r.bottom+48)/4));
      if(v){ var t0=g.scrollTop; g.scrollTop+=v; if(g.scrollTop!==t0)dragMove(d.lx,d.ly); } }
    d.raf=requestAnimationFrame(dragTick); }
  function dragEnd(drop){ var d=drag; if(!d)return; drag=null; if(d.timer)clearTimeout(d.timer); if(d.raf)cancelAnimationFrame(d.raf);
    if(d.ghost)try{ d.ghost.remove(); }catch(_){} try{ d.el.classList.remove("lift"); }catch(_){} if(mapEl)mapEl.classList.remove("bkm-drag"); dragMark(null);
    if(!d.on)return;
    /* 놓은 뒤 따라오는 click(= 그 시퀀스로 가기)은 한 번 막는다 */
    var kill=function(ev){ ev.stopPropagation(); ev.preventDefault(); document.removeEventListener("click",kill,true); }; document.addEventListener("click",kill,true); setTimeout(function(){ document.removeEventListener("click",kill,true); },400);
    var t=drop&&d.aim,p=P(); if(!t||!p)return;
    var col=t.cell.closest(".bkm-c"),slot=(col&&col.getAttribute("data-slot"))||"",num=function(b){ return b?+b.getAttribute("data-i"):null; };
    if(slot&&slot.indexOf("m:")!==0)return;
    stopAll(); p.place(d.i,slot.slice(2),t.cell.getAttribute("data-ph")||"",num(t.before),num(t.after));
    /* 다시 그려지며 잡았던 단추가 사라졌다 — 지도에 손을 돌려 둔다(Esc · 판의 단축키가 지도 밑으로 새지 않게) */
    try{ if(mapEl&&!mapEl.contains(document.activeElement))mapEl.focus({preventScroll:true}); }catch(_){} }
  function dragInit(){ if(dragInit.done)return; dragInit.done=true;
    document.addEventListener("pointermove",function(e){ var d=drag; if(!d||e.pointerId!==d.id)return; d.lx=e.clientX; d.ly=e.clientY;
      if(!d.on){ var far=Math.max(Math.abs(e.clientX-d.x),Math.abs(e.clientY-d.y))>(d.touch?10:5); if(!far)return; if(d.touch){ dragEnd(false); return; } dragLift(); return; }
      dragMove(e.clientX,e.clientY); },{passive:true});
    document.addEventListener("pointerup",function(e){ if(drag&&e.pointerId===drag.id)dragEnd(true); });
    document.addEventListener("pointercancel",function(e){ if(drag&&e.pointerId===drag.id)dragEnd(false); });
    /* 잡은 뒤에는 지도가 같이 스크롤되면 안 된다 — touch-action 은 제스처 시작 때 굳으므로 여기서 막는다(PSTouchSort 와 같다) */
    document.addEventListener("touchmove",function(e){ if(drag&&drag.on)e.preventDefault(); },{passive:false});
    window.addEventListener("blur",function(){ dragEnd(false); });
  }
  function mapSync(){ if(mapWant&&on()){ mapWant=false; openMap(); return; } if(mapEl){ renderMap(); placeMap(); } }
  window.__bkMap={open:function(){ openMap(); },close:function(){ closeMap(); },on:function(){ return !!mapEl; }};

  /* ── 맞추기: 페이지가 바뀔 때(pages) · 장면 줄이 다시 그려질 때(scene) · 창 크기(resize) ── */
  window.__bkSync=function(why){
    if(inSync)return; inSync=true;
    try{
      var want=on(),show=want&&wide(),b=document.body;
      if(b.classList.contains("book-mode")!==want)b.classList.toggle("book-mode",want);
      if(want)try{ phoneSync(); }catch(_){}
      if(want&&!bookWas){ bookWas=true; openG={}; mapWant=true; }   /* 2.990 — 패턴북을 열면 국면 지도가 먼저 */
      else if(!want&&bookWas){ bookWas=false; mapWant=false; closeMap(); }
      if(!show){
        if(rail&&!rail.hidden){ rail.hidden=true; closeMenu(); }
        if(!want){ listSig="";stgSig="";seqSig="";allRun=0; var o=$id("bkImpOv"); if(o)o.remove(); }
        if(was){ was=false; refit(); }
        mapSync();
        return;
      }
      if(!rail)build();
      if(rail.hidden)rail.hidden=false;
      renderList(); if(why!=="scene")renderSeq(why==="pages");
      renderStg();
      place();
      if(!was){ was=true; refit(); }
      mapSync();
    }catch(_){ }finally{ inSync=false; }
  };
  window.addEventListener("resize",function(){ try{ window.__bkSync("resize"); }catch(_){} });
  setTimeout(function(){ try{ window.__bkSync("boot"); }catch(_){} },600);
})();
