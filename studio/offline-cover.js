/* 3.428 — 인터넷 없이 다시 연 앱에서 작전판 · 보관함을 쓴다(오픈 채팅 질문 «갤탭으로 할 때 데이터 연결 안 되어 있어도 그리거나 미리 저장한 것을 보여 줄 수 있나요?»).
   앱을 닫으면 서버와 같은 팀 자료(일정 · 선수단 · IDP 공개본 …)를 기기에서 지운다(sync.js wipeTeamCacheSoft — 2.675 · 2.819).
   다음에 인터넷 없이 열면 sync.js renderCacheWait 가 «오프라인이에요 · 팀 자료는 인터넷이 연결되면 나타나요» 덮개를
   화면 칸(.frames) 전체에 깔아 작전판까지 가렸다 — 작전판 · 보관함 자료는 지우지 않았는데도 그리지도 보여 주지도 못했다.
   이제 덮개는 지운 자료를 쓰는 화면(팀 운영 · IDP · 게임모델 …)에서만 보인다. 지우지 않는 자료로 도는 화면(KEEP)에서는 걷힌다.
   덮개 자체(문구 · «다시 시도» · 걷히는 때)는 sync.js 그대로 — 여기서는 class 하나와 안내 한 줄만 단다. 저장하는 것 없음. */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else{root.PSOfflineCover=api;if(root.document)api.mount(root.document);}
})(typeof self!=='undefined'?self:this,function(){
  'use strict';
  /* 닫을 때 지우지 않는 자료로 도는 화면(app.html showApp 의 이름): 작전판 · 보관함(보관함 자료 · 내 작업 보드 — sync.js BOARD_KEEP 와 보관함 표)
     · 개인 노트 · 메모(PERSONAL) · 프로필(이 기기 IndexedDB) · 양식 · 매치데스크(PERSONAL) */
  var KEEP=['board','design','note','memo','profile','print','analysis'];
  var OFF='ps-cw-offline',NOTE='작전판 · 보관함 · 개인 노트는 지금도 쓸 수 있어요.';
  function keep(app){return KEEP.indexOf(String(app||''))>=0;}
  function css(){
    return KEEP.map(function(a){return 'body[data-ps-app="'+a+'"] #psCacheWait.'+OFF;}).join(',')+'{display:none!important}'
      +'#psCacheWait .ps-cw-keep{display:block;margin-top:6px;font-size:13px;color:var(--gray,#646a73)}';
  }
  /* 덮개가 «오프라인» 판(다시 시도 단추가 있는 판)인지 — «팀에서 받는 중…»(온라인 5초)은 그대로 둔다 */
  function offline(ov){return !!(ov&&ov.querySelector&&ov.querySelector('[data-ps-cw-retry]'));}
  function paint(doc){
    var ov=doc.getElementById('psCacheWait');
    if(!ov)return false;
    var on=offline(ov);
    if(ov.classList.contains(OFF)!==on)ov.classList.toggle(OFF,on);
    if(on&&!ov.querySelector('.ps-cw-keep')){
      var box=ov.querySelector('[data-ps-cw-retry]').parentNode,line=doc.createElement('span');
      line.className='ps-cw-keep';line.textContent=NOTE;
      box.insertBefore(line,box.querySelector('[data-ps-cw-retry]'));
    }
    return on;
  }
  function mount(doc){
    if(!doc||doc.__psOfflineCover)return;
    doc.__psOfflineCover=1;
    function start(){
      var host=doc.querySelector('.frames');
      if(!host||!doc.head)return;
      var st=doc.createElement('style');st.id='ps-offline-cover-css';st.textContent=css();doc.head.appendChild(st);
      paint(doc);
      /* 덮개는 sync.js 가 붙였다 떼고 안의 글을 바꿔 그린다 — 칸의 자식 바뀜만 본다(속성은 안 본다: class 를 바꿔도 다시 돌지 않게) */
      try{new MutationObserver(function(){paint(doc);}).observe(host,{childList:true,subtree:true});}catch(e){api.diag=String(e&&e.message||e);}
    }
    if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start);else start();
  }
  var api={KEEP:KEEP,keep:keep,css:css,offline:offline,paint:paint,mount:mount,NOTE:NOTE,diag:''};
  return api;
});
