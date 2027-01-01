/* Preserve the working board before a team switch invalidates its owner.
   Only an exact, reload-selectable local draft is a completed barrier. */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root){root.PSBoardDraft=api;root.document.addEventListener('DOMContentLoaded',function(){api.install(root);});}
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  function sameBody(a,b){
    if(a===b)return true;
    var n=a.lastIndexOf(',"_savedAt":'),m=b.lastIndexOf(',"_savedAt":');
    if(n<0||m!==n||!/^\d+}$/.test(a.slice(n+12))||!/^\d+}$/.test(b.slice(m+12)))return false;
    for(var i=0;i<n;i++)if(a.charCodeAt(i)!==b.charCodeAt(i))return false;
    return true;
  }
  function thumbState(w){return w.__psDraftThumbState||(w.__psDraftThumbState={epoch:0,held:0});}
  function thumbGuard(w,readFrames){
    var s=thumbState(w),epoch=s.epoch,frames=readFrames();
    return function(){return !s.held&&s.epoch===epoch&&frames===readFrames();};
  }
  function holdThumbs(w){
    var s=thumbState(w),released=false;s.epoch++;s.held++;
    try{if(w.__afIdle){if(w.cancelIdleCallback)w.cancelIdleCallback(w.__afIdle);else w.clearTimeout(w.__afIdle);w.__afIdle=0;}}catch(_){}
    try{if(w.__afWinRaf){w.clearTimeout(w.__afWinRaf);w.__afWinRaf=0;}}catch(_){}
    return function(){if(released)return;released=true;s.held--;if(!s.held&&typeof w.__afWindow==='function')w.setTimeout(function(){if(!s.held)w.__afWindow();},0);};
  }
  function quiescent(w,fn){return function(){
    var release=holdThumbs(w),work;try{work=fn.apply(this,arguments);}catch(e){release();throw e;}
    return Promise.resolve(work).then(function(v){release();return v;},function(e){release();throw e;});
  };}
  function restorePage(w,load,index){
    var lock=w.__capLock;w.__capLock=1;
    try{return load(index);}finally{w.__capLock=lock;}
  }
  function borrowedView(w,view){
    if(view==='board'||view==='match')return false;
    if(view==='meeting'&&w.document.body.classList.contains('meet-mode')&&typeof w.boardSchedulePreview==='function')w.boardSchedulePreview();
    return true;
  }
  function status(w,scope,next,error){try{var api=w.PSSaveState;if(api)api[next](scope,error);}catch(_){} }
  function conflict(){var e=new Error('다른 창의 개인 보드를 보존합니다');e.psCode='board_private_conflict';return e;}
  async function headReady(w,o){
    var generation=w._boardPrivateGeneration,tail;
    function current(){if(!w.boardPrivateCurrent(o)||generation!==w._boardPrivateGeneration)throw conflict();}
    do{
      current();tail=w._boardPrivateLocal;
      // Order the send after the latest local job. A failed old job is not a
      // receipt: the caller must persist/read back its exact attempt again.
      try{await tail;}catch(_){}
      current();
    }while(tail!==w._boardPrivateLocal);
  }
  function headGuard(w,o,r){
    var generation=w._boardPrivateGeneration,seq=w._boardPrivateEditSeq;
    return function(){if(!w.boardPrivateCurrent(o)||w._boardPrivateRecord!==r||generation!==w._boardPrivateGeneration||seq!==w._boardPrivateEditSeq)throw conflict();return true;};
  }
  function exactIDB(w,key,raw,current){
    return w.storage.get(key).then(function(v){current();if(!v||v.value!==raw)throw conflict();
      if(!w.PSStorage||!w.PSStorage.sharedVerified)throw new Error('기기 저장 확인 기능을 새로 불러와 주세요');
      return w.PSStorage.sharedVerified(key,raw).catch(function(){throw conflict();});
    }).then(function(){current();return true;});
  }
  function recoveredLocal(w,key,raw,current){
    current();if(w.localStorage.getItem(key)!==raw)throw conflict();
    return Promise.resolve(w.PSStorage&&w.PSStorage.localRecovered?w.PSStorage.localRecovered(key,raw,current):false).then(function(){current();if(w.localStorage.getItem(key)!==raw)throw conflict();return true;});
  }
  function keepHead(w,o,r){
    if(!w._boardPrivateKept||!w.boardPrivateSameAccount(w._boardPrivateKept,o))w._boardPrivateKept={uid:o.uid,wid:o.wid,key:w.boardPrivateKey(o)+':kept:'+w.boardPrivateToken(),local:null,idb:null,queue:Promise.resolve()};
    var branch=w._boardPrivateKept,raw=JSON.stringify(r),current=headGuard(w,o,r);
    function local(){current();if(w.localStorage.getItem(branch.key)!==branch.local)throw conflict();w.localStorage.setItem(branch.key,raw);if(w.localStorage.getItem(branch.key)!==raw)throw conflict();branch.local=raw;return true;}
    var work=branch.queue.catch(function(){}).then(async function(){
      current();if(!w.storage||!w.storage.replaceIfValue)throw new Error('복구 저장소를 확인하지 못했습니다');
      var value=await w.storage.get(branch.key);current();var prior=value&&value.value;prior=prior==null?null:prior;
      if(prior!==raw){if(prior!==branch.idb&&prior!==branch.local)throw conflict();if(!await w.storage.replaceIfValue(branch.key,prior,raw,current))throw conflict();}
      await exactIDB(w,branch.key,raw,current);branch.idb=raw;
      if(w.localStorage.getItem(branch.key)===branch.local&&branch.local!==null){current();w.localStorage.removeItem(branch.key);if(w.localStorage.getItem(branch.key)===null)branch.local=null;}
      return true;
    }).catch(function(e){current();if(e&&e.psCode==='board_private_conflict')throw e;return local();});
    branch.queue=work;return work;
  }
  async function archiveHeads(w,o,local,idb,current){
    if(local===null||idb===null||w.boardPrivateDecode(local,o).raw===w.boardPrivateDecode(idb,o).raw)return;
    var previous=w.__psBoardOriginals,owner=JSON.stringify(o);
    if(!previous||previous.owner!==owner||previous.local!==local||previous.idb!==idb)previous=w.__psBoardOriginals={owner:owner,local:local,idb:idb,keys:[w.boardPrivateKey(o)+':kept:source-'+w.boardPrivateToken(),w.boardPrivateKey(o)+':kept:source-'+w.boardPrivateToken()]};
    for(var i=0;i<2;i++){
      current();var raw=i?idb:local,key=previous.keys[i],v=await w.storage.get(key);current();var before=v&&v.value;before=before==null?null:before;
      if(before!==raw&&(before!==null||!await w.storage.replaceIfValue(key,null,raw,current)))throw conflict();
      await exactIDB(w,key,raw,current);
    }
  }
  function persistHead(w,o,r,startup){
    if(!w.boardPrivateCurrent(o))return Promise.reject(conflict());
    var key=w.boardPrivateKey(o),raw=JSON.stringify(r),mirror=w._boardPrivateHead,generation=w._boardPrivateGeneration;
    w._boardPrivateRecord=r;var guard=headGuard(w,o,r);
    function current(){guard();if(w.localStorage.getItem(key)!==mirror)throw conflict();return true;}
    function mark(next,e){guard();w.__psBoardPrivatePersistence={owner:JSON.stringify(o),generation:w._boardPrivateGeneration,seq:w._boardPrivateEditSeq,token:r.token,pending:next==='begin',failed:next==='fail'};status(w,'board-private',next,e);}
    function preserve(){return keepHead(w,o,r).then(function(){throw conflict();}).catch(function(e){try{mark('fail',e);}catch(_){}throw e;});}
    if(w.localStorage.getItem(key)!==mirror)return preserve();
    mark('begin');
    var work=w._boardPrivateLocal.catch(function(){}).then(async function(){
      current();var idb=w._boardPrivateIdbHead;
      if(!w.storage||!w.storage.get||!w.storage.replaceIfValue)throw new Error('기기 저장소를 확인하지 못했습니다');
      var value=await w.storage.get(key);current();var prior=value&&value.value;prior=prior==null?null:prior;w.boardPrivateDecode(prior,o);
      // Multiple board frames hydrate the same private key concurrently.
      // Join only an exact committed server revision, never an unsent edit.
      async function join(received){
        if(!startup||mirror!==null||r.pending||r.attempt||!r.base||!received)return false;
        var other=w.boardPrivateDecode(received,o);
        if(other.pending||other.attempt||!other.base||other.raw!==r.raw||other.base.raw!==r.raw||
           r.base.raw!==r.raw||other.base.cupd!==r.base.cupd||JSON.stringify(Object.assign({},r,{token:other.token,seq:other.seq}))!==received)return false;
        await exactIDB(w,key,received,current);current();
        r.token=other.token;r.seq=other.seq;w._boardPrivateIdbHead=received;
        w._boardPrivateDurableToken=r.token;mark('ok');return true;
      }
      if(prior!==raw){
        if(startup&&await join(prior))return true;
        if(prior!==idb)throw conflict();try{await archiveHeads(w,o,mirror,idb,current);}catch(_){throw conflict();}
        if(!await w.storage.replaceIfValue(key,prior,raw,current)){
          if(startup){var winner=await w.storage.get(key);current();if(await join(winner&&winner.value))return true;}
          throw conflict();
        }
        // A committed own CAS remains a known preimage even when a later edit
        // invalidates this job's UI/durability receipt during exact readback.
        if(w.boardPrivateCurrent(o)&&generation===w._boardPrivateGeneration&&w._boardPrivateIdbHead===prior)w._boardPrivateIdbHead=raw;
      }
      await exactIDB(w,key,raw,current);current();w._boardPrivateIdbHead=raw;
      // Only the captured, unchanged mirror may be removed after complete IDB readback.
      if(mirror!==null){w.localStorage.removeItem(key);if(w.localStorage.getItem(key)!==null)throw conflict();mirror=null;w._boardPrivateHead=null;}
      current();w._boardPrivateDurableToken=r.token;mark('ok');return true;
    }).catch(async function(e){
      guard();
      if(e&&e.psCode==='board_private_conflict'){await keepHead(w,o,r);e.psKept=true;throw e;}
      current();w.localStorage.setItem(key,raw);if(w.localStorage.getItem(key)!==raw)throw conflict();mirror=raw;w._boardPrivateHead=raw;
      await recoveredLocal(w,key,raw,current);current();w._boardPrivateDurableToken=r.token;mark('ok');return true;
    }).catch(async function(e){try{guard();if(e&&e.psCode==='board_private_conflict'&&!e.psKept)try{await keepHead(w,o,r);}catch(_){}mark('fail',e);}catch(_){}throw e;});
    w._boardPrivateLocal=work;return work;
  }
  function create(d){
    var job=null,known=null,recovery=null,tail=Promise.resolve(),cancelEpoch=0;
    /* 0976735a — 실패가 어느 자리인지 짧은 까닭(psWhy)을 단다. 운영 기록엔 «board_draft_storage» 하나만 남아(9일 455번)
       서른 곳 중 어디서 났는지 알 수 없었다. 판정 · 던지는 차례는 그대로이고 까닭 글자만 붙는다(영문 소문자 · 숫자 · - · :). */
    function error(c,why){var e=new Error('작전판 초안을 기기에 보관하지 못했습니다. 다시 시도해 주세요');e.psCode='board_draft_storage';e.psWhy=String(why||'unknown').replace(/[^a-z0-9:-]/g,'').slice(0,40)||'unknown';if(c&&c.borrowed&&c.blocked)e.psDeferred=true;return e;}
    function changed(why){var e=error(null,why);e.psConflict=true;return e;}
    /* 3.302 — 마지막으로 알린 상태. 초안을 치운 뒤(«보드 저장» 성공 · «버리기»)에도 앞선 실패 알약 «저장되지 않았습니다»가 남던 것을 걷는 데 쓴다 */
    var shown='';
    function say(next,e){shown=next;if(d.state)d.state(next,e);}
    /* 3.302 — 부팅 때 본 두 사본(작은 저장소 · IDB)이 서로 다른 초안이면 예전엔 손댈 때마다 'divergent' 로 실패했고, «보드 저장»이나 «버리기» 전까지 영영 그랬다
       (운영 기록: 아이패드 한 대가 나흘 동안 편집마다 «저장되지 않았습니다» · 새 판 적용도 그때마다 미뤄짐). 아이패드는 손댄 직후 앱을 바꾸면 수명 주기 사본(작은 저장소)만
       새로 남고 IDB 는 앞 초안인 채 탭이 정리되는 일이 흔하다. 개인 보드 머리(archiveHeads)와 같은 처방 — 두 사본을 보관 키(…:kept:unsaved-split-<지문>)에 글자 그대로
       옮겨 되읽어 확인한 뒤(둘 다 남는다) 평소 길로 이어 쓴다. 보관을 못 하면 예전처럼 막는다. 수명 주기의 동기 길(local)은 그대로다 — 비동기 보관을 기다릴 수 없다. */
    function mark(raw){var h=5381,i=0;raw=String(raw);for(;i<raw.length;i++)h=((h<<5)+h+raw.charCodeAt(i))|0;return (h>>>0).toString(36)+'-'+raw.length.toString(36);}
    /* 원문 하나를 보관 키(…:kept:unsaved-split-<지문>)에 글자 그대로 — 같은 본문은 같은 자리라 다시 시도해도 늘지 않는다. settle · adopt 가 같이 쓴다 */
    function archive(j,raw,guard,why){
      var key=(d.recoveryKey?d.recoveryKey(j.owner):j.key+':kept:')+'split-'+mark(raw);
      return Promise.resolve(d.storage.get(key)).then(function(v){
        guard();var old=v&&v.value;old=old==null?null:old;
        if(old===raw)return true;if(old!==null)throw changed(why);
        return d.storage.replaceIfValue(key,null,raw,guard).then(function(ok){if(!ok)throw changed(why);return true;});
      }).then(function(){return d.verifyIDB(key,raw);}).then(guard);
    }
    function settle(j){
      var n=known;if(!n||!divergent(j))return Promise.resolve(false);
      if(!d.storage||!d.storage.get||!d.storage.replaceIfValue||!d.verifyIDB)return Promise.reject(changed('divergent'));
      function guard(){current(j);if(known!==n||d.local.getItem(j.key)!==n.local)throw changed('divergent');return true;}
      function keep(raw){return archive(j,raw,guard,'divergent');}
      return Promise.resolve().then(function(){guard();return keep(n.local);}).then(function(){return keep(n.idb);}).then(function(){
        guard();known={owner:n.owner,local:n.local,idb:n.idb,own:true};return true;
      }).catch(function(e){throw e&&e.psCode==='board_draft_storage'?e:changed('divergent');});   /* 보관 중 저장소 오류 = 예전처럼 막는다 · 작업이 바뀐 까닭(seq …)은 그대로 */
    }
    /* 3.336 — 이 창이 본 뒤에 다른 창(또는 앞 문서)이 초안 칸을 바꿨다: 작은 저장소에 모르는 사본(local-foreign) · IDB 가 아는 값과 다름(idb-cas) ·
       칸이 비워짐(idb-gone, 다른 창의 «보드 저장» · «버리기»). 예전엔 이 창의 «아는 값»(known)이 다시 잡히지 않아 창이 살아 있는 동안
       편집마다 «저장되지 않았습니다» · 새 판 적용 · 팀 전환 장벽이 영영 막혔다(«보드 저장» 뒤에도 — 새로고침해야 풀림. 운영 기록 11/12~11/19
       idb-cas 최장 26시간 · local-foreign 13시간, 창 둘로 재현 probe/two-window-draft). 3.302 settle 과 같은 처방: 자리를 내줄 남의 사본을
       보관 키에 글자 그대로 옮겨 되읽어 확인한 뒤, 지금 저장소 값을 기준으로 다시 잡아 이어 쓴다(보는 화면 = 저장된 초안).
       보관을 못 하거나 그 사이 칸이 또 바뀌면 예전처럼 막는다 — 다음 시도가 다시 본다. 수명 주기의 동기 길(local)은 그대로(비동기 보관을 못 기다림). */
    function adopt(j,before){
      var lv=d.local.getItem(j.key),foreignLocal=!j.localOwned&&lv!==null&&lv!==j.record,foreignIdb=before!==j.record&&before!==j.idbBefore;
      if(!foreignLocal&&!foreignIdb)return Promise.resolve(false);
      var why=foreignLocal?'local-foreign':before===null?'idb-gone':'idb-cas';
      if(!d.verifyIDB)return Promise.reject(changed(why));
      /* 갈린 채 본 IDB 사본(divergent)도 함께 — settle 이 못 돈 길(작은 저장소가 이미 남의 것)에서도 아무 원문도 보관 없이 덮지 않는다 */
      var keep=[];if(foreignLocal)keep.push(lv);if(before!==null&&before!==j.record&&before!==lv&&(foreignIdb||divergent(j)))keep.push(before);
      function guard(){current(j);if(d.local.getItem(j.key)!==lv)throw changed(why);return true;}
      return keep.reduce(function(p,raw){return p.then(function(){return archive(j,raw,guard,why);});},Promise.resolve().then(guard))
        .then(function(){return d.storage.get(j.key);}).then(function(v){
          guard();var now=v&&v.value;now=now==null?null:now;if(now!==before)throw changed(why);   /* 보관하는 사이 칸이 또 바뀜 */
          if(foreignLocal){d.local.removeItem(j.key);if(d.local.getItem(j.key)!==null)throw error(null,'local-mirror');j.localBefore=null;}   /* 보관 · 확인한 사본만 걷는다 */
          j.localOwned=true;j.idbSeen=true;j.idbBefore=before;j.adopted=before;
          known={owner:j.ownerRaw,local:d.local.getItem(j.key),idb:before,own:true};
          if(d.note)d.note(why,{ls:foreignLocal?1:0,idb:before===null?0:1,kept:keep.length,kb:Math.round(keep.join('').length/1024)});
          return true;
        }).catch(function(e){throw e&&e.psCode==='board_draft_storage'?e:changed(why);});
    }
    function sameWhy(j,c){return !j?'no-job':j!==job?'superseded':j.epoch!==cancelEpoch?'cleared':!c?'no-ctx':!c.needed?'not-needed':c.seq!==j.seq?'seq':c.generation!==j.generation?'generation':'owner';}
    function blockWhy(c){return 'blocked:'+(c.why||(c.borrowed?'view':'x'));}
    function ownerWhy(c){return c.paused?'paused':'not-current';}
    function same(j){var c=d.context();return !!j&&j===job&&j.epoch===cancelEpoch&&!!c&&c.needed&&c.seq===j.seq&&c.generation===j.generation&&JSON.stringify(c.owner)===j.ownerRaw;}
    function body(j){var c=d.capture();return !!c&&sameBody(c.raw,j.raw);}
    function source(j){var raw=d.local.getItem(j.key);return raw===j.localBefore||raw===j.record;}
    function current(j,full){var c=d.context(),w=!same(j)?sameWhy(j,c):c.blocked?blockWhy(c):!c.current?ownerWhy(c):!source(j)?'local-mirror':(full&&!body(j))?'capture-changed':'';if(w)throw error(c,w);return true;}
    function recoveryFor(j){if(!recovery||recovery.owner!==j.ownerRaw)recovery={owner:j.ownerRaw,key:(d.recoveryKey?d.recoveryKey(j.owner):j.key+':kept:')+j.at+'-'+Math.random().toString(36).slice(2),local:null,idb:null};return recovery;}
    function localRecovery(j){
      var c=d.context(),branch=recoveryFor(j),w=!same(j)?sameWhy(j,c):c.blocked?blockWhy(c):!c.current?ownerWhy(c):!body(j)?'capture-changed':d.local.getItem(branch.key)!==branch.local?'recovery-mirror':'';if(w)throw error(null,w);
      d.local.setItem(branch.key,j.record);if(d.local.getItem(branch.key)!==j.record)throw error(null,'recovery-write');branch.local=j.record;return true;
    }
    function recover(j){
      function guard(){var c=d.context(),w=!same(j)?sameWhy(j,c):c.blocked?blockWhy(c):!c.current?ownerWhy(c):!body(j)?'capture-changed':'';if(w)throw error(c,w);return true;}
      var branch=recoveryFor(j);
      return Promise.resolve().then(async function(){
        guard();if(!d.storage||!d.storage.replaceIfValue||!d.verifyIDB)throw error(null,'no-idb');
        var v=await d.storage.get(branch.key);guard();var old=v&&v.value;old=old==null?null:old;
        if(old!==branch.idb&&old!==branch.local&&old!==j.record)throw error(null,'recovery-cas');
        if(old!==j.record&&!await d.storage.replaceIfValue(branch.key,old,j.record,guard))throw error(null,'recovery-cas');
        await d.verifyIDB(branch.key,j.record);guard();branch.idb=j.record;
        if(branch.local!==null&&d.local.getItem(branch.key)===branch.local){d.local.removeItem(branch.key);branch.local=null;}
        return true;
      }).catch(function(){guard();return localRecovery(j);});
    }
    function parse(raw,j){
      if(raw===j.record)return {at:j.at};
      try{var r=JSON.parse(raw);if(r&&r.v===1&&r.uid===j.owner.uid&&r.wid===j.owner.wid&&typeof r.raw==='string'&&r.at>0){JSON.parse(r.raw);return r;}}catch(_){}
      return null;
    }
    function divergent(j){
      var n=known;if(!n||n.owner!==j.ownerRaw||n.own||n.local===null||n.idb===null||n.local===n.idb)return false;
      var a=parse(n.local,j),b=parse(n.idb,j);return !a||!b||a.raw!==b.raw;
    }
    function checkWhy(j,c){return !same(j)?sameWhy(j,c):c.blocked?blockWhy(c):!source(j)?'local-mirror':!body(j)?'capture-changed':'';}
    function check(j,writing){
      var c=d.context(),w=checkWhy(j,c);if(w)return Promise.reject(error(c,w));
      return Promise.resolve(d.storage.get(j.key)).then(function(v){
        if(writing)current(j);
        var c=d.context(),w=checkWhy(j,c);if(w)throw error(c,w);
        var lv=d.local.getItem(j.key),iv=v&&v.value,a=parse(lv,j),b=parse(iv,j);
        j.checkedIDB=iv==null?null:iv;
        var selected=a&&b?(b.at>a.at?iv:lv):(a?lv:(b?iv:null));
        if(selected!==j.record)throw error(null,'not-selected');
        if(j.store==='idb'){
          if(iv!==j.record||!d.verifyIDB)throw error(null,iv!==j.record?'idb-missing':'no-idb');
          return d.verifyIDB(j.key,j.record).then(function(){if(writing)current(j);var c=d.context(),w=checkWhy(j,c);if(w)throw error(c,w);return true;});
        }
        return true;
      });
    }
    function verify(j,writing,attempt){
      function guard(){if(j.receiptSeq!==attempt)throw error(null,'receipt-superseded');}
      return Promise.resolve().then(function(){guard();return check(j,writing);}).then(function(v){guard();return v;}).catch(function(e){
        if(j.receiptSeq===attempt&&same(j))failed(j,e);throw e;
      });
    }
    function failed(j,e){j.ok=false;j.deferred=!!(e&&e.psDeferred);if(!j.deferred)j.failure=e;if(same(j))say(j.deferred?'begin':'fail',e);}
    function keepFailure(work,e){return work.catch(function(next){throw next&&next.psDeferred?e:next;});}
    function certified(j,c){
      var x=j&&j.cert;
      return !!(x&&c&&c.borrowed&&same(j)&&(c.current||c.paused&&j.ok)&&!(j.failure&&j.failure.psConflict)&&x.raw===j.raw&&x.owner===j.ownerRaw&&x.seq===j.seq&&x.generation===j.generation&&x.epoch===j.epoch&&source(j));
    }
    function suspended(j,c){return !!(j&&j.ok&&(certified(j,c)||idleHeld(j,c)));}
    function idleHeld(j,c){return !!(j&&j.idle&&c&&c.idle&&same(j)&&source(j)&&!(j.failure&&j.failure.psConflict));}   /* 3.291 */
    function sourceReceipt(j,attempt){
      function guard(){if(j.receiptSeq!==attempt)throw error(null,'receipt-superseded');if(!certified(j,d.context()))throw error(null,'view:cert-lost');return true;}
      return Promise.resolve().then(function(){guard();if(!d.storage||!d.storage.peek)throw error(null,'no-idb');return d.storage.peek(j.key);}).then(function(v){
        guard();var lv=d.local.getItem(j.key),iv=v&&v.value;iv=iv==null?null:iv;
        if(iv!==j.record&&iv!==j.cert.idb)throw changed('idb-changed');
        var a=parse(lv,j),b=parse(iv,j),selected=a&&b?(b.at>a.at?iv:lv):(a?lv:(b?iv:null));
        if(selected!==j.record)throw changed('not-selected');
        if(iv===j.record&&!d.verifyIDB)throw error(null,'no-idb');
        return Promise.resolve(iv===j.record?d.verifyIDB(j.key,j.record):true).then(function(){
          guard();if(d.local.getItem(j.key)!==lv)throw changed('local-changed');
          j.store=iv===j.record?'idb':'local';j.ok=true;j.suspended=true;j.deferred=false;j.failure=null;say('ok');return true;
        });
      }).catch(function(e){if(j.receiptSeq===attempt&&same(j))failed(j,e);throw e;});
    }
    /* 3.291 — 보관함 항목을 연 동안(c.idle: 저장됨 · 보기 전용) 작업 보드 초안은 다시 담을 수 없다(판이 그 자료를 보여 준다).
       떠나기 전에 적은 영수증(job.ok)이 저장소에 그대로 있는지만 읽어 확인한다 — sourceReceipt 와 같은 읽기, 증명서(cert) 대신
       «지금도 한가한가»를 guard 로 본다. 쓰지 않는다. 그 사이 편집(seq) · 주인 · 초안 치움은 same() 이 막는다. */
    function idleReceipt(j,attempt){
      function guard(){if(j.receiptSeq!==attempt)throw error(null,'receipt-superseded');var c=d.context();if(!same(j)||!c.idle)throw error(c,!same(j)?sameWhy(j,c):'idle:busy');return true;}
      return Promise.resolve().then(function(){guard();if(!d.storage||!d.storage.peek)throw error(null,'no-idb');return d.storage.peek(j.key);}).then(function(v){
        guard();var lv=d.local.getItem(j.key),iv=v&&v.value;iv=iv==null?null:iv;
        if(!source(j))throw changed('local-mirror');
        var a=parse(lv,j),b=parse(iv,j),selected=a&&b?(b.at>a.at?iv:lv):(a?lv:(b?iv:null));
        if(selected!==j.record)throw changed('not-selected');
        if(iv===j.record&&!d.verifyIDB)throw error(null,'no-idb');
        return Promise.resolve(iv===j.record?d.verifyIDB(j.key,j.record):true).then(function(){
          guard();if(d.local.getItem(j.key)!==lv)throw changed('local-changed');
          j.store=iv===j.record?'idb':'local';j.ok=true;j.idle=true;j.deferred=false;j.failure=null;say('ok');return true;
        });
      }).catch(function(e){if(j.receiptSeq===attempt&&same(j))failed(j,e);throw e;});
    }
    function local(j){
      current(j,true);if(divergent(j))throw changed('divergent');if(!j.localOwned)throw error(null,'local-foreign');
      if(d.local.getItem(j.key)!==j.record)d.local.setItem(j.key,j.record);
      if(d.local.getItem(j.key)!==j.record)throw error(null,'local-write');current(j,true);
      // Ownership of a complete synchronous fallback is separate from an IDB
      // or completed receipt. A later edit may safely replace this exact copy.
      var before=known&&known.owner===j.ownerRaw?known:null;
      known={owner:j.ownerRaw,local:j.record,idb:before?before.idb:(j.idbSeen?j.idbBefore:null),own:true};
      j.store='local';return true;
    }
    function persist(j){
      var work=Promise.resolve().then(function(){
        current(j);
        if(!d.storage||!d.storage.get||!d.storage.replaceIfValue)throw error(null,'no-idb');
        /* 작은 저장소가 남의 사본이면 settle 의 guard(본 값 그대로인가)가 늘 떨어진다 — 그 길은 adopt 가 둘 다 보관한다 */
        return (j.localOwned?settle(j):Promise.resolve(false)).then(function(){return d.storage.get(j.key);}).then(function(v){
          current(j);var before=v&&v.value;before=before==null?null:before;
          if(!j.idbSeen){j.idbSeen=true;j.idbBefore=known&&known.owner===j.ownerRaw?known.idb:j.localBefore;}
          if(j.localOwned&&divergent(j))throw changed('divergent');
          return adopt(j,before).then(function(){
          if(!j.localOwned)throw changed('local-foreign');
          if(before!==j.idbBefore&&before!==j.record)throw changed('idb-cas');
          var previous=parse(before,j);
          // Never overwrite a concurrent/future draft first seen after capture —
          // unless adopt() has just archived that exact draft (3.336).
          if(before!==j.record&&before!==j.adopted&&previous&&previous.at>=j.at)throw changed('idb-newer');
          if(before===j.record)return true;
          return d.storage.replaceIfValue(j.key,j.idbBefore,j.record,function(){return current(j,true);}).then(function(ok){
            if(!ok)throw changed('idb-cas');var c=d.context();
            if(j.epoch===cancelEpoch&&c&&c.current&&c.needed&&c.generation===j.generation&&JSON.stringify(c.owner)===j.ownerRaw&&(!known||known.owner===j.ownerRaw&&known.idb===j.idbBefore))known={owner:j.ownerRaw,local:known?known.local:j.localBefore,idb:j.record,own:true};
            current(j);return true;
          });
          });
        }).then(function(){j.store='idb';return check(j,true);}).then(function(){
          current(j,true);var old=d.local.getItem(j.key);
          if(old!==null){if(!j.localOwned||old!==j.localBefore&&old!==j.record)throw error(null,'local-mirror');d.local.removeItem(j.key);if(d.local.getItem(j.key)!==null)throw error(null,'local-mirror');j.localBefore=null;}
          known={owner:j.ownerRaw,local:null,idb:j.record};return true;
        });
      });
      return work.catch(function(e){
        if(e&&e.psDeferred)throw e;
        if(e&&e.psConflict)return keepFailure(recover(j).then(function(){
          // A lifecycle fallback belongs to this job, not to the conflicting
          // source. Move it to recovery before dropping only that exact copy.
          current(j,true);if(d.local.getItem(j.key)===j.record){d.local.removeItem(j.key);j.localBefore=null;}
          throw e;
        }),e);
        // Operational IDB failure may use a complete LS receipt; conflicting
        // IDB contents still fail the ordinary reload-selection check below.
        try{local(j);}catch(_){return keepFailure(recover(j).then(function(){throw e;}),e);}
        return keepFailure(check(j,true).then(function(){return d.recoverLocal?d.recoverLocal(j.key,j.record,function(){return current(j,true);}):true;}).then(function(){known={owner:j.ownerRaw,local:j.record,idb:j.checkedIDB,own:true};return true;}),e);
      }).then(function(){current(j,true);j.ok=true;j.deferred=false;j.failure=null;say('ok');return true;});
    }
    function write(options){
      var c=d.context();
      if(!c||!c.needed||c.blocked||!c.current)return Promise.resolve(false);
      if(!job||!same(job)||!body(job)){
        try{
          var cap=d.capture();if(!cap||typeof cap.raw!=='string')return Promise.reject(error(null,'capture'));
          var ownerRaw=JSON.stringify(c.owner);
          var key=d.key(c.owner),before=d.local.getItem(key),at=d.now(),old;
          [before,known&&known.owner===ownerRaw?known.idb:null].forEach(function(raw){try{old=JSON.parse(raw||'null');if(old&&old.at>=at)at=+old.at+1;}catch(_){} });
          job={owner:c.owner,ownerRaw:ownerRaw,seq:c.seq,generation:c.generation,epoch:cancelEpoch,key:key,localBefore:before,localOwned:before===null||!!(known&&known.owner===ownerRaw&&known.local===before),raw:cap.raw,at:at,
            record:JSON.stringify({v:1,uid:c.owner.uid,wid:c.owner.wid,raw:cap.raw,at:at}),ok:false,work:null,store:null,idbSeen:false};
        }catch(_){return Promise.reject(error(null,'capture'));}
      }
      var j=job,attempt=j.receiptSeq;if(!j.work)attempt=j.receiptSeq=(attempt||0)+1;
      if(j.suspended||j.idle){j.suspended=false;j.idle=false;j.ok=false;}
      if(options&&options.lifecycle&&!j.failure&&(c.view==='board'||c.view==='match'))try{
        current(j,true);j.cert={raw:j.raw,owner:j.ownerRaw,seq:j.seq,generation:j.generation,epoch:j.epoch,view:c.view,target:options.exitTarget||'lifecycle',idb:known&&known.owner===j.ownerRaw?known.idb:j.localBefore};
      }catch(_){}
      // The browser may terminate before IDB finishes. Only this last-chance
      // lifecycle path writes LS synchronously; ordinary committed edits do not.
      if(options&&options.lifecycle&&!j.ok)try{local(j);}catch(_){try{localRecovery(j);}catch(__){} }
      if(j.work)return j.work;
      if(j.ok)return verify(j,true,attempt);
      say('begin');
      var work=tail.catch(function(){}).then(function(){return persist(j);});tail=work;
      j.work=work.then(function(v){j.work=null;return v;},function(e){j.work=null;failed(j,e);throw e;});
      return j.work;
    }
    function ready(){
      var c=d.context();if(!c||!c.needed)return Promise.resolve(true);
      if(c.borrowed){
        var j=job;
        if(j&&j.failure&&j.failure.psConflict)return Promise.reject(j.failure);
        if(j&&j.cert&&same(j)&&!source(j)){var e=changed('local-mirror');failed(j,e);return Promise.reject(e);}
        if(!certified(j,c))return Promise.reject(error(c,'view:'+(!j?'no-job':!j.cert?'no-cert':!same(j)?sameWhy(j,c):!(c.current||c.paused&&j.ok)?'not-current':'cert-lost')));
        var attempt=j.receiptSeq=(j.receiptSeq||0)+1;
        return Promise.resolve(j.work).catch(function(e){if(!e.psDeferred)throw e;}).then(function(){return sourceReceipt(j,attempt);});
      }
      if(c.current&&d.prepare){d.prepare();c=d.context();}
      if(c.blocked&&c.idle){var k=job;if(k&&same(k)&&source(k)&&!(k.failure&&k.failure.psConflict)){var ia=k.receiptSeq=(k.receiptSeq||0)+1;return Promise.resolve(k.work).catch(function(e){if(!e.psDeferred)throw e;}).then(function(){return idleReceipt(k,ia);});}}   /* 3.291 */
      if(c.blocked)return Promise.reject(error(c,blockWhy(c)));
      if(c.current){var work=write(),j=job,attempt=j&&j.receiptSeq;return work.then(function(){return verify(j,true,attempt);});}
      // The guard permits read-only verification of an unchanged receipt.
      if(!job||!job.ok||!same(job))return Promise.reject(error(null,'guard:'+(!job?'no-job':!job.ok?'not-durable':sameWhy(job,c))));
      return verify(job,false,job.receiptSeq=(job.receiptSeq||0)+1);
    }
    function pending(){var c=d.context();return !!(c&&c.needed&&(c.blocked&&!suspended(job,c)||!job||!job.ok||!same(job)));}
    function observe(owner,local,idb){var c=d.context();if(c&&c.current&&JSON.stringify(owner)===JSON.stringify(c.owner)&&(!job||!job.work&&!same(job)))known={owner:JSON.stringify(owner),local:local,idb:idb};}
    function clear(owner){
      var c=d.context(),ownerRaw=JSON.stringify(owner),seq=c&&c.seq,generation=c&&c.generation;
      if(!c||!c.current||JSON.stringify(c.owner)!==ownerRaw)return Promise.resolve(false);
      var k=d.key(owner),own=job&&job.ownerRaw===ownerRaw?job.record:null,previous=known&&known.owner===ownerRaw?known:null,lv=[own,previous&&previous.local],iv=[own,previous&&previous.idb],epoch=++cancelEpoch;
      job=null;known=null;
      function guard(){var now=d.context();if(cancelEpoch!==epoch||job!==null||!now||!now.current||now.seq!==seq||now.generation!==generation||JSON.stringify(now.owner)!==ownerRaw)throw error(null,'clear');return true;}
      guard();var local=d.local.getItem(k);if(local!==null&&lv.indexOf(local)>=0)d.local.removeItem(k);
      var failedBefore=shown==='fail';
      return iv.filter(function(v,i){return v!==null&&v!==undefined&&iv.indexOf(v)===i;}).reduce(function(p,v){return p.then(function(){guard();return d.storage&&d.storage.delIfValue?d.storage.delIfValue(k,v,guard):false;});},Promise.resolve(true))
        .then(function(v){try{guard();if(failedBefore&&shown==='fail')say('ok');}catch(_){}return v;});   /* 3.302 — 치운 초안의 실패 알약을 남기지 않는다(새 작업이 시작됐으면 그 작업이 말한다) */
    }
    return {write:write,ready:ready,pending:pending,observe:observe,clear:clear,snapshot:function(){var c=d.context();return {owner:c&&JSON.stringify(c.owner),seq:c&&c.seq,generation:c&&c.generation,needed:!!(c&&c.needed),blocked:!!(c&&c.blocked),pending:pending(),localDurable:!!(job&&job.ok&&same(job)),sourceSuspended:suspended(job,c),store:job&&job.store,failed:!!(job&&same(job)&&!job.ok&&!job.work&&!job.deferred),unsaved:!!(c&&c.needed),serverConfirmed:false};}};
  }
  function install(w){
    if(w.__psBoardDraft||typeof w.boardDraftWriteNow!=='function')return;
    var guestSource=null,adopted={};
    var api=create({
      context:function(){
        var o=w._boardPrivateOwner,seq=w._boardPrivateEditSeq,current=!!(o&&w._boardPrivateLoaded&&w.boardPrivateCurrent(o)),g=w.__psBoardGuest;
        var ownerRaw=JSON.stringify(o);
        if(current&&g&&g.draftSuppressed&&g.draftSuppressed())guestSource={owner:ownerRaw,seq:seq};
        else if(current||!guestSource||guestSource.owner!==ownerRaw||guestSource.seq!==seq)guestSource=null;
        // The unchanged adopted board remains in the guest slot. Preserve that
        // existing suppression across the guard's temporary owner suspension;
        // a later edit or different owner must use the ordinary durable draft.
        var needed=!!(o&&w.boardManualChanged()&&!guestSource),b=w.document.body,view=w.__csView||'board',borrowed=view!=='board'&&view!=='match';
        var blocked=!!(borrowed||w._vaultBoardContext||w._vaultBoardRestoring||w.__vaultEdit||w.__animExport||w.__capLock||w.__psThumbCapturing||b.classList.contains('editing')||b.classList.contains('comm-viewing'));
        /* 0976735a — 무엇이 막았나(운영 기록용 이름 하나). blocked 판정 자체는 위 식 그대로다 */
        var why=borrowed?'view':w.__vaultEdit?'vault-edit':w._vaultBoardRestoring?'vault-restoring':w._vaultBoardContext?'vault-ctx':w.__animExport?'export':w.__capLock?'cap-lock':w.__psThumbCapturing?'thumb':b.classList.contains('editing')?'editing':b.classList.contains('comm-viewing')?'comm-view':'';
        if(typeof animPlaying!=='undefined'&&animPlaying){blocked=true;why=why||'playing';}
        if(typeof _bliveApplying!=='undefined'&&_bliveApplying){blocked=true;why=why||'live-apply';}
        /* 3.291 — 보관함 항목을 연 채 저장할 게 없으면(board.html __psVaultIdle) ready() 가 기존 영수증 읽기 확인으로 지나간다 */
        var idle=!!(blocked&&(why==='vault-edit'||why==='vault-ctx')&&!(typeof animPlaying!=='undefined'&&animPlaying)&&!(typeof _bliveApplying!=='undefined'&&_bliveApplying)&&typeof w.__psVaultIdle==='function'&&w.__psVaultIdle());
        var paused=false;
        if(!current&&o)try{var session=w.parent.PSSync.session();paused=!!(w.boardPrivateSourcePause&&w.boardPrivateSourcePause(o,String(session&&session.uid||'')));}catch(_){}
        return {owner:o,seq:seq,generation:w._boardPrivateGeneration,view:view,needed:needed,blocked:blocked,why:why,idle:idle,borrowed:borrowed,current:current,paused:paused};
      },
      prepare:function(){
        w.restoreAnimBeforeCapture();
        // Stopping playback schedules a draft as well as its preview. That
        // timer must not supersede this transition's exact receipt readback.
        try{w.clearTimeout(w._boardDraftT);w._boardDraftT=null;}catch(_){}
        // Restoring playback can schedule a fresh preview after the flush's
        // initial cancellation. Freeze that derived work before the receipt.
        try{w.clearTimeout(w._boardPreviewTimer);w._boardPreviewTimer=null;}catch(_){}
      },
      capture:function(){return w.boardLiveCapture(w.__csView||'board');},
      key:w.boardDraftKey,local:w.localStorage,storage:w.storage,now:Date.now,
      recoveryKey:function(o){return w.boardPrivateKey(o)+':kept:unsaved-';},
      verifyIDB:function(k,raw){return w.PSStorage.sharedVerified(k,raw);},
      recoverLocal:function(k,raw,current){return w.PSStorage&&w.PSStorage.localRecovered?w.PSStorage.localRecovered(k,raw,current):false;},
      state:function(next,e){status(w,'board-draft',next,e);},
      /* 3.336 — 다른 창의 초안을 보관하고 이어 쓴 것(adopt)을 운영 기록에 — 까닭마다 문서당 30분에 한 줄(창 둘이 번갈아 쓰면 잦다 · n 은 그 사이 횟수) */
      note:function(why,m){
        var t=Date.now(),s=adopted[why]||(adopted[why]={at:0,n:0});s.n++;if(t-s.at<1800000)return;
        var S=null;try{S=w.PSSync||(w.parent&&w.parent.PSSync);}catch(e){S=null;}
        if(!S||typeof S.event!=='function')return;
        try{S.event('board_draft_adopted',{status:'ok',feature:'board',error_code:why,meta:{ls:m.ls,idb:m.idb,kept:m.kept,kb:m.kb,n:s.n}});s.at=t;s.n=0;}catch(e){s.at=0;}
      }
    });
    api.write=quiescent(w,api.write);api.ready=quiescent(w,api.ready);
    var old=w.boardDraftWriteNow,flush=w.psFlushPendingReady,has=w.psHasPending,live=w.boardFlushLive,exitTarget='';
    /* 3.331 — 보드에서 빌린 화면(보관함 목록 setView('session'))으로 떠날 때, lifecycle 초안(증명서 cert)을 적은 뒤 영수증 확인까지 한다
       (ready() 의 빌린 화면 길 = sourceReceipt — 저장소를 읽기만). 사람이 탭을 누르면 셸 장벽(psFlushAllPendingReady)이 ready() 를 부르지만,
       메시지로 넘어가는 길(일정 ▶ 쇼 · 훈련 보기를 닫음 → goApp · captureCancel)은 장벽을 안 지나 초안이 «대기»로 남고 셸 상태 줄이 그대로였다.
       증명서가 없거나 이미 확인됐으면 아무것도 안 한다 — 실패 표시는 ready() 의 원래 규칙 그대로. */
    var confirmT=0,confirmWhy='';
    function confirmLater(){
      if(confirmT)w.clearTimeout(confirmT);
      confirmT=w.setTimeout(function(){
        confirmT=0;var s=api.snapshot();
        if(!s.needed||!s.blocked||s.unknown||!api.pending()){confirmWhy='skip';return;}
        Promise.resolve().then(function(){return api.ready();}).then(function(){confirmWhy='ok';},function(e){confirmWhy=String((e&&(e.psWhy||e.message))||e).slice(0,80);});
      },0);
    }
    api.confirmWhy=function(){return confirmWhy;};
    if(typeof live==='function')w.boardFlushLive=function(target){
      var previous=exitTarget;exitTarget=typeof target==='string'?target:'';
      try{return live.apply(this,arguments);}finally{exitTarget=previous;if(typeof target==='string'&&target&&target!=='board'&&target!=='match')confirmLater();}
    };
    w.boardDraftWriteNow=function(options){
      if(!w._boardPrivateOwner)return old.apply(this,arguments);
      if(options&&options.lifecycle&&exitTarget)options=Object.assign({},options,{exitTarget:exitTarget});
      return api.write(options).catch(function(){return false;});
    };
    w.psFlushPendingReady=quiescent(w,function(){
      try{w.clearTimeout(w._boardDraftT);w._boardDraftT=null;}catch(_){}
      // A deferred thumbnail redraw must not change the exact captured source
      // after its receipt. restoreAnimBeforeCapture preserves the edit itself.
      try{w.clearTimeout(w._boardPreviewTimer);w._boardPreviewTimer=null;}catch(_){}
      return Promise.resolve().then(function(){return flush?flush():true;}).then(function(){var g=w.__psBoardGuest;return g&&g.ready?g.ready():true;}).then(api.ready).then(function(){return w.PSStorage&&w.PSStorage.sharedReady?w.PSStorage.sharedReady():true;});
    });
    w.psHasPending=function(){return !!((has&&has())||api.pending());};
    var snap=api.snapshot;api.snapshot=function(){
      var value=snap(),r=w._boardPrivateRecord,o=w._boardPrivateOwner||w.boardPrivateOwner&&w.boardPrivateOwner(),owner=JSON.stringify(o),p=w.__psBoardPrivatePersistence,receipt=w.__psBoardPrivateReceipt;
      value.unknown=!!(o&&(!w._boardPrivateLoaded||!w.boardPrivateCurrent(o)||w.__boardRestoring));value.serverPending=!!(r&&r.pending);
      value.privateLocalDurable=!!(!value.unknown&&r&&r.token===w._boardPrivateDurableToken);
      value.privateServerConfirmed=!!(!value.needed&&value.privateLocalDurable&&!r.pending&&receipt&&receipt.owner===owner&&receipt.generation===w._boardPrivateGeneration&&receipt.raw===r.raw&&r.base&&r.base.raw===receipt.raw&&r.base.cupd===receipt.cupd);
      if(p&&p.owner===owner&&p.generation===value.generation&&p.seq===value.seq&&r&&p.token===r.token){value.failed=value.failed||p.failed;value.pending=value.pending||p.pending;}
      if(value.unknown){value.blocked=true;value.localDurable=false;}return value;
    };
    w.__psBoardDraft=api;
    return api;
  }
  return {borrowedView:borrowedView,create:create,install:install,persistHead:persistHead,keepHead:keepHead,headReady:headReady,thumbGuard:thumbGuard,restorePage:restorePage};
});
