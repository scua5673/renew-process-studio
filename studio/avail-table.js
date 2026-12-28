/* 3.308 — 가용인원 › 날짜별 명단을 표로(사용자 11/17 노션 표 «이런식으로 보이게» → 목업 B안: 조마다 묶음 · 학년은 묶음 줄 ·
   열 번호 · 조 · 이름 · 포지션 · 상태 · 부상 · 메모) + «이름 앞에 A팀 B팀 눌러서 선택» = 조 칩 → grpPickOpen(선수단 표의 조 칩과 같은 길).
   scout.html 의 renderAvailDaily 가 머리(날짜 · 묶기) · 바닥(안내 · 일정 · 세션 만들기)을 그리고, 몸통은 avTableBody 가 돌려준다.
   셈(가능 · 쉼 · 필드 · GK · 세션 인원 rc)은 2.942 · 2.956 그대로. 폰(≤600)은 세 열 + «운동 / 참여 못 함» 두 덩어리(2.939 그대로).
   데스크톱은 쉼 선수가 제 학년 자리 아래에(avGroups 가 쉼을 뒤로 세운다) 옅은 줄로 — 2.942 의 조 끝 «쉼 상자»는 걷었다.
   데이터는 모두 있던 것(상태 · 그날 사유 · 부상 기록 · 조 · 학년 · 포지션) — 새 저장 칸 없음. 새 시험 avail-table-3308. */
'use strict';
var AV_TABLE_COLS=7,AV_TABLE_PHONE_COLS=3;
function avSlotPicker(){
  var choices=AV_SLOTS.map(function(slot){
    var on=slot===availSlot;
    return '<button type="button" data-av-slot-pick="'+slot+'" aria-pressed="'+on+'"'+(on?' class="on"':'')+'>'+(slot||'하루')+'</button>';
  }).join('');
  var help=availSlot?'✓는 '+availSlot+'에 따로 기록한 상태입니다. 나머지는 하루 기준으로 표시합니다.':'훈련 시간대를 선택하면 해당 훈련의 인원과 부상자를 따로 기록할 수 있습니다.';
  return '<div class="av-slots"><span class="av-vseg" role="group" aria-label="훈련 시간대">'+choices+'</span><small>'+help+'</small></div>';
}
function avPickerHTML(p,day,slot,isToday,selected,returning){
  return '<div class="av-pick-title"><b id="avPickerTitle">'+esc(p.name||'선수')+' · '+esc(avDayLabel(day)+(slot?' '+slot+' 훈련':''))+'</b><button type="button" data-av-cancel aria-label="닫기">×</button></div><p class="av-pick-help">'+(slot?esc(slot)+' 훈련에만 적용합니다. 하루 상태와 다른 시간대는 그대로입니다.':isToday?'휴식은 오늘만, 불참은 직접 바꿀 때까지 유지돼요. 재활·부상은 복귀 예상일에 다시 물어요.':'선택한 날짜만 수정합니다.')+'</p><div class="av-pick-states" role="group" aria-label="가용 상태">'+AV_ST_ORDER.map(function(k){return '<button type="button" data-k="'+k+'" aria-pressed="'+(k===selected)+'"'+(k===selected?' class="on"':'')+'>'+(k==='ok'&&returning?'복귀 · 가능':AV_ST_LB[k])+'</button>';}).join('')+'</div>'+(isToday?'<div class="av-pick-ret" data-av-ret hidden><b>복귀 예상</b><div class="av-pick-retb" role="group" aria-label="복귀 예상"></div></div>':'')+'<label class="av-pick-note">사유·메모<textarea data-av-note maxlength="2000" rows="3" placeholder="예: 오른쪽 발목 부상"></textarea></label><p class="av-pick-feedback" data-av-save-error role="status" aria-live="polite"></p><div class="av-pick-actions"><button type="button" data-av-cancel>닫기</button><button type="button" data-av-save>기록하기</button></div>';
}
function avDaysHTML(days,today,trainDays,offDays,sumOk,sumRec){
  var h="",pct=function(a,b){return b?Math.round(a/b*100):0;},avgOk=trainDays?Math.round(sumOk/trainDays*10)/10:0;
  h+='<dl class="av-kpi"><div><dt>훈련·경기 일정</dt><dd>'+trainDays+'<span>일</span></dd></div><div><dt>일정일 평균 가용</dt><dd>'+avgOk+'<span>명</span></dd></div><div><dt>상태 확인 인원 중 가용</dt><dd>'+pct(sumOk,sumRec)+'<span>%</span></dd></div><div><dt>OFF · 일정 없음</dt><dd>'+offDays+'<span>일</span></dd></div></dl><div class="av-pn av-date-panel"><div class="hd">날짜별 '+(availSlot?esc(availSlot)+' ':'')+'가용인원<small>날짜를 누르면 명단이 열립니다</small></div>';
  days.forEach(function(x){var c=x.c,rest=c.rest+c.rehab+c.injury+c.out,scheduled=avScheduled(x.kind),selected=x.ymd===(availDay||today),label=avDayLabel(x.ymd)+' 명단 보기';
    h+='<button type="button" class="av-row'+(selected?' is-selected':'')+'" data-av-date="'+x.ymd+'" aria-label="'+esc(label)+'" aria-pressed="'+selected+'"><span class="d">'+(x.d.getMonth()+1)+'/'+x.d.getDate()+'<small>'+['일','월','화','수','목','금','토'][x.d.getDay()]+'</small></span><span class="k '+x.kind+'">'+(x.kind==='match'?'경기':x.kind==='train'?'훈련':x.kind==='off'?'OFF':'일정 없음')+'</span><span class="av-bar" aria-hidden="true">'+(c.rec?'<i class="ok" style="width:'+pct(c.ok,c.rec)+'%"></i><i class="re" style="width:'+pct(c.rehab+c.rest,c.rec)+'%"></i><i class="inj" style="width:'+pct(c.injury,c.rec)+'%"></i><i class="out" style="width:'+pct(c.out,c.rec)+'%"></i>':'')+'</span><span class="v">'+('<b>'+c.ok+'</b> 가능<small>쉼 '+rest+'</small><small>미기록 '+(c.scheduled-c.rec)+'</small>')+'</span></button>';
  });
  h+='<div class="av-lg"><span><i style="background:#1f8a4c"></i>가능</span><span><i style="background:#c77d00"></i>재활·휴식</span><span><i style="background:#d4403a"></i>부상</span><span><i style="background:#8A9099"></i>불참</span></div></div><p class="av-note">날짜별 인원은 선택한 시간대가 기준입니다. 선수별 누적과 부상 리포트는 하루 기준입니다. 평균·비율은 선수의 훈련·경기 일정일만 집계합니다. 부상·재활의 주말을 포함한 누적 일수는 선수별 누적에서 확인하세요. 체크하지 않으면 기본 참여입니다. 하루에서 오늘 수정한 상태는 선수단·오늘 화면에도 반영됩니다. 과거 날짜 정정은 그날만 바꿉니다.</p>';
  return h;
}
/* 조 칩 — 편집 권한이 있으면 단추(누르면 조 고르개), 없으면 글자만 */
function avGrpChip(p){
  var g=plGrpOf(p),lb=g?(tmGrpLabel(g)||g):'조 없음',can=typeof tmAudienceEditable==='function'&&tmAudienceEditable();
  if(!can)return '<span class="av-grp-chip ro">'+esc(lb)+'</span>';
  return '<button type="button" class="av-grp-chip" data-av-grp="'+esc(p.id)+'" aria-label="'+esc((p.name||'선수')+' 조 고르기 — 지금 '+lb)+'">'+esc(lb)+'<span aria-hidden="true"> ⌄</span></button>';
}
/* 3.363 포지션 칩 — 편집 권한이 있으면 단추(누르면 선수단 표와 같은 포지션 고르개), 없으면 글자만 */
function avPosChip(p){
  var pos=avPosition(p),gk=avIsGk(p),can=typeof tmAudienceEditable==='function'&&tmAudienceEditable();
  if(!can)return '<span class="av-pos'+(gk?' gk':'')+'">'+esc(pos)+'</span>';
  return '<button type="button" class="av-pos av-pos-chip'+(gk?' gk':'')+(pos?'':' none')+'" data-av-pos="'+esc(p.id)+'" aria-label="'+esc((p.name||'선수')+' 포지션 고르기 — 지금 '+(pos||'미지정'))+'">'+esc(pos||'–')+'<span aria-hidden="true"> ⌄</span></button>';
}
/* 부상 칸 — 그날 상태가 부상 · 재활일 때, 그날에 걸친 부상 기록의 부위 · 며칠째(선수 카드의 부상 기록과 같은 값). 적는 곳은 상태 칩 › 부상 시트 그대로 */
function avOutDays(p,day){
  var n=0;try{var a=(data.meta&&data.meta.statusRuns&&data.meta.statusRuns[p.id])||[];for(var i=a.length-1;i>=0;i--){var x=a[i];if(x.s==='out'&&x.from<=day&&(x.to>=day||i===a.length-1)){n=stDayDiff(x.from,day)+1;break;}}}catch(e){n=0;}
  return n;
}
function avInjCell(p,day,r){
  if(r&&r.source==='session')return '';   /* 이 훈련에만 남긴 기록에 하루 단위 부상·불참 기간을 붙이지 않는다 */
  if(r&&r.s==='out'){var n=avOutDays(p,day);return n>1?'<span class="av-inj nopart"><small>'+n+'일째</small></span>':'';}   /* 3.372 — 이어지는 불참은 며칠째인지(되돌리기를 잊은 값이 보이게) */
  if(!r||(r.s!=='injury'&&r.s!=='rehab'))return '';
  var e=null;try{e=stEpisodes(p).filter(function(x){return x.from<=day&&(x.open||x.to>=day);}).pop()||null;}catch(_){e=null;}
  if(!e)return '';
  var days=0;try{days=stDayDiff(e.from,day)+1;}catch(_){days=0;}
  return '<span class="av-inj'+(e.part?'':' nopart')+'">'+esc(stInjLabel(e))+(days>0?'<small>'+days+'일째</small>':'')+'</span>';
}
function avMemoCell(p,r,phone){
  var tag=phone?'small':'span';
  var text=r.note?'<'+tag+' class="av-player-note">'+esc(r.note)+'</'+tag+'>':'';
  if(r.s!=='ok'||typeof avRenderCache==='undefined'||!avRenderCache?.canEdit)return text;
  var edit=r.note&&(!r.slot||r.source==='session');
  return text+'<button type="button" class="av-memo-edit" aria-label="'+esc(p.name||'선수')+' 메모 '+(edit?'수정':'추가')+'">'+(edit?'메모 수정':'＋ 메모')+'</button>';
}
function avTableRow(p,day,r,phone){
  var rest=!!(r.s&&r.s!=='ok'),name=avProfileLink(p)+avYearTag(p);
  if(phone)return '<tr class="av-pl'+(rest?' rest':'')+'" data-av-pid="'+esc(p.id)+'"><td class="c-nm">'+name+avGrpChip(p)+'<small class="sub">'+(p.num?esc(p.num)+' · ':'')+avPosChip(p)+'</small></td><td class="c-st">'+avEditButton(p,day,r)+'</td><td class="c-ij">'+avInjCell(p,day,r)+avMemoCell(p,r,true)+'</td></tr>';
  return '<tr class="av-pl'+(rest?' rest':'')+'" data-av-pid="'+esc(p.id)+'"><td class="c-no"><span class="no">'+esc(p.num||'–')+'</span></td><td class="c-grp">'+avGrpChip(p)+'</td><td class="c-nm">'+name+'</td><td class="c-pos">'+avPosChip(p)+'</td><td class="c-st">'+avEditButton(p,day,r)+'</td><td class="c-ij">'+avInjCell(p,day,r)+'</td><td class="c-memo">'+avMemoCell(p,r,false)+'</td></tr>';
}
function avTableHead(phone){
  return phone?'<thead><tr><th class="c-nm">이름</th><th class="c-st">상태</th><th class="c-ij">부상 · 메모</th></tr></thead>'
    :'<thead><tr><th class="c-no">번호</th><th class="c-grp">조</th><th class="c-nm">이름</th><th class="c-pos">포지션</th><th class="c-st">상태</th><th class="c-ij">부상</th><th class="c-memo">메모</th></tr></thead>';
}
/* 3.372 — 날짜 밑 조별 요약(목업 B안 «표 한 장»): 행 = 조, 열 = 훈련 가능 · 부상 · 재활 · 불참 · 휴식, 조가 둘 이상이면 «전체» 줄.
   보기(조별 · 포지션별 · 이름순)와 상관없이 늘 조로 묶는다. 셈은 명단과 같은 avResolve — 미기록은 «가능 n / m»의 틈으로만 남는다. */
