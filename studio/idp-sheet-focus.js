/* 1.660 — 모달 공통 접근성: 닫힌 시트를 접근성 트리에서 감추고,
   열린 동안 뒤 콘텐츠를 잠그며 초점이 시트 밖으로 빠져나가지 않게 한다. */
(function(){
  var masks=[].slice.call(document.querySelectorAll('.mask')),lastFocus=null,active=null;
  var bg=[document.querySelector('.top'),document.querySelector('.stage')].filter(Boolean);
  function focusable(root){
    return [].slice.call(root.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])'))
      .filter(function(el){return el.offsetParent!==null&&el.getAttribute('aria-hidden')!=='true';});
  }
  function setBgLocked(lock){
    bg.forEach(function(el){
      try{el.inert=lock;}catch(_){}
      if(lock)el.setAttribute('aria-hidden','true');else el.removeAttribute('aria-hidden');
    });
    document.body.classList.toggle('idp-modal-open',lock);
  }
  function sync(){
    var open=masks.filter(function(m){return m.classList.contains('on');}).pop()||null;
    masks.forEach(function(m){m.setAttribute('aria-hidden',m===open?'false':'true');});
    if(open===active)return;
    if(open){
      if(!active)lastFocus=document.activeElement;
      active=open;setBgLocked(true);
      setTimeout(function(){
        if(active!==open)return;
        var box=open.querySelector('.modal'),items=focusable(open);
        try{(items[0]||box).focus({preventScroll:true});}catch(_){try{(items[0]||box).focus();}catch(__){}}
      },20);
    }else{
      active=null;setBgLocked(false);
      if(lastFocus&&document.contains(lastFocus)){try{lastFocus.focus({preventScroll:true});}catch(_){}}
      lastFocus=null;
    }
  }
  masks.forEach(function(m){new MutationObserver(sync).observe(m,{attributes:true,attributeFilter:['class']});});
  document.addEventListener('keydown',function(e){
    if(!active)return;
    /* 위에 확인창이 열렸다면 그 확인창이 키보드와 Escape를 전담한다. */
    if(document.querySelector('.ps-confirm-overlay'))return;
    if(e.key==='Escape'){
      e.preventDefault();
      var close=active.id==='mask'?document.getElementById('mCancel'):
        active.querySelector('#gsCancel,#ssCancel');
      if(close)close.click();else active.classList.remove('on');
      return;
    }
    if(e.key!=='Tab')return;
    var items=focusable(active);if(!items.length){e.preventDefault();return;}
    var first=items[0],last=items[items.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  });
  sync();
})();
