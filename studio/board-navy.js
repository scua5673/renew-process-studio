function navy02(){return document.documentElement.dataset.pitch===""&&!state.pitchImg}
function navyDisc(g,p){
 if(!navy02()||p.img||p.shaper||p.coach||tokShape!=="circle")return;
 const face=g.querySelector("circle.ps-chip-top")||g.querySelector("circle.tok-c");
 if(!face)return;
 const parent=face.parentNode;
 if(!p.color&&!teamStyleCustom(p.team)&&p.pos!=="GK"&&String(p.num)!=="1"&&["blue","red"].includes(p.team)){
  face.setAttribute("fill",p.team==="blue"?"#f4f8ff":"#ed3249");
  const tx=parent.querySelector("text");
  if(tx){tx.setAttribute("fill",p.team==="blue"?"#102043":"#fff");tx.setAttribute("stroke","none")}
 }
 face.setAttribute("stroke","#e9efff");face.setAttribute("stroke-width","1.45");
 if(!g.hasAttribute("data-depth-chip")&&!window.__chip3d)return;
 const layer=el("g",{"pointer-events":"none",class:"navy-disc"});
 layer.innerHTML='<circle r="21" fill="url(#navyGloss)"/><circle r="18" fill="none" stroke="#869dbb" stroke-opacity=".42"/><path d="M-15 -7Q-5 -21 13 -11Q-6 -14 -15 -7" fill="white" opacity=".74"/>';
 if(!g.hasAttribute("data-depth-chip")){
  const gloss=layer.firstElementChild;
  gloss.setAttribute("class","ps-c3");
  gloss.setAttribute("pointer-events","none");
  face.after(gloss);
 }else face.after(layer);
 parent.insertBefore(el("ellipse",{class:"navy-shadow",cx:2,cy:8,rx:27,ry:23,fill:"url(#navyShadow)","pointer-events":"none"}),face);
}
function paintNavySurface(){
  if(navy02()){
   const n=el("g",{id:"navySurface","pointer-events":"none"});
   n.innerHTML='<defs><radialGradient id="navyLight" cx=".48" cy=".42" r=".72"><stop stop-color="#354e7e"/><stop offset=".64" stop-color="#20345c"/><stop offset="1" stop-color="#0e1b39"/></radialGradient><pattern id="navyStripe" width="175" height="12" patternUnits="userSpaceOnUse"><rect width="87.5" height="12" fill="#c7dfff" opacity=".032"/><path d="M0 0H175M0 6H175" stroke="#fff" opacity=".022"/></pattern><radialGradient id="navyGloss" cx=".34" cy=".2" r=".84"><stop stop-color="white" stop-opacity=".49"/><stop offset=".55" stop-color="white" stop-opacity="0"/><stop offset="1" stop-color="#092553" stop-opacity=".32"/></radialGradient><radialGradient id="navyShadow"><stop stop-color="#05091c" stop-opacity=".95"/><stop offset=".7" stop-color="#02091c" stop-opacity=".62"/><stop offset="1" stop-color="#02091c" stop-opacity="0"/></radialGradient></defs>';
   // Keep the same light on the pitch when the mobile surface extends past the goals.
   const light=n.querySelector("#navyLight");
   light.setAttribute("gradientUnits","userSpaceOnUse");
   light.setAttribute("gradientTransform",`scale(${W} ${H})`);
   for(const fill of ["url(#navyLight)","url(#navyStripe)"])n.appendChild(el("rect",{x:0,y:0,width:W,height:H,fill}));
   world.appendChild(n)
  }
}
function navyPreset(make){
const navyRow=make("div",null,"menurow");
    const navyBtn=make("button","navy02Btn","btn","Studio Navy 02 적용");
    navyBtn.type="button";navyBtn.style.cssText="background:#192f55;color:white;width:100%;padding:10px;border-radius:9px;font-weight:700";
    navyBtn.style.setProperty("background","#192f55","important");navyBtn.style.setProperty("color","#fff","important");navyRow.append(navyBtn);
    navyBtn.onclick=function(e){
      e.stopPropagation();if(animPlaying)return toast("재생을 멈춘 뒤 적용하세요");
      pushUndo();
      const old=window.__psUserClick;
      try{window.__psUserClick=true;
       document.querySelector('#pitchSeg [data-p="navy"]').click();
       document.querySelector('#zonePreset [data-ps="full|off"]').click();
       document.querySelector('#shapeSeg [data-s="circle"]').click();
       window.__setChip3d(true);
       if(!_realScaleOn())state.tokenScale=Math.max(state.tokenScale||0,tokScaleLevels()[2]);
       if(document.body.classList.contains("bc-tilt3d")){window.__setTilt3dOpt("deco","grass");window.__setTilt3dOpt("cam","high")}
       renderTokens();renderDrawings();autoSaveAnimFrame();boardSaveLive();toast("Studio Navy 02 적용 · 배치 유지");
      }finally{window.__psUserClick=old}
    };
    return navyRow;
}
function navyPen(t){
    if(navy02()&&["run","pass"].includes(t)){state.color=t==="run"?"#ffd60a":"#ffffff";document.querySelectorAll("#swatches [data-c]").forEach(b=>b.classList.toggle("on",b.dataset.c===state.color));window.__navyInkSync?.()}
}