function avSummary(ours,day){
  var by=Object.create(null),seen=[],tot={n:0,ok:0,gk:0,injury:0,rehab:0,out:0,rest:0};
  (ours||[]).forEach(function(p){
    var g=plGrpOf(p)||'미지정',c=by[g];if(!c){c=by[g]={n:0,ok:0,gk:0,injury:0,rehab:0,out:0,rest:0};seen.push(g);}
    var s=avResolve(p,day).s;c.n++;tot.n++;
    if(s==='ok'){c.ok++;tot.ok++;if(avIsGk(p)){c.gk++;tot.gk++;}}
    else if(s==='injury'||s==='rehab'||s==='out'||s==='rest'){c[s]++;tot[s]++;}
  });
  if(!seen.length)return '';
  var base=[];try{base=typeof tmGroups==='function'?tmGroups():[];}catch(e){base=[];}
  var order=['A팀','B팀','C팀'].concat(base,seen.slice().sort());
  order=order.filter(function(g,i){return g!=='미지정'&&by[g]&&order.indexOf(g)===i;});if(by['미지정'])order.push('미지정');
  function num(v,cls){return '<td class="'+(v?cls:'z')+'">'+v+'</td>';}
  function line(name,c){return '<tr><th scope="row">'+esc(name)+(c.ok?'<span class="fgk">필드 <b>'+(c.ok-c.gk)+'</b> · GK <b>'+c.gk+'</b></span>':'')+'</th><td class="ok">'+c.ok+'<small>/ '+c.n+'</small></td>'+num(c.rehab,'re')+num(c.injury,'inj')+num(c.out,'o')+num(c.rest,'o')+'</tr>';}
  return '<div class="av-gsum-wrap"><table class="av-gsum" aria-label="조별 요약"><thead><tr><th scope="col">조</th><th scope="col">훈련 가능</th><th scope="col">재활</th><th scope="col">부상</th><th scope="col">불참</th><th scope="col">휴식</th></tr></thead><tbody>'
    +order.map(function(g){return line(g,by[g]);}).join('')+'</tbody>'+(order.length>1?'<tfoot>'+line('전체',tot)+'</tfoot>':'')+'</table></div>';
}
/* 몸통 — {html,total,rc}. ⚠ 행(data-av-st · 이름 · 조 칩)은 한 번만 그린다(두 벌을 그려 CSS 로 고르면 같은 단추가 둘이 된다, 2.939) */
function avTableBody(ours,day){
  var total={ok:0,rest:0,scheduled:0},rc={gk:0,field:0,rehab:0,out:0};
  var split=tmPhoneRows(),cols=split?AV_TABLE_PHONE_COLS:AV_TABLE_COLS,okSec='',restSec='',okTot=0,restTot=0,rows='';
  avGroups(ours,day).forEach(function(group){
    var okRows='',restRows='',gRows='',restN=0,participating=0,okGk=0,splitGk=0;
    group.players.forEach(function(p){
      var r=avResolve(p,day),isScheduled=avScheduled(r.kind);
      var _gk=avIsGk(p); if(_gk&&r.s==='ok')okGk++; if(_gk&&!(r.s&&r.s!=='ok'))splitGk++;   /* 2.956 — 조 머리의 필드 · GK */
      if(isScheduled)total.scheduled++;
      if(r.s==='ok'){participating++;total.ok++;}else if(r.s)total.rest++;
      if(r.s==='rehab')rc.rehab++;else if(r.s&&r.s!=='ok')rc.out++;else if(r.s==='ok'){if(_gk)rc.gk++;else rc.field++;}
      var row=avTableRow(p,day,r,split);
      if(!split)gRows+=avYearLead(group,p,cols,true)+row;
      else if(r.s&&r.s!=='ok'){restRows+=row;restN++;}else okRows+=avYearLead(group,p,cols,true)+row;
    });
    if(split){
      var gname=availView==='name'?'':esc(group.name)+' ',okN=group.players.length-restN;okTot+=okN;restTot+=restN;
      if(okRows)okSec+='<div class="av-grp">'+(gname?'<div class="gh">'+gname+'<span class="n">'+okN+' / '+group.players.length+'명</span>'+avFieldGk(okN,splitGk)+'</div>':'')+'<table class="av-day-table phone">'+avTableHead(true)+'<tbody>'+okRows+'</tbody></table></div>';
      if(restRows)restSec+='<div class="av-grp">'+(gname?'<div class="gh">'+gname+'<span class="n">'+restN+'명</span></div>':'')+'<table class="av-day-table phone"><tbody>'+restRows+'</tbody></table></div>';
      return;
    }
    rows+='<tr class="av-grp-row"><th colspan="'+cols+'" scope="rowgroup">'+esc(group.name)+(availView==='grp'?' <span class="n">'+group.players.length+'명</span>':' <span class="n">가능 '+participating+' / '+group.players.length+'명</span>'+avFieldGk(participating,okGk))+'</th></tr>'+gRows;   /* 3.372 — 조별 보기의 가능 · 필드 · GK 는 위 요약 표가 말한다(같은 수 두 번 금지) */
  });
  var html='';
  if(split){
    if(okSec||restSec)html='<div class="av-split-ok"><div class="av-sec-h">운동 <span class="n">'+okTot+'명</span></div>'+(okSec||'<div class="av-empty">이 날 운동하는 선수가 없어요</div>')+'</div>'
      +'<div class="av-restbox av-split-rest"><div class="rh">참여 못 함 <span class="n">'+restTot+'명</span></div>'+(restSec||'<div class="av-rest-none">참여 못 하는 선수가 없어요</div>')+'</div>';
  }else if(rows)html='<div class="av-day-wrap"><table class="av-day-table">'+avTableHead(false)+'<tbody>'+rows+'</tbody></table></div>';
  return {html:html,total:total,rc:rc};
}
/* 조 칩 → 조 고르개(선수단 표 2.515 와 같은 길: grpPickOpen → p.grp → save). 동기화가 명단을 바꿔 끼운 뒤면 옛 선수 객체 — 쓰지 않고 다시 그린다 */
function avGrpPick(btn){
  if(typeof tmAudienceEditable==='function'&&!tmAudienceEditable()){try{toast('선수단 편집 권한이 없어요');}catch(_){}return;}
  var id=btn.dataset.avGrp,pl=(data.players||[]).find(function(x){return String(x.id)===String(id);});
  if(!pl)return;
  grpPickOpen(btn,pl.grp,function(g){
    g=String(g||'').trim();
    if(String(pl.grp||'').trim()===g)return;
    if(data.players.indexOf(pl)<0){try{toast('명단이 바뀌어 다시 그렸어요. 한 번 더 눌러 주세요');}catch(_){}renderAvail();return;}
    if(g)pl.grp=g;else delete pl.grp;
    save();
    if(typeof avClosePicker==='function')avClosePicker();
    renderAvail();
    try{renderPlayers();}catch(e){console.warn('[avail-table] renderPlayers',e);}
    try{renderTeam();}catch(e){console.warn('[avail-table] renderTeam',e);}
    try{toast((pl.name||'선수')+' → '+(g?(tmGrpLabel(g)||g):'조 없음'));}catch(_){}
  });
}
/* 3.363 포지션 칩 → 포지션 고르개(선수단 표 2.548 과 같은 목록: posPickOpen → p.posId → save). 자리가 바뀌면 뎁스 판의 칸 안 차례(sbSeat)는 걷는다 */
function avPosPick(btn){
  if(typeof tmAudienceEditable==='function'&&!tmAudienceEditable()){try{toast('선수단 편집 권한이 없어요');}catch(e){console.warn('[avail-table] toast',e);}return;}
  var id=btn.dataset.avPos,pl=(data.players||[]).find(function(x){return String(x.id)===String(id);});
  if(!pl)return;
  posPickOpen(btn,pl.posId||'',function(v){
    v=String(v||'');
    if(String(pl.posId||'')===v)return;
    if(data.players.indexOf(pl)<0){try{toast('명단이 바뀌어 다시 그렸어요. 한 번 더 눌러 주세요');}catch(e){console.warn('[avail-table] toast',e);}renderAvail();return;}
    var po=(data.positions||[]).find(function(x){return x.id===v;});
    pl.posId=po?po.id:'';pl.posName=po?po.name:'';delete pl.sbSeat;
    save();
    if(typeof avClosePicker==='function')avClosePicker();
    renderAvail();
    try{renderPlayers();}catch(e){console.warn('[avail-table] renderPlayers',e);}
    try{renderTeam();}catch(e){console.warn('[avail-table] renderTeam',e);}
    try{redrawTeamPitch();}catch(e){console.warn('[avail-table] redrawTeamPitch',e);}
    try{toast((pl.name||'선수')+' → '+(avPosition(pl)||'미지정'));}catch(e){console.warn('[avail-table] toast',e);}
  });
}
if(typeof document!=='undefined'&&document.head){
  document.addEventListener('click',function(e){var b=e.target&&e.target.closest&&e.target.closest('[data-av-pos]');if(b){e.preventDefault();avPosPick(b);}});
  document.addEventListener('click',function(e){var b=e.target&&e.target.closest&&e.target.closest('[data-av-grp]');if(b){e.preventDefault();avGrpPick(b);}});
  document.addEventListener('click',function(e){
    var b=e.target.closest?.('.av-memo-edit');
    if(b)b.closest('tr')?.querySelector('[data-av-st]:not(:disabled)')?.click();
  });
  var avTableCss=document.createElement('style');avTableCss.id='ps-av-table-css';avTableCss.textContent=
    /* 표 — 선수별 누적 표(2.943)와 같은 문법. 옛 카드 규칙(.av-pl 이 grid)은 tr 에서 걷는다 */
    'html.ps-page-scout #availView .av-day-wrap{margin-top:6px;overflow-x:auto}'
    +'#availRoot .av-memo-edit{display:block;max-width:100%;min-height:32px;font:inherit;font-size:var(--t-3);color:var(--accent);background:none;border:0;padding:4px 0;cursor:pointer;white-space:normal}'
    +'html.ps-page-scout #availView .av-day-table{width:100%;border-collapse:collapse;table-layout:fixed;font-variant-numeric:tabular-nums}'   /* 글자 크기는 옛 .av-pl 규칙(13px)을 그대로 물려받는다 — 선수별 누적 표와 같다 */
    +'html.ps-page-scout #availView .av-day-table th,html.ps-page-scout #availView .av-day-table td{height:40px;padding:0 8px;border-bottom:1px solid var(--line,#E3E6EA);text-align:left;vertical-align:middle;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    +'html.ps-page-scout #availView .av-day-table thead th{height:30px;font-size:12px;font-weight:600;color:var(--gray,#646A73);background:var(--panel2,#F1F3F5)}'
    +'html.ps-page-scout #availView .av-day-table .c-no{width:46px;text-align:center}'
    +'html.ps-page-scout #availView .av-day-table .c-grp{width:80px}'
    +'html.ps-page-scout #availView .av-day-table .c-nm{width:20%}'
    +'html.ps-page-scout #availView .av-day-table .c-pos{width:84px}'
    +'html.ps-page-scout #availView .av-day-table .c-st{width:100px}'
    +'html.ps-page-scout #availView .av-day-table .c-ij{width:18%}'
    +'html.ps-page-scout #availView .av-day-table .c-memo{white-space:normal;line-height:1.35}'
    +'html.ps-page-scout #availView .av-day-table tr.av-pl{display:table-row;grid-template-columns:none;gap:0;padding:0;border-top:0;min-width:0}'
    +'html.ps-page-scout #availView .av-day-table tr.av-pl.rest td{background:rgba(199,125,0,.06)}'
    +'html.ps-page-scout #availView .av-day-table tr.av-pl .no{display:inline-flex;vertical-align:middle}'
    +'html.ps-page-scout #availView .av-day-table .av-player-link{min-height:32px;padding:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle}'
    +'html.ps-page-scout #availView .av-day-table .av-yr{color:var(--gray,#646A73);font-size:12px;margin-left:6px}'
    +'html.ps-page-scout #availView .av-day-table tr.av-ysub~tr.av-pl .av-yr{display:none}'
    +'html.ps-page-scout #availView .av-day-table tr.av-grp-row th{height:36px;border-top:2px solid var(--line,#E3E6EA);font-size:12px;font-weight:700;color:var(--ink,#14161A);background:transparent}'
    +'html.ps-page-scout #availView .av-day-table tr.av-grp-row:first-child th{border-top:0}'
    +'html.ps-page-scout #availView .av-day-table tr.av-grp-row .n{font-weight:600;color:var(--gray,#646A73);margin-left:6px}'
    +'html.ps-page-scout #availView .av-day-table tr.av-grp-row .fgk{font-weight:600;color:var(--gray,#646A73);margin-left:8px;padding-left:8px;border-left:1px solid var(--line,#E3E6EA)}'
    +'html.ps-page-scout #availView .av-day-table tr.av-grp-row .fgk b{font-weight:700;color:var(--ink,#14161A)}'
    +'html.ps-page-scout #availView .av-day-table tr.av-ysub th{height:28px;font-size:12px;font-weight:700;color:var(--gray,#646A73);background:transparent;padding:0 8px}'
    +'html.ps-page-scout #availView .av-day-table tr.av-ysub .n{font-weight:600;margin-left:6px}'
    +'html.ps-page-scout #availView .av-pos{font-size:12px;color:var(--gray,#646A73)}'
    +'html.ps-page-scout #availView .av-pos.gk{color:var(--red,#C24A46);font-weight:700}'
    +'html.ps-page-scout #availView .av-pos-chip{display:inline-flex;align-items:center;height:26px;padding:0 9px;border-radius:999px;border:1px solid var(--line,#E3E6EA);background:var(--panel2,#F1F3F5);font:inherit;font-size:12px;font-weight:600;color:var(--ink,#14161A);cursor:pointer;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}'
    +'html.ps-page-scout #availView .av-pos-chip.gk{color:var(--red,#C24A46)}'
    +'html.ps-page-scout #availView .av-pos-chip span{color:var(--gray,#646A73);font-weight:600}'
    +'html.ps-page-scout body #availView:not(#_):not(#__):not(#___):not(#____) .av-day-table.phone .av-pos-chip{height:22px!important;min-height:22px!important;min-width:0!important;padding:0 7px;vertical-align:middle}'
    +'html.ps-page-scout #availView .av-inj{font-size:12px;font-weight:600;color:var(--red,#C24A46)}'
    +'html.ps-page-scout #availView .av-inj.nopart{color:var(--gray,#646A73)}'
    +'html.ps-page-scout #availView .av-inj small{font-weight:500;color:var(--gray,#646A73);margin-left:4px}'
    +'html.ps-page-scout #availView .av-day-table .av-player-note{margin:0;font-size:12px}'
    +'html.ps-page-scout #availView .av-grp-chip{display:inline-flex;align-items:center;height:26px;padding:0 9px;border-radius:999px;border:1px solid var(--line,#E3E6EA);background:var(--panel2,#F1F3F5);color:var(--ink,#14161A);font:inherit;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}'
    +'html.ps-page-scout #availView .av-grp-chip.ro{cursor:default;background:transparent}'
    +'html.ps-page-scout #availView .av-grp-chip span{color:var(--gray,#646A73)}'
    +'html.ps-page-scout #availView .av-gsum-wrap{margin:2px 0 12px}'
    +'html.ps-page-scout #availView .av-gsum{width:100%;border-collapse:collapse;table-layout:fixed;font-variant-numeric:tabular-nums}'
    +'html.ps-page-scout #availView .av-gsum th,html.ps-page-scout #availView .av-gsum td{height:36px;padding:0 10px;border-bottom:1px solid var(--line,#E3E6EA);text-align:right;font-size:14px;font-weight:500;color:var(--ink,#14161A);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:transparent}'
    +'html.ps-page-scout #availView .av-gsum thead th{height:30px;font-size:12px;font-weight:600;color:var(--gray,#646A73);background:var(--panel2,#F1F3F5);border-bottom:0}'
    +'html.ps-page-scout #availView .av-gsum th:first-child{text-align:left;font-weight:700;width:34%}'
    +'html.ps-page-scout #availView .av-gsum thead th:first-child{font-weight:600}'
    +'html.ps-page-scout #availView .av-gsum .fgk{font-size:12px;font-weight:500;color:var(--gray,#646A73);margin-left:8px}'
    +'html.ps-page-scout #availView .av-gsum .fgk b{font-weight:600;color:var(--ink,#14161A)}'
    +'html.ps-page-scout #availView .av-gsum td.ok{font-size:16px;font-weight:700}'
    +'html.ps-page-scout #availView .av-gsum td.ok small{font-size:12px;font-weight:500;color:var(--gray,#646A73);margin-left:3px}'
    +'html.ps-page-scout #availView .av-gsum td.inj{color:var(--red,#C24A46);font-weight:700}'
    +'html.ps-page-scout #availView .av-gsum td.re{color:#B5762B;font-weight:700}'
    +'html.ps-page-scout #availView .av-gsum td.o{font-weight:600}'
    +'html.ps-page-scout #availView .av-gsum td.z{color:var(--gray,#646A73);opacity:.45}'
    +'html.ps-page-scout #availView .av-gsum tfoot th,html.ps-page-scout #availView .av-gsum tfoot td{border-bottom:0;border-top:2px solid var(--line,#E3E6EA)}'
    +'@media(max-width:600px){html.ps-page-scout #availView .av-gsum th,html.ps-page-scout #availView .av-gsum td{padding:0 5px}'
      +'html.ps-page-scout #availView .av-gsum th:first-child{width:31%}html.ps-page-scout #availView .av-gsum th:nth-child(2){width:23%}'
      +'html.ps-page-scout #availView .av-gsum tbody th,html.ps-page-scout #availView .av-gsum tfoot th{height:48px}'
      +'html.ps-page-scout #availView .av-gsum .fgk{display:block;margin:0;line-height:1.3}}'
    /* 폰(≤600 · tmPhoneRows) — 세 열. 조 머리는 옛 .gh 그대로, 표는 머리 바로 아래 */
    +'html.ps-page-scout #availView .av-grp .av-day-table.phone{margin-top:2px}'
    +'html.ps-page-scout #availView .av-day-table.phone th,html.ps-page-scout #availView .av-day-table.phone td{height:44px;padding:0 6px}'
    +'html.ps-page-scout #availView .av-day-table.phone td{vertical-align:top;padding-top:6px;padding-bottom:6px;height:auto}'
    +'html.ps-page-scout #availView .av-day-table.phone .c-nm{width:46%}'
    +'html.ps-page-scout #availView .av-day-table.phone .c-st{width:92px}'
    +'html.ps-page-scout #availView .av-day-table.phone .c-ij{white-space:normal;line-height:1.3}'
    +'html.ps-page-scout body #availView:not(#_):not(#__):not(#___):not(#____) .av-day-table.phone .av-player-link{display:inline-block;max-width:calc(100% - 54px);min-height:30px!important;line-height:1.3;padding:2px 0;vertical-align:middle}'   /* 이름 옆에 조 칩 — team-mobile 의 44px 단추 규칙을 이기려면 id 넷 + !important */
    +'html.ps-page-scout #availView .av-day-table.phone .sub{display:block;font-size:12px;color:var(--gray,#646A73);margin:1px 0 0}'
    +'html.ps-page-scout body #availView:not(#_):not(#__):not(#___):not(#____) .av-day-table.phone .av-grp-chip{height:22px!important;min-height:22px!important;min-width:0!important;padding:0 7px;margin:0 0 0 4px;vertical-align:middle}'   /* team-mobile.css 의 «#availView 단추 44px» (id 넷 · !important) 보다 세게 — 조 칩은 이름 아래 작은 칩 */
    +'html.ps-page-scout #availView .av-day-table.phone .av-player-note{display:block;margin:2px 0 0}'
    +'html.ps-page-scout #availView .av-restbox .av-day-table.phone td{border-bottom-color:rgba(199,125,0,.22)}';
  avTableCss.textContent+=
'html.ps-page-scout #availView .av-slots{display:flex;gap:6px 12px;flex-wrap:wrap;align-items:center;margin:0 0 12px}'
    +'html.ps-page-scout #availView .av-slots .av-vseg{margin:0}'
    +'html.ps-page-scout #availView .av-slots small{font-size:var(--t-3);line-height:1.5;color:var(--gray,#646A73)}';
  document.head.appendChild(avTableCss);
}

