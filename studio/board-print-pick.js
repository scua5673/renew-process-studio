/* PROCESS STUDIO — 인쇄 미리보기의 «넣을 훈련» 줄(3.381 · 사용자 11/26 «보관함에서 훈련만들고 페이지별로 원하는 페이지만 골라서 인쇄»
   → 문서 저장소 목업 `UI-보관함-훈련-골라인쇄-목업-2026-11-26.html` A안 «훈련 고르기»).

   훈련이 2개 이상인 보관함 파일(현장 시트)을 PDF · 인쇄로 열면 미리보기 위에 칩 줄이 선다. 칩 하나 = 훈련 탭 하나.
   끈 훈련은 종이에서 빠지고 남은 훈련끼리 «한 장에 N개»로 다시 앉는다(그리기는 board.html vaultPrintSpec · buildFieldSheetDoc —
   opts.pick = 남길 칸 번호 · 번호는 파일 순서 그대로). 인쇄 · PDF 내려받기 · 개인 노트로 셋 다 미리보기 문서를 쓰므로 같은 결과.

   ⚠ 고른 것은 저장하지 않는다 — 창을 열 때마다 전부 켜진 채(board.html printStandaloneB 가 opts.pick=null 로 연다).
   ⚠ 마지막 하나는 끌 수 없다(빈 종이). «모두»는 다시 전부.
   ⚠ 여기엔 상태가 없다 — 목록 · opts 는 board.html 이 쥐고 mount 의 get() 으로 그때그때 읽는다.
   (3.388 — 미리보기 틀에 문서를 넣는 setDoc 도 여기: 그쪽 상태는 틀 요소의 __psDoc 하나, 아래 끝.) */
