/* Read-only training text and playback controls. */
function syncEditorViewPlayback(){
  var controls=$("epViewPlayback");if(!controls)return;
  var held=!!(window.__psAnimPause&&window.__psAnimPause.held());
  var play=controls.querySelector('[data-play]'),stop=controls.querySelector('[data-stop]');
  play.textContent=held?"▶ 이어서 재생":(animPlaying?"Ⅱ 일시정지":"▶ 애니메이션 재생");
  play.setAttribute("aria-pressed",animPlaying&&!held?"true":"false");
  stop.hidden=!animPlaying&&!held&&!animRestore;
}
function syncEditorViewText(){
  var modal=$("editorModal");if(!modal)return;
  var oldPlayback=$("epViewPlayback");if(oldPlayback)oldPlayback.remove();
  modal.querySelectorAll(".ep-view-text").forEach(function(el){el.remove();});
  modal.querySelectorAll(".ep-view-input").forEach(function(el){el.classList.remove("ep-view-input");});
  if(!editorReadOnly||document.body.classList.contains("comm-viewing"))return;
  if(anim.frames&&anim.frames.length>1){
    var controls=document.createElement("div");controls.id="epViewPlayback";controls.setAttribute("role","group");controls.setAttribute("aria-label","훈련 애니메이션");
    controls.innerHTML='<button type="button" class="btn primary" data-play></button><button type="button" class="btn" data-stop>■ 정지</button>';
    controls.querySelector('[data-play]').onclick=function(){
      var pause=window.__psAnimPause;
      if(pause&&pause.held())pause.resume();
      else if(animPlaying&&pause)pause.hold();
      else playAnim();
      syncEditorViewPlayback();
    };
    controls.querySelector('[data-stop]').onclick=function(){stopAnim();syncEditorViewPlayback();};
    $("editorBoardWrap").appendChild(controls);syncEditorViewPlayback();
  }
  modal.querySelectorAll(".ep-field").forEach(function(field){
    var filled=Array.from(field.querySelectorAll("textarea,input.inp:not(.ep-flabel)")).some(function(el){return String(el.value||"").trim();});
    field.classList.toggle("ep-ro-empty",!filled&&!field.querySelector(".ep-check.on"));
  });
  var panel=$("editorPanel"),anyMemo=!!modal.querySelector(".ep-field:not(.ep-ro-empty)");
  var empty=$("epRoNoMemo");if(empty)empty.remove();
  var head=panel.querySelector(".ep-memo-head");if(head)head.style.display=anyMemo?"":"none";
  if(!anyMemo){empty=document.createElement("div");empty.id="epRoNoMemo";empty.textContent="작성된 훈련 메모가 없습니다.";panel.appendChild(empty);}
  modal.querySelectorAll('#epNameTop,#editorPanel input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=hidden]),#editorPanel textarea,#editorPanel select').forEach(function(el){
    var text=document.createElement("span");text.className="ep-view-text";
    if(el.id==="epNameTop"||el.id==="epName")text.classList.add("ep-view-title");
    text.textContent=el.tagName==="SELECT"?(el.selectedOptions[0]?el.selectedOptions[0].textContent:""):el.value;
    if(!String(text.textContent||"").trim())text.textContent="—";
    el.classList.add("ep-view-input");el.insertAdjacentElement("afterend",text);
  });
  var rpe=$("epRpe5");if(rpe){var value=document.createElement("span");value.className="ep-view-text";value.textContent=String(editorDraft&&editorDraft.rpe!=null?editorDraft.rpe:5)+" / 10";rpe.insertAdjacentElement("afterend",value);}
}
