/* 3.386 — 부상 부위 사람 그림 + 세부 자리(사용자 11/30 «개인 들어갔을 때 사람 그림 나오고 부위 눌러서 정확히 어디 부위인지 더 정밀하게» → 목업 A안).
   ⓐ 그림은 하나: 부상 기록 창(scout.html stInjurySheet)과 가용인원 › 부상 리포트(injury-report.js)가 같은 모양 · 같은 자리 사전을 쓴다.
   ⓑ 부위 19개(scout.html INJ_PARTS)는 그대로. 부위마다 «자리» 2~6개(모두 68)를 더한다 — 위치 말(안쪽 · 바깥쪽 · 위 · 아래)만, 진단 이름은 메모에.
      저장은 부상 기록의 칸 하나(z · 자리 말 그대로). 자리를 안 골라도 기록된다 — 옛 기록(z 없음)은 부위 전체를 칠한다.
   ⓒ 앞 모형은 마주 보는 사람(화면 왼쪽 = 선수의 오른쪽), 뒤 모형은 화면 왼쪽 = 선수의 왼쪽. 한 쌍 부위는 화면 왼쪽 것만 적고 x=100 기준으로 비춘다.
      자리 상자는 부위 상자 안의 비율 [u0,v0,u1,v1] — u 는 바깥(0) → 몸 가운데(1)라 왼쪽 · 오른쪽 다리가 같은 말(안쪽 · 바깥쪽)을 쓴다. 가운데 부위는 화면 왼쪽(0) → 오른쪽(1).
   ⓓ 확대 그림은 같은 모양을 키운 것(부위마다 따로 그리지 않는다) — 자리 상자를 부위 모양으로 오려 그린다.
   순수 셈 + 글자(SVG) · 캔버스(A4) 그리기. DOM 없이 node 시험에서 돈다. */
