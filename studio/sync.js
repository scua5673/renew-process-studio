/* PROCESS STUDIO — 계정·클라우드 동기화
   Supabase(GoTrue/PostgREST) REST 직결 — 외부 SDK 없음(오프라인 PWA 원칙 유지).
   PS_SYNC 설정이 비어 있으면 완전 비활성: UI도, 네트워크 요청도 전혀 없음.
   구조: 로컬(localStorage)이 항상 원본. 로그인 시 화이트리스트 키를 서버 ps_kv 테이블과 양방향 동기화(키 단위 LWW).
   2.674 부터: 팀 자료의 기기 사본은 캐시 — 서버 값이 오면 덮고, 구조선·충돌 사본은 만들지 않는다(COPIES_OFF). */
(function(){
"use strict";
var CFG=null;
/* 3.272 — 서버 설정은 app.html 의 상수(window.PS_SYNC)뿐이고 storage.js PSSafe.cfg(정해진 호스트만)를 지난다. 저장된 값(ps_sync_cfg)으로 서버를 바꾸던 길은 없앴다 */
try{ CFG=window.PSSafe.cfg(window.PS_SYNC); }catch(_){}
if(!CFG) return;
var BASE=String(CFG.url).replace(/\/+$/,'');
function syncDiagnostic(stage,error){
  var info={stage:String(stage||'sync').slice(0,48)};
  if(error){
    info.name=String(error.name||'Error').slice(0,48);
    info.code=String(error.psCode||error.code||'').slice(0,80);
  }
  /* 1.650 — 브라우저 로그 수집기가 객체 인수를 전부 "Object"로 접어 원인(stage/code)을
     지웠다. 내용·토큰은 넣지 않고 분류값만 문자열로 남겨 실기기 실패를 구별한다. */
  try{ console.warn('[PSSync] '+JSON.stringify(info)); }catch(_){}
  try{ SYNC_DIAG_LOG.push({stage:info.stage,code:info.code||'',at:Date.now()}); if(SYNC_DIAG_LOG.length>40)SYNC_DIAG_LOG.splice(0,SYNC_DIAG_LOG.length-40); }catch(_){}   /* 2.798 — 진단 시트·기기 보고에서 읽는 최근 진단 */
  try{ window.dispatchEvent(new CustomEvent('ps-sync-diagnostic',{detail:info})); }catch(_){}
}
var SYNC_DIAG_LOG=[];
var SKEY='ps_sync_session', MKEY='ps_sync_meta', RLKEY='ps_sync_rl', SKIPKEY='ps_sync_skipped';
var MATCH_KEY='cs_team_matches_v1', MATCH_DEL_KEY='cs_match_del_v1';
var OWNERKEY='ps_cache_owner_v1';
var dataReady=false,tabReadyUid='',tabReadyWid='',authPreparePromise=null,authPrepareOwner=null;
var oauthCallbackIssue=null;
try{
  oauthCallbackIssue=JSON.parse(sessionStorage.getItem('ps_oauth_callback_issue')||'null');
  if(oauthCallbackIssue&&(typeof oauthCallbackIssue.message!=='string'||oauthCallbackIssue.uid!==String((getSess()||{}).uid||''))){oauthCallbackIssue=null;sessionStorage.removeItem('ps_oauth_callback_issue');}
}catch(_){}
var syncErr=false;   /* 마지막 동기화 실패 여부 — 상단 배지에 반영 */
var lastIssue=null;  /* 2.625 — 마지막 회차 실패 {code,stage,at}. 성공하면 비운다. 상태 한 줄(syncState)이 읽는다 */
var refreshPromise=null, refreshOwner=null, refreshRetryTimer=null, refreshRetryDelay=15000;
var signOutPromise=null,signOutOwner=null,signOutEpoch=0;
/* 용량 초과로 동기화에서 빠진 키를 사용자에게 이름으로 알리기 위한 표 */
var KEY_LABEL={
  'cs_notes_v1':'노트','cs_note_papers_v1':'노트 용지','cs_gamemodel_v1':'게임모델','cs_terms_v1':'공용어',
  'cs_squad_v1':'선수단','scout_tool_v1':'스카우트','cs_team_v1':'팀','cs_perms_v1':'권한',
  'cs_team_matches_v1':'경기 준비·리뷰','cs_team_match_private_v1':'코치 경기 개인 메모','cs_team_notice_v1':'팀 공지',
  'cs_idp_daily_v1':'IDP 일일 상태',
  'training_sessions_v1':'훈련 세션','cs_match_v1':'경기','cs_match_roster_v1':'경기 명단','cs_meet_sit_v1':'미팅',
  'cs_psched_v1':'일정','cs_pmeet_v1':'미팅 계획','cs_pwarm_v1':'웜업','cs_ptrain_v1':'훈련',
  'process_coach_v1':'일정·주간 훈련','cs_themes_v1':'테마',
  'cs_analysis_workspaces_v1':'매치데스크','cs_analysis_team_library_v1':'등록한 팀·선수',
  /* 1.526 — 이름이 없어 화면에 날것 키(cs_vault_folders_v1 …)가 그대로 찍히던 것들 */
  'cs_vault_folders_v1':'보관함 폴더','cs_vault_folder_order_v1':'보관함 폴더 순서','cs_vault_folder_tags_v1':'보관함 폴더 태그','cs_vault_folder_meta_v1':'보관함 폴더 정보',
  'cs_coach_img_v1':'지도자 이미지노트','cs_team_attrs_v1':'평가 항목','cs_drill_lib_v1':'보관함',
  'cs_analysis_role_v1':'매치데스크 역할','cs_analysis_depth_v1':'매치데스크 관찰 깊이',
  'cs_match_del_v1':'삭제한 경기','cs_player_del_v1':'삭제한 선수','ps_tomb_v1':'삭제 기록',
  /* 1.573 — 1.540에서 후보를 별도 키로 가르면서 이름을 안 넣어, 하필 8월 5일에 날아간 바로 그 자료가
     되돌리기 창에 'cs_scout_targets_v1' 이라는 날것 키로 찍히고 있었다. */
  'cs_scout_targets_v1':'스카우팅 후보',
  'cs_assign_v1':'경기 담당',
  'cs_board_live_v1':'작업 중인 작전판'
};
function keyLabel(k){
  if(k&&k.indexOf('cs_idp_pub_v1_')===0)return '코치 피드백';
  if(k&&k.indexOf('cs_idp_v1_')===0)return 'IDP';
  /* 1.631 — 항목 키(sq:<선수id>)를 날것으로 보여주면 사용자는 그게 자기 자료인 줄 모른다.
     1.573 에서 cs_scout_targets_v1 이 라벨 없이 되돌리기 창에 찍혔던 것과 같은 실수를 막는다. */
  if(k&&k.indexOf('sq:')===0)return '선수 한 명';
  return KEY_LABEL[k]||k;
}
function skippedList(){ try{ return JSON.parse(localStorage.getItem(SKIPKEY)||'[]')||[]; }catch(_){ return []; } }
function boardLivePulled(raw){
  /* Old generic/team pull events never restore a private working board. */
  return false;
}
/* ── 동기화 충돌 ──
   양쪽이 같은 자료를 고치면 내 것을 밀어 넣고 서버 것을 ps_sync_conflict_<키>에 남긴다.
   그동안 그 사본을 읽는 코드가 없어서, 다른 코치의 작업이 조용히 사라졌다.
   이제 무엇이 밀렸는지 기록하고 사용자가 되돌릴 수 있게 한다. */
var CONFKEY='ps_sync_conflicts_v1';
/* 2.674 — «기기는 캐시일 뿐»(사용자 "기기 것을 최대한 저장 안 하기" 1단계). 서버 값을 받으면 그냥 덮고, 구조선(ps_rescue_*)·충돌 사본(ps_sync_conflict_*)을
   더는 만들지 않는다(충돌 사본 · 구조선이 1MB 쌓였다).
   남기는 것: 지금 값 한 벌 + 못 올린 편집 + 급감 24h 되돌리기(undoStash, 2.626) + 일정·선수단 3-way 병합의 기준본(syncBase). 켜고 끄기는 이 스위치 하나. */
var COPIES_OFF=true;
/* 2.675 — 2단계 «열 때 서버부터, 닫으면 지우기»(사용자 "2단계도 이어서 가자").
   닫을 때(pagehide, bfcache 진입은 제외): 팀 자료 키 중 서버와 같은 것(dirty 아님)만 기기에서 지운다. 못 올린 편집이 하나라도 있으면(outbox) 통째로 건너뛴다.
   보드·보관함 키(BOARD_KEEP)와 개인 키(PERSONAL)는 건드리지 않는다. 지웠으면 표시(ps_cache_wiped_v1)를 남기고,
   다음 부팅에서 그 표시가 있으면 «팀에서 받는 중…» 덮개를 띄운다. 2.872부터 최대 5초 뒤 작은 수신 안내로 바꿔 화면 전체를 계속 가리지 않는다.
   받고 나면 한 번 새로고침한다 — 셸(app.html)은 같은 창이라 storage 이벤트를 못 받기 때문. */
/* 2.676 — 팀 전환 → 리로드 → 부팅 리로드 → 그때마다 pagehide 지우기 → «받는 중» 덮개 → 또 리로드가 겹쳐 스플래시가 몇 분 이어졌다.
   고침: ① 우리가 스스로 하는 리로드(ps_self_reload 표시)·부팅 중(ps-booting)·연 지 15초 안에는 지우지 않는다 ② 받은 뒤 리로드하지 않는다(화면은 storage 이벤트로 갱신).
   2.819 — 로그인해야 쓰는 팀 자료는 서버본을 우선한다. 서버와 같은 로컬 캐시는 닫을 때 지우고 다음 진입에서 서버 수신을 기다린다.
   문제가 있는 기기는 `localStorage.ps_cache_wipe='0'` 으로 끌 수 있고, 구버전의 `'1'` 값도 계속 켜짐으로 취급한다. */
var CACHE_WIPE=(function(){ try{ return localStorage.getItem('ps_cache_wipe')!=='0'; }catch(_){ return true; } })();
var CACHE_WAIT_MS=5000, CACHE_FLAG='ps_cache_wiped_v1', SELF_RELOAD='ps_self_reload', BOOT_AT=Date.now(), cacheWaitTimer=null;
function markSelfReload(){ try{ sessionStorage.setItem(SELF_RELOAD,'1'); }catch(_){} try{ if(window.__psBootMarkDone)window.__psBootMarkDone(); }catch(_){} }   /* 3.036 — 스스로 하는 새로고침은 «죽음»이 아니다(셸 안전장치 표시를 지운다 — WebKit 은 load 전엔 pagehide 를 안 보낸다) */
function wipeAllowedNow(){
  try{ if(sessionStorage.getItem(SELF_RELOAD))return false; }catch(_){}
  try{ if(document.body&&document.body.classList.contains('ps-booting'))return false; }catch(_){}
  return (Date.now()-BOOT_AT)>15000;
}
var IDP_PRIV_PREFIX='cs_idp_v1_',IDP_PUB_PREFIX='cs_idp_pub_v1_';
function isIdpPrivateKey(k){return !!(k&&k.indexOf(IDP_PRIV_PREFIX)===0&&k!==IDP_PRIV_PREFIX+'local');}
function isIdpPubKey(k){return !!(k&&k.indexOf(IDP_PUB_PREFIX)===0);}
function workspacePubLocalKeys(){
  var out=[];
  for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(isIdpPubKey(k))out.push(k);}
  return out;
}
/* Public IDP feedback belongs to a team workspace even though its keys are dynamic.
   A switch must prove that neither localStorage nor an accidental IndexedDB mirror
   still contains one before the destination workspace can sync. */
function verifyWorkspacePubCleared(){
  var local=workspacePubLocalKeys();
  if(local.length)return Promise.reject(new Error('Workspace feedback local wipe verification failed'));
  if(!window.storage)return Promise.resolve(true);
  if(!window.storage.keys)return Promise.reject(new Error('Workspace feedback IndexedDB keys cannot be verified'));
  return Promise.resolve(window.storage.keys()).then(function(keys){
    if(!Array.isArray(keys))throw new Error('Workspace feedback IndexedDB keys cannot be verified');
    var left=keys.filter(isIdpPubKey);
    if(left.length)throw new Error('Workspace feedback IndexedDB wipe verification failed');
    return true;
  });
}
var BOARD_KEEP={'cs_vault_folders_v1':1,'cs_vault_folder_order_v1':1,'cs_vault_folder_tags_v1':1,'cs_vault_folder_meta_v1':1,'cs_themes_v1':1};
function teamCacheKeys(){
  var mine='';try{var s=getSess();if(s&&s.uid)mine=IDP_PRIV_PREFIX+String(s.uid);}catch(_){}
  var out=KEYS.filter(function(k){ return !PERSONAL[k]&&!BOARD_KEEP[k]; });
  try{ for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(k&&(k.indexOf('cs_idp_v1_')===0||k.indexOf('cs_idp_pub_v1_')===0)&&k!=='cs_idp_v1_local')out.push(k); } }catch(_){}
  /* 현재 선수의 private IDP에는 팀에 올리지 않는 기기 전용 이미지 메모가 있다.
     서버 해시와 같아 보여도 cloud 원문은 imgNotes=[]라 soft cache로 지우면 복구할 수 없다. */
  var seen={};return out.filter(function(k){if(!k||k===mine||seen[k])return false;seen[k]=1;return true;});
}
function wipeTeamCacheSoft(){
  if(!CACHE_WIPE||!dataUnlocked()||!getSess()||!wipeAllowedNow())return 0;
  var wid=activeWs(); if(!wid)return 0;
  var owner=holdConflictContext();if(!owner)return 0;
  try{ if(pendingInfo(wid).count>0)return 0; }catch(_){ return 0; }
  var m=meta(), n=0;
  teamCacheKeys().forEach(function(k){
    var loc=null; try{ loc=localStorage.getItem(k); }catch(_){}
    if(loc==null)return;
    if(hash(loc)!==(m.h[k]||''))return;                       /* 아직 안 올린 편집 — 남긴다 */
    var inIdb=idbBacked(k);
    if(inIdb&&(!window.storage||!window.storage.delIfValue))return;
    if(!holdConflictCurrent(owner)||localStorage.getItem(k)!==loc)return;
    try{ localStorage.removeItem(k); n++; }catch(_){ return; }
    if(typeof PSIdpPubWipe!=='undefined')PSIdpPubWipe.mark(m,k);   /* 3.104 idp-pub-wipe.js */
    /* 2.733 — 경기 사본을 지웠으면 이 워크스페이스에서 경기 키를 확인했다는 표도 지운다.
       표만 남으면 다음 부팅이 빈 로컬을 확인 완료로 오해해 일정에서 빈 문서를 만든다. */
    if(k===MATCH_KEY&&m.r)delete m.r[k];
    if(inIdb)try{
      // Another tab can save after pagehide starts but before IDB opens. Both
      // its new raw and a new owner's identical raw must survive this cleanup.
      var current=function(){
        if(!holdConflictCurrent(owner)||localStorage.getItem(k)!==null||pendingInfo(wid).count>0)
          throw syncIssue('sync_local_changed','cache_wipe_stale','팀 캐시 정리 중 새 자료를 확인했습니다');
      };
      Promise.resolve(window.storage.delIfValue(k,loc,current)).catch(function(e){syncDiagnostic('cache-wipe-delete',e);});
    }catch(e){syncDiagnostic('cache-wipe-delete',e);}
    // Confirmed merge ancestors outlive disposable caches. An asynchronous
    // base deletion here could erase a newer ACK from another active tab.
  });
  if(n){ setMeta(m); try{ localStorage.setItem(CACHE_FLAG,String(Date.now())); }catch(_){} }
  return n;
}
function cacheWipedFlag(){ try{ return !!localStorage.getItem(CACHE_FLAG); }catch(_){ return false; } }
function renderCacheWait(mode){
  try{
    var host=document.querySelector('.frames'), ov=document.getElementById('psCacheWait');
    clearTimeout(cacheWaitTimer); cacheWaitTimer=null;
    if(!mode){ if(ov)ov.remove(); return; }
    if(!host)return;
    if(!ov){ ov=document.createElement('div'); ov.id='psCacheWait'; ov.setAttribute('aria-live','polite');
      host.appendChild(ov); }
    /* 3.129 — 5초 뒤의 «지연» 안내 창은 띄우지 않는다(사용자 «계속 떠있어서 안뜨게»). 받는 중 · 못 받음 · 다시 시도는
       오른쪽 아래 저장 상태 줄이 말한다(syncState «wait», 3.104). 남는 것은 첫 5초의 «받는 중»과 오프라인 안내뿐. */
    ov.style.cssText='position:absolute;z-index:99996;display:flex;justify-content:center;color:var(--txt,#16181c);font-family:inherit;inset:0;align-items:center;padding:24px;background:var(--bg,#f5f6f8);';
    var box='width:min(360px,100%);text-align:center;background:var(--bar,#fff);border:1px solid var(--line,#e2e4e8);border-radius:16px;padding:24px 20px;font-size:14px;line-height:1.6';
    if(mode!=='wait'){
      ov.innerHTML='<div style="'+box+'"><b>오프라인이에요</b><br><span style="color:var(--gray,#646a73)">팀 자료는 인터넷이 연결되면 나타나요.</span><br><button data-ps-cw-retry style="margin-top:8px;padding:6px 14px;border-radius:999px;border:1px solid var(--line,#e2e4e8);background:var(--bar,#fff);color:inherit;font:inherit">다시 시도</button></div>';
      var rb=ov.querySelector('[data-ps-cw-retry]'); if(rb)rb.onclick=function(){
        renderCacheWait('wait');
        Promise.resolve().then(function(){return syncNow('cache-retry');}).then(function(){
          /* Only the successful round itself can acknowledge CACHE_FLAG. A queued,
             skipped or failed attempt must not leave a new unbounded cover. */
          cacheWaitEnd(false);
        }).catch(function(){cacheWaitEnd(false);});
      };
    } else {
      ov.innerHTML='<div style="'+box+'"><b>팀에서 받는 중…</b><br><span style="color:var(--gray,#646a73)">최신 팀 자료를 확인하고 있어요</span></div>';
      cacheWaitTimer=setTimeout(function(){cacheWaitEnd(false);},CACHE_WAIT_MS);
    }
  }catch(e){ syncDiagnostic('cache-wait-ui',e); }
}
function cacheWaitStart(){
  if(!CACHE_WIPE||!cacheWipedFlag()||!getSess())return;
  renderCacheWait(navigator.onLine===false?'offline':'wait');
  try{ setStatus('팀에서 받는 중…'); }catch(_){}
}
function cacheWaitEnd(ok){
  if(ok){
    var wasWaiting=cacheWipedFlag()||!!document.getElementById('psCacheWait');
    try{ localStorage.removeItem(CACHE_FLAG); }catch(_){}
    renderCacheWait(null);   /* 2.676 — 리로드하지 않는다. 화면(iframe)은 storage 이벤트로 이미 갱신된다 */
    if(wasWaiting)try{ renderUI(); }catch(_){}
    return;
  }
  /* CACHE_FLAG is shared across tabs, the overlay and timer are not. */
  if(document.getElementById('psCacheWait'))renderCacheWait(navigator.onLine===false?'offline':null);
}
function purgeCopies(){ var n=0; try{ for(var i=localStorage.length-1;i>=0;i--){ var k=localStorage.key(i); if(!k)continue;
  if(k.indexOf('ps_rescue_')===0||k.indexOf('ps_sync_conflict_')===0||k===CONFKEY||k==='ps_sync_conf_seen'){ localStorage.removeItem(k); n++; } } }catch(_){}
  return n; }
function conflictList(){ if(!dataUnlocked())return [];try{ return JSON.parse(localStorage.getItem(CONFKEY)||'[]')||[]; }catch(_){ return []; } }
function conflictNote(k){
  if(COPIES_OFF)return;
  try{
    var a=conflictList().filter(function(x){ return x.k!==k; });
    a.push({k:k,at:Date.now()});
    localStorage.setItem(CONFKEY,JSON.stringify(a.slice(-20)));
  }catch(_){}
}
function conflictClear(k){
  try{
    localStorage.setItem(CONFKEY,JSON.stringify(conflictList().filter(function(x){ return x.k!==k; })));
    localStorage.removeItem('ps_sync_conflict_'+k);
  }catch(_){}
}
/* 서버에 있던 쪽(=밀려난 다른 기기의 작업)으로 되돌린다.
   1.591 — **Promise 를 돌려준다.** 예전에는 동기 함수라 kvWrite 가 IndexedDB 에 거는 쓰기를
   기다리지 않고 true 를 반환했다. localStorage 키만 있을 땐 티가 안 났는데,
   1.590 에서 IDBK 에 네 개(일정·경기·권한·후보)를 넣자 그 키들이 전부 이 경로를 타게 됐다 —
   쓰기가 끝나기 전에 '됐다'고 답하고 목록에서 지워, 실패해도 아무도 모른다.
   rescueRestore(1.589)와 같은 병이므로 같은 처방을 쓴다: **되읽어 확인한 뒤에만** 정리한다. */
function conflictRestore(k){
  if(!dataUnlocked())return Promise.resolve(false);
  var v=null; try{ v=localStorage.getItem('ps_sync_conflict_'+k); }catch(_){}
  if(v==null) return Promise.resolve(false);
  var writes=[], ok=kvWrite(k,v,writes);
  if(!ok) return Promise.resolve(false);
  var writeFailed=false;
  return Promise.all(writes).catch(function(e){writeFailed=true;syncDiagnostic('conflict-restore-write',e);}).then(function(){
    if(writeFailed)return false;
    var verify = idbBacked(k)
      ? window.storage.get(k).then(function(r){ return r?r.value:null; }).catch(function(){ return null; })
      : Promise.resolve((function(){ try{ return localStorage.getItem(k); }catch(_){ return null; } })());
    return verify.then(function(cur){
      var mirrorOk=true;if(k===MATCH_KEY)try{mirrorOk=localStorage.getItem(k)===v;}catch(_){mirrorOk=false;}
      if(cur!==v||!mirrorOk){
        syncDiagnostic('conflict-restore-verify',new Error('restore did not land: '+k));
        return false;                                  /* 목록도 백업도 건드리지 않는다 */
      }
      try{ var m=meta(); m.h[k]=hash(v); setMeta(m); }catch(_){}
      conflictClear(k);
      return true;
    });
  });
}
/* 1.526 — 알림을 끄는 길이 없었다. 지금까지는 '다른 쪽 가져오기'(=내 작업을 남의 것으로 덮기)를
   한 줄씩 누르는 것만 가능해서, 20개가 한꺼번에 뜨면 사실상 빠져나갈 방법이 없었다.
   대부분은 같은 사람이 두 기기를 쓴 경우라 '이 기기 것으로 유지'가 정답이다 — 그 길을 연다. */
function conflictKeepAll(){ conflictList().forEach(function(x){ conflictClear(x.k); }); try{ renderUI(); }catch(_){} }
function conflictOpen(){
  if(!dataUnlocked()){renderDataLock(false);return;}
  var list=conflictList();
  if(!list.length){ try{ psModal({title:'되돌릴 변경이 없습니다',hideCancel:true,ok:'확인'}); }catch(_){} return; }
  var body='<div style="margin-bottom:10px">다른 기기에서도 같은 자료가 바뀌어 <b>이 기기의 것으로 저장</b>했습니다.'
    +' 지금 화면이 맞으면 그대로 두시면 됩니다 — 아래 <b>전부 이 기기 것으로 유지</b>를 누르면 알림이 사라집니다.'
    +' 다른 기기에서 한 작업을 가져오려면 그 줄의 <b>다른 쪽 가져오기</b>를 누르세요.</div>'
    +'<div style="margin-bottom:12px"><button type="button" data-confkeepall style="width:100%;border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;font:inherit;font-weight:800;font-size:13px;padding:10px;border-radius:10px;cursor:pointer">전부 이 기기 것으로 유지 ('+list.length+'개)</button></div>';
  body+=list.map(function(x){
    return '<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid rgba(128,128,128,.22)">'
      +'<div style="flex:1;min-width:0"><b>'+esc(keyLabel(x.k))+'</b>'
      +'<div style="font-size:11px;opacity:.7">'+new Date(x.at).toLocaleString()+'</div></div>'
      +'<button type="button" data-confkeep="'+esc(x.k)+'" style="border:0;background:transparent;color:inherit;opacity:.65;font:inherit;font-size:12px;padding:6px 8px;border-radius:8px;cursor:pointer">유지</button>'
      +'<button type="button" data-confr="'+esc(x.k)+'" style="border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;font:inherit;font-size:12px;padding:6px 10px;border-radius:8px;cursor:pointer">다른 쪽 가져오기</button>'
      +'</div>';
  }).join('');
  var mo=null;
  try{ mo=psModal({title:'다른 기기의 변경이 밀렸습니다',body:body,hideCancel:true,ok:'닫기'}); }catch(_){}
  /* psModal 은 동기적으로 DOM 을 붙인다 — 타이머로 미루면 그 사이 클릭이 먹지 않는다. */
  var _all=document.querySelector('[data-confkeepall]');
  if(_all)_all.addEventListener('click',function(){
    conflictKeepAll();
    try{ if(mo&&mo.close)mo.close(true); }catch(_){}
    try{ psModal({title:'이 기기 것으로 유지했습니다',body:'알림을 지웠습니다. 자료는 지금 화면 그대로입니다.',hideCancel:true,ok:'확인'}); }catch(_){}
  });
  document.querySelectorAll('[data-confkeep]').forEach(function(b){
    b.addEventListener('click',function(){
      conflictClear(this.dataset.confkeep);
      try{ if(mo&&mo.close)mo.close(true); }catch(_){}
      try{ renderUI(); }catch(_){}
      conflictOpen();
    });
  });
  document.querySelectorAll('[data-confr]').forEach(function(b){
    b.addEventListener('click',function(){
      var k=this.dataset.confr;
      /* 1.591 — conflictRestore 가 Promise 를 준다. 기다렸다가 결과를 말한다
         (예전에는 쓰기가 끝나기도 전에 '되돌렸습니다'를 띄웠다). */
      Promise.resolve(conflictRestore(k)).then(function(ok){
        try{ if(mo&&mo.close)mo.close(true); }catch(_){}
        try{ renderUI(); }catch(_){}
        try{ psModal(ok
          ?{title:keyLabel(k)+' — 다른 쪽 내용으로 되돌렸습니다',body:'화면을 새로고침하면 반영됩니다.',hideCancel:true,ok:'확인'}
          :{title:'되돌리지 못했습니다',body:'자료는 그대로 두었습니다. 다시 시도해 주세요.',hideCancel:true,ok:'확인'}); }catch(_){}
      });
    });
  });
}
try{ window.PSSyncConflicts={list:conflictList,open:conflictOpen,restore:conflictRestore,clear:conflictClear}; }catch(_){}

/* 2.255 — 전환 실패 기록: 지금까지 실패는 작은 상태줄·콘솔에만 남아 "그냥 내 작업으로 돌아왔다"로 보였다(실제 제보).
   기록해 두고 다음 표시 기회(부팅 칩)에 원인 문장을 보여 준다. */
function recSwitchFail(msg,code){ try{ localStorage.setItem('ps_last_switch_err',JSON.stringify({m:String(msg||'').slice(0,180),c:String(code||'').slice(0,60),at:Date.now()})); }catch(_){} eventTrack('workspace_switch_failed',{status:'error',feature:'sync',error_code:String(code||'unknown')}); }   // 3.117 제보 cae91d4f
/* 공간 전환 직후 한 번 알린다 — 자료가 사라진 게 아니라 다른 공간을 보고 있다는 것. */
function wsSwitchNotice(){
  /* 2.255 — 전환 실패가 있었으면 먼저 알린다(3분 안의 것만) */
  try{ var fr=JSON.parse(localStorage.getItem('ps_last_switch_err')||'null');
    if(fr&&fr.m&&Date.now()-(fr.at||0)<180000){ localStorage.removeItem('ps_last_switch_err');
      chip('워크스페이스 전환이 안 됐어요 — '+fr.m+(fr.c?' ['+fr.c+']':'')); return; }
    else if(fr)localStorage.removeItem('ps_last_switch_err');
  }catch(_){}
  var raw=null; try{ raw=localStorage.getItem('ps_ws_switched_v1'); }catch(_){}
  if(!raw) return;
  try{ localStorage.removeItem('ps_ws_switched_v1'); }catch(_){}
  var d=null; try{ d=JSON.parse(raw); }catch(_){}
  if(!d||!d.to) return;
  if(Date.now()-(d.at||0)>120000) return;      /* 오래된 기록은 알리지 않는다 */
  try{
    chip('‘'+d.to+'’ 자료를 보고 있어요'+(d.from?(' · ‘'+d.from+'’ 자료는 그대로 있습니다'):''));
  }catch(_){}
}
try{ if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ setTimeout(wsSwitchNotice,900); });
     else setTimeout(wsSwitchNotice,900); }catch(_){}
var MAXLEN=1500000, SCHEDULE_MAXLEN=3500000;
/* 전송 문서 한도(문자). 그림 분리 후보는 sync-size가 검사하며 실제 전송본에도 이 한도를 적용한다. */
function syncMaxLen(k){return k==='process_coach_v1'?SCHEDULE_MAXLEN:MAXLEN;}
/* 동기화 대상 = 사용자 콘텐츠. 기기별 선호(토큰 크기·힌트·라이브 작업본)는 제외.
   보관함(cs_drill_lib_v1)은 여기 없음 — ps_library 테이블에 항목 단위로 동기화(아래 syncLibrary) */
/* training_session_cur_v1(편집 중 초안)은 여기서 뺐다 — 작업 버퍼라 팀에 전파하면 서로 튕긴다.
   cs_board_live_v1은 PSSync.boardLive 전용 통로가 Supabase를 직접 읽고 쓴다. */
var KEYS=[
  'cs_vault_folders_v1','cs_vault_folder_order_v1','cs_vault_folder_tags_v1','cs_vault_folder_meta_v1',
  'process_coach_v1','cs_themes_v1','cs_team_v1',
  'cs_squad_v1','scout_tool_v1','cs_gamemodel_v1',
  'training_sessions_v1',
  'cs_psched_v1','cs_pmeet_v1','cs_pwarm_v1','cs_ptrain_v1',
  'cs_match_v1','cs_match_roster_v1','cs_meet_sit_v1','cs_team_matches_v1','cs_team_match_private_v1','cs_match_del_v1','cs_player_del_v1',
  /* 1.621 — 경기 담당 배정. 운영진만 쓴다(아래 canW). IDBK 에는 넣지 않는다 — localStorage 하나만
     쓰면 1.618 의 '저장소 짝 안 맞음'이 아예 생길 수 없다. */
  'cs_assign_v1',
  'cs_notes_v1','cs_note_papers_v1','cs_coach_img_v1',
  'cs_terms_v1','cs_perms_v1','cs_team_attrs_v1','cs_idp_daily_v1',
  /* 2.537 — 팀 공지(사용자 "공지사항도 넣어서 선수들이 확인할 수 있게").
     팀 공용 키 하나면 된다 — 선수도 팀 키를 받는다(idp.html 이 cs_team_matches_v1 을 읽는 것과 같은 길).
     개인별 공개본(cs_idp_pub_v1_*)이 아닌 이유: 공지는 **모두에게 같은 글**이라 사람 수만큼 복사할 이유가 없다. */
  'cs_team_notice_v1',
  /* 1.540 — 스카우팅 후보. 선수 명단(scout_tool_v1)과 갈라 두어야 서버에서 임원 전용으로 막을 수 있다 */
  'cs_scout_targets_v1',
  /* 1.501 — 매치데스크(분석)가 통째로 빠져 있었다: 기기에만 남아 다른 기기에서 안 보이고
     캐시가 지워지면 사라진다("매치데스크 만든 게 저장이 안 돼"). 전부 PERSONAL — 아래 참조. */
  'cs_analysis_workspaces_v1','cs_analysis_team_library_v1','cs_analysis_role_v1','cs_analysis_depth_v1'
];
/* 개인 필기장 — 키 통째 LWW라 팀에서 동시에 쓰면 한쪽이 통째로 사라진다.
   팀 워크스페이스에선 동기화하지 않고, 개인 워크스페이스에서만 기기 간 동기화한다.
   cs_coach_img_v1(지도자 이미지노트)도 같은 성격 — 화면은 팀 탭에 있지만 내용은 '내 경기 전 준비'라
   스태프끼리 섞이면 안 된다(특히 '칭찬 및 각오'). 개인 워크스페이스에선 PC↔폰 동기화가 필요하므로 KEYS 에는 넣는다. */
/* 매치데스크(analysis)는 개인 작업실 — 팀에 섞이면 안 되고(사용자 확정), 통째 LWW라 팀 동시 사용 시 한쪽이 사라진다.
   개인 워크스페이스에서만 기기 간 동기화하고, 팀 워크스페이스에선 올리지 않는다. 공개는 커뮤니티 발행으로 한다. */
var PERSONAL={'cs_notes_v1':1,'cs_note_papers_v1':1,'cs_coach_img_v1':1,'cs_team_match_private_v1':1,
  'cs_analysis_workspaces_v1':1,'cs_analysis_team_library_v1':1,'cs_analysis_role_v1':1,'cs_analysis_depth_v1':1};
/* 선수 역할에게는 서버가 아예 내려 주지 않는 키 — supabase-security-v2.sql 의 ps_can_read_key 와
   **같은 목록이어야 한다.** 1.633 까지 이 목록은 두 곳(선수 역할 정리 코드 · 화면 안내문)에 따로
   적힐 뻔했다. 표가 갈라지면 화면이 "선수도 봅니다"라고 거짓말을 하게 된다 — 아무 말도 안 하느니 못하다. */
var PLAYER_BLIND=['scout_tool_v1','cs_squad_v1','cs_meet_sit_v1','cs_match_v1','cs_match_roster_v1',
  'cs_idp_daily_v1'];   /* 3.038 — 코치가 적는 선수별 부상·재활·불참(미성년 건강 정보). 서버는 migrations/20261015_player_daily_blind 가 같은 키를 막는다(보안 점검 SEC-3) */
/* 동기화는 안 하지만 워크스페이스 전환 시엔 비워야 하는 작업 버퍼 */
var DRAFT_KEYS=['training_session_cur_v1'];
/* 2.464 — QA #18 "다른 워크스페이스의 데이터가 보인다": 작전판 라이브 문서(배치·그림·애니메이션
   장면·경기 상태)가 전환 와이프 목록 어디에도 없어 팀을 바꿔도 이전 팀 작전판이 그대로 복원됐다.
   IDB 정본(IDB_CONTENT)과 localStorage 거울(CONTENT) **양쪽에** 넣는다 — 거울만 남아도
   storage.get 의 IDB 미스 폴백(1.589 ③)이 이전 팀 판을 IDB 에 되심는다. */
var BOARD_LOCAL=['cs_board_live_v1','cs_snap_board_v1','cs_snap_match_v2',
  /* 복구 사본도 함께 — 전환 체인이 프레임을 내릴 때의 pagehide 가 이전 팀 라이브 전체를
     이 키에 동기 기록한다(board.html _boardLiveWriteNow(recovery)). 안 지우면 새 팀 부팅의
     restoreLiveBoard 가 이 사본을 채택해 IDB 정본으로 되심는다 — 아래 sleep(350) 뒤
     비우기가 정확히 이런 unload 계열 기록을 지우라고 있는 자리다. */
  'cs_board_recovery_v1'];
var LIBKEY='cs_drill_lib_v1', TOMBKEY='ps_tomb_v1';
/* 워크스페이스 전환 시 비우는 로컬 콘텐츠 — 개인 노트는 워크스페이스에 속하지 않으므로 제외(따라다닌다) */
var CONTENT=KEYS.filter(function(k){ return !PERSONAL[k]; }).concat([LIBKEY,TOMBKEY,'ps_items_idx_v1','ps_items_hold_v1']).concat(DRAFT_KEYS).concat(BOARD_LOCAL);
function isTeamWs(){ try{ var w=activeWsObj(); return !!(w&&w.kind==='team'); }catch(_){ return false; } }
var WSKEY='ps_active_ws', WLKEY='ps_ws_list';

/* ── 세션 ── */
function getSess(){ try{ var s=JSON.parse(localStorage.getItem(SKEY)||'null'); return (s&&s.at&&s.rt)?s:null; }catch(_){ return null; } }
function setSess(s){ try{ if(s)localStorage.setItem(SKEY,JSON.stringify(s)); else localStorage.removeItem(SKEY); }catch(_){}
  /* 로그인이 살아나면 '만료로 백업 멈춤' 배너 근거를 지운다 (앱 셸 expBanner) */
  if(s){ try{ localStorage.removeItem('ps_login_expired'); }catch(_){}}
  else {oauthCallbackSetIssue(null);setDataReady(false);}
  renderUI(); }
function sessionProviderKey(p){p=String(p||'').toLowerCase();return p==='google'||p==='kakao'?p:'';}
function sessionProviderLabel(p){p=sessionProviderKey(p);return p==='kakao'?'카카오':(p==='google'?'Google':'');}
function sessionUserProviders(u,fallback){
  var seen={},out=[];
  function add(p){p=sessionProviderKey(p);if(p&&!seen[p]){seen[p]=1;out.push(p);}}
  add(fallback);
  try{add(u&&u.app_metadata&&u.app_metadata.provider);}catch(_){}
  try{(u&&u.identities||[]).forEach(function(x){add(x&&x.provider);});}catch(_){}
  return out;
}
function sessionPendingProvider(clear){
  try{var p=sessionStorage.getItem('ps_oauth_provider')||'';if(clear)sessionStorage.removeItem('ps_oauth_provider');return sessionProviderKey(p);}catch(_){return '';}
}
function hj(at){ var h={'apikey':CFG.anonKey,'Content-Type':'application/json'}; if(at)h['Authorization']='Bearer '+at; return h; }
/* 2.627 — 쓰기 요청에 앱 판을 실어 보낸다(Prefer 의 모르는 토큰은 PostgREST 가 무시한다 — 실계정 탭에서 GET 200 확인). 서버 ps_kv_build_guard 가
   ps_app_policy.min_build 보다 낮은 판의 ps_kv 쓰기를 거부할 수 있다(지금은 min_build 2.000 = 아무도 안 막음, 운영자가 올릴 때 켠다). */
function psBuild(){ try{ return String(window.PS_BUILD||''); }catch(_){ return ''; } }
function prefBuild(base){ var b=psBuild(); return b?(base+',ps-build='+b):base; }
/* ── 사용 핑: 기능별 하루 1회 (day, uid, feature) — DAU/기능 사용 통계용. 콘텐츠 없음, 실패해도 무해.
   feature = 셸 탭 이름(board/design/process/idp/…) 또는 'app'(로그인 동기화 = 접속).
   보낸 기록은 계정별 ps_usage_pings:<uid>에 {feature:'YYYY-MM-DD'}로 보관한다 ── */
var PINGKEY='ps_usage_pings';
function pingMap(uid){ try{ return JSON.parse(localStorage.getItem(PINGKEY+':'+String(uid||''))||'{}')||{}; }catch(_){ return {}; } }
function usagePing(at,feature){
  try{
    var f=String(feature||'app').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,24); if(!f) return;
    var s=getSess(); if(!s) return;
    var owner=String(s.uid||''),epoch=signOutEpoch,wid=activeWs()||null;
    var d=new Date();
    var ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    if(owner&&pingMap(owner)[f]===ymd) return;
    var send=function(tok){ if(!tok) return;
      var post=function(uid){
      var live=getSess();
      if(!uid||!live||String(live.uid||'')!==String(uid)||live.at!==tok||signOutEpoch!==epoch||pingMap(uid)[f]===ymd)return;
      var h=hj(tok); h['Prefer']='resolution=ignore-duplicates,return=minimal';
      fetch(BASE+'/rest/v1/ps_usage?on_conflict=day,user_id,feature',{method:'POST',headers:h,
        body:JSON.stringify([{day:ymd,user_id:uid,feature:f,workspace_id:wid}])})
        .then(function(r){ if(r.ok||r.status===409){ try{
          var m=pingMap(uid); m[f]=ymd;
          Object.keys(m).forEach(function(k){ if(m[k]!==ymd) delete m[k]; });   /* 지난 날짜 정리 */
          localStorage.setItem(PINGKEY+':'+String(uid),JSON.stringify(m));
        }catch(_){} } })
        .catch(function(e){syncDiagnostic('usage-ping',e);});
      };
      var cur=getSess();
      if(!cur||cur.at!==tok||signOutEpoch!==epoch||(owner&&String(cur.uid||'')!==owner))return;
      if(cur&&cur.uid){post(cur.uid);return;}
      /* OAuth 직후에는 토큰이 먼저 저장되고 uid가 조금 늦게 채워질 수 있다.
         이때 핑을 버리지 않고 인증 서버에서 본인 uid를 확인한 뒤 한 번만 전송한다. */
      fetch(BASE+'/auth/v1/user',{headers:hj(tok)}).then(function(r){return r.ok?r.json():null;}).then(function(u){
        if(!u||!u.id)return;
        var latest=getSess();
        if(!latest||latest.at!==tok||signOutEpoch!==epoch||(latest.uid&&String(latest.uid)!==String(u.id)))return;
        if(!latest.uid){latest.uid=u.id;latest.email=u.email||latest.email||'';setSess(latest);}
        post(u.id);
      }).catch(function(e){syncDiagnostic('usage-user-lookup',e);});
    };
    if(at) send(at); else ensureToken().then(send).catch(function(e){syncDiagnostic('usage-token',e);});
  }catch(_){}
}

/* ── 제품 이벤트·안정성 로그
   텍스트 메모·평가 내용·작전판 데이터는 절대 보내지 않는다.
   이벤트 이름, 성공/실패, 기능, 기기, 오류 코드와 숫자/불리언 메타만 저장한다. */
/* 2.748 — 큐의 소유자·확인 ID는 기기에만 보관한다. v1에는 소유자가 없어서
   새 로그인에 귀속할 수 없으므로 자동 이관하지 않는다(제품 이벤트만, 콘텐츠 아님). */
var EVENT_QUEUE='ps_event_queue_v2', EVENT_SEEN='ps_event_seen_v1',eventSequence=0;
function eventUserKey(key){var s=getSess();return key+':'+String(s&&s.uid||'');}
function eventDevice(){
  try{
    var ua=navigator.userAgent||'';
    if(/iPhone|Android.*Mobile|Windows Phone/i.test(ua))return 'mobile';
    if(/iPad/i.test(ua)||(navigator.maxTouchPoints>1&&/Macintosh/.test(ua)))return 'tablet';
  }catch(_){}
  return 'desktop';
}
function safeEventMeta(meta){
  var out={}; if(!meta||typeof meta!=='object')return out;
  Object.keys(meta).slice(0,12).forEach(function(k){
    var v=meta[k];
    if((k==='from'||k==='to')&&typeof v==='string'&&/^\d{1,2}\.\d{3}(?:\.\d{1,3})?$/.test(v)){out[k]=v;return;}
    if(k==='update_id'&&typeof v==='string'&&/^[a-z0-9]{6,12}-[a-z0-9]{1,10}$/.test(v)){out[k]=v;return;}
    if(typeof v==='number'||typeof v==='boolean')out[String(k).slice(0,32)]=v;
    else if(typeof v==='string'&&/^(code|reason|mode|format|source|stage|name|msg|ua)$/i.test(k))out[String(k).slice(0,32)]=v.slice(0,k==='msg'?120:(k==='ua'?140:80));
  });
  return out;
}
/* 2.516 — 앱 버전을 **실제 빌드**로. 하드코딩된 '2026.07.26-v229' 는 모든 이벤트에 같은
   버전을 찍고 있었다 → 관리자 화면의 '버전' 칸이 통째로 거짓이었고, 어느 판에서 난 오류인지
   알 수 없었다. 셸(app.html)이 window.PS_BUILD 를 이미 들고 있다. */
function appVer(){ try{
  var v=window.PS_BUILD||(window.parent&&window.parent!==window&&window.parent.PS_BUILD)||'';
  v=String(v||'').trim(); return v?v.slice(0,24):'unknown';
}catch(_){ return 'unknown'; } }
/* ══ 2.516 · 핵심 행동 기록 — "무엇을" 에서 "어떻게" 로 ══════════════════════════
   지금까지 핵심 행동(a_diary·a_qgoal…)은 usagePing 으로 (날짜·유저·기능) **하루 한 줄**만
   남겼다. 그래서 관리자는 "그날 일지를 썼다"까지만 알고 **몇 번·언제·어떤 기기로**는
   원리적으로 알 수 없었다. ps_events 는 그 셋을 이미 담을 수 있는데(created_at·device·
   app_version) 핵심 행동만 보내지 않고 있었다 — 여기서 같이 보낸다.
   ⚠ 담는 것은 지금과 똑같다: 행동 이름·기능·기기·앱 버전·시각. **내용은 안 담는다.**
   ① 같은 행동 20초 안 연타·자동 저장은 한 번으로 ② 한 사람 하루 300건 상한. */
var ACT_SEEN='ps_act_seen', ACT_CAP='ps_act_cap';
/* 자동 저장으로 도는 행동(경기 준비·리뷰)은 20초로 묶으면 한 시간 편집에 180건이 된다.
   '몇 번 했나'의 뜻이 흐려지고 하루 상한만 먹는다 — 이 둘만 5분으로 묶는다. */
var ACT_GAP={a_match:300000,a_review:300000};
function actAllowed(name){
  try{
    var s=getSess();if(!s||!s.uid)return false;
    var seenKey=eventUserKey(ACT_SEEN),capKey=eventUserKey(ACT_CAP);
    var now=Date.now(), day=new Date().toISOString().slice(0,10), seen={};
    try{ seen=JSON.parse(localStorage.getItem(seenKey)||'{}')||{}; }catch(_){}
    if(seen[name]&&now-seen[name]<(ACT_GAP[name]||20000)) return false;
    seen[name]=now;
    Object.keys(seen).forEach(function(k){ if(now-seen[k]>86400000) delete seen[k]; });
    try{ localStorage.setItem(seenKey,JSON.stringify(seen)); }catch(_){}
    var cap={}; try{ cap=JSON.parse(localStorage.getItem(capKey)||'{}')||{}; }catch(_){}
    if(cap.d!==day) cap={d:day,n:0};
    if(cap.n>=300) return false;
    cap.n++; try{ localStorage.setItem(capKey,JSON.stringify(cap)); }catch(_){}
    return true;
  }catch(_){ return true; }
}
function actTrack(name,feature){
  try{
    var f=String(name||'').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,32); if(!f)return;
    usagePing(null,f);                 /* 하루 한 줄 — 그대로 둔다(관리자 홈의 '핵심 행동'이 이걸 읽는다) */
    if(!actAllowed(f))return;
    eventTrack(f,{feature:String(feature||'app'),status:'ok'});
  }catch(_){}
}
function eventQueue(){try{
  var q=JSON.parse(localStorage.getItem(EVENT_QUEUE)||'[]');
  return Array.isArray(q)?q.filter(function(x){return x&&typeof x.id==='string'&&typeof x.uid==='string'&&x.uid&&x.row&&typeof x.row.event_name==='string';}):[];
}catch(_){return [];}}
var evMem=[],evOnce={};   /* 3.126 — 작은 저장소가 차 못 적은 줄은 메모리에서 이름마다 한 번 보낸다(storage_full) */
function setEventQueue(q){try{localStorage.setItem(EVENT_QUEUE,JSON.stringify((q||[]).slice(-50)));return 1;}catch(_){}}
function eventId(){
  try{if(window.crypto&&typeof window.crypto.randomUUID==='function')return window.crypto.randomUUID();}catch(_){}
  return Date.now().toString(36)+'-'+(++eventSequence).toString(36)+'-'+Math.random().toString(36).slice(2);
}
function eventTrack(name,opts){
  try{
    opts=opts||{};
    var ev=String(name||'').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,48); if(!ev)return;
    var s=getSess(); if(!s||!s.uid)return;
    var status=String(opts.status||'ok').toLowerCase().replace(/[^a-z]/g,'').slice(0,12)||'ok';
    var code=String(opts.error_code||'').replace(/[^a-zA-Z0-9_.:-]/g,'').slice(0,80);
    /* 같은 오류가 반복 폭주해도 5분에 한 번만 기록. 3.036 — opts.always 는 비껴간다(boot_after_crash: 부팅마다 한 줄이 곧 기록 — 호출부가 탭마다 시간당 40건으로 막는다) */
    if(status==='error'&&opts.always!==true){
      var seenKey=eventUserKey(EVENT_SEEN),sk=ev+'|'+code, seen={};try{seen=JSON.parse(localStorage.getItem(seenKey)||'{}')||{};}catch(_){}
      if(seen[sk]&&Date.now()-seen[sk]<300000)return;
      seen[sk]=Date.now();Object.keys(seen).forEach(function(k){if(Date.now()-seen[k]>86400000)delete seen[k];});
      try{localStorage.setItem(seenKey,JSON.stringify(seen));}catch(_){}
    }
    /* 2.599 — 저장 이벤트(content_saved 등)는 저장마다 한 줄이었다(실측: 이벤트 행의 96%).
       사용 흔적은 «이름별 10분에 한 번» 이면 충분하다 — 오류 이벤트의 5분 억제와 같은 표. */
    if(status==='ok'&&/_saved$/.test(ev)){
      var seenKey2=eventUserKey(EVENT_SEEN),sk2='ok|'+ev, seen2={};try{seen2=JSON.parse(localStorage.getItem(seenKey2)||'{}')||{};}catch(_){}
      if(seen2[sk2]&&Date.now()-seen2[sk2]<600000)return;
      seen2[sk2]=Date.now();try{localStorage.setItem(seenKey2,JSON.stringify(seen2));}catch(_){}
    }
    var w=activeWsObj()||{};
    var row={event_name:ev,status:status,feature:String(opts.feature||'app').slice(0,32),
      workspace_id:w.id||null,device:eventDevice(),app_version:appVer(),
      error_code:code||null,meta:safeEventMeta(opts.meta),created_at:new Date().toISOString()};
    var q=eventQueue(),it={id:eventId(),uid:String(s.uid),row:row};q.push(it);if(!setEventQueue(q)&&!evOnce[ev+code]){evOnce[ev+code]=1;evMem.push(it);}flushEvents();
  }catch(_){}
}
var eventFlushing=false;
function flushEvents(){
  if(eventFlushing||!navigator.onLine)return;
  var s=getSess();if(!s||!s.uid)return;
  var uid=String(s.uid),epoch=signOutEpoch;
  var batch=evMem.splice(0).concat(eventQueue()).filter(function(x){return x.uid===uid;}).slice(0,20);if(!batch.length)return;
  eventFlushing=true;
  return Promise.resolve().then(function(){return ensureToken();}).then(function(at){
    var cur=getSess();
    if(!at||!cur||String(cur.uid||'')!==uid||cur.at!==at||signOutEpoch!==epoch)throw new Error('event owner changed');
    return fetch(BASE+'/rest/v1/ps_events',{method:'POST',headers:hj(at),body:JSON.stringify(batch.map(function(x){return x.row;}))})
      .then(function(r){
        if(!r.ok)throw new Error('event '+r.status);
        /* 요청 중 추가·상한 정리·다른 계정 기록이 있어도 실제 보낸 ID만 확인한다. */
        var sent=Object.create(null);batch.forEach(function(x){sent[x.id]=true;});
        setEventQueue(eventQueue().filter(function(x){return x.uid!==uid||!sent[x.id];}));
      });
  }).then(function(){eventFlushing=false;var cur=getSess();if(cur&&eventQueue().some(function(x){return x.uid===String(cur.uid||'');}))setTimeout(flushEvents,250);})
    .catch(function(){
      eventFlushing=false;
      /* 이전 로그인 요청을 기다리며 쌓인 새 계정의 첫 이벤트는 따로 재개한다.
         같은 소유자의 네트워크 실패에는 즉시 반복 재시도를 만들지 않는다. */
      var cur=getSess();if(cur&&(String(cur.uid||'')!==uid||signOutEpoch!==epoch)&&eventQueue().some(function(x){return x.uid===String(cur.uid||'');}))setTimeout(flushEvents,250);
    });
}

/* ── 워크스페이스 상태 ── */
function wsList(){ try{ return JSON.parse(localStorage.getItem(WLKEY)||'[]')||[]; }catch(_){ return []; } }
function setWsList(l){ try{ localStorage.setItem(WLKEY,JSON.stringify(l||[])); }catch(_){} }
function activeWs(){ try{ return localStorage.getItem(WSKEY)||''; }catch(_){ return ''; } }
function setActiveWs(id){
  try{
    if(id)localStorage.setItem(WSKEY,id);else localStorage.removeItem(WSKEY);
    return (localStorage.getItem(WSKEY)||'')===(id||'');
  }catch(e){syncDiagnostic('workspace-id-write',e);return false;}
}
function activeWsObj(){ var id=activeWs(); return wsList().filter(function(w){return w.id===id;})[0]||null; }

/* ── 로컬 자료 잠금 ──
   로그아웃은 서버 삭제가 아니다. 그러나 남아 있는 IndexedDB를 다음 사람이 보거나
   자기 공간으로 올리는 것도 안 된다. uid+workspace 소유자가 확인된 뒤에만 연다. */
function cacheOwner(){
  try{ var o=JSON.parse(localStorage.getItem(OWNERKEY)||'null'); return o&&o.uid&&o.wid?o:null; }catch(_){ return null; }
}
function setCacheOwner(uid,wid){
  if(!uid||!wid)return false;
  try{
    /* nonce는 같은 ms의 재확인도 새 소유권 세대로 만든다. 다른 탭의 진행 중 sync가
       wid가 우연히 다시 같아진 ABA 전환을 현재 회차로 오인하지 않게 한다. */
    var raw=JSON.stringify({v:1,uid:String(uid),wid:String(wid),at:Date.now(),nonce:Math.random().toString(36).slice(2)});
    localStorage.setItem(OWNERKEY,raw);
    var o=cacheOwner();return !!(o&&o.uid===String(uid)&&o.wid===String(wid));
  }catch(e){syncDiagnostic('cache-owner-write',e);return false;}
}
function renderDataLock(unlocked){
  try{
    if(!document.body)return;
    document.body.classList.toggle('ps-data-locked',!unlocked);
    var teamNav=document.getElementById('teamNav');
    if(teamNav){teamNav.style.visibility=unlocked?'':'hidden';teamNav.setAttribute('aria-hidden',unlocked?'false':'true');}
    var host=document.querySelector('.frames'),ov=document.getElementById('psDataLock');
    if(unlocked){if(ov)ov.remove();return;}
    if(!host||ov)return;
    ov=document.createElement('div');ov.id='psDataLock';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');
    ov.style.cssText='position:absolute;inset:0;z-index:99997;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--bg,#f5f6f8);color:var(--txt,#16181c);font-family:inherit;';
    /* 2.254 — 세션이 있는데 잠겨 있으면(자료 준비 실패) '로그인이 필요합니다'는 거짓말이었다(실제 제보: 카카오 로그인 뒤에도 이 화면).
       실패 원인 한 줄(ps_last_unlock_err) + 다시 시도를 보여 준다. */
    var _sInfo=getSess(), _lastErr=''; try{ _lastErr=localStorage.getItem('ps_last_unlock_err')||''; }catch(_){}
    if(oauthCallbackIssue){
      ov.style.setProperty('display','flex','important'); // 게스트 보드의 일반 로그인 숨김 규칙보다 OAuth 실패·탈출 안내를 우선한다.
      ov.innerHTML='<div style="width:min(420px,100%);text-align:center;background:var(--bar,#fff);border:1px solid var(--line,#e2e4e8);border-radius:18px;padding:28px 22px"><div style="font-size:20px;font-weight:850;margin-bottom:8px">로그인을 완료하지 못했어요</div><div style="font-size:13px;line-height:1.6;margin-bottom:16px">'+esc(oauthCallbackIssue.message)+'<br>이 기기의 작업 자료는 그대로 있습니다.</div><div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap"><button type="button" data-ps-login="google">Google로 다시 로그인</button><button type="button" data-ps-login="kakao">카카오로 다시 로그인</button>'+(_sInfo&&_sInfo.uid?'<button type="button" data-ps-previous>기존 계정으로 계속</button>':'')+(_sInfo?'<button type="button" data-ps-relogout>로그아웃</button>':'')+'</div></div>';
      ov.querySelectorAll('[data-ps-login]').forEach(function(b){b.onclick=function(){signIn(b.getAttribute('data-ps-login'));};});
      ov.querySelectorAll('button').forEach(function(b){b.style.cssText='min-height:44px;border:1px solid var(--line,#d8dbe1);background:#fff;color:#202124;border-radius:10px;padding:10px 15px;font:800 13px inherit;cursor:pointer;';});
      var previous=ov.querySelector('[data-ps-previous]');if(previous)previous.onclick=function(){oauthCallbackContinue();};
      var logout=ov.querySelector('[data-ps-relogout]');if(logout)logout.onclick=function(){signOut();};
      host.appendChild(ov);return;
    }
    if(_sInfo){
      ov.innerHTML='<div style="width:min(420px,100%);text-align:center;background:var(--bar,#fff);border:1px solid var(--line,#e2e4e8);border-radius:18px;padding:28px 22px;box-shadow:0 18px 48px rgba(20,24,32,.12)"><div style="font-size:20px;font-weight:850;margin-bottom:8px">자료를 불러오지 못했어요</div><div style="font-size:13px;line-height:1.6;color:var(--dim,#6f7580);margin-bottom:8px">'+(_sInfo.email?('<b>'+String(_sInfo.email).replace(/[<>&]/g,'')+'</b> 로 로그인은 됐어요.<br>'):'')+'서버에서 워크스페이스를 불러오는 중 문제가 있었습니다.</div>'+(_lastErr?'<div style="font-size:11px;line-height:1.5;color:#a05b57;background:#fdf3f3;border-radius:8px;padding:7px 10px;margin-bottom:14px;word-break:break-all">'+String(_lastErr).replace(/[<>&]/g,'')+'</div>':'<div style="margin-bottom:10px"></div>')+'<div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap"><button type="button" data-ps-retry style="border:0;background:var(--blue,var(--ps-navy,#14213D));color:#fff;border-radius:10px;padding:10px 18px;font:800 13px inherit;cursor:pointer">다시 시도</button><button type="button" data-ps-relogout style="border:1px solid var(--line,#d8dbe1);background:#fff;color:#202124;border-radius:10px;padding:10px 15px;font:800 13px inherit;cursor:pointer">로그아웃</button></div></div>';
      var rb=ov.querySelector('[data-ps-retry]'); if(rb)rb.onclick=function(){ rb.disabled=true; rb.textContent='불러오는 중…'; setDataReady(false);
        loadWorkspaces().then(function(){ return syncNow('unlock-retry'); }).catch(function(e){ try{ localStorage.setItem('ps_last_unlock_err',String(e&&e.message||e).slice(0,200)); }catch(_){} try{ var o2=document.getElementById('psDataLock'); if(o2)o2.remove(); }catch(_){} renderDataLock(dataUnlocked()); }); };
      var lb=ov.querySelector('[data-ps-relogout]'); if(lb)lb.onclick=function(){ signOut(); try{ var o3=document.getElementById('psDataLock'); if(o3)o3.remove(); }catch(_){} renderDataLock(dataUnlocked()); };
    } else {
      ov.innerHTML='<div style="width:min(420px,100%);text-align:center;background:var(--bar,#fff);border:1px solid var(--line,#e2e4e8);border-radius:18px;padding:28px 22px;box-shadow:0 18px 48px rgba(20,24,32,.12)"><div style="font-size:20px;font-weight:850;margin-bottom:8px">로그인이 필요합니다</div><div style="font-size:13px;line-height:1.6;color:var(--dim,#6f7580);margin-bottom:18px">로그아웃한 기기에서는 자료를 표시하지 않습니다.<br>같은 계정으로 로그인하면 기존 자료가 다시 열립니다.</div>'+(_lastErr?'<div style="font-size:11px;line-height:1.5;color:#a05b57;background:#fdf3f3;border-radius:8px;padding:7px 10px;margin-bottom:14px;word-break:break-all">'+String(_lastErr).replace(/[<>&]/g,'')+'</div>':'')+'<div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap"><button type="button" data-ps-login="kakao" style="border:1px solid #e2c532;background:#fee500;color:#191919;border-radius:10px;padding:10px 15px;font:800 13px inherit;cursor:pointer">카카오로 계속</button><button type="button" data-ps-login="google" style="border:1px solid var(--line,#d8dbe1);background:#fff;color:#202124;border-radius:10px;padding:10px 15px;font:800 13px inherit;cursor:pointer">Google로 계속</button></div></div>';
      ov.querySelectorAll('[data-ps-login]').forEach(function(b){b.onclick=function(){signIn(b.getAttribute('data-ps-login'));};});
    }
    host.appendChild(ov);
  }catch(e){syncDiagnostic('data-lock-ui',e);}
}
function broadcastAuthState(unlocked){
  var detail={unlocked:!!unlocked};
  try{window.dispatchEvent(new CustomEvent('ps-auth-state',{detail:detail}));}catch(_){}
  try{document.querySelectorAll('iframe').forEach(function(f){try{if(f.contentWindow)f.contentWindow.postMessage({source:'process-studio',type:'ps-auth-state',unlocked:!!unlocked},'*');}catch(_){}});}catch(_){}
}
function dataUnlocked(){
  var s=getSess(),o=cacheOwner(),wid=activeWs();
  if(typeof oauthCallbackIssue!=='undefined'&&oauthCallbackIssue)return false;
  /* ══ 2.418 · 세션이 없으면 **잠근다**(사용자 "로그아웃하면 그냥 안보이게 해줘 로그인 유도해줘") ══
     ⚠ 1.831 의 '게스트 개방'(세션도·이전 계정 흔적도·워크스페이스도 없는 새 기기는 안 잠근다)을 걷어냈다.
        그 길로 들어오면 **앱 전체가 빈 채로 멀쩡히 열려** — 이름 없음 · 아직 비어 있어요 · 0/24항목 —
        처음 온 사람은 그것을 **고장으로 읽고**, 정작 로그인 안내(`#psDataLock`)는 영영 보지 못했다.
     ⚠ 잠금 화면은 이미 있다: 세션이 없으면 '로그인이 필요합니다' + 카카오·Google 버튼.
        만들 것이 없었고 **닿지 못하게 막고 있던 예외를 닫은 것**이다.
     ⚠ 세션이 **있는데** 잠긴 경우(자료 준비 실패)는 2.254 가 만든 그대로 — '불러오지 못했어요' + 다시 시도. */
  if(!s) return false;
  return !!(dataReady&&s.uid&&o&&o.uid===String(s.uid)&&o.wid===String(wid));
}
function setDataReady(on,uid,wid,readOnlyMarkers){
  if(typeof oauthCallbackIssue!=='undefined'&&oauthCallbackIssue)on=false;
  /* 다른 탭이 팀 전환 guard를 잡은 채 새 창이 부팅하면 storage 이벤트의
     과거를 받지 못한다. 준비 완료를 표시하기 직전에도 현재 guard를 다시 보고,
     이 탭이 소유한 guard가 아니면 예전 workspace 화면을 열지 않는다. */
  if(on&&(externalSwitchFrozen||freezeForPendingExternalSwitch()))on=false;
  if(on){
    var s=getSess();uid=String(uid||(s&&s.uid)||'');wid=String(wid||activeWs()||'');
    if(!s||!uid||String(s.uid)!==uid||!wid)on=false;
    else if(readOnlyMarkers){
      var ro=cacheOwner();
      if(String(activeWs()||'')!==wid||!ro||String(ro.uid||'')!==uid||String(ro.wid||'')!==wid)on=false;
    }else if(!setCacheOwner(uid,wid))on=false;
  }
  if(on){ try{ localStorage.removeItem('ps_last_unlock_err'); }catch(_){} }   /* 2.254 — 풀리면 실패 기록 정리 */
  dataReady=!!on;
  /* iframe은 탭마다 따로 살아 있지만 active workspace는 origin 전체에 공유된다.
     이 탭이 실제로 연 uid/wid를 고정해 두어, 다른 탭이 팀을 바꾼 뒤 옛 iframe이
     늦게 보낸 storage 이벤트를 새 팀 입력으로 오인하지 않는다. */
  if(on){tabReadyUid=uid;tabReadyWid=wid;}else{tabReadyUid='';tabReadyWid='';}
  renderDataLock(dataUnlocked());
  broadcastAuthState(dataUnlocked());
  return dataUnlocked();
}
function dataLockError(){var e=new Error('로그인한 계정의 자료가 확인되지 않았습니다');e.name='PSDataLockedError';e.psDataLocked=true;return e;}
/* 사용자 조회는 요청한 세션에만 적용한다. 늦은 OAuth /user 응답이
   다른 로그인 토큰에 이전 계정의 uid·이메일을 붙이면 캐시 소유자까지 뒤섞인다. */
function sessionIdentitySnapshot(s){
  return s&&s.at&&s.rt?{at:s.at,rt:s.rt,uid:String(s.uid||''),epoch:signOutEpoch}:null;
}
function sessionIdentityCurrent(snapshot){
  var s=getSess();
  return snapshot&&s&&snapshot.epoch===signOutEpoch&&s.at===snapshot.at&&s.rt===snapshot.rt&&
    (!snapshot.uid||String(s.uid||'')===snapshot.uid)?s:null;
}
function sessionIdentityCommit(snapshot,u,email){
  var latest=sessionIdentityCurrent(snapshot);
  if(!latest||!u||typeof u.id!=='string'||!u.id||
     (latest.uid&&String(latest.uid)!==u.id))throw dataLockError();
  var providers=sessionUserProviders(u,latest.provider||sessionPendingProvider(true));
  var next=Object.assign({},latest,{uid:u.id,email:email||latest.email||''});
  if(providers.length){next.provider=providers[0];next.providers=providers;}
  setSess(next);
  var saved=sessionIdentityCurrent(snapshot);
  if(!saved||String(saved.uid||'')!==u.id)throw dataLockError();
  return saved;
}
/* storage 이벤트는 현재 값이 아니라 실제 바뀐 두 세션으로 판정한다.
   A→B→A가 큐에 쌓여도 이전 로그인에서 시작한 작업을 무효화하고,
   같은 uid의 평범한 토큰 갱신은 계속 허용한다. */
function sessionStorageOwnerChanged(e){
  if(!e||e.oldValue===e.newValue)return false;
  var before=null,after=null;
  try{before=JSON.parse(e.oldValue||'null');after=JSON.parse(e.newValue||'null');}catch(_){return true;}
  if(!before||!after)return true;
  return String(before.uid||'')!==String(after.uid||'')||(!before.uid&&before.rt!==after.rt);
}
function ensureSessionIdentity(){
  var s=getSess();if(!s)return Promise.reject(dataLockError());
  if(s.uid)return Promise.resolve(s);
  var epoch=signOutEpoch,request=null;
  return ensureToken().then(function(at){
    var latest=getSess();
    if(epoch!==signOutEpoch||!at||!latest||latest.at!==at)throw dataLockError();
    /* ensureToken의 정상 갱신은 허용하고, 조회를 시작한 뒤의 세션 변경은 막는다. */
    request=sessionIdentitySnapshot(latest);if(!request)throw dataLockError();
    return fetch(BASE+'/auth/v1/user',{headers:hj(at)}).then(function(r){if(!r.ok)throw new Error('user '+r.status);return r.json();});
  }).then(function(u){
    return sessionIdentityCommit(request,u,u&&u.email);
  });
}
function sensitiveLocalKey(k){
  if(!k)return false;
  if(k.indexOf('cs_')===0||k.indexOf('scout_')===0||k.indexOf('training_')===0||k.indexOf('process_')===0||k.indexOf('sq:')===0)return true;
  return k===WSKEY||k===WLKEY||k===MKEY||k===OWNERKEY||k==='ps_sync_outbox_v1'||k==='ps_sync_pending_summary_v1'||k==='ps_sync_skipped'
    ||k==='ps_sync_conflicts_v1'||k==='ps_sync_conf_seen'||k==='ps_hold_list_v1'||k==='ps_rescue_list_v1'||k==='ps_tomb_v1'||k==='ps_personal_review_v1'
    ||k==='ps_roster_keep_v1'||k.indexOf('ps_roster_keep_v2:')===0||k.indexOf('ps_roster_pending_v1:')===0
    ||k.indexOf('ps_vault_pin_local:')===0||k==='ps_display_name'||k==='ps_kv_who_v1'||k==='ps_member_names_v1'||k==='ps_perms_missing'
    ||/^(?:ps_(?:auto_snap_|rescue_|ws_stash_|sync_conflict_|sync_base_|push_ok_|section_preimport_|section_import_ok_|schedule_recovery_|items_))/.test(k);
}
function accountContentProbe(k){
  return KEYS.indexOf(k)>=0||CONTENT.indexOf(k)>=0||k===LIBKEY||k===TOMBKEY||k.indexOf('sq:')===0
    ||k==='ps_roster_keep_v1'||k.indexOf('ps_roster_keep_v2:')===0||k.indexOf('ps_roster_pending_v1:')===0
    ||k.indexOf('cs_idp_v1_')===0||k.indexOf('cs_idp_pub_v1_')===0
    ||/^(?:cs_(?:board|snap|editor|vault_edit|drill_form|note_forms|note_myforms|matchnotes)|ps_(?:auto_snap_|rescue_|ws_stash_))/.test(k);
}
function removeLocalVerified(keys,current){
  keys.forEach(function(k){if(current)current();localStorage.removeItem(k);if(localStorage.getItem(k)!=null)throw new Error(k+' local wipe verify failed');});
}
function idbSensitiveKeys(workspaceOnly){
  if(!window.storage||!window.storage.keys)return Promise.resolve([]);
  return Promise.resolve(window.storage.keys()).then(function(keys){
    if(!Array.isArray(keys))throw new Error('IndexedDB 키 목록을 확인할 수 없습니다');
    return keys.filter(function(k){
      if(workspaceOnly)return IDB_CONTENT.indexOf(k)>=0||k.indexOf('sq:')===0||k.indexOf('cs_ls_left_v1:')===0||isIdpPubKey(k);   /* 3.124 — storage.js optimize 가 옮겨 둔 옛 사본 */
      return sensitiveLocalKey(k)||IDB_CONTENT.indexOf(k)>=0||Object.prototype.hasOwnProperty.call(IDBK,k);
    });
  });
}
function wipeWorkspaceCache(uid,current){
  current();
  setDataReady(false);
  try{syncBaseCacheClear();}catch(_){}
  var local=[];try{CONTENT.concat([MKEY,'ps_sync_outbox_v1','ps_sync_pending_summary_v1']).forEach(function(k){if(local.indexOf(k)<0)local.push(k);});
    for(var i=localStorage.length-1;i>=0;i--){var k=localStorage.key(i);if(k&&k.indexOf('cs_idp_v1_')===0&&k!=='cs_idp_v1_'+uid&&k!=='cs_idp_v1_local')local.push(k);}
    workspacePubLocalKeys().forEach(function(k){if(local.indexOf(k)<0)local.push(k);});
  }catch(e){return Promise.reject(e);}
  return idbSensitiveKeys(true).then(function(keys){
    current();removeLocalVerified(local,current);
    return Promise.all(keys.map(function(k){current();return window.storage.del(k,current);}));
  }).then(function(){current();return verifyWorkspacePubCleared();}).then(function(){current();return true;});
}
function wipeAccountCache(current){
  current();
  setDataReady(false);
  try{syncBaseCacheClear();}catch(_){}
  var local=[];
  try{for(var i=localStorage.length-1;i>=0;i--){var k=localStorage.key(i);if(sensitiveLocalKey(k))local.push(k);}}catch(e){return Promise.reject(e);}
  return idbSensitiveKeys(false).then(function(keys){
    current();removeLocalVerified(local,current);
    return Promise.all(keys.map(function(k){current();return window.storage.del(k,current);}));
  }).then(function(){current();return verifyWorkspacePubCleared();}).then(function(){current();return window.PSAccountHygiene?PSAccountHygiene.sweep(current):1;}).then(function(){current();return true;});
}
function legacyCacheInfo(){
  var info={has:false,uid:'',teamish:false},uids={};
  try{
    for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(accountContentProbe(k)){var v=localStorage.getItem(k);if(v!=null&&v!==''&&v!=='[]'&&v!=='{}'&&v!=='null')info.has=true;}}
    var fm=JSON.parse(localStorage.getItem('cs_vault_folder_meta_v1')||'{}')||{};Object.keys(fm).forEach(function(k){if(fm[k]&&fm[k].shared)info.teamish=true;});
  }catch(_){}
  var p=Promise.resolve(null);
  if(window.storage&&window.storage.keys){
    p=Promise.resolve(window.storage.keys()).then(function(keys){
      var hit=(keys||[]).filter(accountContentProbe);if(hit.length)info.has=true;
      return window.storage.get(LIBKEY).then(function(r){return r?r.value:null;});
    });
  }else{try{p=Promise.resolve(localStorage.getItem(LIBKEY));}catch(_){}}
  return p.catch(function(){return null;}).then(function(raw){
    try{var lib=JSON.parse(raw||'[]');if(Array.isArray(lib))lib.forEach(function(it){
      if(!it)return;if(it._teamOwner||it._teamSource==='team'||it._teamSharedAt)info.teamish=true;
      if(it.createdBy&&!it._teamOwner&&it._teamSource!=='team')uids[String(it.createdBy)]=1;
    });}catch(_){}
    var a=Object.keys(uids);if(a.length===1)info.uid=a[0];return info;
  });
}
function defaultWorkspace(rows){return (rows.filter(function(w){return w.kind==='personal';})[0]||rows[0]||{}).id||'';}
/* 1.847 — 네이티브 confirm/prompt 는 설치형 PWA 에서 막힌다. 앱 셸의 psConfirm/psPrompt(app.html) 가 있으면 그걸 쓰고,
   없으면(단독 로드) 네이티브로 — 둘 다 Promise 로 감싸 호출부 흐름을 하나로 둔다. */
function askConfirm(msg){return new Promise(function(res){try{if(window.psConfirm){window.psConfirm(msg,function(){res(true);},function(){res(false);});return;}}catch(_){}var r=false;try{r=window.confirm(msg);}catch(_){}res(r);});}
function askPrompt(msg,def){return new Promise(function(res){try{if(window.psPrompt){window.psPrompt(msg,def,function(v){res(v);},function(){res(null);});return;}}catch(_){}var r=null;try{r=window.prompt(msg,def);}catch(_){}res(r);});}
/* 3.038 — 단추에 할 일을 적는 선택창(app.html psChoice). buttons=[{label,primary,danger,value}] → Promise<value | null(닫음)>.
   셸 밖(단독 로드)엔 psChoice 가 없다 — null 로 답해 호출부가 되돌릴 수 있는 쪽을 고르게 한다. 네이티브 confirm 으로 흉내 내지 않는다(취소=삭제가 되던 길). */
function askChoice(msg,buttons){return new Promise(function(res){try{if(window.psChoice){window.psChoice(msg,buttons,function(v){res(v==null?null:v);});return;}}catch(_){}res(null);});}
function legacyWorkspace(rows,info){   /* → Promise<workspaceId> */
  var personal=defaultWorkspace(rows),teams=rows.filter(function(w){return w.kind==='team';});
  if(!teams.length)return Promise.resolve(personal);
  if(info&&info.teamish&&teams.length===1)return Promise.resolve(teams[0].id);
  try{
    if(teams.length===1)return askConfirm('이 기기에 남은 기존 자료를 ‘'+(teams[0].name||'팀')+'’ 팀에 연결할까요?\n\n취소하면 ‘내 작업’에서 시작합니다.').then(function(ok){return ok?teams[0].id:personal;});
    var msg='이 기기에 남은 기존 자료를 연결할 팀 번호를 입력하세요.\n'
      +teams.map(function(w,i){return (i+1)+') '+(w.name||'팀');}).join('\n')+'\n\n취소하면 ‘내 작업’에서 시작합니다.';
    return askPrompt(msg,'1').then(function(v){var n=parseInt(v,10);return n>0&&n<=teams.length?teams[n-1].id:personal;});
  }catch(_){return Promise.resolve(personal);}
}
function prepareCacheForSession(s,rows,prepareSwitchEpoch,prepareAuthEpoch){
  rows=Array.isArray(rows)?rows:[];if(!s||!s.uid||!rows.length)throw dataLockError();
  var uid=String(s.uid),own=cacheOwner(),cur=activeWs();
  function prepareCurrent(){
    var live=getSess();
    if(!live||String(live.uid||'')!==uid||signOutEpoch!==prepareAuthEpoch)throw dataLockError();
    if(externalSwitchFrozen||String(prepareSwitchEpoch||'')!==workspaceSwitchEpochRaw()||freezeForPendingExternalSwitch())throw dataLockError();
    return true;
  }
  prepareCurrent();setDataReady(false);
  function valid(wid){return !!wid&&rows.some(function(w){return String(w.id)===String(wid);});}
  function finish(wid){
    prepareCurrent();
    wid=String(wid||defaultWorkspace(rows));if(!valid(wid))throw dataLockError();
    /* 공유 workspace/owner marker는 다른 탭의 전환과 같은 Web Lock 안에서
       쓴다. Lock API가 없는 브라우저에서도 영속 epoch를 각 쓰기 사이에
       다시 보아 이미 시작된 전환의 marker를 예전 bootstrap이 되감지 않게 한다. */
    setWsList(rows);prepareCurrent();
    if(!setActiveWs(wid))throw dataLockError();prepareCurrent();
    if(!setCacheOwner(uid,wid))throw dataLockError();prepareCurrent();
    if(!setDataReady(true,uid,wid))throw dataLockError();renderUI();return rows;
  }
  function finishExisting(wid){
    prepareCurrent();wid=String(wid||'');
    var latestOwn=cacheOwner();
    /* 일반 부팅은 이미 일치한 marker를 다시 쓸 이유가 없다. read-only로
       재확인하면 Web Locks API가 없는 브라우저에서도 느린 bootstrap이
       이미 끝난 다른 탭의 workspace/owner를 예전 값으로 되감을 수 없다. */
    if(!valid(wid)||String(activeWs()||'')!==wid||!latestOwn||String(latestOwn.uid||'')!==uid||String(latestOwn.wid||'')!==wid)throw dataLockError();
    setWsList(rows);prepareCurrent();
    if(!setDataReady(true,uid,wid,true))throw dataLockError();renderUI();return rows;
  }
  if(own&&String(own.uid)===uid&&valid(own.wid)){
    if(String(cur||'')!==String(own.wid||''))throw dataLockError();
    return Promise.resolve(finishExisting(own.wid));
  }
  if(own&&String(own.uid)===uid){
    /* 2.255 — 방금 전환했던 공간이 서버 목록에 없으면 조용히 개인으로 돌아가던 것("팀 전환이 안 돼요"의 무음 경로): 원인 기록 */
    recSwitchFail('이 계정의 서버 목록에 그 워크스페이스가 없어요 — 다른 로그인으로 만든 팀이면: 계정 팝업의 \'로그인 방법 연결\'로 합치거나, 그 계정으로 초대 코드를 만들어 합류하세요','ws-not-in-bootstrap');
    var old=own.wid||cur,save=old?stashSnapshot(old).catch(function(e){syncDiagnostic('orphan-owner-stash',e);}):Promise.resolve();
    return save.then(function(){prepareCurrent();return wipeWorkspaceCache(uid,prepareCurrent);}).then(function(){return finish(defaultWorkspace(rows));});
  }
  if(own&&String(own.uid)!==uid)return wipeAccountCache(prepareCurrent).then(function(){return finish(defaultWorkspace(rows));});
  if(valid(cur))return Promise.resolve(finish(cur)); /* 이미 로그인한 구버전을 올린 1회성 마이그레이션 */
  return legacyCacheInfo().then(function(info){
    prepareCurrent();
    if(!info.has)return finish(defaultWorkspace(rows));
    if(info.uid&&info.uid!==uid)return wipeAccountCache(prepareCurrent).then(function(){return finish(defaultWorkspace(rows));});
    if(!info.uid){
      /* 3.038 — 전엔 «확인/취소» 창이었고 «취소»(바깥 탭·Esc 도 취소)가 기기 자료를 지웠다(피드백 CP-1). 아래 legacyCacheAsk: 단추에 할 일을 적고,
         창을 닫으면 아무것도 지우지 않으며, 지우기는 한 번 더 확인한다 — 그 확인의 «취소»는 연결 쪽이다. */
      return legacyCacheAsk().then(function(mine){
        prepareCurrent();
        if(!mine)return wipeAccountCache(prepareCurrent).then(function(){return finish(defaultWorkspace(rows));});
        return legacyWorkspace(rows,info).then(finish);
      });
    }
    return legacyWorkspace(rows,info).then(finish);
  });
}
/* 3.038 — 로그아웃 전 자료 묻기(위 prepareCacheForSession) → Promise<boolean mine>.
   · «이 계정에 연결» = 되돌릴 수 있는 쪽(기본) · «기기 자료 지우고 서버 자료만 받기» = 빨강, 한 번 더 확인
   · 닫기(Esc·바깥 탭 → null)는 지우지 않는다: 세 번까지 다시 묻고 그래도 닫으면 연결 쪽.
   · 2차 확인은 psConfirm 이라 바깥 탭·Esc 가 «취소»인데, 여기선 «취소» = 연결이므로 잘못 탭해도 지워지지 않는다. */
function legacyCacheAsk(){
  var msg='이 기기에 로그아웃 전에 저장된 자료가 남아 있어요.\n지금 로그인한 계정의 자료인가요?';
  var buttons=[{label:'이 계정에 연결',primary:true,value:'keep'},{label:'기기 자료 지우고 서버 자료만 받기',danger:true,value:'wipe'}];
  function ask(left){
    return askChoice(msg,buttons).then(function(v){
      if(v==='keep')return true;
      if(v==='wipe')return askConfirm('이 기기에 남은 자료를 지우고 서버 자료만 받을까요?\n지운 자료는 되돌릴 수 없어요.\n\n확인: 지우기\n취소: 이 계정에 연결').then(function(sure){return !sure;});
      return left>0?ask(left-1):true;
    });
  }
  return ask(3);
}
/* RPC 호출(PostgREST) */
function rpcContext(accountOnly){
  var s=getSess(),owner={uid:String(s&&s.uid||''),epoch:signOutEpoch,accountOnly:!!accountOnly};
  if(!accountOnly){owner.wid=String(activeWs()||'');owner.seal=String(localStorage.getItem(OWNERKEY)||'');
    owner.switchEpoch=workspaceSwitchEpochRaw();owner.switchSeal=workspaceSwitchGuardRaw();}
  return owner;
}
function rpcCurrent(owner){
  var s=getSess();
  if(!owner||!owner.uid||!s||String(s.uid||'')!==owner.uid||signOutEpoch!==owner.epoch||
     (!owner.accountOnly&&(String(activeWs()||'')!==owner.wid||String(localStorage.getItem(OWNERKEY)||'')!==owner.seal||
       workspaceSwitchEpochRaw()!==owner.switchEpoch||workspaceSwitchGuardRaw()!==owner.switchSeal)))throw dataLockError();
  return true;
}
function rpc(name,body,current){
  /* 호출 시점의 의도는 그 계정에만 속한다. 토큰 갱신은 허용하되, 대기 중
     계정/팀 전환 뒤 새 토큰으로 옛 요청을 보내거나 옛 응답을 전달하지 않는다.
     별도 guard를 준 부팅·복구는 자신이 허용하는 workspace 전이를 검사한다. */
  var owner=rpcContext(!!current);
  function requestCurrent(){rpcCurrent(owner);if(current)current();}
  /* 이 창에서 시작한 공유 IDB 저장(기준선 정렬·복구 등)이 끝난 뒤 읽는다. */
  var storageReady=(window.PSStorage&&PSStorage.sharedReady)?PSStorage.sharedReady():Promise.resolve(true);
  return Promise.resolve(storageReady).catch(function(e){syncDiagnostic('shared-write-barrier',e);throw e;}).then(function(){requestCurrent();return ensureToken();}).then(function(at){
    requestCurrent();
    if(!at) throw new Error('no token');
    return fetch(BASE+'/rest/v1/rpc/'+name,{method:'POST',headers:hj(at),body:JSON.stringify(body||{})})
      .then(function(r){ return r.text().then(function(t){requestCurrent();if(!r.ok)throw new Error('rpc '+name+' '+r.status+' '+t);return t?JSON.parse(t):null;});});
  });
}
/* 부팅: 개인 워크스페이스 보장 + 목록 로드 + 활성 워크스페이스 확정 */
var WORKSPACE_TRANSITION_LOCK='process-studio-workspace-transition-v1';
function withWorkspaceTransitionLock(fn){
  try{
    if(navigator.locks&&navigator.locks.request)
      return navigator.locks.request(WORKSPACE_TRANSITION_LOCK,{mode:'exclusive'},function(lock){return fn(lock);});
  }catch(_){}
  return Promise.resolve().then(fn);
}
function tryWorkspaceTransitionLock(fn){
  try{
    if(navigator.locks&&navigator.locks.request)
      return navigator.locks.request(WORKSPACE_TRANSITION_LOCK,{mode:'exclusive',ifAvailable:true},function(lock){
        return lock?fn():{__workspaceLockBusy:1};
      });
  }catch(_){}
  /* 전환은 캐시를 지우는 작업이라 cross-tab mutex 없이 실행하면 안 된다.
     Web Locks를 지원하지 않는 낡은 브라우저는 데이터를 위해 fail-closed한다.
     일반 부팅은 위의 read-only marker 경로로 계속 열린다. */
  return Promise.resolve({__workspaceLockUnsupported:1});
}
function loadWorkspacesCore(){
  /* 이 창이 열리기 전에 다른 탭의 전환이 시작됐을 수 있다. 그 경우에는
     bootstrap·캐시 준비를 시작하지 말고 guard 해제 후 reload만 기다린다. */
  if((typeof oauthCallbackIssue!=='undefined'&&oauthCallbackIssue)||externalSwitchFrozen||freezeForPendingExternalSwitch())return Promise.reject(dataLockError());
  if(!getSess()){setDataReady(false);return Promise.resolve([]);}
  var verified=null,prepareSwitchEpoch=workspaceSwitchEpochRaw(),prepareAuthEpoch=signOutEpoch;
  function prepareCurrent(){
    var live=getSess();
    if(!live||!verified||String(live.uid||'')!==String(verified.uid||'')||signOutEpoch!==prepareAuthEpoch)throw dataLockError();
  }
  var run=ensureSessionIdentity().then(function(s){
    verified=s;prepareCurrent();
    /* 이미 같은 uid로 봉인된 기기는 오프라인이어도 보여 준다.
       단, 다른 uid나 소유자 미상 캐시는 서버 확인 전에 열지 않는다. */
    var own=cacheOwner(),cur=activeWs();
    if(own&&String(own.uid)===String(s.uid)&&String(own.wid)===String(cur)&&wsList().some(function(w){return String(w.id)===String(cur);}))setDataReady(true,s.uid,cur,true);
    return rpc('ps_bootstrap',{p_email:s.email||null},prepareCurrent);
  }).then(function(rows){
    prepareCurrent();
    if(externalSwitchFrozen||String(prepareSwitchEpoch)!==workspaceSwitchEpochRaw()||freezeForPendingExternalSwitch())throw dataLockError();
    return prepareCacheForSession(verified,rows||[],prepareSwitchEpoch,prepareAuthEpoch);
  });
  return run;
}
function authPreparationCurrent(owner){
  var s=getSess();
  if(!owner||!s||owner.epoch!==signOutEpoch)return false;
  return owner.uid?String(s.uid||'')===owner.uid:!!sessionIdentityCurrent(owner);
}
function loadWorkspaces(){
  var owner=sessionIdentitySnapshot(getSess());if(!owner)return Promise.resolve([]);
  if(authPreparePromise&&authPreparationCurrent(authPrepareOwner))return authPreparePromise;
  var work=withWorkspaceTransitionLock(function(lock){if(!authPreparationCurrent(owner))throw dataLockError();clearExpiredWorkspaceGuard(lock);return loadWorkspacesCore();});
  var run=Promise.resolve(work).then(function(v){
    if(!authPreparationCurrent(owner))throw dataLockError();
    try{expireStashes(7);}catch(_){}return v;
  }).then(function(v){if(authPreparePromise===run){authPreparePromise=null;authPrepareOwner=null;}return v;},function(e){if(authPreparePromise===run){authPreparePromise=null;authPrepareOwner=null;}throw e;});
  authPrepareOwner=owner;authPreparePromise=run;return run;
}

function signIn(provider){
  if(provider!=='google'&&provider!=='kakao'){chip('로그인 방법을 다시 선택해 주세요');return false;}
  /* 2.254 — 잠금 오버레이는 iframe 페이지(sync.js 로드되는 board·scout 등)에도 뜬다. 거기서 누르면 iframe 이
     카카오로 가고 콜백 토큰이 iframe 주소로 떨어진다 — 같은 origin 이면 top 창으로 올려서 연다. */
  var w=window; try{ if(window.top&&window.top!==window&&window.top.location.origin===location.origin)w=window.top; }catch(_){}
  var back=w.location.origin+w.location.pathname;
  try{ w.sessionStorage.setItem('ps_oauth_provider',provider); }catch(_){}
  try{ PSOAuthGate.begin(provider,w); }catch(_){}   /* 3.272 — 이 브라우저가 시작한 로그인만 콜백에서 받는다(oauth-gate.js) */
  /* Google 브라우저 세션이 남아 있어도 로그인할 계정을 직접 고를 수 있게 한다. */
  try{ if(w.__psBootMarkDone)w.__psBootMarkDone(); }catch(_){}   /* 3.036 — 로그인으로 떠나는 것은 «죽음»이 아니다 */
  w.location.href=BASE+'/auth/v1/authorize?provider='+encodeURIComponent(provider)+'&redirect_to='+encodeURIComponent(back)+(provider==='google'?'&prompt=select_account':'');
  return true;
}
/* 2.256 — 로그인 방법 연결(사용자 "뭘로 만들어도 들어갈 수 있게"): 지금 로그인한 계정에 카카오·Google
   아이덴티티를 둘 다 연결한다(Supabase manual identity linking). 연결되면 어느 쪽으로 로그인해도 같은 사용자
   = 같은 워크스페이스·팀. ⚠ 서버 준비물: Supabase 대시보드 → Authentication → 설정에서 Manual Linking ON.
   이미 다른 계정에 붙은 아이덴티티는 연결이 거부된다(그 계정의 팀은 초대 코드로 합류가 길). */
function linkIdentity(provider){
  if(provider!=='google'&&provider!=='kakao'){chip('추가할 로그인 방법을 다시 선택해 주세요');return;}
  var w=window; try{ if(window.top&&window.top!==window&&window.top.location.origin===location.origin)w=window.top; }catch(_){}
  var back=w.location.origin+w.location.pathname;
  var owner=sessionIdentitySnapshot(getSess()),request=null;
  function sameOwner(){var s=getSess();return !!(owner&&owner.uid&&s&&String(s.uid||'')===owner.uid&&signOutEpoch===owner.epoch);}
  if(!sameOwner()){chip('로그인 계정을 확인한 뒤 다시 시도해 주세요');return;}
  ensureToken().then(function(at){
    var current=getSess();
    if(!sameOwner()||!at||!current||current.at!==at)throw dataLockError();
    request=sessionIdentitySnapshot(current);
    return fetch(BASE+'/auth/v1/user/identities/authorize?provider='+encodeURIComponent(provider)+'&redirect_to='+encodeURIComponent(back)+'&skip_http_redirect=true'+(provider==='google'?'&prompt=select_account':''),{headers:hj(at)});
  }).then(function(r){ return r.text().then(function(t){ var j=null; try{ j=JSON.parse(t); }catch(_){}
    /* 연결 URL도 요청한 계정의 응답이다. 로그아웃/다른 로그인 뒤에는 이동하거나
       새 계정 위에 옛 연결 실패 문구를 표시하지 않는다. */
    if(!sessionIdentityCurrent(request))return;
    if(r.ok&&j&&typeof j.url==='string'&&j.url){ try{ if(w.__psBootMarkDone)w.__psBootMarkDone(); }catch(_){} try{ PSOAuthGate.begin('',w); }catch(_){} w.location.href=j.url; return; }
    var raw=String((j&&(j.error_description||j.msg||j.message||j.error))||('연결 실패 '+r.status));
    var msg=raw;
    if(/already|exist/i.test(raw)) msg='이 '+(provider==='kakao'?'카카오':'Google')+' 로그인은 이미 다른 계정에 연결돼 있어요 — 그 계정의 팀에는 초대 코드로 합류하세요';
    else if(/disable|not.*enabl|manual/i.test(raw)) { msg='지금은 로그인 방법을 합칠 수 없어요. 잠시 뒤 다시 시도하고, 계속되면 «오류 제보»로 알려 주세요';   /* 3.039 — 운영자용 원인(Manual Linking 꺼짐)은 화면이 아니라 진단 기록으로(피드백 CP-12) */
      try{ console.warn('[PSSync] identity link: Supabase Auth «Manual Linking» is off'); }catch(_){} }   /* 원문은 아래 syncDiagnostic('link-identity') 가 진단 기록에 남긴다 */
    chip('연결 안 됨 — '+msg); setStatus(msg); syncDiagnostic('link-identity',new Error(raw.slice(0,80)));
  }); }).catch(function(e){
    if(request?!sessionIdentityCurrent(request):!sameOwner())return;
    var m='연결 실패 — '+String(e&&e.message||e).slice(0,100); chip(m); setStatus(m);
  });
}
function signOut(){
  var s=getSess();if(!s)return Promise.resolve(true);
  var logoutEpoch=signOutEpoch,logoutSwitchEpoch=workspaceSwitchEpochRaw();
  if(signOutPromise&&signOutOwner&&signOutOwner.uid===String(s.uid||'')&&signOutOwner.wid===String(activeWs()||'')&&signOutOwner.epoch===logoutEpoch&&signOutOwner.switchEpoch===logoutSwitchEpoch)return signOutPromise;
  function finish(gated){
    var latest=getSess();
    if(logoutEpoch!==signOutEpoch||!latest||String(latest.uid||'')!==String(s.uid||''))return false;
    signOutEpoch++;
    if(latest){try{Promise.resolve(fetch(BASE+'/auth/v1/logout',{method:'POST',headers:hj(latest.at)})).catch(function(){});}catch(_){}}
    /* 자료와 소유자 표식은 남긴다. 표시만 잠그며, 같은 uid로 다시 로그인해야 열린다.
       WSKEY를 지우면 다음 계정의 개인 공간에 이전 팀 캐시가 붙는 사고가 생긴다. */
    setSess(null);
    var cleared=false;try{cleared=localStorage.getItem(SKEY)===null;}catch(_){}
    if(!cleared){setStatus('로그아웃하지 못했습니다 — 기기의 로그인 상태를 지우지 못했어요');return false;}
    try{if(gated)PSAccountHygiene.clean(s.uid);}catch(_){}   /* 3.272 */
    setStatus('로그아웃됨');return true;
  }
  /* 서버 자료를 아직 열지 못한 오류 화면에서는 플러시할 안전한 편집본 자체가 없다.
     이 탈출구만 즉시 열어 잘못된 로그인에 갇히지 않게 한다. */
  if(!dataUnlocked())return Promise.resolve(finish());
  var uid=String(s.uid||''),wid=String(activeWs()||''),overlay=false;
  function sameOwner(){var now=getSess();return !!(logoutEpoch===signOutEpoch&&logoutSwitchEpoch===workspaceSwitchEpochRaw()&&now&&String(now.uid||'')===uid&&String(activeWs()||'')===wid&&dataUnlocked());}
  function fail(msg,code,e){
    if(!sameOwner())return false; // 새 로그인·전환 화면에 이전 로그아웃의 상태나 오버레이를 적용하지 않는다.
    if(overlay)hideSwitchOverlay();
    setStatus(msg);try{chip(msg);}catch(_){}
    try{var x=e instanceof Error?e:new Error(code||'prelogout failed');x.psCode=code||'prelogout_failed';syncDiagnostic('prelogout',x);}catch(_){}
    return false;
  }
  if(!uid||!wid)return Promise.resolve(fail('로그아웃 취소 — 계정과 워크스페이스를 확인하지 못했습니다','prelogout_owner'));
  if(switching)return Promise.resolve(fail('로그아웃 취소 — 워크스페이스 전환이 끝난 뒤 다시 시도하세요','prelogout_switching'));
  if(navigator.onLine===false)return Promise.resolve(fail('로그아웃 취소 — 오프라인이어서 변경 사항을 팀에 확인할 수 없어요','sync_offline'));
  try{showSwitchOverlay('');var ot=document.getElementById('psSwitchTxt');if(ot)ot.textContent='로그아웃 전 변경 사항을 저장하는 중…';overlay=true;}catch(_){}
  setStatus('로그아웃 전 저장 중…');
  var run=workspaceSwitchWriteBarrier().then(function(gate){
    if(!sameOwner())throw syncIssue('prelogout_owner','prelogout','account or workspace changed');
    if(!gate||gate.held)throw syncIssue('prelogout_held','prelogout','pending editor');
    if(gate.__timeout||gate.error)throw syncIssue('sync_storage','prelogout','write barrier failed');
    return withTimeout(forceSync('prelogout'),15000);
  }).then(function(r){
    if(!sameOwner())throw syncIssue('prelogout_owner','prelogout','account or workspace changed');
    var skipped=Array.isArray(r&&r.skipped)?r.skipped:[],held=Array.isArray(r&&r.held)?r.held:[],deferred=Array.isArray(r&&r.deferred)?r.deferred:[];
    if(!r||r.__timeout||r.error||r.offline||r.noauth||r.nows||r.skip||r.locked||r.itemPending||r.scheduleDeferred||r.serverRejected||skipped.length||held.length||deferred.length){
      var code=String((r&&r.code)||(r&&r.__timeout?'sync_timeout':r&&r.offline?'sync_offline':'prelogout_sync'));
      throw syncIssue(code,'prelogout','prelogout sync not confirmed');
    }
    /* 동기화 중 뒤따라온 입력도 다시 마감한다. 전체화면이 새 입력을 막는 상태라
       이 두 번째 장벽 뒤에는 320ms 저장이 다시 생기지 않는다. */
    return workspaceSwitchWriteBarrier();
  }).then(function(gate2){
    if(!sameOwner())throw syncIssue('prelogout_owner','prelogout','account or workspace changed');
    if(!gate2||gate2.held||gate2.__timeout||gate2.error)throw syncIssue('sync_storage','prelogout','final write barrier failed');
    return withTimeout(logoutBlockingPendingKeys(uid,wid),8000);
  }).then(function(keys){
    if(!sameOwner())throw syncIssue('prelogout_owner','prelogout','account or workspace changed');
    if(keys&&keys.__timeout)throw syncIssue('sync_timeout','prelogout','pending confirmation timeout');
    if(!Array.isArray(keys)||keys.length){
      var labels=Array.isArray(keys)?keys.slice(0,4).map(keyLabel).join('·'):'';
      throw syncIssue('prelogout_pending','prelogout','pending confirmation'+(labels?(': '+labels):''));
    }
    if(overlay)hideSwitchOverlay();return finish(1);
  }).catch(function(e){
    var info=classifySyncError(e),msg=info.code==='sync_offline'
      ?'로그아웃 취소 — 오프라인이어서 변경 사항을 팀에 확인할 수 없어요'
      :'로그아웃 취소 — 변경 사항의 서버 저장을 확인하지 못했어요';
    return fail(msg,info.code,e);
  }).then(function(ok){if(signOutPromise===run){signOutPromise=null;signOutOwner=null;}return ok;},function(e){if(signOutPromise===run){signOutPromise=null;signOutOwner=null;}return fail('로그아웃 취소 — 저장 확인 중 문제가 생겼어요','prelogout_unexpected',e);});
  signOutOwner={uid:uid,wid:wid,epoch:logoutEpoch,switchEpoch:logoutSwitchEpoch};signOutPromise=run;
  return run;
}
/* OAuth 콜백: 토큰이 URL 해시로 돌아옴 → 저장 후 해시 제거 */
function consumeHash(options){
  try{
    /* 2.254 — 인증 실패 콜백(#error=...)은 지금까지 무음 폐기됐다("로그인이 안 돼요"의 원인 규명 불가).
       원인 한 줄을 남기고 잠금 오버레이가 보여 준다. */
    if(location.hash.indexOf('access_token=')<0&&/[#&]error(_description|_code)?=/.test(location.hash)){
      var pe={}; location.hash.replace(/^#/,'').split('&').forEach(function(kv){ var i=kv.indexOf('='); if(i>0)pe[kv.slice(0,i)]=decodeURIComponent((kv.slice(i+1)||'').replace(/\+/g,' ')); });
      var msg='로그인 실패 — '+(pe.error_description||pe.error||pe.error_code||'인증 서버 오류');
      try{ localStorage.setItem('ps_last_unlock_err',msg.slice(0,200)); }catch(_){}
      oauthCallbackClearUrl();
      setStatus(msg); try{ chip(msg);renderDataLock(dataUnlocked()); }catch(_){}
      return false;
    }
    if(location.hash.indexOf('access_token=')<0){
      if(/(?:^#|&)refresh_token=/.test(location.hash||''))oauthCallbackSetIssue('로그인 응답이 완전하지 않습니다. 다시 로그인해 주세요.');
      return false;
    }
    var p={}; location.hash.replace(/^#/,'').split('&').forEach(function(kv){ var i=kv.indexOf('='); if(i>0)p[kv.slice(0,i)]=decodeURIComponent(kv.slice(i+1)); });
    if(!p.access_token||!p.refresh_token){oauthCallbackSetIssue('로그인 응답이 완전하지 않습니다. 다시 로그인해 주세요.');return false;}
    if(window.PSOAuthGate&&!PSOAuthGate.take(p))return false;   /* 3.272 login CSRF */
    var exp=Date.now()+(( +p.expires_in||3600)*1000);
    signOutEpoch++; // 새 OAuth 세션은 이전 조회·갱신의 응답을 무효화한다.
    setDataReady(false);
    setSess({at:p.access_token,rt:p.refresh_token,exp:exp,email:'',uid:'',provider:sessionPendingProvider(false)});
    var request=sessionIdentitySnapshot(getSess());
    if(!request||request.at!==p.access_token||request.rt!==p.refresh_token)throw dataLockError();
    oauthCallbackSetIssue(null);
    if(!oauthCallbackClearUrl())throw new Error('OAuth callback URL cleanup failed');
    if(options&&options.deferIdentity)return true;
    fetch(BASE+'/auth/v1/user',{headers:hj(p.access_token)}).then(function(r){return r.ok?r.json():null;}).then(function(u){
      if(u&&u.id)sessionIdentityCommit(request,u,u.email||((u.user_metadata&&(u.user_metadata.email||u.user_metadata.name))||''));
    }).catch(function(e){syncDiagnostic('oauth-user-lookup',e);});
    return true;
  }catch(e){
    if(/(?:^#|&)(?:access_token|refresh_token)=/.test(location.hash||'')){
      oauthCallbackSetIssue('기기에 새 로그인 상태를 저장하지 못했습니다. 다시 로그인해 주세요.');
      syncDiagnostic('oauth-callback-storage',e);
    }
    return false;
  }
}
function oauthCallbackPending(){
  return /(?:^#|&)(?:access_token|refresh_token|error|error_code|error_description)=/.test(location.hash||'');
}
function oauthCallbackClearUrl(){
  try{history.replaceState(null,'',location.pathname+location.search);}catch(_){}
  /* history가 막힌 설치 앱에서도 reload 주소에 토큰을 남기지 않는다.
     hash 할당은 동기적으로 주소를 바꾸며, 뒤따르는 hashchange는 빈 값을 본다. */
  if(oauthCallbackPending())try{location.hash='';}catch(_){}
  return !oauthCallbackPending();
}
function oauthCallbackSetIssue(message){
  if(message&&!oauthCallbackIssue)signOutEpoch++; // 실패한 새 로그인 이전의 bootstrap도 뒤늦게 화면을 열지 못한다.
  oauthCallbackIssue=message?{message:message,uid:String((getSess()||{}).uid||'')}:null;
  try{if(oauthCallbackIssue)sessionStorage.setItem('ps_oauth_callback_issue',JSON.stringify(oauthCallbackIssue));else sessionStorage.removeItem('ps_oauth_callback_issue');}catch(_){}
  try{var ov=document.getElementById('psDataLock');if(ov)ov.remove();}catch(_){}
  if(message){
    setDataReady(false);setStatus('로그인을 완료하지 못했습니다');
    try{renderDataLock(false);}catch(_){}
  }
}
function oauthCallbackContinue(){
  var owner=sessionIdentitySnapshot(getSess());if(!owner||!owner.uid)return;
  if(!oauthCallbackClearUrl()){setStatus('로그인 응답 주소를 정리하지 못했습니다. 새 창에서 다시 열어 주세요.');return;}
  oauthCallbackSetIssue(null);
  loadWorkspaces().then(function(){if(authPreparationCurrent(owner))return syncNow('oauth-previous-account');})
    .catch(function(e){if(authPreparationCurrent(owner)){setDataReady(false);syncDiagnostic('oauth-previous-account',e);renderDataLock(false);}});
}
/* 설치 앱·복원된 문서는 새 문서를 만들지 않고 callback fragment만 받을 수 있다.
   토큰을 검증 저장한 뒤 새 문서로 열어 이전 iframe의 메모리와 리스너도 교체한다. */
function resumeOAuthCallback(){
  if(!oauthCallbackPending())return false;
  if(consumeHash({deferIdentity:true})){
    setDataReady(false);
    try{ if(window.__psBootMarkDone)window.__psBootMarkDone(); }catch(_){}   /* 3.036 */
    location.reload();
  }
  return true;
}
var forceStaleAt='', tokenSwap={from:'',to:''};   /* 2.916 — 401 한 번 갱신·재시도(syncFetch) */
function ensureToken(){
  var s=getSess();
  if(!s) return Promise.resolve(null);
  /* 2.916 — 서버가 401 로 거부한 토큰(forceStaleAt)은 로컬 만료 시각이 남아 있어도 갱신한다.
     예전엔 만료 시각만 믿어서 한 회차 안에서 만료된 토큰이 뒤 단계(보관함 받기 등)를 401 로 떨어뜨렸다(7일 ~20명). */
  if(Date.now()<s.exp-60000&&!(forceStaleAt&&s.at===forceStaleAt)) return Promise.resolve(s.at);
  /* 같은 세션의 회전형 토큰만 한 번 갱신한다. 이전 계정의 느린 요청은
     새 로그인의 갱신을 막거나 새 요청의 대기 상태를 지우지 않는다. */
  if(refreshPromise&&sessionIdentityCurrent(refreshOwner)) return refreshPromise;
  var request=sessionIdentitySnapshot(s);
  var run=Promise.resolve().then(function(){
    if(!sessionIdentityCurrent(request))return null;
    return fetch(BASE+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:hj(),body:JSON.stringify({refresh_token:s.rt})});
  })
    .then(function(r){
      if(!r)return null;
      if(r.ok) return r.json();
      return r.text().then(function(t){
        var e=new Error('token refresh '+r.status); e.status=r.status; e.body=t||''; throw e;
      });
    })
    .then(function(j){
      var current=sessionIdentityCurrent(request);
      /* 로그아웃/다른 계정 로그인 뒤에 늦은 refresh 응답이 예전 세션을 부활시키지 못한다. */
      if(!current)return null;
      if(!j||typeof j.access_token!=='string'||!j.access_token||typeof j.refresh_token!=='string'||!j.refresh_token)
        throw new Error('invalid refresh response');
      if(j.user&&j.user.id&&current.uid&&String(j.user.id)!==String(current.uid))throw new Error('refresh owner mismatch');
      var ns=Object.assign({},current,{at:j.access_token,rt:j.refresh_token,exp:Date.now()+((+j.expires_in||3600)*1000)});
      if(j.user&&j.user.id){
        ns.uid=j.user.id; ns.email=j.user.email||ns.email;
        var providers=sessionUserProviders(j.user,ns.provider);
        if(providers.length){ns.provider=providers[0];ns.providers=providers;}
      }
      setSess(ns);
      var saved=getSess();
      if(request.epoch!==signOutEpoch||!saved||saved.at!==ns.at||saved.rt!==ns.rt||String(saved.uid||'')!==String(ns.uid||''))throw new Error('session storage unavailable');
      syncErr=false; refreshRetryDelay=15000;
      if(refreshRetryTimer){ clearTimeout(refreshRetryTimer); refreshRetryTimer=null; }
      return ns.at;
    })
    .catch(function(e){
      var current=sessionIdentityCurrent(request);
      if(!current)return null;
      /* 인증 서버가 토큰 자체를 거부한 경우에만 로그아웃한다.
         오프라인·타임아웃·5xx는 세션을 보존해 앱 재실행/온라인 복귀 때 다시 시도한다. */
      var rejected=!!(e&&(e.status===400||e.status===401||e.status===403));
      if(rejected){
        if(refreshRetryTimer){ clearTimeout(refreshRetryTimer); refreshRetryTimer=null; }
        /* 만료로 백업이 멈추는 순간 — 조용히 로그아웃하지 말고 셸 배너(expBanner)가 뜨도록 흔적을 남긴다.
           (실제 제보: 로그인했던 사용자의 자료가 서버에 없음 — 세션 만료 후 침묵이 원인) */
        try{ localStorage.setItem('ps_login_expired',String(Date.now())); }catch(_){}
        setSess(null); setStatus('로그인이 만료되었습니다');
        return null;
      }
      syncErr=true;
      setStatus(navigator.onLine===false?'오프라인 · 로그인 유지 중':'연결 복구 중…');
      try{renderUI();}catch(_){}
      if(!refreshRetryTimer){
        var wait=refreshRetryDelay; refreshRetryDelay=Math.min(refreshRetryDelay*2,120000);
        refreshRetryTimer=setTimeout(function(){
          refreshRetryTimer=null;
          if(getSess()&&navigator.onLine!==false) ensureToken().then(function(at){ if(at)syncNow('session-recover'); }).catch(function(e){syncDiagnostic('session-recover',e);});
        },wait);
      }
      throw e;
    })
    .then(function(v){ if(refreshPromise===run){refreshPromise=null;refreshOwner=null;}return v; },function(e){ if(refreshPromise===run){refreshPromise=null;refreshOwner=null;}throw e; });
  refreshOwner=request;refreshPromise=run;
  return run;
}

/* ── 동기화 ── */
/* n = 키별 '지난번에 알던 항목 수' — 1.573 출고 검사의 기준(아래 pushHold). 옛 메타에는 없으므로 채워 준다. */
var matchReadyPending=false,scheduleReadyPending=false,scoutReadyPending=false;
var SCOUT_KEY='cs_scout_targets_v1';
function meta(){ try{ var m=JSON.parse(localStorage.getItem(MKEY)||'null')||{h:{},c:{},last:0}; if(!m.n)m.n={}; if(!m.r||typeof m.r!=='object'||Array.isArray(m.r))m.r={}; return m; }catch(_){ return {h:{},c:{},last:0,n:{},r:{}}; } }
function setMeta(m){
  try{
    /* kvWrite 전에 meta를 캡처한 restore/snapshot 경로가 나중에 예전 m을 쓰면
       지운 ready 표가 부활한다. exact 3자 commit이 아직이면 모든 setMeta에서 닫힌 상태를 강제한다. */
    if(matchReadyPending&&m&&m.r)delete m.r[MATCH_KEY];
    if(typeof scheduleReadyPending!=='undefined'&&scheduleReadyPending&&m&&m.r)delete m.r[SCHEDULE_KEY];
    if(typeof scoutReadyPending!=='undefined'&&scoutReadyPending&&m&&m.r)delete m.r[SCOUT_KEY];
    localStorage.setItem(MKEY,JSON.stringify(m));
  }catch(_){}
}
/* IDP 기준본은 meta의 확정 hash와 한 쌍이다. 일반 UI 경로의 best-effort setMeta와 달리
   동기화 commit에서는 실제로 같은 문자열이 저장됐는지 확인해, quota/다른 저장소 오류를
   성공으로 오인하지 않는다. */
function setMetaExact(m){
  if(matchReadyPending&&m&&m.r)delete m.r[MATCH_KEY];
  if(typeof scheduleReadyPending!=='undefined'&&scheduleReadyPending&&m&&m.r)delete m.r[SCHEDULE_KEY];
  if(typeof scoutReadyPending!=='undefined'&&scoutReadyPending&&m&&m.r)delete m.r[SCOUT_KEY];
  var raw=JSON.stringify(m);localStorage.setItem(MKEY,raw);
  if(localStorage.getItem(MKEY)!==raw)throw new Error('sync meta verification failed');
  return true;
}
/* 명단 복구는 이 탭이 현재 계정·팀의 동기화를 끝내고, 명단과 삭제 기록이
   그 확정본 그대로일 때만 연다. 과거 localStorage 메타만으로 준비를 추측하지 않는다. */
var rosterSyncMark=null;
function rosterReady(wid){
  try{
    var s=getSess(),own=cacheOwner(),mark=rosterSyncMark,m=meta();
    if(!wid||!mark||!s||!own||!dataUnlocked()||busy||navigator.onLine===false||
       String(wid)!==String(activeWs()||'')||String(mark.wid)!==String(wid)||
       String(mark.uid)!==String(s.uid||'')||String(own.uid||'')!==String(s.uid||'')||
       String(own.wid||'')!==String(wid)||mark.seal!==localStorage.getItem(OWNERKEY)||
       workspaceSwitchGuardRead())return false;
    if(lastIssue&&lastIssue.at>=mark.at)return false;
    if(pendingInfo(wid).count||itemsWriteBusy())return false;
    if(holdList().some(function(x){return x&&(x.k==='scout_tool_v1'||x.k==='cs_player_del_v1');}))return false;
    var held=itemsHoldList();if(held&&held.ids&&held.ids.length)return false;
    return ['scout_tool_v1','cs_player_del_v1'].every(function(k){
      return hash(localStorage.getItem(k))===((m.h||{})[k]||'');
    });
  }catch(_){return false;}
}
function keyReady(k,wid){
  if(typeof itemsStaleAPI==='function'&&itemsStaleAPI().fenced(k))return false;
  if(k===MATCH_KEY&&matchReadyPending)return false;
  var m=meta(),r=m.r&&m.r[k];if(!wid||!r)return false;
  if(typeof r!=='object'||String(r.w||'')!==String(wid))return false;
  if(k==='cs_scout_targets_v1'){
    try{
      var scoutSession=getSess(),scoutRaw=localStorage.getItem(k),scoutSeal=localStorage.getItem(OWNERKEY)||'';
      if(scoutReadyPending||!dataUnlocked()||!scoutWriteAllowed()||!scoutSession||String(scoutSession.uid||'')!==String(r.u||'')||
         String(activeWs()||'')!==String(wid)||!scoutSeal||r.o!==scoutSeal)return false;
      if(r.present!==true&&r.present!==false)return false;
      return scoutRaw==null?r.present===false:scoutReadyRaw(scoutRaw);
    }catch(_){return false;}
  }
  /* 2.750 — 일정은 현재 계정·작업 공간의 서버 확인을 마친 표만 사용한다.
     uid/wid가 같아도 전환 nonce가 달라진 과거 캐시 표는 다시 확인해야 한다. */
  if(k===SCHEDULE_KEY){
    try{
      var s=getSess(),raw=localStorage.getItem(k),seal=localStorage.getItem(OWNERKEY)||'';
      if(scheduleReadyPending||!dataUnlocked()||!s||String(s.uid||'')!==String(r.u||'')||
         String(activeWs()||'')!==String(wid)||!seal||r.o!==seal)return false;
      if(r.present!==true&&r.present!==false)return false;
      return raw==null?r.present===false:scheduleReadyRaw(raw);
    }catch(_){return false;}
  }
  /* 서버에 행이 없음을 확인한 상태(present:false)는 거울이 없어도 준비 완료다.
     행이 있었던 상태는 거울이 사라지면 즉시 다시 닫아 빈 문서 생성을 막는다.
     h는 착지 시점 감사값이고, 이후 정상 로컬 편집은 ready를 닫지 않는다. */
  if(r.present===false)return true;
  if(r.present!==true)return false;
  try{return localStorage.getItem(k)!=null;}catch(_){return false;}
}
/* 후보 정본은 기존 운영진 전용 키 안에만 둔다. 기기 전용 구 DB를 읽거나
   팀 명단/공개 IDP로 보내지 않는다. 새 클라이언트가 읽은 구버전 값은 합치며,
   구버전의 직접 서버 쓰기는 별도 registry 가드가 원본 손실을 막는다. */
function scoutWriteAllowed(){
  try{
    if(!isTeamWs()||!dataUnlocked())return false;
    var ss=getSess(),w=activeWsObj();if(!ss||!ss.uid||!w)return false;
    if(w.role==='owner')return true;
    var p=JSON.parse(permsRaw()||'null'),me=p&&p.members&&p.members[ss.uid],role=me&&me.role||p&&p.defaultRole;
    return role==='admin'||role==='executive';
  }catch(_){return false;}
}
function scoutReadyRaw(raw){
  try{return typeof raw==='string'&&!!window.PSScoutStore&&PSScoutStore.valid(JSON.parse(raw));}catch(_){return false;}
}
function scoutReadyInvalidate(){
  scoutReadyPending=true;
  var before=localStorage.getItem(MKEY),m=before==null?{h:{},c:{},n:{},r:{}}:JSON.parse(before);
  if(!m||typeof m!=='object'||Array.isArray(m))throw syncIssue('sync_storage','scout_ready_invalidate','후보 준비표를 확인할 수 없습니다');
  m.r=m.r||{};delete m.r[SCOUT_KEY];var raw=JSON.stringify(m);localStorage.setItem(MKEY,raw);
  if(localStorage.getItem(MKEY)!==raw)throw syncIssue('sync_storage','scout_ready_invalidate','후보 준비표 저장을 확인할 수 없습니다');
}
function scoutSyncPlan(localRaw,serverRaw,dirty){
  if(!window.PSScoutStore||typeof PSScoutStore.reconcile!=='function'||typeof PSScoutStore.valid!=='function')
    throw syncIssue('sync_storage','scout_helper_missing','후보 자료 확인 기능을 불러오지 못했습니다');
  if(localRaw!=null&&!scoutReadyRaw(localRaw)||serverRaw!=null&&!scoutReadyRaw(serverRaw))
    throw syncIssue('sync_storage','scout_document_invalid','후보 원문 형식을 확인할 수 없습니다');
  if(localRaw==null)return serverRaw;
  if(serverRaw==null)return localRaw;
  var l=JSON.parse(localRaw),s=JSON.parse(serverRaw);
  if(dirty&&!l.scoutRegistry&&s.scoutRegistry&&!(l.players||[]).length)dirty=false;   // 3.117 제보 9c924c4e — 빈 옛 기기본이 서버 후보를 다 숨겼다
  var winner=dirty?l:s,previous=dirty?s:l;
  if(!l.scoutRegistry&&!s.scoutRegistry)return dirty?localRaw:serverRaw;
  var next=JSON.stringify(PSScoutStore.reconcile(previous,winner));
  if(!scoutReadyRaw(next))throw syncIssue('sync_storage','scout_merge_invalid','합친 후보 자료 형식을 확인할 수 없습니다');
  return next;
}
function scoutReadyCommit(m,raw,uid,wid,seal,guard){
  function current(){return guard()&&scoutWriteAllowed()&&localStorage.getItem(OWNERKEY)===seal;}
  if(!current())throw syncIssue('sync_workspace_changed','scout_ready_commit','후보 확인 중 팀 또는 권한이 바뀌었습니다');
  return Promise.resolve(window.PSStorage&&PSStorage.sharedReady?PSStorage.sharedReady(SCOUT_KEY):true)
    .then(function(){return window.storage.get(SCOUT_KEY);}).then(function(rec){
      var idb=rec&&rec.value!=null?rec.value:null,mirror=localStorage.getItem(SCOUT_KEY);
      if(!current()||idb!==raw||mirror!==raw||raw!=null&&!scoutReadyRaw(raw))
        throw syncIssue('sync_local_changed','scout_ready_commit','후보 서버 확인본과 기기 자료가 다릅니다');
      m.r=m.r||{};m.r[SCOUT_KEY]={w:String(wid),u:String(uid),o:seal,present:raw!==null,h:hash(raw)};
      scoutReadyPending=false;return true;
    });
}
/* 2.750 — 문서가 없다는 서버 확인과, 파싱할 수 없는 기기 사본을 구분한다.
   읽기 검사만 한다. 날짜 이동/정규화는 기존 동기화 경로에서만 수행한다. */
function scheduleReadyRaw(raw,allowLegacyAnchor){
  try{
    var d=JSON.parse(raw),a=d&&String(d.anchorMonday||''),p=/^(\d{4})-(\d{2})-(\d{2})$/.exec(a);
    if(!d||typeof d!=='object'||Array.isArray(d)||!d.weeks||typeof d.weeks!=='object'||Array.isArray(d.weeks))return false;
    if(allowLegacyAnchor&&!d.anchorMonday)return true; /* 기준일 없는 옛 문서는 기존 정규화에서 처리 */
    if(!p)return false;
    var dt=new Date(a+'T00:00:00Z');
    return Number.isFinite(dt.getTime())&&dt.toISOString().slice(0,10)===a&&dt.getUTCDay()===1;
  }catch(_){return false;}
}
function scheduleReadyInvalidate(){
  scheduleReadyPending=true;
  var before=localStorage.getItem(MKEY),m=before==null?{h:{},c:{},n:{},r:{}}:JSON.parse(before);
  if(!m||typeof m!=='object'||Array.isArray(m))throw syncIssue('sync_storage','schedule_ready_invalidate','일정 준비표 메타 형식을 확인하지 못했습니다');
  if(!m.r||typeof m.r!=='object'||Array.isArray(m.r))m.r={};
  delete m.r[SCHEDULE_KEY];
  var raw=JSON.stringify(m);localStorage.setItem(MKEY,raw);
  if(localStorage.getItem(MKEY)!==raw)throw syncIssue('sync_storage','schedule_ready_invalidate','일정 준비표 닫기를 확인하지 못했습니다');
}
function scheduleReadyCommit(m,raw,uid,wid,seal,current){
  /* 호출자는 서버에서 받은 원문(기준일 정규화 포함) 또는 실제 ACK 원문만 넘긴다.
     세 저장 위치가 같아도 서버 확인 후보가 없으면 이 함수를 호출하지 않는다. */
  if(raw!==null&&!scheduleReadyRaw(raw))return Promise.reject(syncIssue('sync_storage','schedule_ready_shape','일정 문서 형식을 확인하지 못했습니다'));
  function guard(){
    if(typeof current!=='function'||!current()||String(localStorage.getItem(OWNERKEY)||'')!==seal)
      throw syncIssue('sync_workspace_changed','schedule_ready_owner','일정 확인 중 계정이나 팀이 바뀌었습니다');
  }
  return Promise.resolve(editMirrorCommit).then(function(){
    guard();return window.PSStorage&&PSStorage.sharedReady?PSStorage.sharedReady(SCHEDULE_KEY):true;
  }).then(function(){
    guard();if(!window.storage||!window.storage.get)throw syncIssue('sync_storage','schedule_ready_idb','일정 저장소를 확인할 수 없습니다');
    return window.storage.get(SCHEDULE_KEY);
  }).then(function(rec){
    guard();var idb=rec&&rec.value!=null?String(rec.value):null,mirror=localStorage.getItem(SCHEDULE_KEY);
    if(idb!==raw||mirror!==raw){
      /* 2.917 — 어느 사본이 다른지 말한다(IDB·거울이 같고 원문만 다르면 회차 중 새 입력 · 거울만 다르면 거울 쓰기 실패). */
      var which=idb===mirror?'새 입력':mirror!==raw&&idb===raw?'거울':idb!==raw&&mirror===raw?'IDB':'IDB·거울';
      if(which==='IDB·거울'&&mirror===null&&(scheduleMirrorLeft!==null||scheduleMirrorFull))which='새 입력';   /* 3.131 거울 없는 기기 */
      /* 2.920 — 거울만 다르고 방금 거울 쓰기가 실패했으면 원인은 저장 공간이다 — 그렇게 말한다(저장소 오류·안전 정리 안내). */
      var mirrorFull=false;try{mirrorFull=!!scheduleMirrorFull;}catch(_){}
      if(which==='거울'&&mirror===null&&raw===scheduleMirrorLeft){ guard(); return true; }   /* 3.131 */
      if(which==='거울'&&mirrorFull){
        if((scheduleMirrorQuota()||!scheduleMirrorCause)&&scheduleMirrorDrop(raw,mirror)){ guard(); return true; }
        if(scheduleMirrorQuota()||!scheduleMirrorCause)throw syncIssue('sync_storage','schedule_mirror_quota','저장 공간이 부족해 일정 화면 사본을 바꾸지 못했어요 — 앱 설정 › 기기 › 안전 정리');
        throw syncIssue('sync_storage','schedule_mirror_write','이 기기가 일정 화면 사본을 바꾸지 못했어요('+scheduleMirrorCause+') — 저장 공간 문제는 아니에요');
      }
      var ie=syncIssue('sync_local_changed','schedule_ready_exact','일정 서버 확인 원문·기기 저장소·화면 사본이 다릅니다('+which+')');
      if(idb!==null&&which==='새 입력')ie.psNewerLocal=true;
      throw ie;
    }
    var marker={w:String(wid),u:String(uid),o:seal,present:raw!==null,h:hash(raw)},latest=meta();
    latest.r=latest.r||{};latest.r[SCHEDULE_KEY]=marker;
    var next=JSON.stringify(latest);localStorage.setItem(MKEY,next);
    if(localStorage.getItem(MKEY)!==next)throw syncIssue('sync_storage','schedule_ready_commit','일정 준비표 저장을 확인하지 못했습니다');
    guard();m.r=m.r||{};m.r[SCHEDULE_KEY]=marker;scheduleReadyPending=false;return true;
  }).then(function(confirmed){
    guard();
    if(typeof raw!=='string'||!window.PSStorage||!PSStorage.sharedRecovered)return confirmed;
    return Promise.resolve(PSStorage.sharedRecovered(SCHEDULE_KEY,raw)).then(function(){guard();return confirmed;});
  });
}
/* 경기 준비표는 단순 최종 상태가 아니라 “서버 원문·IDB·거울이
   한 번 정확히 같았다”는 commit 표다. 동기화가 경기 저장을 시작하기 전에
   기존 표를 먼저 지워, 중간 상태를 scout가 준비 완료로 오해하지 않게 한다.
   setMeta는 저장 실패를 삼키므로 여기서는 되읽기까지 직접 확인한다. */
function matchReadyInvalidate(){
  matchReadyPending=true;
  var before=localStorage.getItem(MKEY),mm;
  try{mm=before==null?{h:{},c:{},last:0,n:{},r:{}}:JSON.parse(before);}
  catch(pe){pe.psCode='match_ready_invalidate';throw pe;}
  if(!mm||typeof mm!=='object'||Array.isArray(mm)){
    var me=new Error('경기 준비표 메타 형식 오류');me.psCode='match_ready_invalidate';throw me;
  }
  if(!mm.r||typeof mm.r!=='object'||Array.isArray(mm.r))mm.r={};
  delete mm.r[MATCH_KEY];
  /* 표가 이미 없다고 읽힌 경우도 exact write/read를 생략하지 않는다. 곧 reload될 때
     디스크에 옛 표가 남는 길을 막고, 읽기/파싱 오류면 다른 meta를 덮지 않고 중단한다. */
  var next=JSON.stringify(mm);
  localStorage.setItem(MKEY,next);
  var stored=localStorage.getItem(MKEY);
  if(stored!==next){var se=new Error('경기 준비표 닫기 저장을 확인하지 못했습니다');se.psCode='match_ready_invalidate';throw se;}
  var chk=JSON.parse(stored||'null');
  if(chk&&chk.r&&Object.prototype.hasOwnProperty.call(chk.r,MATCH_KEY)){
    var e=new Error('경기 준비표를 닫지 못했습니다');e.psCode='match_ready_invalidate';throw e;
  }
  return true;
}
function matchReadyCommit(m,marker){
  if(!marker||typeof marker!=='object')throw new Error('경기 준비표 형식 오류');
  /* 전체 sync meta를 미리 확정하지 않고, 최신 persisted meta의 r 한 칸만 갱신한다.
     그래야 뒤의 library 단계가 실패해도 다른 키의 h/c를 거짓 성공 처리하지 않는다. */
  var latest=meta();latest.r=latest.r||{};latest.r[MATCH_KEY]=marker;
  localStorage.setItem(MKEY,JSON.stringify(latest));
  var chk=JSON.parse(localStorage.getItem(MKEY)||'null'),got=chk&&chk.r&&chk.r[MATCH_KEY];
  if(!got||String(got.w||'')!==String(marker.w||'')||got.present!==marker.present||String(got.h||'')!==String(marker.h||'')){
    var e=new Error('경기 준비표 저장을 확인하지 못했습니다');e.psCode='match_ready_commit';throw e;
  }
  m.r=m.r||{};m.r[MATCH_KEY]=marker;
  matchReadyPending=false;
  return true;
}
/* 이 키가 지금 몇 항목인지 기억해 둔다 — 다음 회차 출고 검사의 '전(前)' 값. 못 세는 값은 기억하지 않는다. */
function nSet(m,k,v){ try{ var n=psCount(v); if(n==null)delete m.n[k]; else m.n[k]=n; }catch(_){} }
function hash(s){ if(s==null)return ''; var h=5381,i=s.length; while(i)h=(h*33)^s.charCodeAt(--i); return String(h>>>0)+':'+s.length; }
/* ── 주간 일정 날짜 단위 병합 ──
   process_coach_v1 은 일정 전체가 키 하나라, 코치 둘이 서로 다른 요일을 고쳐도 문서 전체가 충돌했다.
   마지막 동기화본(base)을 이 기기에 남겨 두고, 충돌 시 날짜(칸) 단위 3-way 병합:
   한쪽만 바뀐 날은 그쪽을, 양쪽 다 바뀐 같은 날만 로컬(손에 든 기기) 승. */
/* 1.619 — 선수단·경기도 항목 단위로 병합한다.
   그전까지 이 둘은 **문서 통째 마지막 저장 승**이었다. 스태프 두 명이 같은 시간에 선수단을
   고치면 늦게 저장한 쪽이 이기고 먼저 저장한 쪽 작업은 통째로 사라졌다 — 경고도 없이.
   병합 대상 목록과 항목 id 는 아래 MERGE_LIST 에 적는다. */
/* ══ 1.628 · 항목 병합을 끈다 (사고 후 되돌림) ═══════════════════════════════
   2026-08-07 새벽, 이 병합이 **팀 선수단을 44명에서 76명으로 불렸다**(중복 29명).
   두 사본이 같은 선수를 **다른 id** 로 갖고 있으면 병합은 서로 다른 사람으로 보고 둘 다 남긴다.
   id 가 기기마다 새로 생기는 지금 구조(1.626 이 포지션에서 겪은 것과 같은 병)에서는
   '항목 단위 병합'이 안전하지 않다. 이름+등번호 같은 자연 열쇠로 겹침을 걸러야 하는데,
   그건 자료를 임의로 합치는 판단이라 급하게 넣을 일이 아니다.
   그래서 **일정만 남기고 되돌린다** — 일정은 날짜(칸) 라는 안정된 열쇠로 병합해 이 문제가 없다.
   선수단·명단·경기는 예전 규칙(충돌 시 이 기기 승, 서버본은 되돌리기용으로 보관)으로 돌아간다. */
var MERGE_KEYS={'process_coach_v1':1};
/* 2.742 — IDP는 사람별 행이지만 한 사람 안에서는 일지·목표·평가·코치 답글이 한 JSON에
   함께 산다. 두 기기가 다른 날짜/갈래를 고치면 whole-row LWW가 한쪽을 지웠다.
   동적 키도 마지막으로 서버와 확인한 exact raw(base)를 보관해, 그 base가 현재 확정 hash와
   맞을 때만 3-way 병합한다. local 키(비로그인)는 클라우드 대상이 아니다. */
function isMergeBaseKey(k){return !!(MERGE_KEYS[k]||isIdpPrivateKey(k)||isIdpPubKey(k));}
/* 2.340 — **전환 때 메타를 지우면 안 되는 키**. 이 둘은 pull 에 '병합 가드'가 있어서
   메타(마지막 확정 hash)가 없으면 병합 대신 **server-wins** 로 빠진다 — 아래 3.2 참조. */
var SWITCH_META_KEEP={'process_coach_v1':1,'cs_team_matches_v1':1};
var MERGE_LIST={};
var SCHEDULE_KEY='process_coach_v1';

/* base(마지막으로 동기화된 본) · 내 것 · 서버 것 셋을 항목 id 로 맞대어 병합한다.
   판단 규칙은 일정 병합과 같다:
     · 한쪽만 고친 항목  → 고친 쪽
     · 양쪽 다 고친 항목  → 손에 든 기기(로컬) 승
     · 한쪽에서 지운 항목 → 반대쪽이 그대로면 삭제를 존중, 반대쪽이 고쳤으면 살린다
   base 가 없으면(처음 만나는 키) 삭제를 판정할 수 없다 — 그때는 아무것도 지우지 않는다. */
function mergeByIdDoc(baseStr,locStr,srvStr,listKey,idKey){
  try{
    var b=baseStr?JSON.parse(baseStr):null, l=JSON.parse(locStr), s=JSON.parse(srvStr);
    if(!l||!s||!Array.isArray(l[listKey])||!Array.isArray(s[listKey])) return null;
    var hasBase=!!(b&&Array.isArray(b[listKey]));
    function idx(arr){ var o={}; (arr||[]).forEach(function(x){ var id=x&&x[idKey]; if(id!=null)o[String(id)]=JSON.stringify(x); }); return o; }
    var bi=hasBase?idx(b[listKey]):{}, li=idx(l[listKey]), si=idx(s[listKey]);
    /* 순서는 내 화면 기준으로 두고, 서버에만 있는 항목을 뒤에 붙인다 —
       명단 순서는 코치가 직접 맞춰 둔 것이라 함부로 흔들면 안 된다. */
    var order=[], seen={};
    (l[listKey]||[]).forEach(function(x){ var id=x&&x[idKey]; if(id!=null&&!seen[id]){seen[id]=1;order.push(String(id));} });
    (s[listKey]||[]).forEach(function(x){ var id=x&&x[idKey]; if(id!=null&&!seen[id]){seen[id]=1;order.push(String(id));} });
    var out=[];
    order.forEach(function(id){
      var L=li[id], S=si[id], B=bi[id];
      if(L&&!S){ if(hasBase&&B&&B===L) return;            /* 서버가 지웠고 나는 그대로 → 삭제 수용 */
                 out.push(JSON.parse(L)); return; }
      if(!L&&S){ if(hasBase&&B&&B===S) return;            /* 내가 지웠고 서버는 그대로 → 삭제 유지 */
                 out.push(JSON.parse(S)); return; }
      if(!L&&!S) return;
      if(L===S){ out.push(JSON.parse(S)); return; }
      if(B&&B===S){ out.push(JSON.parse(L)); return; }    /* 나만 고침 */
      if(B&&B===L){ out.push(JSON.parse(S)); return; }    /* 서버만 고침 */
      out.push(JSON.parse(L));                            /* 양쪽 다 고침 → 로컬 승 */
    });
    var doc=JSON.parse(srvStr);                           /* 목록 밖 값은 서버본 바탕 */
    Object.keys(l).forEach(function(kk){                  /* 단, 나만 바꾼 윗단 값은 내 것 */
      if(kk===listKey) return;
      var lv=JSON.stringify(l[kk]), sv=JSON.stringify(s[kk]), bv=b?JSON.stringify(b[kk]):undefined;
      if(lv!==sv && bv!==undefined && bv===sv) doc[kk]=l[kk];
    });
    doc[listKey]=out;
    return JSON.stringify(doc);
  }catch(_){ return null; }
}
/* 1.658 — 병합 base는 워크스페이스별 자료이면서 일정 원문 전체와 거의 같은 크기다.
   localStorage에 일정+base 두 벌을 두면 iPad의 약 5MB 한도가 곧 찬다. 화면은 base를
   직접 읽지 않으므로 IDB에 두고, 동기 호출부에는 미리 채운 메모리 값을 돌려준다. */
var syncBaseMem={};
var IDP_BASE_TAG='PSIDPBASE1:';
/* 2.921 — «기준본은 있지만 어느 판인지 모름». 봉투는 맞지만 항목이 없어 어떤 확정 hash 와도 맞지 않는다
   (syncBaseHas 는 참, syncBaseGet 은 null) — IDP 는 그 키만 건너뛰고 일지에서 정확한 기준본을 찾는다. */
var SYNC_BASE_UNTRUSTED=IDP_BASE_TAG+'{"v":1}',syncBaseConflictSeen={};
function syncBaseKey(k,widArg){var wid='';if(arguments.length>1)wid=String(widArg||'');else try{wid=localStorage.getItem('ps_active_ws')||'';}catch(_){}return 'ps_sync_base_'+(wid?(wid+'_'):'')+k;}
function syncBaseOldKey(k){return 'ps_sync_base_'+k;}
function syncBaseCacheClear(){syncBaseMem={};}
function syncBaseStored(k,widArg){
  var key=arguments.length>1?syncBaseKey(k,widArg):syncBaseKey(k);
  if(Object.prototype.hasOwnProperty.call(syncBaseMem,key))return syncBaseMem[key];
  /* IDB가 없는 구형 브라우저만 동기 localStorage 폴백을 계속 쓴다. */
  try{return localStorage.getItem(key);}catch(_){return null;}
}
function idpBaseEnvelope(stored){
  if(typeof stored!=='string'||stored.indexOf(IDP_BASE_TAG)!==0)return null;
  try{
    var e=JSON.parse(stored.slice(IDP_BASE_TAG.length));if(!e||e.v!==1)return null;
    function entry(x){if(!x||typeof x.r!=='string')return null;var actual=hash(x.r);
      if(Object.prototype.hasOwnProperty.call(x,'h')&&String(x.h)!==actual)return null;
      return {r:x.r,h:actual,u:+x.u||0};}
    return {c:entry(e.c),p:entry(e.p)};
  }catch(_){return null;}
}
function idpBasePickEntry(k,stored,m0){
  if(stored==null)return null;
  var env=idpBaseEnvelope(stored),entries=env?[env.c,env.p]:[{r:String(stored),h:hash(String(stored)),u:0}];
  m0=m0||meta();var hasH=!!(m0&&m0.h&&Object.prototype.hasOwnProperty.call(m0.h,k)),hasC=!!(m0&&m0.c&&Object.prototype.hasOwnProperty.call(m0.c,k));
  var mh=hasH?String(m0.h[k]||''):'';
  if(hasH&&mh){for(var i=0;i<entries.length;i++){if(entries[i]&&entries[i].h===mh)return entries[i];}}
  /* 워크스페이스를 다시 여는 첫 회차에는 목적지 meta가 없지만, 목적지 id가 들어간
     aux current는 이전 서버 확인 뒤에만 만들어진다. synthetic empty-base보다 이 공통
     조상을 써야 삭제한 일지/목표가 옛 서버 항목으로 부활하지 않는다. */
  if(!hasH&&!hasC)return entries[0]||entries[1]||null;
  return null;
}
function syncBaseHas(k,widArg){return isMergeBaseKey(k)&&(arguments.length>1?syncBaseStored(k,widArg):syncBaseStored(k))!=null;}
function syncBaseGet(k,widArg,m0){
  if(!isMergeBaseKey(k))return null;
  var stored=arguments.length>1?syncBaseStored(k,widArg):syncBaseStored(k);
  if(isIdpPrivateKey(k)||isIdpPubKey(k)){var e=idpBasePickEntry(k,stored,m0||meta());return e?e.r:null;}
  return stored;
}
function syncBaseStore(k,v,widArg){
  if(!isMergeBaseKey(k))return Promise.resolve(true);
  var key=arguments.length>2?syncBaseKey(k,widArg):syncBaseKey(k),raw=v==null?null:String(v);syncBaseMem[key]=raw;
  try{localStorage.removeItem(syncBaseOldKey(k));}catch(_){}
  if(window.PSStorage&&PSStorage.auxSet){
    var p=PSStorage.auxSet(key,raw);
    /* IDB 실패 때 현재 탭의 기준본을 잃지는 않는다. 다만 PSStorage의 공유 장벽은
       실패를 그대로 기억해 다음 동기화·팀 전환이 안전 확인 없이 진행되지 않게 한다. */
    if(p&&p.catch)p.catch(function(e){
      try{if(raw==null)localStorage.removeItem(key);else localStorage.setItem(key,raw);}catch(_){}
      syncDiagnostic('sync-base-write',e);
    });
    return p;
  }
  try{if(raw==null)localStorage.removeItem(key);else localStorage.setItem(key,raw);return Promise.resolve(true);}
  catch(e){return Promise.reject(e);}
}
function syncBaseSet(k,v,widArg){return arguments.length>2?syncBaseStore(k,v,widArg):syncBaseStore(k,v);}
/* IDP base의 current/previous를 함께 저장한다. base가 먼저 저장된 뒤 meta exact 쓰기가
   실패하거나 탭이 닫혀도, 다음 회차는 아직 저장된 meta hash와 맞는 previous를 고른다. */
function syncIdpBaseSet(k,raw,metaH,metaC,widArg,m0){
  if(!(isIdpPrivateKey(k)||isIdpPubKey(k))||typeof raw!=='string')return Promise.reject(new Error('invalid IDP base commit'));
  var scoped=arguments.length>4,stored=scoped?syncBaseStored(k,widArg):syncBaseStored(k),old=idpBasePickEntry(k,stored,m0||meta()),cur={r:raw,h:String(metaH||hash(raw)),u:+metaC||0};
  var env={v:1,c:cur};if(old&&!(old.h===cur.h&&old.r===cur.r))env.p=old;
  return scoped?syncBaseStore(k,IDP_BASE_TAG+JSON.stringify(env),widArg):syncBaseStore(k,IDP_BASE_TAG+JSON.stringify(env));
}
function syncIdpBaseCompact(k,m0,widArg){
  var scoped=arguments.length>2,stored=scoped?syncBaseStored(k,widArg):syncBaseStored(k),env=idpBaseEnvelope(stored);if(!env||!env.c)return Promise.resolve(true);
  var chosen=idpBasePickEntry(k,stored,m0);if(!chosen||chosen.h!==env.c.h||chosen.r!==env.c.r)return Promise.resolve(true);
  return scoped?syncBaseStore(k,IDP_BASE_TAG+JSON.stringify({v:1,c:env.c}),widArg):syncBaseStore(k,IDP_BASE_TAG+JSON.stringify({v:1,c:env.c}));
}
/* A cancelled legacy switch may have restored old meta after compacting its
   IDP base. Recover only that EXACT confirmed hash+server version from the
   owner-scoped immutable journal. This primes memory, never rewrites content
   or ACKs pending edits. Ordinary merge/CAS must still complete afterwards. */
function syncIdpJournalPrime(wid,m0){
  if(typeof autosaveEnabled!=='function'||!autosaveEnabled()||typeof autosaveJournal!=='function')return Promise.resolve();
  var ctx=autosaveContext(wid);if(!ctx)return Promise.resolve();
  var keys=Object.keys(m0.h||{}).filter(function(k){return (isIdpPrivateKey(k)||isIdpPubKey(k))&&m0.h[k]&&
    Number.isSafeInteger(m0.c&&m0.c[k])&&m0.c[k]>=0&&syncBaseHas(k,wid)&&syncBaseGet(k,wid,m0)==null;});
  return Promise.all(keys.map(function(k){
    var stored=syncBaseStored(k,wid),h=m0.h[k],c=m0.c[k];
    return autosaveJournal(wid).base(ctx,k,h,c).then(function(raw){
      var now=autosaveContext(wid),latest=meta();
      if(!now||JSON.stringify(now)!==JSON.stringify(ctx)||!latest.h||latest.h[k]!==h||!latest.c||latest.c[k]!==c||syncBaseStored(k,wid)!==stored)return;
      if(typeof raw!=='string'||hash(raw)!==h||!idpRawMergeable(k,raw))return;
      var env=idpBaseEnvelope(stored),entry={r:raw,h:h,u:c};
      syncBaseMem[syncBaseKey(k,wid)]=IDP_BASE_TAG+JSON.stringify({v:1,c:env&&env.c||entry,p:entry});
      syncDiagnostic('idp-base-history-recovered');
    }).catch(function(e){syncDiagnostic('idp-base-history-read',e);});
  }));
}
function syncBasePrimeAll(widArg,m0){
  var scoped=arguments.length>0,currentWid='';
  if(scoped)currentWid=String(widArg||'');else try{currentWid=localStorage.getItem('ps_active_ws')||'';}catch(_){}
  var active=scoped?syncBaseKey(SCHEDULE_KEY,currentWid):syncBaseKey(SCHEDULE_KEY),old=syncBaseOldKey(SCHEDULE_KEY),keys=[active];
  var currentPrefix='ps_sync_base_'+(currentWid?(currentWid+'_'):'');
  try{
    localStorage.removeItem(old);                 /* 출처를 모르는 1.641 이전 전역 기준본은 사용 금지 */
    for(var i=0;i<localStorage.length;i++){
      var key=localStorage.key(i);
      if(key&&key.indexOf('ps_sync_base_')===0&&key!==old&&keys.indexOf(key)<0)keys.push(key);
      /* IDP base는 IDB에 있어 localStorage를 훑는 것만으로는 발견되지 않는다. 현재 화면에
         실재하는 동적 키에서 aux key를 다시 만든다. */
      if(isIdpPrivateKey(key)||isIdpPubKey(key)){var dk=scoped?syncBaseKey(key,currentWid):syncBaseKey(key);if(keys.indexOf(dk)<0)keys.push(dk);}
    }
    /* 캐시 정리 뒤 로컬 행이 아직 preload 전이어도, 이 워크스페이스에서 확정했던 동적 키는
       meta hash에 남아 있다. 동시 편집 판정 전에 그 기준본도 반드시 연다. */
    var bm=m0||meta(),bh=bm&&bm.h||{};Object.keys(bh).forEach(function(k){
      if(isIdpPrivateKey(k)||isIdpPubKey(k)){var dk=scoped?syncBaseKey(k,currentWid):syncBaseKey(k);if(keys.indexOf(dk)<0)keys.push(dk);}
    });
  }catch(_){}
  /* aux(IDB)는 같은 브라우저의 다른 탭과 공유되지만 이 메모리 캐시는 탭별이다.
     현재 팀의 base를 한 번만 읽으면 다른 탭이 base+meta를 전진시킨 뒤에도 이 탭은
     오래된 base로 병합 판단을 해 일정/IDP 로컬 편집을 서버본으로 덮을 수 있다.
     현재 팀 것은 매 회차 다시 읽고, 과거 팀의 이관용 base만 캐시한다. */
  keys=keys.filter(function(k){
    var current=(k===active||k.indexOf(currentPrefix)===0);
    return current||!Object.prototype.hasOwnProperty.call(syncBaseMem,k);
  });
  if(!keys.length)return Promise.resolve(true);
  if(!(window.PSStorage&&PSStorage.auxGet)){
    keys.forEach(function(k){try{syncBaseMem[k]=localStorage.getItem(k);}catch(_){syncBaseMem[k]=null;}});
    return syncIdpJournalPrime(currentWid,m0||meta()).then(function(){return true;});
  }
  /* 현재 팀은 병합 전에 반드시 준비한다. 예전에 열었던 다른 팀 base도 함께 옮겨
     localStorage에 팀 수만큼 큰 문자열이 누적되지 않게 하되, 그 팀의 충돌은 현재 sync를 막지 않는다. */
  return Promise.all(keys.map(function(key){
    return PSStorage.auxGet(key,function(legacy,disk){
      if(key!==active&&key.indexOf(currentPrefix)!==0)return null;
      var k=key.slice(currentPrefix.length),snapshot=m0||meta(),h=snapshot&&snapshot.h&&snapshot.h[k];
      if(!h)return null;
      function ancestor(raw){
        if(isIdpPrivateKey(k)||isIdpPubKey(k)){var entry=idpBasePickEntry(k,raw,snapshot);return entry&&entry.h===h?entry.r:null;}
        return hash(raw)===h?raw:null;
      }
      var a=ancestor(legacy),b=ancestor(disk);
      /* Conflicting hashes/ancestors cannot authorize a merge. Equal ancestors
         in different IDP envelopes are safe; retain both original envelopes. */
      if(a!=null&&b!=null&&a!==b)return null;
      return a!=null?legacy:b!=null?disk:null;
    }).then(function(v){syncBaseMem[key]=v==null?null:String(v);return true;}).catch(function(e){
      var legacy=null;try{legacy=localStorage.getItem(key);}catch(_){}
      var current=(key===active||key.indexOf(currentPrefix)===0);
      if(!current){syncDiagnostic('sync-base-prime-old-workspace',e);return false;}
      if(legacy!=null&&e&&e.name!=='StorageConflictError'&&e.name!=='StorageOwnerChangedError'){syncBaseMem[key]=legacy;return true;}
      /* 2.921 — 두 사본(localStorage·IDB)이 다르고 어느 쪽도 확정 hash 로 증명되지 않으면 예전엔 회차 전체를 막았다.
         현재 팀 기준본은 매 회차 다시 읽으므로 한 번 어긋나면 그 기기는 영구히 동기화가 멈췄다(sync_conflict·storage_copies_differ).
         이제 어느 쪽도 고르지 않고(누가 새것인지 추측하지 않는다) 두 사본은 디스크에 그대로 둔 채 이 키의 기준본만 «모름»으로 둔다.
         · 확정 meta 가 있으면 «있지만 믿을 수 없음» — 일정은 병합 대신 둘 다 보관(자료 확인), IDP 는 그 키만 건너뛰고
           일지(journal)에서 같은 hash·판본의 정확한 기준본을 찾는다(syncIdpJournalPrime).
         · meta 가 없으면(처음 여는 팀) 기준본 없음 — 기준본 없는 규칙(항목 합치기)으로.
         다음에 검증된 기준본을 쓰면(auxSet) legacy 사본이 지워져 저절로 풀린다. */
      if(e&&e.name==='StorageConflictError'){
        var ck=key.slice(currentPrefix.length),snap=m0||meta();
        var known=!!(snap&&((snap.h&&Object.prototype.hasOwnProperty.call(snap.h,ck))||(snap.c&&Object.prototype.hasOwnProperty.call(snap.c,ck))));
        syncBaseMem[key]=(known&&(isIdpPrivateKey(ck)||isIdpPubKey(ck)))?SYNC_BASE_UNTRUSTED:null;
        if(!syncBaseConflictSeen[key]){syncBaseConflictSeen[key]=1;syncDiagnostic('sync-base-copies-differ',e);}
        return true;
      }
      throw e;
    });
  })).then(function(){return syncIdpJournalPrime(currentWid,m0||meta());}).then(function(){return true;});
}
function syncBaseReady(){
  return (window.PSStorage&&PSStorage.auxReady)?PSStorage.auxReady():Promise.resolve(true);
}
function normalizeCoachDocument(raw){
  try{
    var doc=JSON.parse(raw);if(!doc||typeof doc.weeks!=='object')return null;
    var td=null;try{td=window.PSSchedule&&window.PSSchedule.mondayOf?window.PSSchedule.mondayOf():null;}catch(_){}
    if(!td){td=new Date();td.setHours(0,0,0,0);td.setDate(td.getDate()-((td.getDay()+6)%7));}
    var tam=td.getFullYear()+'-'+String(td.getMonth()+1).padStart(2,'0')+'-'+String(td.getDate()).padStart(2,'0');
    if(doc.anchorMonday===tam)return raw;
    var had=null,m=String(doc.anchorMonday||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if(m){had=new Date(+m[1],+m[2]-1,+m[3]);had.setHours(0,0,0,0);if(had.getDay()!==1)return null;}
    if(had){
      var delta=Math.round((td-had)/604800000),moved={};
      Object.keys(doc.weeks).forEach(function(k){var n=parseInt(k,10);moved[isNaN(n)?k:String(n-delta)]=doc.weeks[k];});
      doc.weeks=moved;
    }
    doc.anchorMonday=tam;
    return JSON.stringify(doc);
  }catch(_){return null;}
}
function scheduleRevOf(raw){
  try{var n=+(JSON.parse(raw||'null')||{}).scheduleRev;return Number.isFinite(n)&&n>=0?Math.floor(n):0;}catch(_){return 0;}
}
function scheduleWriteAllowed(){
  try{
    if(!isTeamWs())return true;
    var s=getSess(),w=activeWsObj();if(!s||!s.uid)return false;
    if(w&&w.role==='owner')return true;
    var p=JSON.parse(permsRaw()||'null');if(!p)return false;
    var me=p.members&&p.members[s.uid],role=(me&&me.role)||p.defaultRole||'player';
    return role==='admin'||role==='executive'||(role==='staff'&&(p.schedEdit==='staff'||[].concat(me&&me.scopes||[]).indexOf('schedule')>=0));
  }catch(_){return false;}
}
function scheduleTokenNew(){
  try{
    if(window.crypto&&crypto.getRandomValues){
      var a=new Uint8Array(16);crypto.getRandomValues(a);
      return Array.prototype.map.call(a,function(x){return x.toString(16).padStart(2,'0');}).join('');
    }
  }catch(_){}
  /* 토큰은 비밀이 아니라 판본의 고유 표식이다. 오래된 WebView의 최후 폴백도
     서버가 요구하는 16자 이상을 만족하고, 같은 밀리초의 두 저장을 구분한다. */
  return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
}
function scheduleTokenValid(v){return typeof v==='string'&&v.length>=16&&v.length<=128;}
/* scheduleRev는 로컬 저장 횟수가 아니라 서버 커밋 번호다. 마지막으로 확인한
   서버/base의 정확히 +1만 새 커밋으로 보내 SQL 트리거가 원자 CAS를 할 수 있게 한다. */
/* 2.587 — 서버 구조 검사(ps_1644_schedule_structure_ok)와 같은 규칙으로 **올리기 전에 수선**한다.
   mid 가 중복된 일정 문서는 구조 검사에서 떨어져 그 팀의 모든 일정 저장이 거부됐다(9/3).
   규칙: 경기일(match 가 참값·board.sched='경기' 등)은 비어 있지 않은 문자열 mid 가 있어야 하고, 문서 안 모든 mid 는 유일해야 한다.
   첫 것은 두고 뒤의 중복·빈 값만 새 id — 경기 연결(sched:<mid>)은 첫 날이 그대로 지킨다. */
var __schedMidSeq=0;
function scheduleNewMid(){ __schedMidSeq++; return 'm'+Date.now().toString(36)+__schedMidSeq.toString(36)+Math.random().toString(36).slice(2,7); }
function scheduleStructureRepair(doc){
  try{
    if(!doc||typeof doc.weeks!=='object'||!doc.weeks)return 0;
    var truthy=function(v){ if(v==null)return false; if(typeof v==='boolean')return v; if(typeof v==='number')return v!==0; if(typeof v==='string')return v!==''; return true; };
    var isMatch=function(d){ var b=(d&&d.board)||{}; return !!(d&&(truthy(d.match)||b.sched==='경기'||b.type==='경기'||b.kind==='match')); };
    var seen={},fixed=0;
    Object.keys(doc.weeks).sort(function(x,y){return (+x)-(+y);}).forEach(function(wk){
      var arr=doc.weeks[wk]; if(!Array.isArray(arr))return;
      arr.forEach(function(d){
        if(!d||typeof d!=='object')return;
        var mid=d.mid, ok=(typeof mid==='string'&&mid.trim()!=='');
        if('mid' in d&&mid!=null&&!ok){ delete d.mid; fixed++; ok=false; }
        if(ok&&seen[mid]){ if(isMatch(d)){ d.mid=scheduleNewMid(); seen[d.mid]=1; } else delete d.mid; fixed++; return; }
        if(ok){ seen[mid]=1; return; }
        if(isMatch(d)){ d.mid=scheduleNewMid(); seen[d.mid]=1; fixed++; }
      });
    });
    if(fixed){ try{ syncDiagnostic('schedule-structure-repair',{psCode:'fixed_'+fixed}); }catch(_){} }
    return fixed;
  }catch(_){ return 0; }
}
function scheduleCommitRaw(raw,confirmedRaw){
  try{
    var doc=JSON.parse(raw);if(!doc||typeof doc.weeks!=='object')return null;
    scheduleStructureRepair(doc);   /* 2.587 */
    var confirmed=null;try{confirmed=JSON.parse(confirmedRaw||'null');}catch(_){}
    var baseRev=scheduleRevOf(confirmedRaw);
    var baseToken=(confirmed&&scheduleTokenValid(confirmed.scheduleToken))?confirmed.scheduleToken:'';
    /* 응답만 잃은 동일 커밋은 같은 토큰·원문으로 다시 보내야 한다. 매 재시도마다
       토큰을 바꾸면 서버는 이미 받은 저장을 새 저장으로 오해한다. */
    var retry=doc.scheduleRev===baseRev+1&&doc.scheduleBaseRev===baseRev
      &&String(doc.scheduleBaseToken||'')===baseToken&&scheduleTokenValid(doc.scheduleToken)
      &&doc.scheduleToken!==baseToken;
    doc.scheduleRev=baseRev+1;
    /* 1.644 — rev+1만으로는 '서버를 방금 받고도 base 없이 낡은 기기를 승리'시키는
       오류를 서버가 구분하지 못한다. 이 커밋이 어느 확정 판본 위에서 나왔는지도 함께 보내고,
       서버 트리거가 OLD.rev와 다시 맞대어 구 앱의 덮어쓰기를 막는다. */
    doc.scheduleBaseRev=baseRev;
    doc.scheduleBaseToken=baseToken;
    doc.scheduleToken=retry?doc.scheduleToken:scheduleTokenNew();
    delete doc.wk;delete doc.dayIdx;
    return JSON.stringify(doc);
  }catch(_){return null;}
}
/* ══ 2.629 · 같은 날짜도 묻지 않고 합친다 ═══════════════════════════════════════
   사용자 "자꾸 묻는 게 별로 — 더 좋은 방법". 날짜 단위 3-way 에서 «둘 다 변경 → 로컬 승»이던 칸을 항목 단위로 내려가 합친다:
   한쪽만 고친 항목은 그대로 합쳐지고(예: 아이패드는 토요일 경기 시간, 데스크톱은 토요일 훈련 메모), 정말 같은 항목을 둘이 다르게
   고쳤을 때만 **나중에 저장한 쪽(editedAt)** 이 이긴다. 진 쪽 기기에는 «아이패드가 토요일 경기를 먼저 바꿨어요 · 내 것으로 되돌리기» 한 줄(24시간).
   묻는 화면은 없다. 배열은 id 가 있으면 id 로, 없고 길이가 같으면 자리로, 아니면 이긴 쪽 통째. */
function deepMerge3(b,l,s,preferLocal,path,conf){
  var lj=JSON.stringify(l===undefined?null:l), sj=JSON.stringify(s===undefined?null:s), bj=(b===undefined)?null:JSON.stringify(b===undefined?null:b);
  if(lj===sj)return l;
  if(bj!=null&&sj===bj)return l;          /* 로컬만 변경 */
  if(bj!=null&&lj===bj)return s;          /* 서버만 변경 */
  var lo=l&&typeof l==='object', so=s&&typeof s==='object';
  if(lo&&so&&Array.isArray(l)===Array.isArray(s)){
    if(Array.isArray(l)){
      if(/^w-?\d+\.[0-6]\.trainings$/.test(path))return window.PSScheduleRecovery.merge(b,l,s,preferLocal,path,conf,deepMerge3);
      var hasId=l.length&&s.length&&l.every(function(x){return x&&typeof x==='object'&&x.id!=null;})&&s.every(function(x){return x&&typeof x==='object'&&x.id!=null;});
      if(hasId){
        var bi={}; (Array.isArray(b)?b:[]).forEach(function(x){ if(x&&x.id!=null)bi[x.id]=x; });
        var li={}, si={}; l.forEach(function(x){li[x.id]=x;}); s.forEach(function(x){si[x.id]=x;});
        var order=(preferLocal?l:s).map(function(x){return x.id;}); (preferLocal?s:l).forEach(function(x){ if(order.indexOf(x.id)<0)order.push(x.id); });
        var out=[]; order.forEach(function(id){
          var inL=Object.prototype.hasOwnProperty.call(li,id), inS=Object.prototype.hasOwnProperty.call(si,id), inB=Object.prototype.hasOwnProperty.call(bi,id);
          if(inL&&inS)out.push(deepMerge3(bi[id],li[id],si[id],preferLocal,path+'['+id+']',conf));
          else if(inL&&!inS){ if(inB&&JSON.stringify(li[id])===JSON.stringify(bi[id]))return; out.push(li[id]); }   /* 서버가 지웠고 나는 안 고침 → 지움 */
          else if(!inL&&inS){ if(inB&&JSON.stringify(si[id])===JSON.stringify(bi[id]))return; out.push(si[id]); }   /* 내가 지웠고 서버는 안 고침 → 지움 */
        });
        return out;
      }
      if(l.length===s.length){ var arr=[]; for(var i=0;i<l.length;i++)arr.push(deepMerge3(Array.isArray(b)?b[i]:undefined,l[i],s[i],preferLocal,path+'['+i+']',conf)); return arr; }
      if(conf)conf.push({path:path,mine:l,theirs:s,winner:preferLocal?'l':'s'});
      return preferLocal?l:s;
    }
    var keys={}; Object.keys(l).forEach(function(k){keys[k]=1;}); Object.keys(s).forEach(function(k){keys[k]=1;});
    var o={}; Object.keys(keys).forEach(function(k){
      var v=deepMerge3(b&&typeof b==='object'&&!Array.isArray(b)?b[k]:undefined,l[k],s[k],preferLocal,path+'.'+k,conf);
      if(v!==undefined)o[k]=v;
    });
    return o;
  }
  if(conf)conf.push({path:path,mine:l,theirs:s,winner:preferLocal?'l':'s'});
  return preferLocal?l:s;                  /* 같은 잎을 둘이 다르게 → 나중에 저장한 쪽 */
}
/* ══ 2.742 · IDP 날짜·ID·리비전 3-way 병합 ════════════════════════════════════════
   일반 deepMerge3는 일정의 고정 7칸 배열을 위해 만들어져, base에 없던 object key와
   길이가 달라진 구형 배열을 IDP에 그대로 쓰면 추가가 사라지거나 목록이 통째로 이긴다.
   IDP 전용 규칙은 다음만 자동으로 합친다.
   · object map: 날짜/주/경기/질문 key별
   · object array: 모든 항목에 공통으로 있는 안정 키(id/revision/wk/date/d/start/ts/at)별
   · primitive array: base 대비 추가·삭제 set 병합
   · 내 방향: 최신 revision을 본문으로, 밀린 revision도 history에 보존
   기준본·v1 모양이 확실하지 않으면 호출자가 서버본을 받고 로컬본은 rescue에 남긴다. */
function idpJson(v){try{return JSON.stringify(v);}catch(_){return null;}}
function idpSame(a,b){var aj=idpJson(a),bj=idpJson(b);return aj!==null&&aj===bj;}
function idpObj(v){return !!(v&&typeof v==='object'&&!Array.isArray(v));}
function idpClone(v){try{return JSON.parse(JSON.stringify(v));}catch(_){return v;}}
/* 구버전 팀 cloud에 남아 있던 imgNotes를 빈 배열로 정리할 때도 마지막 사본은
   이 기기에 남긴다. 같은 안정 id는 현재 기기 것을 우선하고, id가 없는 구형 항목은
   내용이 정확히 같은 것만 중복 제거한다. cloud에는 아래와 별개로 항상 []만 보낸다. */
function idpImageUnion(arrs){
  var out=[],seen={};
  (arrs||[]).forEach(function(arr){if(!Array.isArray(arr))return;arr.forEach(function(x){
    /* 이미지 노트는 같은 날짜에도 여러 장일 수 있다. 명시 id만 동일 항목으로 보고,
       id 없는 구형 항목은 전체 JSON이 정확히 같은 경우에만 중복으로 본다. */
    var key='';if(idpObj(x)&&x.id!=null&&String(x.id)!=='')key='s:id:'+typeof x.id+':'+String(x.id);
    if(!key){var raw=idpJson(x);key='j:'+String(raw);}
    if(seen[key])return;seen[key]=1;out.push(idpClone(x));
  });});return out;
}
function idpRawMergeable(k,raw){
  try{var o=JSON.parse(raw);if(!idpObj(o))return false;if(isIdpPrivateKey(k))return o.v===1&&(!Object.prototype.hasOwnProperty.call(o,'imgNotes')||Array.isArray(o.imgNotes));
    if(isIdpPubKey(k))return !Object.prototype.hasOwnProperty.call(o,'v')||o.v===1;return false;
  }catch(_){return false;}
}
/* 팀 private 문서의 cloud 모양은 가져오기 검증과 평상시 동기화가 반드시 같아야 한다.
   imgNotes 누락은 구형 v1로 보고 빈 배열을 명시하지만, 비배열은 고쳐 쓰지 않고 멈춘다. */
function idpTeamCloudRaw(raw){
  try{var o=JSON.parse(raw);if(!idpObj(o)||o.v!==1)return null;
    if(Object.prototype.hasOwnProperty.call(o,'imgNotes')&&!Array.isArray(o.imgNotes))return null;
    o.imgNotes=[];return JSON.stringify(o);
  }catch(_){return null;}
}
/* noticeSeen is app-maintained read state, not an authored IDP field.
   No ancestor is needed only when ALL remaining cloud content is identical.
   Keep team image notes local and use the ordinary server CAS for the marker. */
function idpReadStateMerge(k,localRaw,serverRaw,teamW){
  if(!isIdpPrivateKey(k)||!idpRawMergeable(k,localRaw)||!idpRawMergeable(k,serverRaw))return null;
  try{
    var originalLocal=JSON.parse(localRaw),originalServer=JSON.parse(serverRaw);
    var l=JSON.parse(teamW?idpTeamCloudRaw(localRaw):localRaw),r=JSON.parse(teamW?idpTeamCloudRaw(serverRaw):serverRaw);
    var own=Object.prototype.hasOwnProperty,hasL=own.call(l,'noticeSeen'),hasR=own.call(r,'noticeSeen');
    if((hasL&&(!Number.isFinite(l.noticeSeen)||l.noticeSeen<0))||(hasR&&(!Number.isFinite(r.noticeSeen)||r.noticeSeen<0)))return null;
    var seen=Math.max(hasL?l.noticeSeen:0,hasR?r.noticeSeen:0);
    delete l.noticeSeen;delete r.noticeSeen;if(!idpSame(l,r))return null;
    if(hasL||hasR)r.noticeSeen=seen;
    var cloud=JSON.stringify(r);
    if(teamW)r.imgNotes=idpImageUnion([originalLocal.imgNotes,originalServer.imgNotes]);
    return {local:JSON.stringify(r),cloud:cloud};
  }catch(_){return null;}
}
function idpStamp(v){
  if(!idpObj(v))return 0;
  var n=0;['updatedAt','tAt','hAt','ts','at'].forEach(function(k){
    var x=v[k],q=+x;if(!q&&typeof x==='string'){var d=Date.parse(x);if(!isNaN(d))q=d;}
    if(Number.isFinite(q)&&q>n)n=q;
  });return n;
}
function idpArrayIdentity(arrs){
  var all=[];(arrs||[]).forEach(function(a){if(Array.isArray(a))a.forEach(function(x){all.push(x);});});
  if(!all.length||!all.every(idpObj))return null;
  var cand=['id','revision','wk','date','d','start','ts','at'];
  for(var c=0;c<cand.length;c++){
    var key=cand[c],ok=all.every(function(x){return x[key]!=null&&String(x[key])!=='';});if(!ok)continue;
    ok=(arrs||[]).every(function(a){if(!Array.isArray(a))return true;var seen={};return a.every(function(x){var k=typeof x[key]+':'+String(x[key]);if(seen[k])return false;seen[k]=1;return true;});});
    if(ok)return function(x){return typeof x[key]+':'+String(x[key]);};
  }
  return null;
}
function idpMergeNode(b,bh,l,lh,s,sh,preferLocal,path,conf){
  if(!lh&&!sh)return {has:false};
  if(lh&&sh&&idpSame(l,s))return {has:true,value:idpClone(l)};
  if(bh&&lh&&sh&&idpSame(s,b))return {has:true,value:idpClone(l)};
  if(bh&&lh&&sh&&idpSame(l,b))return {has:true,value:idpClone(s)};
  if(!lh||!sh){
    var present=lh?l:s;
    if(!bh)return {has:true,value:idpClone(present)};                 /* 한쪽의 새 항목 */
    if(idpSame(present,b))return {has:false};                         /* 반대쪽에서 삭제 */
    if(conf)conf.push({path:path,kind:'delete-edit'});                /* 삭제와 편집이면 자료를 살린다 */
    return {has:true,value:idpClone(present)};
  }
  var lo=l&&typeof l==='object',so=s&&typeof s==='object',sameKind=lo&&so&&Array.isArray(l)===Array.isArray(s);
  if(sameKind&&Array.isArray(l)){
    var baseArr=Array.isArray(b)?b:[],identity=idpArrayIdentity([baseArr,l,s]);
    if(identity){
      function map(a){var o={};(a||[]).forEach(function(x){o[identity(x)]=x;});return o;}
      var bm=map(baseArr),lm=map(l),sm=map(s),order=[],seen={},first=preferLocal?l:s,second=preferLocal?s:l;
      first.concat(second).forEach(function(x){var k=identity(x);if(!seen[k]){seen[k]=1;order.push(k);}});
      var out=[];order.forEach(function(k){
        var r=idpMergeNode(bm[k],Object.prototype.hasOwnProperty.call(bm,k),lm[k],Object.prototype.hasOwnProperty.call(lm,k),sm[k],Object.prototype.hasOwnProperty.call(sm,k),preferLocal,path+'['+k+']',conf);
        if(r.has)out.push(r.value);
      });return {has:true,value:out};
    }
    var primitive=l.concat(s).concat(baseArr).every(function(x){return x==null||typeof x!=='object';});
    if(primitive){
      function pkey(x){return typeof x+':'+idpJson(x);}function pset(a){var o={};(a||[]).forEach(function(x){o[pkey(x)]=x;});return o;}
      var bp=pset(baseArr),lp=pset(l),sp=pset(s),po=[],pseen={};(preferLocal?l:s).concat(preferLocal?s:l).forEach(function(x){var k=pkey(x);if(!pseen[k]){pseen[k]=1;po.push(k);}});
      var pa=[];po.forEach(function(k){var inB=Object.prototype.hasOwnProperty.call(bp,k),inL=Object.prototype.hasOwnProperty.call(lp,k),inS=Object.prototype.hasOwnProperty.call(sp,k);if((!inB&&(inL||inS))||(inB&&inL&&inS))pa.push(idpClone(inL?lp[k]:sp[k]));});
      return {has:true,value:pa};
    }
    if(conf)conf.push({path:path,kind:'unkeyed-array'});
    return {has:true,value:idpClone(preferLocal?l:s)};
  }
  if(sameKind){
    var ls=idpStamp(l),ss=idpStamp(s),childPrefer=ls&&ss?ls>=ss:preferLocal,keys={},outObj={};
    if(idpObj(b))Object.keys(b).forEach(function(k){keys[k]=1;});Object.keys(l).forEach(function(k){keys[k]=1;});Object.keys(s).forEach(function(k){keys[k]=1;});
    Object.keys(keys).forEach(function(k){
      var r=idpMergeNode(idpObj(b)?b[k]:undefined,idpObj(b)&&Object.prototype.hasOwnProperty.call(b,k),l[k],Object.prototype.hasOwnProperty.call(l,k),s[k],Object.prototype.hasOwnProperty.call(s,k),childPrefer,path+'.'+k,conf);
      if(r.has)outObj[k]=r.value;
    });return {has:true,value:outObj};
  }
  if(conf)conf.push({path:path,kind:'leaf'});
  return {has:true,value:idpClone(preferLocal?l:s)};
}
function idpVisionMerge(b,l,s,preferLocal,conf){
  var bh=idpObj(b),lh=idpObj(l),sh=idpObj(s),base=idpMergeNode(b,bh,l,lh,s,sh,preferLocal,'$.vision',conf);
  if(!lh||!sh||!base.has||!idpObj(base.value))return base;
  var lc=!bh||!idpSame(l,b),sc=!bh||!idpSame(s,b);if(!lc||!sc||idpSame(l,s))return base;
  var ls=idpStamp(l),ss=idpStamp(s),localWins=ls&&ss?ls>=ss:preferLocal,w=idpClone(localWins?l:s),lose=localWins?s:l;
  var hm=idpMergeNode(bh&&Array.isArray(b.history)?b.history:[],true,Array.isArray(l.history)?l.history:[],true,Array.isArray(s.history)?s.history:[],true,localWins,'$.vision.history',conf),hist=hm.has&&Array.isArray(hm.value)?hm.value:[];
  function add(x){if(!idpObj(x)||(!x.statement&&!(x.behaviors&&x.behaviors.length)))return;var rev=String(x.revision||''),raw=idpJson(x);if(hist.some(function(h){return rev?(String(h&&h.revision||'')===rev):idpJson(h)===raw;}))return;var cp=idpClone(x);delete cp.history;hist.push(cp);}
  add(lose);hist.sort(function(a,b){return idpStamp(a)-idpStamp(b);});w.history=hist.slice(-8);
  return {has:true,value:w};
}
function idpPublicFeedbackMerge(b,l,s,out,preferLocal){
  var fields=['id','playerId','playerName','updatedAt','updatedBy','praise','focus','question','nextAction','reviewDate'];
  function pick(x){var o={};fields.forEach(function(k){if(idpObj(x)&&Object.prototype.hasOwnProperty.call(x,k))o[k]=x[k];});return o;}
  var bp=pick(b),lp=pick(l),sp=pick(s),lc=!idpSame(lp,bp),sc=!idpSame(sp,bp);
  if(!lc||!sc||idpSame(lp,sp)||!lp.id||!sp.id||String(lp.id)===String(sp.id))return out;
  var localWins=idpStamp(lp)&&idpStamp(sp)?idpStamp(lp)>=idpStamp(sp):preferLocal,w=localWins?lp:sp,lose=localWins?sp:lp;
  fields.forEach(function(k){if(Object.prototype.hasOwnProperty.call(w,k))out[k]=idpClone(w[k]);else delete out[k];});
  var history=Array.isArray(out.history)?out.history.slice():[];
  if(!history.some(function(x){return x&&String(x.id||'')===String(lose.id||'');}))history.push(idpClone(lose));
  history.sort(function(a,b){return idpStamp(a)-idpStamp(b);});out.history=history.slice(-20);return out;
}
function idpMergeRaw(k,baseRaw,localRaw,serverRaw,teamW){
  try{
    var b=JSON.parse(baseRaw),l=JSON.parse(localRaw),s=JSON.parse(serverRaw),priv=isIdpPrivateKey(k),pub=isIdpPubKey(k);
    if(!idpObj(b)||!idpObj(l)||!idpObj(s)||(!priv&&!pub))return null;
    if(priv&&(!idpRawMergeable(k,baseRaw)||!idpRawMergeable(k,localRaw)||!idpRawMergeable(k,serverRaw)))return null;
    /* 공개 root는 지금 v가 없지만, 미래 판본을 v1 병합기가 고쳐 쓰지 않는다. */
    if(pub&&([b,l,s].some(function(x){return Object.prototype.hasOwnProperty.call(x,'v')&&x.v!==1;})))return null;
    var localImgs=null;
    /* cloud imgNotes는 정본이 아니지만, 이전 버전이 올린 server-only 항목을 scrub과
       동시에 버리면 복구할 곳이 없다. 현재 기기 우선 union을 로컬본에만 보존한다. */
    if(priv&&teamW){localImgs=idpImageUnion([l.imgNotes,s.imgNotes]);[b,l,s].forEach(function(x){x.imgNotes=[];});}
    /* 개인 문서는 선수 자신의 현재 입력을, 공유 공개본의 true-conflict는 서버를 기본 우선한다.
       updatedAt/at가 양쪽에 있으면 각 엔트리에서 더 늦은 쪽이 이 기본값을 대신한다. */
    var preferLocal=priv,conf=[],root=idpMergeNode(b,true,l,true,s,true,preferLocal,'$',conf);if(!root.has||!idpObj(root.value))return null;
    var out=root.value;
    if(priv){var vr=idpVisionMerge(b.vision,l.vision,s.vision,preferLocal,conf);if(vr.has)out.vision=vr.value;else delete out.vision;if(teamW)out.imgNotes=localImgs;}
    if(pub)out=idpPublicFeedbackMerge(b,l,s,out,preferLocal);
    /* 안정 키가 없는 object array는 항목 동일성을 증명할 수 없다. 한쪽 배열을 고르면
       다른 기기의 항목이 조용히 사라지므로 자동 push 대신 다음 판본까지 그대로 보류한다. */
    if(conf.some(function(c){return c&&c.kind==='unkeyed-array';}))return null;
    var localOut=JSON.stringify(out),cloudObj=idpClone(out);if(priv&&teamW)cloudObj.imgNotes=[];
    var cloudOut=JSON.stringify(cloudObj);if(!localOut||!cloudOut)return null;
    return {local:localOut,cloud:cloudOut,conflicts:conf};
  }catch(_){return null;}
}
/* 2.741→2.742 첫 회차처럼 아직 base가 없는 기기에서 양쪽이 이미 달라졌다면 삭제를
   추측할 수 없다. IDP의 안정 key만 보수적으로 합치고(삭제는 다음 base부터), 같은 잎은
   개인=현재 선수 입력·공개=서버를 따른다. malformed/v2는 null로 멈춘다. */
function idpMergeInitialRaw(k,localRaw,serverRaw,teamW){
  return idpMergeRaw(k,isIdpPrivateKey(k)?'{"v":1}':'{}',localRaw,serverRaw,teamW);
}
function idpMergeNeedsReview(merged){
  return !!(merged&&(merged.conflicts||[]).some(function(c){
    /* Two edits often carry different authors/times even when the actual fields
       merge cleanly. Only competing content needs a choice. */
    return c&&!/\.(?:updatedAt|updatedBy|tAt|hAt|ts|at|by|tBy|hBy)$/.test(c.path||'');
  }));
}
var MERGE_NOTE='ps_merge_note_v1',recoveryNotes=null;
function scheduleNotes(){
  if(!recoveryNotes)recoveryNotes=window.PSScheduleRecovery.create({
    key:SCHEDULE_KEY,notesKey:MERGE_NOTE,storage:localStorage,context:holdConflictContext,read:holdLocal,
    writable:function(c){return holdConflictCurrent(c)&&!workspaceSwitchGuardRead()&&scheduleWriteAllowed()&&!scheduleHeld();},
    commit:function(raw,next,current){
      var writes=[],guard={expectedIdb:raw};
      if(!kvWrite(SCHEDULE_KEY,next,writes,raw,guard,current))return false;
      return Promise.all(writes).then(function(results){
        return !guard.stale&&results.every(function(r){return !r||!r.stale;})&&localStorage.getItem(SCHEDULE_KEY)===next;
      });
    },
    notify:function(){window.dispatchEvent(new CustomEvent('ps-sync-state'));},
    report:function(e){syncDiagnostic('schedule-restore',e);},
    sync:function(){Promise.resolve(syncNow('merge-revert')).catch(function(e){syncDiagnostic('schedule-restore-sync',e);});}
  });
  return recoveryNotes;
}
function mergeNoteList(){return scheduleNotes().list();}
function mergeNoteDismiss(id){return scheduleNotes().dismiss(id);}
function mergeNoteAdd(k,conf,by,merged){return scheduleNotes().add(k,null,conf,by,merged);}
function mergeNoteRevert(id){return scheduleNotes().revert(id);}
/* 2.746 — 리뷰 과제는 날짜별 id 배열이다. 구버전의 필드 없음과 빈 배열은
   병합 안에서만 같은 값으로 취급한다. 평소 읽기/저장이나 다른 필드는 건드리지 않는다. */
function scheduleReviewActionsPrepare(docs){
  var own=Object.prototype.hasOwnProperty,present=Object.create(null),days=[],found=false;
  (docs||[]).forEach(function(doc){
    var seen=Object.create(null);
    if(!doc||!doc.weeks||typeof doc.weeks!=='object')return;
    Object.keys(doc.weeks).forEach(function(wk){
      var week=doc.weeks[wk];if(!Array.isArray(week))return;
      week.forEach(function(day,di){
        if(!day||typeof day!=='object'||Array.isArray(day))return;
        var key=wk+':'+di;days.push(day);
        if(!own.call(day,'reviewActions'))return;
        found=true;present[key]=true;
        var rows=day.reviewActions,valid=Array.isArray(rows);
        if(valid)rows.forEach(function(row){
          if(!row||typeof row!=='object'||Array.isArray(row)||typeof row.id!=='string'||
             !row.id.trim()||row.id!==row.id.trim()||row.id.length>160||
             row.id==='__proto__'||row.id==='constructor'||row.id==='prototype'||seen[row.id])valid=false;
          else seen[row.id]=true;
        });
        if(!valid){
          var error=new Error('일정 훈련 과제의 식별 정보를 확인할 수 없습니다');
          error.psScheduleReviewActions=true;error.psCode='sync_storage';error.psStage='schedule-review-actions-merge';
          throw error; // null로 삼키면 호출자가 서버 승리 fallback으로 로컬을 덮는다.
        }
      });
    });
  });
  if(!found)return null;
  days.forEach(function(day){if(!own.call(day,'reviewActions'))day.reviewActions=[];});
  return present;
}
function scheduleReviewActionsFinish(doc,present){
  if(!present||!doc||!doc.weeks)return;
  Object.keys(doc.weeks).forEach(function(wk){
    var week=doc.weeks[wk];if(!Array.isArray(week))return;
    week.forEach(function(day,di){
      if(day&&!present[wk+':'+di]&&Array.isArray(day.reviewActions)&&!day.reviewActions.length)delete day.reviewActions;
    });
  });
}
function mergeCoachWeeks(baseStr,locStr,srvStr){
  try{
    var b=baseStr?JSON.parse(baseStr):null,l=JSON.parse(locStr),s=JSON.parse(srvStr);
    if(!l||!s||typeof l.weeks!=='object'||typeof s.weeks!=='object')return null;
    /* 1.499 — 앵커(기준 월요일)가 다른 두 본을 주차 숫자 그대로 섞으면 일정이 통째로 밀린다(2주 밀림 사고).
       병합 전에 세 본을 가장 늦은 앵커 기준으로 주차 키를 평행이동해 정규화한다. */
    (function(){
      function pAM(x){var m=x&&String(x.anchorMonday||"").match(/^(\d{4})-(\d{2})-(\d{2})$/);if(!m)return null;var d=new Date(+m[1],+m[2]-1,+m[3]);return d.getDay()===1?d.getTime():null;}
      function shiftWeeks(x,dw){if(!dw||!x||typeof x.weeks!=='object')return;var mv={};Object.keys(x.weeks).forEach(function(k){var n=parseInt(k,10);if(isNaN(n))mv[k]=x.weeks[k];else mv[String(n-dw)]=x.weeks[k];});x.weeks=mv;}
      var WEEK=6048e5;
      var la=pAM(l),sa=pAM(s),ba=pAM(b);
      /* 세 판본 중 '가장 느린 anchor'를 쓰면 미래/오염 anchor 하나가 전체 일정을
         끌고 간다. 기준은 오늘이 속한 실제 월요일 하나다. */
      var td=null;try{td=window.PSSchedule&&window.PSSchedule.mondayOf?window.PSSchedule.mondayOf():null;}catch(_){}
      if(!td){td=new Date();td.setHours(0,0,0,0);td.setDate(td.getDate()-((td.getDay()+6)%7));}
      var target=td.getTime();var tam=td.getFullYear()+"-"+String(td.getMonth()+1).padStart(2,"0")+"-"+String(td.getDate()).padStart(2,"0");
      if(la&&la!==target){shiftWeeks(l,Math.round((target-la)/WEEK));} l.anchorMonday=tam;
      if(sa&&sa!==target){shiftWeeks(s,Math.round((target-sa)/WEEK));} s.anchorMonday=tam;
      if(b&&ba&&ba!==target){shiftWeeks(b,Math.round((target-ba)/WEEK));}
      /* 정규화 후 srvStr 재직렬화 — out이 서버본 바탕이므로 */
      srvStr=JSON.stringify(s);
    })();
    var reviewActionDays=scheduleReviewActionsPrepare([b,l,s]);
    if(reviewActionDays)srvStr=JSON.stringify(s);
    var bw=(b&&b.weeks)||{};
    var out=JSON.parse(srvStr);   /* 서버본 바탕 */
    var preferLocal=(+l.editedAt||0)>=(+s.editedAt||0), conf=[], _am=String(l.anchorMonday||'').match(/^(\d{4})-(\d{2})-(\d{2})$/), tamD=_am?new Date(+_am[1],+_am[2]-1,+_am[3]):new Date();   /* 2.629 — 정규화된 기준 월요일 */
    var wks={};Object.keys(l.weeks).forEach(function(k){wks[k]=1});Object.keys(s.weeks).forEach(function(k){wks[k]=1});
    Object.keys(wks).forEach(function(k){
      var lw=l.weeks[k],sw=s.weeks[k],bwk=bw[k];
      if(!lw)return;                              /* 로컬에 없는 주 → 서버 유지 */
      if(!sw){out.weeks[k]=lw;return}             /* 서버에 없는 주 → 로컬 채택 */
      for(var di=0;di<7;di++){
        var ld=JSON.stringify(lw[di]===undefined?null:lw[di]),
            sd=JSON.stringify(sw[di]===undefined?null:sw[di]),
            bd=bwk?JSON.stringify(bwk[di]===undefined?null:bwk[di]):null;
        if(ld===sd)continue;
        if(bd!=null&&sd===bd){out.weeks[k][di]=lw[di];continue}  /* 로컬만 변경 */
        if(bd!=null&&ld===bd)continue;                            /* 서버만 변경 */
        /* 2.629 — 둘 다 변경: 항목 단위로 내려가 합친다. 같은 잎만 나중 저장이 이긴다 */
        var dconf=[]; out.weeks[k][di]=deepMerge3(bwk?bwk[di]:undefined,lw[di],sw[di],preferLocal,'w'+k+'.'+di,dconf);
        if(dconf.length){ var dt=new Date(tamD); dt.setDate(dt.getDate()+(+k)*7+di); var ymd=dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')+'-'+String(dt.getDate()).padStart(2,'0'); dconf.forEach(function(c){ c.ymd=ymd; }); conf=conf.concat(dconf); }
      }
    });
    /* weeks 밖 최상위 필드도 같은 규칙 */
    Object.keys(l).forEach(function(f){
      if(f==='weeks'||f==='wk'||f==='dayIdx'||f==='scheduleRev'||f==='scheduleBaseRev'||f==='scheduleToken'||f==='scheduleBaseToken')return; /* 보기 커서·서버 계보는 병합 내용이 아님 */
      var lv=JSON.stringify(l[f]===undefined?null:l[f]),
          sv=JSON.stringify(s[f]===undefined?null:s[f]),
          bv=b?JSON.stringify(b[f]===undefined?null:b[f]):null;
      if(lv===sv)return;
      if(bv!=null&&lv===bv)return;
      out[f]=l[f];
    });
    /* 병합본의 수정 시각은 두 판본 중 느린 쪽이어야 수신 화면이 '내 저장보다
       오래된 판'으로 오해하지 않는다. */
    var lat=+l.editedAt||0,sat=+s.editedAt||0;
    if(lat||sat){out.editedAt=Math.max(lat,sat);out.editedBy=(sat>lat?s.editedBy:l.editedBy)||out.editedBy||'';}
    scheduleReviewActionsFinish(out,reviewActionDays);
    delete out.wk;delete out.dayIdx;
    /* rev·token은 scheduleCommitRaw가 방금 확인한 서버 원문 위에서 한 번만 붙인다. */
    delete out.scheduleRev;delete out.scheduleBaseRev;delete out.scheduleToken;delete out.scheduleBaseToken;
    var merged=JSON.stringify(out);
    if(conf.length)mergeNoteAdd(SCHEDULE_KEY,conf,s.editedBy||'',merged);
    return merged;
  }catch(error){if(error&&error.psScheduleReviewActions)throw error;return null}
}
function pJSON(s,fb){ try{ var v=JSON.parse(s); return v==null?fb:v; }catch(_){ return fb; } }

/* ══ 영구 동기화 대기함 ═══════════════════════════════════════════════════════
   콘텐츠 본문은 기존 로컬 저장소에 그대로 두고, "어느 워크스페이스의 어떤 키가 아직
   서버 확인을 못 받았는지"만 IndexedDB에 보존한다. 브라우저가 닫히거나 네트워크가
   오래 끊겨도 성공 확인 전에는 항목을 지우지 않는다. */
var OUTBOXKEY='ps_sync_outbox_v1', OUTBOXSUM='ps_sync_pending_summary_v1';
var outboxLock=Promise.resolve(), pendingSummary=(function(){
  try{ return JSON.parse(localStorage.getItem(OUTBOXSUM)||'null')||{total:0,by:{}}; }catch(_){ return {total:0,by:{}}; }
})();
function outboxOwner(){ var s=getSess(); return (s&&s.uid)||'@'; }
function outboxScope(uid,wid){ return String(uid||'@')+'|'+String(wid||''); }
function outboxNormalizePersonal(q){
  var uid=outboxOwner(),pwid=personalWid();
  if(!pwid)return q||[];
  var by={};
  (q||[]).forEach(function(src){
    if(!src||!src.id)return;
    var it=src;
    if(String(it.uid)===String(uid)&&PERSONAL[it.key]&&String(it.wid)!==String(pwid)){
      it=Object.assign({},it,{wid:pwid,id:outboxScope(uid,pwid)+'|'+it.key});
    }
    if(!by[it.id]||(+it.updatedAt||+it.at||0)>(+by[it.id].updatedAt||+by[it.id].at||0))by[it.id]=it;
  });
  return Object.keys(by).map(function(k){return by[k];});
}
function outboxRead(strict){
  var local=[];
  try{local=pJSON(localStorage.getItem(OUTBOXKEY),[]);if(!Array.isArray(local))local=[];}catch(_){local=[];}
  if(!window.storage)return Promise.resolve(outboxNormalizePersonal(local));
  return window.storage.get(OUTBOXKEY).then(function(r){
    var idb=pJSON(r&&r.value,[]);if(!Array.isArray(idb))idb=[];
    /* 어느 한 저장소만 최신이어도 잃지 않도록 id 기준으로 합치고, 수정 시각이 큰 쪽을 택한다. */
    var by={};
    idb.concat(local).forEach(function(it){
      if(!it||!it.id)return;
      if(!by[it.id]||(+it.updatedAt||+it.at||0)>(+by[it.id].updatedAt||+by[it.id].at||0))by[it.id]=it;
    });
    return outboxNormalizePersonal(Object.keys(by).map(function(k){return by[k];}));
  }).catch(function(e){if(strict)throw e;return outboxNormalizePersonal(local);});
}
function outboxUpdateSummary(q){
  var by={},cut=Date.now()-30*86400000;
  (q||[]).forEach(function(it){
    if(!it||!it.wid||(+it.updatedAt||+it.at||0)<cut)return;
    var sc=outboxScope(it.uid,it.wid),b=by[sc]||(by[sc]={count:0,oldest:0});
    b.count++;var a=+it.at||+it.updatedAt||Date.now();if(!b.oldest||a<b.oldest)b.oldest=a;
  });
  pendingSummary={total:(q||[]).length,by:by,updatedAt:Date.now()};
  try{localStorage.setItem(OUTBOXSUM,JSON.stringify(pendingSummary));}catch(_){}
  try{if(syncObservationClient)syncObservationClient.poke();}catch(_){}
  try{renderUI();}catch(_){}
}
function outboxWrite(q){
  var cut=Date.now()-30*86400000;
  q=(q||[]).filter(function(it){return it&&it.wid&&(+it.updatedAt||+it.at||0)>=cut;}).slice(-500);
  var raw=JSON.stringify(q),localOk=false;
  try{localStorage.setItem(OUTBOXKEY,raw);localOk=localStorage.getItem(OUTBOXKEY)===raw;}catch(_){}
  var idb=window.storage
    ?window.storage.set(OUTBOXKEY,raw).then(function(){return true;}).catch(function(){return false;})
    :Promise.resolve(false);
  return idb.then(function(idbOk){
    if(!localOk&&!idbOk)throw syncIssue('sync_storage','outbox','pending queue write failed');
    outboxUpdateSummary(q);return q;
  });
}
function outboxTxn(fn){
  outboxLock=outboxLock.catch(function(e){syncDiagnostic('outbox-lock-recover',e);}).then(outboxRead).then(function(q){
    return Promise.resolve(fn(q||[])).then(outboxWrite);
  });
  return outboxLock;
}
function pendingInfo(wid){
  var sc=outboxScope(outboxOwner(),wid),b=(pendingSummary.by||{})[sc]||{};
  return {count:(+b.count||0)+(typeof itemsStaleAPI==='function'&&wid===activeWs()?itemsStaleAPI().count():0),oldest:+b.oldest||0};
}
/* 2.744 — 개인 자료는 팀 화면에서도 저장된다. 전환 장벽의 팀 전용 집계는 그대로
   두고, 사용자에게 보이는 상태만 개인 대기까지 합쳐 “팀과 같아요” 오판을 막는다. */
function visiblePendingInfo(wid){
  var own=pendingInfo(wid),pwid=personalWid(),p=pwid&&pwid!==wid?pendingInfo(pwid):{count:0,oldest:0};
  return {count:own.count+p.count,oldest:own.oldest&&p.oldest?Math.min(own.oldest,p.oldest):(own.oldest||p.oldest)};
}
function outboxMark(wid,key,h,source){
  return outboxMarkForOwner(outboxOwner(),wid,key,h,source);
}
/* storage 이벤트는 값 읽기와 outbox 트랜잭션 사이에 세션이 바뀔 수 있다.
   그 이벤트를 받은 순간의 uid를 명시해 다른 계정의 대기함으로 섞이지 않게 한다. */
function outboxMarkForOwner(uid,wid,key,h,source){
  if(!wid||!key)return Promise.resolve();
  uid=String(uid||'');if(!uid)return Promise.resolve();
  /* Foreign private IDP is a read-only cache. Photo migration can emit a local
     storage event, but that is never an edit this account may publish. Old queue
     entries are retained until a server-confirmed cache projection can ACK them. */
  if(isIdpPrivateKey(key)&&key!==IDP_PRIV_PREFIX+uid)return Promise.resolve();
  var id=outboxScope(uid,wid)+'|'+key,now=Date.now();
  return outboxTxn(function(q){
    var it=null;
    q.forEach(function(x){if(x&&x.id===id)it=x;});
    if(!it){it={id:id,uid:uid,wid:wid,key:key,at:now,attempts:0};q.push(it);}
    it.hash=h||'';it.updatedAt=now;it.source=String(source||'edit').slice(0,24);
    return q;
  });
}
function currentValueForKey(k){
  if(k==='@library'){
    var rv=null;try{rv=localStorage.getItem('cs_lib_rev');}catch(_){}
    return Promise.resolve(rv);
  }
  /* IDP 화면과 private/public 동기화는 localStorage 원문을 정본으로 쓴다.
     예전 IDB 사본이 inventory에 남아 있어도 확인 해시의 출처를 바꾸지 않는다.
     없는 원문을 옛 IDB로 되살리거나, 읽기 실패를 저장 완료로 확인하지 않는다. */
  if(isIdpPrivateKey(k)||isIdpPubKey(k)){
    try{return Promise.resolve(localStorage.getItem(k));}catch(e){return Promise.reject(e);}
  }
  /* 일정 화면은 localStorage 거울을 먼저 바꾼다. IDB commit 직전의 짧은 틈에
     outbox가 옛 IDB를 집지 않게 거울의 최신 raw를 쓴다. */
  if(k===SCHEDULE_KEY){var sv=null;try{sv=localStorage.getItem(k);}catch(_){}if(sv!=null)return Promise.resolve(sv);}
  if(idbBacked(k)) return window.storage.get(k).then(function(r){return r?r.value:null;});
  var v=null;try{v=localStorage.getItem(k);}catch(_){}
  return Promise.resolve(v);
}
function outboxMarkCurrent(wid,key,source){
  return currentValueForKey(key).then(function(v){return outboxMark(wid,key,hash(v),source);});
}
function outboxMarkRows(wid,rows,m,ownerUid,guard){
  if(!rows||!rows.length)return Promise.resolve();
  if(typeof guard==='function'&&!guard())return Promise.reject(syncIssue('sync_workspace_changed','team_outbox_owner','동기화 대기 등록 중 계정이나 팀이 바뀌었습니다'));
  var uid=ownerUid==null?outboxOwner():String(ownerUid);
  return Promise.all(rows.map(function(r){return outboxMarkForOwner(uid,wid,r.k,(m.h&&m.h[r.k])||hash(r.v),'sync');}));
}
/* ══ 2.445 · **회차 실패는 항목 실패가 아니다** ══════════════════════════════
   실제 제보(2026-08-28): 대기 6건이 전부 `kv_meta:sync_network ×5` 로 찍히고 전환이 막혔다.
   ⚠⚠ `kv_meta` 는 회차의 **첫 pull**(3210)이라 여기서 죽으면 **push 는 단 한 번도 실행되지 않는다.**
      그런데 예전 이 함수는 그 실패를 범위 안 **모든** 대기 항목에 attempts+1·lastError 로 찍었다.
      그래서 화면이 "이 항목에 오류가 5번 반복됐다"고 **거짓말**했고, 사용자는 고칠 항목을 찾았지만
      고칠 항목이 애초에 없었다 — 끊긴 것은 네트워크였다.
   → push 단계에서 난 실패만 항목의 실패(attempts·lastError)로 적는다.
     그 밖(첫 pull·인증·권한)에서 죽은 회차는 **회차 실패**(roundFails·roundError)로 따로 적는다.
   ⚠ attempts 는 **표시 전용**이다(4137·5097·5098 뿐 — 재시도 간격에 안 쓰인다).
      그래서 의미를 바로잡아도 재시도 동작은 그대로다. */
/* ⚠ 목록이 아니라 **접두사**로 본다 — push 는 파생 단계를 만든다:
   `kvPushRows` 의 CAS 경로가 `label+'_cas'`(1670·1671·1672)로 던지므로
   `kv_push_cas`·`personal_push_cas` 같은 단계가 실제로 나온다.
   목록으로 두면 그것들이 '회차 실패'로 잘못 분류돼, 진짜 항목 충돌이 출구를 열어 버린다. */
var PUSH_STAGE_RE=/^(?:kv_push|personal_push|library_push|library_insert)(?:_|$)/;
function outboxFail(wid,info){
  var uid=outboxOwner(),sc=outboxScope(uid,wid),now=Date.now();
  var pushed=PUSH_STAGE_RE.test(String((info&&info.stage)||''));
  return outboxTxn(function(q){q.forEach(function(it){
    if(!it||outboxScope(it.uid,it.wid)!==sc)return;
    it.lastAttempt=now;
    if(pushed){ it.attempts=(+it.attempts||0)+1; it.lastError=info.code; it.lastStage=info.stage; }
    else { it.roundFails=(+it.roundFails||0)+1; it.roundError=info.code; it.roundStage=info.stage; }
  });return q;}).catch(function(e){syncDiagnostic('outbox-failure-mark',e);});
}
/* 이 대기가 **서버에 닿지 못해서** 남아 있는가(항목 자체의 문제가 아니라).
   전환 차단 문구와 탈출구 판정에 쓴다 — 항목을 고쳐서 풀 수 있는 문제와 구분해야 한다. */
var UNREACHABLE={sync_network:1,sync_offline:1,sync_timeout:1,sync_server:1,sync_rate_limit:1};
function outboxUnreachableOnly(it){
  if(!it)return false;
  if(+it.attempts>0)return !!UNREACHABLE[String(it.lastError||'')];   /* push 를 해 봤다면 그 결과로 판정 */
  return !!it.roundError&&!!UNREACHABLE[String(it.roundError||'')];   /* 아예 못 올라간 경우 */
}
function outboxAckSynced(wid,m,skipped,libraryAckHash,guard,denied){
  var uid=outboxOwner(),sc=outboxScope(uid,wid),skip={},drop={};
  (denied||[]).forEach(function(k){drop[k]=1;});   /* 3.058 — 이 계정이 올릴 수 없는 키(권한 거절): 대기함에서 뺀다. 기기 사본은 그대로 */
  function requireCurrent(){if(typeof guard==='function'&&!guard())throw syncIssue('sync_workspace_changed','team_ack_owner','팀 저장 확인 중 계정이나 팀이 바뀌었습니다');}
  (skipped||[]).forEach(function(k){skip[k]=1;});
  return outboxTxn(function(q){
    requireCurrent();
    return Promise.all(q.map(function(it){
      if(!it||outboxScope(it.uid,it.wid)!==sc||skip[it.key])return Promise.resolve(true);
      if(drop[it.key])return Promise.resolve(false);
      return currentValueForKey(it.key).then(function(v){
        if(it.key==='@library'){
          /* 보관함 pull/충돌 정리가 libSave를 호출하면 cs_lib_rev는 이 회차 안에서 바뀐다.
             예전 outbox hash와만 비교하면 성공한 정리가 영원히 '1건 대기'로 남는다.
             syncLibrary가 돌려 준 정확한 post-save hash를 확인값으로 쓰되, 그 뒤 사용자가
             다시 편집해 revision이 달라졌다면 그대로 대기시킨다. */
          var confirmed=libraryAckHash==null?it.hash:libraryAckHash;
          return hash(v)!==confirmed;
        }
        /* 2.952 — 지운 선수(cs_player_del_v1)의 기기 사본은 **절대 자동으로 올리지 않는다**(7439 itemsDeletedLive).
           서버에 그 행이 없으면 충돌 보관도 안 생기므로, 대기함에만 영원히 남아 «8일째 저장 대기»가 됐다(코치 점검 10/7 — 방성환).
           올릴 일이 없는 항목이니 대기에서 뺀다. 기기 사본 자체는 지우지 않는다. 서버 행이 있으면 heldKeys(skip)로 위에서 이미 유지된다. */
        if(typeof ITEMP==='string'&&typeof itemsDeletedLive==='function'&&String(it.key).indexOf(ITEMP)===0&&typeof v==='string'&&itemsDeletedLive(it.key,v))return false;   /* typeof — 구간을 잘라 쓰는 시험 하네스에도 안전 */
        /* 3.058 — 기기 사본도 없고 확인된 해시도 없으면 올릴 것이 없다(선수 기기에서 지운 PLAYER_BLIND 키 — 7690). 예전엔 hash(null)='' ≠ undefined 라 영원히 대기였다.
           지운 것을 서버에 알릴 일이면 m.h 에 서버 해시가 남아 있으므로 이 줄에 걸리지 않는다. */
        if(v==null&&m.h&&m.h[it.key]==null)return false;
        var keep=!m.h||hash(v)!==m.h[it.key];              /* 현재 로컬과 확인된 해시가 다르면 유지 */
        /* 2.952 — 이 회차는 첫 pull 을 지나 확인까지 왔다 = 회차 실패가 아니다. 예전 회차 실패(«오프라인이에요»)를 남겨 두면
           온라인·실시간 연결 중인데도 이유가 «오프라인»으로 8일 내내 보였다. 회차 오류는 지우고 남은 이유는 항목이 말한다. */
        if(keep&&it.roundError){it.roundError='';it.roundStage='';}
        return keep;
      }).catch(function(){return true;});
    })).then(function(keep){requireCurrent();return q.filter(function(_,i){return keep[i];});});
  });
}
/* 개인 자료는 팀 화면에서도 개인 워크스페이스로 동기화된다. 예전에는 storage
   이벤트가 이 변경을 현재 팀 wid의 대기함에 넣어, syncPersonal이 성공해도 m.h가
   아니라 m.p.h에만 확정값이 남으므로 대기 숫자가 영원히 사라지지 않았다.
   새 개인 scope와 이미 잘못 들어간 현재 팀 scope를 모두 같은 확정 hash로 정리한다. */
function outboxAckPersonal(pwid,m,guard){
  var uid=outboxOwner(),teamWid=isTeamWs()?activeWs():'',confirmed=(m&&m.p&&m.p.h)||{};
  if(!pwid)return Promise.resolve();
  function requireCurrent(){if(typeof guard==='function'&&!guard())throw syncIssue('sync_workspace_changed','personal_ack_owner','개인 저장 확인 중 작업 공간이 바뀌었습니다');}
  return outboxTxn(function(q){
    requireCurrent();
    return Promise.all(q.map(function(it){
      if(!it||String(it.uid)!==String(uid)||!PERSONAL[it.key])return Promise.resolve(true);
      if(String(it.wid)!==String(pwid)&&(!teamWid||String(it.wid)!==String(teamWid)))return Promise.resolve(true);
      return currentValueForKey(it.key).then(function(v){return hash(v)!==confirmed[it.key];}).catch(function(){return true;});
    })).then(function(keep){requireCurrent();return q.filter(function(_,i){return keep[i];});});
  });
}
/* 워크스페이스를 바꿀 때 실제로 지워질 자료만 센다. PERSONAL 키는 어느 공간을
   보든 같은 기기에 그대로 남고 개인 채널로 전송되므로, 그 대기만으로 팀 전환을
   막는 것은 데이터 보호가 아니라 영구 잠금이었다. 보관함·일정·팀 자료는 그대로 센다. */
function workspaceBlockingPendingKeys(wid){
  var uid=outboxOwner(),sc=outboxScope(uid,wid);
  /* ══ 2.434 · 이 계정이 영원히 확정을 만들 수 없는 대기(남의 IDP · 권한으로 거부된 키)는 전환을 막지 않는다 — PERSONAL 과 같은 생각(1.649). 로컬 값은 안 지우며 preswitch 가 담는다. 권한 맵은 permsMissing 회차엔 안 적혀 fail-closed 그대로 */
  var deniedMap={}; try{ deniedMap=JSON.parse(localStorage.getItem('ps_sync_denied_map_v1')||'{}')||{}; }catch(_){}
  var myIdp='cs_idp_v1_'+uid;
  return outboxRead(true).then(function(q){
    var seen={},keys=[];
    (q||[]).forEach(function(it){
      if(!it||outboxScope(it.uid,it.wid)!==sc||PERSONAL[it.key]||seen[it.key])return;
      /* ① — 내 IDP 만 막는다. 남의 것(pull 전용, 3426)도, local(동기화 자체 제외, 3427)도
         이 기기가 확정을 만들 수 없는 키라 세면 영구 잠금이다. */
      if(it.key&&it.key.indexOf('cs_idp_v1_')===0&&it.key!==myIdp)return;
      if(deniedMap[it.key])return;                                                                       /* ② */
      seen[it.key]=1;keys.push(it.key);
    });
    return keys;
  });
}
function workspaceBlockingPending(wid){
  return workspaceBlockingPendingKeys(wid).then(function(keys){return keys.length;});
}
/* 워크스페이스 전환은 남의 IDP·권한 거부 대기를 제외해 영구 교착을 피하지만,
   로그아웃 뒤 다른 uid가 들어오면 계정 캐시 전체가 지워질 수 있다.
   그러므로 현재 팀 scope와 개인 scope의 이 uid 대기를 하나라도 제외하지 않고 세다. */
function logoutBlockingPendingKeys(uid,wid){
  uid=String(uid||'');wid=String(wid||'');var pwid=String(personalWid()||''),seen={};
  return outboxRead(true).then(function(q){var keys=[];(q||[]).forEach(function(it){
    if(!it||String(it.uid||'')!==uid||seen[it.key])return;
    var iw=String(it.wid||'');if(iw!==wid&&(!pwid||iw!==pwid))return;
    seen[it.key]=1;keys.push(it.key);
  });return keys;});
}

/* 실제 동기화 요청은 20초 안에 끝나지 않으면 중단한다. 브라우저의 "온라인" 표시는
   인터넷 도달 가능성을 보장하지 않으므로 오류 원인은 별도로 분류한다. */
function syncIssue(code,stage,msg,status){
  var e=new Error(msg||code);e.psCode=code;e.psStage=stage||'sync';e.psStatus=status||0;return e;
}
/* 2.916 — 서버가 401 로 거부한 토큰을 한 번만 갱신한다. 이미 다른 흐름이 갱신했으면 그 토큰을 쓴다. */
function refreshRejectedToken(stale){
  var s=getSess(); if(!s)return Promise.resolve(null);
  if(s.at&&s.at!==stale)return Promise.resolve(s.at);
  forceStaleAt=stale;
  return ensureToken();
}
function authOf(h){ var a=h&&(h.Authorization||h.authorization); return (typeof a==='string'&&a.indexOf('Bearer ')===0)?a.slice(7):''; }
function syncFetch(stage,url,opts,retried){
  if(navigator.onLine===false)return Promise.reject(syncIssue('sync_offline',stage,'offline'));
  var ctl=null,to=null,o=opts||{};
  /* 같은 회차의 뒤 단계는 회차 첫머리에 받은 옛 토큰을 들고 온다 — 이미 갱신됐으면 새 것으로 바꿔 401 을 한 번 덜 받는다(같은 계정일 때만). */
  try{var _a=authOf(o.headers),_s=getSess();if(_a&&tokenSwap.from===_a&&_s&&_s.at===tokenSwap.to){o=Object.assign({},o,{headers:Object.assign({},o.headers,{Authorization:'Bearer '+tokenSwap.to})});}}catch(_){}
  var sent=o;
  /* 2.600 — 본문을 나르는 단계(kv_pull·kv_push·personal_pull·library_body)는 45초, 메타·프로브는 20초. 일정 문서 1~3MB 를 20초 안에 못 받는 기기가 있다 */
  var _ms=/^(kv_pull|kv_push|personal_push|personal_pull|library_body|library_push|bulk)/.test(String(stage||''))?45000:20000;
  try{if(typeof AbortController!=='undefined'){ctl=new AbortController();o=Object.assign({},o,{signal:ctl.signal});to=setTimeout(function(){ctl.abort();},_ms);}}catch(_){}
  return fetch(url,o).then(function(r){if(to)clearTimeout(to);
    /* 2.916 — 401 이면 토큰을 한 번 갱신해 같은 요청을 한 번만 다시 보낸다. 401 은 서버가 쿼리를 실행하기 전에
       JWT 에서 거부한 것이라 쓰기도 다시 보내도 안전하다. 본문은 전부 JSON 문자열이다. 계정이 바뀌었으면 다시 보내지 않는다. */
    var stale=authOf(sent.headers);
    if(r.status!==401||retried||!stale)return r;
    var s0=getSess(),uid0=String(s0&&s0.uid||'');
    return refreshRejectedToken(stale).then(function(at){
      var s1=getSess();
      if(!at||at===stale||!s1||String(s1.uid||'')!==uid0)return r;
      tokenSwap={from:stale,to:at};
      var retryOpts=Object.assign({},opts||{},{headers:Object.assign({},(opts&&opts.headers)||{},{Authorization:'Bearer '+at})});
      return syncFetch(stage,url,retryOpts,true);
    },function(){return r;});
  },function(e){
    if(to)clearTimeout(to);
    if(e&&e.name==='AbortError')throw syncIssue('sync_timeout',stage,'timeout');
    try{e.psStage=stage;}catch(_){}
    throw e;
  });
}
function syncHttpError(stage,status){
  var code=status===401?'sync_auth':status===403?'sync_permission':status===429?'sync_rate_limit':
    status>=500?'sync_server':'sync_http_'+status;
  return syncIssue(code,stage,'http '+status,status);
}
/* 2.445 — 오류 코드를 사람이 읽을 말로. 화면에 코드를 그대로 흘리면 사용자는 무엇을 확인할지 모른다. */
function syncCodeText(code){   /* 2.625 — 사람 쪽 말로. 첫 줄은 상태, 둘째는 이유, 버튼은 다음 할 일(목업 «말 바꾸기» 표) */
  return code==='sync_network'?'인터넷을 확인해 주세요'
    :code==='sync_offline'?'오프라인이에요'
    :code==='sync_timeout'?'서버가 느려요 · 잠시 뒤 다시'
    :code==='sync_server'?'서버 오류예요 · 잠시 뒤 다시'
    :code==='sync_auth'?'다시 로그인해 주세요'
    :code==='sync_permission'?'이 자료를 고칠 권한이 없어요'
    :code==='sync_rate_limit'?'요청이 많아요 · 잠시 뒤 다시'
    :code==='sync_storage'?'이 기기 저장소를 읽지 못했어요'
    :code==='sync_workspace_changed'?'현재 계정과 팀을 다시 확인할게요'
    :code==='sync_personal_size'?'자료가 커서 올리지 못했어요'
    :code==='sync_local_changed'?'새 편집을 확인하고 다시 올릴게요'
    :code==='sync_confirm_missing'?'서버 저장을 확인하지 못했어요'
    :code==='sync_server_rejected'?'서버에 저장이 반영되지 않았어요'
    :code==='match_not_ready'?'경기 자료의 저장 사본을 확인할게요'
    :code==='sync_conflict'?'다른 기기의 새 판본을 확인할게요'
    :String(code||'원인을 확인해 주세요');
}
/* 2.625 — 이유는 넷뿐: 인터넷 · 로그인 · 권한 · 저장소. 상태 한 줄 셋째 줄에 쓴다 */
function syncReasonText(code){
  return code==='sync_server_rejected'?'서버가 저장을 받아들이지 않았어요'
    :code==='sync_conflict'?'다른 저장 내용을 확인하고 다시 맞추는 중'
    :code==='sync_auth'?'다시 로그인해 주세요'
    :code==='sync_permission'?'이 자료를 고칠 권한이 없어요'
    :code==='sync_storage'?'이 기기 저장소를 읽지 못했어요'
    :code==='sync_workspace_changed'?'계정이나 팀이 바뀌어 이전 작업을 멈췄어요'
    :code==='sync_local_changed'?'새 편집을 확인하고 다시 맞추는 중이에요'
    :code==='match_not_ready'?'경기 자료의 저장 사본을 다시 확인해야 해요'
    :code==='sync_timeout'?'서버 응답을 기다리다 시간이 초과됐어요'
    :code==='sync_server'?'서버 오류로 잠시 뒤 다시 시도해야 해요'
    :code==='sync_rate_limit'?'요청이 많아 잠시 뒤 다시 시도해야 해요'
    :code==='sync_offline'?'오프라인이에요'
    :code==='sync_confirm_missing'?'저장 완료 여부를 다시 확인해야 해요'
    :code==='sync_unexpected'?'저장 처리 중 오류가 발생했어요'
    :'인터넷을 확인해 주세요';
}
/* ══ 2.625 · 상태 한 줄 ════════════════════════════════════════════════════════
   목업(2026-09-06 «코치는 동기화를 이해할 필요가 없어야 한다»)의 첫 판. 팀 화면 머리줄 아래 늘 보이는 한 줄이 읽는 값.
   상태는 셋 + 과도기 하나: ok(팀과 같아요) · busy(올리는 중 · n) · bad(못 올렸어요 · 이유) · ask(확인할 것 n — 2단계 «되돌리기»가 보류·덮임·충돌을 대체할 때까지).
   판정 로직은 건드리지 않는다 — 기존 값(세션·온라인·busy·outbox 대기·lastIssue·자료 확인 목록·마지막 성공 시각)을 읽어 문장 하나로 만든다. */
function syncState(){
  var readState=function(){
  var s=getSess(); if(!s)return {kind:'off',text:'로그인하면 팀과 함께 써요'};
  var wid=activeWs(), n=0; try{ n=visiblePendingInfo(wid).count||0; }catch(_){}
  var m={}; try{ m=meta(); }catch(_){}
  /* «확인할 것»은 올리기를 막는 보류만 센다. 덮임·충돌·구조선은 설정 «자료 확인»에 남는다 — 옛 충돌이 늘 떠 띠가 영구 주황이 됐다 */
  var rc=0; try{ rc=holdList().length+personalReviewList().length; }catch(_){}
  try{if(dataUnlocked()&&isTeamWs()&&ITEMS_ACTIVE){var deletion=itemsHoldList();if(deletion&&deletion.ids&&deletion.ids.length)rc++;}}catch(_){}
  if(navigator.onLine===false)return {kind:'bad',reason:'sync_offline',text:'오프라인이에요'+(n?(' · 이 기기에 '+n+'건 안전하게 있어요'):''),n:n,review:rc};
  if(personalIssue&&personalIssue.uid===String(s.uid||'')&&personalIssue.wid===personalWid()){
    var personalNames=Object.keys(PERSONAL).filter(function(k){return Array.isArray(personalIssue.keys)&&personalIssue.keys.indexOf(k)>=0;}).map(keyLabel);
    return {kind:'bad',reason:personalIssue.code,text:'개인 자료를 못 올렸어요'+(personalNames.length?' · '+personalNames.join('·'):'')+' · '+syncCodeText(personalIssue.code),n:n,review:rc,at:personalIssue.at};
  }
  var ownIssue=lastIssue&&(!lastIssue.uid||(lastIssue.uid===s.uid&&lastIssue.wid===wid));
  var storageIssue=ownIssue&&lastIssue.code==='sync_storage';
  var fresh=ownIssue&&(Date.now()-lastIssue.at<10*60*1000);
  if(storageIssue||(fresh&&(n||lastIssue.code==='sync_auth'||lastIssue.code==='sync_permission')))return {kind:'bad',reason:lastIssue.code,text:'못 올렸어요 · '+syncReasonText(lastIssue.code),n:n,review:rc,at:lastIssue.at};
  if(rc)return {kind:'ask',text:'저장할 내용 선택 · '+rc+'건',n:n,review:rc};
  if(busy)return {kind:'busy',text:'올리는 중'+(n?(' · '+n):''),n:n,review:rc};
  if(n)return {kind:'pending',text:'전송 대기 · '+n+'건',n:n,review:rc};
  /* 3.104 — 이 공간에서 아직 못 받았으면(전환 뒤 · 닫기 정리 뒤) ok 가 아니다. ps_last_pull_at 은 공간을 안 가린다 */
  var wiped=typeof cacheWipedFlag==='function'&&cacheWipedFlag();
  if(!(+m.last)||wiped)return fresh?{kind:'wait',reason:lastIssue.code,text:'아직 못 받았어요 · '+syncReasonText(lastIssue.code),n:0,review:0,at:lastIssue.at}:{kind:'wait',text:'받는 중',n:0,review:0};
  var at=0; try{ at=+localStorage.getItem('ps_last_pull_at')||0; }catch(_){} at=Math.max(at,+m.last||0);
  return {kind:'ok',text:'팀과 같아요',at:at,ago:at?agoText(at):'',n:0,review:0,rt:rtConnected(),rtAt:rtLast,rtHits:rtHits};

  };
  var state=readState();
  try{ if(state&&state.n)state.oldest=visiblePendingInfo(activeWs()).oldest||0; }catch(_){}   /* 2.941 — 며칠째 못 올렸나(autosave-status 가 말한다) */
  if(typeof autosaveEnabled==='function'&&autosaveEnabled()){
    var c=autosaveContext();state.archivedCount=c&&autosaveArchiveState.owner===c.uid+':'+c.seal?autosaveArchiveState.count:0;
    if(state.archivedCount)state.archiveRevision=autosaveArchiveState.rev;
    if(autosaveRunner&&autosaveRunner.busy()&&state.kind!=='off'&&state.kind!=='bad'){state.kind='busy';state.text='저장 중…';}
  }
  var status=typeof itemsStaleAPI==='function'?itemsStaleAPI().state(state):state;
  // A completed team round may have confirmed unrelated players while
  // reviews are open. This is a render signal only, never a saved status.
  if(status.kind==='ask'&&typeof rosterSyncMark!=='undefined'&&rosterSyncMark&&!busy&&
     _itemsObserved&&itemsWriteCurrent(_itemsObserved.owner)&&rosterSyncMark.seal===_itemsObserved.owner.seal&&
     rosterSyncMark.uid===_itemsObserved.owner.uid&&rosterSyncMark.wid===_itemsObserved.owner.wid)
    status.itemsProjectionAt=rosterSyncMark.at;
  return status;
}
function classifySyncError(e){
  var msg=String((e&&e.message)||e||'').toLowerCase(),status=+(e&&e.psStatus)||0;
  if(navigator.onLine===false||(e&&e.psCode==='sync_offline'))return {code:'sync_offline',stage:(e&&e.psStage)||'sync'};
  if(e&&e.psCode)return {code:e.psCode,stage:e.psStage||'sync',status:status};
  if(e&&e.name==='StorageOwnerChangedError')return {code:'sync_local_changed',stage:e.psStage||'storage_source_changed'};
  if(e&&e.name==='StorageConflictError')return {code:'sync_conflict',stage:e.psStage||'storage_copies_differ'};
  if(e&&e.name==='AutosaveJournalVersionError')return {code:'sync_confirm_missing',stage:'autosave_baseline'};
  if(e&&/^AutosaveJournal(?:Corrupt|Input|Random|Verification|Collision)Error$/.test(e.name))return {code:'sync_storage',stage:'autosave_journal'};
  if(status===401||/\b401\b|no token/.test(msg))return {code:'sync_auth',stage:(e&&e.psStage)||'auth',status:401};
  if(status===403||/\b403\b/.test(msg))return {code:'sync_permission',stage:(e&&e.psStage)||'sync',status:403};
  if(status===429||/\b429\b/.test(msg))return {code:'sync_rate_limit',stage:(e&&e.psStage)||'sync',status:429};
  if(status>=500||/\b5\d\d\b/.test(msg))return {code:'sync_server',stage:(e&&e.psStage)||'sync',status:status};
  if(/quota|indexed\s*db|indexed database|idb|storage|transaction|aborterror/.test(msg))return {code:'sync_storage',stage:(e&&e.psStage)||'storage'};
  if(/timeout|timed out/.test(msg))return {code:'sync_timeout',stage:(e&&e.psStage)||'sync'};
  if(/fetch|network|load failed|internet/.test(msg))return {code:'sync_network',stage:(e&&e.psStage)||'sync'};
  return {code:'sync_unexpected',stage:(e&&e.psStage)||'sync'};
}

/* 목록의 시각으로 본문 충돌의 승자를 정하지 않는다. */
function libTs(it){ return +(it&&(it.editedAt||it.savedAt))||0; }
function libShareCopy(it){
  var out;try{out=JSON.parse(JSON.stringify(it));}catch(_){out={};}
  delete out.thumb;delete out._vaultFields;delete out._teamSharePending;delete out._teamSharedAt;delete out._teamSource;
  /* 팀 공유본에는 사진·영상 원본을 넣지 않는다. 좌표·선·텍스트·장면 JSON은 유지한다. */
  function walk(v,k){
    if(!v||typeof v!=='object')return;
    Object.keys(v).forEach(function(key){
      var x=v[key];
      if(typeof x==='string'&&/^data:(?:image|video)\//i.test(x)){delete v[key];return;}
      if((/^(?:photo|image|video|logo|avatar|dataUrl)$/i.test(key))&&typeof x==='string'){delete v[key];return;}
      if(x&&typeof x==='object')walk(x,key);
    });
  }
  walk(out,'');return out;
}
/* 3.095 폰 강제 종료: 지문마다 자료를 통째로 복사해 다시 직렬화했다(21MB 보관함 → 회차마다 0.3GB 쓰레기). 같은 규칙을 replacer 로 한 번에 —
   글은 JSON.stringify(libShareCopy(it)) 와 한 글자도 같다(tests/lib-hash-3095). 빠질 맨 위 칸이 객체 · BigInt 이거나 toJSON 이 있으면 옛 길 */
var LIB_SHARE_TOP={thumb:1,_vaultFields:1,_teamSharePending:1,_teamSharedAt:1,_teamSource:1};
function libShareJSON(it){
  var old=!it||typeof it!=='object'||Array.isArray(it),root=null,s,k;
  try{ if(!old&&typeof it.toJSON==='function')old=true; for(k in LIB_SHARE_TOP){ if(k==='_vaultFields')continue; var tv=old?0:it[k]; if((tv&&typeof tv==='object')||typeof tv==='bigint')old=true; } }catch(_){ return '{}'; }
  if(old)return JSON.stringify(libShareCopy(it));
  try{ s=JSON.stringify(it,function(k,v){
      if(root===null){root=v;return v;}
      if(this===root&&LIB_SHARE_TOP[k]===1)return undefined;
      if(typeof v==='string'&&(/^data:(?:image|video)\//i.test(v)||/^(?:photo|image|video|logo|avatar|dataUrl)$/i.test(k)))return undefined;   /* 배열 칸은 null — delete 구멍과 같다 */
      return v; }); }catch(_){ return '{}'; }
  return typeof s==='string'?s:'{}';
}
function libHash(it){return hash(libShareJSON(it));}
/* ══ 3.005 · 옛 자료의 장면별 썸네일 정리 ══ 2.559 부터 저장은 장면 0 썸네일만 남긴다. 그 전 자료의 frames[1…].thumb 를 **이 기기 사본에서만** 뗀다
   (서버로 올리지 않고 시각도 그대로 — 고친 적 없으면 기준 지문 m.li[id].h 만 옮긴다). 받은 자료도 적용 전에 거친다. 공간마다 한 번은 보관함 단계를 건너뛰지 않는다(m.ld). ══ */
/* ── 3.005 · 썸네일 정리 순수 구간 시작(단위 테스트가 잘라 쓴다) ── */
var LIB_DIET=2;   /* 3.288 — 페이지 장면(pages[].anim.frames)까지 · 규칙은 lib-diet.js(제보 de2e508c) */
function libDietHas(it){ var D=window.PSLibDiet; return !!D&&D.has(it); }
function libDietItem(it){ var D=window.PSLibDiet; return D?D.strip(it):0; }
/* ── 3.005 · 썸네일 정리 순수 구간 끝 ── */
/* 모바일은 메모리 한도 안에서 나누어 받는다. 미룬 항목은 m.li를 유지해 다음 회차에 다시 고른다. */
/* ── 3.071 · 보관함 받기 묶음 순수 구간 시작(단위 테스트가 잘라 쓴다) ── */
function libPullCapFor(dev){ return (dev==='phone'||dev==='ipad')?{chunk:2,budget:6e6}:{chunk:20,budget:0}; }
/* ── 3.071 · 보관함 받기 묶음 순수 구간 끝 ── */
function libPullCap(){ var d='desktop'; try{ d=document.documentElement.getAttribute('data-ps-device')||'desktop'; }catch(_){} return libPullCapFor(d); }
function libCrumb(c){ try{ if(window.__psBootCrumb)window.__psBootCrumb(c); }catch(_){} }   /* 3.071 — 강제 종료 위치 기록(셸 3.070 발자국) */
/* 1.523 팀의 내 자료는 비공개로 백업한다. 옛 서버는 private/owner_id를 지원하지 않는다. */
var libPriv=true;
function libUid(){ try{ return (getSess()||{}).uid||null; }catch(_){ return null; } }
function srvPrivate(s){ return !!(libPriv&&s&&s.private===true); }   /* RLS상 보이는 비공개 행 = 내 것 */
function libSelCols(base){ return base+(libPriv?',private,owner_id':''); }
function libStamp(o,priv){ if(libPriv){ o.owner_id=libUid(); o.private=!!priv; } return o; }
/* 폴더 공유는 하위 경로로 이어진다. */
function libFolderMeta(){ try{ return JSON.parse(localStorage.getItem('cs_vault_folder_meta_v1')||'{}')||{}; }catch(_){ return {}; } }
function libFolderShared(folder){
  var f=String(folder==null?'':folder).trim(); if(!f) return false;   /* 폴더 밖 자료는 늘 비공개 */
  var meta=libFolderMeta(), cur=f;
  for(;;){
    if(meta[cur]&&meta[cur].shared) return true;
    var i=cur.lastIndexOf('/'); if(i<0) break; cur=cur.slice(0,i);
  }
  return false;
}
function libRow(it,t,wid,priv){ var clean=libShareCopy(it); return libStamp({workspace_id:wid,lib_id:it.libId,type:it.type||'train',name:it.name||'',folder:it.folder||'',tags:(it.tags||[]),pin:!!it.pin,item:clean,saved_at:t,deleted_at:null},priv); }
/* 보관함 본문은 IndexedDB(window.storage)에 있다 — iOS localStorage 5MB 캡을 피하기 위해.
   어댑터가 없으면(구버전/IDB 불가) 예전처럼 localStorage에서 읽는다. */
/* board.html이 store(=IndexedDB)로 저장하는 동기화 대상 키들.
   localStorage에서 읽으면 값이 없거나 낡아서 팀에 전파되지 않는다 → 반드시 어댑터로 읽고 쓴다. */
var IDBK={'cs_gamemodel_v1':1,'cs_terms_v1':1,'scout_tool_v1':1,'training_sessions_v1':1,'cs_squad_v1':1,'cs_vault_folders_v1':1,'cs_meet_sit_v1':1,
  /* 1.501 — 매치데스크(analysis.html)는 v309부터 IndexedDB에 저장한다.
     KEYS에만 넣고 여기 빠뜨리면 localStorage에서 빈 값으로 읽혀 서버에 안 올라간다("저장이 안 돼"). */
  'cs_analysis_workspaces_v1':1,'cs_analysis_team_library_v1':1,
  /* 1.504 — 노트도 IndexedDB로 이사(localStorage 5MB 한도 탈출). 여기 빠뜨리면 빈 값으로 읽혀 백업이 멈춘다 */
  'cs_notes_v1':1,'cs_note_papers_v1':1,
  /* 1.531 — 경기(cs_match_v1)는 board.html이 IndexedDB에 쓰는데(store.set) 여기 빠져 있어서
     동기화는 localStorage를 읽고 있었다. 보드가 쓴 값이 서버로 안 가고, 서버에서 받은 값도 보드가 못 봤다. */
  'cs_match_v1':1,
  /* 1.589 — 네 개가 더 빠져 있었다. 실제 기기의 IndexedDB 키 목록과 KEYS 를 맞춰 보고 찾았다.
     증상: 2026-08-05 스카우팅 후보 34명 → 1명. 이 목록에 없으면 kvWrite 가 **localStorage 쪽으로** 쓰는데
     앱은 IndexedDB 를 읽으므로, ① 서버에서 받은 값이 화면에 반영되지 않고
     ② 되돌리기(rescueRestore)도 localStorage 에만 써서 **복구가 조용히 실패**한다
     (게다가 성공으로 판단해 ps_rescue_ 백업 원본까지 지운다 — 아래 rescueRestore 수정 참고)
     ③ storage.get 은 IDB 가 비면 localStorage 값을 끌어와 IDB 에 심으므로 잘못된 값이 앱까지 번진다.
     cs_perms_v1(권한)·cs_team_matches_v1(경기)·process_coach_v1(주간 일정)도 같은 위험에 있었다. */
  'cs_scout_targets_v1':1,'cs_team_matches_v1':1,'cs_perms_v1':1,'process_coach_v1':1};
/* 워크스페이스 전환 시 비워야 하는데 IndexedDB에 사는 키들 — localStorage.removeItem으론 안 지워진다 */
/* 매치데스크(cs_analysis_*)는 여기 넣으면 안 된다 — 이 목록은 워크스페이스를 바꿀 때 지우는 대상이다.
   매치데스크는 공간이 아니라 사람에 붙는 개인 작업실이라 전환해도 남아야 한다(PERSONAL과 같은 이유). */
var IDB_CONTENT=['cs_drill_lib_v1','training_sessions_v1','training_session_cur_v1','cs_squad_v1','cs_vault_folders_v1','cs_meet_sit_v1',
  /* 1.531 — "다른 워크스페이스의 데이터가 현재 워크스페이스에 보인다"(QA)의 원인.
     board.html 이 IndexedDB(store.set)에 쓰는 공간 데이터인데 이 목록에 없어서, 팀을 바꿔도
     이전 팀 것이 그대로 남아 화면에 나왔다. localStorage 쪽(CONTENT)만 지워지고 있었다. */
  'cs_match_v1',        /* 경기 시계·기록 */
  'cs_board_stash_v1',  /* 작전판 스태시(미팅 세트 등) */
  'cs_snap_match_v1',   /* 경기 스냅샷(폐기 키 — 옛 기기 청소용으로 유지. 실제 키는 아래 v2) */
  /* 2.464 — QA #18: 1.531 수리 때 폐기 키(v1)만 적혀 있어 실제 경기 스냅샷(v2)·라이브
     작전판·뷰 스냅샷이 전환에서 살아남았다. BOARD_LOCAL(위 CONTENT 정의 참조)과 같은 세 키. */
  'cs_snap_match_v2','cs_board_live_v1','cs_snap_board_v1',
  'cs_editor_work_v1',  /* 편집 중이던 작업 */
  /* 1.642 — 1.589에서 IDB 정본이 됐지만 공간 전환 삭제 목록에 빠졌던 키.
     빠지면 A팀 일정·경기·권한·후보가 B팀에서 최초 판본으로 올라갈 수 있다. */
  'process_coach_v1','cs_team_matches_v1','cs_perms_v1','cs_scout_targets_v1'];
/* ── 1.631 · 공간을 바꿀 때 항목도 함께 비운다 ────────────────────────────────
   IDB_CONTENT 는 **이름을 적어 둔 고정 목록**이다. 항목 키(sq:<선수id>)는 이름을 미리 알 수 없다.
   여기 빠지면 A팀 선수 44명이 B팀으로 따라 들어가고, 다음 동기화에서 **B팀 서버로 올라간다.**
   1.531 이 정확히 이 모양이었다("다른 워크스페이스의 데이터가 현재 워크스페이스에 보인다") —
   그때는 board 가 IDB 에 쓰는 키가 목록에 없어서였다. 이번엔 목록에 적을 수가 없으니 훑는다.
   실패하면 전환 자체를 중단한다 — 확인 못 한 A팀 항목을 B팀으로 가져가는 것보다 안전하다. */
function idbItemKeys(){
  if(!window.storage||!window.storage.keys) return Promise.reject(new Error('선수 항목 목록을 확인할 수 없습니다'));
  return Promise.resolve(window.storage.keys())
    .then(function(ks){if(!Array.isArray(ks))throw new Error('선수 항목 목록 형식이 올바르지 않습니다');return ks.filter(isItemKey);})
    .catch(function(e){ syncDiagnostic('item-keys-scan',e); throw e; });
}
/* ── 2.244 · 전환 때 IDB에서 백업·비울 키 = 손 목록 + 실측 ──────────────────
   IDB_CONTENT 는 손으로 적는 목록인데, IDB 거주는 자동으로 늘어난다 — storage.get 이
   IDB 미스 때 localStorage 값을 IDB 에 심는 성질(1.589 ③) 탓에 어느 팀 키든 IDB 로
   들어올 수 있고(scout_tool_v1 이 실제 사례), 목록에 없으면 전환에서 살아남아
   **다음 팀 서버로 올라간다**("선수단·일정이 겹쳐", 2026-08-24 사용자).
   1.590 의 교훈(손 목록은 미끄러진다 → 실제 IDB 키를 읽는다)을 비우기에도 적용:
   실제 IDB 키 중 팀 콘텐츠(CONTENT — PERSONAL 제외라 노트·매치데스크는 남는다)와
   항목(sq:*)을 손 목록에 합친다. 실패하면 전환 중단(확인 못 한 자료를 가져가지 않는다). */
function idbSwitchKeys(){
  if(!window.storage||!window.storage.keys) return Promise.reject(new Error('전환 대상 키 목록을 확인할 수 없습니다'));
  return Promise.resolve(window.storage.keys())
    .then(function(ks){
      if(!Array.isArray(ks))throw new Error('전환 대상 키 목록 형식이 올바르지 않습니다');
      var set={}; IDB_CONTENT.forEach(function(k){set[k]=1;});
      ks.forEach(function(k){ if(isItemKey(k)||CONTENT.indexOf(k)>=0||isIdpPubKey(k))set[k]=1; });
      return Object.keys(set);
    })
    .catch(function(e){ syncDiagnostic('switch-keys-scan',e); throw e; });
}
try{ window.__psIdbSwitchKeys=idbSwitchKeys; }catch(_){}
/* ── 1.590 · IDB 키 목록을 손으로 유지하지 않는다 ────────────────────────────
   IDBK 는 "이 키는 IndexedDB 에 산다"를 **사람이 적어 둔** 목록이었다. 그런데 앱이 새 키를
   IDB 로 옮길 때마다 여기 적는 걸 잊으면, 동기화는 엉뚱하게 localStorage 를 읽고 쓴다 —
   그러면 받은 값이 화면에 안 나오고, 되돌리기도 조용히 실패한다(1.589 의 34명 사고).
   실제로 네 개가 빠져 있었고, 그전에도 cs_match_v1(1.531) · 노트(1.504) · 매치데스크(1.501)가
   같은 이유로 한 번씩 사고를 냈다. **목록을 고치는 것으로는 다음 번을 못 막는다.**

   그래서 실제 IndexedDB 에 있는 키를 매 동기화 회차에 읽어 IDBK 와 합친다.
   IDBK 는 이제 '아직 IDB 에 만들어지지 않았지만 IDB 로 갈 키'를 위한 바닥 값으로만 남는다.
   목록에 없던 키가 발견되면 조용히 넘어가지 않고 진단에 남긴다 — 정본 목록도 같이 고치려고. */
/* ── 1.590 · 올린 기록 ────────────────────────────────────────────────────────
   2026-08-05 스카우팅 후보 34명 → 1명 사고에서, 복구는 했지만 **언제 어느 기기에서
   1명짜리가 올라갔는지 끝내 추적하지 못했다.** 서버에는 마지막 값만 남고 누가 썼는지는 안 남는다.
   그래서 올릴 때마다 '무엇을 몇 개로 올렸는지'를 이 기기에 남긴다.
   값은 담지 않는다(용량·개인정보) — 키·개수·시각·기기만. 다음에 숫자가 튀면 어느 기기인지 바로 안다. */
var PUSHLOG='ps_push_log_v1', PUSHLOG_MAX=60;
function deviceTag(){
  try{ var d=localStorage.getItem('ps_device_tag');
    if(!d){ d=(navigator.platform||'기기').slice(0,10)+'-'+Math.random().toString(36).slice(2,6); localStorage.setItem('ps_device_tag',d); }
    return d; }catch(_){ return '기기'; }
}
function pushLogList(){ try{ return JSON.parse(localStorage.getItem(PUSHLOG)||'[]')||[]; }catch(_){ return []; } }
function pushLog(wid,rows){
  try{
    if(!rows||!rows.length)return;
    var items=rows.map(function(r){ return {k:r.k,n:psCount(r.v)}; })
                  .filter(function(x){ return x.n!=null; });      /* 셀 수 있는 것만 — 나머지는 소음 */
    if(!items.length)return;
    var a=pushLogList();
    a.push({at:Date.now(),wid:String(wid||'').slice(0,8),dev:deviceTag(),
            by:(function(){ try{ return getDisplayName()||''; }catch(_){ return ''; } })(),
            items:items});
    localStorage.setItem(PUSHLOG,JSON.stringify(a.slice(-PUSHLOG_MAX)));
  }catch(_){}
}
try{ window.PSSyncPushLog=pushLogList; }catch(_){}
var IDB_LIVE={}, _idbLiveAt=0;
/* ── 1.630 · 항목 단위 저장의 열쇠는 **접두사**다 ────────────────────────────
   앞으로 선수 한 명이 키 하나가 된다(sq:<선수id>). 그 키들을 IDBK 처럼 **손으로 적은
   목록**으로 관리하는 길은 1.590 에서 이미 실패했다 — 적는 걸 잊으면 동기화가 엉뚱한
   저장소를 읽고, 받은 값이 화면에 안 나오고, 되돌리기도 조용히 실패한다.
   그래서 항목 키는 이름 규칙 하나로 판정한다. 목록에 적을 것이 없으니 잊을 것도 없다.

   왜 IndexedDB 인가 — 선수 사진이 이 자료에 들어 있다. localStorage 5MB 한도는
   이미 한 번 밟았고(1.504 에서 노트를 IDB 로 옮긴 이유), 이사 중에는 통짜와 항목을
   둘 다 들고 있으므로 사진이 두 벌이 된다. localStorage 에 두면 그 순간 터진다.

   ⚠ 접두사에 '_' 를 쓰지 않는다. SQL 의 like 에서 '_' 는 한 글자 와일드카드라
   cs\_idp\_v1\_% 처럼 매번 이스케이프해야 한다(실제로 그렇게 쓰고 있다). ':' 는 그냥 쓴다. */
var ITEMP='sq:';
function isItemKey(k){ return !!(k&&k.indexOf(ITEMP)===0); }
function idbBacked(k){ return !!(window.storage && (IDBK[k]||IDB_LIVE[k]||isItemKey(k))); }

/* ── 권한 문서 읽기 (1.619) ──
   푸시 권한 판정은 동기(sync)로 일어나는데 cs_perms_v1 은 IndexedDB 에 산다.
   그래서 ①localStorage 거울을 먼저 보고 ②없으면 미리 받아 둔 IDB 사본을 쓴다.
   이 값을 못 읽으면 role 이 'player' 로 닫히므로(fail-closed), 읽기 경로를 확실히 해 둬야
   정당한 스태프가 억울하게 막히지 않는다. */
var __permsRaw=null,__permsOwner=null,__permsGeneration=0,__permsPrimeSequence=0;
function permsCacheSet(raw,owner){
  if(__permsRaw!==raw||JSON.stringify(__permsOwner)!==JSON.stringify(owner)){
    __permsGeneration++;__permsRaw=raw;__permsOwner=owner;
  }
}
function permsRaw(){
  if(!dataUnlocked()){permsCacheSet(null,null);return null;}
  try{var v=localStorage.getItem('cs_perms_v1');if(v!=null){permsCacheSet(v,rpcContext());return v;}}catch(_){}
  try{rpcCurrent(__permsOwner);return __permsRaw;}catch(_){permsCacheSet(null,null);return null;}
}
function permsPrime(){
  if(!dataUnlocked()||!window.storage||!window.storage.get) return Promise.resolve();
  var owner=rpcContext(),generation=__permsGeneration,sequence=++__permsPrimeSequence,mirror=null;
  try{mirror=localStorage.getItem('cs_perms_v1');}catch(_){}
  return Promise.resolve(window.storage.get('cs_perms_v1')).then(function(r){
    rpcCurrent(owner);if(!dataUnlocked())return;
    /* 같은 계정에서도 새 권한/역할을 관측한 뒤 늦은 IDB 사본으로 되돌리지 않는다. */
    if(sequence!==__permsPrimeSequence||generation!==__permsGeneration)return;
    try{if(localStorage.getItem('cs_perms_v1')!==mirror)return;}catch(_){}
    if(r&&r.value!=null){
      permsCacheSet(r.value,owner);
      /* 거울이 없으면 만들어 둔다 — 3KB 남짓이라 한도 걱정이 없고,
         이게 있어야 다음 회차 권한 판정이 IDB 를 기다리지 않는다. */
      try{ if(localStorage.getItem('cs_perms_v1')===null) localStorage.setItem('cs_perms_v1',r.value); }catch(_){}
    }
  }).catch(function(){});
}
function idbRefreshLive(){
  if(!window.storage||!window.storage.keys) return Promise.resolve();
  if(Date.now()-_idbLiveAt<60000) return Promise.resolve();      /* 1분 캐시 — 매 회차 전수 조회는 낭비 */
  return Promise.resolve(window.storage.keys()).then(function(ks){
    var live={},unknown=[];
    (ks||[]).forEach(function(k){
      live[k]=1;
      /* 동기화 대상(KEYS)인데 정본 목록에 없다 = 예전 사고와 같은 조건 */
      if(!IDBK[k] && KEYS.indexOf(k)>=0) unknown.push(k);
    });
    IDB_LIVE=live; _idbLiveAt=Date.now();
    if(unknown.length) syncDiagnostic('idbk-missing',new Error('IDBK 누락: '+unknown.join(',')));
    return unknown;
  }).catch(function(e){ syncDiagnostic('idbk-scan',e); });
}
try{ window.PSSyncIDBCheck=idbRefreshLive; }catch(_){}
function kvPreload(){
  if(!window.storage) return Promise.resolve({});
  return idbRefreshLive().then(function(){
    /* 정본 목록 + 실제 IDB 에 있는 동기화 대상 키를 모두 읽는다 */
    var set={};
    Object.keys(IDBK).forEach(function(k){ set[k]=1; });
    /* 1.630 — 항목 키(sq:*)는 KEYS 에 없다(고정 배열이라 있을 수가 없다). 접두사로 받는다. */
    Object.keys(IDB_LIVE).forEach(function(k){ if(KEYS.indexOf(k)>=0||(ITEMS_ACTIVE&&isItemKey(k))) set[k]=1; });
    var ks=Object.keys(set), vals={};
    return Promise.all(ks.map(function(k){
      /* 읽기 실패를 빈 값으로 취급하면 서버본으로 잘못 덮을 수 있으므로 전체 동기화를 중단한다. */
      return window.storage.get(k).then(function(r){ vals[k]=r?r.value:null; });
    })).then(function(){ return vals; });
  });
}
/* ══ 1.630 · kv 전송을 **나눠 보낸다** ═══════════════════════════════════════
   지금까지 kv 는 "키가 몇십 개"라는 가정 위에 서 있었다 — pull 은 키 전부를 URL 하나에
   넣고, push 는 바뀐 행 전부를 POST 하나로 보낸다. 선수 한 명이 키 하나가 되면 그 가정이
   바로 무너진다: 새 기기 첫 동기화가 URL 길이를 넘고, 첫 이사는 사진 든 44명을 한 번에 보낸다.
   둘 다 **전부 실패**한다 — 한 명이 아니라 그 회차 전체가.

   보관함(syncLibrary)은 같은 문제를 이미 겪고 청크 분할로 풀어 뒀다(pull 20개 · push 700KB/15행).
   같은 잣대를 kv 로 옮겨 온다. 지금 규모에서는 청크가 하나뿐이라 **동작이 달라지지 않는다** —
   이건 항목 이사를 받기 위한 바닥 공사다. */
var KV_PULL_CHUNK=20, KV_PUSH_BYTES=700000, KV_PUSH_ROWS=15;
/* PostgREST in.(…) — 값을 따옴표로 감싼다. 지금 키는 전부 [a-z0-9_] 라 없어도 되지만
   항목 키(sq:<id>)는 id 에 무엇이 들어올지 이 파일이 정하지 않는다. 보관함과 같은 방식. */
function kvInFilter(keys){ return 'k=in.('+encodeURIComponent('"'+keys.join('","')+'"')+')'; }

/* ══ 2.352 · 팀 자료 통째로 가져오기 / 올리기 ═══════════════════════════════════
   사용자: "앱 설정 데이터에서 팀것 데이터 전부 한번에 가져오기랑 한번에 올리기".
   평소 동기화는 **양방향 병합**이라 "지금 팀 것으로 통일" · "지금 내 것으로 통일" 을 못 한다.
   기기를 바꿨거나, 한쪽이 확실히 맞을 때 쓰는 **한 방향 도구**다.
   ⚠ 되돌릴 수 없는 쪽이라 화면에서 **두 번 묻는다**(app.html) — 여기서는 실행만 한다.
   ⚠ 개인 키(PERSONAL — 내 노트·분석)는 **건드리지 않는다.** 워크스페이스에 속하지 않고 나를 따라다닌다.
   ⚠ 가져오기는 `kvWrite` 로 쓴다 — 덮기 전 값을 rescue 에 남기는 기존 안전망을 그대로 탄다.
      메타(hash·cupd)도 함께 맞춰야 다음 회차가 "내가 고쳤다"고 오해해 되돌리지 않는다.
   ⚠ 올리기는 서버 응답 원문을 대조하는 `kvPushRows` 를 그대로 쓴다(거짓 성공 금지). */
function bulkKeys(){
  var out=[];
  KEYS.forEach(function(k){ if(!PERSONAL[k])out.push(k); });
  /* 2.603 — 보관함(LIBKEY)은 ps_library 행으로 따로 동기화된다(library_pull/push). 여기서 ps_kv 에 통째로 올리면 8MB 한 줄이 생기고
     다른 기기가 회차마다 그걸 받는다(위 2.603 주석). 더는 싣지 않는다 — 통째 가져오기(bulkPull)는 옛 줄이 있으면 그대로 읽는다. */
  return out;
}
function bulkGuard(){
  if(!dataUnlocked())return '로그인한 계정의 자료를 확인한 뒤 쓸 수 있어요';
  if(!activeWs())return '워크스페이스를 확인하지 못했어요';
  if(scheduleHeld())return '일정 편집을 끝내고 저장이 끝난 뒤 다시 시도해 주세요';
  if(navigator.onLine===false)return '오프라인이에요 — 연결된 뒤 다시 시도해 주세요';
  return '';
}
/* 팀 → 이 기기. 서버에 있는 키만 덮는다(서버에 없는 키는 그대로 둔다 — 지우는 도구가 아니다) */
function bulkPull(){
  var g=bulkGuard(); if(g)return Promise.resolve({error:g});
  if(busy)return Promise.resolve({error:'동기화가 도는 중이에요 — 잠시 뒤 다시 시도해 주세요'});
  var wid=activeWs(), keys=bulkKeys();
  if(workspaceSwitchGuardRead())return Promise.resolve({error:'팀 전환이 끝난 뒤 다시 시도해 주세요'});
  var bulkOwnerSeal='',bulkSwitchSeal=workspaceSwitchGuardRaw(),bulkSwitchEpoch=workspaceSwitchEpochRaw();
  try{bulkOwnerSeal=String(localStorage.getItem(OWNERKEY)||'');}catch(_){}
  function bulkOwnerCurrent(){
    var seal='';try{seal=String(localStorage.getItem(OWNERKEY)||'');}catch(_){return false;}
    return !workspaceSwitchGuardRead()&&String(activeWs()||'')===String(wid)&&dataUnlocked()&&seal===bulkOwnerSeal
      &&workspaceSwitchGuardRaw()===bulkSwitchSeal&&workspaceSwitchEpochRaw()===bulkSwitchEpoch;
  }
  return ensureToken().then(function(at){
    if(!at)return {error:'로그인 확인이 필요해요'};
    return kvPullValues(at,wid,keys).then(function(rows){
      rows=rows||[];
      return Promise.all(rows.map(function(r){
        if(r==null||r.v==null)return {r:r,skip:true};
        return currentValueForKey(r.k).then(function(loc){return {r:r,loc:loc};});
      })).then(function(entries){
        var skipped=[],failures=[];
        return Promise.all(entries.map(function(entry){
          var r=entry.r;if(entry.skip||r==null||r.v==null)return;
          if(scheduleHeld()&&r.k===SCHEDULE_KEY){skipped.push(r.k);return;}
          var guard={stale:false},rowWrites=[];
          if(!kvWrite(r.k,r.v,rowWrites,entry.loc,guard,bulkOwnerCurrent)){skipped.push(r.k);return;}
          return Promise.all(rowWrites).then(function(){
            if(!bulkOwnerCurrent())throw syncIssue('sync_workspace_changed','bulk_pull_write','팀 자료를 받는 중 작업 공간이 바뀌었습니다');
            if(guard.stale){skipped.push(r.k);return null;}
            return currentValueForKey(r.k).then(function(cur){
              if(cur!==r.v){skipped.push(r.k);return null;}
              /* activeWs를 다시 읽지 않고 캡처한 wid의 기준본에만 쓴다. */
              return syncBaseSet(r.k,r.v,wid).then(function(baseOk){
                if(baseOk!==true)syncDiagnostic('bulk-pull-base',new Error(String(r.k)));
                if(!bulkOwnerCurrent())throw syncIssue('sync_workspace_changed','bulk_pull_base','팀 자료를 받는 중 작업 공간이 바뀌었습니다');
                return r;
              },function(e){
                /* 본문은 이미 exact 서버본이다. meta를 함께 확정해 다음 회차가 이것을
                   새 로컬 편집으로 오인해 되올리지 않게 하고, 기준본 실패만 진단한다. */
                syncDiagnostic('bulk-pull-base',e);return r;
              });
            });
          }).catch(function(e){
            if(!bulkOwnerCurrent())throw e;
            if(e&&e.psCode==='sync_local_changed'){skipped.push(r.k);return null;}
            failures.push(e);return null;
          });
        })).then(function(planned){
          if(!bulkOwnerCurrent())throw syncIssue('sync_workspace_changed','bulk_pull_commit','팀 자료를 받는 중 작업 공간이 바뀌었습니다');
          planned=planned.filter(Boolean);
          /* 느린 IDB/base 저장 사이 다른 탭이 확정한 다른 키의 meta를
             시작 시점 스냅샷으로 되감지 않도록 최신 meta에 받은 키만 패치한다. */
          var m=meta();
          planned.forEach(function(r){m.h[r.k]=hash(r.v);m.c[r.k]=r.cupd;nSet(m,r.k,r.v);});
          setMetaExact(m);
          planned.forEach(function(r){try{holdClear(r.k);importApprovalClear(r.k);}catch(_){}});
          if(failures.length)throw failures[0];
          return {ok:1,n:planned.length,skipped:skipped,total:rows.length};
        });
      });
    });
  }).catch(function(e){ syncDiagnostic('bulk-pull',e); return {error:String(e&&e.message||e).slice(0,120)}; });
}
/* 이 기기 → 팀. 값이 있는 키만 올린다(빈 키로 서버를 지우지 않는다) */
function bulkPush(){
  var g=bulkGuard(); if(g)return Promise.resolve({error:g});
  if(busy)return Promise.resolve({error:'동기화가 도는 중이에요 — 잠시 뒤 다시 시도해 주세요'});
  var wid=activeWs(), keys=bulkKeys();
  if(workspaceSwitchGuardRead())return Promise.resolve({error:'팀 전환이 끝난 뒤 다시 시도해 주세요'});
  var bulkOwnerSeal='',bulkSwitchSeal=workspaceSwitchGuardRaw(),bulkSwitchEpoch=workspaceSwitchEpochRaw(),bulkSession=getSess(),bulkUid=String(bulkSession&&bulkSession.uid||'');
  try{bulkOwnerSeal=String(localStorage.getItem(OWNERKEY)||'');}catch(_){}
  function bulkOwnerCurrent(){
    var seal='',own=cacheOwner(),ss=getSess();try{seal=String(localStorage.getItem(OWNERKEY)||'');}catch(_){return false;}
    return !workspaceSwitchGuardRead()&&String(activeWs()||'')===String(wid)&&dataUnlocked()&&
      !!own&&String(own.wid||'')===String(wid)&&String(own.uid||'')===bulkUid&&
      !!ss&&String(ss.uid||'')===bulkUid&&seal===bulkOwnerSeal&&
      workspaceSwitchGuardRaw()===bulkSwitchSeal&&workspaceSwitchEpochRaw()===bulkSwitchEpoch;
  }
  function requireBulkOwner(stage){if(bulkOwnerCurrent())return true;throw syncIssue('sync_workspace_changed',stage||'bulk_push_guard','팀 자료를 올리는 중 작업 공간이 바뀌었습니다');}
  return ensureToken().then(function(at){
    if(!at)return {error:'로그인 확인이 필요해요'};
    requireBulkOwner('bulk_push_token');
    return Promise.all(keys.map(function(k){
      requireBulkOwner('bulk_push_read_before');
      return currentValueForKey(k).then(function(v){requireBulkOwner('bulk_push_read_after');return {k:k,v:v};})
        .catch(function(e){requireBulkOwner('bulk_push_read_error');return {k:k,v:null};});
    })).then(function(vals){
      requireBulkOwner('bulk_push_rows');
      var now=Date.now(), rows=[];
      vals.forEach(function(x){
        if(x.v==null||x.v==='')return;                      /* 빈 것으로 팀 자료를 지우지 않는다 */
        rows.push({workspace_id:wid,k:x.k,v:x.v,cupd:now});
      });
      if(!rows.length)return {ok:1,n:0,total:0};
      /* kvPushRows는 일정·스카우팅 그림을 blob 참조로 바꾸며 rows를 in-place 변경한다.
         서버로 보낼 wire 본과 이 기기의 full 원문 기준본을 분리해 로컬이 즉시 dirty로 오판되지 않게 한다. */
      var commitRows=rows.map(function(r){return {workspace_id:r.workspace_id,k:r.k,v:r.v,cupd:r.cupd};}),confirmedVersions={};
      return kvPushRows(at,rows,function(ch){(ch||[]).forEach(function(r){confirmedVersions[r.k]=r.cupd;});},'bulk_push',bulkOwnerCurrent).then(function(){
        requireBulkOwner('bulk_push_server_done');
        var confirmedRows=commitRows.filter(function(r){return Object.prototype.hasOwnProperty.call(confirmedVersions,r.k);});
        // Keep the full local body, but commit the version that the exact
        // server acknowledgement returned, including an idempotent retry.
        confirmedRows.forEach(function(r){r.cupd=confirmedVersions[r.k];});
        return Promise.all(confirmedRows.map(function(r){return syncBaseSet(r.k,r.v,wid);})).then(function(){
          requireBulkOwner('bulk_push_base_done');
          /* 다른 탭이 그새 확정한 meta 형제를 보존하고 이 작업이 올린 키만 최신본에 합친다. */
          var m=meta();
          confirmedRows.forEach(function(r){m.h[r.k]=hash(r.v);m.c[r.k]=r.cupd;nSet(m,r.k,r.v);});
          setMetaExact(m);
          requireBulkOwner('bulk_push_commit');
          return {ok:1,n:confirmedRows.length,total:commitRows.length,skipped:commitRows.length-confirmedRows.length};
        });
      });
    });
  }).catch(function(e){ syncDiagnostic('bulk-push',e); return {error:String(e&&e.message||e).slice(0,120)}; });
}

/* ══ 2.622 · 일정 그림(thumb) 분리 전송 ═══════════════════════════════════════════
   보낼 때 "thumb":"<svg…>" → "thumb":"","thumbRef":"<해시>", 그림은 ps_blob(workspace_id,h,v) 에 한 번만(내용 주소). 받을 때 IDB 캐시(ps_blob:<h>) → ps_blob 차례로 되돌린다(2.630 엠블럼도 · BLOB_KEYS 1).
   3.315 — 일정(BLOB_KEYS 2)은 기기 사본도 참조만: 받을 때 그림은 캐시에만(schedHydrate keep), 화면은 schedule-thumb-ref.js 가 메모리에서 되돌리고 저장 때 다시 뗀다.
     그림을 품은 옛 기기 사본(11/17 풋볼A 맥 8MB — 작은 저장소 가득)은 회차가 PSSchedBlob.diet 로 뗀 같은 문서로 바꾼다.
   ⚠ 조각은 JSON 이스케이프된 그대로 저장·복원(바이트 정확) · 2.623 콜론 뒤 공백(\s*)도 보존(SQL jsonb::text 복구 문서). 옛 앱판은 썸네일만 안 보이고 저장하면 Ref 를 그대로 올린다(손실 없음).
   ⚠ ps_blob 이 없거나(404) 권한이 없으면(403·401) 세션에서 끄고 통째 전송 — SQL·배포 순서에 안전. */
var BLOB_MIN=512, BLOB_PREFIX='ps_blob:', BLOB_IN=40, BLOB_UP_BYTES=900000, blobOff=false;
var BLOB_KEYS={process_coach_v1:2,scout_tool_v1:1};
var BLOB_RE_STRIP=/"(thumb|emblem)":(\s*)"((?:[^"\\]|\\.){512,})"/g;    /* JSON 문자열 내용(이스케이프 포함), 512자 이상만 */
function blobHash(s){
  try{ if(window.crypto&&crypto.subtle&&window.TextEncoder){ return crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)).then(function(b){ var a=new Uint8Array(b),h=''; for(var i=0;i<12;i++)h+=('0'+a[i].toString(16)).slice(-2); return h; }); } }catch(_){}
  return Promise.resolve((function(){ var h1=5381,h2=52711,i=s.length; while(i){var c=s.charCodeAt(--i); h1=(h1*33)^c; h2=(h2*33)^c;} return ('00000000'+(h1>>>0).toString(16)).slice(-8)+('00000000'+(h2>>>0).toString(16)).slice(-8)+('00000000'+(s.length>>>0).toString(16)).slice(-8); })());
}
function blobCacheGet(h){ if(!window.storage)return Promise.resolve(null); return window.storage.get(BLOB_PREFIX+h).then(function(r){return r&&typeof r.value==='string'?r.value:null;}).catch(function(){return null;}); }
function blobCacheSet(h,v){ if(!window.storage)return Promise.resolve(); return window.storage.set(BLOB_PREFIX+h,v).catch(function(){}); }
/* 문서에서 그림을 떼어 낸다 → {v:떼어 낸 문서, blobs:[{h,v}]}. 떼어 낼 게 없으면 원문 그대로. 두 번 적용해도 같다(멱등). */
/* 2.903 — 떼어 낼 원본 그림 옆에 남은 옛 *Ref 를 지운다(남기면 Ref 둘 → schedRefParts 거부 → 모든 기기 빈 그림). 그런 객체가 있을 때만 다시 직렬화 */
function schedDropStaleRefs(raw){
  raw=String(raw); if(raw.indexOf('Ref"')<0)return raw;
  var doc; try{ doc=JSON.parse(raw); }catch(_){ return raw; }
  var hit=false;
  (function walk(o){ if(!o||typeof o!=='object')return; if(Array.isArray(o)){ o.forEach(walk); return; }
    ['thumb','emblem'].forEach(function(k){ var v=o[k]; if(typeof v==='string'&&JSON.stringify(v).length-2>=BLOB_MIN&&Object.prototype.hasOwnProperty.call(o,k+'Ref')){ delete o[k+'Ref']; hit=true; } });
    Object.keys(o).forEach(function(k){ walk(o[k]); }); })(doc);
  return hit?JSON.stringify(doc):raw;
}
function schedStrip(raw){
  raw=schedDropStaleRefs(raw);
  var segs={}; String(raw).replace(BLOB_RE_STRIP,function(all,key,ws,seg){ segs[seg]=1; return all; });
  var keys=Object.keys(segs); if(!keys.length)return Promise.resolve({v:raw,blobs:[]});
  return Promise.all(keys.map(blobHash)).then(function(hs){
    var map={}; keys.forEach(function(s,i){map[s]=hs[i];});
    var v=String(raw).replace(BLOB_RE_STRIP,function(all,key,ws,seg){ return '"'+key+'":'+ws+'"","'+key+'Ref":"'+map[seg]+'"'; });
    return {v:v,blobs:keys.map(function(s){return {h:map[s],v:s};})};
  });
}
/* SQL jsonb가 키 순서·공백을 바꿔도 같은 객체의 빈 값과 짝 Ref를 찾는다.
   전체 재직렬화 대신 JSON 토큰 위치만 기록해 그림 외의 원문 바이트를 보존한다. */
function schedRefParts(raw){
  raw=String(raw);var parts=[],lex=/"(?:[^"\\]|\\.)*"|[{}\[\]:,]|[^\s{}\[\]:,]+/g,t;
  function next(){t=lex.exec(raw);}
  function walk(){
    var start=t.index,token=t[0],end,fields=[],seen={},key,value,comma;
    if(token==='{'){
      next();while(t[0]!=='}'){
        key={name:JSON.parse(t[0]),start:t.index};next();next();value=walk();comma=t[0]===','?t.index:-1;
        fields.push({name:key.name,start:key.start,value:value,comma:comma});if(comma<0)break;next();
      }
      end=t.index+1;next();
      fields.forEach(function(f,i){if(f.name==='thumb'||f.name==='emblem'||f.name==='thumbRef'||f.name==='emblemRef'){if(seen[f.name]===undefined)seen[f.name]=i;else seen[f.name]=-1;}});
      ['thumb','emblem'].forEach(function(name){var a=seen[name],b=seen[name+'Ref'],extra=[];if(a===undefined||b===undefined||a<0)return;
        /* 2.903 — Ref 가 겹쳐도 빈 값 «바로 다음» Ref(schedStrip 모양)는 믿고 나머지 옛 Ref 는 복원 때 지운다(값 필드가 겹치면 거부) */
        if(b<0){ if(!(fields[a+1]&&fields[a+1].name===name+'Ref'))return; b=a+1; fields.forEach(function(f,i){ if(f.name===name+'Ref'&&i!==b)extra.push(i); }); }
        var h=fields[b].value.text;
        if(fields[a].value.text===''&&typeof h==='string'&&/^[0-9a-f]{16,64}$/.test(h))parts.push({fields:fields,value:a,ref:b,h:h,extra:extra});});
      return {start:start,end:end};
    }
    if(token==='['){next();while(t[0]!==']'){walk();if(t[0]!==',')break;next();}end=t.index+1;next();return {start:start,end:end};}
    end=start+token.length;next();return {start:start,end:end,text:token.charAt(0)==='"'?JSON.parse(token):undefined};
  }
  try{JSON.parse(raw);next();walk();return parts;}catch(_){return [];}
}
function schedRefs(raw){var m={};schedRefParts(raw).forEach(function(p){m[p.h]=1;});return Object.keys(m);}
function schedRestore(raw,parts,map){
  var edits=[],groups=[];
  parts.forEach(function(p){var seg=map[p.h];if(typeof seg!=='string')return;
    try{if(typeof JSON.parse('"'+seg+'"')!=='string')return;}catch(_){return;}
    var v=p.fields[p.value].value;edits.push({start:v.start,end:v.end,v:'"'+seg+'"'});
    var g=groups.filter(function(x){return x.fields===p.fields;})[0];if(!g){g={fields:p.fields,removed:{}};groups.push(g);}g.removed[p.ref]=1;(p.extra||[]).forEach(function(i){g.removed[i]=1;});
  });
  groups.forEach(function(g){var f=g.fields;for(var i=0;i<f.length;i++){if(!g.removed[i])continue;var first=i;while(i+1<f.length&&g.removed[i+1])i++;
    edits.push({start:first?f[first-1].comma:f[first].start,end:first?f[i].value.end:f[i].comma+1,v:''});
  }});
  var out=String(raw);edits.sort(function(a,b){return b.start-a.start;}).forEach(function(e){out=out.slice(0,e.start)+e.v+out.slice(e.end);});return out;
}
function blobInFilter(hs){ return 'h=in.('+hs.map(function(h){return '"'+h+'"';}).join(',')+')'; }
function blobDisable(stage,status){ blobOff=true; try{ syncDiagnostic('blob-off',new Error(stage+' '+status)); }catch(_){} }
/* 서버에 없는 그림만 올린다. 404/403/401 이면 기능을 끄고 false 를 돌려 통째 전송으로 물러선다. */
function blobEnsure(at,wid,blobs){
  if(blobOff||!blobs||!blobs.length)return Promise.resolve(!blobOff);
  var have={}, chunks=[]; for(var i=0;i<blobs.length;i+=BLOB_IN)chunks.push(blobs.slice(i,i+BLOB_IN));
  return chunks.reduce(function(p,ch){ return p.then(function(ok){ if(!ok)return false;
    return syncFetch('blob_have',BASE+'/rest/v1/ps_blob?workspace_id=eq.'+encodeURIComponent(wid)+'&'+blobInFilter(ch.map(function(b){return b.h;}))+'&select=h',{headers:hj(at)})
      .then(function(r){ if(r.status===404||r.status===403||r.status===401){blobDisable('blob_have',r.status);return false;} if(!r.ok)throw syncHttpError('blob_have',r.status); return r.json().then(function(rows){ (rows||[]).forEach(function(x){have[x.h]=1;}); return true; }); });
  }); },Promise.resolve(true)).then(function(ok){
    if(!ok)return false;
    var miss=blobs.filter(function(b){return !have[b.h];}); if(!miss.length)return true;
    var ups=[],cur=[],sz=0; miss.forEach(function(b){ if(cur.length&&sz+b.v.length>BLOB_UP_BYTES){ups.push(cur);cur=[];sz=0;} cur.push({workspace_id:wid,h:b.h,v:b.v}); sz+=b.v.length; }); if(cur.length)ups.push(cur);
    return ups.reduce(function(p,ch){ return p.then(function(ok2){ if(!ok2)return false;
      var h=hj(at); h['Prefer']='resolution=ignore-duplicates,return=minimal';
      return syncFetch('blob_push',BASE+'/rest/v1/ps_blob?on_conflict=workspace_id,h',{method:'POST',headers:h,body:JSON.stringify(ch)})
        .then(function(r){ if(r.status===404||r.status===403||r.status===401){blobDisable('blob_push',r.status);return false;} if(!r.ok)throw syncHttpError('blob_push',r.status); return true; });
    }); },Promise.resolve(true));
  });
}
/* 올리기 직전: 일정 행의 그림을 떼어 ps_blob 에 올리고 행에는 참조만 남긴다. 그림은 이 기기 캐시에도 둔다. */
function blobPrepRows(at,rows){
  var todo=(rows||[]).filter(function(r){return r&&BLOB_KEYS[r.k]&&typeof r.v==='string'&&!blobOff;});
  return todo.reduce(function(p,r){ return p.then(function(){
    return schedStrip(r.v).then(function(res){
      if(!res.blobs.length)return;
      return Promise.all(res.blobs.map(function(b){return blobCacheSet(b.h,b.v);})).then(function(){
        return blobEnsure(at,r.workspace_id,res.blobs).then(function(ok){ if(ok)r.v=res.v; });
      });
    }).then(function(){   /* 3.315 — 이 기기에서 만든 참조의 그림(캐시에만 있다)을 서버에 */
      if(BLOB_KEYS[r.k]>1&&typeof PSSchedBlob!=='undefined')return PSSchedBlob.ensure(at,r,{refs:schedRefs,get:blobCacheGet,ensure:blobEnsure,parts:schedRefParts,restore:schedRestore});
    });
  }); },Promise.resolve());
}
/* 받은 직후: thumbRef 를 그림으로 되돌린다(keep 이면 캐시만 채우고 원문 그대로). 못 받은 참조는 그대로 둔다(썸네일만 비고, 다음에 다시 받는다). */
function schedHydrate(at,wid,raw,keep){
  var parts=schedRefParts(raw),seen={};parts.forEach(function(p){seen[p.h]=1;});var refs=Object.keys(seen); if(!refs.length)return Promise.resolve(raw);
  var map={};
  return Promise.all(refs.map(function(h){ return blobCacheGet(h).then(function(v){ if(v!=null)map[h]=v; }); })).then(function(){
    var miss=refs.filter(function(h){return map[h]==null;}); if(!miss.length||!at)return;
    var chunks=[]; for(var i=0;i<miss.length;i+=BLOB_IN)chunks.push(miss.slice(i,i+BLOB_IN));
    return chunks.reduce(function(p,ch){ return p.then(function(){
      return syncFetch('blob_pull',BASE+'/rest/v1/ps_blob?workspace_id=eq.'+encodeURIComponent(wid)+'&'+blobInFilter(ch)+'&select=h,v',{headers:hj(at)})
        .then(function(r){ if(r.status===404){blobDisable('blob_pull',404);return [];} if(!r.ok)throw syncHttpError('blob_pull',r.status); return r.json(); })
        .then(function(rows){ return Promise.all((rows||[]).map(function(x){ if(x&&typeof x.v==='string'){ map[x.h]=x.v; return blobCacheSet(x.h,x.v); } })); });
    }); },Promise.resolve());
  }).then(function(){
    return keep?raw:schedRestore(raw,parts,map);
  });
}
/* 2.904 — 이력(ps_kv_history) 원문은 전송 모양 — 되돌리기로 쓰기 전에 그림을 되돌린다(일정은 3.315 캐시만). 서버에서 못 받으면 캐시로만, 그래도 없으면 원문 그대로.
   BLOB_KEYS 밖 · 참조 없는 문서는 바이트 그대로. */
function histHydrate(k,raw,wid){
  if(!BLOB_KEYS[k]||typeof raw!=='string')return Promise.resolve(raw);
  var parts=[],keep=BLOB_KEYS[k]>1; try{ parts=schedRefParts(raw); }catch(_){}
  if(!parts.length)return Promise.resolve(raw);
  function cacheOnly(e){ try{ syncDiagnostic('hist-hydrate',e); }catch(_){} return schedHydrate(null,wid,raw,keep); }
  return Promise.resolve().then(function(){ return ensureToken(); }).catch(function(){ return null; }).then(function(at){
    return at?schedHydrate(at,wid,raw,keep).catch(cacheOnly):schedHydrate(null,wid,raw,keep);
  }).then(function(out){
    if(typeof out!=='string'||!out||out===raw)return raw;
    try{ JSON.parse(out); }catch(_){ return raw; }   /* 되돌린 문서가 JSON 이 아니면 원문 */
    return out;
  },function(){ return raw; });
}
/* ══ 2.727 · 보관함 사진 분리(사용자 «갑시다», 2026-09-09 — data:image 행이 ps_library 의 절반) ═══════════
   2.622 와 같은 방식: 올리기 직전 «값 전체가 data:image…base64»(512자~1.9MB)를 ps_blob 로 떼고 자리에 "psblob:<해시>". 받을 때 캐시 → 서버. 기기 안 보관함 모양은 그대로.
   정규식은 JSON 값 시작(:·[·, 뒤)만 — SVG «안»의 href=\"data:image…\" 는 앞이 \ 라 안 잡힌다. 옛 앱판은 그 사진만 안 보인다(손실 없음). blobOff 면 통째 전송. */
var LIB_BLOB_RE_STRIP=/([:\[,]\s*)"(data:image\/[\w.+-]+;base64,[A-Za-z0-9+\/=]{512,})"/g;
var LIB_BLOB_RE_REF=/"psblob:([0-9a-f]{16,64})"/g;
var LIB_BLOB_MAX=1900000;   /* ps_blob v 상한 2,000,000 — 그보다 큰 사진은 그냥 둔다 */
function libBlobStrip(raw){
  var segs={}; String(raw).replace(LIB_BLOB_RE_STRIP,function(all,pre,seg){ if(seg.length<=LIB_BLOB_MAX)segs[seg]=1; return all; });
  var keys=Object.keys(segs); if(!keys.length)return Promise.resolve({v:raw,blobs:[]});
  return Promise.all(keys.map(blobHash)).then(function(hs){
    var map={}; keys.forEach(function(s,i){map[s]=hs[i];});
    var v=String(raw).replace(LIB_BLOB_RE_STRIP,function(all,pre,seg){ return map[seg]?(pre+'"psblob:'+map[seg]+'"'):all; });
    return {v:v,blobs:keys.map(function(s){return {h:map[s],v:s};})};
  });
}
function libBlobRefs(raw){ var m={},x; LIB_BLOB_RE_REF.lastIndex=0; while((x=LIB_BLOB_RE_REF.exec(String(raw))))m[x[1]]=1; LIB_BLOB_RE_REF.lastIndex=0; return Object.keys(m); }
/* 참조 → 그림 맵. 캐시에 없는 것만 서버에서 묶어 받아 캐시에 넣는다(schedHydrate 와 같은 순서) */
function blobFetchMap(at,wid,refs){
  var map={};
  return Promise.all(refs.map(function(h){ return blobCacheGet(h).then(function(v){ if(v!=null)map[h]=v; }); })).then(function(){
    var miss=refs.filter(function(h){return map[h]==null;}); if(!miss.length||!at||blobOff)return;
    var chunks=[]; for(var i=0;i<miss.length;i+=BLOB_IN)chunks.push(miss.slice(i,i+BLOB_IN));
    return chunks.reduce(function(p,ch){ return p.then(function(){
      return syncFetch('blob_pull',BASE+'/rest/v1/ps_blob?workspace_id=eq.'+encodeURIComponent(wid)+'&'+blobInFilter(ch)+'&select=h,v',{headers:hj(at)})
        .then(function(r){ if(r.status===404){blobDisable('blob_pull',404);return [];} if(!r.ok)throw syncHttpError('blob_pull',r.status); return r.json(); })
        .then(function(rows){ return Promise.all((rows||[]).map(function(x){ if(x&&typeof x.v==='string'){ map[x.h]=x.v; return blobCacheSet(x.h,x.v); } })); });
    }); },Promise.resolve());
  }).then(function(){ return map; });
}
function libBlobHydrate(at,wid,raw){
  var refs=libBlobRefs(raw); if(!refs.length)return Promise.resolve(raw);
  return blobFetchMap(at,wid,refs).then(function(map){ return String(raw).replace(LIB_BLOB_RE_REF,function(all,h){ return map[h]!=null?('"'+map[h]+'"'):all; }); });
}
/* 올리기 직전: 행의 item 안 사진을 떼어 ps_blob 에 올리고 행에는 참조만. 실패·미설치면 원래대로 통째. 로컬 항목(it)은 건드리지 않는다(사본을 만든다). */
function libBlobPrepRows(at,wid,rows){
  var todo=(rows||[]).filter(function(r){return r&&r.item&&typeof r.item==='object'&&!blobOff;});
  return todo.reduce(function(p,r){ return p.then(function(){
    var raw; try{ raw=JSON.stringify(r.item); }catch(_){ return; }
    if(raw.indexOf('"data:image/')<0)return;
    return libBlobStrip(raw).then(function(res){
      if(!res.blobs.length)return;
      return Promise.all(res.blobs.map(function(b){return blobCacheSet(b.h,b.v);})).then(function(){
        return blobEnsure(at,wid,res.blobs).then(function(ok){ if(ok){ try{ r.item=JSON.parse(res.v); }catch(_){} } });
      });
    });
  }); },Promise.resolve());
}
/* ══ 2.628 · 즉시 밀어주기(Realtime) ══════════════════════════════════════════════
   사용자 "노션처럼 바로바로 적용되게" → 세 걸음 중 1번. 45초 폴링은 그대로 두고(안전망), 서버의 작은 핑 표(ps_kv_ping: workspace_id·k·cupd)를
   WebSocket 으로 구독해 «바뀌었으니 지금 받아» 신호로 쓴다. 문서 행 자체를 구독하면 변경마다 문서 전문이 모든 기기로 밀려 이그레스가 다시 는다.
   supabase-js 없이 Phoenix 채널 프로토콜 최소 구현: phx_join(postgres_changes 필터 + access_token) · heartbeat 30초 · postgres_changes 수신.
   내가 방금 올린 키(m.c[k]===cupd)는 무시. 핑은 1.2초 묶어 syncNow('realtime'). 끊기면 지수 백오프(최대 60초)로 다시 붙는다.
   실패해도 아무것도 나빠지지 않는다 — 폴링이 그대로 돈다. */
/* 3.108 — 잠에서 깬 기기의 소켓은 열림(1)인 채 죽어 있다(폴링 3분 · 다시 붙지 않음). 서버에서 받은 마지막 시각(rtSeen)이 75초를 넘으면 죽은 것 */
var RT_STALE_MS=75000, RT_WAKE_STALE_MS=35000;
var rtWs=null, rtRef=0, rtTopicWid='', rtHb=null, rtRetry=0, rtTimer=null, rtJoined=false, rtLast=0, rtHits=0, rtSeen=0, rtJoinedOnce=false;
function rtUrl(){ return BASE.replace(/^http/,'ws')+'/realtime/v1/websocket?apikey='+encodeURIComponent(CFG.anonKey)+'&vsn=1.0.0'; }
function rtSend(o){ try{ if(rtWs&&rtWs.readyState===1)rtWs.send(JSON.stringify(o)); }catch(_){} }
function rtTokenOk(at){ return typeof at==='string'&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(at); }
function rtAlive(){ return !!(rtWs&&rtWs.readyState===1&&rtSeen&&Date.now()-rtSeen<RT_STALE_MS); }
function rtConnected(){ return !!(rtAlive()&&rtJoined&&rtTopicWid===activeWs()); }
function rtClose(){ try{ if(rtHb)clearInterval(rtHb); }catch(_){} rtHb=null; try{ if(rtWs){ rtWs.onclose=null; rtWs.onmessage=null; rtWs.close(); } }catch(_){} rtWs=null; rtJoined=false; }
function rtScheduleReconnect(){ rtClose(); var d=Math.min(60000,1000*Math.pow(2,Math.min(rtRetry++,6))); setTimeout(rtConnect,d); }
function rtConnect(){
  try{
    if(!('WebSocket' in window))return;
    var s=getSess(); if(!s||!dataUnlocked()||navigator.onLine===false)return;
    var wid=activeWs(); if(!wid)return;
    if(rtWs&&rtTopicWid===wid&&(rtWs.readyState===0||rtAlive()))return;   /* 이미 붙어 있거나 붙는 중(3.108 조용한 소켓은 죽음) */
    rtClose();
    ensureToken().then(function(at){
      /* 3.108 — 로그인 토큰은 JWT 다. 아니면(가짜 세션 시험 브라우저) 붙지 않는다 */
      if(!rtTokenOk(at))return;
      var ws; try{ ws=new WebSocket(rtUrl()); }catch(_){ return; }
      rtWs=ws; rtTopicWid=wid; rtJoined=false; rtSeen=Date.now();
      ws.onopen=function(){ rtSeen=Date.now();
        rtRef++; rtSend({topic:'realtime:ps_kv_ping:'+wid,event:'phx_join',ref:String(rtRef),
          payload:{config:{postgres_changes:[{event:'INSERT',schema:'public',table:'ps_kv_ping',filter:'workspace_id=eq.'+wid}]},access_token:at}});
        rtHb=setInterval(function(){
          if(rtWs!==ws)return;
          if(Date.now()-rtSeen>=RT_STALE_MS){ syncDiagnostic('rt-stale',null); rtRetry=0; rtScheduleReconnect(); return; }
          rtRef++; rtSend({topic:'phoenix',event:'heartbeat',payload:{},ref:String(rtRef)});
        },30000);
      };
      ws.onmessage=function(ev){
        rtSeen=Date.now();
        var m=null; try{ m=JSON.parse(ev.data); }catch(_){ return; } if(!m)return;
        if(m.event==='phx_reply'&&m.payload&&m.payload.status==='ok'&&!rtJoined&&m.topic!=='phoenix'){ rtJoined=true; rtRetry=0;
          if(rtJoinedOnce)rtPing({k:'@rejoin',cupd:0});   /* 3.108 놓친 변경 */
          rtJoinedOnce=true; try{ window.dispatchEvent(new CustomEvent('ps-sync-state')); }catch(_){} }
        else if(m.event==='phx_reply'&&m.payload&&m.payload.status==='error'&&m.topic!=='phoenix'){ syncDiagnostic('rt-join',new Error(JSON.stringify(m.payload).slice(0,160))); rtScheduleReconnect(); }
        else if(m.event==='postgres_changes'){ var rec=m.payload&&m.payload.data&&m.payload.data.record; if(rec)rtPing(rec); }
        else if(m.event==='phx_error'||m.event==='phx_close'){ rtScheduleReconnect(); }
      };
      ws.onclose=function(){ rtScheduleReconnect(); };
      ws.onerror=function(){};
    }).catch(function(){});
  }catch(_){}
}
function rtPing(rec){
  var k=rec&&rec.k, c=+(rec&&rec.cupd)||0; if(!k)return;
  rtLast=Date.now(); rtHits++;
  try{ var m=meta(); if(m.c&&m.c[k]===c)return; }catch(_){}   /* 내가 올린 것 */
  if(k==='cs_board_live_v1'||k==='cs_private_board_v1')return;
  clearTimeout(rtTimer); rtTimer=setTimeout(function(){ if(!dataUnlocked()||navigator.onLine===false)return; syncNow('realtime'); },1200);
}
try{ window.addEventListener('online',function(){ setTimeout(rtConnect,500); }); }catch(_){}
try{ setInterval(rtConnect,60000); }catch(_){}
try{ setTimeout(rtConnect,6000); setTimeout(rtConnect,20000); }catch(_){}   /* 부팅 회차가 보류로 끝나도 붙는다 */
try{ document.addEventListener('visibilitychange',function(){ if(document.visibilityState!=='visible')return;
  if(rtWs&&rtWs.readyState===1&&Date.now()-rtSeen>=RT_WAKE_STALE_MS){ rtRetry=0; rtClose(); }
  setTimeout(rtConnect,300); }); }catch(_){}
function kvPullValues(at,wid,keys,valueRound){
  if(!keys||!keys.length) return Promise.resolve([]);
  var chunks=[]; for(var i=0;i<keys.length;i+=KV_PULL_CHUNK) chunks.push(keys.slice(i,i+KV_PULL_CHUNK));
  var out=[];
  return chunks.reduce(function(p,ch){ return p.then(function(){
    return syncFetch('kv_pull',BASE+'/rest/v1/ps_kv?workspace_id=eq.'+wid+'&'+kvInFilter(ch)+'&select=k,v,cupd',{headers:hj(at)})
      .then(function(r){ if(!r.ok) throw syncHttpError('kv_pull',r.status); return r.json(); })
      .then(function(rows){
        try{syncValueObserve(valueRound,wid,rows,ch,'pull');}catch(_){}
        return Promise.all((rows||[]).map(function(r0){
        /* 2.622 — 그림 참조를 되돌린 뒤 엔진에(3.315 일정은 캐시만 채우고 참조 그대로) */
        if(r0&&BLOB_KEYS[r0.k]&&typeof r0.v==='string'&&/"(?:thumb|emblem)Ref"\s*:/.test(r0.v)){ return schedHydrate(at,wid,r0.v,BLOB_KEYS[r0.k]>1).then(function(v){ r0.v=v; out.push(r0); }); }
        out.push(r0);
      })); });
  }); },Promise.resolve()).then(function(){ return out; });
}
/* 청크 하나가 올라갈 때마다 onOk(그 청크)를 부른다 — 중간에 실패하면 **올라간 것만** 기록한다.
   전부 성공한 뒤에 한꺼번에 적으면, 실패한 회차가 "올렸다"고 거짓으로 남는다(추적이 안 된다). */
/* ══ 1.633 · 누가 마지막으로 고쳤나 — ps_kv.updated_by(supabase-updated-by.sql)를 함께 받아 "○○ 코치 · 2분 전"(시각은 cupd).
   ⚠ 컬럼 없는 서버(SQL 미설치)에서 select 에 넣으면 400 → 동기화 전체가 멈춘다. 한 번 실패하면 끄고 예전 질의로(libPullList 와 같음). 다시 켜는 건 새로고침 때. */
var kvWho=true;
function kvMetaFetch(at,wid){
  var cols=kvWho?'k,cupd,updated_by':'k,cupd';
  var url=BASE+'/rest/v1/ps_kv?workspace_id=eq.'+wid+'&select='+cols;
  /* 2.916 — 회차 첫 요청이 한 번 끊겼을 때(Failed to fetch / Load failed)만 1.5초 뒤 한 번 더. 몇 KB 짜리 GET 이라 이그레스 부담이 없다.
     시간 초과는 다시 보내지 않는다(20초+20초가 회차 워치독 25초를 넘는다). 화면이 보이고 온라인일 때만. */
  return syncFetch('kv_meta',url,{headers:hj(at)})
    .catch(function(e){
      var net=e&&e.name==='TypeError'&&!e.psCode;
      var visible=true;try{visible=document.visibilityState==='visible';}catch(_){}
      if(!net||!visible||navigator.onLine===false)throw e;
      syncDiagnostic('kv-meta-retry',e);
      return new Promise(function(res){setTimeout(res,1500);}).then(function(){return syncFetch('kv_meta',url,{headers:hj(at)});});
    })
    .then(function(r){
      if(!r.ok&&kvWho&&(r.status===400||r.status===404)){
        kvWho=false;                                   /* 옛 서버 — 이름 없이 계속 간다 */
        syncDiagnostic('kv-who-off',new Error('ps_kv.updated_by 없음 — supabase-updated-by.sql 미설치'));
        return kvMetaFetch(at,wid);
      }
      return r;
    });
}
/* 키별 마지막 수정자 — 이 회차에 받은 것만 담는다(기기 사본이 아니라 서버가 말한 것) */
var WHO_KEY='ps_kv_who_v1', WHO_NAMES='ps_member_names_v1', _namesAt=0;
function whoMap(){ try{ return JSON.parse(localStorage.getItem(WHO_KEY)||'{}')||{}; }catch(_){ return {}; } }
function whoRemember(rows,wid){
  if(!kvWho||!rows||!rows.length) return;
  try{
    var m={}, any=false;
    rows.forEach(function(r0){ if(r0&&r0.updated_by){ m[r0.k]={u:r0.updated_by,at:r0.cupd||0}; any=true; } });
    if(!any) return;
    m.__wid=String(wid||'').slice(0,8);
    localStorage.setItem(WHO_KEY,JSON.stringify(m));
  }catch(_){}
}
function nameMap(){ try{ return JSON.parse(localStorage.getItem(WHO_NAMES)||'{}')||{}; }catch(_){ return {}; } }
/* 이름은 자주 안 바뀐다 — 10분에 한 번만 받는다 */
function namesRefresh(wid){
  if(Date.now()-_namesAt<6e5) return Promise.resolve();
  _namesAt=Date.now();
  return membersOf(wid).then(function(rows){
    var m={};
    (rows||[]).forEach(function(x){
      if(!x||!x.user_id) return;
      var n=String(x.name||'').trim();
      if(!n){ var e=String(x.email||''); n=e.indexOf('@')>0?e.slice(0,e.indexOf('@')):''; }
      if(n) m[x.user_id]=n.slice(0,20);
    });
    try{ localStorage.setItem(WHO_NAMES,JSON.stringify(m)); }catch(_){}
  }).catch(function(){});
}
function agoText(ms){
  if(!ms) return '';
  var d=Date.now()-ms;
  if(d<0) return '방금';
  if(d<6e4) return '방금';
  if(d<36e5) return Math.floor(d/6e4)+'분 전';
  if(d<864e5) return Math.floor(d/36e5)+'시간 전';
  var n=Math.floor(d/864e5);
  return n<7?(n+'일 전'):new Date(ms).toLocaleDateString();
}
/* 화면이 부르는 것 — "○○ 코치 · 2분 전" 한 줄. 모르면 빈 문자열(아무 말도 안 한다). */
function editLine(k){
  try{
    var w=whoMap()[k]; if(!w||!w.u) return '';
    var s=getSess(), mine=(s&&s.uid===w.u);
    var nm=mine?'나':(nameMap()[w.u]||'다른 팀원');
    var ago=agoText(w.at);
    return nm+(ago?(' · '+ago):'');
  }catch(_){ return ''; }
}
/* 2.353 — 기록으로 남기려면 **정확한 날짜·시각**이 있어야 한다(사용자 "마지막 날짜와 시간 그리고 편집자 이름 · 로그처럼").
   `agoText`('2시간 전')는 지금을 읽기엔 좋지만 기록이 아니다 — 둘 다 준다. */
function editStamp(k){
  try{
    var w=whoMap()[k]; if(!w||!w.u||!w.at) return null;
    var s=getSess(), mine=!!(s&&s.uid===w.u);
    var d=new Date(w.at); if(isNaN(d)) return null;
    var now=new Date(), sameYear=(d.getFullYear()===now.getFullYear());
    var when=(sameYear?'':(d.getFullYear()+'.'))
      +(d.getMonth()+1)+'/'+d.getDate()+' '
      +String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
    return {name:(mine?'나':(nameMap()[w.u]||'다른 팀원')), mine:mine, at:w.at, when:when, ago:agoText(w.at)};
  }catch(_){ return null; }
}
function editInfo(k){
  try{
    var w=whoMap()[k]; if(!w||!w.u) return null;
    var s=getSess();
    return {uid:w.u,at:w.at,mine:!!(s&&s.uid===w.u),name:(s&&s.uid===w.u)?'나':(nameMap()[w.u]||'')};
  }catch(_){ return null; }
}
/* ── 이 자료가 어떻게 공유되는지 한 줄 ────────────────────────────────────────
   IDP 화면에 이미 이런 줄이 있다("코치만 볼 수 있어요 · 이미지노트는 나만 봅니다").
   그 한 곳에만 있어서, 나머지 화면에서는 사용자가 **자기가 쓴 게 어디까지 보이는지 모른다.**
   같은 말을 어디서나 할 수 있게 옮긴다.

   ⚠ 여기 적는 말은 **거짓이면 아무 말도 안 하느니만 못하다.** 그래서 문장을 키마다 손으로
     쓰지 않고, 실제 판정에 쓰는 것과 같은 목록에서 만든다(PLAYER_BLIND · PERSONAL · isItemKey). */
function shareNote(k){
  try{
    if(!isTeamWs()) return '이 기기에 저장하고 내 계정의 클라우드로 동기화합니다';
    if(PERSONAL[k]) return '내 계정으로 동기화합니다 · 팀에는 공유하지 않습니다';
    if(k==='cs_scout_targets_v1') return '임원만 봅니다 · 코칭스태프에게도 안 보입니다';
    var edit='편집은 팀 권한에 따릅니다';
    var see=(PLAYER_BLIND.indexOf(k)>=0||isItemKey(k))
      ? '선수에게는 안 보입니다' : '팀 전원이 봅니다';
    return edit+' · '+see;
  }catch(_){ return ''; }
}
function kvPushRows(at,rows,onOk,label,preflight,valueRound){
  if(!rows||!rows.length) return Promise.resolve();
  function ready(stage){if(typeof preflight!=='function'||preflight())return true;throw syncIssue('sync_workspace_changed',stage||label||'kv_push','동기화 중 작업 공간이 바뀌었습니다');}
  ready((label||'kv_push')+'_prepare');
  /* 2.622 — 일정 행의 그림을 ps_blob 으로 먼저 보내고 행에는 참조만 남긴다(실패·미설치면 통째 전송으로 물러선다) */
  return blobPrepRows(at,rows).then(function(){if(typeof PSKvSize!=='undefined')PSKvSize.check(rows,BLOB_KEYS,syncMaxLen);ready((label||'kv_push')+'_prepared');return kvPushRowsInner(at,rows,onOk,label,preflight,valueRound); });
}
function kvPushRowsInner(at,rows,onOk,label,preflight,valueRound){
  label=label||'kv_push';
  if(!rows||!rows.length) return Promise.resolve();
  function ready(stage){if(typeof preflight!=='function'||preflight())return true;throw syncIssue('sync_workspace_changed',stage||label,'동기화 중 작업 공간이 바뀌었습니다');}
  // Roster copies have server guards that can retain or transform the body.
  // A matching timestamp alone is not proof that the player's edit was saved.
  function exactBody(k){return k.indexOf('sq:')===0||['scout_tool_v1','cs_squad_v1','cs_team_attrs_v1','cs_player_del_v1','cs_private_board_v1'].indexOf(k)>=0;}
  function columns(ch){return 'workspace_id,k,cupd'+(ch.some(function(r){return exactBody(r.k);})?',v':'');}
  var plain=rows.filter(function(r){return r._casCupd==null&&!r._casMissing;}),cas=rows.filter(function(r){return r._casCupd!=null||r._casMissing;});
  var chunks=[],cur=[],sz=0;
  plain.forEach(function(r0){
    var l=JSON.stringify(r0).length;
    if(cur.length&&(sz+l>KV_PUSH_BYTES||cur.length>=KV_PUSH_ROWS)){ chunks.push(cur); cur=[]; sz=0; }
    cur.push(r0); sz+=l;
  });
  if(cur.length)chunks.push(cur);
  /* 2.599 — 일반 키의 확인 응답에서는 v 를 돌려받지 않는다(올린 만큼 다시 내려받아 이그레스가 2배였다).
     select=workspace_id,k,cupd 만 받고 cupd 로 대조한다: 가드가 거부하면 old.v 와 함께 old.cupd 를 돌리므로 cupd 가 다르다.
     단 «같은 원문 재전송»(응답 유실 뒤 재시도)도 가드가 old.cupd 를 유지하므로, cupd 가 다른 키만 v 를 다시 읽어 진짜 거부인지 가른다(드문 경로).
     2.826 — 선수 관련 키는 본문까지 한 응답으로 받아 대조한다. 반환이 불완전하면 정확한 원문·판본을 다시 확인한다. */
  function confirmed(ch,got){
    ready(label+'_confirm');
    if(!Array.isArray(got))throw syncIssue('sync_confirm_missing',label,'server confirmation missing');
    var versions=new Map(),observedResponses=[got];
    function exactMatch(req,found){
      var matches=found.filter(function(row){return String(row.workspace_id||'')===String(req.workspace_id||'')&&row.k===req.k;});
      if(matches.length!==1)return false;
      var row=matches[0],version=Number(row.cupd);
      if(typeof row.v!=='string'||row.v!==req.v||(typeof row.cupd!=='number'&&typeof row.cupd!=='string')||!Number.isSafeInteger(version)||version<=0)return false;
      versions.set(req,version);return true;
    }
    function finish(bad){
      ready(label+'_finish');
      if(bad.length){
        /* 2.914 — 판본을 알고 보낸(CAS) 행의 거부만 적는다 — 같은 원문이 같은 판본에서 거듭 거부되면 queuePush 가 멈춘다. */
        bad.forEach(function(req){ try{ if(req._casCupd!=null&&typeof rejectNote==='function')rejectNote(req.k,req._rh||(typeof hash==='function'?hash(req.v):''),Number(req._casCupd)); }catch(_){} });
        var e=syncIssue('sync_server_rejected',label,'server rejected');e.psRejectedKeys=bad.map(function(x){return x.k;});throw e;
      }
      ch.forEach(function(req){if(exactBody(req.k))req.cupd=versions.get(req);try{holdClear(req.k);importApprovalClear(req.k);}catch(_){}try{if(typeof rejectClear==='function')rejectClear(req.k);}catch(_){}});
      if(onOk)onOk(ch);
      try{syncValueAck(valueRound,ch,observedResponses);}catch(_){}
      return got;
    }
    var doubt=ch.filter(function(req){if(exactBody(req.k))return !exactMatch(req,got);return !got.some(function(row){
      return String(row.workspace_id||'')===String(req.workspace_id||'')&&row.k===req.k&&Number(row.cupd)===Number(req.cupd);
    });});
    if(!doubt.length)return Promise.resolve().then(function(){return finish([]);});
    var byWs={}; doubt.forEach(function(req){ (byWs[req.workspace_id]=byWs[req.workspace_id]||[]).push(req); });
    return Promise.all(Object.keys(byWs).map(function(w0){
      var reqs=byWs[w0];
      return syncFetch(label+'_verify',BASE+'/rest/v1/ps_kv?workspace_id=eq.'+encodeURIComponent(w0)+'&'+kvInFilter(reqs.map(function(x){return x.k;}))+'&select=workspace_id,k,v,cupd',{headers:hj(at)})
        .then(function(r){ if(!r.ok)throw syncHttpError(label+'_verify',r.status); return r.json(); })
        .then(function(rows){ if(!Array.isArray(rows))throw syncIssue('sync_confirm_missing',label+'_verify','server confirmation missing');observedResponses.push(rows);var sv={};rows.forEach(function(x){sv[x.k]=x.v;});return reqs.filter(function(req){return exactBody(req.k)?!exactMatch(req,rows):sv[req.k]!==req.v;}); });
    })).then(function(parts){ return finish([].concat.apply([],parts)); });
  }
  /* 2.604 — 청크(최대 15행)가 403 이면 어느 키가 막혔는지 모른 채 회차 전체가 실패하고 다음 회차에 그대로 반복됐다.
     403 이면 행을 하나씩 다시 보내 막힌 키만 가려낸다: 막힌 키는 ps_sync_403_v1(6시간)·ps_sync_denied(칩) 에 적고 버리고, 나머지는 확정한다. */
  function note403(k){ try{ var m3=JSON.parse(localStorage.getItem('ps_sync_403_v1')||'{}')||{}; m3[k]=Date.now(); localStorage.setItem('ps_sync_403_v1',JSON.stringify(m3));
      var dl=JSON.parse(localStorage.getItem('ps_sync_denied')||'[]')||[]; if(dl.indexOf(k)<0)dl.push(k); localStorage.setItem('ps_sync_denied',JSON.stringify(dl.slice(0,6))); }catch(_){}
    try{ syncDiagnostic('push-403-key',new Error(String(k))); }catch(_){} }
  function postChunk(ch){
    ready(label+'_post');
    return syncFetch(label,BASE+'/rest/v1/ps_kv?select='+columns(ch),{method:'POST',
        headers:(function(){var h=hj(at);h['Prefer']=prefBuild('resolution=merge-duplicates,return=representation');return h;})(),
        /* 2.914 — 기기 안에서만 쓰는 표식(_rh·_cas… 등 밑줄로 시작)은 서버에 보내지 않는다. */
        body:JSON.stringify(ch.map(function(r1){var o1={};Object.keys(r1).forEach(function(f){if(f.charAt(0)!=='_')o1[f]=r1[f];});return o1;}))});
  }
  function isolate403(ch){
    return ch.reduce(function(p,row){ return p.then(function(acc){
      return postChunk([row]).then(function(r){
        ready(label+'_isolate_response');
        if(r.status===403){ note403(row.k); return acc; }
        if(!r.ok)throw syncHttpError(label,r.status);
        return r.text().then(function(t){ var got=null;try{got=t?JSON.parse(t):null;}catch(_){} return Promise.resolve(confirmed([row],got)).then(function(g){ return acc.concat(Array.isArray(g)?g:[]); }); });
      });
    }); },Promise.resolve([]));
  }
  var run=chunks.reduce(function(p,ch){ return p.then(function(){
    return postChunk(ch)
      .then(function(r){
        ready(label+'_response');
        if(r.status===403)return isolate403(ch);
        if(!r.ok)throw syncHttpError(label,r.status);
        return r.text().then(function(t){
          var got=null;try{got=t?JSON.parse(t):null;}catch(_){}
          return confirmed(ch,got);
        });
      });
  }); },Promise.resolve());
  /* An empty conditional response is not proof of a competing edit. A lost
     acknowledgement or an unchanged-body trigger can leave the exact draft
     already on the server. Read only this row before deciding, and never turn
     that read into an unconditional overwrite. */
  function verifyEmptyCas(req){
    var stage=label+'_cas_verify';ready(stage);
    var url=BASE+'/rest/v1/ps_kv?workspace_id=eq.'+encodeURIComponent(req.workspace_id)+'&k=eq.'+encodeURIComponent(req.k)+'&select=workspace_id,k,v,cupd';
    return syncFetch(stage,url,{headers:hj(at)}).then(function(r){
      ready(stage);if(!r.ok)throw syncHttpError(stage,r.status);return r.json();
    }).then(function(rows){
      ready(stage);
      /* 3.413 — 새 줄을 서버가 말없이 안 받음 = 거부 */
      var gone=req._casMissing&&Array.isArray(rows)&&!rows.length;
      if(!gone&&(!Array.isArray(rows)||rows.length!==1))throw syncIssue('sync_confirm_missing',stage,'조건부 저장 뒤 서버 원문을 확인하지 못했습니다');
      var row=rows[0],version=gone?null:row&&Number(row.cupd);
      if(!gone){
      if(!row||String(row.workspace_id||'')!==String(req.workspace_id||'')||row.k!==req.k||typeof row.v!=='string'||
         (typeof row.cupd!=='number'&&typeof row.cupd!=='string')||!Number.isSafeInteger(version)||version<=0)
        throw syncIssue('sync_confirm_missing',stage,'조건부 저장 확인 응답이 올바르지 않습니다');
      if(row.v===req.v){
        req.cupd=version;
        return confirmed([req],rows);
      }}
      if(gone||!req._casMissing&&version===Number(req._casCupd)){
        /* 2.914 — 어느 키인지 붙인다. 없으면 rejectedMatchRetry(서버 원문 다시 받기·병합)가 돌지 않아
           같은 원문을 45초마다 영원히 다시 보냈다(9/30 실측). */
        try{ if(typeof rejectNote==='function')rejectNote(req.k,req._rh||(typeof hash==='function'?hash(req.v):''),version); }catch(_){}
        var rejected=syncIssue('sync_server_rejected',stage,'서버 판본은 같지만 저장이 반영되지 않았습니다');
        rejected.psRejectedKeys=[req.k];throw rejected;
      }
      throw syncIssue('sync_conflict',stage,'조건부 저장 중 다른 서버 판본을 확인했습니다');
    });
  }
  /* 검증된 파일 가져오기는 읽은 서버 cupd가 아직 같을 때만 PATCH한다.
     읽기와 쓰기 사이에 다른 기기가 저장했다면 0행이 돌아오고, 그 서버본을
     덮지 않은 채 다음 회차에 다시 투영·병합한다. */
  return cas.reduce(function(p,req){return p.then(function(){
    ready(label+'_cas');
    /* CAS needs a new version even when two saves share a millisecond or a
       device clock trails the server. Leaving cupd unchanged reopens the same
       comparison to a second writer. Callers commit the acknowledged version. */
    if(req._casCupd!=null){
      var previous=Number(req._casCupd),next=Math.max(Number(req.cupd)||0,previous+1);
      if(!Number.isSafeInteger(previous)||previous<0||!Number.isSafeInteger(next)||next<=previous)throw syncIssue('sync_confirm_missing',label+'_version','서버 판본을 안전하게 갱신할 수 없습니다');
      req.cupd=next;
    }
    var missing=!!req._casMissing,url=BASE+'/rest/v1/ps_kv?select='+columns([req]),method='POST',body={workspace_id:req.workspace_id,k:req.k,v:req.v,cupd:req.cupd};
    if(!missing){method='PATCH';url=BASE+'/rest/v1/ps_kv?workspace_id=eq.'+encodeURIComponent(req.workspace_id)+'&k=eq.'+encodeURIComponent(req.k)+'&cupd=eq.'+encodeURIComponent(req._casCupd)+'&select='+columns([req]);body={v:req.v,cupd:req.cupd};}
    var h=hj(at);h['Prefer']=prefBuild((missing?'resolution=ignore-duplicates,':'')+'return=representation');
    return syncFetch(label+'_cas',url,{method:method,headers:h,body:JSON.stringify(body)}).then(function(r){
      ready(label+'_cas_response');
      if(!r.ok)throw syncHttpError(label+'_cas',r.status);
      return r.text().then(function(t){var got=null;try{got=t?JSON.parse(t):null;}catch(_){};
        /* 선수 행(_casSoft): 판본이 어긋나면 모아 두었다가 itemsResolveConflicts가
           두 원문을 확인하고 자료 검토에 남긴다. 선택 전에는 로컬을 덮지 않는다. */
        if(!Array.isArray(got))throw syncIssue('sync_confirm_missing',label+'_cas','조건부 저장 확인 응답이 올바르지 않습니다');
        if(!got.length){ if(req._casSoft){ _itemConflicts.push(req); return null; } return verifyEmptyCas(req); }
        if(req._casSoft){ return Promise.resolve().then(function(){ return confirmed([req],got); }).catch(function(){ _itemConflicts.push(req); return null; }); }
        return confirmed([req],got);});
    });
  });},run);
}
/* ── 1.568 안전장치 — 덮어쓰기 전 무조건 남긴다 ──────────────────────────
   2026-08-05 사고: 한 기기에서 스카우팅 후보가 잘못 지워졌고, 그 빈 값이 서버로 올라가
   다른 기기의 34명을 덮었다. '충돌'이 아니라 정상 동기화로 판정돼 백업조차 남지 않았다.
   이제 **받은 값으로 로컬을 덮을 때는 언제나** 이전 값을 구조선(rescue)에 남긴다.
   충돌 여부와 무관하다 — 조용히 사라지는 경로를 없애는 게 목적이다. */
var RESCUE_LIST='ps_rescue_list_v1', RESCUE_MAX=8, RESCUE_MAXLEN=400000;
function rescueList(){ if(!dataUnlocked())return [];try{ return JSON.parse(localStorage.getItem(RESCUE_LIST)||'[]')||[]; }catch(_){ return []; } }
function rescueSetList(a){ try{ localStorage.setItem(RESCUE_LIST,JSON.stringify(a.slice(-RESCUE_MAX))); }catch(_){} }
/* 목록형 값에서 항목 수를 센다 — 못 세면 null(경고하지 않는다) */
function rescueCount(str){
  try{
    var v=JSON.parse(str);
    for(var i=0;i<3;i++){ if(typeof v==='string')v=JSON.parse(v); else if(v&&typeof v==='object'&&'value' in v)v=v.value; else break; }
    if(Array.isArray(v))return v.length;
    if(v&&typeof v==='object'){
      if(Array.isArray(v.players))return v.players.length;
      if(Array.isArray(v.items))return v.items.length;
    }
  }catch(_){}
  return null;
}
function rescueStash(k,oldVal,newVal){
  if(COPIES_OFF)return;
  try{
    if(oldVal==null||oldVal===newVal)return;
    if(String(oldVal).length>RESCUE_MAXLEN)return;      /* 너무 큰 값은 저장 공간을 잡아먹는다 */
    var before=rescueCount(oldVal), after=rescueCount(newVal);
    localStorage.setItem('ps_rescue_'+k,String(oldVal));
    var a=rescueList().filter(function(x){ return x.k!==k; });
    a.push({k:k,at:Date.now(),before:before,after:after});
    rescueSetList(a);
    /* 항목이 많이 줄었으면 조용히 넘어가지 않는다 */
    var lost=(before!=null&&after!=null)?(before-after):0;
    if(lost>=5||(before>=4&&after<=before/2)){
      try{ chip('⚠ '+keyLabel(k)+' 가 '+before+' → '+after+' 로 줄었어요 — 눌러서 되돌리기', rescueOpen); }catch(_){}
    }
  }catch(_){}
}
/* 1.647 — 서버본으로 되돌리기 전에 구조선이 실제로 남았는지 확인한다.
   rescueStash는 용량 제한·브라우저 quota 때문에 저장하지 못해도 예외를 밖으로
   내보내지 않는다. 그 상태에서 서버본을 적용하면 "되돌리기 가능"이라는 약속과 달리
   이 기기 원문을 잃는다. 원문과 목록 둘 다 되읽힌 때만 덮어쓰기를 허용한다. */
function rescuePrepared(k,oldVal,newVal){
  if(COPIES_OFF)return true;   /* 2.674 — 사본 없이 서버본을 그대로 받는다 */
  if(oldVal==null||oldVal===newVal)return true;
  try{
    rescueStash(k,oldVal,newVal);
    if(localStorage.getItem('ps_rescue_'+k)!==String(oldVal))return false;
    return rescueList().some(function(x){return x&&x.k===k;});
  }catch(_){return false;}
}
/* 되돌리기 창 — 무엇이 언제 몇 개에서 몇 개로 줄었는지 보이고, 한 줄씩 되돌린다 */
function rescueOpen(){
  if(!dataUnlocked()){renderDataLock(false);return;}
  var list=rescueList().slice().reverse();
  if(!list.length){ try{ psModal({title:'되돌릴 자료가 없습니다',hideCancel:true,ok:'확인'}); }catch(_){} return; }
  var body='<div style="margin-bottom:10px">동기화로 <b>이 기기의 값이 덮인</b> 자료입니다. '
    +'되돌리면 이 기기 것으로 돌아가고, 다음 동기화 때 팀에도 그대로 올라갑니다.</div>';
  body+=list.map(function(x){
    var cnt=(x.before!=null&&x.after!=null)?(x.before+' → '+x.after):'';
    var warn=(x.before!=null&&x.after!=null&&x.before-x.after>=5);
    return '<div style="display:flex;align-items:center;gap:8px;padding:9px 0;border-top:1px solid rgba(128,128,128,.22)">'
      +'<div style="flex:1;min-width:0"><b>'+esc(keyLabel(x.k))+'</b>'
      +(cnt?('<span style="margin-left:7px;font-size:11px;font-weight:800;color:'+(warn?'#c24a46':'#8a8f98')+'">'+esc(cnt)+'</span>'):'')
      +'<div style="font-size:11px;opacity:.7">'+new Date(x.at).toLocaleString()+'</div></div>'
      +'<button type="button" data-resv="'+esc(x.k)+'" style="border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;font:inherit;font-size:12px;padding:6px 10px;border-radius:8px;cursor:pointer">되돌리기</button>'
      +'</div>';
  }).join('');
  var mo=null;
  try{ mo=psModal({title:'덮인 자료 되돌리기',body:body,hideCancel:true,ok:'닫기'}); }catch(_){}
  document.querySelectorAll('[data-resv]').forEach(function(b){
    b.addEventListener('click',function(){
      var k=b.getAttribute('data-resv');
      rescueRestore(k).then(function(ok){
        try{ if(mo&&mo.close)mo.close(true); }catch(_){}
        try{ psModal({title:ok?'되돌렸습니다':'되돌리지 못했습니다',
          body:ok?('<b>'+esc(keyLabel(k))+'</b> 를 이 기기의 이전 값으로 되돌렸습니다. 화면을 새로고침하면 보입니다.')
                 :'저장된 이전 값을 찾지 못했습니다.',hideCancel:true,ok:'확인'}); }catch(_){}
      });
    });
  });
}
/* 1.589 — **되돌린 값을 다시 읽어 확인한 뒤에만** 백업을 지운다.
   그전에는 kvWrite 가 true 만 주면 성공으로 보고 ps_rescue_ 원본을 지웠는데,
   IDBK 에 빠진 키(스카우팅 후보 등)는 kvWrite 가 localStorage 쪽에 써서
   **앱이 읽는 IndexedDB 는 그대로**였다 — 복구는 안 되고 백업만 사라졌다(2026-08-05 실제 사고).
   IDBK 는 위에서 채웠지만, 목록이 또 어긋날 수 있으므로 이 함수 자체가 결과를 확인하게 한다.
   확인에 실패하면 백업을 남기고 false 를 돌려준다 — 되돌릴 기회를 잃지 않는 쪽이 항상 낫다. */
function rescueRestore(k){
  if(!dataUnlocked())return Promise.resolve(false);
  var v=null; try{ v=localStorage.getItem('ps_rescue_'+k); }catch(_){}
  if(v==null) return Promise.resolve(false);
  var writes=[];
  /* 되돌린 값이 '내가 방금 고친 것'으로 잡혀야 다음 동기화에서 서버로 올라간다(로컬 승) */
  try{ var m=meta(); delete m.h[k]; setMeta(m); }catch(_){}
  var ok=kvWrite(k,v,writes);
  var writeFailed=false;
  return Promise.all(writes).catch(function(e){writeFailed=true;syncDiagnostic('rescue-restore-write',e);}).then(function(){
    if(!ok||writeFailed) return false;
    /* 앱이 실제로 읽는 자리에서 되읽어 본다 */
    var verify = idbBacked(k)
      ? window.storage.get(k).then(function(r){ return r?r.value:null; }).catch(function(){ return null; })
      : Promise.resolve((function(){ try{ return localStorage.getItem(k); }catch(_){ return null; } })());
    return verify.then(function(cur){
      var mirrorOk=true;if(k===MATCH_KEY)try{mirrorOk=localStorage.getItem(k)===v;}catch(_){mirrorOk=false;}
      if(cur!==v||!mirrorOk){
        /* 백업을 '남기는' 것만으로는 부족하다 — kvWrite 안의 rescueStash 가 방금
           **되돌리려던 그 백업을 지금 값(망가진 값)으로 덮어썼기 때문이다.**
           실패했을 때 정작 되돌릴 값이 사라지므로, 원본 v 를 다시 써 넣는다. */
        try{ localStorage.setItem('ps_rescue_'+k,v); }catch(_){}
        syncDiagnostic('rescue-restore-verify',new Error('restore did not land: '+k));
        try{ chip('되돌리기가 저장되지 않았습니다 — 백업은 그대로 두었습니다. 다시 시도해 주세요.'); }catch(_){}
        return false;
      }
      try{ localStorage.removeItem('ps_rescue_'+k);
        rescueSetList(rescueList().filter(function(x){ return x.k!==k; })); }catch(_){}
      return true;
    });
  });
}
/* ── 1.573 출고 검사 — 빈 값이 팀으로 올라가는 것을 막는다 ─────────────────────
   1.568 구조선은 **받는 쪽**만 지킨다(kvWrite). 빈 값이 **올라가는 것**은 아무도 막지 않아서,
   사고가 나면 원인 기기는 조용히 올리고 다른 기기들이 저마다 되돌리기를 눌러야 했다 —
   그 사이 새로 로그인한 기기는 그냥 빈 것을 받는다. 되돌린 기기와 안 돌린 기기가 다시 싸운다.
   이제 **올리기 직전에도 같은 잣대로 센다.** 크게 줄었으면 올리지 않고 멈춘다(보류).
   보류하는 동안 서버도 이 기기도 그대로다 — 지운 것이 되살아나지 않고, 다음 회차에 다시 시도한다.
   사용자가 [팀에 올리기]를 누르면 그 값에 한해 통과시킨다. */
var HOLD_LIST='ps_hold_list_v1', HOLD_MAX=12;
/* ══ 2.626 · 막지 않고 되돌리기 ══════════════════════════════════════════════════
   급감 보류는 «사람 승인» 에 기댔는데 승인 화면을 아무도 안 봐 저장이 조용히 안 올라갔다. 새 규칙: **줄어든 값은 올린다. 대신 직전 팀 판본을 이 기기에
   남기고 «n개가 빠진 채 올라갔어요 [되돌리기]» 를 그 자리에 띄운다.** 서버 ps_kv_history 가 90일 남아 있으니 막을 이유가 없다.
   ⚠ 예외 하나 — **0 으로 비는 것**(before≥4 → after 0)은 그대로 보류한다. 2026-08-05 스카우팅 34→1, 2026-09-04 빈 일정 덮어쓰기가
      전부 «기기가 비어서» 였다. 코치가 목록 전체를 지우는 일은 드물고, 빈 값이 팀에 퍼지면 되돌리기 전에 다른 기기가 받는다. */
var UNDO_LIST='ps_undo_list_v1', UNDO_TTL=24*3600*1000;
function undoKey(k){ return 'ps_undo_'+k; }
function undoList(){ try{ return (JSON.parse(localStorage.getItem(UNDO_LIST)||'[]')||[]).filter(function(x){ return x&&x.k&&(Date.now()-(+x.at||0))<UNDO_TTL; }); }catch(_){ return []; } }
function undoSetList(a){ try{ localStorage.setItem(UNDO_LIST,JSON.stringify(a.slice(-6))); }catch(_){} }
function undoStash(k,beforeRaw,afterRaw,beforeN,afterN){
  var raw=String(beforeRaw);
  var p=window.storage?window.storage.set(undoKey(k),raw):Promise.resolve().then(function(){ localStorage.setItem(undoKey(k),raw); });
  return p.then(function(){
    var a=undoList().filter(function(x){ return x.k!==k; });
    a.push({k:k,at:Date.now(),before:beforeN,after:afterN,h:hash(afterRaw)}); undoSetList(a);
    try{ window.dispatchEvent(new CustomEvent('ps-sync-state')); }catch(_){}
    return true;
  }).catch(function(e){ syncDiagnostic('undo-stash',e); return false; });
}
function undoGet(k){
  if(window.storage)return window.storage.get(undoKey(k)).then(function(r){ return r?r.value:null; }).catch(function(){ return null; });
  var v=null; try{ v=localStorage.getItem(undoKey(k)); }catch(_){} return Promise.resolve(v);
}
function undoDismiss(k){
  undoSetList(undoList().filter(function(x){ return x.k!==k; }));
  try{ if(window.storage)Promise.resolve(window.storage.del(undoKey(k))).catch(function(e){syncDiagnostic('undo-dismiss',e);}); else localStorage.removeItem(undoKey(k)); }catch(_){}   /* 2.916 — 처리 안 된 거부 막기 */
  try{ window.dispatchEvent(new CustomEvent('ps-sync-state')); }catch(_){}
}
/* 직전 팀 판본을 이 기기에 다시 쓰고(로컬 승으로 잡혀 다음 회차에 올라간다) 바로 한 회차 돈다 */
function undoRestore(k){
  if(!dataUnlocked())return Promise.resolve(false);
  return undoGet(k).then(function(v){
    if(v==null)return false;
    var writes=[]; try{ var m=meta(); delete m.h[k]; setMeta(m); }catch(_){}
    var ok=kvWrite(k,v,writes);
    var writeFailed=false;
    return Promise.all(writes).catch(function(e){writeFailed=true;syncDiagnostic('undo-restore-write',e);}).then(function(){
      if(!ok||writeFailed)return false;
      var verify=idbBacked(k)
        ? window.storage.get(k).then(function(r){return r?r.value:null;}).catch(function(){return null;})
        : Promise.resolve((function(){try{return localStorage.getItem(k);}catch(_){return null;}})());
      return verify.then(function(cur){
        var mirrorOk=true;if(k===MATCH_KEY)try{mirrorOk=localStorage.getItem(k)===v;}catch(_){mirrorOk=false;}
        if(cur!==v||!mirrorOk){syncDiagnostic('undo-restore-verify',new Error('restore did not land: '+k));return false;}
      try{ localStorage.setItem('ps_push_ok_'+k,hash(v)); }catch(_){}   /* 되돌린 값은 묻지 않고 올린다 */
      undoDismiss(k);
      try{ syncNow('undo'); }catch(_){}
      return true;
      });
    });
  });
}
/* 값에 담긴 항목 수. rescueCount(목록·players·items)로 못 세면 —
   ① 안에 배열 칸이 있으면 그 길이의 합(IDP 문서·보관함 폴더처럼 여러 목록을 담은 문서)
   ② 배열이 하나도 없으면 칸 수.
   rescueCount 자체는 건드리지 않는다 — 1.568 받는 쪽 경고의 잣대를 바꾸지 않기 위해. */
/* 1.593 — **중첩된 내용까지 센다.**
   예전에는 최상위 배열만 봤다. 그런데 주간 일정(process_coach_v1)은 이렇게 생겼다:
     { weeks:{ 0:[7일], 1:[7일], … }, templates:[], wk, dayIdx, … }
   최상위 배열이 비어 있는 templates 하나뿐이라 **127KB·8주치 일정이 0개로 세어졌다.**
   psCount 는 pushHold 가 쓰는 잣대다 → 일정은 통째로 비어도 bigDrop(0,0) 이라 **보호가 애초에 안 걸렸다.**
   (2026-08-06 올린 기록에 `process_coach_v1(0)` 이 찍혀서 발견 — 화면엔 8주치가 멀쩡히 있었다)
   깊이 3까지 내려가며 배열 길이를 더한다. 하나도 없으면 예전처럼 칸 수로 돌아간다. */
/* 2.624 — `grpWeeks`(2.214 조별 사본, 2.380 부터 안 씀)는 세지 않는다. 2.600 이 저장 때 그걸 빼면서 psCount 가
   630→294 로 반토막 나 **가짜 «급감 보류»** 가 걸렸다(옛 사본이 남은 팀은 승인 없이는 조용히 안 올라갔다). 내용(weeks)만 세면 전후가 같다. */
function psCountDeep(v,depth){
  if(v==null||depth>3) return 0;
  if(Array.isArray(v)) return v.length;
  if(typeof v!=='object') return 0;
  var s=0;
  for(var k in v){ if(k==='grpWeeks')continue; if(Object.prototype.hasOwnProperty.call(v,k)) s+=psCountDeep(v[k],depth+1); }
  return s;
}
/* 2.626 — 중첩 배열 항목 수만(칸 수 폴백 없이). 0 이면 «비움» */
function psDeepOf(str){
  try{ var v=JSON.parse(str); for(var i=0;i<3;i++){ if(typeof v==='string')v=JSON.parse(v); else if(v&&typeof v==='object'&&'value' in v)v=v.value; else break; }
    return (v&&typeof v==='object')?psCountDeep(v,0):0; }catch(_){ return 0; }
}
/* 2.715 — 선수단·스카우트는 «선수 수»로만 비움을 판정한다. psDeepOf 는 attrs(24)·positions(12+) 배열까지 세어
   선수 0명짜리 첫 실행 문서(2,653바이트)를 «비움 아님»으로 보고 올렸다(9/8 14:07 풋볼A — 그 다음 저장이
   0→89 라 서버 모양 가드(2.681, 1.6배 규칙)까지 지나갔다). */
function psDeepOfKey(k,str){
  if(k==='cs_squad_v1'||k==='scout_tool_v1'){
    try{ var v=JSON.parse(str); for(var i=0;i<3;i++){ if(typeof v==='string')v=JSON.parse(v); else if(v&&typeof v==='object'&&'value' in v)v=v.value; else break; }
      return (v&&Array.isArray(v.players))?v.players.length:0; }catch(_){ return 0; }
  }
  return psDeepOf(str);
}
function psCount(str){
  var n=rescueCount(str); if(n!=null)return n;
  try{
    var v=JSON.parse(str);
    for(var i=0;i<3;i++){ if(typeof v==='string')v=JSON.parse(v); else if(v&&typeof v==='object'&&'value' in v)v=v.value; else break; }
    if(v&&typeof v==='object'&&!Array.isArray(v)){
      var deep=psCountDeep(v,0);
      if(deep>0) return deep;                       /* 중첩 포함 실제 항목 수 */
      return Object.keys(v).length;                 /* 배열이 아예 없는 문서는 칸 수 */
    }
  }catch(_){}
  return null;
}
/* 1.568 과 같은 잣대: 5개 이상 줄었거나, 4개 이상이던 것이 절반 이하로 줄었다 */
function bigDrop(before,after){
  if(before==null||after==null)return false;
  return (before-after>=5)||(before>=4&&after<=before/2);
}
function holdList(){ if(!dataUnlocked())return [];try{ var s=getSess(),wid=String(activeWs()||'');return (JSON.parse(localStorage.getItem(HOLD_LIST)||'[]')||[]).filter(function(x){return x&&((x.kind!=='conflict'&&x.kind!=='item-delete')||(s&&x.uid===String(s.uid||'')&&x.wid===wid));}); }catch(_){ return []; } }
function holdSetList(a){ try{ var conflicts=a.filter(function(x){return x&&(x.kind==='conflict'||x.kind==='item-delete');}),ordinary=a.filter(function(x){return !x||(x.kind!=='conflict'&&x.kind!=='item-delete');});localStorage.setItem(HOLD_LIST,JSON.stringify(conflicts.concat(ordinary.slice(-HOLD_MAX)))); }catch(_){} }
function holdUnlist(k){ try{ holdSetList(holdList().filter(function(x){ return x.k!==k||x.kind==='conflict'; })); }catch(_){} }
function holdClear(k){ try{ holdUnlist(k); localStorage.removeItem('ps_push_ok_'+k); }catch(_){} }
/* A whole shared document that both coaches changed is never silently replaced.
   This list stores only the reviewed identity/version; the unsent body stays in
   its original local store and the other body stays on the server. */
function holdConflictContext(){
  try{var s=getSess(),wid=String(activeWs()||'');if(!s||!s.uid||!wid||!dataUnlocked())return null;
    return {uid:String(s.uid),wid:wid,seal:String(localStorage.getItem(OWNERKEY)||''),switchSeal:workspaceSwitchGuardRaw(),switchEpoch:workspaceSwitchEpochRaw(),epoch:signOutEpoch};
  }catch(_){return null;}
}
function holdConflictCurrent(ctx){
  var now=holdConflictContext();return !!ctx&&!!now&&ctx.uid===now.uid&&ctx.wid===now.wid&&ctx.seal===now.seal&&ctx.switchSeal===now.switchSeal&&ctx.switchEpoch===now.switchEpoch&&ctx.epoch===now.epoch;
}
function holdConflictSame(a,b){return !!a&&!!b&&a.kind==='conflict'&&b.kind==='conflict'&&a.uid===b.uid&&a.wid===b.wid&&a.k===b.k&&a.h===b.h&&a.c===b.c&&a.sh===b.sh;}
function holdConflictWrite(rows){
  var raw=JSON.stringify(rows);localStorage.setItem(HOLD_LIST,raw);
  if(localStorage.getItem(HOLD_LIST)!==raw)throw syncIssue('sync_storage','team_review_write','팀 자료 확인 목록을 저장하지 못했습니다');
  try{window.dispatchEvent(new CustomEvent('ps-sync-state'));}catch(_){}
}
function holdConflictRecord(k,loc,row,reason){
  var ctx=holdConflictContext();if(!ctx)throw syncIssue('sync_workspace_changed','team_review_owner','팀 자료 확인 중 계정이나 팀이 바뀌었습니다');
  if(typeof loc!=='string'||!row||typeof row.v!=='string'||!Number.isFinite(row.cupd))throw syncIssue('sync_confirm_missing','team_review_version','팀 자료 원문과 판본을 확인하지 못했습니다');
  var rec={kind:'conflict',uid:ctx.uid,wid:ctx.wid,k:k,h:hash(loc),c:row.cupd,sh:hash(row.v),at:Date.now(),before:psCount(row.v),after:psCount(loc)},old=null;
  if(reason)rec.reason=reason;   /* 2.914 — 'rejected': 서버가 같은 판본에서 거듭 받지 않은 변경 */
  var rows=holdList().filter(function(x){if(x.k===k){old=x;return false;}return true;});
  if(holdConflictSame(old,rec))return old;
  rows.push(rec);holdConflictWrite(rows);return rec;
}
function holdConflictView(x){var ctx=holdConflictContext();return Object.assign({},x,{viewSeal:ctx&&ctx.seal,viewEpoch:ctx&&ctx.switchEpoch,viewSwitch:ctx&&ctx.switchSeal});}
function holdConflictChoose(k,keepMine,shown){
  var ctx=holdConflictContext();if(!ctx||!shown||shown.uid!==ctx.uid||shown.wid!==ctx.wid||shown.k!==k||shown.viewSeal!==ctx.seal||shown.viewEpoch!==ctx.switchEpoch||shown.viewSwitch!==ctx.switchSeal)return Promise.resolve(false);
  return currentValueForKey(k).then(function(loc){
    if(!holdConflictCurrent(ctx)||loc==null||hash(loc)!==shown.h)return false;
    var chosen=false,rows=holdList().map(function(x){if(holdConflictSame(x,shown)){chosen=true;return Object.assign({},x,{choice:keepMine?'local':'server'});}return x;});
    if(!chosen)return false;holdConflictWrite(rows);return {pending:true};
  });
}
function holdConflictClearConfirmed(m,guard){
  var ctx=holdConflictContext();if(!ctx)return Promise.resolve(false);
  var rows=holdList().filter(function(x){return x.kind==='conflict';});
  return Promise.all(rows.map(function(x){return currentValueForKey(x.k).then(function(raw){return {row:x,clear:typeof raw==='string'&&hash(raw)===(m.h||{})[x.k]};});})).then(function(found){
    if(!holdConflictCurrent(ctx)||(typeof guard==='function'&&!guard()))throw syncIssue('sync_workspace_changed','team_review_confirm','팀 자료 확인 중 계정이나 팀이 바뀌었습니다');
    var all=holdList(),next=all.filter(function(x){return !found.some(function(f){return f.clear&&holdConflictSame(f.row,x);});});
    if(all.length!==next.length)holdConflictWrite(next);return true;
  });
}
/* ── 2.914 · 서버가 같은 내용을 거듭 받지 않으면 되풀이를 멈춘다 ─────────────────────
   2026-09-30 관리자 오류 실측: 7일 854건 중 약 58%가 기기 5대의 되풀이였다. 서버 보호 규칙
   (일정·경기 계보 가드, 앱 판 정책)이 저장을 조용히 건너뛰면 기기는 45초마다 같은 원문을 다시 보냈다.
   같은 원문(h)이 같은 서버 판본(c)에서 REJECT_STOP 번 거부되면 올리기를 멈추고, 두 원문을
   «자료 확인»(kind:'conflict', reason:'rejected')에 맡긴다. 새로 고치면 h 가 바뀌어 다시 시도한다.
   기록은 계정·팀별(uid|wid|k), 7일 지나면 버린다. 내용은 저장하지 않는다(해시·판본·횟수만). */
var REJECT_KEY='ps_sync_reject_v1', REJECT_STOP=3, REJECT_TTL=7*864e5;
function rejectCtx(){ try{ var s=getSess(),wid=String(activeWs()||''); return (s&&s.uid&&wid)?String(s.uid)+'|'+wid:null; }catch(_){ return null; } }
function rejectRead(){ try{ var o=JSON.parse(localStorage.getItem(REJECT_KEY)||'{}'); return (o&&typeof o==='object'&&!Array.isArray(o))?o:{}; }catch(_){ return {}; } }
function rejectWrite(o){ try{ var now=Date.now(); Object.keys(o).forEach(function(id){ if(!o[id]||now-(o[id].at||0)>REJECT_TTL)delete o[id]; }); localStorage.setItem(REJECT_KEY,JSON.stringify(o)); }catch(_){} }
/* 거부를 적는다. 사람이 «이 기기 것»을 골라 한 번 더 보낸 것이 또 거부되면 그 선택을 풀어 다시 묻는다. */
function rejectNote(k,h,c){
  var ctx=rejectCtx();if(!ctx||!k||!h)return;
  c=(c==null||c==='')?null:Number(c);
  var o=rejectRead(),id=ctx+'|'+k,r=o[id];
  if(r&&r.h===h&&r.c===c)r.n=(r.n||0)+1; else r={h:h,c:c,n:1};
  r.at=Date.now();o[id]=r;rejectWrite(o);
  try{ var ch=false,rows=holdList().map(function(x){ if(x&&x.kind==='conflict'&&x.k===k&&x.choice==='local'){ ch=true; var y=Object.assign({},x); delete y.choice; y.reason='rejected'; return y; } return x; }); if(ch)holdConflictWrite(rows); }catch(_){}
  rejectSwUpdate();
}
function rejectClear(k){ var ctx=rejectCtx();if(!ctx)return; var o=rejectRead(),id=ctx+'|'+k; if(o[id]){ delete o[id]; rejectWrite(o); } }
/* true = 이번 회차에는 이 키를 올리지 않는다. c 는 이번 회차에 읽은 서버 판본. */
function rejectHoldCheck(k,raw,c){
  var ctx=rejectCtx();if(!ctx||typeof raw!=='string')return false;
  c=(c==null||c==='')?null:Number(c);if(c!=null&&!Number.isFinite(c))return false;
  var h=hash(raw),held=null;
  try{ held=holdList().filter(function(x){return x&&x.kind==='conflict'&&x.k===k&&x.h===h;})[0]||null; }catch(_){}
  if(held&&held.choice==='local')return false;                       /* 사람이 «이 기기 것»을 골랐다 — 한 번 더 보낸다 */
  if(held&&held.reason==='rejected'&&!held.choice&&Number(held.c)===c)return true;
  var r=rejectRead()[ctx+'|'+k];
  return !!r&&r.h===h&&r.c===c&&(r.n||0)>=REJECT_STOP;
}
/* 거부가 옛 앱 판 때문일 수 있다 — 서비스워커에 새 판을 바로 확인시킨다(10분에 한 번).
   새 판이 있으면 app.html 의 기존 흐름(controllerchange → 안전할 때 새로고침)이 이어받는다. */
function rejectSwUpdate(){
  try{ var now=Date.now(); if(now-(rejectSwUpdate.at||0)<600000)return; rejectSwUpdate.at=now;
    if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration)navigator.serviceWorker.getRegistration().then(function(reg){ if(reg&&reg.update)return reg.update(); }).catch(function(){}); }catch(_){}
}
/* 올리기 직전 검사. true 를 주면 이번 회차에는 올리지 않는다
   (m.h/m.c 를 갱신하지 않으므로 로컬은 계속 dirty → 확인 뒤 다음 회차에 올라간다). */
function pushHold(k,loc,srvVal,memN){
  try{
    var after=psCount(loc);
    if(after==null)return false;                        /* 셀 수 없는 값은 판단하지 않는다 */
    var before=(srvVal!=null)?psCount(srvVal):null;     /* 서버 값이 있으면 그게 가장 정확한 기준 */
    if(before==null)before=(memN==null?null:memN);
    if(!bigDrop(before,after))return false;
    var h=hash(loc), ok=null;
    try{ ok=localStorage.getItem('ps_push_ok_'+k); }catch(_){}
    /* 승인 토큰은 서버가 같은 원문을 확인할 때까지 남긴다. 네트워크가 한 번 끊겨도
       다음 자동 재시도가 다시 사람에게 같은 질문을 하지 않게 한다. */
    if(ok&&ok===h){ holdUnlist(k); return false; }      /* 사용자가 이 값을 승인했다 */
    /* 2.626 — 0 으로 비는 게 아니면 막지 않는다: 직전 팀 판본을 남기고 올린다(되돌리기는 위 undoRestore) */
    if(psDeepOfKey(k,loc)>0){   /* 배열 항목이 하나도 없으면(빈 목록·빈 일정) «비움» — psCount 의 칸 수 폴백(1~5)에 속지 않는다. 2.715: 선수단·스카우트는 선수 수 */
      var prevRaw=(srvVal!=null)?srvVal:syncBaseGet(k);
      if(prevRaw!=null&&prevRaw!==loc){ undoStash(k,prevRaw,loc,before,after); holdUnlist(k); return false; }
    }
    var a=holdList(), prev=null;
    a=a.filter(function(x){ if(x.k===k){ prev=x; return false; } return true; });
    /* 같은 값이면 이미 적어 둔 그대로 둔다 — 3분마다 다시 쓰지도, 다시 띄우지도 않는다.
       시각(at)은 '언제 줄었나'라서 회차마다 새로 찍으면 늘 방금 일처럼 보인다. */
    if(prev&&prev.h===h){ a.push(prev); holdSetList(a); return true; }
    a.push({k:k,at:Date.now(),before:before,after:after,h:h});
    holdSetList(a);
    try{ chip('⏸ '+keyLabel(k)+' 가 '+before+' → '+after+' 로 줄어 팀에 올리지 않았습니다 — 눌러서 확인', holdOpen); }catch(_){}
    return true;
  }catch(_){ return false; }
}
function holdLocal(k){
  if(idbBacked(k)) return window.storage.get(k).then(function(r){ return r?r.value:null; }).catch(function(){ return null; });
  var v=null; try{ v=localStorage.getItem(k); }catch(_){}
  return Promise.resolve(v);
}
/* 맞게 지운 것이다 — 지금 이 기기의 값을 팀에 올린다(그 값에 한해서만 통과) */
function holdApprove(k){
  if(!dataUnlocked())return false;
  if(holdList().some(function(x){return x.k===k&&x.kind==='conflict';}))return Promise.resolve(false);
  return holdLocal(k).then(function(loc){
    if(loc==null){ holdClear(k); return false; }
    try{ localStorage.setItem('ps_push_ok_'+k,hash(loc)); }catch(_){}
    holdUnlist(k);
    return true;
  });
}
/* 검증된 복구처럼 호출자가 승인할 원문을 이미 정확히 알고 있는 경로. 읽는 사이 다른 탭이
   값을 바꾸면 승인하지 않는다 — 일반 holdApprove의 사용자 선택 동작은 그대로 둔다. */
function holdApproveExact(k,expectedRaw){
  if(!dataUnlocked())return Promise.resolve(false);
  if(holdList().some(function(x){return x.k===k&&x.kind==='conflict';}))return Promise.resolve(false);
  return holdLocal(k).then(function(loc){
    if(loc==null||loc!==expectedRaw)return false;
    try{ localStorage.setItem('ps_push_ok_'+k,hash(loc)); }catch(_){}
    holdUnlist(k);return true;
  });
}
/* 잘못 지워진 것이다 — 팀에 있는 값을 받아 이 기기를 되돌린다.
   해시를 지금 값으로 맞춰 '내가 고친 적 없음'(dirty=false)으로, cupd 를 0으로 돌려
   '서버가 바뀜'(srvChanged=true)으로 만들면 다음 회차에 서버 값이 내려와 덮는다. */
function holdTakeServer(k){
  if(holdList().some(function(x){return x.k===k&&x.kind==='conflict';}))return Promise.resolve(false);
  return holdLocal(k).then(function(loc){
    var m=meta(); m.h[k]=hash(loc); m.c[k]=0; delete m.n[k];
    /* 서버본을 아직 받지 않았으므로 옛 로컬 경기를 준비 완료로 열지 않는다. */
    if(k===MATCH_KEY){m.r=m.r||{};delete m.r[k];matchReadyInvalidate();}
    setMeta(m);
    holdClear(k);
    return true;
  });
}
/* 1.644 · 사용자가 해시를 검증한 '팀 파일 가져오기'는 일반
   자동 병합과 다른 의도적 교체다. 그래도 임의 로컬승리를 열지 않고,
   확인 직전과 글자 하나까지 같은 원문에만 전용 토큰을 난다.
   서버 원문 확인을 받으면 즉시 지운다. */
var IMPORT_OK_PREFIX='ps_section_import_ok_';
function importApprovalKey(k){return IMPORT_OK_PREFIX+String(activeWs()||'')+'_'+k;}
function importApprovalGet(k,raw){
  try{var o=JSON.parse(localStorage.getItem(importApprovalKey(k))||'null');
    /* 오프라인 가져오기는 하루 넘게 연결을 못 할 수도 있다. 팀·키·원문 해시가
       모두 같은 동안만 유효하고, 서버 확인·롤백에서 명시적으로 지운다. */
    return (o&&o.h===hash(raw))?o:null;}catch(_){return null;}
}
function importApproved(k,raw){
  return !!importApprovalGet(k,raw);
}
function importApprovalClear(k){try{localStorage.removeItem(importApprovalKey(k));}catch(_){} }
function importSpec(spec){
  spec=spec&&typeof spec==='object'?spec:{};var s=String(spec.section||''),out={};
  if(s==='players'||s==='scouting'||s==='gamemodel'||s==='match'||s==='match-recovery')out.section=s;
  if(s==='match'){
    var seen={};out.matchIds=(Array.isArray(spec.matchIds)?spec.matchIds:[]).map(function(id){return String(id||'');})
      .filter(function(id){if(!id||seen[id])return false;seen[id]=1;return true;});
    var incomingSeen={};out.incomingMatchIds=(Array.isArray(spec.incomingMatchIds)?spec.incomingMatchIds:[]).map(function(id){return String(id||'');})
      .filter(function(id){if(!id||incomingSeen[id])return false;incomingSeen[id]=1;return true;});
    var removedSeen={};out.removedMatchIds=(Array.isArray(spec.removedMatchIds)?spec.removedMatchIds:[]).map(function(id){return String(id||'');})
      .filter(function(id){if(!id||removedSeen[id]||incomingSeen[id])return false;removedSeen[id]=1;return true;});
    var fileDelSeen={};out.fileTombstoneIds=(Array.isArray(spec.fileTombstoneIds)?spec.fileTombstoneIds:[]).map(function(id){return String(id||'');})
      .filter(function(id){if(!id||fileDelSeen[id])return false;fileDelSeen[id]=1;return true;});
  }
  if(s==='gamemodel'){
    var posSeen={};out.positionTargets=(Array.isArray(spec.positionTargets)?spec.positionTargets:[]).map(function(x){return {id:String(x&&x.id||''),name:String(x&&x.name||'')};})
      .filter(function(x){var key=x.id+'\n'+importNormName(x.name);if((!x.id&&!x.name)||posSeen[key])return false;posSeen[key]=1;return true;});
  }
  if(s==='match-recovery'){
    var tombSeen={};out.tombstoneIds=(Array.isArray(spec.tombstoneIds)?spec.tombstoneIds:[]).map(function(id){return String(id||'');})
      .filter(function(id){if(!id||tombSeen[id])return false;tombSeen[id]=1;return true;});
    /* 복구 후보는 이 프리플라이트에서 직접 본 서버 판·삭제 기록에만 쓸 수 있다.
       이후 서버가 움직이면 이미 합쳐진 localRaw를 복구 의도로 재사용하지 않는다. */
    out.baseMissing=spec.baseMissing===true;
    out.baseHash=typeof spec.baseHash==='string'?spec.baseHash.slice(0,80):'';
    out.tombstoneHash=typeof spec.tombstoneHash==='string'?spec.tombstoneHash.slice(0,80):'';
    out.tombstoneCupd=Math.max(0,Math.floor(+spec.tombstoneCupd||0));
  }
  return out;
}
function importApprovalPut(k,raw,spec){
  try{localStorage.setItem(importApprovalKey(k),JSON.stringify({at:Date.now(),h:hash(raw),s:importSpec(spec)}));return true;}catch(_){return false;}
}
function importApproveExact(k,expectedRaw,spec){
  return holdLocal(k).then(function(loc){
    if(loc==null||loc!==expectedRaw)return false;
    try{
      if(!importApprovalPut(k,loc,spec))return false;
      localStorage.setItem('ps_push_ok_'+k,hash(loc));
    }catch(_){return false;}
    holdUnlist(k);return true;
  });
}
var IMPORT_SCOUT_META=['scoutForm','scoutName','scoutRank','sbPitch','sbPitchCol'];
var IMPORT_NONPLAYER_META=IMPORT_SCOUT_META.concat(['staffReady']);
function importClone(v){return JSON.parse(JSON.stringify(v));}
function importOwn(o,k){return !!(o&&Object.prototype.hasOwnProperty.call(o,k));}
function importPlain(o){return !!(o&&typeof o==='object'&&!Array.isArray(o));}
function importRequire(ok,label){if(!ok)throw new Error(label||'가져오기 병합 형식 오류');}
function importNormName(v){return String(v||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('ko');}
function importFindPosition(list,target){
  list=Array.isArray(list)?list:[];var id=String(target&&target.id||''),name=importNormName(target&&target.name),byId=id?list.filter(function(x){return String(x&&x.id||'')===id;}):[];
  if(byId.length===1)return byId[0];if(!name)return null;var byName=list.filter(function(x){return importNormName(x&&x.name)===name;});return byName.length===1?byName[0]:null;
}
function importCanon(v){
  if(Array.isArray(v))return v.map(importCanon);
  if(v&&typeof v==='object'){var o={};Object.keys(v).sort().forEach(function(k){o[k]=importCanon(v[k]);});return o;}
  return v;
}
function importProjection(k,raw,spec){
  spec=importSpec(spec);if(!spec.section)return null;
  try{
    var d=JSON.parse(raw);
    if(spec.section==='match'&&k==='cs_match_del_v1'){
      if(!Array.isArray(d)||d.some(function(id){return typeof id!=='string'||!id;}))return null;
      var deleted={};d.forEach(function(id){deleted[id]=1;});
      return JSON.stringify(importCanon({
        incoming:(spec.incomingMatchIds||[]).map(function(id){return {id:id,deleted:!!deleted[id]};}),
        removed:(spec.removedMatchIds||[]).map(function(id){return {id:id,deleted:!!deleted[id]};})
      }));
    }
    if(k==='scout_tool_v1'){
      if(spec.section==='players'){
        if(!importPlain(d)||!Array.isArray(d.attrs)||!Array.isArray(d.positions)||!Array.isArray(d.players)||!importPlain(d.meta))return null;
        var meta=importClone(d.meta||{}),pos=importClone(d.positions||[]);
        IMPORT_NONPLAYER_META.forEach(function(x){delete meta[x];});
        pos.forEach(function(x){if(x&&typeof x==='object')delete x.ideal;});
        return JSON.stringify(importCanon({attrs:d.attrs||[],positions:pos,players:(d.players||[]).filter(function(x){return x&&x.type!=='target';}),meta:meta}));
      }
      if(spec.section==='scouting'){
        if(!importPlain(d)||!importPlain(d.meta))return null;
        var sm={};IMPORT_SCOUT_META.forEach(function(x){if(importOwn(d.meta,x))sm[x]=d.meta[x];});
        return JSON.stringify(importCanon(sm));
      }
      if(spec.section==='gamemodel'){
        if(!importPlain(d)||!Array.isArray(d.positions))return null;
        return JSON.stringify(importCanon((spec.positionTargets||[]).map(function(t){var x=importFindPosition(d.positions,t);return {id:t.id,name:t.name,present:!!x,ideal:importClone(x&&x.ideal!=null?x.ideal:{})};})));
      }
      if(spec.section==='match'){
        if(!importPlain(d)||!importPlain(d.meta)||!importPlain(d.meta.staffReady))return null;
        var ready=d&&d.meta&&d.meta.staffReady||{};
        return JSON.stringify(importCanon((spec.matchIds||[]).map(function(id){return {id:id,present:importOwn(ready,id),value:importOwn(ready,id)?ready[id]:null};})));
      }
    }
    if(spec.section==='match'&&(k==='cs_team_match_private_v1'||k.indexOf('cs_idp_pub_v1_')===0)){
      if(!importPlain(d))return null;
      if(k.indexOf('cs_idp_pub_v1_')===0&&(!importOwn(d,'matchMessages')||!importPlain(d.matchMessages)))return null;
      var src=k==='cs_team_match_private_v1'?d:((d&&d.matchMessages)||{});
      return JSON.stringify(importCanon((spec.matchIds||[]).map(function(id){return {id:id,present:importOwn(src,id),value:importOwn(src,id)?src[id]:null};})));
    }
  }catch(_){}
  return null;
}
function importProjectionKey(k,spec){
  spec=importSpec(spec);if(!spec.section)return false;
  if(k==='scout_tool_v1')return spec.section==='players'||spec.section==='scouting'||spec.section==='gamemodel'||spec.section==='match';
  return spec.section==='match'&&(k==='cs_match_del_v1'||k==='cs_team_match_private_v1'||k.indexOf('cs_idp_pub_v1_')===0);
}
function importRebaseRaw(k,localRaw,serverRaw,spec){
  spec=importSpec(spec);if(!spec.section)return localRaw;
  var recoveryMatch=spec.section==='match-recovery'&&k===MATCH_KEY;
  var recognized=recoveryMatch||k==='scout_tool_v1'||(spec.section==='match'&&(k==='cs_match_del_v1'||k==='cs_team_match_private_v1'||k.indexOf('cs_idp_pub_v1_')===0));
  try{
    if(recoveryMatch){
      /* 이 경로의 localRaw는 이미 base+backup이 합쳐진 결과다. 최신 서버 위에 다시
         merge하면 그 사이 다른 기기가 지운 경기·비운 필드를 되살린다. 따라서 서버와
         삭제 기록이 승인 당시 exact 기준 그대로일 때만 동일 후보의 CAS를 허용한다. */
      var liveRaw=null;try{liveRaw=localStorage.getItem(MATCH_DEL_KEY);}catch(e){throw new Error('삭제한 경기 기록을 읽지 못했습니다');}
      recoveryDeletedIds(liveRaw); /* null만 빈 기록이며, 손상/빈 문자열은 fail closed */
      if(hash(liveRaw)!==spec.tombstoneHash)return null;
      if(serverRaw==null)return spec.baseMissing?localRaw:null;
      if(spec.baseMissing||typeof serverRaw!=='string'||!spec.baseHash||hash(serverRaw)!==spec.baseHash)return null;
      return localRaw;
    }
    var l=JSON.parse(localRaw),s=JSON.parse(serverRaw),out;
    if(spec.section==='match'&&k==='cs_match_del_v1'){
      importRequire(Array.isArray(l)&&Array.isArray(s),'경기 삭제 기록 병합 형식 오류');
      importRequire(!l.concat(s).some(function(id){return typeof id!=='string'||!id;}),'경기 삭제 기록 ID 오류');
      var incoming={},stale={},required={},requiredList=[];(spec.incomingMatchIds||[]).forEach(function(id){incoming[id]=1;});(spec.fileTombstoneIds||[]).forEach(function(id){stale[id]=1;});(spec.removedMatchIds||[]).forEach(function(id){if(!incoming[id]&&!required[id]){required[id]=1;requiredList.push(id);}});
      importRequire(requiredList.length<=60,'필수 경기 삭제 기록 범위 초과');
      var low=[],current=[];l.forEach(function(id){if(required[id])return;(stale[id]?low:current).push(id);});
      /* 오래된 파일 기록 < 이 기기의 현재 기록 < 방금 읽은 서버 기록 순으로 둔다.
         이번 파일로 실제 빠진 경기는 맨 뒤에 두어 60개 제한에서도 반드시 남긴다. */
      var merged=low.concat(current).concat(s).concat(requiredList),seen={},rev=[];
      for(var di=merged.length-1;di>=0&&rev.length<60;di--){var did=merged[di];if(incoming[did]||seen[did])continue;seen[did]=1;rev.push(did);}
      return JSON.stringify(rev.reverse());
    }
    if(k==='scout_tool_v1'){
      importRequire(importPlain(l)&&importPlain(s),'선수단 병합 문서 오류');
      out=importClone(s);
      if(spec.section==='players'){
        importRequire(Array.isArray(l.attrs)&&Array.isArray(l.positions)&&Array.isArray(l.players)&&importPlain(l.meta),'가져온 선수단 형식 오류');
        importRequire(Array.isArray(s.attrs)&&Array.isArray(s.positions)&&Array.isArray(s.players)&&(!importOwn(s,'meta')||importPlain(s.meta)),'서버 선수단 형식 오류');
        var ideals={},idealNames={};(s.positions||[]).forEach(function(x){if(!x||x.ideal==null)return;ideals[String(x.id||'')]=x.ideal;(idealNames[importNormName(x.name)]||(idealNames[importNormName(x.name)]=[])).push(x.ideal);});
        var positions=importClone(l.positions||[]);positions.forEach(function(x){if(!x||typeof x!=='object')return;var id=String(x.id||''),a=idealNames[importNormName(x.name)]||[];delete x.ideal;if(importOwn(ideals,id))x.ideal=importClone(ideals[id]);else if(a.length===1)x.ideal=importClone(a[0]);});
        var meta=importClone(l.meta||{}),serverMeta=s.meta||{};IMPORT_NONPLAYER_META.forEach(function(x){delete meta[x];if(importOwn(serverMeta,x))meta[x]=importClone(serverMeta[x]);});
        out.attrs=importClone(l.attrs||[]);out.positions=positions;
        out.players=importClone((l.players||[]).filter(function(x){return x&&x.type!=='target';}).concat((s.players||[]).filter(function(x){return x&&x.type==='target';})));
        out.meta=meta;if(importOwn(l,'_items'))out._items=importClone(l._items);else delete out._items;
        return JSON.stringify(out);
      }
      if(spec.section==='scouting'){
        importRequire(importPlain(l.meta)&&(!importOwn(s,'meta')||importPlain(s.meta)),'스카우팅 설정 병합 형식 오류');
        out.meta=importClone(s.meta||{});IMPORT_SCOUT_META.forEach(function(x){delete out.meta[x];if(importOwn(l.meta,x))out.meta[x]=importClone(l.meta[x]);});
        return JSON.stringify(out);
      }
      if(spec.section==='gamemodel'){
        importRequire(Array.isArray(l.positions)&&Array.isArray(s.positions),'게임모델 포지션 병합 형식 오류');
        (spec.positionTargets||[]).forEach(function(t){var from=importFindPosition(l.positions,t),to=importFindPosition(out.positions,t);if(from&&to)to.ideal=importClone(from.ideal==null?{}:from.ideal);});
        return JSON.stringify(out);
      }
      if(spec.section==='match'){
        importRequire((!importOwn(l,'meta')||importPlain(l.meta))&&(!importOwn(s,'meta')||importPlain(s.meta)),'경기 준비 자료 병합 형식 오류');
        importRequire(!(l.meta&&importOwn(l.meta,'staffReady'))||importPlain(l.meta.staffReady),'가져온 경기 준비 자료 오류');
        importRequire(!(s.meta&&importOwn(s.meta,'staffReady'))||importPlain(s.meta.staffReady),'서버 경기 준비 자료 오류');
        out.meta=out.meta&&typeof out.meta==='object'&&!Array.isArray(out.meta)?out.meta:{};var fromReady=l&&l.meta&&l.meta.staffReady||{},toReady=out.meta.staffReady&&typeof out.meta.staffReady==='object'&&!Array.isArray(out.meta.staffReady)?out.meta.staffReady:{};
        (spec.matchIds||[]).forEach(function(id){delete toReady[id];if(importOwn(fromReady,id))toReady[id]=importClone(fromReady[id]);});out.meta.staffReady=toReady;return JSON.stringify(out);
      }
    }
    if(spec.section==='match'&&(k==='cs_team_match_private_v1'||k.indexOf('cs_idp_pub_v1_')===0)){
      importRequire(importPlain(l)&&importPlain(s),'경기 메모 병합 문서 오류');
      if(k.indexOf('cs_idp_pub_v1_')===0)importRequire((!importOwn(l,'matchMessages')||importPlain(l.matchMessages))&&(!importOwn(s,'matchMessages')||importPlain(s.matchMessages)),'경기 메시지 병합 형식 오류');
      out=importClone(s);var from=k==='cs_team_match_private_v1'?l:((l&&l.matchMessages)||{}),to;
      if(k==='cs_team_match_private_v1')to=out;
      else{if(!out||typeof out!=='object'||Array.isArray(out))out={};to=out.matchMessages&&typeof out.matchMessages==='object'&&!Array.isArray(out.matchMessages)?out.matchMessages:{};out.matchMessages=to;}
      (spec.matchIds||[]).forEach(function(id){delete to[id];if(importOwn(from,id))to[id]=importClone(from[id]);});
      return JSON.stringify(out);
    }
  }catch(e){syncDiagnostic('import-rebase',e);return recognized?null:localRaw;}
  return recognized?null:localRaw;
}
function importApprovedRebase(k,localRaw,serverRaw){
  var rec=importApprovalGet(k,localRaw);if(!rec)return null;
  var raw=importRebaseRaw(k,localRaw,serverRaw,rec.s||{});
  if(typeof raw!=='string')return null;
  if(raw!==localRaw&&!importApprovalPut(k,raw,rec.s||{}))return null;
  return {raw:raw,spec:rec.s||{}};
}
function importScheduleIntent(raw){
  try{var o=JSON.parse(raw);['scheduleRev','scheduleBaseRev','scheduleToken','scheduleBaseToken','wk','dayIdx'].forEach(function(k){delete o[k];});return JSON.stringify(o);}catch(_){return null;}
}
function importServerRaw(k,raw){
  if(isTeamWs()&&k.indexOf('cs_idp_v1_')===0){
    return idpTeamCloudRaw(raw);
  }
  return raw;
}
/* 파일 적용 성공은 push 개수가 아니라 서버에서 같은 원문을 다시 읽었을 때만 확정한다.
   팀에서 개인 채널로 보내는 경기 개인 메모와, 팀 IDP에서 서버에 싣지 않는 이미지 정책도
   실제 동기화 경로와 똑같이 투영해 비교한다. */
function importVerifyExact(written,expectedWid,spec){
  var wid=String(expectedWid||''),keys=Object.keys(written||{}),s=getSess();
  if(!wid||wid!==activeWs()||!s)return Promise.resolve({ok:false,localOk:false,serverOk:false});
  return Promise.all(keys.map(function(k){return holdLocal(k);})).then(function(local){
    if(wid!==activeWs())return {ok:false,localOk:false,serverOk:false};
    var groups={},expected={};
    for(var i=0;i<keys.length;i++){
      var k=keys[i],cur=local[i],want=written[k],projected=importProjectionKey(k,spec),cp=importProjection(k,cur,spec),wp=importProjection(k,want,spec);if(cur==null)return {ok:false,localOk:false,serverOk:false};
      if(projected){if(cp==null||wp==null||cp!==wp)return {ok:false,localOk:false,serverOk:false};}
      else if(cp!=null||wp!=null){if(cp==null||wp==null||cp!==wp)return {ok:false,localOk:false,serverOk:false};}
      else if(k===SCHEDULE_KEY){if(importScheduleIntent(cur)!==importScheduleIntent(want))return {ok:false,localOk:false,serverOk:false};}
      else if(cur!==want)return {ok:false,localOk:false,serverOk:false};
      var dest=(PERSONAL[k]&&isTeamWs())?personalWid():wid;if(!dest)return {ok:false,localOk:false,serverOk:false};
      (groups[dest]||(groups[dest]=[])).push(k);expected[dest+'\n'+k]={raw:importServerRaw(k,cur),want:want};
    }
    return ensureToken().then(function(at){
      if(!at||wid!==activeWs())return {ok:false,localOk:true,serverOk:false};
      return Promise.all(Object.keys(groups).map(function(dest){
        return kvPullValues(at,dest,groups[dest]).then(function(rows){
          var by={};(rows||[]).forEach(function(row){by[row.k]=row.v;});
          return groups[dest].every(function(k){
            var got=by[k],e=expected[dest+'\n'+k],projected=importProjectionKey(k,spec),gp=importProjection(k,got,spec),wp=importProjection(k,e.want,spec);
            if(projected)return gp!=null&&wp!=null&&gp===wp;
            return gp!=null||wp!=null?(gp!=null&&wp!=null&&gp===wp):got===e.raw;
          });
        });
      })).then(function(ok){var serverOk=wid===activeWs()&&ok.every(Boolean);return {ok:serverOk,localOk:true,serverOk:serverOk};});
    }).catch(function(e){syncDiagnostic('import-verify-server',e);return {ok:false,localOk:true,serverOk:false};});
  }).catch(function(e){syncDiagnostic('import-verify-local',e);return {ok:false,localOk:false,serverOk:false};});
}
/* 1.648 · 워크스페이스 전환을 막은 급감 보류를 그 자리에서 해결한다.
   전환 도중 MKEY를 비운 상태로 선택을 받으면 다른 키의 동기화 기준까지 잃을 수 있다.
   따라서 기존 전환은 먼저 완전히 중단·복원하고, 아래의 짧은 메모리 intent로만
   «정확히 그때 막은 키 + 정확히 그때의 원문»을 확인한다. 모두 서버에서 확인된 뒤에는
   중간 단계를 이어 가지 않고 switchWorkspace를 처음부터 새로 호출한다. */
var WS_HOLD_REVIEW_SEQ=0;
function workspaceHoldReviewValid(intent){
  var s=getSess(),wl=wsList();
  if(!intent||intent.seq!==WS_HOLD_REVIEW_SEQ||!s||s.uid!==intent.uid)return false;
  if(activeWs()!==intent.from||!dataUnlocked()||scheduleHeld())return false;
  if(!wl.some(function(w){return w.id===intent.resumeWid;}))return false;
  if(window.PSTeamFiles&&PSTeamFiles.importing&&PSTeamFiles.importing())return false;
  return true;
}
function workspaceHoldReviewPrepare(keys,from,resumeWid,seq){
  var s=getSess(),seen={},holds=holdList(),by={};
  holds.forEach(function(x){if(x&&x.k)by[x.k]=x;});
  keys=(Array.isArray(keys)?keys:[]).filter(function(k){
    if(!k||seen[k]||PERSONAL[k]||!by[k])return false;seen[k]=1;return true;
  }).slice(0,HOLD_MAX);
  if(!s||!s.uid||!from||!resumeWid||!keys.length)return Promise.resolve(null);
  return Promise.all(keys.map(function(k){return holdLocal(k);})).then(function(raws){
    if(seq!==WS_HOLD_REVIEW_SEQ||activeWs()!==from)return null;
    var rows=[];
    keys.forEach(function(k,i){
      var h=by[k],raw=raws[i];
      if(raw!=null&&h&&h.h&&hash(raw)===h.h)rows.push(Object.assign(holdConflictView(h),{raw:raw}));
    });
    return rows.length?{seq:seq,uid:s.uid,from:from,resumeWid:resumeWid,rows:rows}:null;
  });
}
function workspaceHoldReviewExact(intent,row){
  if(!workspaceHoldReviewValid(intent)||!row)return Promise.resolve(false);
  return holdLocal(row.k).then(function(raw){
    if(!workspaceHoldReviewValid(intent)||raw==null||raw!==row.raw||hash(raw)!==row.h)return false;
    return holdList().some(function(x){return x&&x.k===row.k&&x.h===row.h;});
  });
}
function holdTakeServerExact(k,expectedRaw,expectedHash){
  if(holdList().some(function(x){return x.k===k&&x.kind==='conflict';}))return Promise.resolve(false);
  return holdLocal(k).then(function(loc){
    var rec=holdList().filter(function(x){return x&&x.k===k;})[0];
    if(loc==null||loc!==expectedRaw||hash(loc)!==expectedHash||!rec||rec.h!==expectedHash)return false;
    var m=meta();m.h[k]=hash(loc);m.c[k]=0;delete m.n[k];
    if(k===MATCH_KEY){m.r=m.r||{};delete m.r[k];matchReadyInvalidate();}
    setMeta(m);holdClear(k);return true;
  });
}
function workspaceHoldKeyPending(wid,k){
  var s=getSess();if(!s||!s.uid)return Promise.resolve(true);
  return outboxRead().then(function(q){return q.some(function(x){
    return x&&x.uid===s.uid&&x.wid===wid&&x.key===k&&!PERSONAL[k];
  });}).catch(function(){return true;});
}
function workspaceHoldReviewStop(intent,msg){
  if(intent&&intent.seq===WS_HOLD_REVIEW_SEQ)WS_HOLD_REVIEW_SEQ++;
  setStatus(msg||'전환을 멈췄습니다 — 자료는 이 기기에 그대로 있습니다');
}
function workspaceHoldReviewOpen(opts){
  opts=opts||{};var intent=opts.reviewIntent;
  if(!workspaceHoldReviewValid(intent)){
    workspaceHoldReviewStop(intent,'전환을 멈췄습니다 — 다시 눌러 주세요');return;
  }
  var listed=holdList(),left=intent.rows.filter(function(row){
    return listed.some(function(x){return x&&x.k===row.k&&x.h===row.h;});
  });
  intent.rows=left;
  if(!left.length){
    workspaceBlockingPending(intent.from).then(function(blocking){
      if(blocking||!workspaceHoldReviewValid(intent)){
        workspaceHoldReviewStop(intent,'전환을 멈췄습니다 — 저장 상태를 다시 확인해 주세요');return;
      }
      var target=intent.resumeWid;WS_HOLD_REVIEW_SEQ++;
      setStatus('확인 완료 · 워크스페이스 전환 중…');
      setTimeout(function(){switchWorkspace(target);},80);
    });
    return;
  }
  var target=(wsList().filter(function(w){return w.id===intent.resumeWid;})[0]||{}).name||'선택한 워크스페이스';
  var remote=isTeamWs()?'팀':'클라우드';
  var bcss='border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;font:inherit;font-size:12px;padding:7px 10px;border-radius:8px;cursor:pointer';
  var body='<div style="margin-bottom:10px">팀에 아직 반영하지 못한 변경을 이 기기에 보관하고 있습니다. 두 기기에서 바뀐 자료는 선택한 문서 전체가 남습니다. '
    +'아래에서 남길 쪽을 고르면 <b>'+esc(target)+'</b>(으)로 이어서 이동합니다.</div>';
  body+=left.map(function(x){return '<div style="padding:10px 0;border-top:1px solid rgba(128,128,128,.22)">'
    +'<div><b>'+esc(keyLabel(x.k))+'</b><span style="margin-left:7px;font-size:11px;font-weight:800;color:#c24a46">'+esc(x.kind==='conflict'?(x.reason==='rejected'?'서버가 받지 않음':x.reason==='merge'?'자동으로 못 합침':'두 기기에서 바뀜'):x.before+' → '+x.after)+'</span></div>'
    +'<div style="font-size:11px;opacity:.7;margin-top:2px">'+new Date(x.at).toLocaleString()+'</div>'
    +'<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">'
    +'<button type="button" data-holdup="'+esc(x.k)+'" style="'+bcss+'">이 기기 것 남기기</button>'
    +'<button type="button" data-holddn="'+esc(x.k)+'" style="'+bcss+'">'+esc(remote)+' 것 받기</button>'
    +'</div></div>';}).join('');
  var cancelled=false,mo=psModal({title:'전환 전에 '+left.length+'개만 확인해 주세요',body:body,hideCancel:true,ok:'나중에',
    onOk:function(){cancelled=true;workspaceHoldReviewStop(intent,'전환 보류 · 확인할 변경이 남아 있습니다');},
    onCancel:function(){cancelled=true;workspaceHoldReviewStop(intent,'전환 보류 · 확인할 변경이 남아 있습니다');}});
  var choosing=false;
  function choose(k,keepMine){
    if(choosing||cancelled||!workspaceHoldReviewValid(intent))return;
    var row=intent.rows.filter(function(x){return x.k===k;})[0];if(!row)return;
    choosing=true;
    try{document.querySelectorAll('[data-holdup],[data-holddn]').forEach(function(b){b.disabled=true;});}catch(_){}
    workspaceHoldReviewExact(intent,row).then(function(exact){
      if(!exact)return false;
      if(row.kind==='conflict')return holdConflictChoose(row.k,keepMine,row);
      return keepMine?holdApproveExact(row.k,row.raw):holdTakeServerExact(row.k,row.raw,row.h);
    }).then(function(ok){
      if(!ok)throw new Error('hold changed');
      try{mo&&mo.close&&mo.close(true);}catch(_){}
      return forceSync('hold-switch').then(function(r){
        r=r||{};
        if(r.__timeout||r.error||r.offline||r.noauth||r.nows||r.itemPending)throw new Error('hold sync failed');
        var planned={};intent.rows.forEach(function(x){planned[x.k]=1;});
        var unknown=(Array.isArray(r.skipped)?r.skipped:[]).filter(function(x){return !PERSONAL[x]&&!planned[x];});
        if(unknown.length)throw new Error('new hold');
        return workspaceHoldKeyPending(intent.from,row.k).then(function(pending){if(pending)throw new Error('hold pending');return r;});
      });
    }).then(function(){
      if(!workspaceHoldReviewValid(intent))return;
      intent.rows=intent.rows.filter(function(x){return x.k!==row.k;});
      setTimeout(function(){holdOpen({resumeWid:intent.resumeWid,resumeFrom:intent.from,reviewIntent:intent});},80);
    }).catch(function(e){
      syncDiagnostic('workspace-hold-review',e);
      workspaceHoldReviewStop(intent,'전환을 멈췄습니다 — 자료는 이 기기에 그대로 있습니다');
      try{psModal({title:'아직 전환하지 않았습니다',body:'자료가 다시 바뀌었거나 클라우드 확인이 끝나지 않았습니다. 자료는 이 기기에 그대로 있습니다.<br><br>잠시 후 워크스페이스를 다시 눌러 주세요.',hideCancel:true,ok:'확인'});}catch(_){}
    });
  }
  document.querySelectorAll('[data-holdup]').forEach(function(b){b.addEventListener('click',function(){choose(b.getAttribute('data-holdup'),true);});});
  document.querySelectorAll('[data-holddn]').forEach(function(b){b.addEventListener('click',function(){choose(b.getAttribute('data-holddn'),false);});});
}
function holdOpen(opts){
  if(opts&&opts.reviewIntent)return workspaceHoldReviewOpen(opts);
  if(!dataUnlocked()){renderDataLock(false);return;}
  var list=holdList().slice().reverse();
  if(list.some(function(x){return x.kind==='conflict';}))return dataReviewOpen();
  if(!list.length){ try{ psModal({title:'보류된 변경이 없습니다',hideCancel:true,ok:'확인'}); }catch(_){} return; }
  var remote=isTeamWs()?'팀':'클라우드';
  var body='<div style="margin-bottom:10px">항목이 크게 줄어 <b>'+esc(remote)+'에 저장하지 않고 멈춰 둔</b> 자료입니다. '
    +esc(remote)+'에 있는 값은 아직 그대로입니다. 아래에서 남길 쪽을 고르세요.</div>';
  var bcss='border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;font:inherit;font-size:12px;padding:6px 10px;border-radius:8px;cursor:pointer';
  body+=list.map(function(x){
    return '<div style="padding:9px 0;border-top:1px solid rgba(128,128,128,.22)">'
      +'<div><b>'+esc(keyLabel(x.k))+'</b>'
      +'<span style="margin-left:7px;font-size:11px;font-weight:800;color:#c24a46">'+esc(x.before+' → '+x.after)+'</span></div>'
      +'<div style="font-size:11px;opacity:.7;margin-top:2px">'+new Date(x.at).toLocaleString()+'</div>'
      +'<div style="display:flex;gap:6px;margin-top:8px">'
      +'<button type="button" data-holdup="'+esc(x.k)+'" style="'+bcss+'">이 기기 것 남기기</button>'
      +'<button type="button" data-holddn="'+esc(x.k)+'" style="'+bcss+'">'+esc(remote)+' 것 받기</button>'
      +'</div></div>';
  }).join('');
  var mo=null;
  try{ mo=psModal({title:remote+'에 저장하지 않고 멈춘 변경',body:body,hideCancel:true,ok:'닫기'}); }catch(_){}
  function done(title,msg){
    try{ if(mo&&mo.close)mo.close(true); }catch(_){}
    try{ psModal({title:title,body:msg,hideCancel:true,ok:'확인'}); }catch(_){}
    try{ syncNow('hold'); }catch(_){}
  }
  document.querySelectorAll('[data-holdup]').forEach(function(b){
    b.addEventListener('click',function(){
      var k=b.getAttribute('data-holdup');
      holdApprove(k).then(function(){ done('이 기기 것을 남깁니다','<b>'+esc(keyLabel(k))+'</b> 를 이 기기의 값으로 '+esc(remote)+'에 저장합니다.'); });
    });
  });
  document.querySelectorAll('[data-holddn]').forEach(function(b){
    b.addEventListener('click',function(){
      var k=b.getAttribute('data-holddn');
      holdTakeServer(k).then(function(){ done(remote+' 값을 받습니다','<b>'+esc(keyLabel(k))+'</b> 를 '+esc(remote)+'에 있는 값으로 되돌립니다. 화면을 새로고침하면 보입니다.'); });
    });
  });
}
/* ══ 1.591 · 자료 확인 — 보류·덮임·충돌 세 갈래를 «이 기기 것 / 팀 것» 한 질문으로 흡수한다(대기는 진행 상태라 목록 밖) */
function rescueDismiss(k){
  try{ localStorage.removeItem('ps_rescue_'+k);
    rescueSetList(rescueList().filter(function(x){ return x.k!==k; })); }catch(_){}
  return true;
}
function dataReviewList(){
  if(!dataUnlocked())return [];
  var out=[];
  try{personalReviewList().forEach(function(x){out.push(Object.assign({},x,{src:'personal',mine:null,theirs:null,
    why:x.choice?'선택을 기록했습니다 · 두 판본을 다시 확인한 뒤 반영합니다':'개인 자료가 두 기기에서 바뀌어 양쪽 내용을 그대로 보관 중입니다'}));});}catch(_){}
  try{ holdList().forEach(function(x){
    if(x.kind==='item-delete'){var view=itemsDeleteReviewView(x);if(view)out.push(Object.assign(view,{src:'item-delete',mine:null,theirs:null,why:'삭제를 확인한 뒤 선수 원문이 바뀌어 자동 삭제를 멈췄습니다. 변경된 원문과 이전 삭제 요청을 보관했습니다. 원문을 확인하고 삭제를 다시 선택하거나 추가 삭제를 취소하세요.'}));return;}
    if(x.kind==='conflict'){out.push(Object.assign(holdConflictView(x),{src:'team',mine:x.after,theirs:x.before,
      why:x.choice?'선택한 두 판본을 다시 확인한 뒤 반영합니다':x.reason==='merge'?'이 기기와 다른 기기에서 같은 목록을 함께 고쳐 자동으로 합치지 못했습니다. 어느 쪽도 덮지 않고 두 원문을 그대로 보관 중입니다. 남길 쪽을 고르면 그 문서 전체로 이어 저장합니다.':x.reason==='rejected'?'서버가 이 변경을 받지 않았습니다(예: 최신 일정과 맞지 않는 경기, 오래된 일정 판, 오래된 앱 판). 같은 내용을 계속 다시 보내지 않도록 멈추고 두 원문을 그대로 보관 중입니다. 팀 것으로 맞추거나, 이 기기 것을 남겨 한 번 더 보낼 수 있습니다.':String(x.k).indexOf('sq:')===0?'한 선수의 정보가 두 기기에서 바뀌었습니다. 이 기기와 팀의 원문을 유지하고 있으며, 선택하면 그 선수 정보 전체를 반영합니다.':'양쪽 변경을 보관 중입니다. 선택한 자료의 문서 전체를 반영하므로, 다른 경기·선수의 변경도 함께 바뀔 수 있습니다. 필요한 내용을 먼저 확인해 주세요.'}));return;}
    out.push({src:'hold',k:x.k,at:x.at,mine:x.after,theirs:x.before,
      why:'이 기기에서 크게 줄어 아직 안 올렸습니다'}); }); }catch(_){}
  try{ if(!COPIES_OFF)rescueList().forEach(function(x){
    /* 값이 남아 있을 때만 되돌릴 수 있다 */
    var has=false; try{ has=localStorage.getItem('ps_rescue_'+x.k)!=null; }catch(_){}
    if(!has)return;
    out.push({src:'rescue',k:x.k,at:x.at,mine:x.before,theirs:x.after,
      why:'팀에서 받은 값이 이 기기 것을 덮었습니다'}); }); }catch(_){}
  try{ if(!COPIES_OFF)conflictList().forEach(function(x){
    out.push({src:'conflict',k:x.k,at:x.at,mine:null,theirs:null,
      why:'양쪽이 같이 바뀌어 지금은 이 기기 것이 쓰이고 있습니다'}); }); }catch(_){}
  /* 같은 키가 두 갈래에 걸리면 더 급한 쪽(보류 > 덮임 > 충돌) 하나만 */
  var rank={personal:0,team:0,'item-delete':0,hold:1,rescue:2,conflict:3}, seen={}, uniq=[];
  out.sort(function(a,b){ return (rank[a.src]-rank[b.src])||(b.at-a.at); });
  out.forEach(function(x){ if(!seen[x.k]){ seen[x.k]=1; uniq.push(x); } });
  return uniq;
}
function dataReviewApply(src,k,keepMine,shown){
  if(src==='item-delete')return itemsDeleteReviewChoose(shown,keepMine);
  if(src==='personal')return personalReviewChoose(k,keepMine,shown);
  if(src==='team')return holdConflictChoose(k,keepMine,shown);
  var run;
  if(src==='hold')          run=keepMine?holdApprove(k):holdTakeServer(k);
  else if(src==='rescue')   run=keepMine?rescueRestore(k):Promise.resolve(rescueDismiss(k));
  else if(src==='conflict') run=Promise.resolve(keepMine?conflictClear(k):conflictRestore(k));
  else return Promise.resolve(false);
  return Promise.resolve(run).then(function(ok){
    /* 1.591 — **같은 질문이 다시 나오지 않게 한다.**
       '팀 것'을 고르면 로컬을 덮게 되는데, 그 덮어쓰기를 안전망(rescueStash)이 성실하게
       "당신 것이 덮였습니다"로 기록해 버린다. 그러면 방금 답한 항목이 '덮인 자료'라는 다른 이름으로
       목록에 되살아난다 — 답을 했는데 같은 걸 또 묻는 셈이다.
       사용자가 **의도해서 고른** 덮어쓰기이므로 그 흔적은 남기지 않는다.
       (사고로 덮인 경우의 안전망은 그대로다 — 여기는 사용자가 직접 고른 경로만 지난다) */
    if(ok!==false){ try{ rescueDismiss(k); }catch(_){} }
    return ok;
  });
}
/* ══ 1.620 · 지난 판본으로 되돌리기 ══════════════════════════════════════════
   서버 ps_kv_history 에 90일치 판본이 쌓여 있는데, 앱에서 꺼내는 길이 **일정에만** 있었다.
   선수단이 이상해진 걸 사흘 뒤에 알아채면 방법이 없었다 — 사고 직후에 뜨는 칩(보류·되돌리기)은
   그 순간 놓치면 끝이기 때문이다. 그래서 코치들에게 "일단 건들지 마세요"라고 해야 했다.
   **새 버튼을 만들지 않는다.** 진입점이 이미 너무 많아 헷갈린다는 지적을 받았으므로(1.620),
   '자료 확인' 한 화면 안에 넣는다. */
var HIST_KEYS=['scout_tool_v1','cs_squad_v1','cs_team_matches_v1','process_coach_v1',
  'cs_team_attrs_v1','cs_drill_lib_v1','cs_vault_folders_v1','cs_scout_targets_v1',
  'cs_gamemodel_v1','cs_terms_v1','training_sessions_v1','cs_perms_v1'];
function histLoad(k,current){
  var wid=activeWs(); if(!wid) return Promise.resolve([]);
  return rpc('ps_admin_kv_history',{p_wid:wid,p_key:k,p_limit:30},current)
    .then(function(rows){ if(current)current();return Array.isArray(rows)?rows:[]; })
    .catch(function(){ return null; });          /* null = 못 불러옴(권한·서버) */
}
/* Read-only incident comparison. Historical membership is matched by exact ID;
   current player fields and every original raw string remain untouched. */
function histRosterDoc(raw){
  var d=typeof raw==='string'&&JSON.parse(raw),seen=new Set();
  if(!d||typeof d!=='object'||Array.isArray(d)||!Array.isArray(d.players)||!Array.isArray(d.attrs)||!Array.isArray(d.positions))throw new Error('명단 원문의 형식을 확인하지 못했습니다.');
  d.players.forEach(function(p){if(!p||typeof p!=='object'||Array.isArray(p)||typeof p.id!=='string'||!p.id.trim()||p.id!==p.id.trim()||seen.has(p.id))throw new Error('비어 있거나 중복된 선수 ID가 있어 비교를 중단했습니다.');seen.add(p.id);});
  return d;
}
function histRosterCompare(currentRaw,baselineRaw,permsRaw,deletedRaw,itemRows){
  var cur=histRosterDoc(currentRaw),base=histRosterDoc(baselineRaw),perms=JSON.parse(permsRaw||'{"members":{}}'),deleted=JSON.parse(deletedRaw||'{}');
  function object(x){return !!x&&typeof x==='object'&&!Array.isArray(x);}
  if(!object(perms)||(perms.members!=null&&!object(perms.members))||!object(deleted))throw new Error('계정 연결 또는 삭제 기록을 확인하지 못했습니다.');
  Object.keys(deleted).forEach(function(id){if(!Number.isFinite(deleted[id])||deleted[id]<=0)throw new Error('선수 삭제 기록의 형식을 확인하지 못했습니다.');});
  function ours(p){return p.type!=='target'&&!p._del;}
  function canonical(v){return Array.isArray(v)?v.map(canonical):object(v)?Object.keys(v).sort().map(function(k){return [k,canonical(v[k])];}):v;}
  function same(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b));}
  var current=new Map(cur.players.filter(ours).map(function(p){return [p.id,p];})),baseline=new Map(base.players.filter(ours).map(function(p){return [p.id,p];})),items=new Map(),links=new Map();
  if(!Array.isArray(itemRows))throw new Error('선수별 저장 원문을 확인하지 못했습니다.');
  itemRows.forEach(function(r){
    if(!r||typeof r.k!=='string'||r.k.indexOf('sq:')!==0||!r.k.slice(3)||items.has(r.k.slice(3))||typeof r.raw!=='string')throw new Error('선수별 저장 ID를 확인하지 못했습니다.');
    var p=JSON.parse(r.raw),id=r.k.slice(3);if(!object(p)||(p._del?(!Number.isFinite(p._del)||p._del<=0):p.id!==id))throw new Error('선수별 저장 원문과 ID가 다릅니다.');items.set(id,p);
  });
  Object.keys(perms.members||{}).forEach(function(uid){var m=perms.members[uid],id=m&&m.playerId;if(typeof id==='string'&&id)links.set(id,(links.get(id)||0)+1);});
  var common=[],extra=[],missing=[];
  current.forEach(function(p,id){(baseline.has(id)?common:extra).push(id);});
  baseline.forEach(function(p,id){if(!current.has(id))missing.push(id);});
  var rows=extra.concat(missing,common).map(function(id){
    var p=current.get(id)||baseline.get(id),present=current.has(id),b=baseline.get(id),it=items.get(id),records=[];
    [['memo','메모'],['memos','메모 목록'],['levels','평가값'],['evalSets','평가 기록'],['meetings','면담 기록']].forEach(function(pair){var v=p[pair[0]];if(Array.isArray(v)?v.length:object(v)?Object.keys(v).length:String(v==null?'':v).trim())records.push(pair[1]);});
    return {id:id,name:String(p.name||''),grp:String(p.grp||''),status:!present?'baseline-only':b?'common':'current-only',changed:!!(present&&b&&!same(p,b)),linkedAccounts:links.get(id)||0,records:records,item:!it?'none':it._del?'deleted':'live',deleted:Object.prototype.hasOwnProperty.call(deleted,id)};
  });
  return {currentCount:current.size,baselineCount:baseline.size,commonIds:common,extraIds:extra,missingIds:missing,baselineIsSubset:missing.length===0,rows:rows,outsideBaseline:extra.map(function(id){return current.get(id);})};
}
function histRosterContext(){
  try{var ctx=holdConflictContext(),role=window.PSPerms&&window.PSPerms.role&&window.PSPerms.role(),w=activeWsObj();
    if(!ctx||!w||w.kind!=='team'||['admin','executive','staff'].indexOf(role)<0)return null;
    ctx.histPerms=localStorage.getItem('cs_perms_v1');ctx.histRole=role;ctx.histWsRole=String(w.role||'');return ctx;
  }catch(_){return null;}
}
function histRosterCurrent(ctx){var now=histRosterContext();return !!now&&holdConflictCurrent(ctx)&&!workspaceSwitchGuardRead()&&!externalSwitchFrozen&&ctx.histPerms===now.histPerms&&ctx.histRole===now.histRole&&ctx.histWsRole===now.histWsRole;}
function histReadView(host,ctx){
  var closed=false,timer=null,events=['ps-auth-state','ps-sync-state','storage'];
  function stop(){if(closed)return;closed=true;clearInterval(timer);events.forEach(function(e){window.removeEventListener(e,check);});host.querySelectorAll('textarea').forEach(function(t){t.value='';});host.textContent='';}
  function current(){if(closed)return false;if(host.isConnected===false||!histRosterCurrent(ctx)){stop();return false;}return true;}
  function requireCurrent(){if(!current())throw new Error('계정이나 팀이 바뀌어 비교 내용을 닫았습니다.');}
  function check(e){
    if(e&&((e.type==='ps-auth-state'&&e.detail&&e.detail.unlocked===false)||(e.type==='storage'&&(e.key===null||([OWNERKEY,WSKEY,WLKEY,WS_SWITCH_GUARD,WS_SWITCH_EPOCH,'cs_perms_v1'].indexOf(e.key)>=0&&e.oldValue!==e.newValue)||(e.key===SKEY&&sessionStorageOwnerChanged(e)))))){stop();return;}
    current();
  }
  events.forEach(function(e){window.addEventListener(e,check);});timer=setInterval(check,250);current();
  return {current:current,require:requireCurrent,stop:stop};
}
function histRosterSnapshot(row,ctx,current){
  function guard(){current();if(!histRosterCurrent(ctx))throw new Error('계정이나 팀이 바뀌어 비교를 중단했습니다.');}
  function local(){guard();return {raw:localStorage.getItem('scout_tool_v1'),deleted:localStorage.getItem('cs_player_del_v1'),perms:localStorage.getItem('cs_perms_v1')};}
  function readItems(){
    guard();if(!window.storage||!window.storage.keys||!window.storage.get)throw new Error('선수별 저장소를 읽을 수 없습니다.');
    return window.storage.keys().then(function(keys){guard();return Promise.all(keys.filter(function(k){return typeof k==='string'&&k.indexOf('sq:')===0;}).sort().map(function(k){return window.storage.get(k).then(function(r){guard();if(!r||typeof r.value!=='string')throw new Error('선수별 원문이 읽는 동안 바뀌었습니다. 다시 비교해 주세요.');return {k:k,raw:r.value};});}));});
  }
  return Promise.resolve().then(function(){
    guard();if(!row||typeof row.v!=='string'||!row.v.trim())throw new Error('선택한 판본의 원문을 확인하지 못했습니다.');
    var start=local();return readItems().then(function(items){return readItems().then(function(check){
      guard();if(JSON.stringify(start)!==JSON.stringify(local())||JSON.stringify(items)!==JSON.stringify(check))throw new Error('읽는 동안 명단이 바뀌었습니다. 다시 비교해 주세요.');
      var comparison=histRosterCompare(start.raw,row.v,start.perms,start.deleted,items);
      return {type:'process-studio-roster-inspection',schema:1,workspaceId:ctx.wid,capturedAt:new Date().toISOString(),baselineAt:row.at||row.changed_at||row.ts||null,
        raw:{scout_tool_v1:start.raw,baseline_scout_tool_v1:row.v,cs_player_del_v1:start.deleted},items:items,comparison:comparison};
    });});
  });
}
function histRosterShow(host,snapshot,view,bcss){
  view.require();var c=snapshot.comparison;
  host.innerHTML='<div style="margin:14px 0 7px;font-size:14px;font-weight:800">명단 비교 · 읽기 전용</div>'
    +'<div>현재 기기 <b>'+c.currentCount+'명</b> · 선택 판본 <b>'+c.baselineCount+'명</b><br>같은 ID '+c.commonIds.length+'명 · 현재에만 '+c.extraIds.length+'명 · 판본에만 '+c.missingIds.length+'명</div>'
    +'<div style="font-size:11px;opacity:.75;margin:7px 0">이름과 조는 참고로 표시합니다. 같은 ID는 현재 기기의 정보를 보여 줍니다. 이 화면은 선수 명단이나 기록을 바꾸지 않습니다. 계정 연결 수와 선수 원문 안의 기록만 확인하며 개인 IDP 본문은 읽지 않습니다.</div>'
    +'<div style="overflow:auto"><table style="border-collapse:collapse;table-layout:fixed;width:100%;font-size:11px"><thead><tr><th>구분 · ID</th><th>이름 · 조</th><th>연결 · 기록</th></tr></thead><tbody>'
    +c.rows.map(function(r){return '<tr><td style="border-top:1px solid #8884;padding:7px;vertical-align:top;overflow-wrap:anywhere">'+(r.status==='current-only'?'현재에만':r.status==='baseline-only'?'판본에만':'같은 ID'+(r.changed?' · 내용 변경':''))+'<br>'+esc(r.id)+'</td><td style="border-top:1px solid #8884;padding:7px;vertical-align:top;overflow-wrap:anywhere">'+esc(r.name||'이름 없음')+'<br>'+esc(r.grp||'조 없음')+'</td><td style="border-top:1px solid #8884;padding:7px;vertical-align:top;overflow-wrap:anywhere">계정 '+r.linkedAccounts+'개<br>'+esc(r.records.join(' · ')||'기록 필드 없음')+'<br>선수별 저장 '+(r.item==='live'?'있음':r.item==='deleted'?'삭제 표식':'없음')+(r.deleted?' · 명단 삭제 표식':'')+'</td></tr>';}).join('')+'</tbody></table></div>'
    +'<div style="font-size:11px;opacity:.75;margin:9px 0">백업에는 두 명단 원문, 현재 기기의 선수별 저장 원문과 삭제 기록이 들어갑니다. 별도로 저장된 사진 원본과 다른 메뉴 자료는 포함하지 않습니다.</div>'
    +'<button type="button" data-hist-download style="'+bcss+'">비교·원문 백업 파일 저장</button>'
    +'<details style="margin-top:8px"><summary>백업 원문 펼치기</summary><textarea data-hist-backup aria-label="명단 비교와 원문 백업" readonly style="width:100%;box-sizing:border-box;height:180px;font:11px monospace;margin-top:6px"></textarea></details>';
  var json=JSON.stringify(snapshot,null,2),area=host.querySelector('[data-hist-backup]');area.value=json;
  host.querySelector('[data-hist-download]').addEventListener('click',function(){
    if(!view.current())return;
    var url=URL.createObjectURL(new Blob([json],{type:'application/json'})),a=document.createElement('a');
    a.href=url;a.download='process-studio-roster-inspection-'+Date.now()+'.json';host.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},2000);
  });
}
function histRestore(k,v){
  /* 2.745 — 변경 이력만 남고 본문이 만료된 판본을 빈 자료로 복원하지 않는다. */
  if(typeof v!=='string'||!v.trim())return Promise.resolve(false);
  /* 2.904 — 이력 원문의 그림 참조를 되돌린 뒤 쓴다(histHydrate). 받는 사이 팀·계정이 바뀌었으면 쓰지 않는다 */
  var wid=String(activeWs()||''),seal='';
  try{ seal=String(localStorage.getItem(OWNERKEY)||''); }catch(_){}
  function same(){ var s=''; try{ s=String(localStorage.getItem(OWNERKEY)||''); }catch(_){ return false; }
    return !workspaceSwitchGuardRead()&&String(activeWs()||'')===wid&&s===seal; }
  return histHydrate(k,v,wid).then(function(hv){
    if(!same())return false;
    v=hv;
    var writes=[];
    var ok=kvWrite(k,v,writes);
    return Promise.all(writes).then(function(){
      var m=meta();
      /* 되돌린 값이 지금보다 훨씬 작으면 출고 검사(pushHold)가 막는다 — 사고를 막는 장치라 옳지만,
         이건 사용자가 **직접 고른** 복구다. 승인 도장을 미리 찍어 한 번에 올라가게 한다. */
      try{ localStorage.setItem('ps_push_ok_'+k, hash(v)); }catch(_){}
      try{ delete m.h[k]; setMeta(m); }catch(_){}   /* dirty 로 만들어 팀에도 올린다 */
      try{ syncBaseSet(k,v); }catch(_){}
      return ok!==false;
    });
  });
}
function dataReviewOpen(){
  if(!dataUnlocked()){renderDataLock(false);return;}
  /* 저장 선택과 복구 도구는 다른 작업이다. 사본은 유지하고 일반 진입에서는 현재 보류만 보여 준다. */
  var recovery=arguments[0]==='recovery';
  function visibleList(){return dataReviewList().filter(function(x){return recovery||(x.src!=='rescue'&&x.src!=='conflict');});}
  function reopen(){dataReviewOpen(recovery?'recovery':undefined);}
  var list=visibleList(),isTeam=false,pendingDelete=null;
  try{isTeam=isTeamWs();if(isTeam&&ITEMS_ACTIVE)pendingDelete=itemsHoldList();}catch(_){}
  var hasPendingDelete=!!(pendingDelete&&pendingDelete.ids&&pendingDelete.ids.length);
  var bcss='border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;font-family:inherit;font-size:12px;font-weight:700;padding:7px 11px;border-radius:8px;cursor:pointer';
  var body=recovery
    ? '<div style="margin-bottom:12px">이전 저장 내용과 보관된 사본을 확인합니다. 복원할 내용을 직접 선택하기 전에는 자료를 바꾸지 않습니다.</div>'
    : list.length
      ? '<div style="margin-bottom:12px">변경된 내용 중 사용할 내용을 선택해 주세요.<br>선택 전까지 기존 내용과 내 변경사항을 보관합니다.</div>'
      : hasPendingDelete?'':'<div style="margin-bottom:4px">지금 선택이 필요한 변경은 없습니다. 저장 완료 여부는 상단의 저장 상태에서 확인할 수 있습니다.</div>';
  body+=list.map(function(x,i){
    var num=(x.mine!=null&&x.theirs!=null)
      ? '<div style="font-size:12px;margin-top:3px">이 기기 <b>'+x.mine+'개</b> · 팀 <b>'+x.theirs+'개</b></div>' : '';
    return '<div style="padding:11px 0;border-top:1px solid rgba(128,128,128,.22)">'
      +'<div style="font-size:14px;font-weight:800">'+esc(x.src==='item-delete'?itemsDeleteReviewLabel(x):keyLabel(x.k))+'</div>'
      +num
      +'<div style="font-size:12px;opacity:.8;margin-top:3px">'+esc(!recovery&&x.src==='personal'?(x.choice?'선택을 기록했습니다. 저장 완료 여부는 상단에서 확인해 주세요.':'같은 자료가 두 기기에서 수정되었습니다. 선택한 내용으로 맞춥니다.'):x.why)+'</div>'
      +'<div style="font-size:11px;opacity:.55;margin-top:2px">'+(x.src==='team'?'이 기기 확인 '+new Date(x.at).toLocaleString()+'<br>서버 판본 '+new Date(x.c).toLocaleString():new Date(x.at).toLocaleString())+'</div>'
      +'<div style="display:flex;gap:6px;margin-top:9px;flex-wrap:wrap">'
      +'<button type="button" data-dr="'+i+'" data-keep="1" style="'+bcss+'">'+(x.src==='item-delete'?'현재 원문도 삭제':x.src==='team'?'이 기기 문서 전체 저장':x.src==='personal'?'이 기기 내용 저장':x.src==='hold'?'이 기기 변경 반영':'이 기기 것')+'</button>'
      +'<button type="button" data-dr="'+i+'" data-keep="0" style="'+bcss+'">'+(x.src==='item-delete'?'추가 삭제 취소':x.src==='team'?'팀 문서 전체 사용':x.src==='personal'?'다른 기기 내용 사용':x.src==='hold'?'팀 내용 사용':'팀 것')+'</button>'
      +(x.src==='item-delete'?'<button type="button" data-dr-delete-export="'+i+'" style="'+bcss+'">삭제 요청·원문 저장</button>':'')
      +'</div></div>';
  }).join('');
  /* 선수 삭제 보류는 실제 저장 선택이다. 진단 도구를 옮겨도 일반 화면에서 처리할 수 있어야 한다. */
  if(hasPendingDelete)body+='<div style="margin-top:12px;padding:11px 0;border-top:1px solid rgba(128,128,128,.22)">'
    +'<b>선수 '+pendingDelete.ids.length+'명 삭제 확인</b>'
    +'<div style="font-size:12px;margin:4px 0 9px">'+esc(pendingDelete.before+'명 → '+pendingDelete.after+'명으로 줄었습니다. 삭제할 선수가 맞는지 확인해 주세요.')+'</div>'
    +'<button type="button" id="drItemsHold" style="'+bcss+'">삭제 내용 확인</button></div>';
  /* ── 지난 판본으로 되돌리기 (1.620) ── */
  if(recovery&&isTeam){
    var opts=HIST_KEYS.map(function(k){ return '<option value="'+k+'">'+esc(keyLabel(k))+'</option>'; }).join('');
    body+='<div style="margin-top:16px;padding-top:14px;border-top:2px solid rgba(128,128,128,.3)">'
      +'<div style="font-size:14px;font-weight:800">지난 판본으로 되돌리기</div>'
      +'<div style="font-size:11px;opacity:.72;margin:3px 0 9px">서버에 본문이 남아 있는 판본을 확인하고 되돌립니다. '
      +'변경 기록이 있어도 본문 보관이 끝난 판본은 복구할 수 없습니다.</div>'
      +'<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">'
      +'<select id="drHistKey" style="font-family:inherit;font-size:13px;padding:7px 9px;border-radius:8px;'
      +'border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit">'+opts+'</select>'
      +'<button type="button" id="drHistLoad" style="'+bcss+'">판본 보기</button></div>'
      +'<div id="drHistOut" style="margin-top:10px"></div></div>';
    if(ITEMS_ACTIVE){
    /* ── 항목 저장 점검 (1.630) ──
       **새 버튼을 만들지 않는다**(1.620 에서 진입점이 너무 많다는 지적을 받았다).
       서버를 직접 읽어 통짜와 항목이 맞는지 보는 자리 — 되돌리기 바로 아래가 맞다. */
    body+='<div style="margin-top:16px;padding-top:14px;border-top:2px solid rgba(128,128,128,.3)">'
      +'<div style="font-size:14px;font-weight:800">항목 저장 점검</div>'
      +'<div style="font-size:11px;opacity:.72;margin:3px 0 9px">이 기기가 아니라 <b>팀 서버를 직접 읽어</b> '
      +'선수단이 통짜와 항목 양쪽에서 같은지 봅니다.</div>'
      +'<button type="button" id="drItemsRun" style="'+bcss+'">서버 확인</button>'
      +'<div id="drItemsOut" style="margin-top:10px;font-size:13px"></div>';
    body+='</div>';}
  }
  var legacyItems=null;if(recovery)try{legacyItems=itemsLostSnapshot();}catch(_){}
  if(legacyItems)body+='<div style="margin-top:16px;padding-top:14px;border-top:1px solid rgba(128,128,128,.3)"><b>이전 선수 충돌 사본 '+legacyItems.n+'건</b>'
    +'<div style="font-size:12px;opacity:.75;margin:5px 0 8px">이전 앱이 남긴 원문입니다. 팀 구분 정보가 없어 현재 팀에 자동 적용하지 않으며, 파일로 내려받아 내용을 확인할 수 있습니다.</div>'
    +'<button type="button" id="drItemsLegacyExport" style="'+bcss+'">충돌 사본 내보내기</button></div>';
  var mo=null;
  try{ mo=psModal({title:recovery?'자료 복구 및 점검':'저장할 내용 선택',body:body,hideCancel:true,ok:'닫기'}); }catch(_){}
  var deleteView=list.find(function(x){return x.src==='item-delete';}),reviewBody=document.getElementById('psWsBody');
  if(deleteView&&reviewBody)histReadView(reviewBody,deleteView.reviewContext);
  var legacyExport=document.getElementById('drItemsLegacyExport');
  if(legacyExport)legacyExport.addEventListener('click',function(){try{if(!itemsLostExport(legacyItems))chip('계정이나 사본이 바뀌었습니다. 자료 확인을 다시 열어 주세요.');}catch(e){syncDiagnostic('items-legacy-export',e);chip('충돌 사본을 내보내지 못했습니다. 사본은 그대로 남아 있습니다.');}});
  (function(){
    var hb=document.getElementById('drItemsHold');
    if(hb)hb.addEventListener('click',function(){ try{ if(mo&&mo.close)mo.close(true); }catch(_){} itemsHoldOpen(); });
    var rb=document.getElementById('drItemsRun'), ro=document.getElementById('drItemsOut');
    if(!rb||!ro) return;
    rb.addEventListener('click',function(){
      rb.disabled=true; rb.textContent='확인 중…'; ro.innerHTML='';
      itemsAudit().then(function(o){
        rb.disabled=false; rb.textContent='서버 확인';
        if(!o||o.err){ ro.innerHTML='<span style="color:#c24a46">'+esc((o&&o.err)||'확인하지 못했습니다')+'</span>'; return; }
        var warn=/⚠/.test(o.verdict||'');
        var h='<div style="font-weight:800;color:'+(warn?'#c24a46':'inherit')+'">'+esc(o.verdict||'')+'</div>';
        h+='<div style="opacity:.75;margin-top:4px">통짜 '
          +esc(o.doc?o.doc:(o.docN+'명'))+(o.docAt?(' · '+esc(o.docAt)):'')+'</div>';
        h+='<div style="opacity:.75">항목 '+esc(o.itemN==null?'못 읽음':(o.itemN+'행'))
          +(o.tombN?(' (지운 표식 '+o.tombN+')'):'')+'</div>';
        if(o.denied&&o.denied.length)
          h+='<div style="margin-top:5px;color:#c24a46">서버가 거부한 항목 '+o.denied.length+'건 — '
            +esc(o.denied[0].reason||'')+'</div>';
        ro.innerHTML=h;
      });
    });
  })();
  (function(){
    var lb=document.getElementById('drHistLoad'), sel=document.getElementById('drHistKey'),
        out=document.getElementById('drHistOut');
    if(!lb||!sel||!out) return;
    var view=null,compareRun=0;
    lb.addEventListener('click',function(){
      if(view)view.stop();
      var k=sel.value,ctx=histRosterContext();view=histReadView(out,ctx);var shown=view;
      if(!shown.current())return;
      lb.disabled=true; lb.textContent='불러오는 중…'; out.innerHTML='';
      histLoad(k,shown.require).then(function(rows){
        if(!shown.current())return;
        lb.disabled=false; lb.textContent='판본 보기';
        if(rows===null){ out.innerHTML='<div style="font-size:12px;opacity:.7">판본을 불러오지 못했습니다. 인터넷 연결과 팀 권한을 확인한 뒤 다시 시도해 주세요.</div>'; return; }
        if(!rows.length){ out.innerHTML='<div style="font-size:12px;opacity:.7">현재 조회할 수 있는 지난 판본이 없습니다.</div>'; return; }
        out.innerHTML=rows.map(function(r,i){
          var t=new Date(r.at||r.changed_at||r.ts||0);
          var available=typeof r.v==='string'&&!!r.v.trim();
          var n=null; if(available)try{ n=psCount(r.v); }catch(_){}
          return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;'
            +'padding:9px 0;border-top:1px solid rgba(128,128,128,.2)">'
            +'<div><div style="font-size:13px;font-weight:700">'+esc(t.toLocaleString())+'</div>'
            +'<div style="font-size:11px;opacity:.62">'+(!available?'본문 보관 종료 · 복구 불가':n!=null?(n+'개 항목'):(r.v.length+'자'))+'</div></div>'
            +(available?'<div style="display:flex;gap:5px;flex-wrap:wrap">'+(k==='scout_tool_v1'?'<button type="button" data-hist-compare="'+i+'" style="'+bcss+'">명단 비교·백업 보기</button>':'')+'<button type="button" data-hist="'+i+'" style="'+bcss+'">되돌리기</button></div>':'<button type="button" disabled style="'+bcss+';opacity:.5">복구 불가</button>')+'</div>';
        }).join('');
        var preview=document.createElement('div');out.appendChild(preview);
        out.querySelectorAll('[data-hist-compare]').forEach(function(cb){
          cb.addEventListener('click',function(){
            if(!shown.current())return;
            var run=++compareRun,r=rows[+cb.getAttribute('data-hist-compare')];preview.textContent='명단과 선수별 원문을 읽는 중…';
            histRosterSnapshot(r,ctx,shown.require).then(function(snapshot){
              if(shown.current()&&run===compareRun)histRosterShow(preview,snapshot,shown,bcss);
            }).catch(function(){if(shown.current()&&run===compareRun)preview.textContent='비교 원문을 확인하지 못했습니다. 읽는 중 자료가 바뀌었거나 원문 형식·저장소에 문제가 있습니다. 명단은 바꾸지 않았습니다. 다시 비교해 주세요.';});
          });
        });
        out.querySelectorAll('[data-hist]').forEach(function(hb){
          hb.addEventListener('click',function(){
            if(!shown.current())return;
            var r=rows[+hb.getAttribute('data-hist')];
            var n=null; try{ n=psCount(r.v); }catch(_){}
            var when=new Date(r.at||r.changed_at||r.ts||0).toLocaleString();
            if(!confirm(keyLabel(k)+' 을(를) '+when+' 판본으로 되돌립니다.'
              +(n!=null?('\n그때는 '+n+'개였습니다.'):'')
              +'\n\n현재 자료가 선택한 판본으로 바뀌고 팀에도 반영됩니다. 필요한 내용은 먼저 파일로 보관하세요.\n계속할까요?')) return;
            if(!shown.current())return;
            hb.disabled=true; hb.textContent='되돌리는 중…';
            histRestore(k,r.v).then(function(ok){
              try{ if(mo&&mo.close)mo.close(true); }catch(_){}
              if(!ok){ try{ psModal({title:'되돌리지 못했습니다',
                body:'자료는 그대로 두었습니다. 다시 시도해 주세요.',hideCancel:true,ok:'확인'}); }catch(_){} return; }
              try{ syncNow('hist-restore'); }catch(_){}
              try{ psModal({title:'되돌렸습니다',
                body:'<b>'+esc(keyLabel(k))+'</b> 을(를) 이 기기에서 '+esc(when)+' 판본으로 되돌렸습니다.<br>'
                  +'팀 반영 여부는 동기화 상태에서 확인하세요. 화면을 새로고침하면 보입니다.',hideCancel:true,ok:'확인'}); }catch(_){}
            });
          });
        });
      });
    });
  })();
  document.querySelectorAll('[data-dr-delete-export]').forEach(function(b){b.addEventListener('click',function(){itemsDeleteReviewExport(list[+b.getAttribute('data-dr-delete-export')]);});});
  document.querySelectorAll('[data-dr]').forEach(function(b){
    b.addEventListener('click',function(){
      var x=list[+b.getAttribute('data-dr')], keep=b.getAttribute('data-keep')==='1';
      if(x.src==='item-delete'&&keep){psModal({title:'현재 선수 원문도 삭제할까요?',body:'평가 기록이 삭제됩니다. 원문을 보관하려면 먼저 이전 화면에서 삭제 요청·원문 저장을 눌러 주세요.',danger:true,ok:'삭제',onOk:apply,onCancel:reopen});return;}
      apply();
      function apply(){
      b.disabled=true; b.textContent='…';
      Promise.resolve(dataReviewApply(x.src,x.k,keep,x)).then(function(ok){
        try{ if(mo&&mo.close)mo.close(true); }catch(_){}
        if(ok===false){
          try{ psModal({title:'적용하지 못했습니다',
            body:'<b>'+esc(keyLabel(x.k))+'</b> 를 바꾸지 못했습니다. 자료는 그대로 두었습니다. 다시 시도해 주세요.',
            hideCancel:true,ok:'확인'}); }catch(_){}
          return;
        }
        try{ syncNow('data-review'); }catch(_){}
        try{ renderUI(); }catch(_){}
        if(x.src==='item-delete'){
          try{psModal({title:keep?'삭제를 이 기기에 저장했습니다':'추가 삭제를 취소했습니다',body:keep?'팀 반영 여부는 동기화 상태에서 확인하세요.':'이미 저장된 삭제 기록은 되돌리지 않습니다. 바뀐 선수 원문은 그대로 유지합니다.',hideCancel:true,ok:'확인'});}catch(_){}
          return;
        }
        if(ok&&ok.pending){
          try{psModal({title:'선택을 기록했습니다',body:'동기화에서 두 판본이 그대로인지 확인한 뒤 '+(keep?'이 기기 내용을 올립니다.':'다른 기기 내용을 받습니다.')+' 그동안 내용이 바뀌면 다시 확인할 수 있게 남겨 둡니다.',hideCancel:true,ok:'확인'});}catch(_){}
          return;
        }
        /* 남은 게 있으면 이어서 묻는다 — 한 건씩 끝내는 편이 덜 헷갈린다 */
        if(visibleList().length) setTimeout(reopen,250);
        else try{ psModal({title:'정리했습니다',
          body:(keep?'이 기기 것으로 두었습니다.':'팀 것으로 바꿨습니다.')+' 화면을 새로고침하면 보입니다.',
          hideCancel:true,ok:'확인'}); }catch(_){}
      }).catch(function(){
        b.disabled=false;b.textContent=keep?'이 기기 것':'다른 기기 것';
        try{psModal({title:'선택을 저장하지 못했습니다',body:'자료는 그대로 두었습니다. 저장 공간을 확인한 뒤 다시 시도해 주세요.',hideCancel:true,ok:'확인'});}catch(_){}
      });
      }
    });
  });
}
try{ window.PSDataReview={list:dataReviewList,open:dataReviewOpen,
  pending:function(){
    var list=dataReviewList().filter(function(x){return x.src!=='rescue'&&x.src!=='conflict';});
    try{if(dataUnlocked()&&isTeamWs()&&ITEMS_ACTIVE){var deletion=itemsHoldList();if(deletion&&deletion.ids&&deletion.ids.length)list.push({src:'item-hold',k:'scout_tool_v1'});}}catch(_){}
    return list;
  },
  recovery:function(){dataReviewOpen('recovery');}}; }catch(_){}

/* ══ 1.592 · 자동 스냅샷 — 파일 없이도 며칠 전으로 ═══════════════════════════
   지금 있는 백업은 **사람이 눌러야** 만들어진다(설정 → 내보내기). 7일 지나면 '백업 권장' 칩이
   뜨지만, 그걸 누르지 않은 상태에서 사고가 나면 돌아갈 자리가 없다 — 08-05 가 그랬다.
   되돌리기(ps_rescue_*)는 '직전 한 판'만 잡아 두므로, 며칠 전으로는 못 간다.

   그래서 하루 한 번 자동으로 기기 안에 한 판을 통째로 떠 둔다. 최근 3개를 굴린다.
   **파일 백업을 대신하지 않는다** — 브라우저 저장소가 통째로 비워지면 이것도 같이 사라진다.
   그건 파일 내보내기만 막을 수 있고, 그래서 '백업 권장' 칩은 그대로 둔다.
   이건 훨씬 흔한 쪽(동기화가 덮음 · 실수로 지움 · 잘못 눌러 날아감)을 위한 바닥이다. */
var SNAPIDX='ps_auto_snap_idx_v1', SNAP_KEEP=3, SNAP_EVERY=864e5;   /* 24시간 */
function snapList(){ if(!dataUnlocked())return [];try{ return JSON.parse(localStorage.getItem(SNAPIDX)||'[]')||[]; }catch(_){ return []; } }
function snapSetList(a){ try{ localStorage.setItem(SNAPIDX,JSON.stringify(a.slice(-SNAP_KEEP))); }catch(_){} }
function autoSnapshot(force){
  if(!dataUnlocked())return Promise.resolve(null);
  try{
    var idx=snapList(), last=idx.length?idx[idx.length-1].at:0;
    if(!force && Date.now()-last<SNAP_EVERY) return Promise.resolve(null);
    if(!window.storage) return Promise.resolve(null);
    var snap={}, n=0;
    try{ CONTENT.forEach(function(k){ var v=null; try{ v=localStorage.getItem(k); }catch(_){}
      if(v!=null&&v.length<=syncMaxLen(k)){ snap[k]=v; n++; } }); }catch(_){}
    return idbItemKeys().then(function(items){
      return Promise.all(IDB_CONTENT.concat(Object.keys(IDBK)).concat(items).map(function(k){
        return window.storage.get(k).then(function(r){
          if(r&&r.value!=null&&String(r.value).length<=syncMaxLen(k)){ snap[k]=r.value; n++; }
        }).catch(function(){});
      }));
    }).then(function(){
      if(!n) return null;
      var at=Date.now(), key='ps_auto_snap_'+at;
      return window.storage.set(key,JSON.stringify({at:at,wid:activeWs()||'',data:snap})).then(function(){
        var a=snapList(); a.push({at:at,key:key,keys:n,wid:activeWs()||''});
        /* 오래된 것은 인덱스에서 빼고 실제 값도 지운다 — 안 지우면 저장 공간을 계속 먹는다 */
        var drop=a.slice(0,Math.max(0,a.length-SNAP_KEEP));
        snapSetList(a);
        drop.forEach(function(x){ try{ if(window.storage.del)Promise.resolve(window.storage.del(x.key)).catch(function(){}); }catch(_){} });
        return {at:at,keys:n};
      });
    });
  }catch(_){ return Promise.resolve(null); }
}
/* 스냅샷 한 판을 통째로 되돌린다. 되돌리기 전에 **지금 상태로 한 판 더 떠 둔다** —
   되돌린 게 마음에 안 들 때 돌아올 자리가 없으면 그건 복구가 아니라 또 다른 사고다. */
function snapRestore(at){
  if(!dataUnlocked())return Promise.resolve(false);
  var e=snapList().filter(function(x){ return x.at===at; })[0];
  if(!e) return Promise.resolve(false);
  return autoSnapshot(true).then(function(){ return window.storage.get(e.key); }).then(function(r){
    if(!r||!r.value) return false;
    var o=null; try{ o=JSON.parse(r.value); }catch(_){}
    if(!o||!o.data) return false;
    var writes=[], m=meta();
    Object.keys(o.data).forEach(function(k){
      kvWrite(k,o.data[k],writes);
      try{ delete m.h[k]; }catch(_){}      /* 되돌린 값이 '내가 고친 것'이 되어 팀에도 올라가게 */
    });
    try{ setMeta(m); }catch(_){}
    return Promise.all(writes).then(function(){ return true; }).catch(function(){ return false; });
  }).catch(function(){ return false; });
}
try{ window.PSSnapshots={list:snapList,make:autoSnapshot,restore:snapRestore}; }catch(_){}

/* ══ 1.630 · 항목 이사 점검 — **서버를 직접 읽는다** ═════════════════════════
   2026-08-07 에 세 번 데인 것 중 하나가 이것이다: 기기에 남은 사본으로 상태를 판단했고,
   그 사본이 뒤처져 있어서 **틀린 복구**를 했다. 그래서 이 함수는 localStorage 도
   IndexedDB 도 보지 않는다. 오직 서버만 본다.

   보는 것 세 가지 —
     ① 통짜 문서(scout_tool_v1)에 선수가 몇 명인가
     ② 항목(sq:*)이 몇 행인가 · 그중 무덤돌은 몇 개인가
     ③ 내 쓰기가 서버에서 거부된 게 있는가(ps_kv_denied)
   ①과 ②가 다르면 **어느 쪽이 정본인지 판단하기 전에는 아무것도 덮지 않는다.**

   0단계에서는 항목이 아직 하나도 없다(n=0 이 정상이다). 이사 뒤 관찰 기간에 매일 본다. */
function itemsCountDoc(v){
  try{
    var d=JSON.parse(v); if(!d||!Array.isArray(d.players)) return null;
    return d.players.filter(function(p){
      return p&&p.type!=='target'&&String(p.name||'').trim();
    }).length;
  }catch(_){ return null; }
}
function itemsAudit(){
  var wid=activeWs();
  if(!wid) return Promise.resolve({err:'열려 있는 공간이 없습니다'});
  return ensureToken().then(function(at){
    if(!at) return {err:'로그인이 필요합니다'};
    var o={ws:String(wid).slice(0,8),team:false};
    try{ o.team=isTeamWs(); }catch(_){}
    function get(q){ return fetch(BASE+'/rest/v1/'+q,{headers:hj(at)})
      .then(function(r){ return r.ok?r.json():null; }).catch(function(){ return null; }); }
    return Promise.all([
      /* ① 통짜 — 값까지 받아야 인원을 셀 수 있다. 한 행뿐이라 부담이 없다 */
      get('ps_kv?workspace_id=eq.'+wid+'&k=eq.scout_tool_v1&select=k,cupd,v'),
      /* ② 항목 — 키만 받는다(값을 받으면 사진까지 딸려 와 몇 MB가 된다) */
      get('ps_kv?workspace_id=eq.'+wid+'&k=like.'+encodeURIComponent(ITEMP)+'*&select=k'),
      /* ②-2 그중 무덤돌 — 지운 선수는 행을 지우지 않고 표식을 남긴다(1.631~) */
      get('ps_kv?workspace_id=eq.'+wid+'&k=like.'+encodeURIComponent(ITEMP)+'*&v=like.*_del*&select=k'),
      /* ③ 내 쓰기가 거부됐는가 — 옛 서버면 404 라 null 이다(무해) */
      get('ps_kv_denied?workspace_id=eq.'+wid+'&select=k,reason,at')
    ]).then(function(r){
      var doc=r[0], items=r[1], tombs=r[2], denied=r[3];
      if(doc==null) o.doc='못 읽음 — 권한이 없거나 서버가 응답하지 않았습니다';
      else if(!doc.length) o.doc='서버에 없음';
      else { o.docN=itemsCountDoc(doc[0].v); o.docAt=new Date(doc[0].cupd||0).toLocaleString();
             if(o.docN==null) o.doc='셀 수 없는 형태'; }
      o.itemN=(items==null)?null:items.length;
      o.tombN=(tombs==null)?null:tombs.length;
      o.liveN=(o.itemN==null||o.tombN==null)?null:(o.itemN-o.tombN);
      o.denied=(denied||[]).filter(function(x){ return x&&isItemKey(x.k); });
      /* 판정 — 0단계(항목 0)는 '아직 이사 전'이지 어긋남이 아니다 */
      if(o.itemN===0) o.verdict='이사 전 — 항목이 아직 없습니다(정상)';
      else if(o.docN==null||o.liveN==null) o.verdict='판단 불가 — 위 항목을 확인하세요';
      else if(o.docN===o.liveN) o.verdict='맞습니다 — 통짜 '+o.docN+'명 = 항목 '+o.liveN+'명';
      else o.verdict='⚠ 어긋남 — 통짜 '+o.docN+'명 ≠ 항목 '+o.liveN+'명 (덮기 전에 원인부터)';
      try{ console.log('[항목 점검]',o.verdict,o); }catch(_){}
      return o;
    });
  }).catch(function(e){ syncDiagnostic('items-audit',e); return {err:String(e&&e.message||e)}; });
}
/* Player writes require server key-scope verification before any upload. */
var ITEMS_IDX='ps_items_idx_v1', ITEMS_SRV='ps_items_srv_v1', ITEMS_HOLD='ps_items_hold_v1';
var ITEMS_ACTIVE=true;
function itemsIdxKey(){ var w=''; try{ w=activeWs()||''; }catch(_){} return ITEMS_IDX+':'+w; }
var ITEMS_SRV_TTL=864e5,itemsServerPromise=null;
function itemsSrvState(){ try{ return JSON.parse(localStorage.getItem(ITEMS_SRV)||'null')||null; }catch(_){ return null; } }
/* 동기(sync)로 읽는 판정 — 푸시 직전에 불린다 */
function itemsPushAllowed(){
  if(!ITEMS_ACTIVE)return false;
  if(localStorage.getItem('ps_items_write')==='0') return false;   /* 되돌리기 스위치 */
  var s=itemsSrvState(); return !!(s&&s.ok);
}
function itemsServerCheck(){
  var s=itemsSrvState(),age=s?Date.now()-(+s.at||0):Infinity;
  /* A failed request proves no server capability. The old six-hour negative
     cache stranded all roster writes after a brief network/auth interruption. */
  var ttl=s&&s.ok?ITEMS_SRV_TTL:(s&&s.err?30000:300000);
  if(s&&age>=0&&age<ttl&&(!s.err||s.v===2))return Promise.resolve(!!s.ok);
  if(itemsServerPromise)return itemsServerPromise;
  itemsServerPromise=Promise.resolve().then(function(){return rpc('ps_key_scope',{key:ITEMP+'__probe'});}).then(function(v){
    var ok=(String(v||'')==='team');
    try{ localStorage.setItem(ITEMS_SRV,JSON.stringify({v:2,ok:ok?1:0,at:Date.now(),saw:String(v||'')})); }catch(_){}
    if(!ok) syncDiagnostic('items-server-old',new Error('ps_key_scope='+v+' — supabase-item-keys.sql 미설치'));
    return ok;
  }).catch(function(e){
    /* Remain closed, but check again on the next retry after 30 seconds. */
    try{ localStorage.setItem(ITEMS_SRV,JSON.stringify({v:2,ok:0,at:Date.now(),err:1})); }catch(_){}
    syncDiagnostic('items-server-check',e); return false;
  }).then(function(ok){itemsServerPromise=null;return ok;},function(e){itemsServerPromise=null;throw e;});
  return itemsServerPromise;
}
function itemsIdx(){ try{ return JSON.parse(localStorage.getItem(itemsIdxKey())||'{}')||{}; }catch(_){ return {}; } }
function itemsHoldList(){ try{ return JSON.parse(localStorage.getItem(ITEMS_HOLD)||'[]')||[]; }catch(_){ return []; } }
/* 선수 한 명이 지금 어떤 모습인지 — 이 값이 그대로 서버 행이 된다 */
function itemVal(p){ try{ return JSON.stringify(p); }catch(_){ return null; } }
var _itemsStale=null;
function itemsStaleAPI(){
  if(!_itemsStale){
    if(!window.PSItemsStale)throw syncIssue('sync_storage','items_stale_module','선수 보관 확인 기능을 다시 불러와 주세요');
    _itemsStale=PSItemsStale.create({context:autosaveContext,journal:autosaveJournal,current:itemsWriteCurrent,permission:itemsPatchPermission,reviewKeys:function(){return itemsReviewKeys();},storage:window.storage,hash:hash,notify:function(){window.dispatchEvent(new CustomEvent('ps-sync-state'));}});
  }return _itemsStale;
}
var _itemsT=null, _itemsPending=null, _itemsWaiters=[], _itemsWriteTail=Promise.resolve(), _itemsFailedJob=null;
var _itemsWritingN=0,_itemsActiveJobs=[],_itemsObserved=null,_itemsExplicitFailures=[],_itemsPatchFailures=[],_itemsJobSequence=0;
function itemsWriteBusy(q){
  function blocks(job){
    if(!itemsWriteRetryable(job))return false;
    if(!q)return true;
    if(itemsStaleAPI().skip(job))return false;
    // Reads can skip a patch only if every touched row is protected.
    return !job.patch||job.changedIds.concat(job.deletedIds).some(function(id){return !q[ITEMP+id];});
  }
  return !!(_itemsPending||_itemsWritingN||_itemsExplicitFailures.some(blocks)||_itemsPatchFailures.some(blocks)||blocks(_itemsFailedJob)||(typeof itemsStaleAPI==='function'&&itemsStaleAPI().count(q)));
}
function itemsWriteRetryable(job){return !!job&&!(typeof itemsStaleAPI==='function'&&itemsStaleAPI().retired(job))&&(job.patch?job.changedIds.length+job.deletedIds.length>0:(!job.explicit||job.deletedIds.length>0))&&itemsWriteCurrent(job.owner)&&(!job.patch||itemsPatchPermission()===job.permission)&&(!job.reviewContext||histRosterCurrent(job.reviewContext))&&(!job.intent||itemsDeleteCurrent(job.intent));}
function itemsReviewKeys(){
  var keys={};if(typeof holdList==='function')holdList().forEach(function(x){if(x&&x.kind==='item-delete'&&x.itemKey)keys[x.itemKey]=1;else if(x&&x.kind==='conflict'&&x.k&&x.k.indexOf(ITEMP)===0)keys[x.k]=1;});return keys;
}
function itemsDeleteReviews(){return typeof holdList==='function'?holdList().filter(function(x){return x&&x.kind==='item-delete';}):[];}
function itemsDeleteReviewLabel(rec){var name='';[rec.current,rec.expected].some(function(raw){try{var p=JSON.parse(raw);name=String(p&&p.name||'').trim();}catch(_){}return !!name;});return '선수 삭제 확인 · '+(name||'이름 없음')+' ('+rec.itemKey.slice(ITEMP.length)+')';}
function itemsDeleteReviewView(rec){var ctx=histRosterContext();return ctx?Object.assign(holdConflictView(rec),{reviewContext:ctx}):null;}
function itemsDeleteReviewShown(shown){
  var ctx=holdConflictContext();if(!ctx||!shown||!histRosterCurrent(shown.reviewContext)||shown.uid!==ctx.uid||shown.wid!==ctx.wid||shown.viewSeal!==ctx.seal||shown.viewEpoch!==ctx.switchEpoch||shown.viewSwitch!==ctx.switchSeal)return null;
  return itemsDeleteReviews().find(function(x){return x.k===shown.k&&x.at===shown.at&&x.expected===shown.expected&&x.current===shown.current&&x.tomb===shown.tomb;})||null;
}
function itemsDeleteReviewExport(shown){
  var rec=itemsDeleteReviewShown(shown);if(!rec)return false;
  var url=URL.createObjectURL(new Blob([JSON.stringify(rec,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='process-player-delete-review.json';a.click();setTimeout(function(){URL.revokeObjectURL(url);},1000);return true;
}
function itemsDeleteReviewChoose(shown,remove){
  var rec=itemsDeleteReviewShown(shown),owner=itemsWriteOwner();if(!rec||!owner)return Promise.resolve(false);
  if(!scoutWriteAllowed())return Promise.resolve(false);
  if(!remove){holdConflictWrite(holdList().filter(function(x){return x.k!==rec.k;}));return Promise.resolve(true);}
  var id=rec.itemKey.slice(ITEMP.length),job=itemsWriteJob([],owner,{deletedIds:[id]});job.reviewContext=shown.reviewContext;
  job.ready=job.ready.then(function(){
    if(!itemsDeleteReviewShown(shown)||!itemsWriteCurrent(owner))throw syncIssue('sync_workspace_changed','items_delete_review','삭제 확인 중 계정이나 팀이 바뀌었습니다');
    if(job.expected[id]!==rec.current){
      holdConflictWrite(holdList().map(function(x){return x.k===rec.k?Object.assign({},x,{current:job.expected[id]}):x;}));
      throw syncIssue('sync_local_changed','items_delete_review','선수 원문이 다시 바뀌었습니다. 자료 확인을 다시 열어 주세요.');
    }
  });
  job.ready.catch(function(){});itemsWriteDrain().catch(function(){});
  return itemsWriteEnqueue(job).then(function(result){return !!result&&!result.held&&!result.skipped;});
}
/* A stale delete is a review, not a global upload barrier. Persist both the
   request-time original and the changed row before releasing its failed job. */
function itemsWriteReview(job){
  return Promise.all(job.deletedIds.map(function(id){return window.storage.get(ITEMP+id).then(function(r){return {id:id,raw:r&&r.value!=null?r.value:null};});})).then(function(rows){
    if(!itemsWriteCurrent(job.owner)||(job.patch&&itemsPatchPermission()!==job.permission))throw syncIssue('sync_workspace_changed','items_delete_review','선수 삭제 확인 중 계정이나 팀이 바뀌었습니다');
    var reviews=holdList(),tomb=JSON.stringify({_del:job.at});
    rows.forEach(function(row){
      if(row.raw===tomb)return;
      var k='@item-delete:'+row.id,old=reviews.find(function(x){return x.k===k;});
      if(old&&old.at>job.at)return;
      reviews=reviews.filter(function(x){return x.k!==k;});
      reviews.push({kind:'item-delete',k:k,itemKey:ITEMP+row.id,uid:job.owner.uid,wid:job.owner.wid,at:old?old.at:job.at,expected:old?old.expected:job.expected[row.id],current:row.raw,tomb:old?old.tomb:tomb});
    });
    holdConflictWrite(reviews);return {held:true,review:rows.length,gone:0};
  });
}
function itemsDeleteComplete(job){
  if(!job.deletedIds||!job.deletedIds.length)return;
  var ids=job.deletedIds.slice(),reviews=itemsDeleteReviews(),done=reviews.filter(function(x){return ids.indexOf(x.itemKey.slice(ITEMP.length))>=0&&x.at<=job.at;});
  if(done.length)holdConflictWrite(holdList().filter(function(x){return !done.some(function(r){return r.k===x.k&&r.at===x.at&&r.current===x.current&&r.expected===x.expected&&r.tomb===x.tomb;});}));
  _itemsExplicitFailures.forEach(function(old){if(old!==job&&old.at<=job.at&&itemsWriteCurrent(old.owner))old.deletedIds=old.deletedIds.filter(function(id){return ids.indexOf(id)<0;});});
  _itemsExplicitFailures=_itemsExplicitFailures.filter(function(old){return old.deletedIds.length>0;});
}
/* A newer confirmed edit supersedes only the same IDs in older failed patches.
   Distinct edits retain their own exact preimages, including after partial I/O. */
function itemsPatchComplete(job){
  var ids=(job.patch?job.changedIds:[]).concat(job.deletedIds||[],job.reviewedDeletes||[]);
  if(!ids.length)return;
  _itemsPatchFailures.forEach(function(old){
    if(old===job||old.sequence>=job.sequence||!itemsWriteCurrent(old.owner))return;
    old.changedIds=old.changedIds.filter(function(id){return ids.indexOf(id)<0;});
    old.deletedIds=old.deletedIds.filter(function(id){return ids.indexOf(id)<0;});
  });
  _itemsPatchFailures=_itemsPatchFailures.filter(function(old){return old.changedIds.length+old.deletedIds.length>0;});
}
function itemsObserveServer(srv){
  var owner=itemsWriteOwner(),versions={};if(!owner||!itemsWriteCurrent(owner))return;
  Object.keys(srv||{}).forEach(function(k){if(k.indexOf(ITEMP)===0&&srv[k]&&Number.isFinite(srv[k].cupd))versions[k]=srv[k].cupd;});
  var changed=!_itemsObserved||!itemsWriteCurrent(_itemsObserved.owner)||JSON.stringify(_itemsObserved.versions)!==JSON.stringify(versions);
  _itemsObserved={owner:owner,versions:versions};return changed;
}
function itemsDeletedLive(k,raw){
  try{var p=JSON.parse(raw),deleted=JSON.parse(localStorage.getItem('cs_player_del_v1')||'{}');return !!(p&&!p._del&&deleted&&deleted[k.slice(ITEMP.length)]);}catch(_){return false;}
}
/* 2.954 — 서버 행이 이미 «지움»(_del)인가. 지운 선수의 기기 사본(live)이 남은 채로 서버만 지움으로 바뀌면
   예전엔 «충돌 검토»로 보냈는데, 기기 사본이 확인된 옛 판(바뀐 것 없음)이라 그 검토 기록은 회차마다 «이미 확인됨»으로
   지워지고 다시 생겨 «N일째 저장 대기»로 맴돌았다(코치 점검 10/7 — 방성환, 9/28 지움). 지움끼리는 다툴 것이 없다 —
   기기 사본이 확인된 판 그대로일 때만(안 올린 변경이 없을 때만) 서버의 지움을 받는다 — 바뀐 사본은 예전처럼 검토로 보관한다(roster-projection-safety). */
function itemsServerDeleted(row){ try{var r=JSON.parse(row&&row.v);return !!(r&&typeof r==='object'&&!Array.isArray(r)&&r._del);}catch(_){return false;} }
function itemsCreateAllowed(k,raw){
  var p,doc,deleted,id=k.slice(ITEMP.length);
  try{p=JSON.parse(raw);if(p&&p._del)return true;
    doc=JSON.parse(localStorage.getItem('scout_tool_v1')||'null');deleted=JSON.parse(localStorage.getItem('cs_player_del_v1')||'{}');
  }catch(_){return false;}
  /* Old local sq remnants are not an explicit roster addition. Only a player
     already in the current document may create a previously absent server row. */
  return !!p&&String(p.id||'')===id&&!(deleted&&deleted[id])&&!!doc&&Array.isArray(doc.players)&&doc.players.some(function(x){return x&&String(x.id||'')===id&&x.type!=='target';});
}
function itemsWriteOwner(){
  var ss=getSess(),own=cacheOwner();
  if(!ss||!own||!dataUnlocked()||String(own.uid)!==String(ss.uid)||String(own.wid)!==String(activeWs()))return null;
  return {uid:String(ss.uid),wid:String(activeWs()),seal:localStorage.getItem(OWNERKEY),epoch:workspaceSwitchEpochRaw(),signout:signOutEpoch};
}
function itemsWriteCurrent(owner){
  if(!owner)return false;
  var now=itemsWriteOwner();
  return !!now&&now.uid===owner.uid&&now.wid===owner.wid&&now.seal===owner.seal&&now.epoch===owner.epoch&&now.signout===owner.signout&&!workspaceSwitchGuardRead();
}
function itemsWriteSnapshot(players){
  if(!Array.isArray(players))throw syncIssue('sync_storage','items_write_input','선수 명단 형식을 확인할 수 없습니다');
  return JSON.parse(JSON.stringify(players));
}
function itemsPatchPermission(){
  try{var p=window.PSPerms,w=activeWsObj();if(!window.storage||window.storage.conditionalGuardVersion!==1||!p||typeof p.canEdit!=='function'||!p.canEdit('team')||!w)return null;
    return JSON.stringify([permsRaw(),String(w.role||''),p.role?p.role():'']);
  }catch(_){return null;}
}
function itemsWriteJob(players,owner,options){
  if(!owner)throw syncIssue('sync_workspace_changed','items_write_owner','선수 명단의 계정과 팀을 확인할 수 없습니다');
  var job={players:itemsWriteSnapshot(players),owner:owner,at:Date.now(),sequence:++_itemsJobSequence,written:[],predecessors:_itemsActiveJobs.slice(),expected:{},strict:!!(options&&Object.prototype.hasOwnProperty.call(options,'expectedRows')),patch:!!(options&&Object.prototype.hasOwnProperty.call(options,'changedIds')),changedIds:[]};
  job.deletedIds=[];
  if(options&&options.deletedIds!=null){
    if(!Array.isArray(options.deletedIds))throw syncIssue('sync_storage','items_delete_ids','삭제할 선수 ID를 확인할 수 없습니다');
    options.deletedIds.forEach(function(id){if(typeof id!=='string'||!id||job.deletedIds.indexOf(id)>=0||job.players.some(function(p){return p&&String(p.id)===id;}))throw syncIssue('sync_storage','items_delete_ids','삭제할 선수와 남길 명단이 다릅니다');job.deletedIds.push(id);});
  }
  if(job.patch){
    job.permission=itemsPatchPermission();
    if(job.permission===null)throw syncIssue('sync_workspace_changed','items_patch_permission','선수 명단을 저장할 권한을 확인할 수 없습니다');
    /* A prior patch may have committed this row before another row or its
       index failed. Its proven CAS transitions remain valid predecessors. */
    _itemsPatchFailures.forEach(function(old){if(job.predecessors.indexOf(old)<0)job.predecessors.push(old);});
    if(options.exactBase===true){job.exactBase=true;job.predecessors=[];}
    if(job.strict||!Array.isArray(options.changedIds)||!Array.isArray(options.basePlayers))throw syncIssue('sync_storage','items_patch_ids','변경한 선수와 편집 기준을 확인할 수 없습니다');
    function patchId(id){return typeof id==='string'&&id.trim()===id&&!!id&&['__proto__','constructor','prototype'].indexOf(id)<0;}
    if(job.deletedIds.some(function(id){return !patchId(id);}))throw syncIssue('sync_storage','items_patch_ids','삭제할 선수 ID를 확인할 수 없습니다');
    options.changedIds.forEach(function(id){
      var matches=job.players.filter(function(p){return p&&String(p.id)===id;});
      if(!patchId(id)||job.changedIds.indexOf(id)>=0||job.deletedIds.indexOf(id)>=0||matches.length!==1||!String(matches[0].name||'').trim()||matches[0].type==='target'||matches[0]._del)throw syncIssue('sync_storage','items_patch_ids','변경한 선수와 저장할 명단이 다릅니다');
      job.changedIds.push(id);
    });
    var bases=Object.create(null);
    itemsWriteSnapshot(options.basePlayers).forEach(function(p){
      if(!p||!patchId(p.id)||Object.prototype.hasOwnProperty.call(bases,p.id))throw syncIssue('sync_storage','items_patch_base','선수 편집 기준의 ID를 확인할 수 없습니다');
      bases[p.id]=itemVal(p);
    });
    job.changedIds.concat(job.deletedIds).forEach(function(id){job.expected[id]=Object.prototype.hasOwnProperty.call(bases,id)?bases[id]:null;});
    job.history=Object.create(null);
    if(options.baseHistory!=null){
      if(!Array.isArray(options.baseHistory))throw syncIssue('sync_storage','items_patch_history','보관한 선수 변경 이력을 확인할 수 없습니다');
      options.baseHistory.forEach(function(row){
        if(!row||!patchId(row.id)||!Object.prototype.hasOwnProperty.call(job.expected,row.id)||Object.prototype.hasOwnProperty.call(job.history,row.id)||!Array.isArray(row.players))throw syncIssue('sync_storage','items_patch_history','보관한 선수 변경 이력의 ID가 다릅니다');
        job.history[row.id]=itemsWriteSnapshot(row.players).map(function(p){
          if(!p||Array.isArray(p)||p.id!==row.id||p._del||p.type==='target')throw syncIssue('sync_storage','items_patch_history','보관한 선수 변경 이력의 원문이 다릅니다');
          return itemVal(p);
        });
      });
    }
  }
  job.pendingIntent=options&&options.intent?JSON.parse(JSON.stringify(options.intent)):null;
  job.explicit=job.deletedIds.length>0;
  var ids=Object.create(null),seen={},idx=itemsIdx();
  if(job.patch)job.changedIds.forEach(function(id){ids[id]=1;});
  else{job.players.forEach(function(p){if(p&&p.id&&String(p.name||'').trim()&&p.type!=='target'){var id=String(p.id);seen[id]=1;if(idx[id]!==hash(itemVal(p)))ids[id]=1;}});
    Object.keys(idx).forEach(function(id){if(!seen[id])ids[id]=1;});}
  /* A deletion retry must never replay its old whole-roster snapshot over a
     later edit or a second confirmed deletion. Its only writes are these IDs. */
  if(job.deletedIds.length&&!job.patch)ids=Object.create(null);
  job.deletedIds.forEach(function(id){ids[id]=1;});
  if(job.patch){
    /* Never replace the original edit baseline with a fresh read. */
    job.ready=Promise.resolve();
  }else if(job.strict){
    if(!Array.isArray(options.expectedRows))throw syncIssue('sync_storage','items_write_snapshot','선수 복구 기준을 확인할 수 없습니다');
    options.expectedRows.forEach(function(row){var id=String(row&&row.id||'');if(!id||!row||typeof row.raw!=='string'||Object.prototype.hasOwnProperty.call(job.expected,id))throw syncIssue('sync_storage','items_write_snapshot','선수 복구 기준 형식이 다릅니다');job.expected[id]=row.raw;});
    Object.keys(ids).forEach(function(id){if(!Object.prototype.hasOwnProperty.call(job.expected,id))job.expected[id]=null;});
    job.ready=Promise.resolve();
  }else{
    /* Full snapshots keep the exact pre-debounce baseline across retries. */
    job.ready=Promise.all(Object.keys(ids).map(function(id){
      if(!window.storage||!window.storage.get)return Promise.reject(syncIssue('sync_storage','items_write_snapshot','선수 저장 기준을 읽을 수 없습니다'));
      return window.storage.get(ITEMP+id).then(function(r){if(!itemsWriteCurrent(owner))throw syncIssue('sync_workspace_changed','items_write_snapshot','선수 저장 기준을 읽는 동안 계정이나 팀이 바뀌었습니다');job.expected[id]=r&&r.value!=null?r.value:null;});
    }));
  }
  job.ready.catch(function(){});_itemsActiveJobs.push(job);return job;
}
function itemsWritePreimage(job,id,raw){
  var known=Object.prototype.hasOwnProperty.call(job.expected,id),value=known?job.expected[id]:null,allowed=known?[value]:[];
  /* Durable history survives a reload. */
  if(job.patch&&job.history&&job.history[id])allowed=allowed.concat(job.history[id]);
  var earlier=job.strict?[]:job.predecessors.filter(function(p){return p.owner&&job.owner&&p.owner.seal===job.owner.seal&&p.owner.epoch===job.owner.epoch;});
  earlier.concat([job]).forEach(function(p){(p.written||[]).forEach(function(w){if(w.id!==id)return;
    if(!known&&!allowed.length){allowed.push(w.before);known=true;}
    if(allowed.indexOf(w.before)>=0&&allowed.indexOf(w.after)<0)allowed.push(w.after);
  });});
  return allowed.indexOf(raw)>=0;
}
function itemsWriteCheckSnapshot(job){
  if(!job.strict)return Promise.resolve(true);
  if(!window.storage.keys)return Promise.reject(syncIssue('sync_storage','items_write_snapshot','선수 행 목록을 확인할 수 없습니다'));
  var expected=Object.assign({},job.expected);job.written.forEach(function(w){expected[w.id]=w.after;});
  return window.storage.keys().then(function(keys){
    if(!itemsWriteCurrent(job.owner))throw syncIssue('sync_workspace_changed','items_write_snapshot','선수 복구 확인 중 팀이 바뀌었습니다');
    var actual=keys.filter(function(k){return k.indexOf(ITEMP)===0;}).map(function(k){return k.slice(ITEMP.length);}).sort();
    var wanted=Object.keys(expected).filter(function(id){return expected[id]!=null;}).sort();
    if(JSON.stringify(actual)!==JSON.stringify(wanted))throw syncIssue('sync_local_changed','items_write_snapshot','선수 행 목록이 바뀌었습니다. 복구를 다시 확인해 주세요.');
    return Promise.all(Object.keys(expected).map(function(id){return window.storage.get(ITEMP+id).then(function(r){if((r&&r.value!=null?r.value:null)!==expected[id])throw syncIssue('sync_local_changed','items_write_snapshot','선수 정보가 바뀌었습니다. 복구를 다시 확인해 주세요.');});}));
  });
}
function itemsWriteEnqueue(job){
  _itemsWritingN++;
  function finished(){_itemsWritingN--;_itemsActiveJobs=_itemsActiveJobs.filter(function(x){return x!==job;});}
  var run=_itemsWriteTail.catch(function(){}).then(function(){return job.ready;}).then(function(){return job.rows?itemsWriteRowsNow(job):itemsWriteNow(job.players,job.owner,job);}).catch(function(e){
    if(job.deletedIds&&job.deletedIds.length&&e.psCode==='sync_local_changed'&&itemsWriteCurrent(job.owner)&&(!job.patch||e.psItemDeleted))return itemsWriteReview(job).then(function(value){
      if(!job.patch)return value;
      /* Durable review owns these deletion requests now. It must not hide a
         failed live edit in the same patch or block unrelated later edits. */
      job.reviewedDeletes=(job.reviewedDeletes||[]).concat(job.deletedIds);job.deletedIds=[];
      return itemsWriteNow(job.players,job.owner,job);
    });
    throw e;
  }).then(function(value){
    if(value&&value.skipped==='server')throw syncIssue('sync_confirm_missing','items_write_server','선수별 서버 저장 준비를 확인하지 못했습니다. 연결이 돌아오면 다시 확인합니다.');
    if(job.patch&&(!value||value.skipped))throw syncIssue('sync_confirm_missing','items_patch_unconfirmed','변경한 선수의 저장을 확인하지 못했습니다');
    if(job.patch&&value&&value.held)throw syncIssue('sync_storage','items_patch_unconfirmed','변경한 선수의 저장 확인이 남아 있습니다');
    if(value&&job.reviewedDeletes&&job.reviewedDeletes.length)value.reviewedDeletes=job.reviewedDeletes.slice();
    if(value&&!value.held&&!value.skipped&&!value.reviewResolved){itemsDeleteComplete(job);itemsPatchComplete(job);}return value;
  }).then(function(value){finished();return value;},function(e){if(e&&e.psStage==='items_write_stale_job')e.psItemsJob=job;finished();throw e;});
  _itemsWriteTail=run.then(function(value){if(!job.patch||_itemsFailedJob===job)_itemsFailedJob=null;_itemsExplicitFailures=_itemsExplicitFailures.filter(function(x){return x!==job;});_itemsPatchFailures=_itemsPatchFailures.filter(function(x){return x!==job;});return value;},function(e){
    if(itemsWriteRetryable(job)){
      if(job.patch){if(_itemsPatchFailures.indexOf(job)<0)_itemsPatchFailures.push(job);}
      else if(job.deletedIds&&job.deletedIds.length){if(_itemsExplicitFailures.indexOf(job)<0)_itemsExplicitFailures.push(job);}
      else _itemsFailedJob=job;
    }
    syncDiagnostic('items-write',e);
  });
  return run;
}
function itemsWriteDrain(){
  clearTimeout(_itemsT);_itemsT=null;
  var job=_itemsPending,waiters=_itemsWaiters;_itemsPending=null;_itemsWaiters=[];
  if(!job)return _itemsWriteTail;
  var run=itemsWriteEnqueue(job);
  run.then(function(value){waiters.forEach(function(w){w.resolve(value);});},function(e){waiters.forEach(function(w){w.reject(e);});});
  return run;
}
/* 입력은 모아서 쓰되 요청 시점의 계정·팀과 자료를 고정한다. 지연 중 팀이 바뀌면
   예전 명단을 새 팀의 sq: 행으로 저장하지 않고, 실패한 행의 색인도 전진하지 않는다. */
function itemsWrite(players,options){
  if(!ITEMS_ACTIVE)return Promise.resolve({skipped:'disabled'});
  var owner=itemsWriteOwner();if(!owner)return Promise.resolve({skipped:'owner'});
  var job;try{job=itemsWriteJob(players,owner,options);}catch(e){syncDiagnostic('items-write',e);return Promise.resolve(null);}
  /* Never debounce explicit edits or deletions. */
  if(job.patch||job.deletedIds.length){itemsWriteDrain().catch(function(){});return itemsWriteEnqueue(job).catch(function(e){syncDiagnostic('items-write',e);return null;});}
  if(_itemsPending&&(_itemsPending.owner.seal!==owner.seal||_itemsPending.owner.epoch!==owner.epoch))itemsWriteDrain().catch(function(){});
  if(_itemsPending){var replaced=_itemsPending;_itemsActiveJobs=_itemsActiveJobs.filter(function(x){return x!==replaced;});job.predecessors=job.predecessors.filter(function(x){return x!==replaced;});}
  _itemsPending=job;
  var result=new Promise(function(resolve,reject){_itemsWaiters.push({resolve:resolve,reject:reject});});
  if(!_itemsT)_itemsT=setTimeout(function(){itemsWriteDrain().catch(function(){});},1200);
  /* 기존 자동 저장 호출부와 호환. 엄격한 완료가 필요한 복구는 writeReady를 사용한다. */
  return result.catch(function(e){syncDiagnostic('items-write',e);return null;});
}
function itemsWriteReady(players,options){
  var job;try{job=itemsWriteJob(players,itemsWriteOwner(),options);}catch(e){return Promise.reject(e);}
  if(!job.owner)return Promise.reject(syncIssue('sync_workspace_changed','items_write_owner','선수 명단의 계정과 팀을 확인할 수 없습니다'));
  itemsWriteDrain().catch(function(){});
  return itemsWriteEnqueue(job).then(function(result){
    if(!result||result.skipped||result.held)throw syncIssue('sync_storage','items_write_unconfirmed','선수 명단 저장 확인이 끝나지 않았습니다');
    return result;
  });
}
function itemsWriteFlush(background){
  // Only a never-edited guest has no roster journal (docs/update-delivery-3236.md).
  if(!_itemsJobSequence&&!_itemsPending&&!_itemsWritingN&&!getSess()&&!localStorage.getItem('ps_active_ws')&&!localStorage.getItem('ps_cache_owner_v1'))return Promise.resolve(true);
  if(background===true)return itemsStaleAPI().background(function(){return itemsWriteFlush(1);});
  if(background===undefined&&typeof itemsStaleAPI==='function')return itemsStaleAPI().foreground(function(){return itemsWriteFlush(2);});
  function retry(job){return itemsWriteRetryable(job)&&!(background===1&&itemsStaleAPI().skip(job));}
  var tail=_itemsPending?itemsWriteDrain():_itemsWriteTail;
  return tail.then(function(){
    _itemsExplicitFailures=_itemsExplicitFailures.filter(itemsWriteRetryable);
    return _itemsExplicitFailures.slice().reduce(function(p,job){return p.then(function(){return _itemsExplicitFailures.indexOf(job)>=0&&retry(job)?itemsWriteEnqueue(job):true;});},Promise.resolve());
  }).then(function(){
    _itemsPatchFailures=_itemsPatchFailures.filter(itemsWriteRetryable);
    // One held keystroke must not defer every subsequent edit to the next round.
    return _itemsPatchFailures.slice().reduce(function(p,job){return p.then(function(){
      if(!_itemsPatchFailures.includes(job)||!retry(job))return true;
      function write(){return itemsWriteEnqueue(job);}
      return background===1?itemsStaleAPI().background(write):write();
    });},Promise.resolve());
  }).then(function(){
    var job=_itemsFailedJob;
    if(retry(job))return itemsWriteEnqueue(job);
    if(job&&job.intent&&_itemsFailedJob===job)_itemsFailedJob=null;
    return true;
  });
}
/* Older teams may have a main-document player but no per-player row yet.
   Missing local cache or a truncated roster list cannot prove remote absence.
   Probe only this exact key; the later server INSERT still uses ignore/CAS. */
function itemsWriteConfirmAbsent(job,row,current){
  return Promise.resolve().then(function(){current();return ensureToken();}).then(function(at){
    current();if(!at)throw syncIssue('sync_confirm_missing','items_patch_absence','선수별 저장 기준을 확인할 로그인이 없습니다');
    var url=BASE+'/rest/v1/ps_kv?workspace_id=eq.'+encodeURIComponent(job.owner.wid)+'&k=eq.'+encodeURIComponent(row.k)+'&select=k,v,cupd&limit=2';
    return syncFetch('items_patch_absence',url,{headers:hj(at)});
  }).then(function(r){current();if(!r.ok)throw syncHttpError('items_patch_absence',r.status);return r.json();}).then(function(rows){
    current();if(!Array.isArray(rows))throw syncIssue('sync_confirm_missing','items_patch_absence','선수별 저장 기준 응답을 확인하지 못했습니다');
    return rows.length===0;
  });
}
function itemsWriteNow(players,owner,job){
  if(job&&(job.patch?!job.changedIds.length&&!job.deletedIds.length:job.explicit&&!job.deletedIds.length)){
    if(!itemsWriteCurrent(job.owner)||(job.patch&&itemsPatchPermission()!==job.permission))return Promise.reject(syncIssue('sync_workspace_changed','items_write_owner','선수 저장 중 계정·팀 또는 권한이 바뀌었습니다'));
    return Promise.resolve({superseded:true});
  }
  if(!ITEMS_ACTIVE)return Promise.resolve({skipped:'disabled'});
  if(!window.storage||!window.storage.get||!window.storage.replaceIfValue)return Promise.reject(syncIssue('sync_storage','items_write_storage','안전한 선수 저장소를 사용할 수 없습니다'));
  if(!Array.isArray(players))return Promise.reject(syncIssue('sync_storage','items_write_input','선수 명단 형식 오류'));
  if(localStorage.getItem('ps_items_write')==='0')return Promise.resolve({skipped:'disabled'});
  owner=owner||itemsWriteOwner();
  if(!job){try{job=itemsWriteJob(players,owner);}catch(e){return Promise.reject(e);}return itemsWriteEnqueue(job);}
  function requireOwner(){if(!itemsWriteCurrent(owner)||(job.patch&&itemsPatchPermission()!==job.permission)||(job.reviewContext&&(!histRosterCurrent(job.reviewContext)||!scoutWriteAllowed())))throw syncIssue('sync_workspace_changed','items_write_owner','선수 저장 중 계정·팀 또는 권한이 바뀌었습니다');}
  function rowChanged(stage,message,row){var e=syncIssue('sync_local_changed',stage,message);e.psItemId=row.k.slice(ITEMP.length);e.psItemDeleted=!!row.explicit;return e;}
  return Promise.resolve().then(function(){requireOwner();return typeof itemsStaleAPI==='function'?itemsStaleAPI().before(job):null;}).then(function(retired){return retired?{reviewResolved:true,superseded:true}:itemsServerCheck();}).then(function(ready){
    requireOwner();if(ready&&ready.reviewResolved)return ready;if(!ready)return {skipped:'server'};
    var stale=job.patch&&job.pendingIntent&&typeof itemsStaleAPI==='function'&&itemsStaleAPI();
    var idx=itemsIdx(),now=job.at,seen={},next={},rows=[],wrote=0,review=itemsReviewKeys(),reviewHeld={},deleted={},explicit=!!(job.deletedIds&&job.deletedIds.length),changed=Object.create(null);
    if(explicit||job.patch)next=Object.assign({},idx);
    job.changedIds.forEach(function(id){changed[id]=1;});
    (job.deletedIds||[]).forEach(function(id){deleted[id]=1;});
    players.forEach(function(p){
      if(!p||!p.id||!String(p.name||'').trim()||p.type==='target')return;
      var id=String(p.id),v=itemVal(p);if(v==null)return;
      if(seen[id])throw syncIssue('sync_storage','items_write_duplicate','선수 식별자가 중복되어 저장을 멈췄습니다');
      seen[id]=1;
      if(job.patch?!changed[id]:explicit)return;
      /* A whole-roster projection is not a decision about an unresolved row.
         Keep its exact local review original and its previous index entry. */
      if(review[ITEMP+id]){reviewHeld[id]=1;if(Object.prototype.hasOwnProperty.call(idx,id))next[id]=idx[id];return;}
      next[id]=hash(v);
      if(job.patch||idx[id]!==next[id]){rows.push({k:ITEMP+id,v:v});wrote++;}
    });
    if(!explicit&&!job.patch)Object.keys(idx).forEach(function(id){if(review[ITEMP+id]){next[id]=idx[id];reviewHeld[id]=1;}});
    var gone=(explicit||job.patch)?[]:Object.keys(idx).filter(function(id){return !seen[id]&&!review[ITEMP+id];}),held=!!(gone.length&&bigDrop(Object.keys(idx).filter(function(id){return !review[ITEMP+id];}).length,Object.keys(seen).filter(function(id){return !review[ITEMP+id];}).length));
    if(held){
      var hold={at:now,ids:gone.slice(),before:Object.keys(idx).length,after:Object.keys(seen).length,uid:owner.uid,wid:owner.wid,hashes:{}};
      gone.forEach(function(id){hold.hashes[id]=hash(job.expected[id]);});
      localStorage.setItem(ITEMS_HOLD,JSON.stringify(hold));
      gone.forEach(function(id){next[id]=idx[id];});
    }else gone.forEach(function(id){rows.push({k:ITEMP+id,v:JSON.stringify({_del:now})});});
    Object.keys(deleted).forEach(function(id){delete next[id];rows.push({k:ITEMP+id,v:JSON.stringify({_del:now}),explicit:true});});
    return itemsWriteCheckSnapshot(job).then(function(){return Promise.all(rows.map(function(row){return window.storage.get(row.k).then(function(before){
      requireOwner();var raw=before&&before.value!=null?before.value:null,id=row.k.slice(ITEMP.length);
      if(raw!==row.v&&!itemsWritePreimage(job,id,raw)){
        if(job.patch&&raw===null&&typeof job.expected[id]==='string')return itemsWriteConfirmAbsent(job,row,requireOwner).then(function(absent){
          requireOwner();if(!absent)throw rowChanged('items_write_stale_job','선수별 서버 원문이 있어 최신 명단 확인이 필요합니다.',row);
          job.expected[id]=null;row.expected=null;
        });
        var merged=stale&&stale.reconcile&&!itemsDeletedLive(row.k,raw)&&stale.reconcile(job,id,row.v,raw,function(){
          var m=meta(),k=row.k,c=_itemsObserved;
          return c&&itemsWriteCurrent(c.owner)&&Number.isFinite(c.versions[k])&&m.c[k]===c.versions[k]&&m.h[k]===hash(raw);
        });
        if(merged){row.authored=row.v;row.v=merged;next[id]=hash(merged);}
        else throw rowChanged('items_write_stale_job','입력 뒤 선수 정보가 바뀌었습니다. 최신 명단과 내 입력을 확인해 주세요.',row);
      }
      row.expected=raw;
    });}));}).then(function(){
    /* CAS only the exact preflight row, then verify the result. */
    return rows.reduce(function(chain,row){return chain.then(function(){
      requireOwner();return Promise.resolve().then(function(){
        if(!row.explicit&&itemsReviewKeys()[row.k]){var id=row.k.slice(ITEMP.length);reviewHeld[id]=1;if(Object.prototype.hasOwnProperty.call(idx,id))next[id]=idx[id];else delete next[id];row.review=true;return;}
        if(row.expected===row.v)return;
        return window.storage.replaceIfValue(row.k,row.expected,row.v,job.patch?requireOwner:undefined).then(function(ok){
          if(!ok)throw rowChanged('items_write_cas','선수 정보에 더 새로운 변경이 있습니다',row);
          job.written.push({id:row.k.slice(ITEMP.length),before:row.expected,after:row.v});
          if(!itemsWriteCurrent(owner))return window.storage.replaceIfValue(row.k,row.v,null).then(function(){requireOwner();});
        });
      }).then(function(){
        if(row.review)return;
        requireOwner();return window.storage.get(row.k).then(function(check){
          requireOwner();if(!check||check.value!==row.v)throw syncIssue('sync_storage','items_write_verify','선수 저장 내용을 확인하지 못했습니다');
          if(stale&&stale.rememberJoin)stale.rememberJoin(job,row.k.slice(ITEMP.length),row.authored,row.v);
        });
      });
    });},Promise.resolve()).then(function(){return itemsWriteCheckSnapshot(job);}).then(function(){
      requireOwner();
      if(job.patch){
        /* Preserve unrelated index edits from other tabs. */
        var latest=Object.assign({},itemsIdx());
        job.changedIds.forEach(function(id){if(!reviewHeld[id]&&Object.prototype.hasOwnProperty.call(next,id))latest[id]=next[id];});
        job.deletedIds.forEach(function(id){delete latest[id];});next=latest;
      }
      var key=itemsIdxKey(),raw=JSON.stringify(next);
      localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)throw syncIssue('sync_storage','items_write_index','선수 저장 색인을 확인하지 못했습니다');
      return {wrote:wrote,gone:gone.length+Object.keys(deleted).length,held:held||Object.keys(reviewHeld).length>0,review:Object.keys(reviewHeld).length,n:Object.keys(seen).length};
    });
    });
  });
}
/* "정말 지운 게 맞습니다" — 보류해 둔 삭제를 실행한다 */
function itemsDeleteIntent(){
  var owner=itemsWriteOwner(),raw=localStorage.getItem(ITEMS_HOLD),hold=raw&&JSON.parse(raw);
  if(!owner||!itemsWriteCurrent(owner)||!hold||!Array.isArray(hold.ids)||!hold.ids.length)return null;
  if((hold.uid&&hold.uid!==owner.uid)||(hold.wid&&hold.wid!==owner.wid))return null;
  return {owner:owner,raw:raw,hold:hold};
}
function itemsDeleteCurrent(intent){
  return !!intent&&itemsWriteCurrent(intent.owner)&&localStorage.getItem(ITEMS_HOLD)===intent.raw;
}
function itemsDeleteCancel(intent){
  if(!itemsDeleteCurrent(intent))return false;
  localStorage.removeItem(ITEMS_HOLD);
  if(localStorage.getItem(ITEMS_HOLD)!==null)throw syncIssue('sync_storage','items_delete_cancel','추가 삭제를 멈추지 못했습니다');
  /* Cancel only this approval's retry. Existing tombstones and ordinary queued
     writes remain intact; an in-flight canceled job cannot register a retry. */
  var failed=_itemsFailedJob;
  if(failed&&failed.intent&&failed.intent.raw===intent.raw&&itemsWriteCurrent(failed.owner))_itemsFailedJob=null;
  return true;
}
/* Approval uses the same tracked write tail as ordinary roster saves. The
   captured hold and row preimages survive retries; no retry adopts newer rows. */
function itemsApproveDel(intent){
  try{
    intent=intent||itemsDeleteIntent();
    if(!itemsDeleteCurrent(intent))throw syncIssue('sync_workspace_changed','items_delete_owner','삭제를 확인하는 동안 계정·팀 또는 명단이 바뀌었습니다');
    if(!window.storage||!window.storage.get||!window.storage.replaceIfValue)throw syncIssue('sync_storage','items_delete_storage','안전한 선수 저장소를 사용할 수 없습니다');
    if(_itemsFailedJob&&_itemsFailedJob.intent&&_itemsFailedJob.intent.raw===intent.raw&&itemsWriteCurrent(_itemsFailedJob.owner))
      return itemsWriteEnqueue(_itemsFailedJob).then(function(result){if(itemsWriteCurrent(intent.owner))try{syncNow('items-del');}catch(_){}return result.gone;});
    /* The persisted hold timestamp identifies this approval's tombstones even
       after a reload loses the in-memory retry job. Never adopt other deletions. */
    var ids=intent.hold.ids.map(String),seen={},now=+intent.hold.at;
    if(!isFinite(now)||now<=0)throw syncIssue('sync_storage','items_delete_stamp','삭제 보류 시점을 확인하지 못했습니다. 최신 명단을 확인해 주세요.');
    var tomb=JSON.stringify({_del:now});
    var job={owner:intent.owner,at:now,sequence:++_itemsJobSequence,rows:[],written:[],intent:intent,ready:null};
    ids.forEach(function(id){if(!id||seen[id])throw syncIssue('sync_storage','items_delete_ids','삭제할 선수 목록을 확인하지 못했습니다');seen[id]=1;});
    job.ready=Promise.all(ids.map(function(id){return window.storage.get(ITEMP+id).then(function(r){
      if(!itemsDeleteCurrent(intent))throw syncIssue('sync_workspace_changed','items_delete_owner','삭제를 확인하는 동안 계정·팀 또는 명단이 바뀌었습니다');
      var raw=r&&r.value!=null?r.value:null,hashes=intent.hold.hashes;
      if(raw!==tomb&&hashes&&Object.prototype.hasOwnProperty.call(hashes,id)&&hash(raw)!==hashes[id])throw syncIssue('sync_local_changed','items_delete_stale','삭제 보류 뒤 선수 정보가 바뀌었습니다. 최신 명단을 확인해 주세요.');
      job.rows.push({k:ITEMP+id,expected:raw,v:tomb});
    });}));
    job.ready.catch(function(){});_itemsActiveJobs.push(job);itemsWriteDrain().catch(function(){});
    return itemsWriteEnqueue(job).then(function(result){
      if(!result||result.skipped)throw syncIssue('sync_confirm_missing','items_delete_unconfirmed','선수 삭제를 저장하지 못했습니다');
      if(itemsWriteCurrent(intent.owner))try{syncNow('items-del');}catch(_){}
      return result.gone;
    });
  }catch(e){return Promise.reject(e);}
}
function itemsWriteRowsNow(job){
  function current(){return itemsDeleteCurrent(job.intent);}
  function requireCurrent(){if(!current())throw syncIssue('sync_workspace_changed','items_delete_owner','선수 삭제 중 계정·팀 또는 명단이 바뀌었습니다');}
  return Promise.resolve().then(function(){requireCurrent();if(!ITEMS_ACTIVE||localStorage.getItem('ps_items_write')==='0')throw syncIssue('sync_confirm_missing','items_delete_disabled','선수별 저장이 준비되지 않았습니다');return itemsServerCheck();}).then(function(ready){
    requireCurrent();if(!ready)return {skipped:'server'};
    return job.rows.reduce(function(chain,row){return chain.then(function(){
      requireCurrent();var wrote=job.written.some(function(x){return x.k===row.k;});
      return window.storage.replaceIfValue(row.k,wrote?row.v:row.expected,row.v).then(function(ok){
        if(!ok)throw syncIssue('sync_local_changed','items_delete_cas','선수 정보에 더 새로운 변경이 있습니다');
        if(!wrote)job.written.push({k:row.k});
        if(!itemsWriteCurrent(job.owner))return window.storage.replaceIfValue(row.k,row.v,null).then(function(){requireCurrent();});
        requireCurrent();return window.storage.get(row.k).then(function(check){requireCurrent();if(!check||check.value!==row.v)throw syncIssue('sync_storage','items_delete_verify','선수 삭제 저장을 확인하지 못했습니다');});
      });
    });},Promise.resolve());
  }).then(function(result){
    if(result&&result.skipped)return result;
    requireCurrent();var idx=itemsIdx(),key=itemsIdxKey();job.rows.forEach(function(row){delete idx[row.k.slice(ITEMP.length)];});
    var raw=JSON.stringify(idx);localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)throw syncIssue('sync_storage','items_delete_index','선수 삭제 색인을 확인하지 못했습니다');
    requireCurrent();localStorage.removeItem(ITEMS_HOLD);if(localStorage.getItem(ITEMS_HOLD)!==null)throw syncIssue('sync_storage','items_delete_hold','삭제 확인 상태를 저장하지 못했습니다');
    return {gone:job.rows.length};
  });
}
function itemsHoldOpen(){
  var h=itemsHoldList();
  if(!h||!h.ids||!h.ids.length){ try{ psModal({title:'보류된 삭제가 없습니다',hideCancel:true,ok:'확인'}); }catch(_){} return; }
  var intent=null;try{intent=itemsDeleteIntent();}catch(_){}if(!intent)return;
  var bcss='border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit;font:inherit;font-size:12px;padding:6px 10px;border-radius:8px;cursor:pointer';
  var body='<div style="margin-bottom:10px">명단이 <b>'+h.before+'명 → '+h.after+'명</b>으로 줄었습니다. '
    +'빠진 '+h.ids.length+'명의 <b>삭제 확인이 남아 있습니다.</b><br>'
    +'맞게 정리한 것이면 아래에서 확인해 주세요. 저장 도중 멈췄다면 이어서 처리합니다. '
    +'추가 삭제를 멈춰도 이미 저장된 삭제는 되돌리지 않습니다.</div>'
    +'<div style="display:flex;gap:6px;flex-wrap:wrap">'
    +'<button type="button" id="itDelOk" style="'+bcss+'">맞게 지웠습니다</button>'
    +'<button type="button" id="itDelNo" style="'+bcss+'">추가 삭제 안 하기</button></div>';
  var mo=null; try{ mo=psModal({title:'빠진 선수 '+h.ids.length+'명',body:body,hideCancel:true,ok:'닫기'}); }catch(_){}
  var ok=document.getElementById('itDelOk'), no=document.getElementById('itDelNo');
  if(ok)ok.addEventListener('click',function(){ok.disabled=true;itemsApproveDel(intent).then(function(n){
    if(!itemsWriteCurrent(intent.owner))return;
    try{ if(mo&&mo.close)mo.close(true); }catch(_){}
    try{ psModal({title:'삭제를 저장했습니다',body:n+'명의 삭제를 이 기기에 저장했습니다. 팀 반영 여부는 동기화 상태에서 확인하세요.',hideCancel:true,ok:'확인'}); }catch(_){}
  }).catch(function(e){syncDiagnostic('items-delete',e);if(!itemsDeleteCurrent(intent))return;ok.disabled=false;try{chip('삭제 저장을 확인하지 못했어요 — 확인 목록을 남겨 두었습니다');}catch(_){}}); });
  if(no)no.addEventListener('click',function(){
    try{if(!itemsDeleteCancel(intent))return;}catch(e){syncDiagnostic('items-delete-cancel',e);try{chip('추가 삭제를 멈추지 못했어요 — 다시 확인해 주세요');}catch(_){}return;}
    try{ if(mo&&mo.close)mo.close(true); }catch(_){}
    try{ psModal({title:'추가 삭제를 멈췄습니다',body:'이미 저장된 삭제는 되돌리지 않습니다. 명단에 다시 넣으려면 '
      +'<b>앱 설정 › 데이터 › 고급 › 복구 도구</b>에서 지난 선수단을 확인해 주세요.',hideCancel:true,ok:'확인'}); }catch(_){}
  });
}
/* 2.730 — 이 기기 IDB 의 선수 행을 모두 읽는다 → {players, tombs, n, rows}. rows=0 이면 «아직 행이 없다»(이행 전·첫 회차 전) → 화면은 통짜를 쓴다. */
function itemsReadAll(){
  if(!ITEMS_ACTIVE||!window.storage||!window.storage.keys||!window.storage.get)return Promise.resolve(null);
  var owner=itemsWriteOwner();if(!owner||!itemsWriteCurrent(owner))return Promise.resolve(null);
  return Promise.resolve(typeof itemsStaleAPI==='function'?itemsStaleAPI().load():null).then(function(){return window.storage.keys();}).then(function(ks){
    var keys=(ks||[]).filter(isItemKey);
    return Promise.all(keys.map(function(k){ return window.storage.get(k).then(function(r){ return [k,(r&&typeof r.value==='string')?r.value:null]; }).catch(function(){ return [k,null]; }); }));
  }).then(function(pairs){
    if(!itemsWriteCurrent(owner))return null;
    var stale=itemsStaleAPI(),held=stale.mark(itemsReviewKeys()),pending=itemsWriteBusy(held);
    var observed=_itemsObserved&&itemsWriteCurrent(_itemsObserved.owner)?_itemsObserved.versions:{};
    return stale.project(pairs,observed,meta(),{players:[],tombs:Object.create(null),n:0,rows:0,held:held,confirmed:{},pending:pending});
  }).catch(function(e){ syncDiagnostic('items-read',e); return null; });
}
/* Legacy copies have no workspace identity. Keep them intact and offer an
   exact file export in data review; never apply them to the current team. */
var _itemConflicts=[];
function itemsLostSnapshot(){
  var owner=itemsWriteOwner();if(!owner||!itemsWriteCurrent(owner))return null;
  var raw=localStorage.getItem('ps_items_lost_v1'),rows=raw&&JSON.parse(raw);
  return Array.isArray(rows)&&rows.length?{owner:owner,raw:raw,n:rows.length}:null;
}
function itemsLostExport(snapshot){
  if(!snapshot||!itemsWriteCurrent(snapshot.owner)||localStorage.getItem('ps_items_lost_v1')!==snapshot.raw)return false;
  var url=URL.createObjectURL(new Blob([snapshot.raw],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download='process-roster-conflict-copies.json';a.click();setTimeout(function(){URL.revokeObjectURL(url);},1000);return true;
}
/* A roster CAS miss must preserve its unsent local row. Persist an exact review
   of the local/server pair and stop before any cache or metadata replacement. */
function itemsResolveConflicts(at,wid,ownerGuard,roundMeta){
  function ownerCurrent(){try{return typeof ownerGuard!=='function'||!!ownerGuard();}catch(_){return false;}}
  var reqs=_itemConflicts.splice(0); if(!reqs.length)return Promise.resolve();
  if(!at||!wid)return Promise.reject(syncIssue('sync_conflict','items_conflict_args','선수 행 확인을 시작할 수 없습니다'));
  if(!ownerCurrent())return Promise.reject(syncIssue('sync_workspace_changed','items_conflict_guard','선수 행 확인 중 작업 공간이 바뀌었습니다'));
  var ks=reqs.map(function(r){return r.k;});
  return syncFetch('items_conflict',BASE+'/rest/v1/ps_kv?workspace_id=eq.'+encodeURIComponent(wid)+'&'+kvInFilter(ks)+'&select=k,v,cupd',{headers:hj(at)})
    .then(function(r){ if(!r.ok)throw syncHttpError('items_conflict',r.status); return r.json(); })
    .then(function(rows){
      if(!ownerCurrent())throw syncIssue('sync_workspace_changed','items_conflict_pull','선수 행 확인 중 작업 공간이 바뀌었습니다');
      var sv={}; (rows||[]).forEach(function(x){ if(x&&x.k)sv[x.k]=x; });
      var m=roundMeta||meta(),planned=[],conflicts=[];
      return Promise.all(reqs.map(function(req){
        var x=sv[req.k];
        /* CAS-soft가 거부된 행의 서버 원문을 하나라도 확인하지 못하면 이 회차의
           provisional h/c를 저장하면 안 된다. 전체 회차를 실패시켜 fresh meta로 다시 읽는다. */
        if(!x||typeof x.v!=='string')throw syncIssue('sync_conflict','items_conflict_missing','선수 행의 최신 팀 원문을 확인하지 못했습니다');
        if(x.v===req.v){planned.push(x);return;}
        if(!ownerCurrent())throw syncIssue('sync_workspace_changed','items_conflict_apply','선수 행 적용 중 작업 공간이 바뀌었습니다');
        return currentValueForKey(req.k).then(function(raw){
          if(!ownerCurrent())throw syncIssue('sync_workspace_changed','items_conflict_apply','선수 행 확인 중 작업 공간이 바뀌었습니다');
          if(typeof raw!=='string')throw syncIssue('sync_conflict','items_conflict_local_stale','선수 기기 원문을 확인하지 못했습니다');
          holdConflictRecord(req.k,raw,x);conflicts.push(req.k);
        });
      })).then(function(){
        if(!ownerCurrent())throw syncIssue('sync_workspace_changed','items_conflict_commit','선수 행 적용 중 작업 공간이 바뀌었습니다');
        if(conflicts.length)throw syncIssue('sync_conflict','items_conflict_review','선수 정보가 두 기기에서 바뀌었습니다. 자료 확인에서 남길 판본을 골라 주세요.');
        if(planned.length!==reqs.length)throw syncIssue('sync_conflict','items_conflict_unresolved','선수 행 충돌 확인이 끝나지 않았습니다');
        planned.forEach(function(x){m.h[x.k]=hash(x.v);m.c[x.k]=x.cupd;});
        if(!roundMeta)setMeta(m);
      });
    }).catch(function(e){ syncDiagnostic('items-conflict',e); throw e; });
}
function itemsActive(){ try{ return ITEMS_ACTIVE&&localStorage.getItem('ps_items_write')!=='0'; }catch(_){ return ITEMS_ACTIVE; } }
try{ window.PSItems={patchVersion:1,audit:itemsAudit,write:itemsWrite,writeReady:itemsWriteReady,flush:itemsWriteFlush,prefix:ITEMP,
  ready:itemsPushAllowed,check:itemsServerCheck,holdOpen:itemsHoldOpen,readAll:itemsReadAll,active:itemsActive}; }catch(_){}

function matchMirrorWriteExact(v){
  if(typeof v!=='string')throw new Error('경기 원문 형식 오류');
  localStorage.setItem(MATCH_KEY,v);
  if(localStorage.getItem(MATCH_KEY)!==v)throw new Error('경기 거울 확인 실패');
  return true;
}
function kvWrite(k,v,writes,expectedLoc,writeGuard,ownerGuard){
  function additiveFolderMirror(before,mirror,candidate){
    if(k!=='cs_vault_folders_v1')return false;
    try{
      var arrays=[before,mirror,candidate].map(function(raw){return JSON.parse(raw);});
      if(!arrays.every(function(a){return Array.isArray(a)&&a.every(function(name,i){return typeof name==='string'&&!!name.trim()&&name.indexOf('__')!==0;});}))return false;
      // Folder views sort names themselves; serialized insertion order is not an authored order.
      function subset(a,b){return a.every(function(name){return b.indexOf(name)>=0;});}
      return subset(arrays[0],arrays[1])&&subset(arrays[1],arrays[2]);
    }catch(_){return false;}
  }
  /* IDB-only screens do not author old localStorage leftovers; synchronous mirror readers remain excluded. */
  var idbOnlyScreen=(k==='cs_notes_v1'||k==='cs_note_papers_v1'||k==='cs_analysis_workspaces_v1');
  function ownerCurrent(){try{return typeof ownerGuard!=='function'||!!ownerGuard();}catch(_){return false;}}
  function ownerStale(){if(writeGuard)writeGuard.stale=true;return false;}
  function replaceStaleIdbWrite(live){
    var replacement=live!==v?live:null;
    if(window.storage.replaceIfValue)return window.storage.replaceIfValue(k,v,replacement).then(function(){return {stale:true};});
    if(replacement==null&&window.storage.delIfValue)return window.storage.delIfValue(k,v).then(function(){return {stale:true};});
    return Promise.reject(syncIssue('sync_storage','workspace_stale_cleanup','늦은 저장을 안전하게 정리할 수 없습니다'));
  }
  function undoStaleIdbWrite(){
    ownerStale();var live=null;try{live=localStorage.getItem(k);}catch(_){}
    /* 방금 쓴 v가 아직 IDB에 그대로일 때만 새 팀 거울로 교체한다. get 뒤 일반 set을
       쓰면 그 사이 착지한 더 새 값까지 되감을 수 있다. 거울도 v면 소유권이 모호하므로
       exact 삭제해 다음 pull이 정본을 채우게 한다. */
    return replaceStaleIdbWrite(live);
  }
  /* A metadata-only row must not become the literal mirror "undefined". */
  if(typeof v!=='string')return false;
  /* A stale owner cannot write shared storage or the next team's mirror. */
  if(!ownerCurrent())return ownerStale();
  /* Close readiness before either storage copy changes. */
  if(k===MATCH_KEY)matchReadyInvalidate();
  if(k===SCHEDULE_KEY)scheduleReadyInvalidate();
  if(k==='cs_scout_targets_v1')scoutReadyInvalidate();
  /* Read and rescue the original before overwriting IDB. */
  // IDP uses the same localStorage source as currentValueForKey, even with legacy IDB.
  if(idbBacked(k)&&!isIdpPrivateKey(k)&&!isIdpPubKey(k)){
    /* Match/schedule writes retain the selected mirror (or missing-mirror IDB)
       until commit; rescue keeps that selected body rather than a lagging IDB. */
    if((k===SCHEDULE_KEY||k==='cs_team_matches_v1')&&writeGuard){
      var scheduleGuarded=(k===SCHEDULE_KEY),matchPermission=k===MATCH_KEY?JSON.stringify([permsRaw(),(activeWsObj()||{}).role]):null;
      var mirror0=null;try{mirror0=localStorage.getItem(k);}catch(_){}
      if((scheduleGuarded&&scheduleHeld())||(mirror0!=null&&mirror0!==expectedLoc)){writeGuard.stale=true;return false;}
      writes.push(window.storage.get(k).then(function(r){
        if(!ownerCurrent()){ownerStale();return {stale:true};}
        var before=r?r.value:null,mirror=null;try{mirror=localStorage.getItem(k);}catch(_){}
        var current=(mirror!=null?mirror:before);
        if((scheduleGuarded&&scheduleHeld())||current!==expectedLoc){writeGuard.stale=true;return {stale:true};}
        var pinned=scheduleGuarded&&Object.prototype.hasOwnProperty.call(writeGuard,'expectedIdb');
        if(pinned&&before!==writeGuard.expectedIdb){writeGuard.stale=true;return {stale:true};}
        try{rescueStash(k,expectedLoc,v);}catch(_){}
        function repairCurrent(){
          if(!ownerCurrent()||scheduleHeld()||localStorage.getItem(k)!==mirror)
            throw syncIssue('sync_local_changed','schedule_repair_source','일정 사본을 확인하는 동안 새 편집 또는 작업 공간 변경이 생겼습니다');
        }
        var write=pinned
          ? (window.storage.replaceIfValue?window.storage.replaceIfValue(k,writeGuard.expectedIdb,v,repairCurrent).then(function(changed){
              if(!changed)throw syncIssue('sync_local_changed','schedule_repair_idb_changed','일정 사본을 확인하는 동안 새 기기 편집이 생겼습니다');
            }):Promise.reject(syncIssue('sync_storage','schedule_repair_cas','일정 사본을 안전하게 비교 저장할 수 없습니다')))
          : window.storage.set(k,v);
        return write.then(function(){
          if(!ownerCurrent()){
            /* 검사와 IDB transaction 사이에 전환됐으면 방금 쓴 이전 팀 원문을 회수한다. */
            return undoStaleIdbWrite();
          }
          var afterMirror=null;try{afterMirror=localStorage.getItem(k);}catch(_){}
          if(!ownerCurrent()||(scheduleGuarded&&scheduleHeld())||(afterMirror!=null&&afterMirror!==expectedLoc&&afterMirror!==v)){
            writeGuard.stale=true;
            /* 검사 뒤 새 편집이 들어왔다면 방금 쓴 IDB도 새 거울로 돌려놓는다. */
            return replaceStaleIdbWrite(afterMirror);
          }
          if(k===MATCH_KEY){
            try{matchMirrorWriteExact(v);}catch(e){
              syncDiagnostic('match-mirror-write',e);
              /* A quota must not strand this pull's NEW IDB beside the OLD
                 mirror. Roll back only our exact write, never a newer edit. */
              if(!e||!(e.name==='QuotaExceededError'||e.name==='NS_ERROR_DOM_QUOTA_REACHED'||e.code===22||e.code===1014)||(before!==null&&typeof before!=='string')||before===v||afterMirror!==mirror||!window.storage.replaceIfValue)throw e;
              return matchMirrorRetry(v,mirror).then(function(ok){if(ok&&ownerCurrent())return {stale:false};
              return window.storage.replaceIfValue(k,v,before,function(){
                if(!ownerCurrent()||localStorage.getItem(k)!==mirror||JSON.stringify([permsRaw(),(activeWsObj()||{}).role])!==matchPermission)
                  throw syncIssue('sync_local_changed','match_mirror_rollback_source','경기 원문 복귀 중 새 편집 또는 계정·권한 변경이 생겼습니다');
              }).then(function(){throw e;},function(rollbackError){syncDiagnostic('match-mirror-rollback',rollbackError);throw e;});});
            }
            return {stale:false};
          }
          /* 2.920 — 거울 쓰기 확인 · 못 쓰면 안전 정리 뒤 한 번 더 · 그래도 안 되면 표시만(던지면 1.1초 재시도 되풀이) — 판정은 scheduleReadyCommit */
          var mirrorBefore=null;try{mirrorBefore=localStorage.getItem(k);}catch(_){}
          return scheduleMirrorWrite(v,function(){
            var now=null;try{now=localStorage.getItem(k);}catch(_){return false;}
            return ownerCurrent()&&!scheduleHeld()&&now===mirrorBefore;
          },mirrorBefore).then(function(){return {stale:false};});
        });
      }).catch(function(e){
        writeGuard.stale=true;syncDiagnostic(k===MATCH_KEY?'match-cas-write':'schedule-cas-write',e);
        if(k===MATCH_KEY)throw e;
        return {stale:true};
      }));
      return true;
    }
    writes.push(
      window.storage.get(k)
        .catch(function(e){if(k==='scout_tool_v1'||k==='cs_scout_targets_v1')throw syncIssue('sync_storage','roster_read','선수 자료의 기기 저장을 읽지 못했습니다');return null;})
        .then(function(r){
          if(!ownerCurrent()){ownerStale();return {stale:true};}
          var mirror=null,mirrorReadable=false;
          if(expectedLoc!==undefined){try{mirror=localStorage.getItem(k);mirrorReadable=true;}catch(_){}
            var idbRaw=r&&r.value!=null?r.value:null,mirrorLeftover=idbOnlyScreen&&mirror!=null&&mirror!==idbRaw;
            var current=mirror!=null&&!mirrorLeftover?mirror:idbRaw;
            /* A previous partial apply can already have put the exact candidate
               in the mirror while IDB still contains expectedLoc. Complete only
               this convergent pair; the IDB CAS below still rejects fresh edits.
               Folder lists may be an intermediate server version: finish only
               additions that retain every name from both local copies. */
            var mirrorAlreadyApplied=r&&r.value===expectedLoc&&(mirror===v||additiveFolderMirror(expectedLoc,mirror,v));
            if(current!==expectedLoc&&!mirrorAlreadyApplied){
              function sourceShape(raw){if(raw==null)return 'missing';if(typeof raw!=='string')return typeof raw;try{var a=JSON.parse(raw);return Array.isArray(a)?'array'+a.length:typeof a;}catch(_){return 'invalid';}}
              var mismatch=new Error('storage copies disagree');
              mismatch.psCode='mirror-'+sourceShape(mirror)+'_idb-'+sourceShape(r&&r.value)+'_expected-'+sourceShape(expectedLoc)+'_next-'+sourceShape(v);
              if(k==='cs_vault_folders_v1')try{var ma=JSON.parse(mirror),va=JSON.parse(v);if(Array.isArray(ma)&&Array.isArray(va)){var ea=JSON.parse(expectedLoc);mismatch.psCode+='_extra'+ma.filter(function(x){return va.indexOf(x)<0;}).length;if(Array.isArray(ea))mismatch.psCode+='_removed'+ea.filter(function(x){return ma.indexOf(x)<0;}).length;}}catch(_){}
              _idbLiveAt=0;syncDiagnostic('kv-write-source-mismatch',mismatch);
              ownerStale();if(k==='scout_tool_v1')throw syncIssue('sync_storage','roster_write_stale','선수 자료의 새 편집을 다시 확인해야 합니다');return {stale:true};}}
          try{ rescueStash(k, r&&r.value, v); }catch(_){}
          return Promise.resolve(scheduleDietWrite).then(function(){   /* 3.327 일정 다이어트 뒤에 — 그 사슬은 거부하지 않는다 */
          if(!ownerCurrent()){ownerStale();return {stale:true};}
          /* expectedLoc이 있는 pull/병합은 get→set 두 transaction으로 나누지 않는다.
             선수 항목처럼 거울이 없는 키는 그 틈의 새 IDB 편집을 달리 발견할 길이 없다. */
          var idbExpected=(k==='scout_tool_v1'||k==='cs_scout_targets_v1')&&writeGuard&&Object.prototype.hasOwnProperty.call(writeGuard,'expectedIdb')?writeGuard.expectedIdb:expectedLoc;
          var guardedWrite=expectedLoc===undefined
            ? window.storage.set(k,v)
            : (window.storage.replaceIfValue
              ? window.storage.replaceIfValue(k,idbExpected,v).then(function(changed){
                  if(changed)return true;
                  ownerStale();throw syncIssue('sync_local_changed','kv_write_idb_changed','저장 중 더 새로운 기기 편집을 발견했습니다');
                })
              : Promise.reject(syncIssue('sync_storage','kv_write_cas_missing','안전한 비교 저장을 사용할 수 없습니다')));
          return guardedWrite.then(function(){
          if(!ownerCurrent()){
            return undoStaleIdbWrite();
          }
          /* 검사 뒤 IDB transaction/검증이 끝날 때까지 같은 화면이 새 값을 거울에
             저장할 수 있다. 이 편집을 서버본 v로 다시 덮으면 IDB와 거울 양쪽에서
             사라진다. 쓰기 직전 거울과 달라졌다면 방금 쓴 IDB만 exact 교체하고,
             회차를 실패시켜 meta/push가 옛 판으로 확정되지 않게 한다. */
          var afterMirror=null,afterMirrorReadable=false;
          try{afterMirror=localStorage.getItem(k);afterMirrorReadable=true;}catch(_){}
          if(expectedLoc!==undefined&&mirrorReadable&&afterMirrorReadable&&afterMirror!==mirror&&afterMirror!==v){
            ownerStale();
            return replaceStaleIdbWrite(afterMirror).then(function(){
              throw syncIssue('sync_local_changed','kv_write_mirror_changed','저장 중 더 새로운 기기 편집을 발견했습니다');
            });
          }
          /* Screen readers require exact mirrors for roster/matches; permissions also need a synchronous copy. */
          if(k===MATCH_KEY){
            try{matchMirrorWriteExact(v);}
            catch(e){syncDiagnostic('match-mirror-write',e);return matchMirrorRetry(v,afterMirror).then(function(ok){if(ok&&ownerCurrent())return {stale:false};throw e;});}
          }else if(k==='scout_tool_v1'||k==='cs_scout_targets_v1'){
            return PSMirrorSync.write({key:k,value:v,before:expectedLoc!==undefined?idbExpected:(r&&r.value!=null?r.value:null),mirrorBefore:afterMirror,
              mirror:localStorage,storage:window.storage,current:ownerCurrent,recover:window.PSStorage&&PSStorage.sharedPullRecovered});
          }else try{ if(k==='cs_perms_v1'||(!mirrorLeftover&&localStorage.getItem(k)!==null)) localStorage.setItem(k,v); }catch(_){}
          if(k==='cs_perms_v1')permsCacheSet(v,rpcContext());
          if(k==='cs_board_live_v1')boardLivePulled(v);
          return {stale:false};
        });});})
    );
    return true;
  }
  /* 2.742/2.744 — 동기화 fetch 뒤 IDP/개인 자료에 새 입력이 생겼다면,
     그 입력을 방금 계산한 pull/merge로 덮지 않는다. expectedLoc을 exact로 비교한다. */
  if(expectedLoc!==undefined){
    try{if(localStorage.getItem(k)!==expectedLoc)return ownerStale();}catch(_){return ownerStale();}
  }
  if(!ownerCurrent())return ownerStale();
  try{ rescueStash(k,localStorage.getItem(k),v); }catch(_){}
  try{ localStorage.setItem(k,v); var __ok=localStorage.getItem(k)===v;
    /* 2.463 — 방금 받은 남의 IDP 문서라면 사진 바이트를 큰 저장소로 옮긴다(pull 전용이라
       서버·다른 기기 영향 없음, storage.js stripIdp 참조). 비동기 뒷처리 — 회차 판정과 무관. */
    if(__ok&&!(writeGuard&&writeGuard.skipIdpStrip))try{ if(window.PSImg&&PSImg.stripIdp)PSImg.stripIdp(k); }catch(_){}
    if(__ok&&k==='cs_board_live_v1')boardLivePulled(v);
    return __ok; }catch(_){ return false; }
}
/* 2.920 — 일정 화면 사본(localStorage 거울) 쓰기. 9/25~26 한 기기는 저장 공간이 차서 거울 쓰기가 조용히 실패했고,
   준비표 확인이 매 회차 «세 사본이 다르다»로 실패하며 일정 전체(2MB)를 매번 다시 받았다. */
var scheduleMirrorFull=false,scheduleMirrorCause='',scheduleMirrorTidyAt=0;
/* 3.063 — 실제 원인을 적는다: threw-오류 이름 · readback-(보기 전용 게이트가 조용히 막음 → 원래 Storage.setItem 으로 한 번 더) · 크기.
   3.131 — 거울을 못 쓰는 기기는 IDB 정본만으로 회차를 마친다(tests/schedule-mirror-left-3131 · CLAUDE.md). */
var scheduleMirrorStale=null,scheduleMirrorLeft=null;
/* 3.327 — 같은 회차의 일정 다이어트 쓰기(3.315). kvWrite 의 거울 쓰기는 이것이 내려앉은 뒤에(가득 찬 기기 · PR #888 CI) */
var scheduleDietWrite=null;
function scheduleMirrorReport(){ try{ if(scheduleMirrorQuota()&&window.PSStorage&&PSStorage.reportFull)PSStorage.reportFull(SCHEDULE_KEY); }catch(_){} }
function scheduleMirrorDrop(raw,mirror){
  if(typeof raw!=='string')return false;
  if(mirror!==null){var st=scheduleMirrorStale;if(!st||st.v!==raw||st.before!==mirror)return false;
    try{localStorage.removeItem(SCHEDULE_KEY);if(localStorage.getItem(SCHEDULE_KEY)!==null)return false;}catch(_){return false;}}
  scheduleMirrorLeft=raw;scheduleMirrorStale=null;return true;
}
/* 3.264 — 경기 거울(cs_team_matches_v1)이 자리가 없어 못 쓰면, IDB 와 똑같은 일정 거울(한 PC 는 7.6MB 가 10MB 를 차지)을 걷어 자리를 낸다 — 3.131 의 «거울 없는 기기» 상태(scheduleMirrorLeft). 화면은 IDB 를 읽는다 */
function scheduleMirrorYield(){
  var m=null;try{m=localStorage.getItem(SCHEDULE_KEY);}catch(_){}
  if(m===null||!window.storage||!window.storage.get)return Promise.resolve(false);
  return window.storage.get(SCHEDULE_KEY).then(function(r){
    if(!r||r.value!==m||localStorage.getItem(SCHEDULE_KEY)!==m)return false;
    localStorage.removeItem(SCHEDULE_KEY);if(localStorage.getItem(SCHEDULE_KEY)!==null)return false;
    scheduleMirrorLeft=m;scheduleMirrorStale=null;return m;
  }).catch(function(){return false;});
}
/* 걷은 뒤에도 경기 거울을 못 쓰면 일정 거울을 제자리에(IDB 와 같은 글이라 자료 변화 없음) — 남겨 두면 다음 회차가 일정 거울을 다시 쓰며 «일정을 받은 회차»가 되어 경기를 미룬다 */
function matchMirrorRetry(v,mirror){
  return scheduleMirrorYield().then(function(m){
    if(m===false)return false;
    var ok=false;
    try{if(localStorage.getItem(MATCH_KEY)===mirror){matchMirrorWriteExact(v);ok=true;}}catch(e){syncDiagnostic('match-mirror-write',e);}
    if(ok){syncDiagnostic('schedule-mirror-yield',Object.assign(new Error('일정 거울을 걷어 경기 거울 자리를 냈습니다'),{psCode:scheduleMirrorKb(m.length*2)}));return true;}
    try{if(localStorage.getItem(SCHEDULE_KEY)===null){localStorage.setItem(SCHEDULE_KEY,m);if(localStorage.getItem(SCHEDULE_KEY)===m)scheduleMirrorLeft=null;}}catch(_){}
    return false;
  });
}
function scheduleMirrorKb(n){ return Math.round((+n||0)/1024)+'k'; }
function scheduleMirrorTry(v){
  var cause='',got;
  try{ localStorage.setItem(SCHEDULE_KEY,v); }catch(e){ cause='threw-'+String(e&&e.name||'Error').slice(0,32); }
  try{ got=localStorage.getItem(SCHEDULE_KEY); }catch(e){ scheduleMirrorCause=cause||('read-'+String(e&&e.name||'Error').slice(0,32)); return false; }
  if(got===v){ scheduleMirrorCause=''; return true; }
  if(!cause){
    try{
      var native=typeof Storage!=='undefined'&&Storage.prototype&&Storage.prototype.setItem;
      if(native&&localStorage.setItem!==native){ native.call(localStorage,SCHEDULE_KEY,v); got=localStorage.getItem(SCHEDULE_KEY); if(got===v){ scheduleMirrorCause=''; return true; } }
    }catch(e){ cause='native-'+String(e&&e.name||'Error').slice(0,32); }
    if(!cause)cause=got==null?'readback-null':(got.length===v.length?'readback-same-length':'readback-other');
  }
  scheduleMirrorCause=cause;return false;
}
function scheduleMirrorQuota(){ return /^(threw|native)-(QuotaExceededError|NS_ERROR_DOM_QUOTA_REACHED)$/.test(scheduleMirrorCause); }
function scheduleMirrorWrite(v,stillSafe,before){
  scheduleMirrorStale=null;
  if(scheduleMirrorTry(v)){ scheduleMirrorFull=false; scheduleMirrorLeft=null; return Promise.resolve(true); }
  scheduleMirrorStale={before:before===undefined?null:before,v:v};
  var lsBytes=0;try{ lsBytes=window.PSStorage&&PSStorage.localBytes?PSStorage.localBytes():0; }catch(_){}
  syncDiagnostic('schedule-mirror-write',Object.assign(new Error('일정 화면 사본을 쓰지 못했습니다'),{name:scheduleMirrorQuota()?'QuotaExceededError':'MirrorWriteError',
    psCode:scheduleMirrorCause+'_'+scheduleMirrorKb(String(v).length*2)+'_ls'+scheduleMirrorKb(lsBytes)}));
  if(!(window.PSStorage&&PSStorage.optimize)||Date.now()-scheduleMirrorTidyAt<600000){ scheduleMirrorFull=true; scheduleMirrorReport(); return Promise.resolve(false); }
  scheduleMirrorTidyAt=Date.now();
  /* 안전 정리(일정 거울은 안 건드림) 뒤 거울이 그대로일 때만 다시 쓴다 — 새 편집을 덮지 않는다 */
  return Promise.resolve().then(function(){ return PSStorage.optimize(); }).catch(function(e){ syncDiagnostic('schedule-mirror-tidy',e); })
    .then(function(){
      if(typeof stillSafe==='function'&&!stillSafe()){ scheduleMirrorFull=false; scheduleMirrorStale=null; return false; }
      var ok=scheduleMirrorTry(v); scheduleMirrorFull=!ok;
      if(ok){ scheduleMirrorStale=null; scheduleMirrorLeft=null; } else scheduleMirrorReport();
      return ok;
    });
}
function libLoad(checkEmpty){
  var rev=localStorage.getItem('cs_lib_rev');
  function snapshot(raw){
    if(localStorage.getItem('cs_lib_rev')!==rev)throw syncIssue('sync_local_changed','library_snapshot_changed','보관함을 읽는 동안 새 편집이 생겼습니다');
    if(raw!=null&&typeof raw!=='string')throw syncIssue('sync_storage','library_snapshot_type','보관함 저장 형식을 확인할 수 없습니다');
    if(checkEmpty&&raw!=null&&!/^\s*\[\s*\]\s*$/.test(raw))return null;
    var list=[];
    if(raw!=null){try{list=JSON.parse(raw);}catch(_){throw syncIssue('sync_storage','library_snapshot_parse','보관함 저장 내용을 확인할 수 없습니다');}}
    if(!Array.isArray(list))throw syncIssue('sync_storage','library_snapshot_shape','보관함 목록 형식을 확인할 수 없습니다');
    return {list:list,raw:raw,rev:rev};
  }
  if(window.storage) return window.storage.get(LIBKEY)
    .then(function(r){return snapshot(r?r.value:null);});
  var raw=null;try{raw=localStorage.getItem(LIBKEY);}catch(_){}
  return Promise.resolve(snapshot(raw));
}
function libSave(out,ownerGuard,expectedRaw,expectedRev){
  function current(){try{return typeof ownerGuard!=='function'||!!ownerGuard();}catch(_){return false;}}
  if(!current())return Promise.reject(syncIssue('sync_workspace_changed','library_save_guard','보관함 저장 중 작업 공간이 바뀌었습니다'));
  /* 이 함수는 syncLibrary의 캡처 판본만 저장한다. 비교 기준 없이 통짜 목록을 쓰는
     호출은 새 항목을 잃을 수 있으므로 구형/직접 호출도 fail-closed한다. */
  if(expectedRaw===undefined||expectedRev===undefined)
    return Promise.reject(syncIssue('sync_storage','library_snapshot_missing','보관함 비교 판본을 확인할 수 없습니다'));
  var currentRev=null;try{currentRev=localStorage.getItem('cs_lib_rev');}catch(_){}
  if(expectedRev!==undefined&&currentRev!==expectedRev)
    return Promise.reject(syncIssue('sync_local_changed','library_revision_changed','보관함 동기화 중 더 새로운 기기 편집을 발견했습니다'));
  /* 저장을 시작하기 전에 이번 쓰기의 정확한 revision을 만든다. 완료 뒤 localStorage를
     다시 읽으면 그 짧은 사이의 사용자 편집 revision까지 우리 저장으로 오인할 수 있다. */
  var rev=String(Date.now());
  try{ var prev=+currentRev||0;if(prev>=+rev)rev=String(prev+1); }catch(_){}
  var raw=JSON.stringify(out);
  if(window.storage){
    var commit=window.storage.replaceIfValue
      ? window.storage.replaceIfValue(LIBKEY,expectedRaw,raw).then(function(changed){
          if(changed)return true;
          throw syncIssue('sync_local_changed','library_body_changed','보관함 동기화 중 더 새로운 기기 편집을 발견했습니다');
        })
      : Promise.reject(syncIssue('sync_storage','library_cas_missing','안전한 보관함 비교 저장을 사용할 수 없습니다'));
    return commit
    .then(function(){
      if(!current()){
        var clean=window.storage.delIfValue?window.storage.delIfValue(LIBKEY,raw):Promise.resolve(false);
        return clean.then(function(){throw syncIssue('sync_workspace_changed','library_save_stale','보관함 저장 중 작업 공간이 바뀌었습니다');});
      }
      var afterRev=null;try{afterRev=localStorage.getItem('cs_lib_rev');}catch(_){}
      if(expectedRev!==undefined&&afterRev!==expectedRev)
        throw syncIssue('sync_local_changed','library_revision_changed','보관함 동기화 중 더 새로운 기기 편집을 발견했습니다');
      try{ localStorage.setItem('cs_lib_rev',rev); }catch(_){} return rev;
    });
  }
  var beforeLib=null;try{beforeLib=localStorage.getItem(LIBKEY);}catch(_){}
  try{
    if(!current())throw syncIssue('sync_workspace_changed','library_save_guard','보관함 저장 중 작업 공간이 바뀌었습니다');
    if(expectedRaw!==undefined&&beforeLib!==expectedRaw)throw syncIssue('sync_local_changed','library_body_changed','보관함 동기화 중 더 새로운 기기 편집을 발견했습니다');
    var beforeRev=null;try{beforeRev=localStorage.getItem('cs_lib_rev');}catch(_){}
    if(expectedRev!==undefined&&beforeRev!==expectedRev)throw syncIssue('sync_local_changed','library_revision_changed','보관함 동기화 중 더 새로운 기기 편집을 발견했습니다');
    localStorage.setItem(LIBKEY,raw);
    if(!current()){
      /* workspace가 바뀐 뒤에는 beforeLib 자체가 이전 팀 원문이다. 되살리면 새 팀
         캐시를 오염시키므로 방금 쓴 후보가 exact일 때만 지운다. 그 사이 새 팀이
         저장한 값이면 건드리지 않는다. */
      if(localStorage.getItem(LIBKEY)===raw)localStorage.removeItem(LIBKEY);
      throw syncIssue('sync_workspace_changed','library_save_stale','보관함 저장 중 작업 공간이 바뀌었습니다');
    }
    localStorage.setItem('cs_lib_rev',rev);return Promise.resolve(rev);
  }
  catch(e){ return Promise.reject(e); }
}
/* 3.056 — 앞 단계가 기기 저장소 문제로 실패해도 별도 표인 보관함만 동기화한다. 실패·재시도 상태는 유지한다.
   받은 자료를 다음에 새 편집으로 올리지 않도록 최신 meta에 보관함 장부만 기록하고 @library 대기를 닫는다. */
function libraryAfterRoundFailure(e,at,wid,guard,started){
  function current(){try{return typeof guard!=='function'||!!guard();}catch(_){return false;}}
  var code=e&&e.psCode;
  if(started||!at||!wid||!current()||(code!=='sync_storage'&&code!=='sync_local_changed'))return Promise.resolve(null);
  var lm=meta();
  return syncLibrary(at,lm,Date.now(),wid,guard).then(function(lr){
    if(!current())return null;
    var latest=meta();latest.li=lm.li||{};latest.ls=lm.ls||null;latest.ld=lm.ld;setMetaExact(latest);
    return outboxAckLibrary(wid,lr&&lr.ackHash,guard).then(function(){
      /* 3.061 — 운영 기록: 따로 받기가 실제로 돌았나(10분에 한 번 · 개수만). 3.056 뒤 운영자 아이패드에서 결과가 서버에 안 보였다 */
      try{eventTrack('library_fallback_saved',{status:'ok',feature:'sync',meta:{applied:+(lr&&lr.applied)||0,pushed:+(lr&&lr.pushed)||0,skipped:lr&&lr.libSkipped?1:0,cause:String(e&&e.psStage||'').slice(0,40)}});}catch(_){}
      return lr;
    });
  }).catch(function(le){
    syncDiagnostic('library-after-failure',le);
    try{eventTrack('library_fallback_failed',{status:'error',feature:'sync',error_code:String((le&&(le.psStage||le.psCode||le.name))||'unknown').slice(0,60),meta:{code:String(le&&le.psCode||'').slice(0,40),stage:String(le&&le.psStage||'').slice(0,48),cause:String(e&&e.psStage||'').slice(0,40)}});}catch(_){}
    return null;
  });
}
function outboxAckLibrary(wid,ackHash,guard){
  if(ackHash==null)return Promise.resolve(false);
  var sc=outboxScope(outboxOwner(),wid);
  return outboxTxn(function(q){
    if(typeof guard==='function'&&!guard())throw syncIssue('sync_workspace_changed','library_ack_owner','보관함 저장 확인 중 계정이나 팀이 바뀌었습니다');
    return Promise.all(q.map(function(it){
      if(!it||it.key!=='@library'||outboxScope(it.uid,it.wid)!==sc)return Promise.resolve(true);
      return currentValueForKey(it.key).then(function(v){return hash(v)!==ackHash;}).catch(function(){return true;});
    })).then(function(keep){return q.filter(function(_,i){return keep[i];});});
  });
}
var libCheckedScope;
function syncLibrary(at,m,now,wid,ownerGuard){
  function current(){try{return typeof ownerGuard!=='function'||!!ownerGuard();}catch(_){return false;}}
  function requireCurrent(stage){if(!current())throw syncIssue('sync_workspace_changed',stage,'보관함 동기화 중 작업 공간이 바뀌었습니다');}
  requireCurrent('library_start');
  /* 서버 서명(행 수 · 최근 updated_at · 최근 deleted_at)과 기기 판본이 같아도 본문만 사라질 수 있다.
     처음 한 번만 본문 유무를 확인한다. 큰 목록은 해석하지 않고, 비었으면 받기만 한다. */
  var revRaw=null; try{ revRaw=localStorage.getItem('cs_lib_rev'); }catch(_){}
  var rev=String(revRaw||'');   /* 비교용 문자열 · ackHash 는 _syncLibrary 와 같은 raw(null 이면 '') 로 */
  var tombN=0; try{ var tb=pJSON(localStorage.getItem(TOMBKEY),[]); tombN=Array.isArray(tb)?tb.length:0; }catch(_){}
  var base=BASE+'/rest/v1/ps_library?workspace_id=eq.'+wid;
  function probe(){
    var h1=hj(at); h1['Prefer']='count=exact';
    return Promise.all([
      syncFetch('library_probe',base+'&select=updated_at&order=updated_at.desc.nullslast&limit=1',{headers:h1}).then(function(r){   /* 3.124 — 고친 시각(서버가 쓸 때마다 찍는다): 옛 시각으로 올린 줄도 다른 기기를 깨운다 */
        if(!r.ok)throw syncHttpError('library_probe',r.status);
        var cr=''; try{ cr=r.headers.get('content-range')||''; }catch(_){}
        return r.json().then(function(rows){ return (cr.split('/')[1]||'?')+'|'+((rows&&rows[0]&&rows[0].updated_at)||0); });
      }),
      syncFetch('library_probe',base+'&deleted_at=not.is.null&select=deleted_at&order=deleted_at.desc&limit=1',{headers:hj(at)}).then(function(r){
        if(!r.ok)throw syncHttpError('library_probe',r.status);
        return r.json().then(function(rows){ return String((rows&&rows[0]&&rows[0].deleted_at)||0); });
      })
    ]).then(function(a){ return a.join('|'); });
  }
  return probe().catch(function(){ return null; }).then(function(sig){
    requireCurrent('library_probe_done');
    if(localStorage.getItem('cs_lib_rev')!==revRaw)
      throw syncIssue('sync_local_changed','library_probe_changed','보관함 확인 중 새 편집이 생겼습니다');
    var ls=m.ls||{},same=sig&&ls.sig===sig&&ls.rev===rev&&ls.tomb===tombN&&m.ld===LIB_DIET;
    var scope=JSON.stringify([libUid(),wid,sig,rev,tombN]);
    function skip(){libCheckedScope=scope;return {applied:0,pushed:0,ackHash:hash(revRaw),libSkipped:true};}
    if(same&&(libCheckedScope===scope||sig.indexOf('0|')===0))return skip();
    return libLoad(same).then(function(snap){
      requireCurrent('library_load_done');
      if(!snap)return skip();
      return _syncLibrary(at,m,now,wid,snap.list,ownerGuard,snap.raw,snap.rev,same);
    }).then(function(res){
      requireCurrent('library_done');
      if(res.libSkipped)return res;
      var rev2=rev; try{ rev2=String(localStorage.getItem('cs_lib_rev')||''); }catch(_){}
      if(sig&&res&&!res.pushed&&!res.applied&&!res.deferred) m.ls={sig:sig,rev:rev2,tomb:tombN}; else m.ls=null;   /* 3.071 — 미룬 것이 있으면 다음 회차도 건너뛰지 않는다 */
      if(m.ls&&rev===rev2)libCheckedScope=scope;
      m.ld=LIB_DIET;
      if(res.metaBlocked){
        setMetaExact(m);
        throw syncIssue('sync_conflict','library_push_meta','보관함 항목을 서버에서 확인하지 못해 기기 사본을 그대로 두었습니다');
      }
      return res;
    });
  });
}
function _syncLibrary(at,m,now,wid,lib,ownerGuard,libExpectedRaw,libExpectedRev,pullOnly){
  function current(){try{return typeof ownerGuard!=='function'||!!ownerGuard();}catch(_){return false;}}
  function requireCurrent(stage){if(!current())throw syncIssue('sync_workspace_changed',stage,'보관함 동기화 중 작업 공간이 바뀌었습니다');}
  requireCurrent('library_apply_start');
  if(!Array.isArray(lib))lib=[];
  /* 이 회차가 실제로 확인한 revision. 서버 반영 때문에 libSave가 새 revision을 만들면
     그 토큰으로 바꾸고, 사용자가 회차 중 다시 편집하면 이후 ack 비교에서 대기를 남긴다. */
  var libAckRev=libExpectedRev;
  var teamOnly=isTeamWs();
  var folderMetaRaw=null;try{folderMetaRaw=localStorage.getItem('cs_vault_folder_meta_v1');}catch(_){}
  function requireLibrarySource(stage){
    requireCurrent(stage);
    var liveRev=null,liveFolders=null;try{liveRev=localStorage.getItem('cs_lib_rev');liveFolders=localStorage.getItem('cs_vault_folder_meta_v1');}catch(_){}
    /* 공유 여부를 계산한 뒤 사용자가 폴더 공유를 끄거나 본문을 편집했다면,
       예전 private 판정으로 서버 POST를 시작하지 않는다. 폴더 설정→libTouch 사이의
       짧은 틈도 exact folder raw 비교가 막는다. */
    if(liveRev!==libExpectedRev||liveFolders!==folderMetaRaw)
      throw syncIssue('sync_local_changed','library_source_changed','보관함 또는 공유 설정에 더 새로운 기기 편집이 있습니다');
    return true;
  }
  var tombRaw=null;try{tombRaw=localStorage.getItem(TOMBKEY);}catch(_){}
  var tombs=pJSON(tombRaw,[]); if(!Array.isArray(tombs))tombs=[];
  m.li=m.li||{};
  function libPullList(){
    return syncFetch('library_pull',BASE+'/rest/v1/ps_library?workspace_id=eq.'+wid+'&select='+libSelCols('lib_id,saved_at,deleted_at,updated_at'),{headers:hj(at)})
      .then(function(r){
        /* 서버에 private/owner_id가 아직 없으면 400이 온다 — 한 번만 끄고 예전 방식으로 다시 부른다 */
        if(!r.ok){ if(libPriv&&(r.status===400||r.status===404)){ libPriv=false; return libPullList(); } throw syncHttpError('library_pull',r.status); }
        /* 보관함 화면이 '백업됨'을 말할 근거 — 서버가 비공개 백업을 받는 상태인가 */
        try{ localStorage.setItem('ps_lib_priv',libPriv?'1':'0'); }catch(_){}
        return r.json();
      });
  }
  return libPullList()
  .then(function(rows){
    requireCurrent('library_rows');
    var priv=teamOnly&&libPriv;   /* 팀 공간 + 서버 준비됨 = 비공개 백업 가능 */
    var srv={}; (rows||[]).forEach(function(r0){ srv[r0.lib_id]=r0; });
    var locMap={}, order=[];
    lib.forEach(function(it){ if(it&&it.libId&&!locMap[it.libId]){ locMap[it.libId]=it; order.push(it.libId); } });
    var tombMap={}; tombs.forEach(function(t){ if(t&&t.id){ var a=+t.at||0; if(!tombMap[t.id]||a>tombMap[t.id])tombMap[t.id]=a; } });
    var push=[], insertOnly={}, metaJobs=[], metaBlocked=false, pushedOk=0, pullIds=[], delLocal=[], unTomb=[], applied=0, mutated=false;
    /* 3.005 — 옛 자료의 장면별 썸네일 정리(위 «옛 자료의 장면별 썸네일 정리»). 판정보다 먼저 — 정리한 모습으로 지문을 잰다. */
    order.forEach(function(id){
      var it=locMap[id]; if(!libDietHas(it))return;
      var rec0=m.li[id], h0=rec0?libHash(it):null;
      if(!libDietItem(it))return;
      mutated=true;
      if(rec0&&rec0.h===h0)rec0.h=libHash(it);   /* 고친 적 없는 자료 — 기준만 옮긴다(올리지 않는다) */
    });
    function queueLibPush(row,isInsert){
      push.push(row);if(isInsert)insertOnly[row.lib_id]=1;
    }
    function srvStamp(s){ return Math.max(s.saved_at||0, s.deleted_at||0); }
    /* 로컬 항목 판정 */
    order.forEach(function(id){
      var it=locMap[id], rec=m.li[id], s=srv[id];
      var h=libHash(it), t=libTs(it);
      /* ── 1.532 폴더가 공유를 정한다 ───────────────────────────────────
         공유 폴더 안에 있으면 팀 공개본(private=false), 아니면 내 비공개 백업(private=true).
         자료마다 '팀에 공유'를 누르던 방식은 없어졌다 — 폴더 스위치 하나로 켜고 끈다. */
      /* 남의 공개본이 비공개로 바뀌면 s가 목록에서 사라진다 — 내 새 자료로 오인해 upsert하면 403이
         전환을 막았다. owner_id 또는 createdBy가 남을 가리키면 내 것으로 올리지 않는다. */
      var myUid=libUid();
      var localOwner=(it&&(it._teamOwner||it.createdBy))||null;
      var localForeign=!!(teamOnly&&myUid&&localOwner&&localOwner!==myUid);
      var sOther=!!(s&&myUid&&(
        (s.owner_id&&s.owner_id!==myUid)
        ||(!s.owner_id&&localForeign)
      ));   /* 남이 올린 공유본 또는 작성자가 확인되는 구자료 */
      var wantShare=teamOnly&&libFolderShared(it.folder);
      if(priv&&rec&&it._vaultFields&&+it._vaultMetaAt>rec.s&&rec.h!==h&&!localForeign&&it._teamSource!=='team'){
        if(t<=rec.s){metaJobs.push({it:it,s:s,rec:rec,h:h,uid:myUid,wid:wid,unshare:!wantShare});return;}
        if(!s||sOther||s.deleted_at||+s.saved_at!==+rec.s||(rec.u&&s.updated_at!==rec.u)){metaBlocked=true;return;}
      }
      if(!rec&&s&&it._vaultMetaAt&&!t)t=1;
      /* 남의 공유본: 서버가 항상 진실 — 밀어 올리지도, 지우지도 않는다(③ 원본 주인만 수정) */
      if(sOther){
        var foreignSharedAt=s.saved_at||now,foreignOwner=s.owner_id||null;
        /* 이미 같은 서버 표식을 가진 자료까지 매 회차 저장하면 libSave가 cs_lib_rev를
           계속 바꿔, 아무 편집이 없어도 보관함 변경처럼 보인다. 실제 차이만 저장한다. */
        if(it._teamSharedAt!==foreignSharedAt||it._teamSource!=='team'
          ||String(it._teamOwner||'')!==String(foreignOwner||'')){
          it._teamSharedAt=foreignSharedAt;it._teamSource='team';
          if(foreignOwner)it._teamOwner=foreignOwner;else delete it._teamOwner;
          mutated=true;
        }
        /* 3.430 — 함께 고치기 폴더의 훈련: 주인 그대로 올린다(train-coedit.js) */
        var co=window.PSCoEdit&&PSCoEdit.plan(it,s,rec,h,t,now,teamOnly&&priv,libFolderMeta());
        if(co){if(co.bump){it.editedAt=co.t;mutated=true;h=libHash(it);}var cr=libRow(it,co.t,wid,false);cr.owner_id=s.owner_id;queueLibPush(cr,false);m.li[id]={h:h,s:co.t};return;}
        if(srvStamp(s)>(rec?rec.s:0)){
          if(s.deleted_at&&s.deleted_at>=(s.saved_at||0))delLocal.push(id); else pullIds.push(id);
        }
        return;
      }
      /* 공유가 해제됐다(주인이 폴더 스위치를 끔) → 내 기기에서도 정리(② 조용히 정리) */
      /* 아주 오래된 공개본에는 _teamSource/_teamSharedAt가 없고 createdBy만 남아
         있다. '복사'는 작성자를 현재 사용자로 새로 찍으므로, 서버에 보이지 않는
         foreign createdBy 항목은 내 새 자료가 아니라 공유가 끝난 캐시로 확정할 수 있다. */
      if(teamOnly&&!s&&localForeign){
        delLocal.push(id); return;
      }
      /* 내 자료의 공유 표시는 폴더가 정한다 */
      var wasShared=!!it._teamSharedAt;
      if(teamOnly&&wantShare!==wasShared){
        if(wantShare){ it._teamSharedAt=now; it._teamSource='mine'; }
        else { delete it._teamSharedAt; delete it._teamSource; }
        mutated=true;
      }
      /* v271부터 썸네일·미디어를 해시에서 제외한다. 편집 시각이 그대로면
         과거 해시 차이는 실제 수정이 아니라 계산 방식 변경이므로 기준만 갱신한다. */
      if(teamOnly&&s&&rec&&rec.h!==h&&t<=rec.s)rec.h=h;
      var mineBackup=priv?!wantShare:false;      /* push 할 때의 private 값 */
      if(!s){
        if(teamOnly&&!priv)return;               /* 서버 마이그레이션 전이면 예전대로 기기에만 */
        var ut=t||now; queueLibPush(libRow(it,ut,wid,mineBackup),true); m.li[id]={h:h,s:ut}; return;
      }
      var dirty=(!rec||rec.h!==h);
      var sNew=srvStamp(s)>(rec?rec.s:0);
      /* 공개/비공개가 바뀌었으면 내용이 그대로여도 다시 올려야 한다(공유 켜기·끄기) */
      var flip=teamOnly&&priv&&(!!s.private===!!wantShare);
      /* 3.124 — 서버가 이 사본보다 새것이면(다른 기기가 옮기거나 고쳤다) 옛 사본을 올리지 않는다 — 아래 sNew 갈래가 받는다.
         제보 ac40be30: 옛 판 아이패드가 맥에서 «팀 공유»로 옮긴 자료를 옛 폴더 · 비공개로 되돌렸다(옛 시각으로 올려 맥도 다시 받지 않았다) */
      if(flip&&!(sNew&&srvStamp(s)>(t||now))){ var ft=Math.max(t||now,rec&&+rec.s||0); queueLibPush(libRow(it,ft,wid,mineBackup),false); m.li[id]={h:h,s:ft}; return; }
      if(dirty&&sNew){ /* 양쪽 변경 — 더 최신 시각이 승 */
        var lt=t||now;
        if(srvStamp(s)>=lt){ if(s.deleted_at&&s.deleted_at>=(s.saved_at||0))delLocal.push(id); else pullIds.push(id); return; }
        queueLibPush(libRow(it,lt,wid,mineBackup),false); m.li[id]={h:h,s:lt}; return;
      }
      if(dirty){ /* 로컬만 변경 → push (시각 안 바뀐 편집이면 지금 시각 부여) */
        if(rec&&t<=rec.s){ t=now; it.editedAt=now; mutated=true; h=libHash(it); }
        if(!t)t=now;
        queueLibPush(libRow(it,t,wid,mineBackup),false); m.li[id]={h:h,s:t}; return;
      }
      if(sNew){ if(s.deleted_at&&s.deleted_at>=(s.saved_at||0))delLocal.push(id); else pullIds.push(id); }
    });
    /* 로컬 무덤돌 → 서버 (서버가 더 최신 항목이면 부활 = pull) */
    Object.keys(tombMap).forEach(function(id){
      if(locMap[id])return;
      var a=tombMap[id], s=srv[id];
      /* 팀 공개본은 내 기기에서 지웠다고 팀에서 지우지 않는다. 내 비공개 백업만 삭제를 따라간다. */
      if(teamOnly&&!srvPrivate(s))return;
      if(s&&!s.deleted_at&&srvStamp(s)>=a){ pullIds.push(id); unTomb.push(id); return; }
      if(pullOnly)return;
      if((s&&!s.deleted_at)||(!s&&m.li[id])){
        queueLibPush(libStamp({workspace_id:wid,lib_id:id,type:'board',name:'',folder:'',tags:[],pin:false,item:null,saved_at:a,deleted_at:a},teamOnly),!s);
      }
      delete m.li[id];
    });
    /* 서버에만 있는 항목 → pull (무덤돌 없을 때만) */
    Object.keys(srv).forEach(function(id){
      if(locMap[id]||tombMap[id])return;
      var s=srv[id];
      if(s.deleted_at&&s.deleted_at>=(s.saved_at||0))return;
      pullIds.push(id);
    });
    /* 실행: push(용량 청크) → pull 본문(20개 청크) → 적용 */
    function pushAll(){
      if(!push.length&&!metaJobs.length)return Promise.resolve();
      function chunksOf(rows0){
        var chunks=[],cur=[],sz=0;
        rows0.forEach(function(r0){ var l=JSON.stringify(r0).length; if(cur.length&&(sz+l>700000||cur.length>=15)){chunks.push(cur);cur=[];sz=0;} cur.push(r0);sz+=l; });
        if(cur.length)chunks.push(cur);return chunks;
      }
      var updates=push.filter(function(r0){return !insertOnly[r0.lib_id];});
      var inserts=push.filter(function(r0){return !!insertOnly[r0.lib_id];});
      var rev=null;try{rev=localStorage.getItem('cs_lib_rev');}catch(_){}
      requireLibrarySource('library_push_prepare');
      return libBlobPrepRows(at,wid,push).then(function(){requireLibrarySource('library_push_blob_done');return outboxMark(wid,'@library',hash(rev),'library'); }).then(function(){   /* 2.727 — 사진은 ps_blob 으로 먼저 */
        requireLibrarySource('library_push_outbox_done');
        var updateRun=chunksOf(updates).reduce(function(p,ch){ return p.then(function(){
          requireLibrarySource('library_push_update');
          return syncFetch('library_push',BASE+'/rest/v1/ps_library',{method:'POST',headers:(function(){var h2=hj(at);h2['Prefer']='resolution=merge-duplicates';return h2;})(),body:JSON.stringify(ch)})
            .then(function(r){ if(!r.ok)throw syncHttpError('library_push',r.status); pushedOk+=ch.length; });
        }); },Promise.resolve());
        metaJobs.forEach(function(job){
          updateRun=updateRun.then(function(){
            return window.PSCoEdit.saveVaultMeta(job,BASE+'/rest/v1/ps_library',hj(at),syncFetch,syncHttpError,requireLibrarySource,libShareCopy,libDietItem);
          }).then(function(row){
            if(!row){metaBlocked=true;return;}
            m.li[job.it.libId]={h:job.h,s:+row.saved_at,u:row.updated_at};pushedOk++;
          });
        });
        /* 서버 목록에 없던 행은 blind upsert하지 않는다. 다른 사용자가 비공개로
           돌린 같은 lib_id는 RLS 때문에 pull에는 안 보이지만 실제 행은 남아 있다.
           ignore-duplicates INSERT는 그 원본을 UPDATE하지 않고 0행을 돌려 주므로,
           그때만 이 기기의 옛 공유 캐시를 정리한다. */
        return chunksOf(inserts).reduce(function(p,ch){return p.then(function(){
          requireLibrarySource('library_push_insert');
          var h3=hj(at);h3['Prefer']='resolution=ignore-duplicates,return=representation';
          return syncFetch('library_insert',BASE+'/rest/v1/ps_library',{method:'POST',headers:h3,body:JSON.stringify(ch)})
            .then(function(r){if(!r.ok)throw syncHttpError('library_insert',r.status);return r.text();})
            .then(function(t0){
              var got=[];try{got=t0?JSON.parse(t0):[];}catch(_){got=null;}
              if(!Array.isArray(got))throw syncIssue('sync_confirm_missing','library_insert','server confirmation missing');
              var seen={};got.forEach(function(x){if(x&&x.lib_id)seen[x.lib_id]=1;});
              var unseen=[];
              ch.forEach(function(x){
                if(seen[x.lib_id]){pushedOk++;return;}
                if(!teamOnly)throw syncIssue('sync_conflict','library_insert','library id conflict');
                unseen.push(x);
              });
              /* 2.891 — 0행 응답만으로 이 기기 항목을 지우지 않는다. 지우는 것은 «남의 팀 공유본»
                 표시가 남은 캐시뿐이다. 그 밖(내가 만든 새 자료)은 그 행을 다시 읽어, 내 행이 보이면
                 저장 확인, 안 보이면 지우지 않고 충돌로 멈춘다(합성 워크스루: 빈 응답 → 방금 저장한
                 보관함 항목이 기기에서 지워지고 묘비가 남았다). */
              return unseen.reduce(function(p1,x){return p1.then(function(){
                var loc=locMap[x.lib_id];
                if(loc&&loc._teamSource==='team'){
                  if(delLocal.indexOf(x.lib_id)<0)delLocal.push(x.lib_id);
                  delete m.li[x.lib_id];return;
                }
                requireLibrarySource('library_insert_verify');
                return syncFetch('library_insert_verify',BASE+'/rest/v1/ps_library?workspace_id=eq.'+encodeURIComponent(wid)+'&lib_id=eq.'+encodeURIComponent(x.lib_id)+'&select=lib_id,saved_at,deleted_at',{headers:hj(at)})
                  .then(function(r){if(!r.ok)throw syncHttpError('library_insert_verify',r.status);return r.json();})
                  .then(function(rows){
                    var row=Array.isArray(rows)&&rows.length===1?rows[0]:null;
                    if(row&&row.lib_id===x.lib_id&&!row.deleted_at){pushedOk++;return;}
                    throw syncIssue('sync_conflict','library_insert_verify','보관함 항목을 서버에서 확인하지 못해 기기 사본을 그대로 두었습니다');
                  });
              });},Promise.resolve());
            });
        });},updateRun);
      });
    }
    var deferred=0;   /* 3.071 — 이번 회차에 받지 않고 미룬 자료 수 */
    function pullAll(){
      if(!pullIds.length)return Promise.resolve();
      var cap=libPullCap(),got=0,bytes=0;
      var chunks=[]; for(var i=0;i<pullIds.length;i+=cap.chunk)chunks.push(pullIds.slice(i,i+cap.chunk));
      return chunks.reduce(function(p,ch){ return p.then(function(){
        if(cap.budget&&bytes>=cap.budget){ deferred+=ch.length; return; }   /* 3.071 — 남은 것은 다음 회차에 */
        libCrumb('lb'+got); got+=ch.length;
        var q='lib_id=in.('+encodeURIComponent('"'+ch.join('","')+'"')+')';
        return syncFetch('library_body',BASE+'/rest/v1/ps_library?workspace_id=eq.'+wid+'&select='+libSelCols('lib_id,item,saved_at,updated_at')+'&'+q,{headers:hj(at)})
          .then(function(r){ if(!r.ok)throw syncHttpError('library_body',r.status); return r.text(); })
          .then(function(t){ bytes+=t.length; return JSON.parse(t); })
          .then(function(rows2){   /* 2.727 — psblob: 참조를 사진으로 되돌린 뒤 적용 */
            return Promise.all((rows2||[]).map(function(r0){ if(!r0||!r0.item)return; var raw; try{ raw=JSON.stringify(r0.item); }catch(_){ return; } if(raw.indexOf('"psblob:')<0)return; return libBlobHydrate(at,wid,raw).then(function(v){ try{ r0.item=JSON.parse(v); }catch(_){} }); })).then(function(){ return rows2; });
          })
          .then(function(rows2){ (rows2||[]).forEach(function(r0){
            if(!r0||!r0.item)return;
            var it=r0.item,prev=m.li[r0.lib_id],mine=locMap[r0.lib_id];
            if(prev&&mine&&r0.owner_id===libUid()&&+it._vaultMetaAt>prev.s&&libTs(mine)>prev.s&&prev.h!==libHash(mine)){
              metaBlocked=true;return;
            }
            it.libId=r0.lib_id;delete it._teamSharePending;
            /* 내 비공개 백업은 '팀 공유본'이 아니다 — 다른 기기에서 받아도 내 자료로 복원된다.
               공개본이면 주인을 남겨 둔다(_teamOwner) — 나중에 공유가 해제되면 이 표시로 내 기기에서 정리한다. */
            var _own=(libPriv&&r0.owner_id)||null;
            if(srvPrivate(r0)){ delete it._teamSharedAt;delete it._teamSource;delete it._teamOwner; }
            else {
              it._teamSharedAt=r0.saved_at||Date.now();
              if(_own&&libUid()&&_own!==libUid()){ it._teamSource='team'; it._teamOwner=_own; }
              else { it._teamSource='mine'; delete it._teamOwner; }
            }
            libDietItem(it);   /* 3.005 — 서버의 옛 줄에는 장면별 썸네일이 남아 있다 */
            if(!locMap[r0.lib_id])order.push(r0.lib_id);
            locMap[r0.lib_id]=it;
            m.li[r0.lib_id]={h:libHash(it),s:r0.saved_at||0};
            if(r0.updated_at)m.li[r0.lib_id].u=r0.updated_at;
            applied++;
          }); });
      }); },Promise.resolve());
    }
    return pushAll().then(pullAll).then(function(){
      requireCurrent('library_commit');
      if(pullOnly&&applied+deferred!==pullIds.length)
        throw syncIssue('sync_confirm_missing','library_body','보관함 본문을 받지 못했습니다');
      if(pullOnly&&localStorage.getItem(TOMBKEY)!==tombRaw)
        throw syncIssue('sync_local_changed','library_tomb_changed','보관함 삭제 표식이 바뀌었습니다');
      /* 1.532 — '_teamSharePending' 뒷정리는 사라졌다. 공유 표시는 폴더가 정하므로
         push 성공 여부와 무관하게 위 판정에서 이미 맞춰져 있다. */
      delLocal.forEach(function(id){ var s=srv[id]; delete locMap[id]; order=order.filter(function(x){return x!==id;}); tombMap[id]=(s&&s.deleted_at)||now; delete m.li[id]; applied++; });
      unTomb.forEach(function(id){ delete tombMap[id]; });
      var _saved=Promise.resolve(libAckRev);
      if(applied>0||mutated){
        var out=order.map(function(id){return locMap[id];}).filter(Boolean);
        out.sort(function(a,b){ return (b.savedAt||0)-(a.savedAt||0); });
        _saved=libSave(out,ownerGuard,libExpectedRaw,libExpectedRev).then(function(rev){if(rev!=null)libAckRev=String(rev);return libAckRev;});
      }
      var cut=now-7776e6;
      var tl=Object.keys(tombMap).map(function(id){return {id:id,at:tombMap[id]};}).filter(function(t){return t.at>cut;});
      var tombNextRaw=JSON.stringify(tl);
      return _saved.then(function(){
        requireCurrent('library_tomb');
        /* 삭제 UI는 body(IDB) → rev → tomb 순서로 쓴다. stale body CAS/rev가
           실패했는데 tomb만 먼저 덮으면 삭제 표식이 사라져 서버 항목이 부활한다.
           body 저장이 확정된 뒤, 캡처한 tomb/rev가 둘 다 그대로일 때만 갱신한다. */
        if(tombNextRaw!==tombRaw){
          var liveRev=null,liveTomb=null;try{liveRev=localStorage.getItem('cs_lib_rev');liveTomb=localStorage.getItem(TOMBKEY);}catch(_){}
          if(liveRev!==libAckRev||liveTomb!==tombRaw)
            throw syncIssue('sync_local_changed','library_tomb_changed','보관함 삭제 표식에 더 새로운 기기 편집이 있습니다');
          localStorage.setItem(TOMBKEY,tombNextRaw);
          if(localStorage.getItem(TOMBKEY)!==tombNextRaw)
            throw syncIssue('sync_storage','library_tomb_verify','보관함 삭제 표식을 저장하지 못했습니다');
        }
        requireCurrent('library_commit_done');
        if(metaBlocked)return {applied:applied,pushed:pushedOk,deferred:deferred+1,metaBlocked:true};
        libCrumb('lbok');return {applied:applied,pushed:pushedOk,ackHash:hash(libAckRev),deferred:deferred};
      });
    });
  });
}

/* 1.532 — 자료 하나씩 공유하던 방식은 폐지됐다(공유는 폴더 스위치로).
   남아 있는 호출부가 조용히 아무 일도 안 하는 것보다, 무엇을 해야 하는지 말하고 실패하는 편이 낫다. */
function shareLibraryItem(){
  return Promise.reject(new Error('이제 공유는 폴더 단위입니다 — 자료를 공유 폴더로 옮기거나, 폴더 메뉴에서 「팀과 공유」를 켜 주세요.'));
}

var busy=false, busyDog=null, syncRetryTimer=null, syncRetryStep=0;
var importSyncLock=false,importSyncWid='',importSyncRelease=null;
function syncImportBegin(wid){
  wid=String(wid||'');if(!wid||wid!==activeWs()||importSyncLock)return Promise.resolve(false);
  function waitBusy(n){if(wid!==activeWs())return Promise.resolve(false);if(!busy){importSyncLock=true;importSyncWid=wid;return Promise.resolve(true);}if(n>300)return Promise.resolve(false);return new Promise(function(ok){setTimeout(ok,100);}).then(function(){return waitBusy(n+1);});}
  if(!navigator.locks||!navigator.locks.request)return waitBusy(0);
  return new Promise(function(resolve){
    navigator.locks.request('process-studio-sync-'+wid,{mode:'exclusive'},function(){
      if(wid!==activeWs()){resolve(false);return;}
      importSyncLock=true;importSyncWid=wid;resolve(true);
      return new Promise(function(done){importSyncRelease=done;});
    }).catch(function(){resolve(false);});
  });
}
function syncImportEnd(wid){
  if(wid&&String(wid)!==importSyncWid)return false;
  var done=importSyncRelease;importSyncRelease=null;importSyncLock=false;importSyncWid='';
  try{if(done)done();}catch(_){}return true;
}
/* 1.642 — 일정 편집 중에는 다른 키는 계속 동기화하되 process_coach_v1만 손대지 않는다. */
var scheduleEditActive=false,scheduleEditUntil=0,scheduleEditTimer=null;
function scheduleHeld(){return scheduleEditActive||Date.now()<scheduleEditUntil;}
function scheduleResumeSoon(){
  clearTimeout(scheduleEditTimer);
  var wait=Math.max(250,scheduleEditUntil-Date.now()+80);
  scheduleEditTimer=setTimeout(function(){if(!scheduleHeld()&&getSess())syncNow('schedule-edit-finished');},wait);
}
function scheduleEditSet(active){
  scheduleEditActive=!!active;
  if(!scheduleEditActive){scheduleEditUntil=Math.max(scheduleEditUntil,Date.now()+900);scheduleResumeSoon();}
  return scheduleEditActive;
}
function scheduleEditTouch(ms){scheduleEditUntil=Math.max(scheduleEditUntil,Date.now()+Math.max(500,+ms||3500));scheduleResumeSoon();return scheduleEditUntil;}
function clearSyncRetry(){if(syncRetryTimer){clearTimeout(syncRetryTimer);syncRetryTimer=null;}syncRetryStep=0;}
function scheduleSyncRetry(){
  if(syncRetryTimer||navigator.onLine===false||!getSess())return;
  var delays=[5000,15000,30000,60000,120000,300000],wait=delays[Math.min(syncRetryStep,delays.length-1)];
  syncRetryStep=Math.min(syncRetryStep+1,delays.length-1);
  var pi=pendingInfo(activeWs());
  if(pi.count)setStatus('이 기기에 '+pi.count+'건 저장됨 · '+Math.round(wait/1000)+'초 후 재시도');
  syncRetryTimer=setTimeout(function(){syncRetryTimer=null;syncNow('retry');},wait);
}
/* ── 개인 채널(1.502) ────────────────────────────────────────────────
   매치데스크·노트 같은 PERSONAL 키는 팀 공간에선 올리지 않는다(팀에 섞이면 안 되니까).
   그런데 코치는 대부분 팀 공간에서 일하므로, 그 규칙만 두면 개인 자료가 이 기기에만 남아
   기기를 바꾸거나 잃으면 그대로 사라진다("매치데스크가 저장이 안 돼").
   그래서 활성 공간과 무관하게 **내 개인 공간 행**에 대고 따로 주고받는다.
   - 대상은 PERSONAL 키뿐이고, 서버에서 지우는 일은 절대 하지 않는다.
   - 개인 공간을 못 찾으면 조용히 건너뛴다(있던 동작 그대로).
   - 2.744: 개인 공간에서도 이 통로를 쓴다. 본 KEYS 루프의 무조건 쓰기로 우회하지 않는다. */
function personalWid(){
  try{
    var l=wsList(),me=(getSess()||{}).uid;
    var p=l.filter(function(w){ return w&&w.kind==='personal'; });
    if(!p.length)return '';
    var mine=p.filter(function(w){ return !me||!w.owner_id||w.owner_id===me; });
    return mine.length?(mine[0].id||''):'';   /* 2.744 — 명시적으로 다른 소유자인 공간으로 폴백하지 않는다. */
  }catch(_){ return ''; }
}
/* 2.744 — 개인 노트도 PC/폰이 동시에 고친다. 원문은 기존 로컬/서버에 그대로 두고
   확인할 두 판본의 작은 메타만 남긴다. 기존 “덮인 뒤 복구” 목록과는 다른 대기 상태다. */
var PERSONAL_REVIEW='ps_personal_review_v1',personalIssue=null;
/* 개인 노트·매치데스크는 한 문서 안에 사진·필기를 누적한다. 서버의 개인 키에는
   크기 check가 없으므로 개인 push만 12M자까지 허용한다. 팀/일정 한도와 원문 형식은 유지한다. */
var PERSONAL_MAXLEN=12000000;
function personalContext(){
  var s=getSess(),wid=personalWid();if(!s||!s.uid||!wid||!dataUnlocked())return null;
  return {uid:String(s.uid),wid:String(wid),active:String(activeWs()||''),epoch:signOutEpoch,
    seal:String(localStorage.getItem(OWNERKEY)||''),switchSeal:workspaceSwitchGuardRaw(),switchEpoch:workspaceSwitchEpochRaw()};
}
function personalCurrent(ctx,guard){
  try{var s=getSess();return !!ctx&&dataUnlocked()&&!!s&&String(s.uid||'')===ctx.uid&&
    String(personalWid())===ctx.wid&&String(activeWs()||'')===ctx.active&&signOutEpoch===ctx.epoch&&
    String(localStorage.getItem(OWNERKEY)||'')===ctx.seal&&workspaceSwitchGuardRaw()===ctx.switchSeal&&workspaceSwitchEpochRaw()===ctx.switchEpoch&&
    (typeof guard!=='function'||!!guard());}catch(_){return false;}
}
function personalReviewRead(){
  var a;try{a=JSON.parse(localStorage.getItem(PERSONAL_REVIEW)||'[]');}catch(_){throw syncIssue('sync_storage','personal_review_read','개인 자료 확인 목록을 읽지 못했습니다');}
  if(!Array.isArray(a))throw syncIssue('sync_storage','personal_review_read','개인 자료 확인 목록을 읽지 못했습니다');
  return a;
}
function personalReviewWrite(a){
  var raw=JSON.stringify(a);try{localStorage.setItem(PERSONAL_REVIEW,raw);}catch(_){throw syncIssue('sync_storage','personal_review_write','개인 자료 확인 목록을 저장하지 못했습니다');}
  if(localStorage.getItem(PERSONAL_REVIEW)!==raw)throw syncIssue('sync_storage','personal_review_write','개인 자료 확인 목록을 저장하지 못했습니다');
  try{window.dispatchEvent(new CustomEvent('ps-sync-state'));}catch(_){}
}
function personalReviewList(){
  try{var c=personalContext();if(!c)return [];return personalReviewRead().filter(function(x){
    return x&&x.uid===c.uid&&x.wid===c.wid&&PERSONAL[x.k];}).map(function(x){return Object.assign({},x,{viewActive:c.active,viewEpoch:c.switchEpoch,viewSeal:c.seal});});}catch(_){return [];}
}
function personalReviewSame(a,b){
  return !!a&&!!b&&a.uid===b.uid&&a.wid===b.wid&&a.k===b.k&&a.h===b.h&&a.c===b.c&&a.sh===b.sh;
}
function personalReviewGet(ctx,k){
  return personalReviewRead().filter(function(x){return x&&x.uid===ctx.uid&&x.wid===ctx.wid&&x.k===k;})[0]||null;
}
function personalReviewRecord(ctx,k,loc,row){
  if(!personalCurrent(ctx))throw syncIssue('sync_workspace_changed','personal_review_owner','개인 자료 확인 중 작업 공간이 바뀌었습니다');
  var entry={uid:ctx.uid,wid:ctx.wid,k:k,h:hash(loc),c:row.cupd,sh:hash(row.v),at:Date.now()},old=null;
  var a=personalReviewRead().filter(function(x){if(x&&x.uid===ctx.uid&&x.wid===ctx.wid&&x.k===k){old=x;return false;}return true;});
  if(personalReviewSame(old,entry))return old;
  a.push(entry);personalReviewWrite(a);return entry;
}
function personalReviewClear(ctx,k){
  if(!personalCurrent(ctx))throw syncIssue('sync_workspace_changed','personal_review_clear','개인 자료 확인 중 작업 공간이 바뀌었습니다');
  var a=personalReviewRead(),next=a.filter(function(x){return !(x&&x.uid===ctx.uid&&x.wid===ctx.wid&&x.k===k);});
  if(a.length!==next.length)personalReviewWrite(next);
}
function personalReviewChoose(k,keepMine,shown){
  var ctx=personalContext();if(!ctx||!shown||shown.uid!==ctx.uid||shown.wid!==ctx.wid||shown.k!==k)return Promise.resolve(false);
  if(shown.viewActive!==ctx.active||shown.viewEpoch!==ctx.switchEpoch||shown.viewSeal!==ctx.seal)return Promise.resolve(false);
  /* 화면을 연 뒤 새 입력/다른 계정/팀 전환이 생겼으면 이전 선택을 새 내용에 적용하지 않는다. */
  return currentValueForKey(k).then(function(loc){
    if(!personalCurrent(ctx)||hash(loc)!==shown.h)return false;
    var a=personalReviewRead(),chosen=false;
    a=a.map(function(x){if(personalReviewSame(x,shown)){chosen=true;return Object.assign({},x,{choice:keepMine?'local':'server'});}return x;});
    if(!chosen)return false;personalReviewWrite(a);return {pending:true};
  });
}
/* 이미 확인한 서버 변경도 보호한다. CAS만 붙여서 올리면 읽기 전에
   도착한 다른 기기의 변경을 덮기 때문에, 양쪽 변경은 반드시 명시 선택을 거친다. */
function personalPlan(ctx,k,loc,row,confirmed){
  if(row&&(row.cupd==null||!isFinite(+row.cupd)))throw syncIssue('sync_confirm_missing','personal_version_missing','개인 자료 판본을 확인하지 못했습니다');
  var h=hash(loc),dirty=h!==((confirmed.h||{})[k]||''),changed=!!row&&row.cupd!==((confirmed.c||{})[k]||0);
  if(loc==null&&!row)return {action:'none'};
  if(row&&typeof row.v!=='string'&&(loc==null||changed||personalReviewGet(ctx,k)))
    throw syncIssue('sync_confirm_missing','personal_pull_missing','개인 자료의 최신 원문을 확인하지 못했습니다');
  if(row&&row.v===loc)return {action:'equal',raw:loc,cupd:row.cupd};
  if(loc==null)return {action:'pull',raw:row.v,cupd:row.cupd};
  if(!row)return {action:'push',raw:loc,missing:true};
  if(dirty&&changed&&hash(row.v)!==((confirmed.h||{})[k]||'')){
    var entry=personalReviewRecord(ctx,k,loc,row);
    if(entry.choice==='local')return {action:'push',raw:loc,cupd:row.cupd};
    if(entry.choice==='server')return {action:'pull',raw:row.v,cupd:row.cupd};
    return {action:'review'};
  }
  if(dirty)return {action:'push',raw:loc,cupd:row.cupd};
  if(changed)return {action:'pull',raw:row.v,cupd:row.cupd};
  return {action:'none'};
}
function syncPersonal(at,ownerGuard){
  var ctx=personalContext(),team=isTeamWs();
  function current(){return personalCurrent(ctx,ownerGuard);}
  function requireCurrent(stage){if(!current())throw syncIssue('sync_workspace_changed',stage,'개인 백업 중 계정 또는 작업 공간이 바뀌었습니다');}
  if(!ctx)return Promise.resolve(0);
  requireCurrent('personal_start');
  var pwid=ctx.wid;
  if(!team&&ctx.active!==pwid)throw syncIssue('sync_workspace_changed','personal_workspace','개인 공간을 확인하지 못했습니다');
  var keys=KEYS.filter(function(k){ return PERSONAL[k]; });
  if(!keys.length) return Promise.resolve(0);
  var startMeta=meta(),confirmed=team?(startMeta.p||{}):startMeta;
  confirmed={h:Object.assign({},confirmed.h||{}),c:Object.assign({},confirmed.c||{})};
  return Promise.all(keys.map(function(k){return currentValueForKey(k).then(function(raw){return [k,raw];});})).then(function(pairs){
    requireCurrent('personal_read');
    var vals={}; pairs.forEach(function(p){ vals[p[0]]=p[1]; });
    /* 2.599 — 두 단계: 메타(k,cupd)만 받고, 서버가 바뀐 키·로컬이 빈 키·검증 가져오기 키만 v 를 받는다.
       예전엔 회차(45초)마다 개인 키 여덟(노트 최대 927KB·IDP 수십 KB)의 v 를 통째로 받았다 — 이그레스의 가장 큰 상수항. */
    var base0=BASE+'/rest/v1/ps_kv?workspace_id=eq.'+encodeURIComponent(pwid);
    function locOf(k){return vals[k]===undefined?null:vals[k];}
    return syncFetch('personal_meta',base0+'&k=in.('+keys.map(encodeURIComponent).join(',')+')&select=k,cupd',{headers:hj(at)}).then(function(r){
      requireCurrent('personal_meta_response');
      if(!r.ok)throw syncHttpError('personal_meta',r.status);
      return r.json();
    }).then(function(metaRows){
      if(!Array.isArray(metaRows))throw syncIssue('sync_confirm_missing','personal_meta_shape','개인 자료 목록을 확인하지 못했습니다');
      var need=[]; metaRows.forEach(function(r0){ var loc=locOf(r0.k); if(loc==null||r0.cupd!==(confirmed.c[r0.k]||0)||importApproved(r0.k,loc)||personalReviewGet(ctx,r0.k))need.push(r0.k); });
      if(!need.length) return metaRows||[];
      return syncFetch('personal_pull',base0+'&k=in.('+need.map(encodeURIComponent).join(',')+')&select=k,v,cupd',{headers:hj(at)}).then(function(r){
        requireCurrent('personal_pull_response');
        if(!r.ok)throw syncHttpError('personal_pull',r.status);
        return r.json();
      }).then(function(vrows){
        if(!Array.isArray(vrows))throw syncIssue('sync_confirm_missing','personal_pull_shape','개인 자료 원문을 확인하지 못했습니다');
        var vm={}; vrows.forEach(function(x){vm[x.k]=x;}); return metaRows.map(function(r0){ return vm[r0.k]||r0; }); });
    }).then(function(rows){
      requireCurrent('personal_apply');
      var srv={}; (rows||[]).forEach(function(r0){ srv[r0.k]=r0; });
      var now=Date.now(),pushRows=[],writes=[],applied=0,writeGuards=[],accepted={},candidates={},oversized=[];
      function personalWrite(k,v,expected){var g={stale:false};writeGuards.push(g);return kvWrite(k,v,writes,expected,g,current);}
      try{keys.forEach(function(k){
        var loc=locOf(k),row=srv[k],plan;
        if(row&&(row.cupd==null||!isFinite(+row.cupd)))throw syncIssue('sync_confirm_missing','personal_version_missing','개인 자료 판본을 확인하지 못했습니다');
        /* 1.644 — 경기 파일의 개인 메모도 검증된 가져오기 원문이 우선이다.
           단, 서버의 다른 경기 메모는 importRebaseRaw가 그대로 보존한다. */
        if(row&&row.v!==loc&&importApproved(k,loc)){
          var approvedPersonal=importApprovedRebase(k,loc,row.v),personalRaw=approvedPersonal&&approvedPersonal.raw;
          if(personalRaw==null)throw syncIssue('sync_confirm_missing','personal_import_rebase','개인 경기 메모를 합치지 못했습니다');
          if(personalRaw!==loc){if(!personalWrite(k,personalRaw,loc))throw syncIssue('sync_local_changed','personal_import_write','새 개인 편집을 확인했습니다');applied++;loc=personalRaw;}
          plan={action:'push',raw:loc,cupd:row.cupd};
        }
        if(!plan)plan=personalPlan(ctx,k,loc,row,confirmed);
        if(plan.action==='review'){
          writes.push(outboxMarkForOwner(ctx.uid,pwid,k,hash(loc),'personal-conflict'));return;
        }
        if(plan.action==='push'){
          /* 받기·이미 같은 문서·변경 없는 문서는 전송 크기로 막지 않는다.
             큰 한 키는 원문과 대기를 남기고, 다른 개인 자료의 서버 확인은 계속한다. */
          if(plan.raw.length>PERSONAL_MAXLEN){
            oversized.push(k);writes.push(outboxMarkForOwner(ctx.uid,pwid,k,hash(plan.raw),'personal-size'));return;
          }
          var req={workspace_id:pwid,k:k,v:plan.raw,cupd:now};
          if(plan.missing)req._casMissing=true;else req._casCupd=plan.cupd;
          pushRows.push(req);candidates[k]=plan.raw;
          writes.push(outboxMarkForOwner(ctx.uid,pwid,k,hash(plan.raw),'personal-push'));return;
        }
        if(plan.action==='pull'){
          if(!personalWrite(k,plan.raw,loc))throw syncIssue('sync_local_changed','personal_pull_write','개인 자료를 받는 동안 새 편집을 확인했습니다');
          applied++;
        }
        if(plan.action==='pull'||plan.action==='equal')accepted[k]={raw:plan.raw,cupd:plan.cupd};
      });}catch(planError){return Promise.all(writes.map(function(p){return Promise.resolve(p).catch(function(){});})).then(function(){throw planError;});}
      /* 개인 채널도 기존 CAS 통로로 원문을 보낸다. 큰 키를 합쳐 일괄 덮어쓰지 않는다. */
      /* 로컬 비교 저장과 outbox를 먼저 끝낸다. 거부/실패 후보의 hash를 meta에
         미리 넣지 않고 서버가 확인한 행만 accepted에 넣는다. */
      return Promise.all(writes).then(function(){
        requireCurrent('personal_write_done');
        if(writeGuards.some(function(g){return g.stale;}))throw syncIssue('sync_local_changed','personal_write_stale','개인 자료에 새 편집이 있습니다');
        return Promise.all(pushRows.map(function(req){return currentValueForKey(req.k).then(function(raw){
          if(raw!==candidates[req.k])throw syncIssue('sync_local_changed','personal_push_stale','개인 자료에 새 편집이 있습니다');
        });}));
      }).then(function(){
        requireCurrent('personal_push');
        return kvPushRows(at,pushRows,function(sent){(sent||[]).forEach(function(req){accepted[req.k]={raw:req.v,cupd:req.cupd};});},'personal_push',current);
      }).then(function(){
        requireCurrent('personal_push_done');
        if(pushRows.some(function(req){return !accepted[req.k]||accepted[req.k].raw!==req.v;}))
          throw syncIssue('sync_confirm_missing','personal_push_confirm','개인 자료의 서버 저장을 확인하지 못했습니다');
        /* 다른 키의 최신 meta를 보존하고 이 회차의 확정 키만 반영한다. */
        var m=meta(),target=team?(m.p=m.p||{}):m;target.h=target.h||{};target.c=target.c||{};
        Object.keys(accepted).forEach(function(k){target.h[k]=hash(accepted[k].raw);target.c[k]=accepted[k].cupd;});
        setMetaExact(m);
        Object.keys(accepted).forEach(function(k){personalReviewClear(ctx,k);});
        /* 이전 확정 hash가 우연히 같더라도 이번에 못 보낸 키는 ACK하지 않는다. */
        var ackHashes=Object.assign({},target.h);oversized.forEach(function(k){delete ackHashes[k];});
        return outboxAckPersonal(pwid,{p:{h:ackHashes}},current);
      }).then(function(){
        requireCurrent('personal_ack_done');
        if(oversized.length){
          var sizeError=syncIssue('sync_personal_size','personal_size','개인 자료가 커서 올리지 못했습니다');
          sizeError.psPersonalKeys=oversized.filter(function(k){return Object.prototype.hasOwnProperty.call(PERSONAL,k)&&PERSONAL[k]===1;});
          throw sizeError;
        }
        personalIssue=null;return applied;
      });
    });
  }).catch(function(e){
    syncDiagnostic('personal-channel',e);
    if(current()){
      var info=classifySyncError(e),issueKeys=info.code==='sync_personal_size'&&Array.isArray(e&&e.psPersonalKeys)?e.psPersonalKeys:[];
      personalIssue={uid:ctx.uid,wid:ctx.wid,code:info.code,at:Date.now(),keys:Object.keys(PERSONAL).filter(function(k){return issueKeys.indexOf(k)>=0;})};
      try{window.dispatchEvent(new CustomEvent('ps-sync-state'));}catch(_){}
      return outboxFail(pwid,info).then(function(){throw e;});
    }
    throw e;
  });
}
/* 1.504 — 충돌 사본 청소: 밀려난 서버본은 ps_sync_conflict_<키>에 남겨 두는데, 알림 목록에서 빠진 뒤에도
   영영 남아 localStorage를 잠식한다.
   알림 목록에 없고 14일이 지난 사본은 지운다. 목록에 살아 있는 것은 건드리지 않는다. */
function pruneConflictCopies(){
  try{
    var live={}; (conflictList()||[]).forEach(function(c){ if(c&&c.k)live[c.k]=1; });
    var stamps={}; try{ stamps=JSON.parse(localStorage.getItem('ps_sync_conf_seen')||'{}')||{}; }catch(_){ stamps={}; }
    var now=Date.now(), TTL=12096e5, keep={}, removed=0;
    for(var i=localStorage.length-1;i>=0;i--){
      var k=localStorage.key(i); if(!k||k.indexOf('ps_sync_conflict_')!==0)continue;
      var key=k.slice('ps_sync_conflict_'.length);
      if(live[key]){ keep[key]=stamps[key]||now; continue; }      /* 아직 알림에 살아 있음 */
      var seen=stamps[key]||now;
      if(now-seen>TTL){ try{ localStorage.removeItem(k); removed++; }catch(_){} }
      else keep[key]=seen;
    }
    try{ localStorage.setItem('ps_sync_conf_seen',JSON.stringify(keep)); }catch(_){}
    return removed;
  }catch(_){ return 0; }
}
/* 서버가 경기 연결 필드 한 행만 거부했을 때 다음 **새 회차**가 그 서버 raw를
   반드시 받게 한다. 실패 회차의 m은 부분 성공을 포함한 임시본이라 절대 저장하지 않는다. */
function rejectedMatchRetry(e,wid){
  var keys=(e&&Array.isArray(e.psRejectedKeys))?e.psRejectedKeys.filter(function(k,i,a){return a.indexOf(k)===i;}):[];
  /* 2.587 — **일정(process_coach_v1)도 같은 길로**(사용자 "워크스페이스 전환이 안된다" — 서버 기록으로 확인한 원인).
     서버 계보 가드(1.644)는 낡은 base 위의 일정 커밋을 **옛 값·옛 cupd 그대로** 돌려보낸다. 기기는 «서버가 더 새롭다» 는
     신호(cupd)를 못 받아 같은 base 로 또 올리고 또 거부된다.
     경기와 똑같이 그 키의 c 를 0 으로 내려 다음 회차가 서버 원문을 **반드시** 받아 병합(MERGE_KEYS, h 는 남겨 병합 가드 통과)한 뒤
     새 base 위에서 다시 올리게 한다. forceSync(preswitch) 는 두 번까지 재시도하므로 전환도 이 길로 풀린다. */
  /* 2.715 — 선수단·스카우트도 같은 길. 서버 모양 가드(2.681)가 거부하면 기기는 «못 올렸어요 · 팀 것이 더 새로워요»만 띄운 채
     같은 값을 영원히 다시 올렸다(9/8 풋볼A 18:44·18:45·18:50 세 번 거부, 기기 화면은 계속 90명). c 를 0 으로 내리면 다음 회차가
     서버 원문을 받아 COPIES_OFF «팀 것이 정본»(2.678)으로 이 기기를 맞춘다. */
  var RETRY={cs_team_matches_v1:1,process_coach_v1:1,cs_squad_v1:1,scout_tool_v1:1};
  if(!keys.length||keys.some(function(k){return !RETRY[k];}))return null;
  var latest=meta();latest.c=latest.c||{};keys.forEach(function(k){latest.c[k]=0;});setMeta(latest);
  return {serverRejected:keys,pending:pendingInfo(wid).count};
}
/* Reconciliation still requires a server ACK. */
var autosaveRunner=null,autosaveJournals={},autosaveArchiveState={owner:'',count:0},autosaveRemembered={};
function autosaveEnabled(){return !!(window.PSAutosaveRuntime&&window.PSAutosaveMerge&&window.PSAutoSaveJournal&&window.storage&&window.storage.keys);}
function autosaveContext(wid){
  var c=holdConflictContext();if(!c)return null;
  wid=String(wid||c.wid);if(wid!==c.wid&&wid!==String(personalWid()||''))return null;
  return {uid:c.uid,wid:wid,seal:JSON.stringify([c.seal,c.wid,c.switchSeal,c.switchEpoch,permsRaw(),(activeWsObj()||{}).role]),epoch:c.epoch};
}
function autosaveCanRead(wid,k){
  try{
    var c=autosaveContext(wid),ss=getSess(),pw=String(personalWid()||''),w=activeWsObj();
    if(!c||!ss||!autosaveKnownKey(k))return false;
    wid=String(wid||activeWs());
    if(PERSONAL[k])return !!pw&&wid===pw;
    if(wid===pw){
      if(isIdpPrivateKey(k))return k==='cs_idp_v1_'+ss.uid;
      if(isIdpPubKey(k))return k==='cs_idp_pub_v1_'+ss.uid;
      return true;
    }
    if(wid!==String(activeWs())||!w||w.kind!=='team')return false;
    var p=JSON.parse(permsRaw()||'null'),me=p&&p.members&&p.members[ss.uid];
    var role=w.role==='owner'?'admin':((me&&me.role)||(p&&p.defaultRole)||'player');
    var executive=role==='admin'||role==='executive',staff=role==='staff';
    if(isIdpPrivateKey(k))return k==='cs_idp_v1_'+ss.uid||executive||staff;
    if(k==='cs_scout_targets_v1')return executive;
    if(PLAYER_BLIND.indexOf(k)>=0||isItemKey(k)){
      if(executive||staff)return true;
      var sc=k==='cs_meet_sit_v1'?'board':'team';
      return !!(me&&Array.isArray(me.scopes)&&me.scopes.indexOf(sc)>=0);
    }
    return true;
  }catch(_){return false;}
}
function autosaveJournal(wid){
  var c=autosaveContext(wid);if(!c)throw syncIssue('sync_workspace_changed','autosave_owner','저장 중 계정이나 팀이 바뀌었습니다');
  var key=c.uid+':'+c.wid;
  if(!autosaveJournals[key]){
    var raw=PSAutoSaveJournal.create({storage:window.storage,hash:hash,context:function(){return autosaveContext(wid);}}),safe={};
    function allowed(k){if(!autosaveCanRead(wid,k))throw syncIssue('sync_permission','autosave_access','자료 접근 권한이 바뀌었습니다');}
    ['base','remember','capture','archive'].forEach(function(name){safe[name]=function(){
      var args=arguments,k=args[1];allowed(k);return raw[name].apply(raw,args).then(function(value){allowed(k);return value;});
    };});
    safe.list=function(ctx,strict){return raw.list(ctx).then(function(rows){
      if(strict){rows.forEach(function(r){allowed(r.k);});return rows;}
      return rows.filter(function(r){return autosaveCanRead(wid,r.k);});
    });};
    safe.ids=raw.ids;
    safe.read=function(ctx,id,indexing){return raw.read(ctx,id).then(function(value){
      if(value&&autosaveCanRead(wid,value.metadata.k))return value;
      if(indexing)return value?false:null;
      throw syncIssue('sync_permission','autosave_read','보관 원문을 확인할 수 없습니다');
    });};
    autosaveJournals[key]=safe;
  }
  return autosaveJournals[key];
}
function autosaveVersion(wid,k){
  var m=meta(),part=PERSONAL[k]&&isTeamWs()?m.p||{}:m;
  return {h:(part.h||{})[k]||'',c:(part.c||{})[k]||0};
}
function autosaveKnownKey(k){return KEYS.indexOf(k)>=0||isItemKey(k)||isIdpPrivateKey(k)||isIdpPubKey(k);}
function autosaveConfirmed(){
  var c=autosaveContext();if(!c)return [];
  var m=meta(),out=[],parts=[{wid:c.wid,meta:m}];
  if(isTeamWs()&&personalWid())parts.push({wid:personalWid(),meta:m.p||{}});
  parts.forEach(function(p){Object.keys(p.meta.h||{}).forEach(function(k){
    if(!autosaveCanRead(p.wid,k)||(PERSONAL[k]&&p.wid!==personalWid()))return;
    var h=p.meta.h[k],v=(p.meta.c||{})[k],id=c.uid+':'+p.wid+':'+k;
    if(!h||!Number.isFinite(v)||v<0||autosaveRemembered[id]===h+':'+v)return;
    out.push({k:k,wid:p.wid,h:h,c:v});
  });});return out;
}
function autosavePending(){
  var c=autosaveContext();if(!c)return [];
  var out=holdList().filter(function(r){return r.kind!=='item-delete'&&autosaveCanRead(c.wid,r.k);}).map(function(r){
    return Object.assign({},r,{wid:c.wid,channel:'team',token:JSON.stringify(r)});
  });
  personalReviewList().forEach(function(r){if(!autosaveCanRead(r.wid,r.k))return;out.push(Object.assign({},r,{channel:'personal',token:JSON.stringify(r)}));});
  return out;
}
function autosaveReviewCurrent(review){return autosavePending().some(function(r){return r.channel===review.channel&&r.wid===review.wid&&r.k===review.k&&r.token===review.token;});}
function autosavePrepare(review,plan,base,local,row){
  if(itemsStaleAPI().fenced(review.k))return null;
  if(/^remote-/.test(plan.reason||''))return null;
  // Unapproved bulk-emptying is not an ordinary user edit. Preserve both
  // originals and keep the confirmed document, rather than guessing a delete.
  var bulk=review.channel==='team'&&review.kind!=='conflict';
  if(review.k==='cs_player_del_v1'||review.k===MATCH_DEL_KEY){
    // Deletion markers are monotonic across ordinary automatic saves. Removing
    // an old marker is reserved for the explicit restoration workflow.
    try{
      var lm=JSON.parse(local),rm=JSON.parse(row.v),tombs=Object.create(null);
      if(!lm||!rm||Array.isArray(lm)||Array.isArray(rm)||typeof lm!=='object'||typeof rm!=='object')return null;
      var valid=true;[rm,lm].forEach(function(map){Object.keys(map).forEach(function(id){
        var at=map[id];if(!id||!Number.isFinite(at)||at<=0){valid=false;return;}
        tombs[id]=Math.max(tombs[id]||0,at);
      });});
      if(!valid)return null;
      var tombRaw=JSON.stringify(tombs);
      return {raw:tombRaw,needsArchive:local!==row.v,reason:'deletion-markers-preserved'};
    }catch(_){return null;}
  }
  if(isItemKey(review.k)){
    var remote;try{remote=JSON.parse(row.v);}catch(_){return null;}
    if(!remote||typeof remote!=='object'||Array.isArray(remote)||(!remote._del&&remote.id!==review.k.slice(ITEMP.length)))return null;
    if(itemsDeletedLive(review.k,local)){if(!remote._del)return null;return {raw:row.v,needsArchive:local!==row.v,reason:'deleted-player-copy'};}
  }
  // IDP's established merge also preserves local image notes and feedback
  // history. Its cloud projection remains enforced by the ordinary transport.
  if(isIdpPrivateKey(review.k)||isIdpPubKey(review.k)){
    if(!idpRawMergeable(review.k,row.v))return null;
    if(bulk)return {raw:row.v,needsArchive:local!==row.v,reason:'unapproved-bulk-change'};
    var merged=typeof base==='string'?idpMergeRaw(review.k,base,local,row.v,isTeamWs()):null;
    if(merged)return {raw:merged.local,needsArchive:plan.needsArchive||idpMergeNeedsReview(merged),reason:'idp-concurrent-edit'};
    if(!idpRawMergeable(review.k,row.v))return null;
  }
  if(review.k===SCHEDULE_KEY){
    if(scheduleHeld()||!scheduleReadyRaw(row.v,true))return null;
    var normalized=normalizeCoachDocument(row.v);if(!normalized)return null;
    // Existing date-aware merging already handles trusted schedule ancestors.
    // A legacy draft without one is kept in full before the server calendar is used.
    return {raw:normalized,needsArchive:local!==row.v,reason:'schedule-concurrent-edit'};
  }
  if(bulk)return {raw:row.v,needsArchive:local!==row.v,reason:'unapproved-bulk-change'};
  return plan;
}
function autosaveApply(review,expected,candidate,row,current,version){
  current();if(!autosaveReviewCurrent(review))return Promise.resolve(false);
  var guard={stale:false,skipIdpStrip:true},writes=[];
  if(!kvWrite(review.k,candidate,writes,expected,guard,current))return Promise.resolve(false);
  return Promise.all(writes).then(function(){
    current();if(guard.stale)return false;
    return currentValueForKey(review.k).then(function(raw){
      current();var latest=autosaveVersion(review.wid,review.k);
      if(raw!==candidate||latest.h!==version.h||latest.c!==version.c||!autosaveReviewCurrent(review))return false;
      var m=meta(),target=review.channel==='personal'&&isTeamWs()?(m.p=m.p||{}):m,baseMeta=JSON.parse(JSON.stringify(target));
      target.h=target.h||{};target.c=target.c||{};
      // This acknowledges only the body read from the server. A merged local
      // draft remains dirty and in the outbox until the next conditional push.
      target.h[review.k]=hash(row.v);target.c[review.k]=row.cupd;
      if(isIdpPrivateKey(review.k)||isIdpPubKey(review.k))return syncIdpBaseSet(review.k,row.v,hash(row.v),row.cupd,review.wid,baseMeta).then(function(){
        current();return currentValueForKey(review.k).then(function(rawNow){
          current();var vNow=autosaveVersion(review.wid,review.k);
          if(rawNow!==candidate||vNow.h!==version.h||vNow.c!==version.c||!autosaveReviewCurrent(review))return false;
          var fresh=meta(),part=review.channel==='personal'&&isTeamWs()?(fresh.p=fresh.p||{}):fresh;
          part.h=part.h||{};part.c=part.c||{};part.h[review.k]=hash(row.v);part.c[review.k]=row.cupd;
          setMetaExact(fresh);return true;
        });
      });
      setMetaExact(m);return true;
    });
  }).then(function(ok){
    if(!ok)return false;current();if(!autosaveReviewCurrent(review))return false;
    if(review.channel==='personal')personalReviewClear(personalContext(),review.k);
    else holdConflictWrite(holdList().filter(function(r){return !(r.k===review.k&&JSON.stringify(r)===review.token);}));
    if(isItemKey(review.k))try{localStorage.setItem('ps_items_rev',String(Date.now()));}catch(_){}
    if(review.k===MATCH_KEY)matchReadyInvalidate();
    return outboxMarkForOwner(getSess().uid,review.wid,review.k,hash(candidate),'autosave-rebase').then(function(){current();onApplied('autosave-rebase',1);return true;});
  });
}
function autosaveRecoveryContext(){var c=autosaveContext();return c?JSON.stringify([c.uid,c.wid,c.seal,c.epoch,personalWid()]):null;}
function autosaveArchiveList(strict){
  var c=autosaveContext();if(!c)return Promise.resolve([]);var owner=autosaveRecoveryContext();
  var scopes=[c.wid],p=personalWid();if(p&&p!==c.wid)scopes.push(p);
  return Promise.all(scopes.map(function(wid){var ctx=autosaveContext(wid);return autosaveJournal(wid).list(ctx,strict).then(function(rows){return rows.filter(function(r){return r.reason!=='items-stale-resolved';}).map(function(r){return Object.assign({},r,{wid:wid});});});})).then(function(lists){
    if(autosaveRecoveryContext()!==owner)throw new Error('autosave_owner_changed');
    return [].concat.apply([],lists).sort(function(a,b){return b.at-a.at;});
  });
}
function autosaveRefreshArchives(){
  var c=autosaveContext();if(!c){autosaveArchiveState={owner:'',count:0};return Promise.resolve();}var owner=c.uid+':'+c.seal;
  return autosaveArchiveList().then(function(rows){var now=autosaveContext();if(now&&now.uid+':'+now.seal===owner)autosaveArchiveState={owner:owner,count:rows.length,rev:hash(JSON.stringify(rows.map(function(r){return [r.wid,r.id];})))};});
}
var autosaveRecoveryUI=null;
function autosaveRecovery(){
  if(!autosaveEnabled()||!window.PSAutosaveRecoveryUI)return;
  if(!autosaveRecoveryUI)autosaveRecoveryUI=PSAutosaveRecoveryUI.connect({
    context:autosaveRecoveryContext,label:keyLabel,list:autosaveArchiveList,
    scope:autosaveContext,allowed:autosaveCanRead,journal:autosaveJournal,items:itemsStaleAPI,
    flush:function(){return _itemsPatchFailures.length||_itemsWritingN?itemsWriteFlush:null;}
  });
  return autosaveRecoveryUI;
}
window.PSAutosaveRecovery={
  open:function(){var api=autosaveRecovery();if(api)return api.open();},
  backup:async function(){var api=autosaveRecovery();if(!api)throw new Error('autosave_unavailable');return api.backup();}
};
function autosaveSyncRun(reason){
  if(!autosaveEnabled())return syncNowCore(reason);
  if(!autosaveRunner)autosaveRunner=PSAutosaveRuntime.create({
    context:autosaveContext,hash:hash,read:currentValueForKey,version:autosaveVersion,confirmed:autosaveConfirmed,
    journal:function(wid){var j=autosaveJournal(wid);function remembered(method,ctx,k,raw,h,c){return j[method](ctx,k,raw,h,c).then(function(value){autosaveRemembered[ctx.uid+':'+wid+':'+k]=h+':'+c;return value;});}return {base:j.base,archive:j.archive,
      remember:function(ctx,k,raw,h,c){return remembered('remember',ctx,k,raw,h,c);},
      capture:function(ctx,k,raw,h,c){return remembered('capture',ctx,k,raw,h,c);}};},
    pending:autosavePending,reviewCurrent:autosaveReviewCurrent,plan:PSAutosaveMerge.plan,prepare:autosavePrepare,apply:autosaveApply,
    legacyBase:function(wid,k,v){var b=syncBaseGet(k,wid);return typeof b==='string'&&v.h&&hash(b)===v.h?b:null;},
    remote:function(wid,keys){return ensureToken().then(function(at){if(!at)throw syncIssue('sync_auth','autosave_token','로그인 확인이 필요합니다');return kvPullValues(at,wid,keys);});},
    core:syncNowCore,
    fail:function(e){var info=/Owner|owner_changed/.test(String(e&&e.message))?{code:'sync_workspace_changed',stage:'autosave'}:classifySyncError(e);
      var failedUid=(getSess()||{}).uid,failedWid=activeWs();
      if(!(lastIssue&&lastIssue.code==='sync_storage'&&lastIssue.uid===failedUid&&lastIssue.wid===failedWid))lastIssue={code:info.code,stage:info.stage||'autosave',at:Date.now(),uid:failedUid,wid:failedWid};syncDiagnostic('autosave',e);return {error:'자동 저장을 완료하지 못했습니다',code:info.code};},
    notify:function(){autosaveRefreshArchives().then(function(){try{window.dispatchEvent(new CustomEvent('ps-sync-state'));}catch(_){};}).catch(function(e){syncDiagnostic('autosave-archive-list',e);});}
  });
  return autosaveRunner.run(reason);
}
function syncNow(reason){
  var lockWid=activeWs();
  if(importSyncLock){
    if((reason==='team-section-import'||reason==='team-section-preflight'||reason==='history-restore-preflight'||reason==='history-restore')&&lockWid===importSyncWid)return syncNowCore(reason);
    return Promise.resolve({skip:1,importLocked:1});
  }
  if(lockWid&&navigator.locks&&navigator.locks.request){
    return navigator.locks.request('process-studio-sync-'+lockWid,{mode:'exclusive'},function(){
      var own=cacheOwner(),ss=getSess();
      if(String(activeWs()||'')!==String(lockWid)||!own||String(own.wid||'')!==String(lockWid)||!ss||String(own.uid||'')!==String(ss.uid||''))return {skip:1,workspaceChanged:1};
      return autosaveSyncRun(reason);
    });
  }
  return autosaveSyncRun(reason);
}
function syncNowCore(reason){
  if(busy) return Promise.resolve({skip:1});
  var s=getSess(); if(!s) return Promise.resolve({noauth:1});
  /* uid+워크스페이스 소유권 확인 전에는 pull도 push도 하지 않는다.
     특히 다른 계정의 로컬 캐시를 새 개인 공간으로 push하는 경로를 여기서 끝낸다. */
  if(!dataUnlocked()) return Promise.resolve({locked:1,noauth:1});
  var wid=activeWs(); if(!wid){ return loadWorkspaces().then(function(){ var w2=activeWs(); return w2?syncNow(reason):{nows:1}; }); }
  var otherSwitch=workspaceSwitchGuardRead();
  if(otherSwitch&&String(otherSwitch.token||'')!==String(localSwitchToken||''))
    return Promise.resolve({skip:1,workspaceSwitching:1});
  var roundSignOutEpoch=signOutEpoch,roundOwnerSeal='',roundSwitchSeal=workspaceSwitchGuardRaw(),roundSwitchEpoch=workspaceSwitchEpochRaw();
  try{roundOwnerSeal=String(localStorage.getItem(OWNERKEY)||'');}catch(_){}
  var observationOwner=null;try{observationOwner=syncObservationContext();}catch(_){}
  var syncBaseMetaSnapshot=meta();
  if(navigator.onLine===false){
    var po=pendingInfo(wid);
    setStatus(po.count?('오프라인이에요 · 이 기기에 '+po.count+'건 안전하게 있어요'):'오프라인이에요 · 이 기기에 저장돼요');
    try{renderUI();}catch(_){}
    return Promise.resolve({offline:1,pending:po.count});
  }
  var valueRound=null;try{valueRound=syncValueBegin();}catch(_){}
  busy=true; rosterSyncMark=null; setStatus('올리는 중…');
  var roundHid0=syncHiddenSeq,roundT0=Date.now(),roundP0=0;try{roundP0=performance.now();}catch(_){}   /* 2.916 — 숨김·잠자기 판정 */
  lastRoundStartAt=roundT0;   /* 2.918 — 주기 회차가 최근 회차(편집·실시간·보기)를 보고 건너뛴다 */
  try{ clearTimeout(busyDog); }catch(_){} busyDog=setTimeout(function(){ busy=false; }, 25000);   /* 워치독: fetch가 응답 없이 멈춰도 25초 뒤 busy 해제(전체 동기화 영구 정지 방지) */
  /* iframe storage 이벤트를 받아 parent IDB에 미러링하던 쓰기가 끝난 뒤 preload한다. */
  var sharedReady=(window.PSStorage&&PSStorage.sharedReady)?PSStorage.sharedReady():Promise.resolve(true);
  /* 3.055 — «자료 확인»에 걸린 선수의 수정(items_patch_unconfirmed · sync_storage = 확인 대기 held)은 그 선수만 기다린다.
     예전엔 이 실패가 회차 입구에서 그대로 던져져 일정·경기·보관함까지 모든 주고받기가 멈췄다 — 운영자 아이패드(풋볼A)가
     선수 확인 5건을 남긴 채 3.047 내내 회차를 한 번도 못 끝내 보관함이 비어 보였다. 그 수정은 계속 재시도 목록에 남고
     (itemsWriteBusy 참 — 대기 확인 칸은 그대로 «대기»), 확인을 마치면 다음 회차의 flush 가 다시 올린다. 다른 실패는 예전처럼 회차를 멈춘다. */
  return Promise.resolve(sharedReady).then(function(){return itemsWriteFlush(true).catch(function(e){
    if(e&&e.psCode==='sync_storage'&&e.psStage==='items_patch_unconfirmed'){syncDiagnostic('items-held-round',e);return true;}
    throw e;
  });}).then(function(){return syncBasePrimeAll(wid,syncBaseMetaSnapshot);}).then(function(){return ensureToken();}).then(function(at){
    if(!at){ busy=false; try{ clearTimeout(busyDog); }catch(_){} return {noauth:1}; }
    try{ usagePing(at); }catch(_){}
    /* 1.631 — 서버 권한 규칙이 항목 키를 아는지 하루 한 번 확인해 둔다(캐시).
       아래 항목 블록의 푸시 판정은 동기라, 여기서 미리 채워 두지 않으면 늘 '모름=안 올림'이 된다. */
    if(ITEMS_ACTIVE)try{ itemsServerCheck(); }catch(_){}
    /* 2단계 풀 — 평상시엔 메타(k,cupd)만 받고, 서버가 바뀐 키·로컬이 빈 키만 값(v)을 받는다.
       매번 값 전체를 내려받으면 (사용자 수 × 3분 주기)만큼 전송량이 쌓여 동시 사용 확장이 막힌다.
       값 없이 온 행은 아래 분기들이 row.v를 읽지 않는 조합(서버 변경 없음 + 로컬 존재)뿐이라 안전하다. */
    return kvMetaFetch(at,wid).then(function(r){
      if(!r.ok) throw syncHttpError('kv_meta',r.status);
      return r.json();
    /* 1.619 — 권한 문서를 IndexedDB 에서 먼저 확보한다. 아래 푸시 판정이 동기라
       여기서 못 채우면 새 기기가 fail-closed 에 걸려 정당한 스태프가 못 올린다. */
    }).then(function(metaRows){
      /* 1.633 — 누가 마지막으로 고쳤는지는 **서버가 말한 것만** 담는다(기기 사본은 뒤처져 있다) */
      try{ whoRemember(metaRows,wid); namesRefresh(wid); }catch(_){}
      return permsPrime().then(kvPreload).then(function(idbVals){ return [metaRows||[],idbVals]; }); })
      .then(function(pre){
      var metaRows=pre[0], idbVals=pre[1];
      var m0=meta(), needV=[],metaKeys={},dietSrc=null;
      try{var sl=localStorage.getItem(SCHEDULE_KEY);if(sl==null)sl=idbVals[SCHEDULE_KEY];if(typeof PSSchedBlob!=='undefined'&&PSSchedBlob.inline(sl))dietSrc=sl;}catch(e){dietSrc=null;}   /* 3.315 그림을 품은 옛 일정 사본 */
      metaRows.forEach(function(r0){if(r0&&r0.k)metaKeys[r0.k]=1;});
      lastServerKeys={wid:wid,at:Date.now(),keys:metaKeys};   /* 2.916 — «서버에 아예 없는 문서»와 «못 받은 문서»를 가르려고(IDP 선수 문서) */
      /* 2.750 — 전체 메타 목록에 없는 일정도 키를 직접 조회한다.
         목록 조회와 원문 조회 사이에 생긴 행은 받아들이고, 명시 조회가 빈 경우에만
         서버 부재로 확정한다(아직 조회하지 않음/목록 밖을 빈 일정으로 오해하지 않는다). */
      var scheduleMetaPresent=metaRows.some(function(r0){return r0&&r0.k===SCHEDULE_KEY;});
      if(KEYS.indexOf(SCHEDULE_KEY)>=0&&!scheduleMetaPresent)needV.push(SCHEDULE_KEY);
      var scoutMetaPresent=metaRows.some(function(r0){return r0&&r0.k===SCOUT_KEY;});
      if(KEYS.indexOf(SCOUT_KEY)>=0&&scoutWriteAllowed()&&!scoutMetaPresent)needV.push(SCOUT_KEY);
      /* A metadata list can omit an existing row (for example at a server row
         limit). Check locally present shared keys directly before treating them
         as new inserts; otherwise ignore-duplicates returns zero rows forever. */
      KEYS.forEach(function(k){
        if(PERSONAL[k]||metaKeys[k]||(k===SCOUT_KEY&&!scoutWriteAllowed()))return;
        var loc=idbBacked(k)?(idbVals[k]===undefined?null:idbVals[k]):localStorage.getItem(k);
        if(loc!=null&&needV.indexOf(k)<0)needV.push(k);
      });
      metaRows.forEach(function(r0){
        var k=r0.k;
        if(PERSONAL[k])return;   /* 2.744 — 개인 원문은 공통 개인 채널만 읽고 판정한다. */
        if(!ITEMS_ACTIVE&&isItemKey(k))return;
        /* 2.603 — 화면이 안 쓰는 키(KEYS·IDP 접두사 밖)는 값을 받지 않는다. bulkPush 가 남긴 8MB 줄을
           팀의 모든 기기가 회차마다 받았다(적용 루프는 무시하니 m.c[k] 가 안 올라가 매번 «바뀐 키»). */
        if(KEYS.indexOf(k)<0&&k.indexOf('cs_idp_v1_')!==0&&k.indexOf('cs_idp_pub_v1_')!==0&&!(ITEMS_ACTIVE&&isItemKey(k)))return;   /* 2.730 — 선수 행도 받는다 */
        if(k===SCOUT_KEY){
          if(!scoutWriteAllowed())return;
          var scoutIdb=idbVals[k]===undefined?null:idbVals[k],scoutMirror=localStorage.getItem(k);
          if(!keyReady(k,wid)||r0.cupd!==(m0.c[k]||0)||scoutIdb==null||scoutMirror!==scoutIdb||
             hash(scoutIdb)!==(m0.h[k]||''))needV.push(k);
          return;
        }
        /* 선수단 화면은 localStorage를 동기로 읽는다. IDB에 서버 확인본이
           있어도 거울이 없으면 원문을 다시 받아 빈 초기 명단 생성을 막는다. */
        if(k==='scout_tool_v1'&&localStorage.getItem(k)!==(idbVals[k]===undefined?null:idbVals[k])){needV.push(k);return;}
        if(k===MATCH_KEY){
          /* 준비 표는 localStorage를 동기로 읽는다. 워크스페이스 확인표가 없거나
             IDB 정본과 거울이 갈라졌다면 cupd가 같아도 서버 원문을 받아 두 저장소를 다시 맞춘다.
             준비 표가 있어도 서버 cupd가 바뀌었으면 반드시 v를 받아야 한다. 예전 코드의
             조기 return은 이 조건을 건너뛰어 undefined를 서버 원문처럼 쓰는 길을 만들었다. */
          var matchIdb=(idbVals[k]===undefined?null:idbVals[k]),matchMirror=null;
          try{matchMirror=localStorage.getItem(k);}catch(_){}
          if(!keyReady(k,wid)||matchMirror==null||matchIdb==null||matchMirror!==matchIdb||
             r0.cupd!==(m0.c[k]||0)||psCount(matchIdb)===0||importApproved(k,matchIdb))needV.push(k);
          return;
        }
        if(k===SCHEDULE_KEY){
          /* 1.644 — 일정은 화면이 localStorage 거울을, 동기화가 IDB를 함께 쓴다.
             iPad에서 둘이 다르거나 로컬 hash가 확정 hash와 다르면 cupd가 같아도
             서버 원문을 받아야 rev/base를 판단할 수 있다. 메타만 받고 밀어올리면
             서버 rev를 0으로 오해해 영구 재시도가 된다. */
          var idbLoc=(idbVals[k]===undefined?null:idbVals[k]),mirrorLoc=null;
          try{mirrorLoc=localStorage.getItem(k);}catch(_){}
          var effectiveLoc=(mirrorLoc!=null?mirrorLoc:idbLoc);
          var split=(mirrorLoc!=null&&idbLoc!=null&&mirrorLoc!==idbLoc);
          var sameSrv=(r0.cupd===(m0.c[k]||0));
          if(!keyReady(k,wid)||!sameSrv||mirrorLoc==null||idbLoc==null||split||dietSrc===effectiveLoc){ needV.push(k); return; }   /* 3.315 다이어트는 서버 원문과 같을 때만 */
          if(hash(effectiveLoc)!==(m0.h[k]||'')){
            /* 2.607 — 편집 중(로컬 dirty)에 서버 cupd 가 지난 확정과 같으면 서버 원문 = 마지막 확정 base(1.658, IDB). 그 base 의 hash 가
               확정 hash(m.h) 와 같을 때만 base 를 서버 원문으로 쓰고 다시 받지 않는다(가드는 수락 시 v 를 고쳐 쓰지 않는다 — lineage-guard 확인).
               base 가 없거나 hash 가 다르면(실패한 push 가 base 를 덮어쓴 경우 등) 예전대로 받는다. 편집 한 번에 회차마다 최대 2MB 를 다시 받던 길. */
            var sb=null; try{ sb=syncBaseGet(k); }catch(_){ sb=null; }
            if(sb!=null&&hash(sb)===(m0.h[k]||'')){ r0.v=sb; r0.__fromBase=1; }
            else needV.push(k);
          }
          return;
        }
        /* 2.742 첫 회차에는 내 private IDP 서버 원문을 한 번 받아 기준본을 세운다.
           팀 서버에 남은 구버전 imgNotes도 cupd가 그대로면 이 확인 없이는 발견·제거할 수 없다. */
        if(isIdpPrivateKey(k)&&s&&s.uid&&k!==IDP_PRIV_PREFIX+s.uid){
          var foreignLoc=null;try{foreignLoc=localStorage.getItem(k);}catch(_){}
          if(foreignLoc!=null&&hash(foreignLoc)!==(m0.h[k]||'')){needV.push(k);return;}
        }
        if(isIdpPrivateKey(k)&&s&&s.uid&&k===IDP_PRIV_PREFIX+s.uid&&!syncBaseHas(k,wid)){
          needV.push(k);return;
        }
        /* 공개 피드백도 2.742 업그레이드 뒤 첫 회차에 exact 기준본을 만든다.
           서버가 이 역할에 보여 준 행만 대상이므로 선수는 자기 공개본, 코치는 허용된 선수본만 받는다. */
        if(isIdpPubKey(k)&&!syncBaseHas(k,wid)){needV.push(k);return;}
        if(r0.cupd!==(m0.c[k]||0)){ needV.push(k); return; }
        var loc=null;
        if(idbBacked(k)) loc=(idbVals[k]===undefined?null:idbVals[k]);
        else { try{ loc=localStorage.getItem(k); }catch(_){} }
        if(loc==null) needV.push(k);   /* 로컬이 비었으면 서버본으로 복원해야 하니 값이 필요하다 */
        else if(typeof PSIdpPubWipe!=='undefined'&&PSIdpPubWipe.state(m0,k,loc,hash)==='rebuilt') needV.push(k);
        /* 1.573 — 로컬이 '빈 목록'이면 서버 값을 받아 대조한다(기억한 숫자보다 정확하다).
           빈 값 업로드는 바로 이 경우라, 이때만 값을 더 받는 비용은 싸다. */
        else if(psCount(loc)===0) needV.push(k);
        /* 2.973 — 고친 값이 마지막으로 확정한 개수보다 크게 줄었으면(bigDrop) 서버 원문을 받는다.
           2.626 은 «비움이 아니면 직전 팀 판본을 남기고 올린다(되돌리기 바)»인데, 그 판본(srvVal)은 이 회차에
           본문을 받았을 때만 있다. 2.599 부터 서버가 안 바뀐 키는 본문을 안 받고, 기준본(syncBase)은 일정·IDP 만
           있어서, 나머지 팀 키의 큰 삭제는 늘 «직전 판본 없음 → 보류»로 떨어졌고, 2.817 자동 재조정이 그 보류를
           «승인 안 된 대량 삭제»로 보고 서버 옛 판으로 되돌렸다(실측: 하위 폴더 있는 폴더를 지우면 5→2 →
           1.1초 뒤 목록 원상복구, 서버엔 아무것도 안 올라감). 큰 삭제가 있는 회차에만 받으므로 이그레스는 그대로다. */
        else if(hash(loc)!==(m0.h[k]||'')&&m0.n&&bigDrop(m0.n[k],psCount(loc))) needV.push(k);
        else if(ITEMS_ACTIVE&&isItemKey(k)&&itemsDeletedLive(k,loc))needV.push(k); /* 삭제 기록과 엇갈리는 live 원문은 자동 재업로드 전에 검토 */
        /* 메뉴 파일 승인 원문은 서버 최신 raw 위에 해당 projection만 다시 얹는다.
           cupd가 같아도 v를 생략하면 CAS rebase를 시작할 수 없어 영구 대기가 된다. */
        else if(importApproved(k,loc)) needV.push(k);
      });
      return Promise.all([kvPullValues(at,wid,needV,valueRound),dietSrc?PSSchedBlob.diet(dietSrc,schedStrip,blobCacheSet):null]).then(function(fp){
        var full=fp[0],fv={}; (full||[]).forEach(function(r0){ fv[r0.k]=r0; });
        /* meta 조회 뒤 해당 행이 지워지면 full 조회에서 빠질 수 있다.
           그때 meta-only 행을 원문으로 오해하지 않도록 요청 여부를 다음 단계에 건네준다. */
        var complete=metaRows.map(function(r0){ return fv[r0.k]||r0; });
        needV.forEach(function(k){if(!metaKeys[k]&&fv[k]){complete.push(fv[k]);metaKeys[k]=1;}});
        return [complete,idbVals,needV.indexOf(MATCH_KEY)>=0,needV.indexOf(SCHEDULE_KEY)>=0,needV.indexOf(SCOUT_KEY)>=0,fp[1]];
      });
    }).then(function(pair){
      var rows=pair[0], idbVals=pair[1];
      var matchFullRequested=!!pair[2];
      var scheduleFullRequested=!!pair[3];
      var scoutFullRequested=!!pair[4];
      var scheduleDiet=pair[5]||null;   /* 3.315 {from:옛 사본, v:참조만 남긴 같은 문서} */
      var srv={}; (rows||[]).forEach(function(r0){ srv[r0.k]=r0; });
      var libraryRoundStarted=false;   /* 3.056 — 이 회차가 보관함 단계에 들어갔나(실패 뒤 보관함만 따로 돌릴지 판정) */
      var m=meta(), pushRows=[], teamPushCandidates={},confirmedPushKeys={}, idpBaseNext={},idpPushCandidate={},idpPushConfirmed={},idpLocalStage={},idpCommitDone=false, applied=0, skippedBig=0, skippedKeys=[], heldKeys=itemsStaleAPI().keys(), dependencyDeferredKeys=[], permDeniedKeys=[], now=Date.now(), writes=[], itemsApplied=0,itemsObservedChanged=false,matchReadyBlocked=false;
      var idpMetaBefore={h:{},c:{},n:{}};Object.keys(m.h||{}).forEach(function(k){idpMetaBefore.h[k]=m.h[k];});Object.keys(m.c||{}).forEach(function(k){idpMetaBefore.c[k]=m.c[k];});Object.keys(m.n||{}).forEach(function(k){idpMetaBefore.n[k]=m.n[k];});
      function roundWorkspaceCurrent(){
        var own=cacheOwner(),ss=getSess(),seal='',liveSwitch=workspaceSwitchGuardRead();try{seal=String(localStorage.getItem(OWNERKEY)||'');}catch(_){}
        var switchOk=!liveSwitch||String(liveSwitch.token||'')===String(localSwitchToken||'');
        return roundSignOutEpoch===signOutEpoch&&dataUnlocked()&&!!ss&&String(ss.uid||'')===String(s.uid||'')&&
          String(activeWs()||'')===String(wid)&&!!own&&String(own.wid||'')===String(wid)&&
          String(own.uid||'')===String(s.uid||'')&&seal===roundOwnerSeal&&switchOk&&
          workspaceSwitchGuardRaw()===roundSwitchSeal&&workspaceSwitchEpochRaw()===roundSwitchEpoch;
      }
      function requireRoundWorkspace(stage){if(roundWorkspaceCurrent())return true;throw syncIssue('sync_workspace_changed',stage||'workspace_guard','동기화 중 작업 공간이 바뀌었습니다');}
      requireRoundWorkspace('round_apply');
      /* 경기 ready는 “로컬 두 사본이 같다”가 아니라 이 회차가 어떤 원문을
         서버로부터 받았거나 서버에 올렸는지까지 포함한다. undefined는 미해결,
         null은 서버에 행이 없음을 확인한 상태, string은 확인할 exact raw다. */
      var matchMetaBefore={h:m.h[MATCH_KEY],c:m.c[MATCH_KEY],n:m.n[MATCH_KEY],base:syncBaseGet(MATCH_KEY)};
      var matchResolutionPlanned=false,matchResolved=false,matchExpectedRaw,matchPushPlanned=false,matchTouched=false,matchWriteGuards=[],matchNewerRetry=false;
      var scheduleGuard={stale:false},schedulePushExpected=null,scheduleMetaBefore=null,scheduleAppliedPlanned=0,scheduleDeferred=false,scheduleMetaRestored=false,schedulePushHeld=false,scheduleDependencyBlocked=false,scheduleDependencyRetry=false;
      var scheduleExpectedRaw,scheduleObserved=false,schedulePushConfirmed=false,schedulePushRow=null;
      var scoutStage=null;
      function deferScout(stage){
        if(dependencyDeferredKeys.indexOf(SCOUT_KEY)<0)dependencyDeferredKeys.push(SCOUT_KEY);
        if(scoutStage){
          ['h','c','n'].forEach(function(part){var old=idpMetaBefore[part][SCOUT_KEY];if(old===undefined)delete m[part][SCOUT_KEY];else m[part][SCOUT_KEY]=old;});
          applied=Math.max(0,applied-(scoutStage.applied||0));scoutStage.applied=0;scoutStage.deferred=true;
        }
        m.r=m.r||{};delete m.r[SCOUT_KEY];if(roundWorkspaceCurrent())scoutReadyInvalidate();
        pushRows=pushRows.filter(function(r){return r.k!==SCOUT_KEY;});
        if(stage)syncDiagnostic(stage,new Error('후보 자료를 다시 확인한 뒤 동기화합니다'));
      }
      function scoutPushCurrent(){
        if(!scoutStage||scoutStage.deferred)return true;
        return roundWorkspaceCurrent()&&scoutWriteAllowed()&&!scoutStage.guard.stale&&localStorage.getItem(SCOUT_KEY)===scoutStage.raw;
      }
      function commitScoutReady(){
        if(!scoutStage||scoutStage.deferred)return true;
        if(!scoutPushCurrent()||scoutStage.push&&!scoutStage.confirmed){deferScout('scout-confirm-pending');return true;}
        return scoutReadyCommit(m,scoutStage.raw,s.uid,wid,roundOwnerSeal,roundWorkspaceCurrent);
      }
      function invalidateScheduleReadyLocal(){
        m.r=m.r||{};delete m.r[SCHEDULE_KEY];scheduleReadyInvalidate();
      }
      function commitIdpBasesAndMeta(){
        requireRoundWorkspace('idp_base_commit');
        var missing=Object.keys(idpPushCandidate).filter(function(k){return !Object.prototype.hasOwnProperty.call(idpPushConfirmed,k);});
        if(missing.length){var ce=syncIssue('sync_confirm_missing','idp_base_commit','IDP push confirmation missing');ce.psRejectedKeys=missing;throw ce;}
        Object.keys(idpPushConfirmed).forEach(function(k){idpBaseNext[k]=idpPushConfirmed[k];});
        var keys=Object.keys(idpBaseNext);
        /* IDP 기준본이 없는 회차에는 unrelated provisional meta를 여기서 조기 확정하지 않는다. */
        if(!keys.length){idpCommitDone=true;return Promise.resolve(true);}
        /* 먼저 current+previous envelope를 IDB에 검증 저장하고, 그 뒤 meta를 exact 저장한다.
           중간 실패/종료 시 persisted meta와 맞는 previous가 남아 다음 회차가 안전하게 고른다. */
        return Promise.all(keys.map(function(k){return syncIdpBaseSet(k,idpBaseNext[k],m.h[k],m.c[k],wid,idpMetaBefore);}))
          .then(function(){return syncBaseReady();})
          .then(function(){
            requireRoundWorkspace('idp_meta_commit');
            /* base와 원자적으로 맞춰야 하는 IDP h/c/n만 최신 persisted meta에 얹는다.
               경기·선수행·보관함 등 아직 끝나지 않은 provisional 필드는 건드리지 않는다. */
            var committed=meta();committed.h=committed.h||{};committed.c=committed.c||{};committed.n=committed.n||{};
            keys.forEach(function(k){
              if(Object.prototype.hasOwnProperty.call(m.h||{},k))committed.h[k]=m.h[k];else delete committed.h[k];
              if(Object.prototype.hasOwnProperty.call(m.c||{},k))committed.c[k]=m.c[k];else delete committed.c[k];
              if(Object.prototype.hasOwnProperty.call(m.n||{},k))committed.n[k]=m.n[k];else delete committed.n[k];
            });
            setMetaExact(committed);idpCommitDone=true;
            return Promise.all(keys.map(function(k){return syncIdpBaseCompact(k,committed,wid);}));
          })
          .then(function(){return syncBaseReady();});
      }
      function stageIdpLocal(k,before,candidate){
        if(typeof candidate!=='string')return false;
        if(before===candidate)return true;
        var old=idpLocalStage[k];
        if(old){if(old.candidate!==before)return false;old.candidate=candidate;return true;}
        idpLocalStage[k]={before:before,candidate:candidate};return true;
      }
      function planIdpCandidate(k,localRaw,before){
        if(typeof localRaw!=='string'||(before!==undefined&&!stageIdpLocal(k,before,localRaw)))return false;
        idpPushCandidate[k]=localRaw;m.h[k]=hash(localRaw);m.c[k]=now;nSet(m,k,localRaw);return true;
      }
      function cancelIdpCandidate(k){
        if(!Object.prototype.hasOwnProperty.call(idpPushCandidate,k))return;
        delete idpPushCandidate[k];delete idpPushConfirmed[k];delete idpLocalStage[k];
        if(Object.prototype.hasOwnProperty.call(idpMetaBefore.h,k))m.h[k]=idpMetaBefore.h[k];else delete m.h[k];
        if(Object.prototype.hasOwnProperty.call(idpMetaBefore.c,k))m.c[k]=idpMetaBefore.c[k];else delete m.c[k];
        m.n=m.n||{};if(Object.prototype.hasOwnProperty.call(idpMetaBefore.n,k))m.n[k]=idpMetaBefore.n[k];else delete m.n[k];
      }
      function confirmIdpCandidate(k){
        if(!roundWorkspaceCurrent()){syncDiagnostic('idp-confirm-workspace',new Error('서버 저장 확인 중 작업 공간이 바뀜'));return false;}
        var st=idpLocalStage[k];
        if(st&&st.before!==st.candidate){
          if(!roundKvWrite(k,st.candidate,writes,st.before)){syncDiagnostic('idp-local-confirm-stale',new Error('서버 저장 뒤 새 로컬 편집 발견'));return false;}
          applied++;
        }
        idpPushConfirmed[k]=idpPushCandidate[k];return true;
      }
      function rollbackIdpLocal(){
        if(idpCommitDone||!roundWorkspaceCurrent())return;
        Object.keys(idpLocalStage).forEach(function(k){
          if(Object.prototype.hasOwnProperty.call(idpPushConfirmed,k))return; /* 서버가 받은 후보는 되돌리지 않는다. */
          var st=idpLocalStage[k],cur=null;try{cur=localStorage.getItem(k);}catch(_){return;}
          if(cur!==st.candidate)return; /* 다른 탭이 뒤에 쓴 입력은 절대 되돌리지 않는다. */
          try{if(st.before==null)localStorage.removeItem(k);else localStorage.setItem(k,st.before);
            if(localStorage.getItem(k)!==st.before)throw new Error('IDP local rollback verification failed');
          }catch(e){syncDiagnostic('idp-local-rollback',e);}
        });
      }
      function invalidateMatchReadyLocal(){
        m.r=m.r||{};delete m.r[MATCH_KEY];matchTouched=true;
        /* 현재 회차의 m은 마지막에만 저장된다. 화면이 그 사이 열릴 수 있으므로
           이미 저장된 meta의 표도 즉시·exact로 닫는다. */
        matchReadyInvalidate();
      }
      function restoreMatchMeta(){
        if(matchMetaBefore.h===undefined)delete m.h[MATCH_KEY];else m.h[MATCH_KEY]=matchMetaBefore.h;
        if(matchMetaBefore.c===undefined)delete m.c[MATCH_KEY];else m.c[MATCH_KEY]=matchMetaBefore.c;
        m.n=m.n||{};if(matchMetaBefore.n===undefined)delete m.n[MATCH_KEY];else m.n[MATCH_KEY]=matchMetaBefore.n;
        m.r=m.r||{};delete m.r[MATCH_KEY];
        syncBaseSet(MATCH_KEY,matchMetaBefore.base,wid);
        if(roundWorkspaceCurrent())matchReadyInvalidate();
      }
      function blockMatchReady(stage,error){
        matchReadyBlocked=true;matchTouched=true;matchResolutionPlanned=false;matchResolved=false;matchExpectedRaw=undefined;
        restoreMatchMeta();
        if(stage)syncDiagnostic(stage,error||new Error('경기 자료 확인 대기'));
      }
      function expectMatchRaw(raw,resolved){
        if(raw!==null&&typeof raw!=='string'){
          blockMatchReady('match-expected-raw',new Error('경기 확인 원문이 없습니다'));
          return false;
        }
        matchExpectedRaw=raw;matchResolutionPlanned=true;matchResolved=!!resolved;return true;
      }
      function roundKvWrite(k,v,writes0,expectedLoc,writeGuard){
        if(!roundWorkspaceCurrent()){if(writeGuard)writeGuard.stale=true;return false;}
        if(k===MATCH_KEY){
          invalidateMatchReadyLocal();
          if(!expectMatchRaw(v,true))return false;
          /* 거울 복구·순수 pull도 preload 후 사용자 편집과 겹칠 수 있다.
             경기 쓰기는 전부 expectedLoc CAS를 타게 해 느린 동기화가 새 편집을
             예전 preload raw로 되돌리지 않게 한다. */
          if(!writeGuard)writeGuard={stale:false};
          matchWriteGuards.push(writeGuard);
        }
        if(!writeGuard)writeGuard={stale:false};
        var ok=kvWrite(k,v,writes0,expectedLoc,writeGuard,roundWorkspaceCurrent);
        if(k===MATCH_KEY&&!ok)blockMatchReady('match-write-not-queued',new Error('경기 저장을 시작하지 못했습니다'));
        return ok;
      }
      function deferScheduleMatch(){
        if(dependencyDeferredKeys.indexOf('cs_team_matches_v1')<0)dependencyDeferredKeys.push('cs_team_matches_v1');
        blockMatchReady();
        /* 일정을 이번 회차에 올리거나 서버본으로 바꾼으면, 그 쓰기가
           확정된 다음 새 회차에서 경기를 보낸다. 편집 hold는 scheduleResumeSoon이,
           급감 hold는 사용자 확인이 다음 회차를 열므로 여기서는 자동 재시도하지 않는다. */
        if(!scheduleHeld()&&!schedulePushHeld&&!scheduleDependencyBlocked&&
           (schedulePushExpected!=null||scheduleAppliedPlanned>0))scheduleDependencyRetry=true;
      }
      function pushHoldTracked(k,loc,srvVal,memN){
        var held=pushHold(k,loc,srvVal,memN);
        if(held){
          if(heldKeys.indexOf(k)<0)heldKeys.push(k);
          if(k===MATCH_KEY)blockMatchReady();
          if(k===SCHEDULE_KEY)schedulePushHeld=true;
        }
        return held;
      }
      function queuePush(k,raw,confirmedRaw,expectedLoc,casCupd,casMissing){
        /* 2.914 — 같은 원문이 같은 서버 판본에서 거듭 거부됐으면 이번 회차에 올리지 않고 두 원문을 «자료 확인»에 맡긴다.
           서버 원문이 이번 회차에 없으면(메타만 받은 회차) 다음 회차가 원문을 받게 c 를 0 으로 둔다. */
        var rjRow=srv[k],rjC=(casCupd!=null)?casCupd:(rjRow?rjRow.cupd:null);
        if(rejectHoldCheck(k,raw,rjC)){
          var rjHad=false;try{rjHad=holdList().some(function(x){return x&&x.kind==='conflict'&&x.k===k&&x.reason==='rejected';});}catch(_){}
          if(rjRow&&typeof rjRow.v==='string')resolveTeamConflict(k,raw,rjRow,true,'rejected');
          else m.c[k]=0;
          if(k===SCHEDULE_KEY){scheduleDeferred=true;schedulePushHeld=true;}
          if(k===MATCH_KEY)blockMatchReady('match-server-refused',new Error('서버가 경기 변경을 받지 않았습니다'));
          if(!rjHad&&rjRow&&typeof rjRow.v==='string'){
            try{eventTrack('sync_failed',{status:'error',feature:'sync',error_code:'sync_reject_hold',meta:{stage:'reject_hold',code:'sync_reject_hold',k:String(k).slice(0,40)}});}catch(_){}
            try{chip('⏸ '+keyLabel(k)+' — 서버가 이 변경을 받지 않아 되풀이를 멈췄어요 · 눌러서 확인',dataReviewOpen);}catch(_){}
          }
          return null;
        }
        var send=raw,scheduleImportRec=null,scheduleImportMoved=false;
        if(k===SCHEDULE_KEY){
          invalidateScheduleReadyLocal();
          scheduleImportRec=importApprovalGet(k,raw);
          if(confirmedRaw==null&&scheduleMetaBefore)confirmedRaw=scheduleMetaBefore.base;
          send=scheduleCommitRaw(raw,confirmedRaw);
          if(!send){scheduleDeferred=true;syncDiagnostic('schedule-commit-encode',new Error('일정 커밋 판본 생성 실패'));return null;}
          if(scheduleImportRec&&send!==raw){
            if(!importApprovalPut(k,send,scheduleImportRec.s||{})){scheduleDeferred=true;syncDiagnostic('schedule-import-token',new Error('일정 가져오기 승인 갱신 실패'));return null;}
            scheduleImportMoved=true;
          }
          if(send!==expectedLoc||scheduleMirrorLeft===null&&localStorage.getItem(k)===null){
            if(!roundKvWrite(k,send,writes,expectedLoc,scheduleGuard)){
              if(scheduleImportMoved)importApprovalPut(k,raw,scheduleImportRec.s||{});
              scheduleDeferred=true;return null;
            }
            applied++;scheduleAppliedPlanned++;
          }
          schedulePushExpected=send;
        }
        if(k===MATCH_KEY){
          invalidateMatchReadyLocal();matchPushPlanned=true;
          if(!expectMatchRaw(send,false))return null;
        }
        /* Every shared document is conditional on the row read in this round.
           Two coaches reading the same version must not both overwrite it with
           whole documents, even when they edited different matches or fields. */
        if(casCupd==null&&!casMissing){var observed=srv[k];if(observed)casCupd=observed.cupd;else casMissing=true;}
        if(!casMissing&&(typeof casCupd!=='number'||!Number.isFinite(casCupd)||casCupd<0))
          throw syncIssue('sync_confirm_missing','team_version','팀 자료의 서버 판본을 확인하지 못했습니다');
        var pushRow={workspace_id:wid,k:k,v:send,cupd:now,_rh:hash(raw)};if(casCupd!=null)pushRow._casCupd=casCupd;if(casMissing)pushRow._casMissing=true;pushRows.push(pushRow);
        teamPushCandidates[k]={row:pushRow,confirmed:false};
        if(k===SCHEDULE_KEY)schedulePushRow=pushRow;
        m.h[k]=hash(send);m.c[k]=now;nSet(m,k,send);syncBaseSet(k,send);
        return send;
      }
      function restoreUnconfirmedTeamKey(k,noDefer){
        var candidate=teamPushCandidates[k];if(!candidate||candidate.confirmed)return;
        ['h','c','n'].forEach(function(part){var old=idpMetaBefore[part][k];if(old===undefined)delete m[part][k];else m[part][k]=old;});
        if(!noDefer&&dependencyDeferredKeys.indexOf(k)<0)dependencyDeferredKeys.push(k);
      }
      function resolveTeamConflict(k,loc,row,forceReview,reason){
        if(typeof row.v!=='string')throw syncIssue('sync_confirm_missing','team_conflict_raw','다른 기기의 팀 자료 원문을 확인하지 못했습니다');
        /* A newer cupd with the same confirmed body is not a competing edit. */
        if(row.v===loc){m.h[k]=hash(loc);m.c[k]=row.cupd;nSet(m,k,loc);return;}
        if(!forceReview&&hash(row.v)===(idpMetaBefore.h[k]||'')){queuePush(k,loc,row.v,loc,row.cupd,false);return;}
        var held=holdConflictRecord(k,loc,row,reason);
        if(held.choice==='local'){queuePush(k,loc,row.v,loc,row.cupd,false);return;}
        if(held.choice==='server'){
          if(roundKvWrite(k,row.v,writes,loc,k===SCHEDULE_KEY?scheduleGuard:null)){
            applied++;if(k===SCHEDULE_KEY)scheduleAppliedPlanned++;
            m.h[k]=hash(row.v);m.c[k]=row.cupd;nSet(m,k,row.v);syncBaseSet(k,row.v);
          }
          return;
        }
        if(heldKeys.indexOf(k)<0)heldKeys.push(k);
        if(k===MATCH_KEY)blockMatchReady('match-review-needed',new Error('두 기기의 경기 변경을 그대로 보관하고 있습니다'));
        if(k===SCHEDULE_KEY){scheduleDeferred=true;schedulePushHeld=true;}
      }
      function idpConflictChoice(k,loc,row,merged){
        if(!idpMergeNeedsReview(merged))return '';
        var held=holdConflictRecord(k,loc,row);
        if(held.choice==='local'||held.choice==='server')return held.choice;
        if(heldKeys.indexOf(k)<0)heldKeys.push(k);
        return 'pending';
      }
      var teamWs=isTeamWs();
      KEYS.forEach(function(k){
        if(itemsStaleAPI().hold(k,heldKeys))return;
        /* 2.744 — 개인 공간에서도 공통 개인 채널이 CAS·충돌 선택을 담당한다. */
        if(PERSONAL[k]) return;
        if(k===SCOUT_KEY&&!scoutWriteAllowed())return;
        /* 1.659 — 일정과 연결 경기는 항상 2회차로 나눈다.
           편집 5초 hold 중 4초 자동 동기화가 먼저 시작하면 예전엔 경기만
           옛 서버 일정 앞으로 가 lineage guard에 거부됐다. 편집·급감·CAS 보류는
           물론, 일정을 방금 받았거나 올리는 회차에도 경기 원문을 읽거나 보내지 않는다. */
        if(k==='cs_team_matches_v1'&&
           (schedulePushHeld||scheduleDeferred||scheduleHeld()||scheduleDependencyBlocked||
            schedulePushExpected!=null||scheduleAppliedPlanned>0)){
          deferScheduleMatch();
          return;
        }
        if(k===SCHEDULE_KEY&&scheduleHeld()){scheduleDeferred=true;return;}
        /* board가 IndexedDB에 저장하는 키는 localStorage가 아니라 어댑터에서 읽어야 한다 */
        var loc=null;
        if(idbBacked(k)) loc=(idbVals[k]===undefined?null:idbVals[k]);
        else { try{ loc=localStorage.getItem(k); }catch(_){} }
        /* 화면 저장은 거울을 먼저 바꾼다. 일정만은 회차 시작 때 읽은 옛 IDB보다
           이 순간의 localStorage 거울을 우선한다. */
        if(k===SCHEDULE_KEY){
          try{var scheduleMirror=localStorage.getItem(k);if(scheduleMirror!=null)loc=scheduleMirror;}catch(_){}
          scheduleMetaBefore={h:m.h[k],c:m.c[k],n:m.n[k],base:syncBaseGet(k)};
          /* 편집 hold를 지난 회차만 새 판정을 시작한다. 메타만 받았거나
             현재 계정에 확인표가 없으면 로컬 두 사본만으로 준비 완료를 추정하지 않는다. */
          if(scheduleFullRequested||!keyReady(k,wid))invalidateScheduleReadyLocal();
        }
        var lh=hash(loc);
        var dirty=(lh!==(m.h[k]||''));
        var row=srv[k],scheduleServerOriginal=null,scheduleServerNormalized=false;
        if(k===MATCH_KEY&&loc!=null){
          var recoveryApproval=importApprovalGet(k,loc),recoverySpec=recoveryApproval&&recoveryApproval.s;
          if(recoverySpec&&recoverySpec.section==='match-recovery'){
            /* KEYS에서 삭제 기록은 MATCH 뒤에 온다. meta에서 이미 새 tombstone을 보았는데
               옛 local tombstone으로 MATCH를 먼저 올리면 명시 삭제가 잠깐이라도 부활한다. */
            var tombServerRow=srv[MATCH_DEL_KEY],tombServerCupd=tombServerRow?Math.max(0,Math.floor(+tombServerRow.cupd||0)):0;
            if(tombServerCupd!==Math.max(0,Math.floor(+recoverySpec.tombstoneCupd||0))){
              if(dependencyDeferredKeys.indexOf(MATCH_KEY)<0)dependencyDeferredKeys.push(MATCH_KEY);
              blockMatchReady('match-recovery-tombstone-moved',new Error('경기 삭제 기록이 바뀌어 복구를 다시 확인합니다'));
              return;
            }
          }
        }
        if(k===SCHEDULE_KEY&&row&&row.v!=null){
          scheduleServerOriginal=row.v;
          var safeSchedule=scheduleReadyRaw(row.v,true)?normalizeCoachDocument(row.v):null;
          if(!safeSchedule||!scheduleReadyRaw(safeSchedule)){invalidateScheduleReadyLocal();scheduleDependencyBlocked=true;syncDiagnostic('schedule-anchor-invalid',new Error('일정 기준일·문서 검증 실패'));return;}
          scheduleExpectedRaw=safeSchedule;scheduleObserved=true;
          if(safeSchedule!==row.v){scheduleServerNormalized=true;row={k:row.k,v:safeSchedule,cupd:row.cupd};}
        }
        var srvChanged=row?(row.cupd!==(m.c[k]||0)):false;
        if(k===SCOUT_KEY){
          /* 항상 읽은 cupd에 CAS한다. 읽어 온 players-only 값을 정본과 합치고,
             현재 기기에 새 편집이 생기면 이전 회차는 확정하지 않는다.
             구버전의 직접 서버 덮어쓰기는 배포 전 적용하는 서버 가드의 책임이다. */
          if(row&&(typeof row.cupd!=='number'||!Number.isFinite(row.cupd)||row.cupd<0)){deferScout('scout-version-missing');return;}
          if(row&&typeof row.v!=='string'){
            if(scoutFullRequested||dirty||!keyReady(k,wid))deferScout('scout-full-missing');
            return;
          }
          var scoutMirrorNow=localStorage.getItem(k);
          var scoutIdbBefore=loc,scoutWriteBefore=loc;
          if(scoutMirrorNow!==null&&scoutMirrorNow!==loc){
            /* 서버와 같은 거울은 느린/누락 IDB를 고칠 수 있다. 반대로 거울이
               마지막 확정본이고 IDB가 서버와 같으면 뒤처진 거울만 맞춘다.
               어느 쪽도 증명되지 않는 새 편집은 임의로 선택하지 않는다. */
            if(row&&scoutMirrorNow===row.v){loc=scoutMirrorNow;dirty=hash(loc)!==(m.h[k]||'');}
            else if(!(row&&loc===row.v&&hash(scoutMirrorNow)===(m.h[k]||''))){deferScout('scout-local-split');return;}
            scoutWriteBefore=scoutMirrorNow;
          }
          var scoutRaw;
          try{scoutRaw=scoutSyncPlan(loc,row?row.v:null,dirty);}
          catch(e){deferScout('scout-document-invalid');return;}
          if(scoutRaw!=null&&scoutRaw.length>syncMaxLen(k)){
            skippedBig++;skippedKeys.push(k);deferScout('scout-document-size');return;
          }
          if(scoutRaw!==null&&(!row||scoutRaw!==row.v)&&pushHoldTracked(k,scoutRaw,row?row.v:null,m.n[k])){
            deferScout();return;
          }
          if(!scoutFullRequested&&!row){deferScout('scout-absence-unconfirmed');return;}
          scoutStage={raw:scoutRaw,guard:{stale:false,expectedIdb:scoutIdbBefore},push:scoutRaw!==null&&(!row||scoutRaw!==row.v),confirmed:false,applied:0};
          scoutReadyInvalidate();m.r=m.r||{};delete m.r[k];
          if(scoutRaw!==null&&(scoutIdbBefore!==scoutRaw||scoutMirrorNow!==scoutRaw)){
            if(!roundKvWrite(k,scoutRaw,writes,scoutWriteBefore,scoutStage.guard)){deferScout('scout-local-write');return;}
            applied++;scoutStage.applied++;
          }
          if(scoutStage.push){queuePush(k,scoutRaw,row&&row.v,scoutRaw,row?row.cupd:null,!row);}
          else if(row){m.h[k]=hash(scoutRaw);m.c[k]=row.cupd;nSet(m,k,scoutRaw);holdClear(k);}
          return;
        }
        if(k===SCHEDULE_KEY&&row&&scheduleFullRequested&&typeof row.v!=='string'){
          scheduleDeferred=true;syncDiagnostic('schedule-full-missing',new Error('일정 서버 원문을 확인하지 못했습니다'));return;
        }
        if(k===MATCH_KEY&&row&&matchFullRequested&&typeof row.v!=='string'){
          /* meta 조회와 full 조회 사이에 행이 바뀌었거나 사라졌다.
             v가 없는 meta 행을 빈 문서·서버 원문으로 채택하지 않고 다음 회차로 미룬다. */
          blockMatchReady('match-full-missing',new Error('경기 서버 원문을 확인하지 못했습니다'));
          return;
        }
        if(loc!=null&&!(typeof PSKvSize!=='undefined'?PSKvSize.fits(loc,syncMaxLen(k),BLOB_KEYS[k]&&!blobOff):loc.length<=syncMaxLen(k))){
          skippedBig++; skippedKeys.push(k);
          if(k===MATCH_KEY)blockMatchReady();
          if(k===SCHEDULE_KEY)scheduleDependencyBlocked=true;
          return;
        }
        if(loc==null&&!row){
          if(k===SCHEDULE_KEY){scheduleExpectedRaw=null;scheduleObserved=true;}
          if(k===MATCH_KEY){
            var absentMirror=null;try{absentMirror=localStorage.getItem(MATCH_KEY);}catch(_){absentMirror=null;}
            if(absentMirror==null)expectMatchRaw(null,true);
            else blockMatchReady('match-absence-split',new Error('경기 IDB는 비었지만 거울에 원문이 남아 있습니다'));
          }
          return;
        }
        /* 3.201 — 갈라진 사본은 PSRosterCopies(sync-roster-copies.js)가 가른다: 새 쪽을 두 사본에 · 회차는 계속 */
        if(k==='scout_tool_v1'&&loc!=null&&localStorage.getItem(k)!==loc){
          var q=localStorage.getItem(k),rp=PSRosterCopies.plan({idb:loc,mirror:q,server:row&&typeof row.v==='string'?row.v:null,confirmed:m.h[k]||'',base:syncBaseGet(k),hash:hash}).action;
          if(roundKvWrite(k,rp==='repair'?row.v:rp==='mirror'?q:loc,writes,q===null?loc:q,{stale:false,expectedIdb:loc})){applied++;if(rp==='repair'){m.h[k]=hash(row.v);m.c[k]=row.cupd;nSet(m,k,row.v);}}
          return;
        }
        /* 서버 확인본과 화면이 같아도 IDB 또는 거울 한쪽이 빠졌으면 복구한다.
           최초 준비표는 이 쓰기와 CAS 확인이 끝난 뒤에만 발급한다. */
        if(k===SCHEDULE_KEY&&row&&typeof row.v==='string'&&loc===row.v&&
           ((idbVals[k]===undefined?null:idbVals[k])!==row.v||localStorage.getItem(k)!==row.v)&&
           !(row.v===scheduleMirrorLeft&&idbVals[k]===row.v&&localStorage.getItem(k)===null&&!scheduleMirrorTry(row.v))){   /* 3.131 */
          var repairIdb=idbVals[k]===undefined?null:idbVals[k];
          // A server-equal mirror does not prove a different IDB body is stale.
          // Only its full exact confirmed previous base can be repaired over.
          if(repairIdb!==null&&repairIdb!==row.v&&
             (syncBaseGet(k)!==repairIdb||(m.h[k]||'')!==hash(repairIdb))){
            scheduleGuard.stale=true;scheduleDependencyBlocked=true;
            writes.push(Promise.reject(syncIssue('sync_storage','schedule_copies_differ','일정의 기기 사본이 서로 달라 원문을 보존했습니다. 저장 내용을 확인해 주세요.')));return;
          }
          scheduleGuard.expectedIdb=repairIdb;
          if(roundKvWrite(k,row.v,writes,loc,scheduleGuard)){applied++;scheduleAppliedPlanned++;}
        }
        /* 1.644 — 읽기 전용 기기는 dirty 판정보다 서버 일정이 먼저다.
           예전에는 로컬 승리 본을 먼저 만든 뒤 권한 필터에서 push만 제거해,
           스태프 iPad는 새 서버 일정을 영원히 받지 못했다. 로컬 차이는
           kvWrite의 rescue에 남기고 표시는 서버와 맞춘다. */
        if(k===SCHEDULE_KEY&&row&&row.v!=null&&!scheduleWriteAllowed()){
          if(loc===row.v){m.h[k]=hash(row.v);m.c[k]=row.cupd;nSet(m,k,row.v);syncBaseSet(k,row.v);holdClear(k);importApprovalClear(k);return;}
          if(roundKvWrite(k,row.v,writes,loc,scheduleGuard)){
            applied++;scheduleAppliedPlanned++;m.h[k]=hash(row.v);m.c[k]=row.cupd;nSet(m,k,row.v);syncBaseSet(k,row.v);
          }
          importApprovalClear(k);
          return;
        }
        /* 3.315 — 그림을 품은 옛 기기 사본 → 참조만 남긴 같은 문서(PSSchedBlob.diet) = 서버 원문일 때만(준비표가 그 원문으로 확인된다). 편집이 없을 때, 판본 그대로 */
        if(k===SCHEDULE_KEY&&scheduleDiet&&row&&typeof row.v==='string'&&row.v===scheduleDiet.v&&loc===scheduleDiet.from&&!dirty&&!scheduleHeld()){
          if(roundKvWrite(k,row.v,writes,loc,scheduleGuard)){scheduleDietWrite=writes[writes.length-1];applied++;scheduleAppliedPlanned++;m.h[k]=hash(row.v);m.c[k]=row.cupd;nSet(m,k,row.v);syncBaseSet(k,row.v);}
          return;
        }
        if(loc==null&&row){ if(roundKvWrite(k,row.v,writes,loc,k===SCHEDULE_KEY?scheduleGuard:null)){ applied++;if(k===SCHEDULE_KEY)scheduleAppliedPlanned++; m.h[k]=hash(row.v); m.c[k]=row.cupd; nSet(m,k,row.v); syncBaseSet(k,row.v); } return; }
        /* IDB에는 서버와 같은 경기 문서가 있지만 거울만 빠진 상태가 이번 사고의 직접 조건이다.
           "양쪽 그대로"로 끝내지 말고 같은 원문을 다시 써 exact mirror를 복구한다. */
        if(k===MATCH_KEY&&row&&row.v!=null&&loc===row.v){
          var mirrorNow=null;try{mirrorNow=localStorage.getItem(k);}catch(_){}
          if(mirrorNow!==loc){
            if(roundKvWrite(k,row.v,writes,loc,null)){applied++;m.h[k]=hash(row.v);m.c[k]=row.cupd;nSet(m,k,row.v);syncBaseSet(k,row.v);}
            return;
          }
          /* full pull에서 받은 서버 raw와 IDB·거울이 이미 같다. 이 raw만
             commit의 세 번째 비교 값으로 사용한다. */
          expectMatchRaw(row.v,true);
        }
        /* 서버와 이 기기가 이미 글자 하나까지 같으면 과거 보류 표시는 끝난 상태다. */
        if(row&&row.v===loc){holdClear(k);importApprovalClear(k);}
        /* 1.644 — 검증된 메뉴 파일은 dirty/base/병합보다 먼저 '그 원문 그대로 교체'한다.
           파일 값이 우연히 마지막 로컬 hash와 같아도 서버가 더 새로우면 dirty=false가 되므로,
           이 우선 분기가 없으면 가져온 파일을 조용히 버리고도 성공으로 보이게 된다. */
        if(row&&row.v!==loc&&importApproved(k,loc)){
          var approvedImport=importApprovedRebase(k,loc,k===SCHEDULE_KEY?(scheduleServerOriginal||row.v):row.v),approvedRaw=approvedImport&&approvedImport.raw;
          if(approvedRaw==null){
            if(k===MATCH_KEY)blockMatchReady('import-rebase-pending',new Error('팀 메뉴 병합 대기: '+k));
            else syncDiagnostic('import-rebase-pending',new Error('팀 메뉴 병합 대기: '+k));
            if(k===SCHEDULE_KEY)scheduleDeferred=true;
            return;
          }
          if(approvedRaw!==loc){
            if(!roundKvWrite(k,approvedRaw,writes,loc,k===SCHEDULE_KEY?scheduleGuard:null)){importApprovalClear(k);return;}
            applied++;if(k===SCHEDULE_KEY)scheduleAppliedPlanned++;
          }
          queuePush(k,approvedRaw,k===SCHEDULE_KEY?(scheduleServerOriginal||row.v):row.v,approvedRaw,row.cupd,false);return;
        }
        /* 응답만 잃은 재시도: 로컬 후보와 서버 확정 raw가 같으면 새 rev를 만들지 않고 확정한다. */
        if(k===SCHEDULE_KEY&&row&&row.v!=null&&loc===row.v&&!scheduleServerNormalized){m.h[k]=lh;m.c[k]=row.cupd;nSet(m,k,loc);syncBaseSet(k,loc);return;}
        /* 서버의 옛 anchor를 절대 날짜 보존 정규화한 결과가 이미 로컬과 같으면,
           원본 서버 rev 위의 다음 커밋으로 서버도 교정한다.
           2.878 — 양쪽이 같은 옛 원문인 경우도 포함한다. cupd/hash가 그대로면 일반
           dirty/srvChanged 분기가 둘 다 false여서 날짜 정규화를 건너뛰고 exact 확인만 반복 실패했다. */
        if(k===SCHEDULE_KEY&&scheduleServerNormalized&&(loc===row.v||loc===scheduleServerOriginal)){queuePush(k,row.v,scheduleServerOriginal,loc);return;}
        /* 1.590 — **여기가 1.573 보호가 뚫려 있던 자리다.**
           "서버에 이 키의 행이 없다"는 이유로 로컬을 조건 없이 올렸다. 그런데 행이 없는 건
           처음 올리는 경우만이 아니다 — 조회가 그 회차에 이 키를 못 받아 왔을 수도 있고,
           공간을 막 바꾼 직후일 수도 있다. 그 순간 로컬이 반쯤 비어 있으면 **그 빈 값이 서버의 정본이 되고**,
           다음 회차에 모든 기기로 내려가 멀쩡한 자료를 덮는다.
           2026-08-05 스카우팅 후보 34명 → 1명이 정확히 이 모양이었다(어느 기기에서 1명이 올라갔는지는
           기록이 없어 끝내 특정하지 못했다 — 그래서 이번에 pushLog 도 함께 넣었다).
           서버 값이 없으니 기억해 둔 개수(m.n[k])와 견준다. 처음 올리는 키는 m.n 이 없어 그대로 통과한다. */
        if(loc!=null&&!row){
          /* 이력 경기 복구는 서버 행이 아직 없는 경우도 승인 raw를 그대로 INSERT하지
             않는다. 승인 뒤 생긴 삭제 묘비를 다시 투영한 뒤, 행 없음 CAS로만 만든다. */
          var missingImport=k===MATCH_KEY?importApprovalGet(k,loc):null;
          if(missingImport&&missingImport.s&&missingImport.s.section==='match-recovery'){
            var missingRebase=importApprovedRebase(k,loc,null),missingRaw=missingRebase&&missingRebase.raw;
            if(missingRaw==null){blockMatchReady('import-rebase-pending',new Error('경기 복구 삭제 기록 확인 대기'));return;}
            if(missingRaw!==loc){
              var missingGuard={stale:false};
              if(!roundKvWrite(k,missingRaw,writes,loc,missingGuard)){importApprovalClear(k);return;}
              applied++;
            }
            queuePush(k,missingRaw,null,missingRaw,null,true);return;
          }
          if(pushHoldTracked(k,loc,null,m.n[k])) return;
          if(k===MATCH_KEY){var mm0=null;try{mm0=localStorage.getItem(k);}catch(_){}if(mm0!==loc&&!roundKvWrite(k,loc,writes,loc,null))return;}
          queuePush(k,loc,null,loc,null,importApproved(k,loc));return; }
        if(dirty&&!srvChanged){
          /* 1.573 — 크게 줄어든 값은 올리지 않고 멈춘다. m.h/m.c 를 그대로 두므로
             로컬은 계속 dirty 로 남고, 사용자가 확인하면 다음 회차에 올라간다. */
          if(pushHoldTracked(k,loc,row?row.v:null,m.n[k])) return;
          if(k===MATCH_KEY){var mm1=null;try{mm1=localStorage.getItem(k);}catch(_){}if(mm1!==loc&&!roundKvWrite(k,loc,writes,loc,null))return;}
          queuePush(k,loc,row&&row.v!=null?row.v:null,loc);return; }
        if(!dirty&&srvChanged){ if(roundKvWrite(k,row.v,writes,loc,k===SCHEDULE_KEY?scheduleGuard:null)){ applied++;if(k===SCHEDULE_KEY)scheduleAppliedPlanned++; m.h[k]=hash(row.v); m.c[k]=row.cupd; nSet(m,k,row.v); syncBaseSet(k,row.v); } return; }
        if(dirty&&srvChanged){
          /* 진짜 3-way 병합은 base가 '마지막 확정 hash'와 정확히 같을 때만 가능하다.
             1.642 이전 iPad에는 워크스페이스별 base가 없다. 그 상태에서 병합하면
             모든 다른 날짜가 로컬 승이 되어 8/8 복구본이 다시 8/5로 돌아간다. */
          if(k===SCHEDULE_KEY){
            var trustedBase=syncBaseGet(k);
            if(!trustedBase||hash(trustedBase)!==(m.h[k]||'')){
              /* 파일 해시·팀·권한을 확인하고 방금 가져온 원문만 예외.
                 현재 서버 raw를 confirmed base로 넣어 lineage 트리거는 그대로 지킨다. */
              if(importApproved(k,loc)){queuePush(k,loc,scheduleServerOriginal||row.v,loc);return;}
              resolveTeamConflict(k,loc,row);
              return;
            }
          }
          /* With no proven merge base, server-wins would erase the unsent body.
             COPY_OFF also disables rescue, so retain both and review only a real
             simultaneous edit. Stable-ID roster merging is deliberately absent. */
          if(!MERGE_KEYS[k]||k===MATCH_KEY){resolveTeamConflict(k,loc,row);return;}
          /* Schedules alone have a proven date-based merge rule. */
          if(MERGE_KEYS[k]){
            var mg=MERGE_LIST[k]
              ? mergeByIdDoc(syncBaseGet(k),loc,row.v,MERGE_LIST[k].list,MERGE_LIST[k].id)
              : mergeCoachWeeks(syncBaseGet(k),loc,row.v);
            if(mg){
              queuePush(k,mg,k===SCHEDULE_KEY?(scheduleServerOriginal||row.v):row.v,loc);
              return;
            }
          }
          resolveTeamConflict(k,loc,row);return;
        }
        /* 양쪽 다 그대로 — 병합 키는 base가 없으면 지금 상태를 base로 */
        if(MERGE_KEYS[k]&&loc!=null&&!syncBaseGet(k))syncBaseSet(k,loc);
      });
      /* full raw를 요청한 회차는 그 raw, 서버 부재, 또는 성공할 push 중
         하나로 결론나야 한다. 어느 분기도 그 결론을 만들지 못했다면
         로컬 두 사본이 우연히 같아도 ready를 내줄 수 없다. */
      if(matchFullRequested&&!matchReadyBlocked&&!matchResolutionPlanned){
        blockMatchReady('match-unresolved',new Error('경기 서버 원문을 결정하지 못했습니다'));
      }
      /* ── IDP 접두사 키(cs_idp_v1_<uid>) — 내 것만 push, 남의 것은 pull 전용 (IDP-설계.md v1.1)
            한 선수도 휴대폰·태블릿 두 기기에서 쓸 수 있으므로 2.742부터 날짜·ID·리비전 3-way 병합한다.
            cs_idp_v1_local(비로그인)은 동기화 제외.
            공유 규칙(2026-07-19): ① 남의 IDP는 코치·스태프만 — 선수 역할이면 pull 안 하고 남아있던 것도 지운다.
            ② 이미지노트(imgNotes)는 심리 기록 — 팀 워크스페이스엔 올리지 않는다(개인 워크스페이스 기기 동기화엔 포함).
               팀 서버본을 받아 내 로컬을 갱신할 때도 로컬 imgNotes 는 보존한다. */
      (function(){
        var IDPP='cs_idp_v1_';
        var myIdp=(s&&s.uid)?(IDPP+s.uid):null;
        var teamW=isTeamWs();
        /* 1.619 — 여기도 기본값이 'admin' 이었다. 이 역할은 **남의 IDP 를 받아올지**를 정한다.
           권한 문서를 못 읽은 기기가 팀원 전원의 개인 성장 계획을 통째로 받아 오던 셈이다.
           팀 공간이 아니면(개인 사용) 예전처럼 'admin' 이라 혼자 쓰는 사람은 영향이 없다. */
        var role=teamW?'player':'admin';
        try{
          if(teamW&&s&&s.uid){
            var _w=activeWsObj(); var _p=null; try{ _p=JSON.parse(permsRaw()||'null'); }catch(_){}
            if(_w&&_w.role==='owner') role='admin';
            else if(_p){ var _me=_p.members&&_p.members[s.uid]; role=(_me&&_me.role)||_p.defaultRole||'player'; }
          }
        }catch(_){ role=teamW?'player':'admin'; }
        /* 팀 cloud에는 v1 private imgNotes가 모양·길이와 무관하게 항상 빈 배열이다.
           파싱/판본을 확인할 수 없으면 원문을 그대로 통과시키지 않고 push를 막는다. */
        function stripImg(str){return idpTeamCloudRaw(str);}
        function keepMyImg(srvStr,locStr){if(!teamW)return srvStr;
          try{var so=JSON.parse(srvStr),lo=locStr?JSON.parse(locStr):null;if(!idpObj(so)||so.v!==1)return null;
            if(Object.prototype.hasOwnProperty.call(so,'imgNotes')&&!Array.isArray(so.imgNotes))return null;
            if(lo&&(!idpObj(lo)||lo.v!==1||(Object.prototype.hasOwnProperty.call(lo,'imgNotes')&&!Array.isArray(lo.imgNotes))))return null;
            so.imgNotes=idpImageUnion([lo&&lo.imgNotes,so.imgNotes]);return JSON.stringify(so);}catch(_){return null;}}
        function stripOtherImg(srvStr){if(!teamW)return srvStr;
          return idpTeamCloudRaw(srvStr);}
        function pushVal(v){ return teamW?stripImg(v):v; }
        function queueMinePush(k,cloud,localRaw,row,before){
          if(typeof cloud!=='string'||typeof localRaw!=='string')return false;
          if(cloud.length>MAXLEN){skippedBig++;if(skippedKeys.indexOf(k)<0)skippedKeys.push(k);return false;}
          /* 구버전 server imgNotes를 cloud []로 지우는 정리는 되돌릴 수 없다. 서버 CAS가
             성공한 직후 탭이 닫히거나 로컬 quota가 차도 마지막 이미지 사본이 남도록,
             이 경우에만 local-first union을 exact 검증 저장한 뒤 push를 시작한다.
             CAS/권한 실패 시 meta는 원래 값으로 돌아가고 이 보존본은 dirty로 남는다. */
          var destructive=false,srvObj=null,cloudObj=null,localObj=null;
          if(teamW&&row&&typeof row.v==='string')try{
            srvObj=JSON.parse(row.v);cloudObj=JSON.parse(cloud);localObj=JSON.parse(localRaw);
            destructive=idpObj(srvObj)&&srvObj.v===1&&Array.isArray(srvObj.imgNotes)&&srvObj.imgNotes.length>0&&
              idpObj(cloudObj)&&Array.isArray(cloudObj.imgNotes)&&cloudObj.imgNotes.length===0&&
              idpObj(localObj)&&localObj.v===1&&(!Object.prototype.hasOwnProperty.call(localObj,'imgNotes')||Array.isArray(localObj.imgNotes));
          }catch(_){destructive=false;}
          var planBefore=before;
          if(destructive){
            localObj.imgNotes=idpImageUnion([localObj.imgNotes,srvObj.imgNotes]);localRaw=JSON.stringify(localObj);
            if(planBefore===undefined)try{planBefore=localStorage.getItem(k);}catch(_){return false;}
            if(localRaw!==planBefore){if(!roundKvWrite(k,localRaw,writes,planBefore))return false;applied++;}
            planBefore=localRaw; /* 이미 검증 저장됨 — 서버 실패 때는 되돌리지 않는다. */
          }
          if(!planIdpCandidate(k,localRaw,planBefore))return false;
          var req={workspace_id:wid,k:k,v:cloud,cupd:now};if(row)req._casCupd=row.cupd;else req._casMissing=true;pushRows.push(req);
          return true;
        }
        var set={}; if(myIdp)set[myIdp]=1;
        Object.keys(srv).forEach(function(k){ if(k.indexOf(IDPP)===0)set[k]=1; });
        try{ for(var li=0;li<localStorage.length;li++){ var lk2=localStorage.key(li); if(lk2&&lk2.indexOf(IDPP)===0)set[lk2]=1; } }catch(_){}
        Object.keys(set).forEach(function(k){
          if(k===IDPP+'local')return;
          var mine=(k===myIdp);
          if(!mine&&role==='player'){ /* 선수끼리는 서로의 IDP가 안 보인다 — 이미 받아둔 것도 정리 */
            try{ localStorage.removeItem(k); }catch(_){} delete m.h[k]; delete m.c[k]; return; }
          var loc=null; try{ loc=localStorage.getItem(k); }catch(_){}
          var lh=hash(loc), dirty=(lh!==(m.h[k]||'')), row=srv[k], srvChanged=row?(row.cupd!==(m.c[k]||0)):false;
          /* Team-only image notes remain on this device. Apply the upload cap
             to the actual cloud document so they cannot block a new diary. */
          var sizeRaw=mine&&teamW&&loc!=null?pushVal(loc):loc;
          if(sizeRaw!=null&&sizeRaw.length>MAXLEN){ skippedBig++; skippedKeys.push(k); return; }
          /* 미래 판본/깨진 로컬을 v1 코드가 고쳐 쓰거나 깨끗한 pull로 덮지 않는다.
             서버와 글자까지 같을 때만 확정 시각을 따라잡을 수 있다. */
          if(loc!=null&&!idpRawMergeable(k,loc)){
            if(row&&typeof row.v==='string'&&row.v===loc){m.h[k]=lh;m.c[k]=row.cupd;return;}
            syncDiagnostic('idp-private-local-shape',new Error('private IDP 로컬 판본을 이 버전에서 처리할 수 없음'));return;
          }
          if(mine){
            /* 1.573 출고 검사 — 여기선 서버 값을 기준으로 삼지 않는다.
               팀 워크스페이스에서는 pushVal 이 imgNotes 를 떼고 올리므로 서버본이 늘 로컬보다 적어,
               그대로 견주면 '줄었다'를 못 읽는다. 항상 이 기기가 기억한 숫자(m.n)로만 견준다. */
            if(row&&typeof row.v==='string'&&row.v!==pushVal(loc)&&importApproved(k,loc)){
              if(!idpRawMergeable(k,row.v)){syncDiagnostic('idp-private-import-server-shape',new Error('서버 private IDP 판본을 이 버전에서 교체하지 않음'));return;}
              var approvedMine=importApprovedRebase(k,loc,row.v),mineRaw=approvedMine&&approvedMine.raw;
              if(mineRaw==null){syncDiagnostic('import-rebase-pending',new Error('내 IDP 병합 대기'));return;}
              if(!idpRawMergeable(k,mineRaw)||!queueMinePush(k,pushVal(mineRaw),mineRaw,row,loc))syncDiagnostic('idp-private-import-shape',new Error('가져온 private IDP를 안전하게 투영할 수 없음'));
              return;
            }
            if(loc==null&&!row)return;
            if(loc==null&&row){
              if(typeof row.v!=='string'){syncDiagnostic('idp-private-pull-missing',new Error('private IDP 서버 원문이 없음'));return;}
              var firstMv=keepMyImg(row.v,loc);if(typeof firstMv!=='string'){syncDiagnostic('idp-private-pull-shape',new Error('private IDP 서버 원문을 적용하지 않음'));return;}
              var firstCloud=teamW?stripImg(row.v):row.v;
              if(teamW&&typeof firstCloud==='string'&&firstCloud!==row.v){queueMinePush(k,firstCloud,firstMv,row,loc);return;}
              if(!roundKvWrite(k,firstMv,writes,loc)){syncDiagnostic('idp-private-pull-stale',new Error('private IDP pull 중 새 로컬 편집 발견'));return;}applied++;
              m.h[k]=hash(firstMv);m.c[k]=row.cupd;nSet(m,k,firstMv);if(idpRawMergeable(k,firstMv))idpBaseNext[k]=firstMv;return;
            }
            if(loc!=null&&!row){
              if(!idpRawMergeable(k,loc)){syncDiagnostic('idp-private-shape',new Error('내 IDP v1 형식이 아니라 올리지 않음'));return;}
              if(!queueMinePush(k,pushVal(loc),loc,null))syncDiagnostic('idp-private-project',new Error('내 IDP cloud 투영 실패'));return;
            }
            var mineBase=syncBaseGet(k,wid,m),mineBaseStored=syncBaseHas(k,wid),mineBaseTrusted=typeof mineBase==='string';
            /* 팀에서는 imgNotes가 기기 전용이다. 그것만 바뀐 회차는 서버 cupd를 움직이지 않는다. */
            var baseCloud=mineBaseTrusted?pushVal(mineBase):null,localCloud=pushVal(loc);
            if(dirty&&!srvChanged&&teamW&&mineBaseTrusted&&baseCloud!==null&&baseCloud===localCloud){
              m.h[k]=lh;m.c[k]=row.cupd;nSet(m,k,loc);idpBaseNext[k]=loc;return;
            }
            if(dirty&&!srvChanged){
              if(!idpRawMergeable(k,loc)){syncDiagnostic('idp-private-shape',new Error('내 IDP v1 형식이 아니라 올리지 않음'));return;}
              if(pushHold(k,loc,null,m.n[k]))return;
              if(!queueMinePush(k,localCloud,loc,row))syncDiagnostic('idp-private-project',new Error('내 IDP cloud 투영 실패'));return;
            }
            if(!dirty&&srvChanged){
              if(typeof row.v!=='string'||!idpRawMergeable(k,row.v)){syncDiagnostic('idp-private-pull-shape',new Error('private IDP 새 서버 판본을 확인할 수 없음'));return;}
              var mv=keepMyImg(row.v,loc);if(typeof mv!=='string'){syncDiagnostic('idp-private-pull-stale',new Error('private IDP pull 형식을 확인할 수 없음'));return;}
              var cleanCloud=teamW?stripImg(row.v):row.v;
              if(teamW&&typeof cleanCloud==='string'&&cleanCloud!==row.v){queueMinePush(k,cleanCloud,mv,row,loc);return;}
              if(!roundKvWrite(k,mv,writes,loc)){syncDiagnostic('idp-private-pull-stale',new Error('private IDP pull 중 새 로컬 편집 발견'));return;}applied++;
              m.h[k]=hash(mv);m.c[k]=row.cupd;nSet(m,k,mv);if(idpRawMergeable(k,mv))idpBaseNext[k]=mv;return;
            }
            if(dirty&&srvChanged){
              /* 같은 cloud raw라면 메타만 뒤처진 것. 팀 전용 imgNotes는 local raw/base에 남긴다. */
              if(typeof row.v!=='string'){syncDiagnostic('idp-private-merge-missing',new Error('private IDP 서버 원문이 없음'));return;}
              if(row.v===localCloud){m.h[k]=lh;m.c[k]=row.cupd;nSet(m,k,loc);idpBaseNext[k]=loc;return;}
              var readState=idpReadStateMerge(k,loc,row.v,teamW);
              if(readState){
                if(readState.cloud===row.v){
                  if(readState.local!==loc){if(!roundKvWrite(k,readState.local,writes,loc))return;applied++;}
                  m.h[k]=hash(readState.local);m.c[k]=row.cupd;nSet(m,k,readState.local);idpBaseNext[k]=readState.local;
                }else queueMinePush(k,readState.cloud,readState.local,row,loc);
                return;
              }
              if(mineBaseStored&&!mineBaseTrusted){syncDiagnostic('idp-private-base-untrusted',new Error('private IDP 기준본과 확정 meta가 맞지 않음'));return;}
              var merged=mineBaseTrusted?idpMergeRaw(k,mineBase,loc,row.v,teamW):idpMergeInitialRaw(k,loc,row.v,teamW);
              if(!merged){
                /* malformed/v2는 어느 쪽도 덮지 않는다. 로컬 dirty/outbox를 남겨 새 판이 처리하게 한다. */
                /* 2.952 — 두 원문이 모두 v1 인데도 못 합친 경우(안정 키 없는 배열을 양쪽이 고침 — 2.744)는 «새 판»이 와도 풀리지 않는다.
                   코치 점검(10/7): 내 IDP 가 9/28부터 매 회차 여기서 조용히 멈춰 «8일째 저장 대기»가 되었고, 출구가 없었다.
                   → 어느 쪽도 덮지 않고 **자료 확인**에 두 원문을 맡긴다(holdConflictRecord — 다른 팀 자료와 같은 문).
                   고르면(local/server) 그 문서 전체로 다음 회차가 이어 간다. 형식이 깨진 원문은 예전처럼 멈추기만 한다. */
                if(idpRawMergeable(k,loc)&&idpRawMergeable(k,row.v)){
                  var mergeHeld=holdConflictRecord(k,loc,row,'merge');
                  if(mergeHeld&&mergeHeld.choice==='local')merged={local:loc,cloud:pushVal(loc)};
                  else if(mergeHeld&&mergeHeld.choice==='server'){var mvS=keepMyImg(row.v,loc);if(typeof mvS==='string')merged={local:mvS,cloud:pushVal(row.v)};}
                  if(!merged){if(heldKeys.indexOf(k)<0)heldKeys.push(k);syncDiagnostic('idp-private-merge-held',new Error('내 IDP 를 자동으로 합치지 못해 자료 확인에 맡김'));return;}
                }else{
                  syncDiagnostic('idp-private-merge-shape',new Error('내 IDP 병합 형식을 확인할 수 없음'));return;
                }
              }
              var mineChoice=idpConflictChoice(k,loc,row,merged);if(mineChoice==='pending')return;
              if(mineChoice==='local')merged={local:loc,cloud:pushVal(loc)};
              if(mineChoice==='server')merged={local:keepMyImg(row.v,loc),cloud:pushVal(row.v)};
              if(typeof merged.local!=='string'||typeof merged.cloud!=='string')return;
              if(pushHold(k,merged.local,null,m.n[k]))return;
              if(merged.cloud===row.v){if(merged.local!==loc){if(!roundKvWrite(k,merged.local,writes,loc))return;applied++;}m.h[k]=hash(merged.local);m.c[k]=row.cupd;nSet(m,k,merged.local);idpBaseNext[k]=merged.local;return;}
              if(!queueMinePush(k,merged.cloud,merged.local,row,loc))syncDiagnostic('idp-private-project',new Error('병합한 private IDP cloud 투영 실패'));return;
            }
            if(!dirty&&!srvChanged&&!mineBaseStored){
              if(typeof row.v!=='string'){syncDiagnostic('idp-private-base-missing',new Error('private IDP 첫 기준 서버 원문이 없음'));return;}
              var verifiedCloud=teamW?stripImg(row.v):row.v,expectedCloud=pushVal(loc);
              if(teamW&&typeof verifiedCloud==='string'&&verifiedCloud!==row.v){
                var scrubLocal=keepMyImg(row.v,loc);if(typeof scrubLocal!=='string'||!queueMinePush(k,verifiedCloud,scrubLocal,row,loc)){syncDiagnostic('idp-private-scrub-stale',new Error('private IDP 비공개 정리를 준비하지 못함'));return;}return;
              }
              if(typeof verifiedCloud==='string'&&verifiedCloud===expectedCloud)idpBaseNext[k]=loc;
              else syncDiagnostic('idp-private-base-different',new Error('private IDP 기준 서버 원문이 로컬 확정본과 다름'));
            }
          } else {
            /* Foreign private IDP has no authoring path on this account. Restore its
               read-only cache from the server, including local photo references. The
               reference must be durable before replacing raw/confirming the cache hash;
               a later fire-and-forget strip would dirty the just-ACKed cache again. */
            if(row&&(loc==null||dirty||row.cupd!==(m.c[k]||0))){
              if(typeof row.v!=='string'){syncDiagnostic('idp-private-other-missing',new Error('다른 선수 private IDP 서버 원문이 없음'));return;}
              if(!idpRawMergeable(k,row.v)){syncDiagnostic('idp-private-other-shape',new Error('다른 선수 private IDP 서버 판본을 확인할 수 없음'));return;}
              var otherRaw=stripOtherImg(row.v);
              if(typeof otherRaw!=='string'){syncDiagnostic('idp-private-other-shape',new Error('다른 선수 private IDP 원문을 투영할 수 없음'));return;}
              writes.push(Promise.resolve().then(function(){
                requireRoundWorkspace('idp_other_projection');
                var img=window.PSImg,projected=JSON.parse(otherRaw),photo=projected.profile&&projected.profile.photo;
                if(!img||!img.isData||!img.isData(photo))return otherRaw;
                if(typeof img.ready!=='function'||typeof img.put!=='function'||typeof img.src!=='function')
                  throw syncIssue('sync_storage','idp_other_photo','선수 사진 저장소를 확인하지 못했습니다');
                return Promise.resolve(img.ready()).then(function(){
                  requireRoundWorkspace('idp_other_photo_ready');
                  var oldDoc=null;try{oldDoc=JSON.parse(loc);}catch(_){}
                  var oldRef=oldDoc&&oldDoc.profile&&oldDoc.profile.photo;
                  if(img.isRef&&img.isRef(oldRef)&&img.src(oldRef)===photo&&typeof img.verify==='function'){
                    return Promise.resolve(img.verify(oldRef,photo)).then(function(ok){
                      requireRoundWorkspace('idp_other_photo_verified');return ok?oldRef:img.put(photo);
                    });
                  }
                  return img.put(photo);
                }).then(function(ref){
                  requireRoundWorkspace('idp_other_photo_commit');
                  if(!img.isRef||!img.isRef(ref)||img.src(ref)!==photo)
                    throw syncIssue('sync_storage','idp_other_photo','선수 사진 저장 결과를 확인하지 못했습니다');
                  projected.profile.photo=ref;return JSON.stringify(projected);
                });
              }).then(function(cacheRaw){
                requireRoundWorkspace('idp_other_cache_commit');
                if(!roundKvWrite(k,cacheRaw,writes,loc,{skipIdpStrip:true}))
                  throw syncIssue('sync_local_changed','idp_other_cache_changed','선수 읽기 자료가 확인 중 바뀌었습니다');
                if(localStorage.getItem(k)!==cacheRaw)
                  throw syncIssue('sync_storage','idp_other_cache_verify','선수 읽기 자료 저장을 확인하지 못했습니다');
                applied++;m.h[k]=hash(cacheRaw);m.c[k]=row.cupd;
              }));
            }
          }
        });
      })();
      /* ── 코치 공개 피드백(cs_idp_pub_v1_<uid>)
         코칭스태프는 선수별 키를 작성·열람하고, 선수는 자기 키만 pull한다.
         선수 답변은 본인 소유 IDP 문서(feedbackReply)에 기록하므로 이 키는 선수에게 읽기 전용이다. */
      (function(){
        var PUBP='cs_idp_pub_v1_';
        var myPub=(s&&s.uid)?(PUBP+s.uid):null;
        var teamW=isTeamWs(),role=teamW?'player':'admin';
        try{
          if(teamW&&s&&s.uid){
            var _w2=activeWsObj(),_p2=null;try{_p2=JSON.parse(localStorage.getItem('cs_perms_v1')||'null');}catch(_){}
            if(_w2&&_w2.role==='owner')role='admin';
            else if(_p2){var _me2=_p2.members&&_p2.members[s.uid];role=(_me2&&_me2.role)||_p2.defaultRole||'player';}
          }
        }catch(_){role=teamW?'player':'admin';}
        var set2={};if(myPub)set2[myPub]=1;
        Object.keys(srv).forEach(function(k){if(k.indexOf(PUBP)===0)set2[k]=1;});
        try{for(var pi=0;pi<localStorage.length;pi++){var pk=localStorage.key(pi);if(pk&&pk.indexOf(PUBP)===0)set2[pk]=1;}}catch(_){}
        Object.keys(set2).forEach(function(k){
          if(k===PUBP+'local')return;
          var mine=(k===myPub),row=srv[k],loc=null;try{loc=localStorage.getItem(k);}catch(_){}
          var PW=typeof PSIdpPubWipe!=='undefined'?PSIdpPubWipe:null,pw=PW?PW.settle(m,k,loc,hash):'';
          if(role==='player'&&!mine){
            try{localStorage.removeItem(k);}catch(_){}delete m.h[k];delete m.c[k];return;
          }
          if(role==='player'){
            if(loc!=null&&!idpRawMergeable(k,loc)){
              if(row&&typeof row.v==='string'&&row.v===loc){m.h[k]=hash(loc);m.c[k]=row.cupd;return;}
              syncDiagnostic('idp-public-player-local-shape',new Error('공개 IDP 로컬 판본을 이 버전에서 처리할 수 없음'));return;
            }
            if(row&&(loc==null||row.cupd!==(m.c[k]||0))){
              if(typeof row.v!=='string'||!idpRawMergeable(k,row.v)){syncDiagnostic('idp-public-player-pull-shape',new Error('공개 IDP 서버 원문을 확인할 수 없음'));return;}
              if(roundKvWrite(k,row.v,writes,loc)){applied++;m.h[k]=hash(row.v);m.c[k]=row.cupd;idpBaseNext[k]=row.v;}
            }
            return;
          }
          var lh=hash(loc),dirty=(lh!==(m.h[k]||'')),srvChanged=row?(row.cupd!==(m.c[k]||0)):false;
          /* 3.104 — 받기 전에 다시 쓴 문서는 서버본과 조상 없이 합친다(idp-pub-wipe.js) */
          var rebuilt=pw==='rebuilt'&&!!row;
          if(rebuilt){if(typeof row.v!=='string'){syncDiagnostic('idp-public-rebuilt-wait',new Error('rebuilt pub: wait for server raw'));return;}srvChanged=true;}
          if(loc!=null&&loc.length>MAXLEN){skippedBig++;skippedKeys.push(k);return;}
          if(loc!=null&&!idpRawMergeable(k,loc)){
            if(row&&typeof row.v==='string'&&row.v===loc){m.h[k]=lh;m.c[k]=row.cupd;return;}
            syncDiagnostic('idp-public-local-shape',new Error('공개 IDP 로컬 판본을 이 버전에서 처리할 수 없음'));return;
          }
          if(row&&typeof row.v==='string'&&row.v!==loc&&importApproved(k,loc)){
            if(!idpRawMergeable(k,row.v)){syncDiagnostic('idp-public-import-server-shape',new Error('서버 공개 IDP 판본을 이 버전에서 교체하지 않음'));return;}
            var approvedPub=importApprovedRebase(k,loc,row.v),pubRaw=approvedPub&&approvedPub.raw;
            if(pubRaw==null){syncDiagnostic('import-rebase-pending',new Error('경기 메시지 병합 대기'));return;}
            if(!idpRawMergeable(k,pubRaw)||!planIdpCandidate(k,pubRaw,loc)){syncDiagnostic('idp-public-import-shape',new Error('가져온 공개 IDP를 안전하게 올릴 수 없음'));return;}
            pushRows.push({workspace_id:wid,k:k,v:pubRaw,cupd:now,_casCupd:row.cupd});return;
          }
          if(loc==null&&!row)return;
          if(loc==null&&row){
            if(typeof row.v!=='string'||!idpRawMergeable(k,row.v)){syncDiagnostic('idp-public-pull-missing',new Error('공개 IDP 서버 원문을 확인할 수 없음'));return;}
            if(roundKvWrite(k,row.v,writes,loc)){applied++;m.h[k]=hash(row.v);m.c[k]=row.cupd;if(PW)PW.clear(m,k);if(idpRawMergeable(k,row.v))idpBaseNext[k]=row.v;}return;
          }
          if(loc!=null&&!row){
            if(!idpRawMergeable(k,loc)){syncDiagnostic('idp-public-shape',new Error('공개 IDP 형식이 아니라 올리지 않음'));return;}
            pushRows.push({workspace_id:wid,k:k,v:loc,cupd:now,_casMissing:true});idpPushCandidate[k]=loc;m.h[k]=lh;m.c[k]=now;return;
          }
          if(dirty&&!srvChanged){
            if(!idpRawMergeable(k,loc)){syncDiagnostic('idp-public-shape',new Error('공개 IDP 형식이 아니라 올리지 않음'));return;}
            pushRows.push({workspace_id:wid,k:k,v:loc,cupd:now,_casCupd:row.cupd});idpPushCandidate[k]=loc;m.h[k]=lh;m.c[k]=now;return;
          }
          if(!dirty&&srvChanged){
            if(typeof row.v!=='string'||!idpRawMergeable(k,row.v)){syncDiagnostic('idp-public-pull-shape',new Error('공개 IDP 새 서버 판본을 확인할 수 없음'));return;}
            if(roundKvWrite(k,row.v,writes,loc)){applied++;m.h[k]=hash(row.v);m.c[k]=row.cupd;if(idpRawMergeable(k,row.v))idpBaseNext[k]=row.v;}return;
          }
          if(dirty&&srvChanged){
            if(typeof row.v!=='string'){syncDiagnostic('idp-public-merge-missing',new Error('공개 IDP 서버 원문이 없음'));return;}
            if(row.v===loc){m.h[k]=lh;m.c[k]=row.cupd;idpBaseNext[k]=loc;return;}
            var pubBase=rebuilt?null:syncBaseGet(k,wid,m),pubBaseStored=!rebuilt&&syncBaseHas(k,wid),pubTrusted=typeof pubBase==='string';
            if(pubBaseStored&&!pubTrusted){syncDiagnostic('idp-public-base-untrusted',new Error('공개 IDP 기준본과 확정 meta가 맞지 않음'));return;}
            var pubMerged=pubTrusted?idpMergeRaw(k,pubBase,loc,row.v,teamW):idpMergeInitialRaw(k,loc,row.v,teamW);
            if(!pubMerged){
              syncDiagnostic('idp-public-merge-shape',new Error('공개 IDP 병합 형식을 확인할 수 없음'));return;
            }
            var pubChoice=rebuilt?'':idpConflictChoice(k,loc,row,pubMerged);if(pubChoice==='pending')return;
            if(pubChoice==='local')pubMerged={local:loc,cloud:loc};
            if(pubChoice==='server')pubMerged={local:row.v,cloud:row.v};
            if(pubMerged.cloud===row.v){if(pubMerged.local!==loc){if(!roundKvWrite(k,pubMerged.local,writes,loc))return;applied++;}m.h[k]=hash(pubMerged.local);m.c[k]=row.cupd;if(rebuilt)PW.clear(m,k);idpBaseNext[k]=pubMerged.local;return;}
            if(!planIdpCandidate(k,pubMerged.local,loc)){syncDiagnostic('idp-public-merge-stale',new Error('공개 IDP 병합 적용을 준비하지 못함'));return;}
            pushRows.push({workspace_id:wid,k:k,v:pubMerged.cloud,cupd:now,_casCupd:row.cupd});return;
          }
          if(!dirty&&!srvChanged&&!syncBaseHas(k,wid)&&row&&typeof row.v==='string'&&row.v===loc&&idpRawMergeable(k,loc))idpBaseNext[k]=loc;
        });
      })();
      /* ── 1.631 · 선수 항목(sq:<선수id>) — 한 명이 한 행 ────────────────────────
         통짜와 정확히 같은 LWW 규칙을 **키 하나당** 적용한다. 그래서 A 코치가 3번 선수를,
         B 코치가 7번 선수를 고치면 둘 다 산다(통짜였으면 나중 사람이 이겼다).
         읽는 쪽은 아직 통짜다 — 이 블록은 자료를 나르기만 하고 화면을 바꾸지 않는다.

         ⚠ 여기서는 pushHold(급감 보호)를 부르지 않는다. 항목 하나의 개수는 늘 1이라
            bigDrop 이 영원히 안 걸린다. 항목 세계의 보호는 **쓰기 지점**(PSItems.write)의
            '사라진 항목 수' 검사다 — 1.568 에서 배운 것과 같다(감지는 쓰기 지점에 붙인다). */
      (function(){
        if(!ITEMS_ACTIVE)return;
        itemsObservedChanged=itemsObserveServer(srv);
        var _ia0=applied;   /* 2.730 — 이 블록이 받은 행 수 → 회차 끝에 ps_items_rev 로 화면에 알린다 */
        var set={};
        Object.keys(idbVals||{}).forEach(function(k){ if(isItemKey(k)&&idbVals[k]!=null)set[k]=1; });
        Object.keys(srv).forEach(function(k){ if(isItemKey(k))set[k]=1; });
        var keys=Object.keys(set);
        if(!keys.length) return;
        var pushable=itemsPushAllowed();   /* 서버 규칙이 아직이면 받기만 한다(올리지 않는다) */
        var deleteReview={};itemsDeleteReviews().forEach(function(x){deleteReview[x.itemKey]=1;});
        keys.forEach(function(k){
          if(itemsStaleAPI().hold(k,heldKeys))return;
          if(deleteReview[k]){if(heldKeys.indexOf(k)<0)heldKeys.push(k);return;}
          var loc=(idbVals[k]===undefined?null:idbVals[k]);
          var row=srv[k], lh=hash(loc);
          var dirty=(lh!==(m.h[k]||'')), srvChanged=row?(row.cupd!==(m.c[k]||0)):false;
          if(loc!=null&&loc.length>MAXLEN){ skippedBig++; skippedKeys.push(k); return; }
          if(loc==null&&!row) return;
          if(loc==null&&row){ if(roundKvWrite(k,row.v,writes,loc)){ applied++; m.h[k]=hash(row.v); m.c[k]=row.cupd; } return; }
          if(!pushable){ /* 올릴 수는 없어도 받는 것은 막지 않는다 */
            if(!dirty&&srvChanged&&row){ if(roundKvWrite(k,row.v,writes,loc)){ applied++; m.h[k]=hash(row.v); m.c[k]=row.cupd; } }
            return; }
          if(itemsDeletedLive(k,loc)){
            /* Never upload a deleted player's live copy. */
            if(row&&typeof row.v==='string'){
              var cacheLabel=itemsStaleAPI().addsLabel;
              var takeCopy=cacheLabel&&cacheLabel(k.slice(ITEMP.length),loc,row.v)&&!itemsReviewKeys()[k];
              if(!dirty&&typeof itemsServerDeleted==='function'&&itemsServerDeleted(row))takeCopy=true;
              if(takeCopy){
                if(roundKvWrite(k,row.v,writes,loc)){ applied++; m.h[k]=hash(row.v); m.c[k]=row.cupd; }
                return;
              }
              resolveTeamConflict(k,loc,row,true);
              if(heldKeys.indexOf(k)>=0)writes.push(outboxMarkForOwner(s.uid,wid,k,lh,'roster-deleted-conflict'));
            }
            return;
          }
          /* 올릴 때 내가 본 판본(cupd)을 붙인다(_casCupd → PATCH cupd=eq).
             CAS가 거부되면 itemsResolveConflicts가 자료 검토를 남기고 원문을 보존한다.
             새 행은 _casMissing(ignore-duplicates)로 다른 기기의 생성을 덮지 않는다. */
          if(loc!=null&&!row){
            if(!itemsCreateAllowed(k,loc))return; /* 기기에 남은 옛 행은 보존하되 현역으로 자동 업로드하지 않는다 */
            pushRows.push({workspace_id:wid,k:k,v:loc,cupd:now,_casMissing:true,_casSoft:true}); m.h[k]=lh; m.c[k]=now; return;
          }
          if(dirty&&!srvChanged){ pushRows.push({workspace_id:wid,k:k,v:loc,cupd:now,_casCupd:row.cupd,_casSoft:true}); m.h[k]=lh; m.c[k]=now; return; }
          if(!dirty&&srvChanged){ if(roundKvWrite(k,row.v,writes,loc)){ applied++; m.h[k]=hash(row.v); m.c[k]=row.cupd; } return; }
          if(dirty&&srvChanged){
            /* Preserve both originals until the same exact review used by other
               shared data authorizes one player's complete document. */
            resolveTeamConflict(k,loc,row);
            if(heldKeys.indexOf(k)>=0)writes.push(outboxMarkForOwner(s.uid,wid,k,lh,'roster-conflict'));
          }
        });
        itemsApplied+=(applied-_ia0);
      })();
      /* ── 보안 v2 (서버 RLS와 동일 규칙, 2026-07-19) ──
         ① push 사전 필터: 내 권한 밖 키는 서버가 거부(403)하고, 한 행 거부가 배치 전체를 실패시키므로 미리 걸러낸다.
            걸러진 로컬 수정본은 다음 pull에서 서버본으로 되돌아온다(서버가 진실).
         ② 선수 역할: 민감 키(스카우트 평가·명단·게임플랜 상황·경기 기록)는 서버가 안 주므로 남은 로컬 사본도 정리. */
      (function(){
        if(!isTeamWs()||!s||!s.uid) return;
        /* 1.619 — 기본값을 '닫힘'으로 바꿨다. 예전엔 role 이 'admin' 으로 시작해서,
           권한 문서(cs_perms_v1)를 못 읽으면 **그 사람이 모든 팀 자료를 올릴 수 있었다.**
           못 읽는 상황은 드물지 않다: 새 기기 첫 부팅, 저장 공간 부족, 그리고 1.589~1.617 처럼
           권한 문서가 아예 전달되지 않던 기간. 잠금장치의 열쇠를 문 바깥에 둔 셈이었다.
           이제 문서를 못 읽으면 'player' 로 남아 아무것도 못 올린다.
           올리지 못한 자료는 m.h 를 갱신하지 않으므로 로컬에 그대로 남고, 권한 문서가
           도착한 다음 회차에 올라간다(잃지 않는다). 못 올린 키는 ps_sync_denied 로 알린다. */
        var role='player', scopes=null, permsMissing=false;
        try{
          var w=activeWsObj();
          if(w&&w.role==='owner'){ role='admin'; }
          else{
            var p=JSON.parse(permsRaw()||'null');
            if(p){ var me=p.members&&p.members[s.uid];
              role=(me&&me.role)||p.defaultRole||'player';
              if(me&&Object.prototype.toString.call(me.scopes)==='[object Array]')scopes=me.scopes.slice(); }
            else permsMissing=true;
          }
        }catch(_){ role='player'; permsMissing=true; }
        /* 권한 문서가 없어서 닫힌 것과, 진짜 선수라 닫힌 것은 완전히 다른 상황이다.
           구분해 두지 않으면 "왜 안 올라가지"를 또 못 찾는다(오늘 하루를 그렇게 썼다). */
        try{ if(permsMissing){ localStorage.setItem('ps_perms_missing','1'); syncDiagnostic('perms-missing',new Error('권한 문서를 못 읽어 쓰기를 닫았다')); }
             else localStorage.removeItem('ps_perms_missing'); }catch(_){}
        function keyScope(k){
          /* 1.631 — 선수 항목은 통짜 명단과 같은 구역이다. 여기 빠지면 else 로 떨어져 'board' 가 되는데,
             서버(supabase-item-keys.sql)는 'team' 으로 판정한다. **앱이 더 느슨하면 잠금이 아니고,
             앱이 더 엄격하면 "저장했는데 안 올라감"이 된다** — 두 표는 반드시 같아야 한다. */
          if(isItemKey(k))return 'team';
          /* 현재 팀 구성과 스카우트 대상은 scout_tool_v1 한 문서에 함께 있다.
             코칭스태프에게 팀 구성을 계속 제공하기 위해 동기화 범위는 team으로 유지하고,
             스카우트 화면은 역할 UI 게이트에서 차단한다. */
          if(k==='cs_player_del_v1')return 'team';   /* 2.612 — 선수 삭제 묘비(서버 ps_key_scope 도 team) */
          if(k==='cs_team_v1'||k==='cs_squad_v1'||k==='scout_tool_v1'||k==='cs_match_v1'||k==='cs_match_roster_v1'||k==='cs_team_matches_v1'||k==='cs_team_attrs_v1'||k==='cs_idp_daily_v1'||k==='cs_team_notice_v1')return 'team';
          /* 2.537 — 공지는 'team'(팀 운영 편집권). 안 적으면 else 로 떨어져 'board'(보관함 편집권)가 된다 —
             드릴 공유하라고 보관함 권한을 준 선수가 팀 공지까지 고칠 수 있게 된다. */
          if(k==='training_sessions_v1'||k==='cs_psched_v1'||k==='cs_pmeet_v1'||k==='cs_pwarm_v1'||k==='cs_ptrain_v1')return 'schedule';
          if(k==='cs_gamemodel_v1')return 'gamemodel';
          if(k==='cs_terms_v1')return 'terms';
          if(k===TOMBKEY)return null;
          if(k==='cs_perms_v1')return 'perms';
          /* 2.604 — 서버 ps_key_scope 와 같게: 후보 명단은 'scout'(1.540), 옛 공개 IDP 키는 'team'. 여기 빠져 else 'board' 가 되면
             board 권한만 있는 구성원의 클라이언트가 통과시키고 서버 RLS 가 403 — 회차마다 반복(sync_permission kv_push 가 2주 2천 건). */
          if(k==='cs_scout_targets_v1')return 'scout';
          if(isIdpPubKey(k))return 'team';   /* 2.741 — 실제 키는 cs_idp_pub_v1_<uid>. exact legacy 키만 보면 board로 잘못 분류된다 */
          return 'board';
        }
        function canW(k){
          if(k.indexOf('cs_idp_v1_')===0)return true;   /* IDP는 자체 규칙(위 블록에서 이미 내 것만) */
          if(k==='process_coach_v1'){ /* 1.500 일정은 운영진만 푸시(서버 가드와 같은 규칙) · 3.417 개별 «일정» 지정 */
            if(role==='admin'||role==='executive')return true;
            try{ var sp=JSON.parse(localStorage.getItem('cs_perms_v1')||'null'); if((sp&&sp.schedEdit==='staff')||(scopes&&scopes.indexOf('schedule')>=0))return role==='staff'; }catch(_){}
            return false;
          }
          if(role==='admin'||role==='executive')return true;
          if(k==='cs_perms_v1')return false;
          /* 1.621 — 담당 배정도 운영진만. 담당자가 스스로를 다른 경기에 배정할 수 있으면
             '자료마다 주인 한 명'이 무너진다 — 그래서 경기 문서와 갈라 놓은 것이다. */
          if(k==='cs_assign_v1')return false;
          /* 2.912 — 코치 피드백(cs_idp_pub_v1_<uid>: 리뷰·♥·코치 목표·경기 전달사항)은 팀 자료 편집권이 아니라
             **IDP 열람 규칙**으로 쓴다: 선수가 아니면 쓴다. 서버 RLS(kv_*_pub = ps_idp_can_view)와 쓰기 가드
             (migrations/20260930_idp_pub_write — ps_can_write_key 첫머리)가 같은 판정이다. 예전엔 여기서 'team' 구역으로
             걸러 보기 전용 코칭스태프의 코치 목표·반응이 서버에 아예 안 올라갔다. */
          if(isIdpPubKey(k))return role!=='player';
          var sc=keyScope(k); if(!sc)return true;
          if(scopes)return scopes.indexOf(sc)>=0;   /* 개별 지정이 먼저 — 잠금보다 앞선다 */
          /* 1.634 — 코칭스태프 기본은 **보기 전용**이다(사용자 확정: 임원이 전부 입력하고
             나머지는 본다). staffEdit='edit' 일 때만 예전처럼 편집한다.
             perms.js myScopes() · SQL ps_can_write_key 와 **같은 규칙이어야 한다** —
             앱이 느슨하면 잠금이 아니고, 엄격하면 "저장했는데 안 올라감"이 된다. */
          if(role==='staff'){
            /* 2.913 — 스카우팅(scout)은 편집 열림이어도 뺀다(perms.js staffIds 와 같게). 서버 ps_can_write_key 도
               migrations/20260930_staff_view_only 부터 같은 규칙을 강제한다 — 둘이 어긋나면 403 이 회차마다 반복된다. */
            try{ var sp2=JSON.parse(permsRaw()||'null'); return !!(sp2&&sp2.staffEdit==='edit')&&sc!=='scout'; }catch(_){ return false; }
          }
          return false;
        }
        var deniedKeys=[];
        var scheduleQueuedBefore=pushRows.some(function(r){return r.k===SCHEDULE_KEY;});
        var pushCandidates=pushRows.map(function(r){return r.k;});   /* 2.434 — 거르기 전 후보(아래 맵 갱신용) */
        /* 2.604 — 서버가 403 으로 거부한 키(ps_sync_403_v1, 6시간)는 그 사이 다시 밀지 않는다 — 표가 어긋나 있어도 회차마다 403 을 반복하지 않게 */
        var _s403={}; try{ _s403=JSON.parse(localStorage.getItem('ps_sync_403_v1')||'{}')||{}; }catch(_){ _s403={}; }
        pushRows=pushRows.filter(function(r){ if(_s403[r.k]&&Date.now()-(+_s403[r.k]||0)<6*3600000){ deniedKeys.push(r.k); return false; } if(canW(r.k))return true; deniedKeys.push(r.k); if(!permsMissing&&permDeniedKeys.indexOf(r.k)<0)permDeniedKeys.push(r.k); return false; });
        /* 3.058 — 앱의 권한 판정(canW)이 거절한 키는 **이 계정이 올릴 수 없는 사본**이다(구성원 기기의 cs_perms_v1 등 — 옛 판의 흔적).
           예전엔 «다음 회차로 미룸»(dependencyDeferredKeys)에 넣어 대기함에서 영원히 안 빠졌다 — 회차마다 같은 거절 · «N일째 저장 대기»(빨강) ·
           로그아웃 막힘(prelogout 의 deferred) · 관리자 «주의»(파일럿 10/16: 김포 25 · 풋볼A 16 · 재현중 11대). 이제 대기함에서만 뺀다(outboxAckSynced drop).
           m.h 는 예전처럼 되돌리므로 기기 사본은 그대로 «서버와 다름»으로 남고, 권한이 생기면 다음 회차에 올라간다(잃지 않는다). 거절 칩(ps_sync_denied)도 그대로.
           권한 문서를 못 읽은 회차(permsMissing — 일시 상태)와 서버 403 창(_s403)은 예전처럼 미룬다. */
        deniedKeys.forEach(function(k){cancelIdpCandidate(k);restoreUnconfirmedTeamKey(k,permDeniedKeys.indexOf(k)>=0);});
        if(deniedKeys.indexOf(MATCH_KEY)>=0)blockMatchReady('match-push-denied',new Error('경기 쓰기 권한이 없어 서버 확인을 완료하지 못했습니다'));
        /* ══ 2.434 · 권한 거부 키의 **지속 기록**(ps_sync_denied_map_v1) ═══════════════
           기존 ps_sync_denied(배열)는 칩이 읽고 바로 지운다(3739) — 전환 차단 판정에는 못 쓴다.
           이 맵은 { 키: 마지막 거부 시각 } 으로 남고, 같은 키가 **허용으로 판정되는 회차에 지워진다.**
           ⚠ 권한 문서를 못 읽은 회차(permsMissing)에는 기록하지 않는다 — 그건 일시 상태다(3604). */
        try{ if(!permsMissing){
          var _dm={}; try{ _dm=JSON.parse(localStorage.getItem('ps_sync_denied_map_v1')||'{}')||{}; }catch(_){ _dm={}; }
          var _now=Date.now(), _ch=false;
          deniedKeys.forEach(function(k){ _dm[k]=_now; _ch=true; });
          pushCandidates.forEach(function(k){ if(deniedKeys.indexOf(k)<0&&_dm[k]){ delete _dm[k]; _ch=true; } });
          Object.keys(_dm).forEach(function(k){ if(_now-(+_dm[k]||0)>30*86400000){ delete _dm[k]; _ch=true; } });
          if(_ch)localStorage.setItem('ps_sync_denied_map_v1',JSON.stringify(_dm));
        } }catch(_){}
        if(scheduleQueuedBefore&&!pushRows.some(function(r){return r.k===SCHEDULE_KEY;}))restoreScheduleMeta();
        /* 1.514 — 권한이 없어 못 올린 키를 기록한다. 조용히 버리면 그 사람은
           "넣었는데 새로고침하면 사라진다"만 겪는다(김포 AT코치 제보의 실제 경로). */
        try{ if(deniedKeys.length)localStorage.setItem('ps_sync_denied',JSON.stringify(deniedKeys.slice(0,6)));
             else localStorage.removeItem('ps_sync_denied'); }catch(_){}
        if(role==='player'){
          PLAYER_BLIND.forEach(function(k){
            if(canW(k))return;                          /* 그 구역 편집권을 받은 선수는 유지 */
            try{ localStorage.removeItem(k); }catch(_){}
            try{ if(window.storage&&window.storage.del)window.storage.del(k); }catch(_){}
            delete m.h[k]; delete m.c[k];
          });
          /* 1.631 — 항목도 같이 정리한다. 서버는 안 주지만(supabase-item-keys.sql),
             이사 전에 받아 뒀거나 역할이 나중에 내려간 기기에는 사본이 남는다. */
          if(!canW('sq:'))(function(){
            try{ idbItemKeys().then(function(ks){ ks.forEach(function(k){
              try{ window.storage.del(k); }catch(_){}
              delete m.h[k]; delete m.c[k];
            }); }); }catch(_){}
          })();
        }
      })();
      function restoreScheduleMeta(){
        if(!scheduleMetaBefore||scheduleMetaRestored)return;scheduleMetaRestored=true;
        if(scheduleMetaBefore.h===undefined)delete m.h[SCHEDULE_KEY];else m.h[SCHEDULE_KEY]=scheduleMetaBefore.h;
        if(scheduleMetaBefore.c===undefined)delete m.c[SCHEDULE_KEY];else m.c[SCHEDULE_KEY]=scheduleMetaBefore.c;
        m.n=m.n||{};if(scheduleMetaBefore.n===undefined)delete m.n[SCHEDULE_KEY];else m.n[SCHEDULE_KEY]=scheduleMetaBefore.n;
        syncBaseSet(SCHEDULE_KEY,scheduleMetaBefore.base,wid);
        m.r=m.r||{};delete m.r[SCHEDULE_KEY];
        if(roundWorkspaceCurrent())invalidateScheduleReadyLocal();
        applied=Math.max(0,applied-scheduleAppliedPlanned);scheduleDeferred=true;
      }
      function schedulePushCurrent(){
        if(schedulePushExpected==null)return true;
        var cur=null;try{cur=localStorage.getItem(SCHEDULE_KEY);}catch(_){}
        if(cur===null&&(scheduleMirrorLeft!==null||scheduleMirrorFull&&scheduleMirrorQuota()&&scheduleMirrorStale&&scheduleMirrorStale.v===schedulePushExpected))cur=schedulePushExpected;
        return !scheduleGuard.stale&&!scheduleHeld()&&cur===schedulePushExpected;
      }
      function commitScheduleReady(){
        if(scheduleDeferred||schedulePushHeld||scheduleDependencyBlocked||scheduleGuard.stale||scheduleHeld())return true;
        if(schedulePushExpected!==null){
          if(!schedulePushConfirmed){restoreScheduleMeta();return true;}
          scheduleExpectedRaw=schedulePushExpected;scheduleObserved=true;
        }
        if(!scheduleObserved)return true;
        return scheduleReadyCommit(m,scheduleExpectedRaw,s.uid,wid,roundOwnerSeal,roundWorkspaceCurrent);
      }
      function commitMatchReady(){
        /* 기존의 유효한 준비표를 routine defer 하나 때문에 닫지는 않는다. 다만 이번 회차가
           경기 키를 미뤘거나 거부·보류했다면 새 준비표를 절대 발급하지 않는다. */
        if(matchReadyBlocked||dependencyDeferredKeys.indexOf(MATCH_KEY)>=0||heldKeys.indexOf(MATCH_KEY)>=0||skippedKeys.indexOf(MATCH_KEY)>=0)return true;
        if(!matchResolutionPlanned)return true;
        if(!matchResolved){blockMatchReady('match-push-unconfirmed',new Error('경기 서버 저장 확인을 받지 못했습니다'));return true;}
        requireRoundWorkspace('match_ready_commit');
        if(String(activeWs()||'')!==String(wid)){
          blockMatchReady('match-workspace-changed',new Error('경기 확인 중 워크스페이스가 바뀌었습니다'));
          var we=new Error('경기 확인 워크스페이스가 바뀌었습니다');we.psCode='match_workspace_changed';throw we;
        }
        var waitMirror=Promise.resolve(editMirrorCommit).then(function(){
          requireRoundWorkspace('match_ready_mirror');
          return (window.PSStorage&&PSStorage.sharedReady)?PSStorage.sharedReady(MATCH_KEY):true;
        });
        return waitMirror.then(function(){
          requireRoundWorkspace('match_ready_idb');
          if(!window.storage||!window.storage.get)throw new Error('경기 저장소를 확인할 수 없습니다');
          return window.storage.get(MATCH_KEY);
        }).then(function(rec){
          requireRoundWorkspace('match_ready_exact');
          if(String(activeWs()||'')!==String(wid)){
            blockMatchReady('match-workspace-changed',new Error('경기 저장소 확인 중 워크스페이스가 바뀌었습니다'));
            var moved=new Error('경기 확인 워크스페이스가 바뀌었습니다');moved.psCode='match_workspace_changed';throw moved;
          }
          var idb=rec&&rec.value!=null?String(rec.value):null,mirror=null;
          try{mirror=localStorage.getItem(MATCH_KEY);}catch(e){throw e;}
          var marker=null;
          if(matchExpectedRaw===null&&idb===null&&mirror===null)marker={w:String(wid),present:false,h:''};
          else if(typeof matchExpectedRaw==='string'&&idb===matchExpectedRaw&&mirror===matchExpectedRaw)
            marker={w:String(wid),present:true,h:hash(matchExpectedRaw)};
          if(marker)return matchReadyCommit(m,marker);
          /* 2.917 — 서버가 이번 회차에 올린 원문을 받은 **뒤** 사용자가 또 입력했다(IDB·거울이 새 입력으로 서로 같다).
             서버는 방금 올린 판을 가졌으니 meta(h·c·기준본)는 그 판에 두고 준비표만 닫는다.
             예전엔 여기서 회차를 실패시키며 meta 를 회차 전으로 되돌렸다 → 다음 회차가 «내 로컬이 바뀌었고 서버도 바뀌었다»로 읽어
             **자기 저장끼리 «자료 확인» 충돌**을 만들었다(9/30 재현, 7일 match_not_ready 4명). 새 입력은 곧 한 번 더 보낸다. */
          if(matchPushPlanned&&matchResolved&&typeof matchExpectedRaw==='string'&&idb!==null&&idb===mirror&&idb!==matchExpectedRaw){
            matchReadyBlocked=true;matchTouched=true;
            m.r=m.r||{};delete m.r[MATCH_KEY];
            if(roundWorkspaceCurrent())matchReadyInvalidate();
            if(dependencyDeferredKeys.indexOf(MATCH_KEY)<0)dependencyDeferredKeys.push(MATCH_KEY);
            matchNewerRetry=true;
            syncDiagnostic('match-local-newer',new Error('경기 저장 확인 뒤 새 입력 — 곧 이어서 올립니다'));
            return true;
          }
          blockMatchReady('match-exact-mismatch',new Error('경기 서버 확인 원문·IDB·거울이 다릅니다'));
          var e=new Error('경기 서버 확인 원문·IDB·거울 확인이 끝나지 않았습니다');e.psCode='match_not_ready';throw e;
        });
      }
      /* IDB/CAS 확인 뒤에만 전송한다. 새 입력이면 다음 회차로 미룬다. */
      return Promise.all(writes).then(function(){
        if(!scoutPushCurrent())deferScout('scout-local-changed');
        if(matchWriteGuards.some(function(g){return !!(g&&g.stale);}))
          blockMatchReady('match-cas-stale',new Error('경기 저장 중 더 새로운 편집을 발견했습니다'));
        /* CAS가 막은 원문을 marker만 닫고 서버에는 계속 보내면, 바로 그 새 편집을
           옛 판으로 덮는다. 어떤 fail-closed 사유든 이 회차의 경기 push도 함께 제거한다. */
        if(matchReadyBlocked)pushRows=pushRows.filter(function(r){return r.k!==MATCH_KEY;});
        return syncBaseReady();
      }).then(function(){   /* 2.730 — IDB 쓰기가 끝난 뒤에 «행이 왔다» 신호 */
        if(scheduleGuard.stale)restoreScheduleMeta();
        if(!schedulePushCurrent()){
          var hadMatch=pushRows.some(function(r){return r.k==='cs_team_matches_v1';});
          pushRows=pushRows.filter(function(r){return r.k!==SCHEDULE_KEY&&r.k!=='cs_team_matches_v1';});
          if(hadMatch)deferScheduleMatch();
          if(!scheduleGuard.stale)restoreScheduleMeta();
        }
        return outboxMarkRows(wid,pushRows,m,s.uid,roundWorkspaceCurrent).then(function(){
          if(!scoutPushCurrent())deferScout('scout-local-changed');
          if(!schedulePushCurrent()){
            var hadMatch=pushRows.some(function(r){return r.k==='cs_team_matches_v1';});
            pushRows=pushRows.filter(function(r){return r.k!==SCHEDULE_KEY&&r.k!=='cs_team_matches_v1';});
            if(hadMatch)deferScheduleMatch();
            restoreScheduleMeta();
          }
          return kvPushRows(at,pushRows,function(ch){
            pushLog(wid,ch);
            (ch||[]).forEach(function(sent){
              if(sent){confirmedPushKeys[sent.k]=1;m.c[sent.k]=sent.cupd;var candidate=teamPushCandidates[sent.k];if(candidate&&candidate.row===sent)candidate.confirmed=true;}
              /* IDP base는 CAS가 실제 성공한 뒤에만 전진한다. 미리 바꾸면 전송 직전 다른
                 기기가 저장해 CAS 0행이 된 다음 회차에서 옛 meta hash와 기준본이 갈라진다. */
              if(sent&&Object.prototype.hasOwnProperty.call(idpPushCandidate,sent.k))confirmIdpCandidate(sent.k);
              /* blobPrepRows는 같은 요청 객체의 그림을 검증된 참조로 바꾼다.
                 서버가 그 요청을 실제로 수락했을 때, 변환 전 기기 원문을 확정한다. */
              if(sent&&sent.k===SCHEDULE_KEY&&sent===schedulePushRow)schedulePushConfirmed=true;
              if(sent&&sent.k===SCOUT_KEY&&scoutStage&&sent.v===scoutStage.raw)scoutStage.confirmed=true;
              if(sent&&sent.k===MATCH_KEY&&matchPushPlanned){
                if(sent.v===matchExpectedRaw)matchResolved=true;
                else blockMatchReady('match-push-confirm-mismatch',new Error('경기 push 확인 원문이 다릅니다'));
              }
            });
          },'kv_push',function(){return roundWorkspaceCurrent()&&scoutPushCurrent();},valueRound).then(function(res){
            /* 403 개별 격리는 배치 전체를 reject하지 않는다. onOk가 오지 않은
               경기를 성공으로 간주하지 않고 meta/outbox를 예전 상태로 돌린다. */
            if(matchPushPlanned&&!matchResolved)blockMatchReady('match-push-unconfirmed',new Error('경기 push 확인 응답이 없습니다'));
            if(schedulePushExpected!==null&&!schedulePushConfirmed)restoreScheduleMeta();
            if(scoutStage&&scoutStage.push&&!scoutStage.confirmed)deferScout('scout-push-unconfirmed');
            Object.keys(teamPushCandidates).forEach(function(k){restoreUnconfirmedTeamKey(k,permDeniedKeys.indexOf(k)>=0);});   /* 3.058 — 권한 거절 키는 미루지 않는다(위 canW) · forEach 의 순번이 noDefer 로 들어가지 않게 */
            return itemsResolveConflicts(at,wid,roundWorkspaceCurrent,m).then(function(){return res;});
          });   /* 2.731 */
        });
      }).then(function(){return commitIdpBasesAndMeta();}).then(function(){return commitScheduleReady();}).then(function(){return commitMatchReady();}).then(function(){return commitScoutReady();}).then(function(){ libraryRoundStarted=true; return syncLibrary(at,m,now,wid,roundWorkspaceCurrent); }).then(function(lr){
        applied+=(lr&&lr.applied)||0;
        m.last=Date.now();requireRoundWorkspace('round_meta_final');setMetaExact(m);lastIssue=null;   /* 2.625 */
        if(itemsApplied>0||itemsObservedChanged){try{localStorage.setItem('ps_items_rev',String(Date.now()));}catch(_){}} /* 첫 서버 확인도 확정 메타 뒤에 화면에 알린다 */
        try{ rtConnect(); }catch(_){}   /* 2.628 — 회차가 성공하면 실시간 채널도 맞춰 둔다(워크스페이스가 바뀌었으면 다시 붙는다) */
        /* 개인 자료(매치데스크·노트)는 팀 공간에서 일하는 중에도 내 개인 공간에 백업한다 —
           setMeta 뒤에 두어, 개인 채널이 쓴 m.p 상태를 본 동기화 메타가 덮지 않게 한다 */
        var personalError=null;
        var doPersonal=Promise.resolve().then(function(){return syncPersonal(at,roundWorkspaceCurrent);}).then(function(n){applied+=n||0;})
          .catch(function(e){
            if(!roundWorkspaceCurrent())throw e;
            personalError=classifySyncError(e); /* 팀 저장은 완료됐지만 개인 실패 표시는 syncState에 남긴다. */
          });
        try{ pruneConflictCopies(); }catch(_){}
        syncErr=false;
        /* 용량 초과로 빠진 항목: 조용히 넘어가면 "저장됐다"고 오해한다 → 목록을 남기고 경고 칩으로 알린다 */
        var prev=skippedList().join(','), curKeys=skippedKeys.slice();
        try{ if(curKeys.length)localStorage.setItem(SKIPKEY,JSON.stringify(curKeys)); else localStorage.removeItem(SKIPKEY); }catch(_){}
        /* 편집·CAS 때문에 이번 회차에서 일정만 미룬 경우, 다른 키가 성공했다고
           일정 outbox까지 지우면 설정에는 '최신'이라 뜨면서 실제 일정은 대기한다. */
        /* 급감 hold와 그 의존성 보류는 아직 서버 확인을 받은 것이 아니다.
           예전 meta hash가 우연히 현재 raw와 같아도 outbox를 지우지 않는다. */
        var ackSkipped=curKeys.concat(heldKeys,dependencyDeferredKeys,KEYS.filter(function(k){return PERSONAL[k];}));
        if(scheduleDeferred||scheduleDependencyBlocked||scheduleHeld())ackSkipped.push(SCHEDULE_KEY);
        return doPersonal.then(function(){return holdConflictClearConfirmed(m,roundWorkspaceCurrent);}).then(function(){ return outboxAckSynced(wid,m,ackSkipped,lr&&lr.ackHash,roundWorkspaceCurrent,permDeniedKeys); }).then(function(){
        busy=false; try{ clearTimeout(busyDog); }catch(_){}
        requireRoundWorkspace('round_ack_final');
        rosterSyncMark={uid:s.uid,wid:wid,seal:roundOwnerSeal,at:Date.now()};
        clearSyncRetry();
        var remain=visiblePendingInfo(wid);
        var msg=remain.count?('올리는 중 · '+remain.count):'팀과 같아요 · '+new Date(m.last).toLocaleTimeString();   /* 2.625 말 바꾸기 */
        if(heldKeys.length)msg='자료 확인이 필요해요 · '+heldKeys.length;
        if(personalError)msg=syncState().text;
        else if(personalReviewList().length)msg='개인 자료 확인이 필요해요 · '+personalReviewList().length;
        if(skippedBig)msg+=' (용량 초과 '+skippedBig+'개 제외)';
        setStatus(msg);
        try{ cacheWaitEnd(true); }catch(_){}   /* 2.675 — 지운 뒤 첫 회차가 끝났다 */
        if(curKeys.length && curKeys.join(',')!==prev){
          chip('⚠ '+curKeys.map(keyLabel).join('·')+' — 용량이 커서 동기화되지 않았어요 (이 기기에만 있음)');
        }
        /* 권한이 없어 **앱이** 못 올린 것 — 사라지기 전에 알린다 */
        try{
          var dk=JSON.parse(localStorage.getItem('ps_sync_denied')||'[]');
          if(dk&&dk.length){
            var why=(function(){ try{ return localStorage.getItem('ps_perms_missing')==='1'
              ? ' · 권한 정보를 아직 못 받았어요, 잠시 뒤 다시 시도됩니다'
              : ' · 운영진에게 요청하세요'; }catch(_){ return ' · 운영진에게 요청하세요'; } })();
            chip('⚠ '+dk.map(keyLabel).join('·')+' — 편집 권한이 없어 저장되지 않았어요'+why);
            localStorage.removeItem('ps_sync_denied');
          }
        }catch(_){}
        /* 실제 서버 거부는 kvPushRows의 return=representation 원문 대조가 즉시
           fail-closed로 처리한다. 성공 뒤 ps_kv_denied를 다시 읽으면 다른 회차의
           옛 거부 행을 이번 저장 실패로 오인해 헛경고를 띄울 수 있어 조회하지 않는다. */
        /* 1.545 — 충돌 경고 칩 제거(사용자 지시).
           여러 기기를 오가며 쓰면 이 경고가 계속 쌓여서, 지워도 다음 동기화에 또 떴다.
           작업 중 화면을 덮는 데다 매번 같은 말이라 결국 읽히지 않는 알림이 됐다.
           **밀려난 변경 자체는 그대로 보관한다** — 계정 팝업의 조용한 줄에서 언제든 되돌릴 수 있다.
           (지우는 게 아니라 알리는 방식만 바꾼 것) */
        try{ renderUI(); }catch(_){}
        if(applied>0) onApplied(reason,applied);
        /* 1.611 — 마지막으로 서버와 맞춘 시각. 설정의 '팀에서 받기' 줄이 이 값으로
           "3분 전에 받았습니다"를 말한다. 수동으로 누른 때만이 아니라 자동 회차도 남겨야
           숫자가 진실이 된다(자동으로 이미 받아 놓고 "아직 받은 적 없음"이라 하면 거짓말이다). */
        try{ localStorage.setItem('ps_last_pull_at', String(Date.now())); }catch(_){}
        try{ if(window.parent&&window.parent.__psRefreshPullState) window.parent.__psRefreshPullState(); }catch(_){}
        if(scheduleDeferred&&!scheduleHeld())setTimeout(function(){syncNow('schedule-stale-retry');},1100);
        else if(scheduleDependencyRetry&&!scheduleHeld())setTimeout(function(){syncNow('schedule-dependency-retry');},350);
        else if(matchNewerRetry)setTimeout(function(){syncNow('match-newer-retry');},350);   /* 2.917 */
        var result={pushed:Object.keys(confirmedPushKeys).length+((lr&&lr.pushed)||0),applied:applied,skipped:curKeys,personalError:personalError,
          held:heldKeys.slice(),deferred:dependencyDeferredKeys.slice(),pending:remain.count,scheduleDeferred:scheduleDeferred};
        try{syncValueFinish(valueRound,result);}catch(_){}
        try{syncObservationRoundDone(observationOwner,result);}catch(_){}
        /* 선수 파일을 오프라인에서 가져왔어도 예전 sq:*는 block 때문에 이 회차에 올라가지 않는다.
           통짜 선수단 회차가 성공한 바로 여기에서만 exact 항목을 만들고, 두 번째 회차로 전송한다.
           exact/목록 검사가 실패하면 block을 남겨 부분 항목이 다음 자동 동기화에 섞이지 않게 한다. */
        return result;
        });
      }).catch(function(e){
        restoreScheduleMeta();
        /* CAS 미확정/기준본 commit 실패라면 이 회차가 합쳐 쓴 값만 exact로 되돌린다.
           그 뒤 다른 탭이 쓴 값은 비교에서 달라지므로 그대로 보존된다. */
        rollbackIdpLocal();
        /* 다른 키의 실패가 이미 서버 확인을 마친 경기까지 영구 잠그면
           선발 저장 다음 국면 편집을 할 수 없다. 전체 회차의 성공 메타는
           쓰지 않고, 같은 소유자의 서버 원문·IDB·거울 일치만 다시 확인한다. */
        return Promise.resolve().then(function(){
          if(roundWorkspaceCurrent()&&matchResolutionPlanned&&matchResolved)return commitMatchReady();
        }).catch(function(readyError){
          syncDiagnostic('match-ready-recovery',readyError);
        }).then(function(){
          if(roundWorkspaceCurrent()&&matchTouched&&matchReadyPending){
            try{blockMatchReady('match-round-failed',e);}catch(ie){syncDiagnostic('match-ready-fail-close',ie);}
          }
          return typeof libraryAfterRoundFailure==='function'?libraryAfterRoundFailure(e,at,wid,roundWorkspaceCurrent,libraryRoundStarted):null;   /* typeof — 회차 구간만 잘라 쓰는 시험 하네스 */
        }).then(function(){ throw e; });
      });
    });
  }).catch(function(e){
    busy=false; try{ clearTimeout(busyDog); }catch(_){}
    /* 1.647 — 경기 연결 가드는 잘못된 날짜·상대·시간을 예외 대신 기존 서버본으로
       지킨다. kvPushRows가 그 2xx 거부를 발견하면 예전에는 여기서 일반 실패로 끝나,
       같은 로컬본을 매번 다시 보내고 워크스페이스 전환도 영구히 막혔다.

       실패 회차의 m은 일부 행을 "올림"으로 미리 바꾼 임시 상태라 저장하면 안 된다.
       fresh meta의 경기 cupd만 0으로 만들어 다음 새 회차가 서버 raw를 반드시 받고,
       위의 경기 전용 server-wins + rescue 경로로 안전하게 맞추게 한다. 다른 키가
       함께 거부됐거나 서버 행이 없는 경우에는 이 예외를 삼키지 않는다. */
    var rejectedRetry=rejectedMatchRetry(e,wid);
    if(rejectedRetry){
      syncErr=false;
      setStatus('팀 것이 더 새로워요 · 다시 맞추는 중');   /* 2.715 — 경기 전용 문구였다 */
      try{renderUI();}catch(_){}
      return rejectedRetry;
    }
    var info=classifySyncError(e),pi=pendingInfo(wid);
    /* 2.916 — 숨김·잠자기·깨어난 직후의 일시 끊김과, 연속 편집이 앞선 저장을 밀어낸 경합은 오류가 아니다.
       빨간 상태·오류 기록 없이 곧 다시 맞춘다(대기 항목·재시도는 그대로). */
    var ctx=syncRoundContext(reason,roundHid0,roundT0,roundP0),quiet=syncQuietFailure(e,info,ctx);
    syncErr=info.code!=='sync_offline'&&!quiet;
    if(!quiet&&!(lastIssue&&lastIssue.code==='sync_storage'&&lastIssue.uid===s.uid&&lastIssue.wid===wid))lastIssue={code:info.code,stage:info.stage,at:Date.now(),uid:s.uid,wid:wid};   /* 2.625 */
    try{syncValueFinish(valueRound,{error:info.code});}catch(_){}
    try{syncObservationRoundDone(observationOwner,{error:info.code});}catch(_){}
    if(quiet)setStatus('다시 맞추는 중…'+(pi.count?(' · 이 기기에 '+pi.count+'건 안전하게 있어요'):''));
    else setStatus((info.code==='sync_offline'?'오프라인이에요':'못 올렸어요 · '+syncReasonText(info.code))
      +(pi.count?(' · 이 기기에 '+pi.count+'건 안전하게 있어요'):'')+(info.code==='sync_offline'?'':' · 곧 다시 시도해요'));   /* 2.625 말 바꾸기 */
    /* 2.631 — 원인 문장을 남긴다(내용·토큰 없음, 120자). meta {stage,code} 만으로는 서버에서 무엇인지 알 수 없었다
       2.916 — 이름·메시지 없는 값(null·Event)도 무엇인지 남기고, 회차 이유·숨김·잠자기·직전 진단 단계를 같이 싣는다. */
    /* 2.917 — 오프라인은 앱 오류가 아니다(기기 상태). 상태 줄은 «오프라인이에요»로 말하고 서버 오류 기록은 남기지 않는다(7일 11명·39건) */
    if(!quiet&&info.code!=='sync_offline'){try{eventTrack('sync_failed',{status:'error',feature:'sync',error_code:info.code,meta:syncFailMeta(e,info,ctx)});}catch(_){}}
    try{ renderUI(); }catch(_){}
    syncDiagnostic(info.stage,e);
    return outboxFail(wid,info).then(function(){if(info.code!=='sync_offline')scheduleSyncRetry();return {error:String(e),code:info.code,pending:pi.count,rejectedKeys:(e&&Array.isArray(e.psRejectedKeys))?e.psRejectedKeys.slice(0,20):null};});   /* 2.586 — 거부된 키를 전환 출구가 쓴다 */
  });
}
/* ── 2.916 · 회차 실패 판정·기록 ── (syncNowCore 와 같은 구간에 둔다: 시험 하네스가 이 구간을 통째로 읽는다) */
var lastServerKeys=null;   /* 2.916 — 마지막 회차 kv_meta 가 말한 키 목록(내용 없음) */
/* 2.916 — 회차가 숨김·잠자기·깨어남 순간에 걸렸는지 알기 위한 표식. 네트워크·시간 초과의 대부분이
   메타 조회(kv_meta) 한 번 끊김이었다 — 사파리는 숨길 때 요청을 끊고(Load failed), 맥은 잠에서 깬 직후 망이 안 붙어 있다. */
var syncHiddenSeq=0,syncWakeAt=0;
try{
  document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='hidden')syncHiddenSeq++; else {syncWakeAt=Date.now();syncActivityAt=Date.now();} });
  window.addEventListener('focus',function(){ syncActivityAt=Date.now(); });   /* 2.918 */
  window.addEventListener('pagehide',function(){ syncHiddenSeq++; });
  window.addEventListener('pageshow',function(){ syncWakeAt=Date.now(); });
  window.addEventListener('online',function(){ syncWakeAt=Date.now(); });
}catch(_){}

/* 2.916 — 회차 실패 기록 도우미 */
function syncRoundContext(reason,hid0,t0,p0){
  var hiddenNow=false;try{hiddenNow=document.visibilityState==='hidden';}catch(_){}
  var slept=false;try{if(p0)slept=(Date.now()-t0)-(performance.now()-p0)>5000;}catch(_){}
  return {reason:String(reason||''),hiddenNow:hiddenNow,hid:syncHiddenSeq!==hid0,slept:slept,wakeMs:syncWakeAt?Date.now()-syncWakeAt:-1};
}
function syncQuietFailure(e,info,ctx){
  if(info.code==='sync_local_changed'&&info.stage==='storage_source_changed')return true;   /* 연속 편집 경합 — 다음 회차가 새 값으로 맞춘다 */
  if(info.code==='sync_local_changed'&&info.stage==='schedule_ready_exact'&&e&&e.psNewerLocal)return true;   /* 2.917 — 회차 중 일정 새 입력: 3-way 병합이 다음 회차에 맞춘다 */
  var transientIdbErr=info.code==='sync_storage'&&/^(AbortError|TimeoutError|UnknownError|TransactionInactiveError)$/.test(String(e&&e.name||''));
  if(info.code!=='sync_network'&&info.code!=='sync_timeout'&&!transientIdbErr)return false;
  return ctx.hiddenNow||ctx.hid||ctx.slept||ctx.reason==='hide'||ctx.reason==='interval-bg'||(ctx.wakeMs>=0&&ctx.wakeMs<15000);
}
function errText(e){
  if(e==null)return '';
  if(typeof e!=='object')return String(e);
  var m=String(e.message||'');
  if(!m){try{if(typeof Event!=='undefined'&&e instanceof Event)m='event:'+e.type;else{m=String(e);if(/^\[object /.test(m))m='';}}catch(_){m='';}}
  return m;
}
function errNameOf(e){
  if(e==null)return '<'+e+'>';
  if(typeof e!=='object')return typeof e;
  return String(e.name||(e.constructor&&e.constructor.name)||'Object');
}
function syncFailMeta(e,info,ctx){
  var src='';try{for(var i=SYNC_DIAG_LOG.length-1;i>=0;i--){var d=SYNC_DIAG_LOG[i];if(Date.now()-d.at>10000)break;if(d.stage&&d.stage!==info.stage){src=d.stage;break;}}}catch(_){}
  var out={stage:info.stage,code:info.code,name:errNameOf(e).slice(0,40),msg:errText(e).replace(/eyJ[A-Za-z0-9._-]{20,}/g,'<tok>').slice(0,120),
    reason:ctx.reason.slice(0,40),hid:ctx.hid?1:0,slept:ctx.slept?1:0,wake:ctx.wakeMs>=0?Math.min(86400,Math.round(ctx.wakeMs/1000)):-1};
  if(src)out.source=src.slice(0,48);
  return out;
}
/* 2.918 — 주기 동기화 간격. 올릴 것이 있으면 예전 그대로(보일 때 45초·숨김 3분).
   ② 실시간(ps_kv_ping)이 붙어 있으면 팀 자료 변경은 바로 알려 오므로 3분(보관함 변경은 최대 3분 늦게 보인다 — 사용자 승인한 대가)
   ③ 보이지만 방치된 창(포커스 없음·15분 입력 없음)은 5분, 숨긴 창은 10분 — 돌아오는 순간 'show' 회차가 곧바로 맞춘다. */
var lastRoundStartAt=0,syncActivityAt=Date.now();
function syncMarkActivity(){ syncActivityAt=Date.now(); }
function syncWatchInput(w){
  try{ if(!w||w.__psActWatch)return; w.__psActWatch=1;
    ['pointerdown','keydown','wheel','touchstart'].forEach(function(ev){ w.addEventListener(ev,syncMarkActivity,{capture:true,passive:true}); });
  }catch(_){}
}
/* 입력은 대부분 같은 출처 iframe 안에서 일어나 셸로 올라오지 않는다 — 프레임마다(새로 열리거나 다시 불러오면 다시) 붙인다 */
function syncWatchFrames(){
  syncWatchInput(window);
  try{ var fs=document.querySelectorAll('iframe'); for(var i=0;i<fs.length;i++){ try{ syncWatchInput(fs[i].contentWindow); }catch(_){} } }catch(_){}
}
function syncIntervalGap(hidden){
  var pending=0; try{ pending=visiblePendingInfo(activeWs()).count||0; }catch(_){}
  if(pending)return hidden?180000:45000;
  if(hidden)return 600000;
  var focused=true; try{ focused=document.hasFocus(); }catch(_){}
  if(!focused||Date.now()-syncActivityAt>900000)return 300000;
  try{ if(rtConnected())return 180000; }catch(_){}
  return 45000;
}
function syncIntervalDue(hidden){ return Date.now()-lastRoundStartAt>=syncIntervalGap(hidden)-3000; }
/* 서버 변경을 로컬에 반영한 뒤: 부팅 직후면 1회 새로고침으로 각 탭에 반영, 사용 중이면 안내 칩 */
function onApplied(reason,n){
  if(reason==='boot'){
    /* 1.981 — 부팅 새로고침은 스플래시가 아직 떠 있을 때만(사용자 "새로고침하니까 이상하게 계속 뜨다가 돼" = 화면이 뜬 뒤 통째로 다시 로드돼 두 번 뜨던 것).
       화면이 이미 보인 뒤라면 새로고침하지 않는다 — 1.513 메모대로 각 화면은 storage 이벤트로 갱신된다 */
    var _stillSplash=false; try{ _stillSplash=!!(document.body&&document.body.classList.contains('ps-booting')); }catch(_){}
    try{
      if(_stillSplash&&!sessionStorage.getItem(RLKEY)){ sessionStorage.setItem(RLKEY,'1'); markSelfReload(); location.reload(); return; }
    }catch(_){}
  }
  try{ sessionStorage.removeItem(RLKEY); }catch(_){}
  /* 1.513 — '다른 기기의 변경 N건 반영됨' 칩 제거(사용자 지시).
     정상 동작을 매번 알리는 알림이라 작업 중 시야만 가렸다. 화면은 이미 storage 이벤트로 갱신되고,
     밀려서 잃은 변경이 있을 때만 뜨는 경고 칩(위 conflict 칩)은 그대로 남는다. */
}
function chip(msg,onClick){
  try{
    var c=document.getElementById('psSyncChip');
    if(!c){ c=document.createElement('button'); c.id='psSyncChip';
      /* 데이터 충돌·유실 경고다 — 검정 과묵 톤 대신 호박색 경고 톤, 하단 CTA와 안 겹치게 위로 */
      c.style.cssText='position:fixed;left:50%;bottom:74px;transform:translateX(-50%);z-index:99999;max-width:min(92vw,560px);border:1px solid #E2C66B;border-radius:12px;padding:11px 16px;background:#FFF8E6;color:#7A5B12;font:700 13px/1.45 Pretendard,-apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.22);cursor:pointer;text-align:left;';
      document.body.appendChild(c); }
    c.textContent=msg; c.style.display='block';
    c.onclick=function(){ c.style.display='none'; if(onClick)onClick(); };
    clearTimeout(c.__t); c.__t=setTimeout(function(){ c.style.display='none'; },12000);
  }catch(_){}
}

/* ── 워크스페이스 전환/생성/초대/합류 ── */
var switching=false, switchingAt=0;   /* 2.258 — 언제부터 전환 중인지 */
var switchGen=0;   /* A newer attempt or timeout fences the old chain at staleStop. */
var workspaceSourceSuspended=null;
/* Read-only proof for a frame whose already-flushed source is suspended by
   this transition. It never authorizes a write or a target-prefix read. */
function workspaceSourceSuspension(){try{return workspaceSourceSuspended?workspaceSourceSuspended():null;}catch(_){return null;}}
var WS_SWITCH_GUARD='ps_ws_switch_guard_v1',WS_SWITCH_EPOCH='ps_ws_switch_epoch_v1',localSwitchToken='';
function workspaceSwitchGuardRaw(){try{return String(localStorage.getItem(WS_SWITCH_GUARD)||'');}catch(_){return '';}}
function workspaceSwitchEpochRaw(){try{return String(localStorage.getItem(WS_SWITCH_EPOCH)||'');}catch(_){return '';}}
function workspaceSwitchGuardRead(){
  var raw=workspaceSwitchGuardRaw();if(!raw)return null;
  try{var g=JSON.parse(raw);if(!g||!g.token||!g.from)return null;
    /* 만료 guard는 읽는 곳에서 지우지 않는다. localStorage get→remove는 원자적이지
       않아 그 사이 새 전환 guard까지 지울 수 있다. 다음 guardStart의 setItem이
       만료 값을 안전하게 덮는다. 부팅은 전환 잠금을 얻은 뒤에만 정리한다. */
    if(Date.now()-(+g.at||0)>90000)return null;
    return g;
  }catch(_){return null;}
}
/* Only bootstrap holding the origin transition lock may remove an abandoned guard.
   Keep the epoch: delayed work from before the interrupted switch must stay fenced. */
function clearExpiredWorkspaceGuard(lock){
  if(!lock||lock.name!==WORKSPACE_TRANSITION_LOCK||lock.mode!=='exclusive')return false;
  try{
    var raw=workspaceSwitchGuardRaw(),g=raw?JSON.parse(raw):null;
    if(!g||g.v!==1||!g.token||!g.from||typeof g.at!=='number'||!isFinite(g.at)||g.at<=0||Date.now()-g.at<=90000)return false;
    if(workspaceSwitchGuardRaw()!==raw)return false;
    localStorage.removeItem(WS_SWITCH_GUARD);return true;
  }catch(_){return false;}
}
function workspaceSwitchGuardStart(from,to){
  if(workspaceSwitchGuardRead())return '';
  var token='wsg'+Date.now().toString(36)+Math.random().toString(36).slice(2),epoch=token+':'+Math.random().toString(36).slice(2),raw=JSON.stringify({v:1,token:token,from:String(from||''),to:String(to||''),at:Date.now(),epoch:epoch});
  try{
    /* guard를 먼저 보이고 영속 epoch를 뒤에 바꾼다. 기존 창은 guard로 즉시
       잠기고, 전환 전 bootstrap은 guard가 지워진 뒤에도 epoch 불일치로 완료를 취소한다. */
    localStorage.setItem(WS_SWITCH_GUARD,raw);if(localStorage.getItem(WS_SWITCH_GUARD)!==raw)return '';
    localStorage.setItem(WS_SWITCH_EPOCH,epoch);
    if(localStorage.getItem(WS_SWITCH_GUARD)!==raw||workspaceSwitchEpochRaw()!==epoch){
      if(localStorage.getItem(WS_SWITCH_GUARD)===raw)localStorage.removeItem(WS_SWITCH_GUARD);
      return '';
    }
  }catch(_){try{if(localStorage.getItem(WS_SWITCH_GUARD)===raw)localStorage.removeItem(WS_SWITCH_GUARD);}catch(__){}return '';}
  localSwitchToken=token;return token;
}
function workspaceSwitchGuardOwned(token){
  var g=workspaceSwitchGuardRead();
  return !!(g&&String(g.token||'')===String(token||'')&&String(localSwitchToken||'')===String(token||''));
}
function workspaceSwitchGuardClear(token){
  try{var raw=workspaceSwitchGuardRaw(),g=raw?JSON.parse(raw):null;if(g&&String(g.token||'')===String(token||''))localStorage.removeItem(WS_SWITCH_GUARD);}catch(_){}
  if(String(localSwitchToken||'')===String(token||''))localSwitchToken='';
}
/* active workspace는 origin 전체에 공유되지만 iframe은 탭마다 별도다. 다른 탭이
   전환을 시작하면 이 탭의 옛 iframe을 즉시 내려 늦은 자동저장이 새 팀 거울을
   오염시키지 못하게 하고, 전환 guard가 끝난 뒤 새 workspace로 다시 연다. */
var externalSwitchFrozen=false,externalSwitchReloadQueued=false,externalSwitchExpiryTimer=null;
function freezeForExternalSwitch(raw){
  var g=null;try{g=raw?JSON.parse(raw):null;}catch(_){}
  if(!g||!g.token||String(g.token)===String(localSwitchToken||''))return false;
  externalSwitchFrozen=true;dataReady=false;
  try{broadcastAuthState(false);}catch(_){}
  try{renderDataLock(false);}catch(_){}
  try{[].forEach.call(document.querySelectorAll('.frames iframe'),function(f){try{f.src='about:blank';}catch(_){}});}catch(_){}
  try{
    clearTimeout(externalSwitchExpiryTimer);
    if(+g.at){
      var left=Math.max(50,90050-(Date.now()-(+g.at||0)));
      externalSwitchExpiryTimer=setTimeout(function(){
        /* 만료 타이머가 예전 guard를 지우면 새 guard까지 삭제할 수 있다.
           exact raw가 아직 같고 이제 유효하지 않을 때만 값을 남긴 채 reload한다. */
        if(workspaceSwitchGuardRaw()===raw&&!workspaceSwitchGuardRead())reloadAfterExternalSwitch();
      },left);
    }
  }catch(_){}
  return true;
}
function freezeForPendingExternalSwitch(){
  var raw=workspaceSwitchGuardRaw(),g=workspaceSwitchGuardRead();
  if(!g||String(g.token||'')===String(localSwitchToken||''))return false;
  return freezeForExternalSwitch(raw);
}
function reloadAfterExternalSwitch(){
  if(!externalSwitchFrozen||externalSwitchReloadQueued)return;
  externalSwitchReloadQueued=true;
  setTimeout(function(){try{markSelfReload();location.reload();}catch(_){externalSwitchReloadQueued=false;}},0);
}
var editMirrorCommit=Promise.resolve(),editOutboxCommit=Promise.resolve();   /* 2.733 — iframe storage 신호의 IDB 거울 + uid/wid outbox 현재 꼬리 */
/* 2.340 — **비우는 중**(프레임 내리기~리로드). 이 창에 늦게 도착한 iframe 저장 신호를 부모 미러가 받아 쓰면
   방금 비운 **이전 팀 값이 되살아나** 새 팀 서버로 올라간다(2.244 가 프레임 내리기+350ms 로 줄였지만 남아 있던 경로).
   350ms 기다리기는 휴리스틱이라 순서를 보장하지 못한다 — 플래그로 **명시적으로** 막는다. */
var switchWiping=false;
function sleep(ms){ return new Promise(function(r){ setTimeout(r,ms); }); }
/* 하드 백스톱 — 어떤 이유로든 p가 ms 안에 끝나지 않으면 {__timeout:1}로 해소(오버레이 영구 정지 방지) */
function withTimeout(p,ms){
  return new Promise(function(resolve){
    var done=false, to=setTimeout(function(){ if(!done){ done=true; resolve({__timeout:1}); } },ms);
    p.then(function(v){ if(!done){ done=true; clearTimeout(to); resolve(v); } },
           function(){ if(!done){ done=true; clearTimeout(to); resolve({__timeout:1,err:1}); } });
  });
}
/* busy면 스킵되므로 실제 동기화가 될 때까지 재시도(상한 있음 — 무한 루프 방지) */
function forceSync(reason,tries){
  tries=tries||0;
  return syncNow(reason).then(function(r){
    if(r&&r.skip){ if(tries>=30) return {skip:1}; return sleep(250).then(function(){ return forceSync(reason,tries+1); }); }
    /* 경기 서버 거부는 fresh meta로 새 회차를 열어야만 서버 raw를 받는다.
       두 번까지만 재시도하고, 서버 행이 없거나 계속 거부되면 error로 닫아
       로컬·outbox를 보존한 채 전환을 중단한다. */
    if(r&&r.serverRejected){
      if(tries>=2)return {error:'server rejected',code:'sync_server_rejected',serverRejected:r.serverRejected,pending:r.pending||0};
      return sleep(180).then(function(){return forceSync(reason,tries+1);});
    }
    return r;
  });
}
/* 2.733 — 전환 직후 일정이 먼저 바뀐 회차는 경기 문서를 의도적으로 미룬다.
   일반 자동 재시도(350ms)는 바로 뒤 location.reload()가 취소하므로,
   전환 체인 안에서 경기 키가 처리된 두 번째 회차까지 명시적으로 기다린다. */
function forceSyncPostSwitch(reason){
  return forceSync(reason).then(function(r){
    var deferred=Array.isArray(r&&r.deferred)?r.deferred:[];
    var stopped=r&&(r.error||r.offline||r.noauth||r.nows);
    if((deferred.indexOf(MATCH_KEY)>=0||!keyReady(MATCH_KEY,activeWs()))&&!stopped)
      return sleep(40).then(function(){return forceSync('postswitch-match');}).then(function(r2){
        if(!keyReady(MATCH_KEY,activeWs())){
          try{var e=new Error('전환 뒤 경기 자료 확인이 끝나지 않았습니다');e.psCode='match_not_ready';syncDiagnostic('postswitch-match-not-ready',e);}catch(_){}
          if(r2&&typeof r2==='object')r2.matchNotReady=1;
        }
        return r2;
      });
    return r;
  });
}
/* 1.642 — 전환은 지운 뒤 새 팀을 받는다. 스냅샷 전 · 지우기 직전 두 번, 저장이 다 끝났을 때만 넘어간다. */
function flushWorkspaceFrames(track){
  function watch(id,p){
    if(track){track.pending=track.pending||{};track.pending[id]=1;}
    return Promise.resolve(p).then(function(v){if(track&&track.pending)delete track.pending[id];return v;},function(e){
      if(track&&track.pending)delete track.pending[id];
      if(!e||typeof e!=='object')e=new Error(String(e||'flush failed'));
      try{if(!e.psFrame)e.psFrame=id;}catch(_){}
      throw e;
    });
  }
  function mirrorTail(){
    if(track)track.step='mirror';
    return watch('mirror',Promise.all([editMirrorCommit,editOutboxCommit]));
  }
  if(typeof window.psFlushAllPendingReady==='function'){
    return Promise.resolve(window.psFlushAllPendingReady(track)).then(function(){return sleep(0);}).then(mirrorTail);
  }
  var jobs=[];
  try{
    [].forEach.call(document.querySelectorAll('.frames iframe'),function(f,n){
      var w=f.contentWindow;if(!w)return;
      jobs.push(watch(f.id||('frame'+n),Promise.resolve().then(function(){
        if(typeof w.psFlushPendingReady==='function')return w.psFlushPendingReady();
        if(typeof w.psFlushPending==='function')w.psFlushPending();
        return w.PSStorage&&w.PSStorage.sharedReady?w.PSStorage.sharedReady():true;
      }).then(function(){
        if(w.psHasPending&&w.psHasPending()){var e=new Error('프레임 지연 저장이 남아 있습니다');e.psCode='frame_pending';throw e;}
        return true;
      })));
    });
  }catch(e){return Promise.reject(e);}
  /* localStorage storage 이벤트는 별도 task다. 한 차례 양보한 뒤 부모 미러 꼬리도
     기다려야 stash와 preswitch가 같은 최신 원문을 본다. */
  return Promise.all(jobs).then(function(){return sleep(0);}).then(mirrorTail);
}
/* 2.890 — 전환 장벽 실패를 단계별로 남긴다(실제 제보: iPhone에서 «현재 일정 저장을 완료하지
   못했습니다»만 보였고, 8초 초과는 흔적이 없었으며 실패도 어느 화면인지 버려졌다).
   장벽 자체(무엇을 기다리고 언제 막는지)는 바꾸지 않는다. 결과에 step·frame(s)을 붙이고
   진단 로그에 workspace-switch-<단계>로 남긴다. */
var WS_BARRIER_MS=8000;
function workspaceSwitchWriteBarrier(){
  if(scheduleHeld())return Promise.resolve({held:1});
  var track={step:'frames',pending:{}};
  var p=flushWorkspaceFrames(track).then(function(){
    track.step='shared';
    return (window.PSStorage&&PSStorage.sharedReady)?PSStorage.sharedReady():true;
  }).then(function(){
    track.step='aux';
    return typeof syncBaseReady==='function'?syncBaseReady():Promise.resolve(true);
  });
  return withTimeout(p.then(function(){return {ready:1};},function(e){
    var step=track.step,frame=String((e&&e.psFrame)||''),name=String((e&&e.name)||'Error');
    try{var d=new Error('switch barrier failed');d.name=name;d.psCode=frame||String((e&&(e.psCode||e.code))||name);syncDiagnostic('workspace-switch-'+step,d);}catch(_){}
    /* 3.438 — why: 프레임이 단 까닭(store_ready.transition_scope 등)을 기록 코드 끝에 */
    return {error:1,step:step,frame:frame,errName:name,why:frame&&e&&e.psCode?String(e.psCode).slice(0,40):''};
  }),WS_BARRIER_MS).then(function(r){
    if(scheduleHeld())return {held:1};
    if(r&&r.__timeout){
      var frames=Object.keys(track.pending||{});
      try{var d=new Error('switch barrier timeout');d.psCode=frames[0]||track.step;syncDiagnostic('workspace-switch-timeout',d);}catch(_){}
      return {__timeout:1,step:track.step,frames:frames};
    }
    return r||{error:1};
  });
}
/* 장벽 결과 → 사용자 문장·기록 코드. 일정 편집(held)은 호출부가 따로 다룬다. */
var WS_FRAME_LABEL={fScout:'선수단·경기',fProcess:'훈련 일정',fBoard:'작전판·보관함',fGameModel:'게임 모델',fTerms:'공용어',fIdp:'IDP',fNote:'개인 노트',fScouting:'스카우팅',fAnalysis:'팀·선수 등록',fPlaybook:'플레이북',fLearning:'학습',fComm:'커뮤니티',support:'오류 제보 작성'};
function workspaceBarrierStop(gate){
  var g=gate||{},frames=g.frame?[g.frame]:(g.frames||[]).filter(function(f){return f!=='shell'&&f!=='mirror';});
  var labels=frames.map(function(f){return WS_FRAME_LABEL[f]||'';}).filter(Boolean);
  var where=labels.length?labels.join('·')+' 화면의 ':'';
  var tail=(g.step||'')+(frames.length?':'+frames.join(','):''),err=' '+(g.errName||'')+(g.why?' '+g.why:'');
  if(g.__timeout)return {msg:'전환 취소 — '+where+'저장 확인이 '+(WS_BARRIER_MS/1000)+'초 안에 끝나지 않았어요. 자료는 그대로이니 잠시 뒤 다시 시도해 주세요',code:'barrier timeout '+tail};
  if(labels.length)return {msg:'전환 취소 — '+where+'저장을 확인하지 못했어요. 그 화면을 열어 저장된 것을 확인한 뒤 다시 시도해 주세요',code:'barrier failed '+tail+err};
  return {msg:'전환 취소 — 이 기기에 저장하는 것을 확인하지 못했어요. 앱을 새로고침한 뒤 다시 시도해 주세요',code:'barrier failed '+tail+err};
}
/* 지우기 전 현재 콘텐츠를 IDB에 백업(서버 저장 실패 대비 복구망).
   IDB에 사는 키까지 담아야 한다 — 안 그러면 보관함·선수단이 복구망에서 빠진다.
   v369: 스냅샷 자체도 IDB에 두어 localStorage 5MB 한도 때문에 팀 전환이 막히지 않게 한다. */
function stashSnapshot(wid){
  if(!wid)return Promise.resolve();
  var owner=String((getSess()||{}).uid||''),startEpoch=signOutEpoch,ownerSeal='';
  try{ownerSeal=String(localStorage.getItem(OWNERKEY)||'');}catch(_){}
  function assertStashOwner(){
    var now=String((getSess()||{}).uid||'');
    var seal='';try{seal=String(localStorage.getItem(OWNERKEY)||'');}catch(_){}
    if(!owner||now!==owner||String(activeWs()||'')!==String(wid)||signOutEpoch!==startEpoch||seal!==ownerSeal||!dataUnlocked())
      throw new Error('Account or workspace changed while creating the switch backup');
    return true;
  }
  assertStashOwner();
  var snap={};
  try{
    CONTENT.forEach(function(k){ var v=localStorage.getItem(k); if(v!=null)snap[k]=v; });
    for(var pi=0;pi<localStorage.length;pi++){var pk=localStorage.key(pi),pv;
      if(pk&&pk.indexOf('cs_idp_pub_v1_')===0&&(pv=localStorage.getItem(pk))!=null)snap[pk]=pv;}
  }catch(e){syncDiagnostic('workspace-stash-local-read',e);throw e;}
  assertStashOwner();
  /* 1.631 — 비우기 전 백업에 항목도 담는다. 비우는 목록과 담는 목록이 어긋나면
     '지웠는데 백업엔 없는' 자료가 생긴다 — 그게 복구 불가의 정의다. */
  /* 2.244 — 담는 목록 = 비우는 목록(idbSwitchKeys) — 어긋나면 '지웠는데 백업엔 없는' 자료가 생긴다 */
  var idb = (window.storage)
    ? idbSwitchKeys().then(function(keys){
        assertStashOwner();
        return Promise.all(keys.map(function(k){
          return window.storage.get(k).then(function(r){
            /* Public feedback is localStorage-backed. Preserve that live value if an
               obsolete IDB mirror of the same dynamic key also exists. */
            if(r&&r.value!=null&&(k.indexOf('cs_idp_pub_v1_')!==0||!Object.prototype.hasOwnProperty.call(snap,k)))snap[k]=r.value;
          }).catch(function(e){syncDiagnostic('workspace-stash-read',e);throw e;});
        }));
      }).then(function(){assertStashOwner();})
    : Promise.resolve();
  return idb.then(function(){
    assertStashOwner();
    var key='ps_ws_stash_'+wid, raw=JSON.stringify({at:Date.now(),ownerUid:owner,data:snap});
    if(window.storage)return window.storage.set(key,raw).then(function(){return window.storage.get(key);}).then(function(r){
      assertStashOwner();if(!r||r.value!==raw)throw new Error('Switch backup verification failed');
    });
    try{localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)throw new Error('Switch backup verification failed');assertStashOwner();return Promise.resolve();}catch(e){return Promise.reject(e);}
  }).catch(function(e){syncDiagnostic('workspace-stash-write',e);throw e;});
}
/* 전환 중 전체화면 오버레이 — 로컬을 비운 뒤 데이터를 받는 과도기(보드·도크가 반쯤 빈 상태)를 가림 */
function showSwitchOverlay(name){
  try{
    var ov=document.getElementById('psSwitchOv');
    if(!ov){ ov=document.createElement('div'); ov.id='psSwitchOv';
      var dark=document.body.classList.contains('fmdark');
      ov.style.cssText='position:fixed;inset:0;z-index:99998;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:'+(dark?'#0F141B':'#ffffff')+';color:'+(dark?'#E7EBF1':'#16181c')+';font-family:inherit;';
      ov.innerHTML='<div class="pss-spin" style="width:34px;height:34px;border-radius:50%;border:3px solid '+(dark?'rgba(255,255,255,.15)':'rgba(0,0,0,.12)')+';border-top-color:'+(dark?'#E7EBF1':'#16181c')+';animation:pss-rot .8s linear infinite"></div><div id="psSwitchTxt" style="font-size:14px;font-weight:700"></div>';
      if(!document.getElementById('pss-spin-css')){ var st=document.createElement('style'); st.id='pss-spin-css'; st.textContent='@keyframes pss-rot{to{transform:rotate(360deg)}}'; (document.head||document.documentElement).appendChild(st); }
      document.body.appendChild(ov);
    }
    ov.style.display='flex';
    var t=ov.querySelector('#psSwitchTxt'); if(t)t.textContent=name?('‘'+name+'’(으)로 전환 중…'):'워크스페이스 전환 중…';
  }catch(_){}
}
function hideSwitchOverlay(){ try{ var ov=document.getElementById('psSwitchOv'); if(ov)ov.style.display='none'; }catch(_){} }
function switchWorkspace(wid,skipSave){
  return tryWorkspaceTransitionLock(function(){return switchWorkspaceCore(wid,skipSave);}).then(function(r){
    if(r&&r.__workspaceLockUnsupported){
      setStatus('브라우저를 업데이트한 뒤 팀을 바꿀 수 있어요');recSwitchFail('','lock-unsupported');
      try{chip('자료를 안전하게 바꾸려면 최신 Safari·Chrome이 필요해요');}catch(_){}
      return {cancelled:1,workspaceLockUnsupported:1};
    }
    if(!(r&&r.__workspaceLockBusy))return r;
    setStatus('다른 창의 자료 준비가 끝난 뒤 다시 시도해 주세요');recSwitchFail('','lock-busy');
    try{chip('다른 창에서 팀 자료를 준비하고 있어요 — 잠시 뒤 다시 눌러 주세요');}catch(_){}
    return {cancelled:1,crossTabBusy:1};
  });
}
function switchWorkspaceCore(wid, skipSave){
  /* 2.258 — 무음 리턴 금지(실제 제보 "아무것도 안 뜨고 이동도 안 돼"): 이전 시도가 어중간하게 끝나
     switching 이 박혀 있으면 이후 클릭이 전부 무반응이었다. 25초 지났으면 스스로 풀고, 아니면 말해 준다. */
  if(switching){
    /* 2.338 — 옛 25초 자가 해제는 overlayGuard(20초)가 늘 먼저 풀어 죽은 코드였고, 그 '먼저 풀기'가
       진행 중 체인과 새 체인의 동시 실행(2.244류 섞임)의 입구였다. 이제 60초 가드가 세대로 끝내므로
       여기는 가드가 아예 안 걸린 동기 예외의 안전망만 남긴다. */
    if(Date.now()-switchingAt>65000){ switching=false; }
    else { try{chip('이미 전환을 진행 중이에요 — 잠시 뒤 다시 눌러 주세요');}catch(_){} return Promise.resolve({cancelled:1,busy:1}); }
  }
  if(!wid) return Promise.resolve();
  if(wid===activeWs()){ try{chip('이미 그 워크스페이스가 활성이에요 — 화면이 다르게 보이면 새로고침해 주세요');}catch(_){} return Promise.resolve({cancelled:1,same:1}); }
  var target=wsList().filter(function(w){return w.id===wid;})[0];
  if(!target){setStatus('현재 계정에서 전환할 수 있는 팀인지 다시 확인해 주세요');return Promise.resolve({cancelled:1,unknownWorkspace:1});}
  if(!dataUnlocked()){
    setStatus('로그인한 계정의 자료를 확인한 뒤 팀을 바꿀 수 있어요');
    try{chip('로그인한 계정의 자료를 확인한 뒤 팀을 바꿀 수 있어요');}catch(_){}   /* 2.338 — 유일하게 무음이던 가드 */
    return Promise.resolve({cancelled:1,locked:1});
  }
  if(window.PSTeamFiles&&PSTeamFiles.importing&&PSTeamFiles.importing()){
    setStatus('전환 취소 — 파일 가져오기가 끝난 뒤 다시 시도하세요');
    try{chip('팀 파일을 가져오는 중에는 팀을 바꿀 수 없어요');}catch(_){}
    return Promise.resolve({cancelled:1,importing:1});
  }
  /* 편집 세션을 열어 둔 채 전환하면 syncNow는 일정만 보류하고 나머지를
     성공으로 돌려준다. 그 결과를 성공으로 오해해 현재 팀 일정을 지우지 않게
     아예 전환을 시작하지 않는다. */
  if(scheduleHeld()){
    /* An open schedule editor requires user completion. A recent-edit hold
       instead waits under the same owner, then retries the transition. */
    if(scheduleEditActive){
      setStatus('전환 취소 — 일정 탭의 편집 창을 닫은 뒤 다시 시도하세요');
      try{chip('일정 탭에 편집 창이 열려 있어요 — 닫으면 바로 전환할 수 있어요');}catch(_){}
      return Promise.resolve({cancelled:1,scheduleHeld:1});
    }
    setStatus('일정 저장 마무리 대기 중…');
    try{chip('일정 저장을 마무리하고 전환합니다…');}catch(_){}
    var heldSession=getSess(),heldUid=String(heldSession&&heldSession.uid||''),heldFrom=String(activeWs()||''),
      heldOwner=String(localStorage.getItem(OWNERKEY)||''),heldAuthEpoch=signOutEpoch,heldSwitchEpoch=workspaceSwitchEpochRaw();
    return (function waitHold(t0){
      return sleep(300).then(function(){
        var now=getSess();
        if(!now||String(now.uid||'')!==heldUid||signOutEpoch!==heldAuthEpoch||String(activeWs()||'')!==heldFrom
          ||String(localStorage.getItem(OWNERKEY)||'')!==heldOwner||workspaceSwitchEpochRaw()!==heldSwitchEpoch)return {cancelled:1,stale:1};
        if(!scheduleHeld()) return switchWorkspaceCore(wid, skipSave);   /* 같은 origin lock 안에서 처음부터 가드 재통과 */
        if(scheduleEditActive || Date.now()-t0>8000){
          setStatus('전환 취소 — 일정 편집을 끝내고 저장 완료 후 다시 시도하세요');
          try{chip('일정 편집이 계속되고 있어요 — 끝난 뒤 다시 눌러 주세요');}catch(_){}
          recSwitchFail('일정 편집·저장 대기 8초 초과','preswitch schedule held wait');
          return {cancelled:1,scheduleHeld:1};
        }
        return waitHold(t0);
      });
    })(Date.now());
  }
  /* 열린 전환 확인창이 있는 동안 다른 워크스페이스를 눌렀다면 마지막 선택만 유효하다. */
  var switchAttemptSeq=++WS_HOLD_REVIEW_SEQ;
  /* 전환의 각 단계와 실제 IDB 삭제 직전에 계정·팀·세대를 확인한다.
     지우기 시작한 뒤 실패하면 같은 소유자만 복구하고, 바뀐 소유자의 자료는 건드리지 않는다. */
  var myGen=++switchGen, wipeStarted=false,switchFinished=false,targetOwnerSeal='';
  function staleStop(){
    if(!sourceMarkersCurrent())throw externalMarkerError();
    if(!switchFinished&&myGen===switchGen&&(!switchGuardStarted||workspaceSwitchGuardOwned(switchGuardToken))) return;
    restorePreMeta();
    var e=new Error('superseded'); e.psStale=true; throw e;
  }
  switching=true; switchingAt=Date.now(); setStatus('워크스페이스 전환 중…');
  var from=activeWs();
  var switchGuardToken='',switchGuardStarted=false,switchOwner=getSess();
  if(!switchOwner||!switchOwner.uid){switching=false;return Promise.resolve({cancelled:1,locked:1});}
  var switchAuthEpoch=signOutEpoch,switchEpoch=workspaceSwitchEpochRaw(),sourceOwnerSeal=String(localStorage.getItem(OWNERKEY)||'');
  var frameSourceSeal=sourceOwnerSeal,frameSourceEpoch=switchEpoch;
  workspaceSourceSuspended=function(){
    if(!switching||wipeStarted||switchFinished||myGen!==switchGen||!switchGuardStarted||!sourceMarkersCurrent()||!workspaceSwitchGuardOwned(switchGuardToken)||!dataUnlocked())return null;
    return {uid:String(switchOwner.uid),wid:String(from),beforeSeal:frameSourceSeal,beforeEpoch:frameSourceEpoch,
      seal:sourceOwnerSeal,epoch:switchEpoch,guard:workspaceSwitchGuardRaw()};
  };
  function switchAccountCurrent(){var ss=getSess();return !!ss&&String(ss.uid||'')===String(switchOwner.uid||'')&&signOutEpoch===switchAuthEpoch&&workspaceSwitchEpochRaw()===switchEpoch;}
  function sourceMarkersCurrent(){return switchAccountCurrent()&&String(activeWs()||'')===String(from)&&String(localStorage.getItem(OWNERKEY)||'')===sourceOwnerSeal;}
  function externalMarkerError(){var e=new Error('Account or workspace changed during transition');e.psExternalMarker=true;return e;}
  /* 타임아웃은 이미 시작한 IDB 작업을 취소하지 않는다. 실제 delete transaction이
     시작될 때도 이 전환의 계정·팀·세대를 확인해 새로 받은 자료를 지우지 않는다. */
  function wipeCurrent(){staleStop();return true;}
  function canResumeSwitch(){return switchAttemptSeq===WS_HOLD_REVIEW_SEQ&&sourceMarkersCurrent()&&dataUnlocked();}
  function resumeSwitch(){if(!canResumeSwitch())return;setTimeout(function(){if(canResumeSwitch())switchWorkspace(wid,true);},60);}
  function switchTargetMarkersCurrent(){
    var ss=getSess(),own=cacheOwner();
    return !!(!switchFinished&&myGen===switchGen&&switchAccountCurrent()&&workspaceSwitchGuardOwned(switchGuardToken)&&ss&&String(ss.uid||'')===String(switchOwner.uid||'')
      &&String(activeWs()||'')===String(wid)&&own&&String(own.uid||'')===String(switchOwner.uid||'')&&String(own.wid||'')===String(wid));
  }
  var preMetaRaw=null,preMetaCaptured=false,preMetaWrittenRaw=null,switchItemKeys=[];
  function restorePreMeta(){
    if(!preMetaCaptured||wipeStarted||!sourceMarkersCurrent())return;
    try{
      /* A completed sync can advance an IDP base and compact its predecessor.
         Undo only our temporary meta write, never a later confirmed commit. */
      if(localStorage.getItem(MKEY)!==preMetaWrittenRaw){preMetaCaptured=false;return;}
      if(preMetaRaw==null)localStorage.removeItem(MKEY);
      else if(matchReadyPending){var pm=JSON.parse(preMetaRaw);pm.r=pm.r||{};delete pm.r[MATCH_KEY];localStorage.setItem(MKEY,JSON.stringify(pm));}
      else localStorage.setItem(MKEY,preMetaRaw);
    }catch(_){}
  }
  function stopPreswitch(msg,code){
    restorePreMeta();
    recSwitchFail(msg,code);
    /* Use this module's chip; the shell has no toast. Only the current attempt owns UI. */
    if(myGen===switchGen){ switching=false;hideSwitchOverlay();setStatus(msg);try{chip(msg);}catch(_){} }
    var e=new Error(code||'preswitch failed');e.psPreswitch=true;throw e;
  }
  function stopPreswitchReview(keys){
    staleStop();   /* 2.338 — 늦은 체인이 새 체인 위에 확인 모달을 얹지 않는다 */
    restorePreMeta();
    switching=false;clearTimeout(overlayGuard);clearTimeout(overlaySlow);hideSwitchOverlay();
    var n=keys.length;
    if(typeof autosaveEnabled==='function'&&autosaveEnabled()){
      var msg='전환 보류 — 남길 변경을 선택하고 저장이 끝나면 다시 전환해 주세요';
      setStatus(msg);recSwitchFail(msg,'preswitch-held');
      var pendingError=new Error('preswitch holds');pendingError.psPreswitch=true;pendingError.psReview=true;throw pendingError;
    }
    setStatus('전환 전에 확인할 변경 '+n+'건이 있습니다');
    workspaceHoldReviewPrepare(keys,from,wid,switchAttemptSeq).then(function(intent){
      if(!canResumeSwitch())return;
      if(!intent){
        if(switchAttemptSeq===WS_HOLD_REVIEW_SEQ)setStatus('전환을 멈췄습니다 — 자료가 다시 바뀌어 다시 확인해 주세요');
        return;
      }
      holdOpen({resumeWid:wid,resumeFrom:from,reviewIntent:intent});
    }).catch(function(e){syncDiagnostic('workspace-hold-prepare',e);});
    var e=new Error('preswitch holds');e.psPreswitch=true;throw e;
  }
  /* ══ 2.445 · **서버에 닿지 못해 막힌 전환에는 출구가 있어야 한다** ═══════════════
     실제 제보(두 번째): 대기가 전부 `kv_meta:sync_network` 였다 — 회차의 첫 pull 이 죽어
     push 가 한 번도 못 돈 것이라 **고칠 항목이 없다.** 그런데 예전에는 여기서 그냥 막혀,
     네트워크가 돌아올 때까지(=서버가 죽었으면 영원히) 워크스페이스를 못 바꿨다.
     ⚠ 그냥 열어 주지 않는다. 무엇이 남고 어떻게 되돌리는지 말하고 **사용자가 고른다.**
     ⚠ 안전 근거: 전환 전 백업(stashSnapshot, 4055)은 이 검사보다 **먼저** 끝나 있고
        skipSave 경로도 그 백업을 건너뛰지 않는다. 막히는 키(평가 항목·선수단·경기 준비·리뷰)는
        백업에 담기고, 내 IDP 는 애초에 전환에서 **지우지 않는다**(아래 와이프의 예외).
     ⚠ skipSave 는 '팀 나가기'가 쓰는 기존 경로다 — 일정 편집 잠금(writeBarrier)은 그대로 걸린다. */
  function stopPreswitchUnreachable(labels,code){
    staleStop();
    restorePreMeta();
    switching=false;clearTimeout(overlayGuard);clearTimeout(overlaySlow);hideSwitchOverlay();
    var head='서버에 닿지 못해 '+labels.join('·')+' 를 아직 올리지 못했습니다';
    setStatus(head);
    try{
      psModal({title:'서버에 닿지 못했습니다',
        body:'<div style="margin-bottom:8px">'+esc(head)+'.</div>'
          +'<div style="margin-bottom:8px"><b>항목이 잘못된 것이 아닙니다</b> — 연결이 끊겨 올리기가 시작조차 못 했습니다'+(code?(' ('+esc(code)+')'):'')+'.</div>'
          +'<div style="margin-bottom:8px">먼저 인터넷 연결과 서버 상태를 확인해 주세요. 연결이 돌아오면 저절로 올라갑니다.</div>'
          +'<div style="padding:9px 11px;border-radius:9px;background:rgba(128,128,128,.12)">그래도 지금 전환해야 한다면, 이 기기의 팀 자료는 <b>전환 직전 백업</b>에 담겨 있습니다.<br>되돌리려면 <b>설정 → 전환 백업 복구</b>를 쓰세요.</div>',
        ok:'그래도 전환',danger:true,cancel:'여기 머무르기',
        onOk:resumeSwitch});
    }catch(_){ try{chip(head);}catch(_){} }
    var e=new Error(code||'preswitch unreachable');e.psPreswitch=true;throw e;
  }
  /* ══ 2.586 · 서버가 저장을 **거부**했을 때의 출구(사용자 "워크스페이스 전환이 안된다고 요청이 많이 온다") ═══════════
     가드(ps_kv_team_guard)는 거부한 행을 조용히 버리고 ps_kv_denied 에 이유를 남긴다. 앱은 «server rejected» 로 판정해 전환을 막았고,
     거부된 사본은 이 기기에 «올릴 것» 으로 남아 누를 때마다 다시 거부됐다 — 한 번 걸리면 영원히 전환이 안 되는 고리.
     네트워크 오류의 «그래도 전환»(2.445)과 같은 모양으로 출구를 준다: 이유를 서버 표에서 읽어 보여 주고, skipSave 전환(전환 직전 백업은 그대로). */
  function stopPreswitchRejected(keys,code){
    staleStop();
    restorePreMeta();
    switching=false;clearTimeout(overlayGuard);clearTimeout(overlaySlow);hideSwitchOverlay();
    keys=(Array.isArray(keys)?keys:[]).filter(function(k,i,a){return k&&a.indexOf(k)===i;});
    var labels=keys.length?keys.map(keyLabel):['팀 자료'];
    var head='서버가 '+labels.join('·')+' 저장을 거부했습니다';
    setStatus(head); recSwitchFail(head,code||'sync_server_rejected');
    try{var dg=new Error('preswitch rejected');dg.psCode='sync_server_rejected';syncDiagnostic('workspace-preswitch-rejected',dg);}catch(_){}
    var fromWid=from;
    var reasons=ensureToken().then(function(at){ if(!at||!canResumeSwitch())return null;
      return fetch(BASE+'/rest/v1/ps_kv_denied?workspace_id=eq.'+encodeURIComponent(fromWid)+'&select=k,reason,at&order=at.desc&limit=20',{headers:hj(at)})
        .then(function(r){ return r.ok?r.json():null; }); }).catch(function(){ return null; });
    withTimeout(reasons,4000).then(function(rows){
      if(!canResumeSwitch())return;
      var list=Array.isArray(rows)?rows:[];
      var why={}; list.forEach(function(x){ if(x&&x.k&&!why[x.k])why[x.k]=String(x.reason||''); });
      var show=keys.length?keys:Object.keys(why);
      var items=show.map(function(k){ return '<li><b>'+esc(keyLabel(k))+'</b>'+(why[k]?(' — '+esc(why[k])):' — 서버에 이유가 기록되지 않았습니다')+'</li>'; }).join('');
      try{
        psModal({title:'서버가 저장을 거부했습니다',
          body:'<div style="margin-bottom:8px">'+esc(head)+'. 이 기기의 사본이 서버 규칙에 맞지 않아 올라가지 않습니다.</div>'
            +(items?('<ul style="margin:0 0 10px 18px;padding:0;line-height:1.55">'+items+'</ul>'):'')
            +'<div style="margin-bottom:8px">흔한 원인: 낡은 앱이 지난 주 일정을 올리려 함 · 편집 권한이 없는 자료 · 경기 자료 판본 충돌. 이 자료는 <b>서버본이 정본</b>입니다.</div>'
            +'<div style="padding:9px 11px;border-radius:9px;background:rgba(128,128,128,.12)">«서버본으로 두고 전환»을 누르면 거부된 사본은 올리지 않고 넘어갑니다. 이 기기의 팀 자료는 <b>전환 직전 백업</b>에 담기며, 되돌리려면 <b>설정 → 전환 백업 복구</b>를 쓰세요.</div>',
          ok:'서버본으로 두고 전환',danger:true,cancel:'여기 머무르기',
          onOk:resumeSwitch});
      }catch(_){ try{chip(head+' — 앱을 새로고침한 뒤 다시 시도해 주세요');}catch(_){} }
    });
    var e=new Error(code||'preswitch rejected');e.psPreswitch=true;throw e;
  }
  /* Guard storage failure is not another tab's transition. Retry cleanup once,
     before taking the guard; every retry still verifies the original owner. */
  function beginSwitchGuard(retry,gate){
    staleStop();
    if(!gate||gate.held)return stopPreswitch('전환 취소 — 일정 편집을 끝내고 저장 완료 후 다시 시도하세요','preswitch schedule held');
    if(gate.__timeout||gate.error){var bs=workspaceBarrierStop(gate);return stopPreswitch(bs.msg,bs.code);}
    if(workspaceSwitchGuardRead())throw externalMarkerError();
    switchGuardToken=workspaceSwitchGuardStart(from,wid);
    if(switchGuardToken){switchGuardStarted=true;switchEpoch=workspaceSwitchEpochRaw();return;}
    staleStop();
    if(workspaceSwitchGuardRead())throw externalMarkerError();
    if(retry)return stopPreswitch('전환 취소 — 기기에 전환 정보를 저장하지 못했습니다. 저장 공간을 확보한 뒤 다시 시도해 주세요','preswitch storage');
    return Promise.resolve().then(function(){staleStop();if(workspaceSwitchGuardRead())throw externalMarkerError();return window.PSStorage&&PSStorage.optimize();}).catch(function(){}).then(function(){staleStop();if(workspaceSwitchGuardRead())throw externalMarkerError();return workspaceSwitchWriteBarrier();}).then(function(gate){return beginSwitchGuard(true,gate);});
  }
  showSwitchOverlay(target?target.name:'');   /* 과도기 화면 가림 */
  /* 20초엔 안내만, 60초엔 지우기 전 체인을 취소한다. 지우기 시작 뒤에는 각 단계 상한과 롤백으로 끝낸다. */
  var overlaySlow=setTimeout(function(){
    if(switching&&myGen===switchGen){ setStatus('전환할 자료를 확인하고 있어요 — 잠시만 기다려 주세요');
      try{var _t=document.getElementById('psSwitchTxt'); if(_t)_t.textContent='전환이 오래 걸리고 있어요 — 잠시만요';}catch(_){} }
  },20000);
  var overlayGuard=setTimeout(function(){
    if(!switching||myGen!==switchGen||wipeStarted)return;
    switchGen++;   /* 체인은 다음 staleStop 문턱에서 스스로 멈춘다(preMeta 도 거기서 복원) */
    switching=false;hideSwitchOverlay();
    setStatus('전환을 멈췄습니다 — 네트워크 확인 후 다시 시도해 주세요');
    recSwitchFail('전환 60초 초과로 중단','switch-timeout');
    try{chip('전환을 멈췄어요 — 네트워크를 확인하고 다시 시도해 주세요');}catch(_){}
  },60000);
  /* Flush shared writes before reading the IDB snapshot. */
  return workspaceSwitchWriteBarrier().then(function(gate){
    return beginSwitchGuard(false,gate);
  }).then(function(){
    staleStop();
    if(!sourceMarkersCurrent()||!workspaceSwitchGuardOwned(switchGuardToken)||!setCacheOwner(switchOwner.uid,from))throw externalMarkerError();
    sourceOwnerSeal=String(localStorage.getItem(OWNERKEY)||'');
    /* Bound IDB waiting before any source deletion. */
    return withTimeout(stashSnapshot(from),10000);
  }).then(function(st){
  staleStop();
  if(st&&(st.__timeout||st.err))return stopPreswitch('전환 취소 — 전환 전 백업을 만들지 못했습니다','preswitch stash failed');
  if(scheduleHeld())return stopPreswitch('전환 취소 — 일정 편집을 끝내고 저장 완료 후 다시 시도하세요','preswitch schedule held');
  /* 1) 현재 공간 데이터를 서버로 강제 저장 — 메타를 비워 전부 dirty로 취급해 확실히 push.
        40초 하드 백스톱: 저장이 안 끝나면 지우지 않고 중단(전체 전환은 기존 60초 가드 유지).
        skipSave: 팀 나가기처럼 더 이상 현재 공간에 쓸 수 없을 때 저장을 건너뛰고 바로 전환 */
  /* 일정·경기·IDP의 확정 기준을 보존한다. 비우면 3-way 병합이 서버 옛 값으로 새 편집을 덮는다.
     취소 시에는 이 전환이 쓴 임시 메타만 되돌리고, 이후 확정된 메타는 유지한다. */
  try{
    preMetaRaw=localStorage.getItem(MKEY);preMetaCaptured=true;
    var _keep={h:{},c:{},n:{},last:0};
    try{
      var _pm=JSON.parse(preMetaRaw||'null')||{};
      var _keepKeys={};Object.keys(SWITCH_META_KEEP).forEach(function(k){_keepKeys[k]=1;});
      Object.keys(_pm.h||{}).forEach(function(k){if(isIdpPrivateKey(k)||isIdpPubKey(k))_keepKeys[k]=1;});
      Object.keys(_keepKeys).forEach(function(k){
        if(_pm.h&&_pm.h[k]!=null)_keep.h[k]=_pm.h[k];
        if(_pm.c&&_pm.c[k]!=null)_keep.c[k]=_pm.c[k];
        if(_pm.n&&_pm.n[k]!=null)_keep.n[k]=_pm.n[k];
      });
    }catch(_){}
    if(typeof autosaveEnabled==='function'&&autosaveEnabled())_keep=JSON.parse(preMetaRaw||'null')||_keep;
    preMetaWrittenRaw=JSON.stringify(_keep);
    localStorage.setItem(MKEY,preMetaWrittenRaw);
  }catch(_){}
  /* 정상 저장도 기존 회차의 잠금 대기와 보관함 확인을 합치면 15초를 넘는다.
     완료 확인 전에 성공으로 처리하지 않으며, 전체 전환·소유자 가드는 유지한다. */
  var _pre = skipSave ? Promise.resolve({__skip:1}) : withTimeout(forceSync('preswitch'),40000);
  return _pre.then(function(r){
    staleStop();
    /* forceSync가 일정을 보류해도 다른 키는 정상 동기화되므로 전체 Promise는
       성공으로 끝난다. 전환에서는 그것을 저장 성공으로 보면 안 된다. */
    if(!skipSave&&(r&&r.scheduleDeferred||scheduleHeld())){
      return stopPreswitch('전환 취소 — 일정 편집·저장을 먼저 끝내 주세요','preswitch schedule deferred');
    }
    /* 2) 저장 실패(skip·타임아웃 포함)면 절대 지우지 않고 중단 — 데이터 유실 방지(단 skipSave면 통과) */
    var unsafeSkipped=Array.isArray(r&&r.skipped)?r.skipped.filter(function(k){return !PERSONAL[k];}):[];
    var held={};holdList().forEach(function(x){if(x&&x.k)held[x.k]=1;});
    var reviewKeys=unsafeSkipped.concat(Array.isArray(r&&r.held)?r.held:[]).filter(function(k,i,a){return held[k]&&a.indexOf(k)===i;});
    if(!skipSave&&reviewKeys.length&&(!r.error||r.code==='sync_conflict'))return stopPreswitchReview(reviewKeys);
    if(!skipSave&&r&&r.error&&r.code==='sync_conflict'&&Object.keys(held).length)return stopPreswitchReview(Object.keys(held));
    /* ══ 2.445 · **서버에 못 닿은 것만으로 여기서 끝내지 않는다** ═══════════════════
       예전에는 preswitch 동기화가 네트워크 오류면 여기서 바로 '전환 취소 — 동기화 오류(sync_network)'
       로 끝났다. 그래서 ① 올릴 것이 하나도 없어도 못 넘어갔고, ② 아래의 '무엇이 막는지' 판정과
       출구(stopPreswitchUnreachable)까지 아예 도달하지 못했다.
       이제 **도달 실패 계열만** 그대로 통과시켜 아래 대기 검사가 판단하게 한다 —
       막을 것이 없으면 전환되고, 있으면 무엇이 남는지 말하고 사용자가 고른다.
       ⚠ 인증·권한·용량·저장소 오류는 예전처럼 여기서 멈춘다(고칠 수 있는 문제이고, 고쳐야 한다). */
    var _unreachRound = !!(r && r.error && UNREACHABLE[String(r.code||'')]);
    if(!skipSave && !_unreachRound && (!r || r.__timeout || r.error || r.offline || r.noauth || r.nows || r.skip || r.itemPending || unsafeSkipped.length)){
      if(r&&r.error&&String(r.code||'')==='sync_server_rejected')return stopPreswitchRejected(r.rejectedKeys||r.serverRejected||[],r.code);   /* 2.586 */
      var failMsg=r&&r.__timeout?'전환 전 저장 확인이 오래 걸려 중단했습니다. 잠시 후 다시 시도해 주세요'
        :r&&r.error?'전환 취소 — 동기화 오류 ('+String(r.code||'확인 필요')+')'
        :r&&r.offline?'전환 취소 — 오프라인 상태입니다'
        :r&&r.noauth?'전환 취소 — 로그인 확인이 필요합니다'
        :r&&r.nows?'전환 취소 — 워크스페이스를 확인하지 못했습니다'
        :r&&r.itemPending?'전환 취소 — 선수 자료 저장 확인이 남아 있습니다'
        :unsafeSkipped.length?'전환 취소 — '+unsafeSkipped.map(keyLabel).join('·')+' 용량을 확인해 주세요'
        :'전환 취소 — 현재 데이터를 저장하지 못했습니다';
      try{var failDiag=new Error('preswitch result');failDiag.psCode=String((r&&r.code)||((r&&r.skip)?'skip':'preswitch_failed'));syncDiagnostic('workspace-preswitch-result',failDiag);}catch(_){}
      return stopPreswitch(failMsg,'preswitch failed '+String(r&&r.code||''));
    }
    /* 2.718 / 3.149: a late library revision or match mirror event can queue
       fresh work after the round's ack. Confirm it once more before stopping. */
    var _freshRetried=false;
    function pendingGate(){
    return (skipSave?Promise.resolve([]):withTimeout(workspaceBlockingPendingKeys(from),8000)).then(function(blockingKeys){
      staleStop();
      if(blockingKeys&&blockingKeys.__timeout)return stopPreswitch('전환 취소 — 저장 확인을 읽지 못했습니다','preswitch outbox read timeout');
      /* 1.649 — 급감 보류는 skipped(용량 초과 목록)가 아니라 outbox에만 남는다.
         1.648은 skipped와 hold를 교차해 실제 기기에서는 이 분기에 도달하지 못했다.
         현재 공간의 **모든** blocking outbox 키가 hold로 설명될 때만 선택창을 연다.
         권한·저장소 오류 같은 다른 pending이 하나라도 섞였으면 선택으로 해결할 수 없으므로
         예전처럼 자료를 지우지 않고 일반 중단한다. 원문 hash는 prepare가 다시 검증한다. */
      if(!skipSave&&blockingKeys.length){
        var pendingHeld={};holdList().forEach(function(x){if(x&&x.k&&x.h)pendingHeld[x.k]=1;});
        var pendingDeferred={};(Array.isArray(r&&r.deferred)?r.deferred:[]).forEach(function(k){pendingDeferred[k]=1;});
        var pendingReview=blockingKeys.filter(function(k){return pendingHeld[k];});
        /* 일정 hold 때문에 경기만 의존성 보류된 경우에는 두 outbox를 한꺼번에 오류로 보지 않는다.
           사용자가 실제로 선택해야 하는 일정 hold만 먼저 보여 주고, 선택 뒤 forceSync가
           일정→경기 순서로 확정한다. 다른 pending이 하나라도 섞이면 기존처럼 fail-closed. */
        var allExplained=blockingKeys.every(function(k){return !!pendingHeld[k]||!!pendingDeferred[k];});
        if(pendingReview.length&&allExplained)return stopPreswitchReview(pendingReview);
        /* 2.434 — 같은 라벨이 'IDP·IDP·IDP' 로 찍혔다(키는 셋, 라벨은 하나). 묶어서 센다 */
        var _lc={},_lo=[];
        blockingKeys.forEach(function(k){ var l=(k==='@library')?'보관함':keyLabel(k);
          if(!(l in _lc)){ _lc[l]=0; _lo.push(l); } _lc[l]++; });
        var pendingLabels=_lo.map(function(l){ return _lc[l]>1?(l+' '+_lc[l]+'건'):l; });
        try{var pendingDiag=new Error('blocking pending');pendingDiag.psCode=blockingKeys.join(',');syncDiagnostic('workspace-preswitch-pending',pendingDiag);}catch(_){}
        /* 2.257 — 왜 확인이 안 끝나는지(항목별 마지막 오류)를 문장에 붙인다 — 실제 제보에서 원인 확정용 */
        return outboxRead().then(function(q){
          staleStop();
          var uid=outboxOwner(),sc=outboxScope(uid,from),errs={},mine=[];
          (q||[]).forEach(function(it){ if(!it||outboxScope(it.uid,it.wid)!==sc||blockingKeys.indexOf(it.key)<0)return;
            mine.push(it);
            var t=[it.lastStage,it.lastError].filter(Boolean).join(':');
            if(t)errs[t]=1;
            else if(it.roundError)errs['서버에 닿지 못함('+(it.roundStage||'')+')']=1;   /* 2.445 — 항목이 아니라 회차가 죽었다 */
            else if(!(+it.attempts))errs['아직 시도 전']=1; });
          var extra=Object.keys(errs).slice(0,3).join(' · ');
          /* 2.445 — 막는 것이 **전부** 서버 도달 실패면 사용자가 고칠 항목이 없다. 출구를 준다. */
          if(mine.length&&mine.every(outboxUnreachableOnly)){
            var c0=mine[0]; return stopPreswitchUnreachable(pendingLabels,String(c0.lastError||c0.roundError||''));
          }
          /* Only untouched library/match entries may request one extra confirmation. */
          var onlyFresh=mine.length&&mine.every(function(it){ return (it.key==='@library'||it.key===MATCH_KEY)&&!(+it.attempts)&&!it.roundError&&!it.lastError; });
          if(onlyFresh&&!_freshRetried&&!skipSave){
            _freshRetried=true; setStatus(pendingLabels.join('·')+' 저장을 한 번 더 확인하는 중…');
            try{var lrd=new Error('library recheck');lrd.psCode=blockingKeys.join(',');syncDiagnostic('workspace-preswitch-library-retry',lrd);}catch(_){}
            return withTimeout(forceSync('preswitch-pending'),15000).then(function(next){
              staleStop();
              if(!next||next.__timeout||next.error||next.skip||next.offline||next.noauth||next.nows||next.itemPending||next.scheduleDeferred||(next.held&&next.held.length)||(next.skipped||[]).some(function(k){return !PERSONAL[k];}))
                return stopPreswitch('전환 취소 — 추가 저장 확인을 마치지 못했습니다','preswitch retry failed '+String(next&&next.code||''));
              return pendingGate();
            });
          }
          return stopPreswitch('전환 취소 — '+pendingLabels.join('·')+' 저장 확인이 끝나지 않았습니다'+(extra?' — '+extra:''),'preswitch pending');
        });
      }
      /* preswitch가 끝난 뒤 뒤따라오던 shared write까지 다시 확인한다. */
      return workspaceSwitchWriteBarrier().then(function(gate2){
        staleStop();
        if(!gate2||gate2.held)return stopPreswitch('전환 취소 — 일정 편집을 끝내고 저장 완료 후 다시 시도하세요','preswitch schedule held');
        if(gate2.__timeout||gate2.error){var bs2=workspaceBarrierStop(gate2);return stopPreswitch(bs2.msg,bs2.code);}
        return r;
      });
    });
    }
    return pendingGate();
  }).then(function(){
    staleStop();
    if(!window.storage){switchItemKeys=[];return;}
    /* 2.244 — 항목만이 아니라 실제 IDB의 팀 콘텐츠 전부(손 목록 IDB_CONTENT 포함) */
    return withTimeout(idbSwitchKeys(),8000).then(function(keys){
      if(keys&&keys.__timeout)return stopPreswitch('전환 취소 — 저장소를 읽지 못했습니다','preswitch idb keys timeout');
      switchItemKeys=keys;});
  }).then(function(){
    /* 2.244 — 전환 창(비우기~reload) 동안 살아 있는 앱 iframe(일정·팀 등)의 자동저장이
       방금 비운 자료를 이전 팀 값으로 되살려 새 팀 서버로 올리는 경합 —
       어차피 끝에 reload 하므로 프레임을 먼저 내린다. unload 계열 저장이 남긴 값은
       뒤이은 비우기가 지우도록 잠깐 기다린 뒤 진행한다. */
    try{ window.dispatchEvent(new CustomEvent('ps-before-workspace-switch',{detail:{from:from,to:wid}})); }catch(_){}
    return withTimeout((window.__psFlushBoardLive?window.__psFlushBoardLive():Promise.resolve(null)),2500).then(function(){
      staleStop();
      /* 마지막 flush에서 생긴 변경도 서버 확인 전에는 지우지 않는다. */
      if(skipSave)return;
      return withTimeout(workspaceBlockingPendingKeys(from),8000).then(function(keys){
        staleStop();
        if(!Array.isArray(keys)||keys.length)return stopPreswitch('전환 취소 — 새 변경의 저장 확인이 필요합니다. 자료는 이 기기에 남아 있으니 다시 시도해 주세요','preswitch late pending');
      });
    });
  }).then(function(){
    staleStop();
    wipeStarted=true; switchWiping=true; clearTimeout(overlayGuard);
    try{ [].forEach.call(document.querySelectorAll('.frames iframe'),function(f){ try{ f.src='about:blank'; }catch(_){} }); }catch(_){}
    return sleep(350);
  }).then(function(){
    /* 3) 안전 — 아직 예전 팀이 활성인 상태에서 예전 팀 거울을 먼저 비운다.
       활성 ID를 먼저 바꾸면 중간 실패 시 '새 팀 + 예전 팀 일부'가 섞인다. */
    function removeLocal(k){try{wipeCurrent();localStorage.removeItem(k);if(localStorage.getItem(k)!=null)throw new Error(k+' local wipe verify failed');}catch(e){e.psSwitchWipe=true;throw e;}}
    wipeCurrent();
    CONTENT.forEach(removeLocal);
    /* 남의 IDP는 팀 콘텐츠라 정리 — 내 키(cs_idp_v1_<내uid>)와 local은 나를 따라다닌다(설계 v1.1) */
    try{ var _mk='cs_idp_v1_'+((getSess()||{}).uid||'@');
      for(var _i=localStorage.length-1;_i>=0;_i--){ var _k=localStorage.key(_i);
        if(_k&&_k.indexOf('cs_idp_v1_')===0&&_k!==_mk&&_k!=='cs_idp_v1_local')removeLocal(_k); } }catch(e){e.psSwitchWipe=true;throw e;}
    try{workspacePubLocalKeys().forEach(removeLocal);}catch(e){e.psSwitchWipe=true;throw e;}
    removeLocal(MKEY);
    /* 보관함·선수단·훈련세션 등은 IndexedDB에 산다 — 함께 비우지 않으면 이전 팀 데이터가 새 워크스페이스에 남는다.
       비우기가 끝난 뒤에 pull해야 새 데이터와 섞이지 않는다. */
    /* 1.631 — 항목(sq:*)을 여기 안 넣으면 A팀 선수단이 B팀으로 따라가고 B팀 서버로 올라간다 */
    /* 2.244 — switchItemKeys 가 이미 IDB_CONTENT + 항목 + 실측 팀 키 전부(idbSwitchKeys) */
    var wiped = withTimeout((window.storage)
      ? Promise.all(switchItemKeys.map(function(k){return window.storage.del(k,wipeCurrent).catch(function(e){syncDiagnostic('workspace-switch-wipe',e);e.psSwitchWipe=true;throw e;});}))
      : Promise.resolve(),12000).then(function(r){
      /* withTimeout은 거절 사유를 요약하므로, 소유자 변경을 일반 삭제 실패로
         바꾸어 이전 팀 marker를 복원하지 않도록 다시 확인한다. */
      wipeCurrent();
      /* 2.338 — 와이프가 멈추면 localStorage 만 지워진 반쪽 상태로 방치됐다 → 상한 걸고 롤백 경로로 */
      if(r&&(r.__timeout||r.err)){var e=new Error(r.err?'idb wipe failed':'idb wipe timeout');e.psSwitchWipe=true;throw e;}
    });
    /* IDB까지 모두 빈 뒤에만 활성 팀을 바꾼다. */
    return wiped.then(function(){
      wipeCurrent();
      return verifyWorkspacePubCleared().catch(function(e){e.psSwitchWipe=true;throw e;});
    }).then(function(){
      wipeCurrent();
      if(!setActiveWs(wid)){
        var e=new Error('workspace id write failed');e.psSwitchWipe=true;throw e;
      }
      var _ss=getSess();
      if(!_ss||!switchAccountCurrent())throw externalMarkerError();
      if(!setDataReady(true,switchOwner.uid,wid)){
        var e2=dataLockError();e2.psSwitchWipe=true;throw e2;
      }
      /* guard 시작 전의 느린 bootstrap이 공유 marker를 되감았다면 여기서
         절대 guard를 풀지 않는다. 대상 workspace·owner·token이 모두 정확할 때만
         postswitch로 간다. */
      if(!switchTargetMarkersCurrent()){
        var e3=new Error('workspace target marker changed before guard clear');e3.psSwitchWipe=true;e3.psExternalMarker=true;throw e3;
      }
      targetOwnerSeal=String(localStorage.getItem(OWNERKEY)||'');
      /* postswitch도 백스톱 — 데이터는 이미 서버 저장됨. 늦어도 reload로 재동기화되므로 무조건 진행 */
      workspaceSwitchGuardClear(switchGuardToken);
      var _finalOwner=cacheOwner();
      if(String(activeWs()||'')!==String(wid)||!_finalOwner||String(_finalOwner.uid||'')!==String(switchOwner.uid||'')||String(_finalOwner.wid||'')!==String(wid)){
        var e4=new Error('workspace target marker changed after guard clear');e4.psSwitchWipe=true;e4.psExternalMarker=true;throw e4;
      }
      return withTimeout(forceSyncPostSwitch('postswitch'),15000);
    });
  }).then(function(){
    if(!switchAccountCurrent()||myGen!==switchGen||String(activeWs()||'')!==String(wid)||String(localStorage.getItem(OWNERKEY)||'')!==targetOwnerSeal)throw externalMarkerError();
    switchFinished=true;
    switching=false;
    clearTimeout(overlayGuard);clearTimeout(overlaySlow);
    try{ sessionStorage.removeItem(RLKEY); }catch(_){}
    /* Keep the source and destination names for the post-reload explanation. */
    try{
      var _to=(wsList().filter(function(w){return w.id===wid;})[0]||{}).name||'';
      var _fr=(wsList().filter(function(w){return w.id===from;})[0]||{}).name||'';
      localStorage.setItem('ps_ws_switched_v1',JSON.stringify({from:_fr,to:_to,at:Date.now()}));
    }catch(_){}
    markSelfReload();
    try{ if(window.__psBootMarkDone)window.__psBootMarkDone(); }catch(_){}   /* 3.036 */
    location.reload();   /* 오버레이는 reload로 사라짐 */
  });
  }).catch(function(e){
    /* 새 marker를 쓰는 짧은 구간에서도 다른 탭이 바뀔 수 있다. 일반 실패로
       분류된 오류라도 rollback은 이 전환이 남긴 정확한 marker만 복원한다. */
    if(e&&e.psSwitchWipe&&!e.psExternalMarker){
      var failedWid=String(activeWs()||''),failedSeal=String(localStorage.getItem(OWNERKEY)||'');
      if(!switchAccountCurrent()||(failedWid!==String(from)&&failedWid!==String(wid))
        ||(failedSeal!==sourceOwnerSeal&&(!targetOwnerSeal||failedSeal!==targetOwnerSeal)))e.psExternalMarker=true;
    }
    switchFinished=true;
    clearTimeout(overlayGuard);clearTimeout(overlaySlow);
    workspaceSwitchGuardClear(switchGuardToken);
    if(myGen===switchGen)switchWiping=false;   /* 늦은 체인은 새 전환의 미러 잠금을 풀지 않는다. */
    if(e&&e.psStale)return {cancelled:1,stale:1};   /* 2.338 — 밀려난 체인의 조용한 끝(UI 는 새 체인 소유) */
    if(myGen===switchGen){switching=false;hideSwitchOverlay();}
    if(e&&e.psExternalMarker){
      /* Keep the other tab's markers and our source stash; recheck ownership on boot. */
      externalSwitchFrozen=true;setDataReady(false);
      recSwitchFail('다른 창의 workspace 표시가 바뀌어 잠긴 상태로 다시 불러옵니다','external-marker-changed');
      try{markSelfReload();location.reload();}catch(_){}
      return {cancelled:1,externalMarker:1};
    }
    if(e&&e.psSwitchWipe&&from){recSwitchFail('전환 도중 문제가 생겨 이전 공간으로 돌아왔어요 — '+String(e&&e.message||e).slice(0,120),'wipe-rollback');try{setActiveWs(from);var _rs=getSess();if(_rs&&_rs.uid)setDataReady(true,_rs.uid,from);}catch(_){}try{location.reload();}catch(_){}}
    if(!(e&&e.psPreswitch)){setStatus('전환 실패 — 네트워크 확인');try{chip('전환하지 못했어요 — 네트워크를 확인해 주세요');}catch(_){}recSwitchFail(String(e&&e.message||e).slice(0,150),'switch-error');}   /* 2.255·2.338 */
    /* 선택 화면은 전환 guard를 푼 뒤 소유자 표식을 잡아야 선택이 무효화되지 않는다. */
    if(e&&e.psReview&&canResumeSwitch())try{dataReviewOpen();}catch(err){syncDiagnostic('workspace-held-review',err);}
    return {cancelled:1,reason:(e&&e.message)||'workspace switch failed'};
  });
}
function createTeam(name){
  var s=getSess(); if(!s) return Promise.reject();
  var owner=rpcContext();function current(){rpcCurrent(owner);}
  return rpc('ps_create_team',{p_name:name,p_email:s.email||null},current).then(function(wid){
    current();
    /* 새 팀도 합류와 똑같이 생성자의 이름을 그 팀 멤버 행에 먼저 기록한다(1.657). */
    return pushMyName(wid).then(function(){
      current();return loadWorkspaces().then(function(){current();return switchWorkspace(wid);});
    });
  });
}
function joinTeam(code){
  var s=getSess(); if(!s) return Promise.reject();
  var owner=rpcContext();function current(){rpcCurrent(owner);}
  return rpc('ps_join',{p_code:code,p_email:s.email||null},current).then(function(wid){
    current();
    /* 합류 직후 이름을 서버에 올린다 — 이게 없으면 팀원 목록에 uid 앞자리로만 보인다(1.533) */
    return pushMyName(wid).then(function(){
      current();return loadWorkspaces().then(function(){current();return switchWorkspace(wid);}).then(function(){return wid;});
    });
  });
}
function createInvite(wid){var owner=rpcContext();function current(){rpcCurrent(owner);}return rpc('ps_get_or_create_invite',{p_wid:wid},current).catch(function(){current();return rpc('ps_create_invite',{p_wid:wid},current);});}
function createRoleInvite(wid,role){ return rpc('ps_get_or_create_role_invite',{p_wid:wid,p_role:role}); }
function regenRoleInvite(wid,role){ return rpc('ps_regenerate_role_invite',{p_wid:wid,p_role:role}); }
function membersOf(wid){
  /* 1.516 — 이름·이메일을 나눠 주는 v2를 먼저 쓰고, 서버에 아직 없으면 예전 함수로 돌아간다.
     (SQL 적용 전에 앱만 올라가도 화면이 깨지지 않게) */
  var owner=rpcContext();function current(){rpcCurrent(owner);}
  return rpc('ps_members_of_v2',{p_wid:wid},current).catch(function(){current();return rpc('ps_members_of',{p_wid:wid},current);});
}
function leaveTeam(wid){ return rpc('ps_leave',{p_wid:wid}); }
/* 1.538 — 팀 이름 바꾸기. 서버 RLS(ws_upd)가 이미 '소유자만'으로 열려 있어 RPC 없이 바로 쓴다.
   목록(ps_ws_list)도 함께 고쳐야 화면이 즉시 바뀐다 — 다음 부팅 때 서버 목록으로 다시 맞춰진다. */
function renameWorkspace(wid,name){
  var owner=rpcContext();
  name=String(name||'').trim();
  if(!wid)return Promise.reject(new Error('워크스페이스를 찾지 못했습니다'));
  if(name.length<1)return Promise.reject(new Error('이름을 입력해 주세요'));
  if(name.length>40)name=name.slice(0,40);
  return ensureToken().then(function(at){
    rpcCurrent(owner);
    if(!at)throw new Error('로그인이 필요합니다');
    /* RLS는 권한이 없으면 오류가 아니라 '0건 수정'으로 조용히 지나간다.
       return=representation 으로 실제 바뀐 행을 돌려받아 확인한다(1.538). */
    var h=hj(at); h['Prefer']='return=representation';
    return fetch(BASE+'/rest/v1/ps_workspaces?id=eq.'+encodeURIComponent(wid)+'&select=id,name',
      {method:'PATCH',headers:h,body:JSON.stringify({name:name})})
      .then(function(r){
        if(r.status===403||r.status===401)throw new Error('팀 이름은 팀을 만든 사람만 바꿀 수 있어요');
        if(!r.ok)throw new Error('이름을 바꾸지 못했어요');
        return r.json().catch(function(){ return []; });
      })
      .then(function(rows){
        rpcCurrent(owner);
        if(!rows||!rows.length)throw new Error('팀 이름은 팀을 만든 사람만 바꿀 수 있어요');
        try{ var l=wsList().map(function(w){ if(w.id===wid)w.name=name; return w; }); setWsList(l); }catch(_){}
        try{ renderUI(); }catch(_){}
        return name;
      });
  });
}
function uiRenameWs(wa){
  var current=accountActionCurrent(wa&&wa.id,true);
  function modal(opts){opts.current=current;return psModal(opts);}
  if(!current())return;
  modal({title:'팀 이름 바꾸기',
    body:'팀원 모두에게 이 이름으로 보입니다. 자료·일정·권한은 그대로예요.',
    input:(wa&&wa.name)||'',placeholder:'예: 프로세스FC U15',maxlength:40,ok:'저장',
    onOk:function(v){
      renameWorkspace(wa.id,v).then(function(nm){
        if(!current())return;
        try{ toast&&toast('팀 이름을 「'+nm+'」로 바꿨어요'); }catch(_){}
      }).catch(function(e){
        modal({title:'바꾸지 못했어요',body:esc((e&&e.message)||'잠시 후 다시 시도해 주세요.'),hideCancel:true,ok:'확인'});
      });
    }});
}

/* ── 설정 팝업 UI ── */
var stEl=null;
function setStatus(t){ try{ if(stEl)stEl.textContent=t; }catch(_){} try{ window.dispatchEvent(new CustomEvent('ps-sync-state')); }catch(_){} }
function ensureCSS(){
  if(document.getElementById('ps-acct-css'))return;
  var st=document.createElement('style'); st.id='ps-acct-css';
  st.textContent=
   ".acct-wrap{margin-left:6px;}"
  +".acct-btn{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;border:1px solid var(--line);background:var(--bar2);color:var(--dim);border-radius:10px;cursor:pointer;font-family:inherit;font-weight:700;font-size:13px;transition:.15s;white-space:nowrap;flex:0 0 auto;}"
  +".acct-btn:hover{color:var(--txt);background:#fff;}"
  +".acct-btn.in{background:var(--txt,#0d0e10);color:#fff;border-color:var(--txt,#0d0e10);}"
  +".acct-btn .ava{width:20px;height:20px;border-radius:50%;background:#8b95a4;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;flex:0 0 auto;overflow:hidden;}"
  +".acct-btn .ava img{width:100%;height:100%;object-fit:cover;}"
  +".acct-btn .lbl{max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}"
  /* 1.563 — 항목이 늘어 아이패드에서 아래쪽(팀 자료 새로고침·로그아웃)이 화면 밖으로 잘렸다.
     화면 높이에 맞춰 상한을 두고, 넘치면 팝업 안에서 스크롤한다. 44px = 팝업이 시작하는 위치. */
  +".acct-pop{position:absolute;right:0;top:44px;z-index:200;min-width:230px;background:var(--panel,#fff);border:1px solid var(--line);border-radius:13px;box-shadow:0 16px 44px rgba(16,24,40,.18);padding:12px;display:none;flex-direction:column;gap:8px;max-height:calc(100dvh - 60px);overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;max-width:min(92vw,340px);box-sizing:border-box;}"
  +"@supports not (height:100dvh){.acct-pop{max-height:calc(100vh - 60px);}}"
  /* 1.570 — 1.563에서 세로 스크롤 때문에 .ap-b 에 flex:0 0 auto 를 걸었는데,
     '＋ 팀 만들기 / 코드로 합류' 는 **가로 flex 줄(.ap-mini)** 안에 있다.
     각 버튼이 width:100% 라 줄지 못하고 넘쳐서 '코드로 합류' 가 잘려 보이지 않았다.
     세로 방향으로만 안 줄어들게 바꾼다. */
  +".acct-pop>.ap-b{flex:0 0 auto;}"
  +".acct-pop .ap-mini .ap-b{flex:1 1 0;min-width:0;}"
  +".acct-pop.on{display:flex;}"
  /* 1.806 — 설정 3종 일관화: 섹션 타이틀·보더 버튼을 작전판 설정 문법으로 */
  +".acct-pop .ap-hd{font-size:10px;font-weight:800;color:#8a94a4;letter-spacing:.07em;}"
  +".acct-pop .ap-who{font-size:13px;font-weight:700;color:var(--txt);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}"
  +".acct-pop .ap-st{font-size:11px;color:var(--dim,#6a7078);line-height:1.5;}"
  +".acct-pop .ap-b{width:100%;justify-content:center;border:1px solid var(--line,#e1e5eb);border-radius:8px;padding:7px 0;font-weight:650;font-size:12px;cursor:pointer;font-family:inherit;background:var(--panel,#fff);color:var(--txt,#344054);}"
  +".acct-pop .ap-b:hover{background:var(--bar2,#f5f6f8);}"
  +".acct-pop .ap-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px;}"
  +".acct-pop .ap-grid .ap-b{min-width:0;}"
  +".acct-pop .ap-b.danger{border-color:#ecc9c6;background:#fffafa;color:#a84440;}"
  +".acct-pop .ap-b.danger:hover{background:#fdf1f0;}"
  +".acct-pop .ap-b.solid{background:var(--txt,#0d0e10);color:#fff;border-color:var(--txt,#0d0e10);}"
  +".acct-pop .ap-b.kakao{background:#FEE500;color:#181600;border-color:#FEE500;}"
  +".acct-pop .ap-div{height:1px;background:var(--line);margin:3px 0;}"
  +".acct-pop .ap-wslist{display:flex;flex-direction:column;gap:2px;max-height:200px;overflow-y:auto;}"
  +".acct-pop .ap-ws{display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:8px 9px;border:0;background:transparent;border-radius:8px;cursor:pointer;font-family:inherit;font-size:13px;color:var(--txt);}"
  +".acct-pop .ap-ws:hover{background:var(--bar2,#f1f3f5);}"
  +".acct-pop .ap-ws.on{background:var(--bar2,#eef1f5);font-weight:700;}"
  +".acct-pop .ap-ws .wi{width:22px;height:22px;border-radius:6px;flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#fff;}"
  +".acct-pop .ap-ws .wn{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}"
  +".acct-pop .ap-ws .wc{font-size:10px;color:var(--dim,#8a8f98);flex:0 0 auto;}"
  +".acct-pop .ap-ws .wk{font-size:12px;color:var(--blue,var(--ps-navy,#14213D));flex:0 0 auto;}"
  +".acct-pop .ap-mini{display:flex;gap:6px;}"
  +".acct-pop .ap-mini .ap-b{padding:8px 0;font-size:12px;}"
  +".acct-pop .ap-code{font:800 20px/1 Pretendard,ui-monospace,Menlo,monospace;letter-spacing:.14em;text-align:center;padding:12px;border:1px dashed var(--line);border-radius:9px;color:var(--txt);user-select:all;}"
  +"body.fmdark .acct-pop .ap-ws{color:#E7EBF1;}"
  +"body.fmdark .acct-pop .ap-ws:hover,body.fmdark .acct-pop .ap-ws.on{background:#222c39;}"
  +"body.fmdark .acct-pop .ap-div{background:#2C3744;}"
  +"body.fmdark .acct-btn{background:rgba(0,0,0,.28)!important;border:1px solid rgba(255,255,255,.07)!important;color:#8C95A4!important;}"
  +"body.fmdark .acct-btn:hover{background:rgba(255,255,255,.10)!important;color:#fff!important;}"
  +"body.fmdark .acct-btn.in{background:#E7EBF1!important;color:#16181C!important;border-color:#E7EBF1!important;}"
  +"body.fmdark .acct-pop{background:#1A212B!important;border-color:#2C3744!important;}"
  +"body.fmdark .acct-pop .ap-who{color:#E7EBF1;}"
  +"body.fmdark .acct-pop .ap-hd{color:#8b93a0;}"
  +"body.fmdark .acct-pop .ap-b{background:#222c39;color:#E7EBF1;border-color:#2C3744;}"
  +"body.fmdark .acct-pop .ap-b.danger{background:#31272c;color:#f2aaa6;border-color:#70484a;}"
  +"body.fmdark .acct-pop .ap-b.solid{background:#E7EBF1;color:#16181C;border-color:#E7EBF1;}"
  +"body.fmdark .acct-pop .ap-b.kakao{background:#FEE500;color:#181600;border-color:#FEE500;}";
  (document.head||document.documentElement).appendChild(st);
}
function esc(s){ return window.PSSafe&&window.PSSafe.html?window.PSSafe.html(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
/* 표시 이름 — 작전판·보관함에서 '만든 사람'으로 표시(이메일 대신). 기기 로컬 저장, 항목에 baked되어 팀원에게 보임 */
var DNKEY='ps_display_name';
function getDisplayName(){ try{ return (localStorage.getItem(DNKEY)||'').trim(); }catch(_){ return ''; } }
function writeDisplayNameLocal(v){
  var ok=false;
  try{
    v=(''+(v||'')).trim();
    if(v){ localStorage.setItem(DNKEY,v); ok=(getDisplayName()===v); }
    else { localStorage.removeItem(DNKEY); ok=true; }
  }catch(_){ ok=false; }
  return ok;
}
/* 1.583 — 저장 성공 여부를 **돌려준다.** 예전에는 setItem 실패를 catch(_){} 로 삼켜서,
   저장 공간이 꽉 찬 기기에서는 이름이 안 써졌는데도 '이름 저장됨 ✓' 토스트가 떴다.
   그러면 getDisplayName() 은 여전히 빈 값이고, renderUI() 가 돌 때마다(=수시로)
   ensureDisplayName 이 30초 가드만 지나면 같은 모달을 다시 띄웠다 —
   사용자는 이름을 넣었는데도 창이 끝없이 다시 뜬다(역할과 무관하므로 관리자도 똑같이 겪는다).
   쓴 뒤 **다시 읽어** 확인하고, 실패는 실패라고 말한다. */
function setDisplayName(v){
  var ok=writeDisplayNameLocal(v);
  if(ok)pushMyName();
  return ok;
}
/* 1.533 — 지금까지 이름은 그 사람 기기에만 남았다(ps_join 은 이메일만 보낸다).
   그래서 권한 관리에 501명 중 46명만 이름이 있고, 336명은 이름도 이메일도 없이 uid 앞자리로 보였다.
   이름을 정하거나 팀에 합류할 때마다 서버(ps_members.name)에도 올린다. 남의 이름은 못 바꾼다(서버가 auth.uid()로 제한). */
function pushMyName(wid){
  try{
    var nm=getDisplayName(); if(!nm)return Promise.resolve();
    if(!getSess())return Promise.resolve();
    var w=wid||activeWs(); if(!w)return Promise.resolve();
    var wo=wsList().filter(function(x){return x.id===w;})[0];
    if(wid==null&&(!wo||wo.kind!=='team'))return Promise.resolve();   /* 팀 공간에서만 의미가 있다 */
    return rpc('ps_set_my_name',{p_wid:w,p_name:nm}).catch(function(){});   /* 서버에 함수가 없으면 조용히 넘어간다 */
  }catch(_){ return Promise.resolve(); }
}
function uiSetName(){
  var current=accountActionCurrent();
  function modal(opts){opts.current=current;return psModal(opts);}
  if(!current())return;
  modal({title:'표시 이름', body:'작전판·보관함에서 <b>만든 사람</b>으로 표시될 이름입니다. (이메일 대신)', input:getDisplayName(), placeholder:'예: 김철수 코치', maxlength:20, ok:'저장', onOk:function(v){ setDisplayName(v); try{renderUI();}catch(_){} }});
}
function div(pop){ var d=document.createElement('div'); d.className='ap-div'; pop.appendChild(d); }
function wsColor(id){ var h=0,i=id.length; while(i)h=(h*31+id.charCodeAt(--i))>>>0; var cs=['#3a6df0','#e0569f','#34a56f','#BA7517','#7F77DD','#d12f38','#2f9e8f']; return cs[h%cs.length]; }

/* 공용 모달(prompt/알림) — PWA에서 window.prompt 차단 대비 */
function accountActionCurrent(wid,ownerOnly){
  var owner=rpcContext();
  return function(){try{
    if(!rpcCurrent(owner)||!dataUnlocked())return false;
    if(ownerOnly){var w=wsList().filter(function(x){return String(x.id)===String(wid);})[0];if(!w||w.role!=='owner')return false;}
    return true;
  }catch(_){return false;}};
}
function accountActionWatch(host,current){
  var timer=null,closed=false,events=['ps-auth-state','ps-sync-state','storage'];
  function stop(){if(closed)return;closed=true;clearInterval(timer);events.forEach(function(e){window.removeEventListener(e,check);});}
  function check(){
    if(host.isConnected===false){stop();return;}
    if(!current()){stop();host.querySelectorAll('input,textarea').forEach(function(x){x.value='';});host.textContent='';host.remove();}
  }
  events.forEach(function(e){window.addEventListener(e,check);});timer=setInterval(check,250);check();
  return stop;
}
function psModal(opts){
  if(opts.current&&!opts.current())return {close:function(){}};
  try{ var ex=document.getElementById('psWsModal'); if(ex)ex.remove(); }catch(_){}
  var ov=document.createElement('div'); ov.id='psWsModal';
  ov.style.cssText='position:fixed;inset:0;z-index:9000;background:rgba(8,12,18,.55);display:flex;align-items:center;justify-content:center;padding:18px;';
  var dark=document.body.classList.contains('fmdark');
  var card=document.createElement('div');
  card.style.cssText='width:100%;max-width:340px;background:'+(dark?'#1A212B':'#fff')+';color:'+(dark?'#E7EBF1':'#16181c')+';border-radius:16px;box-shadow:0 22px 64px rgba(0,0,0,.42);padding:18px;max-height:84vh;display:flex;flex-direction:column;font-family:inherit;box-sizing:border-box;';
  var h='<div style="font-size:15px;font-weight:800;margin-bottom:10px;flex:0 0 auto">'+esc(opts.title||'')+'</div>';
  /* 1.548 — 내용이 길면(충돌 목록 19건 등) 카드가 화면 밖으로 자라 아무것도 못 눌렀다.
     제목·버튼은 고정하고 본문만 스크롤시킨다(노션 QA '동기화 경고 스크롤 안 됨'). */
  if(opts.body)h+='<div id="psWsBody" style="font-size:13px;line-height:1.55;color:'+(dark?'#9AA4B3':'#5c6068')+';margin-bottom:12px;overflow:auto;min-height:0;flex:1 1 auto;-webkit-overflow-scrolling:touch">'+opts.body+'</div>';
  if(opts.input!=null)h+='<input id="psWsIn" type="text" '+(opts.maxlength?('maxlength="'+opts.maxlength+'"'):'')+' placeholder="'+esc(opts.placeholder||'')+'" style="width:100%;box-sizing:border-box;font-size:15px;font-weight:600;padding:11px 13px;border:1.5px solid '+(dark?'#2C3744':'#d2d6dd')+';border-radius:10px;outline:none;background:'+(dark?'#222c39':'#f7f8fa')+';color:inherit;text-transform:'+(opts.upper?'uppercase':'none')+'">';
  h+='<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex:0 0 auto">';
  if(!opts.hideCancel)h+='<button id="psWsX" style="padding:10px 16px;border-radius:10px;font-weight:700;font-size:14px;cursor:pointer;font-family:inherit;border:1px solid '+(dark?'#2C3744':'#d2d6dd')+';background:'+(dark?'#222c39':'#f1f3f5')+';color:inherit">'+esc(opts.cancel||'취소')+'</button>';
  h+='<button id="psWsOk" style="padding:10px 20px;border-radius:10px;font-weight:800;font-size:14px;cursor:pointer;font-family:inherit;border:0;background:'+(opts.danger?'#d12f38':'var(--blue,#14213D)')+';color:#fff">'+esc(opts.ok||'확인')+'</button></div>';
  card.innerHTML=h; ov.appendChild(card); document.body.appendChild(ov);
  var stopWatch=opts.current?accountActionWatch(ov,opts.current):null;
  function close(silent){if(stopWatch)stopWatch();try{ov.remove();}catch(_){}if(!silent&&opts.onCancel&&(!opts.current||opts.current())){var f=opts.onCancel;opts.onCancel=null;f();}}
  var inp=card.querySelector('#psWsIn');
  if(inp&&opts.input)inp.value=String(opts.input);
  function ok(){var v=inp?(inp.value||'').trim():true;close(true);if(opts.onOk&&(!opts.current||opts.current()))opts.onOk(v);}
  var okb=card.querySelector('#psWsOk'); if(okb)okb.onclick=ok;
  var xb=card.querySelector('#psWsX'); if(xb)xb.onclick=function(){close();};
  ov.addEventListener('click',function(e){ if(e.target===ov)close(); });
  if(inp){ inp.addEventListener('keydown',function(e){ if(e.key==='Enter')ok(); if(e.key==='Escape')close(); }); setTimeout(function(){try{inp.focus();}catch(_){}},40); }
  return {close:close};
}
function uiCreateTeam(){
  var current=accountActionCurrent();
  function modal(opts){opts.current=current;return psModal(opts);}
  if(!current())return;
  modal({title:'새 팀 워크스페이스', body:'팀 이름을 정하면 그 팀 전용 보관함·일정·팀명단이 만들어집니다.', input:'', placeholder:'예: FC 프로세스 U12', maxlength:30, ok:'다음', onOk:function(v){
    if(!v)return;
    var go=function(){ var mm=modal({title:'만드는 중…',body:'잠시만요',hideCancel:true,ok:' '});
      createTeam(v).then(function(){}).catch(function(){ mm.close(); modal({title:'실패',body:'팀 생성에 실패했어요. 네트워크를 확인해주세요.',hideCancel:true,ok:'확인'}); }); };
    if(getDisplayName()){ go(); }
    else{ modal({title:'표시 이름', body:'팀에서 <b>만든 사람</b>으로 표시될 이름을 입력하세요.', input:'', placeholder:'예: 김철수 코치', maxlength:20, ok:'팀 만들기', onOk:function(nm){ if(nm)setDisplayName(nm); go(); }}); }
  }});
}
/* 1.533 — 권한 관리·팀원 목록에서 이름과 이메일을 함께 보여준다.
   이름을 주인공으로(굵게), 이메일은 아래 줄에 옅게. 이름이 없으면 그 사실을 표시해
   관리자가 "이 사람 이름 좀 넣어 달라"고 말할 수 있게 한다. */
function memberLabel(r,dark){
  var nm=String((r&&r.name)||'').trim(), em=String((r&&r.email)||'').trim();
  var uid=String((r&&r.user_id)||'');
  var dim=dark?'#9AA4B3':'#8a8f98';
  var main=nm||em||(uid.slice(0,8)+'…');
  var sub =nm?em:'';
  return '<span style="flex:1;min-width:0">'
    +'<span style="display:block;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(main)+'</span>'
    +(sub?('<span style="display:block;font-size:11px;color:'+dim+';overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(sub)+'</span>')
         :(nm?'':'<span style="display:block;font-size:11px;font-weight:700;color:#c9772b">⚠ 이름 없음 — 본인이 앱에서 이름을 입력하면 표시됩니다</span>'))
    +'</span>';
}
var _dnHydratePromise=null,_dnHydrateKey='',_dnHydrateDoneKey='',_dnHydrateRetryKey='',_dnHydrateRetryAt=0;
/* 1.657 — 이름은 기기(DNKEY)와 서버(ps_members.name)에 함께 저장된다. 계정 보호를 위해
   다른 계정이 이 기기를 열면 DNKEY를 지우는 것이 맞지만, 예전에는 로그인 뒤 서버 이름을
   다시 채우지 않아 iPad·새 브라우저마다 이미 정한 이름을 또 물었다.
   현재 uid의 행만 읽고, 요청 도중 계정/워크스페이스가 바뀌지 않았는지 다시 확인한 뒤 복원한다. */
function restoreDisplayNameFromServer(){
  var local=getDisplayName();
  if(local)return Promise.resolve({name:local,known:true,stored:true});
  var s=getSess(),wid=activeWs();
  if(!s||!s.uid||!wid||!isTeamWs()||!dataUnlocked())return Promise.resolve({name:'',known:false,stale:true});
  var uid=String(s.uid),key=uid+'|'+String(wid);
  if(_dnHydratePromise&&_dnHydrateKey===key)return _dnHydratePromise;
  var read=membersOf(wid).then(function(rows){
    var now=getSess();
    if(!now||String(now.uid)!==uid||String(activeWs())!==String(wid)||!isTeamWs()||!dataUnlocked()){
      return {name:'',known:false,stale:true};
    }
    var mine=null;
    (rows||[]).some(function(r){
      if(r&&String(r.user_id)===uid){ mine=r; return true; }
      return false;
    });
    var nm=String((mine&&mine.name)||'').trim().slice(0,20);
    if(!nm)return {name:'',known:true,stored:false};
    return {name:nm,known:true,stored:writeDisplayNameLocal(nm)};
  });
  var done=read.then(function(result){
    if(_dnHydratePromise===done)_dnHydratePromise=null;
    return result;
  },function(){
    if(_dnHydratePromise===done)_dnHydratePromise=null;
    return {name:'',known:false,error:true};
  });
  _dnHydrateKey=key;_dnHydratePromise=done;
  return done;
}
/* 진입할 때 이름 입력창을 열지 않는다. 이미 정한 이름만 서버에서 조용히
   복원하고, 이름이 없으면 계정 메뉴의 '표시 이름 설정'에서 직접 정한다.
   확인을 마친 계정·팀은 이번 진입 동안 반복 조회하지 않고 연결 실패만 재시도한다. */
function ensureDisplayName(){
  try{
    var s=getSess(),wid=activeWs();
    if(!s||!s.uid||!isTeamWs()||!dataUnlocked())return;
    if(getDisplayName())return;
    var key=String(s.uid)+'|'+String(wid);
    if(_dnHydrateDoneKey===key)return;
    if(_dnHydratePromise&&_dnHydrateKey===key)return;
    if(_dnHydrateRetryKey===key&&Date.now()<_dnHydrateRetryAt)return;
    return restoreDisplayNameFromServer().then(function(restored){
      var now=getSess();
      if(!now||String(now.uid)!==String(s.uid)||String(activeWs())!==String(wid)||!isTeamWs()||!dataUnlocked())return;
      if(getDisplayName()){
        _dnHydrateDoneKey=key;
        try{ renderUI(); }catch(_){}
        return;
      }
      if(!restored||!restored.known){
        _dnHydrateRetryKey=key;_dnHydrateRetryAt=Date.now()+30000;
        return;
      }
      _dnHydrateDoneKey=key;
    }).catch(function(){});
  }catch(_){}
}
function uiJoin(link){
  var current=accountActionCurrent();
  function modal(opts){opts.current=current;return psModal(opts);}
  if(!current())return;
  link=(link&&typeof link==='object'&&/^[A-Z0-9]{6,12}$/.test(String(link.code||'')))?link:null;   /* 3.052 — 선수별 초대 링크(?join=)로 왔으면 코드를 묻지 않는다 */
  function askName(message,value){
    var body=(message?'<div style="margin-bottom:8px;color:#d12f38;font-weight:800">'+esc(message)+'</div>':'')
      +'팀에서 구분할 수 있는 <b>이름 또는 아이디</b>를 입력하세요. 합류하면 기본적으로 <b>선수</b> 역할이 적용됩니다.';
    modal({title:'팀 합류 — 이름 또는 아이디',body:body,input:value||getDisplayName(),placeholder:'예: 김민준 또는 minjun10',maxlength:20,ok:'다음',onOk:function(nm){
      nm=String(nm||'').trim();
      if(nm.length<2){ askName('이름 또는 아이디를 2자 이상 입력해 주세요.',nm); return; }
      setDisplayName(nm);
      if(link)askLink(); else askCode();
    }});
  }
  function askLink(){
    modal({title:'초대 링크로 합류',body:'코치가 보낸 초대 링크예요(코드 <b>'+esc(link.code)+'</b>). <b>선수</b>로 합류하고, 명단의 내 이름과 바로 이어집니다.',ok:'합류',onOk:function(){
      var mm=modal({title:'합류 중…',body:'잠시만요',hideCancel:true,ok:' '});
      joinTeam(link.code).then(function(wid){ inviteLinkJoined(wid); }).catch(function(){ mm.close(); inviteLinkDrop(); modal({title:'합류 실패',body:'링크의 코드가 올바르지 않거나 만료됐어요. 코치에게 새 링크를 받아 주세요.',hideCancel:true,ok:'확인'}); });
    },onCancel:function(){ inviteLinkDrop(); }});
  }
  function askCode(message){
    var body=(message?'<div style="margin-bottom:8px;color:#d12f38;font-weight:800">'+esc(message)+'</div>':'')
      +'팀 관리자에게 받은 8자리 코드를 입력하세요. 역할 변경이 필요하면 합류 후 관리자가 설정합니다.';
    modal({title:'초대 코드로 합류',body:body,input:'',placeholder:'예: A1B2C3D4',maxlength:12,upper:true,ok:'선수로 합류',onOk:function(v){
      v=String(v||'').trim().toUpperCase();
      if(!v){ askCode('초대 코드를 입력해 주세요.'); return; }
      var mm=modal({title:'합류 중…',body:'잠시만요',hideCancel:true,ok:' '});
      joinTeam(v).catch(function(e){ mm.close(); modal({title:'합류 실패',body:'코드가 올바르지 않거나 만료됐어요.',hideCancel:true,ok:'확인'}); });
    }});
  }
  askName('',getDisplayName());
}
/* 변경 기록(감사 로그) — 소유자만. 서버 ps_audit(메타만: 누가·어떤 키·언제·무슨 동작) 최근 200건 */
function uiAudit(wa){
  var current=accountActionCurrent(wa&&wa.id,true);
  function modal(opts){opts.current=current;return psModal(opts);}
  if(!current())return;
  var s=getSess(); if(!s)return;
  var mm=modal({title:'변경 기록 불러오는 중…',body:'잠시만요',hideCancel:true,ok:' '});
  Promise.all([
    fetch(BASE+'/rest/v1/ps_audit?workspace_id=eq.'+encodeURIComponent(wa.id)+'&order=at.desc&limit=200&select=at,user_id,k,action',{headers:hj(s.at)})
      .then(function(r){ return r.ok?r.json():Promise.reject(r.status); }),
    membersOf(wa.id).catch(function(){ return []; })
  ]).then(function(res){
    mm.close();if(!current())return;
    var rows=res[0]||[], em={}; (res[1]||[]).forEach(function(m2){ em[m2.user_id]=(m2.email||'').split('@')[0]||String(m2.user_id).slice(0,6); });
    if(!rows.length){ modal({title:'변경 기록',body:'아직 기록이 없어요 — 이제부터의 변경이 기록됩니다.',hideCancel:true,ok:'확인'}); return; }
    var AC={insert:'생성',update:'수정','delete':'삭제'};
    var h='<div style="max-height:340px;overflow:auto;font-size:12px;line-height:1.5">';
    rows.forEach(function(r2){
      var d=new Date(r2.at);
      h+='<div style="display:flex;gap:8px;padding:5px 0;border-bottom:1px solid var(--line,#e3e5e9)">'
        +'<span style="flex:0 0 78px;color:var(--dim,#8a8f98)">'+(d.getMonth()+1)+'/'+d.getDate()+' '+('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)+'</span>'
        +'<b style="flex:0 0 auto;max-width:90px;overflow:hidden;text-overflow:ellipsis">'+esc(em[r2.user_id]||'?')+'</b>'
        +'<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">'+esc(keyLabel(r2.k))+'</span>'
        +'<span style="flex:0 0 auto;color:var(--dim,#8a8f98)">'+(AC[r2.action]||r2.action)+'</span></div>';
    });
    h+='</div><div style="margin-top:8px;font-size:11px;color:var(--dim,#8a8f98)">이 목록은 누가·무엇을·언제 바꿨는지 보여줍니다. 복구할 본문은 포함하지 않습니다.</div>';
    modal({title:'변경 기록 · 최근 '+rows.length+'건',body:h,hideCancel:true,ok:'닫기'});
  }).catch(function(){ mm.close(); modal({title:'변경 기록',body:'기록을 불러오지 못했어요 — 서버에 감사 로그가 아직 설치되지 않았을 수 있어요.',hideCancel:true,ok:'확인'}); });
}
function uiInvite(wid){
  var current=accountActionCurrent(wid,true);
  function modal(opts){opts.current=current;return psModal(opts);}
  if(!current())return;
  var mm=modal({title:'선수 초대 코드 불러오는 중…',body:'합류한 팀원은 기본적으로 선수로 시작합니다.',hideCancel:true,ok:' '});
  createRoleInvite(wid,'player').then(function(code){
    mm.close();if(!current())return;
    showInvite(wid,code,'player');
  }).catch(function(){
    mm.close();
    modal({title:'선수 초대 설정 필요',body:'배포 파일의 <b>supabase-player-invites.sql</b>을 Supabase SQL Editor에서 한 번 실행해주세요.',hideCancel:true,ok:'확인'});
  });
}
/* ══ 3.052 · 선수별 초대 링크 — 합류하면 명단의 그 선수와 바로 이어진다(피드백 15 · 제품 3 · UX-15) ══════════════════
   ① 임원이 명단의 선수에서 «초대 링크»를 만든다: 선수 합류 코드(ps_get_or_create_role_invite — 서버 그대로) + 그 선수 id + 한 번 쓰는 토큰.
      토큰은 **링크를 만든 기기에만** 둔다(ps_idp_invite_tokens_v1 — 동기화하지 않는 키). 공유 문서 · 서버는 바뀌지 않는다.
   ② 선수가 링크를 열면(?join=코드&pid=선수&tk=토큰) 셸이 주소에서 걷어 이 기기에 둔다(ps_invite_pending_v1, 7일) → 로그인 뒤 «초대 링크로 합류».
   ③ 합류한 선수의 IDP 가 «명단에서 나를 고르기» 대신 그 선수로 claim 을 남긴다(idp.html rIdpClaim — 토큰 함께).
   ④ 링크를 만든 임원 기기는 claim 의 토큰이 제 것과 같으면 확인 없이 연결한다(scout.html ilAutoLinkByToken). 다른 임원 기기에는
      평소의 «IDP 연결 확인» 카드로 보인다(«초대 링크로 합류»). 토큰은 한 번 쓰면 지운다 — 링크를 다른 사람이 써도 두 번은 안 된다. */
var INV_TOKENS='ps_idp_invite_tokens_v1', INV_PENDING='ps_invite_pending_v1', INV_LIFE=7*24*3600*1000;
function invRead(k){ try{ var v=JSON.parse(localStorage.getItem(k)||'null'); return (v&&typeof v==='object')?v:null; }catch(_){ return null; } }
function invWrite(k,v){ try{ if(v==null)localStorage.removeItem(k); else localStorage.setItem(k,JSON.stringify(v)); }catch(_){} }
function invToken(){ var b=new Uint8Array(12); try{ crypto.getRandomValues(b); }catch(_){ for(var i=0;i<b.length;i++)b[i]=Math.floor(Math.random()*256); }
  return Array.prototype.map.call(b,function(x){ return ('0'+x.toString(16)).slice(-2); }).join(''); }
function uiPlayerInvite(pid,label){
  var w=activeWsObj(); pid=String(pid||'').slice(0,80); label=String(label||'').slice(0,40);
  var current=accountActionCurrent(w&&w.id,true);
  function modal(opts){opts.current=current;return psModal(opts);}
  if(!current()||!w||!w.id||!pid)return;
  if(!idpLinkCan()){ modal({title:'초대 링크',body:'선수 초대 링크는 팀 임원이 만들어요.',hideCancel:true,ok:'확인'}); return; }
  var mm=modal({title:'초대 링크 만드는 중…',body:'잠시만요',hideCancel:true,ok:' '});
  createRoleInvite(w.id,'player').then(function(code){
    mm.close(); if(!current())return;
    var tk=invToken(), all=invRead(INV_TOKENS)||{}, now=Date.now();
    Object.keys(all).forEach(function(wid){ var m=all[wid]||{}; Object.keys(m).forEach(function(p){ if(!m[p]||now-(+m[p].at||0)>30*24*3600*1000)delete m[p]; }); if(!Object.keys(m).length)delete all[wid]; });   /* 30일 지난 토큰은 버린다(코드도 30일) */
    all[w.id]=all[w.id]||{}; all[w.id][pid]={tk:tk,at:now}; invWrite(INV_TOKENS,all);
    var url=location.origin+'/studio/app.html?join='+encodeURIComponent(code)+'&pid='+encodeURIComponent(pid)+'&tk='+tk;
    var who=label||'선수', msg='['+(w.name||'팀')+'] '+who+' 님 초대 링크예요.\n링크를 열고 로그인하면 팀에 합류하고, 명단의 '+who+' 님과 바로 이어집니다.\n'+url+'\n(30일 동안 쓸 수 있어요. 다른 사람에게 보내지 마세요 — 한 사람만 이어집니다)';
    var canShare=false; try{ canShare=!!navigator.share; }catch(_){}
    var body='<b>'+esc(who)+'</b> 님만 쓰는 링크예요. 열고 로그인하면 팀에 <b>선수</b>로 합류하고, 명단의 이 선수와 <b>확인 없이 바로</b> 이어집니다.'
      +'<div style="margin-top:10px;padding:9px 11px;border:1px solid var(--line,#d2d6dd);border-radius:10px;font-size:11px;line-height:1.55;word-break:break-all;color:var(--dim,#8a8f98)">'+esc(url)+'</div>'
      +(canShare?'<button id="psPinvShare" style="margin-top:9px;width:100%;padding:9px 0;border:1px solid var(--line,#d2d6dd);background:transparent;color:inherit;border-radius:9px;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit">공유하기</button>':'')
      +'<div style="margin-top:8px;font-size:11px;color:var(--dim,#8a8f98)">바로 이어지는 것은 이 기기에서 만든 링크만이에요 — 다른 기기에서는 «IDP 연결 확인»에서 한 번 눌러 이어 주세요.</div>';
    modal({title:who+' 초대 링크',body:body,ok:'링크 복사',cancel:'닫기',onOk:function(){ if(psCopy(msg))psCopied('초대 링크'); }});
    setTimeout(function(){ var sb=document.getElementById('psPinvShare'); if(sb)sb.onclick=function(){ try{ navigator.share({title:(w.name||'팀')+' 초대',text:msg}); }catch(_){} }; },0);
    try{ actTrack('a_idp_invite_link','team'); }catch(_){}
  }).catch(function(){ mm.close(); if(current())modal({title:'초대 링크를 만들지 못했어요',body:'잠시 뒤 다시 시도해 주세요. 계속되면 «초대 코드 보내기»로 코드를 보내 주세요.',hideCancel:true,ok:'확인'}); });
}
function consumeInviteLink(){
  try{
    if(window.top!==window)return;
    var q=new URLSearchParams(location.search), code=String(q.get('join')||'').trim().toUpperCase();
    if(!q.has('join'))return;
    var pid=String(q.get('pid')||'').slice(0,80), tk=String(q.get('tk')||'');
    ['join','pid','tk'].forEach(function(k){ q.delete(k); });
    history.replaceState(null,'',location.pathname+(q.toString()?'?'+q.toString():'')+location.hash);   /* 주소창 · 기록에 코드 · 토큰을 남기지 않는다 */
    if(!/^[A-Z0-9]{6,12}$/.test(code))return;
    if(!/^[0-9a-f]{24}$/.test(tk))tk='';   /* 토큰이 없거나 이상하면 코드 합류만(연결은 평소처럼 고르기) */
    invWrite(INV_PENDING,{code:code,pid:tk?pid:'',tk:tk,at:Date.now()});
  }catch(_){}
}
/* 로그인 · 부팅 때 한 번 — 기다리는 링크가 있고 아직 합류 전이면 묻는다 */
var _invAsked=false;
function inviteResume(){
  try{
    if(window.top!==window||_invAsked)return;
    var pd=invRead(INV_PENDING); if(!pd||!pd.code)return;
    if(Date.now()-(+pd.at||0)>INV_LIFE){ invWrite(INV_PENDING,null); return; }
    if(pd.wid)return;   /* 이미 합류했다 — 이제 IDP 가 claim 을 남길 차례 */
    var s=getSess(); if(!s||!s.uid)return;   /* 로그인하면 다시 온다(ps-auth-state) */
    _invAsked=true; setTimeout(function(){ try{ uiJoin({code:pd.code}); }catch(_){} },600);
  }catch(_){}
}
function inviteLinkJoined(wid){
  var pd=invRead(INV_PENDING); if(!pd)return;
  var s=getSess(); pd.wid=String(wid||''); pd.uid=s&&s.uid?String(s.uid):''; pd.joined=Date.now();
  if(pd.pid&&pd.tk)invWrite(INV_PENDING,pd); else invWrite(INV_PENDING,null);   /* 연결할 선수가 없는 링크는 합류로 끝 */
  try{ actTrack('a_join_link','team'); }catch(_){}
}
function inviteLinkDrop(){ invWrite(INV_PENDING,null); }
/* 1.528 — 코드만 복사하면 받는 사람이 "이걸 어디에 넣지?"에서 막힌다.

   그래서 카톡에 그대로 붙여넣을 수 있는 안내 문구를 함께 만든다.
   ① 초대 메시지 복사(설명+주소+코드) ② 코드만 복사 ③ 공유하기(폰·아이패드) 세 갈래. */
function psCopy(text){
  try{ if(navigator.clipboard&&navigator.clipboard.writeText){ navigator.clipboard.writeText(text); return true; } }catch(_){}
  try{
    var ta=document.createElement('textarea'); ta.value=text;
    ta.style.cssText='position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta); ta.select();
    var ok=document.execCommand('copy'); ta.remove(); return !!ok;
  }catch(_){ return false; }
}
function psCopied(what){
  try{ if(window.toast){ toast(what+' 복사됨 ✓'); return; } }catch(_){}
  try{ psModal({title:what+'를 복사했습니다',body:'카카오톡에 붙여넣기 하세요.',hideCancel:true,ok:'확인'}); }catch(_){}
}
/* 받침에 따라 '로/으로' — '선수으로'처럼 어색하게 나가지 않도록 */
function josaRo(w){
  w=String(w||''); if(!w) return '로';
  var c=w.charCodeAt(w.length-1);
  if(c<0xAC00||c>0xD7A3) return '로';
  var jong=(c-0xAC00)%28;
  return (jong===0||jong===8)?'로':'으로';
}
function inviteMessage(wid,code,roleName){
  var w=null; try{ w=wsList().filter(function(x){return x.id===wid;})[0]||null; }catch(_){}
  var team=(w&&w.name)?w.name:'우리 팀';
  var url=''; try{ url=location.origin; }catch(_){}
  if(!/^https?:/.test(url)) url='https://processstudio.netlify.app';
  return team+' · PROCESS STUDIO 선수 초대\n\n'
    +'팀 참여하기 '+url+'/studio/app.html?join='+encodeURIComponent(code)+'\n'
    +'카톡에서 열었다면 오른쪽 위 메뉴에서 기본 브라우저로 열어 주세요.\n'
    +'로그인 후 이름과 팀을 확인하고 합류하세요. 선수 홈에서 일정을 볼 수 있어요.\n\n'
    +'앱 설치 안내 '+url+'/start/install.html\n'
    +'링크가 열리지 않으면 계정 → 코드로 합류\n'
    +'초대 코드: '+code+' (30일간 유효)\n팀원에게만 공유해 주세요.';
}
function showInvite(wid,code,role){
  var current=accountActionCurrent(wid,true);
  function modal(opts){opts.current=current;return psModal(opts);}
  if(!current())return;
  role=role==='executive'?'executive':(role==='staff'?'staff':'player');
  var roleName=role==='player'?'선수':(role==='executive'?'임원':'코칭스태프');
  var msg=inviteMessage(wid,code,roleName);
  var canShare=false; try{ canShare=!!(navigator.share); }catch(_){}
  var body='<b>'+roleName+' 합류 코드</b>입니다. 30일간 유지되며, 이 코드로 들어온 팀원은 모두 <b>선수</b>로 시작합니다. 코칭스태프·임원 변경은 합류 후 <b>권한 관리</b>에서 할 수 있습니다.'
    +'<div class="ap-code" style="margin-top:10px">'+esc(code)+'</div>'
    +'<div style="margin-top:12px;font-size:11px;font-weight:800;color:var(--dim,#8a8f98)">카카오톡에 보낼 문구</div>'
    +'<div style="margin-top:5px;max-height:132px;overflow:auto;padding:9px 11px;border:1px solid var(--line,#d2d6dd);border-radius:10px;'
    +'font-size:11px;line-height:1.6;white-space:pre-wrap;color:var(--dim,#8a8f98)">'+esc(msg)+'</div>'
    +'<div style="display:flex;gap:6px;margin-top:9px">'
    +'<button id="psInvCode" style="flex:1;padding:9px 0;border:1px solid var(--line,#d2d6dd);background:transparent;color:inherit;border-radius:9px;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit">코드만 복사</button>'
    +(canShare?'<button id="psInvShare" style="flex:1;padding:9px 0;border:1px solid var(--line,#d2d6dd);background:transparent;color:inherit;border-radius:9px;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit">공유하기</button>':'')
    +'</div>'
    +'<button id="psInvRegen" style="margin-top:6px;width:100%;padding:9px 0;border:1px solid var(--line,#d2d6dd);background:transparent;color:var(--dim,#8a8f98);border-radius:9px;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit">🔄 코드 바꾸기 (기존 코드 무효화)</button>';
  modal({title:roleName+' 초대 코드', body:body, ok:'초대 메시지 복사', cancel:'닫기',
    onOk:function(){ if(psCopy(msg))psCopied('초대 메시지'); } });
  setTimeout(function(){
    var cb=document.getElementById('psInvCode');
    if(!current())return;
    if(cb)cb.onclick=function(){if(!current())return; if(psCopy(code))psCopied('초대 코드'); };
    var sb=document.getElementById('psInvShare');
    if(sb)sb.onclick=function(){if(!current())return; try{ navigator.share({title:'PROCESS STUDIO 초대',text:msg}); }catch(_){} };
  },0);
  setTimeout(function(){
    if(!current())return;
    var btn=document.getElementById('psInvRegen'); if(!btn)return;
    btn.onclick=function(){
      if(!current())return;
      modal({title:roleName+' 코드를 바꿀까요?', body:'기존 '+roleName+' 코드는 즉시 <b>무효화</b>됩니다.', ok:'새 코드 생성', cancel:'취소', danger:true,
        onOk:function(){
          var mm=modal({title:'새 코드 생성 중…',body:'잠시만요',hideCancel:true,ok:' '});
          regenRoleInvite(wid,role).then(function(nc){mm.close();if(current())showInvite(wid,nc,role);})
          .catch(function(){ mm.close(); modal({title:'실패',body:'코드 변경에 실패했어요.',hideCancel:true,ok:'확인'}); });
        },
        onCancel:function(){if(current())showInvite(wid,code,role);}
      });
    };
  },50);
}
function removeMember(wid,uid){
  var owner=rpcContext();
  /* 2.669 — RLS(mem_del: 본인 또는 ps_is_owner)는 권한이 없으면 오류가 아니라 «0건 삭제»로 조용히 지나간다. 지운 행을 돌려받아 확인한다 */
  return ensureToken().then(function(at){
    rpcCurrent(owner);if(!at)throw dataLockError();
    var h=hj(at); h['Prefer']='return=representation';
    return syncFetch('member_remove',BASE+'/rest/v1/ps_members?workspace_id=eq.'+encodeURIComponent(wid)+'&user_id=eq.'+encodeURIComponent(uid)+'&select=user_id',
      {method:'DELETE',headers:h}).then(function(r){ if(!r.ok)throw new Error('remove '+r.status); return r.json().catch(function(){ return []; }); })
      .then(function(rows){rpcCurrent(owner);if(!rows||!rows.length)throw new Error('팀원 내보내기는 팀을 만든 사람만 할 수 있어요');return true;});
  });
}
/* 2.669 — 전환 백업(ps_ws_stash_*)은 7일 지나면 지운다. 퇴단한 사람 기기에 팀 자료 사본이 무기한 남던 것(유소년 개인정보). */
function expireStashes(days){
  var lim=Date.now()-(days||7)*864e5, n=0;
  function old(raw){ try{ var v=JSON.parse(raw||'null'); return !!(v&&v.at&&+v.at<lim); }catch(_){ return false; } }
  try{ for(var i=localStorage.length-1;i>=0;i--){ var k=localStorage.key(i); if(k&&k.indexOf('ps_ws_stash_')===0&&old(localStorage.getItem(k))){ localStorage.removeItem(k); n++; } } }catch(_){}
  var idb=(window.storage&&window.storage.keys)?window.storage.keys('ps_ws_stash_').then(function(keys){
    return Promise.all(keys.map(function(k){ return window.storage.get(k).then(function(r){ if(r&&old(r.value)){ n++; return window.storage.del?window.storage.del(k):(window.storage.remove?window.storage.remove(k):null); } }).catch(function(){}); }));
  }).catch(function(){}):Promise.resolve();
  return idb.then(function(){ if(n){ try{ syncDiagnostic('stash-expired',new Error(String(n))); }catch(_){} } return n; });
}
/* ── 팀원 관리(1.513) — 코드로 합류한 사람을 여기서 다 본다: 이름·이메일, 역할, 내보내기.
   역할은 cs_perms_v1(동기화 키)에, 팀 소속 자체는 서버 ps_members에 있다. 둘을 한 화면에서 다룬다. */
function uiMembers(wa){
  var current=accountActionCurrent();
  function modal(opts){opts.current=current;return psModal(opts);}
  if(!current())return;
  var mm=modal({title:'팀원 불러오는 중…',body:'잠시만요',hideCancel:true,ok:' '});
  membersOf(wa.id).then(function(rows){ mm.close();
    if(!current())return;
    rows=rows||[];
    var P=window.PSPerms;
    var cur=(P&&P.get&&P.get())||{v:1,defaultRole:'player',members:{}};
    if(!cur.members)cur.members={};
    var ROLES=(P&&P.ROLES)||[{id:'executive',label:'임원'},{id:'staff',label:'코칭스태프'},{id:'player',label:'선수'}];
    var me=(getSess()||{}).uid||'';
    var iAmOwner=false; try{ iAmOwner=!!(activeWsObj()&&activeWsObj().role==='owner'); }catch(_){}
    var dark=document.body.classList.contains('fmdark');
    try{ var ex=document.getElementById('psMemOv'); if(ex)ex.remove(); }catch(_){}
    var ov=document.createElement('div'); ov.id='psMemOv';
    ov.style.cssText='position:fixed;inset:0;z-index:9200;background:rgba(8,12,18,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit;';
    var card=document.createElement('div');
    card.style.cssText='width:100%;max-width:560px;max-height:86dvh;overflow-y:auto;background:'+(dark?'#1A212B':'#fff')+';color:'+(dark?'#E7EBF1':'#16181c')+';border-radius:16px;box-shadow:0 22px 64px rgba(0,0,0,.42);padding:18px;box-sizing:border-box;';
    var line=dark?'#2C3744':'#E3E5E9', dim=dark?'#9AA4B3':'#5c6068';
    card.innerHTML='<div style="font-size:16px;font-weight:800">'+esc(wa.name||'팀')+' 팀원 '+rows.length+'명</div>'
      +'<div style="font-size:12px;line-height:1.55;color:'+dim+';margin:4px 0 14px">코드로 합류한 사람들입니다. 역할은 팀 설정 › 권한에서 바꾸고, 여기서는 보기만 합니다.</div>';   /* 1.987 — 팀원 보기에서 권한 변경 제거(사용자) */
    var isMail=function(v){ return /@/.test(String(v||'')); };
    var changed={};
    /* 1.558 — 역할별로 묶어서 보여준다(사용자 지시). 32명이 한 덩어리로 늘어서면
       누가 코칭스태프인지 한 줄씩 읽어야 했다. 순서: 관리자 → 임원 → 코칭스태프 → 선수. */
    var roleOf=function(r){
      if(r.role==='owner') return 'owner';
      var m=cur.members[r.user_id];
      return (m&&m.role)||cur.defaultRole||'player';
    };
    var ORDER=[['owner','관리자'],['executive','임원'],['staff','코칭스태프'],['player','선수']];
    var ORD={}; ORDER.forEach(function(x,i){ ORD[x[0]]=i; });
    rows=rows.slice().sort(function(a,b){
      var d=(ORD[roleOf(a)]==null?9:ORD[roleOf(a)])-(ORD[roleOf(b)]==null?9:ORD[roleOf(b)]);
      if(d)return d;
      return String(a.name||a.email||'').localeCompare(String(b.name||b.email||''),'ko');
    });
    var lastGrp=null;
    rows.forEach(function(r){
      /* 역할이 바뀌는 지점에 머리글 한 줄 */
      var _rk=roleOf(r);
      if(_rk!==lastGrp){
        lastGrp=_rk;
        var _lbl=(ORDER.filter(function(x){return x[0]===_rk;})[0]||[null,_rk])[1];
        var _n=rows.filter(function(q){ return roleOf(q)===_rk; }).length;
        var h=document.createElement('div');
        h.style.cssText='display:flex;align-items:center;gap:7px;margin:14px 2px 7px;font-size:11px;font-weight:800;color:'+dim;
        h.innerHTML='<span style="color:'+(dark?'#E7EBF1':'#16181c')+'">'+esc(_lbl)+'</span><span style="opacity:.75">'+_n+'명</span>'
          +'<span style="flex:1;height:1px;background:'+line+'"></span>';
        card.appendChild(h);
      }
      var uid=r.user_id, owner=(r.role==='owner');
      var nm,mail;
      if(r.name!==undefined||r.email!==undefined&&r.name!==undefined){ nm=String(r.name||''); mail=String(r.email||''); }
      var label=String(r.email||'');
      if(nm===undefined){ nm=isMail(label)?'':label; mail=isMail(label)?label:''; }
      if(!nm&&!isMail(label))nm=label;
      if(!mail&&isMail(label))mail=label;
      var role=owner?'owner':((cur.members[uid]&&cur.members[uid].role)||cur.defaultRole||'player');
      var d=document.createElement('div');
      d.style.cssText='display:flex;align-items:center;gap:10px;padding:11px 12px;border:1px solid '+line+';border-radius:12px;margin-bottom:8px;'+(owner?('background:'+(dark?'#222c39':'#F7F8FA')+';'):'');
      var who=document.createElement('div'); who.style.cssText='flex:1;min-width:0';
      who.innerHTML='<div style="font-weight:800;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(nm||mail||uid.slice(0,8))+'</div>'
        +'<div style="font-size:11px;color:'+dim+';overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(nm?(mail||'이메일 미확인'):(mail?'':'이름 미입력'))+(r.joined_at?' · '+String(r.joined_at).slice(0,10)+' 합류':'')+'</div>';
      d.appendChild(who);
      if(owner){
        var ob=document.createElement('span'); ob.style.cssText='font-size:11px;font-weight:800;color:var(--blue,var(--ps-navy,#14213D));flex:0 0 auto'; ob.textContent='관리자';
        d.appendChild(ob);
      } else {
        /* 1.987 — 역할은 읽기 전용 라벨(사용자 "팀원 보기인데 권한 바꿀 수 없게"). 변경은 팀 설정 › 권한에서 */
        var sel=document.createElement('span');
        sel.style.cssText='height:28px;display:inline-flex;align-items:center;flex:0 0 auto;padding:0 10px;border-radius:999px;background:'+(dark?'#222c39':'#f1f2f4')+';color:'+(dark?'#E7EBF1':'#16181c')+';font-family:inherit;font-weight:800;font-size:12px;';
        sel.textContent=(ROLES.filter(function(ro){return ro.id===role;})[0]||{label:role}).label;
        d.appendChild(sel);
        if(iAmOwner&&uid!==me){
          var rm=document.createElement('button'); rm.type='button'; rm.textContent='내보내기';
          rm.style.cssText='height:32px;flex:0 0 auto;border:1px solid rgba(194,74,70,.38);background:rgba(194,74,70,.08);color:#C24A46;border-radius:8px;font-family:inherit;font-weight:700;font-size:12px;padding:0 10px;cursor:pointer;';
          rm.onclick=function(){
            if(!current()||!accountActionCurrent(wa.id,true)())return;
            var who2=nm||mail||uid.slice(0,8);
            /* 2.612 — 네이티브 confirm 은 설치형 PWA 에서 막혀 false 만 돌려줬다(1.847 과 같은 함정) → 버튼이 아무 말 없이 죽어 있었다(사용자 "내보내기 하면 내보내게 해줘"). askConfirm(psConfirm) 으로. */
            askConfirm(who2+' 님을 팀에서 내보낼까요?\n\n· 그 사람 기기에서 팀 자료가 정리됩니다\n· 팀이 만든 자료는 서버에 그대로 남습니다\n· 다시 부르려면 초대 코드를 새로 주면 됩니다').then(function(ok){
              if(!ok||!current()||!accountActionCurrent(wa.id,true)())return;
              rm.disabled=true; rm.textContent='내보내는 중…';
              removeMember(wa.id,uid).then(function(){
                if(!current()||!accountActionCurrent(wa.id,true)())return;
                try{var latest=P&&P.get&&P.get();if(latest&&latest.members&&Object.prototype.hasOwnProperty.call(latest.members,uid)){
                  latest=JSON.parse(JSON.stringify(latest));delete latest.members[uid];P.set(latest);syncNow('member-remove');
                }}catch(_){}
                d.remove();
                try{ chip(who2+' 님을 내보냈어요'); }catch(_){}
              }).catch(function(e){if(!current())return; rm.disabled=false; rm.textContent='내보내기'; try{ syncDiagnostic('member-remove',e); }catch(_){} try{ chip('내보내지 못했어요 — 잠시 후 다시 시도해 주세요'); }catch(_){ alert('내보내지 못했어요 — 잠시 후 다시 시도해 주세요'); } });
            });
          };
          d.appendChild(rm);
        }
      }
      card.appendChild(d);
    });
    var foot=document.createElement('div'); foot.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:14px;';
    var close=document.createElement('button'); close.type='button'; close.textContent='닫기';
    close.style.cssText='height:38px;padding:0 14px;border:1px solid '+line+';background:transparent;color:inherit;border-radius:10px;font-family:inherit;font-weight:700;cursor:pointer;';
    close.onclick=function(){ ov.remove(); };
    foot.appendChild(close);
    if(false&&iAmOwner){   /* 1.987 — 역할 저장 버튼 제거(읽기 전용) */
      var save=document.createElement('button'); save.type='button'; save.textContent='역할 저장';
      save.style.cssText='height:38px;padding:0 16px;border:0;background:var(--blue,var(--ps-navy,#14213D));color:#fff;border-radius:10px;font-family:inherit;font-weight:800;cursor:pointer;';
      save.onclick=function(){
        Object.keys(changed).forEach(function(uid){
          cur.members[uid]=cur.members[uid]||{}; cur.members[uid].role=changed[uid];
        });
        try{ P&&P.set&&P.set(cur); }catch(_){}
        syncNow('member-roles');
        save.textContent='저장됨 ✓'; setTimeout(function(){ ov.remove(); },600);
      };
      foot.appendChild(save);
    }
    card.appendChild(foot);
    ov.appendChild(card);document.body.appendChild(ov);accountActionWatch(ov,current);
    ov.addEventListener('click',function(e){ if(e.target===ov)ov.remove(); });
  }).catch(function(){ mm.close(); });
}
/* ── 권한 관리(관리자 전용) — 멤버별 역할·구역 편집 → cs_perms_v1 저장 ── */
var permsLinkFilter='all';   /* 목록 필터는 저장할 권한 문서와 분리한다. */
function permsEditChanges(before,after,staffBefore,staffAfter,sections){
  var changes=[],ids=sections.map(function(s){return s.id;});
  if(staffBefore!==staffAfter)changes.push({field:'staffEdit',value:staffAfter?'edit':'view'});
  Object.keys(after).forEach(function(uid){
    var old=before[uid],now=after[uid];if(!old)return;
    var roleChanged=old.role!==now.role;
    if(roleChanged)changes.push({uid:uid,field:'role',value:now.role});
    if(old.playerId!==now.playerId)changes.push({uid:uid,field:'playerId',value:now.playerId,remove:!now.playerId});
    if(roleChanged||ids.some(function(id){return !!old.scopes[id]!==!!now.scopes[id];}))
      changes.push({uid:uid,field:'scopes',value:ids.filter(function(id){return now.role==='admin'||now.role==='executive'||now.scopes[id];}),preserveUnknown:!roleChanged,known:ids});
  });
  return changes;
}
function permsEditApply(opened,latest,changes){
  function object(v){return !!v&&typeof v==='object'&&!Array.isArray(v);}
  function own(v,k){return Object.prototype.hasOwnProperty.call(v,k);}
  function sameField(a,b,k){return own(a,k)===own(b,k)&&JSON.stringify(a[k])===JSON.stringify(b[k]);}
  if(!object(opened)||!object(latest)||(opened.members!=null&&!object(opened.members))||(latest.members!=null&&!object(latest.members)))throw new Error('권한 원문을 확인하지 못했습니다. 창을 다시 열어 주세요.');
  if(!changes.length)return null;
  var out=JSON.parse(JSON.stringify(latest)),initial=opened.members||{},current=latest.members||{};
  changes.forEach(function(change){
    var field=change.field,before=opened,live=latest,target=out;
    if(change.uid!=null){
      var uid=change.uid;
      if(['role','scopes','playerId'].indexOf(field)<0||own(initial,uid)!==own(current,uid)||
         (own(initial,uid)&&(!object(initial[uid])||!object(current[uid]))))throw new Error('팀원 설정이 바뀌었습니다. 창을 다시 열어 확인해 주세요.');
      before=own(initial,uid)?initial[uid]:{};live=own(current,uid)?current[uid]:{};
      if(!out.members)out.members={};
      if(!own(out.members,uid))Object.defineProperty(out.members,uid,{value:{},enumerable:true,writable:true,configurable:true});
      target=out.members[uid];
    }else if(field!=='staffEdit')throw new Error('변경할 권한 항목을 확인하지 못했습니다.');
    if(!sameField(before,live,field))throw new Error('다른 곳에서 같은 설정이 바뀌었습니다. 창을 다시 열어 확인해 주세요.');
    if(change.remove)delete target[field];
    else if(field==='scopes'&&change.preserveUnknown){
      var unknown=Array.isArray(live.scopes)?live.scopes.filter(function(id){return change.known.indexOf(id)<0;}):[];
      target[field]=unknown.concat(change.value);
    }else target[field]=JSON.parse(JSON.stringify(change.value));
  });
  return out;
}
function uiPerms(wa){
  var P=window.PSPerms;
  if(!P||!window.PSPermissionFilter){ psModal({title:'권한 관리',body:'권한 모듈을 불러오지 못했어요. 새로고침 후 다시 시도하세요.',hideCancel:true,ok:'확인'}); return; }
  var editOwner=holdConflictContext();
  function current(){var w=activeWsObj();return !!editOwner&&!!wa&&String(wa.id)===editOwner.wid&&holdConflictCurrent(editOwner)&&!workspaceSwitchGuardRead()&&!!w&&w.id===wa.id&&w.role==='owner';}
  if(!current())return;
  var mm=psModal({current:current,title:'팀원 불러오는 중…',body:'잠시만요',hideCancel:true,ok:' '});
  membersOf(wa.id).then(function(rows){ mm.close();
    if(!current())return;
    rows=rows||[];
    var rawOpened=P.get(),cur=rawOpened||{v:1,defaultRole:'player',members:{}};
    var opened=JSON.parse(JSON.stringify(cur));
    if(!cur.members)cur.members={};
    var dark=document.body.classList.contains('fmdark');
    try{ var ex=document.getElementById('psPermsOv'); if(ex)ex.remove(); }catch(_){}
    var ov=document.createElement('div'); ov.id='psPermsOv';
    ov.style.cssText='position:fixed;inset:0;z-index:9200;background:rgba(8,12,18,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit;';
    var card=document.createElement('div');
    card.style.cssText='width:100%;max-width:520px;max-height:86dvh;overflow-y:auto;background:'+(dark?'#1A212B':'#fff')+';color:'+(dark?'#E7EBF1':'#16181c')+';border-radius:16px;box-shadow:0 22px 64px rgba(0,0,0,.42);padding:18px;box-sizing:border-box;';
    var secs=P.SECTIONS, roles=P.ROLES;
    var head='<div style="font-size:16px;font-weight:800;margin-bottom:4px">권한 관리</div>'
      +'<div style="font-size:12px;line-height:1.55;color:'+(dark?'#9AA4B3':'#5c6068')+';margin-bottom:14px">멤버별로 <b>역할</b>과 <b>편집 가능한 구역</b>을 정하세요. 임원=전체 · 코칭스태프=스카우트 제외 · 선수=본인 IDP와 팀 일정 열람.</div>';
    card.innerHTML=head;
    /* 새로 합류하는 팀원의 기본 역할은 선수로 고정 — 관리자는 합류 후 개별 역할만 변경 */
    var defWrap=document.createElement('div');
    defWrap.style.cssText='display:flex;align-items:center;gap:9px;padding:11px 12px;margin-bottom:12px;border:1px dashed '+(dark?'#2C3744':'#d2d6dd')+';border-radius:11px;';
    defWrap.innerHTML='<span style="flex:1;font-size:13px;font-weight:700">새로 합류하는 팀원</span>'
      +'<span style="height:30px;padding:0 10px;display:inline-flex;align-items:center;border-radius:8px;background:'+(dark?'#222c39':'#E9EDF5')+';color:'+(dark?'#9fbbff':'#2757d9')+';font-size:12px;font-weight:800">선수로 합류</span>';
    card.appendChild(defWrap);
    /* ── 1.634 · 코칭스태프 편집 스위치 ────────────────────────────────────────
       기본은 **보기 전용**이다(임원이 전부 입력하고 나머지는 본다).
       아래 사람별 체크는 이 스위치보다 앞선다 — 특정 코치에게만 열어 줄 수 있다. */
    var seWrap=document.createElement('div');
    seWrap.style.cssText='display:flex;align-items:center;gap:10px;padding:11px 12px;margin-bottom:12px;border:1px solid '+(dark?'#2C3744':'#E3E5E9')+';border-radius:11px;background:'+(dark?'#222c39':'#F7F8FA')+';';
    var seOn=false; try{ seOn=!!(P.staffEditOpen&&P.staffEditOpen()); }catch(_){}
    var staffBefore=seOn;
    var seTxt=document.createElement('div'); seTxt.style.cssText='flex:1;min-width:0';
    var seBtn=document.createElement('button'); seBtn.type='button';
    function sePaint(){
      seTxt.innerHTML='<div style="font-size:13px;font-weight:700">코칭스태프도 팀 자료를 편집</div>'
        +'<div style="font-size:11px;line-height:1.5;margin-top:2px;color:'+(dark?'#9AA4B3':'#8a8f98')+'">'
        +(seOn?'켜짐 — 코칭스태프가 선수·경기·게임모델 등을 고칠 수 있습니다.'
              :'꺼짐 — <b>임원만 편집</b>합니다. 코칭스태프는 보기 전용이고, 고칠 곳이 있으면 임원에게 말합니다.')
        +'</div>';
      seBtn.textContent=seOn?'끄기':'켜기';
      seBtn.style.cssText='flex:0 0 auto;height:32px;padding:0 14px;border-radius:9px;font-family:inherit;font-weight:800;font-size:13px;cursor:pointer;border:1px solid '+(dark?'#2C3744':'#d2d6dd')+';background:'+(seOn?(dark?'#222c39':'#fff'):'var(--blue,#14213D)')+';color:'+(seOn?'inherit':'#fff')+';';
    }
    sePaint();
    seBtn.onclick=function(){ seOn=!seOn; sePaint(); };
    seWrap.appendChild(seTxt); seWrap.appendChild(seBtn); card.appendChild(seWrap);
    var editable=rows.filter(function(r){ return r.role!=='owner'; });
    var owners=rows.filter(function(r){ return r.role==='owner'; });
    /* 관리자(owner) — 고정 표기 */
    owners.forEach(function(r){
      var d=document.createElement('div');
      d.style.cssText='padding:10px 12px;border:1px solid '+(dark?'#2C3744':'#E3E5E9')+';border-radius:11px;margin-bottom:8px;display:flex;align-items:center;gap:8px;background:'+(dark?'#222c39':'#F7F8FA')+';';
      d.innerHTML=memberLabel(r,dark)+'<span style="font-size:11px;font-weight:800;color:var(--blue,var(--ps-navy,#14213D));flex:0 0 auto">관리자 (전체)</span>';
      card.appendChild(d);
    });
    if(!editable.length){
      var none=document.createElement('div'); none.style.cssText='font-size:13px;color:'+(dark?'#9AA4B3':'#8a8f98')+';padding:8px 2px 4px';
      none.textContent='아직 합류한 팀원이 없어요. 초대 코드로 팀원을 먼저 초대하세요.'; card.appendChild(none);
    }
    var state={},initialState={};
    /* 1.558 — 역할별로 묶는다: 임원 → 코칭스태프 → 선수(사용자 지시).
       같은 역할 안에서는 예전처럼 '선수 연결 안 된 사람'을 위로 둔다(코치가 할 일이 먼저 보이게). */
    var pRole=function(r){ return (cur.members[r.user_id]&&cur.members[r.user_id].role)||cur.defaultRole||'player'; };
    var PORDER=[['executive','임원'],['staff','코칭스태프'],['player','선수']];
    var PORD={}; PORDER.forEach(function(x,i){ PORD[x[0]]=i; });
    editable.sort(function(a,b){
      var d=(PORD[pRole(a)]==null?9:PORD[pRole(a)])-(PORD[pRole(b)]==null?9:PORD[pRole(b)]);
      if(d)return d;
      var la=((cur.members[a.user_id]||{}).playerId)?1:0, lb=((cur.members[b.user_id]||{}).playerId)?1:0;
      return la-lb;
    });
    /* 3.158 — 모든 편집 카드는 유지하고 표시만 거른다. 필터를 바꿔도
       역할·선수 연결·범위·스태프 편집의 미저장 변경을 다시 불러오지 않는다. */
    /* 2.943 — 선수 연결 고르개: 이미 연결된 선수는 «✓ 이미 연결됨 — 누구 계정»으로 묶고 고를 수 없게(사용자 «연결된 사람은 체크 표시»).
       예전엔 «다른 계정에 연결됨»을 위에 그린 카드만 보고 계산했다(state 를 한 장씩 채우며) — 아래 카드가 가진 선수,
       «연결 안 된 사람만»으로 빠진 사람, 관리자의 연결은 보지 못해 **같은 선수에 두 계정이 붙을 수 있었다.**
       이제 저장된 권한 문서 전체 + 이 화면에서 고친 값을 함께 보고, 한 칸을 바꾸면 다른 칸도 다시 그린다.
       지운 선수(cs_player_del_v1)·이름도 번호도 없는 줄은 빼고, 번호 → 이름 순. */
    var nameOfUid={}; rows.forEach(function(r){ nameOfUid[r.user_id]=String(r.name||'').trim()||String(r.email||'').trim()||'이름 없는 계정'; });
    var spAll=(function(){ var sp=[],del={};
      try{ del=JSON.parse(localStorage.getItem('cs_player_del_v1')||'{}')||{}; }catch(_){ del={}; }
      try{ var sd=JSON.parse(localStorage.getItem('scout_tool_v1')||'null');
        sp=((sd&&sd.players)||[]).filter(function(p){ return p&&p.type!=='target'&&!Object.prototype.hasOwnProperty.call(del,p.id)&&(String(p.name||'').trim()||String(p.num||'').trim()); }); }catch(_){}
      sp.sort(function(a,b){ var na=parseInt(a.num,10),nb=parseInt(b.num,10); if(isNaN(na))na=9999; if(isNaN(nb))nb=9999; return na-nb||String(a.name||'').localeCompare(String(b.name||''),'ko'); });
      return sp; })();
    function linkHolders(){   /* pid → [uid…] (저장본 위에 이 화면에서 고친 값) */
      var m={},add=function(u2,pid){ if(!pid)return; (m[pid]=m[pid]||[]); if(m[pid].indexOf(u2)<0)m[pid].push(u2); };
      Object.keys(cur.members||{}).forEach(function(u2){ add(u2,state[u2]?state[u2].playerId:(cur.members[u2]||{}).playerId); });
      Object.keys(state).forEach(function(u2){ add(u2,state[u2].playerId); });
      return m; }
    var linkRedraws=[];
    var filterUI=window.PSPermissionFilter.create({document:document,dark:dark,state:state,roles:PORDER,mode:permsLinkFilter,onMode:function(mode){permsLinkFilter=mode;}});
    card.appendChild(filterUI.element);
    function applyMemberFilter(){filterUI.update();}
    editable.forEach(function(r){
      var uid=r.user_id;
      var role=(cur.members[uid]&&cur.members[uid].role)||cur.defaultRole||'player';
      var scopes={}; var eff=P.memberScopes(uid);
      secs.forEach(function(s){ scopes[s.id]=eff.indexOf(s.id)>=0; });
      state[uid]={role:role,scopes:scopes,playerId:(cur.members[uid]&&cur.members[uid].playerId)||''};
      var d=document.createElement('div');
      d.style.cssText='padding:12px;border:1px solid '+(dark?'#2C3744':'#E3E5E9')+';border-radius:12px;margin-bottom:9px;';
      var top=document.createElement('div'); top.style.cssText='display:flex;align-items:center;gap:8px;margin-bottom:9px;';
      top.innerHTML=memberLabel(r,dark);
      var sel=document.createElement('select');
      sel.style.cssText='height:32px;border:1px solid '+(dark?'#2C3744':'#d2d6dd')+';background:'+(dark?'#222c39':'#f7f8fa')+';color:inherit;border-radius:8px;font-family:inherit;font-weight:700;font-size:13px;padding:0 8px;';
      roles.forEach(function(ro){ var o=document.createElement('option'); o.value=ro.id; o.textContent=ro.label; if(ro.id===role)o.selected=true; sel.appendChild(o); });
      top.appendChild(sel); d.appendChild(top);
      /* 선수 연결 — IDP의 '셀프 vs 코치 평가' 비교에 사용 (scout_tool_v1 선수 id) */
      (function(){
        var sp=spAll;
        var lrow=document.createElement('div');
        lrow.style.cssText='display:flex;align-items:center;gap:8px;margin-bottom:9px;';
        var lb=document.createElement('span'); lb.textContent='선수 연결';
        lb.style.cssText='flex:0 0 auto;font-size:11px;font-weight:700;color:'+(dark?'#9AA4B3':'#8a8f98')+';';
        lrow.appendChild(lb);
        if(!sp.length){
          var hint=document.createElement('span'); hint.textContent='팀 탭에 선수를 등록하면 연결할 수 있어요';
          hint.style.cssText='font-size:11px;color:'+(dark?'#7C8696':'#a5aab3')+';';
          lrow.appendChild(hint);
        }else{
          var lsel=document.createElement('select');
          lsel.style.cssText='flex:1;height:30px;border:1px solid '+(dark?'#2C3744':'#d2d6dd')+';background:'+(dark?'#222c39':'#f7f8fa')+';color:inherit;border-radius:8px;font-family:inherit;font-weight:600;font-size:12px;padding:0 8px;min-width:0;';
          /* 1.534 — 다른 멤버가 이미 가져간 선수는 고를 수 없다. 같은 선수에 두 계정이 붙으면
             IDP 평가가 어느 쪽 것인지 알 수 없어진다. (2.943 — 전체 문서 기준으로 다시 셈, 위 주석) */
          var badge=document.createElement('span');
          var drawLink=function(){
            var holders=linkHolders(),mine=state[uid].playerId,lb2=function(p){ return (p.num?p.num+' · ':'')+(p.name||'이름 없음'); };
            var mineP=null,free=[],taken=[];
            sp.forEach(function(p){ var hs=(holders[p.id]||[]).filter(function(u2){ return u2!==uid; });
              if(p.id===mine)mineP={p:p,also:hs}; else if(hs.length)taken.push({p:p,by:hs[0]}); else free.push(p); });
            var oh='<option value="">연결 안 함</option>';
            if(mineP)oh+='<option value="'+esc(mineP.p.id)+'" selected>'+esc('✓ '+lb2(mineP.p)+' — 이 계정'+(mineP.also.length?' (⚠ '+(nameOfUid[mineP.also[0]]||'다른 계정')+'에도 연결됨)':''))+'</option>';
            else if(mine)oh+='<option value="'+esc(mine)+'" selected>'+esc('✓ 명단에 없는 선수 — 이 계정')+'</option>';
            if(free.length){ oh+='<optgroup label="'+esc('연결 안 된 선수 '+free.length)+'">'; free.forEach(function(p){ oh+='<option value="'+esc(p.id)+'">'+esc(lb2(p))+'</option>'; }); oh+='</optgroup>'; }
            if(taken.length){ oh+='<optgroup label="'+esc('✓ 이미 연결됨 '+taken.length+' — 고를 수 없어요')+'">'; taken.forEach(function(t){ oh+='<option value="'+esc(t.p.id)+'" disabled>'+esc('✓ '+lb2(t.p)+' — '+(nameOfUid[t.by]||'팀에 없는 계정'))+'</option>'; }); oh+='</optgroup>'; }
            lsel.innerHTML=oh; lsel.value=mine||'';
            badge.textContent=mine?(mineP&&mineP.also.length?'⚠ 두 계정':'✓ 연결됨'):'연결 안 됨';
            badge.style.cssText='flex:0 0 auto;font-size:11px;font-weight:800;padding:3px 7px;border-radius:7px;'
              +(mine?(mineP&&mineP.also.length?'color:#8A5300;background:'+(dark?'rgba(224,168,90,.16)':'#FFF3DD'):'color:'+(dark?'#7FD3A0':'#1F6B3E')+';background:'+(dark?'rgba(76,194,122,.14)':'#E8F4EC'))
                   :'color:'+(dark?'#F0A8A4':'#A3302B')+';background:'+(dark?'rgba(224,116,112,.14)':'#FDECEB'));
          };
          linkRedraws.push(drawLink);drawLink();
          lsel.onchange=function(){ state[uid].playerId=lsel.value; linkRedraws.forEach(function(fn){ try{ fn(); }catch(_){} });applyMemberFilter(); };
          lrow.appendChild(lsel);lrow.appendChild(badge);
        }
        d.appendChild(lrow);
      })();
      var grid=document.createElement('div'); grid.style.cssText='display:grid;grid-template-columns:repeat(2,1fr);gap:5px 10px;';
      var boxes={};
      secs.forEach(function(s){
        var lab=document.createElement('label'); lab.style.cssText='display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;';
        var cb=document.createElement('input'); cb.type='checkbox'; cb.checked=!!state[uid].scopes[s.id]; cb.style.accentColor='#14213D';
        cb.onchange=function(){ state[uid].scopes[s.id]=cb.checked; };
        boxes[s.id]=cb;
        lab.appendChild(cb); lab.appendChild(document.createTextNode(s.label)); grid.appendChild(lab);
      });
      d.appendChild(grid);
      /* 관리자는 전 구역 고정(체크 잠금) */
      function lockUI(){
        var all=(state[uid].role==='admin'||state[uid].role==='executive');
        secs.forEach(function(s){ boxes[s.id].disabled=all; });
        grid.style.opacity=all?'.55':'1';
      }
      /* 역할을 '바꿀 때만' 기본 범위로 초기화 — 관리자·스태프=전체, 선수=없음 */
      sel.onchange=function(){
        state[uid].role=sel.value;
        var v=(sel.value==='admin'||sel.value==='executive'||sel.value==='staff');
        secs.forEach(function(s){ var on=v&&!(sel.value==='staff'&&s.id==='scout'); boxes[s.id].checked=on; state[uid].scopes[s.id]=on; });
        lockUI();
        applyMemberFilter();
      };
      /* 초기 표시는 저장된 범위 그대로 (관리자만 전체 강제) — 열었다 저장해도 권한이 바뀌지 않게 */
      if(role==='admin'||role==='executive') secs.forEach(function(s){ boxes[s.id].checked=true; state[uid].scopes[s.id]=true; });
      lockUI();
      initialState[uid]=JSON.parse(JSON.stringify(state[uid]));
      filterUI.add(uid,d);
    });
    applyMemberFilter();
    var saveError=document.createElement('div');saveError.setAttribute('role','alert');saveError.style.cssText='font-size:12px;color:#c24a46;line-height:1.5;margin-top:8px';card.appendChild(saveError);
    var btns=document.createElement('div'); btns.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:8px;position:sticky;bottom:0;padding-top:10px;background:'+(dark?'#1A212B':'#fff')+';';
    var cancel=document.createElement('button'); cancel.textContent='취소';
    cancel.style.cssText='padding:10px 16px;border-radius:10px;font-weight:700;font-size:14px;cursor:pointer;font-family:inherit;border:1px solid '+(dark?'#2C3744':'#d2d6dd')+';background:'+(dark?'#222c39':'#f1f3f5')+';color:inherit';
    var save=document.createElement('button'); save.textContent='저장';
    save.style.cssText='padding:10px 20px;border-radius:10px;font-weight:800;font-size:14px;cursor:pointer;font-family:inherit;border:0;background:var(--blue,var(--ps-navy,#14213D));color:#fff';
    cancel.onclick=function(){ ov.remove(); };
    save.onclick=function(){
      /* Only user-changed fields are applied to the latest document. A link
         change must not materialize inherited scopes or rewrite other members. */
      var out;
      try{
        if(!current())throw new Error('계정이나 팀 권한이 바뀌었습니다. 창을 다시 열어 주세요.');
        var latest=P.get();if(latest==null&&rawOpened==null)latest=opened;
        out=permsEditApply(opened,latest,permsEditChanges(initialState,state,staffBefore,seOn,secs));
        if(out)P.set(out);
      }catch(e){saveError.textContent=e.message||'권한을 저장하지 못했습니다. 다시 확인해 주세요.';return;}
      ov.remove();
      if(!out)return;
      setStatus('권한 저장됨 · 동기화 중…');
      try{ forceSync('perms'); }catch(_){}
    };
    btns.appendChild(cancel); btns.appendChild(save); card.appendChild(btns);
    ov.appendChild(card);document.body.appendChild(ov);accountActionWatch(ov,current);
    ov.addEventListener('click',function(e){ if(e.target===ov)ov.remove(); });
  }).catch(function(){mm.close();if(!current())return;psModal({current:current,title:'실패',body:'팀원을 불러오지 못했어요.',hideCancel:true,ok:'확인'}); });
}
/* ══ 2.945 · IDP 연결 — 명단 칩·오늘 확인 카드가 같이 쓰는 한 길 ═══════════════════════════════
   사용자 «IDP 연결 더 쉽게 · 연결된 사람은 체크 표시»(설계 목업 ②명단 칩에서 바로 · ③선수가 «나는 누구» · ④코치 확인 한 번).
   쓰는 자리는 권한 관리 화면과 **같은 한 칸**(cs_perms_v1.members[uid].playerId)이고, 병합도 같은 permsEditApply 다
   (그 칸 하나만 바꾸고 다른 팀원·역할·구역은 최신 문서 그대로).
   ⚠ 임원(소유자 포함)만 쓴다 — 서버 가드는 그 밖의 계정이 권한 문서를 쓰면 «본인 옛 항목»만 남기고 되돌린다.
   ⚠ 한 선수에 두 계정을 붙이지 않는다 — 이미 다른 계정이 가진 선수면 멈추고 이유를 말한다(권한 관리에서 먼저 풀기). */
var _ilMembers=null,_ilMembersAt=0,_ilMembersWs='';
function idpLinkCan(){
  try{
    var w=activeWsObj();if(!w||w.kind==='personal'||!isTeamWs())return false;
    if(w.role==='owner')return true;
    var P=window.PSPerms,r=P&&P.role?P.role():'';return r==='executive'||r==='admin';
  }catch(_){return false;}
}
function idpLinkMembers(force){
  var w=activeWsObj();if(!w||!w.id)return Promise.reject(new Error('팀을 확인하지 못했어요'));
  if(!force&&_ilMembers&&_ilMembersWs===w.id&&Date.now()-_ilMembersAt<60000)return Promise.resolve(_ilMembers.slice());
  var wid=w.id;
  return membersOf(wid).then(function(rows){
    var out=(rows||[]).map(function(r){return {uid:String(r&&r.user_id||''),name:String(r&&r.name||'').trim(),email:String(r&&r.email||'').trim(),role:String(r&&r.role||''),joinedAt:r&&r.joined_at||null};})
      .filter(function(r){return !!r.uid;});
    if(activeWs()===wid){_ilMembers=out;_ilMembersAt=Date.now();_ilMembersWs=wid;}
    return out.slice();
  });
}
function idpLinkSet(uid,pid){
  uid=String(uid||'');pid=pid==null?'':String(pid);
  if(!uid)throw new Error('계정을 확인하지 못했어요');
  if(!idpLinkCan())throw new Error('선수 연결은 임원만 할 수 있어요');
  var P=window.PSPerms;if(!P||!P.get||!P.set)throw new Error('권한 모듈을 불러오지 못했어요 — 새로고침해 주세요');
  var latest=P.get();if(latest==null)latest={v:1,defaultRole:'player',members:{}};
  var members=(latest&&latest.members)||{};
  if(pid){
    var holder=Object.keys(members).filter(function(u){return u!==uid&&String((members[u]||{}).playerId||'')===pid;})[0];
    if(holder)throw new Error('이 선수는 이미 다른 계정에 연결돼 있어요 — 권한 관리에서 먼저 풀어 주세요');
  }
  if(String((members[uid]||{}).playerId||'')===pid)return false;
  var out=permsEditApply(latest,latest,[{uid:uid,field:'playerId',value:pid||null,remove:!pid}]);
  if(!out)return false;
  P.set(out);
  try{ forceSync('perms'); }catch(_){}
  try{ actTrack('a_idp_link','team'); }catch(_){}
  return true;
}
function uiLeave(wa){
  var current=accountActionCurrent();
  function modal(opts){opts.current=current;return psModal(opts);}
  if(!current())return;
  modal({title:'팀 나가기', body:'<b>'+esc(wa.name)+'</b> 워크스페이스에서 나갑니다. 이 팀의 공유 데이터는 더 이상 보이지 않아요.', ok:'나가기', danger:true, onOk:function(){
    var leaving=(activeWs()===wa.id);   /* 지금 이 팀에 들어와 있으면 나간 뒤 개인 공간으로 전환 필요 */
    setStatus('팀에서 나가는 중…');
    /* 나가기 전, 이 팀에 대한 내 최근 변경을 최대한 서버로 밀어올림(멤버일 때만 쓸 수 있음) — 실패해도 진행 */
    var pre = leaving ? withTimeout(forceSync('preleave'),8000) : Promise.resolve();
    pre.then(function(){if(!current())throw dataLockError();return leaveTeam(wa.id);}).then(function(){
      if(!current())return;
      var wl=wsList().filter(function(w){return w.id!==wa.id;}); setWsList(wl);
      var personal=wl.filter(function(w){return w.kind==='personal';})[0];
      var target=(personal||wl[0]||{}).id;
      if(leaving && target){
        /* 개인(내) 워크스페이스로 전환 — 이미 나간 팀엔 저장 불가하므로 저장 스킵 */
        switchWorkspace(target, true);
      }else{
        try{ renderUI(); }catch(_){}
        setStatus('팀에서 나갔습니다');
      }
    }).catch(function(){if(current())setStatus('나가기 실패 — 네트워크 확인');});
  }});
}

var _popOpen=false,_accountLogoutHint=false,_accountFrameDismiss=null;
var _providerRefreshKey='';
/* 열려 있는 계정 메뉴를 다시 그릴 때만 같은 조회를 함께 쓴다.
   관리자 페이지에서도 서버가 권한을 별도로 확인한다. */
var _menuGrant=null;
function checkAdminMenu(button,uid,fresh){
  if(!button)return;
  button.style.display='none';
  if(!uid||!_popOpen||(getSess()||{}).uid!==uid)return;
  if(fresh){
    _menuGrant={uid:uid,allowed:Promise.resolve().then(function(){
      if((getSess()||{}).uid===uid)return rpc('ps_whoami',{});
    }).then(function(rows){
      var me=rows&&rows[0];
      return !!(me&&me.uid===uid&&me.is_admin===true);
    }).catch(function(){return false;})};
  }
  var grant=_menuGrant;
  if(!grant||grant.uid!==uid)return;
  grant.allowed.then(function(ok){
    if(ok&&grant===_menuGrant&&_popOpen&&(getSess()||{}).uid===uid)button.style.display='';
  });
}
function openAccountLogout(){
  if(externalSwitchFrozen||!document.getElementById('psAcctWrap'))return false;
  _accountLogoutHint=true;_popOpen=true;renderUI();return true;
}
window.__psOpenAccountLogout=openAccountLogout;
function consumeAccountAction(){
  try{
    if(window.top!==window)return;
    var q=new URLSearchParams(location.search);
    if(q.get('account')!=='logout')return;
    q.delete('account');
    history.replaceState(null,'',location.pathname+(q.toString()?'?'+q.toString():'')+location.hash);
    _accountLogoutHint=true;_popOpen=true;
  }catch(_){}
}
function renderUI(){
  try{
    ensureCSS();
    try{ setTimeout(ensureDisplayName,600); }catch(_){}   /* 기존 표시 이름을 조용히 복원한다 */
    var wrap=document.getElementById('psAcctWrap'); if(!wrap) return;
    wrap.style.display='';
    var s=getSess();
    if(s&&s.uid&&!s.provider&&!Array.isArray(s.providers)&&_providerRefreshKey!==String(s.uid||'')+':'+String(s.at||'')){
      _providerRefreshKey=String(s.uid||'')+':'+String(s.at||'');
      setTimeout(function(){
        var cur=getSess(),key=String(cur&&cur.uid||'')+':'+String(cur&&cur.at||'');
        if(!cur||key!==_providerRefreshKey||cur.provider||Array.isArray(cur.providers))return;
        fetch(BASE+'/auth/v1/user',{headers:hj(cur.at)}).then(function(r){return r.ok?r.json():null;}).then(function(u){
          var live=getSess(),providers=sessionUserProviders(u,'');
          if(!live||String(live.uid||'')!==String(cur.uid||'')||live.at!==cur.at||!providers.length)return;
          live=Object.assign({},live,{provider:providers[0],providers:providers});
          setSess(live);
        }).catch(function(e){syncDiagnostic('session-provider-lookup',e);});
      },0);
    }
    wrap.innerHTML='';
    /* 버튼 */
    var btn=document.createElement('button'); btn.type='button'; btn.className='acct-btn'+(s?' in':'');
    if(s){
      var wa=activeWsObj();
      var wlabel=wa?(wa.kind==='personal'?'내 작업':wa.name):(s.email||'로그인됨');
      var initial=((wlabel||'?').trim().charAt(0)||'?').toUpperCase();
      btn.innerHTML='<span class="ava">'+esc(initial)+'</span><span class="lbl">'+esc(wlabel)+'</span>';
      btn.title='워크스페이스 · 계정';
    }else{
      btn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:15px;height:15px"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/></svg><span>로그인</span>';
      btn.title='로그인 · 클라우드 동기화';
    }
    wrap.appendChild(btn);
    /* 드롭다운 */
    var pop=document.createElement('div'); pop.className='acct-pop'+(_popOpen?' on':'');
    var hd=document.createElement('div'); hd.className='ap-hd'; hd.textContent='계정'; pop.appendChild(hd);
    if(_accountLogoutHint&&s){
      var logoutHint=document.createElement('div');logoutHint.className='ap-st';logoutHint.setAttribute('role','status');
      logoutHint.textContent=dataUnlocked()
        ?'아직 로그아웃되지 않았습니다. 아래 로그아웃을 누르면 저장 상태를 확인합니다.'
        :'로그아웃을 위해 자료를 확인하고 있습니다. 준비가 끝나면 아래 버튼을 눌러 주세요.';
      pop.appendChild(logoutHint);
    }
    /* 1.850 — 팝업 안 버튼을 누르면(권한 관리·팀원·초대 등 모달이 뜨는 것들) 계정 팝업은 먼저 닫는다 — 모달 위에 팝업이 3층으로 남지 않게 */
    function closePop(){ _popOpen=false; _menuGrant=null; try{ pop.classList.remove('on'); }catch(_){} }
    function pb(label,cls,fn,parent){ var b=document.createElement('button'); b.type='button'; b.className='ap-b'+(cls?' '+cls:''); b.textContent=label; b.onclick=function(e){e.stopPropagation();closePop();fn();}; (parent||pop).appendChild(b); return b; }
    if(!s){
      var sub=document.createElement('div'); sub.className='ap-sub';
      sub.style.cssText='font-size:11px;font-weight:600;line-height:1.45;color:#767B85;margin:-2px 2px 8px;';
      sub.textContent='로그인한 뒤 내 작업이나 팀을 선택하세요. 개인 자료와 팀 자료는 각 범위에 맞게 클라우드로 동기화됩니다.';
      pop.appendChild(sub);
      pb('카카오로 계속','kakao',function(){ signIn('kakao'); });
      pb('Google로 계속','solid',function(){ signIn('google'); });
    }else{
      var dn=getDisplayName();
      var who=document.createElement('div'); who.className='ap-who'; who.textContent=dn||s.email||'로그인됨'; pop.appendChild(who);
      stEl=document.createElement('div'); stEl.className='ap-st';
      var m=meta(),pi2=pendingInfo(activeWs());
      stEl.textContent=(wa&&wa.kind==='team')
        ?'팀 자료는 권한에 따라 자동 동기화 · 개인 노트·분석은 내 계정에 저장'
        :navigator.onLine===false
        ?(pi2.count?('오프라인이에요 · 이 기기에 '+pi2.count+'건 안전하게 있어요'):'오프라인이에요 · 이 기기에 저장돼요')
        :(pi2.count?('올리는 중 · '+pi2.count+' — 눌러서 자세히')
          :(m.last?('팀과 같아요 · '+new Date(m.last).toLocaleTimeString()):'아직 맞추기 전'));
      /* 2.257 — 대기가 왜 안 빠지는지 볼 문이 없었다(전환을 영영 막는 원인): 누르면 항목·마지막 오류 + 다시 보내기 */
      if(pi2.count){ stEl.style.cursor='pointer'; stEl.onclick=function(e){ e.stopPropagation(); closePop();
        var wid0=activeWs(),uid0=outboxOwner(),sc0=outboxScope(uid0,wid0);
        outboxRead().then(function(q){
          var rows=(q||[]).filter(function(it){return it&&outboxScope(it.uid,it.wid)===sc0;});
          var body=rows.slice(0,12).map(function(it){
            var lbl=it.key==='@library'?'보관함':keyLabel(it.key);
            /* 2.445 — push 를 해 본 것과 회차가 죽어 못 올라간 것을 구분해 적는다.
               예전엔 둘 다 'kv_meta:sync_network ×5' 로 보여 항목 탓처럼 읽혔다. */
            var er=[it.lastStage,it.lastError].filter(Boolean).join(':')
              ||(it.roundError?('서버에 닿지 못함 · '+[it.roundStage,it.roundError].filter(Boolean).join(':'))
                :((+it.attempts)?'오류 기록 없음':'아직 시도 전'));
            var cnt=(+it.attempts)?(' ×'+it.attempts):((+it.roundFails)?(' · 회차 '+it.roundFails+'회'):'');
            return '<div style="display:flex;gap:8px;justify-content:space-between;padding:5px 0;border-bottom:1px solid rgba(128,128,128,.15);font-size:12px"><b>'+String(lbl).replace(/[<>&]/g,'')+'</b><span style="color:#a05b57">'+String(er).replace(/[<>&]/g,'')+cnt+'</span></div>';
          }).join('')||'<div style="font-size:12px">대기 항목이 없습니다</div>';
          /* 2.445 — 설명문이 원인을 보고 갈린다. 전부 '서버에 닿지 못함'이면 **항목 문제가 아니다** —
             예전 문구("오류가 반복되는 항목이…")는 고칠 항목이 있는 것처럼 읽혀 사용자를 헤매게 했다. */
          var unreach=rows.length&&rows.every(outboxUnreachableOnly);
          var note=unreach
            ?'서버에 닿지 못해 아직 올리지 못했습니다 — <b>항목 문제가 아니라 연결 문제</b>입니다. 자료는 이 기기에 그대로 있습니다.<br>인터넷 연결과 서버 상태를 확인한 뒤 다시 보내 주세요.'
            :'오류가 반복되는 항목이 워크스페이스 전환을 막습니다. [지금 다시 보내기]로 재시도해 보세요.';
          psModal({title:'클라우드 확인 대기 '+rows.length+'건',body:'<div style="max-height:300px;overflow:auto">'+body+'</div><div style="font-size:11px;color:#8a9099;margin-top:8px">'+note+'</div>',ok:'지금 다시 보내기',onOk:function(){ setStatus('다시 보내는 중…');
            forceSync('manual-drain').then(function(r){
              var pi3=pendingInfo(activeWs());
              /* 2.445 — 왜 실패했는지 말한다. 예전엔 '네트워크·오류를 확인하세요'로 뭉뚱그려
                 사용자가 무엇을 확인해야 하는지 알 수 없었다. */
              setStatus(!pi3.count?'전부 확인됐어요'
                :(r&&r.code)?('아직 '+pi3.count+'건 대기 — '+syncCodeText(r.code))
                :('아직 '+pi3.count+'건 대기 — 네트워크·오류를 확인하세요'));
              try{renderUI();}catch(_){}
            }).catch(function(e){ var ci=classifySyncError(e); setStatus('다시 보내기 실패 — '+syncCodeText(ci.code)); }); }});
        }).catch(function(e2){ chip('대기 목록을 읽지 못했어요 — '+String(e2&&e2.message||e2).slice(0,80)); });
      }; }
      pop.appendChild(stEl);
      var nameBtn=document.createElement('button'); nameBtn.type='button'; nameBtn.className='ap-b'; nameBtn.style.marginTop='6px';
      nameBtn.textContent=dn?('표시 이름: '+dn+' (변경)'):'표시 이름 설정'; nameBtn.onclick=function(e){e.stopPropagation();closePop();uiSetName();}; pop.appendChild(nameBtn);
      /* 2.256 — 로그인 방법 연결: 어느 쪽으로 로그인해도 이 계정으로 들어오게 */
      (function(){ var cap=document.createElement('div'); cap.className='ap-hd'; cap.textContent='이 계정에 로그인 방법 추가'; pop.appendChild(cap);
        var known={},providers=Array.isArray(s.providers)?s.providers.slice():(s.provider?[s.provider]:[]);
        providers.forEach(function(p){p=sessionProviderKey(p);if(p)known[p]=1;});
        var active=sessionProviderKey(s.provider)||sessionProviderKey(providers[0]);
        if(active){
          var cur=document.createElement('div');cur.className='ap-st';
          cur.textContent=sessionProviderLabel(active)+' 로그인 계정 · '+(s.email||dn||'로그인됨');
          pop.appendChild(cur);
        }
        var help=document.createElement('div');help.className='ap-st';help.textContent=active?'다른 로그인 방법을 더 연결하면 같은 팀과 자료를 이어서 사용합니다.':'추가한 로그인 방법으로 같은 팀과 자료를 이어서 사용합니다.';pop.appendChild(help);
        var mini=document.createElement('div'); mini.className='ap-mini';
        [['kakao','카카오 로그인 추가'],['google','Google 로그인 추가']].forEach(function(pv){
          var b=document.createElement('button'); b.type='button'; b.className='ap-b'+(pv[0]==='kakao'?' kakao':'');
          if(known[pv[0]]){
            b.textContent=sessionProviderLabel(pv[0])+' 로그인 연결됨';
            b.disabled=true;
          }else{
            b.textContent=pv[1];
            b.onclick=function(e){ e.stopPropagation(); closePop(); linkIdentity(pv[0]); };
          }
          mini.appendChild(b); });
        pop.appendChild(mini); })();
      div(pop);
      /* 워크스페이스 목록 */
      var lab=document.createElement('div'); lab.className='ap-hd'; lab.textContent='워크스페이스'; pop.appendChild(lab);
      var list=document.createElement('div'); list.className='ap-wslist';
      var cur=activeWs(), wl=wsList();
      wl.forEach(function(w){
        var b=document.createElement('button'); b.type='button'; b.className='ap-ws'+(w.id===cur?' on':'');
        var col=w.kind==='personal'?'#6a7078':wsColor(w.id);
        b.innerHTML='<span class="wi" style="background:'+col+'">'+esc((w.name||'?').charAt(0).toUpperCase())+'</span>'
          +'<span class="wn">'+esc(w.kind==='personal'?'내 작업':w.name)+'</span>'
          +(w.members>1?'<span class="wc">'+w.members+'명</span>':'')
          +(w.id===cur?'<span class="wk">✓</span>':'');
        b.onclick=function(e){ e.stopPropagation(); if(w.id!==cur){ closePop(); switchWorkspace(w.id); } };
        list.appendChild(b);
      });
      pop.appendChild(list);
      var mini=document.createElement('div'); mini.className='ap-mini';
      var nb=document.createElement('button'); nb.type='button'; nb.className='ap-b'; nb.textContent='＋ 팀 만들기'; nb.onclick=function(e){e.stopPropagation();closePop();uiCreateTeam();}; mini.appendChild(nb);
      var jb=document.createElement('button'); jb.type='button'; jb.className='ap-b'; jb.textContent='코드로 합류'; jb.onclick=function(e){e.stopPropagation();closePop();uiJoin();}; mini.appendChild(jb);
      pop.appendChild(mini);
      /* 팀 owner면 초대 코드 + 멤버 — 1.806: '팀 관리' 섹션 + 2열 그리드로 압축(팝업 길이 절반) */
      if(wa&&wa.kind==='team'){
        var tmh=document.createElement('div'); tmh.className='ap-hd'; tmh.textContent='팀 관리'; pop.appendChild(tmh);
        var tg=document.createElement('div'); tg.className='ap-grid'; pop.appendChild(tg);
        if(wa.role==='owner') pb('팀 이름 바꾸기','',function(){ uiRenameWs(wa); },tg);   /* 1.538 */
        if(wa.role==='owner') pb('초대 코드 만들기','',function(){ uiInvite(wa.id); },tg);
        if(wa.role==='owner') pb('권한 관리','',function(){ uiPerms(wa); },tg);
        if(wa.role==='owner') pb('변경 기록','',function(){ uiAudit(wa); },tg);
        pb('팀원 보기','',function(){ uiMembers(wa); },tg);
        pb('이 팀 나가기','',function(){ uiLeave(wa); },tg);
      }
      div(pop);
      /* 관리자에게만 관리 페이지 링크(실제 데이터 접근은 서버 RPC가 재검증) */
      var adminButton=pb('🛠 관리자 페이지','',function(){ try{ window.open('/admin.html','_blank'); }catch(_){ location.href='/admin.html'; } });
      var logoutButton=pb('로그아웃','',function(){
        if(_accountLogoutHint&&!dataUnlocked()){_popOpen=true;renderUI();return;}
        _popOpen=false;signOut();
      });
      if(_accountLogoutHint&&!dataUnlocked())logoutButton.disabled=true;
      /* 계정 삭제는 로그아웃 아래 작은 링크로 */
      var er=pb('내 계정·데이터 삭제…','',function(){var b=document.getElementById('bkErase');if(b)b.click();});
      er.style.cssText='border:0;background:transparent;font-size:11px;font-weight:600;color:#a84440;opacity:.8;padding:4px 0 0;';
    }
    wrap.appendChild(pop);
    if(!_popOpen||!s||(_menuGrant&&_menuGrant.uid!==s.uid))_menuGrant=null;
    checkAdminMenu(adminButton,s&&s.uid,false);
    btn.onclick=function(e){ e.stopPropagation(); _popOpen=!_popOpen; pop.classList.toggle('on',_popOpen);
      if(!_popOpen)_menuGrant=null;
      if(_popOpen){
        checkAdminMenu(adminButton,s&&s.uid,true);
        if(_accountFrameDismiss)_accountFrameDismiss(); try{ if(window.__psCloseAppSettings)window.__psCloseAppSettings(); }catch(_){} try{ if(window.__psCloseBoardSettings)window.__psCloseBoardSettings(); }catch(_){} } };
    window.__psCloseAcctPop=closePop;
    if(window.PSPopoverDismiss){if(!_accountFrameDismiss)_accountFrameDismiss=PSPopoverDismiss.watch(document,function(){if(window.__psCloseAcctPop)window.__psCloseAcctPop();});_accountFrameDismiss();}
    if(!wrap.__docClose){ wrap.__docClose=1; document.addEventListener('click',function(e){ if(_popOpen&&!wrap.contains(e.target)){ _popOpen=false; _menuGrant=null; var p=wrap.querySelector('.acct-pop'); if(p)p.classList.remove('on'); } }); }
  }catch(_){}
}

/* ── 부팅 ── */
function boot(){
  consumeHash();
  consumeAccountAction();
  consumeInviteLink();   /* 3.052 — 선수별 초대 링크 */
  try{ window.addEventListener('ps-auth-state',function(e){ if(e&&e.detail&&e.detail.unlocked)inviteResume(); }); setTimeout(inviteResume,1500); }catch(_){}   /* 로그인을 마치면 «초대 링크로 합류» */
  try{ if(COPIES_OFF){ var _pc=purgeCopies(); if(_pc)syncDiagnostic('copies-purged',new Error('기기 사본 '+_pc+'개 정리')); } }catch(_){}   /* 2.674 — 쌓여 있던 구조선·충돌 사본 한 번에 정리 */
  /* 2.675 — 닫을 때 팀 자료 지우기 · 지운 뒤 첫 부팅은 서버를 기다린다 */
  try{ window.addEventListener('pagehide',function(e){ if(e&&e.persisted)return; try{ var _n=wipeTeamCacheSoft(); if(_n)syncDiagnostic('cache-wiped',new Error('닫으며 팀 자료 '+_n+'키 지움')); }catch(_){} }); }catch(_){}
  try{ cacheWaitStart(); }catch(_){}
  try{ sessionStorage.removeItem(SELF_RELOAD); }catch(_){}   /* 2.676 — 우리 리로드 표시는 새 부팅에서 지운다 */
  setDataReady(false);
  renderUI();
  /* storage 이벤트 등록 전부터 존재한 다른 탭의 전환도 동기적으로 감지한다.
     아래 리스너는 같은 task 안에서 계속 등록되므로 guard clear는 놓치지 않는다. */
  var bootExternalSwitch=freezeForPendingExternalSwitch();
  var s=getSess();
  /* 실패해도 조용히 상태만 표시 — catch가 없으면 unhandled rejection이 '처리되지 않은 작업 오류'로 노출됨 */
  if(s&&!bootExternalSwitch){ loadWorkspaces().then(function(){
             if(!dataUnlocked())throw dataLockError();
             /* 소유자가 확인된 뒤에만 IndexedDB 대기함을 읽는다. */
             return outboxTxn(function(q){return q;}).catch(function(e){syncDiagnostic('outbox-boot-read',e);});
           }).then(function(){ return syncNow('boot'); }).then(function(r){cacheWaitEnd(false);return r;})
           .catch(function(e){ syncErr=true; setStatus('워크스페이스 불러오기 실패 — 네트워크 확인'); try{renderUI();}catch(_){} try{console.warn('[PSSync]',e);}catch(_){} try{ cacheWaitEnd(false); }catch(_){}
             /* 2.254 — 실패가 침묵하면 '카카오 로그인이 안 돼요'로 보인다: 원인 기록 → 잠금 오버레이가 보여 줌 + 1회 자동 재시도 */
             try{ if(!(e&&e.psDataLocked&&dataUnlocked()))localStorage.setItem('ps_last_unlock_err',String(e&&e.message||e).slice(0,200)); }catch(_){}
             try{ var _o=document.getElementById('psDataLock'); if(_o)_o.remove(); renderDataLock(dataUnlocked()); }catch(_){}
             setTimeout(function(){ if(dataUnlocked()||!getSess())return;
               loadWorkspaces().then(function(){ return syncNow('boot-retry'); }).catch(function(e2){ try{ localStorage.setItem('ps_last_unlock_err',String(e2&&e2.message||e2).slice(0,200)); }catch(_){} try{ var _o2=document.getElementById('psDataLock'); if(_o2)_o2.remove(); renderDataLock(dataUnlocked()); }catch(_){} }); },5000); }); }
  else { try{ sessionStorage.removeItem(RLKEY); }catch(_){} }
  /* 1.611 — 보고 있을 때는 자주, 아닐 때는 드물게.
     전에는 늘 3분이라 팀원이 올린 걸 최대 3분 뒤에야 봤다. 화면을 보고 있는 동안에는
     45초마다 맞추고, 탭이 숨겨져 있으면 3분 그대로 둔다(배터리·요청 수).
     숨은 동안 쌓인 것은 어차피 돌아오는 순간 visibilitychange('show')가 즉시 당겨온다. */
  /* 2.918 — 틱은 그대로 두고, 틱마다 «지금 회차가 필요한가»를 본다(syncIntervalGap). 최근에 다른 이유로 돈 회차가 있으면 건너뛴다. */
  syncWatchFrames();
  setInterval(function(){
    if(!dataUnlocked()||navigator.onLine===false) return;
    if(document.visibilityState!=='visible') return;
    syncWatchFrames();
    if(syncIntervalDue(false)) syncNow('interval');
  },45000);
  setInterval(function(){
    if(!dataUnlocked()||navigator.onLine===false) return;
    if(document.visibilityState==='visible') return;
    if(syncIntervalDue(true)) syncNow('interval-bg');
  },180000);
  /* 1.592 — 자동 스냅샷. 로그인과 무관하게(로컬만 쓰는 사람도 사고는 난다) 하루 한 번.
     앱을 여는 순간 몰아치면 첫 화면이 느려지므로 8초 뒤에 조용히 뜬다. */
  setTimeout(function(){ try{ if(dataUnlocked())Promise.resolve(autoSnapshot()).catch(function(e){syncDiagnostic('auto-snapshot',e);}); }catch(_){} }, 8000);   /* 2.916 — 폰이 이 몇 MB 쓰기 중에 숨으면 IDB 가 끊겨 처리 안 된 거부(app_error)가 됐다 */
  /* 1.593 — psCount 의 잣대가 바뀌었다(중첩 포함). m.n 에 기억된 '전 회차 개수'는 옛 잣대로 적힌 값이라
     그대로 두면 예: 옛 9(칸 수) → 새 3(배열 합) 을 급감으로 오해해 **가짜 보류**가 뜬다.
     한 번만 비워서 다음 회차에 새 잣대로 다시 기억하게 한다. 값 자체는 건드리지 않는다. */
  try{
    if(localStorage.getItem('ps_count_scale')!=='v3'){   /* 2.624 — grpWeeks 제외 잣대로 한 번 더 비운다 */
      var _m=meta(); _m.n={}; setMeta(_m);
      localStorage.setItem('ps_count_scale','v3');
    }
  }catch(_){}
  document.addEventListener('visibilitychange',function(){
    if(!dataUnlocked()) return;
    if(document.visibilityState==='hidden') syncNow('hide');           /* 나가기 전 밀어올리기 */
    else if(document.visibilityState==='visible') syncNow('show');     /* 폰에서 앱 다시 열 때 즉시 당겨오기 */
  });
  /* 오프라인/온라인 전환을 배지에 즉시 반영 (팝업을 열지 않아도 보이게) */
  window.addEventListener('online',function(){ syncErr=false; clearSyncRetry(); try{renderUI();}catch(_){} eventTrack('network_restored',{status:'ok',feature:'sync'});flushEvents(); if(dataUnlocked())syncNow('online');else if(getSess())loadWorkspaces().then(function(){return syncNow('online-unlock');}).catch(function(){}); });
  window.addEventListener('offline',function(){
    var pi=pendingInfo(activeWs());setStatus(pi.count?('오프라인이에요 · 이 기기에 '+pi.count+'건 안전하게 있어요'):'오프라인이에요 · 이 기기에 저장돼요');
    try{renderUI();}catch(_){}
    /* 오프라인 전환은 제품의 정상 환경 신호이므로 빨간 오류가 아닌 연결 정보로 기록한다. */
    eventTrack('network_offline',{feature:'sync',status:'ok'});
  });
  /* 편집 즉시 반영: 데이터 쓰기는 전부 탭 iframe에서 일어나므로 셸은 storage 이벤트로 감지(자기 쓰기는 미발화 → 루프 없음) */
  var edT=null,edSeq=0;
  window.addEventListener('storage',function(e){
    if(!e||!e.key) return;
    try{syncValueEdited(e.key);}catch(_){}
    if(e.key===WS_SWITCH_GUARD){
      if(e.newValue)freezeForExternalSwitch(String(e.newValue));
      else reloadAfterExternalSwitch();
      return;
    }
    if(e.key===WSKEY&&tabReadyWid&&String(e.newValue||'')!==String(tabReadyWid)){
      var sharedGuard=workspaceSwitchGuardRaw();
      freezeForExternalSwitch(sharedGuard||JSON.stringify({token:'external-workspace',from:tabReadyWid,to:String(e.newValue||'')}));
      if(!sharedGuard)reloadAfterExternalSwitch();
      return;
    }
    if(e.key===OWNERKEY&&tabReadyUid&&tabReadyWid){
      var changedOwner=cacheOwner();
      if(!changedOwner||String(changedOwner.uid)!==String(tabReadyUid)||String(changedOwner.wid)!==String(tabReadyWid)){
        var ownerGuardRaw=workspaceSwitchGuardRaw();
        freezeForExternalSwitch(ownerGuardRaw||JSON.stringify({token:'external-owner',from:tabReadyWid,to:changedOwner&&changedOwner.wid||''}));
        if(!ownerGuardRaw)reloadAfterExternalSwitch();
      }
      return;
    }
    if(e.key===SKEY){
      if(sessionStorageOwnerChanged(e)){
        signOutEpoch++;
        freezeForExternalSwitch(JSON.stringify({token:'external-session',from:tabReadyWid,to:''}));reloadAfterExternalSwitch();return;
      }
      var changedSession=getSess();
      if(tabReadyUid&&String(changedSession&&changedSession.uid||'')!==String(tabReadyUid)){
        freezeForExternalSwitch(JSON.stringify({token:'external-session',from:tabReadyWid,to:''}));reloadAfterExternalSwitch();return;
      }
      if(!getSess()){setDataReady(false);renderUI();}
      else if(!dataUnlocked()){setDataReady(false);loadWorkspaces().then(function(){return syncNow('auth-storage');}).catch(function(err){syncDiagnostic('auth-storage',err);});}
      return;
    }
    /* 보관함 본문은 IDB에 있어 storage 이벤트가 안 뜬다 → board가 남기는 'cs_lib_rev' 신호로 감지.
       IDP(cs_idp_v1_*)는 iframe이 localStorage에 직접 쓰므로 접두사로 감지. */
    if(KEYS.indexOf(e.key)<0&&e.key!==LIBKEY&&e.key!==TOMBKEY&&e.key!=='cs_lib_rev'
      &&e.key.indexOf('cs_idp_v1_')!==0&&e.key.indexOf('cs_idp_pub_v1_')!==0) return;
    try{
      var en=e.key==='cs_lib_rev'||e.key===LIBKEY?'library_saved'
        :e.key.indexOf('cs_idp_pub_v1_')===0?'idp_feedback_saved'
        :e.key.indexOf('cs_idp_v1_')===0?'idp_saved'
        :e.key==='cs_psched_v1'?'schedule_saved'
        :(e.key==='cs_notes_v1'||e.key==='cs_note_papers_v1')?'note_saved':'content_saved';
      eventTrack(en,{feature:en.replace('_saved','')});
    }catch(_){}
    var seq=++edSeq,key=e.key,newValue=e.newValue;
    var eventSession=getSess(),eventUid=String(eventSession&&eventSession.uid||''),eventWid=String(activeWs()||''),eventGen=switchGen;
    var eventTabUid=String(tabReadyUid||''),eventTabWid=String(tabReadyWid||''),eventOwnerSeal='',eventSwitchSeal=workspaceSwitchGuardRaw();
    try{eventOwnerSeal=String(localStorage.getItem(OWNERKEY)||'');}catch(_){}
    var eventQwid=(PERSONAL[key]&&isTeamWs())?String(personalWid()||''):eventWid;
    /* 2.340 — 비우는 중에 도착한 **팀 콘텐츠** 저장 신호는 버린다(이전 팀 값의 부활 = 새 팀 오염).
       개인 키(내 IDP 등)는 나를 따라다니므로 그대로 통과시킨다. 이 창은 1~2초이고 끝은 리로드라,
       버려도 서버에서 다시 받는다 — 반대로 쓰면 되돌릴 수 없다. */
    if(switchWiping&&!PERSONAL[key]){ try{syncDiagnostic('switch-wipe-mirror-drop',new Error(String(key)));}catch(_){} }
    /* iframe의 localStorage 신호를 받으면 IDB 정본에 먼저 같은 raw를 확정한 뒤
       outbox를 표시한다. 예전에는 이 순서가 반대라 옛 IDB 해시가 대기함에 들어갔다. */
    function eventFence(){
      var nowSession=getSess(),nowValue=null,drop='',ownerSeal='';
      try{ownerSeal=String(localStorage.getItem(OWNERKEY)||'');}catch(_){drop='owner-read';}
      try{nowValue=localStorage.getItem(key);}catch(_){drop='local-read';}
      if(!drop&&externalSwitchFrozen)drop='external-switch-frozen';
      if(!drop&&(!dataUnlocked()||switchWiping))drop='locked-or-wiping';
      if(!drop&&(eventTabUid!==eventUid||eventTabWid!==eventWid))drop='tab-workspace-stale';
      if(!drop&&String(nowSession&&nowSession.uid||'')!==eventUid)drop='uid-changed';
      if(!drop&&String(activeWs()||'')!==eventWid)drop='workspace-changed';
      if(!drop&&switchGen!==eventGen)drop='generation-changed';
      if(!drop&&ownerSeal!==eventOwnerSeal)drop='owner-generation-changed';
      if(!drop&&workspaceSwitchGuardRaw()!==eventSwitchSeal)drop='switch-seal-changed';
      if(!drop&&eventSwitchSeal){
        var sg=workspaceSwitchGuardRead();
        if(!sg||String(sg.token||'')!==String(localSwitchToken||''))drop='foreign-switch';
      }
      /* storage 이벤트는 과거 값을 들고 큐에서 기다릴 수 있다. 현재 거울이 이미 다른
         값이면 그 이벤트로 IDB를 되돌리지 않는다(복구 직후 stale overwrite 차단). */
      if(!drop&&nowValue!==newValue)drop='value-stale';
      if(drop){try{var dropped=new Error('stale storage event');dropped.psCode=drop;syncDiagnostic('edit-idb-mirror-drop',dropped);}catch(_){}return {drop:1,reason:drop};}
      return {ok:1};
    }
    function discardStaleEvent(wrote,fenced){
      /* 이 handler는 localStorage를 쓴 주체가 아니다. pre-write drop에서 oldValue로
         되돌리면 옛 탭이 새 팀 탭의 정상 저장을 역으로 지우므로 거울은 절대 만지지 않는다. */
      if(!wrote||key==='cs_lib_rev'||key===LIBKEY||key===TOMBKEY||!idbBacked(key)||!window.storage)
        return Promise.resolve({drop:1,reason:fenced&&fenced.reason||''});
      var live;try{live=localStorage.getItem(key);}catch(_){live=null;}
      /* 새 팀 거울이 이미 있으면 그것으로 exact 교체하고, 아직 stale 후보와 같아
         어느 팀 값인지 모르면 방금 쓴 원문만 지워 다음 pull이 정본을 채우게 한다. */
      var replacement=live!==newValue?live:null;
      /* post-write stale cleanup must be exact. 다른 탭이 이미 더 새 IDB 값을 썼다면
         expected(newValue)가 아니므로 replaceIfValue가 아무것도 바꾸지 않는다. */
      if(window.storage.replaceIfValue)
        return Promise.resolve(window.storage.replaceIfValue(key,newValue,replacement)).then(function(){return {drop:1};});
      if(replacement==null&&window.storage.delIfValue)
        return Promise.resolve(window.storage.delIfValue(key,newValue)).then(function(){return {drop:1};});
      throw syncIssue('sync_storage','edit_mirror_cleanup','늦은 저장을 안전하게 정리할 수 없습니다');
    }
    var eventMirror=editMirrorCommit=editMirrorCommit.catch(function(){}).then(function(){
      var fenced=eventFence();if(fenced.drop)return discardStaleEvent(false,fenced);
      if(key!=='cs_lib_rev'&&key!==LIBKEY&&key!==TOMBKEY&&idbBacked(key)&&newValue!=null&&window.storage){
        var mirror=window.psMirrorSharedAsync?window.psMirrorSharedAsync(key,newValue):window.storage.set(key,newValue);
        return Promise.resolve(mirror).then(function(){var after=eventFence();return after.drop?discardStaleEvent(true,after):{ok:1};});
      }
      var afterNoWrite=eventFence();return afterNoWrite.drop?discardStaleEvent(false,afterNoWrite):{ok:1};
    }).catch(function(err){syncDiagnostic('edit-idb-mirror',err);throw err;});
    /* 원본 꼬리는 rejection 상태로 남겨 로그아웃/전환 장벽이 실패하게 하되, 다음
       outbox 꼬리가 연결되기 전 브라우저가 unhandled rejection으로 보고하지 않게 한다. */
    eventMirror.catch(function(){});
    function eventOutboxMark(){
      var qk=(key==='cs_lib_rev'||key===LIBKEY||key===TOMBKEY)?'@library':key;
      return currentValueForKey(qk).then(function(raw){
        var fenced=eventFence();if(fenced.drop)return null;
        return eventQwid?outboxMarkForOwner(eventUid,eventQwid,qk,hash(raw),'edit'):null;
      });
    }
    /* outbox까지 같은 직렬 꼬리에 넣는다. 로그아웃·워크스페이스 전환 장벽은
       IDB만이 아니라 이 표시가 실제로 착지할 때까지 기다린다. */
    editOutboxCommit=editOutboxCommit.catch(function(err){syncDiagnostic('outbox-edit-tail-recover',err);}).then(function(){return eventMirror;}).then(function(commit){
      if(commit&&commit.drop)return null;
      var fenced=eventFence();if(fenced.drop)return null;
      try{return eventOutboxMark();}catch(err){return Promise.reject(err);}
    });
    editOutboxCommit.then(function(){
      if(seq!==edSeq)return;
      clearTimeout(edT);edT=setTimeout(function(){syncNow('edit');},1000);
    },function(err){syncDiagnostic('outbox-edit-mark',err);});
  });
  function recheckAuth(){
    if(resumeOAuthCallback())return;
    if(!getSess()){setDataReady(false);return;}
    if(!dataUnlocked())loadWorkspaces().then(function(){return syncNow('auth-recheck');}).catch(function(e){syncDiagnostic('auth-recheck',e);});
    else broadcastAuthState(true);
  }
  window.addEventListener('pageshow',recheckAuth);
  window.addEventListener('focus',recheckAuth);
  window.addEventListener('hashchange',resumeOAuthCallback);
  document.addEventListener('load',function(e){if(e&&e.target&&e.target.tagName==='IFRAME')broadcastAuthState(dataUnlocked());},true);
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot();

/* 2.733 — 경기 이력/전환 백업은 현재 문서를 통째로 과거 판으로 바꾸지 않는다.
   안정 ID(또는 양쪽에서 유일한 sourceId)로만 같은 경기를 찾고, 현재의 값은 유지한 채
   비어 있는 필드를 과거 판으로 채운다. 연결 근거가 없는 과거 경기는 판단해 버리지 않고 추가한다. */
function recoveryClone(v){try{return JSON.parse(JSON.stringify(v));}catch(_){return v;}}
function recoveryHasValue(v){
  if(v==null)return false;
  if(typeof v==='string')return !!v.trim();
  if(Array.isArray(v))return v.some(recoveryHasValue);
  if(typeof v==='object')return Object.keys(v).some(function(k){return recoveryHasValue(v[k]);});
  return true;
}
function recoverySig(v){try{return JSON.stringify(v);}catch(_){return String(v);}}
function recoveryArrayKey(v){
  if(!v||typeof v!=='object')return '';
  if(Array.isArray(v)){
    var head=v[0];return (typeof head==='string'||typeof head==='number')?'tuple:'+String(head):'';
  }
  var fields=['id','pid','sourceId','num'];
  for(var i=0;i<fields.length;i++)if(v[fields[i]]!=null&&String(v[fields[i]]))return fields[i]+':'+String(v[fields[i]]);
  return '';
}
function recoveryDeletedIds(raw){
  if(raw==null)return {};
  var list=null;try{list=JSON.parse(String(raw));}catch(_){throw new Error('삭제한 경기 기록을 읽을 수 없어 복구를 중단했습니다');}
  if(!Array.isArray(list))throw new Error('삭제한 경기 기록의 형식이 올바르지 않아 복구를 중단했습니다');
  var out={};list.forEach(function(id){if(id!=null&&String(id))out[String(id)]=1;});return out;
}
/* 일정 동기화가 경기 본문보다 먼저 도착했을 때 scout.matchBlank()로 만든 껍데기만
   과거 경기의 신원까지 되찾을 수 있다. 단순히 "내용 점수 0"으로 판정하면 새 필드나
   사용자가 0/false로 고른 값을 껍데기로 오인한다 — 생성기가 넣는 키·값만 허용하고,
   모르는 키는 실제로 빈 값일 때만 통과시키는 fail-closed 판정이다. */
function recoveryIsGeneratedShell(m){
  if(!m||typeof m!=='object'||Array.isArray(m))return false;
  var sid=String(m.sourceId||'');
  if(!/^schedx?:/.test(sid))return false;
  if(typeof m.createdAt==='number'&&isFinite(m.createdAt)&&typeof m.updatedAt==='number'&&isFinite(m.updatedAt)&&m.updatedAt>m.createdAt)return false;
  var emptyText={venue:1,homeAway:1,captainId:1,attack:1,defense:1,attackTransition:1,defenseTransition:1,
    briefing:1,scoreUs:1,scoreThem:1,resultSummary:1,reviewGood:1,reviewImprove:1,trainingAction:1,idpAction:1};
  var emptyList={squadIds:1,startingIds:1,fifaPlans:1,boardLinks:1};
  return Object.keys(m).every(function(k){
    var v=m[k];
    if(k==='id')return typeof v==='string'&&!!v;
    if(k==='sourceId')return String(v)===sid;
    if(k==='competition')return v===''||v==='팀 일정';
    if(k==='opponent'||k==='time'||k==='formation')return typeof v==='string';
    if(k==='date')return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
    if(emptyText[k])return v==null||String(v).trim()==='';
    if(emptyList[k])return v==null||(Array.isArray(v)&&v.length===0);
    if(k==='prepPublished'||k==='reviewPublished')return v==null||v===false;
    if(k==='execution')return v==null||+v===0;
    if(k==='fifaMode')return v==null||v==='simple';
    if(k==='kind')return v==null||v==='official'||v==='friendly';
    if(k==='createdAt'||k==='updatedAt')return v==null||(typeof v==='number'&&isFinite(v)&&v>=0);
    return !recoveryHasValue(v);
  });
}
function recoveryRestoreGeneratedShell(shell,hist){
  /* 현재 일정 껍데기를 바탕으로 빈 본문만 채운다. formation·kind·fifaMode 같은
     현재 메타는 유지하고, 과거 id/createdAt만 참조 재연결을 위해 명시적으로 채택한다. */
  var restored=recoveryClone(shell)||{};
  recoveryFillBlank(restored,hist||{});
  if(hist&&hist.id!=null&&String(hist.id)!=='')restored.id=recoveryClone(hist.id);
  if(hist&&hist.createdAt!=null)restored.createdAt=recoveryClone(hist.createdAt);
  /* 게시 여부는 내용 복구와 다른 접근제어 결정이다. 껍데기의 비공개 상태를 유지한다. */
  restored.prepPublished=false;
  restored.reviewPublished=false;
  return restored;
}
function recoveryFillBlank(cur,old){
  if(!recoveryHasValue(cur))return recoveryHasValue(old)?recoveryClone(old):cur;
  if(Array.isArray(cur)&&Array.isArray(old)){
    if(!cur.length)return recoveryClone(old);
    var ci={},cc={},oc={},seen={};
    cur.forEach(function(x){var id=recoveryArrayKey(x);if(id){cc[id]=(cc[id]||0)+1;ci[id]=x;}seen[recoverySig(x)]=1;});
    old.forEach(function(x){var id=recoveryArrayKey(x);if(id)oc[id]=(oc[id]||0)+1;});
    old.forEach(function(x){
      var id=recoveryArrayKey(x),sig=recoverySig(x);
      if(id&&cc[id]===1&&oc[id]===1){
        /* [phaseKey,label] 같은 튜플은 첫 값이 정체성이다. 현재 라벨은 유지하고
           비어 있는 칸만 채운다. 일반 배열 병합으로 보내면 라벨 둘이 한 튜플에 붙는다. */
        if(id.indexOf('tuple:')===0&&Array.isArray(ci[id])&&Array.isArray(x)){
          for(var j=0;j<x.length;j++){
            if(!recoveryHasValue(ci[id][j]))ci[id][j]=recoveryClone(x[j]);
            else if(ci[id][j]&&x[j]&&typeof ci[id][j]==='object'&&typeof x[j]==='object')ci[id][j]=recoveryFillBlank(ci[id][j],x[j]);
          }
        }else recoveryFillBlank(ci[id],x);
      }else if(!seen[sig]){
        /* 안정 ID가 없는 프레임·기간·목록도 버리지 않는다. 현재 배열 뒤에 과거 원소를
           별도 항목으로 남기므로 중복 가능성보다 복구 불능을 피하는 쪽을 택한다. */
        cur.push(recoveryClone(x));seen[sig]=1;
      }
    });
    return cur;
  }
  if(cur&&old&&typeof cur==='object'&&typeof old==='object'&&!Array.isArray(cur)&&!Array.isArray(old)){
    Object.keys(old).forEach(function(k){
      /* execution의 0은 UI에서 '미평가' sentinel(입력값은 1~5)이다. 과거에 실제
         평가가 있으면 복구한다. 게시 false는 접근제어 결정이므로 true로 자동 승격하지 않는다. */
      if(k==='prepPublished'||k==='reviewPublished')cur[k]=cur[k]===true;
      else if(k==='execution'&&+cur[k]===0&&+old[k]>=1&&+old[k]<=5)cur[k]=+old[k];
      else if(!Object.prototype.hasOwnProperty.call(cur,k)||!recoveryHasValue(cur[k]))cur[k]=recoveryClone(old[k]);
      else cur[k]=recoveryFillBlank(cur[k],old[k]);
    });
  }
  return cur;
}
function matchRecoveryMergeRaw(currentRaw,backupRaw,deletedRaw,stat){
  var cur=null,old=null;
  var currentMissing=currentRaw==null;
  try{cur=JSON.parse(currentMissing?'null':String(currentRaw));}
  catch(_){throw new Error('현재 경기 원문이 손상되어 복구를 중단했습니다');}
  try{old=JSON.parse(backupRaw||'null');}catch(_){throw new Error('복구할 경기 판을 읽을 수 없습니다');}
  if(!old||!Array.isArray(old.matches))throw new Error('복구할 경기 판의 형식이 올바르지 않습니다');
  if(!currentMissing&&(!cur||!Array.isArray(cur.matches)))throw new Error('현재 경기 판의 형식이 올바르지 않아 복구를 중단했습니다');
  if(currentMissing)cur={version:old.version||1,matches:[]};
  cur=recoveryClone(cur);old=recoveryClone(old);
  var deleted=recoveryDeletedIds(deletedRaw);stat=stat&&typeof stat==='object'?stat:{};stat.skippedDeleted=0;
  var curId={},oldId={},curSid={},oldSid={};
  function count(list,field,out){list.forEach(function(m){var v=m&&m[field];if(v!=null&&String(v)){v=String(v);out[v]=(out[v]||0)+1;}});}
  count(cur.matches,'id',curId);count(old.matches,'id',oldId);count(cur.matches,'sourceId',curSid);count(old.matches,'sourceId',oldSid);
  if(Object.keys(curId).some(function(id){return curId[id]>1;}))throw new Error('현재 경기 판에 같은 ID가 두 개 있어 복구를 중단했습니다');
  if(Object.keys(oldId).some(function(id){return oldId[id]>1;}))throw new Error('복구할 경기 판에 같은 ID가 두 개 있어 복구를 중단했습니다');
  old.matches.forEach(function(hist){
    if(!hist||typeof hist!=='object')return;
    var target=null,id=hist.id==null?'':String(hist.id),sid=hist.sourceId==null?'':String(hist.sourceId),byId=null,bySid=null;
    /* 명시 삭제 묘비가 복구보다 우선한다. 현재에 같은 id가 남아 있어도 빈 값을
       채우지 않고, 과거 레코드 append나 shell의 old-id 채택도 하지 않는다. */
    if(id&&deleted[id]){stat.skippedDeleted++;return;}
    if(id&&curId[id]===1&&oldId[id]===1)byId=cur.matches.find(function(m){return m&&String(m.id)===id;})||null;
    if(sid&&curSid[sid]===1&&oldSid[sid]===1)bySid=cur.matches.find(function(m){return m&&String(m.sourceId)===sid;})||null;
    /* sourceId가 유일하고 현재 쪽이 입증된 생성 껍데기면, 새 임시 id 대신 과거의
       안정 id를 채택해 담당·개인 메시지 같은 match-id 참조도 다시 이어지게 한다.
       다만 그 old id를 다른 현재 경기가 이미 쓰면 어느 경기인지 자동 판단하지 않는다. */
    if(bySid&&recoveryIsGeneratedShell(bySid)){
      /* 과거 id를 다른 현재 경기가 이미 쓴다면 exact id가 sourceId보다 강한 근거다.
         과거 레코드를 그대로 append하면 중복 id가 생겨 selector·개인 참조가 모호해지므로,
         exact-id 경기의 빈 값만 복구하고 일정 껍데기는 건드리지 않는다. */
      if(byId&&byId!==bySid){recoveryFillBlank(byId,hist);return;}
      var ix=cur.matches.indexOf(bySid);
      if(ix>=0){cur.matches[ix]=recoveryRestoreGeneratedShell(bySid,hist);return;}
    }
    /* 일반 경기의 sourceId 일치만으로는 같은 본문이라고 단정하지 않는다. 특히 id가
       달라진 과거 레코드를 여기에 흡수하면 그 id를 가리키는 담당·개인 참조가 고아가 된다.
       sourceId 병합은 위의 입증된 생성 껍데기에만 허용하고, 나머지는 exact id만 병합한다. */
    target=byId;
    if(target)recoveryFillBlank(target,hist);
    /* 알려진 필드 allow-list로 '내용 없음'을 판단하면 새 필드나 상대 보드 프레임을
       통째로 놓친다. 연결 근거가 없는 과거 경기는 빈 껍데기여도 그대로 보존한다. */
    else cur.matches.push(recoveryClone(hist));
  });
  Object.keys(old).forEach(function(k){if(k!=='matches'){
    if(!Object.prototype.hasOwnProperty.call(cur,k)||!recoveryHasValue(cur[k]))cur[k]=recoveryClone(old[k]);
    else cur[k]=recoveryFillBlank(cur[k],old[k]);
  }});
  return JSON.stringify(cur);
}

/* 경기 이력 복구는 일반 history overwrite와 다르다. 현재 서버 판을 먼저 확정하고,
   복구분을 그 판 위에 투영한 원문만 CAS로 올린 뒤 서버 되읽기까지 맞아야 성공이다. */
function historyMatchApplyExact(backupRaw,restoreWid,assertRestoreWid){
  var locked=false;
  function tombstoneState(){
    assertRestoreWid();
    var raw=null;try{raw=localStorage.getItem(MATCH_DEL_KEY);}catch(e){throw new Error('삭제한 경기 기록을 읽지 못했습니다');}
    var ids=recoveryDeletedIds(raw);
    return {raw:raw,ids:Object.keys(ids)};
  }
  function readMatchExact(){
    assertRestoreWid();
    if(!window.storage||!window.storage.get)return Promise.reject(new Error('경기 안전 저장소를 열 수 없습니다'));
    var ready=window.PSStorage&&PSStorage.sharedReady?PSStorage.sharedReady(MATCH_KEY):true;
    return Promise.resolve(ready).then(function(){assertRestoreWid();return window.storage.get(MATCH_KEY);}).then(function(rec){
      assertRestoreWid();
      var idb=rec&&rec.value!=null?rec.value:null,mirror=null;
      if(idb!=null&&typeof idb!=='string')throw new Error('현재 경기 원문 형식이 올바르지 않습니다');
      try{mirror=localStorage.getItem(MATCH_KEY);}catch(e){throw new Error('경기 화면 원문을 읽지 못했습니다');}
      if(idb!==mirror)throw new Error('경기 안전 저장소와 화면 원문이 달라 복구를 중단했습니다');
      return idb;
    });
  }
  function validateCurrentBeforePreflight(tombRaw){
    assertRestoreWid();
    var mirror=null;try{mirror=localStorage.getItem(MATCH_KEY);}catch(e){throw new Error('경기 화면 원문을 읽지 못했습니다');}
    /* storage.get은 IDB가 비면 localStorage를 IDB로 옮긴다. 손상 거울은 그 호출보다
       먼저 거부해, 복구 실패가 손상 원문을 새 저장소에까지 복제하지 않게 한다. */
    if(mirror!=null)matchRecoveryMergeRaw(mirror,backupRaw,tombRaw,{});
    if(!window.storage||!window.storage.get)return Promise.reject(new Error('경기 안전 저장소를 열 수 없습니다'));
    var ready=window.PSStorage&&PSStorage.sharedReady?PSStorage.sharedReady(MATCH_KEY):true;
    return Promise.resolve(ready).then(function(){return window.storage.get(MATCH_KEY);}).then(function(rec){
      assertRestoreWid();
      var idb=rec&&rec.value!=null?rec.value:null;
      if(idb!=null&&typeof idb!=='string')throw new Error('현재 경기 원문 형식이 올바르지 않습니다');
      if(idb!=null)matchRecoveryMergeRaw(idb,backupRaw,tombRaw,{});
      if(mirror!=null&&idb!==mirror)throw new Error('경기 안전 저장소와 화면 원문이 달라 복구를 중단했습니다');
      return idb!=null?idb:mirror;
    });
  }
  function preflight(attempt){
    assertRestoreWid();
    return Promise.resolve(syncNow('history-restore-preflight')).then(function(res){
      assertRestoreWid();
      var retryable=!!(res&&(res.serverRejected||res.scheduleDeferred||res.skip||
        (Array.isArray(res.deferred)&&res.deferred.indexOf(MATCH_KEY)>=0)));
      var stopped=!res||res.offline||res.noauth||res.nows||res.locked||res.importLocked||res.error;
      if(stopped&&!retryable)return {ok:false};
      return readMatchExact().then(function(raw){
        if(keyReady(MATCH_KEY,restoreWid))return {ok:true,raw:raw};
        if(attempt<3)return sleep(180).then(function(){return preflight(attempt+1);});
        return {ok:false};
      });
    });
  }
  function approvalState(raw){
    var txt=null;try{txt=localStorage.getItem(importApprovalKey(MATCH_KEY));}catch(_){return 'invalid';}
    if(txt==null)return 'cleared';
    try{var rec=JSON.parse(txt);return rec&&rec.h===hash(raw)?'pending':'invalid';}catch(_){return 'invalid';}
  }
  function verifyServer(raw,spec){
    var written={};written[MATCH_KEY]=raw;
    return importVerifyExact(written,restoreWid,spec).then(function(v){
      if(!v||!v.ok||!keyReady(MATCH_KEY,restoreWid))return false;
      return readMatchExact().then(function(current){return current===raw&&keyReady(MATCH_KEY,restoreWid);});
    });
  }
  function finishRecoveryRollback(baseRaw){
    assertRestoreWid();matchReadyInvalidate();
    var m=meta();m.h[MATCH_KEY]=hash(baseRaw);m.c[MATCH_KEY]=0;nSet(m,MATCH_KEY,baseRaw);
    m.r=m.r||{};delete m.r[MATCH_KEY];setMeta(m);syncBaseSet(MATCH_KEY,baseRaw);
    /* 후보를 정확히 원래 판으로 되돌린 뒤에만 일반 push 승인까지 치운다.
       다음 명시 복구는 c=0/ready=false에서 최신 서버를 먼저 다시 받는다. */
    importApprovalClear(MATCH_KEY);holdClear(MATCH_KEY);return true;
  }
  function rollbackRecoveryCandidate(state,current){
    assertRestoreWid();
    if(current!==state.raw)return Promise.resolve(false);
    if(state.baseRaw!=null){
      var writes=[],guard={stale:false};
      if(!kvWrite(MATCH_KEY,state.baseRaw,writes,current,guard))return Promise.resolve(false);
      return Promise.all(writes).then(function(){
        assertRestoreWid();if(guard.stale)return false;
        return readMatchExact().then(function(raw){return raw===state.baseRaw?finishRecoveryRollback(state.baseRaw):false;});
      });
    }
    /* 프리플라이트에서 서버 행이 없었던 경우도 후보를 남겨 두면 다음 sync가 INSERT할
       수 있다. IDB와 거울이 아직 exact 후보일 때만 둘 다 지운다. 사이 편집은 복원한다. */
    if(!window.storage||!window.storage.del||!window.storage.set)return Promise.resolve(false);
    var mirror=null;try{mirror=localStorage.getItem(MATCH_KEY);}catch(_){return Promise.resolve(false);}
    if(mirror!==current)return Promise.resolve(false);
    matchReadyInvalidate();
    return Promise.resolve(window.storage.del(MATCH_KEY)).then(function(){
      assertRestoreWid();var after=null;try{after=localStorage.getItem(MATCH_KEY);}catch(_){after='__read_error__';}
      if(after!==current){
        /* 삭제 대기 중 새 편집이 왔다면 방금 지운 IDB를 그 새 거울로 되돌리고 후보는 건드리지 않는다. */
        return after!=null&&after!=='__read_error__'?Promise.resolve(window.storage.set(MATCH_KEY,after)).then(function(){return false;}):false;
      }
      try{localStorage.removeItem(MATCH_KEY);if(localStorage.getItem(MATCH_KEY)!==null)return false;}catch(_){return false;}
      return Promise.resolve(window.storage.get(MATCH_KEY)).then(function(rec){
        var raw=rec&&rec.value!=null?rec.value:null;return raw==null?finishRecoveryRollback(null):false;
      });
    });
  }
  function syncRecovery(state){
    assertRestoreWid();tombstoneState(); /* 손상/빈 문자열 묘비면 push 전에 fail closed */
    return readMatchExact().then(function(before){
      var beforeApproval=approvalState(before);
      if(beforeApproval==='invalid')return {done:true,value:false};
      if(beforeApproval==='cleared')return verifyServer(before,state.spec).then(function(ok){return {done:true,value:ok};});
      return Promise.resolve(syncNow('history-restore')).then(function(res){return {done:false,res:res};});
    }).then(function(step){
      if(step.done)return step.value;
      assertRestoreWid();
      return readMatchExact().then(function(current){
        var a=approvalState(current);
        /* 승인 토큰은 서버가 exact raw를 확인한 경로에서만 지워진다. 지워졌다면
           마지막으로 서버를 직접 되읽어 같은 원문인지 확인한다. */
        if(a==='cleared')return verifyServer(current,state.spec);
        if(a==='invalid')return false;
        /* CAS 충돌·후순위 tombstone 변경·네트워크 미확인 모두 자동 재병합하지 않는다.
           exact 후보일 때만 프리플라이트 base로 되돌려 다음 명시 시도가 최신 서버부터
           다시 읽게 한다. 이미 다른 편집이면 rollback도 하지 않고 fail closed다. */
        return rollbackRecoveryCandidate(state,current).then(function(){return false;});
      });
    });
  }
  function land(baseRaw){
    var tomb=tombstoneState(),stat={},raw=matchRecoveryMergeRaw(baseRaw,backupRaw,tomb.raw,stat);
    var m0=meta(),spec=importSpec({section:'match-recovery',tombstoneIds:tomb.ids,
      baseMissing:baseRaw==null,baseHash:hash(baseRaw),tombstoneHash:hash(tomb.raw),tombstoneCupd:m0.c&&m0.c[MATCH_DEL_KEY]});
    if(stat.skippedDeleted)try{syncDiagnostic('hist-restore-deleted-skip',new Error(String(stat.skippedDeleted)+' matches'));}catch(_){}
    /* 합칠 것이 없어도 preflight 시점 이후 서버가 움직였을 수 있으므로 exact 되읽기는 한다. */
    if(raw===baseRaw)return verifyServer(raw,spec);
    /* 로컬 착지보다 먼저 원문 해시 승인 토큰을 둔다. 이후 어느 단계가 실패해도
       이 raw가 일반 무조건 push 경로로 빠지지 않고 최신 서버 위 CAS rebase만 탄다. */
    if(!importApprovalPut(MATCH_KEY,raw,spec))return false;
    var writes=[],guard={stale:false};
    if(!kvWrite(MATCH_KEY,raw,writes,baseRaw,guard))return false;
    return Promise.all(writes).then(function(){
      assertRestoreWid();if(guard.stale)return false;
      return readMatchExact();
    }).then(function(current){
      if(current===false||current!==raw)return false;
      return importApproveExact(MATCH_KEY,raw,spec);
    }).then(function(approved){
      if(approved!==true)return false;
      return syncRecovery({raw:raw,baseRaw:baseRaw,spec:spec});
    });
  }
  return Promise.resolve().then(function(){assertRestoreWid();return syncImportBegin(restoreWid);}).then(function(ok){
    if(!ok)return false;locked=true;
    return flushWorkspaceFrames().then(function(){
      assertRestoreWid();
      /* 손상 current/backup/묘비를 먼저 검증한다. preflight가 손상 current를
         서버에 올린 뒤에야 오류를 찾는 순서를 만들지 않는다. */
      var tomb=tombstoneState();
      return validateCurrentBeforePreflight(tomb.raw).then(function(){return preflight(0);});
    }).then(function(base){if(!base||!base.ok)return false;return land(base.raw);});
  }).then(function(ok){if(locked)syncImportEnd(restoreWid);return ok===true;},function(e){
    if(locked)syncImportEnd(restoreWid);throw e;
  });
}

var valueProof=null;
function syncValueBegin(){
  if(!valueProof&&window.PSSyncConfirmation)valueProof=PSSyncConfirmation.create({key:SCHEDULE_KEY,
    context:function(){return syncObservationContext()&&autosaveCanRead(activeWs(),SCHEDULE_KEY)?autosaveContext():null;},
    meta:meta,hash:hash,state:syncState,busy:function(){return busy;}});
  return valueProof?valueProof.begin():null;
}
function syncValueObserve(){if(valueProof)valueProof.observe.apply(null,arguments);}
function syncValueAck(){if(valueProof)valueProof.ack.apply(null,arguments);}
function syncValueFinish(){if(valueProof)valueProof.finish.apply(null,arguments);}
function syncValueEdited(k){if(valueProof)valueProof.edited(k);}
function syncConfirmedValue(k,raw){return !!(valueProof&&valueProof.confirmedValue(k,raw));}

/* Device observations are separate from sync guarantees. Only counts and fixed
   error codes leave this adapter; reports cannot alter outbox, metadata or data. */
var syncObservationClient=null,syncObservationRound=null;
function syncObservationContext(){
  try{
    var s=getSess(),wid=String(activeWs()||''),owner=cacheOwner();
    if(!s||!s.uid||!wid||!dataUnlocked()||workspaceSwitchGuardRead()||!owner||
       String(owner.uid)!==String(s.uid)||String(owner.wid)!==wid)return null;
    var seal=String(localStorage.getItem(OWNERKEY)||'');if(!seal)return null;
    return {uid:String(s.uid),wid:wid,seal:seal,epoch:signOutEpoch,
      switchSeal:workspaceSwitchGuardRaw(),switchEpoch:workspaceSwitchEpochRaw()};
  }catch(_){return null;}
}
function syncObservationCurrent(c){
  var n=syncObservationContext();return !!c&&!!n&&c.uid===n.uid&&c.wid===n.wid&&c.seal===n.seal&&
    c.epoch===n.epoch&&c.switchSeal===n.switchSeal&&c.switchEpoch===n.switchEpoch;
}
function syncObservationRoundDone(c,result){
  if(!syncObservationCurrent(c))return;
  var prev=syncObservationRound,ack=prev&&syncObservationCurrent(prev.owner)?prev.ackAt:null;
  syncObservationRound={owner:c,ackAt:result.error?ack:Date.now(),
    held:result.error?null:result.held.length,skipped:result.error?null:result.skipped.length,
    deferred:result.error?null:result.deferred.length,error:result.error||(result.personalError&&result.personalError.code)||null};
  if(syncObservationClient)syncObservationClient.poke();
}
function syncObservationSnapshot(c){
  if(!syncObservationCurrent(c))return null;
  try{
    var sum=pendingSummary,pwid=personalWid(),team=null,personal=null,oldest=null;
    function pending(w){
      if(!w||!sum||!Number.isFinite(sum.updatedAt)||sum.updatedAt<=0||!sum.by||typeof sum.by!=='object'||Array.isArray(sum.by))return null;
      var b=sum.by[outboxScope(c.uid,w)];
      if(!b)return {count:0,oldest:0};
      if(!Number.isSafeInteger(b.count)||b.count<0||!Number.isFinite(b.oldest)||b.oldest<0)return null;
      return b;
    }
    team=pending(c.wid);personal=pwid===c.wid?team:pending(pwid);
    if(team&&personal){var times=[team.oldest,personal.oldest].filter(function(t){return t>0;});if(times.length)oldest=Math.min.apply(Math,times);}
    var holds=JSON.parse(localStorage.getItem(HOLD_LIST)||'[]'),reviews=JSON.parse(localStorage.getItem(PERSONAL_REVIEW)||'[]');
    if(!Array.isArray(holds)||!Array.isArray(reviews))return null;
    var scoped=holds.filter(function(x){return x&&x.uid===c.uid&&x.wid===c.wid;});
    var unscoped=holds.some(function(x){return !x||!x.uid||!x.wid;});
    var conflicts=scoped.filter(function(x){return x.kind==='conflict';}).length+
      reviews.filter(function(x){return x&&x.uid===c.uid&&x.wid===pwid&&PERSONAL[x.k];}).length;
    var r=syncObservationRound&&syncObservationCurrent(syncObservationRound.owner)?syncObservationRound:null;
    var issue=personalIssue&&personalIssue.uid===c.uid&&personalIssue.wid===pwid?personalIssue.code:r&&r.error;
    var result={pending_team:pwid===c.wid?0:team&&team.count,pending_personal:personal&&personal.count,
      held:unscoped?null:scoped.length,
      skipped:r?r.skipped:null,deferred:r?r.deferred:null,conflicts:conflicts,
      oldest_pending_at:oldest,last_round_ack_at:r?r.ackAt:null,error_code:issue||null,
      device_class:eventDevice(),app_version:appVer(),online:navigator.onLine!==false,busy:!!busy};
    return syncObservationCurrent(c)?result:null;
  }catch(_){return null;}
}
function syncObservationSend(c,body){
  var leaving=false,controller=null,timer=null;
  function cancelOnLeave(){leaving=true;if(controller)controller.abort();}
  function cleanup(){if(timer!=null)clearTimeout(timer);if(window.removeEventListener)window.removeEventListener('pagehide',cancelOnLeave);}
  if(window.addEventListener)window.addEventListener('pagehide',cancelOnLeave);
  function requireCurrent(){if(leaving||!syncObservationCurrent(c))throw new Error('report context changed');}
  return Promise.resolve().then(function(){requireCurrent();return ensureToken();}).then(function(at){
    requireCurrent();var s=getSess();if(!at||!s||s.at!==at||String(s.uid)!==c.uid)throw new Error('report session changed');
    controller=typeof AbortController==='function'?new AbortController():null;
    timer=controller?setTimeout(function(){controller.abort();},8000):null;
    return Promise.resolve().then(function(){requireCurrent();
      return fetch(BASE+'/rest/v1/rpc/ps_sync_report_put',{method:'POST',headers:hj(at),body:JSON.stringify(body),
        signal:controller?controller.signal:undefined});
    }).then(function(r){return r.text().then(function(t){
      requireCurrent();
      if(!r.ok){var e=new Error('device report rejected'),obj=null;try{obj=JSON.parse(t);}catch(_){}
        e.status=r.status;e.code=obj&&typeof obj.code==='string'?obj.code:'';throw e;}
      return true;
    });});
  }).then(function(ok){cleanup();return ok;},function(e){cleanup();throw e;});
}
function syncObservationStart(){
  try{if(window.PSSyncObservability&&typeof window.PSSyncObservability.createClient==='function'){
    syncObservationClient=window.PSSyncObservability.createClient({context:syncObservationContext,snapshot:syncObservationSnapshot,send:syncObservationSend});
    syncObservationClient.start();
  }}catch(_){}
}

/* Report only a currently visible, ready shared screen. This observation never
   acknowledges a saved document and cannot affect the ordinary sync queue. */
function reportSharedView(body,stillVisible){
  var c=syncObservationContext(),allowed=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if(!c||!body||typeof stillVisible!=='function'||body.p_workspace_id!==c.wid||
     !allowed.test(body.p_subject_user_id||'')||body.p_subject_user_id===c.uid||body.p_view_kind!=='player_matches')return Promise.resolve(false);
  var payload={p_workspace_id:c.wid,p_subject_user_id:body.p_subject_user_id,p_view_kind:'player_matches'};
  function current(){return syncObservationCurrent(c)&&stillVisible()===true;}
  return Promise.resolve().then(function(){if(!current())throw 0;return ensureToken();}).then(function(at){
    var s=getSess();if(!at||!s||s.at!==at||String(s.uid)!==c.uid||!current())throw 0;
    var controller=typeof AbortController==='function'?new AbortController():null;
    var timer=controller?setTimeout(function(){controller.abort();},8000):null;
    return Promise.resolve().then(function(){if(!current())throw 0;
      return fetch(BASE+'/rest/v1/rpc/ps_shared_view_put',{method:'POST',headers:hj(at),body:JSON.stringify(payload),signal:controller?controller.signal:undefined});
    }).then(function(r){return r.text().then(function(){return r.ok&&current();});})
      .then(function(ok){if(timer!=null)clearTimeout(timer);return ok;},function(e){if(timer!=null)clearTimeout(timer);throw e;});
  }).catch(function(){return false;});
}

/* 2.827 — 작업 보드는 팀 문서가 아니다. 전용 개인 키만 사용하며,
   예전 팀 live/무소유 캐시는 읽거나 개인 원본으로 승격하지 않는다. */
var BOARD_LIVE_KEY='cs_private_board_v1';
function boardLiveContext(){
  try{
    var ctx=personalContext(),s=getSess(),own=cacheOwner();
    if(!ctx||!s||!own||workspaceSwitchGuardRead()||String(own.uid)!==ctx.uid||String(own.wid)!==ctx.active)return null;
    var list=wsList().filter(function(w){return w&&String(w.id)===ctx.wid&&w.kind==='personal';});
    if(list.length!==1||list[0].role!=='owner'||(list[0].owner_id&&String(list[0].owner_id)!==ctx.uid))return null;
    return ctx;
  }catch(_){return null;}
}
function boardLiveCurrent(ctx){
  var now=boardLiveContext();
  return !!ctx&&!!now&&['uid','wid','active','seal','epoch','switchSeal','switchEpoch'].every(function(k){return now[k]===ctx[k];});
}
function boardLiveRequire(ctx){
  if(!boardLiveCurrent(ctx))throw syncIssue('sync_workspace_changed','private_board_owner','개인 보드의 계정 확인이 바뀌었습니다');
}
function boardLiveRaw(raw){
  if(typeof raw!=='string'||!raw||raw.length>PERSONAL_MAXLEN)throw syncIssue('sync_storage','private_board_shape','개인 보드 원문을 확인할 수 없습니다');
  var doc;try{doc=JSON.parse(raw);}catch(_){throw syncIssue('sync_storage','private_board_shape','개인 보드 원문을 읽을 수 없습니다');}
  if(!doc||typeof doc!=='object'||Array.isArray(doc)||!doc.snap||typeof doc.snap!=='object'||Array.isArray(doc.snap)||!Array.isArray(doc.snap.players)||['board','match'].indexOf(doc.view)<0)
    throw syncIssue('sync_storage','private_board_shape','개인 보드 형식이 다릅니다');
  return raw;
}
function boardLiveVersion(c){
  if((typeof c!=='number'&&typeof c!=='string')||!Number.isSafeInteger(Number(c))||Number(c)<=0)throw syncIssue('sync_confirm_missing','private_board_version','개인 보드의 저장 판본을 확인할 수 없습니다');
  return Number(c);
}
function boardLiveRead(at,ctx){
  boardLiveRequire(ctx);
  return syncFetch('private_board_get',BASE+'/rest/v1/ps_kv?workspace_id=eq.'+encodeURIComponent(ctx.wid)+'&k=eq.'+BOARD_LIVE_KEY+'&select=workspace_id,k,v,cupd&limit=2',{headers:hj(at)}).then(function(r){
    boardLiveRequire(ctx);if(!r.ok)throw syncHttpError('private_board_get',r.status);return r.json();
  }).then(function(rows){
    boardLiveRequire(ctx);
    if(!Array.isArray(rows)||rows.length>1)throw syncIssue('sync_confirm_missing','private_board_get','개인 보드의 저장 응답을 확인할 수 없습니다');
    if(!rows.length)return {ok:true,uid:ctx.uid,wid:ctx.wid,raw:null,cupd:null};
    var r=rows[0];
    if(!r||r.workspace_id!==ctx.wid||r.k!==BOARD_LIVE_KEY)throw syncIssue('sync_confirm_missing','private_board_get','다른 공간의 보드는 불러오지 않습니다');
    return {ok:true,uid:ctx.uid,wid:ctx.wid,raw:boardLiveRaw(r.v),cupd:boardLiveVersion(r.cupd)};
  });
}
function boardLiveGet(){
  var ctx=boardLiveContext();
  if(!ctx)return Promise.reject(syncIssue('sync_workspace_changed','private_board_owner','개인 보드를 불러올 계정을 확인할 수 없습니다'));
  return ensureToken().then(function(at){boardLiveRequire(ctx);if(!at)throw syncIssue('sync_auth','private_board_auth','개인 보드 로그인을 확인할 수 없습니다');return boardLiveRead(at,ctx);});
}
function boardLiveSave(raw,options){
  var ctx=boardLiveContext(),expected;
  try{
    boardLiveRequire(ctx);boardLiveRaw(raw);
    if(!options||options.uid!==ctx.uid||options.wid!==ctx.wid||!Object.prototype.hasOwnProperty.call(options,'expected_raw')||!Object.prototype.hasOwnProperty.call(options,'expected_cupd'))throw syncIssue('sync_confirm_missing','private_board_base','개인 보드의 편집 기준을 확인할 수 없습니다');
    expected={raw:options.expected_raw,cupd:options.expected_cupd};
    if(expected.raw===null){if(expected.cupd!==null)throw syncIssue('sync_confirm_missing','private_board_base','개인 보드의 빈 저장 기준이 다릅니다');}
    else{boardLiveRaw(expected.raw);expected.cupd=boardLiveVersion(expected.cupd);}
  }catch(e){return Promise.reject(e);}
  return ensureToken().then(function(at){
    boardLiveRequire(ctx);if(!at)throw syncIssue('sync_auth','private_board_auth','개인 보드 로그인을 확인할 수 없습니다');
    return boardLiveRead(at,ctx).then(function(current){
      boardLiveRequire(ctx);
      // A lost response is retried with the original preimage, never a fresh
      // overwrite permission. Only an exact stored body is already complete.
      if(current.raw===raw)return current;
      if(current.raw!==expected.raw||current.cupd!==expected.cupd)throw syncIssue('sync_conflict','private_board_base','다른 기기에서 개인 보드가 변경되었습니다. 내 작업은 이 기기에 보관됩니다');
      var row={workspace_id:ctx.wid,k:BOARD_LIVE_KEY,v:raw,cupd:Math.max(Date.now(),(expected.cupd||0)+1)},ack=null;
      if(expected.raw===null)row._casMissing=true;else row._casCupd=expected.cupd;
      return kvPushRows(at,[row],function(rows){if(rows.length===1&&rows[0].v===raw)ack={ok:true,uid:ctx.uid,wid:ctx.wid,raw:raw,cupd:boardLiveVersion(rows[0].cupd)};},'private_board_push',function(){return boardLiveCurrent(ctx);}).then(function(){
        boardLiveRequire(ctx);if(!ack)throw syncIssue('sync_confirm_missing','private_board_push','개인 보드 저장 확인이 끝나지 않았습니다');
        return ack;
      });
    });
  });
}

/* 3.080 — 학습 기록(진도 · 카드 · 답)을 계정에 둔다(사용자 «기록도 계정에 저장되게»).
   작업 보드와 같은 길: 내 개인 공간(personalWid) 의 전용 키 하나를 직접 읽고 쓴다 — 지금 열린 공간이 팀이어도 기록은 사람을 따라간다.
   저장은 판본 확인(CAS): 읽은 판(raw · cupd)과 서버가 같을 때만 쓴다. 다르면 sync_conflict — learning.html 이 다시 읽어 합친 뒤 한 번 더 쓴다.
   ⚠ 서버 정책: 개인 공간은 주인 한 사람만 회원이라 ps_can_read_key/ps_can_write_key 가 이 키를 그대로 허락한다(새 마이그레이션 없음). */
/* 3.080 — 개인 문서 통로(학습 기록 · 개인 게임모델). 작업 보드와 같은 길: 내 개인 공간(personalWid)의 전용 키 하나를 직접 읽고 쓴다 —
   지금 열린 공간이 팀이어도 기록은 사람을 따라간다. 저장은 판본 확인(CAS): 읽은 판(raw · cupd)과 서버가 같을 때만 쓴다.
   다르면 sync_conflict — 화면이 다시 읽어 합치거나(학습) 더 새 쪽을 고른 뒤(게임모델) 한 번 더 쓴다.
   ⚠ 서버 정책: 개인 공간은 주인 한 사람만 회원이라 ps_can_read_key/ps_can_write_key 가 이 키들을 그대로 허락한다(새 마이그레이션 없음). */
function pdRequire(ctx,cfg){
  if(!boardLiveCurrent(ctx))throw syncIssue('sync_workspace_changed',cfg.label+'_owner',cfg.name+'의 계정 확인이 바뀌었습니다');
}
function pdRaw(raw,cfg){
  if(typeof raw!=='string'||!raw||raw.length>cfg.max)throw syncIssue('sync_storage',cfg.label+'_shape',cfg.name+' 원문을 확인할 수 없습니다');
  var doc;try{doc=JSON.parse(raw);}catch(_){throw syncIssue('sync_storage',cfg.label+'_shape',cfg.name+' 원문을 읽을 수 없습니다');}
  if(!doc||typeof doc!=='object'||Array.isArray(doc)||doc.v!==1||!cfg.ok(doc))throw syncIssue('sync_storage',cfg.label+'_shape',cfg.name+' 형식이 다릅니다');
  return raw;
}
function pdRead(at,ctx,cfg){
  pdRequire(ctx,cfg);
  return syncFetch(cfg.label+'_get',BASE+'/rest/v1/ps_kv?workspace_id=eq.'+encodeURIComponent(ctx.wid)+'&k=eq.'+cfg.key+'&select=workspace_id,k,v,cupd&limit=2',{headers:hj(at)}).then(function(r){
    pdRequire(ctx,cfg);if(!r.ok)throw syncHttpError(cfg.label+'_get',r.status);return r.json();
  }).then(function(rows){
    pdRequire(ctx,cfg);
    if(!Array.isArray(rows)||rows.length>1)throw syncIssue('sync_confirm_missing',cfg.label+'_get',cfg.name+'의 저장 응답을 확인할 수 없습니다');
    if(!rows.length)return {ok:true,uid:ctx.uid,wid:ctx.wid,raw:null,cupd:null};
    var r=rows[0];
    if(!r||r.workspace_id!==ctx.wid||r.k!==cfg.key)throw syncIssue('sync_confirm_missing',cfg.label+'_get','다른 공간의 '+cfg.name+'은(는) 불러오지 않습니다');
    return {ok:true,uid:ctx.uid,wid:ctx.wid,raw:pdRaw(r.v,cfg),cupd:boardLiveVersion(r.cupd)};
  });
}
function pdGet(cfg){
  var ctx=boardLiveContext();
  if(!ctx)return Promise.reject(syncIssue('sync_workspace_changed',cfg.label+'_owner',cfg.name+'을(를) 불러올 계정을 확인할 수 없습니다'));
  return ensureToken().then(function(at){pdRequire(ctx,cfg);if(!at)throw syncIssue('sync_auth',cfg.label+'_auth',cfg.name+' 로그인을 확인할 수 없습니다');return pdRead(at,ctx,cfg);});
}
function pdSave(cfg,raw,options){
  var ctx=boardLiveContext(),expected;
  try{
    pdRequire(ctx,cfg);pdRaw(raw,cfg);
    if(!options||options.uid!==ctx.uid||options.wid!==ctx.wid||!Object.prototype.hasOwnProperty.call(options,'expected_raw')||!Object.prototype.hasOwnProperty.call(options,'expected_cupd'))throw syncIssue('sync_confirm_missing',cfg.label+'_base',cfg.name+'의 저장 기준을 확인할 수 없습니다');
    expected={raw:options.expected_raw,cupd:options.expected_cupd};
    if(expected.raw===null){if(expected.cupd!==null)throw syncIssue('sync_confirm_missing',cfg.label+'_base',cfg.name+'의 빈 저장 기준이 다릅니다');}
    else{pdRaw(expected.raw,cfg);expected.cupd=boardLiveVersion(expected.cupd);}
  }catch(e){return Promise.reject(e);}
  return ensureToken().then(function(at){
    pdRequire(ctx,cfg);if(!at)throw syncIssue('sync_auth',cfg.label+'_auth',cfg.name+' 로그인을 확인할 수 없습니다');
    return pdRead(at,ctx,cfg).then(function(current){
      pdRequire(ctx,cfg);
      if(current.raw===raw)return current;
      if(current.raw!==expected.raw||current.cupd!==expected.cupd)throw syncIssue('sync_conflict',cfg.label+'_base','다른 기기에서 '+cfg.name+'이(가) 바뀌었습니다');
      var row={workspace_id:ctx.wid,k:cfg.key,v:raw,cupd:Math.max(Date.now(),(expected.cupd||0)+1)},ack=null;
      if(expected.raw===null)row._casMissing=true;else row._casCupd=expected.cupd;
      return kvPushRows(at,[row],function(rows){if(rows.length===1&&rows[0].v===raw)ack={ok:true,uid:ctx.uid,wid:ctx.wid,raw:raw,cupd:boardLiveVersion(rows[0].cupd)};},cfg.label+'_push',function(){return boardLiveCurrent(ctx);}).then(function(){
        pdRequire(ctx,cfg);if(!ack)throw syncIssue('sync_confirm_missing',cfg.label+'_push',cfg.name+' 저장 확인이 끝나지 않았습니다');
        return ack;
      });
    });
  });
}
/* 학습 기록 — learning.html(진도 · 카드 · 답) */
var LEARN_KEY='cs_learn_sync_v1', LEARN_MAXLEN=1500000;
var LEARN_CFG={key:LEARN_KEY,max:LEARN_MAXLEN,label:'learn',name:'학습 기록',ok:function(d){ return !!d.s&&typeof d.s==='object'&&!Array.isArray(d.s); }};
function learnGet(){ return pdGet(LEARN_CFG); }
function learnSave(raw,options){ return pdSave(LEARN_CFG,raw,options); }
/* 개인 게임모델 — gamemodel.html(보관함 › 게임모델 · 개인 판). 이 기기 사본은 cs_gamemodel_personal_v1 그대로, 서버엔 같은 이름의 키 하나.
   문서 = {v:1, at:마지막 편집 시각, m:게임모델}. 두 기기가 엇갈리면 at 이 더 새 쪽(빈 판은 늘 진다) — gamemodel.html gmPdPull */
var GMP_KEY='cs_gamemodel_personal_v1';
var GMP_CFG={key:GMP_KEY,max:(typeof PERSONAL_MAXLEN==='number'?PERSONAL_MAXLEN:12000000),label:'gm_personal',name:'개인 게임모델',ok:function(d){ return typeof d.at==='number'&&!!d.m&&typeof d.m==='object'&&Array.isArray(d.m.moments); }};
function gmPersonalGet(){ return pdGet(GMP_CFG); }
function gmPersonalSave(raw,options){ return pdSave(GMP_CFG,raw,options); }

/* Only this account may see the private editor. The digest keeps the raw UID
   out of the bundle. A match still requires the server's current admin grant. */
async function reelsAdmin(){
  try{
    var s=getSess(),id=s&&s.uid;
    if(!id||!dataUnlocked()||!window.crypto||!window.crypto.subtle)return false;
    var bytes=new TextEncoder().encode('ps-reels-owner/v1:'+id);
    var digest=await window.crypto.subtle.digest('SHA-256',bytes);
    var key=Array.from(new Uint8Array(digest),function(byte){return byte.toString(16).padStart(2,'0');}).join('');
    if(key!=='f125a5ed1ac15b5daf804ad54c4387eedac27aea13cc5b90eee3d701b1c17eec'||!dataUnlocked()||(getSess()||{}).uid!==id)return false;
    var result=await rpc('ps_whoami',{}),row=Array.isArray(result)?result[0]:result;
    return !!(row&&row.is_admin===true&&row.uid===id&&(getSess()||{}).uid===id&&dataUnlocked());
  }catch(_){return false;}
}
window.PSSync={reelsAdmin:reelsAdmin,availabilityRoster:ids=>PSSyncConfirmation.availabilityRoster(ids,{syncObservationContext,syncObservationCurrent,isTeamWs,ensureToken,syncFetch,BASE,hj,itemsActive,ITEMP}),isTeamWorkspace:isTeamWs,signIn:signIn,signOut:signOut,syncNow:syncNow,session:getSess,dataUnlocked:dataUnlocked,keys:KEYS,state:syncState,   /* 2.625 상태 한 줄 */
  sourceSuspension:workspaceSourceSuspension,
  confirmedValue:syncConfirmedValue,
  reportSharedView:reportSharedView,
  boardLive:{version:2,scope:'personal',owner:boardLiveContext,get:boardLiveGet,save:boardLiveSave},
  learn:{version:1,key:LEARN_KEY,owner:boardLiveContext,get:learnGet,save:learnSave},   /* 3.080 — 학습 기록(learning.html) */
  gmPersonal:{version:1,key:GMP_KEY,owner:boardLiveContext,get:gmPersonalGet,save:gmPersonalSave},   /* 3.080 — 개인 게임모델(gamemodel.html scope=personal) */
  /* 3.038 — 선수 본인의 «코치 확인» 몸 상태만(서버 ps_idp_daily_mine). 선수에게 cs_idp_daily_v1 전체는 내려가지 않는다(PLAYER_BLIND · 20261015 마이그레이션) */
  idpDailyMine:function(){ var w=activeWs(); if(!w)return Promise.resolve(null); return rpc('ps_idp_daily_mine',{wid:w}).then(function(o){ return o&&o.v===1&&o.days&&typeof o.days==='object'?o:null; }); },
  keyReady:function(k,wid){return keyReady(k,wid||activeWs());},   /* 2.733 — 화면별 서버 확인 완료 */
  rosterReady:function(wid){return rosterReady(wid||activeWs());},
  teamKeys:function(){ return KEYS.filter(function(k){ return !PERSONAL[k]; }); },   /* 3.052 — 팀 전체 내보내기(team-files.js exportAll)가 쓰는 팀 키 목록(동기화 대상 그대로) */
  idpLink:{can:idpLinkCan,members:idpLinkMembers,set:idpLinkSet,invite:function(){ var w=activeWsObj(); if(w&&w.id)uiInvite(w.id); },inviteFor:function(pid,label){ uiPlayerInvite(pid,label); }},   /* 2.945 — 명단 칩·오늘 확인 카드 */
  scheduleEdit:{set:scheduleEditSet,touch:scheduleEditTouch,active:scheduleHeld},
  ping:function(f){ usagePing(null,f); },
  act:function(f,feat){ actTrack(f,feat); },   /* 2.516 — 하루 한 줄 핑 + 횟수·시각·기기 이벤트 */
  event:eventTrack,flushEvents:flushEvents,
  pending:function(){return pendingInfo(activeWs());},
  clubBrand:function(wid){
    if(wid!==activeWs()||!isTeamWs()||!dataUnlocked())throw Error('team changed');
    return rpc('ps_club_brand',{p_wid:wid});
  },
  channels:function(t,p){
    if(!t||t.id!==activeWs()||t.uid!==libUid()||!isTeamWs()||!dataUnlocked())throw Error('team changed');
    return rpc('ps_channels',{p_wid:t.id,p:p});
  },
  diagLog:function(){ return SYNC_DIAG_LOG.slice(); },   /* 2.798 */
  keyLabel:keyLabel,   /* 3.040 — 저장 공간 줄의 «큰 항목» 이름(storage.js 에 이름이 없는 키) */
  /* 2.916 — 지난 회차 서버 목록에 그 키가 있었나. 모르면 null(같은 워크스페이스·10분 안의 목록만 믿는다) */
  serverHasKey:function(k){ var L=lastServerKeys; if(!L||L.wid!==activeWs()||Date.now()-L.at>600000)return null; return !!L.keys[String(k||'')]; },
  diag:function(){return window.PSSyncDiagnosis.collect({
    context:autosaveContext,current:function(c){return JSON.stringify(c)===JSON.stringify(autosaveContext());},
    outbox:function(){return outboxRead(true);},held:holdList,label:keyLabel,text:syncCodeText,
    info:function(){var bytes=0,largest=[];if(window.PSStorage){bytes=PSStorage.localBytes?PSStorage.localBytes():0;largest=PSStorage.largestLocal?PSStorage.largestLocal(3):[];}
      return {canInspect:!!histRosterContext(),recent:SYNC_DIAG_LOG.slice(-12),ws:(activeWsObj()||{}).name||'',online:navigator.onLine!==false,session:!!getSess(),lastPull:+localStorage.getItem('ps_last_pull_at')||0,localBytes:bytes,largest:largest.map(function(r){return {key:r.key,label:keyLabel(r.key),bytes:r.bytes};})};}
  });},
  inspectRosterCopies:function(){return window.PSSyncDiagnosis.inspect({
    context:histRosterContext,current:histRosterCurrent,mirror:function(){return localStorage.getItem('scout_tool_v1');},
    stored:function(){return storage.get('scout_tool_v1');},
    server:function(ctx){return ensureToken().then(function(at){if(!histRosterCurrent(ctx))throw new Error('팀 자료 접근 권한이 바뀌었습니다');if(!at)throw new Error('로그인 확인이 필요합니다');
      return syncFetch('diagnosis_roster',BASE+'/rest/v1/ps_kv?workspace_id=eq.'+ctx.wid+'&k=eq.scout_tool_v1&select=k,v,cupd',{headers:hj(at)}).then(function(r){if(!r.ok)throw syncHttpError('diagnosis_roster',r.status);return r.json();});});}
  });},
  /* ══ 2.465 · 팀 기록(판 역사) — 사용자 "로그를 남겨서 그쪽으로 가거나 되돌리거나" ═══════
     재료는 서버에 이미 있었다: ps_kv_history(90일, supabase-sync-safety.sql) +
     updated_by(supabase-updated-by.sql). 읽는 통로만 일정 한 키(ps_sched_history)라
     supabase-history-log.sql 이 전 키 통로(ps_kv_history_list/get, 운영진 전용)를 연다.
     행의 의미: "changed_at 에 changed_by 가 k 를 고쳤고, v 는 그 직전 판". */
  history:function(key,limit){
    var wid=activeWs(),wsName=(activeWsObj()||{}).name||'';
    function assertHistoryWid(){
      if(!wid||String(activeWs()||'')!==String(wid)||!dataUnlocked()){
        var e=new Error('팀 기록을 확인하는 동안 워크스페이스가 바뀌었습니다');e.psWorkspaceChanged=true;throw e;
      }
    }
    if(!getSess()) return Promise.resolve({installed:false,reason:'login'});
    if(!isTeamWs()||!wid) return Promise.resolve({installed:false,reason:'team-only'});
    return namesRefresh(wid).catch(function(){}).then(function(){
      assertHistoryWid();
      return rpc('ps_kv_history_list',{p_wid:wid,p_key:key||null,p_limit:limit||60});
    }).then(function(rows){
      assertHistoryWid();
      return {installed:true,wid:wid,ws:wsName,rows:rows||[],names:nameMap()};
    }).catch(function(e){
      var t=String(e&&e.message||'');
      if(t.indexOf(' 404 ')>=0||t.indexOf('PGRST202')>=0||t.indexOf('does not exist')>=0||t.indexOf('42883')>=0)
        return {installed:false,reason:'sql'};
      if(t.indexOf('executives only')>=0) return {installed:true,denied:true,rows:[],names:{}};
      throw e;
    });
  },
  historyGet:function(id,expectedWid){
    var wid=String(expectedWid||activeWs()||'');
    function assertHistoryWid(){
      if(!wid||String(activeWs()||'')!==wid||!dataUnlocked()){
        var e=new Error('팀 기록을 불러오는 동안 워크스페이스가 바뀌었습니다');e.psWorkspaceChanged=true;throw e;
      }
    }
    return Promise.resolve().then(function(){assertHistoryWid();
      return rpc('ps_kv_history_get',{p_wid:wid,p_id:id});
    }).then(function(rows){assertHistoryWid();return (rows&&rows[0])||null;});
  },
  /* 그 판을 현재 판으로. rescueRestore(1.647)와 같은 길 — 메타 해시를 지워 '내가 방금
     고친 것'으로 만들고(다음 회차에 서버로 올라감), kvWrite 로 두 저장소에 쓰고,
     앱이 실제로 읽는 자리에서 되읽어 검증한다. rescueRestore 는 구조선 파일 전용이라
     건드리지 않고 같은 뼈대를 여기 둔다. */
  historyApply:function(k,v,opts){
    if(!dataUnlocked()||v==null) return Promise.resolve(false);
    var restoreWid=String(opts&&opts.expectedWid||activeWs()||'');
    if(workspaceSwitchGuardRead())return Promise.resolve(false);
    var restoreOwnerSeal='',restoreSwitchSeal=workspaceSwitchGuardRaw(),restoreSwitchEpoch=workspaceSwitchEpochRaw();
    try{restoreOwnerSeal=String(localStorage.getItem(OWNERKEY)||'');}catch(_){}
    function restoreCurrent(){
      var seal='';try{seal=String(localStorage.getItem(OWNERKEY)||'');}catch(_){return false;}
      return !workspaceSwitchGuardRead()&&String(activeWs()||'')===restoreWid&&dataUnlocked()&&seal===restoreOwnerSeal
        &&workspaceSwitchGuardRaw()===restoreSwitchSeal&&workspaceSwitchEpochRaw()===restoreSwitchEpoch;
    }
    function assertRestoreWid(){
      if(!restoreWid||!restoreCurrent()){var e=new Error('복구 중 워크스페이스가 바뀌었습니다');e.psWorkspaceChanged=true;throw e;}
      return true;
    }
    if(k===MATCH_KEY){
      return historyMatchApplyExact(String(v),restoreWid,assertRestoreWid).catch(function(e){
        syncDiagnostic('hist-restore',e);if(e&&e.psWorkspaceChanged)throw e;return false;
      });
    }
    var raw=String(v);
    /* 2.904 — 이력 원문의 그림 참조(emblemRef·thumbRef)를 되돌린 뒤 쓴다. 못 되돌리면 원문 그대로(histHydrate) */
    return histHydrate(k,raw,restoreWid).then(function(hv){
      assertRestoreWid(); raw=hv;
      return currentValueForKey(k);
    }).then(function(expected){
      assertRestoreWid();
      var writes=[],writeGuard={stale:false};
      var ok=kvWrite(k,raw,writes,expected,writeGuard,restoreCurrent);
      if(!ok)return false;
      return Promise.all(writes).then(function(){assertRestoreWid();
        if(writeGuard&&writeGuard.stale)return false;
        var verify = idbBacked(k)
          ? window.storage.get(k).then(function(r){ return r?r.value:null; })
          : Promise.resolve((function(){ try{ return localStorage.getItem(k); }catch(_){ return null; } })());
        return verify.then(function(cur){
          assertRestoreWid();
          var mirror=null;try{mirror=localStorage.getItem(k);}catch(_){}
          if(cur!==raw){ syncDiagnostic('hist-restore-verify',new Error('restore did not land: '+k)); return false; }
          /* exact 로컬 착지를 확인한 뒤에만 dirty 표를 만든다. CAS 실패가 meta만
             지워 다음 동기화에서 엉뚱한 값을 올리는 반쪽 복구를 남기지 않는다. */
          try{ var m=meta(); delete m.h[k]; setMetaExact(m); }catch(_){return false;}
          if(!(opts&&opts.deferSync))try{ syncNow('hist-restore'); }catch(_){}
          return true;
        });
      });
    }).catch(function(e){syncDiagnostic('hist-restore',e);if(e&&e.psWorkspaceChanged)throw e;return false;});
  },
  histLabel:keyLabel,
  histCount:function(v){ try{ return rescueCount(v); }catch(_){ return null; } },
  workspaces:wsList,activeWs:activeWs,activeWsObj:activeWsObj,switchWorkspace:switchWorkspace,
  createTeam:createTeam,joinTeam:joinTeam,createInvite:createInvite,membersOf:membersOf,leaveTeam:leaveTeam,loadWorkspaces:loadWorkspaces,
  displayName:getDisplayName,setDisplayName:setDisplayName,shareLibraryItem:shareLibraryItem,
  /* 1.633 — 화면이 "○○ 코치 · 2분 전"과 "이 자료는 이렇게 공유됩니다"를 그릴 때 쓴다.
     모르면 빈 문자열을 준다 — 화면은 빈 줄이면 아예 안 그리면 된다(모르면서 아는 척하지 않는다). */
  editLine:editLine,editInfo:editInfo,editStamp:editStamp,shareNote:shareNote,ago:agoText,
  rescue:{list:rescueList,open:rescueOpen,restore:rescueRestore},
  cache:{keys:teamCacheKeys,wipe:wipeTeamCacheSoft,wait:renderCacheWait,flag:cacheWipedFlag},   /* 2.675 — 진단·검증용 */
  beginImport:syncImportBegin,endImport:syncImportEnd,
  approveImport:importApproveExact,verifyImport:importVerifyExact,clearImport:function(k){importApprovalClear(k);try{localStorage.removeItem('ps_push_ok_'+k);}catch(_){}return true;},
  hold:{list:holdList,open:holdOpen,approve:holdApprove,approveExact:holdApproveExact,takeServer:holdTakeServer,count:psCount},
  undo:{list:undoList,restore:undoRestore,dismiss:undoDismiss},label:keyLabel,   /* 2.626 막지 않고 되돌리기 */
  rt:{connected:rtConnected,connect:rtConnect,last:function(){return rtLast;},hits:function(){return rtHits;}},   /* 2.628 실시간 */
  merge:{notes:mergeNoteList,revert:mergeNoteRevert,dismiss:mergeNoteDismiss},   /* 2.629 항목 단위 병합 알림 */
  bulk:{pull:bulkPull,push:bulkPush,keys:bulkKeys,guard:bulkGuard},   /* 2.352 — 팀 자료 통째로 가져오기/올리기 */
  /* 2.622 — 서버 원문(시점 복구)의 그림 참조 되돌리기 — 3.315 일정(thumbRef)은 캐시만 채우고 원문 그대로 · fetch/hash 는 schedule-thumb-ref.js 가 쓴다 */
  blob:{hydrate:function(raw){ raw=String(raw||''); return ensureToken().then(function(at){ return schedHydrate(at,activeWs(),raw,/"thumbRef"\s*:/.test(raw)); }).catch(function(){ return raw; }); },
    fetch:function(hs){ return ensureToken().then(function(at){ return blobFetchMap(at,activeWs(),hs); }).catch(function(){ return {}; }); }, hash:blobHash, strip:schedStrip, refs:schedRefs, off:function(){return blobOff;}}};
syncObservationStart();
})();
