/* 3.415 — 선수 IDP «내 몸» 카드(사용자 12/7 «키 몸무게는 체크하고 수정 안 하면 계속 유지 · 본인의 목표 키와 몸무게도 입력»).
   ⓐ 키 · 몸무게는 예전 «이번 주 측정»과 같은 자리 doc.growth[주 월요일]={h,w,at} 에 적는다(성장 곡선 · 성장 속도가 그대로 읽는다).
      달라진 것은 읽는 법: 가장 최근에 적은 값이 고칠 때까지 그대로 보인다(매주 다시 묻지 않는다).
   ⓑ 목표는 선수 자기 문서의 새 칸 하나 doc.bodyGoal={h,w,at} — 선수만 적는다(코치 화면은 읽기만).
   ⓒ 한 달 넘게 안 고쳤으면 한 줄로만 알린다(재촉하지 않는다).
   셈(latest · goal · diff · stale)은 DOM 없이 돈다(node 시험 · 코치 리포트 condition-report.js 가 같이 쓴다). */
(function(root,factory){var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.PSIdpBody=api;})(typeof window==='undefined'?null:window,function(){
  'use strict';
  var STALE=30,WD=['일','월','화','수','목','금','토'];
  function num(v,lo,hi){var n=(typeof v==='number')?v:(typeof v==='string'&&v.trim()!==''?Number(v):NaN);if(!isFinite(n)||n<lo||n>hi)return null;return Math.round(n*10)/10;}
  function okH(v){return num(v,100,220);}
  function okW(v){return num(v,20,150);}
  function ymdOf(ms){var d=new Date(ms),m=d.getMonth()+1,x=d.getDate();return d.getFullYear()+'-'+(m<10?'0':'')+m+'-'+(x<10?'0':'')+x;}
  /* 가장 최근 값 — 키와 몸무게를 따로 찾는다(한쪽만 고친 주가 있다). on = 그 값을 적은 날(at 이 없으면 그 주 월요일).
     upTo(YYYY-MM-DD)를 주면 그날까지 적은 것만(코치가 지난 날 리포트를 볼 때). */
  function latest(doc,upTo){
    var g=(doc&&doc.growth)||{},out={h:null,hOn:'',w:null,wOn:'',on:''};
    Object.keys(g).sort().forEach(function(k){
      var o=g[k];if(!o||typeof o!=='object')return;
      var on=(+o.at>0)?ymdOf(+o.at):k;if(on<k)on=k;
      if(upTo&&k>upTo)return;
      if(upTo&&on>upTo)on=k;
      var h=okH(o.h),w=okW(o.w);
      if(h!=null){out.h=h;out.hOn=on;}
      if(w!=null){out.w=w;out.wOn=on;}
    });
    if(out.w==null){var lg=(doc&&doc.log)||{};Object.keys(lg).sort().forEach(function(k){if(upTo&&k>upTo)return;var w=okW(lg[k]&&lg[k].w);if(w!=null){out.w=w;out.wOn=k;}});}
    out.on=out.hOn>out.wOn?out.hOn:out.wOn;
    return out;
  }
  function goal(doc){var b=(doc&&doc.bodyGoal)||null;if(!b||typeof b!=='object')return {h:null,w:null};return {h:okH(b.h),w:okW(b.w)};}
  function diff(cur,g){if(cur==null||g==null)return null;return Math.round((g-cur)*10)/10;}
  function diffText(cur,g){var d=diff(cur,g);if(d==null)return '';if(d===0)return '도달';return Math.abs(d)+(d>0?' 남음':' 넘음');}
  function daysBetween(a,b){if(!a||!b)return 0;var x=new Date(a+'T12:00:00'),y=new Date(b+'T12:00:00');if(isNaN(x)||isNaN(y))return 0;return Math.round((y-x)/864e5);}
  function stale(doc,today){var l=latest(doc);if(!l.on)return 0;var n=daysBetween(l.on,today);return n>STALE?n:0;}
  function whenText(on){if(!on)return '';var d=new Date(on+'T12:00:00');if(isNaN(d))return '';return (d.getMonth()+1)+'/'+d.getDate()+'('+WD[d.getDay()]+')';}
  /* 저장 모양 — 그 주 기록 위에 덮어 적는다. 둘 다 비면 null(적지 않는다) */
  function record(prev,h,w,at){h=okH(h);w=okW(w);if(h==null&&w==null)return null;var o={};if(prev&&typeof prev==='object'){if(okH(prev.h)!=null)o.h=okH(prev.h);if(okW(prev.w)!=null)o.w=okW(prev.w);}
    if(h!=null)o.h=h;if(w!=null)o.w=w;o.at=at;return o;}
  function goalRecord(h,w,at){h=okH(h);w=okW(w);if(h==null&&w==null)return null;var o={at:at};if(h!=null)o.h=h;if(w!=null)o.w=w;return o;}

  /* ── 화면 ── */
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  var CSS='.bdy-card .td-body{display:block}.bdy-card .bdy-when{font-size:12px;color:var(--text-3);font-weight:600}'
    +'.bdy-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}'
    +'.bdy-bx{background:var(--surface-2,rgba(127,127,127,.08));border-radius:12px;padding:10px 12px;min-width:0}'
    +'.bdy-bx label{display:block;font-size:12px;font-weight:700;color:var(--text-3)}'
    +'.bdy-v{font-size:24px;font-weight:800;line-height:1.2;margin-top:2px;font-variant-numeric:tabular-nums}.bdy-v small{font-size:13px;font-weight:600;color:var(--text-3);margin-left:3px}'
    +'.bdy-v.none{color:var(--text-3);font-size:18px}'
    +'.bdy-gl{display:flex;justify-content:space-between;gap:6px;margin-top:8px;padding-top:7px;border-top:1px dashed var(--line,rgba(127,127,127,.3));font-size:12.5px;font-weight:700;color:var(--text-2,inherit);font-variant-numeric:tabular-nums}'
    +'.bdy-gl em{font-style:normal;color:var(--accent,#3a6df0)}.bdy-gl.none{color:var(--text-3);font-weight:600}'
    +'.bdy-bx input{width:100%;min-width:0;height:44px;margin-top:4px;border:1px solid var(--line,rgba(127,127,127,.35));border-radius:10px;background:var(--surface,transparent);color:inherit;font:inherit;font-size:18px;font-weight:700;padding:0 10px;box-sizing:border-box}'
    +'.bdy-acts{display:flex;gap:8px;margin-top:10px}.bdy-acts button{flex:1 1 0;min-height:44px;border-radius:11px;border:1px solid var(--line,rgba(127,127,127,.35));background:transparent;color:inherit;font:inherit;font-size:13.5px;font-weight:800;cursor:pointer}'
    +'.bdy-acts button.p{background:var(--text,#14161a);color:var(--bg,#fff);border-color:transparent}'
    +'.bdy-nudge{margin-top:9px;font-size:12.5px;font-weight:700;color:var(--amber,#B5762B)}'
    +'.bdy-note{margin-top:8px;font-size:12px;color:var(--text-3)}';
  function css(doc){if(!doc||doc.getElementById('ps-bdy-css'))return;var s=doc.createElement('style');s.id='ps-bdy-css';s.textContent=CSS;(doc.head||doc.documentElement).appendChild(s);}
  var ui={mode:''};
  function box(label,cur,unit,g){
    var d=diffText(cur,g);
    return '<div class="bdy-bx"><label>'+label+'</label>'
      +(cur!=null?'<div class="bdy-v">'+cur+'<small>'+unit+'</small></div>':'<div class="bdy-v none">—</div>')
      +(g!=null?'<div class="bdy-gl"><span>목표 '+g+'</span>'+(d?'<em>'+esc(d)+'</em>':'')+'</div>':'<div class="bdy-gl none"><span>목표 없음</span></div>')+'</div>';
  }
  function inp(id,label,unit,val,ph,lo,hi){
    return '<div class="bdy-bx"><label for="'+id+'">'+label+' ('+unit+')</label><input id="'+id+'" type="number" inputmode="decimal" step="0.1" min="'+lo+'" max="'+hi+'" value="'+(val==null?'':val)+'" placeholder="'+esc(ph)+'"></div>';
  }
  /* o={today:'YYYY-MM-DD', wk:'그 주 월요일', rateTx:'성장 +3cm/년'(이미 안전한 HTML), skip:이번 주 건너뜀} */
  function card(doc,o){
    o=o||{};var l=latest(doc),g=goal(doc),has=(l.h!=null||l.w!=null),mode=ui.mode;
    if(!has&&mode!=='goal')mode='edit';
    var top='<section class="card td-card ms-card bdy-card" data-bdy-mode="'+(mode||'view')+'"><div class="td-top"><b>내 몸</b><span class="sp"></span>';
    if(mode==='edit'){
      if(!has&&o.skip)return '';
      return top+'<span class="bdy-when">키 · 몸무게</span></div><div class="td-body"><div class="bdy-row">'
        +inp('msH','키','cm',l.h,'000.0',100,220)+inp('msW','몸무게','kg',l.w,'00.0',20,150)+'</div>'
        +'<div class="bdy-acts">'+(has?'<button type="button" data-bdy="cancel">취소</button>':'<button type="button" data-bdy="skip">이번 주는 건너뛰기</button>')
        +'<button type="button" class="p" data-bdy="save">저장</button></div>'
        +'<div class="bdy-note">한 번 적으면 고칠 때까지 그대로 남습니다.</div></div></section>';
    }
    if(mode==='goal'){
      return top+'<span class="bdy-when">내 목표</span></div><div class="td-body"><div class="bdy-row">'
        +inp('bdyGH','목표 키','cm',g.h,l.h!=null?String(l.h):'000.0',100,220)+inp('bdyGW','목표 몸무게','kg',g.w,l.w!=null?String(l.w):'00.0',20,150)+'</div>'
        +'<div class="bdy-acts"><button type="button" data-bdy="cancel">취소</button><button type="button" class="p" data-bdy="goalsave">저장</button></div>'
        +'<div class="bdy-note">비워 두고 저장하면 목표를 지웁니다.</div></div></section>';
    }
    var n=stale(doc,o.today),hasGoal=(g.h!=null||g.w!=null);
    return top+'<span class="bdy-when">'+esc(whenText(l.on))+'에 적음</span></div><div class="td-body"><div class="bdy-row">'
      +box('키',l.h,'cm',g.h)+box('몸무게',l.w,'kg',g.w)+'</div>'
      +(n?'<div class="bdy-nudge">적은 지 '+n+'일 · 바뀌었으면 고쳐 주세요</div>':'')
      +(o.rateTx?'<div class="bdy-note">'+o.rateTx+'</div>':'')
      +'<div class="bdy-acts"><button type="button" data-bdy="goal">'+(hasGoal?'목표 고치기':'목표 적기')+'</button><button type="button" class="p" data-bdy="edit">키 · 몸무게 고치기</button></div></div></section>';
  }
  /* d={doc()·wk·today(Date)·save()·setLog(date,patch)·render()·toast(msg)·act(name)} */
  function bind(wrap,d){
    var c=wrap&&wrap.querySelector('.bdy-card');if(!c)return;
    css(c.ownerDocument);
    if(c.__bdy)return;c.__bdy=1;
    var val=function(id){var el=c.querySelector('#'+id);return el?el.value:'';};
    c.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target&&e.target.tagName==='INPUT'){e.preventDefault();var b=c.querySelector('[data-bdy="save"],[data-bdy="goalsave"]');if(b)b.click();}});
    c.addEventListener('click',function(e){
      var b=e.target&&e.target.closest?e.target.closest('[data-bdy]'):null;if(!b)return;
      var k=b.getAttribute('data-bdy'),doc=d.doc();
      if(k==='edit'||k==='goal'){ui.mode=k;d.render();return;}
      if(k==='cancel'){ui.mode='';d.render();return;}
      if(k==='skip'){doc.growthSkip=doc.growthSkip||{};doc.growthSkip[d.wk]=1;d.save();d.render();return;}
      if(k==='save'){
        var hs=val('msH'),ws=val('msW');
        if((hs!==''&&okH(hs)==null)||(ws!==''&&okW(ws)==null)){d.toast('키는 100~220cm · 몸무게는 20~150kg 으로 적어 주세요');return;}
        doc.growth=doc.growth||{};
        var rec=record(doc.growth[d.wk],hs,ws,Date.now());
        if(!rec){d.toast('키나 몸무게를 적어 주세요');return;}
        doc.growth[d.wk]=rec;ui.mode='';
        if(okW(ws)!=null)d.setLog(d.today,{w:okW(ws)});else d.save();
        d.act('a_measure');d.toast('저장했습니다 · 고칠 때까지 유지됩니다');d.render();return;
      }
      if(k==='goalsave'){
        var gh=val('bdyGH'),gw=val('bdyGW');
        if((gh!==''&&okH(gh)==null)||(gw!==''&&okW(gw)==null)){d.toast('키는 100~220cm · 몸무게는 20~150kg 으로 적어 주세요');return;}
        var gr=goalRecord(gh,gw,Date.now());
        if(gr)doc.bodyGoal=gr;else delete doc.bodyGoal;
        ui.mode='';d.save();d.toast(gr?'목표를 저장했습니다':'목표를 지웠습니다');d.render();
      }
    });
  }
  return {STALE:STALE,latest:latest,goal:goal,diff:diff,diffText:diffText,stale:stale,whenText:whenText,record:record,goalRecord:goalRecord,okH:okH,okW:okW,card:card,bind:bind,css:css,ui:ui};
});
