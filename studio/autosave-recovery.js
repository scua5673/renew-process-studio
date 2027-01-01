/* Exact device-local originals remain immutable. Player holds require a separate
   explicit choice of the freshly read device copy. Restoring a note is a
   separate action that can only fill a confirmed empty profile field. */
(function(root,factory){var api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.PSAutosaveRecoveryUI=api;})(typeof window!=='undefined'?window:null,function(root){
  'use strict';
  var CSS='.psar{width:min(760px,calc(100vw - 28px));max-height:85dvh;padding:0;border:1px solid var(--line,#ddd);border-radius:16px;background:var(--surface,#fff);color:var(--txt,#16191f);font:14px/1.6 Pretendard,system-ui,sans-serif;box-sizing:border-box}.psar::backdrop{background:#0006}.psar *{box-sizing:border-box}.psar-head{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:15px;padding:18px 20px;background:var(--surface,#fff);border-bottom:1px solid var(--line,#ddd)}.psar h2{font-size:18px;margin:0}.psar-body{padding:18px 20px}.psar p{margin:0 0 12px;overflow-wrap:anywhere}.psar button{font:inherit;color:inherit;cursor:pointer;border:1px solid var(--line,#ddd);border-radius:8px;background:var(--bar2,#f4f5f7);padding:7px 11px;min-height:40px}.psar button:focus-visible,.psar textarea:focus-visible{outline:2px solid var(--blue,var(--ps-navy,#14213D));outline-offset:2px}.psar button:disabled{opacity:.5;cursor:default}.psar-list{display:flex;flex-direction:column;gap:8px}.psar-list button{text-align:left;white-space:normal;overflow-wrap:anywhere}.psar small{display:block;font-size:12px;color:var(--dim,#626976)}.psar-raw{display:block;width:100%;min-height:130px;resize:vertical;font:12px/1.6 Pretendard,ui-monospace,SFMono-Regular,Consolas,monospace;padding:10px;border:1px solid var(--line,#ddd);border-radius:8px;background:var(--bar2,#f4f5f7);color:inherit;white-space:pre;overflow:auto}.psar label{display:block;font-weight:700;margin:16px 0 6px}.psar-actions{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}.psar-detail{margin-top:20px;padding-top:16px;border-top:1px solid var(--line,#ddd)}.psar-status{color:var(--dim,#626976);font-size:12px}@media(max-width:600px){.psar-head,.psar-body{padding:14px}.psar button{min-height:44px}.psar-raw{font-size:16px}}';
  function reason(value){return value==='items-stale-device'?'선수 입력과 기기 사본 확인':value==='reviewed-local'||value==='reviewed-server'?'직접 선택하기 전의 원문':value==='conflict'||value==='concurrent-edit'?'동시에 바뀐 내용':'자동으로 합치지 못한 내용';}
  function validRow(row){return !!row&&typeof row.id==='string'&&!!row.id&&typeof row.k==='string'&&!!row.k&&typeof row.at==='number'&&Number.isFinite(row.at)&&row.at>=0;}
  function actionable(row){return row.reason==='items-stale-device'&&row.itemsReview==='held';}
  function description(row){
    if(row.reason!=='items-stale-device'||actionable(row))return reason(row.reason);
    if(row.itemsReview==='resolved')return '보류 해제됨 · 원문 보관';
    return row.itemsReview==='readonly'?'선수 입력 · 읽기 전용':'선수 입력 · 보류 상태 확인 필요';
  }
  function exact(row,value){var m=value&&value.metadata;return validRow(m)&&['id','k','at','cupd','reason','localHash','remoteHash'].every(function(k){return m[k]===row[k];})&&typeof value.localRaw==='string'&&typeof value.remoteRaw==='string';}
  function original(row,value){
    if(!exact(row,value))throw new Error('autosave_original_mismatch');
    var metadata={};['id','k','at','cupd','reason','localHash','remoteHash'].forEach(function(k){if(value.metadata[k]!==undefined)metadata[k]=value.metadata[k];});
    if(typeof row.wid==='string')metadata.wid=row.wid;
    return {metadata:metadata,localRaw:value.localRaw,remoteRaw:value.remoteRaw};
  }
  function artifact(row,value){
    return JSON.stringify(Object.assign({type:'process-studio-autosave-recovery',schema:1},original(row,value)),null,2);
  }
  // Both readers use the same scoped journal and read permission. Export
  // must never launch a review, flush writes, or mark a hold resolved.
  function connect(o){
    var ui;
    function read(row){
      var ctx=o.scope(row.wid);
      if(!ctx||!o.allowed(row.wid,row.k))return Promise.reject(new Error('autosave_owner_changed'));
      return o.journal(row.wid).read(ctx,row.id);
    }
    function open(){
      if(!ui)ui=create({
        context:o.context,label:o.label,read:read,
        list:function(){return o.items().reviewList(o.list,o.flush());},
        restoreNote:function(n,g){return o.items().restoreNote(n,g);},
        prepareItemsReview:function(r,v,g){return o.items().prepare(r,v,g);},
        resolveItemsReview:function(r,v,p,g){return o.items().resolve(r,v,p,g);}
      });
      return ui.open();
    }
    async function backup(){
      var owner=o.context(),entries=[];
      function check(){
        if(!owner||o.context()!==owner)throw new Error('autosave_owner_changed');
        if(o.flush())throw new Error('autosave_archive_incomplete');
      }
      async function inventory(){
        check();
        var rows=await o.list(true);
        check();
        if(!Array.isArray(rows))throw new Error('autosave_list_invalid');
        var seen=new Set();
        rows.forEach(function(row){
          if(!validRow(row)||typeof row.wid!=='string'||!row.wid||row.archiveIncomplete||!o.allowed(row.wid,row.k))throw new Error('autosave_archive_incomplete');
          var id=JSON.stringify([row.wid,row.id]);
          if(seen.has(id))throw new Error('autosave_list_invalid');
          seen.add(id);
        });
        return rows;
      }
      // The journal is immutable. Recheck identities and exact metadata
      // after reading every body so a concurrent insertion cannot be missed.
      var rows=await inventory();
      for(var i=0;i<rows.length;i+=12){
        check();
        var batch=await Promise.all(rows.slice(i,i+12).map(async function(row){
          var value=await read(row);
          check();
          return original(row,value);
        }));
        entries.push.apply(entries,batch);
      }
      var latest=await inventory();
      check();
      if(latest.length!==entries.length||latest.some(function(row,i){
        return row.wid!==entries[i].metadata.wid||!exact(row,entries[i]);
      }))throw new Error('autosave_archive_changed');
      return entries;
    }
    return {open:open,backup:backup};
  }
  function create(options){
    var o=options||{},w=o.window||root,d=w&&w.document;
    if(!w||!d||typeof o.context!=='function'||typeof o.list!=='function'||typeof o.read!=='function')throw new Error('autosave_recovery_configuration_required');
    var dialog=null,body=null,status=null,detail=null,scope=null,generation=0,readTicket=0,timer=null,closed=true,destroyed=false,selected=null,originals=null,urls=[];
    var refreshHolds=null,working=false;
    function resolved(row){
      row.itemsReview='resolved';
      if(refreshHolds)refreshHolds(row);
    }
    function syncReleased(){
      var gen=generation,ticket=readTicket;
      function pending(){
        if(!current(gen)||ticket!==readTicket)return;
        var hint=node('span','팀 동기화는 아직 확인되지 않았습니다. 연결과 저장 상태를 확인해 주세요.');
        status.appendChild(node('br'));status.appendChild(hint);
      }
      Promise.resolve().then(function(){
        if(current(gen))return w.PSSync.syncNow('items-resolved');
      }).then(function(result){
        if(result&&(result.error||result.offline||result.noauth||result.skip))pending();
      },pending);
    }
    function context(){try{var c=o.context();return typeof c==='string'&&c?c:null;}catch(_){return null;}}
    function node(tag,text,className){var n=d.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;}
    function current(gen){if(closed||destroyed||gen!==generation)return false;if(!scope||context()!==scope){close();return false;}return true;}
    function close(){
      if(closed)return;closed=true;generation++;readTicket++;scope=null;selected=null;originals=null;
      if(timer!==null){w.clearInterval(timer);timer=null;}
      events.forEach(function(name){w.removeEventListener(name,check);});
      urls.forEach(function(url){try{w.URL.revokeObjectURL(url);}catch(_){}});urls=[];
      if(dialog){dialog.querySelectorAll('textarea').forEach(function(area){area.value='';});try{if(dialog.open)dialog.close();}catch(_){}dialog.replaceChildren();dialog.remove();}
      dialog=null;body=null;detail=null;status=null;refreshHolds=null;working=false;
    }
    function check(e){if(e&&((e.type==='ps-auth-state'&&e.detail&&e.detail.unlocked===false)||e.type==='pagehide')){close();return;}current(generation);}
    var events=['ps-auth-state','ps-sync-state','storage','focus','pageshow','pagehide'];
    function message(text,gen){if(current(gen)&&status)status.textContent=text;}
    function named(row){if(row.reason==='items-stale-device')return '선수단';try{return typeof o.label==='function'?String(o.label(row.k)):row.k;}catch(_){return '보관된 자료';}}
    function selectedCurrent(gen,ticket){return current(gen)&&ticket===readTicket&&!!selected&&!!originals;}
    function download(gen,ticket){
      if(!selectedCurrent(gen,ticket))return;
      try{
        var text=artifact(selected,originals),url=w.URL.createObjectURL(new w.Blob([text],{type:'application/json'}));urls.push(url);
        if(!selectedCurrent(gen,ticket)){w.URL.revokeObjectURL(url);return;}
        var a=node('a');a.href=url;a.download='process-studio-preserved-'+selected.id+'.json';dialog.appendChild(a);a.click();a.remove();
        message('두 원문을 담은 백업 파일을 준비했습니다.',gen);
      }catch(_){message('파일을 준비하지 못했습니다. 원문 복사를 이용해 주세요.',gen);}
    }
    function copy(gen,ticket){
      if(!selectedCurrent(gen,ticket))return;
      var text;try{text=artifact(selected,originals);}catch(_){message('원문을 확인하지 못했습니다. 다시 열어 주세요.',gen);return;}
      function fallback(){if(!selectedCurrent(gen,ticket))return;var old=detail.querySelector('[data-psar-copy]');if(old)old.remove();var area=node('textarea',undefined,'psar-raw');area.readOnly=true;area.setAttribute('data-psar-copy','');area.setAttribute('aria-label','두 원문 백업 복사');area.value=text;detail.appendChild(area);area.focus();area.select();var copied=false;try{if(selectedCurrent(gen,ticket))copied=!!d.execCommand('copy');}catch(_){}message(copied?'두 원문을 복사했습니다.':'아래 백업 내용을 선택해 복사해 주세요.',gen);}
      if(!w.navigator.clipboard||!w.navigator.clipboard.writeText){fallback();return;}
      try{Promise.resolve(w.navigator.clipboard.writeText(text)).then(function(){if(selectedCurrent(gen,ticket))message('두 원문을 복사했습니다.',gen);},fallback);}catch(_){fallback();}
    }
    function reviewItems(row,value,actions,gen,ticket){
      if(typeof o.prepareItemsReview!=='function'||typeof o.resolveItemsReview!=='function')return;
      var begin=node('button','현재 기기 사본 확인 후 보류 해제…');begin.type='button';begin.setAttribute('data-psar-action','prepare-items');actions.appendChild(begin);
      begin.addEventListener('click',function(){
        if(!selectedCurrent(gen,ticket)||begin.disabled)return;begin.disabled=true;message('현재 기기 사본을 확인하는 중…',gen);
        Promise.resolve().then(function(){if(!selectedCurrent(gen,ticket))throw new Error('selection_changed');return o.prepareItemsReview(row,value,function(){return selectedCurrent(gen,ticket);});}).then(function(prepared){
          if(!selectedCurrent(gen,ticket))return;
          if(prepared&&prepared.resolved){resolved(row);begin.remove();message('이 입력은 이미 보류를 해제했습니다. 보관된 원문은 그대로 남아 있습니다.',gen);return;}
          if(!prepared||typeof prepared.currentRaw!=='string')throw new Error('items_review_invalid');
          var review=node('section',undefined,'psar-detail'),label=node('label','지금 유지할 기기 사본'),area=node('textarea',undefined,'psar-raw');area.readOnly=true;area.setAttribute('aria-label','지금 유지할 기기 사본');area.value=prepared.currentRaw;label.appendChild(area);review.appendChild(label);
          review.appendChild(node('p','위의 현재 기기 사본을 유지합니다. 이전 입력을 자동으로 합치거나 덮어쓰지 않습니다. 이전 입력과 비교 사본은 계속 보관되며, 이 입력의 보류만 해제합니다.'));
          var controls=node('div',undefined,'psar-actions'),confirm=node('button','현재 기기 사본 유지 · 이 보류 해제'),cancel=node('button','취소');confirm.type=cancel.type='button';confirm.setAttribute('data-psar-action','resolve-items');controls.appendChild(confirm);controls.appendChild(cancel);review.appendChild(controls);detail.appendChild(review);message('',gen);
          cancel.addEventListener('click',function(){if(!selectedCurrent(gen,ticket))return;review.remove();begin.disabled=false;message('보류를 유지했습니다.',gen);});
          confirm.addEventListener('click',function(){
            if(!selectedCurrent(gen,ticket)||confirm.disabled||working)return;working=true;refreshHolds();confirm.disabled=cancel.disabled=true;message('선택한 사본이 그대로인지 확인하는 중…',gen);
            Promise.resolve().then(function(){if(!selectedCurrent(gen,ticket))throw new Error('selection_changed');return o.resolveItemsReview(row,value,prepared,function(){return selectedCurrent(gen,ticket);});}).then(function(result){
              if(!result||result.resolved!==true)throw new Error('items_review_unconfirmed');
              if(!selectedCurrent(gen,ticket))return;working=false;resolved(row);review.remove();begin.remove();message('현재 기기 사본을 유지하고 이 입력의 보류를 해제했습니다. 보관된 원문은 그대로 남아 있습니다.',gen);
              syncReleased();
            }).catch(function(){if(!selectedCurrent(gen,ticket))return;working=false;refreshHolds();review.remove();begin.disabled=false;message('사본이나 권한이 바뀌었거나 해제 완료를 확인하지 못했습니다. 현재 사본과 보류 상태를 다시 확인해 주세요.',gen);});
          });
        }).catch(function(){if(selectedCurrent(gen,ticket)){begin.disabled=false;message('현재 사본을 확인하지 못했습니다. 같은 계정과 팀에서 다시 확인해 주세요. 보류는 유지됩니다.',gen);}});
      });
    }
    function read(row,gen){
      if(!current(gen)||working)return Promise.resolve();var ticket=++readTicket;selected=null;originals=null;detail.replaceChildren();message('선택한 원문을 읽는 중…',gen);
      return Promise.resolve().then(function(){if(!current(gen)||ticket!==readTicket)return null;return o.read(row);}).then(function(value){
        if(!current(gen)||ticket!==readTicket)return;
        if(!exact(row,value))throw new Error('autosave_original_mismatch');
        selected=row;originals=value;detail.appendChild(node('h3',named(row)));
        var deviceComparison=row.reason==='items-stale-device';
        detail.appendChild(node('p',deviceComparison?'보관된 입력과 당시 기기의 비교 사본입니다. 서버 확인본이나 자동 복원 파일이 아니며, 지금 자료를 바꾸지 않습니다.':'보관 당시의 원문입니다. 지금 사용 중인 자료는 바뀌지 않습니다.','psar-status'));
        [[deviceComparison?'보관된 선수 입력':'이 기기의 변경 원문',value.localRaw],[deviceComparison?'당시 기기의 다른 사본':'당시 서버 원문',value.remoteRaw]].forEach(function(pair){var label=node('label',pair[0]),area=node('textarea',undefined,'psar-raw');area.readOnly=true;area.setAttribute('aria-label',pair[0]);area.value=pair[1];label.appendChild(area);detail.appendChild(label);});
        var actions=node('div',undefined,'psar-actions'),copyButton=node('button','두 원문 복사'),downloadButton=node('button','백업 파일 저장');copyButton.type=downloadButton.type='button';copyButton.setAttribute('data-psar-action','copy');downloadButton.setAttribute('data-psar-action','download');
        copyButton.addEventListener('click',function(){copy(gen,ticket);});downloadButton.addEventListener('click',function(){download(gen,ticket);});actions.appendChild(copyButton);actions.appendChild(downloadButton);detail.appendChild(actions);if(actionable(row))reviewItems(row,value,actions,gen,ticket);message('',gen);
      }).catch(function(){if(current(gen)&&ticket===readTicket){selected=null;originals=null;detail.replaceChildren();message('원문을 읽지 못했습니다. 보관 목록에서 다시 선택해 주세요.',gen);}});
    }
    function open(){
      if(destroyed)return Promise.resolve();close();scope=context();if(!scope)return Promise.resolve();closed=false;var gen=++generation;
      if(!d.getElementById('psAutosaveRecoveryStyle')){var style=node('style',CSS);style.id='psAutosaveRecoveryStyle';(d.head||d.documentElement).appendChild(style);}
      dialog=node('dialog',undefined,'psar');dialog.id='psAutosaveRecoveryDialog';dialog.setAttribute('aria-labelledby','psAutosaveRecoveryTitle');
      var opened=dialog;function closeThis(){if(dialog===opened&&generation===gen)close();}
      var head=node('div',undefined,'psar-head'),title=node('h2','보관된 변경'),closeButton=node('button','닫기');title.id='psAutosaveRecoveryTitle';closeButton.type='button';closeButton.addEventListener('click',closeThis);head.appendChild(title);head.appendChild(closeButton);dialog.appendChild(head);
      body=node('div',undefined,'psar-body');body.appendChild(node('p','자동으로 합치지 못한 내용을 이 기기에 따로 보관했습니다. 원문을 확인하고 파일로 저장할 수 있습니다.'));
      status=node('p','목록을 읽는 중…','psar-status');status.setAttribute('role','status');body.appendChild(status);var list=node('div',undefined,'psar-list');list.setAttribute('aria-label','보관된 변경 목록');body.appendChild(list);detail=node('section',undefined,'psar-detail');body.appendChild(detail);dialog.appendChild(body);d.body.appendChild(dialog);
      dialog.addEventListener('cancel',function(e){e.preventDefault();closeThis();});dialog.addEventListener('close',closeThis);
      try{dialog.showModal();}catch(_){close();return Promise.resolve();}
      events.forEach(function(name){w.addEventListener(name,check);});timer=w.setInterval(check,250);
      return Promise.resolve().then(function(){if(!current(gen))return null;return o.list();}).then(function(rows){
        if(!current(gen))return;if(!Array.isArray(rows)||rows.some(function(row){return !validRow(row);}))throw new Error('autosave_list_invalid');
        rows=rows.filter(function(row){return row.reason!=='items-stale-resolved';});
        message(rows.length?'':'보관된 변경이 없습니다.',gen);
        /* 3.281 — 선수 입력 보류를 한 번에(운영 기록: 한 기기가 8일 동안 보류를 풀지 않아 팀 변경 819건이 올라가지 못했고 가용인원 체크가 되돌아갔다 —
           항목마다 원문을 열어 세 번 누르는 길은 코치가 쓰지 않았다). 사람이 누를 때만, 항목마다 원래 확인 길(prepare → resolve)을 그대로 지난다:
           지금 기기 사본을 유지하고 그 입력의 보류만 푼다. 하나라도 확인이 어긋나면 그 항목은 보류로 남는다. 원문은 지우지 않는다. */
        // Archive order can differ from input order when retrying a burst.
        var notes=new Map(),restores=[],incomplete=rows.some(function(row){return row.archiveIncomplete;});
        if(incomplete)message('최근 입력을 모두 확인하지 못했습니다. 원문은 유지됩니다. 저장 상태를 확인한 뒤 다시 열어 주세요.',gen);
        rows.forEach(function(row){
          (row.notes||[]).forEach(function(note){
            var key=JSON.stringify([note.id,note.field]);
            var old=notes.get(key),at=row.noteTime||row.at,seq=row.noteSequence||0;
            if(!old||old.at<at||(old.at===at&&old.seq<seq))notes.set(key,{note:note,at:at,seq:seq});
          });
        });
        if(rows.some(function(row){return row.notesUnavailable;})){
          body.insertBefore(node('p','일부 선수 기록의 미리보기를 만들지 못했습니다. 해제 전 목록에서 원문을 확인해 주세요.'),list);
        }
        if(notes.size){
          var panel=node('details'),heading=node('summary','보관된 장점·보완점 보기');
          heading.style.cursor='pointer';panel.appendChild(heading);
          panel.appendChild(node('p','보류를 모두 해제한 뒤 필요한 글만 선택해 팀에 복구하세요. 같은 선수의 빈칸만 채우며 이미 있는 글은 바꾸지 않습니다.'));
          notes.forEach(function(entry){
            var note=entry.note,field=node('label'),who=node('span',note.name),input=node('textarea');
            who.translate=false;field.appendChild(who);
            field.appendChild(node('span',' · '+new Date(entry.at).toLocaleString('ko-KR')+' · '));
            field.appendChild(node('span',note.field==='strengths'?'장점':'보완할 점'));
            input.readOnly=true;input.rows=2;input.value=note.value;input.style.cssText='display:block;width:100%;font:inherit;color:inherit;background:transparent';
            field.appendChild(input);panel.appendChild(field);
            if(typeof o.restoreNote!=='function'||incomplete)return;
            var restore=node('button','팀의 빈칸에 이 글 복구'),feedback=node('p','','psar-status');
            restore.type='button';restore.setAttribute('data-psar-action','restore-note');
            restore.hidden=rows.some(actionable);restores.push(restore);
            feedback.setAttribute('role','status');panel.appendChild(restore);panel.appendChild(feedback);
            restore.addEventListener('click',async function(){
              if(!current(gen)||working||restore.hidden||restore.disabled||rows.some(actionable))return;
              working=true;restore.disabled=true;list.inert=true;
              feedback.textContent='팀에 저장된 내용을 확인하고 있습니다.';
              try{
                var result=await o.restoreNote(note,function(){return current(gen)&&input.value===note.value;});
                if(!current(gen))return;
                if(result==='saved')feedback.textContent='팀에 이 글이 저장된 것을 확인했습니다.';
                else if(result==='same')feedback.textContent='팀에 같은 글이 이미 있습니다.';
                else if(result==='occupied')feedback.textContent='팀에 다른 글이 있어 그대로 두었습니다. 선수 프로필에서 비교해 주세요.';
                else feedback.textContent='기기에 저장했습니다. 팀 반영 여부는 저장 상태에서 확인해 주세요.';
              }catch(_){
                if(!current(gen))return;
                restore.disabled=false;feedback.textContent='복구를 확인하지 못했습니다. 원문은 그대로입니다. 선수와 팀 저장 상태를 확인해 주세요.';
              }finally{if(current(gen)){working=false;list.inert=false;}}
            });
          });
          body.insertBefore(panel,list);
        }
        var held=rows.filter(actionable),labels=new Map();
        function label(row){return new Date(row.at).toLocaleString('ko-KR')+' · '+description(row);}
        if(held.length&&typeof o.prepareItemsReview==='function'&&typeof o.resolveItemsReview==='function'){
          var help=node('p','보류된 선수는 다른 코치가 바꾼 번호와 부상·복귀 상태가 다르게 보일 수 있어요. 해제하면 현재 기기 사본을 유지하고 이전 입력은 원문으로 보관합니다. 이전 입력 중 필요한 내용은 먼저 확인해 주세요.');
          var box=node('div',undefined,'psar-actions'),all=node('button');all.type='button';all.setAttribute('data-psar-action','resolve-all-items');box.appendChild(all);
          body.insertBefore(help,list);body.insertBefore(box,list);
          refreshHolds=function(row){
            if(row&&labels.has(row))labels.get(row).textContent=label(row);
            list.inert=working;all.disabled=working;
            if(working)return;
            held=held.filter(actionable);
            if(!held.length){box.remove();help.remove();restores.forEach(function(b){b.hidden=false;});return;}
            all.textContent='선수 입력 보류 '+held.length+'건 모두 해제 · 지금 기기 내용 유지';
          };
          refreshHolds();
          all.addEventListener('click',function(){
            if(!current(gen)||all.disabled||working||!held.length)return;working=true;refreshHolds();var ticket=++readTicket;selected=null;originals=null;detail.replaceChildren();
            function live(){return current(gen)&&ticket===readTicket;}
            var done=0,left=0,total=held.length,quota=0,changed=0;
            function release(row){
              return Promise.resolve().then(function(){if(live())return o.read(row);}).then(function(value){
                if(!live())return;if(!exact(row,value))throw new Error('autosave_original_mismatch');
                return Promise.resolve(o.prepareItemsReview(row,value,live)).then(function(prepared){
                  if(!live())return;if(prepared&&prepared.resolved){resolved(row);done++;return;}
                  if(!prepared||typeof prepared.currentRaw!=='string')throw new Error('items_review_invalid');
                  return Promise.resolve(o.resolveItemsReview(row,value,prepared,live)).then(function(result){if(!live())return;if(!result||result.resolved!==true)throw new Error('items_review_unconfirmed');resolved(row);done++;});
                });
              }).catch(function(error){
                left++;
                if(error&&(error.name==='QuotaExceededError'||error.name==='NS_ERROR_DOM_QUOTA_REACHED'||error.code===22||error.code===1014))quota++;
                else if(error&&(error.psStage==='items_stale_changed'||error.message==='autosave_original_mismatch'||error.message==='확인할 선수 변경 원문이 바뀌었습니다'))changed++;
              });
            }
            // Keep the number of live IDB requests bounded. Each entry still
            // needs its own guarded read, immutable original and verified receipt.
            async function run(){
              for(var i=0;i<total&&live();i+=24){
                message('보류 해제 중… '+(i+1)+' / '+total,gen);
                await Promise.all(held.slice(i,i+24).map(release));
              }
            }
            run().then(function(){
              if(!live())return;working=false;refreshHolds();
              if(left){
                message(done?'보류 '+done+'건을 해제했고 '+left+'건은 확인하지 못해 남겨 두었습니다.':'보류 '+left+'건의 해제를 확인하지 못했습니다.',gen);
                if(quota)status.appendChild(node('span',' 저장 공간이 부족합니다. 앱 설정 → 기기 → 안전 정리에서 공간을 확보해 주세요.'));
                if(changed)status.appendChild(node('span',' 보관된 원문과 현재 기기 사본을 다시 확인해 주세요.'));
                status.appendChild(node('span',' 원문은 그대로 남아 있습니다. 앱 데이터를 지우지 말고 오류 제보에 남은 건수와 앱 버전을 알려 주세요.'));
              }else message('선택한 보류 '+done+'건을 모두 해제했습니다. 원문은 그대로 남아 있습니다. 팀 반영 여부는 저장 상태에서 확인해 주세요.',gen);
              // One summary per explicit action. Never send row keys, original values or exception text.
              try{if(w.PSSync&&typeof w.PSSync.event==='function')w.PSSync.event('items_review',{
                feature:'sync',status:left?'error':'ok',error_code:!left?null:quota?'sync_storage':changed?'sync_local_changed':'sync_confirm_missing',
                meta:{done:done,left:left,quota:quota,changed:changed}
              });}catch(_){}
              try{if(typeof o.afterItemsResolved==='function')o.afterItemsResolved(done,left);}catch(_){}
              if(done)syncReleased();
            });
          });
        }
        // Put pending work before historical originals. Open the details
        // next to the chosen entry even when hundreds of originals remain.
        rows.sort(function(a,b){return Number(actionable(b))-Number(actionable(a));});
        rows.forEach(function(row){
          var button=node('button'),info=node('small',label(row));labels.set(row,info);
          button.type='button';button.setAttribute('data-psar-id',row.id);button.appendChild(node('strong',named(row)));button.appendChild(info);
          button.addEventListener('click',function(){
            if(working||!current(gen))return;
            button.after(detail);
            read(row,gen).then(function(){
              if(current(gen)&&selected===row)detail.scrollIntoView({block:'nearest'});
            });
          });list.appendChild(button);
        });
      }).catch(function(){message('보관 목록을 읽지 못했습니다. 창을 닫고 다시 열어 주세요.',gen);});
    }
    return {open:open,close:close,destroy:function(){close();destroyed=true;}};
  }
  return {create:create,artifact:artifact,actionable:actionable,connect:connect};
});
