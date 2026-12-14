/* 3.440 — 프로필 «경력 칸»(사용자 12/13 «링크드인처럼 커뮤니티에 올릴 수 있게» → 목업 «경력 칸 · 새로 올라온 프로필» → «연도는 꼭, 월은 선택»).
   줄글 «2023~ 프로세스FC U15 GK 코치» 대신 줄 하나 = 팀 · 역할 · 시작 · 끝(또는 «지금»). 기간은 앱이 센다(«3년 10개월»).
   · 저장: 프로필 앱의 한 장(p.jobs — 이 기기 IndexedDB `ps_profiles_v1:`)과 커뮤니티에 올린 줄의 body(같은 열쇠) — 새 저장 키 · 서버 칸 없음.
     열쇠는 종류마다 GROUPS — 코치 «지도 경력»(coachJobs) · «선수 경력»(playJobs), 선수 «경력»(teams).
   · 날짜: 'YYYY' 또는 'YYYY-MM'(월은 고르지 않아도 된다) · 끝은 그 꼴 또는 'now'. 월이 없으면 시작은 1월 · 끝은 12월로 센다.
   · 예전 줄글(coaching · playing)은 지우지 않는다 — 화면 · 종이에 줄 아래 그대로 보이고, 고칠 때 «줄마다 경력으로 옮기기»(fromText)로 옮긴다.
   · 순수 셈 + HTML 글자만(DOM · 저장 없음). 글은 모두 esc 를 지난다. 팀 로고 · 엠블럼은 쓰지 않는다(첫 글자만). */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSProfileCareer=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  var MAX=12,FRESH_MS=7*864e5,Y0=1950;
  /* [열쇠, 이름표, 역할 칸 이름, 예전 줄글 칸(코치), 도움말] — 선수는 «경력»을 «수상 · 대회» 칸 앞에 둔다 */
  var GROUPS={
    player:[{k:'teams',label:'경력',role:'포지션',text:'',before:'career',ph:'예: OO중학교 축구부',rph:'예: RB'}],
    coach:[{k:'coachJobs',label:'지도 경력',role:'역할',text:'coaching',ph:'예: OO중학교 축구부',rph:'예: GK 코치'},
      {k:'playJobs',label:'선수 경력',role:'포지션',text:'playing',ph:'예: OO FC',rph:'예: 골키퍼'}]
  };
  var NOW_W='지금',YR='년',MO='개월';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function cut(v,n){return String(v==null?'':v).replace(/\s+/g,' ').trim().slice(0,n);}
  function groups(kind){return GROUPS[kind==='coach'?'coach':'player'];}
  /* 'YYYY' · 'YYYY-MM' 만 받는다(1950 ~ 내년) */
  function okDate(s,now){
    var m=/^(\d{4})(?:-(\d{2}))?$/.exec(String(s||'').trim());if(!m)return '';
    var y=+m[1],mo=m[2]?+m[2]:0,top=new Date(now||Date.now()).getFullYear()+1;
    if(y<Y0||y>top||(m[2]&&(mo<1||mo>12)))return '';
    return m[2]?y+'-'+m[2]:String(y);
  }
  function idx(d,end){var y=+d.slice(0,4),m=d.length>4?+d.slice(5,7):(end?12:1);return y*12+m-1;}
  function todayIdx(now){var t=new Date(now||Date.now());return t.getFullYear()*12+t.getMonth();}
  /* 이 기기 사본 — 쓰는 중인 줄(팀이나 해가 아직 없는 줄)도 남긴다. 빈 줄만 버린다 */
  function shape(r,now){r=r&&typeof r==='object'?r:{};return {team:cut(r.team,40),role:cut(r.role,40),from:okDate(r.from,now),to:r.to==='now'?'now':okDate(r.to,now)};}
  function keep(rows,now){
    return (Array.isArray(rows)?rows:[]).filter(function(r){return r&&typeof r==='object';}).map(function(r){return shape(r,now);})
      .filter(function(r){return r.team||r.role||r.from||r.to;}).slice(0,MAX);
  }
  /* 보이고 · 올리는 줄 — 팀과 시작 해가 있어야 한다. 끝이 시작보다 앞이면 바꾼다 */
  function ready(rows,now){
    return keep(rows,now).filter(function(r){return r.team&&r.from;}).map(function(r){
      if(r.to&&r.to!=='now'&&idx(r.to,true)<idx(r.from,false)){var t=r.to;r.to=r.from;r.from=t;}
      return r;
    });
  }
  function keepAll(kind,src,now){var o={};src=src&&typeof src==='object'?src:{};groups(kind).forEach(function(g){var v=keep(src[g.k],now);if(v.length)o[g.k]=v;});return o;}
  function readyAll(kind,src,now){var o={};src=src&&typeof src==='object'?src:{};groups(kind).forEach(function(g){var v=ready(src[g.k],now);if(v.length)o[g.k]=v;});return o;}
  /* 그 줄의 개월 수(양 끝 포함) — 끝이 없으면 null */
  function range(r,now){
    if(!r||!r.from||!r.to)return null;
    var a=idx(r.from,false),b=r.to==='now'?todayIdx(now):Math.min(idx(r.to,true),todayIdx(now));
    return b>=a?[a,b]:null;
  }
  function months(r,now){var g=range(r,now);return g?g[1]-g[0]+1:null;}
  /* 겹친 기간은 한 번만 센다 */
  function total(rows,now){
    var gs=(rows||[]).map(function(r){return range(r,now);}).filter(Boolean).sort(function(a,b){return a[0]-b[0];}),n=0,cur=null;
    gs.forEach(function(g){if(!cur||g[0]>cur[1]+1){if(cur)n+=cur[1]-cur[0]+1;cur=[g[0],g[1]];}else if(g[1]>cur[1])cur[1]=g[1];});
    if(cur)n+=cur[1]-cur[0]+1;return n;
  }
  function dur(n){if(!n||n<1)return '';var y=Math.floor(n/12),m=n%12,out=[];if(y)out.push(y+YR);if(m)out.push(m+MO);return out.join(' ');}
  function dateLabel(d){return d.length>4?d.slice(0,4)+'.'+(+d.slice(5,7)):d;}
  function span(r){if(!r||!r.from)return '';var a=dateLabel(r.from);if(!r.to)return a;return a+' – '+(r.to==='now'?NOW_W:dateLabel(r.to));}
  function teams(rows){var s={};(rows||[]).forEach(function(r){if(r.team)s[r.team.toLowerCase()]=1;});return Object.keys(s).length;}
  /* 목록 카드 한 줄 — «지도 경력 7년 10개월 · 팀 2곳 · AFC B» */
  function summary(kind,jobs,lic,now){
    var g=groups(kind)[0],rows=ready(jobs&&jobs[g.k],now),parts=[];
    if(rows.length){var t=dur(total(rows,now));if(t)parts.push(g.label+' '+t);parts.push('팀 '+teams(rows)+'곳');}
    var l=cut(String(lic||'').split(/\r?\n/)[0].replace(/^\s*(?:\d+[.)]|[-•·])\s*/,''),24);if(l&&kind==='coach')parts.push(l);
    return parts.join(' · ');
  }
  function initial(t){var c=String(t||'').trim().charAt(0);return c?c.toUpperCase():'·';}
  /* 화면(커뮤니티 한 장) — 줄 하나 = 첫 글자 칸 + 팀 · 역할(지금) · 기간 */
  function timelineHTML(rows,now){
    rows=ready(rows,now);if(!rows.length)return '';
    return '<ul class="pc-tl">'+rows.map(function(r){
      var n=months(r,now);
      return '<li><span class="pc-lg" aria-hidden="true">'+esc(initial(r.team))+'</span><span class="pc-tx"><b>'+esc(r.team)+'</b>'
        +'<span class="pc-r">'+esc(r.role)+(r.to==='now'?'<i class="pc-now">'+NOW_W+'</i>':'')+'</span>'
        +'<span class="pc-d">'+esc(span(r)+(n?' · '+dur(n):''))+'</span></span></li>';
    }).join('')+'</ul>';
  }
  /* 종이(A4) — 기간 | 팀 · 역할 */
  function sheetHTML(rows,now){
    rows=ready(rows,now);if(!rows.length)return '';
    return '<table class="pc-tb"><tbody>'+rows.map(function(r){return '<tr><td>'+esc(span(r))+'</td><td>'+esc([r.team,r.role].filter(Boolean).join(' · '))+'</td></tr>';}).join('')+'</tbody></table>';
  }
  /* 예전 줄글 한 줄 → 줄 하나(해를 못 찾으면 팀 칸에 그대로 · 시작은 비움) */
  var ROLE=/\s+((?:(?:GK|골키퍼|피지컬|수석|전술|분석|코디네이터|유소년)\s*)?(?:코치|감독|트레이너|분석관|주장)|골키퍼|(?:GK|DF|MF|FW|CB|LB|RB|LWB|RWB|LCB|RCB|CM|DM|AM|LM|RM|LW|RW|ST|CF)(?:\s*[·,/]\s*(?:GK|DF|MF|FW|CB|LB|RB|CM|DM|AM|LM|RM|LW|RW|ST|CF))*)$/;
  function d2(y,m){return m?y+'-'+(m<10?'0':'')+(+m):String(y);}
  var DATE='(\\d{4})(?:\\s*[./-]\\s*(\\d{1,2})(?!\\d))?',TO='(?:\\s*([~–—-])\\s*(?:'+DATE+'|('+String.fromCharCode(0xD604,0xC7AC)+'|'+NOW_W+'|now))?)?';
  var HEAD=new RegExp('^'+DATE+TO+'(?:\\s+|$)(.*)$','i'),TAIL=new RegExp('^(.*?)\\s*\\(?\\s*'+DATE+TO+'\\s*\\)?$','i');
  function fromLine(line,now){
    var s=String(line||'').replace(/^\s*(?:\d+[.)]\s+|[•·]\s*|-\s+)/,'').trim();if(!s)return null;
    var r={team:'',role:'',from:'',to:''},rest=s,g=null,m=HEAD.exec(s);
    if(m){g=[m[1],m[2],m[3],m[4],m[5],m[6]];rest=m[7]||'';}
    else if((m=TAIL.exec(s))&&m[2]){g=[m[2],m[3],m[4],m[5],m[6],m[7]];rest=m[1]||'';}
    if(g){
      r.from=okDate(d2(g[0],g[1]),now);
      if(g[3])r.to=okDate(d2(g[3],g[4]),now);else if(g[5]||g[2])r.to='now';else if(r.from)r.to=r.from;
    }
    rest=rest.replace(/^[\s:,·-]+|[\s:,·-]+$/g,'');
    var m=ROLE.exec(' '+rest);
    if(m&&m.index>0){r.role=cut(m[1],40);rest=(' '+rest).slice(0,m.index).trim();}
    r.team=cut(rest,40);
    if(!r.team&&!r.from)return null;
    if(!r.from&&!r.role)return null; /* 해도 직책도 없는 줄(«패스가 좋다»)은 경력이 아니다 — 글로 남긴다 */
    return r;
  }
  function fromText(text,now){return String(text||'').split(/\r?\n/).map(function(l){return fromLine(l,now);}).filter(Boolean);}
  function fresh(created,now){var t=Date.parse(created||''),n=now||Date.now();return !!t&&t<=n+6e4&&n-t<FRESH_MS;}

  /* 프로필 앱의 적는 칸 — 줄마다 팀 · 역할 · 시작(해 · 월) · 끝(해 · 월 · 지금). 고르개라 한글 조합과 상관없다 */
  function yearOpts(sel,now,ph){var top=new Date(now||Date.now()).getFullYear()+1,h='<option value="">'+esc(ph)+'</option>';for(var y=top;y>=Y0;y--)h+='<option value="'+y+'"'+(String(y)===sel?' selected':'')+'>'+y+'</option>';return h;}
  var MONTHS=['1월','2월','3월','4월','5월','6월','7월','8월','9월','10월','11월','12월'];
  function monthOpts(sel){var h='<option value="">월</option>';for(var m=1;m<=12;m++){var v=(m<10?'0':'')+m;h+='<option value="'+v+'"'+(v===sel?' selected':'')+'>'+MONTHS[m-1]+'</option>';}return h;}
  function editorHTML(g,rows,legacy,now){
    rows=(Array.isArray(rows)?rows:[]).slice(0,MAX).map(function(r){return shape(r,now);});var h='<div class="pc-ed" data-jg="'+g.k+'"><div class="pc-ed-h"><b>'+esc(g.label)+'</b><small>최근 것부터 · 월은 비워도 됩니다</small></div>';
    if(legacy)h+='<div class="pc-old"><p><b>예전에 적은 글</b> — 지우지 않고 그대로 둡니다.</p><textarea data-f="'+g.text+'" maxlength="1200" aria-label="'+esc(g.label)+'">'+esc(legacy)+'</textarea>'
      +'<button type="button" class="pf-btn" data-jconv="'+g.k+'">줄마다 경력으로 옮기기</button></div>';
    rows.forEach(function(r,i){
      var fy=r.from.slice(0,4),fm=r.from.slice(5,7),now2=r.to==='now',ty=now2?'':r.to.slice(0,4),tm=now2?'':r.to.slice(5,7),at=' data-j="'+g.k+'" data-i="'+i+'"';
      h+='<div class="pc-row"'+at+'>'
        +'<label class="pc-fl"><span>팀 · 소속</span><input type="text" data-c="team"'+at+' maxlength="40" value="'+esc(r.team)+'" placeholder="'+esc(g.ph)+'"></label>'
        +'<label class="pc-fl"><span>'+esc(g.role)+'</span><input type="text" data-c="role"'+at+' maxlength="40" value="'+esc(r.role)+'" placeholder="'+esc(g.rph)+'"></label>'
        +'<div class="pc-per"><select data-c="fy"'+at+' aria-label="시작 연도">'+yearOpts(fy,now,'연도')+'</select><select data-c="fm"'+at+' aria-label="시작 월">'+monthOpts(fm)+'</select><span aria-hidden="true">–</span>'
        +'<select data-c="ty"'+at+' aria-label="끝 연도"'+(now2?' disabled':'')+'>'+yearOpts(ty,now,'연도')+'</select><select data-c="tm"'+at+' aria-label="끝 월"'+(now2?' disabled':'')+'>'+monthOpts(tm)+'</select>'
        +'<label class="pc-now-c"><input type="checkbox" data-c="now"'+at+(now2?' checked':'')+'>지금</label>'
        +'<span class="pc-tools"><button type="button" class="pf-btn" data-jmove="-1"'+at+' aria-label="위로"'+(i?'':' disabled')+'>↑</button><button type="button" class="pf-btn" data-jmove="1"'+at+' aria-label="아래로"'+(i<rows.length-1?'':' disabled')+'>↓</button>'
        +'<button type="button" class="pf-btn" data-jdel'+at+'>지우기</button></span></div></div>';
    });
    h+=rows.length<MAX?'<button type="button" class="pc-add" data-jadd="'+g.k+'">＋ 경력 더하기</button>':'';
    return h+'</div>';
  }
  /* 적는 칸의 한 칸이 바뀌었을 때 그 줄을 고친다(순수) — c: team · role · fy · fm · ty · tm · now */
  function edit(rows,i,c,v,now){
    rows=Array.isArray(rows)?rows:[];var r=rows[i];if(!r)return rows;
    var f=(r.from||'').slice(0,4),fm=(r.from||'').slice(5,7),t=r.to==='now'?'':(r.to||'').slice(0,4),tm=r.to==='now'?'':(r.to||'').slice(5,7);
    if(c==='team'||c==='role')r[c]=String(v||'').slice(0,40);
    else if(c==='fy'||c==='fm'){if(c==='fy')f=v;else fm=v;r.from=f?okDate(f+(fm?'-'+fm:''),now):'';}
    else if(c==='ty'||c==='tm'){if(c==='ty')t=v;else tm=v;r.to=t?okDate(t+(tm?'-'+tm:''),now):'';}
    else if(c==='now')r.to=v?'now':'';
    return rows;
  }
  var VIEW_CSS='ul.pc-tl{list-style:none;margin:0;padding:0}ul.pc-tl>li{display:grid;grid-template-columns:40px minmax(0,1fr);gap:12px;position:relative;padding:0 0 16px}ul.pc-tl>li:last-child{padding-bottom:4px}'
    +'ul.pc-tl>li:not(:last-child):before{content:"";position:absolute;left:20px;top:46px;bottom:6px;width:1px;background:var(--line,#E3E6EA)}'
    +'.pc-lg{width:40px;height:40px;border-radius:10px;background:var(--accent-soft,rgba(20,33,61,.09));display:grid;place-items:center;font-weight:700;font-size:16px}'
    +'.pc-tx{display:flex;flex-direction:column;min-width:0}.pc-tx b{font-size:16px;font-weight:700;overflow-wrap:anywhere}.pc-r{overflow-wrap:anywhere}.pc-d{font-size:12px;opacity:.7}'
    +'.pc-now{font-style:normal;display:inline-block;border:1px solid currentColor;border-radius:999px;padding:0 6px;font-size:12px;font-weight:600;line-height:18px;margin-left:6px;vertical-align:1px}';
  var SHEET_CSS='.pc-tb{width:100%;border-collapse:collapse;margin:0 0 6px}.pc-tb td{padding:4px 0;border-bottom:1px solid #EEF0F3;vertical-align:top;overflow-wrap:anywhere}.pc-tb td:first-child{width:128px;color:#6B7380;white-space:nowrap;padding-right:12px}';
  var EDIT_CSS='.pc-ed{grid-column:1/-1;display:flex;flex-direction:column;gap:10px;margin:4px 0 6px;padding-top:8px;border-top:1px solid var(--line)}'
    +'.pc-ed-h{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}.pc-ed-h b{font-size:var(--t-6,16px);font-weight:800}.pc-ed-h small{font-size:var(--t-3,12px);color:var(--ink2)}'
    +'.pc-old{background:#FFF7E0;border:1px solid #E9D9A6;border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}.pc-old p{margin:0;font-size:var(--t-4,13px)}'
    +'.pc-old textarea{width:100%;font:inherit;color:inherit;background:#fff;border:1px solid var(--line);border-radius:9px;padding:8px 11px;min-height:64px;resize:vertical}.pc-old .pf-btn{align-self:flex-start}'
    +'body.fmdark .pc-old{background:#2B2616;border-color:#5A4D22}body.fmdark .pc-old textarea{background:var(--panel2)}'
    +'.pc-row{border:1px solid var(--line);border-radius:10px;padding:10px;display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:8px 10px;background:var(--panel)}'
    +'.pc-fl{display:flex;flex-direction:column;gap:4px;min-width:0}.pc-fl span{font-size:var(--t-3,12px);color:var(--ink2);font-weight:600}'
    +'.pc-row input[type=text],.pc-row select{font:inherit;font-size:16px;color:inherit;background:var(--panel2);border:1px solid var(--line);border-radius:9px;min-height:44px;padding:0 10px;min-width:0;width:100%}'
    +'.pc-per{grid-column:1/-1;display:flex;gap:6px;align-items:center;flex-wrap:wrap}.pc-per select{width:auto;flex:0 1 96px}.pc-per select[disabled]{opacity:.45}'
    +'.pc-now-c{display:inline-flex;align-items:center;gap:6px;min-height:44px;font-weight:600;padding:0 4px;cursor:pointer}.pc-now-c input{width:20px;height:20px;margin:0;accent-color:var(--navy)}'
    +'.pc-tools{margin-left:auto;display:flex;gap:6px}.pc-tools .pf-btn{min-height:44px;min-width:44px}'
    +'.pc-add{width:100%;min-height:44px;border:1px dashed var(--line);border-radius:10px;background:var(--panel2);font:inherit;font-weight:700;color:inherit;cursor:pointer}'
    +'@media(max-width:700px){.pc-row{grid-template-columns:minmax(0,1fr)}'
    /* 폰: 시작 해 · 월 / 끝 해 · 월 · 지금 — 두 줄 */
    +'.pc-per{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:6px}.pc-per select{width:100%}.pc-per>span[aria-hidden]{display:none}.pc-per [data-c="ty"]{grid-column:1}.pc-tools{grid-column:1/-1;justify-self:end;margin-left:0}}';
  return {GROUPS:GROUPS,MAX:MAX,groups:groups,okDate:okDate,keep:keep,ready:ready,keepAll:keepAll,readyAll:readyAll,months:months,total:total,dur:dur,span:span,teams:teams,
    summary:summary,timelineHTML:timelineHTML,sheetHTML:sheetHTML,fromLine:fromLine,fromText:fromText,fresh:fresh,editorHTML:editorHTML,edit:edit,
    VIEW_CSS:VIEW_CSS,SHEET_CSS:SHEET_CSS,EDIT_CSS:EDIT_CSS};
});
