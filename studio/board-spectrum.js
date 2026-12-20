/* ===== 커스텀 스펙트럼 색상 피커 — 휠 + 바로 아래 색상코드 입력 (팀 색·그리기 색 공용) ===== */
(function(){
  function hsv2hex(h,s,v){function f(n){var k=(n+h/60)%6;var c=v-v*s*Math.max(0,Math.min(k,4-k,1));return Math.round(c*255);}var r=f(5),g=f(3),b=f(1);return "#"+[r,g,b].map(function(x){return x.toString(16).padStart(2,"0");}).join("");}
  function hex2hsv(hex){var n=parseInt(hex.slice(1),16);var r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255;var mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn,h=0;if(d){if(mx===r)h=60*(((g-b)/d)%6);else if(mx===g)h=60*((b-r)/d+2);else h=60*((r-g)/d+4);}if(h<0)h+=360;return {h:h,s:mx?d/mx:0,v:mx};}
  window.__psSpectrum=function(init,onPick){
    var hsv=(/^#[0-9a-fA-F]{6}$/.test(init||""))?hex2hsv(init):{h:220,s:.7,v:.55};
    var root=document.createElement("div");root.style.cssText="display:flex;flex-direction:column;gap:8px;width:212px;";
    var sv=document.createElement("div");sv.style.cssText="position:relative;width:100%;height:122px;border-radius:10px;cursor:crosshair;touch-action:none;border:1px solid rgba(0,0,0,.12);";
    var svDot=document.createElement("div");svDot.style.cssText="position:absolute;width:13px;height:13px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.45);transform:translate(-7px,-7px);pointer-events:none;";
    sv.appendChild(svDot);
    var hue=document.createElement("div");hue.style.cssText="position:relative;width:100%;height:14px;border-radius:7px;cursor:pointer;touch-action:none;background:linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00);";
    var hueDot=document.createElement("div");hueDot.style.cssText="position:absolute;top:-2px;width:7px;height:18px;border-radius:3px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.35);transform:translateX(-3px);pointer-events:none;";
    hue.appendChild(hueDot);
    var row=document.createElement("div");row.style.cssText="display:flex;align-items:center;gap:8px;";
    var swp=document.createElement("div");swp.style.cssText="width:28px;height:28px;border-radius:8px;border:1px solid rgba(0,0,0,.2);flex:0 0 auto;";
    var hx=document.createElement("input");hx.type="text";hx.maxLength=7;hx.placeholder="#RRGGBB";hx.spellcheck=false;hx.autocapitalize="off";
    hx.style.cssText="flex:1 1 auto;min-width:0;font-family:Pretendard,ui-monospace,Menlo,monospace;font-size:13px;font-weight:600;padding:7px 8px;border:1.5px solid var(--line,#d2d6dd);border-radius:8px;outline:none;background:var(--panel2,#F1F2F4);color:var(--txt,#14161A);box-sizing:border-box;";
    row.appendChild(swp);row.appendChild(hx);
    root.appendChild(sv);root.appendChild(hue);root.appendChild(row);
    function cur(){return hsv2hex(hsv.h,hsv.s,hsv.v);}
    function paint(fire){var hex=cur();
      sv.style.background="linear-gradient(to top,#000,rgba(0,0,0,0)),linear-gradient(to right,#fff,hsl("+Math.round(hsv.h)+",100%,50%))";
      svDot.style.left=(hsv.s*100)+"%";svDot.style.top=((1-hsv.v)*100)+"%";
      hueDot.style.left=(hsv.h/360*100)+"%";swp.style.background=hex;
      if(document.activeElement!==hx)hx.value=hex;
      if(fire&&onPick){try{onPick(hex);}catch(_){}}}
    function drag(el,fn){
      function mv(e){var r=el.getBoundingClientRect();fn(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height)));if(e.cancelable)e.preventDefault();}
      el.addEventListener("pointerdown",function(e){e.stopPropagation();try{el.setPointerCapture(e.pointerId);}catch(_){}mv(e);
        function pm(ev){mv(ev);}function pu(){el.removeEventListener("pointermove",pm);el.removeEventListener("pointerup",pu);el.removeEventListener("pointercancel",pu);}
        el.addEventListener("pointermove",pm);el.addEventListener("pointerup",pu);el.addEventListener("pointercancel",pu);});
      el.addEventListener("click",function(e){e.stopPropagation();});
    }
    drag(sv,function(x,y){hsv.s=x;hsv.v=1-y;paint(true);});
    drag(hue,function(x){hsv.h=Math.max(0,Math.min(359.9,x*360));paint(true);});
    hx.addEventListener("input",function(){var v=hx.value.trim();if(v&&v[0]!=="#")v="#"+v;if(/^#[0-9a-fA-F]{6}$/.test(v)){hsv=hex2hsv(v);paint(false);swp.style.background=v.toLowerCase();if(onPick){try{onPick(v.toLowerCase());}catch(_){}}}});
    hx.addEventListener("keydown",function(e){if(e.key==="Enter"){try{hx.blur();}catch(_){}}});
    hx.addEventListener("click",function(e){e.stopPropagation();});
    paint(false);hx.value=cur();
    return {el:root,set:function(hex){if(/^#[0-9a-fA-F]{6}$/.test(hex||"")){hsv=hex2hsv(hex);paint(false);try{hx.value=hex.toLowerCase();}catch(_){}}},focus:function(){try{hx.focus();hx.select();}catch(_){}}};
  };
})();