var avMatchHistoryActive=false;
function avMatchHistoryTabs(player,from,to){
  if(matchRole()==='player'){avMatchHistoryActive=false;return '';}
  const toggle=(label,active,games)=>'<button type="button" aria-pressed="'+active+'" onclick="avMatchHistoryActive='+games+';renderAvail();avFocusCard(&quot;avPlayerHistory&quot;)">'+label+'</button>';
  let html='<div class="av-seg">'+toggle('참여 기록',!avMatchHistoryActive,false)+toggle('경기',avMatchHistoryActive,true)+'</div>';
  if(!avMatchHistoryActive)return html;
  const records=matchPrivateLoad(),games=[];
  for(const match of matchLoad().matches||[]){
    if(!match.date||match.date<from||match.date>to)continue;
    const value=records[match.id]?.individualReview?.[player.id]?.minutes;
    const minutes=value==null||value===''?null:Number(value);
    const recorded=Number.isSafeInteger(minutes)&&minutes>=0;
    const roster=[...(match.squadIds||[]),...(match.squad?.start||[]),...(match.squad?.res||[])];
    if(recorded||roster.includes(player.id))games.push({match,minutes:recorded?minutes:null});
  }
  games.sort((a,b)=>b.match.date.localeCompare(a.match.date));
  const entered=games.filter(row=>row.minutes!==null);
  html+='<div class="av-sub">누적 출전 시간 <b>'+entered.reduce((n,row)=>n+row.minutes,0)+'분</b></div>';
  if(!games.length)return html+'<div class="av-empty">이 기간에 경기 기록이 없습니다.</div>';
  return html+'<table class="av-total-table"><thead><tr><th>날짜</th><th>상대팀</th><th>출전 시간</th></tr></thead><tbody>'+games.map(({match,minutes})=>'<tr><td>'+esc(match.date)+'</td><td>'+esc(match.opponent||'상대 미정')+'</td><td>'+(minutes===null?'미입력':minutes+'분')+'</td></tr>').join('')+'</tbody></table>';
}

