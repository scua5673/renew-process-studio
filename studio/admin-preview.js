/* Each selection gets an isolated board. Only send scene data over the port
   handed to this page by that exact sandbox, never over a global broadcast. */
(function(w){
  'use strict';
  function mount(figure,page,frames,button,current){
    var frame=document.createElement('iframe'),port=null,closed=false,playing=false;
    var notice=figure.querySelector('figcaption'),saved=figure.querySelector('img');
    var playLabel=button&&button.textContent;
    frame.className='ac-original';
    frame.title=page.label||'저장된 장면';
    frame.setAttribute('sandbox','allow-scripts');
    frame.tabIndex=-1;
    frame.referrerPolicy='no-referrer';
    frame.src='/studio/board.html?community_view=1&admin_preview=1';
    function valid(){return !closed&&figure.isConnected&&current();}
    function close(){
      closed=true;
      clearTimeout(timer);
      w.removeEventListener('message',connect);
      if(port)port.close();
      frame.remove();
    }
    function failed(){
      if(!valid())return;
      close();
      if(button){state(false);button.disabled=true;}
      if(saved&&!saved.isConnected)saved=null;
      if(saved)saved.hidden=false;
      notice.hidden=false;
      notice.textContent=saved?'원본을 열 수 없어 저장된 미리보기를 표시합니다.':'원본 장면을 불러오지 못했습니다.';
    }
    function state(on){
      playing=on;
      if(button){
        button.disabled=false;
        button.setAttribute('aria-pressed',String(on));
        button.textContent=on?'■ 정지':playLabel;
      }
    }
    function connect(e){
      if(!valid()||e.source!==frame.contentWindow||e.origin!=='null'||!e.data||e.data.type!=='ps-board-ready'||!e.ports[0])return;
      w.removeEventListener('message',connect);
      port=e.ports[0];
      port.onmessage=function(event){
        if(!valid())return;
        var data=event.data;
        if(!data||data.type!=='shown'||!Number.isFinite(data.ratio)||data.ratio<=0)return failed();
        clearTimeout(timer);
        frame.style.aspectRatio=String(data.ratio);
        frame.style.setProperty('--ac-ratio',String(data.ratio));
        frame.classList.add('ready');
        if(saved)saved.hidden=true;
        notice.hidden=!data.missing;
        if(data.missing)notice.textContent='원본에 포함되지 않은 기기 사진은 표시할 수 없습니다.';
        state(false);
      };
      try{port.postMessage({type:'scene',scene:page.scene});}catch(_){failed();}
    }
    function toggle(){
      if(!valid()||!port||!frames)return;
      try{
        port.postMessage(playing?{type:'stop'}:{type:'play',frames:frames.map(function(f){return f.scene;})});
        state(!playing);
      }catch(_){failed();}
    }
    var timer=setTimeout(failed,20000);
    w.addEventListener('message',connect);
    figure.prepend(frame);
    return {close:close,toggle:toggle};
  }
  w.PSAdminPreview={mount:mount};
})(window);
