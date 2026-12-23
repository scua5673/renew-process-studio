/* ══ 3.441 · 하루 일과 — 팀 운영 › 오늘 맨 위 · 선수 IDP 홈 맨 위 ═══════════════════════
   사용자: "주간 세부일정을 팀운영에 넣게 … 들어갔을 때 바로 뜨게 해서 선수들 코치들이 한눈에".
   ⓐ 훈련 · 경기 · OFF 줄은 팀 일정에서 **읽기만** 한다(derivedOf — 화면이 넘겨준다). 다시 적지 않는다.
   ⓑ 그 앞뒤의 생활 줄(소집 · 식사 · 점호 · 소등)만 여기서 적는다 — {t:'13:40', w:'운동장 소집', n:'비고', g:'조'}.
   ⓒ 저장은 팀 공지 문서(cs_team_notice_v1)의 `routine` 칸. 새 동기화 키를 만들지 않는다 —
      공지와 같은 길(코치가 쓰고 선수 앱이 그대로 읽는다 · 서버 범위 'team')을 이미 타고 있다.
      공지 쪽 코드(ntcLoad · ntcSave)는 문서를 통째로 읽고 쓰므로 이 칸을 지우지 않는다.
   ⓓ 앱은 거울이다 — 비어 있으면 선수 화면엔 자리를 만들지 않는다. 재촉 없음.
   ⓔ 저장은 «저장» 단추 한 번(지연 저장 없음 — 2.395 의 세 길을 이을 일이 없다). */
