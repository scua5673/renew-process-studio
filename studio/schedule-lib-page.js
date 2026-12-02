/* 3.394 — 세션 채우기 «＋ 블록» 안의 «보관함» 묶음: 보관함 훈련(카드)의 페이지 **한 장만** 블록 한 줄로 쌓는다
   (사용자 12/1 «훈련 블럭 쌓을 때 훈련 보관함에 있는 훈련 중에 페이지에 있는 것들 중에 1개만 가져올 수 있게»
    → 문서 저장소 목업 `UI-일정-보관함-한장쌓기-목업-2026-12-01.html` A안).
   맨 아래 «보관함에서 가져오기»(wkbdLibPick → wkbdSetLibItem)는 그대로 — 카드를 통째로(페이지 전부 + 보관함 칩).
   이 모듈은 process.html 본문 뒤에 읽혀 `wksFillRender` 를 감싼다(process.html 은 크기 예산에 닿아 <script> 한 줄뿐):
   픽커(`.wft-pick`)가 열려 있으면 그 끝에 묶음을 붙인다 — 찾기 칸 + 카드 칩(이 팀 일정에 가까운 주에 담긴 카드 먼저,
   없으면 보관함 최근 순) + 펼친 카드의 페이지 타일. 타일을 누르면 그 한 줄만 쌓이고 픽커가 닫힌다(칩을 누를 때와 같은 문법).
   쌓는 규칙은 wkbdSetLibItem 의 한 줄과 같다: 이름 · 분 × 세트 · 국면 · 그림을 가져오는 순간 복사(2.915) · `fromLib` + `libIdx`
   (줄의 ▶ · 그림 보기가 그 페이지로 — 2.946 · 3.329 · 3.379). 다른 점 둘: 보관함 칩(b.libs)을 달지 않는다(한 장만 가져왔으니까)
   · 같은 이름이 있어도 쌓는다(직접 고른 한 장). 새 저장 칸 없음 · 보관함은 읽기만. 펼친 카드 · 찾는 글은 창 메모리에만. */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root&&root.document){root.PSLibPage=api;api.mount(root);}
})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  var TYPES={train:1,setpiece:1,board:1};
  var RECENT=6, FOUND=12;
  var S={open:'',q:''};
  var diag={fail:0,last:''};
  var WIN=null;
  function note(e){diag.fail++;diag.last=String((e&&e.message)||e).slice(0,160);}
  function str(v){return v==null?'':String(v);}
  function esc(v){return str(v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function idOf(c){return str(c&&(c.libId||c.id));}
  function named(x){return !!(x&&str(x.name).trim());}

  /* 카드 → 페이지 목록. 지금 카드를 통째로 가져올 때(wkbdLibChoose → wkbdSetLibItem) 펼치는 차례와 같다:
     이름 있는 trainings → drills → 여러 페이지 작전판의 pages(이름 없으면 «페이지 N») → 카드 하나.
     idx = 카드 안의 번호(trainings · pages — 줄의 ▶ 가 그 훈련 · 페이지를 연다), drills 는 번호 없음(예전과 같다). */
  function pagesOf(c){
    if(!c||typeof c!=='object')return [];
    var trs=(Array.isArray(c.trainings)&&c.trainings.length)?c.trainings:null;
    var src=trs||((Array.isArray(c.drills)&&c.drills.length)?c.drills:null);
    var out=[];
    if(src)src.forEach(function(x,i){
      if(!named(x))return;
      out.push({name:str(x.name).trim(),minutes:x.minutes,sets:x.sets,thumb:x.thumb||'',snap:x.snap||null,
        focus:x.focus||'',gmPhases:x.gmPhases,gmPhaseNames:x.gmPhaseNames,idx:trs?i:null});
    });
    if(!out.length&&Array.isArray(c.pages)&&c.pages.length>1){
      out=c.pages.map(function(pg,i){
        return {name:(pg&&str(pg.name).trim())||('페이지 '+(i+1)),thumb:(pg&&pg.thumb)||'',snap:(pg&&pg.snap)||null,focus:'',card:1,idx:i};
      });
    }
    if(!out.length&&named(c))out=[{name:str(c.name).trim(),minutes:c.minutes,sets:c.sets,thumb:c.thumb||'',snap:null,focus:'',card:1,idx:0}];
    return out;
  }

  /* 한 장 → 일정 줄(이름 · 주제 · trainData). wkbdSetLibItem 의 한 줄과 같은 칸 — 국면은 그 훈련의 것, 카드가 곧 한 장일 때만 카드 합집합 */
  function rowFor(c,p,F2T){
    var f=p.focus||(c&&c.focus)||'';
    var m=Math.min(600,Math.max(0,parseInt(p.minutes,10)||0));
    function ph(k){
      if(Array.isArray(p[k])&&p[k].length)return p[k].slice();
      return (p.card&&c&&Array.isArray(c[k]))?c[k].slice():[];
    }
    var d={minutes:m,thumb:p.thumb||'',snap:p.snap||null,focus:f,gmPhases:ph('gmPhases'),gmPhaseNames:ph('gmPhaseNames'),fromLib:idOf(c)};
    if(p.idx!=null)d.libIdx=p.idx;
    var st=parseInt(p.sets,10)||1;
    if(m&&st>1)d.sets=Math.min(20,st);
    return {name:p.name,theme:(F2T&&F2T[f])||'',data:d};
  }

  function timeLab(p){
    var m=parseInt(p&&p.minutes,10)||0, s=parseInt(p&&p.sets,10)||1;
    if(!m)return '';
    var t=m+'분';
    if(s>1)t+=' × '+Math.min(20,s);
    return t;
  }

  /* 이 팀 일정에 담긴 카드 — 보고 있는 주에 가까울수록 먼저, 같으면 많이 쓴 것. 일정 줄(fromLib)과 보관함 칩(libData) 둘 다 센다 */
  function usedIds(weeks,cur){
    var best={};
    Object.keys(weeks||{}).forEach(function(k){
      var dist=Math.abs((parseInt(k,10)||0)-(parseInt(cur,10)||0));
      (Array.isArray(weeks[k])?weeks[k]:[]).forEach(function(day){
        var b=day&&day.board; if(!b)return;
        var ids=[];
        (Array.isArray(b.trainData)?b.trainData:[]).forEach(function(td){if(td&&td.fromLib)ids.push(str(td.fromLib));});
        (Array.isArray(b.libData)?b.libData:[]).forEach(function(ld){if(ld&&ld.libId)ids.push(str(ld.libId));});
        ids.forEach(function(id){
          var o=best[id]||(best[id]={d:dist,n:0});
          if(dist<o.d)o.d=dist;
          o.n++;
        });
      });
    });
    return Object.keys(best).sort(function(a,b){return (best[a].d-best[b].d)||(best[b].n-best[a].n)||(a<b?-1:1);});
  }

  function stamp(c){return +(c&&(c.editedAt||c.savedAt))||0;}

  /* 보일 카드: 찾는 글이 있으면 이름 · 폴더 · 태그로 FOUND 개, 없으면 일정에 담긴 카드 → 보관함 최근 순으로 RECENT 개. 펼친 카드는 늘 보인다 */
  function pick(cards,used,q,open){
    q=str(q).trim().toLowerCase();
    var list;
    if(q){
      list=cards.filter(function(c){
        return [c.name,c.folder,(Array.isArray(c.tags)?c.tags:[]).join(' ')].filter(Boolean).join(' ').toLowerCase().indexOf(q)>=0;
      }).slice(0,FOUND);
    }else{
      var byId={}; cards.forEach(function(c){var id=idOf(c); if(id&&!byId[id])byId[id]=c;});
      list=[]; var seen={};
      (used||[]).forEach(function(id){if(byId[id]&&!seen[id]&&list.length<RECENT){seen[id]=1;list.push(byId[id]);}});
      cards.slice().sort(function(a,b){return stamp(b)-stamp(a);}).forEach(function(c){
        var id=idOf(c); if(list.length<RECENT&&!seen[id]){seen[id]=1;list.push(c);}
      });
    }
    if(open&&!list.some(function(c){return idOf(c)===open;})){
      var oc=null; cards.forEach(function(c){if(!oc&&idOf(c)===open)oc=c;});
      if(oc)list.unshift(oc);
    }
    return list;
  }

  function cardsOf(all){
    return (Array.isArray(all)?all:[]).filter(function(c){return c&&idOf(c)&&TYPES[c.type||'train']&&pagesOf(c).length;});
  }

  function svg(t,safe){
    if(!t||typeof safe!=='function')return '';
    try{return safe(t);}catch(e){note(e);return '';}
  }

  /* 칩 + 펼친 카드의 타일(찾기 칸은 따로 — 치는 동안 이 부분만 다시 그린다) */
  function listHTML(o){
    var list=pick(o.cards,o.used,o.q,o.open);
    if(!list.length)return '<div class="wlp-none">'+(str(o.q).trim()?'찾는 훈련이 없습니다':'보관함에 훈련이 없습니다')+'</div>';
    var h='<div class="fmtpick wlp-cards">'+list.map(function(c){
      var id=idOf(c), n=pagesOf(c).length, on=(id===o.open);
      return '<button type="button" class="fp wlp-card'+(on?' on':'')+'" data-wlp-card="'+esc(id)+'"'+(n>1?(' aria-expanded="'+(on?'true':'false')+'"'):'')+'>'
        +(c.thumb?('<span class="wlp-mini" aria-hidden="true">'+svg(c.thumb,o.safe)+'</span>'):'')
        +'<span class="wlp-cn">'+esc(c.name||'이름 없음')+'</span>'+(n>1?('<em>'+n+'장</em>'):'')+'</button>';
    }).join('')+'</div>';
    var oc=null; list.forEach(function(c){if(!oc&&idOf(c)===o.open)oc=c;});
    var pg=oc?pagesOf(oc):[];
    if(oc&&pg.length>1){
      h+='<div class="wlp-pages"><div class="wlp-hd"><b>'+esc(oc.name||'이름 없음')+'</b><span>한 장을 누르면 그 훈련만 쌓습니다</span></div>'
        +'<div class="wlp-grid">'+pg.map(function(p,i){
          var lab=timeLab(p);
          return '<button type="button" class="wlp-pg" data-wlp-pg="'+i+'" aria-label="'+esc(p.name)+(lab?(' · '+esc(lab)):'')+' 쌓기">'
            +'<span class="wlp-th'+(p.thumb?'':' empty')+'" aria-hidden="true">'+svg(p.thumb,o.safe)+'</span>'
            +'<span class="wlp-t"><b>'+esc(p.name)+'</b>'+(lab?('<i>'+esc(lab)+'</i>'):'')+'</span></button>';
        }).join('')+'</div></div>';
    }
    return h;
  }

  function groupHTML(o){
    if(!o||!o.cards||!o.cards.length)return '';
    return '<div class="wlp" id="wfLibPg"><div class="pksub sm">보관함</div>'
      +'<input id="wfLibPgQ" class="wlp-q" type="search" maxlength="40" autocomplete="off" placeholder="보관함에서 찾기 · 이름 · 폴더 · 태그" value="'+esc(o.q)+'">'
      +'<div id="wfLibPgList">'+listHTML(o)+'</div></div>';
  }

  var CSS=''
    +'#sheet .wlp{border-top:1px dashed var(--line,#E6E8EC);margin-top:10px;padding-top:2px}'
    +'#sheet .wlp-q{display:block;width:100%;min-width:0;box-sizing:border-box;margin:0 0 8px;padding:8px 10px;font:inherit;font-size:14px;border:1px solid var(--line,#E6E8EC);border-radius:10px;background:var(--card,#fff);color:inherit}'
    +'#sheet .wlp-card{display:inline-flex;align-items:center;gap:6px;max-width:100%}'
    +'#sheet .wlp-card .wlp-cn{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    +'#sheet .wlp-mini{flex:0 0 auto;width:28px;height:19px;border-radius:6px;overflow:hidden;background:#2E7D4F;display:inline-block}'
    +'#sheet .wlp-mini svg,#sheet .wlp-th svg{display:block;width:100%;height:100%}'
    +'#sheet .wlp-none{font-size:12px;color:var(--muted,#6B7280);padding:4px 0 10px}'
    +'#sheet .wlp-pages{border:1px solid var(--line,#E6E8EC);border-radius:10px;background:var(--card,#fff);padding:10px;margin:2px 0 10px}'
    +'#sheet .wlp-hd{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:4px 10px;margin:0 0 8px;font-size:12px;color:var(--muted,#6B7280)}'
    +'#sheet .wlp-hd b{font-size:14px;font-weight:600;color:var(--ink,#14161A)}'
    +'#sheet .wlp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(108px,100%),1fr));gap:8px}'
    +'#sheet .wlp-pg{display:flex;flex-direction:column;align-items:stretch;min-width:0;padding:0;margin:0;border:1px solid var(--line,#E6E8EC);border-radius:10px;background:var(--card,#fff);color:inherit;font:inherit;text-align:left;overflow:hidden;cursor:pointer}'
    +'#sheet .wlp-pg:active{border-color:var(--accent-blue,#2F5BD3)}'
    +'#sheet .wlp-th{display:block;aspect-ratio:3/2;background:#2E7D4F;overflow:hidden}'
    +'#sheet .wlp-th.empty{background:var(--fill,#F3F4F6)}'
    +'#sheet .wlp-t{display:block;padding:6px 8px 8px;min-width:0}'
    +'#sheet .wlp-t b{display:block;font-size:14px;font-weight:600;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    +'#sheet .wlp-t i{display:block;font-style:normal;font-size:12px;color:var(--muted,#6B7280)}';

  /* ── 여기부터 process.html 의 전역 이름을 쓴다(본문 뒤에 읽히는 다른 일정 모듈과 같은 방식) ── */
  function ctx(){
    /* eslint-disable no-undef */
    if(typeof psLibraryDataUnlocked==='function'&&!psLibraryDataUnlocked())return null;
    var all=(typeof libDrills==='function')?libDrills():[];
    var weeks=(typeof weeksMap!=='undefined')?weeksMap:{};
    var cur=(typeof wk!=='undefined')?wk:0;
    /* eslint-enable no-undef */
    var safe=(WIN&&WIN.PSSafe&&typeof WIN.PSSafe.svg==='function')?WIN.PSSafe.svg:null;
    return {cards:cardsOf(all),used:usedIds(weeks,cur),q:S.q,open:S.open,safe:safe};
  }
  function findCard(id){
    var o=ctx(); if(!o)return null;
    var hit=null; o.cards.forEach(function(c){if(!hit&&idOf(c)===id)hit=c;});
    return hit;
  }
  function paintList(){
    try{
      var box=WIN&&WIN.document.getElementById('wfLibPgList'); if(!box)return;
      var o=ctx(); if(!o)return;
      box.innerHTML=listHTML(o);
    }catch(e){note(e);}
  }
  function paint(){
    try{
      var host=WIN&&WIN.document.querySelector('#sheet .wft-pick'); if(!host)return;
      var old=host.querySelector('#wfLibPg'); if(old)old.parentNode.removeChild(old);
      var o=ctx(); if(!o)return;
      if(S.open&&!o.cards.some(function(c){return idOf(c)===S.open;}))S.open='';
      o.open=S.open;
      var h=groupHTML(o); if(h)host.insertAdjacentHTML('beforeend',h);
      /* 보관함을 새로 읽는 중이면(방금 저장한 훈련) 끝난 뒤 한 번 더 — 고르는 창(wkbdLibPick 2.934)과 같은 기다림 */
      /* eslint-disable-next-line no-undef */
      var pend=(typeof __psLibPending!=='undefined')?__psLibPending:null;
      if(pend&&typeof pend.then==='function')pend.then(function(){
        var a=WIN.document.activeElement;
        if(a&&a.id==='wfLibPgQ')paintList();   /* 치는 중이면 찾기 칸은 그대로(한글 조합) */
        else if(WIN.document.querySelector('#sheet .wft-pick'))paint();
      },note);
    }catch(e){note(e);}
  }
  function say(m){
    try{if(WIN&&typeof WIN.toast==='function')WIN.toast(m);}catch(e){note(e);}
  }

  function tapCard(id){
    var c=findCard(id); if(!c){say('보관함에서 이 훈련을 찾지 못했습니다');return;}
    if(pagesOf(c).length===1){add(id,0);return;}
    S.open=(S.open===id)?'':id;
    paintList();
  }

  /* 한 장을 쌓는다 — wksFillAddTrain 과 같은 자리(그 세션 · 맨 아래) · 같은 저장(_fillSave) */
  function add(id,pi){
    /* eslint-disable no-undef */
    try{
      if(schedEditBlocked()){schedBlockNotice();return false;}
      if(!psLibraryRequireUnlocked(true))return false;
      if(__fillNoSes)return false;
      var c=findCard(id), p=pagesOf(c)[pi];
      if(!p){say('보관함에서 이 훈련을 찾지 못했습니다');return false;}
      var b=dayBoard(week[__fillDi]); if(!b)return false;
      ['trains','trainThemes','trainData','trainSlot'].forEach(function(k){if(!Array.isArray(b[k]))b[k]=[];});
      var row=rowFor(c,p,(typeof FOCUS2THEME!=='undefined')?FOCUS2THEME:null);
      var i=b.trains.length;
      b.trains[i]=row.name; b.trainSlot[i]=__fillSlot; b.trainThemes[i]=row.theme; b.trainData[i]=row.data;
      __fillPickOpen=false;
      var th=false; try{th=wkbdAutoTheme(b);}catch(e){note(e);}
      _fillSave();
      try{psAct('a_train');}catch(e){note(e);}
      var lab=timeLab(row.data);
      say('«'+row.name+'» 쌓았습니다'+(lab?(' · '+lab):' · 시간을 정해 주세요')+(th?(' · 주제 '+b.theme):''));
      return true;
    }catch(e){note(e);return false;}
    /* eslint-enable no-undef */
  }

  function onClick(e){
    var t=e&&e.target&&e.target.closest&&e.target.closest('[data-wlp-card],[data-wlp-pg]');
    if(!t||!t.closest('#wfLibPg'))return;
    e.preventDefault();
    if(t.hasAttribute('data-wlp-card'))tapCard(t.getAttribute('data-wlp-card'));
    else add(S.open,parseInt(t.getAttribute('data-wlp-pg'),10)||0);
  }
  function onInput(e){
    var t=e&&e.target; if(!t||t.id!=='wfLibPgQ')return;
    S.q=str(t.value).slice(0,40);
    paintList();
  }

  function mount(W){
    var orig=W&&W.wksFillRender;
    if(typeof orig!=='function'||orig.__psLibPage)return false;
    WIN=W;
    var wrapped=function(){var r=orig.apply(this,arguments);paint();return r;};
    wrapped.__psLibPage=true;
    W.wksFillRender=wrapped;
    try{
      if(!W.document.getElementById('ps-libpg-css')){
        var st=W.document.createElement('style'); st.id='ps-libpg-css'; st.textContent=CSS;
        (W.document.head||W.document.documentElement).appendChild(st);
      }
    }catch(e){note(e);}
    W.document.addEventListener('click',onClick,false);
    W.document.addEventListener('input',onInput,false);
    return true;
  }

  return {pagesOf:pagesOf,rowFor:rowFor,usedIds:usedIds,pick:pick,cardsOf:cardsOf,listHTML:listHTML,groupHTML:groupHTML,timeLab:timeLab,
    mount:mount,add:add,tap:tapCard,state:S,diag:diag,RECENT:RECENT};
});
