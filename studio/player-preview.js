/* Render the actual player screens with fictional data in an opaque frame.
   No real session, team data, sync API or editing rights cross the boundary. */
(function(){
  'use strict';
  const doc=document, trigger=doc.getElementById('playerPreviewOpen');
  doc.body.insertAdjacentHTML('beforeend',`<dialog id="playerPreview" aria-labelledby="ppvName">
  <div class="ppv-head"><div><b id="ppvName">선수 화면 미리보기</b><small>예시 선수 · 읽기 전용</small></div>
    <button type="button" data-exit>관리자 화면으로 돌아가기</button>
  </div>
  <nav aria-label="선수 메뉴">
    <button type="button" data-preview="idp">IDP</button>
    <button type="button" data-preview="process">팀 일정</button>
    <button type="button" data-preview="board">보드</button>
    <button type="button" data-preview="community">커뮤니티</button>
  </nav>
  <div class="ppv-screen"></div>
</dialog>`);
  window.PSPlayerMenu=function(team,player){
      // Keep personal spaces independent. In teams the coach's IDP entry
      // belongs to Team operations; the player retains the personal entry.
      document.querySelectorAll('#appSeg [data-app="idp"],[data-am-nav="idp"],[data-tb-app="idp"]').forEach(function(btn){
        if(team&&!player)btn.style.setProperty('display','none','important');
        else btn.style.removeProperty('display');
      });
  };
  window.PSPlayerMenu(window.PSSync?.activeWsObj?.()?.kind==='team',window.PSPerms?.role?.()==='player');
  const dialog=doc.getElementById('playerPreview'), host=dialog.querySelector('.ppv-screen');
  const choices=Array.from(dialog.querySelectorAll('[data-preview]'));
  const screens={idp:'idp.html',process:'process.html',board:'board.html',community:'community.html'};
  let owner='',request;
  function identity(){
    try{
      const api=window.PSSync,ws=api?.activeWsObj(),uid=api?.session()?.uid;
      if(!uid||ws?.kind!=='team'||!api.dataUnlocked())return '';
      if(ws.role!=='owner'&&!['executive','admin'].includes(window.PSPerms?.role()))return '';
      return JSON.stringify([ws.id,uid]);
    }catch(_){return '';}
  }
  function refresh(){
    const id=identity();
    trigger.hidden=!id;
    if(id)trigger.style.removeProperty('display');
    else trigger.style.setProperty('display','none','important');
    if(owner&&owner!==id)close();
  }
  // This function runs only in the sandbox. It must not close over shell state.
  function sandbox(){
    const sample={
      ps_active_ws:'preview',ps_ws_list:JSON.stringify([{id:'preview',kind:'team',role:'member',name:'예시 팀'}]),
      ps_sync_session:JSON.stringify({uid:'sample-player'}),
      cs_perms_v1:JSON.stringify({defaultRole:'player',members:{'sample-player':{role:'player'}}})
    };
    const today=new Date(),day=(today.getDay()+6)%7;
    today.setDate(today.getDate()-day);
    const monday=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
    const week=Array.from('월화수목금토일',(d,i)=>({d,n:i+1,rest:i!==day,trainings:i!==day?[]:
      [{slot:'sample',time:'17:00',grp:['A팀'],note:'예시 팀 훈련',blocks:[]}]}));
    sample.process_coach_v1=JSON.stringify({version:1,anchorMonday:monday,weeks:{0:week}});
    const storage={getItem:key=>Object.hasOwn(sample,key)?sample[key]:null,
      setItem(key,v){sample[key]=String(v);},removeItem(key){delete sample[key];},
      clear(){},key:i=>Object.keys(sample)[i],get length(){return Object.keys(sample).length;}};
    for(const key of ['localStorage','sessionStorage'])Object.defineProperty(window,key,{value:storage});
    Object.defineProperty(navigator,'storage',{value:undefined});
    Object.defineProperty(window,'indexedDB',{value:undefined});
    // WebKit throws on frameElement lookup across an opaque boundary.
    Object.defineProperty(window,'frameElement',{value:null});
    // Show a sample feed without sending requests, session data, or view counts.
    window.fetch=async input=>{
      const url=new URL(input.url||input,document.baseURI);
      const rows=url.pathname==='/rest/v1/ps_community'&&!url.searchParams.get('owner')?.startsWith('eq.')
        ?[{id:'sample',owner:'sample-coach',owner_name:'예시 코치',title:'패스 후 공간 찾기',cat:'기술',summary:'패스한 뒤 새로운 위치에서 공을 받습니다.',item:{type:'train'}}]:[];
      return new Response(JSON.stringify(rows),{headers:{'Content-Type':'application/json'}});
    };
    const allowed='#layers button[data-l],#vtoggle [data-v],#prSeg button[data-pr-tab],.gf-seg button';
    function block(e){
      if(e.type==='keydown'&&e.key==='Escape')return;
      if(e.type==='keydown'&&['Tab','PageUp','PageDown','ArrowUp','ArrowDown'].includes(e.key))return;
      if(e.target.closest?.(allowed)&&!e.target.closest('a'))return;
      if(!['touchstart','pointerdown','mousedown'].includes(e.type))e.preventDefault();
      e.stopImmediatePropagation();
    }
    for(const event of ['click','dblclick','submit','beforeinput','drop','paste','keydown','dragstart','pointerdown','mousedown','touchstart'])addEventListener(event,block,true);
    addEventListener('DOMContentLoaded',()=>{
      function lock(){
        document.querySelectorAll('input:not(:disabled),textarea:not(:disabled),select:not(:disabled)').forEach(x=>x.disabled=true);
        document.querySelectorAll('[contenteditable=true]').forEach(x=>x.contentEditable='false');
      }
      lock();
      new MutationObserver(lock).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','contenteditable']});
      document.body.dataset.previewLocked='true';
    });
  }
  async function show(button){
    if(!owner||owner!==identity()){close();return;}
    request?.abort();
    const ctrl=request=new AbortController();
    choices.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    host.textContent='선수 화면을 준비하는 중입니다.';
    try{
      // Resolve the shared parser before rendering, even during rapid tab changes.
      const [source,parser]=await Promise.all([screens[button.dataset.preview],'storage.js'].map(async path=>{
        const res=await fetch(path,{signal:ctrl.signal});
        if(!res.ok)throw Error();
        return res.text();
      }));
      if(!parser.includes('window.PSSafe=')||parser.toLowerCase().includes('</script'))throw Error();
      const html=source.replace('<script src="storage.js"></script>',()=>'<script>'+parser+'</script>');
      if(ctrl.signal.aborted||!dialog.open||identity()!==owner)return;
      if(source===html||html.includes('window.PS_BUILD='))throw Error();
      const frame=doc.createElement('iframe');
      frame.title='선수 화면 · '+button.textContent;
      frame.setAttribute('sandbox','allow-scripts');
      frame.referrerPolicy='no-referrer';
      const policy="connect-src 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; img-src 'self' data: blob:";
      const init='<meta http-equiv="Content-Security-Policy" content="'+policy+'"><script>('+sandbox.toString()+')()</script>';
      frame.srcdoc=html.slice(0,500).includes('<head>')?html.replace('<head>',()=>'<head>'+init):init+html;
      host.replaceChildren(frame);
    }catch(_){if(!ctrl.signal.aborted)host.textContent='화면을 불러오지 못했습니다. 메뉴를 다시 선택해 주세요.';}
  }
  function close(){
    owner='';request?.abort();host.replaceChildren();
    if(dialog.open)dialog.close();
  }
  trigger.onclick=()=>{
    owner=identity();if(!owner)return;
    doc.getElementById('gearClose').click();
    dialog.showModal();
    show(choices[0]);
  };
  choices.forEach(b=>b.onclick=()=>show(b));
  dialog.querySelector('[data-exit]').onclick=close;
  dialog.addEventListener('cancel',close);
  for(const name of ['ps-auth-state','ps-sync-state','storage','focus'])window.addEventListener(name,refresh);
  doc.getElementById('gearBtn').addEventListener('click',refresh);
  doc.addEventListener('visibilitychange',refresh);
  window.addEventListener('pagehide',close);
  refresh();
})();
