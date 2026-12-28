window.mountMotion=function(T,session){
'use strict';
const root=document.getElementById('ps-four'),q=s=>root.querySelector(s),all=s=>Array.from(root.querySelectorAll(s)),id=s=>q('#p-'+s);
const icons={
 people:'<circle cx="9" cy="8" r="3.4"/><path d="M2 20c.5-8 13-8 14 0M16 5q6 3 0 6m2 3q4 1 4 6"/>',
 arrow:'<path d="M3 12h18m-7-7 7 7-7 7"/>',hash:'<path d="M10 3 6 21m12-18-4 18M4 9h17M3 15h17"/>',
 route:'<circle cx="5" cy="18" r="2.6"/><circle cx="18" cy="5" r="2.6"/><path d="M9 18h9a3 3 0 0 0 0-6H6a3.5 3.5 0 0 1 0-7h8" stroke-dasharray="2.5 3.5"/>',
 video:'<rect x="2.5" y="5" width="13" height="14" rx="3"/><path d="M16 10l6-3v10l-6-3Z"/>',
 expand:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',shrink:'<path d="M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',
 focus:'<path d="M3 9V5a2 2 0 0 1 2-2h4m6 0h4a2 2 0 0 1 2 2v4m0 6v4a2 2 0 0 1-2 2h-4m-6 0H5a2 2 0 0 1-2-2v-4"/><circle cx="12" cy="12" r="3"/>',
 prev:'<path fill="currentColor" d="M18 5 8 12l10 7Z"/><path d="M5 5v14" stroke-width="2.5"/>',
 next:'<path fill="currentColor" d="M6 5l10 7-10 7Z"/><path d="M19 5v14" stroke-width="2.5"/>',
 pause:'<path stroke-width="4" d="M8 5.5v13m8-13v13"/>',play:'<path fill="currentColor" d="M6 4l14 8-14 8z"/>',
 loop:'<path d="M17 2l4 4-4 4m4-4H7a4 4 0 0 0-4 4v1m4 11-4-4 4-4m-4 4h14a4 4 0 0 0 4-4v-1"/>',
 turn:'<path d="m7 6 4 3-4 3M10 9C0 9-1 17 11 17c15 0 14-8 4-8"/><path d="M12 14v6"/>',
 reset:'<path d="M3 5v5h5M3 10a9 9 0 1 1 1.5 7"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.3 1.3m11.4 11.4L19 19M5 19l1.3-1.3M18 6l1.3-1.3"/>',
 moon:'<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"/>'
};
function icon(k){return '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">'+icons[k]+'</svg>'}
all('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i));
const kitColors=['#1b54d9','#e02d3d','#f1f4f9','#0b8463','#ffbd16','#18223c','#812ed0'],kits=['로열 블루','레드','화이트','딥그린','옐로','네이비','바이올렛'];
const skinColors=['#f8c69d','#d59366','#b56b47','#80432e','#502b20'],skins=['밝은 베이지','베이지','구릿빛','갈색','짙은 갈색'];
const bootColors=['#f04729','#f4f4f1','#152139','#c6f323','#3cbdff'],boots=['오렌지','화이트','블랙','라임','하늘'];
const num=[7,10,8,6],initial=[
 {kit:0,skin:1,hair:1,build:1,boot:0},{kit:0,skin:3,hair:2,build:2,boot:3},
 {kit:0,skin:0,hair:0,build:0,boot:1},{kit:0,skin:2,hair:0,build:1,boot:4}];
const physical=[[178,73],[188,85],[169,61],[182,78]];
initial.forEach((o,i)=>{[o.height,o.weight]=physical[i]});
initial[3].kit=4;initial[2].kit=1;
const presets=[[22,0,1],[77,0,1],[6,0,1],[14,0,1],[89,-90,1]];
const defaults={tab:0,player:0,view:0,elev:22,orbit:0,magnify:1,guide:true,tags:true,loop:true,sequence:0,pace:2,loft:0,reverse:false,touch:0,foot:0,lighting:0,rate:1};
Object.assign(defaults,{tab:1,player:3,elev:11,orbit:0,mirror:0,advance:0,rate:.75,reaction:0});
const state={...defaults,angleIndex:0},looks=initial.map(x=>({...x})),look=()=>looks[state.player];
let startClip='diveHigh';

let comparing=false;
const PI=Math.PI,tau=PI*2,R=PI/180,sin=Math.sin,cos=Math.cos,sq=Math.sqrt;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,mod=(n,l)=>((n%l)+l)%l;
const smooth=t=>clamp(t)**2*(3-2*clamp(t)),ease=(a,b,v)=>smooth((v-a)/(b-a)),wrap=a=>mod(a+PI,tau)-PI,turn=(a,b,t)=>a+wrap(b-a)*t;
const v3=(...a)=>new T.Vector3(...a),color=s=>new T.Color(s);
const field=q('.p-field'),pitch=id('pitch'),bust=id('bust');
let W=0,H=0,pixel=1,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,phase=.046,dirty=true,portraitDirty=true,bustYaw=-.35;
function usingSaved(x){
  if(!x||!x.choices)return;
  if(typeof x.clip==='string')startClip=x.clip;
  for(const k of Object.keys(defaults)){
    const v=x.choices[k];
    if(typeof defaults[k]==='boolean'&&typeof v==='boolean')state[k]=v;
    const range={tab:[0,2],player:[0,3],view:[0,4],elev:[4,89],orbit:[-180,180],magnify:[.7,2.4],pace:[0,3],rate:[.25,2],reaction:[0,6]}[k]||[0,1];
    if(typeof defaults[k]==='number'&&Number.isFinite(v)&&v>=range[0]&&v<=range[1]&&(['rate','magnify'].includes(k)||Number.isInteger(v)))state[k]=v;
  }
  looks.forEach((o,i)=>{for(const k in o){
    const n=x.looks?.[i]?.[k];if(!Number.isFinite(n))continue;
    if(k==='height'&&n>=80&&n<=240||k==='weight'&&n>=10&&n<=220)o[k]=n;
    else if(Number.isInteger(n)&&n>=0&&n<({kit:7,hair:3,skin:5,build:3,boot:5})[k])o[k]=n
  }});
}

const {byId,groups,clips,blank}=window.PSMotionEngine;
startClip=session.clip;
const anchor=byId(startClip);
const tracks=new Map([[anchor.id,session.tracks]]);
usingSaved({choices:session.choices,looks:session.looks});
session.looks.forEach((look,i)=>{if(look.color)looks[i].color=look.color});
state.player=anchor.owner;
state.elev=anchor.kind==='save'?11:16;
for(let i=0;i<4;i++)num[i]=session.numbers[i];
function remember(){dirty=true}
let renderer;
try{renderer=new T.WebGLRenderer({canvas:pitch,antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})}catch{ id('error').hidden=false;return }
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.setPixelRatio(1);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,1,.2,520);
const studioScene=new T.Scene(),studioCam=new T.PerspectiveCamera(25,1,.1,12);
const hemi=new T.HemisphereLight(0xeaf5ff,0xe7d9bd,1.83);
scene.add(hemi);
const sun=new T.DirectionalLight(0xfff2dd,2.17);
sun.position.set(-7,10,5.5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-8,right:8,top:7,bottom:-7,near:.2,far:32});sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias=-.00035;sun.shadow.normalBias=.009;scene.add(sun);
const glow=new T.DirectionalLight(0xc9deff,1);glow.position.set(3,5,-6);scene.add(glow);
studioScene.add(new T.HemisphereLight(0xfffaff,0xffddc3,1.45));
for(const [c,b,x,y,z] of [[0xfff3e1,2.2,-3,5,4],[0xb7dcff,2.55,3,3,-4],[0xd8e6ff,.65,2,1,3]]){
 const l=new T.DirectionalLight(c,b);l.position.set(x,y,z);studioScene.add(l)
}
const models=window.PSFootballModels(T,renderer);
const {dispose,neutral,group,mesh,plane,loft,batch,mat,unlit,ballTexture}=models;
const players=[];
function dimensions(p){models.dimensions(p,looks[p.i]);dirty=portraitDirty=true}
function rebuild(i){
 const r=players[i];if(r)dispose(r.body);
 players[i]=models.create(i,looks[i],num[i]);scene.add(players[i].body);dirty=portraitDirty=true
}
for(let i=0;i<4;i++)rebuild(i);
const bctx=bust.getContext('2d');
function portrait(){
 if(state.tab!==0||root.classList.contains('wide'))return;
 const p=players[state.player],a=bust.clientWidth/bust.clientHeight;
 if(!isFinite(a)||a<=0)return;
 const h=Math.floor(Math.min(pitch.height,pitch.width/a,405)),w=Math.floor(h*a);
 const x=0,y=0;
 renderer.setViewport(x,y,w,h);
 renderer.setScissor(x,y,w,h);renderer.setScissorTest(true);
 const scale=p.body.scale.y,dist=Math.max(1.78*scale,.91*p.width/a/.4434);
 studioCam.aspect=a;studioCam.position.set(0,1.55*scale,dist);
 studioCam.lookAt(0,1.488*scale,0);studioCam.updateProjectionMatrix();
 studioScene.add(p.body);p.body.position.set(.038,0,0);p.body.rotation.set(0,bustYaw,0);
 p.hip.position.set(0,.924,0);p.hip.rotation.set(0,0,0);p.torso.rotation.set(0,0,0);p.head.rotation.set(.035,.18,-.035);
 for(const a of p.arms){a.upper.rotation.set(.08,0,.155*a.s);a.fore.rotation.x=-.16}
 renderer.setClearColor(0,0);p.flex();renderer.render(studioScene,studioCam);
 bust.width=w;bust.height=h;bctx.drawImage(pitch,0,pitch.height-h,w,h,0,0,w,h);
 scene.add(p.body);renderer.setScissorTest(false);renderer.setViewport(0,0,pitch.width,pitch.height);
 q('.p-portrait').style.setProperty('--p-glow',kitColors[look().kit]+'aa')
}
const {fieldMat,stands}=models.stadium(scene);
// Low training markers at the four corners of the exercise.
const markerSet=group(scene);
for(const x of [-4.95,4.95])for(const z of [-3.7,3.7]){
 const m=group(markerSet,x,0,z);
 loft(m,mat('#ff6622'),[[.003,.151,.151],[.021,.145,.145],[.046,.083,.083],[.088,.045,.045],[.088,.03,.03],[.035,.02,.02]],24);
 loft(m,mat('#fff1d2'),[[.049,.082,.082],[.064,.069,.069]],24)
}
batch(markerSet);
scene.fog=new T.FogExp2(0xc4d9e4,.007);
function light(){
 const night=!!state.lighting;
 scene.background=color(night?'#091327':'#b2d6f0');scene.fog.color.set(night?'#10253e':'#d6e6eb');
 hemi.intensity=night?1.08:1.83;sun.intensity=night?1.68:2.33;
 sun.color.set(night?'#d3e6ff':'#fff1dd');glow.intensity=night?2.45:1.05;
 fieldMat.color.set(night?'#78a7ce':'#ffffff');
 stands.material.color.set(night?'#617299':'#ffffff')
}
light();
const radius=.69/tau,ball=mesh(scene,new T.SphereGeometry(radius,36,24),mat('#ffffff',{map:ballTexture(),roughness:.54}));
const shadow=(w,h)=>models.shadow(scene,w,h);
const shadows=players.map(()=>shadow(1.07,.78)),ballShadow=shadow(.45,.38);
const selected=group(scene);
plane(selected,new T.RingGeometry(.475,.507,72),unlit('#c5ff7e'),0,.016,0);
plane(selected,new T.CircleGeometry(.475,72),unlit('#a2ef60',{opacity:.15,transparent:true,depthWrite:false}),0,.017,0);
const pathGuide=group(scene),pathMat=unlit('#f7ffe6',{transparent:true,opacity:.85,depthWrite:false}),dashes=[];
for(let i=0;i<34;i++)dashes.push(plane(pathGuide,new T.PlaneGeometry(.034,.17),pathMat,0,.022,0));
for(let s of [-1,1]){
 const o=plane(pathGuide,new T.PlaneGeometry(.043,.26),pathMat,s*.065,.023,0);
 o.rotation.order='YXZ';o.rotation.y=-s*.55;o.name='tip'
}
function route(a,b){
 pathGuide.visible=state.guide;
 if(!state.guide)return;
 pathGuide.position.set(a.x,0,a.z);pathGuide.rotation.y=angle(a,b);
 const len=a.distanceTo(b)-.48;
 dashes.forEach((o,i)=>{o.position.z=i*.325+.35;o.visible=o.position.z<len-.25});
 for(const o of pathGuide.children)if(o.name==='tip')o.position.z=len-.1
}
const pins=num.map((n,i)=>{
 const el=document.createElement('button');el.type='button';el.className='p-pin';el.textContent=n;
 el.setAttribute('aria-label',n+'번 선수 선택');el.dataset.pin=i;
 field.insertBefore(el,q('.p-onfield'));return el
});
function project(v){
 const p=v.clone().project(camera);return [(p.x+1)*W/2,(1-p.y)*H/2,p.z]
}
const focus=v3(),eye=v3();
let animateCam=0;
function cameraFrame(dt){
 const ar=W/H,tilt=state.elev*R,tracking=state.view===3,full=state.view===4;
 scene.fog.density=full?.0006:.007;
 const focusPlayer=players[state.player],p=part(focusPlayer,focusPlayer.hip);
 let a=state.orbit*R;
 const aim=v3(0,.88,0);
 const frameRadius=Math.max((6.26+(W<530?.45:0))/ar,3.43+2.39*sin(tilt)+1.0*Math.abs(sin(a))*sin(tilt));
 let distance=frameRadius/Math.tan(camera.fov*.5*R);
 if(full){
   aim.y=0;
   distance=Math.max(34.5/(1-131/H),59/ar)/Math.tan(camera.fov*.5*R)
 }else if(tracking){
  const [x,z]=home[state.player];a+=drill()?Math.atan2(x,z):state.player===3?.32:-.64;
  aim.set(p.x-.45*sin(a),Math.max(.68,p.y),p.z-.45*cos(a));
  distance=5.43*Math.max(.8,focusPlayer.body.scale.y)
 }else if(!drill()){
   aim.copy(camInfo.center);a+=camInfo.azimuth;
   const h=Math.max(camInfo.width/ar,2.74+(camInfo.depth+.85)*sin(tilt));
   distance=h/Math.tan(camera.fov*.5*R)+.94
   if(state.view===0){
    const d=ball.position.clone().sub(aim),f=d.x*sin(a)+d.z*cos(a);
    const x=d.x*cos(a)-d.z*sin(a),y=d.y*cos(tilt)-f*sin(tilt);
    const safe=f*cos(tilt)+d.y*sin(tilt)+Math.max(Math.abs(x)/ar/.91,Math.abs(y)/.76)/Math.tan(camera.fov*.5*R);
    distance=Math.max(distance,safe)
   }
 }
 distance/=state.magnify;
 const loc=v3(sin(a)*cos(tilt),sin(tilt),cos(a)).multiplyScalar(distance).add(aim);
 if(animateCam){
   const t=1-Math.exp(-14*dt);
   eye.lerp(loc,t);focus.lerp(aim,t);animateCam=Math.max(0,animateCam-dt)
 }else {eye.copy(loc);focus.copy(aim)}
 camera.position.copy(eye);camera.lookAt(focus);camera.updateMatrixWorld();
 const heads=players.map(p=>project(p.head.localToWorld(v3(0,.18,0))));
 const placed=[project(ball.position)];
 for(const p of [focusPlayer,...players.filter(p=>p!==focusPlayer)]){
  const pin=pins[p.i],[x,y,z]=heads[p.i],ty=y-18-9*sin(tilt)-(p.i===3&&!drill()?16:0);
  pin.hidden=!state.tags||full||z>1||z<0||x<13||x>W-13||ty<13||ty>H-13;
  if(pin.hidden)continue;
  let tx=x;
  for(const sign of [0,-1,1,-2,2]){
   const candidate=x+sign*30;
   if(candidate<14||candidate>W-14)continue;
   if(placed.some(([sx,sy])=>Math.hypot(sx-candidate,sy-ty)<28))continue;
   if(heads.some(([hx,hy,hz],j)=>j!==p.i&&hz<1&&ty>hy-14&&ty<hy+52&&Math.abs(hx-candidate)<26))continue;
   tx=candidate;break
  }
  placed.push([tx,ty]);
  pin.style.transform='translate3d('+Math.round(tx-13)+'px,'+Math.round(ty-13)+'px,0)'
 }
}
function pickAt(x,y){
 const box=pitch.getBoundingClientRect();x-=box.left;y-=box.top;
 let best=Infinity,n=-1;
 for(const p of players){
  const foot=project(part(p,p.legs[0].foot)),head=project(part(p,p.head));
  if(foot[2]>1)continue;
  const segment=v3(head[0]-foot[0],head[1]-foot[1],0),rel=v3(x-foot[0],y-foot[1],0),t=clamp(rel.dot(segment)/(segment.lengthSq()||1));
  const d=rel.distanceTo(segment.clone().multiplyScalar(t));
  if(d<Math.max(17,segment.length()*.21)&&d<best){n=p.i;best=d}
 }
 if(n!==-1){choose(n);if(editing){actor=n;joint=0;initEditor()}}
}
const rulerCam=new T.OrthographicCamera(-3,3,2.5,-.4,.1,24);
const rules=[],labels=[];
for(let n=0;n<=24;n++){
 const mark=document.createElement('div');mark.className='p-rule'+(n%5===0?' p-major':'');
 if(n%5===0)mark.innerHTML='<span>'+n*10+'</span>';
 id('measure').append(mark);rules.push(mark)
}
num.forEach((n,i)=>{
 const b=document.createElement('button');b.type='button';b.dataset.pin=i;
 b.innerHTML='<b>'+n+'번</b><span></span><small></small>';b.setAttribute('aria-label',n+'번 신체 정보');
 id('caption').append(b);labels.push(b)
});
function setCompare(on){
 comparing=on;
 root.classList.toggle('comparing',on);
 for(const o of [id('caption'),id('measure'),id('comptitle'),q('.p-comparebar')])o.hidden=!on;
 id('compare').setAttribute('aria-pressed',on);q('#p-compare span').textContent=on?'비교 닫기':'나란히 비교';
 id('pitch').setAttribute('aria-label',on?'동일한 축척에서 비교하는 네 선수와 축구공':'필드 선수와 골키퍼 동작. 선수 선택, 카메라 회전과 확대 가능');
 if(on)animateCam=0;
 dirty=portraitDirty=true
}
function compareFrame(){
 const sm=W<530,under=sm?68:62,above=sm?41:50;
 const unit=Math.min((H-under-above)/2.43,(W-44)/4.12);
 const baseY=(H-under+above+2.4*unit)/2;
 const gap=Math.min((W-40)*.25,1.47*unit);
 Object.assign(rulerCam,{left:-W/(2*unit),right:W/(2*unit),top:baseY/unit,bottom:(baseY-H)/unit});
 rulerCam.position.set(0,0,6);rulerCam.lookAt(0,0,0);rulerCam.updateProjectionMatrix();
 for(const [n,mark] of rules.entries())mark.style.top=(baseY-n*unit*.1)+'px';
 players.forEach((p,i)=>{
  neutral(p);
  const x=(i-1.5)*gap+17;
  p.body.position.set(x/unit,-p.sole*p.body.scale.y,0);p.body.rotation.y=state.angleIndex*PI/2;
  studioScene.add(p.body);
  const b=labels[i];b.style.left=(W/2+x)+'px';b.style.top=(baseY+7)+'px';
  b.style.setProperty('--player-h',(unit*p.meters+12)+'px');
  b.setAttribute('aria-pressed',i===state.player);
  b.querySelector('span').textContent=looks[i].height+' cm';
  b.querySelector('small').textContent=looks[i].weight+' kg'
 });
 studioScene.add(ball);ball.position.set((17-gap)/unit,radius,.52);
 renderer.setClearColor(0,0);for(const p of players)p.flex();renderer.render(studioScene,rulerCam);
 scene.add(ball);for(const p of players)scene.add(p.body)
}
function loadInputs(){
 id('id-label').textContent=num[state.player]+'번 신체 정보';id('origin').textContent=session.origin(state.player,look());
 for(const k of ['height','weight']){
   const input=id(k);
   if(input.valueAsNumber!==look()[k])input.value=look()[k];
   input.removeAttribute('aria-invalid')
 }
}
for(const k of ['height','weight']){
 const el=id(k);
 function update(commit){
   if(!Number.isFinite(el.valueAsNumber)||!el.validity.valid){
     if(commit){
       el.value=look()[k];el.removeAttribute('aria-invalid');
       toast(k==='height'?'키는 80~240 cm, 소수 첫째 자리까지 입력하세요':'몸무게는 10~220 kg, 소수 첫째 자리까지 입력하세요')
     }else el.setAttribute('aria-invalid','true');
     return
   }
   el.removeAttribute('aria-invalid');look()[k]=el.valueAsNumber;dimensions(players[state.player]);
   id('origin').textContent=session.origin(state.player,look());
   if(commit)remember()
 }
 el.addEventListener('input',()=>update(false));
 el.addEventListener('blur',()=>update(true));
 el.addEventListener('keydown',e=>{if(e.key==='Enter')el.blur()});
 el.addEventListener('focus',()=>el.select())
}

