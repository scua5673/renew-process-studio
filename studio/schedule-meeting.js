/* 3.409 — 일정 «회의 자료»(사용자 12/6 «주간 · 월간 · 연간 일정을 보고서처럼 내보내서 코칭 스태프 미팅 자료로» → 목업 A안 «PDF 묶음»).
   일정 PDF 창의 «모양»에 «회의 자료» 한 칸: 달력 한 장 대신 여러 장(A4 가로) — 주간 = 한눈에 · 달력 · 세션 자세히 · 회의 메모,
   월간 = 한눈에 · 달력 · 주별 요약 · 회의 메모, 연간 = 원래 연간 PDF + 회의 메모.
   이미 적어 둔 것만 읽는다(일정 · 세션 · RPE · 경기 · 선수 상태) — 저장하는 것은 기기 설정 하나(가용인원 넣기 `ps_sched_meet_avail`).
   process.html 은 <script> 한 줄(크기 예산): 맨 끝에서 읽혀 `exportPDF` 를 감싸고, 그 호출이 여는 `PSPdfExport.open` 의 cfg 에
   칸 · rebuild 를 덧붙인다(달력 모양 두 가지는 원래 길 그대로). 페이지 전역(let · const)은 이름으로 읽는다. */
/* global week, wk, weeksMap, monthAnchor, dateOf, schedViewDay, schedGrpShow, dayBoard, dayIsMatch, trMinutes, getLoad, loadRpe,
   wksTopicsOf, wksTopicName, psMin, mxExtraList, mxExtraLabel, mKindLb, M_KIND_LB, mMatchKind, wkbdMatchPlace, wkbdMatchDoc, weekDateLabel, monthLabel,
   monthGridDays, teamGet, wkbdEsc, daysTopicCount, pGrpTag, yearDocHTML, weekBoardDocHTML, monthDocHTML, __buildPrintDoc, __pPoster:writable,
   __pBlank:writable, yRoster, yStatusOf, MATCH_RPE, MATCH_MIN, yearAnchor, PSSafe, PSWeekIntensity, PSPdfExport */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root){root.PSSchedMeeting=api;api.mount(root);}
})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  var WD=['월','화','수','목','금','토','일'];
  var KEY='ps_sched_meet_avail';
  var diag=[];
  function note(e){ diag.push(String((e&&e.message)||e)); if(diag.length>20)diag.shift(); }
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function num(n){return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g,',');}
  function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
  function md(d){return (d.getMonth()+1)+'.'+d.getDate();}

  /* ── 순수 셈(단위 시험) ───────────────────────────────────────────
     day: {d, date:'12.8', md, off, plan, match:{opp,time,kind,place,score,load}|null, extra:[글], ses:[{time,topic,rpe,rec,mins,items:[{n,lab,thumb}],who,note}]} */
  function sesLoad(s){ var m=Math.max(0,Math.round(+s.mins||0)); if(s.rec)return Math.round(m*0.3); var r=+s.rpe||0; return (r>=1&&r<=10&&m)?r*m:0; }
  function stats(days){
    var o={ses:0,min:0,load:0,match:0,off:0,rpe:[],w:0,d:0,l:0};
    (days||[]).forEach(function(day){
      if(!day)return;
      (day.ses||[]).forEach(function(s){ if(s.orphan)return; o.ses++; o.min+=Math.max(0,+s.mins||0); o.load+=sesLoad(s); if(!s.rec&&+s.rpe)o.rpe.push(+s.rpe); });
      if(day.match){ o.match+=1+((day.extra||[]).length); o.load+=Math.max(0,+day.match.load||0); var r=day.match.res; if(r)o[r]++; }
      if(day.off)o.off++;
    });
    o.avg=o.rpe.length?Math.round(o.rpe.reduce(function(a,b){return a+b;},0)/o.rpe.length*10)/10:null;
    return o;
  }
  function dayLoad(day){ var v=0; ((day&&day.ses)||[]).forEach(function(s){v+=sesLoad(s);}); if(day&&day.match)v+=Math.max(0,+day.match.load||0); return v; }
  /* 비어 있는 곳 — 사실만(권하지 않는다) */
  function checks(days){
    var out=[];
    (days||[]).forEach(function(day){
      if(!day)return; var at=day.d+' '+day.date;
      if(day.match&&!day.match.opp)out.push(at+' · 경기 상대 미정');
      if(day.plan)out.push(at+' · 훈련으로만 정함 · 세션 없음');
      (day.ses||[]).forEach(function(s){
        if(s.orphan)return; var w=at+(s.time?' '+s.time:'')+(s.topic?' '+s.topic:''), miss=[];
        if(!s.rec&&!(+s.rpe))miss.push('RPE');
        if(!(+s.mins))miss.push('시간');
        if(!(s.items||[]).length)miss.push('훈련 내용');
        if(miss.length)out.push(w+' · '+miss.join(' · ')+' 비어 있음');
      });
    });
    return out;
  }
  /* 세션 표를 장으로 나눈다 — 줄 높이 어림(px)으로, 한 장 cap */
  function rowH(s){ var n=Math.max(1,(s.items||[]).length), th=(s.items||[]).some(function(x){return x.thumb;}); return Math.max(th?58:30,n*15+12)+(s.note?14:0); }
  function paginate(rows,cap){
    var pages=[],cur=[],h=0;
    (rows||[]).forEach(function(r){ var x=r.h||30; if(cur.length&&h+x>cap){pages.push(cur);cur=[];h=0;} cur.push(r); h+=x; });
    if(cur.length)pages.push(cur);
    return pages;
  }
  function band(v){ return v<300?1:v<500?2:v<700?3:4; }

  /* ── 그리기 ── */
  function hd(title,sub){ return '<div class="pmr-hd"><b>'+esc(title)+'</b><span>'+esc(sub)+'</span></div>'; }
  function tiles(list){ return '<div class="pmr-tiles">'+list.map(function(t){return '<div><i>'+esc(t[0])+'</i><b>'+esc(t[1])+'</b>'+(t[2]?'<em>'+esc(t[2])+'</em>':'')+'</div>';}).join('')+'</div>'; }
  function bars(cols){
    var max=Math.max(1000,Math.max.apply(null,cols.map(function(c){return c.v||0;}).concat([0])));
    return '<div class="pmr-bars">'+cols.map(function(c){
      var h=c.v?Math.max(3,Math.round(c.v/max*100)):0;
      return '<div class="pmr-bc"><div class="pmr-bp">'+(c.v?'<span>'+num(c.v)+'</span><u class="k'+band(c.per||c.v)+'" style="height:'+h+'%"></u>':(c.q?'<span class="q">?</span>':''))+'</div>'
        +'<b'+(c.m?' class="m"':'')+'>'+esc(c.t)+'</b><em>'+esc(c.s||'')+'</em></div>';
    }).join('')+'</div>';
  }
  function matchLines(days){
    var h='';
    (days||[]).forEach(function(day){
      if(!day||!day.match)return; var m=day.match;
      h+='<div class="pmr-li"><span>'+esc([day.d+' '+day.date,m.time,m.kind,m.place].filter(Boolean).join(' · '))+'</span><b>'+(m.opp?'vs '+esc(m.opp):'상대 미정')+(m.score?' <i class="'+(m.res||'')+'">'+esc(m.score)+'</i>':'')+'</b></div>';
      (day.extra||[]).forEach(function(x){ h+='<div class="pmr-li"><span>'+esc(day.d+' '+day.date)+'</span><b>'+esc(x)+'</b></div>'; });
    });
    return h||'<div class="pmr-none">잡힌 경기 없음</div>';
  }
  function availBox(a){
    if(!a)return '';
    if(!a.total)return '<div class="pmr-box"><h4>가용인원 <small>오늘 기준</small></h4><div class="pmr-none">선수단 자료 없음</div></div>';
    var row=function(lb,cls,arr){ return arr.length?'<div class="pmr-li"><span class="'+cls+'">'+lb+' '+arr.length+'</span><b class="nm">'+esc(arr.slice(0,12).join(' · '))+(arr.length>12?' 외 '+(arr.length-12):'')+'</b></div>':''; };
    return '<div class="pmr-box"><h4>가용인원 <small>오늘 기준</small></h4><div class="pmr-li"><span>훈련 가능</span><b>'+a.ok.length+' / '+a.total+'</b></div>'
      +row('부상','inj',a.injury)+row('재활','reh',a.rehab)+row('불참','',a.out)+row('휴식','',a.rest)+'</div>';
  }
  /* 날짜별 가용인원 — 가용인원 화면과 같은 셈(PSParticipation.resolve · 그날 기록 → 상태 기간 → 오늘 상태 → 지난 날은 참여로 봄).
     앞날처럼 알 수 없는 날은 none(미정)으로만 센다. 읽기만. */
  function dayKind(d){ return d.match?'match':(d.off?'off':(((d.ses||[]).length||d.plan)?'train':'none')); }
  function availDays(days,players,meta,P,statusOf,today){
    var list=(players||[]).filter(function(p){return p&&p.id&&!p.grad;});
    return (days||[]).map(function(d){
      var day=iso(d.dt), k=dayKind(d), r={d:d.d,date:d.date,k:k,opp:d.match?String(d.match.opp||''):'',off:d.offLabel||'',n:(d.ses||[]).length,total:list.length,ok:0,rehab:0,injury:0,out:0,rest:0,none:0,est:day>today,who:{rehab:[],injury:[],out:[],rest:[]}};
      list.forEach(function(p){
        var x=null; try{ if(r.est){ var f=statusOf(p,day); x={s:f==='ok'&&k==='off'?'rest':f,source:'forecast'}; } else x=P.resolve(meta||{},p.id,day,k,statusOf(p,today),today,true); }catch(e){ note(e); }
        if(!x||x.source==='none'||!(x.s in r.who||x.s==='ok')){ r.none++; return; }
        r[x.s]++; if(r.who[x.s])r.who[x.s].push(String(p.name||'').trim()||'이름 없음');
      });
      return r;
    });
  }
  function availRow(r,names){
    var lab=r.k==='match'?'<i class="mt">경기</i>'+(r.opp?' vs '+esc(r.opp):''):(r.k==='off'?esc(r.off||'OFF'):(r.k==='train'?'훈련'+(r.n>1?' × '+r.n:''):'<span class="z">일정 없음</span>'));
    var known=r.total-r.none, c=function(v,cls){ return '<td class="n'+(v?(cls?' '+cls:''):' z')+'">'+(known?v:'–')+'</td>'; };
    var seg=function(v,cls){ return v&&r.total?'<u class="'+cls+'" style="width:'+(v/r.total*100).toFixed(2)+'%"></u>':''; };
    var bar='<td class="bar"><div>'+seg(r.ok,'ok')+seg(r.rehab,'reh')+seg(r.injury,'inj')+seg(r.out,'out')+seg(r.rest,'rst')+'</div></td>';
    var nm='';
    if(names){
      var part=function(lb,cls,arr){ return arr.length?'<span><b class="'+cls+'">'+lb+'</b> '+esc(arr.slice(0,8).join(' · '))+(arr.length>8?' 외 '+(arr.length-8):'')+'</span>':''; };
      nm='<td class="who">'+(part('재활','reh',r.who.rehab)+part('부상','inj',r.who.injury)+part('불참','',r.who.out)+(r.k==='off'?'':part('휴식','',r.who.rest))||'<span class="z">–</span>')+'</td>';
    }
    return '<tr'+(r.k==='none'||!known||r.est?' class="dim"':'')+'><td class="d"><b>'+esc(r.d)+'</b> '+esc(r.date)+(r.est?'<em>예상</em>':'')+'</td><td class="k">'+lab+'</td><td class="n tot">'+r.total+'</td>'+c(r.ok,'okc')+c(r.rehab,'reh')+c(r.injury,'inj')+c(r.out,'')+c(r.rest,'')+'<td class="n z">'+(r.none||'')+'</td>'+bar+nm+'</tr>';
  }
  function availTable(rows,names){
    return '<table class="pmr-tbl pmr-avd'+(names?' nm':'')+'"><thead><tr><th>날</th><th>일정</th><th>전체</th><th>'+(names?'훈련 · 참여':'참여')+'</th><th>재활</th><th>부상</th><th>불참</th><th>휴식</th><th>미정</th><th>구성</th>'+(names?'<th>빠지는 선수</th>':'')+'</tr></thead><tbody>'
      +rows.map(function(r){return availRow(r,names);}).join('')+'</tbody></table>';
  }
  function availPage(rows,title,sub){
    if(!rows||!rows.length)return '';
    var total=rows[0].total, leg='<div class="pmr-leg avl"><u class="ok"></u>훈련 · 참여 <u class="reh"></u>재활 <u class="inj"></u>부상 <u class="out"></u>불참 <u class="rst"></u>휴식 · 가용인원에 적은 기록 그대로 · 적지 않은 지난 날은 참여로 봅니다 · 흐린 줄은 앞날 예상 — 오늘 상태 그대로</div>';
    var body;
    if(!total)body='<div class="pmr-none big">선수단 자료 없음</div>';
    else if(rows.length<=8)body=availTable(rows,true);
    else { var h=Math.ceil(rows.length/2); body='<div class="pmr-two avd">'+availTable(rows.slice(0,h),false)+availTable(rows.slice(h),false)+'</div>'; }
    return '<div class="ponepage pmr">'+hd(title,sub+(total?' · 전체 '+total+'명':''))+body+(total?leg:'')+'</div>';
  }
  function topicBox(tc,title){
    var h='';
    (tc||[]).forEach(function(t){ h+='<div class="pmr-li"><span><i class="dot" style="background:'+esc(t.c)+'"></i>'+esc(t.n)+'</span><b>'+t.v+'</b></div>'; });
    return '<div class="pmr-box"><h4>'+esc(title)+' <small>세션 수</small></h4>'+(h||'<div class="pmr-none">세션에 고른 주제 없음</div>')+'</div>';
  }
  function memoPage(title,sub,list){
    var cap=14, li=(list||[]).slice(0,cap).map(function(t){return '<div class="pmr-chk">'+esc(t)+'</div>';}).join('');
    if((list||[]).length>cap)li+='<div class="pmr-none">외 '+((list||[]).length-cap)+'곳</div>';
    var left=list?('<h4>확인할 것 <small>비어 있는 곳</small></h4>'+(li||'<div class="pmr-none">비어 있는 곳 없음</div>')+'<h4 class="gap">참석</h4><div class="pmr-rule s"></div>')
      :'<h4>참석</h4><div class="pmr-rule s"></div><h4 class="gap">다음 회의</h4><div class="pmr-rule"></div>';
    return '<div class="ponepage pmr">'+hd(title,sub)+'<div class="pmr-two memo"><div class="pmr-box col">'+left+'</div>'
      +'<div class="pmr-box col"><h4>논의 · 결정 사항 / 담당</h4><div class="pmr-rule"></div></div></div></div>';
  }
  function thumbHTML(t,safe){
    if(!t)return '';
    var s=String(t);
    if(/^data:image\/(png|jpeg|webp);base64,/.test(s))return '<span class="pmr-th"><img src="'+esc(s)+'" alt=""></span>';
    if(s.indexOf('<svg')<0||typeof safe!=='function')return '';
    return '<span class="pmr-th">'+safe(s)+'</span>';
  }
  function sessionPages(days,title,sub,safe){
    var rows=[];
    (days||[]).forEach(function(day){
      if(!day)return; var first=true, at='<b>'+esc(day.d)+'</b> '+esc(day.date)+(day.md?'<em>'+esc(day.md)+'</em>':'');
      var put=function(cells,h){ rows.push({h:h,html:'<tr'+(first?' class="f"':'')+'><td class="d">'+(first?at:'')+'</td>'+cells+'</tr>'}); first=false; };
      if(day.match){ var m=day.match; put('<td>'+esc(m.time||'')+'</td><td colspan="4" class="mt"><i>경기</i> '+(m.opp?'vs '+esc(m.opp):'상대 미정')+' <small>'+esc([m.kind,m.place].filter(Boolean).join(' · '))+'</small></td>',30); }
      (day.ses||[]).forEach(function(s){
        var it=(s.items||[]).map(function(x){return '<div>'+esc(x.n)+(x.lab?' <small>'+esc(x.lab)+'</small>':'')+'</div>';}).join('')||'<div class="pmr-none">훈련 내용 비어 있음</div>';
        var lv=s.rec?'회복':(+s.rpe?'RPE '+(+s.rpe):'<span class="pmr-none">RPE –</span>');
        var th=(s.items||[]).filter(function(x){return x.thumb;}).slice(0,3).map(function(x){return thumbHTML(x.thumb,safe);}).join('');
        put('<td>'+esc(s.time||'')+'<small>'+(+s.mins?(+s.mins)+'분':'분 –')+'</small></td><td>'+esc(s.topic||(s.orphan?'세션 없이 넣은 훈련':'–'))+(s.who?'<small>'+esc(s.who)+'</small>':'')+'</td>'
          +'<td class="it">'+it+(s.note?'<div class="nt">메모 · '+esc(s.note)+'</div>':'')+'</td><td>'+lv+'</td><td class="th">'+th+'</td>',rowH(s));
      });
      if(first&&day.off)put('<td></td><td colspan="4" class="off">'+esc(day.offLabel||'OFF')+'</td>',26);
      else if(first&&day.plan)put('<td></td><td colspan="4" class="off">훈련 · 세부 미정</td>',26);
    });
    if(!rows.length)return ['<div class="ponepage pmr">'+hd(title,sub)+'<div class="pmr-none big">이 기간에 적힌 세션이 없습니다</div></div>'];
    var pages=paginate(rows,540);
    return pages.map(function(pg,i){
      return '<div class="ponepage pmr">'+hd(title+(pages.length>1?' ('+(i+1)+'/'+pages.length+')':''),sub)
        +'<table class="pmr-tbl ses"><thead><tr><th>날</th><th>시간</th><th>주제</th><th>훈련</th><th>강도</th><th></th></tr></thead><tbody>'+pg.map(function(r){return r.html;}).join('')+'</tbody></table></div>';
    });
  }

  var CSS='#printDoc.pl-meet .ponepage{height:209.5mm;padding:10mm 0;box-sizing:border-box;break-after:page}#printDoc.pl-meet .ponepage:last-child{break-after:auto}'
    +'#printDoc .pmr{font-variant-numeric:tabular-nums;color:#14161A}'
    +'#printDoc .pmr-hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #14161A;padding-bottom:8px;margin-bottom:14px;flex:0 0 auto}'
    +'#printDoc .pmr-hd b{font-size:24px;font-weight:800;letter-spacing:-.02em}#printDoc .pmr-hd span{font-size:12px;color:#646A73;font-weight:600}'
    +'#printDoc .pmr-tiles{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:10px;margin-bottom:14px;flex:0 0 auto}'
    +'#printDoc .pmr-tiles>div{border:1px solid #DBDEE2;border-radius:8px;padding:10px 12px}#printDoc .pmr-tiles i{display:block;font-style:normal;font-size:11px;color:#646A73;font-weight:600}'
    +'#printDoc .pmr-tiles b{font-size:26px;font-weight:800;letter-spacing:-.02em}#printDoc .pmr-tiles em{font-style:normal;font-size:11px;color:#646A73;margin-left:6px}'
    +'#printDoc .pmr-two{display:grid;grid-template-columns:1.25fr 1fr;gap:14px;flex:1 1 auto;min-height:0}#printDoc .pmr-two.memo{grid-template-columns:1fr 1.3fr}'
    +'#printDoc .pmr-colw{display:flex;flex-direction:column;gap:14px;min-height:0}'
    +'#printDoc .pmr-box{border:1px solid #DBDEE2;border-radius:8px;padding:12px 14px;overflow:hidden}#printDoc .pmr-box.grow{flex:1 1 auto;display:flex;flex-direction:column;min-height:0}'
    +'#printDoc .pmr-box.col{display:flex;flex-direction:column}'
    +'#printDoc .pmr h4{font-size:13px;font-weight:800;margin:0 0 8px;flex:0 0 auto}#printDoc .pmr h4 small{font-size:10.5px;color:#8A9099;font-weight:600;margin-left:4px}#printDoc .pmr h4.gap{margin-top:16px}'
    +'#printDoc .pmr-li{display:flex;justify-content:space-between;gap:12px;font-size:12px;padding:5px 0;border-bottom:1px solid #ECEEF1}#printDoc .pmr-li span{color:#3F454D;white-space:nowrap}#printDoc .pmr-li b{font-weight:700;text-align:right}'
    +'#printDoc .pmr-li b.nm{font-weight:500}#printDoc .pmr-li .inj{color:#C24A46;font-weight:700}#printDoc .pmr-li .reh{color:#B5762B;font-weight:700}'
    +'#printDoc .pmr-li b i{font-style:normal;border:1px solid #C2C7CF;border-radius:4px;padding:0 5px;margin-left:4px}#printDoc .pmr-li b i.w{background:#14161A;border-color:#14161A;color:#fff}'
    +'#printDoc .pmr .dot{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px}'
    +'#printDoc .pmr-none{font-size:11.5px;color:#A2A8AE;padding:4px 0}#printDoc .pmr-none.big{font-size:14px;padding:40px 0;text-align:center}'
    +'#printDoc .pmr-bars{display:flex;gap:10px;flex:1 1 auto;min-height:150px}#printDoc .pmr-bc{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center}'
    +'#printDoc .pmr-bp{flex:1 1 auto;width:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;border-bottom:1px solid #C2C7CF}'
    +'#printDoc .pmr-bp span{font-size:13px;font-weight:800;margin-bottom:2px}#printDoc .pmr-bp span.q{color:#A2A8AE}#printDoc .pmr-bp u{display:block;width:58%;max-width:56px;border-radius:5px 5px 0 0}'
    +'#printDoc .pmr-bp u.k1{background:#E8D5C8}#printDoc .pmr-bp u.k2{background:#E3A98C}#printDoc .pmr-bp u.k3{background:#D46A4F}#printDoc .pmr-bp u.k4{background:#B4231C}'
    +'#printDoc .pmr-bc>b{font-size:12px;font-weight:700;margin-top:6px;white-space:nowrap}#printDoc .pmr-bc>b.m{background:#14161A;color:#fff;border-radius:999px;padding:0 8px}'
    +'#printDoc .pmr-bc>em{font-style:normal;font-size:10.5px;color:#8A9099;white-space:nowrap;min-height:14px}'
    +'#printDoc .pmr-leg{font-size:10.5px;color:#8A9099;margin-top:8px;flex:0 0 auto}'
    +'#printDoc .pmr-tbl.pmr-avd th,#printDoc .pmr-tbl.pmr-avd td{vertical-align:middle}#printDoc#printDoc .pmr table.pmr-tbl.pmr-avd th,#printDoc#printDoc .pmr table.pmr-tbl.pmr-avd td{border-left:0!important;border-right:0!important;border-top:0!important}#printDoc .pmr-tbl.pmr-avd th{white-space:nowrap}#printDoc .pmr-tbl.pmr-avd td.d{white-space:nowrap}#printDoc .pmr-tbl.pmr-avd th:nth-child(1){width:74px}#printDoc .pmr-tbl.pmr-avd th:nth-child(2){width:150px}#printDoc .pmr-tbl.pmr-avd th:nth-child(n+3):nth-child(-n+9){width:56px;text-align:right}#printDoc .pmr-tbl.pmr-avd th:nth-child(4){width:76px}#printDoc .pmr-tbl.pmr-avd td.tot{font-weight:600;color:#646A73}#printDoc .pmr-tbl.pmr-avd th:nth-child(10){width:160px}'
    +'#printDoc .pmr-tbl.pmr-avd.nm td{padding-top:12px;padding-bottom:12px}#printDoc .pmr-tbl.pmr-avd td.n{text-align:right;font-weight:800;font-variant-numeric:tabular-nums}#printDoc .pmr-tbl.pmr-avd td.z,#printDoc .pmr-tbl.pmr-avd .z{color:#C2C7CF;font-weight:500}'
    +'#printDoc .pmr-tbl.pmr-avd td.inj,#printDoc .pmr-tbl.pmr-avd b.inj{color:#C24A46}#printDoc .pmr-tbl.pmr-avd td.reh,#printDoc .pmr-tbl.pmr-avd b.reh{color:#B5762B}#printDoc .pmr-tbl.pmr-avd td.d em{display:inline;margin-left:5px;font-style:normal;font-size:9.5px;color:#8A9099;border:1px solid #C2C7CF;border-radius:3px;padding:0 3px}#printDoc .pmr-tbl.pmr-avd tr.dim td.bar{opacity:.55}#printDoc .pmr-tbl.pmr-avd tr.dim td.d,#printDoc .pmr-tbl.pmr-avd tr.dim td.k{color:#8A9099}'
    +'#printDoc .pmr-tbl.pmr-avd td.k{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#printDoc .pmr-tbl.pmr-avd i.mt{font-style:normal;background:#C24A46;color:#fff;border-radius:999px;font-size:10.5px;padding:1px 7px}'
    +'#printDoc .pmr-tbl.pmr-avd td.bar div{display:flex;height:10px;border-radius:3px;overflow:hidden;background:#F1F3F5}#printDoc .pmr-tbl.pmr-avd td.bar u,#printDoc .pmr-leg.avl u{display:block}'
    +'#printDoc .pmr u.ok{background:#14161A}#printDoc .pmr u.reh{background:#D9A766}#printDoc .pmr u.inj{background:#C24A46}#printDoc .pmr u.out{background:#8A9099}#printDoc .pmr u.rst{background:#D5D9DE}'
    +'#printDoc .pmr-tbl.pmr-avd td.who{font-size:11px;line-height:16px}#printDoc .pmr-tbl.pmr-avd td.who span{display:inline-block;margin-right:10px}'
    +'#printDoc .pmr-two.avd{align-items:start;gap:22px}#printDoc .pmr-two.avd .pmr-avd td{padding:3px 6px;font-size:11px}#printDoc .pmr-two.avd .pmr-avd th:nth-child(1){width:62px}#printDoc .pmr-two.avd .pmr-avd th:nth-child(2){width:auto}#printDoc .pmr-two.avd .pmr-avd th:nth-child(n+3):nth-child(-n+9){width:31px}#printDoc .pmr-two.avd .pmr-avd th:nth-child(4){width:34px}#printDoc .pmr-two.avd .pmr-avd td.d em{display:none}#printDoc .pmr-two.avd .pmr-avd th:nth-child(10){width:70px}#printDoc .pmr-two.avd .pmr-avd th{font-size:9.5px;padding:4px 6px;white-space:nowrap}'
    +'#printDoc .pmr-leg.avl u{display:inline-block;width:9px;height:9px;border-radius:2px;margin:0 4px 0 10px;vertical-align:-1px}#printDoc .pmr-leg.avl u:first-child{margin-left:0}'
    +'#printDoc .pmr-tbl{width:100%;border-collapse:collapse;table-layout:fixed}#printDoc .pmr-tbl th,#printDoc .pmr-tbl td{font-size:12px;padding:6px 8px;text-align:left;vertical-align:top;border-bottom:1px solid #ECEEF1}'
    +'#printDoc .pmr-tbl thead th{font-size:10.5px;color:#8A9099;font-weight:700;border-bottom:1.5px solid #14161A}#printDoc .pmr-tbl tr.f td{border-top:1px solid #C2C7CF}'
    +'#printDoc .pmr-tbl tfoot td{font-weight:800;border-top:1.5px solid #14161A;border-bottom:0}'
    +'#printDoc .pmr-tbl small{display:block;font-size:10.5px;color:#8A9099;font-weight:500}#printDoc .pmr-tbl td.it small{display:inline}#printDoc .pmr-tbl td.d em{display:block;font-style:normal;font-size:10.5px;color:#8A9099}'
    +'#printDoc .pmr-tbl.ses th:nth-child(1){width:74px}#printDoc .pmr-tbl.ses th:nth-child(2){width:70px}#printDoc .pmr-tbl.ses th:nth-child(3){width:170px}#printDoc .pmr-tbl.ses th:nth-child(5){width:70px}#printDoc .pmr-tbl.ses th:nth-child(6){width:236px}'
    +'#printDoc .pmr-tbl td.it div{line-height:15px}#printDoc .pmr-tbl td.it .nt{color:#646A73;font-size:10.5px;margin-top:2px}#printDoc .pmr-tbl td.off{color:#A2A8AE}'
    +'#printDoc .pmr-tbl td.mt{font-weight:700}#printDoc .pmr-tbl td.mt i{font-style:normal;background:#C24A46;color:#fff;border-radius:999px;font-size:10.5px;padding:1px 8px;margin-right:6px}#printDoc .pmr-tbl td.mt small{display:inline;margin-left:6px}'
    +'#printDoc .pmr-tbl td.th{white-space:nowrap;padding:4px 0 4px 8px}#printDoc .pmr-th{display:inline-block;width:70px;height:46px;border-radius:3px;overflow:hidden;margin-right:5px;background:#F1F3F5;vertical-align:top}'
    +'#printDoc .pmr-th svg,#printDoc .pmr-th img{width:100%;height:100%;display:block;object-fit:cover}'
    +'#printDoc .pmr-chk{font-size:12px;padding:5px 0 5px 20px;position:relative;border-bottom:1px solid #ECEEF1}#printDoc .pmr-chk:before{content:"";position:absolute;left:0;top:7px;width:10px;height:10px;border:1.2px solid #646A73;border-radius:2px}'
    +'#printDoc .pmr-rule{flex:1 1 auto;min-height:60px;background:repeating-linear-gradient(to bottom,transparent 0,transparent 31px,#C2C7CF 31px,#C2C7CF 32px)}#printDoc .pmr-rule.s{flex:0 0 64px;min-height:0}';

  /* ── 화면 글루 ── */
  function mount(win){
    var doc=win.document;
    if(!doc||typeof win.exportPDF!=='function'||!win.PSPdfExport||typeof win.PSPdfExport.open!=='function')return;
    var KINDS={week:'week',weekboard:'week',month:'month',yearReview:'year',yearPlan:'year'};
    var NAME={week:'주간 회의 자료',month:'월간 회의 자료',year:'연간 회의 자료'};

    function teamLine(){ var t={},g=''; try{ t=teamGet()||{}; g=pGrpTag()||''; }catch(e){ note(e); } return String(t.name||'').trim()+g; }
    function topicOf(tr){ var nm=''; try{ var tp=wksTopicsOf(tr)||[]; if(tp.length)nm=tp.map(function(v){return wksTopicName(v);}).join(' · '); }catch(e){ note(e); } return nm||String((tr&&tr.aims)||'').trim(); }
    function durLab(d){ if(!d)return ''; var m=parseInt(d.minutes,10)||0,sc=parseInt(d.secs,10)||0,k=Math.max(1,parseInt(d.sets,10)||1); if(!m&&!sc)return ''; return (m?m+'분':'')+(sc?sc+'초':'')+(k>1?' × '+k:''); }
    function itemsOf(day,sl,orphanOf){
      var b=null,out=[]; try{ b=dayBoard(day); }catch(e){ note(e); } if(!b)return out;
      var pick=function(arr,slots,data){ (arr||[]).forEach(function(v,i){ if(!String(v==null?'':v).trim())return; var s=String(((slots||[])[i])||'');
        if(orphanOf?!orphanOf(s):s!==String(sl||''))return; var d=(data||[])[i]||null; out.push({n:String(v).trim(),m:psMin(d),lab:durLab(d),thumb:(d&&d.thumb)||''}); }); };
      pick(b.meets,b.meetSlot,b.meetsData); pick(b.warms,b.warmSlot,b.warmsData); pick(b.trains,b.trainSlot,b.trainData); pick(b.libs,b.libSlot,b.libData);
      return out;
    }
    function gatherDay(raw,dt,di,today){
      var o={d:WD[di],date:md(dt),dt:dt,md:'',off:false,plan:false,match:null,extra:[],ses:[]};
      if(!raw)return o;
      var day=raw; try{ day=schedViewDay(raw)||raw; }catch(e){ note(e); }
      var b={}; try{ b=dayBoard(day)||{}; }catch(e){ note(e); }
      o.md=String(day.md||'');
      var isM=false; try{ isM=!!dayIsMatch(day); }catch(e){ isM=!!day.match; }
      var trs=(day.trainings||[]).filter(function(x){ if(!x)return false; try{ return schedGrpShow(x,di,day); }catch(e){ return true; } })
        .sort(function(x,y){ return String(x.time||'99').padStart(5,'0').localeCompare(String(y.time||'99').padStart(5,'0')); });
      o.ses=trs.map(function(tr){
        var items=((tr&&tr.blocks)||[]).filter(function(x){return x&&String(x.theme||'').trim();}).map(function(x){ var m=+x.dur||0; return {n:String(x.theme).trim()+(x.fmt?' '+x.fmt:''),m:m,lab:m?m+'분':'',thumb:''}; });
        if(!items.length)items=itemsOf(day,tr.slot);
        var mins=0; try{ mins=trMinutes(tr,day)||0; }catch(e){ note(e); } if(!mins)mins=items.reduce(function(a,x){return a+x.m;},0);
        var L=null; try{ L=getLoad(tr); }catch(e){ note(e); }
        return {time:String(tr.time||'').trim(),topic:topicOf(tr),rpe:L?loadRpe(L):0,rec:!!(L&&L.rec),mins:mins,items:items,note:String(tr.note||'').trim(),
          who:[String(tr.place||'').trim(),tr.players?tr.players+'명':''].filter(Boolean).join(' · ')};
      });
      var keys=(day.trainings||[]).filter(Boolean).map(function(x){return String(x.slot||'');});
      var orphan=itemsOf(day,'',function(s){return keys.indexOf(s)<0;});
      if(orphan.length)o.ses.push({time:'',topic:'',rpe:0,rec:false,mins:orphan.reduce(function(a,x){return a+x.m;},0),items:orphan,note:'',who:'',orphan:true});
      if(isM){
        var opp=String((day.match&&day.match.opp)||b.opp||'').trim(), kind='', pl='', m=day.match||{};
        try{ kind=M_KIND_LB[mMatchKind(day)]||''; }catch(e){ note(e); }
        try{ pl=wkbdMatchPlace(iso(dt),opp)||''; }catch(e){ note(e); }
        o.match={opp:opp,time:String(m.time||'').trim(),kind:kind,place:pl,load:(m.rpe!=null?+m.rpe:MATCH_RPE)*(m.min!=null?+m.min:MATCH_MIN)};
        if(dt<=today){ try{ var md0=wkbdMatchDoc(iso(dt),opp), a=md0&&md0.scoreUs, c=md0&&md0.scoreThem;
          if(md0&&a!==''&&a!=null&&c!==''&&c!=null&&isFinite(+a)&&isFinite(+c)){ o.match.score=(+a)+':'+(+c); o.match.res=+a>+c?'w':(+a<+c?'l':'d'); } }catch(e){ note(e); } }
        try{ mxExtraList(day).forEach(function(x){ var L2=mxExtraLabel(x); o.extra.push([mKindLb(L2.k),L2.t,L2.g].filter(Boolean).join(' · ')+' · vs '+L2.o); }); }catch(e){ note(e); }
      }
      o.off=!isM&&!o.ses.length&&!!(day.off||b.sched==='OFF');
      if(o.off){ try{ o.offLabel=(win.PSVac&&win.PSVac.n&&win.PSVac.n(day))||'OFF'; }catch(e){ o.offLabel='OFF'; } }
      o.plan=!isM&&!o.off&&!o.ses.length&&b.sched==='훈련';
      return o;
    }
    function gatherWeek(r,inMonth){
      var W=(weeksMap&&weeksMap[r])||[], out=[], today=new Date(); today.setHours(0,0,0,0);
      for(var di=0;di<7;di++){ var dt=dateOf(r*7+di); if(inMonth!=null&&dt.getMonth()!==inMonth)continue; out.push(gatherDay(W[di],dt,di,today)); }
      return out;
    }
    function rawDays(r,inMonth){ var W=(weeksMap&&weeksMap[r])||[], out=[]; for(var di=0;di<7;di++){ if(inMonth!=null&&dateOf(r*7+di).getMonth()!==inMonth)continue; if(W[di])out.push(W[di]); } return out; }
    function topics(raw){ var out=[]; try{ var tc=daysTopicCount(raw||[]); tc.order.forEach(function(k){ var v=tc.b[k]||0; if(v)out.push({n:k,v:v,c:tc.colOf[k]||'#C2C7CF'}); }); }catch(e){ note(e); } return out; }
    function avail(){
      var a={ok:[],injury:[],rehab:[],out:[],rest:[],total:0};
      try{ var R=yRoster(), t=iso(new Date()); R.players.forEach(function(p){ if(!p||p.grad)return; var s=yStatusOf(p,t); (a[s]||a.ok).push(String(p.name||'').trim()||'이름 없음'); a.total++; }); }catch(e){ note(e); }
      return a;
    }
    function availRows(days){
      try{ var R=yRoster(); if(!win.PSParticipation)return []; return availDays(days,R.players,R.meta,win.PSParticipation,yStatusOf,iso(new Date())); }catch(e){ note(e); return []; }
    }
    function availOn(){ try{ return win.localStorage.getItem(KEY)==='1'; }catch(e){ return false; } }
    function calendar(fn){ var sp=__pPoster, sb=__pBlank, h=''; try{ __pPoster=true; __pBlank=false; h=fn(); }finally{ __pPoster=sp; __pBlank=sb; } return h; }

    function weekDoc(v){
      var cal=calendar(weekBoardDocHTML);   /* recomputeMD 를 부른다 — 먼저 */
      var days=gatherWeek(wk,null), st=stats(days), y=dateOf(wk*7).getFullYear(), label=weekDateLabel(wk), sub=y+'년 '+label+(teamLine()?' · '+teamLine():'');
      var cols=days.map(function(d){ var v2=dayLoad(d), q=!v2&&(d.ses||[]).some(function(s){return !s.orphan;}); return {v:v2,q:q,t:d.md||d.d,m:d.md==='MD',s:d.md?d.d+' '+d.date:(d.off?'OFF':d.date)}; });
      var load='<div class="pmr-box grow"><h4>요일별 부하 <small>RPE × 분 · 회복은 분 × 0.3</small></h4>'+bars(cols)+'<div class="pmr-leg">RPE나 시간이 빈 세션은 세지 않습니다(«?»)</div></div>';
      var mt='<div class="pmr-box"><h4>이번 주 경기</h4>'+matchLines(days)+'</div>', tp=topicBox(topics(rawDays(wk,null)),'주제 배분'), av=v.avail==='on'?availBox(avail()):'';
      var p1='<div class="ponepage pmr">'+hd(NAME.week,sub)
        +tiles([['훈련',st.ses+'회'],['훈련 시간',st.min?num(st.min)+'분':'–'],['평균 RPE',st.avg==null?'–':String(st.avg)],['경기',String(st.match)],['휴식',st.off+'일'],['주간 부하',st.load?num(st.load):'–']])
        +'<div class="pmr-two"><div class="pmr-colw">'+load+'</div><div class="pmr-colw">'+mt+av+tp+'</div></div></div>';
      var avp=v.avail==='on'?availPage(availRows(days),'날짜별 가용인원',label):'';
      var pages=[p1,cal].concat(sessionPages(days,'날짜별 세션',label,win.PSSafe&&win.PSSafe.svg)).concat(avp?[avp]:[]).concat([memoPage('회의 메모',label,checks(days))]);
      return {cls:'pl-weekboard poster pl-meet',html:pages.join(''),fname:'process_주간_회의자료',fit:true};
    }
    function monthDoc(v){
      var cal=calendar(monthDocHTML), mm=monthAnchor.m, grid=monthGridDays(), label=monthLabel(), sub=label+(teamLine()?' · '+teamLine():'');
      var weeks=[], all=[], rawAll=[];
      for(var i=0;i<grid.length;i+=7){
        var n=Math.round((new Date(grid[i].getFullYear(),grid[i].getMonth(),grid[i].getDate())-dateOf(0))/86400000), r=Math.floor(n/7);
        var days=gatherWeek(r,mm); if(!days.length)continue;
        var raw=rawDays(r,mm); weeks.push({days:days,st:stats(days),tp:topics(raw),from:days[0],to:days[days.length-1]}); all=all.concat(days); rawAll=rawAll.concat(raw);
      }
      var st=stats(all), rec=(st.w+st.d+st.l)?st.w+'승 '+st.d+'무 '+st.l+'패':'';
      var cols=weeks.map(function(w,i){ return {v:w.st.load,per:w.st.load/Math.max(1,w.days.length),q:!w.st.load&&w.st.ses>0,t:(i+1)+'주',s:w.from.date+'~'+w.to.date}; });
      var load='<div class="pmr-box grow"><h4>주별 부하 <small>RPE × 분 · 색은 하루 평균</small></h4>'+bars(cols)+'<div class="pmr-leg">RPE나 시간이 빈 세션은 세지 않습니다</div></div>';
      var mt='<div class="pmr-box"><h4>이 달 경기</h4>'+matchLines(all)+'</div>', av=v.avail==='on'?availBox(avail()):'';
      var p1='<div class="ponepage pmr">'+hd(NAME.month,sub)
        +tiles([['훈련',st.ses+'회'],['훈련 시간',st.min?num(st.min)+'분':'–'],['평균 RPE',st.avg==null?'–':String(st.avg)],['경기',String(st.match),rec],['휴식',st.off+'일'],['월 부하',st.load?num(st.load):'–']])
        +'<div class="pmr-two"><div class="pmr-colw">'+load+'</div><div class="pmr-colw">'+mt+av+'</div></div></div>';
      var trs=weeks.map(function(w,i){
        var ms=w.days.filter(function(d){return d.match;}).map(function(d){return d.d+' '+(d.match.opp?'vs '+d.match.opp:'상대 미정')+(d.match.score?' '+d.match.score:'');}).join(', ');
        return '<tr><td><b>'+(i+1)+'주</b><small>'+esc(w.from.date+' ~ '+w.to.date)+'</small></td><td>'+w.st.ses+'회</td><td>'+(w.st.min?num(w.st.min)+'분':'–')+'</td><td>'+(w.st.load?num(w.st.load):'–')+'</td><td>'+(w.st.avg==null?'–':w.st.avg)+'</td>'
          +'<td>'+(esc(w.tp.slice(0,4).map(function(t){return t.n+' '+t.v;}).join(' · '))||'–')+'</td><td>'+(esc(ms)||'–')+'</td><td>'+w.st.off+'일</td></tr>';
      }).join('');
      var p3='<div class="ponepage pmr">'+hd('주별 요약',label)+'<div class="pmr-two" style="grid-template-columns:2.6fr 1fr;align-items:start"><table class="pmr-tbl"><thead><tr><th style="width:92px">주</th><th style="width:54px">훈련</th><th style="width:66px">시간</th><th style="width:62px">부하</th><th style="width:66px">평균 RPE</th><th>주제 (세션 수)</th><th>경기</th><th style="width:44px">휴식</th></tr></thead><tbody>'+trs+'</tbody>'
        +'<tfoot><tr><td>합계</td><td>'+st.ses+'회</td><td>'+(st.min?num(st.min)+'분':'–')+'</td><td>'+(st.load?num(st.load):'–')+'</td><td>'+(st.avg==null?'–':st.avg)+'</td><td></td><td>'+st.match+'경기</td><td>'+st.off+'일</td></tr></tfoot></table>'
        +topicBox(topics(rawAll),'이 달 주제 배분')+'</div></div>';
      return {cls:'pl-month poster pl-meet',html:[p1,cal,p3,v.avail==='on'?availPage(availRows(all),'날짜별 가용인원',label):'',memoPage('회의 메모',label,checks(all))].join(''),fname:'process_월간_회의자료'};
    }
    function yearDoc(kind){
      var mode=kind==='yearPlan'?'plan':'review', label=[String(yearAnchor),teamLine()].filter(Boolean).join(' · ');
      return {cls:'pl-year pl-meet',html:yearDocHTML(mode)+memoPage('회의 메모',label,null),fname:'process_연간_'+(mode==='plan'?'계획':'돌아보기')+'_회의자료'};
    }
    function build(kind,v){
      var k=KINDS[kind], d=k==='week'?weekDoc(v):(k==='month'?monthDoc(v):yearDoc(kind));
      var allCss=Array.prototype.map.call(doc.querySelectorAll('style'),function(s){return s.textContent;}).join('\n');
      var pageCss='@page{size:A4 landscape;margin:0}html{margin:0;background:var(--surface)}body{margin:0!important;padding:0!important;background:var(--surface)}'
        +'#printDoc{display:block!important;position:static;width:1047px;margin:0 auto}';
      /* 달력 장의 블록 배율(--pm)을 실제 높이로 — __buildPrintDoc 의 fitJs 와 같은 이분 탐색, 그래도 넘치면 그 장만 줄인다 */
      var fit=d.fit?"window.addEventListener('load',function(){try{var g=document.querySelector('.pwb'),p=g&&g.closest('.ponepage');if(!p)return;var avail=p.clientHeight;var need=function(v){g.style.setProperty('--pm',v.toFixed(2)+'px');p.style.height='auto';var n=p.scrollHeight;p.style.height='';return n;};var lo=0.4,hi=3;if(need(hi)<=avail+1)return;var n0=need(lo);if(n0>avail+1){g.style.zoom=String(Math.max(0.5,avail/n0-0.01));return;}for(var i=0;i<9;i++){var m=(lo+hi)/2;if(need(m)<=avail+1)lo=m;else hi=m;}need(lo);}catch(e){window.__meetFitErr=e;}});":'';
      return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>'+d.fname+'</title><link rel="stylesheet" href="/vendor/fonts.css?v=2.552b">'
        +'<style>'+allCss+'</style><style>'+pageCss+CSS+'</style></head><body><div id="printDoc" class="'+d.cls+'">'+d.html+'</div>'+(fit?'<script>'+fit+'<\/script>':'')+'</body></html>';
    }

    /* PSPdfExport.open 의 cfg 를 덧댄다 — 달력 모양은 원래 rebuild, «회의 자료»만 여기서 */
    var realOpen=win.PSPdfExport.open, pending=null;
    function augment(c,kind){
      var k=KINDS[kind], base={title:c.title,fname:c.fname,rebuild:c.rebuild,options:(c.options||[]).slice()};
      var AV={key:'avail',label:'가용인원',choices:[['off','빼기'],['on','넣기']]};
      var style=null; base.options.forEach(function(o){ if(o.key==='style')style=o; });
      var calChoices=style?style.choices.slice():[['cal','기본']];
      function lay(meet){
        c.options=[{key:'style',label:'모양',choices:calChoices.concat([['meet','회의 자료']])}].concat(meet?[AV]:[]);
        c.title=meet?NAME[k]+' — PDF':base.title; c.fname=meet?'':base.fname;
      }
      if(!style)c.values.style='cal';
      c.values.avail=availOn()?'on':'off';
      lay(false);
      var was=false;
      c.rebuild=function(v){
        var meet=v.style==='meet', html='';
        if(meet){ try{ win.localStorage.setItem(KEY,v.avail==='on'?'1':'0'); }catch(e){ note(e); } html=build(kind,v); var m=/<title>([^<]*)<\/title>/.exec(html); lay(true); c.fname=(m&&m[1])||'process_회의자료'; }
        else { html=style?base.rebuild(v):__buildPrintDoc(kind); lay(false); }
        if(meet!==was){ was=meet; c.html=html; realOpen(c); return ''; }   /* 칸 구성이 바뀐다 — 창을 다시 그린다 */
        return html;
      };
    }
    win.PSPdfExport.open=function(c){ var k=pending; pending=null; if(k&&c&&KINDS[k]){ try{ augment(c,k); }catch(e){ note(e); } } return realOpen(c); };
    var orig=win.exportPDF;
    win.exportPDF=function(kind){ pending=KINDS[kind]?kind:null; try{ return orig.apply(this,arguments); }finally{ pending=null; } };
    api.build=build;
  }

  var api={stats:stats,sesLoad:sesLoad,dayLoad:dayLoad,checks:checks,paginate:paginate,rowH:rowH,memoPage:memoPage,sessionPages:sessionPages,availBox:availBox,availDays:availDays,availPage:availPage,dayKind:dayKind,bars:bars,CSS:CSS,KEY:KEY,diag:diag,mount:mount};
  return api;
});
