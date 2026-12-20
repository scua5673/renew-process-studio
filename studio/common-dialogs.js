/* ==== PWA 안전 다이얼로그: 네이티브 confirm()/prompt() 대체 (설치형 PWA에서 차단됨) ==== */
window.PSInstallDialogs=function(){
  if(window.psConfirm)return false;
  function build(msg, withInput, def, onOk, onCancel){
    var ov=document.createElement('div');
    ov.style.cssText='position:fixed;inset:0;background:rgba(10,14,20,.45);z-index:2147483000;display:flex;align-items:center;justify-content:center;-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)';
    var dark=false; try{dark=document.body.classList.contains('fmdark');}catch(_){}
    var bx=document.createElement('div');
    bx.style.cssText='background:'+(dark?'#1C232E':'#fff')+';color:'+(dark?'#E7EBF1':'#14161A')+';border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.35);padding:18px 18px 14px;width:min(320px,86vw);font:inherit';
    var tx=document.createElement('div');tx.style.cssText='font-size:14px;line-height:1.5;white-space:pre-wrap;margin-bottom:12px;word-break:break-word';tx.textContent=msg;bx.appendChild(tx);
    var inp=null;
    if(withInput){
      inp=document.createElement('input');inp.type='text';inp.value=(def==null?'':String(def));
      inp.style.cssText='width:100%;box-sizing:border-box;font-size:14px;padding:9px 10px;border:1.5px solid rgba(128,140,160,.45);border-radius:10px;margin-bottom:12px;background:transparent;color:inherit;outline:none';
      bx.appendChild(inp);
    }
    var row=document.createElement('div');row.style.cssText='display:flex;gap:8px;justify-content:flex-end';
    var bc=document.createElement('button');bc.type='button';bc.textContent='취소';
    bc.style.cssText='font:inherit;font-size:13px;padding:8px 14px;border-radius:10px;border:1px solid rgba(128,140,160,.35);background:transparent;color:inherit;cursor:pointer';
    var bo=document.createElement('button');bo.type='button';bo.textContent='확인';
    bo.style.cssText='font:inherit;font-size:13px;font-weight:600;padding:8px 16px;border-radius:10px;border:0;background:var(--ps-navy,#14213D);color:#fff;cursor:pointer';
    row.appendChild(bc);row.appendChild(bo);bx.appendChild(row);ov.appendChild(bx);
    var done=false;
    function close(){ if(done)return; done=true; document.removeEventListener('keydown',onKey,true); try{ov.remove();}catch(_){} }
    function ok(){ var v=inp?inp.value:true; close(); onOk&&onOk(v); }
    function cancel(){ close(); onCancel&&onCancel(); }
    function onKey(e){ if(e.key==='Escape'){e.stopPropagation();cancel();} else if(e.key==='Enter'){e.stopPropagation();ok();} }
    bo.onclick=ok; bc.onclick=cancel;
    ov.addEventListener('pointerdown',function(e){ if(e.target===ov) cancel(); });
    document.addEventListener('keydown',onKey,true);
    bx.setAttribute('role','dialog');
    bx.setAttribute('aria-modal','true');
    bx.setAttribute('aria-label',msg);
    if(inp)inp.setAttribute('aria-label',msg);
    document.body.appendChild(ov);
    try{ov.animate&&ov.animate([{opacity:0},{opacity:1}],{duration:140,easing:'ease-out'});}catch(_){}
    if(inp){ try{inp.focus();inp.select();}catch(_){} }
  }
  window.psConfirm=function(msg,onOk,onCancel){ build(String(msg),false,null,function(){onOk&&onOk();},onCancel); };
  window.psPrompt=function(msg,def,onOk,onCancel){ build(String(msg),true,def,function(v){onOk&&onOk(v);},onCancel); };
  return true;
};
