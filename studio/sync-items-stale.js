/* A stale player job is a durable device review, never a new roster batch.
   The existing journal owns immutable bodies and exact readback. Nothing here
   chooses a winner, advances a server baseline, or deletes a review. */
(function(root,factory){
  'use strict';var api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSItemsStale=api;
})(typeof window==='undefined'?null:window,function(root){
  'use strict';
  var REASON='items-stale-device',CARRIERS=['scout_tool_v1','cs_squad_v1','cs_team_attrs_v1'];
  function issue(stage){var e=new Error('선수 입력 원문을 보관했습니다. 저장 진단에서 확인해 주세요.');e.psCode=stage==='items_stale_review'||stage==='items_stale_changed'?'sync_local_changed':stage==='items_stale_owner'?'sync_workspace_changed':'sync_storage';e.psStage=stage;return e;}
  function same(a,b){return !!a&&!!b&&a.uid===b.uid&&a.wid===b.wid&&a.seal===b.seal&&a.epoch===b.epoch;}
  function text(x){return typeof x==='string'&&x.length>0;}
  function id(x){return text(x)&&x.trim()===x&&['__proto__','prototype','constructor'].indexOf(x)<0;}
  function raw(x){return x===null||typeof x==='string';}
  var projectionWatches=new WeakMap(),latest=null;
  /* 3.295 — 셸 밖(선수단 화면)에서 묻는 길: 이 창의 저장 엔진(sync.js)이 만든 마지막 인스턴스에 «이 요청이 이미 보관에 있나»를 묻는다.
     sync.js 는 예산이 없어(PSItems 에 못 붙임) 모듈이 접근자를 낸다. 인스턴스가 아직 없으면 «모른다» = 거짓(fail-closed). */
  function latestHeld(r){try{return !!latest&&latest.held(r)===true;}catch(_){return false;}}
  function latestArchived(j){try{return !!latest&&latest.archived(j)===true;}catch(_){return false;}}
  function reportProjection(result,players){try{return !!latest&&latest.reportProjection(result,players)===true;}catch(_){return false;}}
  // Replaying a device outbox can combine a held player's sources with new edits.
  // Never pass the whole receipt to settle/ack when only a subset was handled.
  function splitReceipt(receipt){
    if(!receipt||!Array.isArray(receipt.rows)||receipt.rows.length<2)return null;
    var free=[],held=[],changed=[],review=latest?latest.reviewKeys():{};
    function part(rows){
      var keys=new Set();
      rows.forEach(function(row){row.sources.forEach(function(s){keys.add(s.key);});});
      return Object.assign({},receipt,{rows:rows,keys:Array.from(keys)});
    }
    for(var row of receipt.rows){
      if(!row||!Array.isArray(row.sources)||!row.sources.length)return null;
      if(!latest||review['sq:'+row.id]||latest.fenced('sq:'+row.id)){
        if(latestHeld({rows:[row]}))held.push(row);
        else changed.push(part([row]));
      }else free.push(row);
    }
    // Unchanged holds are tracked together without writing or acknowledging them.
    if(held.length)changed.push(part(held));
    if(free.length)changed.unshift(part(free));
    return changed.length>1?changed:null;
  }
  // A completed round may confirm an unchanged row after the iframe's one-shot
  // boot read. Notify its existing guarded renderer; never apply or write here.
  function watchProjection(w,scope,notify){
    if(!w||typeof scope!=='function'||typeof notify!=='function')throw issue('items_stale_shape');
    if(projectionWatches.has(w))return projectionWatches.get(w);
    var parent=w.parent,timer=null,closed=false,suspended=false,last=null;
    function current(){
      try{var api=parent&&parent.PSSync,state=api&&api.state(),owner=scope();
        if(closed||suspended||!api||api.dataUnlocked()!==true||!state||!text(owner))return null;
        if(state.kind==='ok')return {owner:owner,at:state.at};
        if(state.kind==='ask'&&Number.isFinite(state.itemsProjectionAt))return {owner:owner,at:state.itemsProjectionAt};
        return null;
      }catch(_){return null;}
    }
    function pulse(){
      var c=current();if(!c||timer!==null||JSON.stringify([c.owner,c.at])===last)return;
      timer=w.setTimeout(function(){
        timer=null;var now=current();if(!now||now.owner!==c.owner)return;
        var token=JSON.stringify([now.owner,now.at]);if(token===last)return;last=token;
        try{notify();}catch(_){last=null;}
      },0);
    }
    function hide(e){
      if(e&&e.persisted){suspended=true;if(timer!==null)w.clearTimeout(timer);timer=null;}else stop();
    }
    function show(){suspended=false;pulse();}
    function stop(){
      if(closed)return;closed=true;if(timer!==null)w.clearTimeout(timer);timer=null;
      parent.removeEventListener('ps-sync-state',pulse);w.removeEventListener('pagehide',hide);w.removeEventListener('pageshow',show);w.removeEventListener('unload',stop);projectionWatches.delete(w);
    }
    if(!parent||parent===w||typeof parent.addEventListener!=='function')return function(){};
    projectionWatches.set(w,stop);parent.addEventListener('ps-sync-state',pulse);w.addEventListener('pagehide',hide);w.addEventListener('pageshow',show);w.addEventListener('unload',stop);pulse();return stop;
  }
  // posSelfHeal can add a display label on load. Keep the position ID and
  // every other field byte-identical, including any unsubmitted local text.
  function addsLabel(pid,plain,labeled){
    try{
      var p=JSON.parse(labeled);
      if(!p||!id(pid)||p.id!==pid||p.type==='target'||'_del' in p||!text(p.name)||!p.name.trim()||
         !text(p.posId)||!p.posId.trim()||!text(p.posName)||!p.posName.trim()||JSON.stringify(p)!==labeled)return false;
      delete p.posName;
      return JSON.stringify(p)===plain;
    }catch(_){return false;}
  }
  // A focused player form deliberately defers projection. Only the independent
  // number and free-text fields may differ on one side. Keep coupled fields
  // (position and ratings, availability and dates, etc.) together on the other.
  function mergePlayer(pid,base,authored,current,planner,confirmed){
    function read(v){
      var p=JSON.parse(v);
      if(!p||typeof p!=='object'||Array.isArray(p)||p.id!==pid||!text(p.name)||!p.name.trim()||p.type==='target'||'_del' in p||
         JSON.stringify(p)!==v||p.profile!==undefined&&(!p.profile||typeof p.profile!=='object'||Array.isArray(p.profile)))throw issue('items_stale_shape');
      return p;
    }
    function rest(p,base){
      var q=Object.assign(Object.create(null),p);
      delete q.num;delete q.memo;
      // openPlayer initializes these empty containers even on a text-only edit.
      if(!base.scout&&JSON.stringify(q.scout)==='{}')delete q.scout;
      if(p.profile){
        q.profile=Object.assign(Object.create(null),p.profile);
        delete q.profile.strengths;delete q.profile.develop;
        if(!(base.profile&&base.profile.subs)&&JSON.stringify(q.profile.subs)==='[]')delete q.profile.subs;
        if(!Object.keys(q.profile).length)delete q.profile;
      }
      return JSON.stringify(q);
    }
    function fields(p){
      var pr=p.profile||{};
      return [p.num,p.memo,pr.strengths,pr.develop];
    }
    function blank(v){return v==null||typeof v==='string'&&!v.trim();}
    try{
      var b=read(base),l=read(authored),r=read(current);
      for(var p of [b,l,r]){
        if(p.name!==b.name||p.type!==b.type||p.grad!==b.grad)return null;
        var pr=p.profile||{};
        if([p.memo,pr.strengths,pr.develop].some(function(v){return v!=null&&typeof v!=='string';})||
           p.num!=null&&typeof p.num!=='string'&&!Number.isSafeInteger(p.num))return null;
        // Keep these fields in rest() so two sets of measurements never mix.
        // Even the position-label shortcut must not accept a partial copy.
        for(var field of ['dob','height','weight']){
          var value=pr[field];
          if(value!=null&&typeof value!=='string'&&!(Number.isFinite(value)&&value>0))return null;
          if(b.profile&&!blank(b.profile[field])&&blank(value))return null;
        }
      }
      if(b.posId===l.posId&&b.posName===l.posName&&addsLabel(pid,current,base)){
        var same=planner({base:current,local:authored,remote:current});
        return same&&same.needsArchive===false&&same.raw===authored?authored:null;
      }
      if(!confirmed())return null;
      // A missing or cleared entry may come from an incomplete copy. Keep
      // the originals for review instead of merging a deletion into an edit.
      var left=fields(l),right=fields(r);
      if(fields(b).some(function(v,i){return !blank(v)&&(blank(left[i])||blank(right[i]));}))return null;
      var unchanged=rest(b,b);
      if(rest(l,b)!==unchanged&&rest(r,b)!==unchanged)return null;
      var plan=planner({base:base,local:authored,remote:current});
      if(!plan||plan.needsArchive!==false||!plan.raw)return null;
      return plan.raw;
    }catch(_){return null;}
  }
  function create(d){
    var loaded=null,loadedPermission,records=[],resolved=new Set(),certificates=new WeakMap(),prepared=new WeakMap(),tail=Promise.resolve(),loadTicket=0,latestLoad=null,captures=new Map(),notice=null,noticeContext=null;
    var choiceById=new Map(),ignoredIds=new Set();   /* 3.296 — 읽어 둔 해제 표식(id → choice) · 이 모듈과 무관한 보관 기록 id */
    function readyNotice(c){
      if(typeof d.notify!=='function')return;noticeContext=c;if(notice!==null)return;
      notice=setTimeout(function(){notice=null;if(same(noticeContext,context())&&ready()&&!capturing())try{d.notify(noticeContext);}catch(_){}},0);
    }
    function context(){var c=d.context();return c&&text(c.uid)&&text(c.wid)&&text(c.seal)?c:null;}
    function outboxFor(){return d.outbox?d.outbox():root&&root.PSRosterOutbox&&root.PSRosterOutbox.create({storage:root.localStorage,owner:function(){var c=context();return c?{uid:c.uid,wid:c.wid}:null;}});}
    function guard(c){if(!same(c,context()))throw issue('items_stale_owner');}
    function ready(){var c=context();return !!c&&same(c,loaded)&&d.permission()===loadedPermission;}
    function reviewKeys(){return typeof d.reviewKeys==='function'?d.reviewKeys():{};}
    function active(){return records.filter(function(r){return !resolved.has(r.id);});}
    function capturing(){var c=context();return c?(captures.get(JSON.stringify(c))||0):0;}
    /* 3.444 — q: «받은 행을 화면에 올려도 되나»를 묻는 쪽(itemsReadAll). 보관이 다 읽혔고 보관 중인 작업이 없으면 보류는 그 선수들만 막는다(mark) —
       예전엔 보류가 한 건이라도 있으면 다른 코치가 바꾼 모든 선수가 이 기기 화면에 올라오지 않았다(제보 babc20db · 열하루). 모르는 동안(안 읽힘 · 보관 중)은 예전처럼 전부 막는다. */
    function count(q){if(q&&ready()&&!capturing())return 0;return context()?Math.max(capturing(),ready()?active().length:1):0;}
    function mark(m){if(ready()&&!capturing())active().forEach(function(r){r.blocked.forEach(function(k){m['sq:'+k]=1;});});return m;}
    // A confirmed row can still be hidden by a deletion or an outbox overlay.
    // Only the final roster model can attest to its displayed profile fields.
    var projections=new WeakMap(),lastProjection=null;
    function rememberProjection(r,observed){
      if(!root||!root.PSSync||r.pending||!r.rows||!ready()||loadedPermission==null||capturing())return;
      var n=Object.keys(observed).length;if(!n)return;
      var rows=new Map();
      for(var p of r.players){
        var k='sq:'+p.id;if(!r.confirmed[k]||r.held[k])continue;
        var profile=p.profile||{};
        rows.set(p.id,{name:p.name,strengths:profile.strengths,develop:profile.develop,
          dob:profile.dob,height:profile.height,weight:profile.weight});
      }
      projections.set(r,{owner:loaded,journal:records,rows:rows,observed:n,tombs:Object.keys(r.tombs).length});
    }
    function reportProjection(r,players){
      var sample=projections.get(r);if(!sample)return;projections.delete(r);
      var sync=root.PSSync,ws=sync.activeWsObj(),session=sync.session(),c=sample.owner;
      if(!ws||ws.kind!=='team'||ws.id!==c.wid||!session||session.uid!==c.uid||sync.dataUnlocked()!==true||
         !same(c,context())||!ready()||capturing()||records!==sample.journal||!Array.isArray(players))return;
      var s=sync.state();
      if(!s||!(s.kind==='ok'&&Number.isFinite(s.at)||s.kind==='ask'&&Number.isFinite(s.itemsProjectionAt)))return;
      var seen=new Set(),matched=0,pairs=0,profiles=0,filled=0;
      for(var p of players){
        if(p&&p.type==='target')continue;
        if(!p||!id(p.id)||p._del||seen.has(p.id))return;
        seen.add(p.id);
        var row=sample.rows.get(p.id),profile=p.profile||{};
        if(!row||row.name!==p.name||row.strengths!==profile.strengths||row.develop!==profile.develop)continue;
        matched++;
        if(row.dob===profile.dob&&row.height===profile.height&&row.weight===profile.weight){
          profiles++;
          for(var v of [row.dob,row.height,row.weight])if(Number.isFinite(v)||text(v)&&v.trim())filled++;
        }
        if(text(row.strengths)&&row.strengths.trim()&&text(row.develop)&&row.develop.trim())pairs++;
      }
      // No names, keys, notes, hashes or versions leave this function. The
      // verified journal counts refer to this device, not the team outbox.
      var meta={players:seen.size,observed:sample.observed,tombs:sample.tombs,matched:matched,pairs:pairs,held:active().length,released:resolved.size,profiles:profiles,filled:filled};
      var signature=JSON.stringify(meta);
      if(lastProjection&&same(lastProjection.owner,c)&&lastProjection.signature===signature)return;
      sync.event('items_projection',{feature:'sync',status:'ok',meta:meta});
      lastProjection={owner:c,signature:signature};return true;
    }
    // A key seen in IndexedDB but unreadable is not evidence of a missing player.
    // Keep its current screen entry and exclude it from automatic row creation.
    function project(pairs,observed,meta,result){
      for(var pair of pairs){
        var key=pair[0],pid=key.slice(3),v=pair[1],row=null;
        try{if(typeof v==='string')row=JSON.parse(v);}catch(_){row=null;}
        if(!id(pid)||!row||typeof row!=='object'||Array.isArray(row)||row.type==='target'||(!row._del&&!String(row.name||'').trim())||
           (row.id!=null&&String(row.id)!==pid)){
          result.held[key]=1;continue;
        }
        var verified=Object.prototype.hasOwnProperty.call(observed,key)&&
          meta.c[key]===observed[key]&&meta.h[key]===d.hash(v);
        if(row._del){
          if(verified&&Number.isFinite(+row._del)&&+row._del>0)result.tombs[pid]=+row._del;
          else result.held[key]=1;
        }else{
          if(!row.id)row.id=pid;
          result.players.push(row);result.n++;
          if(verified)result.confirmed[key]=1;
        }
        result.rows++;
      }
      try{rememberProjection(result,observed);}catch(_){projections.delete(result);}
      return result;
    }
    function fenced(k){
      if(!count())return false;
      if(CARRIERS.indexOf(k)>=0)return true;
      return typeof k==='string'&&k.indexOf('sq:')===0&&(capturing()>0||!ready()||active().some(function(r){return r.blocked.indexOf(k.slice(3))>=0;}));
    }
    function checkJob(job){
      if(!job||!d.current(job.owner)||d.permission()==null||(job.patch&&d.permission()!==job.permission))throw issue('items_stale_owner');
    }
    // Only merge explicit roster edits with their own outbox baseline. A new
    // keystroke can be queued before the previous one is acknowledged. Retain
    // one exact readback per player so its extra team fields survive that chain.
    var joinedRows=new Map();
    function reconcile(job,pid,authored,current,confirmed){
      try{
        var intent=job.pendingIntent,base=job.expected[pid],key='sq:'+pid;
        if(!job.patch||job.strict||job.exactBase||job.deletedIds.length||!id(pid)||!text(base)||!text(current)||
           !intent||!intent.owner||intent.owner.uid!==job.owner.uid||intent.owner.wid!==job.owner.wid||
           !ready()||fenced(key)||reviewKeys()[key])return null;
        checkJob(job);
        var matches=intent.rows.filter(function(r){return r.id===pid;});
        if(matches.length!==1)return null;
        var entry=matches[0];
        if(entry.deleted!==false||!Array.isArray(entry.sources)||JSON.stringify(entry.base)!==base||JSON.stringify(entry.player)!==authored)return null;
        var last=entry.sources[entry.sources.length-1],source=JSON.parse(last.raw);
        if(last.id!==pid||last.token!==entry.token||source.id!==pid||source.token!==entry.token||source.deleted!==false||
           JSON.stringify(source.base)!==base||JSON.stringify(source.player)!==authored)return null;
        var old=joinedRows.get(pid);
        var previous=old&&old.raw===current&&d.current(old.owner)&&old.permission===job.permission&&
           (old.authored===base||(job.history[pid]||[]).includes(old.authored));
        if(previous)base=old.authored;
        var planner=d.plan||(root&&root.PSAutosaveMerge&&root.PSAutosaveMerge.plan);
        return mergePlayer(pid,base,authored,current,planner,function(){return previous||confirmed();});
      }catch(_){return null;}
    }
    function rememberJoin(job,pid,authored,value){
      if(authored)joinedRows.set(pid,{owner:job.owner,permission:job.permission,authored:authored,raw:value});
      else joinedRows.delete(pid);
    }
    function payload(job){
      checkJob(job);var ids=Object.keys(job.expected||{}).sort(),authored=Object.create(null);
      if(!ids.length||!Array.isArray(job.players)||!Number.isSafeInteger(job.sequence)||job.sequence<1||!Number.isFinite(job.at))throw issue('items_stale_shape');
      ids.forEach(function(k){
        if(!id(k)||!raw(job.expected[k]))throw issue('items_stale_shape');
        var player=job.players.find(function(p){return p&&String(p.id)===k;});
        authored[k]=player?JSON.stringify(player):JSON.stringify({_del:job.at});
      });
      return {v:1,kind:REASON,owner:{uid:job.owner.uid,wid:job.owner.wid,seal:job.owner.seal,epoch:job.owner.epoch,signout:job.owner.signout},sequence:job.sequence,at:job.at,patch:!!job.patch,permissionHash:d.hash(job.permission||''),ids:ids,expected:JSON.parse(JSON.stringify(job.expected)),authored:authored,written:JSON.parse(JSON.stringify(job.written||[])),intent:job.pendingIntent?JSON.parse(JSON.stringify(job.pendingIntent)):null};
    }
    function decode(value,c){
      var p,b;try{p=JSON.parse(value.localRaw);b=JSON.parse(value.remoteRaw);}catch(_){throw issue('items_stale_archive');}
      if(!p||p.v!==1||p.kind!==REASON||!p.owner||p.owner.uid!==c.uid||p.owner.wid!==c.wid||!text(p.owner.seal)||!Number.isSafeInteger(p.sequence)||p.sequence<1||!Number.isFinite(p.at)||!Array.isArray(p.ids)||!p.ids.length||new Set(p.ids).size!==p.ids.length||!p.expected||!p.authored||!Array.isArray(p.written)||!b||b.v!==1||b.kind!=='items-stale-device-comparison'||b.provenance!=='device-idb'||!b.values)throw issue('items_stale_archive');
      if(Object.keys(p.expected).length!==p.ids.length||Object.keys(p.authored).length!==p.ids.length||Object.keys(b.values).length!==p.ids.length)throw issue('items_stale_archive');
      p.ids.forEach(function(k){if(!id(k)||!Object.prototype.hasOwnProperty.call(p.expected,k)||!Object.prototype.hasOwnProperty.call(p.authored,k)||!Object.prototype.hasOwnProperty.call(b.values,k)||!raw(p.expected[k])||typeof p.authored[k]!=='string'||!raw(b.values[k]))throw issue('items_stale_archive');});
      return p;
    }
    /* 3.296 — 보관 기록 읽기를 아낀다(사용자 11/15 «보류 해제 중… 1 / 896» 멈춤 · 그 기기의 선수 저장마다 flush_timeout): 예전 load 는 부를 때마다 모든 기록을
       목록(list — 본문을 다 읽어 해석)으로 한 번, 본문(read)으로 또 한 번 읽었다 — 보류 896건이면 한 번에 1,800번, 항목 하나를 푸는 데 load 가 세 번이라 사실상 멈춤.
       기록은 한 번 쓰면 바뀌지 않는다(저널은 같은 id 를 다시 쓰지 않는다). 그래서 **키 목록(ids)은 매번** 읽어 새 기록 · 지운 기록을 알고, **본문은 id 마다 한 번만** 읽어
       해석한 것을 다시 쓴다(보류 기록 → records · 해제 표식 → choiceById · 이 모듈과 무관한 기록 → ignoredIds). 다른 창이 쓴 기록도 키 목록에 나오므로 바로 줍는다.
       저널 I/O 가 실패하면 예전처럼 닫힌다(키 열거 · 새 본문 읽기가 던진다). 판정 규칙(ingest · settle)은 글자 그대로다. */
    function ingest(row,value,c,next,choices){
      if(row.k!=='scout_tool_v1')throw issue('items_stale_archive');
      if(!value||value.metadata.id!==row.id||value.metadata.reason!==row.reason)throw issue('items_stale_archive');
      if(row.reason==='items-stale-resolved'){
        var choice;try{choice=JSON.parse(value.localRaw);}catch(_){throw issue('items_stale_archive');}
        if(!choice||choice.v!==1||choice.kind!=='items-stale-resolution'||choice.choice!=='keep-current-device'||choice.uid!==c.uid||choice.wid!==c.wid||!text(choice.archiveId)||typeof choice.originalLocalRaw!=='string'||typeof choice.originalRemoteRaw!=='string'||choice.currentRaw!==value.remoteRaw)throw issue('items_stale_archive');
        choices.push({id:row.id,choice:choice});return;
      }
      var p=decode(value,c),blocked=p.ids;
      // A whole-roster snapshot may include unchanged bystanders. Exclude only
      // byte-identical, unwritten rows outside the explicit outbox receipt.
      // Keep every original ID in the archive and in the resolution CAS.
      var intent=p.intent,rows=intent&&intent.rows;
      if(p.patch===false&&!p.written.length&&intent&&intent.owner&&intent.owner.uid===c.uid&&intent.owner.wid===c.wid&&
         Array.isArray(rows)&&rows.length&&rows.every(function(x){return x&&id(x.id)&&p.ids.includes(x.id)&&Array.isArray(x.sources)&&x.sources.length;})){
        var device=JSON.parse(value.remoteRaw).values;
        blocked=p.ids.filter(function(k){
          if(rows.some(function(x){return x.id===k;})||p.expected[k]!==p.authored[k]||device[k]!==p.authored[k])return true;
          try{var player=JSON.parse(p.authored[k]);return !player||player.id!==k||player._del||!String(player.name||'').trim();}catch(_){return true;}
        });
      }
      next.push({id:row.id,payload:p,blocked:blocked,localRaw:value.localRaw,remoteRaw:value.remoteRaw});
    }
    // Legacy holds can outlive their original outbox batches. Bind the
    // absence proof to the archived receipt, separately from any retained ACK.
    function verifiedSettlement(outbox,proof,intent,current){
      if(!outbox||!outbox.settled||!proof)return false;
      if(proof.v!==2)return outbox.settled(proof,current)===true;
      current();
      var parts=outbox.reviewParts(intent);
      if(!parts.absent.length||JSON.stringify(parts.absent)!==JSON.stringify(proof.absent))return false;
      if(!parts.live)return proof.live===null;
      var sources=parts.live.rows.reduce(function(a,r){return a.concat(r.sources);},[]);
      return !!proof.live&&JSON.stringify(proof.live.sources)===JSON.stringify(sources)&&outbox.settled(proof.live,current)===true;
    }
    function load(){
      var c=context(),permission=d.permission(),ticket=++loadTicket;
      if(!same(c,loaded)||permission!==loadedPermission)joinedRows.clear();
      var work=(async function(){
      if(!c)throw issue('items_stale_owner');
      var reuse=same(c,loaded)&&permission===loadedPermission;
      if(!reuse)loaded=null;
      function loadCurrent(){guard(c);if(d.permission()!==permission)throw issue('items_stale_owner');}
      var journal=d.journal(c.wid),next=[],choices=[],seen=new Set();
      var prev=new Map(),cachedChoices=reuse?choiceById:new Map(),ignored=reuse?new Set(ignoredIds):new Set();
      if(reuse)records.forEach(function(r){prev.set(r.id,r);});
      if(typeof journal.ids==='function'){
        var ids=await journal.ids(c);loadCurrent();
        for(var id of ids){
          seen.add(id);
          if(prev.has(id)){next.push(prev.get(id));continue;}
          if(cachedChoices.has(id)){choices.push({id:id,choice:cachedChoices.get(id)});continue;}
          if(ignored.has(id))continue;
          var value=await journal.read(c,id,true);loadCurrent();
          // The permission-aware journal returns false for an unreadable record and null for a missing one.
          if(value===false){ignored.add(id);continue;}
          if(!value)throw issue('items_stale_archive');
          if(value.metadata.reason!==REASON&&value.metadata.reason!=='items-stale-resolved'){ignored.add(id);continue;}
          ingest(value.metadata,value,c,next,choices);
        }
      }else{
        var list=await journal.list(c);loadCurrent();
        for(var row of list){
          if(row.reason!==REASON&&row.reason!=='items-stale-resolved')continue;
          seen.add(row.id);
          if(prev.has(row.id)){next.push(prev.get(row.id));continue;}
          if(cachedChoices.has(row.id)){choices.push({id:row.id,choice:cachedChoices.get(row.id)});continue;}
          var v2=await journal.read(c,row.id);loadCurrent();
          ingest(row,v2,c,next,choices);
        }
      }
      ignored.forEach(function(id){if(!seen.has(id))ignored.delete(id);});
      // A long series of historical retries can reference the same outbox
      // proof. Share verification only within this synchronous pass.
      var checked=new Set(),absent=new Set(),byId=new Map(next.map(function(r){return [r.id,r];})),retired=new Set();choices.forEach(function(ch){var choice=ch.choice;
        var r=byId.get(choice.archiveId);
        if(!r||r.localRaw!==choice.originalLocalRaw||r.remoteRaw!==choice.originalRemoteRaw)throw issue('items_stale_archive');
        if(r.payload.intent){
          var settlement=choice.settlement,legacy=settlement&&settlement.v===2;
          var proof=JSON.stringify(legacy?[settlement,r.payload.intent]:settlement);
          if(!checked.has(proof)){
            if(!verifiedSettlement(outboxFor(),settlement,r.payload.intent,function(){loadCurrent();return true;}))throw issue('items_stale_archive');
            if(legacy)settlement.absent.forEach(function(k){absent.add(k);});
            checked.add(proof);
          }
        }
        retired.add(r.id);
      });
      // The rescue store can contain batches not yet promoted to localStorage.
      if(absent.size){
        var diskKeys=await d.storage.keys('ps_roster_pending_v1:');
        if(diskKeys.some(function(k){return absent.has(k);}))throw issue('items_stale_archive');
      }
      loadCurrent();
      if(ticket!==loadTicket){
        var joined;do{joined=latestLoad;await joined;loadCurrent();}while(joined!==latestLoad);
        if(!ready())throw issue('items_stale_changed');return active().length;
      }
      records=next;resolved=retired;choiceById=new Map(choices.map(function(ch){return [ch.id,ch.choice];}));ignoredIds=ignored;loadedPermission=permission;loaded=c;readyNotice(c);return active().length;
      })().catch(function(e){if(ticket===loadTicket&&same(c,context()))loaded=null;throw e;});latestLoad=work;return work;
    }
    function signature(job){return JSON.stringify(payload(job));}
    /* 3.295 — 증서(certificate)는 원문 글자 그대로이거나, 쓴 행이 없는(written 빈) 같은 요청(sameRequest)을 기존 보관에 맞춘 것일 수 있다.
       같은 요청을 다시 올린 작업(새 sequence · at — 선수단 화면의 재시도 폐쇄)이 배경 회차마다 보관을 하나 더 만들지 않는다. 행을 일부 쓴 작업은 그 흔적(written)이 새 보관에 남아야 하므로 예전 그대로. */
    function skip(job){
      try{
        var proof=certificates.get(job);if(!proof||!ready())return false;checkJob(job);
        var r=records.find(function(r){return r.localRaw===proof;});if(!r)return false;
        var body=signature(job);if(proof===body)return true;
        var p=JSON.parse(body);return !p.written.length&&sameRequest(r,body,p);
      }catch(_){return false;}
    }
    /* 같은 요청: 원문 그대로이거나, 같은 기기 묶음 영수증(intent)에 같은 선수들의 같은 입력(authored) */
    function sameRequest(r,body,p){return r.localRaw===body||!!p.intent&&JSON.stringify(p.intent)===JSON.stringify(r.payload.intent)&&p.ids.every(function(k){return r.payload.ids.indexOf(k)>=0&&p.authored[k]===r.payload.authored[k];});}
    function retired(job){
      try{
        if(!ready())return false;
        var body=signature(job),p=JSON.parse(body);
        return records.some(function(r){return resolved.has(r.id)&&sameRequest(r,body,p);});
      }catch(_){return false;}
    }
    /* 3.295 — 이 요청이 이미 활성 보관(아직 사람이 고르지 않은 items-stale-device)에 있다. 원문은 journal 에 불변으로, 영수증은 기기 묶음에 있어
       기기에 안전하다 — 다시 올리는 쪽(선수단 화면의 rosterSaveRows)은 실패 대신 held 로 끝낸다. 보관 원문 · 승자 선택 · 서버 기준은 건드리지 않는다. */
    function archived(job){
      try{
        if(!ready())return false;
        var body=signature(job),p=JSON.parse(body);
        return records.some(function(r){return !resolved.has(r.id)&&sameRequest(r,body,p);});
      }catch(_){return false;}
    }
    /* 3.295 — 기기 묶음 영수증(read() 의 rows)이 모두 활성 보관의 영수증 안에 있다: 행마다 그 선수의 보관 영수증 행이 같은 마지막 판(token)이고
       행의 모든 출처(key · id · token)를 담고 있어야 한다. 새 묶음(새 출처)이 하나라도 있으면 «올릴 차례의 변경»이라 거짓. 모르면(안 읽힘 · 빈 영수증) 거짓. */
    function held(receipt){
      try{
        if(!ready())return false;
        var rows=receipt&&Array.isArray(receipt.rows)?receipt.rows:null;if(!rows||!rows.length)return false;
        var intents=active().map(function(r){return r.payload.intent;}).filter(function(i){return i&&Array.isArray(i.rows);});
        if(!intents.length)return false;
        return rows.every(function(row){
          if(!row||!id(row.id)||!Array.isArray(row.sources)||!row.sources.length||typeof row.token!=='string')return false;
          return intents.some(function(i){
            var mine=i.rows.find(function(x){return x&&x.id===row.id;});
            if(!mine||mine.token!==row.token||!Array.isArray(mine.sources))return false;
            return row.sources.every(function(s){return !!s&&mine.sources.some(function(t){return !!t&&t.key===s.key&&t.id===s.id&&t.token===s.token;});});
          });
        });
      }catch(_){return false;}
    }
    async function readRows(ids,c,current){
      var out=Object.create(null);
      for(var k of ids){current();var v=await d.storage.get('sq:'+k);guard(c);current();v=v&&v.value!=null?v.value:null;if(!raw(v))throw issue('items_stale_shape');out[k]=v;}
      return out;
    }
    function capture(job,error){
      var captureContext=context(),scope=captureContext&&JSON.stringify(captureContext);
      if(scope)captures.set(scope,(captures.get(scope)||0)+1);
      var run=tail.catch(function(){}).then(async function(){
        if(!error||error.psItemsJob!==job||!['items_write_stale_job','items_stale_review'].includes(error.psStage))throw error||issue('items_stale_shape');
        var c=context();if(!c)throw issue('items_stale_owner');
        var localRaw=signature(job),p=JSON.parse(localRaw),journal=d.journal(c.wid);
        function current(){guard(c);checkJob(job);if(signature(job)!==localRaw)throw issue('items_stale_changed');}
        current();
        await load();current();
        var existing=records.find(function(r){return r.localRaw===localRaw;})||(p.written.length?null:records.find(function(r){return !resolved.has(r.id)&&sameRequest(r,localRaw,p);}));
        if(existing){certificates.set(job,existing.localRaw);return {id:existing.id,reason:REASON};}
        var values=await readRows(p.ids,c,current),remoteRaw=JSON.stringify({v:1,kind:'items-stale-device-comparison',provenance:'device-idb',values:values});
        var archived=await journal.archive(c,'scout_tool_v1',localRaw,remoteRaw,0,REASON);current();
        var value=await journal.read(c,archived.id);current();
        if(!value||value.localRaw!==localRaw||value.remoteRaw!==remoteRaw||value.metadata.reason!==REASON)throw issue('items_stale_archive');
        decode(value,c);
        if(JSON.stringify(await readRows(p.ids,c,current))!==JSON.stringify(values))throw issue('items_stale_changed');
        await load();current();
        if(!records.some(function(r){return r.id===archived.id&&r.localRaw===localRaw&&r.remoteRaw===remoteRaw;}))throw issue('items_stale_archive');
        certificates.set(job,localRaw);return archived;
      });
      var final=run.then(function(v){if(scope)captures.set(scope,captures.get(scope)-1);return v;},function(e){if(scope)captures.set(scope,captures.get(scope)-1);if(same(captureContext,context()))loaded=null;throw e;});
      tail=final;return final;
    }
    async function before(job){
      checkJob(job);await load();checkJob(job);if(retired(job))return true;
      if(Object.keys(job.expected||{}).some(function(k){return fenced('sq:'+k);})){var e=issue('items_stale_review');e.psItemsJob=job;throw e;}
    }
    async function background(flush){
      await load();
      try{return await flush();}
      catch(e){
        if(!e||!e.psItemsJob||!['items_write_stale_job','items_stale_review'].includes(e.psStage))throw e;
        await capture(e.psItemsJob,e);return {held:true,quarantined:true};
      }
    }
    function keys(){
      if(!count())return [];
      var out=CARRIERS.slice();active().forEach(function(r){r.blocked.forEach(function(k){if(out.indexOf('sq:'+k)<0)out.push('sq:'+k);});});return out;
    }
    function hold(k,list){if(!fenced(k))return false;if(list.indexOf(k)<0)list.push(k);return true;}
    async function foreground(flush){await load();if(count())throw issue('items_stale_review');return flush();}
    function state(s){
      var n=count();if(!n||!s||s.kind==='off')return s;
      var out=Object.assign({},s,{n:Math.max(+s.n||0,n),review:(+s.review||0)+(ready()?n:0)});
      if(s.kind==='bad')return out;
      if(capturing()){out.kind='busy';out.text='선수 입력 원문 보관 중';return out;}
      out.kind=ready()?'ask':'wait';out.reason='items_stale_review';out.itemsHeld=ready()?n:0;out.text=ready()?'선수 입력 확인이 필요해요 · '+n+'건':'보관된 선수 입력 확인 중';return out;
    }
    // Only the active workspace's verified journal can identify live holds.
    // Keep the archive accessible for export even if resolution cannot be verified.
    // Finish archiving pending keystrokes before presenting a review. Keep the
    // originals readable even if a non-review write fails during this step.
    async function reviewList(list,flush){
      var c=context(),incomplete=false;
      if(flush){
        try{await flush(true);}catch(_){incomplete=true;}
        guard(c);
      }
      var rows=await reviews(await list());
      if(incomplete)rows.forEach(function(row){
        if(row.itemsReview==='held')row.itemsReview='unknown';
        row.archiveIncomplete=true;
      });
      return rows;
    }
    // The journal stores one immutable record per edit, including partial
    // keystrokes. Return only the last explicit change to each measurement.
    // A newer clear or incomplete value must supersede an older suggestion.
    async function releasedProfiles(scope){
      var c=context(),permission=d.permission();
      if(!c||permission==null||c.uid!==scope.uid||c.wid!==scope.wid)throw issue('items_stale_owner');
      await load();guard(c);
      if(permission!==d.permission()||!ready()||count())throw issue('items_stale_review');
      var byField=new Map();
      for(var record of records){
        if(!resolved.has(record.id))continue;
        var p=record.payload;
        if(p.intent&&(p.intent.owner?.uid!==c.uid||p.intent.owner?.wid!==c.wid))throw issue('items_stale_owner');
        for(var k of record.blocked){
          // Repeated edits may share one empty base. A targeted clear can
          // return exactly to that base. Ignore bystanders in full snapshots.
          var targeted=Array.isArray(p.intent?.rows)?p.intent.rows.some(function(row){return row?.id===k;}):p.patch===true;
          if(!targeted&&p.authored[k]===p.expected[k])continue;
          var a=JSON.parse(p.authored[k]),b=JSON.parse(p.expected[k]);
          if(!a||a.id!==k||a._del||a.grad||a.type==='target'||!text(a.name)||!a.name.trim()||
             b&&(b.id!==k||b.name!==a.name||b._del||b.grad||b.type==='target'))continue;
          for(var field of ['dob','height','weight']){
            var value=a.profile?.[field];
            if(value===b?.profile?.[field]&&!(targeted&&(value===''||value===null)))continue;
            var key=JSON.stringify([k,field]),old=byField.get(key);
            if(!old||p.at>old.at||p.at===old.at&&p.sequence>old.sequence){
              byField.set(key,{at:p.at,sequence:p.sequence,note:{id:k,name:a.name,field:field,value:value}});
            }else if(p.at===old.at&&p.sequence===old.sequence&&
              (old.note?.value!==value||old.note?.name!==a.name))old.note=null;
          }
        }
      }
      return Array.from(byField.values(),v=>v.note).filter(n=>n&&text(n.value)&&n.value.trim());
    }
    var noteSources=new WeakMap();
    // Restoring one field is a separate, explicit edit. Both reads must agree
    // with confirmed team rows. Never replay the archived player or a roster.
    async function restoreNote(note,live){
      var source=noteSources.get(note),items=root&&root.PSItems,sync=root&&root.PSSync;
      if(!source||!items||!sync||source.raw!==JSON.stringify(note))throw issue('items_stale_changed');
      function current(){
        guard(source.ctx);selection(live);
        if(d.permission()==null||d.permission()!==source.permission||!sync.dataUnlocked()||!items.active())throw issue('items_stale_owner');
      }
      var key='sq:'+note.id;
      async function confirmed(afterWrite){
        current();
        var round=await sync.syncNow('items-note-review');
        current();
        if(!round||round.error||round.skip||round.noauth||round.offline||round.locked||round.nows)throw issue('items_stale_review');
        var rows=await items.readAll();
        current();
        if(!rows||rows.pending||rows.held[key]||!resolved.has(source.id)||fenced(key))throw issue('items_stale_review');
        // The push advances the revision after this round's metadata read.
        // Read once more to observe that revision without repeating the edit.
        if(!rows.confirmed[key]&&afterWrite)return confirmed(false);
        if(!rows.confirmed[key])throw issue('items_stale_review');
        var player=rows.players.find(function(p){return p.id===note.id;});
        if(!player||player.name!==note.name||player._del||player.type==='target'||
           (player.profile!=null&&(typeof player.profile!=='object'||Array.isArray(player.profile))))throw issue('items_stale_changed');
        return player;
      }
      current();
      var orig=await d.journal(source.ctx.wid).read(source.ctx,source.id);
      current();
      if(!orig||orig.localRaw!==source.localRaw||orig.remoteRaw!==source.remoteRaw)throw issue('items_stale_archive');
      var base=await confirmed(),value=base.profile&&base.profile[note.field];
      if(value===note.value)return 'same';
      if(value!=null&&value!=='')return 'occupied';
      var box=outboxFor(),prefix=box.read().key;
      if(!prefix||(await d.storage.keys(prefix)).some(function(k){return k.startsWith(prefix);}))throw issue('items_stale_review');
      current();
      if(box.read().rows.some(function(r){return r.id===note.id;}))throw issue('items_stale_review');
      var change=Object.assign({},base,{profile:Object.assign({},base.profile)});
      change.profile[note.field]=note.value;
      await items.writeReady([change],{changedIds:[note.id],basePlayers:[base],exactBase:true});
      try{
        var saved=await confirmed(true);
        return saved.profile&&saved.profile[note.field]===note.value?'saved':'pending';
      }catch(_){return 'pending';}
    }
    async function reviews(rows){
      var c=context(),permission=d.permission();
      if(!c||!rows.some(function(r){return r.reason===REASON;}))return rows;
      var known=new Map();
      try{await load();if(ready())records.forEach(function(r){known.set(r.id,r);});}
      catch(_){known.clear();}
      guard(c);if(d.permission()!==permission)throw issue('items_stale_owner');
      return rows.map(function(row){
        if(row.reason!==REASON)return row;
        var status='unknown';
        if(row.wid===c.wid&&known.has(row.id))status=resolved.has(row.id)?'resolved':permission==null?'readonly':'held';
        var result=Object.assign({},row,{itemsReview:status});
        // Provide only changed profile text for this workspace's editable archive.
        // A review keeps the IDB copy, so an unsent note may exist only here.
        if(permission!=null&&(status==='held'||status==='resolved')){
          var record=known.get(row.id),p=record.payload;
          record.blocked.forEach(function(k){
            if(p.authored[k]===p.expected[k])return;
            try{
              var a=JSON.parse(p.authored[k]),b=JSON.parse(p.expected[k]);
              if(!a||a.id!==k||!a.profile||a._del)return;
              ['strengths','develop'].forEach(function(field){
                var value=a.profile[field];
                if(typeof value!=='string'||!value.trim()||b&&b.profile&&b.profile[field]===value)return;
                if(!result.notes)result.notes=[];
                var note={id:k,name:String(a.name||''),field:field,value:value};
                noteSources.set(note,{ctx:c,permission:permission,id:row.id,raw:JSON.stringify(note),localRaw:record.localRaw,remoteRaw:record.remoteRaw});
                result.noteTime=p.at;result.noteSequence=p.sequence;
                result.notes.push(note);
              });
            }catch(_){result.notesUnavailable=true;}
          });
        }
        return result;
      });
    }
    function selection(current){if(typeof current!=='function'||current()!==true)throw issue('items_stale_changed');}
    function chosen(row,value){
      var r=records.find(function(r){return row&&r.id===row.id;});
      if(!r||row.reason!==REASON||row.k!=='scout_tool_v1'||row.wid&&row.wid!==context().wid||!value||value.metadata.id!==r.id||value.metadata.reason!==REASON||value.metadata.k!==row.k||value.localRaw!==r.localRaw||value.remoteRaw!==r.remoteRaw)throw issue('items_stale_changed');return r;
    }
    // Coalesce only requests waiting for the next scan. A caller that has
    // just committed a receipt must never join an already-started scan.
    var queuedReview=null;
    function reviewLoad(){
      if(!queuedReview)queuedReview=new Promise(function(resolve){
        setTimeout(function(){queuedReview=null;resolve(load());},0);
      });
      return queuedReview;
    }
    async function prepare(row,value,currentSelection){
      selection(currentSelection);var c=context(),permission=d.permission();if(!c||permission==null)throw issue('items_stale_owner');
      await reviewLoad();guard(c);selection(currentSelection);if(d.permission()!==permission)throw issue('items_stale_owner');
      var r=chosen(row,value);if(resolved.has(r.id))return {resolved:true};
      function current(){guard(c);selection(currentSelection);if(d.permission()!==permission)throw issue('items_stale_owner');}
      var values=await readRows(r.payload.ids,c,current),J=d.createJournal||root&&root.PSAutoSaveJournal&&root.PSAutoSaveJournal.create;
      var prefix=d.journalPrefix||root&&root.PSAutoSaveJournal&&root.PSAutoSaveJournal.PREFIX;
      if(typeof J!=='function'||!text(prefix))throw issue('items_stale_module');
      var sourceKey=prefix+encodeURIComponent(c.uid)+':'+encodeURIComponent(c.wid)+':archive:'+r.id;
      var source=await d.storage.get(sourceKey);current();if(!source||typeof source.value!=='string')throw issue('items_stale_archive');
      var parsed;try{parsed=JSON.parse(source.value);}catch(_){throw issue('items_stale_archive');}
      if(parsed.localRaw!==r.localRaw||parsed.remoteRaw!==r.remoteRaw||parsed.id!==r.id)throw issue('items_stale_archive');
      var currentRaw=JSON.stringify({provenance:'device-idb',values:values}),view={token:r.id,currentRaw:currentRaw};
      prepared.set(view,{ctx:c,permission:permission,id:r.id,localRaw:r.localRaw,remoteRaw:r.remoteRaw,currentRaw:currentRaw,values:values,sourceKey:sourceKey,sourceRaw:source.value,createJournal:J,used:false});return view;
    }
    async function resolve(row,value,view,currentSelection){
      var p=prepared.get(view);if(!p||p.used)throw issue('items_stale_changed');p.used=true;
      function current(){guard(p.ctx);selection(currentSelection);if(d.permission()!==p.permission||view.currentRaw!==p.currentRaw)throw issue('items_stale_changed');}
      current();await reviewLoad();current();var r=chosen(row,value);
      if(r.id!==p.id||r.localRaw!==p.localRaw||r.remoteRaw!==p.remoteRaw||resolved.has(p.id))throw issue('items_stale_changed');
      if(JSON.stringify(await readRows(r.payload.ids,p.ctx,current))!==JSON.stringify(p.values))throw issue('items_stale_changed');
      if(typeof d.storage.setIfValues!=='function')throw issue('items_stale_module');
      var checks=Object.create(null);r.payload.ids.forEach(function(k){checks['sq:'+k]=p.values[k];});checks[p.sourceKey]=p.sourceRaw;
      var settlement=null,outbox=null;
      if(r.payload.intent){
        outbox=outboxFor();
        if(!outbox||!outbox.settle||!outbox.settled)throw issue('items_stale_module');
        var parts=outbox.reviewParts&&outbox.reviewParts(r.payload.intent);
        if(parts&&parts.absent.length){
          for(var key of parts.absent){
            current();
            if(await (d.storage.peek||d.storage.get).call(d.storage,key))throw issue('items_stale_changed');
            checks[key]=null;
          }
          current();
          settlement={v:2,absent:parts.absent,live:parts.live?outbox.settle(parts.live,current):null};
        }else settlement=outbox.settle(r.payload.intent,current);
        if(!verifiedSettlement(outbox,settlement,r.payload.intent,current))throw issue('items_stale_changed');
      }
      var adapter={get:function(k){return d.storage.get(k);},keys:function(k){return d.storage.keys(k);},set:function(k,raw,journalCurrent){
        return d.storage.setIfValues(k,null,raw,checks,function(){current();journalCurrent();if(settlement&&!verifiedSettlement(outbox,settlement,r.payload.intent,current))throw issue('items_stale_changed');return true;});
      }};
      var journal=p.createJournal({storage:adapter,context:context,hash:d.hash});
      var localRaw=JSON.stringify({v:1,kind:'items-stale-resolution',choice:'keep-current-device',uid:p.ctx.uid,wid:p.ctx.wid,archiveId:p.id,originalLocalRaw:p.localRaw,originalRemoteRaw:p.remoteRaw,currentRaw:p.currentRaw,settlement:settlement});
      var receipt=await journal.archive(p.ctx,'scout_tool_v1',localRaw,p.currentRaw,0,'items-stale-resolved');
      var verified=await journal.read(p.ctx,receipt.id);current();
      if(!verified||verified.localRaw!==localRaw||verified.remoteRaw!==p.currentRaw)throw issue('items_stale_archive');
      await reviewLoad();current();if(!resolved.has(p.id))throw issue('items_stale_archive');
      return {resolved:true};
    }
    var api={reconcile:reconcile,rememberJoin:rememberJoin,load:load,capture:capture,background:background,foreground:foreground,before:before,skip:skip,retired:retired,archived:archived,held:held,count:count,mark:mark,project:project,reviewKeys:reviewKeys,fenced:fenced,hold:hold,keys:keys,state:state,reviews:reviews,prepare:prepare,resolve:resolve};
    api.addsLabel=addsLabel;api.releasedProfiles=releasedProfiles;
    api.reviewList=reviewList;api.restoreNote=restoreNote;api.reportProjection=reportProjection;
    // Use the same permission-aware archive reader, preparation and guarded
    // receipt path as explicit review. No raw journal handle on the public API.
    if(root&&root.PSApprovedRelease)root.PSApprovedRelease.mount(root,function(uid,wid){
      var c=context(),permission=d.permission();
      if(!c||c.uid!==uid||c.wid!==wid||permission==null||!ready()||capturing())return null;
      var journal=d.journal(c.wid);
      function current(){
        try{return same(c,context())&&ready()&&!capturing()&&d.permission()===permission;}
        catch(_){return false;}
      }
      async function snapshot(){
        await load();
        if(!current())throw issue('items_stale_owner');
        var rows=await journal.list(c);
        if(!current())throw issue('items_stale_owner');
        var receipts=new Map();
        choiceById.forEach(function(choice,id){receipts.set(id,choice.archiveId);});
        return {rows:rows,receipts:receipts,resolved:new Set(resolved)};
      }
      return {current:current,snapshot:snapshot,read:function(id){return journal.read(c,id);},prepare:prepare,resolve:resolve};
    });
    latest=api;return api;
  }
  function releasedProfiles(scope){
    if(!latest||!root?.PSSync?.dataUnlocked())throw issue('items_stale_owner');
    return latest.releasedProfiles(scope);
  }
  return {releasedProfiles:releasedProfiles,create:create,REASON:REASON,CARRIERS:CARRIERS,watchProjection:watchProjection,reportProjection:reportProjection,held:latestHeld,archived:latestArchived,splitReceipt:splitReceipt};
});