const engine=window.PSMotionEngine.create(T,{players,state,ball,tracks,id,num,neutral,shadows,ballShadow,selected,route,pathGuide});
const {home,camInfo,part,interpolateKeys}=engine;
const angle=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const seconds=()=>state.touch?1.15:2;
let active=byId(startClip)||byId('diveHigh'),editing=false;
const drill=()=>active.kind==='drill';
const duration=()=>drill()?seconds()*8:active.duration;
const msTime=()=>phase/8*duration();
const match=(...ids)=>ids.includes(active.id);
const reactions=['','basket','diveLow','diveMid','diveHigh','parry','tip'];
const canReact=()=>['air','shot'].includes(active.kind)&&active.id!=='clear';
const paired=()=>canReact()&&state.reaction!==0;
const shotDuration=()=>match('free')?1.07:match('clear')?1.78:match('chip')?1.19:match('penalty')?.52:.62;


function syncActors(){
 const swapped=session.assign(active,looks,num);
 if(swapped)for(let i=0;i<4;i++)rebuild(i);
 for(let i=0;i<4;i++){
  const label=num[i]+'번';
  pins[i].textContent=i===3?'GK':num[i];
  pins[i].setAttribute('aria-label',label+' 선수 선택');
  const btn=id('pick').children[i];
  btn.setAttribute('aria-label',label+' 선수');
  btn.querySelector('text').textContent=num[i];
  id('track').children[i].textContent=label;
  labels[i].querySelector('b').textContent=label;
  labels[i].setAttribute('aria-label',label+' 신체 정보')
 }
 refresh()
}
function sceneFrame(){
 markerSet.visible=drill();pathGuide.visible=state.guide;
 engine.step(active,phase/8);
 if(drill())scene.fog.density=.007;
 else id('action').textContent=active.name;
 const pos=camInfo.center;
 sun.target.position.set(pos.x,0,pos.z);sun.position.set(pos.x-7,10,pos.z+5.5);sun.target.updateMatrixWorld();
 updateStages()
}
const parts=['위치','몸 방향','골반','상체','머리','오른쪽 어깨','오른쪽 팔꿈치','왼쪽 어깨','왼쪽 팔꿈치','오른쪽 허벅지','오른쪽 무릎','오른발','왼쪽 허벅지','왼쪽 무릎','왼발'];
const newButton=(host,txt,fn,pressed)=>{
 const b=document.createElement('button');b.type='button';b.textContent=txt;
 b.addEventListener('click',e=>{e.stopPropagation();fn()});host.append(b);
 if(pressed!==undefined)b.setAttribute('aria-pressed',pressed);return b
};
let actor=state.player,joint=0,editStamp='';
const atKey=()=>Math.round(phase*125);
function clipData(){
 if(!tracks.has(active.id))tracks.set(active.id,{});
 return tracks.get(active.id)
}
const channel=()=>actor+'-'+joint;
function recordKey(remove=false){
 const rows=clipData()[channel()]||[],time=atKey();
 const filtered=rows.filter(r=>r[0]!==time);
 if(!remove){
  if(filtered.length>=64){toast('이 관절에 64개까지 기록할 수 있어요');return}
  filtered.push([time,...all('#p-axes input').map(x=>Number(x.value))])
 }
 if(filtered.length)clipData()[channel()]=filtered.sort((a,b)=>a[0]-b[0]);else delete clipData()[channel()];
 playing=false;playButton();editStamp='';syncEdit()
}
function syncEdit(){
 if(!editing)return;
 const t=atKey(),key=channel(),sig=key+'@'+t;
 if(editStamp===sig)return;editStamp=sig;
 const keys=clipData()[key]||[],delta=interpolateKeys(keys,t);
 const host=id('keys');host.replaceChildren();
 const label=t=>(t*duration()/1000).toFixed(2)+'초';
 keys.forEach(([stamp])=>newButton(host,label(stamp),()=>seekTo(stamp/125),stamp===t));
 if(!keys.length){const b=document.createElement('span');b.textContent='기록된 지점 없음';host.append(b)}
 id('at').textContent=label(t);id('keydelete').disabled=!keys.some(r=>r[0]===t);
 delta.forEach((v,i)=>{
  const k='edit'+i;progress(k,v);
  id(k+'o').textContent=Number(id(k).value).toFixed(joint?0:2)+(joint?'°':' m')
 })
}
function initAxes(){
 id('axes').replaceChildren();editStamp='';
 const names=joint?['앞뒤 기울기','좌우 회전','옆으로 기울기']:['좌우 이동','높이','앞뒤 이동'];
 names.forEach((name,i)=>{
  const b=document.createElement('label'),k='edit'+i;b.htmlFor='p-'+k;b.textContent=name;
  const value=document.createElement('output');value.id='p-'+k+'o';b.append(value);
  const input=document.createElement('input');input.id='p-'+k;input.type='range';input.max=joint?180:i===1?4:12;input.min=-input.max;input.step=joint?1:.01;
  input.addEventListener('input',()=>recordKey());id('axes').append(b,input)
 });
 syncEdit()
}
function initEditor(){
 const host=id('targets');host.replaceChildren();
 [...num.map((n,i)=>i===3?n+'번 GK':n+'번'),'공'].forEach((name,i)=>newButton(host,name,()=>{
   actor=i;joint=0;if(i!==4)choose(i);initEditor()
 },i===actor));
 const el=id('part');el.replaceChildren();
 (actor===4?['공 위치']:parts).forEach((txt,i)=>el.add(new Option(txt,i)));el.value=joint;
 initAxes()
}
function setEditor(on){
 editing=on;id('library').hidden=on;id('editor').hidden=!on;
 if(on){playing=false;actor=state.player;joint=0;playButton();initEditor()}
 else renderLibrary()
}
id('keyadd').onclick=()=>recordKey();
id('keydelete').onclick=()=>recordKey(true);
id('part').onchange=e=>{joint=+e.target.value;initAxes()};
for(const key of ['agree','cancel'])id(key).onclick=e=>id('confirm').close(e.currentTarget.value);
function askReplace(message){
 const popup=id('confirm');id('question').textContent=message;popup.returnValue='';
 return new Promise(resolve=>{
   popup.addEventListener('close',()=>resolve(popup.returnValue==='confirm'),{once:true});
   popup.showModal()
 })
}
id('export').onclick=()=>{
 const data={format:'process-move-1',clip:active.id,mirror:state.mirror,reaction:state.reaction,tracks:clipData()};
 const a=document.createElement('a');a.download='studio-'+active.id+'.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1200)
};
id('import').onclick=()=>id('load').click();
id('load').onchange=async e=>{
 const f=e.target.files?.[0];e.target.value='';if(!f)return;
 await loadMove(f)
};
async function loadMove(f){
 try{
  if(f.size>250000)throw Error();
  const data=JSON.parse(await f.text()),clip=byId(data.clip);
  if(data.format!=='process-move-1'||!clip||clip.kind==='drill'||!data.tracks)throw Error();
  const parsed={};
  for(const [key,rows] of Object.entries(data.tracks)){
    if(!/^(?:[0-3]-(?:[0-9]|1[0-4])|4-0)$/.test(key)||!Array.isArray(rows)||rows.length>64)throw Error();
    let last=-1;
    for(const row of rows){
      if(!Array.isArray(row)||row.length!==4||!row.every(Number.isFinite)||!Number.isInteger(row[0])||row[0]<=last||row[0]>1000||row.slice(1).some((v,i)=>Math.abs(v)>(key.endsWith('-0')?(i===1?4:12):180)))throw Error();
      last=row[0]
    }
    parsed[key]=rows
  }
  if(Object.keys(tracks.get(clip.id)||{}).length&&!await askReplace('이 동작의 편집 기록을 저장한 내용으로 교체할까요?'))return;
  tracks.set(clip.id,parsed);
  state.mirror=data.mirror===1?1:0;
  state.reaction=Number.isInteger(data.reaction)&&reactions[data.reaction]?data.reaction:0;
  selectClip(clip,false);setEditor(true);seekTo(0);toast('저장한 동작을 불러왔어요')
 }catch{toast('3D 동작에서 저장한 동작 파일을 선택해 주세요')}
};
function seekTo(n){
 playing=false;phase=clamp(n,0,8);timeline();playButton();syncEdit()
}
function bookmarks(){
 if(active===blank)return [['시작',0],['2초',2],['4초',4],['끝',6]];
 if(drill())return [['준비',0],['패스',2],['이동',4],['복귀',6]];
 const label=({save:'선방',shot:'슈팅',defence:'저지',run:'이동',trap:'터치',skill:'전환',air:'접촉',pass:'패스',set:'재개',distribute:'배급'})[active.kind];
 const peak=active.peak;
 return [['준비',.14],['직전',peak-.22],[label,peak],paired()?['선방',peak+shotDuration()]:[active.kind==='save'?'후속 동작':'마무리',peak+.58]]
}
function makeStages(){
 const root=id('stops');root.replaceChildren();
 for(const [label,t] of bookmarks())newButton(root,label,()=>seekTo(drill()?t:8*t/duration()),false);
 id('title').textContent=active.name;id('role').textContent=(active.group.side?'골키퍼':'필드')+' · '+active.group.name;
 id('prev').title=id('prev').ariaLabel=drill()?'이전 패스':'이전 동작';
 id('next').title=id('next').ariaLabel=drill()?'다음 패스':'다음 동작'
}
function updateStages(){
 const points=bookmarks();const time=drill()?phase:msTime();
 let cur=0;points.forEach((p,j)=>{if(time+.013>=p[1])cur=j});
 Array.from(id('stops').children).forEach((b,j)=>{if(b.getAttribute('aria-pressed')!==String(cur===j))b.setAttribute('aria-pressed',cur===j)});
 syncEdit()
}
const roleArt=[
 '<circle cx="15" cy="4" r="2"/><path d="M4 10 9 7l4 1-3 6 4 2-1 5M10 14l-4 5H2M13 8l3 4h5"/><circle cx="20" cy="19" r="2.5"/>',
 '<path d="M7 21h11l.5-4 2-5V5a1.5 1.5 0 0 0-3 0v5-7a1.5 1.5 0 0 0-3 0v7-8a1.5 1.5 0 0 0-3 0v8-6a1.5 1.5 0 0 0-3 0l-.2 8-3-3a1.6 1.6 0 0 0-2.3 2.2L7 17Z M7 17h11"/>'
];
function renderLibrary(){
 root.classList.toggle('is-drill',drill());
 const g=active.group;id('family').textContent=g.name;id('count').textContent=g.clips.length+'개 동작';
 for(const n of ['roles','families','list'])id(n).replaceChildren();
 ['필드 선수','골키퍼'].forEach((title,i)=>{
  const b=newButton(id('roles'),title,()=>selectClip(i?byId('diveHigh'):byId('inside')),i===g.side);
  b.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+roleArt[i]+'</svg>')
 });
 for(const group of groups.filter(x=>x.side===g.side))newButton(id('families'),group.name,()=>selectClip(group.clips[0]),g===group);
 for(const clip of g.clips)newButton(id('list'),clip.name,()=>selectClip(clip),active===clip);
 id('detail').hidden=drill();id('drill').hidden=!drill();
 id('reaction-row').hidden=!canReact();id('reaction').value=state.reaction;
 id('new').textContent=active===blank?'새로 만들기':Object.keys(tracks.get(blank.id)||{}).length?'자유 제작 이어서':'+ 자유 제작';
 makeStages()
}
function selectClip(clip,auto=true){
 if(!clip)return;
 editing=false;id('library').hidden=false;id('editor').hidden=true;
 active=clip;startClip=clip.id;state.player=clip.owner;syncActors();
 if(state.view===0){state.elev=drill()?22:clip.kind==='save'?11:16;state.orbit=0;state.magnify=1}
 animateCam=0;phase=0;playing=auto;
 renderLibrary();refresh();timeline();remember()
}
function advanceClip(d){
 if(active===blank){seekTo(phase+d*.1);return}
 const list=clips.filter(c=>c.group.side===active.group.side&&c.kind!=='drill');
 selectClip(list[mod(list.indexOf(active)+d,list.length)])
}
id('peak').onclick=()=>seekTo(8*active.peak/duration());
id('replay').onclick=()=>{phase=0;playing=true;playButton()};
id('edit').onclick=()=>setEditor(true);
id('new').onclick=async()=>{
 if(active===blank&&Object.keys(clipData()).length){
   if(!await askReplace('저장하지 않은 자유 제작 동작이 지워집니다. 새로 만들까요?'))return;
   tracks.delete(blank.id)
 }
 selectClip(blank,false);setEditor(true);seekTo(0)
};
id('reaction').onchange=e=>{state.reaction=+e.target.value;makeStages();phase=0;playing=true;playButton();remember()};
id('done').onclick=()=>setEditor(false);
pins[3].classList.add('gk');pins[3].textContent='GK';
renderLibrary();phase=drill()?0:active.peak*8/duration();
for(const [key,palette,names] of [['kit',kitColors,kits],['skin',skinColors,skins],['boot',bootColors,boots]]){
 const row=q('[data-set="'+key+'"]');
 palette.forEach((tone,i)=>{
  const b=document.createElement('button');b.type='button';b.dataset.v=i;
  b.style.setProperty('--chip',tone);b.style.setProperty('--tick',color(tone).getHSL({}).l>.43?'#12213a':'#ffffff');
  b.setAttribute('aria-label',names[i]);b.title=names[i];row.append(b)
 })
}
num.forEach((n,i)=>{
 const b=document.createElement('button');b.type='button';b.dataset.v=i;b.setAttribute('aria-label',n+'번 선수');
 b.innerHTML='<svg viewBox="0 0 40 36" aria-hidden="true"><path fill="var(--kit)" stroke="#172a4819" d="M13 2Q20 8 27 2L33 4 39 13 32 17 30 14V33H10V14L8 17 1 13 7 4Z"/><path stroke="var(--print)" opacity=".7" stroke-width="1.4" d="M13 3Q20 13 27 3M3 11L9 14M37 11L31 14" fill="none"/><text x="20" y="25" text-anchor="middle" fill="var(--print)" font-family="Arial" font-size="15" font-weight="bold">'+n+'</text></svg>';
 id('pick').append(b);const t=document.createElement('button');t.type='button';t.dataset.v=i;t.textContent=n+'번';id('track').append(t)
});
for(const svg of all('.p-options svg'))for(const [x,y] of [[12,28],[46,8],[80,28],[46,48]]){
 const node=document.createElementNS('http://www.w3.org/2000/svg','circle');node.setAttribute('cx',x);node.setAttribute('cy',y);node.setAttribute('r',4.7);svg.append(node)
}
function progress(key,v){
 const el=id(key);el.value=v;
 el.style.setProperty('--progress',100*(v-Number(el.min))/(Number(el.max)-Number(el.min))+'%')
}
function cameraControls(){
 for(const k of ['orbit','elev','magnify']){
  progress(k,state[k]);id(k+'-o').textContent=k==='magnify'?state[k].toFixed(2)+'×':state[k]+'°'
 }
 const a=state.elev*R,x=103+62*cos(a),y=76-62*sin(a);
 id('cam-icon').setAttribute('transform','translate('+x+' '+y+') rotate('+(-state.elev)+')');
 const span=19/state.magnify;
 id('cone').setAttribute('d','M'+x+' '+y+' L'+(103+span*sin(a))+' '+(65+span*cos(a))+' L'+(103-span*sin(a))+' '+(65-span*cos(a))+' Z');
 id('track-note').textContent=state.view===3?num[state.player]+'번 추적 중':'선택 시 추적 시작';
 dirty=true
}
function playButton(){
 id('play').setAttribute('aria-label',playing?'일시 정지':'재생');
 id('play').firstElementChild.innerHTML=icon(playing?'pause':'play');
 id('dot').style.background=playing?'#71f0b7':'#fbd17e';
 dirty=true
}
function refresh(){
 root.classList.toggle('fullpitch',state.view===4);
 loadInputs();
 if(comparing&&state.tab!==0)setCompare(false);
 all('[data-pane]').forEach(p=>p.hidden=Number(p.dataset.pane)!==state.tab);
 all('[data-set]').forEach(row=>{
   const key=row.dataset.set,v=key==='kit'&&look().color?kitColors.indexOf(look().color):key in look()?look()[key]:state[key];
   row.querySelectorAll('[data-v]').forEach(b=>b.setAttribute('aria-pressed',v===Number(b.dataset.v)))
 });
 all('[data-switch]').forEach(b=>b.setAttribute('aria-pressed',!!state[b.dataset.switch]));
 Array.from(id('pick').children).forEach((b,i)=>{
   b.style.setProperty('--kit',looks[i].color||kitColors[looks[i].kit]);b.style.setProperty('--print',[2,4].includes(looks[i].kit)?'#102144':'white');
   pins[i].setAttribute('aria-pressed',state.player===i)
 });
 id('big').textContent=state.player===3?'GK':String(num[state.player]).padStart(2,'0');
 id('rate').value=String(state.rate).replace(/^0/,'');
 cameraControls();playButton();portraitDirty=true
}
function view(n){
 const fromFull=state.view===4;
 state.view=n;[state.elev,state.orbit,state.magnify]=presets[n];
 if(n===0&&!drill())state.elev=active.kind==='save'?11:16;
 root.classList.toggle('fullpitch',n===4);
 animateCam=fromFull||n===4||matchMedia('(prefers-reduced-motion: reduce)').matches?0:.48;
 dirty=true
}
function choose(n,tracking=false){
 state.player=n;bustYaw=-.35;
 if(tracking)view(3);
 else if(state.view===3)animateCam=.45;
 refresh();remember()
}
let toastTimer;
function toast(msg){
 const t=q('.p-toast');clearTimeout(toastTimer);t.hidden=false;t.textContent=msg;toastTimer=setTimeout(()=>{t.hidden=true},1550)
}
function widen(){
 const wide=root.classList.toggle('wide');
 id('expand').firstElementChild.innerHTML=icon(wide?'shrink':'expand');
 id('expand').setAttribute('aria-label',wide?'패널 열기':'넓게 보기');id('expand').title=wide?'패널 열기':'넓게 보기';portraitDirty=dirty=true
}
function play(){
 if(phase>=8&&!playing)phase=0;playing=!playing;playButton()
}
function go(d){
 if(editing){seekTo(phase+d*.08);return}
 if(!drill()){advanceClip(d);return}
 playing=false;phase=mod((d<0?Math.ceil(phase-.0001):Math.floor(phase+.0001))+d,8);playButton();timeline()
}
function zoom(n){
 state.magnify=+clamp(n,.7,2.4).toFixed(2);cameraControls()
}
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const row=b.closest('[data-set]'),key=row?.dataset.set,val=Number(b.dataset.v),toggle=b.dataset.switch;
 if('pin' in b.dataset){
  if(b.classList.contains('p-pin')&&movement&&e.detail>0)return;
  choose(Number(b.dataset.pin));if(editing){actor=state.player;joint=0;initEditor()}return
 }
 if(key==='player'){choose(val,row===id('track'));return}
 if(key){
  if(key==='tab'&&val!==1&&editing){setEditor(false);state.tab=val}
  else if(key==='view')view(val);
  else if(key in look()){
    if(look()[key]===val)return;
    if(key==='kit')delete look().color;look()[key]=val;rebuild(state.player)
  }else{
    state[key]=val;
    if(key==='lighting')light()
  }
 }else if(toggle)state[toggle]=!state[toggle];
 else switch(b.id){
  case 'p-apply':
   looks.forEach((x,i)=>{if(x.kit!==look().kit||x.color!==look().color){x.kit=look().kit;x.color=look().color;rebuild(i)}});
   toast('네 선수의 유니폼을 '+kits[look().kit]+' 색상으로 맞췄어요');break;
  case 'p-turn':bustYaw+=PI;break;
  case 'p-compare':setCompare(!comparing);return;
  case 'p-return':setCompare(false);return;
  case 'p-play':play();return;
  case 'p-prev':go(-1);return;
  case 'p-next':go(1);return;
  case 'p-center':case 'p-reset':view(state.view);break;
  case 'p-plus':zoom(state.magnify+.15);break;
  case 'p-minus':zoom(state.magnify-.15);break;
  case 'p-expand':widen();return
 }
 refresh();remember()
});
root.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&comparing)setCompare(false);
 if(e.key==='Escape'&&root.classList.contains('wide'))widen()
});
id('rate').addEventListener('change',e=>{state.rate=Number(e.target.value);remember()});
id('seek').addEventListener('input',e=>seekTo(Number(e.target.value)*.008));
for(const k of ['elev','orbit','magnify']){
 id(k).addEventListener('input',e=>{state[k]=Number(e.target.value);animateCam=0;cameraControls()});
 id(k).addEventListener('change',remember)
}
let grab=null;
bust.addEventListener('pointerdown',e=>{grab={x:e.clientX,yaw:bustYaw};bust.setPointerCapture(e.pointerId)});
bust.addEventListener('pointermove',e=>{if(!grab)return;bustYaw=grab.yaw+(e.clientX-grab.x)*.025;portraitDirty=dirty=true});
bust.addEventListener('lostpointercapture',()=>grab=null);
const pointers=new Map();
let movement=false,start=null;
function begin(){
 const list=Array.from(pointers.values()),a=list[0],b=list[1];
 start=a?{x:a.x,y:a.y,angle:state.orbit,height:state.elev,m:state.magnify,gap:b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0}:null
}
field.addEventListener('pointerdown',e=>{
 if(comparing||!(e.target===pitch||e.target.classList.contains('p-pin')))return;
 if(e.button!==0)return;
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});e.target.setPointerCapture(e.pointerId);
 movement=pointers.size>1;begin()
});
field.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId)||!start)return;
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 const [a,b]=Array.from(pointers.values());
 if(b){movement=true;zoom(start.m*Math.hypot(a.x-b.x,a.y-b.y)/start.gap);return}
 const dx=a.x-start.x,dy=a.y-start.y;
 if(!movement&&Math.hypot(dx,dy)<4)return;
 movement=true;animateCam=0;state.orbit=Math.round(mod(start.angle-210*dx/W+180,360)-180);
 state.elev=Math.round(clamp(start.height+dy*104/H,4,89));cameraControls()
});
function endDrag(e){
 if(!pointers.delete(e.pointerId))return;
 if(!movement&&e.type==='pointerup'&&e.target===pitch)pickAt(e.clientX,e.clientY);
 if(movement&&!pointers.size)remember();begin()
}
for(const t of ['pointerup','pointercancel','lostpointercapture'])field.addEventListener(t,endDrag);
let wheelTimer;
pitch.addEventListener('wheel',e=>{
 if(comparing)return;
 if(Math.abs(e.deltaY)<1)return;
 e.preventDefault();zoom(state.magnify*Math.exp(clamp(-e.deltaY*.0018,-.23,.23)));clearTimeout(wheelTimer);wheelTimer=setTimeout(remember,280)
},{passive:false});
function time(t){return drill()?'0:'+String(Math.floor(t)).padStart(2,'0'):t.toFixed(1)+'초'}
function timeline(){
 progress('seek',Math.round(phase*125));id('now').textContent=time(msTime());id('total').textContent=' / '+time(duration());
 id('seek').setAttribute('aria-valuetext',time(msTime())+' / '+time(duration()))
}
function resize(){
 W=field.clientWidth;H=field.clientHeight;if(!W||!H)return;
 pixel=Math.min(2,Math.max(1.3,window.devicePixelRatio||1),Math.sqrt(2200000/(W*H)));
 renderer.setSize(Math.floor(W*pixel),Math.floor(H*pixel),false);
 camera.aspect=W/H;camera.updateProjectionMatrix();dirty=portraitDirty=true
}
let then=performance.now(),visible=true;
function render(now){
 const dt=clamp((now-then)*.001,0,.08);then=now;
 if(!root.isConnected)return;
 requestAnimationFrame(render);
 if(!W||!H||document.hidden||!visible||!((playing&&!comparing)||dirty||animateCam))return;
 if(playing&&!comparing){
  phase+=dt*state.rate*8/duration();
  if(phase>=8){
   if(!editing&&!drill()&&active!==blank&&state.advance&&(state.loop||active!==clips.filter(c=>c.group.side===active.group.side).at(-1)))advanceClip(1);
   else if(state.loop)phase%=8;
   else{phase=8;playing=false;playButton()}
  }
 }
 if(portraitDirty){portrait();portraitDirty=false}
 if(comparing)compareFrame();
 else{sceneFrame();cameraFrame(dt);timeline();for(const p of players)p.flex();renderer.render(scene,camera)}
 dirty=false
}
refresh();resize();new ResizeObserver(resize).observe(field);
if('IntersectionObserver' in window)new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;dirty=true}).observe(root);
render(performance.now());

syncActors();
return {read:()=>({clip:active.id,owner:active.owner,name:active.name,phase:phase/8,tracks:tracks.get(active.id)||{},looks,choices:state,linked:paired()}),
 dispose(){playing=false;root.remove();renderer.dispose();renderer.forceContextLoss()}};
};
