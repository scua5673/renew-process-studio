// Only editorial metadata lives here. Existing readers own the content and permissions.
window.PSReadingLibrary = function(host, owner, procSetTab, podcast, letters, articles, clearSearch) {
  'use strict';
  const root=host.attachShadow({mode:'open'});
  const $=id=>root.getElementById(id);
  const {entries,books,englishTitles}=window.PSReadingCatalog;
  const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const norm=s=>s.toLowerCase().replace(/[\s#·]/g,'');
  const articlesOnly=entries.slice(46,50);
  let data=books.concat(articlesOnly), mode='all', saved=new Set(), key, onlySaved=false;
  const bookmark='<svg width="19" height="21" viewBox="0 0 20 22" aria-hidden="true"><path d="M4 3Q4 2 5 2H15Q16 2 16 3V19L10 15L4 19Z" stroke="currentColor" stroke-linejoin="round" stroke-width="1.6"/></svg>';
  root.innerHTML=`<style>
    *{box-sizing:border-box}
    :host{color:var(--c-ink);font-family:Pretendard,sans-serif;line-height:1.45;word-break:keep-all}
    main{height:100%;display:flex;flex-direction:column;min-height:0;container-type:inline-size}
    button,input{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
    button{display:inline-flex;align-items:center;justify-content:center;padding:0;min-height:44px}
    button:hover{color:var(--c-ok)}
    button:focus-visible,input:focus-visible{outline:2px solid var(--c-act);outline-offset:-2px}
    header,nav,article{display:flex;align-items:center;gap:8px}
    header{flex-wrap:wrap;padding:6px 12px;border-bottom:1px solid var(--c-line)}
    nav{margin-right:auto}
    nav button{min-width:42px;color:var(--c-muted)}
    nav button[aria-pressed=true]{box-shadow:inset 0 -2px currentColor;color:var(--c-ink);font-weight:700}
    header>button,.star{width:36px;flex-shrink:0;fill:none;color:var(--c-muted)}
    button[aria-pressed=true]{fill:currentColor;color:var(--c-act)}
    main:not(:has(#more[aria-expanded=true])) :is(.star,#saved[aria-pressed=false]){display:none}
    :host{--print:"Iowan Old Style","AppleMyungjo","AppleMyungjo Regular","Nanum Myeongjo","Batang",serif}
    header{border:0;padding:10px 8px 4px;gap:10px}
    nav{order:1;margin:0 0 0 auto}
    header>button{order:2}
    input{cursor:text;font-size:1rem;padding:10px 0;border-bottom:1px solid var(--c-muted);width:min(45%,380px);border-radius:0}
    #list{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;flex:1;min-height:0;padding:0 8px 60px}
    section{margin:28px 0 44px}
    h2{font:600 1.14rem/1.5 var(--print);letter-spacing:-.03em;margin:0 0 4px}
    h2 span{font:400 .85rem/1.5 Pretendard,sans-serif;color:var(--c-muted);margin-left:10px}
    .rail{display:flex;align-items:stretch;gap:3px;overflow-x:auto;padding:20px 8px 0;
      scroll-snap-type:x proximity;scroll-padding:8px;scrollbar-width:thin;border-bottom:1px solid var(--c-line);
      box-shadow:0 5px 0 var(--c-surface-2),0 8px 6px -6px var(--c-line)}
    article{position:relative;flex:none;display:flex;flex-direction:column;align-items:stretch;gap:0;cursor:pointer;
      scroll-snap-align:start;border:1px solid var(--c-line);border-bottom:0;background:var(--c-surface);min-width:46px}
    .title{font:500 1rem/1.45 var(--print);letter-spacing:-.02em;text-align:left;justify-content:flex-start;
      padding:14px 8px 10px;flex:1;flex-direction:column}
    .covers{gap:clamp(9px,1.25cqi,16px)}
    .covers article{width:clamp(135px,12.8cqi,165px);min-height:clamp(216px,20cqi,240px);
      background:var(--c-surface);border-color:var(--c-muted);border-left:4px solid var(--c-ink);box-shadow:2px 0 0 var(--c-surface-2)}
    .covers .title{align-items:flex-start;padding:20px 12px 13px;line-height:1.55;font-size:1.04rem;overflow-wrap:anywhere;text-wrap:pretty}
    .title strong{font-weight:800;line-height:1.38}
    .title [lang=en]{margin-top:7px;font:600 .8rem/1.25 Georgia,serif;letter-spacing:0;color:var(--c-muted);word-break:normal}
    .by{margin-top:auto;padding-top:10px;font-size:.84rem;color:var(--c-muted)}
    .cover:has([data-play]) .title{padding-block:14px 7px;line-height:1.4}
    .progress{font:400 .78rem/1.6 Pretendard,sans-serif;color:var(--c-muted)}
    [data-play]{padding:2px 10px;min-height:44px;font-size:.8rem;justify-content:space-between;gap:4px;line-height:1.3;border-top:1px solid var(--c-line)}
    [data-play] span{font-size:.7rem;color:var(--c-muted);font-variant-numeric:tabular-nums}
    .star{position:absolute;top:-14px;right:-3px;background:var(--c-surface);border:1px solid var(--c-line);border-radius:50%;min-height:32px;width:32px}
    .star svg{width:15px}
    article[aria-current=true]{box-shadow:inset 0 3px var(--c-ink)}
    @media(hover:hover){article:hover{border-color:var(--c-ink);box-shadow:2px 0 0 var(--c-line)}}
    @container(max-width:700px){
      header{gap:4px;padding:4px 4px 0}input{width:100%}nav{margin:0 auto 0 0}
      #list{padding-inline:4px}
      section{margin:15px 0 32px}
      .covers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px 7px;
        overflow:visible;padding:16px 0 0;border:0;box-shadow:none}
      .covers article{width:100%;min-width:0;min-height:clamp(158px,49cqi,226px);border-left-width:3px;
        border-bottom:1px solid var(--c-line);box-shadow:0 4px 0 var(--c-surface-2)}
      .covers .title{font-size:clamp(.83rem,4cqi,1.05rem);padding:12px 7px 9px;min-width:0}
      .title [lang=en]{font-size:clamp(.68rem,3.2cqi,.85rem);margin-top:6px}
      .by,.progress{font-size:clamp(.69rem,3.15cqi,.82rem);line-height:1.35}
      .cover [data-play]{padding:3px 5px;flex-wrap:wrap;justify-content:center;font-size:.75rem}
    }
    #notice{color:var(--c-muted);text-align:center}
    #notice:empty{display:none}
  </style><main>
    <header>
      <nav><button data-mode="all">전체</button><button data-mode="read">읽기</button><button data-mode="listen">듣기</button></nav>
      <input id="q" type="search" placeholder="제목, 저자, 주제 검색" aria-label="콘텐츠 검색">
      <button id="saved" aria-label="책갈피" title="책갈피">${bookmark}</button>
      <button id="more" aria-label="더보기" aria-expanded="false" title="더보기">•••</button>
    </header>
    <div id="list"></div><p id="notice" role="status"></p>
  </main>`;
  let choosing=false, selectedId=0;
  function mark(id){
    selectedId=id;
    $('list').querySelector('[aria-current]')?.removeAttribute('aria-current');
    $('list').querySelector('[data-id="'+id+'"]')?.setAttribute('aria-current','true');
  }
  const back=document.getElementById('csList');
  let reading=false, listTop=0, order=[], moved=false;
  const pager=document.createElement('nav');
  pager.id='readingPager';
  pager.setAttribute('aria-label','글 이동');
  pager.innerHTML='<button type="button">이전 글</button><span aria-live="polite"></span><button type="button">다음 글</button>';
  document.getElementById('wrap').append(pager);
  const [prev,count,next]=pager.children;
  function turn(step){
    const id=order[order.indexOf(selectedId)+step];
    if(id){moved=true;openSource(id,false);}
  }
  let swipe;
  document.addEventListener('touchstart',event=>{
    const t=event.touches[0];
    swipe=reading && event.touches.length===1 && t.clientX>28 && t.clientX<innerWidth-28 &&
      event.target.closest('#csDetail,.podcast-reader,#coachReader') && !event.target.closest('button,a,input,video,textarea')
      ? {x:t.clientX,y:t.clientY,time:event.timeStamp} : null;
  },{passive:true});
  document.addEventListener('touchcancel',()=>{swipe=null;});
  document.addEventListener('touchend',event=>{
    const start=swipe;
    swipe=null;
    if(!reading || !start || event.timeStamp-start.time>600 || window.getSelection()?.toString() || window.visualViewport?.scale>1)return;
    const dx=event.changedTouches[0].clientX-start.x,dy=event.changedTouches[0].clientY-start.y;
    if(Math.abs(dx)>Math.max(72,Math.abs(dy)*2.5))turn(dx<0?1:-1);
  },{passive:true});
  prev.onclick=()=>turn(-1);
  next.onclick=()=>turn(1);
  window.addEventListener('popstate',()=>{
    if(reading && !history.state?.psReader)back.click();
  });
  function focusReader(on){
    reading=on;
    back.textContent=on?'닫기':'목록';
    if(on){
      const index=order.indexOf(selectedId);
      prev.disabled=index<=0;
      next.disabled=index<0||index===order.length-1;
      count.textContent=(index+1)+' / '+order.length;
    }
    document.body.classList.toggle('reading-focus',on);
    if(window.frameElement?.id==='fComm')window.frameElement.classList.toggle('reading-focus',on);
  }
  document.addEventListener('keydown',event=>{
    if(reading && !event.altKey && !event.metaKey && !event.ctrlKey && !event.target.closest('input,textarea,select,[contenteditable]') && ['ArrowLeft','ArrowRight'].includes(event.key)){
      event.preventDefault();
      turn(event.key==='ArrowRight'?1:-1);
    }
    if(reading && event.key==='Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')){
      event.preventDefault();
      back.click();
    }
  });
  // Only bind once the selected text has replaced the loading state.
  let progress=null;
  function trackPosition(id){
    const pane=id<0?bookPane:document.querySelector(id>50?'.podcast-reader':'#csDetail');
    if(!pane)return;
    const suffix=encodeURIComponent(key)+':'+id;
    let timer,body,previous,dirty=false;
    function save(){
      clearTimeout(timer);
      if(!body?.childElementCount || !pane.contains(body) || !pane.clientHeight || pane.scrollHeight<=pane.clientHeight)return;
      const top=Math.max(0,pane.scrollTop);
      if(!dirty && top===previous)return;
      const edge=pane.getBoundingClientRect().top;
      const blocks=body.children;
      let low=0,high=blocks.length;
      while(low<high){
        const mid=(low+high)>>1;
        if(blocks[mid].getBoundingClientRect().bottom<=edge)low=mid+1;
        else high=mid;
      }
      const rect=blocks[low]?.getBoundingClientRect();
      const offset=rect?(edge-rect.top)/Math.max(1,rect.height):0;
      try{
        if(top<2)localStorage.removeItem('ps_reading_scroll_v1:'+suffix);
        else localStorage.setItem('ps_reading_scroll_v1:'+suffix,JSON.stringify({top,index:low,offset,width:pane.clientWidth,height:pane.scrollHeight,viewport:pane.clientHeight}));
        previous=top;
        dirty=false;
      }catch(error){console.warn('Reading position unavailable',error.name);}
    }
    // Keep the original paragraph through delayed font and viewport changes,
    // until the reader deliberately moves away from the restored position.
    let layout;
    function scroll(){
      if(pane.scrollTop===previous && !dirty)return;
      layout?.disconnect();
      dirty=true;
      clearTimeout(timer);
      timer=setTimeout(save,180);
    }
    function restore(){
      body=pane.querySelector(id>50?'.podcast-read-body':'.pl-body');
      if(!body?.childElementCount || !pane.clientHeight)return;
      observer.disconnect();
      let point;
      try{point=JSON.parse(localStorage.getItem('ps_reading_scroll_v1:'+suffix));}
      catch(error){console.warn('Invalid reading position',error.name);}
      if(Number.isFinite(point?.top)){
        function align(){
          if(!pane.clientHeight || !pane.contains(body))return;
          let target=point.top;
          const block=body.children[point.index];
          if(block && Number.isFinite(point.offset) && (point.width!==pane.clientWidth || point.height!==pane.scrollHeight)){
            const rect=block.getBoundingClientRect();
            target=pane.scrollTop+rect.top-pane.getBoundingClientRect().top+rect.height*point.offset;
          }
          pane.scrollTop=target;
          previous=pane.scrollTop;
        }
        align();
        layout=new ResizeObserver(()=>{if(pane.scrollTop===previous)align();});
        layout.observe(body);
      }
      previous=pane.scrollTop;
      pane.addEventListener('scroll',scroll,{passive:true});
    }
    const observer=new MutationObserver(restore);
    observer.observe(pane,{childList:true,subtree:true});
    restore();
    progress={save,stop(){
      observer.disconnect();
      layout?.disconnect();
      pane.removeEventListener('scroll',scroll);
      save();
      progress=null;
    }};
  }
  window.addEventListener('pagehide',()=>progress?.save());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)progress?.save();});
  back.addEventListener('click',()=>progress?.stop(),true);
  function openSource(id,play){
    progress?.stop();
    if(!reading){
      listTop=$('list').scrollTop;
      for(const rail of $('list').querySelectorAll('.rail'))offsets.set(rail.dataset.shelf,rail.scrollLeft);
      moved=false;
      order=Array.from($('list').querySelectorAll('.title[data-open]'),el=>Number(el.dataset.open));
    }
    choosing=true;
    try{
      openReader(id,play);
      mark(id);
      if(!play){
        if(!reading && !history.state?.psReader){
          try{history.pushState({psReader:true},'');}catch(error){console.warn('Reader history unavailable',error.name);}
        }
        focusReader(true);
        trackPosition(id);
        back.focus({preventScroll:true});
      }
    }
    finally{choosing=false;}
  }
  const bookPane=document.createElement('section');
  bookPane.id='coachReader';
  bookPane.hidden=true;
  pager.before(bookPane);
  let request=0;
  function leaveBook(){
    request++;
    document.body.classList.remove('reading-book');
    bookPane.hidden=true;
    bookPane.replaceChildren();
  }
  async function showBook(row){
    const ticket=++request;
    document.body.classList.add('reading-book');
    bookPane.hidden=false;
    bookPane.scrollTop=0;
    bookPane.textContent=row[1];
    try{
      const response=await fetch('articles/coaches/'+row[4]+'.json');
      if(!response.ok)throw new Error('Missing article');
      const {title,author,parts,front}=await response.json();
      if(ticket!==request)return;
      const blocks=parts.slice(front).map(([kind,text])=>{
        const tag=kind==='h'?'h2':kind==='n'?'small':'p';
        return '<'+tag+'>'+escape(text)+'</'+tag+'>';
      });
      bookPane.innerHTML='<article class="pl-reader"><header class="pl-title"><span class="pl-kicker">'+escape(author)+'</span><h1 tabindex="-1">'+escape(title)+'</h1></header>'+
        '<div class="pl-body">'+blocks.join('')+'</div><details><summary>원문 정보</summary>'+
        parts.slice(0,front).map(([,text])=>'<div>'+escape(text)+'</div>').join('')+'</details></article>';
      bookPane.scrollTop=0;
      bookPane.querySelector('h1').focus({preventScroll:true});
    }catch(error){
      if(ticket!==request)return;
      bookPane.innerHTML='<button type="button">다시 시도</button>';
      bookPane.firstChild.onclick=()=>showBook(row);
    }
  }
  function openReader(id,play){
    leaveBook();
    if(id<0){
      procSetTab('podcast');
      showBook(books.find(row=>row[0]===id));
      return;
    }
    if(id>50){
      procSetTab('podcast');
      podcast().openPublished(id-50,play);
      return;
    }
    clearSearch();
    procSetTab('proc');
    const kind=id===47?'translation':'summary';
    document.getElementById('commArticleKinds').querySelector('[data-article-kind="'+kind+'"]').click();
    articles().openById(['small-sided-games-pitch-size','pressing-triggers','scanning-before-receiving','questions-and-waiting'][id-47]);
  }
  const heading=document.getElementById('clTitle');
  const originalTitle=heading.firstChild.textContent;
  function toggle(t){
    const home=t==='read', returning=home&&reading;
    if(reading && !choosing){
      progress?.stop();
      leaveBook();
      focusReader(false);
      if(history.state?.psReader)history.back();
    }
    heading.firstChild.textContent=home||choosing?'라파우사':originalTitle;
    document.body.classList.toggle('reading-side',home||choosing);
    document.body.classList.toggle('reading-home',home);
    document.body.classList.remove('reading-more');
    $('more').setAttribute('aria-expanded','false');
    host.hidden=!home&&!choosing;
    if(home){
      refresh();
      window.communitySplit.list();
      if(returning){
        $('list').scrollTop=listTop;
        const current=$('list').querySelector('[aria-current] .title');
        current?.focus({preventScroll:true});
        if(moved)current?.scrollIntoView({block:'nearest',inline:'nearest'});
      }
    }
    return home;
  }
  function refresh(){
    const next=owner()||'guest';
    if(key!==next){
      progress?.stop();
      key=next;
      try{saved=new Set(JSON.parse(localStorage.getItem('ps_reading_stars_v1:'+key)||'[]'));}catch(_){saved=new Set();}
      mode='all';onlySaved=false;$('q').value='';
    }
    if(!host.hidden)render();
  }
  function catalog(posts){
    const episodes=posts.map(post=>{
      const info=entries.slice(50).find(row=>row[0]===post.number);
      const row=info?info.slice():[0,'','','팟캐스트',post.number+'화','팟캐스트','','',''];
      row[0]=50+post.number;
      row[1]=post.label.replace(/^지도자의 말 \d+ · /,'');
      row[7]=post.hasAudio?(post.duration||true):false;
      row[9]=post.minutes;
      row[10]=post.readable;
      return row;
    });
    // Keep the displayed shelf order and the reader navigation in sync.
    episodes.sort((a,b)=>b[0]-a[0]);
    data=books.concat(articlesOnly,episodes);
    refresh();

  }
  function coverText(id,title,author){
    let progressLabel='';
    try{
      const point=JSON.parse(localStorage.getItem('ps_reading_scroll_v1:'+encodeURIComponent(key)+':'+id));
      if(point?.top>0 && point.height>0){
        const percent=Math.min(100,Math.max(1,Math.round(100*point.top/Math.max(1,point.height-(point.viewport||innerHeight-102)))));
        progressLabel='<span class="progress">'+percent+'% 읽음</span>';
      }
    }catch(error){console.warn('Reading position unavailable',error.name);}
    const english=englishTitles.get(title);
    return '<strong lang="ko">'+escape(title)+'</strong>'+
      (english?'<span lang="en">'+escape(english)+'</span>':'')+
      '<span class="by">'+escape(author)+'</span>'+progressLabel;
  }
  function card([id,title,,series,,author,,audio,,,readable=true]){
    const split=title.indexOf(' · ');
    const name=split>0?title.slice(split+3):title;
    const credit=id<0?author:split>0?title.slice(0,split):series;
    const label=escape(title), canRead=mode!=='listen'&&readable, canPlay=mode!=='read'&&audio;
    const resume=canPlay?podcast().resumeTime(id-50):'';
    return `<article class="cover" data-id="${id}"${selectedId===id?' aria-current="true"':''}>
      <button class="title" aria-label="${label}" ${canRead?'data-open':'data-start'}="${id}">${coverText(id,name,credit)}</button>
      ${canPlay?`<button data-play="${id}">${resume?'이어 듣기':'듣기'} <span>${escape(resume||(audio===true?'':audio))}</span></button>`:''}
      <button class="star" aria-label="${label} 책갈피" aria-pressed="${saved.has(id)}" data-star="${id}">${bookmark}</button></article>`;
  }
  function lockPreview(){
    if(document.body.dataset.previewLocked==='true'){
      root.querySelectorAll('input,button').forEach(control=>control.disabled=true);
    }
  }
  window.addEventListener('DOMContentLoaded',lockPreview,{once:true});
  const offsets=new Map();
  function render(){
    const query=norm($('q').value);
    root.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.mode)));
    $('saved').setAttribute('aria-pressed',String(onlySaved));
    const rows=data.filter(d=>(!onlySaved||saved.has(d[0]))&&(mode!=='listen'||d[7])&&(mode!=='read'||d[10]!==false)
      &&norm(d.slice(1,8).join(' ')+' '+(englishTitles.get(d[1].split(' · ').pop())||'')).includes(query));
    const shelves=new Map();
    for(const row of rows){
      const group=row[0]<0?'감독 논문':row[0]<=50?'아티클':row[3]==='지도자의 말'?row[3]:'축구 이야기';
      if(!shelves.has(group))shelves.set(group,[]);
      shelves.get(group).push(row);
    }
    for(const rail of $('list').querySelectorAll('.rail'))if(!reading && rail.clientWidth)offsets.set(rail.dataset.shelf,rail.scrollLeft);
    $('list').innerHTML=Array.from(shelves,([group,items])=>
      `<section><h2>${escape(group)}<span>${items.length}</span></h2><div data-shelf="${escape(group)}" class="rail covers">${items.map(card).join('')}</div></section>`).join('');
    for(const rail of $('list').querySelectorAll('.rail'))rail.scrollLeft=offsets.get(rail.dataset.shelf)||0;
    $('notice').textContent=rows.length?'':'조건에 맞는 자료가 없습니다.';
    lockPreview();
  }
  root.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button){
      const row=event.target.closest('article');
      if(row && !window.getSelection()?.toString())row.querySelector('.title').click();
      return;
    }
    const d=button.dataset;
    if(d.open||d.play||d.start)return openSource(Number(d.open||d.play||d.start),!d.open);
    if(button.id==='more'){
      const show=document.body.classList.toggle('reading-more');
      button.setAttribute('aria-expanded',String(show));
      return;
    }
    if(d.star){
      const id=+d.star, next=new Set(saved);
      if(next.has(id))next.delete(id);else next.add(id);
      try{localStorage.setItem('ps_reading_stars_v1:'+key,JSON.stringify([...next]));}catch(_){$('notice').textContent='이 기기에 저장할 수 없습니다.';return;}
      saved=next;
    }else if(button.id==='saved')onlySaved=!onlySaved;
    else if(d.mode)mode=d.mode;
    else return;
    if(d.star&&!onlySaved){
      button.setAttribute('aria-pressed',String(saved.has(+d.star)));
      return;
    }
    $('list').scrollTop=0;
    render();
  });
  root.addEventListener('keydown',event=>{
    if(!['ArrowDown','ArrowUp','ArrowRight','ArrowLeft'].includes(event.key))return;
    const row=event.target.closest('article');
    if(!row && event.target!==$('q'))return;
    if(!row && event.key!=='ArrowDown')return;
    const rows=Array.from($('list').querySelectorAll('article'));
    const next=rows[rows.indexOf(row)+(['ArrowDown','ArrowRight'].includes(event.key)?1:-1)];
    if(!next)return;
    event.preventDefault();
    next.querySelector('.title').focus();
  });
  $('q').oninput=()=>{$('list').scrollTop=0;render();};
  document.getElementById('csList').addEventListener('click',()=>{
    if(document.body.classList.contains('reading-side'))procSetTab('read');
  });
  return {catalog,refresh,toggle};
};
