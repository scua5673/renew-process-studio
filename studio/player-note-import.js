/* File notes are suggestions only. Rebuild a patch from confirmed team rows
   immediately before saving. Never replay player objects or archive decisions. */
(function(root,factory){
  var api=factory(root?root.PSPlayerNoteFile:require('./player-note-file.js'));
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root){root.PSPlayerNoteImport=api;api.open=api.mount(root);}
})(typeof window==='undefined'?null:window,function(fields){
  'use strict';
  const WAIT='팀 저장을 확인하지 못했습니다. 인터넷 연결과 보류된 변경을 확인한 뒤 파일을 다시 선택해 주세요.';
  const CHANGED='선수 정보나 권한이 바뀌었습니다. 파일을 다시 선택해 확인해 주세요.';
  const INVALID='선수 프로필을 확인할 수 없습니다. 원본 JSON 파일을 다시 선택해 주세요.';
  const BIG='파일이나 선수 자료가 너무 큽니다. 선수 메뉴에서 저장한 파일을 선택해 주세요.';
  const PENDING='일부 변경이 기기에 남아 있을 수 있습니다. 저장 상태와 팀 반영 여부를 확인해 주세요.';
  function check(ok,message){
    if(!ok){const e=new Error(message||WAIT);e.noteMessage=e.message;throw e;}
  }
  function scope(w){
    try{
      const sync=w.PSSync,session=sync.session(),team=sync.activeWsObj(),local=w.localStorage;
      const seal=local.getItem('ps_cache_owner_v1'),owner=JSON.parse(seal);
      if(!session||!session.uid||!team||team.kind!=='team'||!team.id||sync.activeWs()!==team.id||
        !sync.dataUnlocked()||!owner||owner.uid!==session.uid||owner.wid!==team.id||
        local.getItem('ps_ws_switch_guard_v1')||!w.PSPerms.canEdit('team')||!w.PSItems.active()||
        w.PSTeamFiles.importing())return null;
      return {uid:session.uid,wid:team.id,name:team.name,stamp:JSON.stringify([seal,local.getItem('ps_ws_switch_epoch_v1'),
        local.getItem('cs_perms_v1'),team.role,w.PSPerms.role()])};
    }catch(_){return null;}
  }
  function listById(list){
    check(Array.isArray(list));
    const map=new Map();
    for(const p of list){
      if(!p||!p.id)continue;
      map.set(p.id,map.has(p.id)?null:p);
    }
    return map;
  }
  function live(p,n){
    return p&&p.id===n.id&&p.name===n.name&&p.type!=='target'&&!p.grad&&!p._del&&
      (p.profile==null||typeof p.profile==='object'&&!Array.isArray(p.profile));
  }
  function empty(p,field){return p.profile==null||p.profile[field]==null||p.profile[field]==='';}

  function compare(notes,rows,main,deleted){
    const byId=listById(rows.players),screen=listById(main.players),choices=[];
    let occupied=0,unavailable=0;
    const seen=new Set();
    for(const n of notes){
      const k='sq:'+n.id,p=byId.get(n.id),m=screen.get(n.id),key=JSON.stringify([n.id,n.field]);
      check(!seen.has(key)&&fields.validField(n.field,n.value),INVALID);
      seen.add(key);
      if(!live(p,n)||!live(m,n)||deleted[n.id]||rows.held[k]||rows.tombs[n.id]||!rows.confirmed[k]){
        unavailable++;continue;
      }
      if(!empty(p,n.field)||!empty(m,n.field)){occupied++;continue;}
      choices.push({note:n,base:p});
    }
    return {choices,occupied,unavailable};
  }
  function patch(selected,fresh){
    check(selected.length&&selected.length===fresh.choices.length,CHANGED);
    const players=new Map(),bases=[];
    fresh.choices.forEach(({note,base},i)=>{
      check(selected[i].note===note&&JSON.stringify(base)===JSON.stringify(selected[i].base),CHANGED);
      if(!players.has(base.id)){
        bases.push(base);
        players.set(base.id,{...base,profile:{...base.profile}});
      }
      players.get(base.id).profile[note.field]=note.value;
    });
    const changes=Array.from(players.values());
    check(changes.every(p=>JSON.stringify(p).length<=1500000),BIG);
    return {changes,options:{changedIds:Array.from(players.keys()),basePlayers:bases,exactBase:true}};
  }

  function session(w,ctx,open){
    const items=w.PSItems,sync=w.PSSync,local=w.localStorage;
    function guard(){
      const now=scope(w);
      check(open()&&now&&ctx.uid===now.uid&&ctx.wid===now.wid&&ctx.stamp===now.stamp,CHANGED);
    }
    async function round(){
      guard();
      const r=await sync.syncNow('items-note-import');
      guard();
      check(r&&!r.error&&!r.skip&&!r.noauth&&!r.offline&&!r.locked&&!r.nows&&items.ready());
      const rows=await items.readAll();
      guard();
      check(rows&&!rows.pending&&rows.held&&rows.confirmed&&rows.tombs);
      return rows;
    }
    function roster(notes,rows){
      guard();
      const main=JSON.parse(local.getItem('scout_tool_v1')),deleted=JSON.parse(local.getItem('cs_player_del_v1')||'{}');
      check(main&&deleted&&typeof deleted==='object'&&!Array.isArray(deleted));
      return compare(notes,rows,main,deleted);
    }
    async function preview(notes){return roster(notes,await round());}
    async function archived(){
      guard();
      const notes=await w.PSItemsStale.releasedProfiles(ctx);
      guard();
      return notes.filter(n=>fields.validField(n.field,n.value)).map(n=>({...n,archived:true}));
    }
    async function save(selected){
      const notes=selected.map(c=>c.note),rows=await round();
      if(notes.some(n=>n.archived)){
        const current=await archived();
        check(notes.every(n=>current.some(a=>a.id===n.id&&a.name===n.name&&a.field===n.field&&a.value===n.value)),CHANGED);
      }
      // Outbox edits can predate an IDB write. A pending draft must not
      // silently lose a race against a file or become part of the patch.
      const box=w.PSRosterOutbox.create({storage:local,owner:()=>ctx,prune:false});
      const prefix=box.read().key;
      check(prefix&&!(await w.storage.keys(prefix)).some(k=>k.startsWith(prefix)));
      guard();
      const batch=patch(selected,roster(notes,rows));
      check(!box.read().rows.some(p=>batch.options.changedIds.includes(p.id)));
      guard();
      try{
        await items.writeReady(batch.changes,batch.options);
        // The server revision normally appears on the round after the push.
        for(let i=0;i<2;i++){
          const result=await round(),byId=listById(result.players);
          if(notes.every(n=>{
            const k='sq:'+n.id,p=byId.get(n.id);
            return result.confirmed[k]&&!result.held[k]&&!result.tombs[n.id]&&live(p,n)&&p.profile&&p.profile[n.field]===n.value;
          }))return true;
        }
      }catch(_){return false;} // Never replay a possibly partial write.
      return false;
    }
    return {preview,archived,save};
  }

  function mount(w){
    const d=w.document,button=d.getElementById('bkNotes');
    if(!button)return;
    function visible(){button.style.display=scope(w)?'':'none';}
    for(const name of ['ps-sync-state','ps-auth-state','storage'])w.addEventListener(name,visible);
    d.addEventListener('click',e=>{if(e.target.closest?.('#gearBtn,[data-gp-go="data"],.gp-grp-adv'))visible();},true);
    visible();
    button.addEventListener('click',()=>open());
    function open(pkg){
      if(d.getElementById('psNoteImport'))return;
      const ctx=scope(w);
      if(!ctx){w.alert('팀 편집 권한과 로그인 상태를 확인해 주세요.');return;}
      function el(tag,parent,text,id){
        const n=d.createElement(tag);
        if(id)n.id=id;
        if(text!=null)n.textContent=text;
        if(tag==='button')n.type='button';
        parent.appendChild(n);return n;
      }
      function literal(parent,text){
        const n=el('span',parent,text);n.setAttribute('translate','no');return n;
      }
      const dlg=el('dialog',d.body,null,'psNoteImport');
      dlg.setAttribute('aria-labelledby','psNoteTitle');
      const head=el('header',dlg);
      el('h2',head,'선수 프로필 불러오기','psNoteTitle');
      const close=el('button',head,'닫기','psNoteClose');
      const panel=el('section',dlg);
      literal(panel,ctx.name||'').className='psni-team';
      el('p',panel,'같은 팀의 선수 파일이나 팀 전체 내보내기 JSON을 선택하세요. 내 백업과 보관된 선수 입력 파일도 사용할 수 있습니다.');
      const file=el('input',panel,null,'psNoteFile');
      file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','JSON 파일 선택');
      el('p',panel,'선수 ID와 이름이 일치하면 생년월일·키·몸무게·장점·보완점 중 빈칸만 선택할 수 있습니다. 기존 값과 보류 상태는 그대로 둡니다.');
      const archive=el('button',panel,'이 기기에 보관된 생년월일·키·몸무게 확인','psNoteArchive');
      const status=el('p',panel,'','psNoteState');status.setAttribute('role','status');
      const list=el('div',dlg,null,'psNoteList'),foot=el('footer',dlg);
      const all=el('button',foot,'전체 선택','psNoteSelectAll');
      const count=el('span',foot),apply=el('button',foot,'선택한 항목 불러오기','psNoteApply');
      let ticket=0,working=false,options=[],disposed=false;
      function state(s,t){status.dataset.state=s;status.textContent=t;}
      function selection(){
        const n=options.filter(x=>x.input.checked).length;
        all.disabled=!options.length||working;
        all.textContent=n&&n===options.length?'전체 해제':'전체 선택';
        count.textContent=options.length?n+' / '+options.length:'';
        apply.disabled=!n||working;
      }
      function reset(){list.replaceChildren();options=[];selection();}
      function dispose(){
        if(disposed)return;
        disposed=true;ticket++;w.clearInterval(timer);
        for(const type of events)w.removeEventListener(type,checkScope);
        file.value='';options=[];dlg.close();dlg.remove();
      }
      function checkScope(e){
        const now=scope(w);
        if(!now||ctx.uid!==now.uid||ctx.wid!==now.wid||ctx.stamp!==now.stamp||
          e?.type==='pagehide'||e?.detail?.unlocked===false)dispose();
      }
      const events=['ps-auth-state','storage','pagehide'];
      for(const type of events)w.addEventListener(type,checkScope);
      const timer=w.setInterval(checkScope,750);
      close.onclick=dispose;
      dlg.oncancel=e=>{e.preventDefault();if(!working)dispose();};
      dlg.onclose=dispose;
      all.onclick=()=>{
        const on=options.some(x=>!x.input.checked);
        options.forEach(x=>{x.input.checked=on;});selection();
      };
      function render(result){
        const {choices,occupied,unavailable}=result;
        const info='빈칸 '+choices.length+'개 · 기존 값 '+occupied+'개 유지 · 확인 불가 '+unavailable+'개';
        state(choices.length?'ready':'empty',info);
        if(unavailable)el('small',list,'명단과 다르거나 보류 중인 선수는 제외했습니다. 저장 상태를 확인해 주세요.');
        for(const choice of choices){
          const n=choice.note,label=el('label',list),input=el('input',label),body=el('span',label);
          input.type='checkbox';input.dataset.player=n.id;input.dataset.field=n.field;input.onchange=selection;
          const title=el('strong',body);literal(title,n.name);
          el('span',title,fields.labels[n.field]);
          literal(body,n.value).className='psni-value';
          options.push({input,choice});
        }
        selection();
      }
      const importer=session(w,ctx,()=>dlg.open&&!disposed);
      async function preview(selected,parsed){
        const turn=++ticket;
        reset();state('loading','파일과 팀 저장 내용을 확인하고 있습니다.');
        try{
          if(!parsed){
            check(selected&&selected.size>0,INVALID);check(selected.size<=w.PSPlayerNoteFile.MAX_FILE,BIG);
            parsed=JSON.parse(await selected.text());
          }
          const notes=await w.PSPlayerNoteFile.read(parsed,ctx,w.PSTeamFiles,w.PSAutoSaveJournal);
          if(ticket!==turn)return;
          const result=await importer.preview(notes);
          if(ticket===turn)render(result);
        }catch(e){if(ticket===turn)state('error',e.noteMessage||(e instanceof SyntaxError?INVALID:WAIT));}
      }
      archive.onclick=async()=>{
        if(working)return;
        const turn=++ticket;
        file.value='';reset();state('loading','보류가 해제된 입력을 확인하고 있습니다.');
        try{
          const notes=await importer.archived();
          if(ticket!==turn)return;
          if(!notes.length){state('empty','이 기기에 불러올 수 있는 생년월일·키·몸무게가 없습니다.');return;}
          const result=await importer.preview(notes);
          if(ticket===turn)render(result);
        }catch(e){if(ticket===turn)state('error',e.noteMessage||WAIT);}
      };
      file.onchange=()=>{if(!working&&file.files[0])preview(file.files[0]);};
      apply.onclick=async()=>{
        const selected=options.filter(x=>x.input.checked).map(x=>x.choice);
        if(working||!selected.length)return;
        working=true;close.disabled=archive.disabled=file.disabled=list.inert=true;selection();
        state('saving','팀에 저장된 내용을 확인하고 있습니다.');
        try{
          const ok=await importer.save(selected);
          if(!disposed)state(ok?'saved':'pending',ok?'선택한 항목 '+selected.length+'개를 팀에 저장했습니다.':PENDING);
        }catch(e){if(!disposed)state('error',e.noteMessage||WAIT);}
        finally{
          working=false;close.disabled=archive.disabled=file.disabled=list.inert=false;
          file.value='';reset();
        }
      };
      selection();dlg.showModal();
      if(pkg)preview(null,pkg);
    }
    return open;
  }
  return {mount,scope,compare,patch,session};
});
