/* Shared by the tactics board and each training scene. All edits go through
   the active board's history. No separate roster cache or background save. */
(function(win){
'use strict';
const doc=win.document,$=id=>doc.getElementById(id),engine=win.PSMotionEngine,model=win.PSMotionModel;
const skins=['#f8c69d','#d59366','#b56b47','#80432e','#502b20'];
const boots=['#f04729','#f4f4f1','#152139','#c6f323','#3cbdff'];
const kits=['#1b54d9','#e02d3d','#f1f4f9','#0b8463','#ffbd16','#18223c','#812ed0'];
const training=()=>doc.body.classList.contains('editing');
const tilted=()=>doc.body.classList.contains('bc-tilt3d');
const members=()=>state.players.filter(p=>!p.coach);
const gk=p=>p.pos?(/^(GK|골키퍼|G K|GOALKEEPER)$/i.test(p.pos)):String(p.num)==='1';
const report=s=>win.toast?.(s);
function editable(){
  try{
    return win.__boardReady&&win.__boardRestoreDone&&!state.boardLocked&&!animPlaying&&!win.__vaultReadOnly&&!win.__animExport&&
      !doc.body.matches('.comm-viewing,.meet-mode,.match-mode')&&!psPhoneBoardReadOnly()&&!communityBoardReadOnly()&&
      !(training()&&typeof editorReadOnly!=='undefined'&&editorReadOnly)&&win.PSPerms.canEdit('board')&&
      (!win.PSSync?.dataUnlocked||win.PSSync.dataUnlocked());
  }catch{return false}
}
function contextKey(){
  return ['ps_cache_owner_v1','ps_ws_switch_epoch_v1','ps_active_ws','cs_perms_v1'].map(key=>localStorage.getItem(key)).join('|')
}
let cache=null,epoch=0,current=null,pending=null,sample=null,threeLoad=null,animation=0,previewTime=null;
function loadSolver(){
  if(threeLoad)return threeLoad;
  threeLoad=new Promise((resolve,reject)=>{
    if(win.THREE)return resolve(win.THREE);
    const s=doc.createElement('script');s.src='../vendor/three/three.min.js';
    s.onload=()=>resolve(win.THREE);s.onerror=()=>reject(Error('three'));doc.head.appendChild(s)
  }).then(T=>{sample=model.sampler(T,engine);refreshFigures()}).catch(()=>{threeLoad=null});
  return threeLoad
}
function refreshFigures(){
  if(!tilted()||typeof tokShape==='undefined'||tokShape!=='person'||animPlaying)return;
  const tokens=new Map(Array.from(doc.querySelectorAll('#board .token[data-depth-person]'),g=>[g.dataset.id,g]));
  for(const p of state.players){
    const token=tokens.get(String(p.id));
    if(token&&!p.coach)win.PSBoardDepth.repose(token,win._personPose(p))
  }
  $('motionReplay').hidden=!state.players.some(p=>engine.byId(p.motion3d?.clip))
}
function invalidate(){
  epoch++;cache=null;pending=null;runners.reset();
  releaseField();
  if(current)close();
  cancelAnimationFrame(animation);previewTime=null;
  if(tilted())refreshFigures()
}
async function prepare(){
  if(pending)return pending;
  const id=epoch;
  pending=(async()=>{
    try{
      const result=await win.prepareMotionProfiles();
      if(id!==epoch||!tilted())return;
      result.check();cache=result;
      refreshFigures()
    }catch{if(id===epoch)cache=null}
  })();
  await pending;
  if(id===epoch)pending=null
}
function size(p){return model.body(p,cache?.find(p))}
function duration(clip,m){return clip.kind==='drill'?(m.touch?9.2:16):clip.duration}
function pose(p,r){
  const m=p.motion3d,clip=engine.byId(m?.clip);
  if(!clip&&!p.motionBody&&!p.name)return r;
  const body=size(p),base=r||{};
  if(!clip&&!p.motionBody&&!body.sourceH&&!body.sourceW)return r;
  base.bodyScale=[body.width,body.height*84/15100];
  if(!clip)return base;
  if(!sample){if(!threeLoad)loadSolver();return base}
  const u=win.__motionProgress??(previewTime==null?clip.peak/clip.duration:Math.min(1,previewTime/duration(clip,m)));
  base.figure=(fig,kit,shorts,sock)=>{
    const rig=sample(clip,m,body,u);
    const options={kit:kits[m.kit]||kit,shorts,sock,yaw:Number.isFinite(base.yaw)?base.yaw:90,
      skin:skins[m.skin]||skins[1],hair:m.hair===1?'#281916':'#141214',boots:boots[m.boot]||boots[2],
      build:[.91,1,1.095][m.build]||1,clip:clip.id};
    return model.draw(rig,fig,options)
  };
  return base
}
function replay(){
  cancelAnimationFrame(animation);
  const times=members().map(p=>p.motion3d).filter(m=>engine.byId(m?.clip)).map(m=>duration(engine.byId(m.clip),m));
  if(!times.length)return;
  const began=performance.now(),end=Math.max(...times);
  let last=-100;
  function tick(now){
    const t=(now-began)/1000;
    if(t>=end||animPlaying||!tilted()||current||tokShape!=='person'){
      previewTime=null;refreshFigures();return
    }
    if(now-last>=30){last=now;previewTime=t;refreshFigures()}
    animation=requestAnimationFrame(tick)
  }
  animation=requestAnimationFrame(tick)
}
const safeColor=c=>/^#[a-f\d]{6}$/i.test(c)?c:undefined;
function getLook(p,i){
  const body=size(p),saved=p.motion3d||{},kit=Number.isInteger(saved.kit)&&kits[saved.kit]?saved.kit:null;
  return {height:body.height,weight:body.weight,kit:kit??[0,0,1,4][i],
    skin:skins[saved.skin]?saved.skin:[1,3,0,2][i],boot:boots[saved.boot]?saved.boot:[0,3,1,4][i],
    build:[0,1,2].includes(saved.build)?saved.build:1,hair:[0,1,2].includes(saved.hair)?saved.hair:1,
    color:kit===null?safeColor(p.color||(gk(p)?gkColFor(p.team):state.teamColors?.[p.team]||TEAMCOL[p.team])):undefined}
}
function actors(list,player,owner){
  const roster=Array(4).fill(null);roster[owner]=player;
  const rest=list.filter(p=>p!==player);
  const same=p=>p.team===player.team;
  for(const i of [3,0,1,2]){
    if(roster[i])continue;
    const candidates=rest.filter(p=>gk(p)===(i===3));
    const actor=candidates.find(p=>same(p)===((i<2)===(owner<2)))||candidates[0];
    if(actor){roster[i]=actor;rest.splice(rest.indexOf(actor),1)}
  }
  return roster
}
function placeholder(i){
  return {team:['blue','blue','red','red'][i],num:[7,10,8,1][i],pos:i===3?'GK':'',synthetic:true}
}
function sessionFor(player,list,dialog,empty){
  const saved=player.motion3d||{};
  const previous=engine.byId(saved.clip);
  const supporting=previous&&saved.slot!==previous.owner&&previous.kind!=='drill'&&previous.kind!=='freeform';
  const clip=(!supporting&&previous)||engine.byId(gk(player)?'diveHigh':'inside');
  const roster=actors(list,player,clip.owner).map((p,i)=>p||placeholder(i));
  const number=(p,i)=>/^\d{1,3}$/.test(String(p.num))?+p.num:[7,10,8,1][i];
  let owner=clip.owner;
  const session={roster,clip:clip.id,looks:roster.map(getLook),numbers:roster.map(number),
    choices:model.options(saved),tracks:!supporting&&model.keys(saved.tracks)||{},
    origin(i,look){
      const p=roster[i],b=size(p);
      const h=p.motionBody?.height||look.height!==b.height?'직접 입력':b.sourceH?'선수단':'기본값';
      const w=p.motionBody?.weight||look.weight!==b.weight?'직접 입력':b.sourceW?'선수단':'기본값';
      return '키 '+h+' · 몸무게 '+w
    },
    assign(action,looks,numbers){
      const dest=action.owner;
      const text=action.name+' · '+(dest===3?'GK':'필드');
      dialog.querySelector('.motion-current').textContent=text;
      if(empty||owner===dest)return false;
      // Retain the chosen player's measurements when the role of the demonstrator changes.
      for(const array of [roster,looks,numbers])[array[dest],array[owner]]=[array[owner],array[dest]];
      owner=dest;return true
    }
  };
  return session
}
function setBody(p,look){
  const b=model.body({},cache?.find(p)),changed={};
  for(const k of ['height','weight'])if(Number.isFinite(look[k])&&look[k]!==b[k])changed[k]=look[k];
  if(Object.keys(changed).length)p.motionBody=changed;else delete p.motionBody
}
function commit(active,clear){
  if(!valid(active))return close();
  const result=active.viewer?.read();if(!result)return;
  const {roster}=active.session,clip=engine.byId(result.clip),tracks=model.keys(result.tracks);
  if(!clip||!tracks)return;
  const changes=[];
  for(let i=0;i<4;i++){
    const p=roster[i],look=result.looks[i];
    if(p.synthetic&&!active.empty)continue;
    const primary=i===result.owner;
    const paired=result.linked&&i===3&&gk(p);
    const group=clip.kind==='drill'||clip.kind==='freeform';
    if(clear&&!primary)continue;
    const body=size(p),adjusted=look.height!==body.height||look.weight!==body.weight;
    if(!primary&&!paired&&!group&&!adjusted&&!active.empty)continue;
    const props={...p};delete props.synthetic;
    if(clear){
      delete props.motion3d;delete props.motionBody
    }else{
      if(adjusted)setBody(props,look);
      if(primary||paired||group||active.empty){
        const appearance={skin:look.skin,boot:look.boot,hair:look.hair,build:look.build};
        if(!look.color)appearance.kit=look.kit;
        props.motion3d={clip:clip.id,slot:i,...model.options(result.choices),...appearance};
        if(Object.keys(tracks).length)props.motion3d.tracks=tracks
      }
      if(primary)delete props.shaper
    }
    changes.push([p,props])
  }
  if(!changes.length)return;
  pushUndo();
  if(active.empty){
    const pts=[[.42,.6],[.56,.68],[.52,.39],[.69,.5]];
    for(const [i,[,p]] of changes.entries())state.players.push({...p,id:uid++,...n2u(...pts[i])});
  }else for(const [p,props] of changes){
    delete p.motion3d;delete p.motionBody;Object.assign(p,props)
  }
  if(!clear&&tokShape!=='person')setTokShape('person');
  close();
  renderTokens();renderDrawings();updateDelUI();autoSaveAnimFrame();
  if(training()){captureActiveTraining();renderSceneStrip()}
  boardSaveLive();refreshFigures();
  if(!clear)loadSolver().then(replay);
  report(clear?'이 선수의 동작과 체격을 초기화했습니다':result.name+' · 현재 장면에 적용했습니다')
}
function valid(active){
  if(current!==active||!active||!tilted()||!editable()||contextKey()!==active.scope||
     training()!==active.training||active.tokens!==state.players||active.index!==animActive)return false;
  try{cache?.check()}catch{return false}
  return true
}
function close(){
  const a=current;if(!a)return;current=null;
  clearInterval(a.guard);
  a.dialog.close();a.viewer?.dispose();a.dialog.remove();
  if(a.focus?.isConnected)a.focus.focus({preventScroll:true})
}
async function open(){
  if(current||!tilted())return;
  if(!editable())return report('편집 권한을 확인해 주세요.');
  const list=members(),empty=!list.length;
  if(empty)for(let i=0;i<4;i++)list.push(placeholder(i));
  const selected=list.indexOf(typeof sel!=='undefined'&&sel?.type==='player'?sel.ref:null);
  const dialog=doc.createElement('dialog');
  dialog.id='psMotionDialog';dialog.ariaLabel='3D 선수 동작';
  dialog.innerHTML='<header><div class="motion-title">3D 선수 동작</div><select aria-label="적용할 선수"></select><span class="motion-current"></span><button data-clear>선수 초기화</button><button data-commit disabled>장면에 적용</button><button data-close aria-label="닫기">×</button></header><div class="motion-host"></div><div role="status">3D 화면을 준비하고 있습니다.</div>';
  const q=s=>dialog.querySelector(s),status=q('[role=status]'),menu=q('select'),save=q('[data-commit]'),clear=q('[data-clear]');
  const active=current={dialog,scope:contextKey(),tokens:state.players,focus:doc.activeElement,empty,index:animActive,training:training()};
  list.forEach((p,i)=>{
    const team=win.PSTeams?.has(p.team)?win.PSTeams.name(p.team):p.team;
    menu.add(new Option([team,p.num!=null?p.num+'번':'',p.name,gk(p)?'GK':''].filter(Boolean).join(' · '),i))
  });
  menu.value=String(selected===-1?(empty?3:0):selected);
  menu.hidden=empty;
  if(empty)save.textContent='4명 배치';
  q('[data-close]').onclick=close;dialog.oncancel=e=>{e.preventDefault();close()};
  save.onclick=()=>commit(active,false);clear.onclick=()=>commit(active,true);
  doc.body.appendChild(dialog);dialog.showModal();
  active.guard=setInterval(()=>{if(!valid(active))invalidate()},400);
  await prepare();
  if(!valid(active)){close();return}
  function launch(){
    if(!valid(active))return close();
    active.viewer?.dispose();active.viewer=null;
    const p=list[+menu.value];
    active.session=sessionFor(p,list,dialog,empty);
    const iframe=doc.createElement('iframe');
    iframe.title='선수 외형과 동작 편집';iframe.src='motion/viewer.html';
    clear.hidden=empty||!(p.motion3d||p.motionBody);
    status.hidden=false;save.disabled=clear.disabled=true;
    iframe.onload=()=>{
      if(!iframe.isConnected||!valid(active))return;
      try{
        const w=iframe.contentWindow;
        w.addEventListener('keydown',e=>{if(e.key==='Escape'&&!w.document.querySelector('dialog[open]'))close()});
        active.viewer=w.mountMotion(w.THREE,active.session);
        if(!active.viewer)throw Error('3D');
        save.disabled=clear.disabled=false;status.hidden=true
      }catch(e){
        status.textContent='3D 화면을 열 수 없습니다. 그래픽 가속을 확인해 주세요.';
        console.warn('3D motion',e.message)
      }
    };
    q('.motion-host').replaceChildren(iframe)
  }
  menu.onchange=launch;
  launch()
}
const dock=doc.createElement('div');dock.id='motionDock';
dock.innerHTML='<button id="motionLaunch"><svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true"><circle cx="15" cy="4" r="2"/><path d="M4 10 9 7l4 1-3 6 4 2-1 5M10 14l-4 5H2M13 8l3 4h5"/><circle cx="20" cy="19" r="2.5"/></svg>선수 동작</button><button id="motionReplay" hidden aria-label="3D 동작 재생">▶</button>';
$('boardStage').appendChild(dock);
dock.addEventListener('pointerdown',e=>e.stopPropagation());
dock.addEventListener('click',e=>{e.stopPropagation();if(e.target.closest('#motionReplay'))replay();else if(e.target.closest('#motionLaunch'))open()});
$('motionOpen').addEventListener('click',e=>{e.stopPropagation();open()});
win.addEventListener('keydown',e=>{if(current){if(e.key==='Escape')close();e.stopImmediatePropagation()}},true);
win.addEventListener('pagehide',invalidate);
win.addEventListener('storage',e=>{
  if(!e.key||['ps_active_ws','ps_cache_owner_v1','ps_sync_session','scout_tool_v1','cs_player_del_v1','ps_ws_switch_epoch_v1'].includes(e.key))invalidate()
});
win.addEventListener('message',e=>{
  if(e.source===win.parent&&e.origin===location.origin&&e.data?.type==='ps-auth-state'&&e.data.unlocked===false)invalidate()
});
const camera=doc.createElement('select');
camera.id='motionCamera';
camera.title='애니메이션 재생 시점';
camera.setAttribute('aria-label',camera.title);
for(const [value,label] of [['tv','중계'],['close','근접'],['low','터치라인'],['goal','골대 뒤'],['wide','전술']])camera.add(new Option(label,value));
camera.hidden=true;dock.prepend(camera);
let visible=false,retryAt=0,field=null,fieldPending=false,failed=false;
let continuous=true,filming=false,matchBoard=false;
// Pattern books hold each stage's opening caption before moving.
const editor=()=>!win.__vaultBook&&!doc.body.matches('.book-mode,.meet-mode,.match-mode,.comm-viewing');
function tokenMode(){return editor()&&!field&&!(tilted()&&!tokens())&&!runners.selected}
function retime(frames){
  if(editor()&&frames?.length>1)win.PSMatchPace?.sync(frames,{
    specs:PITCH_SPECS,units:MPP,cx:CX,cy:CY,broadcast:win.PSBroadcast
  });
}
// In mixed or older 2D sequences, keep the original pauses until the coach opts in.
const automatic=frames=>win.PSMatchPace?.automatic(frames);
const flow=()=>matchBoard?anim.frames[0]?.pauseBetween!==true:!!field&&continuous;
const timing=$('animHoldSel'),flowOption=new Option('연속','flow');
function timingOptions(frames){
  runners.sync(frames);
  matchBoard=editor()&&automatic(frames);
  const available=field||matchBoard;
  if(available&&!flowOption.parentNode)timing.prepend(flowOption);
  if(!available&&flowOption.parentNode)flowOption.remove();
  const speed=$('animSpeedSel');
  const matchOption=speed?.querySelector('option[value="match"]');
  if(matchOption)matchOption.hidden=matchOption.disabled=!editor();
  const tokenOption=speed?.querySelector('option[value="token"]');
  if(tokenOption)tokenOption.hidden=tokenOption.disabled=!tokenMode();
  if(speed)speed.title=matchBoard?'1× 토큰은 장면당 1초 · 선수 동작은 거리에 따라 자동 조절':'선택한 장면에서 다음 장면까지 움직이는 속도';
}
function syncFlow(){
  syncAnimTiming();
  timing.dispatchEvent(new Event('ps-field-timing'))
}
function timingChoice(value){
  if(matchBoard){
    if(value==='flow'){
      delete anim.frames[0].pauseBetween;
      boardSaveLive();
      return true
    }
    anim.frames[0].pauseBetween=true;
    return false
  }
  if(!field)return false;
  continuous=value==='flow';
  return continuous
}
function releaseField(){
  camera.hidden=true;
  if(field){field.dispose();field=null;syncFlow()}
}
function fallback(error){
  console.warn('3D field',error?.message||'WebGL');
  releaseField();failed=true;
  if(visible)renderTokens()
}
// Older boards retain the broadcast view until a coach selects a token.
(win.__psLookExt ||= {}).useToken3d={def:true,ok:v=>typeof v==='boolean'};
const tokens=()=>typeof tokShape!=='undefined'&&tokShape!=='person';
function syncShape(){
  runners.paint();
  win.__useToken3d=tokens(); // Keep the legacy snapshot flag in sync with the selected shape.
  if(field&&tokens()&&!filming)releaseField()
}
function startField(frames=anim.frames){
  if(tokens())return;
  if(!visible||field||fieldPending||failed||doc.hidden||!win.__boardReady||!$('boardStage').clientWidth)return;
  if(!state.players.length&&!frames?.some(f=>f.snap?.players?.length))return;
  fieldPending=true;
  loadSolver().then(()=>{
    fieldPending=false;
    if(!visible||failed||field||tokens())return;
    if(!sample)return fallback();
    field=win.PSFieldRenderer(win.THREE,$('boardStage'),{
      sample,getLook,size,gk,duration,camera,fallback,preview:()=>previewTime,
      paused:()=>!!current,continuous:flow
    });
    camera.hidden=false;syncFlow()
  }).catch(fallback)
}
function anchor(g,p){
  if(tokens()||failed||(!visible&&doc.body.matches('.comm-viewing,.meet-mode,.match-mode')))return;
  // A transparent metre at the feet tracks SVG drag, pitch orientation and CSS perspective.
  const r=.5*mppNow()/Math.max(.01,_tokScaleOf(p));
  const factor=_realScaleOn()?1:Math.max(1,Math.min(2.4,1.72*(state.tokenScale||1)*(p.scale||1)/defaultTokenScale()));
  g.setAttribute('data-athlete','');
  g.appendChild(el('circle',{r:r*factor,fill:'transparent','pointer-events':'none',class:'ps-foot'}));
  const unit=r*factor;
  g.appendChild(el('rect',{x:-unit,y:-4.8*unit,width:2*unit,height:5.3*unit,rx:unit,fill:'transparent',transform:'rotate('+(-p.rot||0)+')',class:'ps-rig-hit'}));
  if(!field&&!fieldPending)queueMicrotask(startField)
}
function frame(a,b,u,curves){
  if(!visible||(!field&&!failed))return;
  try{
    if(!win.__psMotion)win.__psMotion=win.PSBroadcast.motion(a,b,u,curves,{curvePt:_curvePt,mpp:mppNow(),foot:win._footOf});
    field?.frame(win.__psMotion,u,a,b,curves)
  }catch(e){if(filming)throw e;if(field)fallback(e)}
}
// Flat MP4 shares the 3D frame clock, including page cuts and the final hold.
const flatFlow=frames=>editor()&&automatic(frames)&&!frames[0].pauseBetween;
function flatMovie(frames,fps,holdOf,vbOf,capNo,opts){
  runners.movie(opts.capN?null:frames);
  if(opts.capN||!editor())return null;
  const modes=win.PSMatchPace?.pageFlow(frames,false);
  if(!modes?.some(Boolean))return null;
  const timed=tokenMode()?frames.map(f=>({...f,dur:win.PSMatchPace.playbackDuration(f,true)})):frames;
  return win.PSMatchStream.timeline(timed,fps,modes,holdOf).map(({i,moving,u,elapsed})=>{
    const j=moving?i+1:i,f=frames[i],to=frames[j];
    return {idx:capNo(j),cap:to.cap,vb:vbOf(j),cover:to.cover,title:to.title,titleColor:to.titleColor,set(){
      win.__animSeg=moving?i:Math.max(0,i-1);
      if(!elapsed&&(i===0||f.cut)){
        trailReset();
        if(opts.pageMode)loadSnap(f.snap);
      }
      renderInterp(f.snap,to.snap,moving?u:0,moving?f.curves:null);
      _applyBlink(to.blink,elapsed*1000);
      _applyHl(to.hl);
    }}
  })
}
async function beginMovie(frames,canvas,fps,holdOf){
  if(!visible||(!field&&!frames.some(f=>f.snap?.players?.length)))return null;
  if(!field&&!failed){startField(frames);await loadSolver()}
  if(!field)throw Object.assign(Error('3D unavailable'),{psUserMessage:'3D 경기장을 열 수 없습니다. 3D를 다시 켜거나 평면으로 내보내 주세요.'});
  filming=true;
  const modes=editor()&&frames[0]?.pg!=null?win.PSMatchPace?.pageFlow(frames,continuous):null;
  return field.beginMovie(frames,canvas.width,canvas.height,fps,modes??flow(),holdOf)
}
function finishMovie(){
  runners.reset();
  if(!filming)return;
  filming=false;field?.endMovie()
}
function videoDescription(){
  const label=$('fieldLabels'),target=$('fieldFollow');
  const effect=$('fieldFx').getAttribute('aria-pressed')==='true';
  return ['3D',camera.selectedOptions[0].textContent,target?.value&&target.selectedOptions[0].textContent,$('motionControls').querySelector('.fieldZoom button:nth-child(2)').textContent,
    label.value==='off'?'선수 표시 끔':label.selectedOptions[0].textContent,effect?'효과 켬':'효과 끔',
    flow()?'연속 재생':timing.selectedOptions[0]?.textContent].filter(Boolean).join(' · ')
}
function update(){
  const on=tilted()&&!doc.body.matches('.comm-viewing,.meet-mode,.match-mode');
  if(visible===on)return;
  visible=on;win.__syncShapeSeg?.();
  if(!on){invalidate();return}
  retryAt=Date.now()+2500;
  prepare();refreshFigures();startField();
  if(!doc.querySelector('#board [data-athlete]')&&win.__boardReady&&state.players.length)renderTokens()
}
new MutationObserver(update).observe(doc.body,{attributes:true,attributeFilter:['class']});
win.addEventListener('ps-perms-changed',invalidate);
setInterval(()=>{
  if(!visible||doc.hidden||current)return;
  if(cache){try{cache.check()}catch{invalidate()}}
  startField();
  if(animPlaying)return;
  if(!cache&&!pending&&Date.now()>=retryAt&&editable()&&state.players.some(p=>p.name)){
    retryAt=Date.now()+15000;prepare()
  }
  const assigned=state.players?.some(p=>engine.byId(p.motion3d?.clip));
  $('motionReplay').hidden=!assigned||tokShape!=='person'
},1000);
const runners=win.PSBoardRunners({syncFlow,loadSolver,editor,training,gk,size,getLook,duration,flow,
  preview:()=>null,sample:(...args)=>sample(...args),broadcast:()=>tilted()&&!tokens()});
win.PSBoardMotion={tokenMode,runners,syncShape,open,close,pose,replay,anchor,frame,flow,editor,retime,timingOptions,timingChoice,flatMovie,flatFlow,beginMovie,finishMovie,videoDescription,
  start:()=>{runners.reset();field?.reset()},reuse:()=>field?.reuse(),get filming(){return filming},
  get fallback(){return visible&&failed&&!tokens()},get live(){return !!field}};
update()
})(window);
