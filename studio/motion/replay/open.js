/* Read the live board without invoking capture/export (both can commit pending edits).
 * Only the values consumed by the renderer cross into its same-origin document.
 * No board objects, roster links, drawings, account identifiers, or durable state. */
(function(win){
'use strict';
const number=(v,lo,hi,fallback)=>Number.isFinite(+v)?Math.max(lo,Math.min(hi,+v)):fallback;
const xy=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:null;
function pageData(page,index,live,active,specs){
  const source=page.anim?.frames;
  if(!Array.isArray(source)||source.length<2)return null;
  const initial=source[0]?.snap?.pitchSpec||'fifa';
  const spec=Object.hasOwn(specs,initial)?specs[initial]:specs.fifa;
  const pitch={};
  for(const k of ['len','wid','goal','gaD','gaOff','paD','paOff','pk','cc','arc','corner','goalD','futsal','paR','pk2','blank'])
    if(typeof spec[k]==='boolean'||Number.isFinite(spec[k]))pitch[k]=spec[k];
  const scale=pitch.blank?number(source[0].snap.gridM||spec.m,1,105,30)/105:1;
  if(pitch.blank){pitch.len=105*scale;pitch.wid=68*scale}
  const ids=new Map(),id=k=>{if(!ids.has(k))ids.set(k,ids.size+1);return ids.get(k)};
  const coords=p=>[555+scale*(number(p.x,-100,1210,555)-555),370+scale*(number(p.y,-100,840,370)-370)];
  const frames=source.map((f,i)=>{
    const snap=i===active&&live?live:f?.snap;
    if(!Array.isArray(snap?.players))return null;
    const curves={},p=[],hl=[];
    function bend(key,target){
      const c=f.curves?.[key];
      if(c)curves[target]={mx:scale*number(c.mx,-1200,1200,0),my:scale*number(c.my,-1200,1200,0),air:Math.round(number(c.air,0,3,0))};
    }
    for(const a of snap.players){
      if(!xy(a)||a.coach||a.id==null||a.team==='ball')continue;
      const n=id(a.id),num=Math.trunc(number(a.num,0,999,n));
      const keeper=a.pos?/^(GK|골키퍼|G K|GOALKEEPER)$/i.test(a.pos):num===1;
      const pos=keeper?'GK':/^[A-Z]{1,5}$/.test(a.pos)?a.pos:'';
      const team=['blue','red','green','yellow','neutral','target'].includes(a.team)?a.team:'other';
      const kit=color(a.color)||color((keeper?snap.gkColors:snap.teamColors)?.[team]);
      p.push([n,team,num,pos,...coords(a),kit,number(a.motionBody?.height,140,215,0),number(a.motionBody?.weight,40,130,0)]);
      if(Array.isArray(f.hl)&&f.hl.includes(a.id))hl.push(n);
      bend(a.id,n);
    }
    const ball=xy(snap.ball)?snap.ball:snap.equipment?.find?.(e=>e?.team==='ball'&&xy(e));
    if(ball)bend(ball===snap.ball?'ball':ball.id,'ball');
    return {p,b:ball?coords(ball):null,curves,hl,dur:number(f.dur,.3,120,1)/number(f.moveSpeed,.1,10,1)};
  });
  if(!ids.size||frames.some(f=>!f))return null;
  const title=typeof page.name==='string'&&page.name.trim()?page.name.slice(0,70):'페이지 '+(index+1);
  return {title,pageNumber:index+1,pitch,hold:number(page.anim.hold,0,60,.6),frames};
}
if(typeof module==='object'&&module.exports){module.exports=pageData;return}
const doc=win.document,dock=doc.getElementById('motionDock');
const button=doc.createElement('button');
button.type='button';button.id='motionBroadcast';button.textContent='3D 중계';
button.title='현재 작전판 애니메이션을 3D로 재생';button.setAttribute('aria-haspopup','dialog');
dock.prepend(button);
let current;
function close(){
  if(!current)return;
  const {dialog,guard,frame}=current;current=null;
  clearInterval(guard);
  dialog.close();frame.remove();dialog.remove();
  if(button.isConnected)button.focus({preventScroll:true});
}
function ready(){
  return win.__boardReady&&win.__boardRestoreDone&&!animPlaying&&!win.__animExport&&
    !doc.body.matches('.editing,.comm-viewing,.meet-mode,.match-mode')&&
    (!win.PSSync?.dataUnlocked||win.PSSync.dataUnlocked());
}
function workspace(){
  return ['ps_active_ws','ps_cache_owner_v1','ps_ws_switch_epoch_v1','cs_perms_v1'].map(k=>localStorage.getItem(k)).join('|');
}
function show(){
  if(current)return;
  if(!ready())return win.toast?.('현재 재생을 멈춘 뒤 다시 열어 주세요.');
  const store=win.__psPages,idx=store?.book?.idx?.()||0;
  const list=(store?.pg?.()||[]).slice();
  list[idx]={name:list[idx]?.name,anim:{frames:anim.frames,hold:animHold}};
  const pages=list.map((p,i)=>p&&pageData(p,i,i===idx?state:null,animActive,PITCH_SPECS)).filter(Boolean);
  const start=pages.findIndex(p=>p.pageNumber===idx+1);
  if(start<0)return win.toast?.('현재 페이지에 선수와 애니메이션 장면을 두 개 이상 넣어 주세요.');
  const key=workspace(),tokens=state.players,frames=anim.frames;
  const dialog=doc.createElement('dialog'),frame=doc.createElement('iframe');
  dialog.id='psBoardReplay';frame.title='작전판 3D 중계';dialog.setAttribute('aria-label',frame.title);
  const valid=()=>current?.dialog===dialog&&ready()&&tokens===state.players&&frames===anim.frames&&
    workspace()===key&&idx===(store?.book?.idx?.()||0);
  const exit=()=>{if(current?.dialog===dialog)close()};
  const error=()=>{exit();win.toast?.('3D 중계를 불러올 수 없습니다. 연결을 확인한 뒤 다시 열어 주세요.')};
  const url=new URL('motion/replay/index.html',doc.baseURI);
  frame.onload=()=>{
    try{
      if(!valid())return exit();
      const target=frame.contentWindow.location;
      if(target.origin!==location.origin||![url.pathname,new URL('.',url).pathname].includes(target.pathname))return error();
      frame.contentWindow.startReplay(pages,start,exit);
    }catch{error()}
  };
  frame.onerror=error;frame.src=url.href;
  dialog.oncancel=exit;dialog.onclose=exit;
  const guard=setInterval(()=>{if(!valid())exit()},350);
  current={dialog,frame,guard};
  dialog.append(frame);doc.body.append(dialog);dialog.showModal();frame.focus();
}
button.onclick=e=>{e.stopPropagation();try{show()}catch{close();win.toast?.('작전판 장면을 확인해 주세요.')}};
win.addEventListener('keydown',e=>{
  if(current){if(e.key==='Escape')close();e.stopImmediatePropagation()}
},true);
win.addEventListener('pagehide',close);
win.addEventListener('ps-perms-changed',close);
win.addEventListener('storage',e=>{
  if(!e.key||['ps_active_ws','ps_cache_owner_v1','ps_sync_session','ps_ws_switch_epoch_v1'].includes(e.key))close();
});
win.addEventListener('message',e=>{
  if(e.origin===location.origin&&e.source===win.parent&&e.data?.type==='ps-auth-state'&&e.data.unlocked===false)close();
});
})(typeof window==='object'?window:null);
