// Only editorial metadata lives here. Existing readers own the content and permissions.
window.PSReadingLibrary = function(host, owner, procSetTab, podcast, letters, articles, clearSearch) {
  'use strict';
  const root=host.attachShadow({mode:'open'});
  const $=id=>root.getElementById(id);
  const {entries,minutes}=window.PSReadingCatalog;
  const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const norm=s=>s.toLowerCase().replace(/[\s#·]/g,'');
  const articlesOnly=entries.slice(0,46).reverse();
  articlesOnly.splice(2,0,...entries.slice(46,50));
  let data=articlesOnly, mode='all', saved=new Set(), key, onlySaved=false;
  const bookmark='<svg width="19" height="21" viewBox="0 0 20 22" aria-hidden="true"><path d="M4 3Q4 2 5 2H15Q16 2 16 3V19L10 15L4 19Z" stroke="currentColor" stroke-linejoin="round" stroke-width="1.6"/></svg>';
  root.innerHTML=`<style>
    *{box-sizing:border-box}
    :host{color:var(--c-ink);font-family:Pretendard,sans-serif;line-height:1.45;word-break:keep-all}
    main{max-width:830px;margin:auto;padding:clamp(14px,3vw,32px) 12px 110px}
    button,input{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
    button{display:inline-flex;align-items:center;justify-content:center;padding:0;min-height:42px}
    button:hover{color:var(--c-ok)}
    button:focus-visible,input:focus-visible{outline:2px solid var(--c-act);outline-offset:1px}
    header,nav,article,.actions{display:flex;align-items:center}
    header{gap:10px;flex-wrap:wrap;border-bottom:1px solid var(--c-line);padding-bottom:12px}
    nav{gap:4px;margin-right:auto}
    nav button{min-width:60px;font-size:var(--t-5);border-radius:24px;color:var(--c-muted)}
    nav button[aria-pressed=true]{background:var(--c-ink);color:var(--c-surface);font-weight:650}
    header>button,.star{width:40px;flex-shrink:0;fill:none;color:var(--c-muted)}
    button[aria-pressed=true]{fill:currentColor;color:var(--c-act)}
    input{cursor:text;font-size:var(--t-4);padding:12px 16px;border:1px solid var(--c-line);border-radius:24px;background:var(--c-surface);width:230px}
    article{gap:18px;align-items:flex-start;border-bottom:1px solid var(--c-line);padding:19px 0 13px}
    .copy{flex:1;min-width:0;overflow-wrap:anywhere}
    small{font-size:var(--t-3);font-weight:550;color:var(--c-muted)}
    .title{display:block;font-size:clamp(1.05rem,2.1vw,1.28rem);letter-spacing:-.025em;min-height:0;font-weight:700;text-align:left;margin-top:4px}
    .actions{gap:20px;font-size:var(--t-4);margin-top:3px}
    .actions button{gap:6px;min-height:36px;font-weight:600}
    .actions span{color:var(--c-muted);font-weight:400;font-variant-numeric:tabular-nums}
    .art{display:grid;place-items:center;flex:none;width:44px;aspect-ratio:4/5;margin-top:3px;
      background:var(--c-surface-2);color:var(--c-muted);border-radius:4px;
      font-size:1.1rem;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:-.035em}
    .star{margin-top:6px}
    #notice{color:var(--c-muted);text-align:center}
    @media(max-width:640px){
      main{padding-inline:2px}header{gap:3px}header>button{width:34px}
      nav button{min-width:52px;font-size:var(--t-4)}
      input{width:100%;order:4;margin:7px 0 1px;font-size:1rem}
      article{gap:12px;padding:16px 0 10px}
      .art{width:32px;font-size:var(--t-4)}
      .star{width:28px}.actions{gap:10px;flex-wrap:wrap;font-size:var(--t-3)}
    }
    main{height:100%;display:flex;flex-direction:column;min-height:0;padding:0}
    header{flex:none;padding:9px 10px 12px;gap:4px}
    nav button{min-width:48px;font-size:var(--t-4);min-height:36px}
    header>button{width:32px}
    input{order:4;width:100%;padding:9px 13px;background:var(--c-bg);border-color:transparent}
    #list{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;flex:1;min-height:0;padding-bottom:64px}
    article{gap:9px;padding:14px 9px 10px;position:relative;cursor:pointer}
    article:hover{background:var(--c-bg)}
    article[aria-current=true]{background:var(--accent-soft);box-shadow:inset 3px 0 var(--c-act)}
    .art{background:transparent;width:25px;aspect-ratio:auto;font-size:var(--t-3);margin-top:1px}
    .title{font-size:1rem;line-height:1.45;margin:2px 0 0}
    .actions{gap:12px;margin-top:2px;font-size:var(--t-3);flex-wrap:wrap}
    .actions button{min-height:30px}
    .star{margin-top:0;width:28px;min-height:36px}
    .star svg{width:16px}
    #notice:empty{display:none}
    @media(max-width:639px){input{font-size:1rem}article{padding-block:16px 10px}.actions button{min-height:36px}}
  </style><main>
    <header>
      <nav><button data-mode="all">전체</button><button data-mode="read">읽기</button><button data-mode="listen">듣기</button></nav>
      <input id="q" type="search" placeholder="검색" aria-label="콘텐츠 검색">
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
  let reading=false, listTop=0;
  function focusReader(on){
    reading=on;
    document.body.classList.toggle('reading-focus',on);
    if(window.frameElement?.id==='fComm')window.frameElement.classList.toggle('reading-focus',on);
  }
  document.addEventListener('keydown',event=>{
    if(reading && event.key==='Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')){
      event.preventDefault();
      back.click();
    }
  });
  function openSource(id,play){
    listTop=$('list').scrollTop;
    choosing=true;
    try{
      openReader(id,play);
      mark(id);
      if(!play){
        focusReader(true);
        back.focus({preventScroll:true});
      }
    }
    finally{choosing=false;}
  }
  function openReader(id,play){
    if(id>50){
      procSetTab('podcast');
      podcast().openPublished(id-50,play);
      return;
    }
    clearSearch();
    procSetTab('proc');
    const kind=id<=46?'letter':id===47?'translation':'summary';
    document.getElementById('commArticleKinds').querySelector('[data-article-kind="'+kind+'"]').click();
    if(kind==='letter')letters().open(id);
    else articles().openById(['small-sided-games-pitch-size','pressing-triggers','scanning-before-receiving','questions-and-waiting'][id-47]);
  }
  function toggle(t){
    const home=t==='read', returning=home&&reading;
    if(reading)focusReader(false);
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
        $('list').querySelector('[aria-current] .title')?.focus({preventScroll:true});
      }else queueMicrotask(()=>{if(document.body.classList.contains('reading-home'))mark(podcast().currentNumber()+50);});
    }
    return home;
  }
  function refresh(){
    const next=owner()||'guest';
    if(key!==next){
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
    // Give both formats space at the start without inventing publication dates.
    episodes.sort((a,b)=>b[0]-a[0]);
    const firstAudio=episodes.findIndex(row=>row[7]);
    if(firstAudio>1)episodes.splice(1,0,episodes.splice(firstAudio,1)[0]);
    data=[];
    for(let i=0;i<Math.max(episodes.length,articlesOnly.length);i++){
      if(episodes[i])data.push(episodes[i]);
      if(articlesOnly[i])data.push(articlesOnly[i]);
    }
    refresh();
    if(document.body.classList.contains('reading-home'))queueMicrotask(()=>mark(podcast().currentNumber()+50));
  }
  function cover(number){
    const index=parseInt(number,10);
    return `<span class="art">${index?String(index).padStart(2,'0'):'PS'}</span>`;
  }
  function card([id,title,,series,number,source,,audio,,duration,readable=true]){
    const label=escape(title), min=Number(duration)||minutes[id-1];
    const canRead=mode!=='listen'&&readable, canPlay=mode!=='read'&&audio;
    const resume=canPlay?podcast().resumeTime(id-50):'';
    const caption=id>=47&&id<=50?source:series;
    return `<article data-id="${id}"${selectedId===id?' aria-current="true"':''}>${cover(number)}<div class="copy">
      <small>${caption}</small>
      <button class="title" ${canRead?'data-open':'data-start'}="${id}">${label}</button>
      <div class="actions">
        ${canRead?`<button data-open="${id}">읽기 <span>${min?min+'분':''}</span></button>`:''}
        ${canPlay?`<button data-play="${id}">${resume?'이어 듣기':'듣기'} <span>${escape(resume||(audio===true?'':audio))}</span></button>`:''}
      </div></div>
      <button class="star" aria-label="${label} 책갈피" aria-pressed="${saved.has(id)}" data-star="${id}">${bookmark}</button></article>`;
  }
  function lockPreview(){
    if(document.body.dataset.previewLocked==='true'){
      root.querySelectorAll('input,button').forEach(control=>control.disabled=true);
    }
  }
  window.addEventListener('DOMContentLoaded',lockPreview,{once:true});
  function render(){
    const query=norm($('q').value);
    root.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(mode===b.dataset.mode)));
    $('saved').setAttribute('aria-pressed',String(onlySaved));
    const rows=data.filter(d=>(!onlySaved||saved.has(d[0]))&&(mode!=='listen'||d[7])&&(mode!=='read'||d[10]!==false)
      &&norm(d.slice(1,8).join(' ')).includes(query));
    $('list').innerHTML=rows.map(card).join('');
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
    if(!['ArrowDown','ArrowUp'].includes(event.key))return;
    const row=event.target.closest('article');
    if(!row && event.target!==$('q'))return;
    const next=row?(event.key==='ArrowDown'?row.nextElementSibling:row.previousElementSibling):$('list').firstElementChild;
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
