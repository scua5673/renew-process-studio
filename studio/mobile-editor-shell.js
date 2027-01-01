(()=>{
let focus=true,fab,ribbon,rkey,doc0,dock,doc,mode='',sheet='',prev='',railHome,rail,style,extra
const css=`
html body.hand #editorModal.on #modalStage #editorBoardWrap{max-height:none!important;aspect-ratio:auto!important;flex:1 1 100%!important;height:100%!important;overflow:hidden!important}
html body.hand #editorModal.on #modalStage #editorBoardWrap #boardStage{height:auto!important;max-height:none!important;flex:1 1 0!important;aspect-ratio:auto!important;min-height:0!important}
html body.hand #editorModal.on #modalStage{overflow:hidden!important}
html body.hand #editorModal.on .modal-head button,html body.hand #editorModal.on #epNameTop{border-radius:10px!important}
html body.hand #editorModal.on .modal-head #editorDone{background:#14213d!important;color:white!important;padding:0 12px!important}
html body.hand #dfNew{background:#14213d!important;color:white!important;box-shadow:0 4px 16px #14213d33!important;border-radius:24px!important;min-height:46px!important;padding:0 18px!important}
html body.hand #boardPageStrip button{border-radius:10px!important}
html body.hand #railLanes .rail-sec,html body.hand #railLanes .sep{display:none!important}
html body.hand #railLanes #benchCat button{border-radius:12px!important}
html body.hand #railLanes #benchCat [data-cat=equips]{display:none!important}
html body.hand #floatBar #toolSeg button:after{content:attr(data-caption);display:block;font:11px var(--ps-font)}
html body.hand #floatBar #toolSeg button{flex-direction:column!important;align-items:center!important;justify-content:center!important;display:flex!important;gap:3px!important;height:49px!important}
html body.hand #boardStage #ehDoor{top:auto!important;bottom:12px!important;border-radius:14px!important;background:#101e39e0!important}

html body.hand #railLanes #railL2>:is(#cmd-team-group,#cmd-stamp-group,#cmd-equipment-group){display:none!important}
html body.hand #floatBar{visibility:hidden!important}
html body.hand[data-hand=draw] #floatBar{visibility:visible!important}
html body.hand[data-hand=draw] #boardStage{bottom:auto!important}
html body.hand:not([data-hand=pages]) #boardPageStrip.on{display:none!important}
html body.hand[data-hand=pages] #boardPageStrip.on{display:flex!important;flex-wrap:wrap!important;overflow:auto!important;height:auto!important;max-height:40vh!important;position:fixed!important;inset:auto 0 0!important;z-index:11011!important;box-shadow:0 -6px 22px #17234b29!important;border-radius:18px 18px 0 0!important;padding:14px!important}
html body.hand.ps-df-anim-off #animBar.on{display:none!important}
html body.hand #animBar.on{bottom:4px!important;max-width:100%!important;max-height:45vh!important;overflow:auto!important}
html body.hand #floatBar .popmenu.on{transform:none!important;max-width:96vw!important;bottom:0!important;top:auto!important}
html body.hand #boardStage.stage{isolation:auto!important}
html body.hand #boardToolbar,html body.hand #floatBar,html body.hand #bench,html body.hand #railLanes,html body.hand #psSaveBar{display:none!important}
html body.hand.board-view #boardView.view.active{height:100%!important;max-height:100%!important;padding:0!important;margin:0!important;inset:0!important;display:flex!important;flex-direction:column!important}
html body.hand #boardStage.stage{padding:0!important;height:auto!important;flex:1 1 0!important;min-height:0!important;width:100%!important;max-height:none!important;margin:0!important}
html body.hand #boardPageStrip,html body.hand #trainingStrip{flex:0 0 auto!important;overflow-x:auto!important;scrollbar-width:none}
html body.hand #boardStage.stage svg.board{height:100%!important;max-height:100%!important;width:100%!important;top:0!important;bottom:0!important}
html body.hand #ps-df-tray,html body.hand #ps-df-opts,html body.hand #ps-command-dock,html body.hand #cmd-dock-handle,html body.hand #hint{display:none!important}
html body.hand #editorModal.on{display:flex!important;flex-direction:column!important;padding:0!important;gap:0!important}
html body.hand #editorModal.on #modalStage{order:1!important;flex:1 1 0!important;width:100%!important;min-height:0!important;max-height:none!important;height:auto!important;display:flex!important;flex-direction:column!important}
html body.hand #editorModal.on #editorBoardWrap{display:flex!important;flex-direction:column!important;flex:1 1 0!important;width:100%!important;max-width:none!important;min-height:0!important;height:auto!important}
html body.hand #editorModal.on #editorPanel{display:none!important}
html body.hand[data-hand=notes] #editorModal.on #editorBoardWrap{display:none!important}
html body.hand[data-hand=notes] #editorModal.on #editorPanel{display:block!important;overflow:auto!important;height:100%!important;flex:1!important;max-height:none!important;width:100%!important;max-width:none!important;padding:10px 14px 90px!important}
html body.hand #editorPanel :is(input,textarea,select){font-size:16px!important;min-height:42px!important}
html body.hand #editorPanel textarea{min-height:120px!important}
html body.hand #editorModal.on>.modal-head{order:0!important;display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center!important;gap:6px!important;height:53px!important;flex:0 0 53px!important;overflow:auto!important;padding:4px 8px!important;box-sizing:border-box;scrollbar-width:none}
html body.hand #editorModal.on>.modal-head>*{flex:none!important}
html body.hand #editorModal.on>.modal-head #epNameTop{order:-2!important;flex:1 0 146px!important;font-size:16px!important;height:42px!important;min-width:140px!important}
html body.hand #editorModal.on>.modal-head #editorDone{order:-1!important}
html body.hand #editorModal.on>.modal-head button{width:auto!important;min-height:42px!important;font-size:13px!important}
html body.hand #editorModal.on>.modal-head :is(#modalTitle,#editorFlow,.sep){display:none!important}
html body.hand[data-hand=draw] #floatBar,html body.hand[data-hand=team] #railLanes,html body.hand[data-hand=gear] #railLanes,html body.hand #handExtra:not([hidden]){display:flex!important;flex-flow:row wrap!important;position:fixed!important;inset:auto 0 0!important;box-sizing:border-box!important;width:100%!important;min-width:0!important;max-width:100%!important;height:auto!important;max-height:48vh!important;overflow:auto!important;transform:none!important;z-index:11010!important;background:var(--panel,#fff)!important;border-radius:18px 18px 0 0!important;padding:12px!important;box-shadow:0 -5px 24px #101e3933!important;gap:6px!important;align-items:center!important}
html body.hand[data-hand=team] #railL1,html body.hand[data-hand=gear] #railL2{display:none!important}
html body.hand[data-hand=team] #railL2,html body.hand[data-hand=gear] #railL1,html body.hand #railLanes :is(#benchItems,#benchCat,#railEquip,#eqColCtl),html body.hand #floatBar #toolSeg{display:flex!important;flex-flow:row wrap!important;width:100%!important;max-width:100%!important;min-width:0!important;gap:6px!important;align-items:center!important;justify-content:flex-start!important;overflow:visible!important;height:auto!important;max-height:none!important;padding:0!important}
html body.hand #railLanes :is(.chip,button),html body.hand #floatBar #toolSeg button{min-width:42px!important;min-height:42px!important;flex-shrink:0!important}
html body.hand #floatBar #toolSeg button{border-radius:9px!important;background:#edf1f7!important;color:#14213d!important}
html body.hand #floatBar #toolSeg button.on{background:#14213d!important;color:white!important}
html body.hand #handExtra button{flex:1 0 29%;background:#edf1f8;color:#14213d;font:bold 14px var(--ps-font);border:0;border-radius:11px;min-height:46px}
html body.hand #handExtra button:first-child{color:white;background:#14213d}
html body.hand[data-hand=add] #handExtra{max-height:calc(100dvh - 12px)!important}
html body.hand #handExtra .ph-pair{
 flex:1 0 100%;display:flex;align-items:center;gap:6px;min-width:0
}
html body.hand #handExtra .ph-pair button{flex:1 1 0;min-width:0;font-size:13px;background:#edf1f8;color:#14213d}
html body.hand #handExtra .ph-pair strong{font:650 14px var(--ps-font);padding:0 10px}
html body.hand #handExtra .ph-pair button[aria-pressed=true]{background:#14213d;color:white}
html body.hand #handExtra #phSessionLinks button{color:#183e72;background:#e1ecfa}
html body.hand #floatBar :is(.fb-div,.fb-div2){display:none!important}
html body.hand #floatBar .popmenu.on{position:fixed!important;max-height:42vh!important;overflow:auto!important}
`
const symbols={quick:'M6 3h12a2 2 0 0 1 2 2v16H5V3z M9 8h7M9 12h7M9 16h4',back:'M20 12H4M11 5L4 12L11 19',expand:'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',pages:'M7 3H21V17H7ZM3 7V21H17',add:'M4 12H20M12 4V20',save:'M5 3H16L21 8V21H3V3ZM7 3V10H16V3M7 21V14H17V21',home:'M3 10L12 3L21 10V21H15V14H9V21H3Z',redo:'M15 4L21 10L15 16M21 10H10Q3 10 3 16V19',move:'M12 2V22M2 12H22M8 6L12 2L16 6M8 18L12 22L16 18M6 8L2 12L6 16M18 8L22 12L18 16',team:'M16 20Q16 14 9 14T2 20M13 7A4 4 0 1 1 5 7A4 4 0 1 1 13 7M17 4Q23 8 17 11M18 15Q22 16 22 20',gear:'M4 20L10 4H14L20 20ZM2 20H22M8 10H16M6 15H18',draw:'M3 21L5 15L17 3L21 7L9 19ZM14 6L18 10',undo:'M9 4L3 10L9 16M3 10H14Q21 10 21 16V19',more:'M4 12h1M11 12h1M18 12h1',notes:'M5 3H19V21H5ZM3 8H7M3 16H7M10 9H16M10 13H15',pitch:'M2 4H22V20H2ZM12 4V20M2 9H5V15H2M22 9H19V15H22M15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12'}
const q=id=>doc.getElementById(id)
function cancel(){doc?.defaultView?.PSHand?.cancel()}
function close(){cancel();sheet='';if(doc?.body)doc.body.dataset.hand='';if(extra)extra.hidden=true}
let restored=[]
function recoverTools(){for(let [el,mark] of restored.reverse()){if(mark.parentNode)mark.replaceWith(el)}restored=[]}
function borrowTools(){
if(!q('ps-command-dock')||restored.length)return
function use(el,host){if(!el||!host||el.parentNode===host)return
const mark=doc.createComment('mobile tool');el.before(mark);restored.push([el,mark]);host.append(el)}
for(let id of ['railL1','railL2'])use(q(id),rail)
for(let id of ['benchCat','benchItems'])use(q(id),q('railL2'))
for(let id of ['eqColCtl','railEquip'])use(q(id),q('railL1'))
use(q('floatBar'),doc.body)
for(let id of ['undoBtn','redoBtn','toolSeg','colorWrap','lineStyleBtn','animToggle'])use(q(id),q('floatBar'))
use(q('animBar'),q('boardStage'))
}
function clearFocus(){document.body.classList.remove('psHandFocus','psHandTools');if(fab)fab.hidden=true;focus=true}
function release(){clearFocus();doc?.defaultView?.PSHand?.leave()
doc?.defaultView?.__setMobilePitchMode?.('')
if(doc?.defaultView?.__narrowTilt){let w=doc.defaultView;w.__narrowTilt=false;if(innerWidth>=768&&mode==="board"&&localStorage.getItem('ps_board_tilt3d')!=='0')w.__setTilt?.(true,{transient:true,quiet:true})}
if(ribbon)ribbon.hidden=true;close();doc?.body?.classList.remove('hand');recoverTools();if(railHome&&rail)railHome.append(rail);railHome=rail=null;if(dock)dock.hidden=true;mode=prev=''}
function ico(k){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9"><path d="'+symbols[k]+'"/></svg>'}
// This is a device preference, shared by the two phone editors.
let handSide='left'
try{if(localStorage.getItem('ps_hand_side_v1')==='right')handSide='right'}catch(_){handSide='left'}
function applySide(){
 fab.dataset.side=handSide
 dock.dataset.side=handSide
 doc.body.dataset.handSide=handSide
}
function group(id){
 const row=doc.createElement('div')
 row.className='ph-pair';row.id=id;extra.append(row)
 return row
}
function command(row,label,action){
 const b=doc.createElement('button')
 b.type='button';b.textContent=label
 b.onclick=e=>{e.stopPropagation();action()}
 row.append(b);return b
}
function sideOptions(){
 const row=group('phHandSide'),title=doc.createElement('strong')
 title.textContent='주로 쓰는 손';row.append(title)
 for(const [side,label] of [['left','왼손'],['right','오른손']]){
   const b=command(row,label,()=>{
     handSide=side
     try{localStorage.setItem('ps_hand_side_v1',side)}
     catch(_){doc.defaultView.toast?.('버튼 위치는 이번에만 적용됩니다')}
     applySide();panel('')
   })
   b.setAttribute('aria-pressed',String(side===handSide))
 }
}
function init(){
ribbon=document.createElement('div');ribbon.id='studioRibbon';ribbon.hidden=true;document.body.append(ribbon)
fab=document.createElement('button');fab.id='studioFab';fab.setAttribute('aria-label','편집 도구 열기');fab.innerHTML=ico('add');fab.hidden=true;document.body.append(fab)
fab.onclick=()=>panel('add')
const vv=window.visualViewport
if(vv){
 const syncKeyboard=()=>{
   const px=vv.scale===1?Math.max(0,innerHeight-vv.height-vv.offsetTop):0
   document.body.style.setProperty('--handKeyboard',(px>90?Math.round(px):0)+'px')
 }
 vv.addEventListener('resize',syncKeyboard);vv.addEventListener('scroll',syncKeyboard);syncKeyboard()
}
const design=document.createElement('style');design.textContent=`
html body.psHandFocus{--handFooter:calc(24px + env(safe-area-inset-bottom))}
html body.psHandFocus #psSyncStrip#psSyncStrip{position:fixed!important;bottom:env(safe-area-inset-bottom)!important;margin:0!important;left:0!important;right:0!important;z-index:1091}
html body.psHandFocus #appSeg#appSeg{visibility:hidden!important;pointer-events:none!important}
html body.psHandFocus .frames:has(#fBoard){position:fixed!important;inset:var(--handTop,60px) 0 var(--handFooter)!important;height:auto!important;max-height:none!important;min-height:0!important;padding:0!important;margin:0!important}
html body.psHandFocus #fBoard#fBoard{height:calc(100dvh - var(--handTop,60px) - var(--handKeyboard,0px) - var(--handFooter))!important;max-height:none!important;top:0!important;bottom:auto!important}
html body.psHandFocus.psHandTools #fBoard#fBoard{height:calc(100dvh - var(--handTop,60px) - var(--handKeyboard,0px) - 60px - var(--handFooter))!important}
#studioFab:not([hidden]){position:fixed;z-index:1090;bottom:calc(10px + var(--handFooter));left:16px;border:0;border-radius:50%;width:54px;height:54px;display:grid;place-items:center;background:#14213d;color:white;box-shadow:0 5px 17px  #08143044,0 0 0 1px #ffffff70}
#studioFab svg{width:27px;height:27px}
#studioFab[data-side=right]:not([hidden]){left:auto;right:16px}
#mobileStudioTools[data-side=right]:not([hidden]){flex-direction:row-reverse}
html body.psHandFocus #mobileStudioTools{bottom:calc(var(--handFooter) + var(--handKeyboard,0px))!important}
#mobileStudioTools:not([hidden]){background:#fff;height:60px;padding:3px 6px;box-shadow:0 -2px 14px #11234512}
#mobileStudioTools button.active{background:#e4ebf5;color:#14213d}
#mobileStudioTools button[data-id=add]{color:white;background:#14213d;border-radius:17px;box-shadow:0 3px 10px #14213d22}
#mobileStudioTools button[data-id=add] svg{width:23px;height:23px}
#studioRibbon:not([hidden]){position:fixed;top:0;left:0;right:0;display:flex;align-items:center;gap:5px;z-index:1040;background:#fff;color:#14213d;border-bottom:1px solid #e3e7ee;height:60px;padding:5px 10px;box-sizing:border-box}
#studioRibbon button{display:flex;align-items:center;justify-content:center;gap:4px;border:0;background:none;color:#14213d;font:600 14px var(--ps-font);border-radius:8px;height:42px;min-width:40px;padding:0 7px}
#studioRibbon button:last-child{color:white;background:#14213d;padding:0 16px}
#studioRibbon #mobileBoardDraftToggle[hidden]{display:none}
#studioRibbon svg{width:22px;height:22px}
#studioRibbon strong{font-size:16px;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;document.head.append(design)

dock=document.createElement('div');dock.id='mobileStudioTools';document.body.append(dock)
const st=document.createElement('style');st.textContent='#mobileStudioTools:not([hidden]){position:fixed;left:0;right:0;z-index:1100;display:flex;gap:3px;padding:3px 6px;background:#edf1f6;height:60px;box-sizing:border-box}#mobileStudioTools button{border:none;display:flex;flex:1 1 0;flex-direction:column;align-items:center;justify-content:center;gap:3px;font:600 12px var(--ps-font);border-radius:12px;background:transparent;color:#273652;padding:0;min-width:0}#mobileStudioTools svg{width:22px;height:22px}#mobileStudioTools button.active{background:#152645;color:white}';document.head.append(st);document.head.append(design)
}
function panel(k){
if(doc.body.classList.contains('ps-selection-open')&&k!=='undo')doc.defaultView.__selPanelOpen?.(false)

if(k==='pages'){let open=sheet!=='pages';close();if(open){sheet='pages';doc.body.dataset.hand='pages'}refresh();return}
if(k==='add'&&sheet==='add'&&focus){close();refresh();return}
if(k==='add'){
 if(sheet==='add'){panel('');return}
 close();sheet='add';doc.body.dataset.hand='add';extra.hidden=false;extra.dataset.heading='무엇을 추가할까요?';extra.replaceChildren()
 for(let [key,name] of [['team','선수'],['gear','장비'],['draw','그리기'],['pass','패스'],['run','침투'],['text','텍스트'],['rect','구역'],['formation','포메이션'],['scene','애니메이션']]){
 const el=doc.createElement('button');el.textContent=name;el.onclick=event=>{event.stopPropagation();if(['team','gear','draw'].includes(key)){panel(key);return}
 panel('');if(key==='formation')q('ehDoor')?.click();else if(key==='scene')q('animToggle')?.click();else doc.querySelector('#toolSeg [data-tool="'+key+'"]')?.click()};extra.append(el)}
 if(mode==='edit'&&q('phTrain')?.querySelector('.ph-current')){
   const row=group('phSessionLinks')
   command(row,'훈련 목록',()=>panel('sessions'))
   const add=q('phTrain').querySelector('.ph-add')
   if(add)command(row,'＋ 훈련',()=>add.click())
 }
 doc.defaultView.PSHand?.addViewControls?.(group('phPitchView'))
 refresh();return
}

const w=doc.defaultView
if(k==='save'){
  if(mode==='edit')w.PSHand?.suggest()
  close()
  if(mode==='edit')q('editorDone')?.click()
  else if(doc.body.classList.contains('vcreating')){
    if(w.PSPhoneBoardView.editingSavedBoard(w))q('vCreateSaveOnly')?.click()
  }else q('boardManualSave')?.click()
  refresh();return
}
if(k==='undo'){w.PSHand?.undo();return}
if(k==='move'){doc.querySelector('#toolSeg [data-tool=move]')?.click();k=''}
if(k===sheet)k=''
close();sheet=k;doc.body.dataset.hand=k
if(rail)rail.dataset.heading=k==='team'?'선수 번호를 고르고 연속으로 배치하세요':'장비를 고르고 연속으로 배치하세요'
if(q('floatBar'))q('floatBar').dataset.heading='그리기'
if(k==='more'){
extra.dataset.heading='편집 도구'
extra.hidden=false;extra.replaceChildren()
sideOptions()
if(typeof w.__openToolShortcutSettings==='function'){
 const keys=doc.createElement('button');keys.type='button';keys.textContent='도구 단축키'
 keys.onclick=event=>{event.stopPropagation();panel('');w.__openToolShortcutSettings()}
 extra.append(keys)
}
for(let [id,text] of [['redoBtn','다시 실행'],['animToggle','애니메이션'],['viewBtn','보기 설정'],['moreBtn','추가 도구'],['ehDoor','포메이션'],['psEditToolsToggle','배치 도구'],...(mode==='edit'?[['editorPdf','PDF 저장'],['editorPrint','인쇄'],['editorCancel','나가기']]:[['bpImportBoard','보드 가져오기'],['bpAddPage','페이지 추가'],['bpNewBoard','새 보드']])]){
let target=q(id);if(!target||target.disabled||(target.style.display==='none'&&id!=='boardManualSave'))continue
let b=doc.createElement('button');b.textContent=text;b.onclick=event=>{event.stopPropagation();panel(['viewBtn','moreBtn'].includes(id)?'draw':'');setTimeout(()=>target.click(),30)};extra.append(b)
}}
if(!['team','gear','draw','more','sessions','actions','quick'].includes(k))w.dispatchEvent(new w.Event('resize'));refresh()
}
function refresh(){
const f=document.querySelector('#fBoard'),nav=document.querySelector('#appSeg'),w=f?.contentWindow
if(!f?.offsetWidth||document.body.classList.contains('ps-team-open')||!w?.PSPhoneBoardView?.mobile(w)||!nav?.offsetHeight||w.psPhoneBoardReadOnly?.()||!['board','design'].includes(document.body.dataset.psApp)){if(mode)release();return}
if(!dock)init()
if(!w.document.body)return;if(doc!==w.document){release();doc=w.document;style=doc.createElement('style');style.textContent=css+`@media(max-width:767px){
html body.vcreating #vCreateBar.on{flex-wrap:nowrap!important;gap:4px!important;padding:6px!important;overflow-x:auto}
html body.vcreating #vCreateBar :is(.vcb-flow,.vcb-sp,.vcb-sub){display:none!important}
html body.vcreating #vCreateBar :is(#vCreateTitle,#vCreateCrumb){flex:1 1 auto!important;min-width:0!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html body.vcreating #vCreateBar .btn{padding:7px!important;flex:none!important;white-space:nowrap}
}
html body.hand #psEditToolsToggle:not([aria-expanded=true]){visibility:hidden!important}
html body.hand:not(.ph-edit) #editorModal.on #trainingStrip.on{display:flex!important;flex-flow:row nowrap!important;max-width:100%!important;min-height:50px!important;overflow-x:auto!important;overflow-y:hidden!important;box-sizing:border-box}
html body.hand #editorModal.on #trainingStrip>*{flex:0 0 auto!important;white-space:nowrap!important}
@media(max-width:399px){
html body.hand #editorModal.on #trainingStrip.on{gap:5px!important;padding-inline:6px!important}
html body.hand #editorModal.on #trainingStrip .tr-lib{padding-inline:8px!important;font-size:12px!important;gap:4px!important}
html body.hand #editorModal.on #trainingStrip .tr-lib span{display:none}
html body.hand #editorModal.on #trainingStrip .tr-lib::after{content:"불러오기"}
}
html body.hand #boardPageStrip.on,html body.hand #trainingStrip{background:#f5f6fa!important;box-shadow:none!important;gap:7px!important;padding:5px 9px!important;align-items:center!important}
html body.hand #boardPageStrip button,html body.hand #trainingStrip button{border:0!important;box-shadow:none!important;font-size:13px!important;min-height:40px!important;border-radius:12px!important}
html body.hand #boardPageStrip button:not(.on):not([aria-selected=true]),html body.hand #trainingStrip button:not(.on){background:white!important;color:#273051!important}
html body.hand #boardStage #ehDoor{visibility:hidden!important}
html body.hand #editorModal.on>.modal-head{display:none!important}
html body.hand[data-hand=notes] #editorModal.on>.modal-head{display:flex!important}
html body.hand #editorModal.on #editorPanel .ep-row{margin-block:10px!important}
html body.hand #boardStage{border-radius:0!important}
html body.hand #floatBar,html body.hand #railLanes,html body.hand #handExtra{--panel:#fff;color:#152140}
html body.hand #floatBar,html body.hand #railLanes,html body.hand #handExtra{overscroll-behavior:contain;touch-action:pan-y}
html body.hand #floatBar:before,html body.hand #railLanes:before,html body.hand #handExtra:before{content:attr(data-heading);display:block;flex:1 0 100%;font:700 15px var(--ps-font);color:#19243c;padding:3px 0 6px}
html body.hand #handExtra button{padding:7px!important}
html body.hand #handExtra button:active{background:#e5dcff}
html body.hand #railLanes #benchCat .catpill:not(.tpill),html body.hand #railLanes #benchCat .sep{display:none!important}
html body.hand #handTip{position:fixed;z-index:11100;bottom:82px;left:50%;transform:translateX(-50%);border-radius:20px;background:#191831ed;color:#fff;padding:10px 17px;font:600 13px var(--ps-font);white-space:nowrap;pointer-events:none}
html body.hand #editorPanel{background:#fff!important;color:#18223b!important}
html body.hand #editorModal #editorPanel textarea{border-radius:13px!important;padding:12px!important}
html body.hand #floatBar .menuwrap{position:static!important}
html body.hand #floatBar .popmenu.on{inset:auto 5px 2px!important;width:calc(100% - 10px)!important;z-index:12000!important}
`;doc.head.append(style);extra=doc.createElement('div');extra.id='handExtra';extra.hidden=true;doc.body.append(extra)
let local=doc,swipe
doc.addEventListener('pointerdown',ev=>{
 if(local!==doc||!['team','gear','more','draw','add','pages','quick','actions','sessions'].includes(sheet))return
 const pop=ev.target.closest('#handExtra,#floatBar,#railLanes,#boardPageStrip,#phDrawer')
 if(pop&&ev.clientY-pop.getBoundingClientRect().top<40&&!ev.target.closest('button,.chip'))swipe=ev.clientY
 else swipe=null
 if(!pop&&ev.target.closest('#boardStage svg.board')&&!ev.target.closest('.popmenu')){
 ev.preventDefault();ev.stopImmediatePropagation();panel('')
 }
},true)
doc.addEventListener('pointerup',ev=>{if(local===doc&&swipe!=null&&ev.clientY-swipe>40)panel('');swipe=null},true)

w.mobilePlaceChip=(...args)=>{if(local===doc)w.PSHand?.place(...args)}
doc.addEventListener('click',e=>{if(sheet==='pages'&&e.target.closest('#boardPageStrip button'))setTimeout(()=>panel(''),100);if(e.target.closest('#toolSeg button[data-tool]')&&sheet==='draw')panel('')})
}
let b=doc.body,edit=b.classList.contains('editing')&&q('editorModal')?.classList.contains('on'),board=b.classList.contains('board-view'),next=edit?'edit':board?'board':'library'
if(!b||!q('boardStage'))return
if(next==='board'&&w.__boardReady&&b.classList.contains('bc-tilt3d')&&!w.__narrowTilt&&w.__setTilt){w.__narrowTilt=true;w.__setTilt(false,{transient:true,quiet:true})}
if(next!==mode){w.__psPhoneBoardView?.sync();window.dispatchEvent(new Event('resize'));focus=true;close();mode=next;b.classList.add('hand');setTimeout(()=>{if(w.document===doc){w.dispatchEvent(new w.Event('resize'));w.__autoOrient?.()}},140)}
if(b.dataset.handSide!==handSide)applySide()
if(rail&&rail.parentNode!==b)rail=null
const otherVault=b.classList.contains('vcreating')&&!w.PSPhoneBoardView.editingSavedBoard(w)
if(!rail&&q('railLanes')&&next!=='library'&&!b.classList.contains('comm-viewing')&&!b.classList.contains('meet-mode')&&!w.__vaultReadOnly&&!otherVault&&!q('editorModal')?.classList.contains('ep-ro')){rail=q('railLanes');railHome=rail.parentNode;b.append(rail);borrowTools()
const labels={move:'이동',run:'침투',pass:'패스',dribble:'드리블',line:'직선',dashline:'점선',link:'연결',poly:'다각형',free:'자유선',rect:'구역',rectline:'사각형',ellipse:'원형',rectdash:'점선칸',text:'글자',eraser:'지우개'}
doc.querySelectorAll('#toolSeg [data-tool]').forEach(el=>el.dataset.caption=labels[el.dataset.tool]||'')
}
dock.style.bottom=Math.max(0,innerHeight-nav.getBoundingClientRect().top)+'px'
dock.hidden=next==='library'||!!q('psRoHide')||!!w.__vaultReadOnly||b.classList.contains('comm-viewing')||b.classList.contains('meet-mode')||otherVault||q('editorModal')?.classList.contains('ep-ro')
if(dock.hidden&&next!=='library'){b.classList.remove('hand');close();recoverTools();if(railHome&&rail){railHome.append(rail);railHome=rail=null}}else b.classList.add('hand')

ribbon.hidden=dock.hidden||!['board','edit'].includes(mode)
w.__setMobilePitchMode?.(ribbon.hidden?'':mode)
let full=focus&&!ribbon.hidden
if(!document.body.classList.contains('psHandFocus'))document.body.style.setProperty('--handTop',Math.min(90,Math.max(44,f.getBoundingClientRect().top))+'px')
document.body.classList.toggle('psHandFocus',full)
document.body.classList.toggle('psHandTools',full&&!!sheet)
if(full&&!sheet)dock.hidden=true
w.PSHand?.sync(ribbon.hidden?'':mode,sheet,full,panel)
const replayOpen=!!q('psBoardReplay')?.open
fab.hidden=!full||!!sheet||b.classList.contains('ps-selection-open')||replayOpen
ribbon.inert=replayOpen

ribbon.style.height='var(--handTop,60px)';ribbon.style.overflow='hidden'
if(!ribbon.hidden&&(rkey!==mode||doc0!==doc||ribbon.dataset.focus!==String(focus))){
doc0=doc;rkey=mode;ribbon.dataset.focus=String(focus);ribbon.innerHTML='<button aria-label="홈">'+ico('home')+'</button><strong>'+(edit?'훈련 설계':'전술 보드')+'</strong><button aria-label="실행 취소">'+ico('undo')+'</button><button aria-label="다시 실행">'+ico('redo')+'</button><button>저장</button>'
let [home,undo,redo,save]=ribbon.querySelectorAll('button')
if(!edit&&w.PSBoardDraftMenu)undo.before(w.PSBoardDraftMenu.phoneButton())
home.onclick=()=>{close();focus=!focus;rkey='';refresh();w.dispatchEvent(new w.Event('resize'))}
home.setAttribute('aria-label',focus?'뒤로가기':'전체 화면');home.innerHTML=ico(focus?'back':'expand')
undo.onclick=()=>w.PSHand?w.PSHand.undo():q('undoBtn')?.click();redo.onclick=()=>{w.PSHand?.cancel();q('redoBtn')?.click()};save.onclick=()=>panel('save')
}
if(!ribbon.hidden&&ribbon.firstChild){
 ribbon.querySelector('strong').textContent=edit?'훈련 설계':(b.classList.contains('ps-selection-open')?'선택 편집':'전술 보드')
 const drafts=ribbon.querySelector('#mobileBoardDraftToggle')
 if(drafts)drafts.hidden=mode!=='board'||!!w._vaultBoardContext||w.PSBoardDraftMenu?.button.hidden!==false
}
let active=sheet||(b.dataset.tool==='move'?'move':'draw'),key=[mode,sheet,active,b.dataset.tool].join()
if(prev===key)return;prev=key;dock.replaceChildren()
let opts=[['add','추가'],['move','이동'],['team','선수'],['gear','장비'],['draw','그리기'],['more','더보기']]
if(!edit)opts.splice(4,0,['pages','페이지']);if(edit)opts.splice(1,0,['quick','내용'])
if(b.dataset.tool!=='move'&&b.dataset.tool){let tool=doc.querySelector('#toolSeg .on[data-tool]')?.dataset.caption;if(tool)opts.find(o=>o[0]==='draw')[1]=tool}
if(sheet==='notes')opts=[['pitch','전술판'],['quick','간편 입력']]
if(sheet==='quick')opts=[['pitch','전술판'],['notes','상세 설정']]
if(sheet==='actions'||sheet==='sessions')opts=[['pitch','전술판'],['quick','내용'],['notes','상세 설정']]
for(let [id,label] of opts){let btn=document.createElement('button');btn.dataset.id=id;btn.className=id===active?'active':'';btn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[id]+'"/></svg>'+label;btn.onclick=()=>panel(id==='pitch'?'':id);dock.append(btn)}
}
window.addEventListener('resize',()=>{if(innerWidth>=768&&mode)release()},true);new MutationObserver(refresh).observe(document.body,{attributes:true,attributeFilter:['data-ps-app']})
setInterval(refresh,250)
})();
