// 테스트 전용 · 날짜·상대 팀으로 빈 경기 사본을 구분하던 동작을 검증한다.
function mb2Dedupe(){
  if(window.__mb2Deduped)return; window.__mb2Deduped=1;
  try{
    var st=matchLoad(),list=st.matches||[],seen={},drop={};
    function hasContent(m){
      return !!(m.live||(m.squadIds&&m.squadIds.length)||(m.startingIds&&m.startingIds.length)||(m.fifaPlans&&m.fifaPlans.length)
        ||(m.boardLinks&&m.boardLinks.length)||m.attack||m.defense||m.attackTransition||m.defenseTransition||m.setPlay
        ||m.briefing||m.reviewGood||m.reviewImprove||m.trainingAction||m.resultSummary||m.scoreUs!==""||m.scoreThem!==""||matchPhaseReviewHas(m)
        ||(m.phaseBoards&&Object.keys(m.phaseBoards.boards||{}).some(function(k){var b=m.phaseBoards.boards[k];return (b.us&&b.us.length)||(b.opp&&b.opp.length)||(b.drawings&&b.drawings.length);})));
    }
    list.forEach(function(m){
      var k=(m.date||"")+"|"+String(m.opponent||"").trim();
      if(!seen[k]){seen[k]=m;return;}
      var a=seen[k],b=m;
      if(hasContent(a)&&hasContent(b))return;          /* 둘 다 내용 있으면 건드리지 않는다 */
      if(hasContent(b)&&!hasContent(a)){drop[a.id]=1;seen[k]=b;}
      else drop[b.id]=1;
    });
    var ids=Object.keys(drop);
    if(ids.length){
      st.matches=list.filter(function(m){return !drop[m.id];});
      if(drop[matchCurrent])matchCurrent=st.matches.length?matchDefaultId(st.matches):"";   /* 1.672 */
      matchSaveNow();
    }
  }catch(_){}
}
