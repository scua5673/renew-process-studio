(function(){
  function wireTeamWorkspace(){
    var view=document.getElementById('teamView');
    var nav=document.querySelector('.tm-view-switch');
    if(!view||!nav||nav.dataset.wired)return;
    nav.dataset.wired='1';
    function applyMode(mode){
      if(mode==='status'){   /* 상태 관리는 명단 페이지로 통합 — 옛 진입로는 명단+접이 오픈으로 */
        mode='roster';
        try{var dm=document.getElementById('tmStatusMore');if(dm)dm.open=true;}catch(_){}
      }
      if(mode!=='roster')mode='formation';
      [].forEach.call(nav.querySelectorAll('button[data-tm-mode]'),function(x){
        var active=x.getAttribute('data-tm-mode')===mode;
        x.classList.toggle('on',active);
        x.setAttribute('aria-selected',active?'true':'false');
      });
      view.classList.toggle('tm-mode-roster',mode==='roster');
      view.classList.toggle('tm-mode-formation',mode==='formation');
      view.classList.toggle('tm-mode-status',mode==='status');
      view.dataset.tmMode=mode;
      /* 명단 모드 진입 시 접이 안 상태 콘텐츠도 렌더 (열려 있을 때 바로 최신) */
      if(mode==='roster'){try{window.stFilter=null;window.renderStatusView&&window.renderStatusView();}catch(_){}}
      /* 모드를 직접 바꾸면 부상·재활 필터는 풀어준다 */
      view.classList.remove('tm-filter-bad');
      var _hb=view.querySelector('.tm-hero-sub');if(_hb)_hb.classList.remove('on');
    }
    window.__tmApplyMode=applyMode;
    /* 접이를 열 때 상태 콘텐츠 렌더 */
    var dmore=document.getElementById('tmStatusMore');
    if(dmore&&!dmore.__wired){dmore.__wired=1;
      dmore.addEventListener('toggle',function(){if(dmore.open){try{window.renderStatusView&&window.renderStatusView();}catch(_){}}});
    }
    /* 상태 스트립 '부상·재활' 클릭 = 상태 관리 모드 + 해당 선수만 필터 (다시 누르면 해제) */
    var badBtn=view.querySelector('.tm-hero-sub');
    if(badBtn){
      badBtn.style.cursor='pointer';badBtn.title='부상·재활 선수만 보기';
      badBtn.addEventListener('click',function(){
        if(view.classList.contains('tm-filter-bad')){
          view.classList.remove('tm-filter-bad');badBtn.classList.remove('on');
        }else{
          applyMode('status');
          view.classList.add('tm-filter-bad');badBtn.classList.add('on');
        }
      });
    }
    nav.addEventListener('click',function(e){
      var b=e.target.closest('button[data-tm-mode]');if(!b)return;
      var mode=b.getAttribute('data-tm-mode');
      applyMode(mode);
    });
    var initial=nav.querySelector('button[data-tm-mode].on');
    applyMode(initial&&initial.getAttribute('data-tm-mode'));
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wireTeamWorkspace);
  else wireTeamWorkspace();
  /* 포지션 ⋯ 메뉴 — 바깥을 누르면 닫힌다 */
  document.addEventListener('click',function(e){
    var m=document.getElementById('posEtcMenu');
    if(m&&!m.hidden&&!e.target.closest('#posEtcBtn')&&!e.target.closest('#posEtcMenu'))m.hidden=true;
  });
})();
