/* Durable, owner-scoped roster edits. Immutable batches prevent a late ACK in
 * another tab from replacing a newer draft. This module never sends data. */
(function(root,factory){var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.PSRosterOutbox=api;
  /* 3.253 — 앱을 열 때 맨 위 창(셸)에서 한 번, 선수단 화면이 부팅하기 전에 사이 묶음을 지운다. 작은 저장소가 묶음으로 가득 찬 기기는
     선수단 화면이 서버 명단을 작은 저장소에 쓰지 못해 부팅을 못 했다 — 저장 · 확인 때의 정리만으로는 그 기기에 닿지 않는다.
     지우기만 하므로 가득 찬 저장소에서도 돈다. 지운 양은 15초 뒤 사용 기록(roster_outbox_reclaimed)으로 남는다(개수 · KB 만). */
  try{if(root&&root.top===root&&root.localStorage){var done=api.reclaimAll(root.localStorage);
    if(done.removed)root.setTimeout(function(){try{var S=root.PSSync;if(S&&S.event)S.event('roster_outbox_reclaimed',{status:'ok',meta:{n:done.removed,kb:Math.round(done.before/1024),left:Math.round(done.after/1024)}});}catch(_){}},15000);}}catch(_){}
})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  var PREFIX='ps_roster_pending_v1:',own=Function.call.bind(Object.prototype.hasOwnProperty);
  function object(v){return v!==null&&typeof v==='object'&&!Array.isArray(v);}
  function fail(message){throw new Error(message);}
  function id(v){return typeof v==='string'&&v.length>0&&v.length<=512&&!/[\u0000-\u001f\u007f]/.test(v);}
  function copy(v){
    var raw=JSON.stringify(v,function(k,x){if(typeof x==='undefined'||typeof x==='function'||typeof x==='symbol'||typeof x==='bigint'||typeof x==='number'&&!Number.isFinite(x))fail('선수 기록을 JSON으로 보관할 수 없습니다');return x;});
    if(typeof raw!=='string')fail('선수 기록 원문이 없습니다');return JSON.parse(raw);
  }
  function player(v,pid){return object(v)&&id(v.id)&&v.id===pid&&v.type!=='target'&&!v._del;}
  function roster(players){
    if(!Array.isArray(players))fail('선수 명단 형식을 확인할 수 없습니다');
    var map=Object.create(null);players.forEach(function(p){if(!object(p)||!id(p.id)||own(map,p.id))fail('선수 식별자가 없거나 중복되었습니다');if(p.type==='target')return;var clean=copy(p);if(!player(clean,clean.id))fail('보관할 선수 원문이 올바르지 않습니다');map[clean.id]=clean;});return map;
  }
  function history(rows){var seen=Object.create(null),out=[];(rows||[]).forEach(function(p){var raw=JSON.stringify(p);if(!seen[raw]){seen[raw]=1;out.push(copy(p));}});return out;}
  function token(){
    var random='';if(typeof crypto!=='undefined'&&crypto.getRandomValues){var a=new Uint32Array(4);crypto.getRandomValues(a);random=Array.from(a,function(x){return x.toString(36);}).join('-');}
    else random=Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
    return Date.now().toString(36)+'-'+random;
  }
  function create(options){
    options=options||{};var storage=options.storage,ownerOf=options.owner;
    /* 3.253 — 정리(prune)가 지워도 되는 묶음 · 믿어도 되는 묶음을 감싼 쪽(roster-pending)이 알려 준다. 혼자 쓰일 땐 둘 다 참이고 스스로 정리한다. */
    var durableKey=typeof options.durable==='function'?options.durable:function(){return true;};
    var removableKey=typeof options.removable==='function'?options.removable:function(){return true;};
    var selfPrune=options.prune!==false;
    if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||typeof storage.removeItem!=='function'||typeof storage.key!=='function'||typeof ownerOf!=='function')fail('선수 변경 보관함을 준비하지 못했습니다');
    function context(){var o=ownerOf();if(o==null)return null;if(!object(o)||!id(o.uid)||!id(o.wid))fail('선수 변경의 계정과 팀을 확인할 수 없습니다');return {uid:o.uid,wid:o.wid,prefix:PREFIX+encodeURIComponent(o.uid)+':'+encodeURIComponent(o.wid)+':'};}
    function guard(c){var now=context();if(!c||!now||now.prefix!==c.prefix)fail('계정이나 팀이 바뀌어 선수 변경 보관을 중단했습니다');}
    function empty(c){return {owner:c?{uid:c.uid,wid:c.wid}:null,key:c?c.prefix:null,keys:[],rows:[]};}
    function names(c){var out=[];for(var i=0;i<storage.length;i++){var k=storage.key(i);if(typeof k==='string'&&k.indexOf(c.prefix)===0)out.push(k);}guard(c);return out.sort();}
    function validKey(c,k,kind){return typeof k==='string'&&k.indexOf(c.prefix+kind+':')===0&&/^[a-z0-9-]+$/.test(k.slice((c.prefix+kind+':').length));}
    function parse(c,key,raw){
      var d;try{d=JSON.parse(raw);}catch(_){fail('보관된 선수 변경 원문을 읽을 수 없습니다');}
      if(!object(d)||d.v!==1||d.uid!==c.uid||d.wid!==c.wid||(d.kind!=='batch'&&d.kind!=='ack')||!validKey(c,key,d.kind==='batch'?'b':'a')||key!==c.prefix+(d.kind==='batch'?'b:':'a:')+d.token)fail('보관된 선수 변경의 소유자 또는 형식이 다릅니다');
      if(d.kind==='batch'){
        if(!Number.isSafeInteger(d.seq)||d.seq<1||!Array.isArray(d.rows)||!d.rows.length)fail('보관된 선수 변경 묶음이 올바르지 않습니다');
        var seen=Object.create(null);d.rows.forEach(function(r,i){if(!object(r)||!id(r.id)||own(seen,r.id)||r.token!==d.token+':'+i||typeof r.deleted!=='boolean'||(r.base!==null&&!player(r.base,r.id))||(r.deleted?r.player!==null:!player(r.player,r.id))||(r.history!==undefined&&(!Array.isArray(r.history)||r.history.some(function(p){return !player(p,r.id);}))))fail('보관된 선수 변경 행이 올바르지 않습니다');seen[r.id]=1;});
      }else{
        if(!Array.isArray(d.sources)||!d.sources.length||(d.retain!==undefined&&d.retain!==true))fail('선수 변경 확인 기록이 올바르지 않습니다');
        d.sources.forEach(function(s){if(!object(s)||!validKey(c,s.key,'b')||!id(s.id)||typeof s.token!=='string'||!s.token)fail('선수 변경 확인 대상이 올바르지 않습니다');});
      }
      return d;
    }
    function scan(c){
      // A second exact read prevents a concurrent tab's ACK/cleanup from making
      // a half-read snapshot look like an older pending draft.
      for(var attempt=0;attempt<4;attempt++){
        var keys=names(c),raws=keys.map(function(k){return storage.getItem(k);});guard(c);
        var later=names(c);if(JSON.stringify(keys)!==JSON.stringify(later))continue;
        if(keys.some(function(k,i){return storage.getItem(k)!==raws[i];}))continue;
        guard(c);var docs=[];keys.forEach(function(k,i){if(raws[i]!==null)docs.push({key:k,raw:raws[i],doc:parse(c,k,raws[i])});});return docs;
      }
      fail('다른 창에서 선수 변경을 보관 중입니다. 다시 시도해 주세요');
    }
    function mark(source){return JSON.stringify([source.key,source.id,source.token]);}
    function state(c){
      var docs=scan(c),acked=Object.create(null),maxSeq=0,by=Object.create(null),order=[];
      docs.forEach(function(x){if(x.doc.kind==='ack')x.doc.sources.forEach(function(s){acked[mark(s)]=1;});else maxSeq=Math.max(maxSeq,x.doc.seq);});
      docs.filter(function(x){return x.doc.kind==='batch';}).sort(function(a,b){return a.doc.seq-b.doc.seq||(a.doc.token<b.doc.token?-1:a.doc.token>b.doc.token?1:0);}).forEach(function(x){x.doc.rows.forEach(function(r){
        var source={key:x.key,id:r.id,token:r.token,raw:JSON.stringify(r)};if(acked[mark(source)])return;
        var previous=by[r.id];if(!previous){previous={id:r.id,base:copy(r.base),player:null,deleted:false,token:r.token,history:[],sources:[]};by[r.id]=previous;order.push(r.id);}
        previous.history=history(previous.history.concat(previous.player?[previous.player]:[],r.history||[]));
        previous.player=copy(r.player);previous.deleted=r.deleted;previous.token=r.token;previous.sources.push(source);
      });});
      guard(c);return {docs:docs,acked:acked,maxSeq:maxSeq,rows:order.map(function(pid){return by[pid];})};
    }
    function receipt(c,rows){var out=empty(c),seen=Object.create(null);out.rows=copy(rows);rows.forEach(function(r){r.sources.forEach(function(s){if(!seen[s.key]){seen[s.key]=1;out.keys.push(s.key);}});});return out;}
    function write(c,kind,make){
      guard(c);var t,k;for(var i=0;i<8;i++){t=token();k=c.prefix+kind+':'+t;if(storage.getItem(k)===null)break;}if(storage.getItem(k)!==null)fail('선수 변경 보관 키를 만들지 못했습니다');
      var doc=make(t),raw=JSON.stringify(doc);guard(c);storage.setItem(k,raw);guard(c);if(storage.getItem(k)!==raw)fail('선수 변경이 기기에 보관되었는지 확인하지 못했습니다');return {key:k,doc:doc};
    }
    function read(){var c=context();return c?receipt(c,state(c).rows):empty(null);}
    function stage(input){
      var c=context();if(!c)fail('선수 변경을 보관할 계정과 팀이 없습니다');
      input=input||{};var players=roster(input.players),base=roster(input.basePlayers),changed=input.changedIds,deleted=input.deletedIds;
      if(!Array.isArray(changed)||!Array.isArray(deleted))fail('변경한 선수 목록을 확인할 수 없습니다');
      var wanted=Object.create(null),ids=[];changed.forEach(function(pid){if(!id(pid)||own(wanted,pid)||!own(players,pid))fail('변경한 선수와 보관 원문이 다릅니다');wanted[pid]=false;ids.push(pid);});
      deleted.forEach(function(pid){if(!id(pid)||own(wanted,pid)||own(players,pid))fail('삭제할 선수와 남길 명단이 다릅니다');wanted[pid]=true;ids.push(pid);});
      if(!ids.length)return empty(c);
      if(selfPrune){try{prune(c);}catch(_){}}
      var current=state(c),pending=Object.create(null);current.rows.forEach(function(r){pending[r.id]=r;});
      if(current.maxSeq>=Number.MAX_SAFE_INTEGER)fail('선수 변경 보관 순서를 확인할 수 없습니다');
      /* 3.253 — 아직 안 올라간 마지막 판과 같은 선수는 새 묶음에 다시 쓰지 않는다. 서버 저장이 막혀 기준이 안 바뀌면 저장할 때마다
         같은 선수들이 같은 내용(+ 이전 판 기록 전부)으로 새 묶음에 쌓여 작은 저장소 10MB 를 채웠다(제보 e6fc5d26 — 묶음 9.9MB). */
      var same=Object.create(null),fresh=ids.filter(function(pid){
        var r=pending[pid];if(!r||r.deleted!==wanted[pid])return true;
        if(JSON.stringify(r.player)!==JSON.stringify(wanted[pid]?null:players[pid]))return true;
        same[pid]=true;return false;
      });
      /* 3.257 — 다시 쓰지 않은 선수의 영수증은 새 묶음이 적었을 이전 판 기록(마지막 판 포함)을 그대로 싣는다. 이 기록은 선수 행 쓰기의
         «이 기기가 쓴 판»(sync.js itemsWritePreimage)이라, 빠지면 앞 저장이 기기 행에 이미 쓴 같은 판을 남의 판으로 본다. 확인 표시(ack)는 sources 만 본다. */
      function reused(pid){var r=pending[pid],o={};Object.keys(r).forEach(function(k){o[k]=r[k];});o.history=history((r.history||[]).concat(r.player?[r.player]:[]));return o;}
      if(!fresh.length)return receipt(c,ids.map(reused));
      ids=fresh;
      var batch=write(c,'b',function(t){return {v:1,kind:'batch',uid:c.uid,wid:c.wid,token:t,seq:current.maxSeq+1,rows:ids.map(function(pid,i){return {id:pid,base:pending[pid]?copy(pending[pid].base):(own(base,pid)?copy(base[pid]):null),player:wanted[pid]?null:copy(players[pid]),deleted:wanted[pid],token:t+':'+i,history:pending[pid]?history(pending[pid].history.concat(pending[pid].player?[pending[pid].player]:[])):[]};})};});
      var written=Object.create(null);batch.doc.rows.forEach(function(r){var sources=pending[r.id]?copy(pending[r.id].sources):[];sources.push({key:batch.key,id:r.id,token:r.token,raw:JSON.stringify(r)});written[r.id]={id:r.id,base:copy(r.base),player:copy(r.player),deleted:r.deleted,token:r.token,history:copy(r.history),sources:sources};});
      return receipt(c,Object.keys(wanted).map(function(pid){return same[pid]?reused(pid):written[pid];}));
    }
    /* 3.253 — 뒤 묶음이 이미 담고 있는 사이 묶음을 지운다(공간만 되찾는다 — 지우기만 하므로 저장소가 가득 차도 된다).
       선수마다 확인 안 된 행 가운데 첫 행(기준 판 · 순서)과 마지막 행(지금 상태)은 남긴다. 사이 행은 기준 판이 같고, 그 선수의 판
       (사이 행의 player · history)을 첫 행과 마지막 행이 이미 모두 담고 있을 때만 지운다 — 그러면 state() 가 내는 기준 판 · 지금 상태 ·
       이전 판 기록(집합) · 순서가 지우기 전과 같다. 이전 판 기록은 서버 쓰기의 «이 기기가 쓴 판» 목록으로만 쓰인다(sync.js itemsWritePreimage).
       묶음 하나를 지우는 건 그 안의 확인 안 된 행이 모두 지워도 되는 사이 행일 때 · 보존 확인(retain)이 붙지 않았을 때 · 감싼 쪽이 지워도 된다고 할 때뿐이다. */
    function prune(c){
      var current=state(c),retained=Object.create(null),rows=Object.create(null),middle=Object.create(null),removed=0;
      current.docs.forEach(function(x){if(x.doc.kind==='ack'&&x.doc.retain)x.doc.sources.forEach(function(s){retained[s.key]=true;});});
      var batches=current.docs.filter(function(x){return x.doc.kind==='batch';}).sort(function(a,b){return a.doc.seq-b.doc.seq||(a.doc.token<b.doc.token?-1:a.doc.token>b.doc.token?1:0);});
      function open(x,r){return !current.acked[mark({key:x.key,id:r.id,token:r.token})];}
      batches.forEach(function(x){x.doc.rows.forEach(function(r){if(open(x,r))(rows[r.id]=rows[r.id]||[]).push({key:x.key,row:r});});});
      Object.keys(rows).forEach(function(pid){
        var list=rows[pid];if(list.length<3)return;
        var first=list[0],last=list[list.length-1],base=JSON.stringify(first.row.base),have=Object.create(null);
        if(!durableKey(first.key)||!durableKey(last.key)||JSON.stringify(last.row.base)!==base)return;
        (last.row.history||[]).concat(first.row.history||[],first.row.player?[first.row.player]:[]).forEach(function(p){have[JSON.stringify(p)]=true;});
        for(var i=1;i<list.length-1;i++){var r=list[i].row;if(JSON.stringify(r.base)!==base||r.player&&!have[JSON.stringify(r.player)]||(r.history||[]).some(function(p){return !have[JSON.stringify(p)];}))return;}
        for(var j=1;j<list.length-1;j++)(middle[list[j].key]=middle[list[j].key]||Object.create(null))[pid]=true;
      });
      batches.forEach(function(x){
        if(retained[x.key]||!middle[x.key]||!removableKey(x.key))return;
        if(!x.doc.rows.every(function(r){return !open(x,r)||middle[x.key][r.id];}))return;
        guard(c);if(storage.getItem(x.key)===x.raw){storage.removeItem(x.key);removed++;}
      });
      guard(c);return removed;
    }
    function cleanup(c){
      var current=state(c),retained=Object.create(null);
      current.docs.forEach(function(x){if(x.doc.kind==='ack'&&x.doc.retain)x.doc.sources.forEach(function(s){retained[s.key]=true;});});
      current.docs.forEach(function(x){if(x.doc.kind==='batch'&&!retained[x.key]&&x.doc.rows.every(function(r){return current.acked[mark({key:x.key,id:r.id,token:r.token})];})){guard(c);if(storage.getItem(x.key)===x.raw)storage.removeItem(x.key);}});
      current.docs.forEach(function(x){if(x.doc.kind==='ack'&&!x.doc.retain&&x.doc.sources.every(function(s){return storage.getItem(s.key)===null;})){guard(c);if(storage.getItem(x.key)===x.raw)storage.removeItem(x.key);}});
      if(selfPrune)prune(c);
    }
    function ack(captured){
      var c=context();if(!c||!object(captured)||!object(captured.owner)||captured.owner.uid!==c.uid||captured.owner.wid!==c.wid||captured.key!==c.prefix||!Array.isArray(captured.rows))fail('다른 계정이나 팀의 선수 변경은 확인 처리하지 않습니다');
      if(selfPrune){try{prune(c);}catch(_){}}
      var current=state(c),sources=[],seen=Object.create(null),ids=Object.create(null),docs=Object.create(null);current.docs.forEach(function(x){docs[x.key]=x;});
      captured.rows.forEach(function(r){if(!object(r)||!id(r.id)||!Array.isArray(r.sources))fail('확인할 선수 변경 원문이 없습니다');r.sources.forEach(function(s){
        if(!object(s)||s.id!==r.id||!validKey(c,s.key,'b')||typeof s.token!=='string'||typeof s.raw!=='string')fail('확인할 선수 변경 대상이 다릅니다');
        var x=docs[s.key],row=x&&x.doc.kind==='batch'&&x.doc.rows.find(function(v){return v.id===s.id&&v.token===s.token;});
        var identity=mark(s);if(!row||JSON.stringify(row)!==s.raw||seen[identity]||current.acked[identity])return;
        seen[identity]=1;ids[r.id]=1;sources.push({key:s.key,id:s.id,token:s.token});
      });});
      if(!sources.length)return 0;
      write(c,'a',function(t){return {v:1,kind:'ack',uid:c.uid,wid:c.wid,token:t,sources:sources};});
      // ACK markers are durable before any payload is removed. Cleanup is only
      // space reclamation; its failure cannot turn a completed row into a draft.
      try{cleanup(c);}catch(_){}guard(c);return Object.keys(ids).length;
    }
    /* An explicit device-review choice settles only captured immutable sources.
       Keep their bytes and this ACK even when later normal saves run cleanup. */
    // A normal ACK/cleanup or pruning of an intermediate batch may predate
    // review of its immutable archive. Never treat an existing mismatch as absent.
    function reviewParts(captured){
      var c=context(),absent=new Set(),live=[],seen=new Set(),ids=new Set();
      if(!c||!object(captured)||!object(captured.owner)||captured.owner.uid!==c.uid||captured.owner.wid!==c.wid||captured.key!==c.prefix||!Array.isArray(captured.rows)||!captured.rows.length)fail('invalid review owner');
      captured.rows.forEach(function(row){
        if(!object(row)||!id(row.id)||ids.has(row.id)||!Array.isArray(row.sources)||!row.sources.length)fail('invalid review row');
        ids.add(row.id);
        var sources=row.sources.filter(function(s){
          if(!object(s)||s.id!==row.id||!validKey(c,s.key,'b')||!textSource(s)||seen.has(mark(s)))fail('invalid review source');
          seen.add(mark(s));
          if(storage.getItem(s.key)!==null)return true;
          var archived=JSON.parse(s.raw),token=s.token.split(':');
          if(token.length!==2||s.key!==c.prefix+'b:'+token[0]||!/^(0|[1-9][0-9]*)$/.test(token[1])||
             !object(archived)||archived.id!==s.id||archived.token!==s.token||typeof archived.deleted!=='boolean'||
             (archived.deleted?archived.player!==null:!player(archived.player,s.id)))fail('invalid archived source');
          absent.add(s.key);return false;
        });
        if(sources.length)live.push(Object.assign({},row,{sources:sources}));
      });
      guard(c);return {absent:Array.from(absent),live:live.length?receipt(c,live):null};
    }
    function settle(captured,currentGuard){
      var c=context();
      function current(){guard(c);if(typeof currentGuard!=='function'||currentGuard()===false)fail('선수 변경 선택의 권한이나 원문이 바뀌었습니다');guard(c);}
      current();captured=copy(captured);
      if(!object(captured)||!object(captured.owner)||captured.owner.uid!==c.uid||captured.owner.wid!==c.wid||captured.key!==c.prefix||!Array.isArray(captured.rows)||!captured.rows.length)fail('다른 계정이나 팀의 선수 변경은 확인 처리하지 않습니다');
      var snapshot=state(c),docs=Object.create(null),seen=Object.create(null),ids=Object.create(null),sources=[],batches=[],batchSeen=Object.create(null);
      snapshot.docs.forEach(function(x){docs[x.key]=x;});
      captured.rows.forEach(function(r){
        if(!object(r)||!id(r.id)||ids[r.id]||!Array.isArray(r.sources)||!r.sources.length)fail('확인할 선수 변경 원문이 없습니다');ids[r.id]=true;
        r.sources.forEach(function(s){
          if(!object(s)||s.id!==r.id||!validKey(c,s.key,'b')||!textSource(s))fail('확인할 선수 변경 대상이 다릅니다');
          var x=docs[s.key],row=x&&x.doc.kind==='batch'&&x.doc.rows.find(function(v){return v.id===s.id&&v.token===s.token;});
          if(!row||JSON.stringify(row)!==s.raw||seen[mark(s)])fail('확인할 선수 변경 원문이 바뀌었습니다');
          seen[mark(s)]=true;sources.push({key:s.key,id:s.id,token:s.token,raw:s.raw});
          if(!batchSeen[s.key]){batchSeen[s.key]=true;batches.push({key:s.key,raw:x.raw});}
        });
      });
      var pointers=sources.map(function(s){return {key:s.key,id:s.id,token:s.token};}),encoded=JSON.stringify(pointers);
      var marker=snapshot.docs.find(function(x){return x.doc.kind==='ack'&&x.doc.retain&&JSON.stringify(x.doc.sources)===encoded;});
      current();if(!marker){var saved=write(c,'a',function(t){return {v:1,kind:'ack',uid:c.uid,wid:c.wid,token:t,retain:true,sources:pointers};});marker={key:saved.key,raw:JSON.stringify(saved.doc)};}
      var proof={v:1,owner:{uid:c.uid,wid:c.wid},key:marker.key,raw:marker.raw,batches:batches,sources:sources};
      if(!settled(proof,currentGuard))fail('선수 변경 선택의 보관을 확인하지 못했습니다');return copy(proof);
    }
    function textSource(s){return typeof s.token==='string'&&s.token.length>0&&typeof s.raw==='string';}
    function settled(proof,currentGuard){
      try{
        var c=context();function current(){guard(c);if(typeof currentGuard!=='function'||currentGuard()===false)fail('선수 변경 선택이 바뀌었습니다');guard(c);}
        current();if(!object(proof)||proof.v!==1||!object(proof.owner)||proof.owner.uid!==c.uid||proof.owner.wid!==c.wid||!validKey(c,proof.key,'a')||typeof proof.raw!=='string'||!Array.isArray(proof.batches)||!proof.batches.length||!Array.isArray(proof.sources)||!proof.sources.length)return false;
        if(storage.getItem(proof.key)!==proof.raw)return false;
        var marker=parse(c,proof.key,proof.raw),docs=Object.create(null),seen=Object.create(null);
        if(marker.kind!=='ack'||marker.retain!==true)return false;
        for(var batch of proof.batches){current();if(!object(batch)||!validKey(c,batch.key,'b')||typeof batch.raw!=='string'||own(docs,batch.key)||storage.getItem(batch.key)!==batch.raw)return false;docs[batch.key]=parse(c,batch.key,batch.raw);if(docs[batch.key].kind!=='batch')return false;}
        for(var source of proof.sources){
          current();if(!object(source)||!validKey(c,source.key,'b')||!id(source.id)||!textSource(source)||seen[mark(source)])return false;
          var doc=docs[source.key],row=doc&&doc.rows.find(function(r){return r.id===source.id&&r.token===source.token;});if(!row||JSON.stringify(row)!==source.raw)return false;seen[mark(source)]=true;
        }
        if(JSON.stringify(marker.sources)!==JSON.stringify(proof.sources.map(function(s){return {key:s.key,id:s.id,token:s.token};})))return false;
        current();if(storage.getItem(proof.key)!==proof.raw||proof.batches.some(function(batch){return storage.getItem(batch.key)!==batch.raw;}))return false;
        current();return true;
      }catch(_){return false;}
    }
    function overlay(players){
      var copied=copy(players),map=roster(copied),c=context();if(!c)return copied;
      var pending=state(c).rows,changes=Object.create(null),used=Object.create(null),out=[];pending.forEach(function(r){changes[r.id]=r;});
      copied.forEach(function(p){if(p.type==='target'){out.push(p);return;}var r=changes[p.id];used[p.id]=1;if(!r)out.push(p);else if(!r.deleted)out.push(copy(r.player));});
      pending.forEach(function(r){if(!used[r.id]&&!r.deleted)out.push(copy(r.player));});guard(c);return out;
    }
    return {stage:stage,read:read,ack:ack,reviewParts:reviewParts,settle:settle,settled:settled,overlay:overlay,pending:function(){return read().rows.length>0;},prune:function(){var c=context();return c?prune(c):0;}};
  }
  /* 3.253 — 이 저장소에 묶음이 있는 모든 계정 · 팀(키 이름의 uid · wid)마다 prune. 다른 계정의 묶음도 지금 상태는 그대로다(prune 머리글). */
  function reclaimAll(storage){
    var owners=Object.create(null),out={removed:0,before:0,after:0};
    function bytes(){var n=0;for(var i=0;i<storage.length;i++){var k=storage.key(i);if(typeof k==='string'&&k.indexOf(PREFIX)===0){var v=storage.getItem(k);n+=k.length+(v?v.length:0);}}return n;}
    for(var i=0;i<storage.length;i++){var k=storage.key(i);if(typeof k!=='string'||k.indexOf(PREFIX)!==0)continue;var part=k.slice(PREFIX.length).split(':');if(part.length===4&&part[2]==='b')owners[part[0]+':'+part[1]]=part;}
    var list=Object.keys(owners);if(!list.length)return out;
    out.before=bytes();
    list.forEach(function(name){
      var part=owners[name],who;try{who={uid:decodeURIComponent(part[0]),wid:decodeURIComponent(part[1])};}catch(_){return;}
      try{out.removed+=create({storage:storage,owner:function(){return who;}}).prune();}catch(_){}
    });
    out.after=out.removed?bytes():out.before;return out;
  }
  return {create:create,prefix:PREFIX,reclaimAll:reclaimAll};
});
