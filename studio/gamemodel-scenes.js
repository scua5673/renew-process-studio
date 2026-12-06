/* 3.411 — 보관함 › 게임모델 «한 장에서 고르기»의 답마다 장면 하나(사용자 12/6 «누구나 게임모델을 만들게» → 목업 → «그렇게 해» · 첫 판: 11인제 4-3-3).
   답을 고르면 gamemodel-sheet.js 가 그 단계에 ① 신호(언제) ② 원칙 상세의 «왜 · 성공 기준» ③ 작전판(ph.snap = {thumb,snap,by})을 같이 적는다.
   ⚠ 작전판은 여기서 만든다 — 게임모델 화면엔 작전판 코드가 없다. snap 은 큰 작전판이 여는 판(세계 좌표: 가운데 555,370 · 1m = 10 · 우리 골문이 왼쪽),
      thumb 은 같은 좌표로 그린 가벼운 SVG(작전판을 다시 붙이면 그 판의 진짜 그림으로 바뀐다).
   ⚠ 좌표는 미터 [우리 골라인에서, 위에서]. 우리 = 4-3-3 등번호, 상대 = 4-4-2. 새 저장 칸은 snap · 신호의 `by`(어느 답이 넣었나 — 다시 고를 때 그것만 걷는다). */
(function(w){
  'use strict';
  var POS={1:'GK',2:'RB',3:'LB',4:'CB',5:'CB',6:'DM',8:'CM',10:'CM',7:'RW',9:'ST',11:'LW'};
  var Y='#ffd60a',B='#2f6df0',R='#e23b3b';
  var S={
    'ao:short':{us:{1:[6,34],4:[14,46],5:[14,22],2:[26,62],3:[26,6],6:[24,34],8:[40,44],10:[40,24],7:[62,62],11:[62,6],9:[66,34]},
      op:[[22,40],[20,27],[44,54],[42,40],[42,28],[44,14],[72,56],[76,40],[76,28],[72,12],[100,34]],ball:[7.5,35.5],
      lines:[['pass',6,34,14,22],['pass',14,22,24,34],['pass',24,34,26,6],['run',26,6,38,6]],zones:[],
      tr:'우리 골킥 · 골키퍼가 공을 잡았을 때',why:'급하게 길게 차면 공을 다시 내줍니다. 짧게 이어야 우리 차례가 됩니다',ok:'공을 잃지 않고 하프라인을 넘는다'},
    'ao:long':{us:{1:[8,34],4:[20,44],5:[20,24],2:[34,60],3:[34,8],6:[40,34],8:[58,44],10:[58,26],7:[72,58],11:[72,10],9:[76,34]},
      op:[[36,40],[36,28],[54,54],[54,40],[54,28],[54,14],[78,56],[80,40],[80,28],[78,12],[100,34]],ball:[9.5,35.5],
      lines:[['pass',8,34,74,34],['run',58,44,70,40],['run',58,26,70,30],['run',72,58,78,48]],zones:[['ellipse',66,24,86,44,Y]],
      tr:'상대가 앞에서 사람을 붙여 짧은 길이 없을 때',why:'상대 압박을 한 번에 넘기고 상대 진영에서 시작합니다',ok:'떨어지는 공을 우리가 먼저 잡는다'},
    'ao:wide':{us:{1:[14,34],4:[36,42],5:[36,26],2:[56,64],3:[56,4],6:[48,34],8:[62,44],10:[62,24],7:[78,65],11:[78,3],9:[80,34]},
      op:[[58,38],[58,28],[68,54],[68,40],[68,28],[68,14],[84,54],[86,40],[86,28],[84,16],[100,34]],ball:[49.5,35.5],
      lines:[['pass',48,34,56,4],['pass',56,4,78,3],['run',62,24,72,11]],zones:[['rect',52,0,92,14,Y]],
      tr:'상대가 가운데를 좁혀 막을 때',why:'가운데가 막히면 옆줄 쪽에 빈 곳이 생깁니다',ok:'측면에서 우리 둘이 상대 하나를 만난다'},
    'dt:press':{us:{1:[16,34],4:[42,42],5:[42,26],2:[56,58],3:[56,10],6:[62,36],8:[66,47],10:[72,27],7:[80,58],11:[80,10],9:[77,35]},
      op:[[100,34],[70,40],[78,48],[79,28],[66,57],[68,16],[86,54],[88,40],[88,28],[86,14],[57,33]],ball:[69,41.5],
      lines:[['run',66,47,69,42],['run',77,35,72,39],['run',62,36,67,39],['run',72,27,76,29]],zones:[['ellipse',61,32,79,48,R]],
      tr:'공을 잃은 바로 그 순간',why:'상대도 막 공을 잡아 아직 둘레를 못 봤습니다',ok:'5초 안에 되찾거나 상대가 뒤로 돌린다'},
    'dt:drop':{us:{1:[10,34],4:[36,42],5:[36,26],6:[48,34],2:[52,58],3:[52,10],8:[62,44],10:[64,24],7:[76,58],11:[76,10],9:[72,34]},
      op:[[100,34],[53,36],[44,41],[44,27],[60,52],[63,36],[60,18],[80,56],[84,40],[84,28],[80,12]],ball:[52,37.5],
      lines:[['dribble',53,36,46,36],['run',52,58,36,55],['run',52,10,36,13],['run',62,44,46,42],['run',64,24,46,26]],zones:[['rect',20,24,46,44,B]],
      tr:'상대가 첫 압박을 벗어났을 때',why:'무리하게 따라가면 뒤가 한 번에 열립니다',ok:'공보다 뒤에 여덟 명이 선다'},
    'do:high':{us:{9:[86,30],11:[82,12],7:[84,48],10:[76,26],8:[76,42],6:[64,34],3:[66,10],2:[66,56],5:[54,26],4:[54,42],1:[28,34]},
      op:[[99,34],[91,46],[91,22],[80,62],[80,6],[72,40],[72,28],[70,56],[70,12],[50,38],[50,30]],ball:[92,23.5],
      lines:[['pass',99,34,91,22],['run',86,30,90,25],['run',82,12,81,8],['run',76,26,74,27]],zones:[['rect',74,1,96,18,Y]],
      tr:'상대 센터백이 골키퍼에게 공을 받았을 때',why:'상대 골문 가까이에서 뺏으면 바로 슈팅입니다',ok:'상대가 길게 차 버리거나 옆줄 밖으로 내보낸다'},
    'do:mid':{us:{9:[58,34],11:[50,14],10:[50,28],8:[50,42],7:[50,56],6:[42,34],3:[34,12],5:[32,27],4:[32,41],2:[34,56],1:[10,34]},
      op:[[98,34],[64,42],[62,28],[56,62],[56,6],[56,42],[56,27],[44,61],[44,7],[37,38],[38,30]],ball:[61,29.5],
      lines:[['pass',62,28,56,6],['run',50,14,54,9],['run',58,34,60,30]],zones:[['rect',30,22,52,46,B]],
      tr:'첫 압박이 풀렸을 때 — 하프라인 뒤로 모입니다',why:'가운데는 골문으로 가는 가장 짧은 길입니다',ok:'가운데로 들어오는 패스가 없다'},
    'do:low':{us:{1:[4,32],3:[18,14],5:[10,27],4:[10,36],2:[12,46],6:[18,32],11:[27,15],10:[24,26],8:[24,38],7:[26,50],9:[44,34]},
      op:[[92,34],[58,28],[58,42],[44,60],[36,6],[34,24],[34,40],[28,58],[23,9],[12,31],[13,40]],ball:[22,10.5],
      lines:[['run',18,14,21,11],['run',27,15,25,11]],zones:[['rect',0,13.85,16.5,54.15,Y]],
      tr:'공이 우리 박스 옆까지 왔을 때',why:'박스 안의 빈 사람 하나가 실점입니다',ok:'박스 안 슈팅을 몸으로 막는다'},
    'at:fast':{us:{9:[58,34],11:[50,14],10:[50,28],8:[50,42],7:[50,56],6:[40,34],3:[34,12],5:[32,27],4:[32,41],2:[34,56],1:[10,34]},
      op:[[98,34],[64,42],[62,26],[47,62],[46,6],[44,40],[43,29],[40,50],[38,19],[30,38],[30,30]],ball:[41,35.5],
      lines:[['pass',40,34,58,34],['run',50,14,78,10],['run',50,56,78,58],['run',50,28,68,26]],zones:[['rect',66,1,100,17,Y],['rect',66,51,100,67,Y]],
      tr:'공을 되찾았고 앞에 빈 곳이 보일 때',why:'상대는 공격하느라 벌어져 있습니다. 10초 안이 기회입니다',ok:'10초 안에 슈팅까지 간다'},
    'at:keep':{us:{1:[8,34],4:[20,40],5:[16,22],2:[24,60],3:[22,8],6:[30,30],8:[38,46],10:[38,22],7:[52,60],11:[52,8],9:[56,34]},
      op:[[96,34],[24,44],[26,36],[30,46],[22,51],[35,39],[36,27],[44,54],[44,16],[60,40],[60,28]],ball:[21,41.5],
      lines:[['pass',20,40,8,34],['pass',8,34,16,22],['pass',16,22,22,8],['run',22,8,34,6]],zones:[['ellipse',14,32,36,52,R]],
      tr:'되찾았지만 둘레에 상대가 많을 때',why:'어렵게 되찾은 공을 바로 잃으면 다시 수비입니다',ok:'되찾은 공을 세 번 넘게 이어 간다'}
  };
  function W(x,y){ return {x:Math.round(30+x*10),y:Math.round(30+y*10)}; }
  function has(key){ return Object.prototype.hasOwnProperty.call(S,key); }
  /* 큰 작전판이 여는 판 — 새 미팅 기본 장(meetTplSnap)과 같은 칸 */
  function snap(key){
    if(!has(key))return null;
    var s=S[key], id=1001, players=[];
    Object.keys(s.us).forEach(function(n){ var p=W(s.us[n][0],s.us[n][1]); players.push({id:id++,team:'blue',num:String(n),pos:POS[n]||'',x:p.x,y:p.y}); });
    s.op.forEach(function(q){ var p=W(q[0],q[1]); players.push({id:id++,team:'red',num:'',pos:'',x:p.x,y:p.y}); });
    var drawings=s.zones.map(function(z){ return {type:z[0],color:z[5],lw:1,op:1,pts:[W(z[1],z[2]),W(z[3],z[4])]}; })
      .concat(s.lines.map(function(l){ return {type:l[0],color:'#ffffff',lw:1,op:1,pts:[W(l[1],l[2]),W(l[3],l[4])]}; }));
    return {pitchSpec:'fifa',orientation:'h',area:'full',pitchView:'full',fieldMode:'standard',halfSide:'L',spFlip:false,pitchN:1,press:null,spMarks:null,spMark:null,
      boardLocked:false,pitchTheme:'grass',pitchCustom:null,pitchImg:null,gridType:'off',label:'num',lines:true,tokenScale:0.62,tokV:2,
      players:players,equipment:[],ball:W(s.ball[0],s.ball[1]),drawings:drawings};
  }
  /* 가벼운 그림 — 요소 · 속성은 PSSafe.svg 의 빠른 길 안(큰따옴표 속성 · 주소 없음) */
  function n1(v){ return Math.round(v*10)/10; }
  function head(x1,y1,x2,y2,c){
    var a=Math.atan2(y2-y1,x2-x1), L=20, Hh=8, bx=x2-Math.cos(a)*L, by=y2-Math.sin(a)*L;
    return '<polygon points="'+n1(x2)+','+n1(y2)+' '+n1(bx-Math.sin(a)*Hh)+','+n1(by+Math.cos(a)*Hh)+' '+n1(bx+Math.sin(a)*Hh)+','+n1(by-Math.cos(a)*Hh)+'" fill="'+c+'"/>';
  }
  function tok(p,fill,txt){
    return '<circle cx="'+p.x+'" cy="'+p.y+'" r="22" fill="'+fill+'" stroke="#ffffff" stroke-width="2.5"/>'
      +(txt?'<text x="'+p.x+'" y="'+(p.y+7)+'" text-anchor="middle" font-family="Pretendard,sans-serif" font-size="21" font-weight="800" fill="#ffffff">'+txt+'</text>':'');
  }
  function thumb(key){
    if(!has(key))return '';
    var s=S[key], h='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1110 740" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">'
      +'<rect x="0" y="0" width="1110" height="740" fill="#1b8044"/>'
      +'<g fill="none" stroke="#ffffff" stroke-width="3"><rect x="30" y="30" width="1050" height="680" rx="6"/><line x1="555" y1="30" x2="555" y2="710"/><circle cx="555" cy="370" r="91.5"/>'
      +'<rect x="30" y="168.5" width="165" height="403"/><rect x="915" y="168.5" width="165" height="403"/><rect x="30" y="278.5" width="55" height="183"/><rect x="1025" y="278.5" width="55" height="183"/></g>'
      +'<circle cx="555" cy="370" r="4" fill="#ffffff"/>';
    s.zones.forEach(function(z){
      var a=W(z[1],z[2]), b=W(z[3],z[4]);
      h+=(z[0]==='ellipse')
        ?'<ellipse cx="'+(a.x+b.x)/2+'" cy="'+(a.y+b.y)/2+'" rx="'+Math.abs(b.x-a.x)/2+'" ry="'+Math.abs(b.y-a.y)/2+'" fill="'+z[5]+'" fill-opacity="0.34"/>'
        :'<rect x="'+Math.min(a.x,b.x)+'" y="'+Math.min(a.y,b.y)+'" width="'+Math.abs(b.x-a.x)+'" height="'+Math.abs(b.y-a.y)+'" rx="4" fill="'+z[5]+'" fill-opacity="0.34"/>';
    });
    s.lines.forEach(function(l){
      var a=W(l[1],l[2]), b=W(l[3],l[4]), ang=Math.atan2(b.y-a.y,b.x-a.x), ex=b.x-Math.cos(ang)*14, ey=b.y-Math.sin(ang)*14;
      h+='<line x1="'+a.x+'" y1="'+a.y+'" x2="'+n1(ex)+'" y2="'+n1(ey)+'" stroke="#ffffff" stroke-width="4" stroke-linecap="round"'+(l[0]==='pass'?'':' stroke-dasharray="'+(l[0]==='run'?'12 9':'3 8')+'"')+'/>'+head(a.x,a.y,b.x,b.y,'#ffffff');
    });
    s.op.forEach(function(q){ h+=tok(W(q[0],q[1]),'#d12f38',''); });
    Object.keys(s.us).forEach(function(n){ h+=tok(W(s.us[n][0],s.us[n][1]),n==='1'?'#3aa6dc':'#1a2f5c',n); });
    var bp=W(s.ball[0],s.ball[1]);
    return h+'<circle cx="'+bp.x+'" cy="'+bp.y+'" r="9" fill="#ffffff" stroke="#16181c" stroke-width="3"/></svg>';
  }
  function extra(key){ return has(key)?{tr:S[key].tr,why:S[key].why,ok:S[key].ok}:null; }
  /* 고른 답을 그 단계에 입힌다 — 문장 줄(xi)은 상세가 붙은 원칙으로, 신호 하나, 작전판은 비어 있을 때만 */
  function dress(ph,xi,key){
    var e=extra(key); if(!e||!ph||!Array.isArray(ph.principles))return false;
    var p=ph.principles[xi], t=(p&&typeof p==='object')?(p.t||p.text||p.title||''):String(p||'');
    if(!(p&&typeof p==='object'))p=ph.principles[xi]={t:t};
    if(!String(p.why||'').trim())p.why=e.why;
    if(!String(p.ok||'').trim())p.ok=e.ok;
    if(!Array.isArray(ph.triggers))ph.triggers=[];
    if(!ph.triggers.some(function(x){ return x&&String(x.text||'').trim()===e.tr; }))ph.triggers.push({text:e.tr,on:true,by:key});
    if(!(ph.snap&&ph.snap.thumb))ph.snap={thumb:thumb(key),snap:snap(key),by:key};
    return true;
  }
  /* 다시 고를 때 — 그 답이 넣은 것(손대지 않은 신호 · 그 답의 작전판)만 걷는다 */
  function strip(ph,key){
    var e=extra(key); if(!e||!ph)return false;
    if(Array.isArray(ph.triggers))ph.triggers=ph.triggers.filter(function(x){ return !(x&&x.by===key&&String(x.text||'').trim()===e.tr); });
    if(ph.snap&&ph.snap.by===key)ph.snap=null;
    return true;
  }
  var api={S:S,has:has,snap:snap,thumb:thumb,extra:extra,dress:dress,strip:strip};
  w.PSGmScenes=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
