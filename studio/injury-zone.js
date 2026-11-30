/* 3.386 — 부상 기록 창의 «자리» 고르기 + 부상 메모(사용자 11/30 «부위 눌러서 정확히 어디 부위인지 더 정밀하게» · «메모할 수 있는 것도» → 목업 A안).
   ⓐ 자리: 부상 기록 창(scout.html stInjurySheet)에서 부위를 고르면 그 부위 확대 그림(injury-body.js)과 자리 칩이 뜬다. 자리는 선택 —
      «자리 모름»이면 지금처럼 부위만. 저장은 부상 기록의 칸 하나 `z`(자리 말 그대로 · stInjInfoSet 이 사전에 있는 말만 받는다).
   ⓑ 메모: 부상마다 날짜 붙은 메모를 리포트에서 더한다. 저장은 선수단 문서 `meta.injuryNotes[선수][메모 id] = {ep,d,t,by,at}` —
      메모 하나가 열쇠 하나라 두 코치가 같은 부상에 따로 적어도 둘 다 남는다(부상 기록 `injuryInfo[선수][첫날]` 안에 넣으면 나중 저장이 앞의 것을 덮는다).
      지우기는 지움 표시 `{ep,d,del:true,at}`(합쳐질 때 지운 메모가 되살아나지 않게 — 글은 비운다). 선수 기기엔 내려가지 않는다(선수단 문서는 PLAYER_BLIND).
      ep = 적을 때 그 부상의 첫날 · d = 메모 날짜 · t = 글(200자) · by = 적은 사람 이름.
   순수 셈(PSInjuryNotes)은 DOM 없이 node 시험에서 돈다. 아래 글루는 scout.html 전역을 쓴다(avail-table.js 와 같은 방식). */
