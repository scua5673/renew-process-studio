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
  function bind(input,begin,preview,commit){
    if(!input)return;
    var frame=0,dirty=false,last=input.value;
    function paint(){frame=0;last=input.value;preview(last);}
    input.addEventListener('input',function(){
      if(!dirty){dirty=true;if(begin)begin();}
      if(!frame)frame=root.requestAnimationFrame(paint);
    });
    input.addEventListener('change',function(){
      var value=input.value,changed=dirty||value!==last;
      if(!changed)return;
      if(!dirty&&begin)begin();
      if(frame){root.cancelAnimationFrame(frame);frame=0;}
      if(value!==last){last=value;preview(value);}
      if(commit)commit(value,true);
      dirty=false;
    });
  }
  function bindTeams(paint){
    document.querySelectorAll('input[type="color"][data-team]').forEach(function(input){
      var team=input.dataset.team;
      bind(input,null,function(hex){state.teamColors=state.teamColors||{};state.teamColors[team]=hex;paint(team,hex);renderTokens();},function(){boardSaveLive();});
      ['click','pointerdown'].forEach(function(type){input.addEventListener(type,function(e){e.stopPropagation();});});
    });
  }
  function bindEquip(input){
    bind(input,function(){if((sel&&(sel.type==='equip'||sel.type==='player'))||multiSel.length)pushUndo();},function(color){
      if(sel&&(sel.type==='equip'||sel.type==='player')){sel.ref.color=color;renderTokens();updateDelUI();}
      else if(multiSel.length)applyMultiTokenColor(color,true);
    },function(color){
      if(sel&&sel.type==='player')rememberRoleColor(sel.ref,color);
      if(multiSel.length){multiSel.filter(function(o){return typeOfItem(o)==='player';}).forEach(function(o){rememberRoleColor(o,color);});if(typeof save==='function')save();if(typeof autoSaveAnimFrame==='function')autoSaveAnimFrame();}
      boardSaveLive();
    });
  }
  root.PSBoardColorInput={bind:bind,bindTeams:bindTeams,bindEquip:bindEquip,syncPitch3d:syncPitch3d};
})(window);
