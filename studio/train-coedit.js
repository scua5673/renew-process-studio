/* 3.430 — 훈련 함께 고치기(제보 8ed2660f «팀에 공유된 훈련을 다른 코치도 불러와 고칠 수 있게» · 사용자 12/11 목업 A안 «폴더째 함께 고치기»).
   팀에 공유한 폴더의 정보(cs_vault_folder_meta_v1 — 팀 공간 한 벌)에 coEdit 를 켜면, 그 폴더의 «훈련»은 편집 권한이 있는 코치가 고친다.
   · 스위치: 공유를 켠 그 폴더에만 · 켜고 끄는 사람 = 폴더를 만든 사람(by) · 임원.
   · 고치기만 열린다: 삭제 · 이름 바꾸기 · 폴더 옮기기 · 공유는 예전처럼 만든 사람(canEditItem). 만든 사람(createdBy) · 서버 주인(owner_id)은 그대로.
   · 마지막 수정: 자료 안의 _editBy · _editByName · _editAt(서버 표에 칸이 없다).
   · 저장: 편집기를 연 때의 훈련(base)과 지금 기기 사본(theirs — 그 사이 다른 코치가 고친 것) · 내 판(mine)을 블록(trainings[i] · tid)마다 셋으로 견준다.
     한쪽만 고친 블록은 고친 쪽 · 둘 다 다르게 고친 블록은 둘 다 남긴다(남의 판은 이름 뒤에 «(누구)»).
   · 동기화(sync.js — 남의 공유본 갈래): plan() 이 참이면 owner_id 를 서버 주인 그대로 두고 private=false 로 올린다(서버 RLS lib_upd 가 이미 허락한다).
     서버가 내 고친 것보다 새것이면 예전처럼 받는다(그 사이 두 기기가 같은 훈련을 고쳤으면 나중 것 — 알고 둔 것).
   순수 셈(coOn · plan · merge · ago)은 node 시험이 require 로 본다. 작전판 화면 글루는 board.html 에서만 선다(openLibDrawEditor 가 있을 때). */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root){root.PSCoEdit=api;try{if(root.document)root.document.addEventListener('DOMContentLoaded',function(){api.mountBoard(root);});}catch(e){S.fail=e;}}
})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  var FKEY='cs_vault_folder_meta_v1';
  function obj(v){return !!v&&typeof v==='object'&&!Array.isArray(v);}
  function clone(v){try{return JSON.parse(JSON.stringify(v));}catch(_){return null;}}
  /* 폴더 정보에서 «함께 고치기»: 공유를 켠 가장 가까운 폴더(자기 · 상위)의 coEdit — 공유 규칙(libFolderShared · folderSharedPath)과 같은 걸음 */
  function coOn(meta,folder){
    var f=String(folder==null?'':folder).trim();if(!f||!obj(meta))return false;
    for(var cur=f;;){
      var m=meta[cur];if(obj(m)&&m.shared)return !!m.coEdit;
      var i=cur.lastIndexOf('/');if(i<0)break;cur=cur.slice(0,i);
    }
    return false;
  }
  /* 스위치를 둘 폴더 = 그 폴더 자신이 공유를 켰을 때만 */
  function switchable(meta,folder){var m=obj(meta)?meta[folder]:null;return obj(m)&&!!m.shared;}
  function isTrain(it){return obj(it)&&(it.type||'train')==='train';}
  /* 동기화의 남의 공유본 갈래 — 함께 고친 훈련을 올릴 때만 {t,bump} · 아니면 null(예전 길: 서버가 새것이면 받는다) */
  function plan(it,s,rec,h,t,now,priv,meta){
    if(!priv||!obj(s)||!s.owner_id||s.private===true||s.deleted_at)return null;
    if(!obj(rec)||rec.h===h||!isTrain(it)||!coOn(meta,it.folder))return null;
    var ss=Math.max(+s.saved_at||0,+s.deleted_at||0);
    if(ss>(+rec.s||0)&&ss>=(+t||0))return null;
    return (+t||0)>(+rec.s||0)?{t:+t}:{t:+now,bump:1};
  }
  // 목록 전용 판본. 훈련 초안과 비교하는 본문 편집 시각은 보존한다.
  function touchMeta(it, key, now) {
    it._vaultMetaAt = Math.max(now || Date.now(), 1 + Math.max(+it._vaultMetaAt || 0,
      +it.editedAt || 0, +it.savedAt || 0, +it._teamSharedAt || 0));
    it._vaultFields = Object.assign({}, it._vaultFields);
    it._vaultFields[key] = it._vaultMetaAt;
  }
  // 다른 코치의 원본(공동 편집 훈련 포함)은 건드리지 않고 현재 계정·공간에서만 표시한다.
  function localPin(store, uid, wid, it, toggle) {
    if (!uid || !wid || !it.libId) return !!it.pin;
    var k = 'ps_vault_pin_local:' + JSON.stringify([uid, wid, it._teamOwner || it.createdBy || '', it.libId]);
    var v = store.getItem(k), on = v == null ? !!it.pin : v === '1';
    if (!toggle) return on;
    if (on !== !!it.pin) store.removeItem(k);
    else store.setItem(k, on ? '0' : '1');
    return !on;
  }
  // 내 보관함의 목록만 고친 경우에 한해, 읽은 행이 그대로 있을 때만 갱신한다.
  // 본문·공개 상태·소유자 중 하나라도 바뀌면 일반 upsert로 재시도하지 않는다.
  async function saveVaultMeta(job, url, headers, send, httpError, current, project, diet) {
    var it=job.it, base=job.s, rec=job.rec, t=it._vaultMetaAt, eq=encodeURIComponent;
    var keys=['pin','matchRef','tags','cat'].filter(function(k){return +it._vaultFields[k]>rec.s;});
    var retry=base&&+base.saved_at===t;
    if(!keys.length||!base||base.deleted_at||!job.uid||base.owner_id!==job.uid||typeof base.private!=='boolean'
       ||(!retry&&(+base.saved_at!==+rec.s||(rec.u&&rec.u!==base.updated_at))))return null;
    var query=url+'?workspace_id=eq.'+eq(job.wid)+'&lib_id=eq.'+eq(it.libId)
      +'&owner_id=eq.'+eq(job.uid)+'&private=eq.'+base.private
      +'&deleted_at=is.null&saved_at=eq.'+eq(base.saved_at)
      +'&updated_at='+(base.updated_at==null?'is.null':'eq.'+eq(base.updated_at));
    async function one(stage, select, opts) {
      current(stage);
      var response=await send(stage,query+'&select='+select,opts);
      if(!response.ok)throw httpError(stage,response.status);
      var rows=await response.json();
      return Array.isArray(rows)&&rows.length===1&&rows[0]&&rows[0].lib_id===it.libId?rows[0]:null;
    }
    // 기기 전체 사본을 보내면 오래된 본문·작성자·공개 범위까지 덮을 수 있다.
    var src=await one('library_body_meta','lib_id,item',{headers:headers});
    if(!src||!obj(src.item))return null;
    // Only acknowledge a matching body. JSONB key order and reconstructed
    // author fields may differ. Never write the normalized comparison copies.
    function body(value){
      var copy=project(value);
      diet(copy);
      delete copy._teamOwner;
      delete copy._vaultMetaAt;
      if(copy.libId===it.libId)delete copy.libId;
      if(!src.item.createdBy&&copy.createdBy===job.uid){
        delete copy.createdBy;
        if(!src.item.createdByName)delete copy.createdByName;
        if(!src.item.createdByEmail)delete copy.createdByEmail;
      }
      keys.forEach(function(k){delete copy[k];});
      return copy;
    }
    function equal(a,b){
      if(a===b)return true;
      if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
      var fields=Object.keys(a);
      return fields.length===Object.keys(b).length&&fields.every(function(k){
        return Object.prototype.hasOwnProperty.call(b,k)&&equal(a[k],b[k]);
      });
    }
    if(!equal(body(src.item),body(it)))return null;
    var patch={item:src.item,saved_at:t};
    // Never send a new field into a still-public row after unsharing its folder.
    // Making a private item public stays in the explicit folder-sharing path.
    if(job.unshare&&!base.private)patch.private=true;
    if(retry){
      // 앞선 전송 확인만 유실된 경우. 경기 연결은 JSONB 필드 순서와 무관하게 비교한다.
      var same=keys.every(function(k){
        var a=it[k],b=src.item[k];
        if(k==='matchRef'&&obj(a)&&obj(b))return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(function(f){return a[f]===b[f];});
        return JSON.stringify(a)===JSON.stringify(b);
      });
      return same&&src.item._vaultMetaAt===t&&!patch.private?base:null;
    }
    keys.forEach(function(k){
      if(it[k]===undefined)delete patch.item[k];else patch.item[k]=it[k];
      if(k==='pin'||k==='tags')patch[k]=it[k];
    });
    patch.item._vaultMetaAt=t;
    headers.Prefer='return=representation';
    var saved=await one('library_push_meta','lib_id,saved_at,updated_at',{method:'PATCH',headers:headers,body:JSON.stringify(patch)});
    return saved&&+saved.saved_at===t?saved:null;
  }
  /* ── 블록 셋 합치기 ── */
  function sig(t){
    try{return JSON.stringify(t,function(k,v){return (k==='thumb'||k==='tid')?undefined:v;});}catch(_){return '';}
  }
  function keys(list,base){
    /* tid 가 있으면 tid · 없으면 자리 번호. 옛 판(base 에 tid 없음)에 새 tid 가 붙은 판은 같은 자리로 읽는다 */
    var bt={};(base||[]).forEach(function(b){if(obj(b)&&b.tid)bt[b.tid]=1;});
    return (list||[]).map(function(t,i){
      if(obj(t)&&t.tid){if(bt[t.tid]||!base||!base[i]||(obj(base[i])&&base[i].tid))return 't:'+t.tid;}
      return '#'+i;
    });
  }
  function newTid(used){var id;do{id=Math.random().toString(36).slice(2,9);}while(used[id]);used[id]=1;return id;}
  /* baseMine = 편집기가 연 때 직렬화한 같은 훈련(내 판과 같은 모양 — 편집기는 칸을 더하고 다듬는다). 없으면 base 로 견준다 */
  function merge(base,theirs,mine,who,baseMine){
    base=Array.isArray(base)?base:[];theirs=Array.isArray(theirs)?theirs:[];mine=Array.isArray(mine)?mine:[];
    var bm=Array.isArray(baseMine)&&baseMine.length===base.length?baseMine:base;
    var kb=keys(base,null),kt=keys(theirs,base),km=keys(mine,base);
    var B={},T={},M={},BM={};
    kb.forEach(function(k,i){B[k]=base[i];BM[k]=bm[i];});kt.forEach(function(k,i){T[k]=theirs[i];});km.forEach(function(k,i){M[k]=mine[i];});
    var out=[],seen={},theirTook=[],both=0;
    function take(k){
      if(seen[k])return;seen[k]=1;
      var b=B[k],t=T[k],m=M[k],hb=k in B,ht=k in T,hm=k in M;
      var sb=hb?sig(b):null,st=ht?sig(t):null,sm=hm?sig(m):null,sbm=hb?sig(BM[k]):null;
      if(!hb){                       /* 새 블록 — 낸 쪽 것(둘 다 같은 자리에 새로 넣었으면 둘 다) */
        if(hm)out.push(m);
        if(ht&&(!hm||st!==sm)){out.push(t);theirTook.push(t&&t.name);}
        return;
      }
      if(st===sb){if(hm)out.push(m);return;}             /* 남은 안 고침 → 내 것(내가 지웠으면 빠짐) */
      if(sm===sbm){if(ht){out.push(t);theirTook.push(t&&t.name);}return;}   /* 나는 안 고침 → 남의 것 */
      if(st===sm){if(hm)out.push(m);return;}
      if(hm)out.push(m);                                  /* 둘 다 다르게 — 둘 다 남긴다 */
      if(ht){var c=clone(t)||t;c.name=String((t&&t.name)||'훈련')+' ('+(who||'팀원')+')';delete c.tid;out.push(c);both++;theirTook.push(c.name);}
    }
    km.forEach(function(k){
      take(k);
    });
    /* 남이 새로 넣거나 남긴 블록 — 남의 차례에서 앞 블록 뒤에 */
    kt.forEach(function(k,i){
      if(seen[k])return;
      var before=out.length;take(k);
      if(out.length>before&&i>0){
        var prev=theirs[i-1],at=out.indexOf(prev);
        if(at<0){var pk=kt[i-1];at=out.indexOf(M[pk]);}
        if(at>=0&&at<before-1){var moved=out.splice(before,out.length-before);Array.prototype.splice.apply(out,[at+1,0].concat(moved));}
      }
    });
    kb.forEach(function(k){take(k);});
    var used={};out.forEach(function(t){if(obj(t)&&t.tid)used[t.tid]=1;});
    var dup={};
    out=out.map(function(t){if(!obj(t))return t;if(!t.tid||dup[t.tid]){t=Object.assign({},t);t.tid=newTid(used);}dup[t.tid]=1;return t;});
    return {trs:out,theirs:theirTook.filter(Boolean),both:both};
  }
  /* 블록에 tid 가 없으면 붙인다(다음 합치기가 자리 대신 tid 로 잇게) */
  function stampTids(trs){var used={};(trs||[]).forEach(function(t){if(obj(t)&&t.tid)used[t.tid]=1;});(trs||[]).forEach(function(t){if(obj(t)&&!t.tid)t.tid=newTid(used);});return trs;}
  /* base 와 지금 사본 사이 바뀐 블록 이름 */
  function changed(base,cur){
    var kb=keys(base,null),kc=keys(cur,base),B={},n=[];
    kb.forEach(function(k,i){B[k]=base[i];});
    kc.forEach(function(k,i){var c=cur[i];if(!(k in B)||sig(B[k])!==sig(c))n.push((c&&c.name)||'훈련');});
    var C={};kc.forEach(function(k){C[k]=1;});
    kb.forEach(function(k,i){if(!C[k])n.push('삭제 — '+((base[i]&&base[i].name)||'훈련'));});
    return n;
  }
  function ago(at,now){
    var d=Math.max(0,(+now||Date.now())-(+at||0)),m=Math.floor(d/6e4);
    if(m<1)return '방금';if(m<60)return m+'분 전';var h=Math.floor(m/60);if(h<24)return h+'시간 전';var dd=Math.floor(h/24);if(dd<31)return dd+'일 전';
    var t=new Date(+at);return (t.getMonth()+1)+'월 '+t.getDate()+'일';
  }
  function escH(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}

  /* ── 작전판 화면 ── */
  var S={base:null,rev:null,timer:0,W:null,shown:''};
  function meta(W){try{return JSON.parse(W.localStorage.getItem(FKEY)||'{}')||{};}catch(_){return {};}}
  function me(W){try{return String((typeof W.psMyUid==='function'&&W.psMyUid())||'');}catch(_){return '';}}
  function team(W){try{return typeof W.psIsTeamWs==='function'&&!!W.psIsTeamWs();}catch(_){return false;}}
  function perms(W){var P=null;try{P=W.parent&&W.parent!==W&&W.parent.PSPerms;}catch(e){S.fail=e;}if(!(P&&P.role))P=W.PSPerms;return (P&&P.role)?P:null;}
  function staff(W){var P=perms(W);if(!P)return false;try{var r=P.role();return r!=='player'&&(r==='executive'||P.canEdit('board'));}catch(_){return false;}}
  function exec(W){var P=perms(W);try{return !!P&&P.role()==='executive';}catch(_){return false;}}
  /* canEditItem(d,1) 이 묻는다: 남의 훈련을 이 사람이 고칠 수 있나 */
  function ok(d){
    var W=S.W;if(!W||!obj(d)||!isTrain(d)||!team(W))return false;
    var u=me(W);if(!u||!d.createdBy||String(d.createdBy)===u)return false;
    return coOn(meta(W),d.folder)&&staff(W);
  }
  function who(d,W){var u=me(W);if(d._editBy&&String(d._editBy)===u)return '나';return d._editByName||'팀원';}
  /* 보관함 줄: 이름 옆 «함께 고침»(tag) · 설명 줄 «마지막 수정 박코치 · 4분 전»(last — html 이면 큰 카드의 주인 칸 뒤 span) */
  function tag(d){
    var W=S.W;if(!W||!obj(d)||!team(W)||!isTrain(d)||!coOn(meta(W),d.folder))return '';
    return '<span class="pce-pill">함께 고침</span>';
  }
  function last(d,html){
    var W=S.W;if(!W||!obj(d)||!team(W)||!d._editBy||!d._editAt||String(d._editBy)===String(d.createdBy||''))return '';
    var t='마지막 수정 '+who(d,W)+' · '+ago(d._editAt);
    return html?'<span class="pce-last"> · '+escH(t)+'</span>':t;
  }
  /* 폴더 메뉴 — 공유를 켠 폴더에만 «코치도 고치기» */
  function menu(full,mi,setMeta,getMeta,done){
    var W=S.W;if(!W||!team(W)||typeof mi!=='function')return;
    var m=(typeof getMeta==='function'&&getMeta(full))||{};if(!m.shared)return;
    var can=exec(W)||(m.by&&String(m.by)===me(W));
    var on=!!m.coEdit;
    if(!can){if(on)mi('✎ 코치도 고치기 켜짐 — 폴더를 만든 사람 · 임원이 바꿉니다',function(){});return;}
    mi(on?'✎ 코치도 고치기 끄기':'✎ 코치도 고치기',function(){
      var ask=W.psConfirm||function(t,f){if(W.confirm(t))f();};
      var leaf=String(full).split('/').pop();
      if(on)ask('「'+leaf+'」의 «코치도 고치기»를 끌까요?\n\n이 폴더 훈련은 다시 만든 사람만 고칩니다.',function(){setMeta(full,'coEdit',false);if(done)done();try{W.toast('코치도 고치기 끔');}catch(e){S.fail=e;}});
      else ask('「'+leaf+'」 훈련을 코치도 고치게 할까요?\n\n편집 권한이 있는 코치가 이 폴더 훈련을 고칩니다. 삭제 · 이름 · 폴더 옮기기는 만든 사람이 합니다.',function(){setMeta(full,'coEdit',true);if(done)done();try{W.toast('코치도 고치기 켬 ✎');}catch(e){S.fail=e;}});
    });
  }
  // The editor closes before its libTurn can start. Pin this opening's base
  // now, but read the other coach's latest edits only inside the write queue.
  function capture(id){return S.base&&S.base.id===id?S.base:null;}
  function pre(d,opening){
    var W=S.W;if(!W||!obj(d)||!isTrain(d))return null;
    var b=arguments.length===1?capture(d.libId):opening;
    if(b&&b.id!==d.libId)throw Error('training_item_changed');
    if(!b&&team(W)&&coOn(meta(W),d.folder))throw Error('training_base_missing');
    var theirs=b?clone(d.trainings||[]):null,moved=!!(b&&sig(theirs)!==sig(b.trs));
    var by=b&&d._editBy&&String(d._editBy)!==me(W)?(d._editByName||'팀원'):(b?'팀원':'');
    return function(x){
      try{
        if(moved){
          var r=merge(b.trs,theirs,x.trainings,by,b.mine);
          x.trainings=r.trs;var t0=r.trs[0]||{};
          x.snap=t0.snap;x.thumb=t0.thumb;if(t0.scenes&&t0.scenes.length)x.scenes=t0.scenes;else delete x.scenes;
          x.minutes=r.trs.reduce(function(a,t){return a+(+(t&&t.minutes)||0);},0);
          if(r.theirs.length)setTimeout(function(){try{W.toast(by+'의 수정 '+r.theirs.length+'곳을 합쳐 저장했습니다'+(r.both?' · 같은 블록은 두 판 모두':''));}catch(e){S.fail=e;}},900);
        }else stampTids(x.trainings);
        if(team(W)){var u=me(W);if(u){x._editBy=u;var nm='';try{nm=W.psDisplayName()||'';}catch(e){S.fail=e;}if(nm)x._editByName=nm;else delete x._editByName;x._editAt=Date.now();}}
      }catch(e){S.fail=e;throw e;}
      // An earlier queued save must never clear a newly opened editor.
      if(S.base===b){S.base=null;hideBand();}
    };
  }
  /* 편집기 띠 — 연 뒤에 다른 코치가 고쳤을 때 */
  function band(){var W=S.W;return W&&W.document.getElementById('pceBand');}
  function hideBand(){var b=band();if(b)b.remove();S.shown='';}
  function showBand(name,list){
    var W=S.W,D=W.document;if(!D.body.classList.contains('editing'))return;
    var key=name+'|'+list.join(',');if(S.shown===key&&band())return;S.shown=key;
    var b=band();if(!b){b=D.createElement('div');b.id='pceBand';b.setAttribute('role','status');D.body.appendChild(b);}
    var first=list[0]||'훈련',more=list.length>1?(' 외 '+(list.length-1)+'곳'):'';
    b.innerHTML='<div class="pce-t"><b>연 뒤에 '+escH(name)+'이(가) 이 훈련을 고쳤습니다</b><span>«'+escH(first)+'»'+escH(more)+' · 저장하면 블록마다 합칩니다 — 같은 블록은 두 판 모두 남습니다</span></div>'
      +'<ul class="pce-l" hidden>'+list.map(function(n){return '<li>'+escH(n)+'</li>';}).join('')+'</ul>'
      +'<div class="pce-a"><button type="button" data-pce="list">바뀐 곳 보기</button><button type="button" data-pce="save" class="pce-go">합쳐서 저장</button></div>';
    b.querySelector('[data-pce=list]').onclick=function(){var l=b.querySelector('.pce-l');l.hidden=!l.hidden;this.textContent=l.hidden?'바뀐 곳 보기':'접기';};
    b.querySelector('[data-pce=save]').onclick=function(){var x=D.getElementById('editorDone');if(x)x.click();};
  }
  function watch(){
    var W=S.W;if(!W)return;
    if(!S.base||!W.document.body.classList.contains('editing')){hideBand();if(!S.opening&&!W.document.body.classList.contains('editing'))S.base=null;return;}
    var rev=null;try{rev=W.localStorage.getItem('cs_lib_rev');}catch(e){S.fail=e;}
    if(rev===S.rev)return;S.rev=rev;
    var opening=S.base,id=opening.id;
    Promise.resolve(W.libGet()).then(function(lib){
      if(S.base!==opening)return;
      var d=(lib||[]).find(function(x){return x&&x.libId===id;});if(!d)return;
      if(sig(d.trainings||[])===sig(S.base.trs))return;
      var u=me(W);if(d._editBy&&String(d._editBy)===u)return;
      var list=changed(S.base.trs,d.trainings||[]);if(!list.length)return;
      showBand(d._editByName||'팀원',list);
    }).catch(function(e){S.fail=e;});
  }
  var CSS='#pceBand{position:fixed;z-index:2147483000;top:62px;left:12px;right:12px;margin:0 auto;width:fit-content;max-width:min(620px,calc(100vw - 24px));box-sizing:border-box;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;padding:10px 12px;border-radius:12px;background:#FFF4C9;border:1px solid #E8C65A;color:#3B2F07;font-size:13px;line-height:1.45;box-shadow:0 6px 18px rgba(0,0,0,.12)}'
    +'#pceBand .pce-t{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 260px}#pceBand .pce-t span{font-size:12px;color:#5C4B12}'
    +'#pceBand .pce-l{flex:1 1 100%;margin:0;padding:0 0 0 18px;font-size:12px}#pceBand .pce-a{display:flex;gap:6px;flex-wrap:wrap}'
    +'#pceBand button{min-height:40px;padding:0 12px;border-radius:9px;border:1px solid #D9B23F;background:#fff;color:#3B2F07;font:inherit;font-weight:600;cursor:pointer}#pceBand button.pce-go{background:#14213D;border-color:#14213D;color:#fff}'
    +'.vc-owner .pce-last{font-weight:500;opacity:.85}.pce-pill{display:inline-block;margin-left:6px;padding:0 7px;border-radius:999px;background:#E7F3EC;color:#1F6B45;font-size:11px;font-weight:700;line-height:18px;vertical-align:1px}';
  function mountBoard(W){
    if(!W||!W.document||typeof W.openLibDrawEditor!=='function'||W.__psCoEditOn)return false;
    W.__psCoEditOn=true;S.W=W;
    try{var st=W.document.createElement('style');st.id='ps-coedit-css';st.textContent=CSS;W.document.head.appendChild(st);}catch(e){S.fail=e;}
    var orig=W.openLibDrawEditor;
    W.openLibDrawEditor=async function(libId,readOnly){
      S.base=null;hideBand();S.opening=(S.opening||0)+1;
      var d=null,resumed=false;
      try{if(!readOnly&&typeof W.libGet==='function'){var lib=await W.libGet();d=(lib||[]).find(function(x){return x&&x.libId===libId;})||null;
        if(d&&isTrain(d))S.base={id:libId,trs:clone(d.trainings||[])||[]};
        /* 저장 못 한 임시본으로 다시 열리면(openLibDrawEditor 와 같은 판정) 연 때의 편집기 판은 이미 내 수정이다 — baseMine 없이 견준다 */
        if(S.base&&typeof boardStore!=='undefined'&&typeof EWORK_KEY!=='undefined'){var ws=await boardStore.get(EWORK_KEY),w=ws&&ws[libId];resumed=!!(w&&w.trainings&&w.trainings.length&&(+w.ts||0)>(+d.editedAt||+d.savedAt||0));}}}catch(e){S.fail=e;}
      try{S.rev=W.localStorage.getItem('cs_lib_rev');}catch(e){S.fail=e;}
      var r;try{r=await orig.apply(this,arguments);}finally{S.opening--;}
      try{if(S.base&&S.base.id===libId&&!resumed&&typeof editorSerializeTrainings==='function'){if(typeof captureActiveTraining==='function')captureActiveTraining();S.base.mine=clone(editorSerializeTrainings());}}catch(e){S.fail=e;}
      try{if(d&&S.base&&ok(d)&&W.document.body.classList.contains('editing')){var t=W.document.getElementById('modalTitle');if(t)t.textContent='함께 고치는 훈련';}}catch(e){S.fail=e;}
      return r;
    };
    S.timer=W.setInterval(watch,1500);
    return true;
  }
  return {touchMeta:touchMeta,localPin:localPin,saveVaultMeta:saveVaultMeta,coOn:coOn,switchable:switchable,plan:plan,merge:merge,changed:changed,stampTids:stampTids,ago:ago,sig:sig,
    ok:ok,tag:tag,last:last,menu:menu,capture:capture,pre:pre,watch:watch,mountBoard:mountBoard,state:S};
});