(function(root,factory){
  'use strict';
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSPrintPick=api;
})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  var CSS=[
    '#printPrevB .ppb-pick{flex:0 0 auto;display:flex;align-items:center;gap:6px;flex-wrap:wrap;row-gap:6px;padding:8px 14px;background:var(--panel);border-bottom:1px solid var(--line)}',
    '#printPrevB .ppb-pick[hidden]{display:none}',
    '#printPrevB .ppb-pl{flex:0 0 auto;font-size:12px;font-weight:600;color:var(--txt-dim);margin-right:2px}',
    '#printPrevB .ppb-chip{flex:0 0 auto;display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:5px 10px 5px 6px;border-radius:999px;border:1px solid var(--line);background:var(--panel);color:var(--txt-dim);font-size:12px;font-weight:600;line-height:1;cursor:pointer;white-space:nowrap}',
    '#printPrevB .ppb-chip b{font-weight:700}',
    '#printPrevB .ppb-nm{max-width:180px;overflow:hidden;text-overflow:ellipsis}',
    '#printPrevB .ppb-mn{font-weight:500}',
    '#printPrevB .ppb-ck{flex:0 0 auto;width:16px;height:16px;border-radius:999px;box-shadow:inset 0 0 0 1.5px var(--line);display:inline-flex;align-items:center;justify-content:center;font-size:10px;color:transparent}',
    '#printPrevB .ppb-ck::after{content:"\\2713"}',
    '#printPrevB .ppb-chip.on{border-color:var(--blue);color:var(--txt)}',
    '#printPrevB .ppb-chip.on .ppb-ck{background:var(--blue);box-shadow:none;color:#fff}',
    '#printPrevB .ppb-chip[aria-disabled="true"]{cursor:default}',
    '#printPrevB .ppb-cnt{flex:0 0 auto;font-size:12px;font-weight:500;color:var(--txt-dim);margin-left:4px;font-variant-numeric:tabular-nums}',
    '#printPrevB .ppb-all{flex:0 0 auto;border:0;background:none;color:var(--blue);font-size:12px;font-weight:600;padding:6px 4px;cursor:pointer}',
    /* 폰(≤640 — 인쇄 미리보기 막대가 줄바꿈되는 폭): 칩은 번호 · 분만, 줄은 옆으로 민다 */
    '@media (max-width:640px){#printPrevB .ppb-pick{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;padding:8px 10px}#printPrevB .ppb-nm{display:none}}'
  ].join('\n');
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function on(opts,i){var p=opts&&opts.pick;return !Array.isArray(p)||p.indexOf(i)>=0;}
  function html(list,opts){
    if(!Array.isArray(list)||list.length<2)return '';
    var flags=list.map(function(_,i){return on(opts,i);}),n=flags.filter(Boolean).length,min=0;
    list.forEach(function(t,i){if(flags[i])min+=(+(t&&t.min)||0);});
    return '<span class="ppb-pl">넣을 훈련</span>'+list.map(function(t,i){
        var nm=esc(t&&t.name),last=flags[i]&&n<=1,mn=(+(t&&t.min)||0)+'분';
        return '<button type="button" class="ppb-chip'+(flags[i]?' on':'')+'" data-pi="'+i+'" aria-pressed="'+(flags[i]?'true':'false')+'"'
          +(last?' aria-disabled="true" title="하나 이상 골라야 인쇄합니다"':' title="'+nm+'"')
          +'><span class="ppb-ck" aria-hidden="true"></span><b>'+(i+1)+'</b><span class="ppb-nm">'+nm+'</span><span class="ppb-mn">'+mn+'</span></button>';
      }).join('')
      +'<span class="ppb-cnt">'+n+'/'+list.length+' · '+min+'분</span>'
      +(n<list.length?'<button type="button" class="ppb-all" data-pall="1">모두</button>':'');
  }
  /* 누름 하나 → opts.pick 을 고친다. 바뀌었으면 true(그때만 다시 그린다). */
  function tap(list,opts,target){
    if(!Array.isArray(list)||!opts||!target||!target.closest)return false;
    if(target.closest('[data-pall]')){if(opts.pick==null)return false;opts.pick=null;return true;}
    var b=target.closest('[data-pi]');if(!b)return false;
    var i=+b.getAttribute('data-pi'),cur=[];list.forEach(function(_,k){if(on(opts,k))cur.push(k);});
    var at=cur.indexOf(i);
    if(at>=0){if(cur.length<=1)return false;cur.splice(at,1);}else{if(!(i>=0&&i<list.length))return false;cur.push(i);cur.sort(function(x,y){return x-y;});}
    opts.pick=cur.length===list.length?null:cur;return true;
  }
  function paint(box,list,opts){
    if(!box)return;var h=html(list,opts);
    box.hidden=!h;box.innerHTML=h;
  }
  /* get() → {list, opts, refresh} — board.html 의 지금 값 */
  function mount(box,get){
    if(!box||box.__psPick)return;box.__psPick=1;
    var doc=box.ownerDocument;
    if(doc&&!doc.getElementById('ps-print-pick-css')){var st=doc.createElement('style');st.id='ps-print-pick-css';st.textContent=CSS;(doc.head||doc.documentElement).appendChild(st);}
    box.addEventListener('click',function(e){
      var g=get&&get();if(!g)return;
      if(tap(g.list,g.opts,e.target)){paint(box,g.list,g.opts);if(typeof g.refresh==='function')g.refresh();}
    });
  }
  /* ── 3.388 — 미리보기 틀(#ppbFrame)에 문서 넣기 ──
     웹킷(사파리 · 아이패드 · 아이폰)은 앞서 넣은 srcdoc 의 문서가 아직 서기 전(넣은 다음 회차 — 맥 실측 0 ~ 2ms)에 다시 넣은 srcdoc 을
     버린다 — 틀은 앞 문서로 굳고 load 도 그 문서로 한 번만 온다(크로미움은 나중 것이 이긴다 · 웹킷 안쪽 까닭은 추정뿐).
     «닫기 → 바로 다시 열기»는 빈 미리보기, 칩 둘을 잇달아 누르면 칩과 다른 쪽 수 — 인쇄 · PDF 내려받기 · 개인 노트로가 그 문서를 쓴다.
     그래서 넣을 때마다 문서 맨 앞에 번호 주석을 달고, load 때 선 문서의 번호가 마지막으로 넣은 번호와 다르면 다시 넣는다
     (load 뒤엔 떠 있는 이동이 없다). 탐침 · 실측은 문서 저장소 판-기록 2026-11-30 «print-pick-3381».
     ⚠ 주석은 DOCTYPE 앞 — HTML 해석기는 그 자리의 주석을 문서의 첫 자식으로 두고 표준 모드를 지킨다.
     ⚠ 빈 문서(닫기)도 번호를 단다 — 같은 값을 다시 넣는 일이 없게. */
  var DOC_MARK='ps-ppb-doc:',DOC_RETRY=4;
  function docSeq(doc){
    var c=doc&&doc.firstChild,m=c&&c.nodeType===8?/^ps-ppb-doc:(\d+)$/.exec(String(c.data||'')):null;
    return m?+m[1]:0;
  }
  function docPut(frame,st){st.n++;frame.srcdoc='<!--'+DOC_MARK+st.n+'-->'+st.html;}
  /* load 때 부른다 — 선 문서가 마지막으로 넣은 것이면 true, 아니면 다시 넣고 false.
     한 문서에 DOC_RETRY 번까지(번호를 못 읽는 틀에서 끝없이 돌지 않게). */
  function docCheck(frame){
    var st=frame&&frame.__psDoc,doc=frame&&frame.contentDocument;
    if(!st||!doc)return true;
    if(docSeq(doc)===st.n)return true;
    if(st.retry>=DOC_RETRY)return false;
    st.retry++;st.fixed++;docPut(frame,st);return false;
  }
  function setDoc(frame,html){
    if(!frame)return;
    var st=frame.__psDoc;
    if(!st){
      st=frame.__psDoc={n:0,html:'',retry:0,fixed:0};
      if(frame.addEventListener)frame.addEventListener('load',function(){docCheck(frame);});
    }
    st.html=String(html==null?'':html);st.retry=0;docPut(frame,st);
  }
  return {CSS:CSS,on:on,html:html,tap:tap,paint:paint,mount:mount,setDoc:setDoc,docCheck:docCheck,docSeq:docSeq};
});