function avDayNavigation(day,today){
  var h='<section class="av-daily" id="avDailyCard" tabindex="-1" aria-label="'+esc(avDayLabel(day)+' 가용인원 명단')+'"><div class="av-dnav"><button type="button" data-av-day="-1" aria-label="전날">‹</button><b>'+avDayLabel(day)+'</b>'+(day===today?'<span class="av-today">오늘</span>':'')+'<button type="button" data-av-day="1" aria-label="다음 날">›</button>'+(day!==today?'<button type="button" data-av-day="0">오늘</button>':'')+'<span class="av-spacer"></span>'+avGrouping()+'</div>';
  return h;
}

// Build a shareable headcount only. Names, reasons and notes stay in team records.
function avPlanBar(ours,day,today){
  var future=day>today;
  var h='<div class="av-dnav" style="flex-wrap:wrap" data-plan-nav>';
  [1,2].forEach(function(n){
    var d=stAddDays(today,n);
    h+='<button type="button" data-av-date="'+d+'" aria-pressed="'+(d===day)+'">'+(n===1?'내일':'모레')+'</button>';
  });
  h+='<input type="date" aria-label="명단 날짜" value="'+esc(day)+'" min="1000-01-01" max="9999-12-31" style="max-width:145px;border:1px solid var(--line);border-radius:8px;padding:5px;color:inherit;background:transparent"></div>';
  if(!future){
    var rows=data.meta&&data.meta.participationDays;
    var plans=rows&&rows['plan:'+day],sessionPlan=availSlot&&rows&&rows['plan:'+day+'@'+availSlot];
    if(!plans&&!sessionPlan)return h;
    var marked=ours.filter(function(p){return sessionPlan&&sessionPlan[p.id]||plans&&plans[p.id];});
    var okPlan=marked.filter(function(p){return (sessionPlan&&sessionPlan[p.id]||plans[p.id]).s==='ok';});
    return h+'<p class="av-note">사전 예상 · 직접 설정한 '+marked.length+'명 중 가능 '+okPlan.length+'명 · 아래는 실제 기록입니다.</p>';
  }
  var ok=0,gk=0,edited=0;
  ours.forEach(function(p){
    var r=avResolve(p,day,availSlot);
    if(r.planned)edited++;
    if(r.s==='ok'){ok++;if(avIsGk(p))gk++;}
  });
  var summary=day+' · '+(availSlot||'하루')+' · 훈련 가능 예상 '+ok+' / '+ours.length+'명 · GK '+gk+' · 필드 '+(ok-gk);
  return h+'<div class="av-note" style="padding:12px;border:1px solid var(--line);border-radius:12px;margin-bottom:10px">'+
    '<strong data-plan-summary>'+esc(summary)+'</strong>'+
    '<div style="margin:6px 0">직접 설정 '+edited+'명 · 나머지는 현재 상태와 일정 기준입니다. 예상은 팀에 동기화되며 실제 출석에는 포함되지 않습니다.</div>'+
    '<button class="av-cta" type="button" data-plan-copy>예상 인원 복사</button> <span role="status" data-plan-feedback></span></div>';
}
function avBindPlan(root){
  if(!root.querySelector)return;
  var date=root.querySelector('[data-plan-nav] input');
  if(!date)return;
  date.onchange=function(){
    if(!date.value||!date.validity.valid)return;
    avClosePicker();avUiNotice=null;availDay=date.value===stYmd()?null:date.value;
    renderAvail();avFocusCard('avDailyCard');
  };
  var copy=root.querySelector('[data-plan-copy]');
  if(!copy)return;
  var summary=root.querySelector('[data-plan-summary]'),msg=root.querySelector('[data-plan-feedback]');
  copy.onclick=async function(){
    try{
      await navigator.clipboard.writeText(summary.textContent);
      msg.textContent='인원수를 복사했습니다.';
    }catch(_){
      var range=document.createRange();range.selectNodeContents(summary);
      var selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
      msg.textContent='선택된 인원수를 복사해 주세요.';
    }
  };
}

