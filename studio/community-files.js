/* PROCESS STUDIO — 3.398 커뮤니티 «자료실» 칸: 게시판 목록 → 글(소개 · 미리보기) → 내려받기.
   파일은 앱과 함께 배포되는 studio/files/ 에 두고 글은 아래 LIST 한 곳 — 서버 표 · 저장 키 없음(읽기만). 글을 더하려면 files/ 에 파일을 넣고 LIST 맨 앞에 한 묶음. */
(function(root,factory){
  'use strict';
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSCommunityFiles=api;
})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  var LIST=[
    {id:'process-opponent-analysis',no:3,kind:'PPT 양식',title:'상대 분석 양식 — 국면별 분석과 경기 계획',sum:'상대 분석부터 선수 미팅까지 19장',by:'프로세스',date:'2026-12-04',
      file:'files/process-opponent-analysis.pptx',name:'상대 분석 양식.pptx',ext:'PPT',bytes:95317,pages:19,cover:'files/process-opponent-analysis.jpg',
      intro:['다음 상대를 본 대로 적고, 그대로 선수 미팅까지 가져가는 양식입니다.','상대가 하는 것 세 줄, 우리의 대응 두 줄, 장면 하나. 국면마다 한 장에 담습니다. 국면 이름은 팀 운영 › 경기 › 상대 분석과 같습니다.'],
      parts:['표지 · 한 장 요약 · 최근 경기 · 예상 선발 · 핵심 선수','국면별 분석 — 공격 시 · 수비 시 · 수비→공격 전환 · 공격→수비 전환 (6장)','세트피스 — 상대 공격 · 상대 수비 (2장)','경기 계획 · 오늘 세 가지 · 경기 후 예상과 실제'],
      shots:[['files/process-opponent-analysis-01.jpg','표지'],['files/process-opponent-analysis-02.jpg','한 장 요약'],['files/process-opponent-analysis-03.jpg','예상 선발'],['files/process-opponent-analysis-04.jpg','핵심 선수'],['files/process-opponent-analysis-05.jpg','빌드업'],['files/process-opponent-analysis-06.jpg','오늘 세 가지']],
      howto:['대괄호 [ ] 안은 모두 예시입니다. 본 것만 내 말로 바꾸고, 못 본 국면의 장은 지웁니다.','2번 장(채우는 법 안내)은 미팅 전에 지웁니다.','예상 선발 장의 운동장과 선수 토큰은 도형입니다. 끌어서 옮기고 번호를 고칩니다.','3 ~ 15번은 코치 분석, 16 ~ 18번은 선수 미팅에 그대로 씁니다.']},
    {id:'process-coach-profile',no:2,kind:'PPT 양식',title:'코치 프로필 덱 — 원칙과 방법론',sum:'프로 구단에 보내는 코치 프로필 틀 21장',by:'프로세스',date:'2026-12-03',
      file:'files/process-coach-profile.pptx',name:'코치 프로필 덱.pptx',ext:'PPT',bytes:99595,pages:21,cover:'files/process-coach-profile.jpg',
      intro:['이력서는 어디서 일했는지를 말하고, 이 덱은 어떻게 일하는지를 보여 줍니다.','게임모델, 주간 일정, 훈련, 선수 육성을 21장에 담는 틀입니다. 프로세스에 쌓아 둔 자료를 그대로 옮겨 채우면 됩니다.'],
      parts:['표지 · 플레이 스타일 · 숫자 · 팀 원칙','게임모델 네 국면 — 공을 가졌을 때 · 잃은 순간 · 상대에게 있을 때 · 되찾은 순간','주간 사이클 · 스태프 운영 · 대표 훈련 · 팀 용어','포지션별 선수 기준 · IDP 과정 · 사례'],
      shots:[['files/process-coach-profile-01.jpg','표지'],['files/process-coach-profile-02.jpg','플레이 스타일'],['files/process-coach-profile-03.jpg','네 국면 한 장'],['files/process-coach-profile-04.jpg','공을 가졌을 때'],['files/process-coach-profile-05.jpg','주간 사이클'],['files/process-coach-profile-06.jpg','IDP']],
      howto:['대괄호 [ ] 안은 모두 예시입니다. 내 말로 바꾸고, 해당 없는 장은 지웁니다.','2번 장(채우는 법 안내)은 보내기 전에 지웁니다.','장마다 아래에 프로세스의 어느 메뉴에서 자료를 가져오는지, 발표자 노트에 채우는 방법이 적혀 있습니다.','선수 이름과 영상은 동의받은 것만 넣습니다.']},
    {id:'process-forms',no:1,kind:'PPT 양식',title:'PROCESS 양식 모음',sum:'일정 · 연간 계획 · 훈련 세션 양식 18장',by:'프로세스',date:'2026-12-03',
      file:'files/process-forms.pptx',name:'PROCESS 양식 모음.pptx',ext:'PPT',bytes:2032111,pages:18,cover:'files/process-forms.jpg',
      intro:['일정 · 연간 계획 · 훈련 세션을 파워포인트에서 바로 적는 양식 모음입니다. 스튜디오의 일정 PDF · 훈련 세션 PDF와 같은 모양이라, 인쇄해서 손으로 적거나 파워포인트에서 채워 쓸 수 있습니다.'],
      parts:['주간 · 월간 · 일간 일정 (3장)','연간 계획 · 월별 계획표 (2장)','선수 · 장비 토큰 모음 — 복사해서 훈련 양식에 붙여 씁니다 (1장)','훈련 세션 양식 — 운동장 · 모눈, 1 · 2 · 3 · 4칸 (8장)','작성 예시 (4장)'],
      shots:[['files/process-forms-1.jpg','주간 일정'],['files/process-forms-2.jpg','월간 일정'],['files/process-forms-4.jpg','연간 계획'],['files/process-forms-6.jpg','선수 · 장비 토큰'],['files/process-forms-7.jpg','훈련 세션 · 1칸'],['files/process-forms-9.jpg','훈련 세션 · 3칸']],
      howto:['내려받아 파워포인트 · 키노트 · 구글 슬라이드에서 엽니다.','쓸 양식 장만 복사해 새 파일에 붙입니다.','토큰 모음 장에서 선수 · 콘 · 화살표를 복사해 운동장 위에 놓습니다.']}
  ];
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function sizeLabel(n){n=+n||0;return n>=1048576?(n/1048576).toFixed(1)+'MB':Math.max(1,Math.round(n/1024))+'KB';}
  function okPath(p){p=String(p||'');return /^files\/[a-z0-9][a-z0-9._-]*$/i.test(p)&&p.indexOf('..')<0;}
  function when(d){var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d||''));return m?m[1]+'.'+m[2]+'.'+m[3]:'';}
  function isNew(d,now){var t=Date.parse(String(d||'')+'T00:00:00+09:00');return !!t&&(now||Date.now())-t<14*864e5&&(now||Date.now())>=t;}
  function find(list,id){for(var i=0;list&&i<list.length;i++)if(list[i]&&list[i].id===id&&okPath(list[i].file))return list[i];return null;}
  function select(list,q){
    q=String(q||'').trim().toLowerCase();
    return (list||[]).filter(function(f){return f&&okPath(f.file)&&(!q||[f.title,f.kind,f.sum].concat(f.parts||[]).join(' ').toLowerCase().indexOf(q)>=0);});
  }
  function fileMeta(f){var m=[f.ext||'파일'];if(f.pages)m.push(f.pages+'장');m.push(sizeLabel(f.bytes));return m.join(' · ');}
  function rowHTML(f,now){
    return '<button type="button" class="pf-row" data-file-open="'+esc(f.id)+'"><span class="pf-doc-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 4h16v12H4zM12 16v4m-4 0h8M7 8h10M7 12h6"/></svg></span>'
      +'<span class="pf-ttl"><b>'+esc(f.title)+(isNew(f.date,now)?' <u>NEW</u>':'')+'</b>'+(f.sum?'<i>'+esc(f.sum)+'</i>':'')+'</span>'
      +'<span class="pf-file">'+esc(fileMeta(f))+'</span><span class="pf-preview">미리보기</span></button>';
  }
  function listHTML(shown,q,now){
    return '<div class="pf-shelf"><div class="pf-head"><h2>자료실</h2><p>훈련과 경기 준비에 내려받아 쓰는 양식</p></div>'
      +(shown.length?'<div class="pf-board">'
        +shown.map(function(f){return rowHTML(f,now);}).join('')+'</div>'
      :'<div class="pf-status" role="status"><p>'+(q?'찾는 글이 없습니다.':'첫 글을 준비하고 있습니다.')+'</p></div>')+'</div>';
  }
  function iosShare(w){var n=w.navigator||{},ua=String(n.userAgent||'');
    return !!(n.share&&w.File&&w.fetch&&(n.maxTouchPoints||0)>0&&/iPhone|iPad|iPod|Macintosh/.test(ua)&&!/Android/.test(ua));}
  function downHTML(f,label){return '<a class="pf-down" href="'+esc(f.file)+'" download="'+esc(f.name||'')+'" data-file-down="'+esc(f.id)+'">'+esc(label)+'</a>';}
  function postHTML(f){
    var back='<button type="button" class="pf-back" data-file-back>← 자료실 목록</button>';
    function sec(h,body){return body?'<h4>'+h+'</h4>'+body:'';}
    var shots=(f.shots||[]).filter(function(s){return s&&okPath(s[0]);});
    return '<article class="pf-post" data-file-post="'+esc(f.id)+'">'+back
      +'<header><span class="pf-kind">'+esc(f.kind)+'</span><h1 tabindex="-1">'+esc(f.title)+'</h1><p class="pf-by">'+esc([f.by,when(f.date)].filter(Boolean).join(' · '))+'</p></header>'
      +'<div class="pf-filebox">'+(okPath(f.cover)?'<img src="'+esc(f.cover)+'" alt="">':'')+'<div><b>'+esc(f.name||f.title)+'</b><span>'+esc(fileMeta(f))+'</span></div>'+downHTML(f,'내려받기')+'</div>'
      +sec('소개',(f.intro||[]).map(function(p){return '<p>'+esc(p)+'</p>';}).join(''))
      +sec('들어 있는 양식',(f.parts||[]).length?'<ul>'+f.parts.map(function(p){return '<li>'+esc(p)+'</li>';}).join('')+'</ul>':'')
      +(shots.length?'<div class="pf-shots">'+shots.map(function(s){return '<figure><img src="'+esc(s[0])+'" alt="" loading="lazy"><figcaption>'+esc(s[1])+'</figcaption></figure>';}).join('')+'</div>':'')
      +sec('쓰는 법',(f.howto||[]).length?'<ol>'+f.howto.map(function(p){return '<li>'+esc(p)+'</li>';}).join('')+'</ol>':'')
      +'<div class="pf-foot">'+downHTML(f,'내려받기 · '+sizeLabel(f.bytes))+back+'</div></article>';
  }
  var L='var(--line,#E3E6EA)',CSS=''
    +'html body.pr-files #wrap#wrap#wrap .comm-nav{display:none!important}'
    +'.pf-shelf{max-width:40rem;margin:0 auto}.pf-head{margin:0 0 var(--sp-3)}.pf-head h2,.pf-head p{margin:0}.pf-head p{font-size:var(--t-3);color:var(--c-muted)}'
    +'.pf-board{display:grid;gap:var(--sp-2)}'
    +'.pf-row{font:inherit;color:inherit;text-align:left;background:var(--c-surface);border:1px solid var(--c-line);width:100%;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:var(--sp-1) var(--sp-2);align-items:center;padding:var(--sp-2);min-height:64px}'
    +'#grid .pf-row{border-radius:var(--r-3);cursor:pointer}button.pf-row:hover{background:var(--surface-2,#F4F5F8)}'
    +'.pf-doc-icon{grid-row:span 2;display:grid;place-items:center;width:36px;height:36px;border-radius:var(--r-2);color:var(--c-act);background:var(--c-act-soft)}.pf-doc-icon svg{width:18px;height:18px}'
    +'.pf-file{grid-column:2;grid-row:2;color:var(--c-muted);font-size:var(--t-3)}'
    +'.pf-preview{grid-column:3;grid-row:1/span 2;padding:var(--sp-1) var(--sp-2);border:1px solid var(--c-line);border-radius:var(--r-2);color:var(--c-act);font-size:var(--t-3);font-weight:700;white-space:nowrap}'
    +'.pf-kind{justify-self:start;font-size:12px;font-weight:500;border:1px solid '+L+';border-radius:999px;padding:2px 10px;background:var(--surface-2,#F4F5F8);white-space:nowrap}'
    +'.pf-ttl{display:flex;flex-direction:column;min-width:0}.pf-ttl b{font-size:var(--t-4)}.pf-ttl i{font-style:normal;font-size:var(--t-3);color:var(--c-muted)}.pf-ttl u{text-decoration:none;color:var(--c-bad);font-size:var(--t-2);font-weight:700}'
    +'.pf-status{padding:48px 16px;text-align:center;opacity:.7}'
    +'.pf-post{max-width:720px;margin:0 auto;display:flex;flex-direction:column;gap:14px;font-size:15px;line-height:1.65}'
    +'.pf-back{font:inherit;font-size:14px;color:inherit;opacity:.7;background:transparent;border:0;padding:0;min-height:40px;cursor:pointer;align-self:flex-start}'
    +'.pf-post header{border-bottom:1px solid '+L+';padding-bottom:14px}.pf-post h1{font-size:26px;line-height:1.3;margin:8px 0 4px;outline:0}.pf-by{font-size:13px;opacity:.65;margin:0}'
    +'.pf-post h4{font-size:16px;margin:10px 0 0}.pf-post p,.pf-post ul,.pf-post ol{margin:0}.pf-post ul,.pf-post ol{padding-left:20px}'
    +'.pf-filebox{display:flex;align-items:center;gap:14px;flex-wrap:wrap;border:1px solid '+L+';background:var(--surface-2,#F4F5F8);border-radius:12px;padding:12px 14px}'
    +'.pf-filebox img{width:84px;border:1px solid '+L+';border-radius:6px;display:block}.pf-filebox div{display:flex;flex-direction:column;min-width:0;flex:1 1 180px}.pf-filebox span{font-size:13px;opacity:.65}'
    +'.pf-down{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 22px;border-radius:10px;background:var(--ps-navy,#14213D);color:#fff;font-weight:700;font-size:15px;text-decoration:none;white-space:nowrap}'
    +'.pf-shots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.pf-shots figure{margin:0}.pf-shots img{display:block;width:100%;border:1px solid '+L+';border-radius:8px;background:#fff}.pf-shots figcaption{font-size:12px;opacity:.65;margin-top:4px}'
    +'.pf-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-top:1px solid '+L+';padding-top:16px;margin-top:8px}'
    +'@media(max-width:700px){'
    +'.pf-post h1{font-size:21px}.pf-shots{grid-template-columns:repeat(2,minmax(0,1fr))}.pf-filebox .pf-down,.pf-foot .pf-down{flex:1 1 100%}}';
  function create(options){
    var doc=options.doc,host=doc.getElementById('grid'),count=doc.getElementById('commCount'),selected='',query='',listY=0,bound=false;
    if(!doc.getElementById('ps-files-css')){var st=doc.createElement('style');st.id='ps-files-css';st.textContent=CSS;doc.head.appendChild(st);}
    function win(){return doc.defaultView;}
    var split=win()&&win().communitySplit,pane=split?split.detail:host;
    function paint(focus){
      if(!options.active())return;
      doc.body.classList.add('pr-files');
      var f=selected&&find(LIST,selected);
      if(selected&&!f)selected='';
      var shown=select(LIST,query);
      if(split){
        if(count)count.textContent='자료 '+shown.length+'개';
        if(host.dataset.filesQuery!==query||!host.querySelector('.pf-board')){host.innerHTML=listHTML(shown,query);host.dataset.filesQuery=query;}
        if(!f&&!split.phone.matches)f=shown[0];
        if(!f){split.reset();return;}
        split.select(host.querySelector('[data-file-open="'+f.id+'"]'),!!selected);
      }
      if(f){
        if(count&&!split)count.textContent='';
        if(!pane.querySelector('[data-file-post="'+f.id+'"]'))pane.innerHTML=postHTML(f);
        if(focus){var h=pane.querySelector('h1');if(h&&h.focus)h.focus({preventScroll:true});if(win()&&win().scrollTo)win().scrollTo(0,0);}
        return;
      }
      if(count)count.textContent='자료 '+shown.length+'개';
      host.innerHTML=listHTML(shown,query);
    }
    /* 3.401 — 아이폰 · 아이패드: «내려받기» 링크를 그대로 열면 설치 앱 창이 파일 미리보기로 바뀌고 돌아올 길이 없다(사용자 12/3).
       파일을 받아 공유 시트(«파일에 저장» · 다른 앱으로 열기)로 넘긴다 — 앱 화면은 그대로. 공유를 못 하는 기기는 원래 링크. */
    var held={},busy='';
    function shareOut(a,f){
      var w=win(),nav=w&&w.navigator;
      function label(t){a.textContent=t;}
      function give(file){
        return nav.share({files:[file]}).then(function(){label('내려받기');},function(e){
          if(e&&e.name==='AbortError'){label('내려받기');return;}
          held[f.id]=file;label('준비됨 · 한 번 더 눌러 저장');   /* 받는 사이 누름의 효력이 끝난 기기 — 다음 누름은 바로 공유 */
        });
      }
      if(held[f.id])return give(held[f.id]);
      if(busy)return;
      busy=f.id;label('받는 중…');
      w.fetch(a.href).then(function(r){if(!r.ok)throw new Error('http');return r.blob();}).then(function(b){
        var file=new w.File([b],f.name||'file',{type:b.type||'application/octet-stream'});
        busy='';
        if(nav.canShare&&!nav.canShare({files:[file]}))throw new Error('share');
        return give(file);
      }).catch(function(){busy='';label('내려받기');if(w.toast)w.toast('파일을 받지 못했습니다. 다시 눌러 주세요.');});
    }
    function click(e){
      if(!options.active()||!e.target||!e.target.closest)return;
      var d=e.target.closest('[data-file-down]');
      if(d){var w0=win(),f0=find(LIST,d.getAttribute('data-file-down'));
        if(f0&&w0&&iosShare(w0)){e.preventDefault();shareOut(d,f0);}
        return;}
      var o=e.target.closest('[data-file-open]'),b=e.target.closest('[data-file-back]');
      if(o){listY=win()?win().scrollY||0:0;selected=o.getAttribute('data-file-open');paint(true);}
      else if(b){selected='';if(split)split.list();paint();if(win()&&win().scrollTo)win().scrollTo(0,listY);}
    }
    return {
      render:function(q){q=String(q||'');if(q!==query){query=q;selected='';}if(!bound){bound=true;(split?host.closest('.comm-shell'):host).addEventListener('click',click);}paint();},
      open:function(id){selected=String(id||'');paint(true);},
      state:function(){return {selected:selected,query:query};},
      leave:function(){doc.body.classList.remove('pr-files');}
    };
  }
  return {LIST:LIST,create:create,select:select,find:find,listHTML:listHTML,postHTML:postHTML,rowHTML:rowHTML,sizeLabel:sizeLabel,okPath:okPath,when:when,isNew:isNew,iosShare:iosShare};
});
