/* 작전판 색상 고르기: 드래그 중 프레임당 한 번 미리 보고, 완료 때 한 번 저장한다. */
(function(root){
  'use strict';
  var pitchAt=0,pitchTimer=0;
  function syncPitch3d(force){
    if(!root.tiltGoalsSync||!document.body.classList.contains('bc-tilt3d'))return;
    var wait=100-(Date.now()-pitchAt);
    if(force||wait<=0){clearTimeout(pitchTimer);pitchTimer=0;pitchAt=Date.now();var img=document.querySelector('#tiltSurface .tilt-stadium'),goals=document.getElementById('tiltGoals');if(img)img.__pk='';if(goals){goals.__pre=null;goals.__projectionSignature=null;}root.tiltGoalsSync();}
    else if(!pitchTimer)pitchTimer=setTimeout(function(){pitchTimer=0;pitchAt=Date.now();var img=document.querySelector('#tiltSurface .tilt-stadium'),goals=document.getElementById('tiltGoals');if(img)img.__pk='';if(goals){goals.__pre=null;goals.__projectionSignature=null;}root.tiltGoalsSync();},wait);
  }
  function bind(input,begin,preview,commit,settleDelay){
    if(!input)return;
    var frame=0,timer=0,dirty=false,last=input.value;
    function paint(){frame=0;last=input.value;var wasPreview=root.__psBoardColorPreview;root.__psBoardColorPreview=true;try{preview(last);}finally{root.__psBoardColorPreview=wasPreview;}}
    function finish(){if(!dirty)return;var value=input.value;if(frame){root.cancelAnimationFrame(frame);frame=0;}if(value!==last){last=value;paintValue(value);}if(commit)commit(value,true);dirty=false;}
    function paintValue(value){var wasPreview=root.__psBoardColorPreview;root.__psBoardColorPreview=true;try{preview(value);}finally{root.__psBoardColorPreview=wasPreview;}}
    input.addEventListener('input',function(){
      if(!dirty){dirty=true;if(begin)begin();}
      if(!frame)frame=root.requestAnimationFrame(paint);
      if(settleDelay){clearTimeout(timer);timer=setTimeout(function(){timer=0;finish();},settleDelay);}
    });
    input.addEventListener('change',function(){
      var value=input.value,changed=dirty||value!==last;
      if(!changed)return;
      if(!dirty&&begin)begin();
      clearTimeout(timer);timer=0;
      if(frame){root.cancelAnimationFrame(frame);frame=0;}
      if(value!==last){last=value;paintValue(value);}
      if(commit)commit(value,true);
      dirty=false;
    });
  }
  function paintToken(item){
    if(!item||typeof root.makeToken!=='function')return;
    var layer=document.getElementById('tokenLayer'),id=String(item.o&&item.o.id),kind=item.kind;if(!layer)return;
    var old=Array.prototype.find.call(layer.children,function(node){return node.getAttribute('data-id')===id&&node.getAttribute('data-kind')===kind;});
    if(old)old.parentNode.replaceChild(root.makeToken(item.o,kind),old);
  }
  function paintTeam(team,gk){
    if(typeof root.tokenItems!=='function')return;
    root.tokenItems().forEach(function(item){var p=item.o,isGk=String(p.num)==='1'||p.pos==='GK';if(item.kind==='player'&&p.team===team&&!p.color&&!p.coach&&isGk===!!gk)paintToken(item);});
  }
  function bindTeams(paint){
    document.querySelectorAll('input[type="color"][data-team]').forEach(function(input){
      var team=input.dataset.team;
      bind(input,null,function(hex){state.teamColors=state.teamColors||{};state.teamColors[team]=hex;paint(team,hex);paintTeam(team);},function(){if(typeof renderAnalysis==='function')renderAnalysis();if(typeof renderBench==='function')renderBench();boardSaveLive();});
      ['click','pointerdown'].forEach(function(type){input.addEventListener(type,function(e){e.stopPropagation();});});
    });
  }
  function bindEquip(input){
    bind(input,function(){if((sel&&(sel.type==='equip'||sel.type==='player'))||multiSel.length)pushUndo();},function(color){
      if(sel&&(sel.type==='equip'||sel.type==='player')){sel.ref.color=color;var kind=sel.type==='player'?'player':'equip';paintToken({o:sel.ref,kind:kind});}
      else if(multiSel.length){multiSel.filter(function(o){var t=typeOfItem(o);return t==='player'||t==='equip';}).forEach(function(o){o.color=color;paintToken({o:o,kind:typeOfItem(o)});});}
    },function(color){
      if(sel&&sel.type==='player')rememberRoleColor(sel.ref,color);
      if(multiSel.length){multiSel.filter(function(o){return typeOfItem(o)==='player';}).forEach(function(o){rememberRoleColor(o,color);});if(typeof save==='function')save();if(typeof autoSaveAnimFrame==='function')autoSaveAnimFrame();if(typeof updateDelUI==='function')updateDelUI();if(typeof updateAlignBar==='function')updateAlignBar();}
      boardSaveLive();
    });
  }
  function bindKitColor(input,teamOf,gkOf,setter,begin,finish){
    bind(input,begin,function(hex){var team=teamOf();if(!team)return;setter(team,hex);paintTeam(team,!!gkOf());},finish);
  }
  function wrapColorSetters(){
    ['__setTeamMain','__setTeamAccent','__setTeamPat','__setTeamStroke','__setTeamTxt','__setGkMain','__setGkAccent','__setGkPat','__setGkStroke','__setGkTxt'].forEach(function(name){
      var setter=root[name];if(typeof setter!=='function'||setter.__psColorPreviewWrapped)return;
      var wrapped=function(){if(!root.__psBoardColorPreview)return setter.apply(this,arguments);var render=root.renderTokens,bench=root.renderBench;root.renderTokens=function(){};root.renderBench=function(){};try{return setter.apply(this,arguments);}finally{root.renderTokens=render;root.renderBench=bench;}};
      wrapped.__psColorPreviewWrapped=true;root[name]=wrapped;
    });
  }
  document.addEventListener('DOMContentLoaded',wrapColorSetters,{once:true});
  function previewPitch(color){
    var h=String(color||'').replace('#',''),r=parseInt(h.slice(0,2),16),g=parseInt(h.slice(2,4),16),b=parseInt(h.slice(4,6),16),lum=(.299*r+.587*g+.114*b)/255;
    var line=lum>.62?'#39414f':'#ffffff',grid=lum>.62?'#7b8494':'#cfe0ff',html=document.documentElement,style=document.getElementById('psPitchColorPreviewCss');
    html.dataset.pitch='custom';html.style.setProperty('--pitchbg',color);html.style.setProperty('--pline',line);html.style.setProperty('--grid',grid);html.style.setProperty('--zone',grid);
    if(!style){style=document.createElement('style');style.id='psPitchColorPreviewCss';style.textContent='#world>rect:first-child{fill:var(--ps-preview-pitch-bg)!important}#world #lineLayer [stroke]:not([stroke=none]){stroke:var(--ps-preview-pitch-line)!important}#world #lineLayer [fill]:not([fill=none]){fill:var(--ps-preview-pitch-line)!important}#world #gridLayer [stroke]:not([stroke=none]){stroke:var(--ps-preview-pitch-grid)!important}';document.head.appendChild(style);}
    var world=document.getElementById('world');if(world){world.style.setProperty('--ps-preview-pitch-bg',color);world.style.setProperty('--ps-preview-pitch-line',line);world.style.setProperty('--ps-preview-pitch-grid',grid);}
    try{if(root.__syncPitchSeg)root.__syncPitchSeg();}catch(e){root.__psPitchPreviewSyncError=String(e&&e.message||e);}
  }
  function clearPitchPreview(){var style=document.getElementById('psPitchColorPreviewCss');if(style)style.remove();var world=document.getElementById('world');if(world){world.style.removeProperty('--ps-preview-pitch-bg');world.style.removeProperty('--ps-preview-pitch-line');world.style.removeProperty('--ps-preview-pitch-grid');}}
  root.PSBoardColorInput={bind:bind,bindTeams:bindTeams,bindEquip:bindEquip,bindKitColor:bindKitColor,paintTeam:paintTeam,syncPitch3d:syncPitch3d,previewPitch:previewPitch,clearPitchPreview:clearPitchPreview};
})(window);
