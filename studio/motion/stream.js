/* One time base for the broadcast camera, player paths and movie frames.
   The original scene objects always belong to the board. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.PSMatchStream=api
})(typeof window==='undefined'?null:window,function(){
'use strict';

const duration=f=>Math.max(.3,+f.dur||1)/(f.moveSpeed>0?+f.moveSpeed:1);
const ease=u=>u<.5?2*u*u:1-2*(1-u)**2;
const cut=(frames,i)=>!!(frames[i]?.cut||frames[i-1]?.curves?.sceneCut);

// A RAF timestamp can predate the first stadium draw. Anchor the timeline
// after that work, and never jump over a pass if the tab was put to sleep.
function clock(start){
  let last,now=start;
  return function tick(frame,ready){
    last??=Math.max(frame,ready);
    now+=Math.min(50,Math.max(0,frame-last));
    last=Math.max(last,frame);
    return now
  }
}

// Round cumulative time once. Adjacent segments share one boundary rather
// than each adding a still at both ends. A page cut never joins two players.
function timeline(frames,fps,continuous,holdOf){
  const list=[];
  let seconds=0;
  function span(i,d,moving,flow){
    const first=list.length;
    seconds+=d;
    const end=Math.max(first+1,Math.round(seconds*fps));
    for(let k=first;k<end;k++){
      const t=(k-first)/(end-first);
      list.push({i,moving,u:moving?(flow?t:ease(t)):1,elapsed:(k-first)/fps})
    }
  }
  for(let i=0;i<frames.length;i++){
    // A scripted sceneCut still spends its duration showing the next shot,
    // just as renderInterp does. Only a new page omits that interval.
    const next=i+1<frames.length&&!frames[i+1].cut;
    const flow=Array.isArray(continuous)?continuous[i]:continuous;
    if(!flow||!next)span(i,holdOf(i),false,flow);
    if(next)span(i,duration(frames[i]),true,flow)
  }
  return list
}

// A monotone cubic through the coach's points. At reversals the velocity
// is zero on that axis only. Explicit bends keep the board's quadratic path.
function routes(frames,s,curve){
  const f=frames[s],next=frames[s+1];
  const before=s>0&&!cut(frames,s)?frames[s-1]:null;
  const after=frames[s+2]&&!cut(frames,s+2)?frames[s+2]:null;
  const paths=new Map(),d=duration(f);
  const find=(frame,id)=>frame?.snap.players.find(p=>p.id===id);
  const curved=(frame,id)=>frame?.curves?.[id]?.mx||frame?.curves?.[id]?.my;
  function slope(a,b){return a*b>0?2*a*b/(a+b):0}
  for(const p of f.snap.players){
    const id=p.id,q=find(next,id);
    if(!q)continue;
    if(curved(f,id)){
      paths.set(id,u=>curve(p.x,p.y,q.x,q.y,f.curves[id],u));
      continue
    }
    const a=find(before,id),b=find(after,id);
    function axis(k){
      const delta=q[k]-p[k],v=delta/d;
      const v0=a&&!curved(before,id)?slope((p[k]-a[k])/duration(before),v):v;
      const v1=b&&!curved(next,id)?slope(v,(b[k]-q[k])/duration(next)):v;
      return u=>p[k]+delta*u+u*(1-u)*((1-u)*(d*v0-delta)-u*(d*v1-delta))
    }
    const x=axis('x'),y=axis('y');
    paths.set(id,u=>({x:x(u),y:y(u)}))
  }
  return paths
}

// SVG overlays and nameplates are siblings of the WebGL canvas on screen.
// Composite them at the encoder resolution, without capturing any editor UI.
function compositor(doc,w,h){
  const output=doc.createElement('canvas');
  output.width=w;output.height=h;
  const ctx=output.getContext('2d',{alpha:false}),ns='http://www.w3.org/2000/svg';
  async function graphics(marks,pen,width,height){
    if(!pen.childElementCount&&!marks.querySelector('path,text,image'))return;
    const svg=doc.createElementNS(ns,'svg');
    svg.setAttribute('width',w);svg.setAttribute('height',h);
    svg.setAttribute('viewBox','0 0 '+width+' '+height);
    const sketch=doc.createElementNS(ns,'g');
    for(const child of marks.children)svg.appendChild(child.cloneNode(true));
    for(const child of pen.children)sketch.appendChild(child.cloneNode(true));
    sketch.setAttribute('fill','#ffde46');sketch.setAttribute('stroke','#44350a');
    sketch.setAttribute('stroke-width','1.3');sketch.setAttribute('stroke-linejoin','round');
    svg.appendChild(sketch);
    const defs=doc.createElementNS(ns,'defs'),used=new Set();
    for(const node of svg.querySelectorAll('[marker-end],[fill],[stroke],[filter]')){
      for(const key of ['marker-end','fill','stroke','filter']){
        const id=/^url\(#([^)]+)\)/.exec(node.getAttribute(key))?.[1];
        if(!id||used.has(id))continue;
        const source=doc.getElementById(id);
        if(source){defs.appendChild(source.cloneNode(true));used.add(id)}
      }
    }
    svg.prepend(defs);
    const xml=new XMLSerializer().serializeToString(svg);
    const img=new Image();
    await new Promise((ok,fail)=>{
      img.onload=ok;img.onerror=()=>fail(Error('3D overlay'));
      img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml)
    });
    ctx.drawImage(img,0,0,w,h)
  }
  function badge(row){
    if(row.label.hidden||!row.badge)return;
    const {x,y,hl,color}=row.badge;
    let text=row.label.textContent;
    ctx.save();ctx.translate(x,y);
    ctx.globalAlpha=Number(row.label.style.opacity||1);
    ctx.font='700 11px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    if(ctx.measureText(text).width>112){
      const chars=Array.from(text).slice(0,40);
      while(chars.length&&ctx.measureText(chars.join('')+'…').width>112)chars.pop();
      text=chars.join('')+'…'
    }
    const width=ctx.measureText(text).width+12;
    ctx.fillStyle=hl?'#ffdf62':'#0a1931df';
    ctx.beginPath();
    if(ctx.roundRect)ctx.roundRect(-width/2,0,width,19,6);
    else ctx.rect(-width/2,0,width,19);
    ctx.fill();ctx.clip();
    ctx.fillStyle=color;ctx.fillRect(-width/2,16,width,3);
    ctx.fillStyle=hl?'#192037':'white';ctx.fillText(text,0,9.3);
    ctx.restore()
  }
  return async function(source,marks,pen,actors,width,height){
    // WebGL clears the back buffer after a task. Copy before awaiting SVG decode.
    ctx.drawImage(source,0,0,w,h);
    await graphics(marks,pen,width,height);
    ctx.save();ctx.scale(w/width,h/height);
    for(const {row} of actors)badge(row);
    ctx.restore();
    return output
  }
}
return {clock,duration,timeline,routes,compositor}
});
