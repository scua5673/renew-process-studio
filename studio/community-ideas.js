/* Process ideas combine local practices and published Studio posts.
   Only the catalog owner's own PI- posts belong here. Member posts and existing
   curriculum IDs keep their original classification. */
(function(root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./community-field') : root.PSCommunityField,
    node ? require('./community-training') : root.PSCommunityTraining,
    node ? require('./community-practices') : root.PSCommunityPractices,
    node ? require('./community-clubs') : root.PSClubTraining);
  if (node) module.exports = api;
  if (root) root.PSCommunityIdeas = api;
})(typeof window === 'undefined' ? null : window, function(Field, Training, Practices, Clubs) {
  'use strict';
  // Both shelves resolve to the same published drill and the same vault ID.
  const clubRows=Clubs.catalog.filter(c=>Practices.kinds.includes(c.ideaKind))
    .sort((a,b)=>a.ideaOrder-b.ideaOrder);
  function clubIdeas(q,tx) {
    const query=q.replace(/(\d)\s*v[s]?\s*(\d)/gi,'$1대$2');
    return clubRows.filter(c=>Field.match(query,['프로팀 훈련',c.code,c.club,c.coach,c.ideaKind,
      c.group==='game'?'게임 형태':'론도',c.title,c.theme,c.focus,c.space,c.question,c.players+'명',c.minutes+'분',c.age]))
      .map(c=>({r:{kind:c.ideaKind},club:c,meta:Clubs.tax(c,tx)}));
  }
  function create(o) {
    const {doc,tx} = o;
    const grid = doc.getElementById('grid');
    const count = doc.getElementById('commCount');
    let posts = [], state = '', seq = 0, lastFetch = 0;
    let practices=[], catalog='',kind='',opening=0;
    if(new URLSearchParams(doc.location.search).get('ideas')==='clubs')kind='프로팀 훈련';
    function clubCard({club:c,meta,official=false}) {
      const card=Field.card(doc,{
        className:'idea-practice idea-club',courseKey:'club-'+c.code,courseLabel:c.ideaKind||c.kind,title:c.club+' · '+c.title,author:'프로세스',
        context:Field.join([c.ideaKind,c.code,c.coach]),summary:c.question,alt:c.focus,
        meta,age:c.age,minutes:c.minutes,info:c.space,action:'애니메이션 보기',
        image:()=>'training-thumbs/'+c.code+'.webp',badge:host=>tx.badge(host,meta),
        open:async(el,_,btn)=>{
          const ticket=++opening, selection=doc.defaultView.communitySplit.token();
          note.textContent='';
          btn.disabled=true;
          btn.textContent='불러오는 중…';
          try {
            const res=await o.fetch('club-training/'+c.code+'.json');
            if(!res.ok)throw Error('missing');
            const post=Clubs.asPost(c,await res.json());
            if(ticket===opening&&doc.defaultView.communitySplit.current(selection)&&el.isConnected&&o.active())o.openPractice({...post,processIdea:!official});
            btn.textContent='애니메이션 보기 →';
          } catch (err) {
            btn.textContent='다시 불러오기';
            if(ticket===opening&&el.isConnected)note.textContent='그림을 불러오지 못했어요. 다시 선택해 주세요.';
          }
          finally { btn.disabled=false; }
        }
      });
      const note=doc.createElement('span');
      note.className='pt-club-note';note.setAttribute('role','status');card.appendChild(note);
      card.dataset.practice=c.code;
      return card;
    }
    const choices=doc.getElementById('practiceKinds');
    function drawKinds(items,others) {
      const groups=['','프로팀 훈련',...Practices.kinds];
      if(others||kind==='공유 자료')groups.push('공유 자료');
      choices.replaceChildren();
      for(const key of groups) {
        const total=key==='프로팀 훈련'?items.filter(x=>x.club).length:key==='공유 자료'?others:key?items.filter(x=>x.r.kind===key).length:items.length+others;
        const button=doc.createElement('button');
        button.type='button';
        button.textContent=key||'전체';
        button.dataset.kind=key;
        button.setAttribute('aria-pressed',String(kind===key));
        const value=doc.createElement('span');
        value.textContent=total;
        button.appendChild(value);
        button.disabled=!!key&&!total&&kind!==key;
        button.onclick=()=>{
          kind=key;
          render(o.query());
          const next=Array.from(choices.children).find(el=>el.dataset.kind===kind);
          if(next)next.focus({preventScroll:true});
        };
        choices.appendChild(button);
      }
    }
    function readPractices() {
      catalog='loading';
      o.fetch('idea-practices.json').then(res=>{
        if(!res.ok)throw Error('catalog');
        return res.json();
      }).then(rows=>{
        practices=Practices.unique(rows);
        catalog='ready';
      }).catch(()=>{catalog='error';}).finally(()=>{
        if(o.active())o.redraw();
      });
    }
    function refresh() {
      const url = o.base();
      if (!url) { state = 'offline'; return; }
      const request = ++seq;
      state = 'loading';
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(),15000);
      o.fetch(url+'/rest/v1/ps_community?select='+o.columns+',item_type:item->>type&owner=eq.'+
        Training.catalog.owner+'&id=like.PI-*&deleted=eq.false&order=created_at.desc&limit=200',
        {headers:o.headers(),signal:controller.signal}).then(response => {
        if (!response.ok) throw Error('community');
        return response.json();
      }).then(rows => {
        if (request !== seq) return;
        posts = rows.filter(Training.idea);
        state = 'ready';
        lastFetch = Date.now();
      }).catch(() => {
        if (request === seq) state = 'error';
      }).finally(() => {
        clearTimeout(timer);
        if (request === seq && o.active()) o.redraw();
      });
    }

    function status(message,retry) {
      const note = doc.createElement('div');
      note.className = 'pt-note';
      note.textContent = message;
      if (retry) {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'ps-btn-text';
        b.textContent = '다시 시도';
        b.onclick = retry;
        note.appendChild(b);
      }
      grid.appendChild(note);
    }
    function render(q) {
      if (!catalog) readPractices();
      if (!state || state === 'offline' || (state === 'ready' && Date.now()-lastFetch>60000)) refresh();
      // Other sources finish independently. Keep the selected club card (and its pending
      // open action) connected across a repaint, but never keep a filtered-out card.
      const current = grid.querySelector('.idea-club[data-practice][aria-current="true"]');
      grid.textContent = '';
      const rows = posts.filter(p=>Field.match(q,[p.title,p.summary,p.age,p.owner_name]));
      const found = [...clubIdeas(q,tx), ...Practices.matches(practices,q,tx,Field)];
      const eligible=found.filter(x=>tx.ok(x.meta)&&doc.defaultView.PSCommunityLibrary.fits((x.club||x.r).minutes,1,(x.club||x.r).title));
      const published=rows.filter(p=>tx.ok(o.tax(p))&&doc.defaultView.PSCommunityLibrary.fits(p.minutes,p.item?.trainings?.length||1,p.title));
      drawKinds(eligible,published.length);
      const accept=x=>kind==='프로팀 훈련'?!!x.club:!kind||x.r.kind===kind;
      const shared=!kind||kind==='공유 자료';
      o.drawTax([...(shared?rows.map(o.tax):[]),...found.filter(accept).map(x=>x.meta)]);
      const designed=eligible.filter(accept);
      const live=shared?published:[];
      count.textContent = Field.join([live.length && '공유 자료 '+live.length+'개',
        (catalog==='ready'||designed.length>0) && '훈련 '+designed.length+'개']);
      if (catalog==='error') status('훈련 목록을 불러오지 못했어요.',readPractices);
      if (state === 'error') status('공유 자료를 불러오지 못했어요.',refresh);
      live.forEach(p => grid.appendChild(o.postCard(p,true)));
      designed.forEach(item=>{
        if (item.club && current && current.dataset.practice === item.club.code) grid.appendChild(current);
        else grid.appendChild(item.club ? clubCard(item) : Practices.card(o,Field,item));
      });
      if (!grid.children.length) status(state==='loading'||catalog==='loading'?'훈련을 불러오는 중…':'조건에 맞는 훈련이 없어요. 검색어나 인원, 경기 국면을 바꿔 보세요.');
    }
    function collect(q){
      if(!catalog)readPractices();
      if(!state||state==='offline'||(state==='ready'&&Date.now()-lastFetch>60000))refresh();
      const items=Practices.matches(practices,q,tx,Field).map(x=>({
        key:x.r.id,title:x.r.title,minutes:x.r.minutes,n:1,meta:x.meta,make:()=>Practices.card(o,Field,x)
      }));
      for(const p of posts)if(Field.match(q,[p.title,p.summary,p.age,p.owner_name])){
        items.push({key:p.id,title:p.title,minutes:p.minutes,n:p.item?.trainings?.length||1,meta:o.tax(p),make:()=>o.postCard(p,true)});
      }
      return {items,localPending:catalog==='loading',loading:catalog==='loading'||state==='loading',failed:catalog==='error'||state==='error'||state==='offline'};
    }
    function retry(){if(catalog==='error')readPractices();if(state==='error'||state==='offline')refresh();}
    return {collect,retry,clubCard,render,refresh,find:id=>posts.find(p=>p.id===id)};
  }
  function upload(doc,uid,view) {
    const title = doc.getElementById('upTitle').parentElement;
    if (uid === Training.catalog.owner) {
      title.insertAdjacentHTML('beforebegin','<div class="fld"><label for="upSource">공유 위치</label><select id="upSource"><option value="field">회원 아이디어</option><option value="ideas">프로세스 아이디어</option></select></div>');
      doc.getElementById('upSource').value = view === 'ideas' ? 'ideas' : 'field';
    }
    title.insertAdjacentHTML('afterend','<div class="fld"><label for="upSummary">한 줄 소개 (선택)</label><input type="text" id="upSummary" maxlength="140" placeholder="예: 패스 후 다시 받을 위치를 찾는 훈련"></div>');
  }
  return {create,upload,clubIdeas};
});
