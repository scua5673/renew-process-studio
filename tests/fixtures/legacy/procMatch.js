// 테스트 전용 · 이전 세션 목록의 주제 및 검색어 필터를 검증한다.
function procMatch(s,group,q){
  if(group&&group!=='all'&&s.group!==group)return false;
  if(q){ var hay=[s.session,s.theme,s.letter].concat(s.trainings.map(function(t){return t.name;})).join(' ').toLowerCase(); if(hay.indexOf(q)<0)return false; }
  return true;
}
