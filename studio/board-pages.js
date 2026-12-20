/* ===== 작전판 멀티 페이지 (독립 페이지 탭) — 훈련 만들기의 '＋ 훈련'과 동일 개념.
   한 작전판 파일 안에 서로 다른 보드 여러 개(선수·그림·설정 각각 별개)를 두고 탭으로 전환.
   보관함 저장 시 item.pages 로 함께 저장, 열 때 복원. ===== */
(function(){
  if(window.__psPagesInit) return; window.__psPagesInit=1;
  var MAXP=99;   /* 2.682 — 사실상 무한(사용자) */
  var pages=null, idx=0;   /* pages: [{snap,thumb,name}] | null(단일 페이지 = 기존 동작) */
  var _livePages=null, _inVault=false;   /* 보관함 열람 중엔 라이브 보드의 페이지를 보관했다가 닫을 때 복원 */
  /* 2.927 — «보드 가져오기» 연결(사용자 «가져와서 토큰 움직이고 저장하면 보관함 것도 똑같이»).
     연결은 **페이지 객체**에 붙인다(page.vlink={libId,name,srcPage,multi}) — 순서를 바꿔도 따라가고, 지우면 함께 사라지고,
     복제(dup)·미팅 세트는 필드를 골라 복사하므로 따라가지 않는다. 한 페이지 보드는 페이지 기록이 없어 _singleLink 에 두고
     보드 기록(payload.boardLink)으로 새로고침을 건넌다. 보관함 열람 중(_inVault)에는 연결이 없는 것으로 본다. */
  var _singleLink=null;
  /* ══ 3.007 · 첨부(캡처) 동안에는 작업 보드의 페이지 묶음을 맡겨 둔다(_lent) ══
     게임모델·분석·일정이 «작전판 첨부»로 판을 빌리는 동안에도 페이지 띠는 작업 보드의 것이었다. 첨부 중에 «＋ 페이지»나 다른 탭을 누르면
     첨부하던 그림이 작업 보드의 페이지로 들어가 남았고 — 다음 국면의 첨부를 열면 그 페이지가 그대로 보였다(오류 제보 0f52fe75
     «전방압박에 첨부해 놓고 미들블록 작전판을 들어가면 전방압박 것이 그대로 보임») — 붙는 것은 마지막에 보던 한 장뿐이었다.
     빌리는 동안은 한 장짜리 판이다(첨부 = 판 하나 + 장면들). 끝나면 맡긴 묶음·보관함 연결을 그대로 돌려받는다(__psPages.stash/unstash). */
  var _lent=false;
  function _linkTag(tag){
    if(_lent)return;
    if(pages&&pages[idx]){ pages.forEach(function(p){ if(p&&p.vlink&&tag&&p.vlink.libId===tag.libId)delete p.vlink; }); if(tag)pages[idx].vlink=tag; else delete pages[idx].vlink; }
    else _singleLink=tag||null;
  }
  function _linkAll(){
    if(_inVault)return [];
    if(!pages)return _singleLink?[{tag:_singleLink,isCurrent:true,page:0}]:[];
    var out=[]; pages.forEach(function(p,i){ if(p&&p.vlink)out.push({tag:p.vlink,isCurrent:i===idx,page:i,snap:p.snap,thumb:p.thumb,anim:p.anim}); }); return out;
  }
  function _linkClear(libId){
    if(pages)pages.forEach(function(p){ if(p&&p.vlink&&(!libId||p.vlink.libId===libId))delete p.vlink; });
    if(_singleLink&&(!libId||_singleLink.libId===libId))_singleLink=null;
  }
  var _drag=-1;   /* 드래그 순서 변경 중인 페이지 인덱스 */

  function _snap(){ try{ return window.captureSnap(); }catch(_){ return {}; } }
  function _thumb(){ try{ return window.boardThumbSVG(); }catch(_){ return ""; } }
  function _clone(o){ try{ return JSON.parse(JSON.stringify(o||{})); }catch(_){ return {}; } }
  function _cloneLean(a){ try{ return PSBoardLook.cloneLean(a); }catch(_){ return _clone(a); } }   /* 3.316 — 저장 · 초안 사본은 장면 썸네일 없이(board-pitch-look.js) */
  function _toast(m){ try{ window.toast && window.toast(m); }catch(_){} }
  function isBoardView(){ try{ return (window.__csView||"board")==="board" && !document.body.classList.contains("meet-mode") && !document.body.classList.contains("comm-viewing"); }catch(_){ return false; } }

  function _animNow(){ try{ if(window.autoSaveAnimFrame)window.autoSaveAnimFrame(); return window.__animGet?window.__animGet():null; }catch(_){ return null; } }
  function capture(strict){ if(window.__animExport)return;   /* 2.976 — 내보내는 동안 판에는 다른 페이지·다른 장면이 올라와 있다 — 지금 페이지에 담지 않는다 */
    if(pages && pages[idx]){
    var snap=strict?window.captureSnap():_snap();
    var animation=strict?(window.__animGet?window.__animGet(true):null):_animNow();
    var thumb=strict?pages[idx].thumb:_thumb();
    pages[idx].snap=snap;pages[idx].thumb=thumb;pages[idx].anim=animation;
    PSLookGroup.on(pages[idx]);if(pages.length>1)_lookStampPages();   /* 3.017 — 한 작업물은 설정이 하나 */
  } }   /* 2.682 — 페이지마다 장면 목록 */
  function ensure(){ if(!pages){ pages=[{snap:_snap(),thumb:_thumb(),name:"",anim:_animNow()}]; if(_singleLink){ pages[0].vlink=_singleLink; _singleLink=null; } idx=0; } }   /* 2.927 — 연결은 첫 페이지로 */
  function blankSnap(){
    /* 현재 페이지의 피치/방향/개수 설정은 유지하고 선수·장비·그림만 비운 새 페이지 */
    var s=_snap()||{};
    return {pitchSpec:s.pitchSpec,orientation:s.orientation,area:s.area,pitchView:s.pitchView,pvSide:s.pvSide,gridType:s.gridType,label:s.label,lines:s.lines,spFlip:s.spFlip,
      tokenScale:s.tokenScale,pitchN:s.pitchN,mpFit:s.mpFit,teamColors:s.teamColors,teamColor2:s.teamColor2,teamPattern:s.teamPattern,
      teamStrokeC:s.teamStrokeC,teamTxtC:s.teamTxtC,teamKit:s.teamKit,gkColors:s.gkColors,gkColor2:s.gkColor2,gkPattern:s.gkPattern,gkStrokeC:s.gkStrokeC,gkTxtC:s.gkTxtC,pitchImg:s.pitchImg,pitchTheme:s.pitchTheme,pitchCustom:s.pitchCustom,customImages:s.customImages,
      tokShape:s.tokShape,chip3d:s.chip3d,grassM:s.grassM,trainGridM:s.trainGridM,ballStyle:s.ballStyle,tokV:s.tokV,grassTone:s.grassTone,namePos:s.namePos,nameSize:s.nameSize,nameStyle:s.nameStyle,realScale:s.realScale,   /* 2.929 · 2.977 크기 표식 · 2.978 잔디 톤(새 페이지는 지금 톤 그대로) */
      players:[],equipment:[],drawings:[],ball:(s.ball?{x:s.ball.x,y:s.ball.y}:null)};
  }
  /* 3.017 — keep: 한 작업물 안에서 페이지를 옮길 때(고르기·지우기·더하기·복제·미팅 세트·시퀀스)는 지금 보드 설정(겉모습 — 토큰 크기·모양·표시…)을 그대로 둔다.
     사용자 «토큰 크기가 … 막 변경이 되는데 변경되지 않게 · 작업물마다 보드 설정 했던 것들 전부 각각 저장되게». 2.929 부터 설정은 스냅(페이지)마다라
     한 페이지에서 크기를 바꾸면 다른 페이지는 옛 크기로 남아, 페이지를 넘길 때마다 크기가 바뀌었다. 이제 한 작업물은 설정이 하나 — 고른 페이지와 그 장면에도 지금 설정을 적는다(_lookStampPages).
     작업물을 새로 열 때(새로고침 이어받기·«이전 보드»·보관함 페이지 열기)는 keep 없이 그 작업물의 것을 올린다. 운동장(규격·범위·방향)은 설정이 아니라 페이지마다다. */
  function loadIdx(i,keep){ try{ window.loadSnap(pages[i].snap||{},PSLookGroup.keep(pages,i,keep)?{keepLook:true}:undefined); window.renderTokens&&window.renderTokens(); window.renderDrawings&&window.renderDrawings(); window.updateDelUI&&window.updateDelUI(); }catch(_){}
    /* 2.682 — 이 페이지의 장면 목록으로 바꾼다(없으면 비움). 바의 열림 여부는 그대로. */
    try{ var _a=pages[i].anim; if(_a&&Array.isArray(_a.frames)&&_a.frames.length>1&&window.__animRestore){window.__animRestore(_a.frames,_a.active);if(window.__animRestoreMeta)window.__animRestoreMeta(_a);} else if(window.__animReset)window.__animReset(); }catch(_){}
    if(keep)_lookStampPages(); }
  /* 3.017 — 지금 보드 설정을 모든 페이지(와 그 장면)에 적는다 — 저장본·내보내기·썸네일이 페이지마다 다른 크기로 남지 않게. 지금 페이지의 장면은 lookStampScenes 가 */
  function _lookStampPages(){ var lk=null; try{ lk=window.__lookNow&&window.__lookNow(); }catch(_){} if(!lk||!pages)return;
    function st(sn){ if(sn&&typeof sn==="object")for(var k in lk)sn[k]=lk[k]; }
    pages.forEach(function(p){ if(!p||!PSLookGroup.same(p,pages[idx]))return; st(p.snap); try{ if(p.anim&&Array.isArray(p.anim.frames))p.anim.frames.forEach(function(f){ if(f)st(f.snap); }); }catch(_){} });
    try{ window.__lookStampScenes&&window.__lookStampScenes(); }catch(_){} }

  function clearHistory(k){try{window.__clearBoardHistory&&window.__clearBoardHistory(k);}catch(_){}}
  /* ══ 3.014 · «새 보드» — 작업 보드를 처음부터(오류 제보 88a82188) ══
     사용자 «첫 화면 보드 초기화 하는 게 있으면 좋을 것 같습니다 · 전 작업이 계속 남아 있네요». 작업 보드는 마지막 «보드 저장»을 다시 열어서
     예전 페이지·장면이 늘 남았고, 비우는 길은 보드 설정 › 접힌 «초기화 및 삭제» 속 «기본 배치로 초기화»뿐이었다(그것도 페이지·장면은 남긴다).
     위 띠의 «새 보드»: 확인 → 페이지 하나·장면 없음·«새 보드 기본 세팅»(없으면 빈 판) → 바로 «보드 저장»(새로고침해도 새 보드).
     보관함 연결은 끊는다(빈 판이 가져온 자료를 덮지 않게). 1분 동안은 띠의 «↶ 이전 보드»로 그대로 되살린다(되살릴 때도 보관함엔 쓰지 않는다). */
  var _nbUndo=null,_nbT=0,NB_UNDO_MS=60000;
  function _nbAvailable(){ return !psPhoneBoardReadOnly()&&!_lent&&!_inVault&&!window.__vaultEdit&&!window.__vaultBook&&!window.__vaultReadOnly&&isBoardView(); }
  function _nbSave(msg){ var s=window.__boardSaveExplicit; Promise.resolve(s?s({noLink:true,quiet:true}):false).then(function(ok){ _toast(ok?msg:(msg+" · «저장»을 눌러 저장해 주세요")); },function(){ _toast(msg+" · «저장»을 눌러 저장해 주세요"); }); }
  function _nbCounts(){ var list=pages||[{snap:_snap(),anim:_animNow()}],sc=0,any=false;
    list.forEach(function(p){ var f=p&&p.anim&&p.anim.frames; if(Array.isArray(f)&&f.length>1)sc+=f.length; try{ if(p&&p.snap&&!(typeof _boardSnapEmpty==="function"&&_boardSnapEmpty(p.snap)))any=true; }catch(_){} });
    return {n:list.length,sc:sc,any:any}; }
  function _nbSig(){ var s=_snap()||{},a=null; try{ a=window.__animGet?window.__animGet():null; }catch(_){} return JSON.stringify([pages?pages.length:1,s.players||[],s.equipment||[],s.drawings||[],(a&&Array.isArray(a.frames))?a.frames.length:0]); }
  /* 3.031 — 오류 제보 88a82188 후속 «처음엔 새 보드가 초기화됐는데 시간이 좀 지나고 누르니 초기화가 안 되고 선수는 그대로 남아 있다».
     «새 보드»는 보드 설정 › 배치 › «기본 세팅»이 있으면 그 배치(선수 포함)로 시작한다. 그 줄의 단추가 «현재 보드 저장»이라
     «보드 저장»과 헷갈려 한 번 누르면, 그 뒤 «새 보드»는 늘 그 선수들로 시작했다 — 확인 창은 «선수를 모두 지워요»라고 말하면서.
     기본 세팅에 선수가 있으면 묻는다: «빈 보드로 시작»(겉모습만 기본 세팅 · 선수 없음) / «기본 세팅으로 시작 (선수 N명)» / 취소. */
  function _nbDefaultPlayers(){ try{ var d=window.__psGetBoardDefault&&window.__psGetBoardDefault(); return (d&&Array.isArray(d.players))?d.players.length:0; }catch(_){ return 0; } }
  function newBoard(){ if(!_nbAvailable())return;
    capture();
    var c=_nbCounts(),lose=c.any||c.n>1||c.sc,dn=_nbDefaultPlayers();
    var go=function(keep){   /* keep===false — 기본 세팅의 선수는 올리지 않는다(3.031) */
      /* 3.031 — 손대지 않은 새 보드에서 다시 «새 보드»(빈 보드 ↔ 기본 세팅으로 바꿔 고르기)를 눌러도 «↶ 이전 보드»는 처음 보드를 되살린다 */
      var chain=(_nbUndo&&_nbSig()===_nbUndo.fresh)?_nbUndo.prev:null;
      var prev=chain||{pages:pages?_clone(pages):null,idx:idx,link:_singleLink?_clone(_singleLink):null,snap:pages?null:_snap(),anim:pages?null:_animNow()};
      pages=null; idx=0; _singleLink=null;
      var dflt=false; try{ dflt=!!(window.__boardNewCanvas&&window.__boardNewCanvas(keep)); }catch(_){}
      clearHistory();
      clearTimeout(_nbT); _nbUndo=(chain||lose)?{prev:prev,at:Date.now(),fresh:_nbSig()}:null;
      if(_nbUndo)_nbT=setTimeout(function(){ _nbUndo=null; try{render();}catch(_){} },NB_UNDO_MS);
      render(); persist();
      _nbSave("새 보드로 시작했습니다"+(dflt?" · 새 보드 기본 세팅으로":"")+" · 보관함 자료는 그대로입니다");
    };
    var what=(c.n>1?("페이지 "+c.n+"개, "):"")+(c.sc?("장면 "+c.sc+"개, "):"");
    if(dn){
      psChoice("새 보드를 어떻게 시작할까요?\n\n"+(lose?("· 지금 보드의 "+what+"선수·장비·그림은 지워요\n"):"")+"· «새 보드 기본 세팅»에 선수 "+dn+"명 배치가 저장돼 있어요(보드 설정 › 내 화면 › 새 보드 › 기본값)\n· 보관함에 저장한 자료는 그대로입니다"+(lose?"\n· 1분 안에는 위 띠의 «↶ 이전 보드»로 되살릴 수 있어요":""),
        [{label:"빈 보드로 시작",primary:true,value:"empty"},{label:"기본 세팅으로 시작 (선수 "+dn+"명)",value:"default"},{label:"취소",value:null}],
        function(v){ if(v==="empty")go(false); else if(v==="default")go(true); });
      return;
    }
    if(!lose){ go(); return; }   /* 이미 빈 한 장이면 묻지 않는다 */
    psConfirm("지금 보드를 비우고 새 보드로 시작할까요?\n\n· "+what+"선수·장비·그림을 모두 지워요\n· 보관함에 저장한 자료는 그대로예요\n· 1분 안에는 «↶ 이전 보드»로 되살릴 수 있어요",go,null,{ok:'새 보드 시작'});   /* 3.039 — 단추 이름(CP-13) · 폰은 위 띠가 없어 «위 띠의» 를 뺐다 */
  }
  function newBoardUndo(){ var u=_nbUndo; if(!u||!_nbAvailable())return;
    var back=function(){
      _nbUndo=null; clearTimeout(_nbT);
      var p=u.prev; pages=p.pages?_clone(p.pages):null; idx=pages?Math.max(0,Math.min(+p.idx||0,pages.length-1)):0; _singleLink=p.link?_clone(p.link):null;
      if(pages)loadIdx(idx);
      else{ try{ window.loadSnap(p.snap||{}); window.renderTokens&&window.renderTokens(); window.renderDrawings&&window.renderDrawings(); window.updateDelUI&&window.updateDelUI(); }catch(_){}
        try{ var a=p.anim; if(a&&Array.isArray(a.frames)&&a.frames.length>1&&window.__animRestore){ window.__animRestore(a.frames,a.active); if(window.__animRestoreMeta)window.__animRestoreMeta(a); } else if(window.__animReset)window.__animReset(); }catch(_){} }
      clearHistory(); render(); persist();
      _nbSave("이전 보드를 되살렸어요");
    };
    /* 새 보드에 이미 그리기 시작했으면 한 번 더 묻는다 — 되살리면 새로 그린 것은 사라진다 */
    if(_nbSig()!==u.fresh){ psConfirm("이전 보드를 되살릴까요?\n새 보드에 그린 것은 사라져요.",back); return; }
    back();
  }
  function add(){ if(_lent)return; ensure(); if(pages.length>=MAXP){ _toast("페이지는 최대 "+MAXP+"개까지"); return; } capture();
    pages.splice(idx+1,0,{snap:blankSnap(),thumb:"",name:""}); idx++; loadIdx(idx,true);clearHistory(1);render(); persist(); _toast("페이지 "+pages.length); }
  function dup(i){ ensure(); if(pages.length>=MAXP){ _toast("페이지는 최대 "+MAXP+"개까지"); return; } capture();
    var src=pages[i]; if(!src)return; var _cp={snap:_clone(src.snap),anim:src.anim?_clone(src.anim):null,thumb:src.thumb,name:(src.name||((window.__vaultBook?"시퀀스 ":"페이지 ")+(i+1)))+" 복사"};
    ["grp","when","call","mo","ph","lookG"].forEach(function(k){ if(typeof src[k]==="string"&&src[k])_cp[k]=src[k]; });   /* 2.985 · 2.990 국면 자리도 */
    pages.splice(i+1,0,_cp); idx=i+1; loadIdx(idx,true);clearHistory(1);render(); persist(); }
  function switchTo(i){ if(!pages||i===idx||!pages[i])return; try{ if(window.__bkMap)window.__bkMap.close(); }catch(_){} restoreAnimBeforeCapture();capture();   /* 2.990 — 시퀀스를 고르면 국면 지도는 걷힌다 */ idx=i; loadIdx(idx,true);if(!window.PSBoardPageHistory||!PSBoardPageHistory.keep())clearHistory();render(); persist(); }
  function del(i){ if(!pages||pages.length<=1)return;
    var go=function(){ restoreAnimBeforeCapture();capture(); pages.splice(i,1); if(idx>i)idx--; else if(idx===i)idx=Math.max(0,i-1); loadIdx(idx,true);clearHistory(1);render();persist(); _bkTouch(); };
    var _q=window.__vaultBook?("«"+bkSeqName(pages[i],i)+"» 시퀀스를 삭제할까요? 장면도 함께 지워집니다."):"이 페이지를 삭제할까요?";   /* 2.985 */
    if(window.psConfirm)window.psConfirm(_q,go); else if(window.confirm(_q))go(); }
  function rename(i){ if(_lent)return; ensure(); if(!pages||!pages[i])return; var cur=pages[i].name||("페이지 "+(i+1));   /* ensure() — 1페이지(가상 탭)에서도 이름을 바꿀 수 있게 */
    if(window.psPrompt)window.psPrompt("페이지 이름",cur,function(v){ var n=(v||"").trim();if(n===pages[i].name)return;window.PSBoardPageHistory&&PSBoardPageHistory.record();pages[i].name=n;render();persist(); });
    else { var v=window.prompt("페이지 이름",cur); if(v!=null){ var n=(v||"").trim();if(n===pages[i].name)return;window.PSBoardPageHistory&&PSBoardPageHistory.record();pages[i].name=n;render();persist(); } } }

  function reorder(from,to){ if(!pages||from<0||to<0||from>=pages.length||to>=pages.length||from===to)return;
    window.PSBoardPageHistory&&PSBoardPageHistory.record();var cur=pages[idx]; var moved=pages.splice(from,1)[0]; pages.splice(to,0,moved); idx=pages.indexOf(cur); render(); persist(); }

  /* ---- 미팅 페이지 세트 — 팀 탭 이미지노트의 Match Scenario 와 1:1 이름 ---- */
  var MEET_SET=["High Block","Mid Block","Low Block","Build-Up","Middle Third","Final Third","Set Piece 수비","Set Piece 공격"];
  function addMeetingSet(){
    if(_lent)return;
    ensure(); capture();
    var room=MAXP-pages.length;
    if(room<MEET_SET.length){ _toast("페이지 자리가 부족합니다 — "+MEET_SET.length+"개 필요 (남은 "+room+"개)"); return; }
    var go=function(){
      var base=_clone(_snap()||{}); base.drawings=[]; base.equipment=[];   /* 지금 배치(선수·이름·포메이션)는 복사, 그림·장비만 비움 */
      var at=idx;
      MEET_SET.forEach(function(nm,k){ pages.splice(at+1+k,0,{snap:_clone(base),thumb:"",name:nm}); });
      idx=at+1; loadIdx(idx,true);clearHistory();render();persist();
      _toast("미팅 세트 "+MEET_SET.length+"페이지 추가 ✓ 페이지마다 그림만 그리면 미팅 자료 완성");
    };
    if(window.psConfirm)window.psConfirm("지금 배치(선수·이름)를 복사해 미팅 페이지 "+MEET_SET.length+"개를 만들까요?\nHigh/Mid/Low Block · Build-Up · Middle/Final Third · Set Piece 수비/공격",go);
    else go();
  }

  /* ---- 라이브 저장(재진입 유지) — BLIVE 페이로드에 실어 boardSaveLive가 함께 저장 ---- */
  function persist(){ try{ window.boardSaveLive && window.boardSaveLive(); }catch(_){} }

  /* ---- UI ---- */
  var strip=null;
  function stripEl(){
    var stage=document.getElementById("boardStage"); if(!stage||!stage.parentNode) return strip||null;
    strip=document.getElementById("boardPageStrip");
    if(!strip){ strip=document.createElement("div"); strip.id="boardPageStrip"; }
    /* #boardStage 바로 앞(부모 안)에 배치 → 헤더 아래 전체폭 바로 렌더(피치를 아래로 밀어냄) */
    if(strip.parentNode!==stage.parentNode || strip.nextSibling!==stage){ stage.parentNode.insertBefore(strip, stage); }
    return strip;
  }
  function _icon(){ return '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>'; }
  function _penIcon(){ return '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1L19 8l-3-3L5 16z"/><path d="M14.5 6.5l3 3"/></svg>'; }
  /* 휴대폰은 화면 방향·패턴북 여부와 관계없이 페이지 고르기만 한다. */
  function _phoneNav(){ return psPhoneBoardReadOnly(); }
  /* 3.017 — 띠의 «보드 설정»(render 끝): 도크와 같은 창을 여닫고, 열려 있는 동안 눌린 모양(aria-expanded)으로 둔다 */
  function _bsOpen(){ try{ var p=document.getElementById("cmd-board-settings-pop"); return !!(p&&p.getAttribute("aria-hidden")==="false"); }catch(_){ return false; } }
  function _bsToggle(){ try{ if(window.__psToggleBoardSettings)window.__psToggleBoardSettings("toggle"); else { var vb=document.getElementById("viewBtn"); if(vb)vb.click(); } }catch(_){} }
  function _bsSync(){ var b=document.getElementById("bpBoardSettings"); if(b)b.setAttribute("aria-expanded",_bsOpen()?"true":"false");
    try{ var p=document.getElementById("cmd-board-settings-pop"); if(p&&!p.__bpObs&&window.MutationObserver){ p.__bpObs=new MutationObserver(_bsSync); p.__bpObs.observe(p,{attributes:true,attributeFilter:["aria-hidden"]}); } }catch(_){} }
  function _bkTouch(){ try{ if(window.__vaultBook&&window.__vaultAutoSaveSchedule)window.__vaultAutoSaveSchedule(); }catch(_){} }   /* 2.985 — 패턴북을 고쳤다(«변경 있음») */
  function _bkBlank(p){ try{ var s=(p&&p.snap)||{}, fr=(p&&p.anim&&p.anim.frames)||[]; return !bkText(p&&p.name,40)&&fr.length<2&&!(s.equipment&&s.equipment.length)&&!(s.drawings&&s.drawings.length); }catch(_){ return false; } }
  /* 2.990 — 시퀀스를 국면 순서로(같은 국면 안의 차례는 그대로). 페이지 객체는 그대로 두고 줄만 바꾼다 — 지금 판은 제 페이지를 따라간다 */
  function _bkResort(){ try{ var o=bkOrder(pages,bkMO()),same=true; for(var k=0;k<o.length;k++){ if(o[k]!==k){ same=false; break; } } if(same)return false;
    var cur=pages[idx],np=o.map(function(k){ return pages[k]; }); pages.length=0; Array.prototype.push.apply(pages,np); idx=Math.max(0,pages.indexOf(cur)); return true; }catch(_){ return false; } }
  function render(){
    try{ if(window.__bkSync)window.__bkSync("pages"); }catch(_){}   /* 2.985 — 패턴북 목록이 페이지를 따라간다(띠가 숨어 있어도) */
    var _bk=!!window.__vaultBook, _pw=_bk?"시퀀스":"페이지";
    var box=stripEl(); if(!box) return;
    var show=isBoardView() && !window.__vaultViewOnly;
    box.classList.toggle("on", !!show);
    box.classList.toggle("bp-multi", (pages?pages.length:1)>1);   /* 2.987 — 폰은 고를 페이지가 있을 때만 띠를 올린다(CSS) */
    if(!show){ return; }
    /* 1.541 — 손가락으로도 페이지 순서를 바꾼다(아이패드는 HTML5 드래그가 안 먹는다) */
    try{ PSTouchSort(box,".bp-tab",function(a,b){ reorder(a,b); },{dragClass:"bp-dragging",overClass:"bp-over",ctl:".bpx",off:_phoneNav}); }catch(_){}
    /* 2.737 — 태블릿·데스크톱의 보관함 저장을 «보드 가져오기» 바로 옆에 둔다.
       innerHTML 초기화 전에 원본 버튼 참조를 잡아 이벤트·권한 게이트를 보존한다. */
    var vaultSave=document.getElementById("vaultSave"),manualSave=document.getElementById("boardManualSave");
    box.innerHTML="";
    /* 다른 탭과 같은 결 — 제목+부제를 페이지 바 왼쪽에 둔다(줄을 새로 늘리지 않아 운동장 공간 손해 없음) */
    /* 2.985 — 폰의 패턴북: 기둥이 없으니 이 띠가 시퀀스 고르개다. 머리 자리에 재생 단추(폰에는 장면 줄·도크가 없다), 읽기 전용이면 고치는 손잡이를 그리지 않는다 */
    var _bc=document.body.classList,_bkNarrow=_bk&&!(window.innerWidth>=768&&!_bc.contains("ps-phone-work")&&!_bc.contains("ps-dock")),_bkRo=_bk&&!!window.__vaultReadOnly;
    box.classList.toggle("bk-narrow",!!_bkNarrow);
    var hd=document.createElement("div"); hd.className="bp-head";
    hd.innerHTML=_bk?'<span class="bp-t">패턴북</span><span class="bp-s">시퀀스마다 애니메이션</span>':'<span class="bp-t">보드</span><span class="bp-s">선수·그림으로 전술 그리기</span>';   /* 1.926 — 사이드바 이름(보드)과 통일 */
    if(_bkNarrow){ var pp=document.createElement("button"); pp.type="button"; pp.className="bk-pplay"; pp.id="bkPhonePlay"; pp.textContent="▶ 재생"; pp.title="이 시퀀스를 처음부터 재생";
      var mp=document.createElement("button"); mp.type="button"; mp.className="bk-pplay bk-pmap"; mp.id="bkPhoneMap"; mp.textContent="지도"; mp.title="국면 지도 — 국면마다 시퀀스를 봅니다";   /* 2.990 */
      mp.onclick=function(){ try{ window.__bkMap&&window.__bkMap.open(); }catch(_){} }; box.appendChild(mp);
      pp.onclick=function(){ try{ window.__bkPhonePlay&&window.__bkPhonePlay(); }catch(_){} }; box.appendChild(pp); try{ window.__bkPhoneSync&&window.__bkPhoneSync(); }catch(_){} }
    else box.appendChild(hd);
    var n=pages?pages.length:1;
    /* 1페이지일 때도 '페이지 1' 탭을 보여준다 — 예전엔 2개 이상일 때만 그려서, 지금 페이지를 복사하려면
       빈 페이지를 먼저 추가해야 했다(복사 버튼이 탭 위에만 있으므로). pages 가 아직 없으면 가상 탭 하나로 그린다. */
    if(!_lent){   /* 3.007 — 첨부 중에는 한 장짜리 판: 탭·«＋ 페이지»·«미팅 세트»를 그리지 않는다 */
      (pages||[{name:""}]).forEach(function(p,i){
        var b=document.createElement("button"); b.type="button"; b.className="bp-tab"+(i===idx?" on":"");
        var nm=document.createElement("span"); nm.textContent=(p.name&&p.name.trim())||(_pw+" "+(i+1)); b.appendChild(nm);
        b.title=(i===idx?"편집 중 · 끌어서 순서 변경 · 연필로 이름 변경":"이 페이지로 전환 · 끌어서 순서 변경");
        b.onclick=function(){ switchTo(i); };
        /* 드래그로 순서 변경 */
        b.draggable=true;
        b.addEventListener("dragstart",function(e){ _drag=i; try{e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(i));}catch(_){} b.classList.add("bp-dragging"); });
        b.addEventListener("dragend",function(){ _drag=-1; b.classList.remove("bp-dragging"); [].forEach.call(box.querySelectorAll(".bp-tab"),function(t){t.classList.remove("bp-over");}); });
        b.addEventListener("dragover",function(e){ if(_drag<0)return; e.preventDefault(); try{e.dataTransfer.dropEffect="move";}catch(_){} if(_drag!==i)b.classList.add("bp-over"); });
        b.addEventListener("dragleave",function(){ b.classList.remove("bp-over"); });
        b.addEventListener("drop",function(e){ e.preventDefault(); b.classList.remove("bp-over"); if(_drag>=0&&_drag!==i)reorder(_drag,i); });
        b.ondblclick=function(e){ e.preventDefault(); e.stopPropagation(); if(_phoneNav())return; rename(i); };
        if(i===idx&&!_bkRo){ var pe=document.createElement("span"); pe.className="bpx"; pe.title="페이지 이름 변경"; pe.innerHTML=_penIcon();
          pe.onclick=function(e){ e.stopPropagation(); rename(i); }; b.appendChild(pe);
          var dp=document.createElement("span"); dp.className="bpx"; dp.title="이 페이지 복제"; dp.innerHTML=_icon();
          dp.onclick=function(e){ e.stopPropagation(); dup(i); }; b.appendChild(dp); }
        if(i===idx && n>1 && !_bkRo){
          /* 탭의 작은 ×는 페이지 전환 중 실수로 누르기 쉽다.
             현재 페이지만 ··· 메뉴로 삭제하게 해 한 번 더 의도를 확인한다. */
          var more=document.createElement("span"); more.className="bpx bp-more"; more.textContent="···"; more.title="페이지 메뉴";
          more.onclick=function(e){ e.stopPropagation(); del(i); };
          b.appendChild(more);
        }
        box.appendChild(b);
      });
    }
    if((!pages || n<MAXP)&&!_bkRo&&!_lent){
      var add1=document.createElement("button"); add1.type="button"; add1.className="bp-add"; add1.id="bpAddPage";
      add1.textContent="＋ "+_pw; add1.title=_bk?"새 시퀀스 추가":("새 빈 페이지 추가 (독립된 작전판, 최대 "+MAXP+"개)");
      add1.onclick=add; box.appendChild(add1);
    }
    if(!_bk&&!_lent&&(!pages || n+MEET_SET.length<=MAXP)){
      var add2=document.createElement("button"); add2.type="button"; add2.className="bp-add";
      add2.textContent="미팅 세트"; add2.title="Match Scenario 페이지 "+MEET_SET.length+"개를 한 번에 — 지금 배치(선수·이름)를 복사해 만들고, 그림만 그리면 미팅 자료 완성";
      add2.onclick=addMeetingSet; box.appendChild(add2);
    }
    /* 2.701 — «보드 가져오기»(사용자 "보드위에 보드 가져오기 해서 누르면 보드만 가져올 수 있게"): 보관함의 작전판(type board)만 골라 지금 페이지에 올린다 */
    if(!_bk){
      var add3=document.createElement("button"); add3.type="button"; add3.className="bp-add"; add3.id="bpImportBoard";
      add3.textContent="보드 가져오기"; add3.title="보관함에 저장한 작전판을 골라 지금 페이지에 올립니다 (⌘Z 로 되돌리기)";
      add3.onclick=function(e){ e.stopPropagation(); try{ openBoardImport(); }catch(_){ } }; box.appendChild(add3);
    }
    /* 3.014 — «새 보드» · 비운 뒤 1분은 «↶ 이전 보드»(위 newBoard) */
    if(_nbAvailable()){
      var nb=document.createElement("button"); nb.type="button"; nb.className="bp-add"; nb.id="bpNewBoard";
      nb.textContent="새 보드"; nb.title="지금 보드를 비우고 새로 시작 — 페이지·장면·그림을 모두 지웁니다 (보관함 자료는 그대로)";
      nb.onclick=function(e){ e.stopPropagation(); newBoard(); }; box.appendChild(nb);
      if(_nbUndo){ var nu=document.createElement("button"); nu.type="button"; nu.className="bp-add"; nu.id="bpNewBoardUndo";
        nu.textContent="↶ 이전 보드"; nu.title="«새 보드» 전으로 되살립니다";
        nu.onclick=function(e){ e.stopPropagation(); newBoardUndo(); }; box.appendChild(nu); }
    }
    /* 2.927 — 연결 표시: 지금 페이지가 보관함 자료와 연결돼 있으면 «보드 저장» 때 그 자료도 같이 저장된다. × 로 끊기. */
    try{ var _lk=_linkAll().filter(function(l){return l.isCurrent;})[0];
      if(_lk&&_lk.tag){ var ch=document.createElement("span"); ch.id="bpLinkChip"; ch.className="bp-link";
        ch.title="«저장»하면 보관함 ‘"+(_lk.tag.name||"작전판")+"’에도 같은 내용이 저장됩니다"+(_lk.tag.multi?" (그 자료의 "+((+_lk.tag.srcPage||0)+1)+"페이지)":"");
        ch.style.cssText="display:inline-flex;align-items:center;gap:4px;height:28px;max-width:240px;padding:0 4px 0 8px;border:1px dashed var(--blue,var(--ps-navy,#14213D));border-radius:999px;color:var(--blue,var(--ps-navy,#14213D));font-size:12px;font-weight:600;white-space:nowrap;flex:0 1 auto;min-width:120px;box-sizing:border-box";
        var ic=document.createElement("span"); ic.setAttribute("aria-hidden","true"); ic.style.cssText="display:inline-flex;flex:0 0 auto"; ic.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/></svg>'; ch.appendChild(ic);
        var tx=document.createElement("span"); tx.style.cssText="overflow:hidden;text-overflow:ellipsis;min-width:0"; tx.textContent=(_lk.tag.name||"작전판"); ch.appendChild(tx);
        ch.setAttribute("aria-label","보관함 연결: "+(_lk.tag.name||"작전판"));
        var cx=document.createElement("button"); cx.type="button"; cx.textContent="×"; cx.title="연결 끊기 — 이제 보드에만 저장"; cx.setAttribute("aria-label","보관함 연결 끊기");
        cx.style.cssText="width:22px;height:22px;min-height:0;padding:0;border:0;border-radius:50%;background:transparent;color:inherit;font-size:15px;line-height:1;cursor:pointer;flex:0 0 auto";
        cx.onclick=function(e){ e.stopPropagation(); _linkClear(_lk.tag.libId); persist(); render(); _toast("연결을 끊었습니다 — 이제 «저장»은 보드에만 저장합니다"); };
        ch.appendChild(cx); box.appendChild(ch); } }catch(_){}
    if(manualSave&&(window.innerWidth||0)>=640)box.appendChild(manualSave);
    /* 3.017 — «보드 설정»을 «보드 저장» 옆에(사용자 «보드 설정이 잘 안 보인다» → 1안).
       여는 단추가 아래 도구줄 왼쪽 끝 30px 아이콘뿐이었다 — 글자 없이 회색, 목록 모양이라 그리기 도구 사이에 묻히고 아이패드는 이름 풍선도 없다.
       같은 창을 여닫는다(아래 아이콘·단축키는 그대로). 폰(640 미만·도크 없음 — #viewBtn 이 없다)과 패턴북 좁은 띠에는 넣지 않는다. */
    if((window.innerWidth||0)>=640&&!_bkNarrow&&document.getElementById("viewBtn")){
      var bs=document.createElement("button"); bs.type="button"; bs.id="bpBoardSettings"; bs.className="bp-set";
      bs.innerHTML='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg><span>보드 설정</span>';
      bs.title="보드 설정 — 배치 · 보기 · 운동장 · 선수 · 단축키"; bs.setAttribute("aria-haspopup","dialog"); bs.setAttribute("aria-controls","cmd-board-settings-pop");
      bs.onclick=function(e){ e.stopPropagation(); _bsToggle(); _bsSync(); };
      box.appendChild(bs); _bsSync();
    }
    if(vaultSave&&(window.innerWidth||0)>=640)box.appendChild(vaultSave);
    /* 2.987 — 폰의 고르개: 다시 그릴 때마다 띠가 맨 앞으로 돌아가 지금 페이지가 화면 밖에 남는다 → 지금 탭을 가운데로(띠만 움직인다) */
    try{ if(_phoneNav()||_bkNarrow){ var _on=box.querySelector(".bp-tab.on"); if(_on)box.scrollLeft=Math.max(0,_on.offsetLeft-(box.clientWidth-_on.offsetWidth)/2); } }catch(_){}
    /* 1.814 — 상단 '내보내기' 버튼 제거(사용자 지시). PNG·GIF·MP4 내보내기는 하단 도크에 있다 */
  }

  /* ---- setView 후킹: 뷰가 바뀔 때 스트립 표시/숨김 갱신 ---- */
  try{ var _osv=window.setView; if(typeof _osv==="function"){ window.setView=function(){ var r=_osv.apply(this,arguments); try{ render(); }catch(_){} return r; }; } }catch(_){}
  /* boardShowDefault 후킹: 보관함 열람 닫고 라이브 복귀 시 라이브 페이지 복원(보관함 페이지가 라이브 보드에 새지 않게) */
  try{ var _obsd=window.boardShowDefault; if(typeof _obsd==="function"){ window.boardShowDefault=function(){ var r=_obsd.apply(this,arguments); try{ window.__psPages.exitToLive(); }catch(_){} return r; }; } }catch(_){}
  /* 초기 렌더 + 자동 유지된 라이브 페이지 이어받기(새로고침 후) */
  function _consumePending(){
    try{ var pb=window.__pendingBoardPages;
      if(!_inVault && pb && pb.pages && pb.pages.length>1){
        pages=_clone(pb.pages); idx=(typeof pb.idx==="number"&&pb.idx>=0&&pb.idx<pages.length)?pb.idx:0; window.__pendingBoardPages=null; PSBoardDraft.restorePage(window,loadIdx,idx);clearHistory();
      } }catch(_){}
    try{ render(); }catch(_){}
  }
  try{ window.__psPagesConsume=_consumePending; setTimeout(_consumePending,350); setTimeout(_consumePending,1000); }catch(_){}   /* 1.979 — boardReady 직전에도 한 번(위 부팅 체인) */

  /* ---- 보관함 저장/열기·라이브 복원용 API ---- */
  window.__psPages={pg:function(){return pages;},
    newBoard:function(){ newBoard(); }, newBoardUndo:function(){ newBoardUndo(); }, newBoardUndoReady:function(){ return !!_nbUndo; },   /* 3.014 */
    /* 보관함 작전판의 임시 화면과 별개로, 마지막 작업 페이지·위치를 보관/복원한다. */
    captureContext:function(snap,a){
      var p=pages? _cloneLean(pages):null;
      if(p&&p[idx]){p[idx].snap=_clone(snap);p[idx].anim=a?_clone(a):null;}
      return {pages:p,idx:idx};
    },
    restoreContext:function(c){
      pages=c&&Array.isArray(c.pages)?_clone(c.pages):null;
      idx=pages?Math.max(0,Math.min(+(c&&c.idx)||0,pages.length-1)):0;
      _inVault=false;_livePages=null;clearHistory();try{render();}catch(_){}
    },
    /* 저장용: 현재 페이지 캡처 후, 2개 이상이면 깊은 복제 배열 반환(아니면 null) */
    forSave:function(){ if(window.__vaultBook)ensure();   /* 2.985 — 패턴북은 시퀀스가 하나여도 페이지로 저장한다(이름·묶음이 페이지에 있다) */
      if(pages && (pages.length>1||(window.__vaultBook&&pages.length===1))){ capture(); var _fp=_cloneLean(pages); _fp.forEach(function(p){ if(p)delete p.vlink; }); return _fp; } return null; },   /* 2.927 — 연결은 라이브 보드만의 것 */
    /* 복원: 항목/라이브에 저장된 pages 배열을 상태로 반영(현재 페이지는 이미 로드돼 있다고 가정) */
    restore:function(arr,reloadFirst,atIdx){
      if(!_inVault){ _livePages={pages:pages, idx:idx}; _inVault=true; }   /* 라이브 보드 페이지를 보관 */
      if(Array.isArray(arr) && (arr.length>1||(window.__vaultBook&&arr.length===1))){ pages=_clone(arr); idx=(typeof atIdx==="number"&&atIdx>=0&&atIdx<pages.length)?atIdx:0; if(reloadFirst)loadIdx(idx); }
      else { pages=null; idx=0; }
      clearHistory();
      try{ render(); }catch(_){}
    },
    /* 보관함 열람을 닫고 라이브 작전판으로 복귀할 때 — 보관해 둔 라이브 페이지를 되돌린다 */
    /* ══ 2.985 · 패턴북 — 페이지 = 시퀀스. 화면(#bkRail)이 쓰는 창구. 패턴북을 연 동안에만 뜻이 있다(window.__vaultBook) ══
       시퀀스 칸: name(이름) · grp(묶음) · when(언제 쓰나) · call(신호). 페이지 객체에 그대로 얹는다 — forSave·restore 는 통째로 복사하므로 따라간다. */
    book:{
      on:function(){ return !!(window.__vaultBook&&window.__vaultEdit); },
      idx:function(){ return idx; },
      count:function(){ return pages?pages.length:1; },
      /* 목록 — 지금 시퀀스의 장면은 판(anim.frames)이 말한다(아직 페이지에 안 담겼다). 무거운 사본을 만들지 않는다 */
      list:function(){ if(window.__vaultBook)ensure(); var live=null; try{ live=window.__bkStage?window.__bkStage.list():null; }catch(_){}
        var _MO=bkMO(),_bare=true; try{ _bare=!(state.equipment&&state.equipment.length)&&!(state.drawings&&state.drawings.length); }catch(_){}   /* 2.990 — 지금 판은 아직 페이지에 안 담겼다 */
        return (pages||[]).map(function(p,i){ var fr=(p&&p.anim&&Array.isArray(p.anim.frames))?p.anim.frames:[], cur=i===idx;
          var nSc=cur&&live?live.n:fr.length, nSt=cur&&live?live.stages.length:bkStagesOf(fr).length; var _mk=bkMoKeyOf(p,_MO),_mm=_mk?bkMoFind(_MO,_mk):null,_ph=bkPhOf(p,_MO);
          return {i:i,cur:cur,name:bkText(p&&p.name,40),label:bkSeqName(p,i),grp:bkText(p&&p.grp,20),mo:_mk,moName:_mm?_mm.name:"",ph:_ph?_ph.id:"",phName:_ph?_ph.name:"",slot:bkSlotOf(p,_MO),blank:!!(_bkBlank(p)&&(!cur||(_bare&&(!live||live.n<2)))),when:String((p&&p.when)||""),call:String((p&&p.call)||""),scenes:nSc||1,stages:Math.max(1,nSt)}; }); },
      go:function(i){ switchTo(i); },
      add:function(o){ ensure(); capture(); var _MO=bkMO(),_mo=(o&&typeof o.mo==="string"&&bkMoFind(_MO,o.mo))?o.mo:"",_mp=(o&&o.ph)||"";
        /* 2.990 — 빈 첫 시퀀스 하나뿐인 패턴북에서 국면을 고르면(지도의 ＋) 새로 만들지 않고 그 빈 칸이 그 자리에 선다 */
        if(_mo&&pages.length===1&&_bkBlank(pages[0])&&!bkSlotOf(pages[0],_MO)){ bkSetSlot(pages[0],_MO,_mo,_mp); render(); _bkTouch(); return true; }
        if(pages.length>=MAXP){ _toast("시퀀스는 최대 "+MAXP+"개까지"); return false; }
        var p={snap:blankSnap(),thumb:"",name:bkText(o&&o.name,40)}; /* 새 시퀀스의 자리 — 고른 국면(＋), 없으면 지금 시퀀스와 같은 자리 */ var _c=pages[idx]||{},_ck=_mo||bkMoKeyOf(_c,_MO); if(_ck)bkSetSlot(p,_MO,_ck,_mo?_mp:(_c.ph||"")); else { var g=bkText(o&&o.grp,20)||bkText(_c.grp,20); if(g)p.grp=g; }
        /* 선수 배치는 지금 시퀀스의 첫 장면에서 이어받는다(같은 팀·같은 대형에서 다른 플레이를 그리는 일이 대부분). 장비·그림·장면은 비운다 */
        try{ var _src=pages[idx], _f0=(_src&&_src.anim&&Array.isArray(_src.anim.frames)&&_src.anim.frames.length>1&&_src.anim.frames[0]&&_src.anim.frames[0].snap)||(_src&&_src.snap);
          if(_f0&&Array.isArray(_f0.players)){ p.snap.players=_clone(_f0.players); if(_f0.ball)p.snap.ball=_clone(_f0.ball); } }catch(_){}
        var _at=_mo?bkInsertAt(pages,_MO,_mo):(idx+1); pages.splice(_at,0,p); idx=_at; loadIdx(idx,true);clearHistory();render(); _bkTouch(); _toast("시퀀스 "+pages.length+"개"); return true; },
      dup:function(i){ dup(i); _bkTouch(); },
      del:function(i){ del(i); },
      move:function(from,to){ reorder(from,to); _bkTouch(); },
      /* 글자 칸 — 치는 동안 다시 그리지 않는다(부른 쪽이 필요한 글자만 고친다) */
      set:function(i,key,val){ ensure(); var p=pages[i]; if(!p||["name","grp","when","call"].indexOf(key)<0)return false;
        var v=key==="name"?bkText(val,40):(key==="grp"?bkText(val,20):String(val==null?"":val).replace(/\s+\n/g,"\n").slice(0,key==="when"?200:60));
        if(v)p[key]=v; else if(key==="name")p.name=""; else delete p[key]; _bkTouch(); return true; },
      /* 2.990 — 국면 자리(mo · 세부 국면 ph). 줄을 국면 순서로 다시 세운다 — 띠·전체 재생·여러 시퀀스 영상·옛 판의 묶음 머리가 같은 차례를 본다 */
      setSlot:function(i,key,phId){ ensure(); var p=pages[i],_MO=bkMO(); if(!p)return false; var _was=bkSlotOf(p,_MO); if(!bkSetSlot(p,_MO,key,phId))return false;
        /* 국면이 바뀌면 새 국면의 맨 뒤에 선다(꼬리표만 바꾸면 제자리) */
        if(bkSlotOf(p,_MO)!==_was){ var _cur=pages[idx]; pages.splice(i,1); pages.splice(key?bkInsertAt(pages,_MO,key):pages.length,0,p); idx=Math.max(0,pages.indexOf(_cur)); }
        _bkResort(); render(); _bkTouch(); return true; },
      /* 2.998 — 국면 지도에서 끌어 놓기(bkPlace). 제자리에 놓으면 아무것도 바꾸지 않는다(«변경 있음» 도 없다) */
      place:function(i,key,phId,before,after){ ensure(); var p=pages[i],_MO=bkMO(); if(!p)return false; var _was=JSON.stringify([p.mo,p.ph,p.grp]),_cur=pages[idx],np=bkPlace(pages,_MO,i,key,phId,before,after); if(!np)return false;
        if(_was===JSON.stringify([p.mo,p.ph,p.grp])&&np.every(function(q,k){ return q===pages[k]; }))return false;
        pages.length=0; Array.prototype.push.apply(pages,np); idx=Math.max(0,pages.indexOf(_cur)); render(); _bkTouch(); return true; },
      /* 작전판에서 가져오기 — bkSeqsFromBoard 가 만든 시퀀스들을 끝에 붙이고 첫 것으로 간다. 원본은 그대로다 */
      append:function(arr,k){ arr=(Array.isArray(arr)?arr:[]).filter(function(p){return p&&p.snap;}); if(!arr.length)return 0; ensure();
        var room=MAXP-pages.length; if(room<=0){ _toast("시퀀스는 최대 "+MAXP+"개까지"); return 0; } arr=arr.slice(0,room); capture();
        var at=pages.length; arr.forEach(function(p){ var q=_clone(p); delete q.vlink; pages.push(q); });
        /* 빈 첫 시퀀스 하나뿐이던 패턴북이면 그 빈 칸을 걷는다 — 가져온 것이 1번이 된다 · k: 첫 장을 지킨다 */
        if(at===1&&!k&&_bkBlank(pages[0])){ pages.splice(0,1); at=0; }
        var _first=pages[at]; if(arr.some(function(q){ return !!bkMoKeyOf(q,bkMO()); })){ _bkResort(); at=Math.max(0,pages.indexOf(_first)); }   /* 2.990 — 국면을 달고 온 시퀀스는 제 국면 자리로 */
        idx=at; loadIdx(idx,true);clearHistory();render(); _bkTouch(); return arr.length; },
      sig:function(){ try{ return (pages||[]).map(function(p){ return [p&&p.name||"",p&&p.grp||"",p&&p.when||"",p&&p.call||"",p&&p.mo||"",p&&p.ph||""].join("~"); }).join("|")+"@"+(pages?pages.length:0); }catch(_){ return ""; } }
    },
    /* 3.007 — 첨부(캡처)에 판을 빌려줄 때: 작업 보드의 페이지 묶음·보관함 연결을 맡기고 한 장짜리 판이 된다. 돌려받을 때 그대로 */
    stash:function(){ var c={pages:pages,idx:idx,link:_singleLink}; pages=null; idx=0; _singleLink=null; _lent=true; try{render();}catch(_){} return c; },
    unstash:function(c){ _lent=false; pages=(c&&Array.isArray(c.pages))?c.pages:null; idx=pages?Math.max(0,Math.min(+(c&&c.idx)||0,pages.length-1)):0; _singleLink=(c&&c.link)||null; try{render();}catch(_){} },
    lent:function(){ return _lent; },
    exitToLive:function(){ if(_inVault){ pages=(_livePages&&_livePages.pages)||null; idx=(_livePages&&_livePages.idx)||0; _inVault=false; _livePages=null;clearHistory();try{render();}catch(_){} } },
    hasMulti:function(){ return !!(pages && pages.length>1); },
    /* 보관함 전체보기 — 도구 없이 페이지를 넘길 수 있게 (d=±1, 순환) */
    pageInfo:function(){ return (pages&&pages.length>1)?{idx:idx,count:pages.length,name:(pages[idx]&&pages[idx].name)||""}:null; },
    /* 2.976 — «모든 페이지» 영상: 페이지마다 이름·장면 사본(지금 페이지는 먼저 담는다). 썸네일은 빼고 넘긴다(영상엔 판만 쓴다) */
    exportList:function(){ if(!pages||pages.length<2) return null; capture();
      return pages.map(function(p,i){ var a=(p&&p.anim)||null, fr=(a&&Array.isArray(a.frames))?_clone(a.frames):[];
        fr.forEach(function(f){ if(f)delete f.thumb; });
        return {i:i,name:String((p&&p.name)||"").trim()||((window.__vaultBook?"시퀀스 ":"페이지 ")+(i+1)),frames:fr,hold:+(a&&a.hold)||0,title:String((a&&a.title)||""),titleColor:String((a&&a.titleColor)||"")}; }); },
    /* 2.975 — 내보내기 파일 이름용: 지금 페이지 이름(여러 페이지인데 이름이 없으면 «페이지 n») */
    curName:function(){ if(!pages||!pages[idx])return ""; var n=String(pages[idx].name||"").trim(); return n||(window.__vaultBook?("시퀀스 "+(idx+1)):(pages.length>1?("페이지 "+(idx+1)):"")); },
    pageNav:function(d){ if(!pages||pages.length<2) return null; var n=pages.length, t=((idx+d)%n+n)%n; switchTo(t); return {idx:t,count:n,name:(pages[t]&&pages[t].name)||""}; },
    /* 발표 모드 통합 브리핑 — 페이지 이름→썸네일 SVG 맵 (이미지노트가 부모 셸 경유로 읽는다) */
    thumbs:function(){ if(!pages) return {}; capture();
      var m={}; pages.forEach(function(p){ if(p&&p.name&&p.thumb) m[p.name]=p.thumb; }); return m; },
    /* 이미지노트 시나리오 칸 → 같은 이름의 작전판 페이지 열기 (부분 일치·대소문자 무시) */
    openByName:function(nm){ if(!pages||!nm) return false;
      var q=String(nm).toLowerCase().replace(/\s+/g,"");
      for(var i=0;i<pages.length;i++){
        var pn=String(pages[i].name||"").toLowerCase().replace(/\s+/g,"");
        if(pn&&(pn===q||pn.indexOf(q)>=0||q.indexOf(pn)>=0)){ switchTo(i); return true; }
      }
      return false; },
    /* 경기 준비 장면 → 리뷰 장면: 원본을 건드리지 않는 독립 페이지 사본 */
    duplicateByName:function(srcName,newName){ if(!pages||!srcName) return false; capture();
      var q=String(srcName).toLowerCase().replace(/\s+/g,"");
      for(var i=0;i<pages.length;i++){
        var pn=String(pages[i].name||"").toLowerCase().replace(/\s+/g,"");
        if(pn&&(pn===q||pn.indexOf(q)>=0||q.indexOf(pn)>=0)){
          var cp=_clone(pages[i]);cp.name=String(newName||("리뷰 · "+(pages[i].name||"장면")));
          pages.splice(i+1,0,cp);switchTo(i+1);clearHistory();persist();return true;
        }
      }
      return false; },
    meetingSet:function(){ addMeetingSet(); },
    /* 명단의 '이름 전체 장면 적용' — 모든 페이지 스냅의 같은 선수(id·팀+번호)에 이름 반영 */
    /* 2.975 — 지금 페이지 밖 모든 페이지(스냅·장면)에 fn(snap,frames,i) — 선수 정보·유니폼·선수단 불러오기를 «모든 페이지»에.
       바뀐 페이지는 썸네일을 한 박자 뒤에 다시 그린다(지금 판을 잠깐 바꿔 그리는 일이라 하던 일 한가운데서 하지 않는다). */
    eachOther:function(fn){ if(!pages||pages.length<2) return 0; capture(); var ch=0, dirty=[];
      pages.forEach(function(p,i){ if(i===idx||!p)return; var c=0; try{ c=fn(p.snap,(p.anim&&Array.isArray(p.anim.frames))?p.anim.frames:null,i)||0; }catch(_){} if(c){ ch+=c; dirty.push(p); } });
      if(ch){ setTimeout(function(){ try{ dirty.forEach(function(p){ if(pages&&pages.indexOf(p)>=0&&pages.indexOf(p)!==idx&&p.snap&&window.__snapToThumb)p.thumb=window.__snapToThumb(p.snap); }); render(); persist(); }catch(_){} },0); }
      return ch; },
    applyNames:function(fn){ if(!pages||pages.length<2) return null; capture();
      var ch=0; pages.forEach(function(p){ if(p&&p.snap) ch+=fn(p.snap); });
      if(ch) persist();
      return {pages:pages.length,changed:ch}; },
    /* 라이브 저장 페이로드에 실을 값 (보관함 열람 중엔 라이브 보드를 덮지 않도록 제외) */
    liveVal:function(){ if(window.__vaultEdit) return null; if(pages && pages.length>1){ capture(true); return {pages:_cloneLean(pages), idx:idx}; } return null; },
    /* 2.927 — 보드 가져오기 연결 */
    linkTag:function(tag){ _linkTag(tag); persist(); try{ render(); }catch(_){} },
    linkAll:function(){ return _linkAll(); },
    linkClear:function(libId){ _linkClear(libId); persist(); try{ render(); }catch(_){} },
    /* 한 페이지 보드(또는 페이지가 하나 남은 보드)는 페이지 기록이 저장되지 않으니 연결을 따로 싣는다 */
    singleLinkVal:function(){ if(window.__vaultEdit||_inVault) return null; if(!pages) return _singleLink; if(pages.length===1) return pages[0].vlink||null; return null; },
    setSingleLink:function(v){ if(_inVault||_lent)return; var t=(v&&typeof v==="object"&&v.libId)?{libId:String(v.libId),name:String(v.name||""),srcPage:+v.srcPage||0,multi:!!v.multi}:null; if(!pages)_singleLink=t; else if(pages.length===1&&t&&!pages[0].vlink)pages[0].vlink=t; try{ render(); }catch(_){} },
    refresh:function(){ try{ render(); }catch(_){} }
  };
  if(window.PSBoardPageHistory)PSBoardPageHistory.mount(window,{get:function(){return {pages:pages,idx:idx,lent:_lent};},set:function(p,i){pages=p;idx=i;render();persist();},go:switchTo,stacks:function(){return [undoStack,redoStack];}});
})();
