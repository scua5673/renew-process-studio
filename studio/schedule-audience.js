/* Helpers called by the schedule's existing render/save path. Filters are device-memory only. */
var __schedYears=[];
function schedAudienceDoc(){try{return JSON.parse(localStorage.getItem('scout_tool_v1')||'null')||{};}catch(_){return {};}}
function schedGroupLabel(g){return PSTeamAudience.label(g,schedAudienceDoc().meta);}
function schedTeamOptions(){var meta=schedAudienceDoc().meta;return schedGroups().filter(function(g){return !PSTeamAudience.legacy(g,meta);});}
function schedLegacyTeamButtons(own){
  var groups=schedGroups().filter(function(g){return PSTeamAudience.legacy(g);});if(!groups.length)return '';
  return '<div class="pksub sm">기존 학년 이름 조</div><div class="fmtpick">'+groups.map(function(g){return '<button class="fp'+(own.indexOf(g)>=0?' on':'')+'" onclick="wksFillGrp(\''+_fillEsc(g)+'\')">'+wkbdEsc(schedGroupLabel(g))+'</button>';}).join('')+'</div><small>예전에 만든 조의 배정을 유지합니다. 아래 참여 학년과는 별개입니다.</small>';
}
function schedYearOptions(doc){
  var players=Array.isArray(doc.players)?doc.players:[];
  var registered=players.filter(function(p){return p&&p.type!=='target'&&!p.grad;}).map(function(p){return p.schoolYear;});
  return PSTeamAudience.trainingYears(doc.meta,registered);
}
function schedYearButtons(selected,action,options){
  var ys=PSTeamAudience.years(selected),h='<button type="button" class="fp'+(!ys.length?' on':'')+'" aria-pressed="'+(!ys.length)+'" onclick="'+action+'(\'\')">전체 학년</button>';
  (options||schedYearOptions(schedAudienceDoc())).forEach(function(y){var on=ys.indexOf(y)>=0;h+='<button type="button" class="fp'+(on?' on':'')+'" aria-pressed="'+on+'" onclick="'+action+'(\''+y+'\')">'+PSTeamAudience.yearLabel(y)+'</button>';});return h;
}
function schedToggleYears(current,y){var a=PSTeamAudience.years(current);if(!y)return [];var i=a.indexOf(y);if(i<0)a.push(y);else a.splice(i,1);return PSTeamAudience.years(a);}
function schedRenderYears(){
  var anchor=document.getElementById('schedGrp');if(!anchor)return;
  var box=document.getElementById('schedYears');if(!box){box=document.createElement('div');box.id='schedYears';box.className='sched-years';box.setAttribute('aria-label','학년 보기');anchor.after(box);}
  var options=schedYearOptions(schedAudienceDoc());
  __schedYears=__schedYears.filter(function(y){return options.indexOf(y)>=0;});
  var opened=box.querySelector('details[open]');
  box.innerHTML='<span>학년</span>'+schedYearButtons(__schedYears,'schedSetYear',options)
    +'<details'+(opened?' open':'')+'><summary>학년 설정 방법</summary>'
    +'<p>팀 소유자와 임원은 팀 운영 → 선수단 → ⋯ → 학교급에서 직접 변경할 수 있어요. 대학교는 4학년까지, 초등학교는 6학년까지 표시돼요.</p>'
    +'<p>코칭스태프인데 학교급 메뉴가 안 보이면 팀 소유자에게 내 역할과 ‘팀’ 편집 범위, 선수단 편집 권한을 확인해 달라고 하세요. 별도 신청은 필요 없어요.</p>'
    +'<p>학교급만 바꿀 때는 소유자나 임원이 직접 변경하는 걸 권장해요. 팀 전체에 편집 권한을 줄 필요는 없어요.</p></details>';
}
function schedSetYear(y){__schedYears=schedToggleYears(__schedYears,y);schedRenderYears();syncViews(false);}
function schedPickYears(){if(!PSTeamAudience.maxYear(schedAudienceDoc().meta))return '';return '<div class="wf-sec"><div class="pksub sm">참여 학년</div><div class="fmtpick">'+schedYearButtons(__sessionTeamPick.schoolYears,'wksSessionYearToggle')+'</div><p>선택한 팀 안에서 참여할 학년입니다. 전체 학년을 고르면 학년 제한이 없습니다.</p></div>';}
function wksSessionYearToggle(y){if(!__sessionTeamPick)return;__sessionTeamPick.schoolYears=schedToggleYears(__sessionTeamPick.schoolYears,y);wksSessionTeamRender();}
function schedFillYears(tr,draft){
  var options=schedYearOptions(schedAudienceDoc());
  if(!options.length||(draft&&options.indexOf('6')<0))return '';
  return '<div class="wf-sec" id="wfSec-years"><div class="pksub sm">'+(draft?'훈련 참여 학년':'참여 학년')+'</div><div class="fmtpick">'+schedYearButtons(tr&&tr.schoolYears,'wksFillYear',options)+'</div><small>선택한 팀의 해당 학년이 참여합니다.</small></div>';
}
function wksFillYear(y){
  if(schedEditBlocked()){schedBlockNotice();return;}
  if(__fillNoSes){__fillYears=schedToggleYears(__fillYears,y);wksFillRender(true);return;}
  wksFillFlushText();var tr=ensureSlotSession(__fillDi,__fillSlot);if(!tr)return;
  var next=schedToggleYears(tr.schoolYears,y);if(next.length)tr.schoolYears=next;else delete tr.schoolYears;_fillSave();
}
/* Another frame may rename a team while this schedule remains mounted. Never save a view refresh. */
if(typeof window!=='undefined'&&window.addEventListener){
  var __audienceLabels='';
  window.addEventListener('storage',function(e){
    if(!e||e.key!=='scout_tool_v1')return;
    var d=schedAudienceDoc(),signature=JSON.stringify([d.meta&&d.meta.grpBase,d.meta&&d.meta.grpLabels,schedYearOptions(d)]);
    if(signature===__audienceLabels)return;__audienceLabels=signature;
    if(typeof renderSchedGrp!=='function')return;renderSchedGrp();
    var scrim=document.getElementById('scrim');if(scrim&&scrim.classList.contains('show'))return;
    if(typeof syncViews==='function')syncViews(false);
  });
}
