/* One selection per visible collection. The existing readers own their data and actions. */
(function(root){
  'use strict';
  const doc = root.document;
  const rowSelectors = {
    library: '.field-card, a.fi-card', field: '.field-card', coach: '.field-card', ideas: '.field-card', training: '.field-card',
    fifa: '.fi-card', elmiha: '.card', proc: '.pl-row, .pl-resource-card',
    files: '[data-file-open]', manager: '[data-mg-match]', profiles: '.pp-card',
    podcast: '.podcast-episode:not([hidden])'
  };
  function mount(closeViewer) {
    const $ = id => doc.getElementById(id);
    const grid = $('grid'), detail = $('csDetail'), catalog = $('csCatalog'), mask = $('cvMask');
    const phone = root.matchMedia('(max-width: 639px)');
    const listButton = $('csList'), prev = $('csPrev'), next = $('csNext'), position = $('csPosition');
    let tab, active, token = 0, selectedKey = '';
    const isField = () => ['library','field','coach','ideas','training','fifa','elmiha'].includes(tab);
    const rows = () => Array.from((tab === 'podcast' ? $('commPodcast') : grid).querySelectorAll(rowSelectors[tab] || '.cs-none'));
    function key(row) {
      const d = row.dataset;
      return row.notePost?.id || d.courseKey || d.practice || d.letter || d.resource || d.episode || d.ppOpen || d.mgMatch ||
        d.fileOpen || row.getAttribute('aria-label') || '';
    }
    function controls() {
      const all = rows(), n = all.indexOf(active);
      position.textContent = all.length ? (n + 1) + ' / ' + all.length : '';
      prev.disabled = n <= 0;
      next.disabled = n < 0 || n >= all.length - 1;
      $('csSteps').hidden = !all.length;
    }
    function list() {
      doc.body.classList.remove('cs-reading');
      listButton.setAttribute('aria-expanded','true');
    }
    function select(row, open) {
      if (active && active !== row) active.removeAttribute('aria-current');
      if (row !== active && (row ? key(row) : "") !== selectedKey) detail.scrollTop = 0;
      active = row;
      selectedKey = row ? key(row) : '';
      if (row) row.setAttribute('aria-current','true');
      if (open) {
        doc.body.classList.add('cs-reading');
        listButton.setAttribute('aria-expanded','false');
        detail.scrollTop = 0;
      }
      controls();
    }
    function reset() {
      token++;
      if (mask.classList.contains('cs-inline')) closeViewer();
      detail.replaceChildren();
      detail.scrollTop = 0;
      select(null,false);
      list();
    }
    function enter(view) {
      tab = view;
      reset();
      catalog.scrollTop = 0;
      doc.body.dataset.collection = view;
      if (view === 'podcast') select($('commPodcast').querySelector('[aria-current=true]'),false);
    }
    function origin(row) {
      return row.querySelector('.field-open, .fi-play, .open-cue, [data-select]') || row;
    }
    function move(dir) {
      const all = rows(), row = all[all.indexOf(active)+dir];
      if (row) {
        row.scrollIntoView({block:'nearest'});
        (row.notePost&&!phone.matches?row:origin(row)).click();
      }
    }
    prev.onclick = () => move(-1);
    next.onclick = () => move(1);
    listButton.onclick = () => {
      token++;if(mask.classList.contains('cs-inline')) closeViewer();
      list();
      if (active?.isConnected) {
        active.scrollIntoView({block:'nearest'});
        origin(active).focus({preventScroll:true});
      }
    };
    // Render inside a disposable read-only board. Never load a public post
    // into the coach's live editor. Removing the detail also drops the frame.
    async function noteSummary(row,box){
      const post=row.notePost;
      box.classList.add('cs-note');
      const author=doc.createElement('small');
      author.textContent=row.querySelector('.who')?.textContent||'';
      const art=doc.createElement('div'), caption=doc.createElement('div');
      art.className='cs-note-art';
      art.textContent='작전판을 불러오는 중입니다.';
      caption.className='cs-note-caption';
      const actions=doc.createElement('div'),open=doc.createElement('button');
      actions.className='cs-note-actions';
      open.type='button';open.textContent='전술 보기 →';
      open.onclick=()=>origin(row).click();
      actions.append(open);
      const video=row.querySelector('.el-video-link');
      if(video){
        const link=video.cloneNode(true);
        link.className='cs-note-video';actions.append(link);
      }
      box.append(author,art,caption,actions);
      detail.append(box);
      const current=()=>box.isConnected&&row===active&&row.isConnected;
      const pages=await row.notePages();
      if(!current())return;
      const item=post.item;
      const first=pages[0],snap=first?.snap||item?.snap;
      function fallback(){
        art.textContent='작전판 미리보기를 불러오지 못했습니다.';
        const original=row.querySelector('.th:not(.el-video-art) img');
        if(original)art.replaceChildren(original.cloneNode(true));
      }
      if(!snap){fallback();return;}
      const frame=doc.createElement('iframe');
      frame.hidden=true;frame.tabIndex=-1;frame.title='작전판 미리보기 생성';
      function finish(src){
        clearTimeout(timer);
        frame.remove();
        if(!current())return;
        if(!src){fallback();return;}
        const img=doc.createElement('img');
        img.alt=(first?.name||post.title)+' · 첫 페이지';
        img.onerror=fallback;img.src=src;
        art.replaceChildren(img);
        const label=doc.createElement('strong'),count=doc.createElement('span');
        label.textContent=first?.name||'첫 페이지';
        count.textContent='1 / '+(pages.length||1)+' 페이지';
        caption.replaceChildren(label,count);
      }
      const timer=setTimeout(()=>finish(null),15000);
      frame.onload=()=>{
        if(!current())return;
        try{frame.contentWindow.__sceneToPng(snap,finish);}catch(_){finish(null);}
      };
      frame.src='board.html?community_view=1&preview=1';
      box.append(frame);
    }
    phone.addEventListener('change',()=>{
      if(active?.notePost&&!mask.classList.contains('cs-inline'))summary(active);
    });
    function summary(row) {
      detail.replaceChildren();
      if (!row) return;
      const box = doc.createElement('article');
      box.className = 'cs-intro';
      const title = doc.createElement('h2');
      title.textContent = row.querySelector('.tt, .fi-tt')?.textContent || row.getAttribute('aria-label');
      box.append(title);
      if(row.notePost&&!phone.matches){noteSummary(row,box);return;}
      const art = row.querySelector('.field-picture,.th,.fi-img');
      if (art) {
        const picture = art.cloneNode(true);
        picture.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
        picture.className = 'cs-art';
        box.append(picture);
      }
      for (const selector of ['.field-context','.field-facts','.field-summary,.desc']) {
        const source = row.querySelector(selector);
        if (source?.textContent) {
          const p = doc.createElement('p'); p.textContent = source.textContent;
          box.append(p);
        }
      }
      const action = origin(row);
      if (action.tagName === 'BUTTON' || action.matches('.open-cue')) {
        const b = doc.createElement('button');
        b.type = 'button'; b.className = 'ps-btn-primary';
        b.textContent = action.textContent.trim() || '작전판 보기'; b.onclick = () => action.click(); box.append(b);
      }
      const link = row.querySelector('.fi-go,.el-video-link');
      if (link) {
        const original = link.cloneNode(true);
        original.className = 'cs-original';
        box.append(original);
      }
      detail.append(box);
      // Hide the interim summary until the board opens or the request fails.
      // The source card's disabled state also covers retries and fast switches.
      if (row.matches('.idea-club,.pt-club-card')) {
        const wait=$('cvWait').cloneNode(true);
        wait.removeAttribute('id');wait.hidden=false;
        wait.className='cs-wait';
        detail.append(wait);
      }
    }
    let previewTimer;
    function preview(row){
      clearTimeout(previewTimer);
      const ticket=token;
      previewTimer=setTimeout(()=>{
        if(ticket!==token||row!==active||!row.isConnected||mask.classList.contains('cs-inline'))return;
        row.openCourse();
      },110);
    }
    function reconcile(){
      if (!isField()) { controls(); return; }
      const all = rows();
      if (active && all.includes(active)) { controls(); return; }
      const same = selectedKey && all.find(row=>key(row) === selectedKey);
      if (!same) reset();
      const row = same || all[0];
      if (row) {
        select(row,false);
        if (!mask.classList.contains('cs-inline')) {
          summary(row);
          if (row.openCourse && !phone.matches) preview(row);
        }
      }
    }
    // The catalogs populate at different times, sometimes replacing the whole shelf.
    new MutationObserver(reconcile).observe(grid,{childList:true,subtree:true});
    grid.addEventListener('keydown',event=>{
      if(!['ArrowDown','ArrowUp'].includes(event.key)||!event.target.closest('[data-course-key]'))return;
      event.preventDefault();move(event.key==='ArrowDown'?1:-1);
      if(active)origin(active).focus({preventScroll:true});
    });
    grid.addEventListener('click', event=>{
      if (!isField() || event.target.closest('a,.likebtn,.field-number')) return;
      const row = event.target.closest(rowSelectors[tab]);
      if (!row || (event.target.closest('button') && !event.target.closest('.field-open,.open-cue,.field-exercise,.fi-play'))) return;
      // Selecting the same club post again should not restart the player.
      if (mask.classList.contains('cs-inline') && active===row && (row.openCourse || row.matches('.idea-club'))){
        event.stopPropagation();select(row,true);mask.querySelector('.cv-shell').scrollTop=0;return;
      }
      // A field card forwards a click on its surface to its button. Only
      // handle the forwarded event, or the preview is built twice.
      if (row.matches('.idea-club,[data-course-key]') && !event.target.closest('button')) return;
      if (mask.classList.contains('cs-inline')) closeViewer();
      if(row.notePost&&row===active&&!phone.matches&&detail.querySelector('.cs-note-art img')){
        select(row,false);return;
      }
      token++;
      select(row,false);
      summary(row);
    },true);
    function inline(post) {
      if (!isField() || !active?.isConnected) return false;
      if (mask.parentNode !== $('csPane')) $('csPane').append(mask);
      mask.classList.add('cs-inline');
      const shell = mask.querySelector('.cv-shell');
      shell.setAttribute('role','region'); shell.removeAttribute('aria-modal');
      select(active,true);
      const video = root.PSCommunityYouTube.resolve(post);
      const extra = $('csVideo');
      extra.replaceChildren();
      if (video) youtube(extra,video.url);
      return true;
    }
    function exit() {
      if (!mask.classList.contains('cs-inline')) return;
      mask.classList.remove('cs-inline','cs-expanded');
      $('csGrow').textContent='크게 보기';
      $('csGrow').setAttribute('aria-pressed','false');
      $('csVideo').replaceChildren();
      const shell = mask.querySelector('.cv-shell');
      shell.setAttribute('role','dialog');shell.setAttribute('aria-modal','true');
      doc.body.append(mask);
      list();
    }
    $('csGrow').onclick = function(){
      const big = mask.classList.toggle('cs-expanded');
      this.textContent = big ? '원래 크기' : '크게 보기';
      this.setAttribute('aria-pressed',String(big));
    };
    return {enter,select,list,reset,inline,exit,detail,phone,token:()=>token,
      current:n=>n===token, refresh:reconcile};
  }

  function youtube(host,url) {
    const id=root.PSCommunityYouTube.videoId(url);
    if (!id) return;
    const frame=doc.createElement('iframe');
    frame.className='cs-youtube'; frame.title='원본 영상';
    frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.allowFullscreen=true;
    const offset = new URL(url).searchParams.get('t');
    const start = /^\d{1,6}s?$/.test(offset || '') ? '?start='+parseInt(offset,10) : '';
    frame.src='https://www.youtube-nocookie.com/embed/'+id+start;
    const a=doc.createElement('a');
    a.href=url;a.textContent='원본 영상 보기 ↗';a.target='_blank';a.rel='noopener noreferrer';
    host.append(frame,a);
  }
  function exercises(host, data) {
    const playable = (data.training?.exercises || []).filter(e=>/^\/media\/(issue|training)-\d{2,3}\/ex[1-9]\.mp4$/.test(e.video?.file || ''));
    if(!playable.length)return;
    const figure=doc.createElement('figure'), player=doc.createElement('video'), caption=doc.createElement('figcaption');
    const nav=doc.createElement('div');
    figure.className='cs-films';nav.className='cs-films-nav';
    player.playsInline=true;player.controls=true;player.preload='metadata';
    const select = e => {
      player.pause();
      const url = 'https://process-letter.netlify.app'+e.video.file;
      player.src=url;
      player.poster=/^\/media\/(issue|training)-\d{2,3}\/ex[1-9]\.(jpg|png)$/.test(e.video.poster||'')
        ? 'https://process-letter.netlify.app'+e.video.poster : '';
      caption.textContent=e.title;player.setAttribute('aria-label',e.title);
      Array.from(nav.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(playable[i]===e)));
    };
    player.onerror=()=>{caption.textContent='영상을 불러오지 못했어요. 아래 관련 훈련에서 작전판을 열어 보세요.';};
    playable.forEach((e,i)=>{
      const b=doc.createElement('button');b.type='button';b.textContent='훈련 '+(i+1);
      b.onclick=()=>select(e);nav.append(b);
    });
    figure.append(player,nav,caption);host.prepend(figure);select(playable[0]);
  }
  root.PSCommunitySplit={mount,youtube,exercises,filters};
/* 2.594 — 커뮤니티 폰 머리줄 한 줄 */
function filters(){
  var mq=window.matchMedia('(max-width:767px)');
  var top=document.getElementById('csSearch'), bar=document.querySelector('.comm-list .bar'), q=document.getElementById('commSearch'), filters=document.querySelector('.comm-list .filters');
  var age=document.getElementById('ageSel'), pl=document.getElementById('plSel');
  if(!top||!bar||!q||!filters)return;
  [].forEach.call(document.querySelectorAll('.comm-nav .nav-sec'),function(s,i){ if(i<2)s.classList.add('ps-ph-hide'); });
  var btn=document.createElement('button'); btn.type='button'; btn.id='commFiltBtn'; btn.setAttribute('aria-label','필터'); btn.innerHTML='필터<span class="n" hidden></span>';
  var sheet=document.createElement('div'); sheet.className='ps-fsheet'; sheet.id='commFiltSheet'; sheet.hidden=true;
  sheet.innerHTML='<div class="ps-fsheet-bd" data-close="1"></div><div class="ps-fsheet-pn" role="dialog" aria-label="필터">'+
    '<div class="ps-fsheet-h"><b>필터</b><button type="button" class="ps-fsheet-x" data-close="1">닫기</button></div>'+
    '<div class="ps-fsheet-sec"><div class="ps-fsheet-lb">탐색</div><div class="ps-fsheet-row" id="cfsSort"></div></div>'+
    '<div class="ps-fsheet-sec"><div class="ps-fsheet-lb">콘텐츠 유형</div><div class="ps-fsheet-row" id="cfsType"></div></div>'+
    '<div class="ps-fsheet-sec"><div class="ps-fsheet-lb">연령 · 인원</div><div class="ps-fsheet-row sel" id="cfsSel"></div></div>'+
    '<button type="button" class="ps-fsheet-reset" id="cfsReset">필터 지우기</button></div>';
  document.body.appendChild(sheet);
  var cfsSort=sheet.querySelector('#cfsSort'), cfsType=sheet.querySelector('#cfsType'), cfsSel=sheet.querySelector('#cfsSel');
  function mirror(box,attr){
    box.innerHTML='';
    [].forEach.call(document.querySelectorAll('.comm-nav ['+attr+']'),function(o){
      var b=document.createElement('button'); b.type='button'; b.textContent=o.textContent; b.className=o.classList.contains('on')?'on':'';
      b.onclick=function(){ o.click(); sync(); };
      box.appendChild(b);
    });
  }
  function sync(){ mirror(cfsSort,'data-sort-nav'); mirror(cfsType,'data-type-nav'); badge(); }
  function count(){ var n=0, elm=document.body.classList.contains('pr-elm'); if(root.sort&&root.sort!=='new')n++; if(!elm&&root.typeF&&root.typeF!=='all')n++; if(!elm&&age&&age.value)n++; if(!elm&&pl&&pl.value)n++; return n; }   /* 3.042 — 엘미하 칸은 탐색만 센다 */
  function badge(){ var n=count(), s=btn.querySelector('.n'),label=document.body.classList.contains('pr-elm')?'정렬':'필터'; btn.firstChild.nodeValue=label;btn.setAttribute('aria-label',label);s.textContent=String(n);s.hidden=!n; }
  function open(){ sync(); sheet.hidden=false; }
  function close(){ sheet.hidden=true; badge(); }
  btn.onclick=open;
  sheet.addEventListener('click',function(e){ if(e.target.getAttribute('data-close'))close(); });
  sheet.querySelector('#cfsReset').onclick=function(){
    var s0=document.querySelector('.comm-nav [data-sort-nav="new"]'), t0=document.querySelector('.comm-nav [data-type-nav="all"]');
    if(age){ age.value=''; if(age.onchange)age.onchange.call(age); } if(pl){ pl.value=''; if(pl.onchange)pl.onchange.call(pl); }
    if(t0)t0.click(); if(s0)s0.click(); sync();
  };
  if(age)age.addEventListener('change',badge); if(pl)pl.addEventListener('change',badge);
  document.addEventListener('click',function(e){ if(e.target.closest&&e.target.closest('[data-sort-nav],[data-type-nav],#prSeg button'))setTimeout(badge,0); },true);
  function place(){
    if(q.parentNode!==top)top.insertBefore(q,top.firstChild);
    var topics=document.getElementById('commTopics');if(topics)topics.open=false;
    if(mq.matches){
      if(btn.parentNode!==top)top.insertBefore(btn,q.nextSibling);
      if(age&&age.parentNode!==cfsSel){ cfsSel.appendChild(age); if(pl)cfsSel.appendChild(pl); }
    }else{
      btn.remove();
      if(age&&age.parentNode===cfsSel){ filters.insertBefore(age,filters.firstChild); if(pl)filters.insertBefore(pl,age.nextSibling); }
      close();
    }
    badge();
  }
  place();
  if(mq.addEventListener)mq.addEventListener('change',place); else if(mq.addListener)mq.addListener(place);
}

})(window);
