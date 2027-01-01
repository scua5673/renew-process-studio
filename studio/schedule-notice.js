/* Keep image creation separate from the user gesture that opens the native share sheet. */
(function () {
  'use strict';
  // Static structure only. Team and schedule data are never inserted as markup.
  document.body.insertAdjacentHTML('beforeend', `
<dialog id="weeklyNotice" aria-labelledby="weeklyNoticeTitle">
  <div class="wn-art" tabindex="0" aria-label="주간 일정 미리보기">
    <span class="wn-placeholder" id="weeklyNoticeLoading">이미지를 만들고 있어요.</span>
    <img id="weeklyNoticePreview" alt="" hidden>
  </div>
  <div class="wn-panel">
    <div class="wn-top">
      <h2 class="wn-title" id="weeklyNoticeTitle">주간 일정 공유</h2>
      <button type="button" id="weeklyNoticeClose" aria-label="닫기" autofocus><svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg></button>
    </div>
    <div class="wn-options" hidden>
      <button type="button" id="weeklyNoticePlaces" aria-pressed="true"><svg viewBox="0 0 24 24"><path d="m4 12 5 5L20 6"/></svg>장소 표시</button>
    </div>
    <p id="weeklyNoticeTip"></p>
    <p id="weeklyNoticeMessage" role="status"></p>
    <div class="wn-actions">
      <button type="button" id="weeklyNoticeShare" hidden><svg viewBox="0 0 24 24"><path d="M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2"/></svg>이미지 공유</button>
      <button type="button" id="weeklyNoticeCopy" hidden><svg viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16H3V3h13v2"/></svg>이미지 복사</button>
      <button type="button" id="weeklyNoticeSave" hidden><svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5"/></svg>이미지 저장</button>
    </div>
  </div>
</dialog>`);
  const get=id=>document.getElementById('weeklyNotice'+id);
  const dialog=get(''), open=get('Open'), preview=get('Preview'), places=get('Places');
  const share=get('Share'), copy=get('Copy'), save=get('Save'), tip=get('Tip'), message=get('Message');
  const loading=get('Loading'), actions=[share,copy,save];
  let current=null, timer, mountedScope;
  const frame=window.frameElement;
  function focusNotice(active){
    if(frame?.id==='fProcess')frame.classList.toggle('notice-focus',active);
  }
  function owner() {
    try{
      if(!psLibraryDataUnlocked()||!['admin','executive','staff'].includes(PSPerms.role())||schedEditBlocked()||
         document.body.classList.contains('ps-player-schedule')||document.documentElement.classList.contains('ps-lock-guard'))return null;
      const scope=__schedReadScope();
      // A workspace switch reloads the frame. Do not mix its old week with the new cache.
      if(scope && !mountedScope)mountedScope=scope;
      return scope===mountedScope?scope:null;
    }catch{return null;}
  }
  function dispose(){
    clearInterval(timer);
    if(current?.url)URL.revokeObjectURL(current.url);
    current=null;
    preview.hidden=true;
    preview.removeAttribute('src');
    preview.alt='';
    places.parentNode.hidden=true;
    places.disabled=false;
    actions.forEach(el=>{el.hidden=true;el.disabled=false;});
    loading.hidden=false;
    loading.textContent='이미지를 만들고 있어요.';
    message.textContent=tip.textContent='';
  }
  function close(){
    dispose();
    dialog.close();
    focusNotice(false);
  }
  function update(){
    const scope=owner();
    open.hidden=!scope||PSTeamEmblem.read(window).mode!=='team';
    if(current&&(open.hidden||current.scope!==scope))close();
  }
  function brand(){
    const b=PSTeamEmblem.read(window);
    if(b.mode!=='team')throw new Error('workspace');
    return {name:String(b.name||'우리 팀').trim()||'우리 팀',color:b.color,emblem:b.emblem};
  }
  function fail(note){
    dispose();
    loading.textContent=note;
  }
  function valid(job){
    if(!job||job!==current||!dialog.open)return false;
    if(job.scope!==owner()){close();return false;}
    try{
      if(!__schedIncoming && JSON.stringify(brand())===job.identity &&
        JSON.stringify(PSWeeklyNoticeData.read())===job.snapshot)return true;
    }catch{
      fail('주간 일정을 확인할 수 없습니다. 조·학년 선택과 동기화 상태를 확인해 주세요.');
      return false;
    }
    fail('일정이나 팀 정보가 바뀌었습니다. 닫고 다시 확인해 주세요.');
    return false;
  }
  function canShare(file){
    try{return !!(navigator.share&&navigator.canShare?.({files:[file]}));}
    catch{return false;}
  }
  function description(model,name,show){
    return [name,model.scope,...model.days.map(day=>day.date+' '+(day.events.map(e=>
      [e.time,e.title,e.audience,show&&e.place].filter(Boolean).join(' ')).join(', ')||'일정 없음'))].join('\n');
  }
  async function create(show){
    dispose();
    const scope=owner();
    if(!scope){close();return;}
    const job=current={scope,show};
    timer=setInterval(()=>{
      if(job.scope!==owner() || !open.getClientRects().length || frame&&!frame.getClientRects().length)close();
    },800);
    try{
      const b=brand();
      const model=PSWeeklyNoticeData.read();
      if(!model.days.some(day=>day.events.length)){
        fail('표시할 일정이 없습니다. 주간 일정과 조·학년 선택을 확인해 주세요.');
        return;
      }
      job.identity=JSON.stringify(b);
      job.snapshot=JSON.stringify(model);
      const {blob,hasLogo}=await PSWeeklyNoticeImage.render(model,b,show);
      if(!valid(job))return;
      const filename=[b.name,model.scope,'주간일정',model.start].join('_').replace(/[\\/:*?"<>|\x00-\x1F]/g,'-')+'.png';
      job.file=new File([blob],filename,{type:'image/png'});
      job.url=URL.createObjectURL(blob);
      preview.alt=description(model,b.name,show);
      preview.src=job.url;
      await preview.decode();
      if(!valid(job))return;
      preview.hidden=false;
      loading.hidden=true;
      preview.parentElement.scrollTop=0;
      places.parentNode.hidden=!model.days.some(d=>d.events.some(e=>e.place));
      places.setAttribute('aria-pressed',String(show));
      share.hidden=!canShare(job.file);
      copy.hidden=(!share.hidden && matchMedia('(max-width:680px)').matches)||!(navigator.clipboard?.write&&window.ClipboardItem);
      save.hidden=false;
      actions.forEach(el=>el.classList.remove('wn-primary'));
      actions.find(el=>!el.hidden).classList.add('wn-primary');
      tip.textContent=!share.hidden?'공유 목록에서 카카오톡을 선택한 뒤 대화방을 확인하세요.':
        !copy.hidden?'이미지를 복사해 카카오톡 대화방에 붙여넣으세요.':'이미지를 저장한 뒤 카카오톡 대화방에 첨부하세요.';
      job.logoNote=hasLogo?'':'로고를 불러오지 못해 팀 이름만 표시합니다.';
      message.textContent=job.logoNote;
    }catch(error){
      if(job!==current)return;
      fail(error instanceof RangeError?'일정이 많습니다. 조 또는 학년을 선택해 다시 시도해 주세요.':
        '주간 일정을 확인할 수 없습니다. 조·학년 선택과 동기화 상태를 확인해 주세요.');
    }
  }
  async function send(mode){
    const job=current;
    if(!job?.file||job.busy||!valid(job))return;
    job.busy=true;
    places.disabled=true;
    actions.forEach(el=>el.disabled=true);
    try{
      if(mode==='share'){
        await navigator.share({files:[job.file]});
        if(job===current)message.textContent=job.logoNote;
      }else{
        await navigator.clipboard.write([new ClipboardItem({'image/png':job.file})]);
        if(job===current)message.textContent='이미지를 복사했습니다. 카톡에 붙여넣으세요.';
      }
    }catch(error){
      if(job===current&&error.name!=='AbortError'){
        message.textContent=[job.logoNote,'이미지를 저장한 뒤 카카오톡에서 첨부해 주세요.'].filter(Boolean).join(' ');
      }
    }finally{
      if(job===current){
        job.busy=false;
        places.disabled=false;
        actions.forEach(el=>el.disabled=false);
      }
    }
  }
  open.onclick=()=>{
    update();
    if(open.hidden||dialog.open)return;
    dialog.showModal();
    focusNotice(true);
    create(true);
  };
  get('Close').onclick=close;
  places.onclick=()=>{if(valid(current))create(!current.show);};
  share.onclick=()=>send('share');
  copy.onclick=()=>send('copy');
  save.onclick=()=>{
    if(!current?.file||!valid(current))return;
    const link=document.createElement('a');
    link.href=current.url;link.download=current.file.name;
    document.body.append(link);link.click();link.remove();
  };
  dialog.addEventListener('close',()=>{if(!dialog.open){dispose();focusNotice(false);}});
  window.addEventListener('pagehide',close);
  window.addEventListener('storage',e=>{
    if(!e.key||['ps_active_ws','ps_cache_owner_v1','ps_ws_switch_guard_v1','ps_ws_switch_epoch_v1',
        'ps_sync_session','cs_perms_v1','scout_tool_v1','process_coach_v1'].includes(e.key)){
      update();
      if(current?.file)valid(current);
    }
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)update();});
  window.addEventListener('ps-auth-state',update);
  window.addEventListener('message',e=>{
    if(e.source===parent&&e.data?.source==='process-studio'&&e.data.type==='ps-auth-state')update();
  });
  update();
})();
