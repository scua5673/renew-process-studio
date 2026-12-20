// 테스트 전용 · 구버전 설치 실패 이벤트의 6시간 제한을 검증한다.
function psUpdSwFailed(){
  try{
    var k='ps_upd_swfail_at',t=+(localStorage.getItem(k)||0); if(t&&Date.now()-t<21600000)return;
    localStorage.setItem(k,String(Date.now()));
    if(window.PSSync&&PSSync.event)PSSync.event('update_sw_failed',{status:'error',feature:'app',error_code:'sw_redundant'});
  }catch(_){}
}
