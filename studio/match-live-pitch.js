/* 실시간 경기와 그 경기에서 보관한 작전판의 골문, 골라인 바깥 공간. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSMatchPitch=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  // 골문 너비를 100으로 두고 양쪽 포스트, 뒤 지지대와 그물을 같은 좌표로 그린다.
  function goal(base,cy,side,width,height){
    const net=[];
    for(let i=-40;i<=40;i+=10)net.push('M0 '+i+'L35 '+i*.92);
    for(let i=1;i<4;i++)net.push('M'+(i*9)+' '+(-50+i)+'v'+(100-i*2));
    return `<g transform="translate(${base} ${cy}) scale(${side*width/100} ${height/100})" pointer-events="none" stroke-linejoin="round" fill="none">
      <path d="M1 -50L37 -46V46L1 50Z" fill="rgb(10 27 38)" fill-opacity=".46" stroke="rgb(12 43 48)" stroke-width="5" opacity=".86"/>
      <path class="lm-goal-net" d="${net.join(' ')}" stroke="white" stroke-opacity=".74" stroke-width="1.6"/>
      <path class="pitch-goal-frame" d="M0 -50L36 -46V46L0 50" stroke="white" stroke-width="4"/>
      <path d="M0 -50V50" stroke="white" stroke-width="5"/>
      <g fill="white" stroke="rgb(30 54 65)" stroke-width="1.6"><circle cy="-50" r="5.2"/><circle cy="50" r="5.2"/></g>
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