(function(root,factory){var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.PSInjuryNotes=api;})(typeof window==='undefined'?null:window,function(){
  'use strict';
  var DAY=/^\d{4}-\d{2}-\d{2}$/,BAD=['__proto__','constructor','prototype'],MAX=200;
  function obj(v){return v!==null&&typeof v==='object'&&!Array.isArray(v);}
  function own(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
  function okKey(k){return typeof k==='string'&&k.length>0&&k.length<=64&&BAD.indexOf(k)<0;}
  function newId(now,rand){return 'n'+Number(now||0).toString(36)+Math.floor((rand==null?Math.random():rand)*1679616).toString(36);}
  function make(ep,day,text,by,now){
    var t=String(text==null?'':text).replace(/\s+/g,' ').trim().slice(0,MAX);
    if(!t||!DAY.test(String(day||''))||!DAY.test(String(ep||'')))return null;
    var o={ep:String(ep),d:String(day),t:t,at:Number(now)||0};if(by)o.by=String(by).slice(0,40);return o;
  }
  function tomb(old,now){return {ep:obj(old)&&DAY.test(String(old.ep||''))?old.ep:'',d:obj(old)&&DAY.test(String(old.d||''))?old.d:'',del:true,at:Number(now)||0};}
  function raw(meta,pid){var r=obj(meta)&&obj(meta.injuryNotes)&&okKey(String(pid))&&own(meta.injuryNotes,String(pid))?meta.injuryNotes[String(pid)]:null;return obj(r)?r:null;}
  /* 살아 있는 메모 — 날짜 · 적은 차례 */
  function list(meta,pid){
    var r=raw(meta,pid),out=[];if(!r)return out;
    Object.keys(r).forEach(function(id){var n=r[id];
      if(!okKey(id)||!obj(n)||n.del||typeof n.t!=='string'||!n.t.trim()||!DAY.test(String(n.d||'')))return;
      out.push({id:id,ep:DAY.test(String(n.ep||''))?n.ep:'',d:n.d,t:n.t.slice(0,MAX),by:typeof n.by==='string'?n.by:'',at:Number(n.at)||0});});
    return out.sort(function(a,b){return a.d<b.d?-1:a.d>b.d?1:a.at-b.at||(a.id<b.id?-1:1);});
  }
  function get(meta,pid,id){var r=raw(meta,pid);return r&&okKey(id)&&own(r,id)&&obj(r[id])?r[id]:null;}
  function set(meta,pid,id,o){
    if(!obj(meta)||!okKey(String(pid))||!okKey(id)||!obj(o))return false;
    if(!obj(meta.injuryNotes))meta.injuryNotes={};
    var root=meta.injuryNotes,key=String(pid);if(!own(root,key)||!obj(root[key]))root[key]={};
    root[key][id]=o;return true;
  }
  /* 그 부상의 메모 — 적을 때의 첫날(ep)이 그 부상 기간 안(첫날이 앞뒤로 밀려도 따라온다). ep 가 없으면 메모 날짜로 */
  function ofEpisode(notes,e){
    if(!e)return [];var to=e.open?'9999-12-31':e.to;
    return (notes||[]).filter(function(n){var k=n.ep||n.d;return k>=e.from&&k<=to;});
  }
  return {MAX:MAX,DAY:DAY,newId:newId,make:make,tomb:tomb,list:list,get:get,set:set,ofEpisode:ofEpisode};
});

/* ══ 화면 글루(scout.html 전역: data · save · esc · toast · INJ_PARTS · INJ_SIDE · tmCanApprove · tmCanEditStatus · growthCoachName) ══ */
var injZoneDiag=[];
function injZoneNote(e){injZoneDiag.push(String((e&&e.message)||e));if(injZoneDiag.length>20)injZoneDiag.shift();if(typeof console!=='undefined'&&console.error)console.error('[injury-zone]',e);}
/* 그 자리가 정하는 쪽 — 상자마다 같은 쪽이 붙은 자리(사타구니 «오른쪽»)만 */
function injZoneSide(part,k){
  var z=(PSInjuryBody.ZONES[part]||[]).filter(function(x){return x.k===k;})[0],sides={};if(!z)return '';
  (z.f||[]).concat(z.b||[]).forEach(function(r){sides[r[4]||'']=1;});
  var keys=Object.keys(sides);return keys.length===1&&keys[0]?keys[0]:'';
}
/* 부상 기록 창에 «자리» 묶음을 붙인다. sel = 창이 쥔 고른 값({part,side,when}) — 여기에 z 를 더한다 */
function injZoneStart(sel,e,opts){
  var B=PSInjuryBody,st={part:'',view:'',bound:false};opts=opts||{};
  sel.z=B.clean(sel.part,e&&e.z);
  if(opts.part&&INJ_PARTS.indexOf(opts.part)>=0){   /* 리포트의 그림에서 누른 부위로 연다 */
    if(opts.part!==sel.part){sel.part=opts.part;sel.side='';sel.z='';}
    if(INJ_SIDE[opts.side])sel.side=opts.side;
    if(opts.view)st.view=opts.view;
  }
  st.part=sel.part;
  function viewNow(){
    var vs=B.partViews(sel.part),zv=sel.z?B.zoneViews(sel.part,sel.z):[];
    if(zv.length&&zv.indexOf(st.view)<0)st.view=zv[0];
    if(vs.indexOf(st.view)<0)st.view=vs[0]||'front';
    return st.view;
  }
  function pair(){var en=B.FIG[viewNow()].filter(function(x){return x[0]===sel.part;})[0];return !!(en&&en[1]);}
  function pick(k,zside,redraw){
    if(sel.z===k&&!zside){sel.z='';redraw();return;}
    sel.z=k;var zv=B.zoneViews(sel.part,k);if(zv.length&&zv.indexOf(st.view)<0)st.view=zv[0];
    if(!pair()){var s=zside||injZoneSide(sel.part,k);if(s||sel.side!=='B')sel.side=s||'';}   /* 가운데 부위는 자리가 쪽을 정한다 */
    redraw();
  }
  return {
    html:'<div class="inj-g inj-zg" data-inj-zg hidden></div>',
    draw:function(ov,redraw){
      var box=ov.querySelector('[data-inj-zg]');if(!box)return;
      if(!st.bound){st.bound=true;   /* 앞 · 뒤 어느 그림을 눌렀는지 — 창의 누름 처리보다 먼저 본다 */
        ov.addEventListener('click',function(ev){var r=ev.target&&ev.target.closest&&ev.target.closest('.inj-body [data-part]');if(!r)return;var s=r.closest('svg');if(s&&s.getAttribute('data-inj-view'))st.view=s.getAttribute('data-inj-view');},true);}
      if(st.part!==sel.part){st.part=sel.part;sel.z='';}
      var zones=sel.part?B.zoneList(sel.part):[];
      if(!zones.length){box.hidden=true;box.innerHTML='';return;}
      var view=viewNow(),views=B.partViews(sel.part),zoom=B.zoom(sel.part,sel.side,view,{z:sel.z,pick:true});
      box.hidden=false;
      box.innerHTML='<b>자리 <i>선택</i></b>'
        +(views.length>1?'<div class="inj-zv" role="group" aria-label="확대 그림 방향">'+views.map(function(v){return '<button type="button" class="btn sm'+(v===view?' primary':'')+'" data-zv="'+v+'" aria-pressed="'+(v===view)+'">'+(v==='front'?'앞':'뒤')+'</button>';}).join('')+'</div>':'')
        +(zoom?'<div class="inj-zoom">'+zoom+'</div>':'')
        +'<div class="inj-c" data-f="z">'+zones.map(function(k){var on=k===sel.z;return '<button type="button" class="btn sm'+(on?' primary':'')+'" data-z="'+esc(k)+'" aria-pressed="'+on+'">'+esc(k)+'</button>';}).join('')
        +'<button type="button" class="btn sm'+(sel.z?'':' primary')+'" data-z="" aria-pressed="'+(!sel.z)+'">자리 모름</button></div>';
      [].forEach.call(box.querySelectorAll('[data-zv]'),function(b){b.onclick=function(){st.view=b.getAttribute('data-zv');redraw();};});
      [].forEach.call(box.querySelectorAll('[data-z]'),function(b){b.onclick=function(){var k=b.getAttribute('data-z');if(!k){sel.z='';redraw();}else pick(k,'',redraw);};});
      [].forEach.call(box.querySelectorAll('.ib-zoom [data-zone]'),function(r){r.onclick=function(){pick(r.getAttribute('data-zone'),r.getAttribute('data-zside')||'',redraw);};});
    }
  };
}
/* 메모 쓰기 — 더하기(id 없음) · 고치기 · 지우기(del). 돌려주는 값: 메모 id 또는 '' */
function injNoteWrite(pid,ep,id,day,text,del){
  if(!(tmCanApprove()||tmCanEditStatus())){if(typeof toast==='function')toast('부상 메모는 팀 편집 권한이 있는 코치가 적습니다');return '';}
  var N=PSInjuryNotes,now=Date.now();data.meta=data.meta||{};
  var old=id?N.get(data.meta,pid,id):null,o;
  if(id&&!old)return '';
  if(del)o=N.tomb(old,now);
  else{
    o=N.make(old?old.ep||ep:ep,day,text,old?old.by||'':growthCoachName(),now);
    if(!o){if(typeof toast==='function')toast('메모 글과 날짜를 적어 주세요');return '';}
  }
  var key=id||N.newId(now);
  if(!N.set(data.meta,pid,key,o))return '';
  save();
  return key;
}
(function(){if(typeof document==='undefined'||document.getElementById('ps-inj-zone-css'))return;var st=document.createElement('style');st.id='ps-inj-zone-css';
  st.textContent='#stInjOv .inj-zg[hidden]{display:none}#stInjOv .inj-zoom{display:flex;justify-content:center;margin:0 0 8px}#stInjOv .inj-zoom .ib-zoom{max-width:280px}#stInjOv .inj-zv{display:flex;gap:6px;margin:0 0 8px}#stInjOv .inj-zv .btn{min-height:34px;min-width:52px}';
  (document.head||document.documentElement).appendChild(st);})();
