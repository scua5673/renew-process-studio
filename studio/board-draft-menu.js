/* Recovery is opt-in. Closing this panel never dismisses an offer or changes storage.
   Keep the original button nodes: board-rescue also attaches handlers to them. */
(function (w, doc) {
  'use strict';
  const button=doc.createElement('button');
  button.type='button';
  button.id='boardDraftToggle';
  button.hidden=true;
  button.title='임시 보관';
  button.setAttribute('aria-label','임시 보관');
  button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-controls','boardDraftPanel');
  button.setAttribute('aria-expanded','false');
  button.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><path d="M3 4v6h6M3.4 10a9 9 0 1 1 .9 6M12 7v5l3 2"/></svg><span>임시 보관</span><b aria-hidden="true"></b>';
  const panel=doc.createElement('section');
  panel.id='boardDraftPanel';
  panel.hidden=true;
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-labelledby','boardDraftTitle');
  panel.innerHTML='<div class="draft-head"><strong id="boardDraftTitle">임시 보관</strong><button type="button" aria-label="닫기"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>';
  const dismiss=panel.querySelector('button');
  const entries=new Map();
  let timer,anchor=button;
  function close(focus=false) {
    if(panel.hidden)return;
    clearInterval(timer);
    panel.hidden=true;
    anchor.setAttribute('aria-expanded','false');
    if(focus&&!anchor.hidden)anchor.focus({preventScroll:true});
    w.frameElement?.ownerDocument.removeEventListener('pointerdown',outside,true);
    anchor=button;
  }
  function allowed(check) {
    try{return check() && !localStorage.getItem('ps_ws_switch_guard_v1');}
    catch{return false;}
  }
  function sync() {
    let count=0;
    entries.forEach((check,row)=>{
      const hidden=!allowed(check);
      if(row.hidden!==hidden)row.hidden=hidden;
      if(!row.hidden)count++;
    });
    if(button.hidden!==(count===0))button.hidden=count===0;
    const counter=button.querySelector('b');
    if(counter.textContent!==String(count))counter.textContent=String(count);
    if(!count)close();
  }
  function add(row,check,ago) {
    const stamp=doc.createElement('small');
    stamp.textContent=ago;
    row.querySelector('.bd-tx,.vd-tx').appendChild(stamp);
    if(!panel.isConnected)doc.body.appendChild(panel);
    entries.set(row,check);
    if(row.id==='boardDraftBar')dismiss.parentNode.after(row);
    else panel.appendChild(row);
    sync();
  }
  function remove(row) {
    if(!entries.delete(row))return;
    row.remove();
    close();
    sync();
  }
  function place() {
    if(panel.hidden)return;
    const rect=anchor.getBoundingClientRect();
    if(!rect.width||!rect.height||rect.bottom<0||rect.top>w.innerHeight||!panel.offsetWidth)return close();
    const right=anchor===button?rect.right:w.innerWidth;
    const bottom=anchor===button?rect.bottom:0;
    panel.style.left=Math.max(8,Math.min(right-panel.offsetWidth,w.innerWidth-panel.offsetWidth-8))+'px';
    panel.style.top=Math.max(8,Math.min(bottom+8,w.innerHeight-panel.offsetHeight-8))+'px';
  }
  function toggle(e) {
    e.stopPropagation();
    if(!panel.hidden)return close(true);
    sync();
    if(button.hidden)return;
    anchor=e.currentTarget;
    w.frameElement?.ownerDocument.addEventListener('pointerdown',outside,true);
    panel.hidden=false;
    anchor.setAttribute('aria-expanded','true');
    place();
    if(panel.hidden)return;
    dismiss.focus({preventScroll:true});
    timer=w.setInterval(()=>{sync();place();},700);
  }
  button.onclick=toggle;
  // The phone's header belongs to the shell, while the board's page strip is folded.
  function phoneButton() {
    const mobile=button.cloneNode(true);
    mobile.id='mobileBoardDraftToggle';
    mobile.removeAttribute('aria-controls');
    mobile.querySelector('span').remove();
    mobile.querySelector('b').remove();
    mobile.onclick=toggle;
    return mobile;
  }
  dismiss.onclick=()=>close(true);
  // Recheck the exact offer before any existing restore, save or discard handler runs.
  panel.addEventListener('click',e=>{
    const row=e.target.closest('#boardDraftBar,#psVaultDraftBar');
    if(!row||!e.target.closest('button'))return;
    if(panel.hidden||row.hidden||!allowed(entries.get(row))){
      e.preventDefault();
      e.stopImmediatePropagation();
      sync();
    }
    close();
  },true);
  function outside(e) {
    if(!panel.hidden&&!panel.contains(e.target)&&!anchor.contains(e.target))close();
  }
  doc.addEventListener('pointerdown',outside,true);
  doc.addEventListener('focusin',outside,true);
  for(const type of ['keydown','keyup'])w.addEventListener(type,e=>{
    if(panel.hidden||!panel.contains(e.target))return;
    e.stopPropagation();
    if(type==='keydown'&&e.key==='Escape'){e.preventDefault();close(true);}
  },true);
  w.addEventListener('resize',place);
  w.addEventListener('pagehide',()=>close());
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)close();else sync();});
  w.addEventListener('ps-auth-state',()=>{close();sync();});
  w.addEventListener('storage',e=>{
    if(!e.key||['ps_active_ws','ps_cache_owner_v1','ps_ws_switch_guard_v1','ps_ws_switch_epoch_v1','ps_sync_session'].includes(e.key)){
      close();sync();
    }
  });
  w.PSBoardDraftMenu={button,phoneButton,add,remove};
})(window,document);
