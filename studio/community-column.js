/* 3.396 — 커뮤니티 «칼럼» 칸: 정한 필진만 쓰는 글(글 · 소제목 · 사진 · 보관함 작전판).
   글은 ps_community 의 한 줄(cat 'column' · item {type:'column',v:1,blocks}) — 조회 · 좋아요 · 신고 · 관리자 «글 숨기기»가 그대로 따라온다.
   필진은 서버 표 ps_column_writers(uid,name) — 목록은 그 계정의 글만 받는다(다른 계정이 cat 을 흉내 내도 보이지 않는다 · 서버 트리거도 막는다).
   남이 쓴 값은 esc 로만 넣고, 사진은 base64 그림 data URL 만 그린다. */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSCommunityColumn=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  var CAT='column',MAX={blocks:60,img:10,board:4,text:8000,title:80,sum:140,cap:80,imgChars:900000};
  var IMG_RE=/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+\/]+=*$/;
  var UID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var COLS='id,owner,owner_name,title,summary,cat,thumb,views,likes,created_at';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function array(v){return Array.isArray(v)?v:[];}
  function text(v,n){return String(v==null?'':v).replace(/\r\n?/g,'\n').slice(0,n);}
  function okImg(s){return typeof s==='string'&&s.length<=MAX.imgChars&&IMG_RE.test(s)?s:'';}
  /* 저장본 · 받은 글을 같은 규칙으로 거른다(모르는 칸 · 넘치는 것은 버린다) */
  function cleanBlocks(rows){
    var out=[],img=0,board=0;
    array(rows).forEach(function(b){
      if(!b||typeof b!=='object'||out.length>=MAX.blocks)return;
      if(b.t==='h'){var h=text(b.text,120).replace(/\n/g,' ').trim();if(h)out.push({t:'h',text:h});}
      else if(b.t==='p'){var p=text(b.text,MAX.text);if(p.trim())out.push({t:'p',text:p});}
      else if(b.t==='img'){var src=okImg(b.src);if(src&&img<MAX.img){img++;out.push({t:'img',src:src,cap:text(b.cap,MAX.cap).replace(/\n/g,' ').trim()});}}
      else if(b.t==='board'){if(b.item&&typeof b.item==='object'&&board<MAX.board){board++;out.push({t:'board',name:text(b.name,60).trim(),kind:text(b.kind,12).trim(),thumb:typeof b.thumb==='string'?b.thumb:'',item:b.item});}}
    });
    return out;
  }
  function paras(t){return text(t,MAX.text).split(/\n{2,}/).map(function(s){return s.trim();}).filter(Boolean).map(function(s){return '<p>'+esc(s).replace(/\n/g,'<br>')+'</p>';}).join('');}
  function readMin(blocks){var n=0;array(blocks).forEach(function(b){if(b&&(b.t==='p'||b.t==='h'))n+=String(b.text||'').length;});return Math.max(1,Math.ceil(n/500));}
  function when(v){var d=new Date(v);return v&&isFinite(d.getTime())?d.getFullYear()+'. '+(d.getMonth()+1)+'. '+d.getDate()+'.':'';}
  function writersRead(rows){var seen={},out=[];array(rows).forEach(function(r){if(!r||!UID_RE.test(r.uid||'')||seen[r.uid])return;seen[r.uid]=1;out.push({uid:r.uid,name:text(r.name,30).trim()});});return out;}
  function listRead(rows,writers){
    var by={},seen={};array(writers).forEach(function(w){by[w.uid]=w;});
    return array(rows).filter(function(p){if(!p||typeof p.id!=='string'||!p.id||seen[p.id]||p.cat!==CAT||!by[p.owner]||p.deleted===true)return false;seen[p.id]=1;return true;})
      .map(function(p){return {id:p.id,owner:p.owner,by:by[p.owner].name||text(p.owner_name,30)||'필진',title:text(p.title,MAX.title),summary:text(p.summary,MAX.sum),cover:okImg(p.thumb),views:+p.views||0,likes:+p.likes||0,created_at:p.created_at};});
  }
  function select(list,q){q=String(q||'').trim().toLowerCase();return array(list).filter(function(p){return !q||[p.title,p.summary,p.by].join(' ').toLowerCase().indexOf(q)>=0;});}
  function cardHTML(p){
    return '<button type="button" class="pc-card'+(p.cover?'':' pc-nocover')+'" data-col="'+esc(p.id)+'" aria-label="'+esc(p.title)+' — 칼럼 읽기">'
      +(p.cover?'<span class="pc-cover"><img alt="" loading="lazy" decoding="async" src="'+esc(p.cover)+'"></span>':'')
      +'<span class="pc-copy"><span class="pc-kicker">칼럼</span><strong>'+esc(p.title)+'</strong>'+(p.summary?'<span class="pc-sum">'+esc(p.summary)+'</span>':'')
      +'<span class="pc-meta">'+esc(p.by)+(when(p.created_at)?' · '+esc(when(p.created_at)):'')+'</span></span></button>';
  }
  /* deps.thumb(svg) — 작전판 그림(정리된 SVG → <img>) */
  function bodyHTML(blocks,deps){
    var k=-1;
    return array(blocks).map(function(b){
      if(b.t==='h')return '<h2>'+esc(b.text)+'</h2>';
      if(b.t==='p')return paras(b.text);
      if(b.t==='img')return '<figure class="pc-fig"><img alt="'+esc(b.cap)+'" loading="lazy" decoding="async" src="'+esc(okImg(b.src))+'">'+(b.cap?'<figcaption>'+esc(b.cap)+'</figcaption>':'')+'</figure>';
      if(b.t==='board'){k++;return '<figure class="pc-fig pc-boardfig"><button type="button" class="pc-play" data-col-play="'+k+'">'+(deps&&deps.thumb?deps.thumb(b.thumb):'')+'<span>▶ 작전판 보기</span></button>'+(b.name?'<figcaption>'+esc(b.kind?b.kind+' · ':'')+esc(b.name)+'</figcaption>':'')+'</figure>';}
      return '';
    }).join('');
  }
  function articleHTML(p,blocks,o){
    o=o||{};
    var back='<button type="button" class="pc-back" data-col-back>← 칼럼 목록</button>';
    return '<article class="pc-reader" data-col-reader="'+esc(p.id)+'"><div class="pc-bar">'+back+(o.mine?'<span class="pc-own"><button type="button" data-col-edit>고치기</button><button type="button" data-col-del>삭제</button></span>':'')+'</div>'
      +'<header class="pc-title"><span class="pc-kicker">칼럼</span><h1 tabindex="-1">'+esc(p.title)+'</h1>'+(p.summary?'<p class="pc-lead">'+esc(p.summary)+'</p>':'')
      +'<div class="pc-by">'+esc(p.by)+(when(p.created_at)?' · '+esc(when(p.created_at)):'')+' · 읽는 데 '+readMin(blocks)+'분</div></header>'
      +'<div class="pc-body">'+bodyHTML(blocks,o)+'</div>'
      +'<div class="pc-bottom"><button type="button" class="likebtn pc-like'+(o.liked?' on':'')+'" data-col-like aria-label="좋아요"><span class="lc">'+(+p.likes||0)+'</span></button>'+back+(o.mine?'':'<button type="button" class="pc-report" data-col-report>신고</button>')+'</div></article>';
  }
  var CSS=''
    +'html body.pr-column #wrap#wrap#wrap .comm-nav{display:none!important}'
    +'.pc-shelf{max-width:1080px;margin:0 auto}.pc-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:4px 0 16px}.pc-head h2{font-size:18px;margin:0}'
    +'.pc-write,.pc-btn{font:inherit;font-weight:600;border:1px solid var(--line,#E3E6EA);background:var(--surface,#fff);color:inherit;border-radius:10px;min-height:40px;padding:0 14px;cursor:pointer}'
    +'.pc-write,.pc-btn.primary{background:var(--ps-navy,#14213D);border-color:var(--ps-navy,#14213D);color:#fff}.pc-btn[disabled]{opacity:.5;cursor:default}'
    +'.pc-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:16px}'
    +'.pc-card{font:inherit;color:inherit;text-align:left;display:flex;flex-direction:column;background:var(--surface,#fff);border:1px solid var(--line,#E3E6EA);border-radius:14px;overflow:hidden;padding:0;cursor:pointer}'
    +'.pc-card:hover{border-color:var(--ps-navy,#14213D)}.pc-cover{display:block;position:relative;aspect-ratio:16/9;overflow:hidden;background:var(--surface-2,#F1F2F4)}.pc-cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}'
    +'.pc-copy{display:flex;flex-direction:column;gap:6px;padding:16px}.pc-nocover .pc-copy{padding-top:22px}.pc-copy strong{font-size:17px;line-height:1.4;font-weight:600}'
    +'.pc-kicker{font-size:12px;letter-spacing:.08em;font-weight:600;opacity:.55}.pc-sum{font-size:14px;line-height:1.55;opacity:.75;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.pc-meta,.pc-by{font-size:13px;opacity:.6}'
    +'.pc-status{padding:56px 16px;text-align:center;opacity:.75}.pc-status button{margin-top:10px}'
    +'.pc-reader,.pc-edit{max-width:720px;margin:0 auto;background:var(--surface,#fff);border:1px solid var(--line,#E3E6EA);border-radius:16px;padding:20px clamp(16px,4vw,40px) 32px}'
    +'.pc-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:20px;flex-wrap:wrap}.pc-back,.pc-own button,.pc-report{font:inherit;background:none;border:0;color:inherit;opacity:.7;cursor:pointer;min-height:40px;padding:0 6px}.pc-own{display:flex;gap:6px}'
    +'.pc-title h1{font-size:clamp(24px,4.6vw,32px);line-height:1.3;margin:8px 0 10px;outline:0}.pc-lead{font-size:17px;line-height:1.6;opacity:.8;margin:0 0 10px}.pc-title{padding-bottom:20px;border-bottom:1px solid var(--line,#E3E6EA);margin-bottom:24px}'
    +'.pc-body{font-size:17px;line-height:1.85;word-break:keep-all;overflow-wrap:anywhere}.pc-body p{margin:0 0 1.2em}.pc-body h2{font-size:21px;line-height:1.4;margin:1.8em 0 .7em}'
    +'.pc-fig{margin:1.6em 0}.pc-fig img{max-width:100%;height:auto;display:block;border-radius:10px;margin:0 auto}.pc-fig figcaption{font-size:13px;opacity:.6;text-align:center;margin-top:8px}'
    +'.pc-play{position:relative;display:block;width:100%;padding:0;border:1px solid var(--line,#E3E6EA);border-radius:12px;overflow:hidden;background:#15172b;cursor:pointer}.pc-play img{width:100%;border-radius:0}'
    +'.pc-play span{position:absolute;left:12px;bottom:12px;background:rgba(0,0,0,.72);color:#fff;font:600 14px/1 inherit;font-family:inherit;padding:10px 14px;border-radius:999px}'
    +'.pc-bottom{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:32px;padding-top:16px;border-top:1px solid var(--line,#E3E6EA)}.pc-bottom .pc-report{margin-left:auto}'
    +'.pc-edit label{display:block;font-size:13px;font-weight:600;opacity:.7;margin:14px 0 6px}.pc-edit input[type=text],.pc-edit textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;color:inherit;background:var(--surface,#fff);border:1px solid var(--line,#E3E6EA);border-radius:10px;padding:10px 12px}'
    +'.pc-edit textarea{min-height:160px;line-height:1.7;resize:vertical}.pc-edit input.pc-t{font-size:20px;font-weight:600}'
    +'.pc-blk{border:1px solid var(--line,#E3E6EA);border-radius:12px;padding:10px 12px 12px;margin-top:12px;background:var(--surface-2,#F7F8F9)}.pc-blk-head{display:flex;align-items:center;justify-content:space-between;font-size:13px;font-weight:600;opacity:.75;margin-bottom:8px}'
    +'.pc-blk-head span:last-child{display:flex;gap:4px}.pc-blk-head button{font:inherit;min-width:40px;min-height:36px;border:1px solid var(--line,#E3E6EA);background:var(--surface,#fff);color:inherit;border-radius:8px;cursor:pointer}'
    +'.pc-blk img{max-width:100%;max-height:260px;display:block;border-radius:8px;margin:0 auto 8px}.pc-add{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}.pc-note{font-size:13px;line-height:1.6;opacity:.65;margin-top:14px}'
    +'.pc-pick{margin-top:12px;border:1px solid var(--line,#E3E6EA);border-radius:12px;max-height:320px;overflow:auto;background:var(--surface,#fff)}.pc-pick button{font:inherit;color:inherit;display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line,#E3E6EA);padding:8px 10px;min-height:56px;cursor:pointer}'
    +'.pc-pick img{width:72px;height:48px;object-fit:cover;border-radius:6px;margin:0;flex:none}.pc-pick small{opacity:.6;margin-left:auto;flex:none}.pc-pick .noimg{width:72px;font-size:11px;opacity:.5;flex:none}'
    +'@media(max-width:640px){.pc-reader,.pc-edit{border-radius:0;border-left:0;border-right:0;margin:0 -12px;padding:16px 16px 28px}.pc-body{font-size:16px}.pc-add .pc-btn{flex:1 1 40%}}';

  function create(options){
    var doc=options.doc,win=doc.defaultView,D=options.deps,host=doc.getElementById('grid'),count=doc.getElementById('commCount');
    var writers=null,list=null,loading=null,error=false,cache={},selected='',query='',seq=0,draft=null,picking=false,busy=false,listY=0;
    if(!doc.getElementById('ps-column-css')){var st=doc.createElement('style');st.id='ps-column-css';st.textContent=CSS;doc.head.appendChild(st);}
    var diag=null;function note(e){diag=e;}   /* 빈 catch 대신 — state().diag */
    function active(){return options.active();}
    function me(){try{return D.sess()||null;}catch(_){return null;}}
    function say(m){try{D.toast(m);}catch(e){note(e);}}
    function api(path,init,auth){return options.fetch(D.base()+path,Object.assign({headers:D.hd(auth)},init||{}));}
    function writer(){var s=me();if(!s||!s.uid||!s.at||!writers)return null;for(var i=0;i<writers.length;i++)if(writers[i].uid===s.uid)return writers[i];return null;}
    function find(id){for(var i=0;list&&i<list.length;i++)if(list[i].id===id)return list[i];return null;}
    function status(msg,retry){host.innerHTML='<div class="pc-status" role="status"><p>'+esc(msg)+'</p>'+(retry?'<button type="button" class="pc-btn" data-col-retry>다시 시도</button>':'')+'</div>';if(count)count.textContent='';}
    function load(force){
      if(loading)return loading;
      error=false;if(force)list=null;
      loading=api('/rest/v1/ps_column_writers?select=uid,name').then(function(r){return r.ok?r.json():[];}).then(function(rows){
        writers=writersRead(rows);
        if(!writers.length){list=[];return;}
        return api('/rest/v1/ps_community?select='+COLS+'&cat=eq.'+CAT+'&owner=in.('+writers.map(function(w){return w.uid;}).join(',')+')&deleted=eq.false&order=created_at.desc&limit=100')
          .then(function(r){if(!r.ok)throw Error('column list');return r.json();}).then(function(rows){list=listRead(rows,writers);});
      }).catch(function(){error=true;}).then(function(){loading=null;if(active())paint();});
      return loading;
    }
    function paint(){
      if(!active())return;
      doc.body.classList.add('pr-column');
      if(draft){paintEdit();return;}
      if(!list){status(error?'칼럼을 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요.':'칼럼을 불러오는 중…',error);if(!error)load();return;}
      if(selected){if(host.querySelector('[data-col-reader]'))return;read(selected,false);return;}
      var shown=select(list,query),w=writer();
      if(count)count.textContent='칼럼 '+shown.length+'편'+(query?' · 전체 '+list.length+'편':'');
      host.innerHTML='<div class="pc-shelf"><div class="pc-head"><h2>칼럼</h2>'+(w?'<button type="button" class="pc-write" data-col-new>＋ 칼럼 쓰기</button>':'')+'</div>'
        +(shown.length?'<div class="pc-list">'+shown.map(cardHTML).join('')+'</div>':'<div class="pc-status"><p>'+(query?'찾는 칼럼이 없습니다.':'첫 칼럼을 준비하고 있습니다.')+'</p></div>')+'</div>';
    }
    function read(id,focus){
      var p=find(id),ticket=++seq;if(!p){selected='';paint();return;}
      selected=id;
      if(!cache[id])status('칼럼을 불러오는 중…');
      var got=cache[id]?Promise.resolve(cache[id]):api('/rest/v1/ps_community?id=eq.'+encodeURIComponent(id)+'&select=item').then(function(r){if(!r.ok)throw Error('column');return r.json();})
        .then(function(j){var it=j&&j[0]&&j[0].item;if(!it||it.type!==CAT)throw Error('shape');return cleanBlocks(it.blocks);});
      return got.then(function(blocks){
        var first=!cache[id];cache[id]=blocks;
        if(ticket!==seq||selected!==id||!active()||draft)return;
        var s=me(),liked=false;try{liked=D.myLikes().has(id);}catch(e){note(e);}
        host.innerHTML=articleHTML(p,blocks,{mine:!!(s&&s.uid===p.owner&&writer()),liked:liked,thumb:D.thumbImg});
        try{D.paintLike(host.querySelector('[data-col-like]'),liked,p.likes);}catch(e){note(e);}
        if(count)count.textContent='칼럼 · '+p.by;
        if(first){try{api('/rest/v1/rpc/ps_comm_view',{method:'POST',body:JSON.stringify({pid:id})});}catch(e){note(e);}}
        if(focus){win.scrollTo(0,0);host.querySelector('.pc-title h1').focus({preventScroll:true});}
      }).catch(function(){if(ticket===seq&&active())status('칼럼을 불러오지 못했습니다. 다시 시도해 주세요.',true);});
    }
    function back(){var last=selected;selected='';seq++;paint();var b=last&&host.querySelector('[data-col="'+last.replace(/["\\]/g,'')+'"]');if(b)b.focus({preventScroll:true});win.scrollTo(0,listY);}
    function play(k){
      var p=find(selected),boards=array(cache[selected]).filter(function(b){return b.t==='board';}),b=boards[k];if(!p||!b)return;
      try{D.openPost({id:p.id+'#'+k,col:true,title:b.name||p.title,owner_name:p.by,cat:'',age:'',summary:'',thumb:b.thumb,item:b.item});}catch(_){say('작전판을 열지 못했습니다');}
    }
    /* ── 쓰기 ── */
    function draftNew(p,blocks){return {id:p?p.id:'',title:p?p.title:'',summary:p?p.summary:'',blocks:p?JSON.parse(JSON.stringify(blocks)):[{t:'p',text:''}]};}
    function dirty(){return !!draft&&(!!draft.title.trim()||draft.blocks.some(function(b){return b.t!=='p'||String(b.text||'').trim();}));}
    function blkHTML(b,i){
      var name=b.t==='h'?'소제목':b.t==='img'?'사진':b.t==='board'?'작전판':'글',n=draft.blocks.length;
      var body=b.t==='h'?'<input type="text" maxlength="120" data-f="text" aria-label="소제목" placeholder="소제목" value="'+esc(b.text)+'">'
        :b.t==='img'?'<img alt="" src="'+esc(okImg(b.src))+'"><input type="text" maxlength="'+MAX.cap+'" data-f="cap" aria-label="사진 설명" placeholder="사진 설명 (선택)" value="'+esc(b.cap)+'">'
        :b.t==='board'?D.thumbImg(b.thumb)+'<div class="pc-meta">'+esc((b.kind?b.kind+' · ':'')+b.name)+'</div>'
        :'<textarea maxlength="'+MAX.text+'" data-f="text" aria-label="글" placeholder="여기에 씁니다. 빈 줄로 문단을 나눕니다.">'+esc(b.text)+'</textarea>';
      return '<div class="pc-blk" data-i="'+i+'"><div class="pc-blk-head"><span>'+name+'</span><span><button type="button" data-col-up aria-label="위로"'+(i?'':' disabled')+'>↑</button><button type="button" data-col-down aria-label="아래로"'+(i<n-1?'':' disabled')+'>↓</button><button type="button" data-col-rm aria-label="'+name+' 지우기">✕</button></span></div>'+body+'</div>';
    }
    function paintEdit(){
      if(count)count.textContent=draft.id?'칼럼 고치기':'칼럼 쓰기';
      host.innerHTML='<div class="pc-edit"><div class="pc-bar"><button type="button" class="pc-back" data-col-cancel>← 닫기</button><button type="button" class="pc-btn primary" data-col-publish'+(busy?' disabled':'')+'>'+(busy?'올리는 중…':draft.id?'고친 내용 올리기':'올리기')+'</button></div>'
        +'<label for="pcTitle">제목</label><input type="text" class="pc-t" id="pcTitle" maxlength="'+MAX.title+'" value="'+esc(draft.title)+'">'
        +'<label for="pcSum">한 줄 소개 (목록에 보입니다)</label><input type="text" id="pcSum" maxlength="'+MAX.sum+'" value="'+esc(draft.summary)+'">'
        +'<div class="pc-blocks">'+draft.blocks.map(blkHTML).join('')+'</div>'
        +'<div class="pc-add" role="group" aria-label="더하기"><button type="button" class="pc-btn" data-col-add="p">＋ 글</button><button type="button" class="pc-btn" data-col-add="h">＋ 소제목</button><button type="button" class="pc-btn" data-col-add="img">＋ 사진</button><button type="button" class="pc-btn" data-col-add="board">＋ 작전판</button></div>'
        +'<input type="file" id="pcFile" accept="image/jpeg,image/png,image/webp" multiple hidden><div id="pcPick"></div>'
        +'<p class="pc-note">사진은 '+MAX.img+'장, 작전판은 '+MAX.board+'개까지 넣을 수 있습니다. 사진 속 사람의 동의와 저작권은 올리기 전에 확인해 주세요. 작전판의 선수 이름 · 사진은 자동으로 빠집니다. 쓰던 글은 이 창을 닫거나 새로 고치면 사라집니다.</p></div>';
    }
    function countOf(t){return draft.blocks.filter(function(b){return b.t===t;}).length;}
    /* 3.396 — 사진은 FileReader 로 읽는다(blob: 주소의 그림은 웹킷 시험 환경에서 안 열렸다). src 는 File · Blob 또는 data URL */
    function dataOf(src){
      if(typeof src==='string')return Promise.resolve(src);
      return new Promise(function(done,fail){var fr=new win.FileReader();fr.onload=function(){done(String(fr.result||''));};fr.onerror=function(){fail(Error('read'));};fr.readAsDataURL(src);});
    }
    function shrink(src,side,q){
      return dataOf(src).then(function(url){return new Promise(function(done,fail){
        var im=new win.Image();
        im.onload=function(){try{var w=im.naturalWidth||im.width,h=im.naturalHeight||im.height,k=Math.min(1,side/Math.max(w,h,1)),c=doc.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));
          var g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);done(c.toDataURL('image/jpeg',q));}catch(e){fail(e);}};
        im.onerror=function(){fail(Error('image'));};im.src=url;
      });});
    }
    function addPhotos(files){
      var room=MAX.img-countOf('img'),rows=[].slice.call(files||[]).filter(function(f){return /^image\/(jpeg|png|webp)$/.test(f.type);}).slice(0,Math.max(0,room));
      if(!rows.length){say(room>0?'JPG · PNG · WEBP 사진을 골라 주세요':'사진은 '+MAX.img+'장까지 넣을 수 있습니다');return;}
      var d=draft;
      rows.reduce(function(chain,f){return chain.then(function(){return shrink(f,1280,.82).then(function(src){if(draft===d&&okImg(src))d.blocks.push({t:'img',src:src,cap:''});});});},Promise.resolve())
        .then(function(){if(draft===d&&active())paintEdit();},function(e){note(e);say('사진을 읽지 못했습니다');if(draft===d&&active())paintEdit();});
    }
    function boardOf(sel){
      D.pubReset();
      var item={};D.COPY_FIELDS.forEach(function(k){if(sel[k]!=null)item[k]=sel[k];});
      item.snap=D.stripSnap(item.snap);
      if(item.scenes)item.scenes=item.scenes.map(function(sc){return {snap:D.stripSnap(sc&&sc.snap),thumb:''};});
      var tr=D.stripTrainings(sel);if(tr)item.trainings=tr;
      var fr=D.stripFrames(item.frames);if(fr)item.frames=fr;else delete item.frames;
      var pg=D.stripPages(sel);if(pg){item.pages=pg;D.boardLead(item);}else delete item.pages;
      if(item.type==='match')item.type='board';
      return {t:'board',name:text(sel.name,60).trim()||D.upKindName(sel),kind:D.upKindName(sel),thumb:D.stripThumbNames(D.sanSvg(D.stripThumbPhotos(sel.thumb)))||'',item:item};
    }
    function pickBoard(){
      if(countOf('board')>=MAX.board){say('작전판은 '+MAX.board+'개까지 넣을 수 있습니다');return;}
      if(picking||!D.communityLibraryRequireUnlocked(true))return;
      var box=doc.getElementById('pcPick'),d=draft;picking=true;box.innerHTML='<div class="pc-status"><p>보관함을 여는 중…</p></div>';
      D.libStore.get(D.LIB_KEY).then(function(lib){
        picking=false;if(draft!==d||!active())return;box=doc.getElementById('pcPick');if(!box)return;
        lib=array(lib).filter(function(x){var t=(x&&x.type)||'train';return x&&x.libId&&(t==='train'||t==='setpiece'||t==='board');}).slice(0,60);
        if(!lib.length){box.innerHTML='<div class="pc-status"><p>보관함에 작전판이나 훈련이 없습니다.</p></div>';return;}
        box.innerHTML='<div class="pc-pick" role="listbox" aria-label="보관함에서 고르기">'+lib.map(function(x,i){return '<button type="button" data-col-lib="'+i+'">'+D.thumbImg(x.thumb)+'<span>'+esc(x.name||D.upKindName(x))+'</span><small>'+esc(D.upKindName(x))+'</small></button>';}).join('')+'</div>';
        box.onclick=function(e){var b=e.target.closest('[data-col-lib]');if(!b||draft!==d)return;var blk=null;try{blk=boardOf(lib[+b.dataset.colLib]);}catch(e){note(e);}
          if(!blk){say('이 자료는 넣지 못했습니다');return;}d.blocks.push(blk);paintEdit();};
        box.scrollIntoView({block:'nearest'});
      },function(){picking=false;say('보관함을 열지 못했습니다');var b=doc.getElementById('pcPick');if(b)b.innerHTML='';});
    }
    function publish(){
      var w=writer(),s=me(),d=draft;if(busy||!d)return;
      if(!w||!s){say('필진 계정으로 로그인해 주세요');return;}
      var title=d.title.trim(),blocks=cleanBlocks(d.blocks);
      if(!title){say('제목을 적어 주세요');var t=doc.getElementById('pcTitle');if(t)t.focus();return;}
      if(!blocks.some(function(b){return b.t==='p';})){say('글을 한 문단 이상 적어 주세요');return;}
      var firstImg=blocks.filter(function(b){return b.t==='img';})[0];
      busy=true;paintEdit();
      (firstImg?shrink(firstImg.src,640,.72).catch(function(e){note(e);return '';}):Promise.resolve('')).then(function(cover){
        var body={title:title,summary:d.summary.trim(),thumb:okImg(cover),item:{type:CAT,v:1,blocks:blocks}};
        if(!d.id){body.id='K'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);body.owner=s.uid;body.owner_name=w.name||'필진';body.cat=CAT;body.age='';body.players='';}
        var payload=JSON.stringify(body),bytes=D.commBytes(payload);
        if(bytes>D.COMM_MAX_BYTES)throw 'big';
        return api(d.id?'/rest/v1/ps_community?id=eq.'+encodeURIComponent(d.id)+'&owner=eq.'+s.uid:'/rest/v1/ps_community',{method:d.id?'PATCH':'POST',body:payload},s.at).then(function(r){if(r.status===401)throw 'auth';if(!r.ok)throw r.status;return body.id||d.id;});
      }).then(function(id){
        busy=false;if(draft===d)draft=null;delete cache[id];selected='';say(d.id?'고친 내용을 올렸습니다':'칼럼을 올렸습니다');load(true);if(active())paint();
      },function(e){
        busy=false;say(e==='big'?'용량이 커서 올릴 수 없습니다 — 사진이나 작전판을 줄여 주세요':e==='auth'?'로그인이 만료됐습니다 — 다시 로그인해 주세요':e===403||e===401?'필진으로 등록된 계정만 올릴 수 있습니다':'올리지 못했습니다 — 잠시 뒤 다시 시도해 주세요');
        if(draft===d&&active())paintEdit();
      });
    }
    function remove(){
      var p=find(selected),s=me();if(!p||!s||s.uid!==p.owner||!win.confirm('이 칼럼을 삭제할까요?'))return;
      api('/rest/v1/ps_community?id=eq.'+encodeURIComponent(p.id)+'&owner=eq.'+s.uid,{method:'DELETE'},s.at).then(function(r){if(!r.ok)throw 0;say('삭제했습니다');selected='';delete cache[p.id];load(true);paint();}).catch(function(){say('삭제하지 못했습니다');});
    }
    host.addEventListener('input',function(e){
      if(!active()||!draft)return;var t=e.target;
      if(t.id==='pcTitle')draft.title=t.value;else if(t.id==='pcSum')draft.summary=t.value;
      else{var blk=t.closest('.pc-blk'),f=t.getAttribute('data-f');if(blk&&f&&draft.blocks[+blk.dataset.i])draft.blocks[+blk.dataset.i][f]=t.value;}
    });
    host.addEventListener('change',function(e){if(active()&&draft&&e.target.id==='pcFile'){addPhotos(e.target.files);e.target.value='';}});
    host.addEventListener('click',function(e){
      if(!active())return;
      var b=e.target.closest('button');if(!b||!host.contains(b))return;
      if(b.hasAttribute('data-col')){listY=win.scrollY;read(b.getAttribute('data-col'),true);}
      else if(b.hasAttribute('data-col-back'))back();
      else if(b.hasAttribute('data-col-retry')){if(list&&selected)read(selected,true);else load(true);}
      else if(b.hasAttribute('data-col-play'))play(+b.getAttribute('data-col-play'));
      else if(b.hasAttribute('data-col-like')){var p=find(selected);if(p)try{D.toggleLike(p,b);}catch(e){note(e);}}
      else if(b.hasAttribute('data-col-report')){var s=me();try{api('/rest/v1/ps_comm_reports',{method:'POST',body:JSON.stringify({pub_id:selected,reporter:(s&&s.uid)||null,reason:''})},s&&s.at);}catch(e){note(e);}b.disabled=true;say('신고했습니다. 운영자가 확인합니다.');}
      else if(b.hasAttribute('data-col-new')){if(writer()){draft=draftNew();paintEdit();win.scrollTo(0,0);}}
      else if(b.hasAttribute('data-col-edit')){var q=find(selected);if(q&&cache[selected]&&writer()){draft=draftNew(q,cache[selected]);paintEdit();win.scrollTo(0,0);}}
      else if(b.hasAttribute('data-col-del'))remove();
      else if(!draft)return;
      else if(b.hasAttribute('data-col-cancel')){if(!busy&&(!dirty()||win.confirm('쓰던 글을 버리고 닫을까요?'))){draft=null;paint();}}
      else if(b.hasAttribute('data-col-publish'))publish();
      else if(b.hasAttribute('data-col-add')){var t=b.getAttribute('data-col-add');
        if(draft.blocks.length>=MAX.blocks){say('더 넣을 수 없습니다');return;}
        if(t==='img'){if(countOf('img')>=MAX.img)say('사진은 '+MAX.img+'장까지 넣을 수 있습니다');else doc.getElementById('pcFile').click();}
        else if(t==='board')pickBoard();
        else{draft.blocks.push({t:t,text:''});paintEdit();var last=host.querySelector('.pc-blk:last-child [data-f]');if(last)last.focus();}}
      else{var blk=b.closest('.pc-blk');if(!blk)return;var i=+blk.dataset.i,rows=draft.blocks;
        if(b.hasAttribute('data-col-rm'))rows.splice(i,1);
        else if(b.hasAttribute('data-col-up')&&i>0)rows.splice(i-1,0,rows.splice(i,1)[0]);
        else if(b.hasAttribute('data-col-down')&&i<rows.length-1)rows.splice(i+1,0,rows.splice(i,1)[0]);
        else return;
        paintEdit();}
    });
    return {render:function(q){q=String(q||'');if(q!==query){query=q;if(!draft){selected='';seq++;}}paint();},reload:function(){return load(true);},leave:function(){doc.body.classList.remove('pr-column');},
      state:function(){return {writers:writers,list:list,selected:selected,editing:!!draft,writer:!!writer(),diag:diag};}};
  }
  return {create:create,CAT:CAT,MAX:MAX,okImg:okImg,cleanBlocks:cleanBlocks,paras:paras,readMin:readMin,writersRead:writersRead,listRead:listRead,select:select,cardHTML:cardHTML,bodyHTML:bodyHTML,articleHTML:articleHTML};
});