var avEditing=null,avExitDialog=null,avWatchInstalled=false;
function avEditReset(){
  avEditing=null;avBatch=[];avMessage='';avClosePicker();
}
function avTeamCount(){return new Set(avBatch.map(function(x){return x.ctx.pid;})).size;}
function avTeamLeave(next){
  if(!avEditing)return false;
  if(avSending)return true;
  if(!avEditCurrent(avEditing)){avEditReset();return false;}
  if(!avBatch.length){avEditReset();renderAvail();return false;}
  if(avExitDialog)return true;
  var owner=avEditing,submitted=avBatch[0].submitted;
  var dialog=document.createElement('dialog');
  avExitDialog=dialog;
  dialog.setAttribute('aria-labelledby','avLeaveTitle');
  dialog.style.cssText='width:min(420px,90vw);padding:22px;border:0;border-radius:16px;background:var(--panel,#fff);color:var(--txt,#14161a);box-shadow:0 16px 64px #0003';
  dialog.innerHTML='<strong id="avLeaveTitle">'+(submitted?'팀 공유가 확인되지 않았습니다.':'저장하지 않은 변경사항이 있습니다.')+'</strong><p style="line-height:1.6">'+(submitted?'기기에 기록한 '+avTeamCount()+'명의 상태가 팀에 반영됐는지 확인해 주세요.':'선수 '+avTeamCount()+'명의 변경사항이 있습니다. 저장하지 않고 나가면 변경사항이 사라집니다.')+'</p>';
  function close(){dialog.close();dialog.remove();avExitDialog=null;}
  function action(text,fn,primary){
    var b=document.createElement('button');b.type='button';b.className='btn'+(primary?' primary':'');
    b.style.cssText='width:100%;min-height:42px;margin-top:6px';b.textContent=text;b.onclick=fn;dialog.appendChild(b);
  }
  dialog.oncancel=function(e){e.preventDefault();close();};
  action(submitted?'돌아가기':'계속 수정',close);
  action(submitted?'확인 없이 나가기':'저장하지 않고 나가기',function(){
    close();if(!avEditCurrent(owner))return;
    avEditReset();renderAvail();next();
  });
  action(submitted?'공유 확인 후 나가기':'저장 후 나가기',async function(){
    close();if(!avEditCurrent(owner))return;
    avClosePicker();await avTeamCommit();
    if(!avBatch.length&&!avEditing&&avEditCurrent(owner))next();
  },true);
  document.body.appendChild(dialog);dialog.showModal();
  return true;
}
function avWatchLeave(){
  if(avWatchInstalled)return;
  avWatchInstalled=true;
  function unload(e){
    if(avEditing&&avBatch.length&&avEditCurrent(avEditing)){e.preventDefault();e.returnValue='';}
  }
  function nav(e){
    if(!avEditing||!e.target.closest)return;
    var el=e.target.closest('[data-team-key],[data-team-hub],[data-app],[data-tb],[data-tb-app],#psWorkTabs button,[data-av-new],[data-av-sched],[data-av-player-edit],[data-av-mode],[data-av-player-total],a[href]');
    if(!el||el.dataset.teamKey==='avail'||el.dataset.tb==='more'||el.disabled)return;
    if(avTeamLeave(function(){if(el.isConnected)el.click();else if(el.ownerDocument===document){
      var attr=Array.from(el.attributes).find(function(a){return a.name.indexOf('data-av-')===0;});
      if(attr){var fresh=document.querySelector('['+attr.name+'="'+CSS.escape(attr.value)+'"]');if(fresh)fresh.click();}
    }})){e.preventDefault();e.stopImmediatePropagation();}
  }
  window.addEventListener('click',nav,true);
  window.addEventListener('beforeunload',unload);
  if(parent!==window){
    parent.addEventListener('click',nav,true);
    window.addEventListener('pagehide',function(){parent.removeEventListener('click',nav,true);avWatchInstalled=false;},{once:true});
  }
}
function avBindDetails(pk,ctx,returnNow,read){
  function stage(){
    if(!avEditing||!avEditCurrent(ctx)||avSending)return;
    avTeamStage(read());
    renderAvail();
  }
  pk.addEventListener('input',stage);
  pk.addEventListener('click',function(e){if(e.target.closest('[data-k],[data-ret]'))stage();});
  if(returnNow)stage();
}
function avTeamControls(root){
  if(!avTeamEnabled())return;
  if(avEditing&&!avEditCurrent(avEditing))avEditReset();
  if(!avCanEdit())return;
  avWatchLeave();
  var roster=new Map(tmOurs().map(function(p){return [p.id,p];}));
  var editing=!!avEditing,locked=avSending||!!(avBatch.length&&avBatch[0].submitted);
  root.querySelectorAll('[data-st-ret]').forEach(function(b){b.disabled=!editing||locked;});
  root.querySelectorAll('[data-av-st]').forEach(function(b){
    b.disabled=!editing||locked;
    if(!editing){
      b.textContent=b.textContent.replace(/\s*⌄\s*$/,'');
      b.setAttribute('aria-label',b.getAttribute('aria-label').replace('기록 수정','기록 조회'));return;
    }
    var pid=b.dataset.avSt,day=b.dataset.avEditDay,slot=b.dataset.avSlot||'';
    var p=roster.get(pid);if(!p)return;
    var current=avResolve(p,day,slot),draft=avTeamDraft(pid,day,slot);
    var select=document.createElement('select');
    select.setAttribute('data-av-status',pid);select.setAttribute('aria-label',p.name+' '+day+' '+slot+' 가용 상태');
    select.style.cssText='display:block;min-height:34px;max-width:100%;margin:auto;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--txt);font:inherit;padding:3px';
    if(!current.s)select.add(new Option('미기록',''));
    AV_ST_ORDER.forEach(function(k){select.add(new Option(AV_ST_LB[k],k));});
    select.value=draft?draft.st:current.s||'';select.disabled=locked;
    if(draft)select.style.border='2px solid var(--blue,#14213d)';
    select.onchange=function(){
      if(!avEditing||!avEditCurrent(avEditing)||avSending)return;
      var ctx=draft?draft.ctx:avEditContext(pid,day,slot);ctx.plan=day>stYmd();
      if(!select.value||(draft&&select.value===current.s&&draft.note===(current.note||'')&&!slot&&!ST_SPAN[current.s])){avBatch=avBatch.filter(function(x){return x!==draft;});avMessage='';}
      else avTeamStage({ctx:ctx,st:select.value,note:draft?draft.note:slot&&current.source!=='session'?'':current.note||'',
        until:ST_SPAN[select.value]?(draft?draft.until:p.statusUntil):undefined,newInjury:!ST_SPAN[plStatusOf(p)]});
      renderAvail();
    };
    b.before(select);b.className='ps-btn-text';b.textContent='메모·상세';b.setAttribute('aria-label',p.name+' 메모·상세');
    b.style.cssText='font-size:12px;padding:4px 0;background:none;border:0;color:var(--dim);cursor:pointer';
  });
  if(!editing){
    var start=document.createElement('button');start.type='button';start.className='btn primary';
    start.textContent='가용인원 체크';start.setAttribute('data-av-start','');
    start.onclick=function(){if(!avCanEdit())return;avEditing={owner:avOwnerContext()};avUiNotice=null;renderAvail();};
    root.querySelector('.av-head').appendChild(start);
  }
}

