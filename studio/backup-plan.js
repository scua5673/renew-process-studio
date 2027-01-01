/* Pure export policy. Never update a live head or replay an old journal entry.
   Only the normal v2 data map is passed to merge restore. */
(function(root,factory){
  'use strict';
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSBackupPlan=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  var work='cs_editor_work_v1',session='training_session_cur_v1',team='cs_team_v1',prefix='ps_private_board_draft_v1:';
  function deviceDraft(key){return key===work||key===session;}
  function scopedDraft(key,ctx){
    if(!ctx||!ctx.uid||!ctx.wid)return false;
    var base=prefix+encodeURIComponent(ctx.uid),vault=base+':vault-unsaved:'+encodeURIComponent(ctx.wid);
    return key===vault||key.indexOf(vault+':')===0||!!(ctx.personal&&key.indexOf(base+':rescue:'+encodeURIComponent(ctx.personal)+':')===0);
  }
  function context(s,uid,wid){
    var o=s&&s.boardLive&&s.boardLive.owner&&s.boardLive.owner();
    return o&&o.uid===uid&&o.active===wid?o.wid:'';
  }
  function doc(raw){
    var v=JSON.parse(raw);
    if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Invalid backup document');
    return v;
  }
  function own(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
  function editor(data,local){
    var active=doc(data[work]),old=doc(local),lib=JSON.parse(data.cs_drill_lib_v1||'[]');
    var byId=new Map(lib.map(function(item){return [item.libId,item];})),changed=false;
    Object.keys(old).forEach(function(id){
      if(own(active,id)||['__proto__','constructor','prototype'].indexOf(id)>=0)return;
      var draft=old[id],item=byId.get(id);
      if(!item||['train','setpiece'].indexOf(item.type)<0||!draft||!Array.isArray(draft.trainings)||!draft.trainings.length)return;
      if(!Number.isSafeInteger(draft.ts)||draft.ts<=Math.max(+item.editedAt||0,+item.savedAt||0))return;
      active[id]=draft;changed=true;
    });
    return changed?JSON.stringify(active):data[work];
  }
  function validateBoards(ctx,data,copies){
    [data,copies].forEach(function(source){Object.keys(source).forEach(function(k){
      if(k.indexOf(prefix)!==0)return;
      var r=doc(source[k]),vault=k.indexOf(':vault-unsaved:')!==-1;
      if(r.v!==1||r.uid!==ctx.uid||typeof r.wid!=='string'||!r.wid||typeof r.raw!=='string'||
        (vault&&r.wid!==ctx.wid)||(!vault&&ctx.personal&&r.wid!==ctx.personal))throw new Error('Private board backup owner mismatch');
      doc(r.raw);
    });});
  }
  function finished(w,p,done){
    if(p.type!=='process-studio-backup'){
      w.alert(p.missingImages.length?'찾지 못한 이미지의 참조와 읽을 수 있는 자료를 보존 파일에 담았습니다. 자동 복원은 지원하지 않습니다.':'기기 사본이 달라 두 사본을 보존 파일에 담았습니다. 자동 복원은 지원하지 않습니다.');
      return;
    }
    done();
    if(p.recovery.missingImages.length)w.alert('현재 자료는 복원할 수 있도록 담았습니다. 개인 보드 초안과 보관 원문은 부록에 남으며 자동으로 덮어쓰지 않습니다. 일정용 로고 원본이 없어 이전 참조를 부록에 보존했습니다.');
    else if(p.recovery.archives.length||Object.keys(p.recovery.localCopies).length||Object.keys(p.recovery.boards).length)w.alert('현재 자료는 복원할 수 있도록 담았습니다. 개인 보드 초안과 보관 원문은 부록에 남으며 자동으로 덮어쓰지 않습니다.');
  }
  function pack(payload,copies,missing,archives){
    var input=payload.data,data=Object.assign(Object.create(null),input),originals=Object.create(null),split=false;
    if(!Array.isArray(archives))throw new Error('Missing archive inventory');
    Object.keys(copies).forEach(function(k){
      // These are IDB-first work buffers. Their local fallback is a separate
      // point in time. Never mix two session dates or overwrite a matching ID.
      if(!deviceDraft(k)||!own(input,k)){split=true;return;}
      try{
        if(k===work)data[k]=editor(input,copies[k]);
        else if(!Array.isArray(doc(input[k]).drills)||!Array.isArray(doc(copies[k]).drills))split=true;
        if(data[k]!==input[k])originals[k]=input[k];
      }catch(_){split=true;}
    });
    if(missing.length){
      // Omit only a broken optional weekly print logo on the restore copy.
      // The live setting and original reference stay byte-exact.
      var t=input[team]&&doc(input[team]);
      if(missing.length===1&&t&&t.logo==='psimg:'+missing[0]){
        originals[team]=input[team];delete t.logo;data[team]=JSON.stringify(t);
        if(Object.keys(data).some(function(k){return data[k].indexOf('psimg:'+missing[0])!==-1;}))split=true;
      }else split=true;
    }
    if(Object.keys(data).some(function(k){return typeof data[k]!=='string';}))split=true;
    function preserve(){
      return Object.assign({},payload,{type:'process-studio-preservation',localCopies:copies,missingImages:missing,archives:archives});
    }
    if(split)return preserve();
    var boards=Object.create(null);
    Object.keys(data).forEach(function(k){
      if(k.indexOf(prefix)===0){boards[k]=data[k];delete data[k];}
    });
    var result=Object.assign({},payload,{data:data,recovery:{boards:boards,archives:archives,localCopies:copies,originals:originals,missingImages:missing}});
    return JSON.stringify(result).length>125829120?preserve():result;
  }
  // Acknowledging old history must not imply that a live local write was
  // confirmed remotely. Keep current pending, failed and review states intact.
  function seenKey(w,state){
    var s=w.PSSync,uid=s.session().uid,wid=s.activeWs();
    return uid&&wid&&state&&state.archiveRevision?uid+'|'+wid+'|'+state.archiveRevision:'';
  }
  function current(w,state){
    if(!state||state.kind!=='ok'||state.review||state.n||!state.archivedCount||!(state.at>0))return state;
    try{
      var key=seenKey(w,state);
      var seen=JSON.parse(w.localStorage.getItem('ps_autosave_arch_seen_v1')||'{}');
      if(key&&Number(seen[key])===state.archivedCount)return Object.assign({},state,{archivedCount:0});
    }catch(_){return state;}
    return state;
  }
  return {pack:pack,finished:finished,validateBoards:validateBoards,seenKey:seenKey,deviceDraft:deviceDraft,scopedDraft:scopedDraft,personal:context,current:current};
});
