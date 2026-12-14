/* PROCESS STUDIO — 커뮤니티 «프로필» 칸: 팀을 찾는 선수 · 자리를 찾는 코치.
   프로필 앱(profile-app.js)으로 만든 한 장은 이 기기에만 있다. 여기서 한 장을 골라 서버 표 ps_comm_profiles 에 올린다(한 계정에 한 장 · 90일).
   · 올리는 것: 이름 · 포지션/직책 · 소속 · 찾는 자리 · 활동 지역 + 고른 칸(출생 연도 · 사진 · 자세한 내용 · 연락처). 생일은 연도만 보낸다.
   · 연락처는 목록 · 한 장 응답에 없다 — 로그인한 사람이 «연락처 보기»를 누를 때 함수로 한 건 읽는다.
   · 목록은 사진 없이 받는다(한 장을 열 때 그 사람 것만).
   · 신고는 ps_comm_reports 에 pub_id 'pf:<owner>' — 관리자 «커뮤니티» 탭에서 숨긴다.
   서버 표가 없으면(404) «준비하고 있습니다». */
(function(root,factory){
  'use strict';
  var api=factory(root&&root.PSProfileCareer||(typeof require==='function'?require('./profile-career.js'):null));
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSCommunityProfiles=api;
  /* ?pf= 로 열리면 «프로필» 칸부터(첫 칸은 community.html 이 이 값으로 정한다) */
  if(root&&/[?&]pf=[0-9a-f-]{36}/.test(String(root.location&&root.location.search||'')))try{root.localStorage.setItem('ps_comm_tab_v1','profiles');}catch(e){api.bootDiag=e;}
})(typeof window!=='undefined'?window:null,function(C){
  'use strict';
  /* 3.440 — 경력 칸(profile-career.js): body 의 coachJobs · playJobs · teams 줄. 목록은 body 없이 받으므로 그 줄과 자격증 첫 줄만 따로(jc · jp · jt · lic) —
     카드 한 줄 «지도 경력 7년 10개월 · 팀 2곳 · AFC B». 처음 올린 지 7일이 안 된 카드에 «새로» · 맨 위로(order). */
  var REGIONS=['서울','경기','인천','강원','충북','충남','대전','세종','전북','전남','광주','경북','경남','대구','울산','부산','제주','해외'];
  var KIND={player:'선수',coach:'코치'};
  /* 올리는 «자세한 내용» 칸 — [프로필 앱의 칸, 이름표, 여러 줄] */
  var BODY={player:[['body','키 · 몸무게'],['strengths','장점',1],['improve','보완할 점',1],['career','경력 · 수상',1],['video','경기 영상']],
    coach:[['license','자격증',1],['coaching','지도 경력',1],['playing','선수 경력',1],['philosophy','지도 철학',1]]};
  var LIST_COLS='owner,kind,status,name,role,team,want,regions,birth_year,has_contact,created_at,updated_at,expires_at,hidden_at,jc:body->coachJobs,jp:body->playJobs,jt:body->teams,lic:body->>license';
  var ALIAS={coachJobs:'jc',playJobs:'jp',teams:'jt'},ALL_W='모두';
  var UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var PERSON='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4" fill="currentColor"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" fill="currentColor"/></svg>';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function cut(v,n){return String(v==null?'':v).trim().slice(0,n);}
  function okPhoto(s){return typeof s==='string'&&s.length<=90000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)?s:'';}
  function okUrl(s){s=String(s||'').trim();return /^https?:\/\/[^\s<>"']+$/i.test(s)?s:'';}
  function lines(v){return String(v||'').split(/\r?\n/).map(function(s){return s.replace(/^\s*(?:\d+[.)]|[-•·])\s*/,'').trim();}).filter(Boolean);}
  function birthYear(s){var m=/(19[4-9]\d|20[0-2]\d)/.exec(String(s||''));return m?+m[1]:null;}
  function statusLabel(kind,st){return st==='open'?'제안을 받습니다':(kind==='coach'?'자리를 찾고 있습니다':'팀을 찾고 있습니다');}
  function regionsOk(list){var out=[];(Array.isArray(list)?list:[]).forEach(function(r){if(REGIONS.indexOf(r)>=0&&out.indexOf(r)<0&&out.length<3)out.push(r);});return out;}
  /* 이 기기의 프로필 한 장 → 서버에 올릴 줄. 고르지 않은 칸은 보내지 않는다 */
  function pubFrom(p,o){
    o=o||{};p=p||{};var f=p.f||{},kind=p.kind==='coach'?'coach':'player',show=o.show||{},body={};
    if(show.detail!==false)BODY[kind].forEach(function(d){var v=cut(f[d[0]],600);if(d[0]==='video')v=okUrl(v);if(v)body[d[0]]=v;});
    if(show.detail!==false&&C){var j=C.readyAll(kind,p.jobs),k;for(k in j)body[k]=j[k];}
    return {kind:kind,status:o.status==='open'?'open':'seek',name:cut(f.name,40),role:cut(kind==='coach'?f.role:f.position,80),team:cut(f.team,80),want:cut(o.want,60),
      regions:regionsOk(o.regions),birth_year:show.year!==false?birthYear(f.birth):null,body:body,photo:show.photo!==false?okPhoto(p.photo):'',
      contact:show.contact===true?cut(f.contact,160):'',consent:o.consent===true};
  }
  function check(row){
    if(!row||!row.name)return '프로필에 이름을 적어 주세요';
    if(!row.regions.length)return '활동 지역을 하나 이상 골라 주세요';
    if(!row.consent)return '본인 또는 보호자 확인에 체크해 주세요';
    return '';
  }
  function rowRead(r){
    if(!r||typeof r!=='object'||!UUID.test(String(r.owner||''))||(r.kind!=='player'&&r.kind!=='coach'))return null;
    var body={},src=r.body&&typeof r.body==='object'?r.body:{};
    BODY[r.kind].forEach(function(d){var v=src[d[0]];if(typeof v==='string'&&v.trim())body[d[0]]=v.slice(0,1200);});
    var y=+r.birth_year,jobs={},lic=typeof src.license==='string'?src.license:(typeof r.lic==='string'?r.lic:'');
    if(C)C.groups(r.kind).forEach(function(g){var v=C.ready(src[g.k]!==undefined?src[g.k]:r[ALIAS[g.k]]);if(v.length)jobs[g.k]=v;});
    return {owner:r.owner,kind:r.kind,status:r.status==='open'?'open':'seek',name:cut(r.name,40),role:cut(r.role,80),team:cut(r.team,80),want:cut(r.want,60),
      regions:(Array.isArray(r.regions)?r.regions:[]).filter(function(x){return typeof x==='string';}).map(function(x){return x.slice(0,12);}).slice(0,3),
      birth_year:y>=1940&&y<=2030?y:null,has_contact:r.has_contact===true,created_at:String(r.created_at||''),updated_at:String(r.updated_at||''),expires_at:String(r.expires_at||''),
      hidden:!!r.hidden_at,body:body,photo:okPhoto(r.photo),full:'body' in r,jobs:jobs,lic:cut(lic,120)};
  }
  function rowsRead(rows){return (Array.isArray(rows)?rows:[]).map(rowRead).filter(function(r){return r&&r.name;});}
  function live(r,now){var t=Date.parse(r.expires_at);return !r.hidden&&!!t&&t>(now||Date.now());}
  function select(rows,f,now){
    f=f||{};var q=String(f.q||'').trim().toLowerCase();
    return (rows||[]).filter(function(r){
      return live(r,now)&&(!f.kind||f.kind==='all'||r.kind===f.kind)&&(!f.region||r.regions.indexOf(f.region)>=0)&&(!f.year||r.birth_year===+f.year)
        &&(!q||[r.name,r.role,r.team,r.want].join(' ').toLowerCase().indexOf(q)>=0);
    });
  }
  /* 처음 올린 지 7일이 안 된 줄을 맨 위로(새것부터) — 나머지는 받은 차례(최근에 고친 순) 그대로 */
  function isNew(r,now){return !!(C&&C.fresh(r.created_at,now));}
  function order(rows,now){var a=[],b=[];(rows||[]).forEach(function(r){(isNew(r,now)?a:b).push(r);});a.sort(function(x,y){return Date.parse(y.created_at)-Date.parse(x.created_at);});return a.concat(b);}
  function yearsOf(rows,now){var s={};(rows||[]).forEach(function(r){if(live(r,now)&&r.birth_year)s[r.birth_year]=1;});return Object.keys(s).map(Number).sort(function(a,b){return b-a;});}
  function dayLabel(iso){var t=Date.parse(iso);if(!t)return '';var d=new Date(t+9*36e5);return (d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일';}
  function subLine(r){return [r.role,r.birth_year?r.birth_year+'년생':'',r.team].filter(Boolean).join(' · ');}
  function face(r){return r.photo?'<img class="pp-face" alt="" src="'+esc(r.photo)+'">':'<span class="pp-face pp-noface">'+PERSON+'</span>';}
  function cardHTML(r,now){
    var car=C?C.summary(r.kind,r.jobs,r.lic,now):'';
    return '<button type="button" class="pp-card" data-pp-open="'+esc(r.owner)+'"><span class="pp-face pp-noface">'+PERSON+'</span><span class="pp-cb">'
      +'<span class="pp-tags">'+(isNew(r,now)?'<i class="pp-new">새로</i>':'')+'<i class="pp-kind">'+KIND[r.kind]+'</i><i class="pp-st'+(r.status==='open'?' open':'')+'">'+esc(statusLabel(r.kind,r.status))+'</i></span>'
      +'<b>'+esc(r.name)+'</b><span class="pp-sub">'+esc(subLine(r))+'</span>'+(r.want?'<span class="pp-want">'+esc(r.want)+'</span>':'')
      +'<span class="pp-reg">'+esc(r.regions.join(' · '))+'</span>'+(car?'<span class="pp-car">'+esc(car)+'</span>':'')+'</span></button>';
  }
  function chip(attr,val,label,on){return '<button type="button" class="pp-chip" '+attr+'="'+esc(val)+'" aria-pressed="'+(on?'true':'false')+'">'+esc(label)+'</button>';}
  function opt(v,label,sel){return '<option value="'+esc(v)+'"'+(String(sel||'')===String(v)?' selected':'')+'>'+esc(label)+'</option>';}
  /* 맨 위 «내 프로필» 띠 */
  function stripHTML(o){
    var mine=o.mine,make='<button type="button" class="pp-btn" data-pp-edit>만들기 · 고치기</button>',msg,btn;
    if(!o.login){msg='로그인하면 내 프로필을 올릴 수 있습니다';btn=make;}
    else if(!mine){msg=o.local?'이 기기에 만든 프로필 '+o.local+'장':'프로필을 만들고 커뮤니티에 올려 보세요';btn=make+'<button type="button" class="pp-btn primary" data-pp-up>커뮤니티에 올리기</button>';}
    else if(mine.hidden){msg='«'+mine.name+'» 운영자 확인으로 목록에서 내려간 상태입니다 · 오류 제보로 문의해 주세요';btn=make+'<button type="button" class="pp-btn" data-pp-down>내리기</button>';}
    else if(!live(mine,o.now)){msg='«'+mine.name+'» 90일이 지나 목록에서 내려갔습니다';btn=make+'<button type="button" class="pp-btn primary" data-pp-up>다시 올리기</button><button type="button" class="pp-btn" data-pp-down>내리기</button>';}
    else{msg='«'+mine.name+'» 올라가 있습니다 · '+dayLabel(mine.expires_at)+'까지 보입니다';
      btn=make+'<button type="button" class="pp-btn" data-pp-open="'+esc(mine.owner)+'">보기</button><button type="button" class="pp-btn" data-pp-up>올린 내용 고치기</button><button type="button" class="pp-btn" data-pp-down>내리기</button>';}
    return '<div class="pp-strip"><div class="pp-strip-t"><small>내 프로필</small><span>'+esc(msg)+'</span></div><div class="pp-row">'+btn+'</div></div>';
  }
  function listHTML(o){
    var f=o.filter,shown=o.shown,years=o.years||[];
    var tools='<div class="pp-tools"><div class="pp-row" role="group" aria-label="종류">'+chip('data-pp-kind','all','전체',f.kind==='all')+chip('data-pp-kind','player','선수',f.kind==='player')+chip('data-pp-kind','coach','코치',f.kind==='coach')+'</div>'
      +'<div class="pp-row"><label class="pp-sel"><span>지역</span><select data-pp-region>'+opt('','전체',f.region)+REGIONS.map(function(r){return opt(r,r,f.region);}).join('')+'</select></label>'
      +'<label class="pp-sel"><span>출생 연도</span><select data-pp-year>'+opt('','전체',f.year)+years.map(function(y){return opt(y,y+'년생',f.year);}).join('')+'</select></label></div></div>';
    var body=shown.length?'<div class="pp-grid">'+shown.map(function(r){return cardHTML(r,o.now);}).join('')+'</div>'
      :'<div class="pp-status" role="status"><p>'+(o.any?'조건에 맞는 프로필이 없습니다.':'올라온 프로필이 없습니다. 첫 프로필을 올려 보세요.')+'</p></div>';
    return '<div class="pp">'+stripHTML(o)+'<div class="pp-head"><h2>자리를 찾는 선수 · 코치</h2></div>'+tools+body+'</div>';
  }
  function viewHTML(r,o){
    o=o||{};var secs='';
    var gOf=function(k,at){return C?C.groups(r.kind).filter(function(g){return g[at]===k;})[0]||null:null;},jobs=r.jobs||{};
    var ul=function(v){return '<ul>'+lines(v).map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>';};
    var head=function(g){var rows=jobs[g.k]||[],t=rows.length>1?C.dur(C.total(rows,o.now)):'';return '<h3>'+esc(g.label)+(t?'<em>'+ALL_W+' '+esc(t)+'</em>':'')+'</h3>';};
    BODY[r.kind].forEach(function(d){
      var v=r.body[d[0]],g=gOf(d[0],'text'),gb=gOf(d[0],'before'),tl='';
      if(g){tl=C.timelineHTML(jobs[g.k],o.now);if(tl||v)secs+='<section class="pp-jobs">'+head(g)+tl+(v?ul(v):'')+'</section>';return;}
      if(gb){tl=C.timelineHTML(jobs[gb.k],o.now);if(tl)secs+='<section class="pp-jobs">'+head(gb)+tl+'</section>';}
      if(!v)return;
      if(d[0]==='video'){v=okUrl(v);if(!v)return;}
      secs+='<section><h3>'+esc(tl&&d[0]==='career'?'수상 · 대회':d[1])+'</h3>'+(d[2]?ul(v):'<p>'+esc(v)+'</p>')+'</section>';
    });
    var contact=!r.has_contact?'':o.contact?'<div class="pp-contact"><small>연락처</small><p>'+esc(o.contact)+'</p></div>'
      :'<div class="pp-contact"><small>연락처</small><button type="button" class="pp-btn primary" data-pp-contact>연락처 보기</button>'+(o.login?'':'<span>로그인한 사람에게 보입니다</span>')+'</div>';
    return '<article class="pp pp-view" data-pp-view="'+esc(r.owner)+'"><button type="button" class="pp-back" data-pp-back>← 프로필 목록</button>'
      +'<header class="pp-vh">'+face(r)+'<div class="pp-vt"><span class="pp-tags"><i class="pp-kind">'+KIND[r.kind]+' 프로필</i><i class="pp-st'+(r.status==='open'?' open':'')+'">'+esc(statusLabel(r.kind,r.status))+'</i></span>'
      +'<h1 tabindex="-1">'+esc(r.name)+'</h1><p>'+esc(subLine(r))+'</p></div></header>'
      +'<dl class="pp-facts">'+(r.want?'<div><dt>찾는 자리</dt><dd>'+esc(r.want)+'</dd></div>':'')+'<div><dt>활동 지역</dt><dd>'+esc(r.regions.join(' · '))+'</dd></div></dl>'
      +(o.loading?'<div class="pp-status" role="status"><p>불러오는 중…</p></div>':secs)+contact
      +'<footer class="pp-vf"><span>'+esc(dayLabel(r.updated_at)+'에 올림 · '+dayLabel(r.expires_at)+'까지 보입니다')+'</span><div class="pp-row"><button type="button" class="pp-btn" data-pp-pdf>한 장으로 보기 (PDF)</button>'
      +(o.own?'':'<button type="button" class="pp-btn" data-pp-report>신고</button>')+'</div></footer></article>';
  }
  function check1(name,label,on,note){return '<label class="pp-check"><input type="checkbox" name="'+name+'"'+(on?' checked':'')+'><span><b>'+esc(label)+'</b>'+(note?'<small>'+esc(note)+'</small>':'')+'</span></label>';}
  /* 올리기 창 — locals: 이 기기의 프로필, d: 처음 값 */
  function formHTML(locals,d){
    d=d||{};var show=d.show||{},head='<button type="button" class="pp-back" data-pp-back>← 프로필 목록</button><h2>커뮤니티에 올리기</h2>';
    if(!locals.length)return '<div class="pp pp-form">'+head+'<div class="pp-status" role="status"><p>이 기기에 만든 프로필이 없습니다. 먼저 프로필을 만들어 주세요.</p><button type="button" class="pp-btn primary" data-pp-edit>프로필 만들기</button></div></div>';
    var cur=locals.filter(function(p){return p.id===d.pid;})[0]||locals[0];
    return '<form class="pp pp-form" data-pp-form novalidate>'+head
      +'<fieldset><legend>올릴 프로필</legend><div class="pp-picks">'+locals.map(function(p){
        return '<label class="pp-pick"><input type="radio" name="pid" value="'+esc(p.id)+'"'+(p.id===cur.id?' checked':'')+'><span><b>'+esc(cut(p.f&&p.f.name,40)||('이름 없는 '+KIND[p.kind]))+'</b><small>'+KIND[p.kind]+'</small></span></label>';}).join('')
      +'</div><button type="button" class="pp-btn sm" data-pp-edit>프로필 고치기</button></fieldset>'
      +'<fieldset><legend>지금 상태</legend><div class="pp-picks"><label class="pp-pick"><input type="radio" name="status" value="seek"'+(d.status!=='open'?' checked':'')+'><span><b>찾고 있습니다</b><small>팀 · 자리를 적극적으로 찾는 중</small></span></label>'
      +'<label class="pp-pick"><input type="radio" name="status" value="open"'+(d.status==='open'?' checked':'')+'><span><b>제안을 받습니다</b><small>좋은 제안이면 이야기합니다</small></span></label></div>'
      +'<label class="pp-field"><span>찾는 자리 한 줄</span><input type="text" name="want" maxlength="60" value="'+esc(d.want||'')+'" placeholder="예: 고등학교 팀 · 오른쪽 수비"></label></fieldset>'
      +'<fieldset><legend>활동 지역 <small>세 곳까지</small></legend><div class="pp-row">'+REGIONS.map(function(r){return chip('data-pp-reg',r,r,(d.regions||[]).indexOf(r)>=0);}).join('')+'</div></fieldset>'
      +'<fieldset><legend>보여 줄 칸</legend><p class="pp-note">이름 · 포지션(직책) · 소속은 늘 보입니다.</p>'
      +check1('year','출생 연도',show.year!==false,'생일은 올리지 않고 «2010년생»처럼 연도만 보입니다')+check1('photo','사진',show.photo!==false,'')
      +check1('detail','장점 · 경력 같은 자세한 내용',show.detail!==false,'')+check1('contact','연락처',show.contact===true,'로그인한 사람이 «연락처 보기»를 눌렀을 때만 보입니다')+'</fieldset>'
      +'<fieldset>'+check1('consent','본인 또는 보호자가 올리는 프로필입니다',false,'만 14세 미만 선수는 보호자가 확인하고 올려 주세요')+'</fieldset>'
      +'<div class="pp-row pp-submit"><button type="submit" class="pp-btn primary" data-pp-submit>90일 동안 올리기</button><button type="button" class="pp-btn" data-pp-back>취소</button></div></form>';
  }
  /* 한 장(PDF)용 — 프로필 앱의 종이 모양에 맞춘 사본. 연락처는 싣지 않는다 */
  function paperOf(r){
    var f={name:r.name,team:r.team};if(r.birth_year)f.birth=r.birth_year+'년생';
    if(r.kind==='coach')f.role=r.role;else f.position=r.role;
    BODY[r.kind].forEach(function(d){if(r.body[d[0]])f[d[0]]=r.body[d[0]];});
    return {id:'pub',kind:r.kind,photo:r.photo,f:f,updated:0,jobs:r.jobs||{}};
  }
  var CSS=''
    +'html body.pr-profiles #wrap#wrap#wrap .comm-nav{display:none!important}'
    +'.pp{max-width:1080px;margin:0 auto;display:flex;flex-direction:column;gap:14px;font-size:14px}.pp h2{font-size:20px;font-weight:700;margin:0}.pp-head{margin-top:4px}'
    +'.pp-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}'
    +'.pp-btn,.pp-chip,.pp-back{font:inherit;border:1px solid var(--line,#E3E6EA);background:var(--surface,#fff);color:inherit;cursor:pointer}'
    +'.pp-btn{font-weight:600;font-size:14px;border-radius:10px;min-height:44px;padding:0 16px}.pp-btn.primary{background:var(--ps-navy,#14213D);border-color:var(--ps-navy,#14213D);color:#fff}.pp-btn[disabled]{opacity:.5;cursor:default}.pp-btn.sm{min-height:44px;font-size:12px;align-self:flex-start}'
    +'.pp-chip{border-radius:999px;min-height:44px;padding:0 14px;font-size:14px;font-weight:500}.pp-chip[aria-pressed=true]{background:var(--ps-navy,#14213D);border-color:var(--ps-navy,#14213D);color:#fff}'
    +'.pp-back{align-self:flex-start;border-radius:10px;min-height:44px;padding:0 14px;font-weight:600;font-size:14px}'
    +'.pp-strip{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:var(--accent-soft,rgba(20,33,61,.09));border-radius:10px;padding:12px 16px}'
    +'.pp-strip-t{min-width:0;flex:1 1 220px}.pp-strip-t small{display:block;font-size:12px;font-weight:600;opacity:.65}.pp-strip-t span{display:block;font-weight:600;overflow-wrap:anywhere}'
    +'.pp-tools{display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap;align-items:center}'
    +'.pp-sel{display:inline-flex;align-items:center;gap:6px;font-size:12px}.pp-sel span{opacity:.65;font-weight:600}.pp-sel select{font:inherit;font-size:14px;height:44px;border:1px solid var(--line,#E3E6EA);border-radius:10px;color:inherit;padding:0 30px 0 12px;-webkit-appearance:none;appearance:none;background:var(--surface,#fff) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 12 12%27%3E%3Cpath d=%27M2.5 4.5 6 8l3.5-3.5%27 fill=%27none%27 stroke=%27%23646A73%27 stroke-width=%271.6%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27/%3E%3C/svg%3E") no-repeat right 10px center/12px}'
    +'.pp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:12px}'
    +'.pp-card{font:inherit;color:inherit;text-align:left;display:flex;gap:12px;align-items:flex-start;background:var(--surface,#fff);border:1px solid var(--line,#E3E6EA);border-radius:10px;padding:14px;cursor:pointer;min-width:0}.pp-card:hover,.pp-card:focus-visible{border-color:var(--ps-navy,#14213D)}'
    +'.pp-face{width:48px;height:48px;border-radius:999px;flex:none;object-fit:cover;display:block}.pp-noface{display:grid;place-items:center;background:var(--accent-soft,rgba(20,33,61,.09));color:var(--ink2,#646A73)}.pp-noface svg{width:60%;height:60%;opacity:.6}'
    +'.pp-cb{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}.pp-cb b{font-size:16px;font-weight:700;overflow-wrap:anywhere}.pp-sub,.pp-reg{font-size:12px;opacity:.7;overflow-wrap:anywhere}.pp-want{font-size:14px;overflow-wrap:anywhere}'
    +'.pp-tags{display:flex;gap:6px;flex-wrap:wrap}.pp-tags i{font-style:normal;font-size:12px;font-weight:600;border-radius:6px;padding:1px 7px;border:1px solid var(--line,#E3E6EA)}.pp-tags .pp-st{background:var(--ps-navy,#14213D);border-color:var(--ps-navy,#14213D);color:#fff}.pp-tags .pp-st.open{background:none;color:inherit;border-color:currentColor}'
    +'.pp-status{text-align:center;padding:40px 16px;border:1px dashed var(--line,#E3E6EA);border-radius:10px;display:flex;flex-direction:column;gap:12px;align-items:center}.pp-status p{margin:0;opacity:.7}'
    +'.pp-view,.pp-form{max-width:720px}.pp-view{background:var(--surface,#fff);border:1px solid var(--line,#E3E6EA);border-radius:10px;padding:20px}'
    +'.pp-vh{display:flex;gap:16px;align-items:center}.pp-vh .pp-face{width:96px;height:96px;border-radius:10px}.pp-vt{min-width:0;display:flex;flex-direction:column;gap:4px}.pp-vt h1{font-size:28px;font-weight:700;margin:0;line-height:1.2;overflow-wrap:anywhere;outline:0}.pp-vt p{margin:0;opacity:.75;overflow-wrap:anywhere}'
    +'.pp-facts{margin:0;display:grid;gap:8px;border-top:1px solid var(--line,#E3E6EA);border-bottom:1px solid var(--line,#E3E6EA);padding:12px 0}.pp-facts div{display:grid;grid-template-columns:84px minmax(0,1fr);gap:10px}.pp-facts dt{font-size:12px;font-weight:600;opacity:.65;padding-top:2px}.pp-facts dd{margin:0;overflow-wrap:anywhere}'
    +'.pp-view section h3{font-size:12px;font-weight:600;opacity:.65;margin:0 0 4px}.pp-view section p,.pp-view section ul{margin:0;padding:0;list-style:none;overflow-wrap:anywhere}.pp-view section li{padding:2px 0}'
    +'.pp-contact{display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:var(--accent-soft,rgba(20,33,61,.09));border-radius:10px;padding:12px 14px}.pp-contact small{font-size:12px;font-weight:600;opacity:.65}.pp-contact p{margin:0;font-weight:600;overflow-wrap:anywhere;user-select:all}.pp-contact span{font-size:12px;opacity:.7}'
    +'.pp-vf{display:flex;gap:10px;justify-content:space-between;align-items:center;flex-wrap:wrap;font-size:12px}.pp-vf>span{opacity:.65}'
    +'.pp-form fieldset{border:1px solid var(--line,#E3E6EA);border-radius:10px;background:var(--surface,#fff);margin:0;padding:14px;display:flex;flex-direction:column;gap:10px;min-width:0}.pp-form legend{font-weight:700;font-size:14px;padding:0 4px}.pp-form legend small{font-weight:500;font-size:12px;opacity:.65}'
    +'.pp-picks{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(200px,100%),1fr));gap:8px}.pp-pick,.pp-check{display:flex;gap:10px;align-items:flex-start;min-height:44px;cursor:pointer}.pp-pick{border:1px solid var(--line,#E3E6EA);border-radius:10px;padding:10px 12px}'
    +'.pp-pick input,.pp-check input{width:20px;height:20px;margin:2px 0 0;flex:none;accent-color:var(--ps-navy,#14213D)}.pp-pick b,.pp-check b{display:block;font-weight:600;overflow-wrap:anywhere}.pp-pick small,.pp-check small{display:block;font-size:12px;opacity:.7}'
    +'.pp-field{display:flex;flex-direction:column;gap:4px}.pp-field span{font-size:12px;font-weight:600;opacity:.65}.pp-field input{font:inherit;font-size:16px;min-height:44px;border:1px solid var(--line,#E3E6EA);border-radius:10px;padding:0 12px;background:var(--surface,#fff);color:inherit;min-width:0}'
    +'.pp-note{margin:0;font-size:12px;opacity:.7}.pp-submit{justify-content:flex-end}'
    +'.pp-edit{display:flex;flex-direction:column;gap:10px}.pp-edit iframe{width:100%;height:calc(100vh - 170px);height:calc(100dvh - 170px);min-height:520px;border:1px solid var(--line,#E3E6EA);border-radius:10px;background:var(--surface,#fff)}'
    +'.pp-edit-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.pp-edit-bar span{font-size:12px;opacity:.7}'
    /* 3.445 — 폰에서 편집 중(body.pr-edit)엔 커뮤니티 머리(제목 · 찾기 · 탭)를 접는다: «← 프로필 목록» 한 줄 + 편집 칸이 프레임 높이를 쓴다(스크롤은 편집 칸 안 하나) */
    +'@media (max-width:767px){html body.pr-edit #wrap#wrap#wrap .cl-heading,html body.pr-edit #wrap#wrap#wrap .top,html body.pr-edit #wrap#wrap#wrap .pr-src,html body.pr-edit #wrap#wrap#wrap .comm-list .bar,html body.pr-edit #wrap#wrap#wrap .cl-topics,html body.pr-edit #wrap#wrap#wrap #commCount{display:none!important}'
    +'html body.pr-edit #wrap#wrap#wrap{padding-top:10px!important;padding-bottom:10px!important}html body.pr-edit #wrap#wrap#wrap .comm-shell,html body.pr-edit #wrap#wrap#wrap .comm-list,html body.pr-edit #wrap#wrap#wrap #grid{margin-top:0!important;margin-bottom:0!important;padding-top:0!important;padding-bottom:0!important}'
    +'body.pr-edit .pp-edit{gap:8px;height:calc(100vh - 20px);height:calc(100dvh - 20px)}body.pr-edit .pp-edit iframe{flex:1 1 0;height:auto;min-height:0}'
    +'body.pr-edit .pp-edit-bar{flex-wrap:nowrap}body.pr-edit .pp-edit-bar .pp-back{flex:none}body.pr-edit .pp-edit-bar span{flex:1 1 0;min-width:0}}'
    +'.pp-tags .pp-new{background:var(--accent-soft,rgba(20,33,61,.09));border-color:transparent;font-weight:700}'
    +'.pp-car{display:block;font-size:12px;border-top:1px solid var(--line,#E3E6EA);margin-top:6px;padding-top:6px;overflow-wrap:anywhere}'
    +'.pp-view section.pp-jobs h3{display:flex;justify-content:space-between;gap:8px;margin-bottom:10px}.pp-view section.pp-jobs h3 em{font-style:normal;font-weight:500}.pp-view section.pp-jobs ul.pc-tl+ul{margin-top:8px}'
    +(C?C.VIEW_CSS:'')
    +'@media (max-width:640px){.pp-view{padding:14px}.pp-vh .pp-face{width:72px;height:72px}.pp-vt h1{font-size:20px}.pp-strip .pp-row,.pp-submit{width:100%}.pp-strip .pp-btn,.pp-submit .pp-btn{flex:1 1 auto}.pp-tools .pp-row{width:100%}.pp-sel{flex:1 1 0}.pp-sel select{flex:1;min-width:0}}';

  function create(options){
    var doc=options.doc,win=doc.defaultView,D=options.deps,host=doc.getElementById('grid'),count=doc.getElementById('commCount');
    var rows=null,mine=null,loading=null,error=false,missing=false,mode='',sel='',busy=false,seq=0,locals=[],contacts={},upSeed=null;
    var filter={kind:'all',region:'',year:''};
    /* 관리자 신고함의 «프로필 열어 보기»(community.html?pf=<owner>) — 받은 뒤 그 한 장을 연다 */
    var deep=(/[?&]pf=([0-9a-f-]{36})(?:&|$)/.exec(String(win.location&&win.location.search||''))||[])[1]||'';
    if(!doc.getElementById('ps-profiles-css')){var st=doc.createElement('style');st.id='ps-profiles-css';st.textContent=CSS;doc.head.appendChild(st);}
    var diag=null;function note(e){diag=e;}
    function active(){return options.active();}
    function now(){return options.now?options.now():Date.now();}
    function me(){try{var s=D.sess();return s&&s.uid&&s.at?s:null;}catch(e){note(e);return null;}}
    function say(m){try{D.toast(m);}catch(e){note(e);}}
    function api(path,init,auth){return options.fetch(D.base()+path,Object.assign({headers:D.hd(auth)},init||{}));}
    function byOwner(id){if(mine&&mine.owner===id)return mine;for(var i=0;rows&&i<rows.length;i++)if(rows[i].owner===id)return rows[i];return null;}
    /* 3.442 — 같은 내용이면 갈아 끼우지 않는다. 셸의 profilesTab · 칸의 render()(글 목록을 다 받았을 때 · 찾기)가 겹쳐 오는데, 그때마다 통째로 바꾸면
       누르는 사이(down ↔ up) 단추가 새 요소가 되어 click 이 사라지고, 올리기 창에 적던 글도 지워진다(3.434 경기 목록과 같은 뿌리).
       #grid 는 다른 칸도 쓴다 — 넣어 둔 뿌리 하나가 그대로 있을 때만 건너뛴다(칸을 떠나면 잊는다). */
    var putHTML='',putRoot=null;
    function put(html){
      if(html===putHTML&&putRoot&&host.firstChild===putRoot&&host.lastChild===putRoot)return;
      host.innerHTML=html;putHTML=html;putRoot=host.firstChild||null;
    }
    function room(){doc.body.classList[mode==='edit'?'add':'remove']('pr-edit');}   /* 3.445 — 편집 중일 때만(폰에서 머리 접기) */
    function status(msg,retry,make){put('<div class="pp"><div class="pp-status" role="status"><p>'+esc(msg)+'</p>'+(retry?'<button type="button" class="pp-btn" data-pp-retry>다시 시도</button>':'')
      +(make?'<button type="button" class="pp-btn" data-pp-edit>프로필 만들기 · 고치기</button>':'')+'</div></div>');if(count)count.textContent='';}
    /* 이 기기의 프로필(프로필 앱이 적은 것) — 읽기만 */
    function readLocals(){
      var P=win.PSProfileApp,s=me(),key=(P?P.PREFIX:'ps_profiles_v1:')+((s&&s.uid)||'guest');
      return Promise.resolve().then(function(){return win.storage&&win.storage.get?win.storage.get(key):null;}).then(function(v){locals=P?P.norm(v&&v.value):[];},function(e){note(e);locals=[];});
    }
    function get(path,auth){
      return api(path,null,auth).then(function(r){if(r.status===401&&auth)return api(path,null,null);return r;});
    }
    function load(force){
      if(loading)return loading;
      error=false;missing=false;if(force)rows=null;
      var s=me(),my=seq;
      loading=get('/rest/v1/ps_comm_profiles?select='+LIST_COLS+'&order=updated_at.desc&limit=200',s&&s.at).then(function(r){if(r.status===404){missing=true;return [];}if(!r.ok)throw Error('profiles');return r.json();}).then(function(list){
        rows=rowsRead(list);mine=null;
        if(deep&&UUID.test(deep)){var want=deep;deep='';if(rows.some(function(r){return r.owner===want;})){mode='view';sel=want;}}
        if(!s||missing)return;
        mine=rows.filter(function(r){return r.owner===s.uid;})[0]||null;
        if(mine)return;
        return api('/rest/v1/ps_comm_profiles?select='+LIST_COLS+'&owner=eq.'+encodeURIComponent(s.uid),null,s.at).then(function(r){return r.ok?r.json():[];}).then(function(x){mine=rowsRead(x)[0]||null;},note);
      }).catch(function(e){note(e);error=true;}).then(readLocals).then(function(){loading=null;if(active()&&my===seq&&mode!=='edit')paint();});
      return loading;
    }
    function loadFull(id){
      var r=byOwner(id),s=me();if(!r||r.full)return;
      get('/rest/v1/ps_comm_profiles?select='+LIST_COLS+',body,photo&owner=eq.'+encodeURIComponent(id),s&&s.at).then(function(x){if(!x.ok)throw Error('one');return x.json();}).then(function(x){
        var f=rowsRead(x)[0];if(!f)throw Error('gone');
        r.body=f.body;r.photo=f.photo;r.jobs=f.jobs;r.lic=f.lic;r.full=true;
      }).catch(function(e){note(e);r.full=true;r.failed=true;}).then(function(){if(active()&&mode==='view'&&sel===id)paint();});
    }
    function paint(){
      if(!host)return;
      doc.body.classList.add('pr-profiles');room();
      if(mode==='edit')return;
      if(missing)return status('프로필 칸을 준비하고 있습니다. 만들기와 PDF는 지금도 쓸 수 있습니다.',false,true);
      if(error&&!rows)return status('프로필을 불러오지 못했습니다.',true,true);
      if(!rows){status('불러오는 중…');load();return;}
      var s=me();
      if(mode==='view'){
        var r=byOwner(sel);if(!r){mode='';return paint();}
        if(!r.full)loadFull(sel);
        put(viewHTML(r,{login:!!s,own:!!(s&&s.uid===r.owner),contact:contacts[sel]||'',loading:!r.full}));if(count)count.textContent='';return;
      }
      if(mode==='up'){put(formHTML(locals,upSeed));if(count)count.textContent='';return;}
      var q=options.query?options.query():'',shown=order(select(rows,{kind:filter.kind,region:filter.region,year:filter.year,q:q},now()),now()),all=select(rows,null,now());
      var fresh=shown.filter(function(r){return isNew(r,now());}).length;
      put(listHTML({filter:filter,shown:shown,any:all.length>0,years:yearsOf(rows,now()),mine:mine,login:!!s,local:locals.length,now:now()}));
      if(count)count.textContent=!all.length?'':fresh?'프로필 '+shown.length+'개 · 이번 주 새로 '+fresh:'프로필 '+shown.length+'개';
    }
    function focusTop(){try{var h=host.querySelector('h1,h2');if(h&&mode==='view')h.focus({preventScroll:true});win.scrollTo(0,0);}catch(e){note(e);}}
    function go(m,id){mode=m;sel=id||'';paint();focusTop();}
    function needLogin(msg){say(msg);}
    function startUp(){
      if(!me())return needLogin('로그인하면 프로필을 올릴 수 있습니다');
      readLocals().then(function(){
        var m=mine,pid='';
        if(m)locals.forEach(function(p){if(!pid&&cut(p.f&&p.f.name,40)===m.name&&p.kind===m.kind)pid=p.id;});
        upSeed=m?{pid:pid,status:m.status,want:m.want,regions:m.regions.slice(),show:{year:!!m.birth_year,photo:true,detail:true,contact:m.has_contact}}:{regions:[],show:{}};
        go('up');
      });
    }
    function startEdit(){
      mode='edit';room();
      put('<div class="pp pp-edit"><div class="pp-edit-bar"><button type="button" class="pp-back" data-pp-back>← 프로필 목록</button><span>만든 프로필은 이 기기에 저장됩니다. 커뮤니티에는 «올리기»를 눌러야 보입니다.</span></div>'
        +'<iframe title="프로필 만들기" src="profile.html"></iframe></div>');
      if(count)count.textContent='';win.scrollTo(0,0);
    }
    function flushEdit(){
      var f=host&&host.querySelector('.pp-edit iframe');
      try{var w=f&&f.contentWindow;if(w&&typeof w.psFlushPending==='function')return Promise.resolve(w.psFlushPending()).catch(note);}catch(e){note(e);}
      return Promise.resolve();
    }
    function back(){
      if(mode==='edit')return flushEdit().then(readLocals).then(function(){go('');});
      go('');
    }
    function submit(form){
      var s=me();if(!s)return needLogin('로그인하면 프로필을 올릴 수 있습니다');
      if(busy)return;
      var v=function(n){var el=form.querySelector('[name="'+n+'"]:checked');return el?el.value:'';},on=function(n){var el=form.querySelector('input[name="'+n+'"]');return !!(el&&el.checked);};
      var pid=v('pid'),p=locals.filter(function(x){return x.id===pid;})[0];
      if(!p)return say('올릴 프로필을 골라 주세요');
      var regs=[].map.call(form.querySelectorAll('[data-pp-reg][aria-pressed="true"]'),function(b){return b.getAttribute('data-pp-reg');});
      var want=form.querySelector('[name="want"]');
      var row=pubFrom(p,{status:v('status'),want:want?want.value:'',regions:regs,show:{year:on('year'),photo:on('photo'),detail:on('detail'),contact:on('contact')},consent:on('consent')});
      var why=check(row);if(why)return say(why);
      if(on('contact')&&!row.contact)return say('프로필에 연락처를 적은 뒤 올려 주세요');
      busy=true;var btn=form.querySelector('[data-pp-submit]');if(btn)btn.disabled=true;
      var body=JSON.stringify(row),pre={Prefer:'return=minimal'};
      var send=function(patch){return options.fetch(D.base()+'/rest/v1/ps_comm_profiles'+(patch?'?owner=eq.'+encodeURIComponent(s.uid):''),{method:patch?'PATCH':'POST',headers:Object.assign({},D.hd(s.at),pre),body:body});};
      send(!!mine).then(function(r){return r.status===409&&!mine?send(true):r;}).then(function(r){
        if(r.status===401)throw Error('auth');if(!r.ok)throw Error('save');
        contacts={};say('프로필을 올렸습니다 · 90일 동안 보입니다');mode='';rows=null;return load(true);
      }).catch(function(e){note(e);say(e&&e.message==='auth'?'로그인이 만료됐습니다 · 다시 로그인해 주세요':'올리지 못했습니다 · 잠시 뒤 다시 해 주세요');if(btn)btn.disabled=false;}).then(function(){busy=false;});
    }
    function takeDown(){
      var s=me();if(!s||!mine||busy)return;
      if(!win.confirm('올린 프로필을 커뮤니티에서 내릴까요? 이 기기의 프로필은 그대로 남습니다.'))return;
      busy=true;
      api('/rest/v1/ps_comm_profiles?owner=eq.'+encodeURIComponent(s.uid),{method:'DELETE'},s.at).then(function(r){if(!r.ok)throw Error('down');say('프로필을 내렸습니다');mode='';return load(true);})
        .catch(function(e){note(e);say('내리지 못했습니다 · 잠시 뒤 다시 해 주세요');}).then(function(){busy=false;});
    }
    function showContact(){
      var s=me(),id=sel;if(!s)return needLogin('로그인하면 연락처를 볼 수 있습니다');
      api('/rest/v1/rpc/ps_comm_profile_contact',{method:'POST',body:JSON.stringify({p_owner:id})},s.at).then(function(r){if(!r.ok)throw Error('contact');return r.json();}).then(function(v){
        if(typeof v!=='string'||!v)throw Error('empty');contacts[id]=v.slice(0,160);if(active()&&mode==='view'&&sel===id)paint();
      }).catch(function(e){note(e);say('연락처를 불러오지 못했습니다');});
    }
    function report(){
      var s=me(),id=sel;
      if(!win.confirm('이 프로필을 신고할까요? 운영자가 확인합니다.'))return;
      api('/rest/v1/ps_comm_reports',{method:'POST',body:JSON.stringify({pub_id:'pf:'+id,reporter:(s&&s.uid)||null,reason:''})},s&&s.at).then(function(r){say(r.ok?'신고를 접수했습니다':'신고하지 못했습니다 · 잠시 뒤 다시 해 주세요');},function(e){note(e);say('신고하지 못했습니다 · 잠시 뒤 다시 해 주세요');});
    }
    function script(src){return new Promise(function(ok,no){var el=doc.createElement('script');el.src=src;el.onload=ok;el.onerror=no;doc.head.appendChild(el);});}
    function pdf(){
      var r=byOwner(sel),P=win.PSProfileApp;if(!r||!r.full||!P)return;
      Promise.resolve(win.PSPdfExport||script('pdf-export.js')).then(function(){
        var p=paperOf(r);
        win.PSPdfExport.open({title:P.title(p)+' — PDF',html:P.docHTML(p),fname:r.name+'_프로필',land:false,note:false,pages:{sel:'.a4',land:function(){return false;}}});
      }).catch(function(e){note(e);say('한 장으로 열지 못했습니다');});
    }
    host.addEventListener('click',function(e){
      if(!active())return;
      var b=e.target.closest('button');if(!b||!host.contains(b))return;
      var a=function(n){return b.getAttribute(n);};
      if(b.hasAttribute('data-pp-retry'))load(true),status('불러오는 중…');
      else if(b.hasAttribute('data-pp-kind')){filter.kind=a('data-pp-kind');paint();}
      else if(b.hasAttribute('data-pp-open')){contacts[a('data-pp-open')]=contacts[a('data-pp-open')]||'';go('view',a('data-pp-open'));}
      else if(b.hasAttribute('data-pp-back'))back();
      else if(b.hasAttribute('data-pp-edit'))startEdit();
      else if(b.hasAttribute('data-pp-up'))startUp();
      else if(b.hasAttribute('data-pp-down'))takeDown();
      else if(b.hasAttribute('data-pp-contact'))showContact();
      else if(b.hasAttribute('data-pp-report'))report();
      else if(b.hasAttribute('data-pp-pdf'))pdf();
      else if(b.hasAttribute('data-pp-reg')){
        var on=a('aria-pressed')==='true';
        if(!on&&host.querySelectorAll('[data-pp-reg][aria-pressed="true"]').length>=3)return say('활동 지역은 세 곳까지 고를 수 있습니다');
        b.setAttribute('aria-pressed',on?'false':'true');
      }
    });
    host.addEventListener('change',function(e){
      if(!active())return;var t=e.target;
      if(t.hasAttribute&&t.hasAttribute('data-pp-region')){filter.region=t.value;paint();}
      else if(t.hasAttribute&&t.hasAttribute('data-pp-year')){filter.year=t.value;paint();}
    });
    host.addEventListener('submit',function(e){var f=e.target;if(!active()||!f.hasAttribute||!f.hasAttribute('data-pp-form'))return;e.preventDefault();submit(f);});
    return {
      render:function(){if(mode==='edit'&&host.querySelector('.pp-edit iframe')){doc.body.classList.add('pr-profiles');room();return;}if(mode==='edit')mode='';paint();},
      leave:function(){if(mode==='edit'){flushEdit();mode='';}doc.body.classList.remove('pr-profiles');room();seq++;putHTML='';putRoot=null;},
      open:function(m){if(m==='edit')startEdit();else if(m==='up')startUp();else go('');},
      state:function(){return {mode:mode,sel:sel,filter:filter,rows:rows?rows.length:null,mine:mine?{owner:mine.owner,hidden:mine.hidden,live:live(mine,now())}:null,locals:locals.length,busy:busy,error:error,missing:missing,diag:diag?String(diag&&diag.message||diag):''};}
    };
  }
  return {REGIONS:REGIONS,BODY:BODY,LIST_COLS:LIST_COLS,create:create,pubFrom:pubFrom,check:check,rowsRead:rowsRead,live:live,select:select,order:order,isNew:isNew,yearsOf:yearsOf,birthYear:birthYear,statusLabel:statusLabel,dayLabel:dayLabel,
    cardHTML:cardHTML,listHTML:listHTML,viewHTML:viewHTML,formHTML:formHTML,stripHTML:stripHTML,paperOf:paperOf};
});
