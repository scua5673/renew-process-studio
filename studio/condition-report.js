/* 3.415 — 팀 IDP «오늘 한 장» › 컨디션 리포트(사용자 12/7 GPS 리포트 두 장을 보이며 «이런식으로 뽑아낼 수 있으면» → 목업 → «추천대로 만들자»).
   ⓐ 새 저장 칸 없음 — 선수가 IDP 에 직접 체크한 값(log[날짜]{t,solo,sleepq,body,rpe,pain,memo}) · 키와 몸무게(growth) · 목표(bodyGoal)를 읽기만 한다.
   ⓑ 두 장: 선수 개인 입력 표 + 일별 요약(평균 · 분포 · 포지션별 · 살펴볼 선수 — 적힌 사실만, 점수를 매기지 않는다).
   ⓒ 내보내기는 «인쇄» · «이미지로 저장» — 부상 리포트(injury-report.js)와 같은 방법: A4 세로(2480×3508)를 캔버스에 직접 그린다.
   ⓓ 컨디션 · 아픈 곳은 코칭스태프 자료다 — 공유 링크를 만들지 않는다.
   셈(row · model · pages)은 DOM 없이 돈다(node 시험). */
(function(root,factory){var api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.PSCondReport=api;})(typeof window==='undefined'?null:window,function(root){
  'use strict';
  var BODYMOD=(typeof module==='object'&&module.exports&&typeof require==='function')?require('./idp-body.js'):null;
  function B(){return BODYMOD||(root&&root.PSIdpBody)||null;}
  var SLEEP=['','6시간↓','6~7시간','7~8시간','8~9시간','9시간↑'],SLEEP_H=[0,5.5,6.5,7.5,8.5,9.5];
  var BODY=['','최악','안 좋음','괜찮음','좋음','최고'];
  var ATT={team:'훈련',match:'경기',solo:'개인운동',rehab:'재활',rest:'휴식',injury:'부상'};
  var FAMS=['GK','센터백','풀백','미드필더','윙','공격수'];
  var RPE_B=[['1~4',1,4],['5~6',5,6],['7~8',7,8],['9~10',9,10]];
  var WD=['일','월','화','수','목','금','토'];
  /* 낱말을 변수로 이어 붙인다 — 글자에 바로 붙이면 영어 사전이 «{}시간» 같은 넓은 틀로 읽어 다른 화면의 글까지 잡는다 */
  var HR='시간',GOAL='목표',SORTW='정렬';
  function fam(n){
    var s=String(n||'').trim(),u=s.toUpperCase();if(!s)return '미지정';
    if(/GK|골키퍼|키퍼/.test(u))return 'GK';
    if(/CB|센터백|스토퍼|스위퍼/.test(u))return '센터백';
    if(/LB|RB|WB|풀백|윙백|사이드백/.test(u))return '풀백';
    if(/DM|CM|AM|MF|^[LR]M$|미드|볼란치/.test(u))return '미드필더';
    if(/LW|RW|WF|윙|날개/.test(u))return '윙';
    if(/ST|CF|FW|SS|스트라이커|포워드|공격/.test(u))return '공격수';
    return s;
  }
  function lv(v,max){var n=+v;return (isFinite(n)&&n>=1&&n<=max)?Math.round(n):0;}
  /* 한 선수의 그날 줄. p={id,name,num,status} · pos=포지션 이름 · doc=그 선수 IDP 문서(없으면 null — 계정 연결 전) */
  function row(p,pos,doc,day){
    var lg=(doc&&doc.log&&doc.log[day])||{},b=B(),l=b&&doc?b.latest(doc,day):{h:null,w:null,on:''},g=b&&doc?b.goal(doc):{h:null,w:null};
    var att=ATT[lg.t]?lg.t:(lg.solo?'solo':'');
    if(!att&&p&&(p.status==='injury'||p.status==='rehab'))att=p.status;
    var pain=Array.isArray(lg.pain)?lg.pain.filter(function(x){return typeof x==='string'&&x.trim();}).map(function(x){return x.trim().slice(0,12);}).slice(0,4):[];
    var memo=String(lg.memo||'').replace(/\s+/g,' ').trim();
    var r={id:String((p&&p.id)||''),name:String((p&&p.name)||'이름 없음'),num:String((p&&p.num)||''),pos:String(pos||''),fam:fam(pos),linked:!!doc,
      att:att,sleepq:lv(lg.sleepq,5),body:lv(lg.body,5),rpe:lv(lg.rpe,10),pain:pain,memo:memo,h:l.h,w:l.w,on:l.on||'',gh:g.h,gw:g.w};
    r.wrote=!!(r.sleepq||r.body||r.rpe||memo||pain.length);
    return r;
  }
  function avg(a){return a.length?a.reduce(function(x,y){return x+y;},0)/a.length:null;}
  function f1(v){return v==null?'—':(Math.round(v*10)/10).toFixed(1);}
  function stat(L){
    return {n:L.length,wrote:L.filter(function(r){return r.wrote;}).length,
      sleep:avg(L.filter(function(r){return r.sleepq;}).map(function(r){return SLEEP_H[r.sleepq];})),
      body:avg(L.filter(function(r){return r.body;}).map(function(r){return r.body;})),
      rpe:avg(L.filter(function(r){return r.rpe;}).map(function(r){return r.rpe;})),
      pain:L.filter(function(r){return r.pain.length;}).length,
      h:avg(L.filter(function(r){return r.h!=null;}).map(function(r){return r.h;})),
      w:avg(L.filter(function(r){return r.w!=null;}).map(function(r){return r.w;}))};
  }
  function who(r){return (r.num?r.num+' ':'')+r.name;}
  function model(rows){
    rows=rows||[];
    var t=stat(rows),fams=[],seen={};
    FAMS.forEach(function(k){seen[k]=1;var L=rows.filter(function(r){return r.fam===k;});if(L.length)fams.push({name:k,s:stat(L)});});
    rows.forEach(function(r){if(seen[r.fam])return;seen[r.fam]=1;if(r.fam==='미지정')return;fams.push({name:r.fam,s:stat(rows.filter(function(x){return x.fam===r.fam;}))});});
    var un=rows.filter(function(r){return r.fam==='미지정';});if(un.length)fams.push({name:'미지정',s:stat(un)});
    var cnt=function(k,n){var a=[];for(var i=1;i<=n;i++)a.push(rows.filter(function(r){return r[k]===i;}).length);return a;};
    var mx=function(k){return rows.reduce(function(m,r){return Math.max(m,r[k]||0);},0);};
    return {rows:rows,total:t,fams:fams,
      dist:{sleep:cnt('sleepq',5),body:cnt('body',5),rpe:RPE_B.map(function(b){return rows.filter(function(r){return r.rpe>=b[1]&&r.rpe<=b[2];}).length;})},
      max:{sleepq:mx('sleepq'),body:mx('body'),rpe:mx('rpe')},
      unlinked:rows.filter(function(r){return !r.linked;}).length,
      watch:[
        ['수면 7시간 미만',rows.filter(function(r){return r.sleepq&&r.sleepq<=2;}).map(function(r){return who(r)+' · '+SLEEP[r.sleepq];})],
        ['컨디션 «안 좋음» 이하',rows.filter(function(r){return r.body&&r.body<=2;}).map(function(r){return who(r)+' · '+BODY[r.body];})],
        ['아픈 곳을 표시함',rows.filter(function(r){return r.pain.length;}).map(function(r){return who(r)+' · '+r.pain.join(' · ');})],
        ['느낀 강도 9 이상',rows.filter(function(r){return r.rpe>=9;}).map(function(r){return who(r)+' · '+r.rpe;})],
        ['아직 체크 전',rows.filter(function(r){return r.linked&&!r.wrote;}).map(who)],
        ['부상 · 재활',rows.filter(function(r){return r.att==='injury'||r.att==='rehab';}).map(function(r){return who(r)+' · '+ATT[r.att];})]
      ]};
  }
  var SORT={name:function(r){return r.name;},att:function(r){return r.att?ATT[r.att]:null;},sleep:function(r){return r.sleepq||null;},body:function(r){return r.body||null;},rpe:function(r){return r.rpe||null;},
    pain:function(r){return r.pain.length||null;},h:function(r){return r.h;},w:function(r){return r.w;}};
  /* 정렬 — 빈 값은 늘 아래. 이름 · 참여는 가나다, 숫자는 큰 값부터(dir -1 이면 거꾸로) */
  function sorted(rows,key,dir){
    var f=SORT[key];if(!f)key='',f=null;dir=dir<0?-1:1;
    return rows.slice().sort(function(a,b){
      if(!f){if(a.wrote!==b.wrote)return a.wrote?-1:1;return String(a.num).localeCompare(String(b.num),undefined,{numeric:true})||a.name.localeCompare(b.name);}
      var x=f(a),y=f(b);if(x==null&&y==null)return a.name.localeCompare(b.name);if(x==null)return 1;if(y==null)return -1;
      var c=(typeof x==='string')?x.localeCompare(y):(y-x);return (c*dir)||a.name.localeCompare(b.name);
    });
  }
  function dayText(day){var d=new Date(day+'T12:00:00');if(isNaN(d))return String(day||'');return d.getFullYear()+'. '+(d.getMonth()+1)+'/'+d.getDate()+'('+WD[d.getDay()]+')';}
  function titleOf(team){return '컨디션 리포트'+(team?' · '+team:'');}
  function rpeTone(n){return !n?'':(n>=9?'r3':n>=7?'r2':'r1');}

  /* ── 종이(A4 세로 794×1123) ── */
  var W=794,H=1123,M=40,CW=W-M*2,BOTTOM=H-56,PX=[2480,3508];
  var INK='#0B1526',GRAY='#5F6B7C',FAINT='#8F98A8',LINE='#E6E9EF',SOFT='#F5F7FB',BLUE='#0C6AA6',RED='#B3261E',AMB='#8A5A00';
  var TINT={r1:'#FFF6CF',r2:'#FDE68A',r3:'#FBD34D'};
  var COLS=[['선수',0,146],['참여',146,50,'c'],['수면',196,66,'c'],['컨디션',262,78,'c'],['강도',340,42,'c'],['아픈 곳',382,72,'c'],['키',454,64,'c'],['체중',518,64,'c'],['한 줄 메모',590,CW-590]];
  function fitText(s,size,weight,maxW,measure){s=String(s==null?'':s);if(measure(s,size,weight)<=maxW)return s;while(s&&measure(s+'…',size,weight)>maxW)s=s.slice(0,-1);return s?s+'…':'';}
  function pages(m,meta,measure){
    meta=meta||{};var out=[],pg=null,y=0,ROW=30;
    var T=function(s,x,yy,size,weight,color,align){pg.ops.push({t:'text',s:String(s==null?'':s),x:x,y:yy,size:size,weight:weight||500,color:color||INK,align:align||'left'});};
    var R=function(x,yy,w,h,r,fill){pg.ops.push({t:'rect',x:x,y:yy,w:w,h:h,r:r||0,fill:fill});};
    var fit=function(s,size,weight,maxW){return fitText(s,size,weight,maxW,measure);};
    var head=function(tag,pill){
      pg={ops:[]};out.push(pg);y=M;
      var tw=measure(tag,15,800)+28;R(M,y,tw,34,9,'#D6EBFB');T(tag,M+14,y+22,15,800,'#0C5A8F');
      var pw=measure(pill,12,800)+24;R(W-M-pw,y+2,pw,30,9,INK);T(pill,W-M-pw/2,y+22,12,800,'#FFFFFF','center');
      y+=52;T(fit(dayText(meta.day)+(meta.sub?' · '+meta.sub:'')+' · 선수가 IDP 에 직접 체크한 값',12,600,CW),M,y,12,600,FAINT);y+=10;R(M,y,CW,1,0,LINE);y+=12;
    };
    var cx=function(c){return c[3]==='c'?M+c[1]+c[2]/2:M+c[1]+8;};
    var thead=function(){R(M,y,CW,30,8,INK);COLS.forEach(function(c){T(c[0],cx(c),y+19,11.5,800,'#FFFFFF',c[3]==='c'?'center':'left');});y+=30;};
    var tag=titleOf(meta.team).replace('컨디션 리포트','컨디션 기록');
    head(tag,'선수 개인 입력');thead();
    m.rows.forEach(function(r,i){
      if(y+ROW>BOTTOM-ROW){head(tag,'선수 개인 입력');thead();}
      if(i%2)R(M,y,CW,ROW,0,SOFT);
      var tone=rpeTone(r.rpe);if(tone)R(M+COLS[4][1],y,COLS[4][2],ROW,0,TINT[tone]);
      var nm=fit(who(r),12.5,800,COLS[0][2]-14-(r.pos?measure(r.pos,10,500)+6:0));
      T(nm,M+8,y+19,12.5,800);if(r.pos)T(r.pos,M+8+measure(nm,12.5,800)+5,y+19,10,500,FAINT);
      T(r.att?ATT[r.att]:'—',cx(COLS[1]),y+19,11,700,r.att==='injury'?RED:r.att==='rehab'?AMB:r.att?GRAY:'#B3BAC6','center');
      var no=!r.wrote;
      T(r.sleepq?SLEEP[r.sleepq]:'—',cx(COLS[2]),y+19,11.5,(r.sleepq&&r.sleepq===m.max.sleepq)?800:500,r.sleepq?(r.sleepq===m.max.sleepq?BLUE:INK):'#B3BAC6','center');
      T(r.body?r.body+' · '+BODY[r.body]:'—',cx(COLS[3]),y+19,11.5,(r.body&&r.body===m.max.body)?800:500,r.body?(r.body===m.max.body?BLUE:INK):'#B3BAC6','center');
      T(r.rpe||'—',cx(COLS[4]),y+19,12.5,800,r.rpe?INK:'#B3BAC6','center');
      if(r.pain.length)T(fit(r.pain.join(' · '),11,700,COLS[5][2]-6),cx(COLS[5]),y+19,11,700,RED,'center');
      [[6,r.h,r.gh],[7,r.w,r.gw]].forEach(function(a){var c=COLS[a[0]];
        if(a[1]==null){T('—',cx(c),y+19,11.5,500,'#B3BAC6','center');return;}
        if(a[2]==null){T(a[1].toFixed(1),cx(c),y+19,11.5,500,INK,'center');return;}
        T(a[1].toFixed(1),cx(c),y+14,11.5,600,INK,'center');T(GOAL+' '+a[2].toFixed(1),cx(c),y+25,8.5,600,FAINT,'center');});
      T(no&&r.linked?'아직 체크 전':(!r.linked?'계정 연결 전':fit(r.memo,10.5,500,COLS[8][2]-12)),cx(COLS[8]),y+19,10.5,500,(no||!r.linked)?'#B3BAC6':GRAY);
      y+=ROW;R(M,y-1,CW,1,0,LINE);
    });
    var t=m.total;R(M,y,CW,2,0,INK);y+=2;
    T('팀 평균',M+8,y+21,13,800);T(t.wrote+' / '+t.n+'명',cx(COLS[1]),y+21,11,800,INK,'center');
    T(t.sleep==null?'—':f1(t.sleep)+HR,cx(COLS[2]),y+21,12.5,800,INK,'center');T(f1(t.body),cx(COLS[3]),y+21,12.5,800,INK,'center');T(f1(t.rpe),cx(COLS[4]),y+21,12.5,800,INK,'center');
    T(t.pain+'명',cx(COLS[5]),y+21,12.5,800,INK,'center');T(f1(t.h),cx(COLS[6]),y+21,12.5,800,INK,'center');T(f1(t.w),cx(COLS[7]),y+21,12.5,800,INK,'center');y+=34;
    /* 둘째 장 — 일별 요약 */
    head(titleOf(meta.team).replace('컨디션 리포트','컨디션 일별 리포트'),'입력 '+t.wrote+' / '+t.n+'명');
    R(M,y,CW,58,14,INK);
    [['평균 수면',t.sleep==null?'—':f1(t.sleep)+HR,'#6EC1FF'],['컨디션',f1(t.body),'#FFD24A'],['느낀 강도(RPE)',f1(t.rpe),'#63E0A4'],['아픈 곳 표시',t.pain+'명','#FF9DB0']].forEach(function(a,i){
      var x=M+CW/4*i+CW/8,lw=measure(a[0]+' ',14,800),vw=measure(a[1],14,800),x0=x-(lw+vw)/2;T(a[0],x0,y+35,14,800,'#FFFFFF');T(a[1],x0+lw,y+35,14,800,a[2]);});
    y+=74;
    var cw3=(CW-24)/3,ch=190;
    [['수면','어젯밤 몇 시간 잤나',SLEEP.slice(1),m.dist.sleep,'#1E3A8A'],['컨디션','몸은 어때',BODY.slice(1),m.dist.body,'#0E7490'],['느낀 강도 (RPE)','오늘 얼마나 힘들었나',RPE_B.map(function(b){return b[0];}),m.dist.rpe,'#B45309']].forEach(function(c,i){
      var x=M+(cw3+12)*i;R(x,y,cw3,ch,12,SOFT);T(c[0],x+12,y+22,12.5,800);T(c[1],x+12,y+37,10,600,FAINT);
      var n=c[3].length,bw=(cw3-24-(n-1)*6)/n,mxv=Math.max.apply(null,c[3].concat([1])),base=y+ch-26,top=y+62;
      c[3].forEach(function(v,j){var bx=x+12+(bw+6)*j,bh=Math.max(v?4:1,(base-top)*v/mxv);R(bx,base-bh,bw,bh,v?4:0,v?c[4]:'#C9D1DE');
        T(v+'명',bx+bw/2,base-bh-5,10.5,800,v?c[4]:FAINT,'center');T(c[2][j],bx+bw/2,base+14,8.5,700,GRAY,'center');});
    });
    y+=ch+22;T('포지션별 요약',M,y,13.5,800);y+=10;
    var PC=[['포지션',0,96],['인원',96,60],['입력',156,60],['평균 수면',216,92],['컨디션',308,78],['느낀 강도',386,84],['아픈 곳',470,76],['평균 키',546,84],['평균 체중',630,CW-630]];
    R(M,y,CW,28,8,INK);PC.forEach(function(c){T(c[0],M+c[1]+c[2]/2,y+18,11,800,'#FFFFFF','center');});y+=28;
    var pline=function(name,s,bold){var wt=bold?800:500,v=[name,s.n+'명',s.wrote+'명',s.sleep==null?'—':f1(s.sleep)+HR,f1(s.body),f1(s.rpe),s.pain?s.pain+'명':'0',f1(s.h),f1(s.w)];
      if(s.rpe!=null)R(M+PC[5][1],y,PC[5][2],26,0,TINT.r2);
      v.forEach(function(x,i){T(fit(x,11.5,i?wt:800,PC[i][2]-6),M+PC[i][1]+PC[i][2]/2,y+17,11.5,i?wt:800,INK,'center');});y+=26;R(M,y-1,CW,1,0,LINE);};
    m.fams.forEach(function(f){pline(f.name,f.s,false);});R(M,y-1,CW,2,0,INK);pline('팀 평균',t,true);
    y+=22;T('살펴볼 선수',M,y,13.5,800);T('적힌 사실만',M+measure('살펴볼 선수',13.5,800)+8,y,10.5,600,FAINT);y+=10;
    var bw2=(CW-20)/3;
    for(var k=0;k<m.watch.length;k+=3){
      var grp=m.watch.slice(k,k+3),lines=Math.max.apply(null,grp.map(function(w){return Math.min(w[1].length,8)+(w[1].length>8?1:0)||1;})),bh2=30+lines*15;
      if(y+bh2>BOTTOM){bh2=Math.max(46,BOTTOM-y);}
      grp.forEach(function(w,i){var x=M+(bw2+10)*i;R(x,y,bw2,bh2,10,SOFT);T(w[0],x+10,y+18,10.5,800,GRAY);
        var L=w[1].slice(0,8);if(!L.length)T('없음',x+10,y+35,11,500,'#B3BAC6');
        L.forEach(function(s,j){T(fit(s,11,700,bw2-20),x+10,y+35+j*15,11,700);});
        if(w[1].length>8)T('외 '+(w[1].length-8)+'명',x+10,y+35+8*15,10.5,600,FAINT);});
      y+=bh2+10;
    }
    out.forEach(function(p,i){p.ops.push({t:'rect',x:M,y:H-44,w:CW,h:1,r:0,fill:LINE});
      p.ops.push({t:'text',s:'수면은 선수가 고른 구간의 가운데 값으로 평균을 냅니다. 체크하지 않은 선수는 평균에서 제외. 좋고 나쁨을 가르는 점수가 아닙니다.',x:M,y:H-26,size:9.5,weight:500,color:FAINT,align:'left'});
      p.ops.push({t:'text',s:(i+1)+' / '+out.length,x:W-M,y:H-26,size:10.5,weight:700,color:FAINT,align:'right'});});
    return out;
  }
  var FONT='"Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
  function font(size,weight){return (weight||500)+' '+size+'px '+FONT;}
  function rr(ctx,x,y,w,h,r){r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.arcTo(x+w,y,x+w,y+r,r);ctx.lineTo(x+w,y+h-r);ctx.arcTo(x+w,y+h,x+w-r,y+h,r);ctx.lineTo(x+r,y+h);ctx.arcTo(x,y+h,x,y+h-r,r);ctx.lineTo(x,y+r);ctx.arcTo(x,y,x+r,y,r);ctx.closePath();}
  function paint(ctx,page){
    ctx.save();ctx.setTransform(PX[0]/W,0,0,PX[1]/H,0,0);ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,W,H);ctx.textBaseline='alphabetic';
    page.ops.forEach(function(o){
      if(o.t==='rect'){if(o.r)rr(ctx,o.x,o.y,o.w,o.h,o.r);else{ctx.beginPath();ctx.rect(o.x,o.y,o.w,o.h);}ctx.fillStyle=o.fill;ctx.fill();}
      else{ctx.font=font(o.size,o.weight);ctx.fillStyle=o.color;ctx.textAlign=o.align;ctx.fillText(o.s,o.x,o.y);}
    });
    ctx.restore();
  }
  function measurer(ctx){return function(s,size,weight){ctx.font=font(size,weight);return ctx.measureText(String(s)).width;};}

  /* ── 화면(팀 IDP 위 덮개) ── */
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  var CSS='#psCondRep{position:fixed;inset:0;z-index:9000;background:rgba(10,14,22,.55);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:20px 12px;box-sizing:border-box}'
    +'#psCondRep .cr-box{width:min(1120px,100%);background:#fff;color:#0b1526;border-radius:18px;padding:20px;box-sizing:border-box;font-variant-numeric:tabular-nums}'
    +'#psCondRep .cr-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap}'
    +'#psCondRep .cr-tag{background:#d6ebfb;color:#0c5a8f;font-weight:800;font-size:16px;padding:8px 14px;border-radius:10px}'
    +'#psCondRep .cr-sp{flex:1 1 auto}'
    +'#psCondRep .cr-btn{min-height:44px;padding:0 14px;border-radius:11px;border:1px solid #cfd6e2;background:#fff;color:#0b1526;font:inherit;font-size:13.5px;font-weight:800;cursor:pointer}'
    +'#psCondRep .cr-btn.p{background:#0b1526;color:#fff;border-color:#0b1526}'
    +'#psCondRep .cr-sub{color:#7d8798;font-size:13px;font-weight:600;margin:10px 0 12px;padding-bottom:10px;border-bottom:1px solid #e6e9ef}'
    +'#psCondRep .cr-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}'
    +'#psCondRep table{width:100%;border-collapse:collapse;font-size:13.5px;min-width:860px}'
    +'#psCondRep table.cr-pos{min-width:680px}'
    +'#psCondRep th{background:#0b1526;color:#fff;font-weight:800;font-size:12.5px;padding:0;white-space:nowrap}'
    +'#psCondRep th:first-child{border-radius:10px 0 0 0}#psCondRep th:last-child{border-radius:0 10px 0 0}'
    +'#psCondRep th button{all:unset;display:block;width:100%;box-sizing:border-box;padding:12px 6px;text-align:center;cursor:pointer;min-height:44px}'
    +'#psCondRep th span{display:block;padding:12px 6px}'
    +'#psCondRep th.l button,#psCondRep th.l span{text-align:left;padding-left:12px}'
    +'#psCondRep td{padding:8px 6px;text-align:center;border-bottom:1px solid #edf0f4}'
    +'#psCondRep tbody tr:nth-child(even) td{background:#f7f9fc}'
    +'#psCondRep td.n{text-align:left;font-weight:800;padding-left:12px;white-space:nowrap}#psCondRep td.n small{color:#8a94a5;font-weight:500;font-size:11.5px;margin-left:5px}'
    +'#psCondRep td.m{text-align:left;color:#4a5568;font-size:12.5px;min-width:140px}'
    +'#psCondRep .hi{color:#0c6aa6;font-weight:800}#psCondRep .no{color:#b3bac6}'
    +'#psCondRep td.r{font-weight:800}#psCondRep tbody tr td.r1{background:#fff6cf}#psCondRep tbody tr td.r2{background:#fde68a}#psCondRep tbody tr td.r3{background:#fbd34d}'
    +'#psCondRep tfoot td{border-top:2px solid #0b1526;font-weight:800;font-size:14px;background:#fff}'
    +'#psCondRep .cr-chip{display:inline-block;font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:99px;background:#eef1f6;color:#3b4658}'
    +'#psCondRep .cr-chip.injury{background:#fde3e1;color:#b3261e}#psCondRep .cr-chip.rehab{background:#fdeccc;color:#8a5a00}'
    +'#psCondRep .cr-pain{color:#b3261e;font-weight:700;font-size:12.5px}'
    +'#psCondRep small.g{display:block;color:#8a94a5;font-size:11px;font-weight:600}'
    +'#psCondRep h3{font-size:15px;margin:22px 0 10px}#psCondRep h3 small{font-size:12px;color:#8f98a8;font-weight:600;margin-left:6px}'
    +'#psCondRep .cr-band{background:#0b1526;color:#fff;border-radius:14px;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:14px 10px;font-size:15px;font-weight:800;text-align:center;margin-top:22px}'
    +'#psCondRep .cr-band b:nth-child(1){color:#6ec1ff}#psCondRep .cr-band div:nth-child(2) b{color:#ffd24a}#psCondRep .cr-band div:nth-child(3) b{color:#63e0a4}#psCondRep .cr-band div:nth-child(4) b{color:#ff9db0}#psCondRep .cr-band div:nth-child(1) b{color:#6ec1ff}'
    +'#psCondRep .cr-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:12px}'
    +'#psCondRep .cr-card{background:#f5f7fb;border-radius:14px;padding:14px;min-width:0}#psCondRep .cr-card h4{margin:0;font-size:13.5px}#psCondRep .cr-card p{margin:2px 0 10px;color:#7d8798;font-size:11.5px;font-weight:600}'
    +'#psCondRep .cr-bars{display:flex;align-items:flex-end;gap:6px;height:120px;border-bottom:2px solid #b9c3d6}'
    +'#psCondRep .cr-bar{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%}'
    +'#psCondRep .cr-bar i{display:block;width:100%;border-radius:6px 6px 0 0;min-height:1px}#psCondRep .cr-bar span{font-weight:800;font-size:12px;margin-bottom:3px}'
    +'#psCondRep .cr-lbl{display:flex;gap:6px;margin-top:5px}#psCondRep .cr-lbl span{flex:1 1 0;min-width:0;text-align:center;font-size:10.5px;font-weight:700;color:#3b4658}'
    +'#psCondRep .cr-watch{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}'
    +'#psCondRep .cr-w{border:1px solid #e3e7ee;border-radius:12px;padding:10px 12px;min-width:0}#psCondRep .cr-w b{display:block;font-size:12px;color:#7d8798;margin-bottom:4px}#psCondRep .cr-w span{display:block;font-weight:700;font-size:13px;line-height:1.55}#psCondRep .cr-w span.no{font-weight:500}'
    +'#psCondRep .cr-foot{color:#8f98a8;font-size:12px;margin-top:12px;line-height:1.5}'
    +'@media(max-width:700px){#psCondRep{padding:0}#psCondRep .cr-box{border-radius:0;padding:14px;min-height:100%}#psCondRep .cr-band{grid-template-columns:repeat(2,1fr);font-size:14px}#psCondRep .cr-grid,#psCondRep .cr-watch{grid-template-columns:1fr}#psCondRep .cr-tag{font-size:14px}}';
  var HEADS=[['name','선수','l'],['att','참여'],['sleep','수면'],['body','컨디션'],['rpe','느낀 강도'],['pain','아픈 곳'],['h','키 (cm)'],['w','체중 (kg)']];
  function hw(v,g){if(v==null)return '<span class="no">—</span>';return v.toFixed(1)+(g!=null?'<small class="g">'+GOAL+' '+g.toFixed(1)+'</small>':'');}
  function html(m,meta,sort){
    meta=meta||{};sort=sort||{key:'',dir:1};var t=m.total,rows=sorted(m.rows,sort.key,sort.dir);
    var bars=function(title,sub,labels,counts,col){var mx=Math.max.apply(null,counts.concat([1]));
      return '<div class="cr-card"><h4>'+title+'</h4><p>'+sub+'</p><div class="cr-bars">'+counts.map(function(c){return '<div class="cr-bar"><span style="color:'+col+'">'+c+'명</span><i style="height:'+Math.round(c/mx*78)+'%;background:'+(c?col:'#c9d1de')+'"></i></div>';}).join('')
        +'</div><div class="cr-lbl">'+labels.map(function(l){return '<span>'+l+'</span>';}).join('')+'</div></div>';};
    var pl=function(name,s){return '<tr><td class="n" style="text-align:center;padding-left:6px">'+esc(name)+'</td><td>'+s.n+'명</td><td>'+s.wrote+'명</td><td>'+(s.sleep==null?'<span class="no">—</span>':f1(s.sleep)+HR)+'</td><td>'+f1(s.body)+'</td><td class="r'+(s.rpe!=null?' r2':'')+'">'+f1(s.rpe)+'</td><td>'+(s.pain?s.pain+'명':'<span class="no">0</span>')+'</td><td>'+f1(s.h)+'</td><td>'+f1(s.w)+'</td></tr>';};
    return '<div class="cr-box" role="dialog" aria-modal="true" aria-label="컨디션 리포트">'
      +'<div class="cr-top"><span class="cr-tag">'+esc(titleOf(meta.team))+'</span><span class="cr-sp"></span>'
      +'<button type="button" class="cr-btn" data-cr="print">인쇄</button><button type="button" class="cr-btn p" data-cr="image">이미지로 저장</button><button type="button" class="cr-btn" data-cr="close" aria-label="닫기">닫기</button></div>'
      +'<div class="cr-sub">'+esc(dayText(meta.day))+' · 선수가 IDP 에 직접 체크한 값 · 입력 '+t.wrote+' / '+t.n+'명'+(m.unlinked?' · 계정 연결 전 '+m.unlinked+'명':'')+'</div>'
      +'<div class="cr-scroll"><table class="cr-raw"><thead><tr>'
      +HEADS.map(function(h){var on=sort.key===h[0];return '<th class="'+(h[2]||'')+'"><button type="button" data-cr-sort="'+h[0]+'" aria-label="'+h[1]+' '+SORTW+'">'+h[1]+(on?(sort.dir<0?' ▲':' ▼'):'')+'</button></th>';}).join('')
      +'<th class="l"><span>한 줄 메모</span></th></tr></thead><tbody>'
      +rows.map(function(r){var no=!r.wrote;
        return '<tr data-cr-row="'+esc(r.id)+'"><td class="n">'+esc(who(r))+(r.pos?'<small>'+esc(r.pos)+'</small>':'')+'</td>'
          +'<td>'+(r.att?'<span class="cr-chip '+r.att+'">'+ATT[r.att]+'</span>':'<span class="no">—</span>')+'</td>'
          +'<td class="'+(r.sleepq?(r.sleepq===m.max.sleepq?'hi':''):'no')+'">'+(r.sleepq?SLEEP[r.sleepq]:'—')+'</td>'
          +'<td class="'+(r.body?(r.body===m.max.body?'hi':''):'no')+'">'+(r.body?r.body+' · '+BODY[r.body]:'—')+'</td>'
          +'<td class="r '+(r.rpe?rpeTone(r.rpe):'no')+'">'+(r.rpe||'—')+'</td>'
          +'<td class="cr-pain">'+esc(r.pain.join(' · '))+'</td><td>'+hw(r.h,r.gh)+'</td><td>'+hw(r.w,r.gw)+'</td>'
          +'<td class="m">'+(!r.linked?'<span class="no">계정 연결 전</span>':no?'<span class="no">아직 체크 전</span>':esc(r.memo))+'</td></tr>';}).join('')
      +'</tbody><tfoot><tr><td class="n">팀 평균</td><td>'+t.wrote+' / '+t.n+'명</td><td>'+(t.sleep==null?'—':f1(t.sleep)+HR)+'</td><td>'+f1(t.body)+'</td><td>'+f1(t.rpe)+'</td><td>'+t.pain+'명</td><td>'+f1(t.h)+'</td><td>'+f1(t.w)+'</td><td></td></tr></tfoot></table></div>'
      +'<div class="cr-foot">머리글을 누르면 정렬됩니다. 파란 굵은 글씨 = 그날 팀에서 가장 높은 값. «—» = 아직 체크하지 않음(평균 제외). 키 · 체중은 선수가 마지막으로 적은 값입니다.</div>'
      +'<div class="cr-band"><div>평균 수면 <b>'+(t.sleep==null?'—':f1(t.sleep)+HR)+'</b></div><div>컨디션 <b>'+f1(t.body)+'</b></div><div>느낀 강도 <b>'+f1(t.rpe)+'</b></div><div>아픈 곳 표시 <b>'+t.pain+'명</b></div></div>'
      +'<div class="cr-grid">'+bars('수면','어젯밤 몇 시간 잤나',SLEEP.slice(1),m.dist.sleep,'#1e3a8a')+bars('컨디션','몸은 어때',BODY.slice(1),m.dist.body,'#0e7490')+bars('느낀 강도 (RPE)','오늘 얼마나 힘들었나',RPE_B.map(function(b){return b[0];}),m.dist.rpe,'#b45309')+'</div>'
      +'<h3>포지션별 요약</h3><div class="cr-scroll"><table class="cr-pos"><thead><tr>'+['포지션','인원','입력','평균 수면','컨디션','느낀 강도','아픈 곳','평균 키','평균 체중'].map(function(x){return '<th><span>'+x+'</span></th>';}).join('')+'</tr></thead><tbody>'
      +m.fams.map(function(f){return pl(f.name,f.s);}).join('')+'</tbody><tfoot>'+pl('팀 평균',t)+'</tfoot></table></div>'
      +'<h3>살펴볼 선수<small>적힌 사실만</small></h3><div class="cr-watch">'+m.watch.map(function(w){return '<div class="cr-w"><b>'+esc(w[0])+'</b>'+(w[1].length?w[1].map(function(s){return '<span>'+esc(s)+'</span>';}).join(''):'<span class="no">없음</span>')+'</div>';}).join('')+'</div>'
      +'<div class="cr-foot">수면은 선수가 고른 구간(6시간↓ · 6~7 · 7~8 · 8~9 · 9시간↑)의 가운데 값으로 평균을 냅니다. 좋고 나쁨을 가르는 점수가 아닙니다.</div></div>';
  }
  var diag=[];
  function note(e){diag.push(String((e&&e.message)||e));if(diag.length>20)diag.shift();if(typeof console!=='undefined'&&console.warn)console.warn('컨디션 리포트',e);}
  function canvases(doc,m,meta){
    var probe=doc.createElement('canvas').getContext('2d'),list=pages(m,meta,measurer(probe)).map(function(pg){var c=doc.createElement('canvas');c.width=PX[0];c.height=PX[1];paint(c.getContext('2d'),pg);return c;});
    return {name:(titleOf(meta.team)+' '+meta.day).replace(/[\\/:*?"<>|]/g,'_'),list:list};
  }
  function print(win,out){
    var doc=win.document,html0='<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>'+esc(out.name)+'</title><style>@page{size:A4 portrait;margin:0}html,body{margin:0;background:#fff}img{display:block;width:210mm;height:297mm;page-break-after:always;break-after:page}img:last-child{page-break-after:auto;break-after:auto}</style></head><body>'
      +out.list.map(function(c){return '<img alt="" src="'+c.toDataURL('image/png')+'">';}).join('')+'</body></html>';
    var old=doc.getElementById('crPrintFrame');if(old)old.remove();
    var f=doc.createElement('iframe');f.id='crPrintFrame';f.setAttribute('aria-hidden','true');f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    f.onload=function(){win.setTimeout(function(){try{f.contentWindow.focus();f.contentWindow.print();}catch(e){note(e);}},150);};
    f.srcdoc=html0;doc.body.appendChild(f);
  }
  function blob(c){return new Promise(function(res,rej){try{c.toBlob(function(b){if(b)res(b);else rej(new Error('png'));},'image/png');}catch(e){rej(e);}});}
  function download(win,b,name){var u=win.URL.createObjectURL(b),a=win.document.createElement('a');a.href=u;a.download=name;a.style.display='none';win.document.body.appendChild(a);a.click();win.setTimeout(function(){a.remove();win.URL.revokeObjectURL(u);},4000);}
  function saveImages(win,out){
    var names=out.list.map(function(_,i){return out.name+(out.list.length>1?' '+(i+1):'')+'.png';}),nav=win.navigator;
    return Promise.all(out.list.map(blob)).then(function(bs){
      var all=function(){bs.forEach(function(b,i){download(win,b,names[i]);});return 'file';};
      var touch=!!(win.matchMedia&&win.matchMedia('(pointer:coarse)').matches);
      if(touch&&nav.share&&win.File){
        var files=bs.map(function(b,i){return new win.File([b],names[i],{type:'image/png'});});
        if(!nav.canShare||nav.canShare({files:files}))return nav.share({files:files}).then(function(){return 'share';},function(err){if(err&&err.name==='AbortError')return 'cancel';return all();});
      }
      return all();
    });
  }
  /* o={rows:[{p,pos,d}], day, team, toast(msg)} — 팀 IDP 가 부른다 */
  function open(win,o){
    var doc=win.document,m=model((o.rows||[]).map(function(x){return row(x.p,x.pos,x.d,o.day);})),meta={day:o.day,team:o.team||''},sort={key:'',dir:1};
    if(!doc.getElementById('ps-cr-css')){var st=doc.createElement('style');st.id='ps-cr-css';st.textContent=CSS;doc.head.appendChild(st);}
    var old=doc.getElementById('psCondRep');if(old)old.remove();
    var ov=doc.createElement('div');ov.id='psCondRep';doc.body.appendChild(ov);
    var say=function(s){if(o.toast)o.toast(s);};
    var draw=function(){var sc=ov.scrollTop;ov.innerHTML=html(m,meta,sort);ov.scrollTop=sc;};
    var close=function(){doc.removeEventListener('keydown',key,true);ov.remove();};
    var key=function(e){if(e.key==='Escape'){e.stopPropagation();close();}};
    doc.addEventListener('keydown',key,true);
    ov.addEventListener('click',function(e){
      if(e.target===ov){close();return;}
      var s=e.target.closest('[data-cr-sort]');
      if(s){var k=s.getAttribute('data-cr-sort');if(sort.key===k)sort.dir=-sort.dir;else{sort.key=k;sort.dir=1;}draw();return;}
      var b=e.target.closest('[data-cr]');if(!b)return;var a=b.getAttribute('data-cr');
      if(a==='close'){close();return;}
      var out;try{out=canvases(doc,m,meta);}catch(err){note(err);say('리포트 그림을 만들지 못했습니다');return;}
      if(a==='print'){print(win,out);return;}
      saveImages(win,out).then(function(how){if(how==='file')say('A4 이미지 '+out.list.length+'장을 저장했습니다');},function(err){note(err);say('이미지를 저장하지 못했습니다');});
    });
    draw();
    return {model:m,close:close,el:ov};
  }
  return {W:W,H:H,PX:PX,SLEEP:SLEEP,SLEEP_H:SLEEP_H,BODY:BODY,ATT:ATT,fam:fam,row:row,model:model,sorted:sorted,pages:pages,paint:paint,measurer:measurer,html:html,open:open,canvases:canvases,titleOf:titleOf,dayText:dayText,diag:diag};
});
