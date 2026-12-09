(function(root,factory){
  'use strict';
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSVaultFolderMove=api;
})(typeof window!=='undefined'?window:null,function(){
  'use strict';

  function parentOf(path){var i=String(path||'').lastIndexOf('/');return i<0?'':path.slice(0,i);}
  function leafOf(path){var i=String(path||'').lastIndexOf('/');return i<0?path:path.slice(i+1);}
  function destinations(src,folders){
    src=String(src||'');
    return [''].concat((folders||[]).filter(function(path){return path&&path!==src&&path.indexOf(src+'/')!==0;}).slice().sort());
  }
  function reorder(order,src,target,after){
    var out=(order||[]).slice(),from=out.indexOf(src),to=out.indexOf(target);
    if(from<0||to<0||src===target)return null;
    out.splice(from,1);to=out.indexOf(target);out.splice(to+(after?1:0),0,src);return out;
  }
  function ordering(read,write){var value={};return{load:function(){return Promise.resolve().then(read).then(function(v){value=v&&typeof v==='object'&&!Array.isArray(v)?v:{};return value;});},has:function(parent){return Array.isArray(value[parent||'']);},movePath:function(src,dest){var from=parentOf(src),to=parentOf(dest),a=leafOf(src),b=leafOf(dest),changed=false;if(from===to)return false;if(Array.isArray(value[from])){value[from]=value[from].filter(function(x){return x!==a;});changed=true;if(!value[from].length)delete value[from];}if(Array.isArray(value[to])&&value[to].indexOf(b)<0){value[to].push(b);changed=true;}if(changed)try{write(value);}catch(error){if(typeof console!=='undefined')console.warn('Folder interaction failed',error);}return changed;},compare:function(parent,a,b){var o=value[parent||'']||[],i=o.indexOf(a),j=o.indexOf(b);return i<0?(j<0?a.localeCompare(b):1e6):j<0?-1e6:i-j||a.localeCompare(b);},move:function(parent,order,src,target,after){var n=reorder(order,src,target,after);if(!n||n.join('\u001f')===order.join('\u001f'))return false;value[parent||'']=n;try{write(value);}catch(error){if(typeof console!=='undefined')console.warn('Folder interaction failed',error);}return true;}};}
  function svg(folder){
    return folder?'<svg width="19" height="19" viewBox="0 0 24 24" fill="rgba(232,184,74,.18)" stroke="var(--c-warn,#e8b84a)" stroke-width="1.7" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>':'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  }
  function open(options){
    var o=options||{},doc=o.document||(typeof document!=='undefined'?document:null),win=o.window||(typeof window!=='undefined'?window:null),src=String(o.src||'');
    if(!doc||!win||!src||typeof o.onMove!=='function')return null;
    var old=doc.getElementById('psFolderMoveOv');if(old)old.remove();
    var wide=win.innerWidth>=640,current=parentOf(src),ov=doc.createElement('div'),card=doc.createElement('div');
    ov.id='psFolderMoveOv';ov.style.cssText='position:fixed;inset:0;z-index:760;background:rgba(8,12,18,.52);display:flex;justify-content:center;align-items:'+(wide?'center':'flex-end')+';padding:'+(wide?'18px':'0')+';';
    card.style.cssText='width:100%;max-width:'+(wide?'400px':'560px')+';background:var(--panel,var(--c-surface));border-radius:'+(wide?'var(--r-card)':'18px 18px 0 0')+';box-shadow:0 -8px 44px rgba(0,0,0,.4);padding:16px 15px calc(15px + env(safe-area-inset-bottom));font-family:inherit;color:var(--txt,var(--c-ink));box-sizing:border-box;max-height:82vh;display:flex;flex-direction:column;';
    var title=doc.createElement('div');title.style.cssText='font-size:var(--t-6);font-weight:800;';title.textContent='폴더 이동';card.appendChild(title);
    var sub=doc.createElement('div');sub.style.cssText='font-size:var(--t-3);color:var(--txt-dim,var(--c-muted));margin:3px 0 13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';sub.textContent='‘'+(o.leaf?o.leaf(src):leafOf(src))+'’ 폴더를 넣을 위치를 고르세요';card.appendChild(sub);
    function close(){try{ov.remove();}catch(error){if(typeof console!=='undefined')console.warn('Folder interaction failed',error);}}
    var list=doc.createElement('div');list.style.cssText='overflow-y:auto;display:flex;flex-direction:column;gap:5px;flex:1;-webkit-overflow-scrolling:touch;';
    destinations(src,o.folders).forEach(function(path){
      var same=path===current,b=doc.createElement('button'),depth=path?path.split('/').length-1:0,label=path?(o.leaf?o.leaf(path):leafOf(path)):'보관함 최상위';b.type='button';
      b.style.cssText='display:flex;align-items:center;gap:10px;width:100%;text-align:left;border:1.5px solid '+(same?'var(--blue,var(--c-act))':'var(--line,var(--c-line))')+';background:'+(same?'color-mix(in srgb,var(--c-act) 10%,transparent)':'var(--panel2,var(--c-surface-2))')+';color:inherit;font-family:inherit;font-size:var(--t-5);font-weight:600;padding:13px;padding-left:'+(13+depth*17)+'px;border-radius:var(--r-card);cursor:'+(same?'default':'pointer')+';';
      b.innerHTML=svg(!!path)+'<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>'+(same?'<small style="font-size:var(--t-2);color:var(--txt-dim,var(--c-muted))">현재 위치</small>':'');b.querySelector('span').textContent=label;
      b.onclick=function(e){e.stopPropagation();if(same)return;close();o.onMove(path);};list.appendChild(b);
    });
    card.appendChild(list);
    var cancel=doc.createElement('button');cancel.type='button';cancel.style.cssText='margin-top:12px;border:0;background:var(--panel2,var(--c-surface-2));color:var(--txt-dim,var(--c-muted));font-family:inherit;font-weight:800;font-size:var(--t-5);padding:12px;border-radius:var(--r-card);cursor:pointer;flex:0 0 auto;';cancel.textContent='취소';cancel.onclick=close;card.appendChild(cancel);
    ov.appendChild(card);doc.body.appendChild(ov);ov.addEventListener('click',function(e){if(e.target===ov)close();});return ov;
  }
  function openOrder(options){
    var o=options||{},doc=o.document||(typeof document!=='undefined'?document:null),win=o.window||(typeof window!=='undefined'?window:null);
    if(!doc||!win||!o.src||typeof o.onMove!=='function')return null;
    var old=doc.getElementById('psFolderMoveOv');if(old)old.remove();
    var wide=win.innerWidth>=640,ov=doc.createElement('div'),card=doc.createElement('div'),src=String(o.src),leaf=o.leaf||leafOf;
    ov.id='psFolderMoveOv';ov.style.cssText='position:fixed;inset:0;z-index:760;background:rgba(8,12,18,.52);display:flex;justify-content:center;align-items:'+(wide?'center':'flex-end')+';padding:'+(wide?'18px':'0')+';';
    card.style.cssText='width:100%;max-width:'+(wide?'430px':'560px')+';background:var(--panel,var(--c-surface));border-radius:'+(wide?'var(--r-card)':'18px 18px 0 0')+';box-shadow:0 -8px 44px rgba(0,0,0,.4);padding:14px 14px calc(14px + env(safe-area-inset-bottom));font-family:inherit;color:var(--txt,var(--c-ink));box-sizing:border-box;max-height:82vh;display:flex;flex-direction:column;';
    var head=doc.createElement('div');head.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;';var title=doc.createElement('b');title.style.cssText='font-size:var(--t-6);font-weight:800;';title.textContent='폴더';head.appendChild(title);
    var pending=null,timer=0,changes=[];
    function close(){try{clearTimeout(timer);ov.remove();}catch(error){if(typeof console!=='undefined')console.warn('Folder interaction failed',error);}}
    var x=doc.createElement('button');x.type='button';x.textContent='×';x.setAttribute('aria-label','닫기');x.style.cssText='width:34px;height:34px;border:0;border-radius:50%;background:var(--panel2,var(--c-surface-2));color:var(--txt-dim,var(--c-muted));font-size:22px;line-height:1;cursor:pointer;';x.onclick=close;head.appendChild(x);card.appendChild(head);
    var hint=doc.createElement('div');hint.style.cssText='margin:-2px 0 10px;color:var(--txt-dim,var(--c-muted));font-size:var(--t-2);line-height:1.4;';hint.textContent='폴더 손잡이를 끌어 순서를 바꾸세요. 확인을 누르면 저장됩니다.';card.appendChild(hint);
    var list=doc.createElement('div');list.style.cssText='overflow-y:auto;display:flex;flex-direction:column;gap:5px;flex:1;min-height:80px;-webkit-overflow-scrolling:touch;';
    var paths=(o.folders||[]).filter(function(p){return !!p;}),seen={};paths=paths.filter(function(p){if(seen[p])return false;seen[p]=1;return true;});
    var status=doc.createElement('div');status.setAttribute('aria-live','polite');status.style.cssText='min-height:19px;margin-top:8px;color:var(--blue,var(--c-act));font-size:var(--t-3);font-weight:700;';
    var cancel=doc.createElement('button'),confirm=doc.createElement('button');
    function setPending(action){
      pending=action;changes.push(action);renderRows();
      status.textContent=action.mode==='inside'?('「'+leaf(action.src)+'」 폴더를 「'+leaf(action.target)+'」 안으로 이동'):'「'+leaf(action.src)+'」 폴더 순서 변경';
      confirm.disabled=false;confirm.style.opacity='1';
    }
    function renderRows(){
      while(list.firstChild)list.removeChild(list.firstChild);
      paths.forEach(function(path){var depth=String(path).split('/').length-1,row=doc.createElement('div'),handle=doc.createElement('button'),name=doc.createElement('span'),sub=doc.createElement('small');row.className='ps-folder-row';row.setAttribute('data-folder-path',path);if(path===src||pending&&path===pending.previewSrc)row.classList.add('ps-folder-current');row.style.cssText='display:grid;grid-template-columns:38px 18px minmax(0,1fr);align-items:center;gap:8px;min-height:50px;padding:6px 10px 6px '+(10+depth*14)+'px;border:1px solid var(--line,var(--c-line));border-radius:var(--r-card);background:var(--panel2,var(--c-surface-2));color:inherit;box-sizing:border-box;';
        handle.type='button';handle.className='ps-folder-handle';handle.setAttribute('data-drag-path',path);handle.setAttribute('aria-label',leaf(path)+' 폴더 드래그');handle.innerHTML='<svg width="20" height="24" viewBox="0 0 18 22" fill="currentColor" aria-hidden="true"><circle cx="5" cy="5" r="1.5"/><circle cx="13" cy="5" r="1.5"/><circle cx="5" cy="11" r="1.5"/><circle cx="13" cy="11" r="1.5"/><circle cx="5" cy="17" r="1.5"/><circle cx="13" cy="17" r="1.5"/></svg>';handle.style.cssText='display:flex;align-items:center;justify-content:center;width:38px;height:40px;border:0;border-radius:8px;background:color-mix(in srgb,var(--blue,var(--c-act)) 9%,transparent);color:var(--blue,var(--c-act));cursor:grab;touch-action:none;';
        var icon=doc.createElement('span');icon.innerHTML=svg(true);icon.style.cssText='display:flex;align-items:center;width:18px;height:18px;';name.textContent=leaf(path);name.style.cssText='min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--t-4);font-weight:700;';sub.textContent=depth?String(path).slice(0,String(path).lastIndexOf('/')):'';sub.style.cssText='grid-column:3;color:var(--txt-dim,var(--c-muted));font-size:var(--t-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:-3px;';row.appendChild(handle);row.appendChild(icon);row.appendChild(name);if(depth)row.appendChild(sub);list.appendChild(row);
      });
      if(!paths.length){var empty=doc.createElement('div');empty.style.cssText='padding:14px;text-align:center;color:var(--txt-dim,var(--c-muted));font-size:var(--t-3);';empty.textContent='폴더가 없습니다';list.appendChild(empty);}
    }
    function stage(action){
      var from=action.src,to=action.target,block=paths.filter(function(p){return p===from||p.indexOf(from+'/')===0;}),rest=paths.filter(function(p){return p!==from&&p.indexOf(from+'/')!==0;});
      if(action.mode==='order'){
        if(parentOf(from)!==parentOf(to))return;
        var targetRows=rest.filter(function(p){return p===to||p.indexOf(to+'/')===0;}),at=action.after?rest.indexOf(targetRows[targetRows.length-1])+1:rest.indexOf(to);
        if(at<0)return;rest.splice.apply(rest,[at,0].concat(block));if(rest.join('\u001f')===paths.join('\u001f'))return;paths=rest;action.previewSrc=from;
      }else{
        if(!block.length||to===from||to.indexOf(from+'/')===0)return;
        var destPrefix=to+'/'+leaf(from),moved=block.map(function(p){return destPrefix+p.slice(from.length);});
        var targetRows=rest.filter(function(p){return p===to||p.indexOf(to+'/')===0;}),at=targetRows.length?rest.indexOf(targetRows[targetRows.length-1])+1:rest.indexOf(to)+1;
        if(at<0)return;rest.splice.apply(rest,[at,0].concat(moved));paths=rest;action.previewSrc=destPrefix;
      }
      action.previewSrc=action.previewSrc||from;setPending(action);
    }
    renderRows();card.appendChild(list);card.appendChild(status);
    var actions=doc.createElement('div');actions.style.cssText='display:flex;gap:8px;margin-top:8px;';
    cancel.type='button';cancel.textContent='취소';cancel.style.cssText='flex:1;border:1px solid var(--line,var(--c-line));background:var(--panel2,var(--c-surface-2));color:var(--txt,var(--c-ink));font-family:inherit;font-weight:800;font-size:var(--t-4);padding:11px;border-radius:var(--r-card);cursor:pointer;';cancel.onclick=close;
    confirm.type='button';confirm.textContent='확인';confirm.disabled=true;confirm.style.cssText='flex:1;border:0;background:var(--blue,var(--c-act));color:#fff;font-family:inherit;font-weight:800;font-size:var(--t-4);padding:11px;border-radius:var(--r-card);cursor:pointer;opacity:.45;';confirm.onclick=function(){if(!changes.length)return;close();changes.forEach(function(p){o.onMove(p.mode,p.src,p.target,p.after);});};
    actions.appendChild(cancel);actions.appendChild(confirm);card.appendChild(actions);ov.appendChild(card);doc.body.appendChild(ov);
    var dragging=false,dragPath='',hover=null,mode='',after=false,readyNest=false,ghost=null,ghostTitle=null,ghostDetail=null,pointerId=null;
    function ghostText(titleText,detailText){if(!ghost)return;ghostTitle.textContent=titleText;ghostDetail.textContent=detailText;}
    function clearHover(){clearTimeout(timer);timer=0;if(hover)hover.classList.remove('ps-order-over','ps-order-before','ps-order-after','ps-nest-wait','ps-nest-ready');hover=null;mode='';readyNest=false;}
    function finish(e){if(!dragging)return;dragging=false;clearTimeout(timer);var at=doc.elementFromPoint(e.clientX,e.clientY),row=at&&at.closest&&at.closest('[data-folder-path]'),action=null;if(row&&row.getAttribute('data-folder-path')!==dragPath&&row.getAttribute('data-folder-path').indexOf(dragPath+'/')!==0){if(readyNest)action={mode:'inside',src:dragPath,target:row.getAttribute('data-folder-path')};else if(mode==='order'&&parentOf(dragPath)===parentOf(row.getAttribute('data-folder-path')))action={mode:'order',src:dragPath,target:row.getAttribute('data-folder-path'),after:after};}clearHover();if(ghost){ghost.remove();ghost=null;}try{doc.releasePointerCapture(pointerId);}catch(error){if(typeof console!=='undefined')console.warn('Folder interaction failed',error);}if(action){e.preventDefault();stage(action);}}
    var activeRow=null,placeholder=null,offsetY=0,lastTarget=null,lastAfter=false,lastInside=false;
    list.addEventListener('pointerdown',function(e){var h=e.target.closest&&e.target.closest('[data-drag-path]');if(!h||e.button&&e.button!==0)return;e.preventDefault();dragPath=h.getAttribute('data-drag-path');activeRow=h.closest('[data-folder-path]');var r=activeRow.getBoundingClientRect();offsetY=e.clientY-r.top;dragging=true;pointerId=e.pointerId;try{list.setPointerCapture(pointerId);}catch(error){if(typeof console!=='undefined')console.warn('Folder interaction failed',error);}placeholder=doc.createElement('div');placeholder.style.cssText='height:'+r.height+'px;flex:0 0 auto;border:2px dashed var(--blue,var(--c-act));border-radius:10px;box-sizing:border-box;background:color-mix(in srgb,var(--blue,var(--c-act)) 8%,transparent);';activeRow.before(placeholder);activeRow.style.position='fixed';activeRow.style.width=r.width+'px';activeRow.style.left=r.left+'px';activeRow.style.top=r.top+'px';activeRow.style.zIndex='800';activeRow.style.pointerEvents='none';activeRow.style.boxShadow='0 8px 24px #0003';activeRow.style.transform='rotate(1deg)';lastTarget=null;});
    list.addEventListener('pointermove',function(e){if(!dragging)return;e.preventDefault();activeRow.style.top=(e.clientY-offsetY)+'px';var rows=Array.prototype.slice.call(list.querySelectorAll('[data-folder-path]')).filter(function(row){var p=row.getAttribute('data-folder-path');return row!==activeRow&&p.indexOf(dragPath+'/')!==0;});var target=null,isAfter=false;rows.forEach(function(row){var r=row.getBoundingClientRect();if(e.clientY>=r.top&&e.clientY<=r.bottom){target=row;isAfter=e.clientY>r.top+r.height/2;}});if(target){lastTarget=target.getAttribute('data-folder-path');lastAfter=isAfter;lastInside=e.clientX>target.getBoundingClientRect().left+target.getBoundingClientRect().width*.7;placeholder.style.marginLeft=lastInside?'24px':'0';if(isAfter)target.after(placeholder);else target.before(placeholder);}var lr=list.getBoundingClientRect();if(e.clientY<lr.top+35)list.scrollTop-=10;else if(e.clientY>lr.bottom-35)list.scrollTop+=10;});
    function endDrag(e,cancelled){if(!dragging)return;dragging=false;var action=lastTarget&&!cancelled?{mode:lastInside?'inside':'order',src:dragPath,target:lastTarget,after:lastAfter}:null;activeRow.style.position='';activeRow.style.width='';activeRow.style.left='';activeRow.style.top='';activeRow.style.zIndex='';activeRow.style.pointerEvents='';activeRow.style.boxShadow='';activeRow.style.transform='';placeholder.remove();try{list.releasePointerCapture(pointerId);}catch(error){if(typeof console!=='undefined')console.warn('Folder interaction failed',error);}if(action)stage(action);else renderRows();activeRow=null;placeholder=null;}
    list.addEventListener('pointerup',function(e){endDrag(e,false);});list.addEventListener('pointercancel',function(e){endDrag(e,true);});
    ov.addEventListener('click',function(e){if(e.target===ov)close();});return ov;
  }
  function styles(doc){
    if(doc.getElementById('psVaultFolderUi'))return;var s=doc.createElement('style');s.id='psVaultFolderUi';s.textContent='.ps-folder-handle.ps-dragging{opacity:.45}.ps-folder-row.ps-order-over{outline:2px solid var(--blue,#14213D);background:color-mix(in srgb,var(--blue,#14213D) 7%,var(--panel,#fff))}.ps-folder-row.ps-order-before{box-shadow:inset 0 4px var(--blue,#14213D)}.ps-folder-row.ps-order-after{box-shadow:inset 0 -4px var(--blue,#14213D)}.ps-folder-row.ps-nest-wait{border:2px dashed var(--blue,#14213D);background:color-mix(in srgb,var(--blue,#14213D) 7%,var(--panel,#fff))}.ps-folder-row.ps-nest-ready{border:3px solid var(--blue,#14213D);background:color-mix(in srgb,var(--blue,#14213D) 16%,var(--panel,#fff));color:var(--blue,#14213D)}.ps-folder-row.ps-folder-current{border-color:color-mix(in srgb,var(--blue,#14213D) 38%,var(--line,#E3E6EA))}.vx-folder-card{position:relative;display:grid;grid-template-columns:34px minmax(0,1fr) 30px;align-items:center;gap:8px;min-height:50px;padding:7px 7px 7px 10px;border:1px solid var(--line,#E3E6EA);border-radius:7px;background:var(--panel,#fff);color:var(--txt,#14161A);cursor:pointer}.vx-folder-card:hover{background:var(--panel2,#F1F2F4);border-color:color-mix(in srgb,var(--blue,#14213D) 25%,var(--line,#E3E6EA))}.vx-folder-card:focus-visible{outline:2px solid var(--blue,#14213D);outline-offset:2px}.vx-folder-card .vfc-icon{width:32px;height:27px}.vx-folder-card .vfc-copy{min-width:0}.vx-folder-card .vf-nm{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:800}.vx-folder-card .vf-ct{display:block;margin-top:2px;color:var(--txt-dim,#646A73);font-size:10px;font-weight:500}.vx-folder-card .vc-more{position:static!important;width:30px!important;height:30px!important;opacity:1!important;background:transparent!important;color:var(--txt-dim,#646A73)!important}.vx-items.vx-list .vx-folder-card{min-height:46px;border-color:transparent;border-bottom-color:var(--line,#E3E6EA);border-radius:0;background:transparent}.vx-items.vx-grid .vx-folder-card{min-height:76px;grid-template-columns:40px minmax(0,1fr) 30px}.vx-items.vx-grid .vx-folder-card .vfc-icon{width:40px;height:33px}@media(max-width:700px){.vx-folder-card{grid-template-columns:32px minmax(0,1fr) 30px;min-height:48px;padding:7px}.vx-folder-card .vfc-icon{width:30px;height:25px}}';doc.head.appendChild(s);
  }
  function appendFolders(o){
    if(!o||!o.host||!Array.isArray(o.kids))return;var doc=o.host.ownerDocument;styles(doc);o.kids.forEach(function(name){var parent=o.parent||'',path=parent?parent+'/'+name:name,count=(o.lib||[]).filter(function(d){var f=String(d&&d.folder||'');return f===path||f.indexOf(path+'/')===0;}).length,row=doc.createElement('div');row.className='vfcard vx-folder-card';row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('data-vault-folder',path);row.setAttribute('aria-label',name+' 폴더 열기');row.innerHTML='<svg class="vfc-icon" viewBox="0 0 24 20" fill="rgba(232,184,74,.14)" stroke="var(--c-warn,#d4a629)" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M2 5a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/></svg><span class="vfc-copy"><span class="vf-nm"></span><small class="vf-ct">'+(count?count+'개 자료':'빈 폴더')+'</small></span><button type="button" class="vc-more" title="폴더 메뉴">⋯</button>';row.querySelector('.vf-nm').textContent=name;row.querySelector('.vc-more').setAttribute('aria-label',name+' 폴더 메뉴');function enter(){o.open&&o.open(path);}row.onclick=function(){enter();};row.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();enter();}};row.querySelector('.vc-more').onclick=function(e){e.stopPropagation();o.menu&&o.menu(e,path,parent);};if(o.drop)try{o.drop(row,path);}catch(error){if(typeof console!=='undefined')console.warn('Folder interaction failed',error);}o.host.appendChild(row);});
  }
  return{destinations:destinations,reorder:reorder,ordering:ordering,open:open,openOrder:openOrder,appendFolders:appendFolders};
});
