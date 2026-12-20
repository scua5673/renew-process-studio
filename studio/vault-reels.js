/* The library owns this tab. Never expose the editor to a guest or a team-only administrator. */
(function(){
  'use strict';
  if (parent===window) return;
  let host,btn,modal,frame,uid='',epoch=0,verified=0,pending=false,auto=false;
  const sync=()=>parent.PSSync;
  function owner(){
    try {return sync().dataUnlocked()===true ? String(sync().session()?.uid||'') : '';}
    catch(_){return '';}
  }
  function dismiss(){
    if(modal){modal.close();modal.remove();}
    frame=modal=null;
    if(btn?.isConnected)btn.focus({preventScroll:true});
  }
  function invalidate(){
    epoch++;verified=0;pending=false;uid='';
    if(btn)btn.remove();
    dismiss();
  }
  async function gate(open=false){
    const id=owner();
    if(id!==uid)invalidate();
    uid=id;
    if(!id||!host?.isConnected||pending)return;
    if(!open&&verified&&Date.now()-verified<60000)return;
    const turn=++epoch;
    pending=true;
    let ok=false;
    try{ok=await sync().reelsAdmin();}catch(_){ok=false;}
    if(epoch!==turn)return;
    pending=false;
    if(id!==owner()||ok!==true){invalidate();return;}
    verified=Date.now();
    if(!btn){
      btn=document.createElement('button');btn.type='button';btn.id='vaultReelsTab';
      btn.textContent='릴스 작업실';btn.setAttribute('role','tab');btn.setAttribute('aria-selected','false');
      btn.setAttribute('aria-haspopup','dialog');btn.onclick=()=>gate(true);
    }
    if(!btn.isConnected)host.insertBefore(btn,host.children[1]||null);
    if(!auto&&new URLSearchParams(parent.location.search).get('mode')==='reels'){
      auto=true;open=true;
    }
    if(!open||modal)return;
    modal=document.createElement('dialog');modal.setAttribute('aria-label','보관함 · 릴스 작업실');
    modal.style.cssText='position:fixed;inset:0;margin:0;padding:0;border:0;overflow:hidden;width:100%;height:100%;max-width:none;max-height:none;background:var(--panel,#fff)';
    frame=document.createElement('iframe');frame.title='릴스 작업실';frame.style.cssText='display:block;border:0;width:100%;height:100%';
    frame.src='reels.html?v='+encodeURIComponent(parent.PS_BUILD||'');
    modal.appendChild(frame);document.body.appendChild(modal);modal.showModal();
    modal.addEventListener('cancel',e=>{e.preventDefault();if(frame?.contentWindow?.leaveEditor)frame.contentWindow.leaveEditor();else dismiss();});
  }
  function mount(nav){if(nav){host=nav;gate();}}
  function auth(locked){
    if(locked||owner()!==uid)invalidate();
    if(!locked&&host)gate();
  }
  window.PSVaultReels={mount,context(w){
    if(!frame||w!==frame.contentWindow||!verified||uid!==owner())return null;
    const account=uid,ref=frame;
    const current=()=>frame===ref&&verified>0&&account===owner()&&uid===account;
    const buttons=Array.from(host.querySelectorAll('button[role="tab"]'));
    const tabs=buttons.map(el=>({label:el.textContent,active:el===btn}));
    const subtitle=host.parentElement.querySelector('.df-sub')?.textContent||'';
    return {account,current,tabs,subtitle,close(index){
      if(!current())return;
      const target=buttons[index];
      dismiss();
      if(target&&target!==btn&&target.isConnected&&target.parentElement===host){
        target.focus({preventScroll:true});
        target.click();
      }
    }};
  }};
  addEventListener('message',e=>{
    if(e.source===parent&&e.origin===location.origin&&e.data?.source==='process-studio'&&e.data.type==='ps-auth-state')
      auth(e.data.unlocked===false);
  });
  addEventListener('storage',e=>{if(!e.key||e.key==='ps_sync_session'||e.key==='ps_cache_owner_v1')auth(false);});
  addEventListener('pageshow',()=>auth(false));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)auth(false);});
  mount(document.querySelector('#sessionView .vault-section-seg'));
})();
