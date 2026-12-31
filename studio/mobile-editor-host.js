/* The phone layout is available only in Studio's own board frame. Document
   permissions, read-only guards and workspace ownership still apply. */
(function(win){
  // Keep access to saved quick boards, depth charts and the former viewer.
  // Switching on the next load never abandons an open, unsaved document.
  function preferred(){
    try{return win.localStorage.getItem('ps_mobile_layout_v1')!=='classic';}
    catch(_){return true;}
  }
  const enabled=preferred();
  win.document.addEventListener('DOMContentLoaded',()=>{
    const doc=win.document,after=doc.getElementById('themeSw')?.closest('.gp-row');
    if(!after)return;
    const row=doc.createElement('div');
    row.className='gp-row';
    row.dataset.gpTab='general';
    const label=doc.createElement('span'),btn=doc.createElement('button');
    label.className='gp-lb';btn.type='button';btn.id='psMobileLayout';btn.className='btn';
    function update(){
      const next=preferred();
      label.textContent=next===enabled?'모바일 편집기':'다음 접속부터 적용';
      btn.setAttribute('aria-label','모바일 편집기');
      btn.setAttribute('aria-pressed',String(next));
      btn.textContent=next?'사용 중':'이전 화면';
    }
    btn.onclick=()=>{
      try{win.localStorage.setItem('ps_mobile_layout_v1',preferred()?'classic':'edit');update();}
      catch(_){label.textContent='설정을 저장하지 못했습니다';}
    };
    const mq=win.matchMedia('(max-width:767px)');
    function sync(){if(mq.matches){if(!row.isConnected)after.after(row);update();}else row.remove();}
    row.append(label,btn);mq.addEventListener('change',sync);sync();
  });
  function home(){
    try {
      return enabled&&!win.location.search&&!win.location.hash&&win.innerWidth<768&&
        win.document.documentElement.dataset.psDevice==='phone'&&!!win.localStorage.getItem('ps_sync_session');
    }catch(_){return false;}
  }
  function canOpen(frame){
    try {
      const doc=win.document;
      if(!enabled||!frame||doc.getElementById('fBoard')?.contentWindow!==frame||doc.body.classList.contains('ps-player-idp-only'))return false;
      if(!win.PSSync?.dataUnlocked()||!win.PSSync.session()?.uid||!win.PSPerms?.canEdit('board'))return false;
      return win.PSPerms.role()!=='player';
    }catch(_){return false;}
  }
  win.PSMobileEditors={enabled,home,canOpen};
})(window);
