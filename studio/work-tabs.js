// Document tabs. The original board owns the personal board and vault queue.
// Additional frames only edit vault documents. Never copy a document into a page.
(() => {
  'use strict';
  if (!['studio.processfootball.com','testprocess.netlify.app','localhost','127.0.0.1'].includes(location.hostname) ||
      (new URLSearchParams(location.search).get('worktabs') || (['studio.processfootball.com','testprocess.netlify.app'].includes(location.hostname)?'1':'0')) !== '1') return;
  const main = document.getElementById('fBoard'), host = main.parentElement;
  const strip = document.createElement('div'), menu = document.createElement('div');
  strip.id = 'psWorkTabs';
  menu.id = 'psWorkMenu';
  const style = document.createElement('style');
  style.textContent = `
    #psWorkTabs,#psWorkMenu{position:absolute;top:0;left:0;z-index:10;display:flex;gap:4px;align-items:center;background:#f2f3f6;border-bottom:1px solid #e2e5ea;padding:4px 8px;box-sizing:border-box}
    #psWorkTabs{width:100%;height:40px;overflow-x:auto;scrollbar-width:none}
    #psWorkMenu{top:40px;background:white;flex-direction:column;border-radius:0 0 10px 10px;box-shadow:0 8px 18px #0003}
    #psWorkTabs[hidden],#psWorkMenu[hidden]{display:none}
    #psWorkTabs button,#psWorkMenu button{border:0;border-radius:6px;background:transparent;color:#565f70;font-size:13px;font-weight:600;padding:6px 10px;cursor:pointer;white-space:nowrap}
    #psWorkTabs button:hover,#psWorkMenu button:hover{background:#e5e8ef}
    #psWorkTabs .workDoc{display:flex;flex:none;align-items:center;border-right:1px solid #dce0e6}
    #psWorkTabs .workDoc button:first-child{max-width:175px;overflow:hidden;text-overflow:ellipsis}
    #psWorkTabs .current{background:white;border-radius:8px;box-shadow:0 1px 4px #12274a20}
    #psWorkTabs .current button{color:#15263c}
    #psWorkTabs .addWork{color:#1f3354}
    .frames.psWorking>iframe[data-work-slot],.frames.psWorking>#fBoard{top:40px!important;height:calc(100% - 40px)!important}
    .frames.psWorking.psExtra>#fBoard{visibility:hidden!important;pointer-events:none}
    .frames.psWorking>iframe[data-work-slot]{z-index:2}
    #psWorkTabs .workDoc button:last-child{font-size:15px;padding:3px 8px;color:#737c8b}
    #psWorkTabs .current button:first-child{font-weight:750}
    #psWorkTabs .addWork{margin-left:4px}
    body.fmdark :is(#psWorkTabs,#psWorkMenu){background:#24272d;border-color:#393f49}
    body.fmdark :is(#psWorkTabs,#psWorkMenu) button{color:#eceef2}
    body.fmdark #psWorkTabs .current,body.fmdark :is(#psWorkTabs,#psWorkMenu) button:hover{background:#414754}
    @media print{#psWorkTabs,#psWorkMenu{display:none!important}}`;
  document.head.append(style);
  menu.hidden = strip.hidden = true;
  host.append(strip,menu);
  let owner='', active=null, serial=0, moving, visible=false;
  const tabs=[];
  function scope(){
    try{
      const api=window.PSSync, uid=api.session()?.uid, ws=api.activeWsObj();
      const seal=JSON.parse(localStorage.getItem('ps_cache_owner_v1'));
      if(uid && ws?.id && seal?.uid===uid && seal.wid===ws.id && api.dataUnlocked() &&
        localStorage.getItem('ps_active_ws')===ws.id && !localStorage.getItem('ps_ws_switch_guard_v1') &&
        ['staff','executive','admin'].includes(window.PSPerms.role()))return JSON.stringify([uid,ws.id,seal.nonce]);
    }catch{}
    return '';
  }
  window.psTabQueue = (task,source) => {
    const origin=owner, tab=tabs.find(t=>t.frame.contentWindow===source);
    return main.contentWindow.libTurn(()=>{
      if(!origin || owner!==origin || origin!==scope() || !tab?.frame.isConnected ||
          tab.frame.contentWindow!==source)throw Error('작업 팀이 변경되었습니다');
      return task();
    });
  };
  function button(parent,text,action){
    const b=document.createElement('button');
    b.type='button';b.textContent=text;b.onclick=action;parent.append(b);return b;
  }
  // Keep only opaque slot ids and document types for a reload in this browser tab.
  function remember(){
    try{sessionStorage.setItem('ps-work-tabs:'+owner,JSON.stringify(tabs.map(t=>[t.frame.dataset.workSlot,t.kind])));}catch{}
  }
  function select(tab){
    if(!visible || owner!==scope())return refresh();
    menu.hidden=true;
    active=tab;
    const nav=document.getElementById('appSeg');
    const selector=tab?.kind==='train'?'[data-training-home]':
      tab?.kind==='board'||(!tab&&document.body.dataset.psApp==='board')?'[data-app=board]:not([data-train])':'#psTrainBtn';
    const selected=nav?.querySelector(selector);
    if(selected)for(const btn of nav.querySelectorAll(':scope > button')){
      btn.classList.toggle('on',btn===selected);
      if(btn===selected)btn.setAttribute('aria-current','page');
      else btn.removeAttribute('aria-current');
    }
    host.classList.toggle('psExtra',!!tab);
    for(const t of tabs)t.frame.style.display=t===active?'block':'none';
    if(strip.childElementCount===tabs.length+3){
      [...strip.querySelectorAll('.workDoc')].forEach((el,i)=>el.classList.toggle('current',i?tabs[i-1]===active:!active));
    }else paint();
    const win=(tab?.frame||main).contentWindow;
    requestAnimationFrame(()=>{if(win && !win.closed)win.dispatchEvent(new win.Event('resize'));});
  }
  function close(t){
    if(!confirm(t.title+' 탭을 닫을까요? 보관함에 저장하지 않은 변경은 사라질 수 있습니다.'))return;
    const i=tabs.indexOf(t);
    tabs.splice(i,1);t.frame.remove();remember();
    select(active===t?tabs[i-1]||tabs[0]||null:active);
  }
  // Only the just-cancelled home shortcut owns this empty work tab.
  window.psDismissMeetingSetup=source=>{
    const t=tabs.find(t=>t.frame.contentWindow===source);
    if(!t||owner!==scope()||!['meeting','opp'].includes(t.kind)||source.__vaultPending||source.__curVaultId)return false;
    const wasActive=t===active;
    tabs.splice(tabs.indexOf(t),1);t.frame.remove();remember();paint();
    if(wasActive){select(null);document.querySelector('#appSeg [data-app=home]')?.click();}
    return true;
  };
  function paint(){
    strip.replaceChildren();
    for(const t of [null,...tabs]){
      const group=document.createElement('div');
      group.className='workDoc'+(active===t?' current':'');
      strip.append(group);
      const b=button(group,t?(t.changed?'● ':'')+t.title:'기본 작업',()=>select(t));
      if(!t)continue;
      b.title='두 번 눌러 탭 이름 변경';
      b.ondblclick=()=>{
        const s=prompt('탭 이름 (저장할 자료 이름은 편집기에서 설정)',t.title)?.trim();
        if(s){t.title=s.slice(0,50);paint();}
      };
      group.draggable=true;
      group.ondragstart=e=>{moving=t;e.dataTransfer.setData('text/plain','work');};
      group.ondragover=e=>e.preventDefault();
      group.ondragend=()=>moving=null;
      group.ondrop=e=>{
        e.preventDefault();
        if(!moving||moving===t)return;
        const i=tabs.indexOf(t);
        tabs.splice(tabs.indexOf(moving),1);tabs.splice(i,0,moving);moving=null;remember();paint();
      };
      button(group,'×',()=>close(t)).setAttribute('aria-label',t.title+' 닫기');
    }
    button(strip,'＋ 새 작업',e=>{
      menu.style.left=Math.max(0,Math.min(strip.clientWidth-180,e.currentTarget.offsetLeft-strip.scrollLeft))+'px';
      menu.hidden=!menu.hidden;
    }).className='addWork';
    button(strip,'불러오기',window.psOpenVaultTab);
    strip.querySelector('.current')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  window.psOpenVaultTab=()=>{
    if(!visible)return null;
    const before=tabs.length;
    open('vault');
    return tabs.length>before;
  };
  const titles={board:'보드',train:'훈련 설계',vault:'보관함',book:'패턴북',setpiece:'세트피스',meeting:'미팅 자료',opp:'상대 분석'};
  window.psOpenCreationTab=kind=>{
    if(!Object.hasOwn(titles,kind)||kind==='vault')return false;
    refresh();
    if(!visible||!owner||owner!==scope())return false;
    open(kind);
    return true;
  };
  function open(kind,slot){
    if(!visible||!owner||owner!==scope())return refresh();
    menu.hidden=true;
    if(tabs.length>=6)return alert('열린 작업을 저장하고 탭을 닫은 뒤 다시 시도하세요.');
    const frame=document.createElement('iframe');
    const t={frame,kind,title:titles[kind]+' '+(++serial)};
    frame.title=t.title;
    frame.dataset.workSlot=slot||crypto.randomUUID();
    frame.src='/studio/board.html?v='+encodeURIComponent(window.PS_BUILD);
    frame.addEventListener('load',()=>{
      const w=frame.contentWindow, doc=w.document;
      let attempts=0;
      function ready(){
        if(!frame.isConnected||owner!==scope())return;
        if(!w.__boardReady||!w.__boardRestoreDone||!w.psStartCreation){
          if(++attempts<300)return setTimeout(ready,100);
          return alert('편집기를 불러오지 못했습니다. 탭을 닫고 다시 시도하세요.');
        }
        w.setView('session');
        if(kind!=='vault')w.psStartCreation(kind);
        doc.addEventListener('pointerdown',()=>menu.hidden=true,true);
        const changed=()=>{if(!t.changed){t.changed=true;paint();}};
        doc.addEventListener('input',changed,true);
        doc.addEventListener('pointerup',e=>{if(e.target.closest('svg,canvas')&&!e.target.closest('button'))changed();},true);
        w.dispatchEvent(new w.Event('resize'));
      }
      ready();
    },{once:true});
    tabs.push(t);host.append(frame);
    if(slot){
      // Recovered tabs remain available without covering the personal board.
      frame.style.display='none';
      paint();
    }else{remember();select(t);}
  }
  for(const [kind,name] of [['board','새 보드'],['train','새 훈련설계'],['vault','보관함에서 열기']])
    button(menu,name,()=>open(kind));
  document.addEventListener('pointerdown',e=>{if(!strip.contains(e.target)&&!menu.contains(e.target))menu.hidden=true;});
  window.addEventListener('message',e=>{
    if(e.origin!==location.origin||e.data?.type!=='goApp'||e.data.app!=='design')return;
    const t=tabs.find(t=>t.frame.contentWindow===e.source);
    if(t&&scope()===owner){e.stopImmediatePropagation();e.source.setView('session');t.changed=false;t.kind='vault';t.title='보관함 '+(tabs.indexOf(t)+1);remember();paint();if(active===t)select(t);}
  },true);
  function refresh(){
    const next=scope();
    if(next!==owner){
      for(const t of tabs)t.frame.remove();
      tabs.length=0;active=null;moving=null;owner=next;strip.replaceChildren();
    }
    const show=!!owner&&innerWidth>=900&&main.style.display!=='none'&&document.body.matches('[data-ps-app=board],[data-ps-app=design]')&&
      !document.body.matches('.ps-booting,.ps-match-edit,.force-phone')&&!!main.contentWindow?.__boardReady;
    if(visible===show&&(!show||strip.childElementCount))return;
    visible=show;strip.hidden=!show;menu.hidden=true;
    host.classList.toggle('psWorking',show);
    host.classList.remove('psExtra');
    for(const t of tabs)t.frame.style.display='none';
    if(show){
      select(null);
      if(!tabs.length){
        let prior;
        try{prior=JSON.parse(sessionStorage.getItem('ps-work-tabs:'+owner));}catch{}
        if(Array.isArray(prior))for(const [slot,kind] of prior.slice(0,6)){
          if(/^[a-f0-9-]{36}$/.test(slot)&&Object.hasOwn(titles,kind))open(kind==='train'?'train':'vault',slot);
        }
      }
    }
  }
  window.addEventListener('beforeunload',e=>{if(tabs.length){e.preventDefault();e.returnValue=true;}});
  for(const event of ['storage','ps-auth-state','ps-sync-state','resize'])window.addEventListener(event,refresh);
  new MutationObserver(refresh).observe(main,{attributes:true,attributeFilter:['style','src']});
  setInterval(refresh,500);
})();
