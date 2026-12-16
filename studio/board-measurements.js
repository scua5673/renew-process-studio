/* 선택한 토큰의 중심 간 거리와 훈련 장비의 배치 치수. */
(function(){
  const guideStroke={stroke:"rgba(255,255,255,.85)","stroke-width":2.2,"stroke-dasharray":"7 6"};
  const labelSize=22;
  let orderedTokens=[];
  let equipmentDrag=false;

  function measureLayer(){
    if(!world)return null;
    let layer=document.getElementById("measureLayer");
    if(!layer||layer.parentNode!==world){
      layer?.remove();
      layer=el("g",{id:"measureLayer","pointer-events":"none"});
      world.appendChild(layer);
    }else if(world.lastChild!==layer&&world.lastChild?.id!=="measLabel"){
      world.appendChild(layer);
    }
    return layer;
  }

  function radius(token){
    const scale=/scale\(([\d.]+)/.exec(tokenTransform(token));
    return scale?22*Number(scale[1]):24;
  }

  function meters(units){
    const value=units/mppNow();
    return (value>=100?Math.round(value):decimalMeters(units))+"m";
  }

  function decimalMeters(units){
    return (Math.round(units/mppNow()*10)/10).toFixed(1);
  }

  function label(layer,x,y,text){
    const angle=state.orientation==="v"?(state.spFlip?-90:90):0;
    const width=text.length*labelSize*0.58+20,height=labelSize+8;
    const group=el("g",{transform:`translate(${x},${y}) rotate(${angle})`});
    group.appendChild(el("rect",{
      x:-width/2,y:-height/2,width,height,rx:height/2,
      fill:"rgba(18,22,30,.92)",stroke:"rgba(255,255,255,.35)","stroke-width":1.2
    }));
    const node=el("text",{
      x:0,y:0.5,"text-anchor":"middle","dominant-baseline":"central",fill:"#fff",
      "font-size":labelSize,"font-weight":"800","font-variant-numeric":"tabular-nums",
      "font-family":"Pretendard,-apple-system,'Apple SD Gothic Neo',sans-serif"
    });
    node.textContent=text;
    group.appendChild(node);
    layer.appendChild(group);
  }

  function connect(layer,a,b,showOverlap=false){
    const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
    if(length<1&&!showOverlap)return;
    const aRadius=radius(a),bRadius=radius(b),ux=length?dx/length:1,uy=length?dy/length:0;
    const roomForLine=length>aRadius+bRadius+6;
    if(roomForLine){
      layer.appendChild(el("line",{
        ...guideStroke,"stroke-linecap":"round",
        x1:a.x+ux*aRadius,y1:a.y+uy*aRadius,x2:b.x-ux*bRadius,y2:b.y-uy*bRadius
      }));
    }
    // 가까운 토큰의 숫자도 두 토큰을 가리지 않도록 선 옆에 둔다.
    const offset=Math.max(aRadius,bRadius)*(roomForLine||!showOverlap?0.35:1)+23;
    const side=ux>0?-1:1;
    label(layer,(a.x+b.x)/2-uy*side*offset,(a.y+b.y)/2+ux*side*offset,meters(length));
  }

  function bounds(points){
    const box={left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity};
    for(const {x,y} of points){
      box.left=Math.min(box.left,x);
      box.top=Math.min(box.top,y);
      box.right=Math.max(box.right,x);
      box.bottom=Math.max(box.bottom,y);
    }
    return box;
  }

  function equipmentGrid(layer,points){
    const {left,top,right,bottom}=bounds(points);
    const width=right-left,height=bottom-top;
    const vertical=state.orientation==="v";
    const [screenWidth,screenHeight]=vertical?[height,width]:[width,height];
    const text=Math.min(width,height)<1.5*mppNow()
      ?meters(Math.max(width,height))
      :`${decimalMeters(screenWidth)} × ${decimalMeters(screenHeight)}m`;
    if(width>2&&height>2){
      layer.appendChild(el("rect",{...guideStroke,x:left,y:top,width,height,fill:"none","stroke-linejoin":"round"}));
    }else{
      layer.appendChild(el("line",{...guideStroke,x1:left,y1:top,x2:right,y2:bottom,"stroke-linecap":"round"}));
    }
    const offset=Math.max(...points.map(radius))+22;
    if(vertical)label(layer,left-offset,(top+bottom)/2,text);
    else label(layer,(left+right)/2,top-offset,text);
  }

  window.psRenderMeasurements=function(){
    const measureTokens=anOn("distance");
    const tokens=selectedDistanceTokens();
    const points=measureTokens?tokens:tokens.filter(o=>typeOfItem(o)==="equip");
    if(!measureTokens||points.length<2)orderedTokens=[];
    if(points.length<2){
      document.getElementById("measureLayer")?.replaceChildren();
      return;
    }
    const layer=measureLayer();
    if(!layer)return;
    if(!measureTokens){
      layer.replaceChildren();
      if(points.length===2)connect(layer,points[0],points[1]);
      else equipmentGrid(layer,points);
      return;
    }
    // 선택 시 넓게 펼쳐진 축을 따라 연결한다. 끄는 동안에는 같은 짝을 유지한다.
    if(orderedTokens.length!==points.length||points.some(o=>!orderedTokens.includes(o))){
      const {left,top,right,bottom}=bounds(points);
      const axis=right-left>=bottom-top?"x":"y",other=axis==="x"?"y":"x";
      orderedTokens=points.sort((a,b)=>a[axis]-b[axis]||a[other]-b[other]);
    }
    const guides=el("g",{id:"tokenDistanceGuides"});
    for(let i=1;i<orderedTokens.length;i++)connect(guides,orderedTokens[i-1],orderedTokens[i],true);
    layer.replaceChildren(guides);
  };

  // 기존 기기 설정에서 켠 경우에만 끄는 장비와 가까운 장비 사이를 잰다.
  function equipmentDragEnabled(){
    try{return localStorage.getItem("cs_dist_drag_v1")==="1";}catch(_){return false;}
  }

  window.psMeasDrag=function(token){
    if(anOn("distance")){
      if(multiSel.includes(token))window.psRenderMeasurements();
      return;
    }
    if(!equipmentDragEnabled()||multiSel.length>=2||typeOfItem(token)!=="equip")return;
    const layer=measureLayer();
    if(!layer)return;
    equipmentDrag=true;
    layer.replaceChildren();
    let nearest=null,shortest=25*mppNow();
    for(const other of state.equipment){
      if(other===token||!other||!Number.isFinite(other.x))continue;
      const distance=Math.hypot(other.x-token.x,other.y-token.y);
      if(distance<shortest){nearest=other;shortest=distance;}
    }
    if(nearest)connect(layer,token,nearest);
  };

  window.psMeasDragEnd=function(){
    if(!equipmentDrag)return;
    equipmentDrag=false;
    renderMultiGuides();
  };
})();
