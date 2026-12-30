/* Keep Studio's live cards and their original listeners. Reflow on every
   native refresh, including updates from another coach and date switches. */
(()=>{
  const defaults={routine:4,session:2,news:3,week:1,players:5,stats:6};
  const labels={routine:'하루 일과',session:'오늘의 일정',news:'팀 공지',week:'이번 주',players:'선수 관리',stats:'지금까지'};
  const make=(tag,text,cls)=>{
    const el=document.createElement(tag);el.className=cls||'';el.textContent=text||'';
    if(tag==='button')el.type='button';
    return el;
  };
  function scope(){
    const api=parent.PSSync,user=api?.session?.()?.uid,team=api?.activeWsObj?.();
    return user&&team?.kind==='team'&&api.dataUnlocked()?user+':'+team.id:'';
  }
  function draw(host,date,session,players,counts,wk,meta,positions){
    const owner=scope();
    if(!owner)return;
    const loading=host.classList.contains('ck-wait-r');
    let layout={...defaults};
    try{Object.assign(layout,JSON.parse(localStorage.getItem('ps_coach_layout_v1:'+owner)||'{}'))}catch{layout={...defaults}}
    const head=make('div','','pc-head'),settings=make('button','구성 편집');
    // Keep the old availability row if the player summary used to be hidden.
    if(layout.players===0&&layout.available)layout.players=layout.available;
    const squad=host.querySelector('.avail-pn')||make('section','','pn');
    squad.classList.add('pc-squad');
    const h=make('div','선수단 현황 · 전체','hd'),open=make('button','선수단','r ps-btn-text');
    open.dataset.ck='players';h.append(open);
    const stats=make('div','','pc-count');
    for(const [name,num] of [['선수',players.length],['훈련',counts.ok],['부상',counts.injury],['재활',counts.rehab],['휴식',counts.rest],['불참',counts.out]]){
      const cell=make('div');cell.append(make('b',String(num||0)),make('small',name));stats.append(cell);
    }
    const check=squad.querySelector('[data-ck="avail"]');
    if(check){
      check.textContent='선수 상태 관리';
      check.classList.remove('r');
      h.append(check);
    }
    squad.querySelector('.hd')?.remove();
    squad.prepend(h,stats);
    stats.hidden=loading;
    const cards={routine:host.querySelector('.psrt'),session:host.querySelector('.sess'),news:host.querySelector('.ck-side'),
      players:squad,stats:host.querySelector('.sofar')};
    const weekHead=host.querySelector('.wk-hd'),week=host.querySelector('.wk');
    if(weekHead&&week){
      cards.week=make('div','','pc-week');weekHead.before(cards.week);cards.week.append(weekHead,week);
    }
    const canEdit=!!window.PSPerms?.canEdit('team');
    PSCoachSessions.draw({host,head,settings,box:cards.session,weekBox:cards.week,weekHead,week,wk,date,session,players,meta,positions,owner,loading,canEdit,showWeek:!!(cards.week&&layout.week)});
    host.prepend(head);host.append(squad);host.classList.add('pc-layout');
    // The preset uses a full-width session. Never override a coach's chosen rows.
    host.classList.toggle('pc-default',Object.keys(defaults).every(k=>layout[k]===defaults[k]));
    function apply(){
      const rows=new Map();
      for(const key of Object.keys(defaults)){
        const el=cards[key];if(!el)continue;
        const num=Number.isInteger(layout[key])&&layout[key]>=0&&layout[key]<=7?layout[key]:defaults[key];
        el.hidden=!num;
        if(!num)continue;
        if(!rows.has(num))rows.set(num,[]);
        rows.get(num).push(el);
      }
      let index=2;
      const small=innerWidth<720;
      for(const key of [...rows.keys()].sort((a,b)=>a-b)){
        const list=rows.get(key),cols=small?1:Math.min(list.length,innerWidth<1100?2:3);
        list.forEach((el,i)=>{
          const width=6/Math.min(cols,list.length-Math.floor(i/cols)*cols);
          el.dataset.pcCard='';el.style.setProperty('--pc-column',(i%cols*width+1)+' / span '+width);
          el.style.setProperty('--pc-row',String(index+Math.floor(i/cols)));
        });
        index+=Math.ceil(list.length/cols);
      }
    }
    apply();
    settings.onclick=()=>{
      const dialog=make('dialog','','pc-dialog');
      const bar=make('header'),close=make('button','닫기');bar.append(make('strong','구성 편집'),close);dialog.append(bar);
      dialog.append(make('p','같은 행을 고르면 카드를 나란히 볼 수 있어요.'));
      const controls={};
      for(const [key,label] of Object.entries(labels)){
        const row=make('label',label),select=make('select');controls[key]=select;
        for(let i=0;i<=7;i++)select.add(new Option(i?i+'행':'숨김',i));
        select.value=layout[key];row.append(select);dialog.append(row);
      }
      const reset=make('button','기본값'),save=make('button','저장'),footer=make('footer');footer.append(reset,save);dialog.append(footer);
      close.onclick=()=>dialog.close();
      reset.onclick=()=>Object.keys(controls).forEach(k=>controls[k].value=defaults[k]);
      save.onclick=()=>{
        if(owner!==scope())return dialog.close();
        layout=Object.fromEntries(Object.entries(controls).map(([k,s])=>[k,+s.value]));
        try{localStorage.setItem('ps_coach_layout_v1:'+owner,JSON.stringify(layout))}
        catch{window.alert('저장 공간을 확인해 주세요.');return}
        dialog.close();renderCkHome();
      };
      dialog.onclose=()=>dialog.remove();
      // The native home may refresh while team data is arriving.
      document.body.append(dialog);dialog.showModal();
    };
    winSize=apply;
  }
  let winSize;
  window.addEventListener('resize',()=>winSize?.());
  window.PSCoachLayout={draw};
})();
