// Only editorial metadata. The existing readers own content, permissions and playback.
window.PSReadingLibrary = function(host, owner, procSetTab, podcast, letters, articles, clearSearch) {
  'use strict';
  const openSource=function(id,play){
  if(id>50){
    procSetTab('podcast');
    podcast().openPublished(id-50,play);
    return;
  }
  clearSearch();
  procSetTab('proc');
  var kind=id<=46?'letter':id===47?'translation':'summary';
  document.getElementById('commArticleKinds').querySelector('[data-article-kind="'+kind+'"]').click();
  if(kind==='letter')letters().open(id);
  else articles().openById(['small-sided-games-pitch-size','pressing-triggers','scanning-before-receiving','questions-and-waiting'][id-47]);
};
  function toggle(t){
  var home=t==='read';
  document.body.classList.toggle('reading-home',home);
  document.getElementById('readingLibrary').hidden=!home;
  document.getElementById('readHome').setAttribute('aria-pressed',String(home));
  if(home)refresh();
    if(home)window.communitySplit.list();
    return home;
  }
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<style>
*{box-sizing:border-box}:host{margin:0;background:#f7f8f5;color:#182822;font:var(--t-5) Pretendard,-apple-system,BlinkMacSystemFont,sans-serif;word-break:keep-all}main,header>div{width:min(1140px,92%);margin:auto}header{background:white;border-bottom:1px solid #ddd}header>div,.row,nav,.filters{display:flex;align-items:center;gap:10px;flex-wrap:wrap}header>div{height:64px;font-size:13px}strong{font:1000 italic 19px Arial;letter-spacing:-1px}small{color:#64736d}button,select,input{font:inherit;color:inherit;border:1px solid #dbe1db;background:white;border-radius:10px;padding:10px 14px;cursor:pointer}button:hover{border-color:#358663;color:#17774e}input{margin-left:auto;width:min(350px,100%);cursor:text;padding:14px}h1{font-size:36px;letter-spacing:-2px;margin:32px 0 22px}nav{gap:24px;border-bottom:1px solid #dadfda;margin-bottom:22px}nav button{padding:12px 0;border:none;border-radius:0;background:none;color:#68756e;font-weight:600}nav .on{color:#095839;border-bottom:3px solid}section{background:#103e32;color:white;border-radius:20px;padding:32px 4%;position:relative;overflow:hidden;isolation:isolate}svg{position:absolute;right:0;top:0;height:100%;width:auto;z-index:-1}section b{color:#ccf987;letter-spacing:2px;font: bold 12px monospace}section h2{font-size:32px;margin:18px 0 8px;letter-spacing:-1.5px}section p{color:#d0e4d9;margin:0 0 26px;line-height:1.6}section button{background:#d4fa85;border:none;font-weight:bold;color:#173927}h2{font-size:21px;letter-spacing:-.8px;margin:26px 0 14px}.filters{gap:7px;margin:16px 0}.filters button,select{font-size:13px;border-radius:22px;padding:9px 13px}.filters .on{background:#144d39;color:white}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}article{background:white;border:1px solid #e0e5df;border-radius:16px;padding:20px;display:flex;flex-direction:column;gap:14px}article b{font-size:13px;color:#217654}article .row{justify-content:space-between}article button{border:none;padding:0;background:none;text-align:left}article .title{font-size:19px;font-weight:700;line-height:1.45;letter-spacing:-.6px}article .star{font-size:23px;color:#267655}.tags{margin-top:auto;display:flex;gap:8px;flex-wrap:wrap}.tags button{font-size:13px;color:#53695d}.meta{border-top:1px solid #eee;padding-top:12px;font-size:12px;color:#65776f}footer{padding:32px 0;color:#64736d;font-size:13px;line-height:1.7}dialog{border:none;border-radius:18px;padding:26px;width:min(480px,92%);line-height:1.7}dialog::backdrop{background:#10282088}dialog button{margin:4px}select{max-width:100%}
@media(max-width:850px){.grid{grid-template-columns:repeat(2,1fr)}svg{opacity:.3}}@media(max-width:600px){.grid{grid-template-columns:1fr}input{width:100%;margin:0}h1{margin:20px 0 4px;font-size:29px}nav{gap:19px;margin:8px 0 15px}section{padding:22px}section h2{font-size:24px}section p{font-size:13px;max-width:80%}svg{opacity:.2;right:-140px}header>div{height:52px}strong{font-size:16px}.filters button,select{padding:8px 10px}}

  :host([hidden]){display:none}
  .meta button{color:#146546;font-weight:700;padding:6px 0}
  .meta{display:flex;gap:16px;align-items:center;flex-wrap:wrap}
  main{padding-bottom:90px}
  details{font-size:var(--t-4);color:#395c51}
  summary{cursor:pointer}
  details button{display:block;margin-top:12px;line-height:1.5}
  input,select,button{font-family:inherit}
  input{min-width:0}
  article{min-width:0;overflow-wrap:anywhere}
  :host{color-scheme:light}

  </style><main><div class=row><h1>읽고 듣기</h1><input type=search id=q placeholder="제목, 감독, 주제, 태그 검색" aria-label="콘텐츠 검색"></div>
<nav id=nav></nav>
<section id=hero><svg viewBox="0 0 480 260" fill="none" stroke="#91b4a5" stroke-width="1.3"><path opacity=".55" d="M40 12H461V248H40Z M40 65H132V195H40 M461 65H369V195H461 M250 12V248"/><circle cx="250" cy="130" r="51" opacity=".55"/><path d="M95 140L188 205Q208 90 330 60L322 72M330 60L316 54" stroke="#dcff88" stroke-width="3" stroke-dasharray="8 4"/><g fill="#d4fa85" stroke="#143d31" stroke-width="3"><circle cx="95" cy="140" r="11"/><circle cx="188" cy="205" r="11"/><circle cx="344" cy="55" r="11"/><circle cx="163" cy="49" r="11"/><circle cx="351" cy="188" r="11"/></g><path stroke="white" stroke-width="4" d="M140 94l15 15m0-15-15 15M230 163l15 15m0-15-15 15M305 112l15 15m0-15-15 15M398 151l15 15m0-15-15 15"/></svg>
<b>추천 코스　 /　 04편</b><h2>압박을 걸고, 압박을 풀고</h2><p>전진 수비의 신호부터 상대를 끌어들이는 빌드업까지</p><button data-page="4">코스 살펴보기　→</button></section>
<div id=controls></div><div class=row><h2 id=count></h2><button style="margin-left:auto;font-size:13px" data-page="0">전체 보기</button></div><div class=grid id=list></div>
</main>`;
  const {topics,entries}=window.PSReadingCatalog;
  const $=id=>root.getElementById(id);
  const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const norm=s=>s.toLowerCase().replace(/[\s#·]/g,'');
  const course=[2,24,45,51];
  const formats=['모든 유형','레터','해외 번역','자료 요약','팟캐스트','듣기 가능','훈련 포함'];
  let data=entries.slice(0,50), page=0, selection='', format=0, saved=new Set(), key, loaded=false;
  function refresh(){
    const next=owner()||'guest';
    if(key!==next){
      key=next;
      saved=new Set();
      try{saved=new Set(JSON.parse(localStorage.getItem('ps_reading_stars_v1:'+key)||'[]'));}catch(_){saved=new Set();}
      page=0;selection='';format=0;$('q').value='';
    }
    if(!host.hidden)render();
  }
  function catalog(posts){
    loaded=true;
    data=entries.slice(0,50);
    for(const post of posts){
      const info=entries.slice(50).find(row=>row[0]===post.number);
      const row=info?info.slice():[0,'','기타','팟캐스트',post.number+'화','팟캐스트','','',''];
      row[0]=50+post.number;
      row[1]=post.label.replace(/^지도자의 말 \d+ · /,'');
      row[7]=post.hasAudio?(post.duration||'듣기'):'';
      data.push(row);
    }
    refresh();
  }
  function related(id,topic,tags){
    const words=new Set(tags.split(' ').filter(Boolean));
    return data.filter(d=>d[0]!==id).map(d=>[d,d[6].split(' ').filter(t=>words.has(t)).length*2+Number(d[2]===topic)])
      .filter(([,score])=>score).sort((a,b)=>b[1]-a[1]).slice(0,3)
      .map(([d])=>`<button data-open="${d[0]}">${escape(d[1])} →</button>`).join('');
  }
  function card([id,title,topic,series,number,source,tags,audio,training],i){
    const titleText=escape(title), links=related(id,topic,tags);
    return `<article>
      <div class="row"><b>${page===4?(i+1)+'　':''}${topic}</b>
      <button class="star" aria-label="${titleText} 저장 전환" aria-pressed="${saved.has(id)}" data-star="${id}">${saved.has(id)?'★':'☆'}</button></div>
      <small>${series} ${number}</small>
      <button class="title" data-open="${id}">${titleText}</button>
      <div class="tags">${tags.split(' ').filter(Boolean).map(t=>`<button data-tag="${t}">#${t}</button>`).join('')}</div>
      <div class="meta"><button data-open="${id}">글 읽기 →</button>
      ${audio?`<button data-play="${id}">▶ 듣기 ${audio==='듣기'?'':escape(audio)}</button>`:''}
      ${source} ${training}</div>
      ${links?`<details><summary>함께 볼 자료</summary>${links}</details>`:''}</article>`;
  }
  // The read-only player preview's document observer cannot see shadow controls.
  function lockPreview(){
    if(document.body.dataset.previewLocked==='true'){
      root.querySelectorAll('input,select,button').forEach(control=>control.disabled=true);
    }
  }
  window.addEventListener('DOMContentLoaded',lockPreview,{once:true});
  function render(){
    const query=norm($('q').value), k=page===2?3:2;
    const options=k===3?[...new Set(data.map(x=>x[3]))]:topics;
    $('nav').innerHTML=['홈','주제별','시리즈','저장함 '+saved.size].map((name,i)=>
      `<button class="${page===i?'on':''}" data-page="${i}">${name}</button>`).join('');
    $('hero').hidden=!!(page||query||selection||format);
    $('controls').innerHTML=page===4?'':`<div class="filters">${['',...options].map(x=>
      `<button class="${selection===x?'on':''}" data-option="${x}">${x||'전체'} ${data.filter(d=>!x||d[k]===x).length}</button>`).join('')}</div>
      <select aria-label="자료 유형">${formats.map((name,i)=>`<option value="${i}" ${format===i?'selected':''}>${name}</option>`).join('')}</select>`;
    let rows=data.filter(d=>(page!==3||saved.has(d[0]))&&(!selection||d[k]===selection)
      &&(!format||formats[format]===d[5]||formats[format]===d[8]||format===5&&d[7])
      &&norm(d.slice(1).join(' ')).includes(query));
    if(page===4)rows=course.map(id=>rows.find(d=>d[0]===id)).filter(Boolean);
    else if(selection==='지도자의 말')rows.sort((a,b)=>b[0]-a[0]);
    else if(!page&&!query&&!selection&&!format){
      const picks=[47,71,45];
      rows.sort((a,b)=>picks.indexOf(b[0])-picks.indexOf(a[0]));
    }
    $('count').textContent=(page===4?'압박을 걸고, 압박을 풀고':query?'검색 결과':selection||['전체 콘텐츠','주제별 콘텐츠','시리즈 모아보기','저장한 콘텐츠'][page])+' · '+rows.length+(loaded?'':' · 회차 불러오는 중');
    $('list').innerHTML=rows.map(card).join('')||'조건에 맞는 자료가 없습니다.';
    lockPreview();
  }
  root.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    const d=button.dataset;
    if(d.open||d.play)return openSource(Number(d.open||d.play),!!d.play);
    if(d.star){
      const id=+d.star;
      if(saved.has(id))saved.delete(id);else saved.add(id);
      try{localStorage.setItem('ps_reading_stars_v1:'+key,JSON.stringify([...saved]));}catch(_){$('count').textContent='이 기기에 저장할 수 없습니다.';return;}
    }else if(d.option!==undefined)selection=d.option;
    else if(d.page||d.tag){
      page=Number(d.page||0);selection='';format=0;$('q').value=d.tag||'';host.scrollTop=0;
    }else return;
    render();
  });
  root.addEventListener('change',event=>{
    if(event.target.tagName==='SELECT'){format=+event.target.value;render();}
  });
  $('q').oninput=render;
  return {catalog,refresh,toggle};
};