(function(root){
  'use strict';
  var KEY='cs_team_notice_v1', MAX_ROWS=24, KEEP_DAYS=60, DOW=['일','월','화','수','목','금','토'];

  function warn(m,e){ if(root.console&&root.console.warn)root.console.warn(m,e); }
  /* ── 순수 함수 ── */
  function esc(v){ return String(v==null?'':v).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function pad(n){ return (n<10?'0':'')+n; }
  function iso(d){ return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
  function dateOf(s){ var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s||'')); return m?new Date(+m[1],+m[2]-1,+m[3]):null; }
  function addDays(s,n){ var d=dateOf(s); d.setDate(d.getDate()+n); return iso(d); }
  function mondayOf(s){ var d=dateOf(s); return addDays(s,-((d.getDay()+6)%7)); }
  function normTime(v){ var m=/^\s*(\d{1,2})\s*[:：.]\s*(\d{2})\s*$/.exec(String(v==null?'':v)); if(!m)return ''; var h=+m[1],mi=+m[2]; return (h>24||mi>59||(h===24&&mi))?'':pad(h)+':'+pad(mi); }
  /* 자정 넘긴 시각(00:00 ~ 04:59)은 그날의 끝이다 — 소등 00:30 이 맨 위로 올라가지 않게(2.4xx 루틴의 같은 함정) */
  function minOf(t){ var m=/^(\d{2}):(\d{2})$/.exec(t||''); if(!m)return 1e9; var h=+m[1]; return (h<5?h+24:h)*60+(+m[2]); }
  function cleanRow(r){
    r=r||{}; var w=String(r.w==null?'':r.w).replace(/\s+/g,' ').trim().slice(0,60);
    if(!w)return null;
    var o={t:normTime(r.t),w:w}, n=String(r.n==null?'':r.n).replace(/\s+/g,' ').trim().slice(0,40), g=String(r.g==null?'':r.g).replace(/\s+/g,' ').trim().slice(0,16);
    var gk=String(r.gk==null?'':r.gk).trim().slice(0,40);
    if(n)o.n=n; if(g)o.g=g; if(g&&gk)o.gk=gk; return o;
  }
  function cleanRows(a){ return (Array.isArray(a)?a:[]).map(cleanRow).filter(Boolean).slice(0,MAX_ROWS); }
  function sortRows(a){ return a.map(function(r,i){ return {r:r,i:i}; }).sort(function(x,y){ return minOf(x.r.t)-minOf(y.r.t)||x.i-y.i; }).map(function(x){ return x.r; }); }
  /* 적은 줄 + 팀 일정에서 온 줄 → 시간 순서 한 줄기. 팀 일정 줄에는 src 가 붙는다('tr' · 'm' · 'off'). */
  function merge(manual,derived){
    var d=(Array.isArray(derived)?derived:[]).filter(function(x){ return x&&String(x.w||'').trim(); }).map(function(x){ return {t:normTime(x.t),w:String(x.w),n:String(x.n||''),src:x.src||'tr'}; });
    return sortRows(d.concat(cleanRows(manual)));
  }
  /* 노션 표를 복사한 글 → 줄. 탭 · «|» · 빈칸 둘 이상으로 칸을 가른다. 머리줄(시간 일정 비고)과 빈 줄은 버린다. */
  function parsePaste(text){
    var out=[];
    String(text||'').split(/\r?\n/).forEach(function(line){
      var cells=line.split(/\t|\s*\|\s*|\s{2,}/).map(function(c){ return c.replace(/\*\*/g,'').trim(); }).filter(function(c,i,a){ return c||(i>0&&i<a.length-1); });
      if(!cells.length||cells.every(function(c){ return !c||/^[-:]+$/.test(c); }))return;
      if(/^시간$/.test(cells[0])&&/일정/.test(cells[1]||''))return;
      var t=normTime(cells[0]), rest;
      if(t)rest=cells.slice(1);
      else{ var m=/^(\d{1,2}[:：.]\d{2})\s+(.+)$/.exec(cells[0]); if(m&&normTime(m[1])){ t=normTime(m[1]); rest=[m[2]].concat(cells.slice(1)); } else rest=cells.slice(); }
      var row=cleanRow({t:t,w:rest[0],n:rest.slice(1).filter(Boolean).join(' · ')});
      if(row)out.push(row);
    });
    return out.slice(0,MAX_ROWS);
  }
  /* 오늘이면 지난 줄 · 지금 줄을 가른다: 시각이 지금보다 앞선 마지막 줄이 «지금». */
  function markNow(rows,nowMin){
    var cur=-1; rows.forEach(function(r,i){ if(r.t&&minOf(r.t)<=nowMin)cur=i; });
    return rows.map(function(r,i){ return Object.assign({},r,{past:cur>=0&&i<cur,now:i===cur}); });
  }
  function prune(days,todayIso){
    var cut=addDays(todayIso,-KEEP_DAYS), o={};
    Object.keys(days||{}).forEach(function(k){ if(dateOf(k)&&k>=cut){ var r=cleanRows(days[k]); if(r.length)o[k]=r; } });
    return o;
  }

  /* ── 저장소(공지 문서의 routine 칸) ── */
  function store(){ try{ return root.localStorage; }catch(_){ return null; } }
  function loadDoc(){ try{ var o=JSON.parse(store().getItem(KEY)||'null'); if(o&&typeof o==='object'&&!Array.isArray(o)){ if(!Array.isArray(o.items))o.items=[]; return o; } }catch(e){ warn('하루 일과 읽기 실패',e); } return {items:[]}; }
  function routineOf(doc){ var r=doc&&doc.routine; r=(r&&typeof r==='object'&&!Array.isArray(r))?r:{}; return {v:1,days:(r.days&&typeof r.days==='object')?r.days:{},tpls:Array.isArray(r.tpls)?r.tpls:[],at:+r.at||0}; }
  /* 3.441 — 조 · 학년 칩이 붙은 줄은 그 조 · 학년 선수에게만. aud = 보는 선수의 [조 키, 'y:학년', 이름표…]. 없으면(코치 · 조 없는 선수) 전부 */
  function visible(r,aud){ if(!r.g||!Array.isArray(aud)||!aud.length)return true; return aud.indexOf(r.gk||r.g)>=0||aud.indexOf(r.g)>=0; }
  function rowsOf(isoDay,aud){ return cleanRows(routineOf(loadDoc()).days[isoDay]).filter(function(r){ return visible(r,aud); }); }
  function templates(){ return routineOf(loadDoc()).tpls.filter(function(t){ return t&&t.id&&String(t.name||'').trim(); }).map(function(t){ return {id:String(t.id),name:String(t.name).trim().slice(0,20),rows:cleanRows(t.rows)}; }); }
  function write(mut){
    var doc=loadDoc(), r=routineOf(doc); mut(r);
    r.days=prune(r.days,iso(new Date())); r.tpls=r.tpls.slice(0,12); r.at=Date.now(); doc.routine=r;
    /* 내용 자료는 공용 저장 함수로(저장 계층의 문 3.313). 그 함수가 없는 화면(시험 · 단독)에서만 직접 쓴다 */
    try{ var raw=JSON.stringify(doc); if(typeof root.psSaveShared==='function'){ if(!root.psSaveShared(KEY,raw))return false; } else store().setItem(KEY,raw); }catch(e){ warn('하루 일과 저장 실패',e); return false; }
    try{ if(root.parent&&root.parent.PSSync&&root.parent.PSSync.push)root.parent.PSSync.push(); }catch(e){ warn('하루 일과 동기화 요청 실패',e); }
    return true;
  }
  function saveDays(map){ return write(function(r){ Object.keys(map).forEach(function(k){ var rows=cleanRows(map[k]); if(rows.length)r.days[k]=rows; else delete r.days[k]; }); }); }

  /* ── 그리기 ── */
  var CSS='.psrt{background:var(--surface,#fff);border:1px solid var(--line,#E6E8EB);border-radius:10px;padding:14px 16px;margin:0 0 12px;color:var(--txt,var(--text,#15181D));font-size:14px;line-height:1.5;text-align:left}'
    +'.psrt-hd{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:6px}.psrt-hd b{font-size:20px;font-weight:700}'
    +'.psrt-hd .psrt-sp{flex:1}'
    +'.psrt-btn{font:600 12px/1.4 inherit;font-family:inherit;color:var(--ps-color-action,#14213D);background:var(--surface,#fff);border:1px solid var(--line,#E6E8EB);border-radius:6px;padding:5px 10px;cursor:pointer;min-height:30px}'
    +'.psrt-btn.pri{background:var(--ps-color-action,#14213D);border-color:var(--ps-color-action,#14213D);color:#fff}'
    +'.psrt-rows{list-style:none;margin:0;padding:0}'
    +'.psrt-rows li{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:10px;align-items:baseline;padding:8px 0;border-top:1px solid var(--line-soft,var(--line,#EEF0F3))}'
    +'.psrt-rows li:first-child{border-top:0}'
    +'.psrt-t{font-variant-numeric:tabular-nums;font-weight:600;color:var(--dim,var(--text-3,#6B7280))}'
    +'.psrt-w{min-width:0;overflow-wrap:anywhere}'
    +'.psrt-n{font-size:12px;color:var(--dim,var(--text-3,#6B7280));text-align:right;max-width:46vw;overflow-wrap:anywhere}'
    +'.psrt-g{display:inline-block;font-size:12px;font-weight:600;border-radius:999px;padding:0 8px;margin-left:6px;background:var(--ps-sunken,#EEF0F4)}'
    +'.psrt-rows li.psrt-main{background:var(--ps-color-action-soft,#E9EDF5);margin:2px -8px;padding:10px 8px;border-radius:6px;border-top:0}'
    +'.psrt-rows li.psrt-main+li{border-top:0}'
    +'.psrt-rows li.psrt-main .psrt-t,.psrt-rows li.psrt-main .psrt-w{font-size:16px;font-weight:700;color:var(--ps-color-action,#14213D)}'
    +'.psrt-rows li.psrt-m{background:#FEF1F0}.psrt-rows li.psrt-m .psrt-t,.psrt-rows li.psrt-m .psrt-w,.psrt-off{color:#D92D20}'
    +'.psrt-off{font-size:16px;font-weight:700}'
    +'.psrt-rows li.psrt-past .psrt-t,.psrt-rows li.psrt-past .psrt-w,.psrt-rows li.psrt-past .psrt-n{opacity:.45}'
    +'.psrt-now{font-size:12px;font-weight:700;color:#fff;background:#15181D;border-radius:999px;padding:0 7px;margin-left:8px;vertical-align:1px}'
    +'.psrt-foot{font-size:12px;color:var(--dim,var(--text-3,#6B7280));margin-top:8px}'
    +'.psrt-empty{font-size:14px;color:var(--dim,var(--text-3,#6B7280));padding:4px 0}'
    +'.psrt-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin-top:12px}'
    +'.psrt-col{border:1px solid var(--line,#E6E8EB);border-radius:6px;min-width:0;background:var(--surface,#fff);text-align:left;padding:0;font:inherit;color:inherit;cursor:pointer}'
    +'.psrt-col.psrt-today{border-color:#15181D;box-shadow:inset 0 0 0 1px #15181D}'
    +'.psrt-col-hd{padding:6px 8px;border-bottom:1px solid var(--line,#E6E8EB);font-size:12px;font-weight:700;display:flex;justify-content:space-between;gap:4px}'
    +'.psrt-col-hd em{font-style:normal;font-weight:600;color:var(--dim,var(--text-3,#6B7280))}'
    +'.psrt-col ul{list-style:none;margin:0;padding:4px 8px 8px}'
    +'.psrt-col li{font-size:12px;padding:3px 0;display:flex;gap:6px;min-width:0}'
    +'.psrt-col li i{font-style:normal;font-variant-numeric:tabular-nums;color:var(--dim,var(--text-3,#6B7280));flex:none}'
    +'.psrt-col li span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    +'.psrt-col li.psrt-main,.psrt-col li.psrt-main i{color:var(--ps-color-action,#14213D);font-weight:700}'
    +'.psrt-col li.psrt-m,.psrt-col li.psrt-m i{color:#D92D20;font-weight:700}'
    +'body.fmdark .psrt-rows li.psrt-m{background:rgba(217,45,32,.16)}body.fmdark .psrt-now{background:#E7EBF1;color:#16181c}body.fmdark .psrt-col.psrt-today{border-color:#E7EBF1;box-shadow:inset 0 0 0 1px #E7EBF1}'
    +'@media (max-width:767px){.psrt-week{grid-template-columns:minmax(0,1fr)}.psrt-hd b{font-size:16px}.psrt{padding:12px}}'
    /* 고치는 창 */
    +'.psrt-ov{position:fixed;inset:0;z-index:9000;background:rgba(15,18,24,.45);display:flex;align-items:flex-start;justify-content:center;padding:max(16px,env(safe-area-inset-top)) 12px 16px;overflow:auto}'
    +'.psrt-dlg{background:var(--surface,#fff);color:var(--txt,var(--text,#15181D));border-radius:10px;width:min(640px,100%);padding:16px;font-size:14px;line-height:1.5}'
    +'.psrt-dlg h3{font-size:16px;font-weight:700;margin:0 0 10px}'
    +'.psrt-chips{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}'
    +'.psrt-chip{display:inline-flex;align-items:center;border:1px solid var(--line,#E6E8EB);border-radius:999px;overflow:hidden}'
    +'.psrt-chip button{font:600 12px/1.4 inherit;font-family:inherit;color:var(--ps-color-action,#14213D);background:none;border:0;padding:5px 10px;cursor:pointer;min-height:30px}'
    +'.psrt-chip button.psrt-x{padding:5px 8px 5px 0;color:var(--dim,var(--text-3,#6B7280))}'
    +'.psrt-er{display:grid;grid-template-columns:132px minmax(0,1.3fr) minmax(0,1fr) 104px 32px;gap:6px;margin:6px 0;align-items:center}'
    +'.psrt-er input,.psrt-er select{font:500 14px/1.4 inherit;font-family:inherit;border:1px solid var(--line,#E6E8EB);border-radius:6px;padding:6px 8px;width:100%;min-width:0;background:var(--surface,#fff);color:inherit;min-height:34px}'
    +'.psrt-er.psrt-lock input{background:var(--ps-sunken,#EEF0F4);color:var(--dim,var(--text-3,#6B7280))}'
    +'.psrt-er button{border:0;background:none;color:var(--dim,var(--text-3,#6B7280));font-size:16px;cursor:pointer;min-height:34px}'
    +'.psrt-paste textarea{width:100%;min-height:96px;font:500 14px/1.5 inherit;font-family:inherit;border:1px solid var(--line,#E6E8EB);border-radius:6px;padding:8px;background:var(--surface,#fff);color:inherit}'
    +'.psrt-days{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.psrt-days label{font-size:12px;font-weight:600;border:1px solid var(--line,#E6E8EB);border-radius:999px;padding:4px 10px;cursor:pointer}'
    +'.psrt-days input{margin:0 4px 0 0;vertical-align:-2px}'
    +'.psrt-act{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}'
    +'.psrt-hint{font-size:12px;color:var(--dim,var(--text-3,#6B7280));margin:4px 0}'
    +'@media (max-width:520px){.psrt-er{grid-template-columns:124px minmax(0,1fr) 32px}.psrt-er .psrt-in-n{grid-row:2;grid-column:2}.psrt-er .psrt-in-g{grid-row:2;grid-column:1}.psrt-er button{grid-row:1;grid-column:3}}';
  function ensureCss(doc){ try{ doc=doc||root.document; if(!doc||doc.getElementById('psrtCss'))return; var st=doc.createElement('style'); st.id='psrtCss'; st.textContent=CSS; (doc.head||doc.documentElement).appendChild(st); }catch(e){ warn('하루 일과 모양 넣기 실패',e); } }

  function label(isoDay,todayIso){ var d=dateOf(isoDay); return (isoDay===todayIso?'오늘 · ':'')+(d.getMonth()+1)+'/'+d.getDate()+' '+DOW[d.getDay()]; }
  function rowCls(r){ return [r.src==='m'?'psrt-main psrt-m':(r.src==='tr'?'psrt-main':''),r.past?'psrt-past':''].filter(Boolean).join(' '); }
  function rowsHTML(rows){
    return '<ul class="psrt-rows">'+rows.map(function(r){
      if(r.src==='off')return '<li><span class="psrt-t"></span><span class="psrt-w psrt-off">OFF</span><span class="psrt-n"></span></li>';
      return '<li class="'+rowCls(r)+'"><span class="psrt-t">'+esc(r.t)+'</span><span class="psrt-w">'+esc(r.w)+(r.g?'<span class="psrt-g">'+esc(r.g)+'</span>':'')+(r.now?'<span class="psrt-now">지금</span>':'')+'</span><span class="psrt-n">'+esc(r.n||'')+'</span></li>';
    }).join('')+'</ul>';
  }
  function dayRows(isoDay,derivedOf,aud){ var d=[]; try{ d=derivedOf?(derivedOf(isoDay)||[]):[]; }catch(_){ d=[]; } return merge(rowsOf(isoDay,aud),d); }
  var weekOpen=false;
  /* opts: {iso, today, derivedOf(iso)→[{t,w,n,src}], canEdit, now:Date} → HTML. 선수 화면(canEdit 아님)은 적은 줄이 없으면 빈 문자열. */
  function cardHTML(opts){
    opts=opts||{}; var today=opts.today||iso(new Date()), day=opts.iso||today, aud=opts.audience, manual=rowsOf(day,aud);
    var rows=dayRows(day,opts.derivedOf,aud), can=!!opts.canEdit;
    if(!can&&!manual.length&&!weekHasManual(day,aud))return '';
    if(day===today){ var n=opts.now||new Date(); rows=markNow(rows,(n.getHours()<5?n.getHours()+24:n.getHours())*60+n.getMinutes()); }
    var h='<section class="psrt" data-psrt="card" data-iso="'+esc(day)+'"><div class="psrt-hd"><b>'+esc(label(day,today))+'</b><span class="psrt-sp"></span>'
      +'<button type="button" class="psrt-btn" data-psrt="week" aria-expanded="'+(weekOpen?'true':'false')+'">'+(weekOpen?'주 전체 접기':'주 전체')+'</button>'
      +(can?'<button type="button" class="psrt-btn" data-psrt="edit">'+(manual.length?'일과 고치기':'일과 적기')+'</button>':'')+'</div>';
    h+=rows.length?rowsHTML(rows):'<div class="psrt-empty">'+(can?'이날 일과가 비어 있습니다.':'이날 적힌 일과가 없습니다.')+'</div>';
    if(day===today&&!weekOpen){ var nx=addDays(day,1), nr=dayRows(nx,opts.derivedOf,aud).filter(function(r){ return r.src!=='off'; }).slice(0,2);
      if(nr.length)h+='<div class="psrt-foot">내일 '+DOW[dateOf(nx).getDay()]+' · '+nr.map(function(r){ return esc((r.t?r.t+' ':'')+r.w); }).join(' · ')+'</div>'; }
    if(weekOpen)h+=weekHTML(day,today,opts.derivedOf,aud);
    return h+'</section>';
  }
  function weekHasManual(day,aud){ var mon=mondayOf(day); for(var i=0;i<7;i++)if(rowsOf(addDays(mon,i),aud).length)return true; return false; }
  function weekHTML(day,today,derivedOf,aud){
    var mon=mondayOf(day), h='<div class="psrt-week">';
    for(var i=0;i<7;i++){ var k=addDays(mon,i), d=dateOf(k), rows=dayRows(k,derivedOf,aud);
      h+='<button type="button" class="psrt-col'+(k===today?' psrt-today':'')+'" data-psrt="pick" data-iso="'+k+'"><span class="psrt-col-hd">'+DOW[d.getDay()]+' '+d.getDate()+(k===today?'<em>오늘</em>':'')+'</span><ul>'
        +(rows.length?rows.map(function(r){ return r.src==='off'?'<li><span class="psrt-off">OFF</span></li>':'<li class="'+rowCls(r)+'"><i>'+esc(r.t)+'</i><span>'+esc(r.w)+(r.g?' · '+esc(r.g):'')+'</span></li>'; }).join(''):'<li><span>—</span></li>')
        +'</ul></button>'; }
    return h+'</div>';
  }
  /* host 안의 카드에 손잡이를 단다. opts: cardHTML 과 같은 것 + rerender() + pick(iso) */
  function bind(host,opts){
    ensureCss(host&&host.ownerDocument);
    var card=host&&host.querySelector('[data-psrt="card"]'); if(!card)return;
    card.addEventListener('click',function(e){
      var b=e.target.closest('[data-psrt]'); if(!b||b===card)return;
      var a=b.getAttribute('data-psrt');
      if(a==='week'){ e.stopPropagation(); weekOpen=!weekOpen; if(opts.rerender)opts.rerender(); }
      else if(a==='pick'){ e.stopPropagation(); if(opts.pick)opts.pick(b.getAttribute('data-iso')); }
      else if(a==='edit'){ e.stopPropagation(); openEditor({iso:card.getAttribute('data-iso'),today:opts.today,derivedOf:opts.derivedOf,done:opts.rerender,doc:host.ownerDocument,groups:opts.groups}); }
    });
  }

  /* 화면이 통째로 다시 그려지는 곳(IDP)용 — 문서에 한 번만 건다. getOpts() 는 누를 때의 opts. */
  function delegate(doc,getOpts){
    ensureCss(doc); if(!doc||doc.__psrtDelegated)return; doc.__psrtDelegated=true;
    doc.addEventListener('click',function(e){
      var b=e.target&&e.target.closest&&e.target.closest('[data-psrt]'); if(!b)return; var a=b.getAttribute('data-psrt'); if(a==='card')return;
      var card=b.closest('[data-psrt="card"]'), opts=getOpts()||{}; if(!card)return;
      if(a==='week'){ weekOpen=!weekOpen; if(opts.rerender)opts.rerender(); }
      else if(a==='pick'){ if(opts.pick)opts.pick(b.getAttribute('data-iso')); }
      else if(a==='edit'&&opts.canEdit){ openEditor({iso:card.getAttribute('data-iso'),today:opts.today,derivedOf:opts.derivedOf,done:opts.rerender,doc:doc,groups:opts.groups}); }
    });
  }

  /* ── 고치는 창 ── */
  function grpSel(r,groups){ var cur=r.gk||r.g||'', has=!cur;
    var h='<select class="psrt-in-g" aria-label="'+esc('대상')+'"><option value="">'+esc('전체')+'</option>'+(groups||[]).map(function(g){ var on=(g.k===cur||g.l===r.g); if(on)has=true; return '<option value="'+esc(g.k)+'"'+(on?' selected':'')+'>'+esc(g.l)+'</option>'; }).join('');
    if(!has)h+='<option value="'+esc(cur)+'" selected>'+esc(r.g||cur)+'</option>';   /* 지금은 없는 조 — 적힌 그대로 둔다 */
    return h+'</select>'; }
  function erHTML(r,lock,groups){ r=r||{};
    return '<div class="psrt-er'+(lock?' psrt-lock':'')+'"><input type="time" class="psrt-in-t" value="'+esc(r.t||'')+'"'+(lock?' disabled':'')+' aria-label="시각">'
      +'<input type="text" class="psrt-in-w" maxlength="60" value="'+esc(r.w||'')+'"'+(lock?' disabled':' placeholder="'+esc('일정 — 예: 운동장 소집')+'"')+' aria-label="일정">'
      +'<input type="text" class="psrt-in-n" maxlength="40" value="'+esc(lock?'팀 일정에서':(r.n||''))+'"'+(lock?' disabled':' placeholder="'+esc('비고')+'"')+' aria-label="비고">'
      +(lock?'<span class="psrt-in-g"></span><span></span>':grpSel(r,groups)+'<button type="button" data-psrt-e="del" aria-label="이 줄 지우기">×</button>')+'</div>';
  }
  function readRows(box){ return cleanRows([].map.call(box.querySelectorAll('.psrt-er:not(.psrt-lock)'),function(el){ var g=el.querySelector('select.psrt-in-g'),op=g&&g.value?g.options[g.selectedIndex]:null; return {t:el.querySelector('.psrt-in-t').value,w:el.querySelector('.psrt-in-w').value,n:el.querySelector('.psrt-in-n').value,g:op?op.textContent:'',gk:op?g.value:''}; })); }
  function openEditor(o){
    var doc=o.doc||root.document; ensureCss(doc);
    var day=o.iso, today=o.today||iso(new Date()), mon=mondayOf(day), groups=Array.isArray(o.groups)?o.groups:[], derived=[]; try{ derived=(o.derivedOf&&o.derivedOf(day))||[]; }catch(e){ derived=[]; }
    var ov=doc.createElement('div'); ov.className='psrt-ov'; ov.id='psrtEditor';
    function tplHTML(){ return templates().map(function(t){ return '<span class="psrt-chip"><button type="button" data-psrt-e="tpl" data-id="'+esc(t.id)+'">'+esc(t.name)+'</button><button type="button" class="psrt-x" data-psrt-e="tpldel" data-id="'+esc(t.id)+'" aria-label="틀 지우기">×</button></span>'; }).join('')
      +'<span class="psrt-chip"><button type="button" data-psrt-e="tplsave">＋ 지금 일과를 틀로 저장</button></span>'; }
    var man=rowsOf(day);
    ov.innerHTML='<div class="psrt-dlg" role="dialog" aria-modal="true" aria-label="하루 일과 고치기"><h3>하루 일과 · '+esc(label(day,''))+'</h3>'
      +'<div class="psrt-chips" id="psrtTpls">'+tplHTML()+'</div>'
      +merge([],derived).filter(function(r){ return r.src!=='off'; }).map(function(r){ return erHTML(r,true); }).join('')
      +'<div id="psrtRows">'+(man.length?man:[{}]).map(function(r){ return erHTML(r,false,groups); }).join('')+'</div>'
      +'<div class="psrt-chips"><span class="psrt-chip"><button type="button" data-psrt-e="add">＋ 줄 추가</button></span><span class="psrt-chip"><button type="button" data-psrt-e="paste">표 붙여넣기</button></span></div>'
      +'<div class="psrt-paste" id="psrtPaste" hidden><textarea placeholder="노션 표를 복사해 붙여 넣습니다 — 시간 · 일정 · 비고"></textarea><div class="psrt-chips"><span class="psrt-chip"><button type="button" data-psrt-e="pasteok">줄로 넣기</button></span></div></div>'
      +'<p class="psrt-hint">훈련 · 경기 줄은 팀 일정에서 옵니다. 시각은 일정에서 고칩니다.</p>'
      +'<p class="psrt-hint">같은 일과를 이 주의 다른 날에도 넣기</p><div class="psrt-days">'
      +[0,1,2,3,4,5,6].map(function(i){ var k=addDays(mon,i); return k===day?'':'<label><input type="checkbox" value="'+k+'">'+DOW[dateOf(k).getDay()]+' '+dateOf(k).getDate()+'</label>'; }).join('')+'</div>'
      +'<div class="psrt-act"><button type="button" class="psrt-btn" data-psrt-e="cancel">취소</button><button type="button" class="psrt-btn pri" data-psrt-e="save">저장</button></div></div>';
    var rowsBox=ov.querySelector('#psrtRows');
    function setRows(rows){ rowsBox.innerHTML=(rows.length?rows:[{}]).map(function(r){ return erHTML(r,false,groups); }).join(''); }
    function close(){ if(ov.parentNode)ov.parentNode.removeChild(ov); }
    ov.addEventListener('click',function(e){
      if(e.target===ov){ return; }   /* 바깥을 눌러도 닫지 않는다 — 적던 줄을 잃지 않게 */
      var b=e.target.closest('[data-psrt-e]'); if(!b)return; var a=b.getAttribute('data-psrt-e'), id=b.getAttribute('data-id');
      if(a==='cancel')close();
      else if(a==='add'){ if(rowsBox.children.length>=MAX_ROWS)return; rowsBox.insertAdjacentHTML('beforeend',erHTML({},false,groups)); var ins=rowsBox.lastElementChild.querySelector('.psrt-in-t'); if(ins)ins.focus(); }
      else if(a==='del'){ var er=b.closest('.psrt-er'); if(er)er.remove(); if(!rowsBox.children.length)setRows([]); }
      else if(a==='paste'){ var p=ov.querySelector('#psrtPaste'); p.hidden=!p.hidden; if(!p.hidden)p.querySelector('textarea').focus(); }
      else if(a==='pasteok'){ var got=parsePaste(ov.querySelector('#psrtPaste textarea').value); if(!got.length)return; setRows(sortRows(readRows(rowsBox).concat(got)).slice(0,MAX_ROWS)); ov.querySelector('#psrtPaste').hidden=true; ov.querySelector('#psrtPaste textarea').value=''; }
      else if(a==='tpl'){ var t=templates().filter(function(x){ return x.id===id; })[0]; if(!t)return; if(readRows(rowsBox).length&&!root.confirm('지금 적힌 줄을 «'+t.name+'» 틀로 바꿀까요?'))return; setRows(t.rows); }
      else if(a==='tplsave'){ var rows=readRows(rowsBox); if(!rows.length)return; var name=String(root.prompt('틀 이름 — 예: 훈련일(오후)','')||'').trim().slice(0,20); if(!name)return;
        write(function(r){ r.tpls=r.tpls.filter(function(x){ return x&&x.name!==name; }); r.tpls.push({id:'t'+Date.now()+Math.floor(Math.random()*1000),name:name,rows:rows}); }); ov.querySelector('#psrtTpls').innerHTML=tplHTML(); }
      else if(a==='tpldel'){ var t2=templates().filter(function(x){ return x.id===id; })[0]; if(!t2||!root.confirm('«'+t2.name+'» 틀을 지울까요?'))return; write(function(r){ r.tpls=r.tpls.filter(function(x){ return x&&String(x.id)!==id; }); }); ov.querySelector('#psrtTpls').innerHTML=tplHTML(); }
      else if(a==='save'){ var rows2=readRows(rowsBox), map={}; map[day]=rows2;
        [].forEach.call(ov.querySelectorAll('.psrt-days input:checked'),function(c){ map[c.value]=rows2; });
        if(saveDays(map)===false){ root.alert('저장하지 못했습니다. 기기 저장 공간을 확인해 주세요.'); return; }
        close(); if(o.done)o.done(); }
    });
    (doc.body||doc.documentElement).appendChild(ov);
    var f=ov.querySelector('#psrtRows .psrt-in-t'); if(f&&!man.length)f.focus();
    return ov;
  }

  /* ── 팀 운영 › 오늘(scout.html) 쪽 연결 — 그 화면의 전역 함수를 읽기만 한다. scout.html 은 크기 예산이 있어 여기 둔다 ──
     훈련 · 경기 · OFF 줄은 팀 일정에서 온다(ckSession · teamHomeDayAt). 대상 칩은 조(키 · 이름표)와 훈련 참여 학년('y:1'). */
  function offsetOf(isoDay){ var t=new Date(); t.setHours(0,0,0,0); var d=dateOf(isoDay); return d?Math.round((d-t)/864e5):0; }
  function scoutDerived(isoDay){
    var o=offsetOf(isoDay), s=root.ckSession(o), at=root.teamHomeDayAt(o)||{}, day=at.day||{};
    if(s.kind==='off')return [{src:'off',w:'OFF'}];
    if(s.kind==='m')return [{src:'m',t:s.time,w:s.title,n:''}];
    var trs=(Array.isArray(day.trainings)?day.trainings:[]).filter(Boolean);
    if(trs.length)return trs.map(function(tr){ return {src:'tr',t:tr.time||'',w:String(tr.sessionPlan&&tr.sessionPlan.title||tr.aims||tr.title||'팀 훈련'),n:String(tr.place||'').trim()}; });
    return s.kind==='tr'?[{src:'tr',t:s.time,w:s.title,n:s.place}]:[];
  }
  function scoutGroups(){ var out=[];
    try{ root.tmGroups().forEach(function(k){ out.push({k:k,l:root.tmGrpLabel(k)||k}); });
      var registered=root.tmOurs().map(function(p){ return p.schoolYear; });
      var ys=root.PSTeamAudience.trainingYears(typeof data!=='undefined'&&data&&data.meta,registered,true);
      ys.forEach(function(y){ var l=root.PSTeamAudience.yearLabel(y); if(!out.some(function(g){ return g.l===l; }))out.push({k:'y:'+y,l:l}); });
    }catch(e){ warn('일과 대상 목록',e); }
    return out; }
  function scoutOpts(){ var t=iso(new Date());
    return {iso:addDays(t,root.__sessSel||0),today:t,derivedOf:scoutDerived,canEdit:root.ntcCanWrite(),groups:scoutGroups(),rerender:root.renderCkHome,
      pick:function(k){ root.__sessSel=offsetOf(k); root.renderCkHome(); }}; }

  var api={KEY:KEY,iso:iso,addDays:addDays,mondayOf:mondayOf,normTime:normTime,cleanRows:cleanRows,sortRows:sortRows,merge:merge,parsePaste:parsePaste,markNow:markNow,prune:prune,
    rowsOf:rowsOf,visible:visible,templates:templates,saveDays:saveDays,cardHTML:cardHTML,weekHTML:weekHTML,bind:bind,delegate:delegate,scoutOpts:scoutOpts,openEditor:openEditor,ensureCss:ensureCss,
    _setWeekOpen:function(v){ weekOpen=!!v; }};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.PSRoutine=api;
})(typeof window!=='undefined'?window:globalThis);