(function(root,factory){var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.PSInjuryBody=api;})(typeof window==='undefined'?null:window,function(){
  'use strict';
  var W=200,H=460,ZW=300,MIR='matrix(-1 0 0 1 200 0)',SIDE={L:'왼쪽',R:'오른쪽',B:'양쪽'},uid=0;
  function P(d,box){return {t:'p',d:d,box:box};}
  function E(cx,cy,rx,ry){return {t:'e',cx:cx,cy:cy,rx:rx,ry:ry,box:[cx-rx,cy-ry,cx+rx,cy+ry]};}
  var NECK=P('M89,48 L111,48 L113,74 L87,74 Z',[87,48,113,74]),
    ARM=P('M45,114 C41,136 38,162 37,190 C35,214 32,238 31,262 L43,262 C45,238 49,214 51,190 C54,164 57,138 59,114 Z',[31,114,59,262]),
    SHO=P('M66,79 C54,78 44,85 42,98 C41,106 42,113 45,119 L59,117 C59,105 61,92 66,79 Z',[41,79,66,119]),
    HAND=E(37,277,7.5,13),KNEE=E(82,330,12.5,13.5);
  /* [부위, 한 쌍(1) · 가운데(0), 모양] — 적은 차례 = 겹침 차례(뒤에 적은 것이 위) */
  var FIG={
    front:[['목',0,NECK],
      ['머리',0,P('M79.3,28 A21,25 0 0 1 120.7,28 Z',[79,7,121,28])],
      ['얼굴',0,P('M79.3,28 A21,25 0 1 0 120.7,28 Z',[79,28,121,57])],
      ['가슴',0,P('M87,72 L113,72 C122,76 130,78 136,80 C140,84 141,94 140,106 L138,136 C136,152 132,164 132,176 C132,186 135,196 138,204 L62,204 C65,196 68,186 68,176 C68,164 64,152 62,136 L60,106 C59,94 60,84 64,80 C70,78 78,76 87,72 Z',[59,72,141,204])],
      ['팔',1,ARM],['어깨',1,SHO],['손',1,HAND],
      ['허벅지 앞',1,P('M62,204 L66,204 L78,230 C83,236 90,239 98,240 L97,262 C96,285 95,300 94,318 L70,318 C65,296 60,268 59,240 C58,224 59,212 62,204 Z',[58,204,98,318])],
      ['정강이',1,P('M71,342 C68,362 69,392 74,416 L88,416 C92,392 95,362 93,342 Z',[69,342,95,416])],
      ['발',1,P('M72,428 L90,428 C93,436 94,444 90,450 C86,454 76,454 72,450 C68,445 69,436 72,428 Z',[68,428,94,454])],
      ['무릎',1,KNEE],['발목',1,E(81,423,8,7.5)],
      ['사타구니',0,P('M66,204 L134,204 L122,230 C114,242 86,242 78,230 Z',[66,204,134,239])]],
    back:[['목',0,NECK],['머리',0,E(100,32,21,25)],
      ['등',0,P('M87,72 L113,72 C122,76 130,78 136,80 C140,84 141,94 140,106 L138,136 C137,141 136,146 135,150 L65,150 C64,146 63,141 62,136 L60,106 C59,94 60,84 64,80 C70,78 78,76 87,72 Z',[59,72,141,150])],
      ['허리',0,P('M65,150 L135,150 C133,160 132,168 132,176 C132,186 135,194 138,200 L62,200 C65,194 68,186 68,176 C68,168 67,160 65,150 Z',[62,150,138,200])],
      ['팔',1,ARM],['어깨',1,SHO],['손',1,HAND],
      ['햄스트링',1,P('M64,240 C72,247 88,249 98,244 L97,262 C96,285 95,300 94,318 L70,318 C65,296 61,268 64,240 Z',[61,240,98,318])],
      ['엉덩이',1,P('M62,200 L99,200 L99,242 C88,248 72,246 64,238 C59,228 59,212 62,200 Z',[59,200,99,247])],
      ['종아리',1,P('M71,342 C64,358 65,384 74,412 L88,412 C95,384 97,358 93,342 Z',[65,342,97,412])],
      ['발',1,P('M73,428 L89,428 C92,436 92,445 86,450 C83,452 79,452 76,450 C70,445 70,436 73,428 Z',[70,428,92,452])],
      ['무릎',1,KNEE],['발목',1,E(81,421,8,8)]]};
  /* 자리 사전 — {k: 자리 말, f: 앞 그림의 상자들, b: 뒤 그림의 상자들}. 상자 [u0,v0,u1,v1(,쪽)] — 가운데 부위의 상자에 쪽(L·R)이 붙으면 그 상자를 누를 때 쪽이 정해진다 */
  function grid6(v){return [['위 안쪽',[.5,0,1,.34]],['위 바깥쪽',[0,0,.5,.34]],['가운데 안쪽',[.5,.34,1,.67]],['가운데 바깥쪽',[0,.34,.5,.67]],['아래 안쪽',[.5,.67,1,1]],['아래 바깥쪽',[0,.67,.5,1]]].map(function(x){var o={k:x[0]};o[v]=[x[1]];return o;});}
  var ZONES={
    '허벅지 앞':grid6('f'),
    '사타구니':[{k:'오른쪽',f:[[0,.25,.36,1,'R']]},{k:'왼쪽',f:[[.64,.25,1,1,'L']]},{k:'가운데 (치골)',f:[[.36,.25,.64,1]]},{k:'아랫배 쪽',f:[[0,0,1,.25]]}],
    '무릎':[{k:'무릎뼈 위',f:[[.26,0,.74,.3]]},{k:'무릎뼈',f:[[.26,.3,.74,.7]]},{k:'무릎뼈 아래',f:[[.26,.7,.74,1]]},{k:'안쪽',f:[[.74,0,1,1]],b:[[.78,0,1,1]]},{k:'바깥쪽',f:[[0,0,.26,1]],b:[[0,0,.22,1]]},{k:'오금 (뒤)',b:[[.22,0,.78,1]]}],
    '정강이':[{k:'앞 (뼈)',f:[[.3,0,.7,1]]},{k:'안쪽',f:[[.7,0,1,1]]},{k:'바깥쪽',f:[[0,0,.3,1]]}],
    '발목':[{k:'바깥쪽',f:[[0,0,.33,1]],b:[[0,0,.25,1]]},{k:'안쪽',f:[[.67,0,1,1]],b:[[.75,0,1,1]]},{k:'앞',f:[[.33,0,.67,1]]},{k:'아킬레스건 (뒤)',b:[[.25,0,.75,1]]}],
    '발':[{k:'발등',f:[[.25,0,1,.55]]},{k:'발가락',f:[[0,.55,1,1]]},{k:'바깥 날',f:[[0,0,.25,.55]]},{k:'발바닥',b:[[0,.6,1,1]]},{k:'뒤꿈치',b:[[0,0,1,.6]]}],
    '엉덩이':[{k:'위',b:[[.3,0,1,.5]]},{k:'아래 (앉는 뼈)',b:[[.3,.5,1,1]]},{k:'옆 (고관절)',b:[[0,0,.3,1]]}],
    '햄스트링':grid6('b'),
    '종아리':[{k:'위 안쪽',b:[[.5,0,1,.6]]},{k:'위 바깥쪽',b:[[0,0,.5,.6]]},{k:'아래 (아킬레스 쪽)',b:[[0,.6,1,1]]}],
    '가슴':[{k:'가슴',f:[[.2,0,.8,.62]]},{k:'갈비뼈',f:[[0,0,.2,.62,'R'],[.8,0,1,.62,'L']]},{k:'배',f:[[0,.62,1,1]]}],
    '등':[{k:'날개뼈',b:[[0,0,.38,1,'L'],[.62,0,1,1,'R']]},{k:'가운데 (척추)',b:[[.38,0,.62,1]]}],
    '허리':[{k:'가운데 (척추)',b:[[.36,0,.64,1]]},{k:'옆',b:[[0,0,.36,1,'L'],[.64,0,1,1,'R']]}],
    '목':[{k:'앞',f:[[0,0,1,1]]},{k:'뒤',b:[[0,0,1,1]]}],
    '어깨':[{k:'앞',f:[[.34,.38,1,1,'',.56,.64]]},{k:'바깥',f:[[0,0,.34,1,'',.2,.5]],b:[[0,0,.34,1,'',.2,.5]]},{k:'뒤',b:[[.34,0,1,1,'',.58,.45]]},{k:'쇄골 쪽',f:[[.34,0,1,.38,'',.62,.2]]}],
    '팔':[{k:'위팔',f:[[0,0,1,.42]],b:[[0,0,1,.42]]},{k:'팔꿈치',f:[[0,.42,1,.58]],b:[[0,.42,1,.58]]},{k:'아래팔',f:[[0,.58,1,.9]],b:[[0,.58,1,.9]]},{k:'손목',f:[[0,.9,1,1]],b:[[0,.9,1,1]]}],
    '손':[{k:'손바닥',f:[[0,0,1,.55]]},{k:'손등',b:[[0,0,1,.55]]},{k:'손가락',f:[[0,.55,1,1]],b:[[0,.55,1,1]]},{k:'엄지'}],
    '머리':[{k:'이마',f:[[.22,0,.78,1]]},{k:'옆머리',f:[[0,0,.22,1,'R'],[.78,0,1,1,'L']],b:[[0,0,.22,1,'L'],[.78,0,1,1,'R']]},{k:'뒤통수',b:[[.22,0,.78,1]]}],
    '얼굴':[{k:'눈 주위',f:[[0,0,1,.36]]},{k:'코',f:[[0,.36,1,.6]]},{k:'입',f:[[0,.6,1,.8]]},{k:'턱',f:[[0,.8,1,1]]}]};
  /* 작은 부위는 번호를 부위 옆에, 큰 부위는 자리 위에 */
  var SMALL={'무릎':1,'발목':1,'발':1,'손':1,'어깨':1,'목':1,'머리':1,'얼굴':1};
  var TONE={cur:['#F0CBC8','#C24A46'],re:['#F3DFC4','#B5762B'],old:['#C9CED5','#7E858F']},BASE='#E3E6EA',CTX='#EEF0F3',IDLE='#D3D8DF';
  var FONT='-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Pretendard","Malgun Gothic","Noto Sans KR",sans-serif';

  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function f1(n){return Math.round(n*10)/10;}
  function own(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
  function viewOf(v){return v==='back'?'back':'front';}
  function baseSide(view){return viewOf(view)==='front'?'R':'L';}                 /* 화면 왼쪽 것이 선수의 어느 쪽인가 */
  function entry(view,part){var L=FIG[viewOf(view)];for(var i=0;i<L.length;i++)if(L[i][0]===part)return L[i];return null;}
  function partViews(part){return ['front','back'].filter(function(v){return !!entry(v,part);});}
  function zonesOf(part){return own(ZONES,part)?ZONES[part]:[];}
  function zoneList(part){return zonesOf(part).map(function(z){return z.k;});}
  function zoneDef(part,k){var L=zonesOf(part);for(var i=0;i<L.length;i++)if(L[i].k===k)return L[i];return null;}
  function clean(part,k){return typeof k==='string'&&zoneDef(part,k)?k:'';}
  function zoneViews(part,k){var z=zoneDef(part,k);if(!z)return [];return ['front','back'].filter(function(v){return !!z[v.charAt(0)]&&!!entry(v,part);});}
  function shortName(k){return String(k).replace(/\s*\(.*\)$/,'');}
  /* 그 그림에서 어느 것(화면 왼쪽 · 비춘 것)을 칠하나 — 쪽이 없거나 «양쪽»이면 둘 다 */
  function mirrors(view,pair,side){if(!pair)return [false];var b=baseSide(view);if(side==='L'||side==='R')return [side!==b];return [false,true];}
  function sideOf(view,pair,mirror){if(!pair)return '';var b=baseSide(view);return mirror?(b==='R'?'L':'R'):b;}
  /* 자리 상자(그림 좌표 · 화면 왼쪽 것 기준) — 가운데 부위의 쪽 붙은 상자는 고른 쪽 것만 */
  function zoneBoxes(view,part,k,side){
    var e=entry(view,part),z=zoneDef(part,k),L=z&&z[viewOf(view).charAt(0)];if(!e||!L)return [];
    var b=e[2].box,bw=b[2]-b[0],bh=b[3]-b[1];
    return L.filter(function(r){return e[1]||!r[4]||!(side==='L'||side==='R')||r[4]===side;})
      .map(function(r){var lu=typeof r[5]==='number'?r[5]:(r[0]+r[2])/2,lv=typeof r[6]==='number'?r[6]:(r[1]+r[3])/2;return {x:b[0]+r[0]*bw,y:b[1]+r[1]*bh,w:(r[2]-r[0])*bw,h:(r[3]-r[1])*bh,side:r[4]||'',lx:b[0]+lu*bw,ly:b[1]+lv*bh};});
  }
  function label(e){if(!e)return '부위 미정';var a=[e.part||'부위 미정'];if(SIDE[e.side])a.push(SIDE[e.side]);if(e.part&&e.z)a.push(e.z);return a.join(' · ');}
  function title(part,side){return (SIDE[side]?SIDE[side]+' ':'')+part;}

  /* ── 글자(SVG) ── */
  function shapeTag(s,mirror,rest){
    if(s.t==='e')return '<ellipse cx="'+f1(mirror?W-s.cx:s.cx)+'" cy="'+f1(s.cy)+'" rx="'+f1(s.rx)+'" ry="'+f1(s.ry)+'"'+rest+'</ellipse>';
    return '<path d="'+s.d+'"'+(mirror?' transform="'+MIR+'"':'')+rest+'</path>';
  }
  function toneOf(marks,view,part,pair,mirror){
    var side=sideOf(view,pair,mirror),best='';
    (marks||[]).forEach(function(m){
      if(!m||m.part!==part||!TONE[m.tone])return;
      if(pair&&(m.side==='L'||m.side==='R')&&m.side!==side)return;
      if(m.view&&viewOf(m.view)!==viewOf(view))return;
      if(m.z){var zv=zoneViews(part,m.z);if(zv.length&&zv.indexOf(viewOf(view))<0)return;}   /* 자리가 다른 쪽 그림에만 있으면 이 그림은 칠하지 않는다 */
      if(best!=='cur'&&(m.tone==='cur'||best!=='re'&&(m.tone==='re'||!best)))best=m.tone;
    });
    return best;
  }
  /* 번호 자리 — 작은 부위는 바깥 옆, 큰 부위는 자리(없으면 부위) 가운데. 겹치면 아래로 민다 */
  function badgeSpot(view,e,mirror,box,placed){
    var b=e[2].box,x,y;
    if(SMALL[e[0]]){x=e[1]?b[0]-11:b[2]+12;y=(b[1]+b[3])/2;}
    else if(box){x=box.x+box.w/2;y=box.y+box.h/2;}
    else{x=(b[0]+b[2])/2;y=(b[1]+b[3])/2;}
    if(mirror)x=W-x;
    for(var guard=0;guard<8&&placed.some(function(p){return Math.abs(p[0]-x)<17&&Math.abs(p[1]-y)<17;});guard++)y+=19;
    placed.push([x,y]);return [x,y];
  }
  /* 그림에 얹을 것(자리 칠 · 번호)을 한 번 셈한다 — 글자 · 캔버스가 같이 쓴다 */
  function overlay(view,marks){
    var zs=[],bs=[],placed=[];
    (marks||[]).forEach(function(m){
      if(!m||!TONE[m.tone])return;var e=entry(view,m.part);if(!e)return;
      if(m.view&&viewOf(m.view)!==viewOf(view))return;
      var shown=!m.z||zoneViews(m.part,m.z).indexOf(viewOf(view))>=0||!zoneViews(m.part,m.z).length;   /* 자리가 다른 쪽 그림에만 있으면 이 그림엔 안 얹는다 */
      if(!shown)return;
      mirrors(view,e[1],m.side).forEach(function(mir){
        var boxes=m.z?zoneBoxes(view,m.part,m.z,m.side):[];
        boxes.forEach(function(r){zs.push({e:e,mirror:mir,r:r,tone:m.tone});});
        if(m.n!=null&&m.n!==''){var at=badgeSpot(view,e,mir,boxes[0]||null,placed);bs.push({x:at[0],y:at[1],n:String(m.n),tone:m.tone});}
      });
    });
    return {zones:zs,badges:bs};
  }
  /* 온몸 그림. opts.marks=[{part,side,z,tone:'cur'|'re'|'old',n,view}] · opts.buttons=false 면 누르는 표시(role)를 뺀다 */
  function svg(view,opts){
    opts=opts||{};view=viewOf(view);var marks=opts.marks||[],buttons=opts.buttons!==false,o='',defs='',id='ibc'+(++uid),clips={};
    FIG[view].forEach(function(e){
      mirrors(view,e[1],'').forEach(function(mir){
        var side=sideOf(view,e[1],mir),tone=toneOf(marks,view,e[0],e[1],mir);
        o+=shapeTag(e[2],mir,(tone?' class="ib-'+tone+'"':'')+' data-part="'+esc(e[0])+'" data-side="'+side+'"'+(buttons?' role="button" aria-pressed="false"':'')+'><title>'+esc(title(e[0],side))+'</title>');
      });
    });
    var ov=overlay(view,marks);
    ov.zones.forEach(function(z){
      var key=z.e[0];if(!clips[key]){clips[key]=id+'-'+Object.keys(clips).length;defs+='<clipPath id="'+clips[key]+'">'+shapeTag(z.e[2],false,'>')+'</clipPath>';}
      o+='<rect class="ib-z ib-z'+z.tone+'" x="'+f1(z.r.x)+'" y="'+f1(z.r.y)+'" width="'+f1(z.r.w)+'" height="'+f1(z.r.h)+'"'+(z.mirror?' transform="'+MIR+'"':'')+' clip-path="url(#'+clips[key]+')"></rect>';
    });
    ov.badges.forEach(function(b){o+='<g class="ib-bd ib-b'+b.tone+'" data-ib-n="'+esc(b.n)+'"><circle class="ib-hit" cx="'+f1(b.x)+'" cy="'+f1(b.y)+'" r="15"></circle><circle cx="'+f1(b.x)+'" cy="'+f1(b.y)+'" r="9"></circle><text x="'+f1(b.x)+'" y="'+f1(b.y+3.9)+'">'+esc(b.n)+'</text></g>';});
    return '<svg class="ib-fig" viewBox="0 0 '+W+' '+H+'" data-inj-view="'+view+'" aria-label="'+(view==='front'?'앞 모형':'뒤 모형')+'">'+(defs?'<defs>'+defs+'</defs>':'')+o+'</svg>';
  }
  /* 확대 그림의 틀 — 부위 상자를 가운데 두고 키운다. 길쭉한 부위(팔 · 허벅지)는 키 큰 틀 */
  function zoomBox(view,part,side){
    var e=entry(view,part);if(!e)return null;
    var mir=!!e[1]&&(side==='L'||side==='R')&&side!==baseSide(view),b=e[2].box,bw=b[2]-b[0],bh=b[3]-b[1];
    var ratio=bh/bw,Hh=ratio>1.8?360:ratio>1.2?300:240,k=Math.min(ZW*.56/bw,Hh*.8/bh),cx=(b[0]+b[2])/2,cy=(b[1]+b[3])/2;if(mir)cx=W-cx;
    return {e:e,mirror:mir,w:ZW,h:Hh,k:k,tx:ZW/2-k*cx,ty:Hh/2-k*cy};
  }
  function zoomItems(view,part,side){   /* 그 그림에 있는 자리 상자들(화면 왼쪽 것 좌표) + 글자 자리(틀 좌표) */
    var zb=zoomBox(view,part,side);if(!zb)return [];var out=[];
    zonesOf(part).forEach(function(z){
      zoneBoxes(view,part,z.k,'').forEach(function(r){
        var cx=r.lx;if(zb.mirror)cx=W-cx;
        var name=shortName(z.k),lines=name.indexOf(' ')>0&&name.length*11.5>r.w*zb.k?name.split(' ').slice(0,2):[name];
        out.push({k:z.k,r:r,lines:lines,lx:zb.tx+zb.k*cx,ly:zb.ty+zb.k*r.ly+4-(lines.length-1)*7});
      });
    });
    return out;
  }
  /* 확대 그림. opts.z=고른 자리 · opts.pick=누르는 그림 · opts.tone='cur'|'re'|'old' */
  function zoom(part,side,view,opts){
    opts=opts||{};view=viewOf(view);var zb=zoomBox(view,part,side);if(!zb)return '';
    var id='ibz'+(++uid),e=zb.e,sw=f1(2/zb.k*10)/10,bare=!opts.pick&&!opts.z,items=bare?[]:zoomItems(view,part,side),zside=(side==='L'||side==='R')?side:'';
    var ctx='';FIG[view].forEach(function(x){mirrors(view,x[1],'').forEach(function(m){ctx+=shapeTag(x[2],m,' class="ib-ctx">');});});
    var zs='',tx='';
    items.forEach(function(it){
      var on=!!opts.z&&it.k===opts.z&&(!it.r.side||!zside||it.r.side===zside);
      zs+='<rect class="ib-zr'+(on?' on':'')+'" x="'+f1(it.r.x)+'" y="'+f1(it.r.y)+'" width="'+f1(it.r.w)+'" height="'+f1(it.r.h)+'" data-zone="'+esc(it.k)+'"'+(it.r.side?' data-zside="'+it.r.side+'"':'')
        +(opts.pick?' role="button" aria-pressed="'+on+'"':'')+'><title>'+esc(it.k)+'</title></rect>';
      tx+='<text'+(on?' class="on"':'')+' x="'+f1(it.lx)+'" y="'+f1(it.ly)+'">'+it.lines.map(function(t,i){return '<tspan x="'+f1(it.lx)+'"'+(i?' dy="14"':'')+'>'+esc(t)+'</tspan>';}).join('')+'</text>';
    });
    var inner='<g'+(zb.mirror?' transform="'+MIR+'"':'')+'>'+shapeTag(e[2],false,' class="ib-part'+(bare&&TONE[opts.tone]?' ib-'+opts.tone:'')+'">')+'<g clip-path="url(#'+id+')">'+zs+'</g></g>';
    return '<svg class="ib-zoom'+(opts.pick?' ib-pick':'')+(TONE[opts.tone]?' ib-t'+opts.tone:'')+'" viewBox="0 0 '+zb.w+' '+zb.h+'" data-ib-zoom="'+esc(part)+'" data-ib-view="'+view+'" role="group" aria-label="'+esc(title(part,side)+(view==='front'?' 확대 · 앞':' 확대 · 뒤'))+'">'
      +'<defs><clipPath id="'+id+'">'+shapeTag(e[2],false,'>')+'</clipPath></defs>'
      +'<g transform="translate('+f1(zb.tx)+' '+f1(zb.ty)+') scale('+(Math.round(zb.k*1000)/1000)+')" stroke-width="'+sw+'">'+ctx+inner+'</g>'+tx+'</svg>';
  }

  /* ── 캔버스(A4 이미지) — ctx 는 2D 캔버스, 좌표는 부르는 쪽 단위 ── */
  function trace(s){var p;if(s.t==='e'){p=new Path2D();p.ellipse(s.cx,s.cy,s.rx,s.ry,0,0,Math.PI*2);return p;}return new Path2D(s.d);}
  function withMirror(ctx,mirror,fn){ctx.save();if(mirror)ctx.transform(-1,0,0,1,W,0);fn();ctx.restore();}
  function paintFig(ctx,x,y,w,view,marks){
    view=viewOf(view);var s=w/W;ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.lineJoin='round';
    FIG[view].forEach(function(e){mirrors(view,e[1],'').forEach(function(mir){
      var tone=toneOf(marks,view,e[0],e[1],mir),p=trace(e[2]);
      withMirror(ctx,mir,function(){ctx.fillStyle=tone?TONE[tone][0]:BASE;ctx.fill(p);ctx.strokeStyle='#FFFFFF';ctx.lineWidth=1.6;ctx.stroke(p);});
    });});
    var ov=overlay(view,marks);
    ov.zones.forEach(function(z){withMirror(ctx,z.mirror,function(){ctx.clip(trace(z.e[2]));ctx.fillStyle=TONE[z.tone][1];ctx.fillRect(z.r.x,z.r.y,z.r.w,z.r.h);ctx.strokeStyle='#FFFFFF';ctx.lineWidth=1;ctx.strokeRect(z.r.x,z.r.y,z.r.w,z.r.h);});});
    ov.badges.forEach(function(b){
      ctx.beginPath();ctx.arc(b.x,b.y,9,0,Math.PI*2);ctx.fillStyle=TONE[b.tone][1];ctx.fill();ctx.strokeStyle='#FFFFFF';ctx.lineWidth=1.5;ctx.stroke();
      ctx.fillStyle='#FFFFFF';ctx.font='700 11px '+FONT;ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillText(b.n,b.x,b.y+3.9);
    });
    ctx.restore();
  }
  function paintZoom(ctx,x,y,w,part,side,view,z,tone){
    view=viewOf(view);var zb=zoomBox(view,part,side);if(!zb)return;
    var s=w/zb.w,e=zb.e,items=z?zoomItems(view,part,side):[],zside=(side==='L'||side==='R')?side:'',on=TONE[tone]?TONE[tone][1]:TONE.cur[1];
    function hit(it){return !!z&&it.k===z&&(!it.r.side||!zside||it.r.side===zside);}
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);ctx.beginPath();ctx.rect(0,0,zb.w,zb.h);ctx.clip();
    ctx.save();ctx.translate(zb.tx,zb.ty);ctx.scale(zb.k,zb.k);ctx.lineJoin='round';ctx.strokeStyle='#FFFFFF';ctx.lineWidth=2/zb.k;
    FIG[view].forEach(function(f){mirrors(view,f[1],'').forEach(function(m){var p=trace(f[2]);withMirror(ctx,m,function(){ctx.fillStyle=CTX;ctx.fill(p);ctx.stroke(p);});});});
    withMirror(ctx,zb.mirror,function(){
      var p=trace(e[2]);ctx.fillStyle=!z&&TONE[tone]?TONE[tone][0]:BASE;ctx.fill(p);ctx.stroke(p);ctx.clip(p);
      items.forEach(function(it){ctx.fillStyle=hit(it)?on:IDLE;ctx.fillRect(it.r.x,it.r.y,it.r.w,it.r.h);ctx.strokeRect(it.r.x,it.r.y,it.r.w,it.r.h);});
    });
    ctx.restore();
    ctx.textAlign='center';ctx.textBaseline='alphabetic';
    items.forEach(function(it){var h=hit(it);ctx.font=(h?700:500)+' 12px '+FONT;
      it.lines.forEach(function(t,i){var yy=it.ly+i*14;if(h){ctx.lineJoin='round';ctx.strokeStyle=on;ctx.lineWidth=3;ctx.strokeText(t,it.lx,yy);}ctx.fillStyle=h?'#FFFFFF':'#4A5059';ctx.fillText(t,it.lx,yy);});});
    ctx.restore();
  }

  /* 화면 색 — 그림은 두 화면(부상 기록 창 · 부상 리포트)이 같이 쓴다. 부상 기록 창의 누르는 온몸 그림은 제 규칙(#stInjOv .inj-body)이 이긴다 */
  var CSS='.ib-fig{display:block;height:auto;overflow:visible}.ib-fig [data-part]{fill:#E3E6EA;stroke:#fff;stroke-width:1.6;stroke-linejoin:round}'
    +'.ib-fig .ib-cur{fill:#F0CBC8}.ib-fig .ib-re{fill:#F3DFC4}.ib-fig .ib-old{fill:#C9CED5}'
    +'.ib-fig .ib-z{stroke:#fff;stroke-width:1;pointer-events:none}.ib-fig .ib-zcur{fill:#C24A46}.ib-fig .ib-zre{fill:#B5762B}.ib-fig .ib-zold{fill:#7E858F}'
    +'.ib-fig .ib-bd circle{stroke:#fff;stroke-width:1.5}.ib-fig .ib-bcur circle{fill:#C24A46}.ib-fig .ib-bre circle{fill:#B5762B}.ib-fig .ib-bold circle{fill:#7E858F}'
    +'.ib-fig .ib-bd circle.ib-hit{fill:transparent;stroke:none}.ib-fig .ib-bd text{fill:#fff;font-size:11px;font-weight:700;text-anchor:middle;pointer-events:none}'
    +'.ib-zoom{display:block;width:100%;max-width:300px;height:auto;border-radius:10px;background:#F7F8F9}'
    +'.ib-zoom .ib-ctx{fill:#EEF0F3;stroke:#fff}.ib-zoom .ib-part{fill:#E3E6EA;stroke:#fff}.ib-zoom .ib-part.ib-cur{fill:#F0CBC8}.ib-zoom .ib-part.ib-re{fill:#F3DFC4}.ib-zoom .ib-part.ib-old{fill:#C9CED5}.ib-zoom .ib-zr{fill:#D3D8DF;stroke:#fff}.ib-zoom.ib-pick .ib-zr{cursor:pointer}'
    +'.ib-zoom .ib-zr.on{fill:#C24A46}.ib-zoom.ib-tre .ib-zr.on{fill:#B5762B}.ib-zoom.ib-told .ib-zr.on{fill:#7E858F}'
    +'.ib-zoom text{font-size:12px;font-weight:500;fill:#4A5059;text-anchor:middle;pointer-events:none}.ib-zoom text.on{fill:#fff;font-weight:700;paint-order:stroke;stroke:#C24A46;stroke-width:3px;stroke-linejoin:round}.ib-zoom.ib-tre text.on{stroke:#B5762B}.ib-zoom.ib-told text.on{stroke:#7E858F}'
    +'body.fmdark .ib-fig [data-part]{fill:#3A414B;stroke:#20252C}body.fmdark .ib-fig .ib-cur{fill:#6B3A38}body.fmdark .ib-fig .ib-re{fill:#6A5230}body.fmdark .ib-fig .ib-old{fill:#59616C}'
    +'body.fmdark .ib-zoom{background:#262B32}body.fmdark .ib-zoom .ib-ctx{fill:#2E343C;stroke:#20252C}body.fmdark .ib-zoom .ib-part{fill:#3A414B;stroke:#20252C}body.fmdark .ib-zoom .ib-zr{fill:#4C5563;stroke:#20252C}body.fmdark .ib-zoom text{fill:#D5DAE1}';
  if(typeof document!=='undefined'&&!document.getElementById('ps-ib-css')){var st=document.createElement('style');st.id='ps-ib-css';st.textContent=CSS;(document.head||document.documentElement).appendChild(st);}

  return {W:W,H:H,ZW:ZW,SIDE:SIDE,FIG:FIG,ZONES:ZONES,CSS:CSS,svg:svg,zoom:zoom,zoomBox:zoomBox,overlay:overlay,label:label,title:title,clean:clean,
    zoneList:zoneList,zoneViews:zoneViews,zoneBoxes:zoneBoxes,partViews:partViews,baseSide:baseSide,shortName:shortName,paintFig:paintFig,paintZoom:paintZoom};
});