var avBatch=[],avSending=false,avMessage='';
function avTeamEnabled(){
  var api=psSync();return !!(api&&api.isTeamWorkspace&&api.isTeamWorkspace());
}
function avTeamCell(doc,c){
  var days=doc.meta&&doc.meta.participationDays;
  var key=c.plan?PSParticipation.planKey(c.day,c.slot):c.day+(c.slot?'@'+c.slot:'');
  return days&&days[key]&&days[key][c.pid];
}
function avTeamDraft(pid,day,slot){
  if(!avBatch.length)return;
  return avBatch.find(function(x){return !x.submitted&&x.ctx.pid===pid&&x.ctx.day===day&&x.ctx.slot===(slot||'')&&avEditCurrent(x.ctx);});
}
function avTeamStage(x){
  if(avSending||!avEditCurrent(x.ctx)||avBatch.some(function(y){return y.submitted||!avEditCurrent(y.ctx);}))throw Error('pending');
  var old=avTeamDraft(x.ctx.pid,x.ctx.day,x.ctx.slot);
  if(old){x.ctx=old.ctx;avBatch.splice(avBatch.indexOf(old),1);}
  avBatch.push(x);avMessage='';avUiNotice=null;
}
function avTeamRefresh(){
  if(!avTeamEnabled()||avSending||!avCanEdit())return;
  var owner=avOwnerContext();
  Promise.resolve(psSync().syncNow('availability-open')).then(function(){
    if(avEditCurrent({owner:owner})&&!avPickerState&&document.querySelector('#availView.on'))itemsRefresh(true);
  }).catch(function(){
    if(avEditCurrent({owner:owner}))avUiNotice={context:{owner:owner},text:'최신 팀 기록을 불러오지 못했습니다. 연결을 확인하세요.'};
  });
}
function avTeamMatches(doc,x){
  var c=x.ctx;
  return !!doc&&avCellSignature(doc,c.pid,c.day,c.slot)===c.cell;
}
async function avTeamCommit(){
  if(avSending||!avBatch.length)return;
  var list=avBatch.slice(),c=list[0].ctx,api=psSync();
  function guard(){if(!avEditCurrent(c)||!avTeamEnabled())throw Error('owner');}
  avSending=true;avMessage='팀 기록 확인 중…';
  try{
    guard();renderAvail();
    if(!list[0].submitted){
      if(list[0].deviceFailed&&!list.every(function(x){return avTeamMatches(data,x);})){
        avMessage=avSaveReason({psKey:KEY,message:'저장 내용이 바뀌어 다시 확인해야 합니다'});return;
      }
      await api.syncNow('availability-before');guard();
      var before=await api.availabilityRoster();guard();
      if(!list.every(function(x){return avTeamMatches(before,x)&&avTeamMatches(data,x);})){
        avMessage=list[0].deviceFailed?avSaveReason({psKey:KEY,message:'저장 내용이 바뀌어 다시 확인해야 합니다'}):'기록이 바뀌었습니다. 변경 취소 후 최신 기록을 확인하세요.';return;
      }
      try{await stSetAt(c.pid,list[0].st,c.day,c,null,null,list);}
      catch(error){if(list[0].submitted)throw error;list[0].deviceFailed=true;avMessage=avSaveReason(error);return;}
      guard();
    }
    await scoutStore.ready(true,avWholeDocKey);guard();
    var pi=itemsPI();if(pi&&pi.flush)await pi.flush(true);
    guard();await api.syncNow('availability-save');guard();
    var ids=list.filter(function(x){return x.checkPlayer;}).map(function(x){return x.ctx.pid;});
    var remote=await api.availabilityRoster(ids);guard();
    var local=JSON.parse(localStorage.getItem(KEY));
    if(!list.every(function(x){return avTeamMatches(remote,x)&&avTeamMatches(local,x);}))throw Error('unconfirmed');
    avBatch=[];avMessage='';avEditing=null;
    avUiNotice={context:c,text:'팀 공유 완료 · '+list.length+'건 · '+new Date().toLocaleTimeString('ko-KR')+' · '+(api.displayName()||'코치')};
    try{renderTeam();renderTeamHome();}catch(_){avUiNotice.text+=' · 팀 화면을 다시 열어 주세요.';}
    var injury=list.find(function(x){return x.st==='injury'&&!x.ctx.slot&&x.ctx.day===stYmd()&&x.newInjury;});
    if(injury)setTimeout(function(){
      if(!avEditCurrent(c)||!document.querySelector('#availView.on')||avPickerState)return;
      var player=data.players.find(function(p){return p.id===injury.ctx.pid;});
      if(player&&player.status==='injury')stInjurySheet(player,{ret:false});
    },0);
  }catch(_){
    avMessage=list[0].submitted?'기기에 기록됨 · 팀 공유 미확인. 다시 확인하세요.':'팀 저장 실패 · 연결과 최신 기록을 확인하세요.';
  }finally{
    avSending=false;
    if(!avEditCurrent(c)){avBatch=[];avMessage='';}
    else renderAvail();
  }
}
function avTeamBar(root){
  avTeamControls(root);
  if(!avEditing)return;
  var bar=document.createElement('div'),sent=avBatch.length&&avBatch[0].submitted;
  bar.style.cssText='position:sticky;bottom:0;z-index:12;background:var(--ps-navy,#14213d);color:white;padding:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-radius:12px;box-shadow:0 3px 16px #14213d33';
  var label=document.createElement('span');label.setAttribute('role','status');label.style.flex='1 1 150px';
  label.textContent=avMessage||(avBatch.length?'미저장 '+avTeamCount()+'명 · 완료 시 팀에 공유됩니다':'선수 상태를 선택한 뒤 완료를 눌러 주세요.');
  if(!sent&&!avSending){
    var pending=document.createElement('div');
    pending.style.cssText='font-size:13px;max-height:72px;overflow:auto;overflow-wrap:anywhere';
    pending.setAttribute('data-av-pending','');
    avBatch.forEach(function(x){
      var p=data.players.find(function(p){return p.id===x.ctx.pid;});
      var line=document.createElement('div');
      line.textContent=x.ctx.day.slice(5)+' '+(x.ctx.slot||'하루')+' · '+(p?p.name:'명단 변경')+' → '+AV_ST_LB[x.st];
      pending.appendChild(line);
    });
    label.appendChild(pending);
  }
  bar.appendChild(label);
  function button(title,fn){
    var b=document.createElement('button');b.type='button';b.disabled=avSending;b.textContent=title;b.onclick=fn;
    b.style.cssText='background:white;color:#14213d;border:none;padding:11px;border-radius:8px;font-weight:700';bar.appendChild(b);return b;
  }
  var cancel=button(sent?'확인 닫기':'취소',function(){avEditReset();renderAvail();});
  cancel.style.background='transparent';cancel.style.color='white';
  var done=button(sent?'공유 재확인':'완료',function(){if(avBatch.length)return avTeamCommit();avEditReset();renderAvail();});
  done.setAttribute('data-av-team-save','');
  done.style.minWidth='72px';
  root.appendChild(bar);
}

