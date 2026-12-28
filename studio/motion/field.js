/* A single renderer per active board. Editing projects each rig at the native SVG
   hit target. Playback puts the same rigs in a metric world with a sideline camera. */
(function(win){
'use strict';
const PI=Math.PI,clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const engine=win.PSMotionEngine;
function transfer(p,r){
  p.hip.position.copy(r.hip.position);
  for(const key of ['body','hip','torso','head'])p[key].quaternion.copy(r[key].quaternion);
  for(let i=0;i<2;i++){
    for(const k of ['thigh','shin','foot'])p.legs[i][k].quaternion.copy(r.legs[i][k].quaternion);
    for(const k of ['upper','fore'])p.arms[i][k].quaternion.copy(r.arms[i][k].quaternion)
  }
  // The animation owns the route. Only transfer vertical travel (jumps and dives).
  p.body.position.set(0,r.body.position.y,0)
}
const match=win.PSMatchMotion;
function contact(pose){
  for(const [key,clip] of [['head','head'],['chest','chest'],['catch','basket'],['punch','punch']]){
    if(pose[key]!=null)return [clip,pose[key],pose.foot==='L']
  }
}
function joints(row,item,active,view,ball,m,dt,clock,api){
  const {actor,keeper,pivot}=row,saved=item.motion3d,clip=engine.byId(saved?.clip);
  const mv=active?.moves?.[item.id],u=active?.u;
  const look=ball&&win.PSBroadcast.screenVec(ball.x-item.x,ball.y-item.y,view);
  const range=look?Math.hypot(look.x,look.y)/m:Infinity;
  const velocity=mv&&win.PSBroadcast.screenVec(mv.vx,mv.vy,view);
  const dir=velocity&&Math.hypot(velocity.x,velocity.y)>.001?Math.atan2(velocity.x,velocity.y):null;
  // Don't spin through 180 degrees when the ball rolls under the player's feet.
  const bearing=range>.72&&look?Math.atan2(look.x,look.y):dir??row.bearing??0;
  row.bearing=bearing;
  const pose=win.PSBroadcast.pose(mv,view,90-bearing*180/PI);
  const auto=contact(pose);
  if(clip||auto){
    const action=clip||engine.byId(auto[0]),t=api.preview();
    const progress=clip?(u??(t==null?action.peak/action.duration:clamp(t/api.duration(clip,saved),0,1))):
      clamp((action.peak+(auto[1]-.76)*.93)/action.duration,0,1);
    const rig=api.sample(action,clip?saved:{mirror:Number(auto[2])},api.size(item),progress).p;
    transfer(actor,rig);
    row.yaw=(90-pose.yaw)*PI/180;
    pivot.rotation.y=row.yaw-(rig.i===3?0:PI)
  }else{
    const track=active?.plan.paths.get(item.id);
    const team=active?.plan.pass?.kp.team;
    const event=match.action(mv,pose,active?.after||0);
    pivot.rotation.y=match.place(row,{
      mv,track,u,clock,dt,bearing,range,dir:dir??bearing,event,after:active?.after,
      opponent:team!=null&&team!==item.team
    })
  }
}
function center(points){
  if(!points.length)return {x:0,z:0};
  const s=points.reduce((a,p)=>({x:a.x+p.x,z:a.z+p.z}),{x:0,z:0});
  return {x:s.x/points.length,z:s.z/points.length}
}
// Frame a play from a sideline tripod. Pan ahead of a pass, close in near goal,
// and fit a small-sided drill to its own dimensions rather than a 105 m field.
function track(camera,previous,dt,mode,players,ball,next,aspect,zoom,spec){
  const close=mode==='close',wide=mode==='wide',focus=ball||center(players);
  const scale=clamp((spec.blank?spec.m:spec.len)/105,.28,1);
  const pitchWidth=spec.blank?spec.m*68/105:spec.wid;
  const dx=next?next.x-focus.x:0,dz=next?next.z-focus.z:0;
  const finish=clamp((Math.abs(focus.x)/scale-20)/23,0,1);
  const near=players.filter(p=>Math.hypot(p.x-focus.x,p.z-focus.z)<16);
  const group=near.length?center(near):focus;
  const small=players.length<11||spec.blank;
  const lead=close?.12:.27;
  let x=focus.x+clamp(dx*lead,-6*scale,6*scale)+(group.x-focus.x)*(close?.06:.14);
  let z=focus.z+clamp(dz*lead,-4*scale,4*scale);
  const eye=close?8.6:wide?33:17.15;
  const eyeY=eye*Math.sqrt(scale);
  const eyeZ=pitchWidth/2+(close?17.2:wide?35:27.2)*Math.sqrt(scale);
  let field=close?14.2-4.3*finish:small?26-4*finish:37.5-13*finish;
  if(!small&&!close)z=z*.63-2.6*scale;
  if(wide){
    const far=players.reduce((v,p)=>Math.max(v,Math.abs(p.x-focus.x)),0);
    x=focus.x*.78;z=focus.z*.39;
    field=small?Math.min(46,32+far*.4):42
  }
  const y=(close?.91:.32)+Math.max(0,(focus.y||0)-1)*clamp(.38+(zoom-1)*.21,.38,.96);
  // Constrain the tracking error in ground metres even at 4x zoom.
  const eyeX=clamp(focus.x*(close?.37:wide?.08:.22),-22,22);
  const dist=Math.hypot(eyeY-y,eyeZ-focus.z,eyeX-focus.x);
  const reference=close?46:wide?76:64;
  const factor=clamp(reference*Math.sqrt(scale)/dist,.72,1.17);
  const fov=clamp(field*factor*(spec.blank?.91:1),8,52);
  const a=previous||{x,z,y,eyeX,fov};
  const pan=1-Math.exp(-dt*6.2),lens=1-Math.exp(-dt*3.6);
  a.x+=pan*(x-a.x);a.z+=pan*(z-a.z);a.eyeX+=pan*(eyeX-a.eyeX);
  a.y+=pan*(y-a.y);a.fov+=lens*(fov-a.fov);
  const safe=dist*Math.tan(a.fov*PI/360)/Math.max(1,zoom);
  a.x=clamp(a.x,focus.x-safe*.54,focus.x+safe*.54);
  a.z=clamp(a.z,focus.z-safe*.59,focus.z+safe*.59);
  const fy=focus.y||.11;
  a.y=clamp(a.y,fy-safe*.31,fy+safe*.31);
  camera.aspect=aspect;camera.zoom=zoom;
  camera.position.set(a.eyeX,eyeY,eyeZ);
  // A portrait phone needs more vertical field of view than a 16:9 screen.
  camera.fov=Math.min(99,2*Math.atan(Math.tan(a.fov*PI/360)*Math.max(1,1.55/aspect))*180/PI);
  camera.lookAt(a.x,a.y,a.z);
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
  return a
}
// Presentation tools live only for this view. They never write to a scene or roster.
function tools(T,stage,layer,camera,api,signal){
  const doc=stage.ownerDocument,dock=api.camera.parentNode;
  const panel=doc.createElement('div');
  panel.id='motionControls';
  panel.innerHTML='<div class="fieldZoom"><button type="button" aria-label="화면 축소">−</button><button type="button" title="배율과 화면 위치 초기화" aria-label="배율과 화면 위치 초기화">1×</button><button type="button" aria-label="화면 확대">+</button></div>'+
    '<select id="fieldLabels" aria-label="선수 표시" title="선수 표시"><option value="auto">선수 표시</option><option value="num">등번호</option><option value="name">이름·번호</option><option value="pos">포지션</option><option value="focus">강조만</option><option value="off">숨김</option></select>'+
    '<button type="button" id="fieldFx" aria-pressed="true" title="보드 효과 표시">효과</button>'+
    '<button type="button" id="fieldArrow" aria-pressed="false" title="끌어서 설명 화살표 그리기"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20 20 4M8 4h12v12"/></svg>설명</button>'+
    '<button type="button" id="fieldClear" title="임시 강조와 화살표 지우기" hidden>지우기</button>';
  api.camera.after(panel);
  const [minus,reset,plus,fx,arrow,clear]=panel.querySelectorAll('button');
  const labels=panel.querySelector('select');
  const toggle=doc.createElement('button');
  toggle.id='fieldView';toggle.type='button';toggle.textContent='경기장 보기';
  toggle.setAttribute('aria-pressed','false');panel.after(toggle);
  const pinned=new Set(),pointers=new Map(),lines=[];
  let zoom=1,drag=null,pinch=0,panX=0,panY=0,active=false,ink=null;
  const view={labels,pinned,lines,hits:[],effects:true,inspect:false,get zoom(){return zoom}};
  toggle.onclick=()=>{
    view.inspect=!view.inspect;
    toggle.textContent=view.inspect?'편집으로':'경기장 보기';
    toggle.setAttribute('aria-pressed',String(view.inspect))
  };
  const listen=(o,k,fn)=>o.addEventListener(k,fn,{signal,passive:false});
  listen(win,'keydown',e=>{if(e.key==='Escape'&&view.inspect)toggle.click()});
  function change(value){
    zoom=clamp(value,.5,4);
    if(Math.abs(zoom-1)<.002)zoom=1;
    reset.textContent=Number(zoom.toFixed(2))+'×';
    minus.disabled=zoom<=.5;plus.disabled=zoom>=4;
    if(zoom<=1)panX=panY=0;
    stage.style.setProperty('--field-zoom',String(zoom))
  }
  minus.onclick=()=>change(zoom/1.25);
  plus.onclick=()=>change(zoom*1.25);
  reset.onclick=()=>change(1);
  fx.onclick=()=>{view.effects=!view.effects;fx.setAttribute('aria-pressed',String(view.effects))};
  arrow.onclick=()=>{layer.classList.toggle('field-pen');arrow.setAttribute('aria-pressed',String(layer.classList.contains('field-pen')))};
  clear.onclick=()=>{pinned.clear();lines.length=0;ink=null};
  listen(stage,'wheel',e=>{
    if(!e.target.closest('#board,#tiltSurface,#psFieldPeople,#motionControls')||api.paused())return;
    if(!active&&!e.ctrlKey&&sel&&(sel.type==='equip'||sel.ref?.vis||sel.ref?.shaper))return;
    const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1);
    e.preventDefault();e.stopPropagation();
    change(zoom*Math.exp(-clamp(dy*(e.ctrlKey?.009:.0024),-.45,.45)))
  });
  function coord(e){
    const r=layer.getBoundingClientRect();
    return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height}
  }
  function distance(){
    const [a,b]=pointers.values();
    return Math.hypot((a.x-b.x)*layer.clientWidth,(a.y-b.y)*layer.clientHeight)
  }
  const ray=new T.Raycaster(),grass=new T.Plane(new T.Vector3(0,1,0),0);
  function ground(p){
    ray.setFromCamera({x:p.x*2-1,y:1-2*p.y},camera);
    const v=ray.ray.intersectPlane(grass,new T.Vector3());
    return v&&Math.abs(v.x)<150&&Math.abs(v.z)<100?v:null
  }
  listen(layer,'pointerdown',e=>{
    if(!active||e.button!==0)return;
    e.preventDefault();e.stopPropagation();
    const p=coord(e);pointers.set(e.pointerId,p);
    if(layer.hasPointerCapture(e.pointerId)===false&&e.isTrusted)layer.setPointerCapture(e.pointerId);
    if(pointers.size>1){pinch=distance();drag=ink=null;return}
    drag={...p,panX,panY};
    if(layer.classList.contains('field-pen')){
      const start=ground(p);
      if(start)ink={start,end:start}
    }
  });
  listen(layer,'pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    const p=coord(e);pointers.set(e.pointerId,p);
    if(pointers.size>=2){
      const d=distance();if(pinch>4&&d>4)change(zoom*d/pinch);pinch=d;return
    }
    if(!drag)return;
    if(ink){ink.end=ground(p)||ink.end;return}
    const dx=p.x-drag.x,dy=p.y-drag.y;
    if(Math.hypot(dx*layer.clientWidth,dy*layer.clientHeight)>5)drag.moved=true;
    if(drag.moved){
      panX=clamp(drag.panX+dx,-1.25,1.25);
      panY=clamp(drag.panY+dy,-.85,.85)
    }
  });
  function end(e){
    if(!pointers.delete(e.pointerId))return;
    if(e.type==='pointerup'&&drag&&active){
      if(ink){
        ink.end=ground(coord(e))||ink.end;
        if(ink.start.distanceTo(ink.end)>.25){lines.push(ink);if(lines.length>48)lines.shift()}
      }else if(!drag.moved){
        const p=coord(e),x=p.x*layer.clientWidth,y=p.y*layer.clientHeight;
        let hit,best=Infinity;
        for(const h of view.hits){
          const d=Math.hypot(x-h.x,clamp(y-h.top,0,h.bottom-h.top)+h.top-y);
          if(d<h.radius&&d<best){best=d;hit=h}
        }
        if(hit){if(pinned.has(hit.id))pinned.delete(hit.id);else pinned.add(hit.id)}
      }
    }
    pinch=0;drag=ink=null
  }
  for(const k of ['pointerup','pointercancel','lostpointercapture'])listen(layer,k,end);
  view.update=(on,playing)=>{
    if(view.inspect&&!state.players.length)toggle.onclick();
    toggle.disabled=!state.players.length;
    if(active&&!on){pointers.clear();drag=ink=null;panX=panY=0}
    if(!playing&&!on&&(pinned.size||lines.length))clear.onclick();
    if(playing&&view.inspect)toggle.onclick();
    toggle.hidden=playing;
    if(!on&&layer.classList.contains('field-pen'))arrow.onclick();
    active=on;
    view.hits.length=0;
    panel.classList.toggle('is-live',on);
    dock.classList.toggle('field-tv',on);
    clear.hidden=!(pinned.size||lines.length);
    stage.classList.toggle('field-zoomed',!on&&zoom!==1)
  };
  view.pan=(w,h)=>{
    if(panX||panY)camera.setViewOffset(w,h,-panX*w,-panY*h,w,h);
    else if(camera.view?.enabled)camera.clearViewOffset()
  };
  view.arrows=()=>ink?lines.concat(ink):lines;
  signal.addEventListener('abort',()=>{
    panel.remove();toggle.remove();dock.classList.remove('field-tv');stage.classList.remove('field-zoomed');
    stage.style.removeProperty('--field-zoom')
  });
  return view
}
win.PSFieldRenderer=function(T,stage,api){
  const doc=stage.ownerDocument,layer=doc.createElement('div'),canvas=doc.createElement('canvas');
  layer.id='psFieldPeople';layer.ariaHidden='true';layer.appendChild(canvas);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(2,Math.max(1.35,win.devicePixelRatio)));
  const models=win.PSFootballModels(T,renderer,true),scene=new T.Scene();
  const ortho=new T.OrthographicCamera(0,1,1,0,.1,8000),camera=new T.PerspectiveCamera(33,1,.15,350);
  ortho.position.z=4000;
  const sun=new T.DirectionalLight(0xfff4ea,1.84),rim=new T.DirectionalLight(0xe7f4ff,1.19);
  sun.position.set(3,41,23);rim.position.set(-10,19,-24);
  scene.add(new T.HemisphereLight(0xeff6ff,0xd5c7a9,2.04),sun,rim);
  const haze=new T.FogExp2(0xadb0c2,.0021),boot=new T.Vector3();
  const stadium=models.group(scene),squad=new Map(),balls=new Map(),gear=new Map();
  scene.add(sun.target);
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-23,right:23,top:23,bottom:-23,near:.5,far:95});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00035;sun.shadow.normalBias=.012;
  const marks=doc.createElementNS('http://www.w3.org/2000/svg','svg');
  marks.classList.add('field-graphics');layer.appendChild(marks);
  const reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
  let sequence=null,plan=null,width=0,height=0,follow=null,last=0,raf=0,stopped=false,built=null,ballMap=null;
  let lastMode='',lastPreview=null,dragging=false;
  const inputs=new AbortController();
  const controls=tools(T,stage,layer,camera,api,inputs.signal);
  let movie=null,renderedSegment=null;
  const pen=doc.createElementNS(marks.namespaceURI,'svg');
  pen.classList.add('field-sketch');layer.appendChild(pen);
  const ringGeo=new T.RingGeometry(.68,.79,48);
  stage.addEventListener('pointerdown',()=>{dragging=true},{capture:true,signal:inputs.signal});
  for(const name of ['pointerup','pointercancel','blur'])win.addEventListener(name,()=>{dragging=false},{capture:true,signal:inputs.signal});
  function drop(row){
    models.dispose(row.actor.body);row.root.removeFromParent();row.label.remove();
    row.ring.material.dispose();
    for(const o of [row.shadow,...row.feet]){o.geometry.dispose();o.material.dispose()}
  }
  function player(item,id){
    const keeper=api.gk(item),slot=keeper?3:item.team==='red'?2:1;
    const cfg=api.getLook(item,slot),kit=win.__kitOf?.(item);
    if(!item.motion3d){
      const seed=Math.abs(parseInt(item.num,10)||0);
      cfg.boot=[1,2,0,2,4,3][seed%6];cfg.hair=[0,1,1,2][seed%4];
      cfg.skin=1
    }
    cfg.sock=kit?.socks;cfg.shorts=kit?.shorts;
    const number=String(item.num??'').slice(0,3);
    const key=JSON.stringify([cfg,slot,number]);
    let row=squad.get(id);
    if(row&&row.key===key)return row;
    if(row)drop(row);
    const actor=models.create(slot,cfg,number),root=models.group(scene),pivot=models.group(root);
    const label=doc.createElement('span'),shadow=models.shadow(root,1.85,.97);
    const feet=actor.legs.map(()=>models.shadow(root,.65,.4));
    shadow.position.set(-.12,.013,-.17);shadow.material.opacity=.54;
    label.className='ps-field-number';
    pivot.add(actor.body);layer.appendChild(label);
    const ring=new T.Mesh(ringGeo,new T.MeshBasicMaterial());
    ring.rotation.x=-PI/2;ring.position.y=.025;root.add(ring);
    row={key,actor,keeper,root,pivot,label,cfg,shadow,feet,ring,offset:match.seed(id)};
    squad.set(id,row);return row
  }
  function position(item,pitch,m){
    return {x:(item.x-pitch.CX)/m,z:(item.y-pitch.CY)/m}
  }
  function football(item,point){
    const id=item.id??'ball';
    if(!balls.has(id)){
      ballMap??=models.ballTexture();
      const obj=models.mesh(scene,new T.SphereGeometry(.11,24,16),models.mat('#fff',{map:ballMap}));
      balls.set(id,{obj,shadow:models.shadow(scene,.54,.38)})
    }
    const b=balls.get(id),pos=b.obj.position;
    const air=sequence?.air;
    const lift=id==='ball'&&air?Math.sin(PI*air.t)*air.level*1.45:Math.max(0,(__ballAirS[id]||1)-1)*2.7;
    point.y=.11+lift;
    if(b.visible){
      b.obj.rotation.z-=(point.x-pos.x)/.11;
      b.obj.rotation.x+=(point.z-pos.z)/.11
    }
    pos.set(point.x,point.y,point.z);
    b.shadow.position.set(point.x,.009,point.z);
    b.shadow.material.opacity=.9/(1+point.y);
    b.obj.visible=b.shadow.visible=b.visible=true
  }
  function removeBall(b,id){
    for(const o of [b.obj,b.shadow]){o.removeFromParent();o.geometry.dispose();o.material.dispose()}
    balls.delete(id)
  }
  // Reuse the board's equipment vertices in 3D. Only the opaque geometry is batched.
  function equipment(pitch,m){
    const active=new Set(),depth=win.PSBoardDepth;
    for(const item of state.equipment){
      const type=item.team;
      if(!depth.equipmentTypes.includes(type))continue;
      const col=/^#[0-9a-f]{6}$/i.test(item.color)?item.color:EQUIP_COL_DEF[type]||'#ffffff';
      const key=type+col;
      let row=gear.get(item.id);
      if(!row||row.key!==key){
        if(row)models.dispose(row.root);
        const root=models.group(scene);
        for(const part of depth.equipmentParts({team:type,color:col})){
          const pts=part.vs.map(([x,y,z])=>new T.Vector3(x,z,y));
          const color=new T.Color(part.color==='currentColor'?col:part.color);
          const mat=models.mat(color.multiplyScalar(1+part.shade),{side:T.DoubleSide});
          if(part.width){
            const [a,b]=pts,r=part.width/2;
            const rod=models.mesh(root,new T.CylinderGeometry(r,r,a.distanceTo(b),6),mat);
            rod.position.lerpVectors(a,b,.5);
            rod.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize())
          }else{
            const geo=new T.BufferGeometry().setFromPoints(pts);
            geo.setIndex(pts.length===3?[0,1,2]:[0,1,2,0,2,3]);geo.computeVertexNormals();
            models.mesh(root,geo,mat)
          }
        }
        models.batch(root);
        row={key,root};gear.set(item.id,row)
      }
      active.add(item.id);
      const pt=position(item,pitch,m);
      const k=({cone:.012,marker:.009,dome:.012,pole:.04,dummy:.045,flag:.04,tire:.021,ladder:.065,hurdle:.025,minihurdle:.021})[type]||(/mini/.test(type)?.048:.084);
      row.root.scale.setScalar((item.scale||1)*k);
      if(/^goal/.test(type))row.root.scale.x*=1.88;
      row.root.position.set(pt.x,.012,pt.z);
      row.root.rotation.y=-(item.rot||0)*PI/180
    }
    for(const [id,row] of gear)if(!active.has(id)){models.dispose(row.root);gear.delete(id)}
  }
  // Project turf geometry directly. Some touch browsers flatten CSS 3D transforms
  // on SVG <use>, leaving the drawing behind when the camera zooms.
  const paths=new Map();
  function geometry(node){
    const tag=node.localName;
    if(tag==='rect'){
      const x=+node.getAttribute('x'),y=+node.getAttribute('y');
      const w=+node.getAttribute('width'),h=+node.getAttribute('height');
      return [[x,y],[x+w,y],[x+w,y+h],[x,y+h],null]
    }
    if(tag==='line')return [1,2].map(i=>[+node.getAttribute('x'+i),+node.getAttribute('y'+i)]);
    const d=node.getAttribute('d');
    if(d&&paths.has(d))return paths.get(d);
    const points=[];
    if(d&&!/[^MLZ0-9e.,+\s-]/.test(d)){
      let x;
      for(const s of d.match(/M|Z|[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?/g)||[]){
        if(s==='M'||s==='Z'){points.push(s==='M'?false:null);x=undefined}
        else if(x===undefined)x=+s;
        else{points.push([x,+s]);x=undefined}
      }
    }else{
      const len=node.getTotalLength(),n=clamp(Math.ceil(len/4),24,180);
      for(let i=0;i<=n;i++){
        const p=node.getPointAtLength(i*len/n);
        points.push([p.x,p.y])
      }
      if(tag==='polygon'||tag==='ellipse'||tag==='circle'||/[zZ]\s*$/.test(d||''))points.push(null)
    }
    if(d){
      if(paths.size>=128)paths.delete(paths.keys().next().value);
      paths.set(d,points)
    }
    return points
  }
  function overlay(pitch,m){
    const ids=controls.effects?['analysisLayer','visionLayer','drawLayer','trailLayer','measureLayer','textFrontLayer']:[];
    const out=doc.createDocumentFragment(),ns=marks.namespaceURI;
    const v=new T.Vector3();
    function pixel(t,x,y){
      v.set((x*t.a+y*t.c+t.e-pitch.CX)/m,.018,(x*t.b+y*t.d+t.f-pitch.CY)/m).project(camera);
      return [(v.x+1)*width*.5,(1-v.y)*height*.5]
    }
    function paint(node,t){
      if(!node||node.style.display==='none'||node.getAttribute('opacity')==='0')return;
      const tf=node.transform?.baseVal;
      for(let i=0;i<tf?.numberOfItems;i++)t=t.multiply(tf.getItem(i).matrix);
      if(node.localName==='g'){
        const group=node.cloneNode(false);group.removeAttribute('transform');group.removeAttribute('id');
        for(const child of node.children){
          const item=paint(child,t);if(item)group.appendChild(item)
        }
        return group
      }
      if(node.localName==='text'||node.localName==='image'){
        const copy=node.cloneNode(true),box=node.getBBox();
        const x=box.x+box.width/2,y=box.y+box.height/2,[px,py]=pixel(t,x,y);
        const k=clamp(Math.abs(pixel(t,x+1,y)[0]-px),.8,2.4);
        copy.removeAttribute('id');
        copy.setAttribute('transform','translate('+px+' '+py+') scale('+k+') translate('+(-x)+' '+(-y)+')');
        return copy
      }
      if(typeof node.getPointAtLength!=='function')return;
      const path=doc.createElementNS(ns,'path');
      for(const attr of ['fill','fill-opacity','fill-rule','opacity','stroke','stroke-width','stroke-opacity','stroke-dasharray','stroke-linecap','stroke-linejoin','marker-end']){
        if(node.hasAttribute(attr))path.setAttribute(attr,node.getAttribute(attr))
      }
      let d='',op='M';
      for(const a of geometry(node)){
        if(!a){if(a===null)d+='Z';op='M';continue}
        const [x,y]=pixel(t,a[0],a[1]);
        d+=op+x.toFixed(1)+' '+y.toFixed(1);op='L'
      }
      const fill=path.getAttribute('fill');
      if(fill?.startsWith('url(#psVis')){
        const gradient=doc.getElementById(fill.slice(5,-1)),stop=gradient?.querySelector('stop');
        path.setAttribute('fill',stop?.getAttribute('stop-color')||'#b6e3ff');
        path.setAttribute('fill-opacity','.21')
      }
      path.setAttribute('d',d);return path
    }
    for(const id of ids){
      const source=doc.getElementById(id);if(!source?.childElementCount)continue;
      const group=paint(source,new DOMMatrix());
      if(group){group.dataset.source=id;out.appendChild(group)}
    }
    if(state.equipment.some(e=>e.team==='img')){
      for(const g of tokenLayer.querySelectorAll('.token:not([data-athlete])')){
        if(!state.equipment.some(e=>e.team==='img'&&String(e.id)===g.dataset.id))continue;
        const item=paint(g,new DOMMatrix());if(item)out.appendChild(item)
      }
    }
    marks.replaceChildren(out)
  }
  // Billboards stay horizontal while field graphics and temporary arrows follow the turf.
  function project(v){
    const p=v.clone().project(camera);
    return {x:(p.x+1)*width/2,y:(1-p.y)*height/2,z:p.z}
  }
  function annotations(rows){
    const lines=controls.arrows();
    while(pen.childElementCount>lines.length)pen.lastChild.remove();
    lines.forEach(({start,end},i)=>{
      const a=project(start),b=project(end),path=pen.children[i]||pen.appendChild(doc.createElementNS(pen.namespaceURI,'path'));
      const len=Math.hypot(b.x-a.x,b.y-a.y);
      path.style.display=len<6||a.z>1||b.z>1?'none':'';
      const tip=Math.min(15,len*.36),w=tip*.52;
      path.setAttribute('transform','translate('+a.x+' '+a.y+') rotate('+Math.atan2(b.y-a.y,b.x-a.x)*180/PI+')');
      path.setAttribute('d','M0 -2 H'+(len-tip)+' V'+(-w)+' L'+len+' 0 L'+(len-tip)+' '+w+' V2 H0Z')
    });
    const occupied=[],choice=controls.labels.value;
    for(const {row,item,g,id} of rows){
      const {label,root,ring,cfg}=row;
      const foot=project(root.position),head=project(new T.Vector3(root.position.x,(cfg.height||178)/100,root.position.z));
      const onScreen=foot.z<1&&foot.x>=0&&foot.x<=width&&foot.y>=0&&head.y<=height;
      const user=controls.pinned.has(id),hl=user||controls.effects&&g.classList.contains('tok-hl');
      const role=controls.effects&&ROLE_RING[item.ring];
      ring.visible=!!(hl||role);
      if(ring.visible)ring.material.color.set(role?.c||'#ffdc55');
      if(!onScreen){label.hidden=true;continue}
      const body=Math.max(0,foot.y-head.y);
      controls.hits.push({id,x:foot.x,top:head.y-4,bottom:foot.y,radius:Math.max(15,body*.24)});
      const name=choice==='name'?item.name:choice==='pos'?item.pos:choice==='num'?'':g.querySelector('.ps-chip-name')?.textContent;
      const text=[item.num,name].filter(v=>v!=null&&v!=='').join(' ')||item.pos||(row.keeper?'GK':'');
      label.hidden=!text||choice==='off'||(choice==='focus'&&!hl&&!role);
      if(label.hidden)continue;
      if(label.textContent!==text)label.textContent=text;
      label.dataset.pid=id;
      label.classList.toggle('marked',!!hl);
      label.style.setProperty('--kit',role?.c||cfg.color||'#203152');
      label.style.opacity=controls.effects?g.style.opacity||'1':'1';
      const r=Math.min(62,9+Array.from(text).reduce((w,c)=>w+(c.charCodeAt(0)>255?5.7:3.5),0));
      const x=clamp(head.x,r,width-r);
      let y=Math.max(3,head.y-26);
      for(let i=0;i<4&&occupied.some(q=>Math.abs(q.x-x)<q.r+r+2&&Math.abs(q.y-y)<20);i++)y=y>22?y-21:foot.y+4;
      if(movie)row.badge={x,y,hl,color:role?.c||cfg.color||'#203152'};
      occupied.push({x,y,r});label.style.transform='translate('+x+'px,'+y+'px) translateX(-50%)';
      controls.hits.push({id,x,top:y,bottom:y+18,radius:r})
    }
  }
  function draw(now,record=false){
    if(!record){
      raf=requestAnimationFrame(tick);
      if(doc.hidden||!stage.clientWidth||api.paused()||win.__animExport||movie)return;
    }
    const tv=record||animPlaying||(controls.inspect&&state.players.length>0);
    const mode=record?movie.mode:tv?api.camera.value:'edit';
    const preview=api.preview();
    if(!animPlaying&&!tv&&!dragging&&preview==null&&lastPreview==null&&mode===lastMode&&now-last<90)return;
    const dt=record?1/movie.fps:clamp((now-last)/1000,.001,.05);
    last=now;lastPreview=preview;
    if(mode!==lastMode){follow=null;lastMode=mode}
    if(!record)controls.update(tv,animPlaying);
    else controls.hits.length=0;
    const viewport=tv?null:layer.getBoundingClientRect();
    if(!tv&&(!viewport.width||!viewport.height))return;
    if(!record&&(width!==layer.clientWidth||height!==layer.clientHeight)){
      width=layer.clientWidth;height=layer.clientHeight;renderer.setSize(width,height,false);
      ortho.right=width;ortho.top=height;ortho.updateProjectionMatrix()
    }
    const pitch=PR(),m=mppNow(),nodes=new Map(),points=[],moving=[],seen=new Set(),actors=[];
    for(const g of tokenLayer.querySelectorAll('[data-athlete]')){
      const foot=g.querySelector('.ps-foot');
      if(foot&&g.style.display!=='none')nodes.set(g.dataset.id,{g,rect:tv?null:foot.getBoundingClientRect()})
    }
    const allBalls=[state.ball,...state.equipment.filter(e=>e.team==='ball')].filter(Boolean);
    const lead=allBalls[0],focus=lead?position(lead,pitch,m):null;
    const view=tv?{}:win._bcView();
    if(!animPlaying&&!record)plan=sequence=renderedSegment=null;
    const active=sequence&&sequence.players===state.players?sequence:null;
    const held=!record&&win.__psAnimPause?.held();
    const time=reduced.matches?null:now/1000;
    if(active&&active.u===1&&!held)active.after=record?movie.after:active.after+dt;
    for(const item of state.players){
      const id=String(item.id),node=nodes.get(id);
      if(!node)continue;
      const {g,rect}=node,pt=position(item,pitch,m);
      if(!Number.isFinite(pt.x+pt.z)||(!tv&&!rect.width))continue;
      const row=player(item,id),{root,label}=row;
      seen.add(id);points.push(pt);
      if(active?.moves?.[id]?.total)moving.push(pt);
      if(tv){
        root.position.set(pt.x,0,pt.z);root.scale.setScalar(1);root.rotation.x=0;
        actors.push({row,item,g,id})
      }else{
        row.ring.visible=false;label.classList.remove('marked');
        const x=(rect.left+rect.width/2-viewport.left)*width/viewport.width;
        const y=(rect.top+rect.height/2-viewport.top)*height/viewport.height;
        const unit=rect.width*width/viewport.width;
        root.position.set(x,height-y,y*1.7);root.scale.setScalar(unit);
        root.rotation.x=.32;
        const name=g.querySelector('.ps-chip-name')?.textContent||'';
        const text=[item.num,name].filter(v=>v!=null&&v!=='').join(' ');
        if(label.textContent!==text)label.textContent=text;
        label.hidden=!text;label.style.transform='translate('+x+'px,'+(y+2)+'px) translateX(-50%)';
        label.style.opacity=g.style.opacity||'1';
        label.style.setProperty('--kit',row.cfg.color||'#203152')
      }
      if(!held||row.yaw==null)joints(row,item,active,view,lead,m,dt,time,api);
      row.shadow.rotation.z=-row.pivot.rotation.y+.5;
      row.feet.forEach((shade,i)=>{
        shade.visible=tv;
        if(!tv)return;
        row.actor.legs[i].foot.getWorldPosition(boot);
        shade.position.set(boot.x-pt.x,.014,boot.z-pt.z);
        shade.material.opacity=clamp(.76-boot.y*1.45,0,1)
      });
      const blink=tv&&!controls.effects?1:+g.style.opacity;
      root.visible=!blink||blink>.32;
      g.toggleAttribute('data-rendered',true)
    }
    for(const [id,row] of squad)if(!seen.has(id)){drop(row);squad.delete(id)}
    stadium.visible=tv;
    const visibleBalls=new Set();
    if(tv){
      if(!built)built=win.PSMatchVenue(T,models,stadium,doc);
      const opt=win.__tilt3d||{};
      const message=String(opt.ad||'').trim()||(opt.brand?win.__tiltTeamName?.():'')||'';
      built.update(pitchSpec(),win.__tiltDecoNow(),message,opt.brand?state.teamColors?.blue:null);
      equipment(pitch,m);
      for(const item of allBalls){
        football(item,item===lead?focus:position(item,pitch,m));visibleBalls.add(item.id??'ball')
      }
      const next=active?.target&&position(active.target,pitch,m);
      const action=moving.length?center(moving):null;
      const followRun=action&&(!focus||(!active?.pass&&Math.hypot(action.x-focus.x,action.z-focus.z)>15));
      follow=track(camera,follow,held&&follow?0:dt,mode,points,followRun?action:focus,followRun?null:next,width/height,controls.zoom,pitchSpec());
      controls.pan(width,height);
      annotations(actors);
      overlay(pitch,m)
    }
    for(const [id,b] of balls)if(!visibleBalls.has(id))removeBall(b,id);
    const broadcast=tv;
    scene.fog=broadcast?haze:null;
    sun.castShadow=renderer.shadowMap.enabled=broadcast&&mode==='close';
    if(broadcast){
      sun.target.position.set(follow.x,0,follow.z);sun.position.set(follow.x+3,41,follow.z+23)
    }
    for(const row of gear.values())row.root.visible=broadcast;
    if(!broadcast){stadium.visible=false;marks.replaceChildren();pen.replaceChildren()}
    renderer.setClearColor(0x151823,broadcast?1:0);
    renderer.render(scene,broadcast?camera:ortho);
    if(record)return movie.copy(canvas,marks,pen,actors,width,height);
    layer.dataset.view=broadcast?mode:'wide';
    layer.toggleAttribute('data-live',broadcast);
    layer.dataset.count=String(points.length);
    stage.classList.toggle('ps-field-ready',points.length>0)
  }
  function tick(now){if(!stopped)try{draw(now)}catch(e){api.fallback(e)}}
  function reset(){
    sequence=plan=renderedSegment=follow=null;
    for(const row of squad.values())row.bearing=row.yaw=null;
    for(const b of balls.values()){b.visible=false;b.obj.rotation.set(0,0,0)}
  }
  function endMovie(){
    if(!movie)return;
    const {ratio}=movie;
    movie=null;reset();width=height=last=0;lastMode='';
    if(!stopped){
      renderer.setPixelRatio(ratio);
      renderer.setSize(layer.clientWidth||1,layer.clientHeight||1,false)
    }
  }
  // The encoder and the interactive RAF take turns owning the same renderer.
  // Never capture the page or advance the camera from encoding wall time.
  function beginMovie(frames,w,h,fps,continuous,holdOf){
    const stream=win.PSMatchStream;
    const timeline=stream.timeline(frames,fps,continuous,holdOf);
    const copy=stream.compositor(doc,w,h);
    movie={fps,frames,continuous,copy,mode:api.camera.value,ratio:renderer.getPixelRatio(),after:0};
    height=clamp(layer.clientHeight||720,420,960);
    width=height*w/h;
    renderer.setPixelRatio(1);renderer.setSize(w,h,false);
    if(renderer.getContext().drawingBufferWidth!==w||renderer.getContext().drawingBufferHeight!==h)
      throw Object.assign(Error('3D size'),{psUserMessage:'이 기기에서는 더 낮은 화질을 선택해 주세요.'});
    const steps=timeline.map(({i,moving,u,elapsed})=>{
      const f=frames[i],j=moving?i+1:i,to=frames[j];
      return {idx:to.capNo??j,cap:to.cap,title:to.title,titleColor:to.titleColor,
        set(){
          const start=!i||f.cut;
          movie.continuous=Array.isArray(continuous)?continuous[i]:continuous;
          if(!elapsed&&start&&(!moving||movie.continuous)){
            reset();trailReset();loadSnap(f.snap)
          }
          movie.after=moving?0:elapsed;
          win.__animSeg=moving?i:Math.max(0,i-1);
          if(moving)renderInterp(f.snap,to.snap,u,f.curves);
          else if(!elapsed){
            if(start)renderInterp(f.snap,f.snap,0);
            else renderInterp(frames[i-1].snap,f.snap,1,frames[i-1].curves)
          }
          _applyBlink(to.blink,elapsed*1000);_applyHl(to.hl)
        }}
    });
    return {steps,draw(k){
      if(!movie||stopped||renderer.getContext().isContextLost())throw Error('3D interrupted');
      steps[k].set();
      return draw(1000*k/fps,true)
    }}
  }
  function lost(){if(!stopped)api.fallback()}
  canvas.addEventListener('webglcontextlost',lost);
  stage.appendChild(layer);
  raf=requestAnimationFrame(tick);
  return {
    beginMovie,endMovie,reset,
    frame(moves,u,a,b,curves){
      const level=clamp(+curves?.ball?.air||0,0,3);
      const air=level?{level,t:win.PSBroadcast.ballU(a,b,u,mppNow(),curves)}:null;
      const pass=a.ball&&b.ball&&Math.hypot(a.ball.x-b.ball.x,a.ball.y-b.ball.y)>1;
      const units=mppNow();
      if(!plan||plan.a!==a||plan.b!==b||plan.curves!==curves){
        const frames=movie?.frames||anim.frames,s=win.__animSeg,segment=frames?.[s];
        const duration=segment?.snap===a?Math.max(.3,Number(segment.dur)||1):1;
        const routes=(movie?.continuous??api.continuous())&&segment?.snap===a&&frames[s+1]?.snap===b
          ?win.PSMatchStream.routes(frames,s,_curvePt):null;
        plan=match.plan(plan,a,b,curves,duration,units,_curvePt,win.PSBroadcast.kick(a,b,units,curves),routes)
      }
      // The original renderer discards contact data on the last frame. Retain
      // the receiving foot and landing during the coach's hold, not in storage.
      if((u===0||u===1)&&a!==b&&!moves)moves=win.PSBroadcast.motion(a,b,u===1?.99999:.00001,curves,{curvePt:_curvePt,mpp:units,foot:win._footOf});
      if(u>0&&u<1)for(const p of state.players){
        const path=plan.paths.get(p.id)?.path,mv=moves?.[p.id];
        if(!path)continue;
        const pt=path(u);
        p.x=pt.x;p.y=pt.y;
        if(!mv?.total)continue;
        const from=path(Math.max(0,u-.01)),to=path(Math.min(1,u+.01));
        mv.vx=to.x-from.x;mv.vy=to.y-from.y
      }
      sequence={players:state.players,moves,u,air,pass,plan,after:0,target:b?.ball||b?.equipment?.find(e=>e.team==='ball')};
      if(a===b)follow=null
    },
    reuse(){
      if((!movie&&!animPlaying)||!plan)return false;
      // The SVG token tree is only a hit target while editing. During playback
      // reuse its identity and labels, but update any tactical layers every tick.
      if(renderedSegment!==plan){renderedSegment=plan;return false}
      if(state.equipment.some(e=>e.team==='img'))return false;
      for(const g of tokenLayer.querySelectorAll('.token'))if(g.style.opacity)g.style.opacity='';
      renderVision();renderAnalysis();
      return true
    },
    dispose(){
      stopped=true;endMovie();inputs.abort();cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost',lost);
      stage.classList.remove('ps-field-ready');layer.remove();
      for(const row of squad.values())drop(row);
      balls.forEach(removeBall);ballMap?.dispose();sun.shadow.dispose();
      for(const row of gear.values())models.dispose(row.root);
      stadium.traverse(o=>{if(o.geometry){o.geometry.dispose();o.material.map?.dispose();o.material.dispose()}});
      ringGeo.dispose();models.release();renderer.dispose();renderer.forceContextLoss()
    }
  }
}
})(window);
