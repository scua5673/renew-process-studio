// One catalog of official resources. Never read the member feed or copy user data here.
(function(root){
  'use strict';
  const $=id=>document.getElementById(id);
  const includes=view=>['library','ideas','training','fifa'].includes(view);
  // Only explicit source labels qualify. Age and session length do not imply skill.
  function level(title,section){
    if(/입문|기초|초급/.test(title))return 'basic';
    if(section==='엘리트')return 'elite';
    return 'unknown';
  }
  function fits(minutes,n,title,section){
    const time=$('libTime').value,format=$('libFormat').value,tier=$('libLevel').value;
    if(time&&!(minutes>0&&(time==='more'?minutes>60:minutes<=+time&&minutes>+time-20)))return false;
    if(format&&(format==='session'?!(n>1):n!==1))return false;
    return !tier||tier===level(title,section);
  }
  function duration(an){
    return an?.trainings.every(t=>t.minutes>0)?an.trainings.reduce((total,t)=>total+t.minutes,0):0;
  }
  function fifaFits(e){
    const an=root.PSCommFifa.animOf(e);
    return fits(duration(an),an?.trainings.length,e.ko,e.sec);
  }
  let memberState,libraryState;
  function switchScope(from,to,tx){
    if(includes(from)===includes(to))return;
    if(includes(to)){memberState=tx.state();tx.set(libraryState||{topic:'',sub:'',age:'',any:true,n:12});}
    else{libraryState=tx.state();if(memberState)tx.set(memberState);}
  }
  function init(redraw,tx){
    for(const [label,value] of [['입문·기초 표기','basic'],['엘리트 분류','elite'],['미표기','unknown']])
      $('libLevel').add(new Option(label,value));
    const filters=$('libraryFilters'),sources=$('librarySources'),topics=$('commTopics');
    const summary=topics.querySelector('summary'),original=summary.textContent;
    const narrow=root.matchMedia('(max-width: 760px)');
    function layout(){
      const compact=narrow.matches&&!filters.hidden;
      if(compact){
        if(filters.parentNode!==topics)summary.after(filters);
      }else if(filters.parentNode===topics)sources.after(filters);
      const active=Array.from(filters.querySelectorAll('select')).filter(s=>s.value).length;
      if(compact)summary.textContent='훈련 필터'+(active?' ('+active+')':'');
      else if(summary.hasAttribute('data-compact'))summary.textContent=original;
      summary.toggleAttribute('data-compact',compact);
    }
    narrow.addEventListener('change',layout);
    new MutationObserver(layout).observe(filters,{attributes:true,attributeFilter:['hidden']});
    filters.onchange=()=>{layout();redraw();};
    $('libReset').onclick=()=>{
      for(const sel of $('libraryFilters').querySelectorAll('select'))sel.selectedIndex=0;
      layout();
      tx.set({topic:'',sub:'',age:'',any:true});
      $('ctOrder').value='default';
      $('commSearch').value='';
      $('commSearch').dispatchEvent(new Event('input',{bubbles:true}));
    };
  }
  function badge(card,source){
    const target=card.querySelector('.ct-meta')||card.querySelector('.field-context,.fi-top');
    if(!target)return;
    const el=document.createElement('span');
    el.className='lib-source';el.dataset.source=source;
    el.textContent=source;target.prepend(el);
  }
  let loading=false,failed=false;
  function render(o){
    const {ideas,processTraining,TX,txDraw,searchF:q,fifaOpen}=o;
    const F=root.PSCommFifa,field=root.PSCommunityField,course=root.PSCommunityCourse;
    const grid=$('grid'),status=$('libraryStatus');
    const idea=ideas.collect(q),process=processTraining.collect(q);
    // The idea and club collections share IDs. Include the full club catalog once.
    const clubQuery=q.replace(/(\d)\s*v[s]?\s*(\d)/gi,'$1대$2');
    const clubs=root.PSClubTraining.matches(root.PSClubTraining.catalog,{q:clubQuery},TX).map(club=>{
      const meta=root.PSClubTraining.tax(club,TX);
      return {key:'club-'+club.code,meta,title:club.club+' '+club.title,minutes:club.minutes,n:1,
        make:()=>ideas.clubCard({club,meta,official:true})};
    });
    const fifa=[];
    if(!F.animCount()&&!failed&&!loading){
      loading=true;
      F.loadIndex(root.fetch.bind(root)).catch(()=>{failed=true;}).finally(()=>{
        loading=false;
        if(o.active())o.render();
        else if(document.body.dataset.collection==='fifa')o.render();
      });
    }
    if(F.animCount()||failed)for(const e of F.list()){
      if(!F.match(e,'all',q))continue;
      const an=F.animOf(e),meta=TX.fromFifa(e,an);
      fifa.push({key:an?'fifa-'+an.id:e.url,meta,title:e.ko,n:an?.trainings.length,minutes:duration(an),section:e.sec,
        make:()=>F.card(document,e,fifaOpen,{q,field,meta:()=>meta,badge:h=>TX.badge(h,meta)})});
    }
    const groups=[['IDEA',idea.items],['PROCESS',process.items.concat(clubs)],['FIFA',fifa]];
    // Avoid selecting a transient first club before the local catalogs arrive.
    if(!q&&idea.localPending&&!grid.querySelector('[data-library-key]')){
      grid.replaceChildren();status.hidden=false;status.textContent='훈련 자료를 불러오는 중…';
      $('commCount').textContent='';txDraw(null);return;
    }
    const items=[];
    for(let i=0;i<Math.max(...groups.map(([,list])=>list.length));i++){
      for(const [source,list] of groups){
        const x=list[i];
        if(x&&fits(x.minutes,x.n,x.title,x.section))items.push({...x,source});
      }
    }
    txDraw(items.map(x=>x.meta));
    const results=course.ordered(document,items.filter(x=>TX.ok(x.meta)),x=>x.title);
    const busy=loading||idea.loading||process.loading;
    const errors=[idea.failed&&'아이디어',process.failed&&'프로세스 훈련',failed&&'FIFA 도식'].filter(Boolean);
    status.replaceChildren();status.hidden=!errors.length&&!busy;
    if(errors.length){
      status.textContent=errors.join(' · ')+' 일부를 불러오지 못했습니다. ';
      const retry=document.createElement('button');retry.type='button';retry.textContent='다시 시도';
      retry.onclick=()=>{if(idea.failed)ideas.retry();if(process.failed)processTraining.fetch();failed=false;o.render();};
      status.append(retry);
    }else if(busy)status.textContent='훈련 자료를 불러오는 중…';
    $('ctTools').hidden=false;$('ctOrder').onchange=o.render;
    $('commCount').textContent='훈련 '+results.length+'개';
    const current=grid.querySelector('[aria-current="true"][data-library-key]');
    const frag=document.createDocumentFragment();
    for(const x of results){
      const key=x.source+':'+x.key;
      if(current?.dataset.libraryKey===key){frag.append(current);continue;}
      const card=x.make();card.dataset.libraryKey=key;badge(card,x.source);frag.append(card);
    }
    if(!results.length&&!busy){
      const empty=document.createElement('p');empty.className='pt-empty';
      empty.textContent='조건에 맞는 훈련이 없습니다. 검색어를 바꾸거나 필터를 초기화해 주세요.';frag.append(empty);
    }
    grid.replaceChildren(frag);
  }
  root.PSCommunityLibrary={includes,render,init,switchScope,fits,fifaFits};
})(window);
