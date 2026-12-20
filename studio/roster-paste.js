(function(){
  /* 명단 일괄 입력 — 한 줄에 한 명, 번호/이름/포지션 자유 순서 */
  var POS=["GK","CB","LCB","RCB","LB","RB","LWB","RWB","DM","LDM","RDM","CM","LCM","RCM","AM","CF","ST","LW","RW","LM","RM"];   /* 2.752 */
  function $(id){return document.getElementById(id);}
  function parseLine(line){
    var raw=(line||"").trim();
    if(!raw||raw.charAt(0)==="#")return null;
    var toks=raw.split(/[\t,|]+|\s+/).filter(Boolean);
    var num="",pos="",nm=[];
    toks.forEach(function(t){
      var n=t.replace(/번$/,"");
      if(num===""&&/^\d{1,3}$/.test(n)){num=n;return;}
      var up=t.toUpperCase();
      if(pos===""&&POS.indexOf(up)>=0){pos=up;return;}
      nm.push(t);
    });
    var name=nm.join(" ");
    if(!name&&!num&&!pos)return null;
    return {name:name,num:num,pos:pos};
  }
  function parseAll(text){var out=[];(text||"").split(/\r?\n/).forEach(function(l){var p=parseLine(l);if(p)out.push(p);});return out;}
  function posIdOf(abbr){
    if(!abbr||typeof data==="undefined"||!data.positions)return "";
    var ab=(typeof tmNorm==="function")?tmNorm(abbr.toUpperCase()):abbr.toUpperCase();
    var hit=data.positions.find(function(p){return (p.name||"").toUpperCase()===ab;});
    return hit?hit.id:"";
  }
  function updCount(){var el=$("tmBulkCount");if(!el)return;el.textContent=parseAll($("tmBulkText")?$("tmBulkText").value:"").length+"명 인식";}
  function open(){
    var m=$("tmBulkModal");if(!m)return;
    /* The modal used to live inside the scouting view, so opening it from the
       team roster still left it hidden by the inactive ancestor. Keep one
       shared modal, but mount it at document level before showing it. */
    if(m.parentNode!==document.body)document.body.appendChild(m);
    m.style.cssText="display:flex;position:fixed;inset:0;z-index:9000;background:rgba(16,24,40,.5);align-items:flex-start;justify-content:center;padding:22px 14px;overflow:auto";
    var t=$("tmBulkText");if(t){t.value="";setTimeout(function(){t.focus();},30);}updCount();
  }
  function close(){var m=$("tmBulkModal");if(m)m.style.display="none";}
  function go(){
    var _t=(window.__bulkType||"ours");
    var items=parseAll($("tmBulkText")?$("tmBulkText").value:"");
    if(!items.length){if(typeof toast==="function")toast("추가할 이름이 없어요 — 한 줄에 한 명씩 입력하세요");return;}
    var added=0;
    items.forEach(function(p){
      var posId=p.pos?posIdOf(p.pos):"";
      var num=p.num;
      if(_t!=="target"&&!num&&!posId){num=String((typeof tmOurs==="function"?tmOurs().length:data.players.length)+1);}
      data.players.push({id:uid("pl"),name:p.name,num:String(num||""),foot:"",type:_t,posId:posId,levels:{},memo:""});
      added++;
    });
    if(typeof save==="function")save();
    if(_t==="target"){if(typeof renderTargets==="function")renderTargets();if(typeof renderReportPitch==="function")renderReportPitch();}
    else{if(typeof renderTeam==="function")renderTeam();if(typeof redrawTeamPitch==="function")redrawTeamPitch();}
    close();
    if(typeof toast==="function")toast(added+"명 추가됨 — 빈 칸은 채워주세요");
  }
  function wire(){
    if(window.__tmBulkWired)return;
    var b=$("tmAddBulk");if(!b){return;}
    window.__tmBulkWired=1;
    window.__openBulk=function(t){window.__bulkType=(t||"ours");open();};
    b.onclick=function(){window.__bulkType="ours";open();};
    if($("tmBulkClose"))$("tmBulkClose").onclick=close;
    if($("tmBulkCancel"))$("tmBulkCancel").onclick=close;
    if($("tmBulkGo"))$("tmBulkGo").onclick=go;
    if($("tmBulkText"))$("tmBulkText").addEventListener("input",updCount);
    var m=$("tmBulkModal");if(m)m.addEventListener("click",function(e){if(e.target===m)close();});
    document.addEventListener("keydown",function(e){if(e.key==="Escape"){var mm=$("tmBulkModal");if(mm&&mm.style.display!=="none")close();}});
  }
  if(document.readyState!=="loading")wire();else document.addEventListener("DOMContentLoaded",wire);
  setTimeout(wire,600);setTimeout(wire,1600);
})();
