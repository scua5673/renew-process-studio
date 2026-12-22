/* Only the opaque-origin admin frame runs this bridge. No account, storage or
   untrusted markup crosses into the parent. Use the editor's own SVG and player. */
(function(){
  'use strict';
  if (parent===window || self.origin!=='null' || !new URLSearchParams(location.search).has('admin_preview')) return;
  function memory(){
    var values=new Map();
    return {getItem:k=>values.get(String(k))??null,setItem:(k,v)=>values.set(String(k),String(v)),
      removeItem:k=>values.delete(String(k)),clear:()=>values.clear(),key:i=>Array.from(values.keys())[i]??null,
      get length(){return values.size;}};
  }
  // Let the normal board boot with empty preferences inside the sandbox.
  Object.defineProperties(window,{frameElement:{value:null},localStorage:{value:memory()},sessionStorage:{value:memory()},indexedDB:{value:undefined}});
  Object.defineProperty(navigator,'storage',{value:undefined});
  window.__psThumbCapturing=true;
  window.__vaultReadOnly=true;
  function policy(value){
    var meta=document.createElement('meta');
    meta.httpEquiv='Content-Security-Policy';meta.content=value;document.head.appendChild(meta);
  }
  policy("connect-src 'none'; img-src data: blob:; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'");
  window.addEventListener('load',function(){
    // Finish loading trusted board code before accepting any saved content.
    policy("default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:");
    var stage=document.getElementById('boardStage'),board=document.getElementById('board');
    if(!stage||!board||typeof loadSnap!=='function')return;
    var css=document.createElement('style');
    css.textContent='body> :not(#boardStage),#boardStage> :not(#board):not(#animCapBar){display:none!important}'+
      'html body #boardStage,html body #boardStage #board{display:block!important;position:fixed!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;min-height:0!important;margin:0!important;padding:0!important;transform:none!important;border:0!important;border-radius:0!important;visibility:visible!important;opacity:1!important;pointer-events:none!important;background:var(--pitchbg)!important}'+
      '#boardStage #animCapBar{bottom:2%!important;top:auto!important}';
    document.head.appendChild(css);
    // A narrow embedded board is not a phone editor. Keep the saved scale
    // relative to the pitch at every preview width, including during playback.
    document.body.classList.add('ps-desktop-work');
    window.__psThumbNoEd=true;
    document.body.appendChild(stage);
    document.body.inert=true;
    var channel=new MessageChannel(),port=channel.port1,scene,box,watch;
    function fit(){
      if(box&&board.getAttribute('viewBox')!==box)board.setAttribute('viewBox',box);
    }
    new MutationObserver(fit).observe(board,{attributes:true,attributeFilter:['viewBox']});
    function show(){
      if(scene.cover){
        var cover=document.createElement('img');
        cover.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;z-index:1000;display:block!important';
        cover.alt='미팅 슬라이드';
        cover.onload=function(){port.postMessage({type:'shown',ratio:cover.naturalWidth/cover.naturalHeight});};
        cover.onerror=function(){port.postMessage({type:'failed'});};
        stage.appendChild(cover);
        cover.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(PSMeetCover.svg(scene.cover));
        return;
      }
      autoOrient=false;
      loadSnap(scene.snap);
      var vb=__exportVB();
      if(!vb.every(Number.isFinite)||vb[2]<=0||vb[3]<=0)throw Error('invalid_board');
      box=vb.join(' ');fit();
      _applyHl(scene.hl);
      var missing=/^@photo:/.test(scene.snap.pitchImg)||/"psblob:[0-9a-f]{16,64}"/.test(JSON.stringify(scene.snap));
      port.postMessage({type:'shown',ratio:vb[2]/vb[3],missing:missing});
    }
    function tick(){
      if(animPlaying)watch=requestAnimationFrame(tick);
      else show();
    }
    function clean(f){
      var snap=__sanitizeSnap(f.snap);
      if(!snap)throw Error('invalid_scene');
      if(!('ball' in snap))snap.ball=null;
      return Object.assign({},f,{snap:snap});
    }
    port.onmessage=function(e){
      try{
        var data=e.data;
        if(data.type==='scene'&&!scene){scene=data.scene.cover?data.scene:clean(data.scene);show();}
        else if(data.type==='play'&&scene&&!animPlaying){
          anim.frames=data.frames.map(clean);
          animHold=+anim.frames[0].__hold||.6;
          animActive=-1;animLoop=false;
          loadSnap(anim.frames[0].snap);
          playAnim();
          watch=requestAnimationFrame(tick);
        }else if(data.type==='stop'&&scene){
          cancelAnimationFrame(watch);stopAnim();show();
        }
      }catch(_){port.postMessage({type:'failed'});}
    };
    parent.postMessage({type:'ps-board-ready'},location.origin,[channel.port2]);
  },{once:true});
})();
