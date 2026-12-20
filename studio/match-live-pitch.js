/* 실시간 경기와 그 경기에서 보관한 작전판의 골문, 골라인 바깥 공간. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSMatchPitch=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  // 평면도에서 골라인은 그대로 두고 두 포스트부터 바깥으로 규격에 맞는 그물을 그린다.
  function goal(base,cy,side,depth,height){
    const mesh='M9 -50V50 M19 -50V50 M0 -37.5H28 M0 -25H28 M0 -12.5H28 M0 0H28 M0 12.5H28 M0 25H28 M0 37.5H28';
    return `<g transform="translate(${base} ${cy}) scale(${side*depth/28} ${height/100})" pointer-events="none" fill="none" stroke="white">
      <rect x="0" y="-50" width="28" height="100" fill="white" fill-opacity=".12" stroke="none"/>
      <path class="lm-goal-net" d="${mesh}" stroke-opacity=".46" stroke-width=".8" vector-effect="non-scaling-stroke"/>
      <path class="pitch-goal-frame" d="M0 -50H28V50H0" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M0 -50V50" stroke-width="2" stroke-opacity=".74"/>
      <g fill="white" stroke="none"><circle cy="-50" r="3.1"/><circle cy="50" r="3.1"/></g>
    </g>`;
  }
  // 반 코트는 11인제 고정 크기 대신 실제 규격의 경계에서 잰다. 선수 좌표는 그대로 둔다.
  function bounds(r,vertical,flip,half,right,set){
    const dx=r.PW*(set ? .10 : .05), dy=r.PH*(set ? .13 : .055);
    const edge=r.PW*.038;
    const x=half&&right?r.CX-edge:r.L-dx, y=r.T-dy;
    const w=(half&&!right?r.CX+edge:r.R+dx)-x, h=r.PH+2*dy;
    if(!vertical)return [x,y,w,h];
    return flip?[2*r.CY-y-h,x,h,w]:[y,2*r.CX-x-w,h,w];
  }
  function limits(r,half,right){
    const dx=r.PW*.068,dy=r.PH*.098;
    const x=half&&right?r.CX:r.L-dx;
    return [x,r.T-dy,(half&&!right?r.CX:r.R+dx)-x,r.PH+2*dy];
  }
  // 배열 순서와 선수 ID는 교체·등번호에 쓰인다. 두 팀의 그리기 순서만 정렬한다.
  function homeOnTop(players){
    const home=[],away=[];
    let low=Infinity,high=-Infinity;
    for(const p of players){
      if(p.coach)continue;
      if(p.team==='blue'){home.push(p);low=Math.min(low,p.z??1e9);}
      if(p.team==='red'){away.push(p);high=Math.max(high,p.z??1e9);}
    }
    if(!home.length || !away.length || high<low)return;
    const order=(a,b)=>(a.z??1e9)-(b.z??1e9);
    away.sort(order).concat(home.sort(order)).forEach((p,i)=>{p.z=i;});
  }
  // 이전 수비 세트피스는 이름표를 자동으로 위에 놓았다. 이후 직접 고른 위치는 유지한다.
  function setPieceNames(s){
    if(s.liveNames===2)return s;
    const namePos=s.pvSide==='own' ? 'below' : s.namePos || 'below';
    return {...s,namePos,liveNames:2};
  }
  return {goal,bounds,limits,homeOnTop,setPieceNames};
});
