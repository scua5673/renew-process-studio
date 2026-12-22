// Keep Studio's navigation, sharing permissions, post viewer and keyboard controls.
(()=>{
  const byId=id=>document.getElementById(id);
  const wrap=byId('wrap'),header=byId('commHeader'),grid=byId('grid');
  if(!wrap||!header||!grid)return;
  for(const ages of [window.PSCommTax?.AGES,window.AGES]){
    if(Array.isArray(ages)&&!ages.includes('U6'))ages.unshift('U6');
  }
  wrap.classList.add('pui');
  byId('prSeg').classList.add('pui-tabs');
  for(const btn of header.querySelectorAll('.cl-heading button'))btn.classList.add('pui-button');
  byId('upBtn').dataset.variant='primary';
  byId('upBtn').setAttribute('aria-haspopup','menu');
  const menu=byId('upMenu');
  const sync=()=>byId('upBtn').setAttribute('aria-expanded',String(!menu.hidden));
  new MutationObserver(sync).observe(menu,{attributes:true,attributeFilter:['hidden']});
  sync();
  const field=byId('commFieldKinds'),source=byId('commFieldSource');
  // Keyboard access to the same preview as a click on the thumbnail.
  function cards(){
    for(const card of grid.querySelectorAll('.field-card:not([tabindex])')){
      card.tabIndex=0;
      card.addEventListener('keydown',e=>{
        if(e.target!==card||!['Enter',' '].includes(e.key))return;
        e.preventDefault();card.click();
      });
    }
  }
  new MutationObserver(cards).observe(grid,{childList:true});
  cards();
  // Keep the result count and filters accessible in the list and card layouts.
  byId('commCount').setAttribute('aria-live','polite');
  for(const group of [field,source])group?.classList.add('pui-tabs');
  const copy=header.querySelector('.cl-heading-copy>p');
  if(copy)copy.textContent='훈련과 작전판을 찾아 팀 일정에 활용하세요.';
  const modal=byId('modal');
  function sharing(){
    const pick=byId('upPick');
    if(!pick)return;
    for(const row of pick.querySelectorAll('[data-lib]:not([tabindex])')){
      row.tabIndex=0;row.setAttribute('role','button');
      row.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();row.click()}};
    }
  }
  if(modal)new MutationObserver(sharing).observe(modal,{childList:true,subtree:true});
})();
