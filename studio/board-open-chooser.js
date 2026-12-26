// Only the explicit New Board action opens the formation picker.
(function (root, factory) {
  const api=factory();
  if(typeof module==='object' && module.exports)module.exports=api;
  if(root)root.PSBoardFormation=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  function chooseBoardFormation(warning,dn,start,FORM,PITCH_SPECS){
    if(document.getElementById("nbSetup"))return;
    const box=document.createElement("dialog");
    box.id="nbSetup";
    box.setAttribute("aria-labelledby","nbTitle");
    box.innerHTML=`
      <style>
        #nbSetup{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(580px,96vw);max-height:94dvh;overflow:auto;border:0;border-radius:22px;padding:clamp(14px,3vw,24px);background:white;color:#17233d;box-shadow:0 22px 80px #07163544;font-family:inherit;font-size:14px;font-weight:600;line-height:1.45}
        #nbSetup::backdrop{background:#08152c80}
        #nbSetup h2{font-size:21px;margin:0 0 16px}
        #nbSetup div,#nbSetup footer{display:flex;gap:8px}
        #nbSetup button,#nbSetup select{font:inherit;border:0;border-radius:10px;background:#eff2f6;color:inherit;padding:10px;cursor:pointer}
        #nbSetup button[aria-pressed=true],#nbSetup .create{background:#152447;color:white}
        #nbSetup div>*{flex:1;min-width:0}
        #nbSetup label{margin:14px 0 12px;color:#294a84}
        #nbSetup label+label{color:#bd383d}
        #nbSetup select{display:block;width:100%;margin-top:5px;border:1px solid #d9dee7;background:white;color:#17233d}
        #nbSetup svg{display:block;width:100%;height:auto;max-height:37dvh;border-radius:12px;background:#264934}
        #nbSetup p{font-size:12px;color:#586478;font-weight:500}
        #nbSetup footer{flex-wrap:wrap;margin-top:14px;align-items:center}
        #nbSetup footer button{font-size:13px;white-space:nowrap}
        #nbSetup footer .start-options{flex-wrap:wrap}
        #nbSetup footer div>button{flex:none}
        #nbSetup footer .finish-options{margin-left:auto}
        #nbSetup .cancel{margin-left:auto;background:white}
      </style>
      <h2 id="nbTitle">새 보드 만들기</h2>
      <div role="group" aria-label="경기 방식">
        <button value="fifa">11인제</button><button value="u12">8인제</button><button value="futsal">풋살</button>
      </div>
      <div><label>● 우리 팀<select aria-label="우리 팀 포메이션"></select></label>
           <label>● 상대 팀<select aria-label="상대 팀 포메이션"></select></label></div>
      <svg role="img" xmlns="http://www.w3.org/2000/svg"></svg>
      <p></p>
      <footer><div class="start-options"><button class="empty">빈 보드로 시작</button>
        <button type="button" class="load">불러오기</button></div>
        ${dn?'<button class="saved">기본 세팅으로 시작 (선수 '+dn+'명)</button>':''}
        <div class="finish-options"><button class="cancel">취소</button><button class="create">보드 만들기</button></div></footer>`;
    const svg=box.querySelector("svg"),sides=[...box.querySelectorAll("select")];
    const formats=[...box.querySelectorAll("button[value]")];
    const presets={fifa:["433","442"],u12:["232","331"],futsal:["f121","f22"]};
    let spec="fifa";
    try{
      const last=JSON.parse(localStorage.getItem("ps_board_formation_v1"));
      if(last&&formats.some(b=>b.value===last.spec)){
        spec=last.spec;
        if(Array.isArray(last.keys)&&last.keys.length===2)presets[spec]=last.keys;
      }
    }catch(_){spec="fifa";}
    function lineup(){
      return sides.flatMap((s,i)=>(FORM[s.value]||[]).map(([x,y,num,pos])=>({
        team:i?"red":"blue",num,pos,x:i?1-x:x,y:i?1-y:y
      })));
    }
    function preview(){
      const sp=PITCH_SPECS[spec],h=600*sp.wid/sp.len,m=h/2,r=600*sp.cc/sp.len;
      const players=lineup();
      presets[spec]=sides.map(s=>s.value);
      svg.setAttribute("viewBox",'-15 -15 630 '+(h+30));
      svg.setAttribute("aria-label",sp.name+" 배치 미리보기 · "+sides.map(s=>s.selectedOptions[0].text).join(" / "));
      const unit=600/sp.len;
      const penaltyBox=(depth,offset)=>{
        const half=(sp.goal/2+offset)*unit;
        return 'M0 '+(-half)+' H'+depth*unit+' V'+half+' H0';
      };
      const area=sp.futsal?'M0 -113 A90 90 0 0 1 90 -23 V23 A90 90 0 0 1 0 113':
        penaltyBox(sp.paD,sp.paOff)+' '+penaltyBox(sp.gaD,sp.gaOff);
      svg.innerHTML=`<g fill="none" stroke="#ffffff85" stroke-width="2">
        <rect width="600" height="${h}"/><path d="M300 0V${h}"/><circle cx="300" cy="${m}" r="${r}"/>
        <path transform="translate(0 ${m})" d="${area}"/><path transform="translate(600 ${m}) scale(-1 1)" d="${area}"/></g>
        <circle cx="300" cy="${m}" r="5" fill="white"/>`+
        players.map(p=>`<g data-team="${p.team}" transform="translate(${600*p.x} ${h*p.y})">
          <circle r="15" fill="${p.team==="blue"?(p.pos==="GK"?"#1783a7":"#223865"):(p.pos==="GK"?"#a66b09":"#cf3941")}" stroke="white" stroke-width="2"/>
          <text y="5" text-anchor="middle" fill="white" font-size="15">${p.num}</text></g>`).join("");
    }
    function choose(key){
      spec=key;
      formats.forEach(b=>b.setAttribute("aria-pressed",String(b.value===spec)));
      const count={fifa:11,u12:8,futsal:5}[spec];
      sides.forEach((s,i)=>{
        s.replaceChildren();
        for(const k of Object.keys(FORM).filter(k=>FORM[k].length===count)){
          s.add(new Option(k.replace(/^f/,"").split("").join("-"),k));
        }
        s.add(new Option("배치 안 함",""));
        if([...s.options].some(o=>o.value===presets[spec][i]))s.value=presets[spec][i];
        s.onchange=preview;
      });
      preview();
    }
    formats.forEach(b=>b.onclick=()=>choose(b.value));
    box.querySelector("p").textContent=warning===null?"경기 방식과 양 팀 포메이션을 선택하세요.":
      "지금 보드의 "+warning+"선수·장비·그림을 지웁니다. 보관함에 저장한 자료는 그대로예요. 1분 안에 «↶ 이전 보드»로 복구할 수 있습니다.";
    box.onclose=()=>box.remove();
    box.querySelector(".cancel").onclick=()=>box.close();
    box.querySelector(".load").onclick=()=>{
      // Loading never calls start(), which replaces the current board.
      if(parent.psOpenVaultTab){
        const opened=parent.psOpenVaultTab();
        if(opened!==null){
          if(opened)box.close();
          return;
        }
      }
      box.close();
      if(typeof parent.__psShowApp==="function")parent.__psShowApp("design");
      else window.setView("session");
    };
    box.querySelector(".empty").onclick=()=>{box.close();start({spec,players:[]});};
    if(dn)box.querySelector(".saved").onclick=()=>{box.close();start(true);};
    box.querySelector(".create").onclick=()=>{
      const players=lineup();
      try{localStorage.setItem("ps_board_formation_v1",JSON.stringify({spec,keys:presets[spec]}));}catch(_){console.warn("최근 포메이션을 이 기기에 저장하지 못했습니다.");}
      box.close();
      start({spec,players});
    };
    choose(spec);
    document.body.appendChild(box);
    box.showModal();
  }
  function formationSnap(base,keep,PITCH_SPECS,CX,CY,M2U,nextId){
      const sp=PITCH_SPECS[keep.spec];
      const d=Object.assign(base||{},{pitchSpec:keep.spec,pitchN:1,pitchView:"full",area:"full",fieldMode:"standard",orientation:"h",
        ball:{x:CX,y:CY},equipment:[],drawings:[],players:keep.players.map(p=>({...p,id:nextId(),
          x:CX+(p.x-.5)*M2U(sp.len),y:CY+(p.y-.5)*M2U(sp.wid)}))});
      if(sp.futsal)d.gridType="off";
      return d;
  }

  return {formation:chooseBoardFormation,formationSnap};
});