function avRetros(wkKey){
  var out=[];
  try{
    tmOurs().filter(function(p){ return p.manual===true||String(p.name||"").trim(); }).forEach(function(p){
      var uid=""; try{ uid=avUidOf(p.id); }catch(_){return;} if(!uid)return;
      var d=null; try{ d=JSON.parse(localStorage.getItem(IDP_PRIV_PREFIX+uid)||"null"); }catch(_){return;}
      var w=(d&&d.weekly&&d.weekly[wkKey])||null; if(!w)return;
      var g=String(w.good||"").trim(), b=String(w.better||"").trim();
      if(!g&&!b)return;
      out.push({nm:String(p.name||"선수").trim(), grp:String(p.grp||""), good:g, better:b, at:+w.at||0});
    });
  }catch(_){return [];}
  return out.sort(function(a,b){ return b.at-a.at; });
}
function avRetroPanel(){
  var off=+(window.__avRetroOff||0), wk=avWeekMonday(off), ls=avRetros(wk);
  /* 이번 주에 아직 아무도 안 썼으면 지난주를 먼저 보여준다 — 일요일에 쓰는 것이라
     월·화에는 이번 주가 늘 비어 있다(빈 화면을 «없다»로 읽게 두지 않는다). */
  if(!ls.length&&!off){ var w2=avWeekMonday(1), l2=avRetros(w2);
    /* ⚠ 커서도 같이 옮긴다 — 안 옮기면 «‹ 지난주» 가 지금 보는 주를 다시 불러 제자리걸음이 된다 */
    if(l2.length){ off=1; wk=w2; ls=l2; window.__avRetroOff=1; } }
  var total=0; try{ total=tmOurs().filter(function(p){ var u=""; try{u=avUidOf(p.id);}catch(_){return false;} return !!u; }).length; }catch(_){total=ls.length;}
  if(!ls.length&&!total)return "";      /* 계정 연결이 하나도 없으면 이 자리는 없다 */
  var md=wk.slice(5).replace("-","/");
  var h='<div class="av-pn av-rt"><div class="hd">선수가 쓴 회고<small>'+ckEsc(md)+' 주 · 잘된 것 / 고칠 것</small>'
    +'<span class="av-rt-nav"><button type="button" data-av-rt="'+(off+1)+'">‹ 지난주</button>'
    +(off>0?'<button type="button" data-av-rt="'+(off-1)+'">다음주 ›</button>':'')+'</span></div>';
  if(!ls.length){
    h+='<div class="av-empty">이 주에 쓴 선수가 없어요 — 회고는 선수 앱 «목표»에서 일요일에 씁니다.</div>';
  }else{
    h+='<div class="av-rt-n">'+ls.length+'명이 썼어요</div>';
    h+=ls.map(function(x){
      return '<div class="av-rt-r"><div class="nm">'+esc(x.nm)+(x.grp?'<small>'+esc(tmGrpLabel(x.grp))+'</small>':'')+'</div>'
        +(x.good?'<div class="g"><i>잘된 것</i><p>'+esc(x.good)+'</p></div>':'')
        +(x.better?'<div class="b"><i>고칠 것</i><p>'+esc(x.better)+'</p></div>':'')+'</div>';
    }).join("");
  }
  return h+'</div>';
}
